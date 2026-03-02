#!/usr/bin/env node

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { Client } = require("@notionhq/client");
const readline = require("readline");

const notion = new Client({ auth: process.env.NOTION_TOKEN });
const DATABASE_ID = process.env.DATABASE_ID;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ── ANSI colors ────────────────────────────────────────
const BG_GREEN = "\x1b[42m\x1b[30m";
const BG_YELLOW = "\x1b[43m\x1b[30m";
const BG_MAGENTA = "\x1b[45m\x1b[30m";
const RESET = "\x1b[0m";
const DIM = "\x1b[2m";

// ── State ──────────────────────────────────────────────
let priorities = ["", "", ""];
let tasks = [];
let thoughts = [];
let wentWell = [];
let couldBeBetter = [];
let dirty = false;
let pageId = null;

// ── Helpers ────────────────────────────────────────────
function formatDate(date) {
  const month = MONTHS[date.getMonth()];
  const day = date.getDate();
  const year = date.getFullYear();
  const dow = DAYS[date.getDay()];
  return `${month} ${day}, ${year} (${dow})`;
}

function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function ask(rl, prompt) {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

// ── Notion API ─────────────────────────────────────────
async function findTodayPage() {
  const today = toISO(new Date());
  const response = await notion.databases.query({
    database_id: DATABASE_ID,
    filter: {
      property: "Date",
      date: { equals: today },
    },
  });
  return response.results[0] || null;
}

async function readPageContent(pid) {
  const blocks = await notion.blocks.children.list({ block_id: pid });
  const pris = [];
  const tks = [];
  const ths = [];
  const well = [];
  const better = [];
  let section = null;

  for (const block of blocks.results) {
    if (block.type === "heading_3") {
      const text = block.heading_3.rich_text.map((t) => t.plain_text).join("");
      if (text === "Top Priorities") section = "priorities";
      else if (text === "Other Tasks") section = "tasks";
      else if (text === "Random Thoughts") section = "thoughts";
      else if (text === "What Went Well") section = "well";
      else if (text === "What Could Go Better") section = "better";
      else section = null;
      continue;
    }

    const listText = (block) => {
      const rt =
        (block.numbered_list_item || block.bulleted_list_item || {})
          .rich_text || [];
      return rt
        .map((t) => t.plain_text)
        .join("")
        .trim();
    };

    if (section === "priorities" && block.type === "numbered_list_item") {
      const text = listText(block);
      if (text) pris.push(text);
    } else if (section === "tasks" && block.type === "bulleted_list_item") {
      const text = listText(block);
      if (text) tks.push(text);
    } else if (section === "thoughts" && block.type === "bulleted_list_item") {
      const text = listText(block);
      if (text) ths.push(text);
    } else if (section === "well" && block.type === "bulleted_list_item") {
      const text = listText(block);
      if (text) well.push(text);
    } else if (section === "better" && block.type === "bulleted_list_item") {
      const text = listText(block);
      if (text) better.push(text);
    }
  }

  return {
    priorities: pris,
    tasks: tks,
    thoughts: ths,
    wentWell: well,
    couldBeBetter: better,
  };
}

async function clearPageContent(pid) {
  const blocks = await notion.blocks.children.list({ block_id: pid });
  for (const block of blocks.results) {
    await notion.blocks.delete({ block_id: block.id });
  }
}

// ── Block builders ─────────────────────────────────────
function heading3(text, color) {
  return {
    object: "block",
    type: "heading_3",
    heading_3: {
      rich_text: [{ type: "text", text: { content: text } }],
      color,
    },
  };
}

function italic(text) {
  return {
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: [
        {
          type: "text",
          text: { content: text },
          annotations: { italic: true },
        },
      ],
    },
  };
}

function numbered(text) {
  return {
    object: "block",
    type: "numbered_list_item",
    numbered_list_item: {
      rich_text: [{ type: "text", text: { content: text } }],
    },
  };
}

function bulleted(text) {
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: [{ type: "text", text: { content: text } }],
    },
  };
}

function emptyParagraph() {
  return {
    object: "block",
    type: "paragraph",
    paragraph: { rich_text: [] },
  };
}

function buildBlocks() {
  const blocks = [];

  blocks.push(heading3("Top Priorities", "blue_background"));
  blocks.push(italic("Max of 3"));
  for (const p of priorities) {
    if (p) blocks.push(numbered(p));
  }
  blocks.push(emptyParagraph());

  blocks.push(heading3("Other Tasks", "gray_background"));
  blocks.push(italic("Should only be done after Top Priorities are completed"));
  if (tasks.length > 0) {
    for (const t of tasks) {
      blocks.push(bulleted(t));
    }
  } else {
    blocks.push(bulleted(" "));
  }
  blocks.push(emptyParagraph());

  blocks.push(heading3("Random Thoughts", "yellow_background"));
  blocks.push(
    italic(
      "Document any random thoughts, ideas, tasks to be added for future here",
    ),
  );
  if (thoughts.length > 0) {
    for (const th of thoughts) {
      blocks.push(bulleted(th));
    }
  }
  blocks.push(emptyParagraph());

  blocks.push(heading3("What Went Well", "green_background"));
  blocks.push(italic("Reflect on the day and what you did well"));
  if (wentWell.length > 0) {
    for (const w of wentWell) {
      blocks.push(bulleted(w));
    }
  }
  blocks.push(emptyParagraph());

  blocks.push(heading3("What Could Go Better", "pink_background"));
  blocks.push(italic("Reflect on the day and what you could have done better"));
  if (couldBeBetter.length > 0) {
    for (const c of couldBeBetter) {
      blocks.push(bulleted(c));
    }
  }

  return blocks;
}

// ── Dashboard ──────────────────────────────────────────
function renderDashboard() {
  console.clear();
  const today = new Date();
  const dirtyMark = dirty ? " *" : "";
  console.log(`\n  \u{1F4C5} ${formatDate(today)}${dirtyMark}\n`);

  console.log(
    "  \u2500\u2500 Top Priorities \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500",
  );
  for (let i = 0; i < 3; i++) {
    const val = priorities[i] || "(empty)";
    console.log(`  ${i + 1}. ${val}`);
  }

  console.log(
    "\n  \u2500\u2500 Other Tasks \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500",
  );
  if (tasks.length === 0) {
    console.log("  (none yet)");
  } else {
    for (const t of tasks) {
      console.log(`  \u2022 ${t}`);
    }
  }

  console.log(
    "\n  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
  );
  console.log("  [p] Set/edit priorities    [t] Add/edit tasks");
  console.log("  [r] Reorder priorities     [w] Reflect");
  console.log("  [h] Add thought            [s] Save to Notion");
  console.log("  [q] Quit\n");
}

// ── Menu actions ───────────────────────────────────────
async function editPriorities(rl) {
  console.clear();
  console.log(
    "\n  \u2500\u2500 Set/Edit Priorities \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
  );
  console.log("  (Enter to keep current, or type new value)\n");

  for (let i = 0; i < 3; i++) {
    const current = priorities[i] || "";
    const display = current || "(empty)";
    const answer = await ask(rl, `  Priority ${i + 1} [${display}]: `);
    const trimmed = answer.trim();
    if (trimmed && trimmed !== current) {
      priorities[i] = trimmed;
      dirty = true;
    }
  }
}

async function editTasks(rl) {
  let inSubmenu = true;
  while (inSubmenu) {
    console.clear();
    console.log(
      "\n  \u2500\u2500 Add/Edit Tasks \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
    );
    if (tasks.length === 0) {
      console.log("  (no tasks yet)\n");
    } else {
      for (let i = 0; i < tasks.length; i++) {
        console.log(`  ${i + 1}. ${tasks[i]}`);
      }
      console.log();
    }
    console.log("  [a] Add new  [e] Edit existing  [d] Delete  [b] Back\n");

    const choice = (await ask(rl, "  > ")).trim().toLowerCase();

    if (choice === "a") {
      let adding = true;
      while (adding) {
        const text = (await ask(rl, "  New task: ")).trim();
        if (text) {
          tasks.push(text);
          dirty = true;
        }
        const more = (await ask(rl, "  Add another? (y/n): "))
          .trim()
          .toLowerCase();
        if (more !== "y") adding = false;
      }
    } else if (choice === "e" && tasks.length > 0) {
      const num = parseInt(await ask(rl, "  Edit task #: "), 10);
      if (num >= 1 && num <= tasks.length) {
        const current = tasks[num - 1];
        const replacement = (await ask(rl, `  New text [${current}]: `)).trim();
        if (replacement && replacement !== current) {
          tasks[num - 1] = replacement;
          dirty = true;
        }
      } else {
        console.log("  Invalid number.");
        await ask(rl, "  Press Enter to continue...");
      }
    } else if (choice === "d" && tasks.length > 0) {
      const num = parseInt(await ask(rl, "  Delete task #: "), 10);
      if (num >= 1 && num <= tasks.length) {
        tasks.splice(num - 1, 1);
        dirty = true;
      } else {
        console.log("  Invalid number.");
        await ask(rl, "  Press Enter to continue...");
      }
    } else if (choice === "b") {
      inSubmenu = false;
    }
  }
}

async function reorderPriorities(rl) {
  console.clear();
  console.log(
    "\n  \u2500\u2500 Reorder Priorities \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
  );
  for (let i = 0; i < 3; i++) {
    const val = priorities[i] || "(empty)";
    console.log(`  ${i + 1}. ${val}`);
  }
  console.log("\n  Swap two positions (e.g. '1 3')");
  console.log("  Or press Enter to go back.\n");

  const input = (await ask(rl, "  > ")).trim();
  if (!input) return;

  const parts = input.split(/\s+/).map(Number);
  if (parts.length === 2 && parts.every((n) => n >= 1 && n <= 3 && !isNaN(n))) {
    const [a, b] = parts;
    const temp = priorities[a - 1];
    priorities[a - 1] = priorities[b - 1];
    priorities[b - 1] = temp;
    dirty = true;
  } else {
    console.log("  Invalid input. Use two numbers like '1 3'.");
    await ask(rl, "  Press Enter to continue...");
  }
}

// ── Full page render ───────────────────────────────────
// highlights: { section: "well"|"better"|"thoughts", indices: number[] }[]
function renderFullPage(rl, highlights = []) {
  console.clear();
  const today = new Date();
  console.log(`\n  \u{1F4C5} ${formatDate(today)}\n`);

  // Build a lookup: section -> Set of highlighted indices
  const hlMap = {};
  for (const h of highlights) {
    hlMap[h.section] = new Set(h.indices);
  }

  const hl = (text, section, idx) => {
    const colors = { well: BG_GREEN, better: BG_MAGENTA, thoughts: BG_YELLOW };
    if (hlMap[section] && hlMap[section].has(idx)) {
      return `${colors[section]} ${text} ${RESET}`;
    }
    return text;
  };

  // Top Priorities
  console.log(
    `  ${DIM}\u2500\u2500 Top Priorities \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${RESET}`,
  );
  for (let i = 0; i < 3; i++) {
    const val = priorities[i] || `${DIM}(empty)${RESET}`;
    console.log(`  ${i + 1}. ${val}`);
  }

  // Other Tasks
  console.log(
    `\n  ${DIM}\u2500\u2500 Other Tasks \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${RESET}`,
  );
  if (tasks.length === 0) {
    console.log(`  ${DIM}(none yet)${RESET}`);
  } else {
    for (const t of tasks) {
      console.log(`  \u2022 ${t}`);
    }
  }

  // Random Thoughts
  console.log(
    `\n  ${DIM}\u2500\u2500 Random Thoughts \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${RESET}`,
  );
  if (thoughts.length === 0) {
    console.log(`  ${DIM}(none yet)${RESET}`);
  } else {
    for (let i = 0; i < thoughts.length; i++) {
      console.log(`  \u2022 ${hl(thoughts[i], "thoughts", i)}`);
    }
  }

  // What Went Well
  console.log(
    `\n  ${DIM}\u2500\u2500 What Went Well \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${RESET}`,
  );
  if (wentWell.length === 0) {
    console.log(`  ${DIM}(none yet)${RESET}`);
  } else {
    for (let i = 0; i < wentWell.length; i++) {
      console.log(`  \u2022 ${hl(wentWell[i], "well", i)}`);
    }
  }

  // What Could Go Better
  console.log(
    `\n  ${DIM}\u2500\u2500 What Could Go Better \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${RESET}`,
  );
  if (couldBeBetter.length === 0) {
    console.log(`  ${DIM}(none yet)${RESET}`);
  } else {
    for (let i = 0; i < couldBeBetter.length; i++) {
      console.log(`  \u2022 ${hl(couldBeBetter[i], "better", i)}`);
    }
  }

  console.log();
}

// ── Reflect ────────────────────────────────────────────
async function reflect(rl) {
  console.clear();
  console.log(
    "\n  \u2500\u2500 Reflect \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
  );
  console.log("  [w] What went well");
  console.log("  [b] What could go better");
  console.log("  [a] Both");
  console.log("  [q] Back\n");

  const choice = (await ask(rl, "  > ")).trim().toLowerCase();
  if (choice === "q") return;

  const newHighlights = [];

  if (choice === "w" || choice === "a") {
    console.log("\n  What went well? (Enter blank line when done)\n");
    let adding = true;
    const startIdx = wentWell.length;
    while (adding) {
      const text = (await ask(rl, "  + ")).trim();
      if (!text) {
        adding = false;
      } else {
        wentWell.push(text);
        dirty = true;
      }
    }
    if (wentWell.length > startIdx) {
      const indices = [];
      for (let i = startIdx; i < wentWell.length; i++) indices.push(i);
      newHighlights.push({ section: "well", indices });
    }
  }

  if (choice === "b" || choice === "a") {
    console.log("\n  What could go better? (Enter blank line when done)\n");
    let adding = true;
    const startIdx = couldBeBetter.length;
    while (adding) {
      const text = (await ask(rl, "  + ")).trim();
      if (!text) {
        adding = false;
      } else {
        couldBeBetter.push(text);
        dirty = true;
      }
    }
    if (couldBeBetter.length > startIdx) {
      const indices = [];
      for (let i = startIdx; i < couldBeBetter.length; i++) indices.push(i);
      newHighlights.push({ section: "better", indices });
    }
  }

  if (newHighlights.length > 0) {
    renderFullPage(rl, newHighlights);
    await ask(rl, "  Press Enter to continue...");
  }
}

// ── Add thought ────────────────────────────────────────
async function addThought(rl) {
  console.clear();
  console.log(
    "\n  \u2500\u2500 Add Thought \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n",
  );
  console.log("  Enter your thoughts (blank line when done)\n");

  const startIdx = thoughts.length;
  let adding = true;
  while (adding) {
    const text = (await ask(rl, "  + ")).trim();
    if (!text) {
      adding = false;
    } else {
      thoughts.push(text);
      dirty = true;
    }
  }

  if (thoughts.length > startIdx) {
    const indices = [];
    for (let i = startIdx; i < thoughts.length; i++) indices.push(i);
    renderFullPage(rl, [{ section: "thoughts", indices }]);
    await ask(rl, "  Press Enter to continue...");
  }
}

async function saveToNotion() {
  console.log("\n  \u23F3 Saving to Notion...");
  await clearPageContent(pageId);
  await notion.blocks.children.append({
    block_id: pageId,
    children: buildBlocks(),
  });
  dirty = false;
  console.log("  \u2705 Saved!");
  await new Promise((r) => setTimeout(r, 800));
}

// ── Main ───────────────────────────────────────────────
async function main() {
  const page = await findTodayPage();
  if (!page) {
    console.log("\n\u274C No page found for today's date in Notion.");
    console.log(
      "   Make sure a page exists with today's date in the database.\n",
    );
    process.exit(1);
  }
  pageId = page.id;

  // Read existing content
  const existing = await readPageContent(pageId);
  for (let i = 0; i < 3; i++) {
    priorities[i] = existing.priorities[i] || "";
  }
  tasks = existing.tasks;
  thoughts = existing.thoughts;
  wentWell = existing.wentWell;
  couldBeBetter = existing.couldBeBetter;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let running = true;
  while (running) {
    renderDashboard();
    const choice = (await ask(rl, "  > ")).trim().toLowerCase();

    switch (choice) {
      case "p":
        await editPriorities(rl);
        break;
      case "t":
        await editTasks(rl);
        break;
      case "r":
        await reorderPriorities(rl);
        break;
      case "w":
        await reflect(rl);
        break;
      case "h":
        await addThought(rl);
        break;
      case "s":
        await saveToNotion();
        break;
      case "q":
        if (dirty) {
          const confirm = (
            await ask(rl, "  You have unsaved changes. Quit anyway? (y/n): ")
          )
            .trim()
            .toLowerCase();
          if (confirm !== "y") break;
        }
        running = false;
        break;
    }
  }

  rl.close();
  console.clear();
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
