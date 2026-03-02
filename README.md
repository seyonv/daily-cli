# daily-cli

Menu-driven daily planning CLI that syncs with Notion.

```
  📅 March 2, 2026 (Mon)

  ── Top Priorities ─────────────────────
  1. Ship feature X
  2. Review PRs
  3. (empty)

  ── Other Tasks ────────────────────────
  • Reply to emails
  • Update docs

  ──────────────────────────────────────

  [p] Set/edit priorities    [t] Add/edit tasks
  [r] Reorder priorities     [w] Reflect
  [h] Add thought            [s] Save to Notion
  [q] Quit
```

## Prerequisites

- Node.js 18+
- A Notion account

## Notion Setup

1. Go to [notion.so/my-integrations](https://www.notion.so/my-integrations) and create a new integration. Copy the **Internal Integration Token**.
2. Create a Notion database with a **Date** property (type: date).
3. Click the `•••` menu on the database page → **Connections** → add your integration.
4. Create a page in the database with today's date — the CLI will read/write its content.

## Install

```bash
git clone <repo-url> && cd daily-cli
npm install
cp .env.example .env
```

Fill in `.env` with your Notion token and database ID, then:

```bash
npm link
```

Now you can run `daily` from anywhere.

## Commands

| Key | Action                                         |
| --- | ---------------------------------------------- |
| `p` | Set or edit your top 3 priorities              |
| `t` | Add, edit, or delete tasks                     |
| `r` | Reorder priorities (swap two positions)        |
| `w` | Reflect — log what went well / could go better |
| `h` | Add a random thought                           |
| `s` | Save everything to Notion                      |
| `q` | Quit (warns if unsaved changes)                |

## Notion Page Structure

The CLI reads and writes five sections as H3 headings:

| Heading                  | List Type     | Description                                |
| ------------------------ | ------------- | ------------------------------------------ |
| **Top Priorities**       | Numbered list | Your top 3 priorities for the day          |
| **Other Tasks**          | Bulleted list | Additional tasks after priorities are done |
| **Random Thoughts**      | Bulleted list | Ideas, notes, future tasks                 |
| **What Went Well**       | Bulleted list | End-of-day positive reflections            |
| **What Could Go Better** | Bulleted list | End-of-day improvement notes               |

## License

MIT
