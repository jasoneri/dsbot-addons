# dsbot-todolist

> A session-scoped todo flyout for ds-bot: capture group progress or pending-decision breakpoints into structured snapshots, resume work with one click, and undo deletions—all backed by plugin-owned SQLite.

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-SQLite%20(node%3Asqlite)-339933?style=flat-square" alt="SQLite storage via node:sqlite"></a>
</p>

[Install](#install) · [Features](#features) · [FAQ](#faq) · [dsbot-addons](../../README.md) · English · [中文](./README.zh-CN.md)

<p align="center">
  <img src="../../docs/images/todolist/todolist-flyout.gif" alt="Top-bar checklist button opens the current session's todo flyout" width="640">
</p>

## Install

Requires ds-bot 0.3.x+ on DSH Web (Node.js 22+). The Cordis and npm package identity is `dsbot-todolist`. From this package's parent directory (`packages/` in the repository):

```bash
dsh plugin --profile web add file:./dsbot-todolist/plugin
```

Reload DSH Web and confirm `dsbot-todolist` in the web profile. All scopes and capture snapshots are stored beneath `data/dsbot-todolist/todos.sqlite`; no build or dependency installation is needed before installation.

## Features

### Panel and entries

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Top-bar entry** | Places a checklist icon beside the native pill, adapting its position on narrow layouts. | Available in the DSH Web top bar. |
| **Responsive flyout** | Opens a desktop flyout or narrow-screen bottom drawer with native dialog semantics. | Outside click closes the panel. |
| **Session isolation** | Uses the current host session as the scope, with `global` only when no session is selected. | Switching sessions reloads state and clears transient undo data. |
| **50-codepoint text** | Trims and validates at most 50 Unicode code points, not UTF-16 code units. | Input, client rendering, and host validation use the same limit. |
| **Readable rows** | Provides checkboxes, left-side resume buttons, two-line labels, snapshot cards, deletion, and a separate completed area. | Completion, snapshots, and expansion remain scoped to the selected session. |

### Capture and resume

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Inline composer** | Grows from one to four lines; Enter adds an item and reveals the new row. | A failed request preserves the in-progress input and shows an error. |
| **Undo delete** | Restores an accidentally deleted item from a scope-bound ephemeral buffer. | Closing the panel or changing sessions discards the buffer. |
| **CAS and replay** | Sends full `{rev, items}` replacements and increments revision only on success. | A stale 409 causes one re-fetch and replay of the same intent on the same scope. |
| **Capture to To-do** | Adds `Capture to To-do` to the composer menu and silently calls the room admin's model via `ctx.llm` on the host. | Never posts into the live group chat; produces at most 1 item per click. |
| **State-aware priority** | Prioritizes plain-text pending decisions and mid-work breakpoints (`done: false`) over completed deliverables (`done: true`). | Validates grounded evidence quotes with at most 1 bounded repair pass. |
| **One-click resume** | Adds a left-side resume button on each undone item with a 1-line confirmation bar (`Shift+Click` for direct send). | Queues a typed handoff packet to `@admin` via `/api/bot` `send` without touching `room.goal`. |

<p align="center">
  <img src="../../docs/images/todolist/todolist-composer-undo.gif" alt="Composer adds a todo with Enter and an accidental deletion is undone in place" width="640" loading="lazy">
</p>

## Data and write contract

| Resource | Rule |
| --- | --- |
| `data/dsbot-todolist/todos.sqlite` in the web profile | Single WAL SQLite database (`scopes`, `todos`, `todo_contexts`) derived beside `config.dataPath`; existing `scopes/*.json` files are imported once and archived. |
| `GET /api/dsbot-todolist/todos?scope=<key>` | Read the current revision and 8-field items for one scope; optional `withContext=1` adds top-level `contexts`. |
| `PUT /api/dsbot-todolist/todos?scope=<key>` | Replace a scope with `{rev, items}` and an explicit non-empty `X-Dsbot-Todolist-Actor` header. |
| `POST /api/dsbot-todolist/capture?scope=<key>` | Run single-flight out-of-band capture on the host and atomically persist 0 or 1 item with its snapshot and watermark. |
| `POST /api/dsbot-todolist/resume-mark?scope=<key>` | Record `{id, requestId}` and increment `resumeCount` without bumping `rev` or editing item text. |
| Durability and limits | `BEGIN IMMEDIATE` WAL transactions; up to 200 items and 64 KiB per PUT; safe scope/id grammar; at most 50 code points per item; stale revision returns HTTP 409. |

All routes use the authenticated DSH connection service. Writes are serialized inside SQLite transactions while scopes keep independent revision counters. The plugin never writes ds-bot room state or memory files.

## FAQ

**Where are todos and snapshots stored?**

In `data/dsbot-todolist/todos.sqlite` inside the web profile. Existing legacy `todos.json` and `scopes/*.json` files are migrated once automatically with timestamped backups.

**What happens when two browser windows edit concurrently?**

The stale write receives 409. The client reads the latest revision and replays its original intent once, rather than silently discarding either update.

**Does Capture to To-do pause running bots or post into the group chat?**

No. Capture runs silently on the host via `ctx.llm` using the room admin's model (with automatic fallback to the profile default model) and never posts a message or pauses bots.

**Why did a captured item land directly in the Completed section?**

When the captured window ended in a fully completed deliverable with no open blocker or pending decision, it is recorded with `done: true` so it preserves progress without inflating the pending badge.

**Can I undo a deletion after changing sessions?**

No. Undo is intentionally ephemeral and tied to the scope and panel lifetime in which the deletion occurred.

## More plugins

This package belongs to [dsbot-addons](../../README.md). See the root guide for the other independently installable plugins.

## Development

Browser sources live in `src/client/`; the shared root builder produces `plugin/lib/client.js` and its map. Run `npm run build`, `npm run check`, and `npm test` from the repository root. See [Contributing](../../CONTRIBUTING.md) for source boundaries and isolated test requirements.

## License

[Apache License 2.0](../../LICENSE), the same license as the repository.
