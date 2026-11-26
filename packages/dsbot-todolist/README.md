# dsbot-todolist

> A session-scoped todo flyout for ds-bot: capture and complete work, undo a deletion, and ask the group admin for one progress summary—all backed by plugin-owned JSON.

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-scoped%20JSON-339933?style=flat-square" alt="Scoped JSON storage"></a>
</p>

[Install](#install) · [Features](#features) · [FAQ](#faq) · [dsbot-addons](../../README.md) · English · [中文](./README.zh-CN.md)

<p align="center">
  <img src="../../docs/images/todolist/todolist-flyout.gif" alt="Top-bar checklist button opens the current session's todo flyout" width="640">
</p>

## Install

Requires ds-bot 0.3.x on DSH Web. The Cordis and npm package identity is `dsbot-todolist`. From this package's parent directory (`packages/` in the repository):

```bash
dsh plugin --profile web add file:./dsbot-todolist/plugin
```

Reload DSH Web and confirm `dsbot-todolist` in the web profile. Each session's todos are stored separately beneath `data/dsbot-todolist/`; no build or dependency installation is needed before installation.

## Features

### Panel and entries

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Top-bar entry** | Places a checklist icon beside the native pill, adapting its position on narrow layouts. | Available in the DSH Web top bar. |
| **Responsive flyout** | Opens a desktop flyout or narrow-screen bottom drawer with native dialog semantics. | Outside click closes the panel. |
| **Session isolation** | Uses the current host session as the scope, with `global` only when no session is selected. | Switching sessions reloads state and clears transient undo data. |
| **50-codepoint text** | Trims and validates at most 50 Unicode code points, not UTF-16 code units. | Input, client rendering, and host validation use the same limit. |
| **Readable rows** | Provides checkboxes, two-line labels, expandable full text, deletion, and a separate completed area. | Completion and expansion remain scoped to the selected session. |

### Editing and summaries

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Inline composer** | Grows from one to four lines; Enter adds an item and reveals the new row. | A failed request preserves the in-progress input and shows an error. |
| **Undo delete** | Restores an accidentally deleted item from a scope-bound ephemeral buffer. | Closing the panel or changing sessions discards the buffer. |
| **CAS and replay** | Sends full `{rev, items}` replacements and increments revision only on success. | A stale 409 causes one re-fetch and replay of the same intent on the same scope. |
| **Single-flight summary** | Adds Summarize group progress to the composer menu and sends one `@管理员` request with the finalized prompt. | Repeated clicks cannot start overlapping runs. |
| **180-second reply window** | Polls for the admin reply for up to 180 seconds, without an automatic timed resend. | A timeout is shown as a failure; a valid `- 无进展` reply adds no todos. |
| **Parsed, traceable items** | Tolerates formatting, strips meta-narration, keeps supported progress entries, and marks their source. | Source information remains available as an accessibility label. |

<p align="center">
  <img src="../../docs/images/todolist/todolist-composer-undo.gif" alt="Composer adds a todo with Enter and an accidental deletion is undone in place" width="640" loading="lazy">
</p>

## Data and write contract

| Resource | Rule |
| --- | --- |
| `data/dsbot-todolist/todos.json` in the web profile | Legacy base path; an existing single-scope file is migrated once with a timestamped backup. |
| `data/dsbot-todolist/scopes/<scope>.json` | Current isolated state for each session or the `global` fallback. |
| `GET /api/dsbot-todolist/todos?scope=<key>` | Read the current in-memory revision and items for one scope. |
| `PUT /api/dsbot-todolist/todos?scope=<key>` | Replace a scope with `{rev, items}` and an explicit non-empty `X-Dsbot-Todolist-Actor` header. |
| Validation limits | Up to 200 items and 64 KiB per request; safe scope keys and item ids; at most 50 code points per item. |
| Durability | Atomic file replacement completes before a successful PUT response. A stale revision returns HTTP 409. |

The route uses the authenticated DSH connection service. Writes within each scope are serialized, while different scopes keep independent stores and revision counters. The plugin never writes ds-bot room state or memory files.

## FAQ

**Where are todos stored?**

Under `data/dsbot-todolist/scopes/` in the web profile. The filename is the current session scope, or `global.json` if no session is selected.

**What happens when two browser windows edit concurrently?**

The stale write receives 409. The client reads the latest revision and replays its original intent once, rather than silently discarding either update.

**Why did the summary finish without adding anything?**

`- 无进展` means there is no completed progress to record. Formatting or content that fails validation is also not converted into todos.

**Why did the summary stop waiting?**

A single run waits at most 180 seconds for an admin reply. It does not resend automatically at an intermediate timeout; inspect the visible error and start a new request if needed.

**Can I undo a deletion after changing sessions?**

No. Undo is intentionally ephemeral and tied to the scope and panel lifetime in which the deletion occurred.

## More plugins

This package belongs to [dsbot-addons](../../README.md). See the root guide for the other independently installable plugins.

## Development

Browser sources live in `src/client/`; the shared root builder produces `plugin/lib/client.js` and its map. Run `npm run build`, `npm run check`, and `npm test` from the repository root. See [Contributing](../../CONTRIBUTING.md) for source boundaries and isolated test requirements.

## License

[Apache License 2.0](../../LICENSE), the same license as the repository.
