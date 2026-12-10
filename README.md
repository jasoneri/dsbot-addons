<div align="center">

# dsbot-addons

<p>
<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.4.9--0.1.0-blue?style=flat-square" alt="Version 0.4.9-0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
</p>

Sidebar enhancements and companion addons for [DS-Bot](https://github.com/Fei-Craft/DS-Bot).  
Badge version aligns with <a href="https://github.com/Fei-Craft/DS-Bot"><img src="https://img.shields.io/badge/base-DS--Bot%20v0.4.9-4D6BFE?style=flat-square" alt="Based on DS-Bot v0.4.9"></a>

English · [中文](./README.zh-CN.md)

</div>

## Components at a glance

Install **dsbot-addons** once, then enable or disable any component live in **Settings → dsbot-addons**:

| Component | Default | Entry point | What it adds | Storage | Jump |
| --- | --- | --- | --- | --- | --- |
| **Sidebar Enhance** | Enabled | Collapsed rail & expanded sidebar | Always-on name pills, 12 section colors, aggregate badges, status ranking, scroll corners & Focus Float | `data/dsbot-sidebar-enhance/` | [Details](#sidebar-enhance) |
| **Group Tree** | Enabled | Group context menu & info panel | Fork sub-groups with optional LLM briefs, fine-line SQLite ancestry tree, preview-first layered merge | `bot/dsbot-group-tree.sqlite` | [Details](#group-tree) |
| **Todolist** | Enabled | Top-bar checklist & group composer menu | Session-isolated todo flyout, deletion undo, silent breakpoint capture, one-click `@admin` resume | `data/dsbot-todolist/todos.sqlite` | [Details](#todolist) |

## Components

### Sidebar Enhance

https://gist.github.com/user-attachments/assets/0c4da172-7988-48b3-90dd-658947d547ae

Keep every collapsed session recognizable with live name pills, extend sections to a 12-color synced palette, rank queues by urgency, and pin frequent groups into a surviving Focus Float rail.

- **Pills, aggregate badges & waveforms** — Shows active session and section pills in collapsed mode, aggregates unread/awaiting states on folded sections, and replaces working badges with a flowing output waveform.
- **12-color synced palette & focus hygiene** — Extends the host's 5 section colors to 12 synced via atomic CAS JSON, adds hide/show actions for unpinned sessions, and caps right-click section rows (`4–10`).
- **Smart ranking, scroll corners & Focus Float** — Sorts queues (`pinned › unread › awaiting answer › awaiting approval`), places 4 corner jump triangles, and lifts chosen groups into an adjustable (`10–90%`) floating rail.

<details>
<summary>All Sidebar Enhance behaviors & boundaries</summary>

| Feature | Behavior | Boundary |
| --- | --- | --- |
| **Always-on session & section pills** | Tracks the active row beside the collapsed avatar rail and turns blank section dividers into labeled, color-outlined pills with damped spring clicks. | Active only while collapsed; forwards clicks to native host controls. |
| **Aggregate state badges** | Collapsed section pills summarize unread, awaiting-answer, and awaiting-approval states across members. | States stay visually distinct in grayscale. |
| **Extended 12-color palette** | Adds 6 colors inside the native section menu and syncs across clients with browser first-frame cache. | Never overloads ds-bot's own 5-color field. |
| **Paired section move row** | Replaces the native stacked up/down items with one row of paired half-width buttons that reorder sections without closing the menu; rapid clicks stay ordered, boundary hits disable the used button, and the sidebar scrolls the moved group to the top. | Native move items are hidden by marking, never removed; the section counter only appears where the menu overlaps the list. |
| **Smart ranking & layout** | Orders grouped and ungrouped queues independently by urgency and moves Ungrouped after named sections. | Toggleable in the Sidebar Enhance tab; falls back to native order when disabled. |
| **Four scroll corners & Focus Float** | Adds top/bottom/prev-section/next-section jump triangles and extracts frequent groups into a body-level floating rail that survives sidebar collapse. | Extracted rows hide cleanly in place and return immediately when restored or disabled. |
| **Signal-only collapse curtain** | Folds consecutive intermediate bot chatter and tool-progress events in group chats into a muted inline divider that expands/collapses in place, synced via Settings and a group-header toggle. | Always keeps user messages, media/files/receipts, `ask_user`/approval cards, turn-final bot replies, live streams, and unclassifiable items; restores DOM tracelessly when disabled. |
| **Ambient drop-to-room** | Dragging images, files, or text onto Focus Float capsules, collapsed section pills, or sidebar rows highlights the drop target and opens a 1-line inline compose bar to deliver silently via `/api/bot` with a top confirmation toast and one-click jump. | Never switches the active conversation or alters scroll position; cancels cleanly on `Esc` or outside click and tears down all drag listeners on dispose. |

</details>

### Group Tree

<p align="center">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231305034_group-tree.webp" alt="Indented fine-line lineage tree with native group navigation" height="230">
</p>

Fork a group chat into a scoped child room, browse its ancestry in a native fine-line tree, and merge findings back layer by layer—with SQLite WAL as the sole lineage truth.

- **Paired context-menu actions** — Adds **Fork** before the native Delete row, switching to side-by-side **Fork** and **Merge** half-width buttons whenever SQLite records a parent.
- **Transactional fork & optional briefing** — Reads the parent room, drafts an optional background summary via `ctx.llm`, creates the child room, copies selected memory, and rolls back created artifacts if any step fails.
- **Preview-first layered merge** — Walks from leaf to parent in preview mode by default; writing changes requires explicit add/supersede/discard decisions and conflict approvals.

<details>
<summary>All Group Tree behaviors & boundaries</summary>

| Feature | Behavior | Boundary |
| --- | --- | --- |
| **Fork workflow** | Opens a native-styled goal dialog, creates the child room, records the edge in SQLite `edges`, writes a human-readable notice, and opens the new room. | Rejects invalid requests before creation; rolls back room, edge, and files on failure. |
| **SQLite ancestry ledger** | Uses WAL mode, busy timeout, cycle/depth guards, and per-request connection cleanup. | Room notices and memory files are never read as parent-child truth. |
| **Fine-line tree view** | Renders an indented hierarchy inside the native group panel using host UI classes and room deep links. | Childless root rooms do not show empty clutter cards. |
| **Layered merge** | Prechecks each direct-parent hop from leaf toward root without writing until explicitly confirmed. | Inherited parent entries are protected from automatic overwrite. |

</details>

### Todolist

<p align="left">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231100986_todolist-summary-btn.png" alt="Top-bar checklist button beside the native ds-bot pill" height="230" loading="lazy">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231225545_todolist.webp" alt="Session-scoped todo flyout adding, completing, and resuming items" height="230" loading="lazy">
</p>

Manage per-session checklists in a responsive flyout, silently capture group breakpoints into evidence-grounded snapshots, and resume work with `@admin` in one click.

- **Session-isolated SQLite CAS flyout** — Places a checklist trigger beside the top bar, enforcing 50 Unicode code points per item, deletion undo, and optimistic `rev` concurrency replay.
- **Silent Capture to To-do** — Distills at most one actionable item (`done: false` for pending decisions/blockers, `done: true` for completed milestones) via `ctx.llm` without pausing bots or posting into chat.
- **One-click `@admin` resume** — Attaches a resume action (`Shift+Click` for immediate send) that dispatches a typed handoff packet via `/api/bot` without altering `room.goal`.
- **Three-line receipt & five replies** — Every expanded todo shows the original words, where it is stuck, and the reply it asks for, plus accept, resume, complete, reword, and drop-with-undo actions; showing the receipt writes nothing on its own.

<details>
<summary>All Todolist behaviors & boundaries</summary>

| Feature | Behavior | Boundary |
| --- | --- | --- |
| **Scope & concurrency** | Keys todos by active session (`global` when unselected) in `data/dsbot-todolist/todos.sqlite` (`scopes`, `todos`, `todo_contexts`). | Stale HTTP `409` responses re-fetch once and replay the user intent cleanly. |
| **Input & undo boundaries** | Trims and validates 1–50 Unicode code points, up to 200 items and 64 KiB per write. | Undo buffer stays strictly ephemeral per active session and panel open lifetime. |
| **Out-of-band capture** | Single-flight per scope with quoted evidence validation and at most one bounded repair pass. | Never mutates live room messages or `room.goal`; safe while bots are mid-turn. |
| **Resume tracking** | `POST /api/dsbot-todolist/resume-mark` records `{id, requestId}` and increments `resumeCount`. | Never modifies item text, completion state, or item `rev`. |

</details>

## Quick start

Requires Node.js 22+ and [DS-Bot](https://github.com/Fei-Craft/DS-Bot) on DSH Web. Zero runtime npm dependencies.

1. Add the unified plugin from a published package or directly from this repository root:

   ```bash
   # From npm (when published)
   dsh plugin --profile web add dsbot-addons

   # Or from a local checkout root
   dsh plugin --profile web add file:.
   ```

2. Reload DSH Web (or start `dsh web`) and open **Settings → dsbot-addons**.
3. Keep all three enabled, or turn off individual components at any time without restarting DSH.

### Install with an AI agent

Copy this prompt to Claude Code, Codex, Antigravity, or a DS-Bot session:

```text
Clone or inspect this `dsbot-addons` repository, confirm Node.js >= 22 and the `dsh` CLI are available, and install the root package into the `web` profile with `dsh plugin --profile web add file:.` without modifying ds-bot or DSH core files. If I previously installed `dsbot-sidebar-enhance`, `dsbot-group-tree`, or `dsbot-todolist`, ask before removing those `v0.1.0` entries while keeping profile data intact. Confirm `dsbot-addons` is registered in the `web` profile, run `npm run check && npm test`, and tell me how to open Settings -> dsbot-addons after reloading DSH Web.
```

## Enabling, disabling & configuring components

### Web UI (live, no restart)

Open **Settings → dsbot-addons** to switch any component on or off immediately, or configure component options inside its dedicated tab. Disabling a component unmounts its UI observers and host routes cleanly while keeping saved colors, lineage graphs, and todos untouched on disk.

The **Components** tab applies each switch immediately: turning a component off disposes its child Cordis fiber and removes its DOM, styles, and listeners, and turning it back on mounts a fresh fiber, with no DSH restart. A component mounts only while its user switch is on and its DSH host entry is loaded. The first frame renders from `localStorage["dsbot-addons:components"]` so the page does not flicker, then reconciles with the server.

### DSH host entries (`cordis.patch.yml`)

The package registers four Cordis entries. The shell entry owns the settings page, the switch API, and the single browser bundle; each component entry owns its own routes and data:

| Cordis id | Package name | Owns | Data paths |
| --- | --- | --- | --- |
| `dsbot-addons` | `dsbot-addons` | Settings page, Components tab and switches, `GET\|PUT /api/dsbot-addons/components`, browser bundle | `data/dsbot-addons/components.json` |
| `dsbot-sidebar-enhance` | `dsbot-addons/sidebar-enhance` | Section colors and synchronized settings | `data/dsbot-sidebar-enhance/{section-colors,settings}.json` |
| `dsbot-group-tree` | `dsbot-addons/group-tree` | Fork, merge, and the SQLite lineage ledger | `bot/memory`, `bot/dsbot-group-tree.sqlite` |
| `dsbot-todolist` | `dsbot-addons/todolist` | Session todos and breakpoint capture | `data/dsbot-todolist/todos.json` |

A profile may load only part of this set. When a component entry is absent, its **Components** row shows **Disabled in DSH host**, stays unmounted, and its switch is unavailable; the saved user switch applies again once the entry is loaded. If the host status cannot be read, the client keeps the saved switches authoritative and mounts components normally.

## Upgrading from v0.1.0 standalone plugins

`v0.1.0` shipped `dsbot-sidebar-enhance`, `dsbot-group-tree`, and `dsbot-todolist` as three separate packages sharing the same routes and storage locations. Remove those package names first so the combined entries do not conflict with `dsbot-addons`, then add the unified plugin:

```bash
dsh plugin --profile web remove dsbot-sidebar-enhance dsbot-group-tree dsbot-todolist
dsh plugin --profile web add file:.
```

Your existing `data/dsbot-sidebar-enhance/*.json`, `bot/dsbot-group-tree.sqlite`, and `data/dsbot-todolist/todos.sqlite` files remain in place and load automatically.

## Data, API & host boundary

<details>
<summary>Authenticated HTTP routes and profile-owned storage paths</summary>

All routes register through `ctx.connection.fetch.register` (enforcing DSH `admit()` cookie authentication) inside each component's Cordis child lifecycle. **ds-bot's own `state.json` and session streams are never edited.**

`GET /api/dsbot-addons/components` needs no actor. `PUT` requires a non-empty `X-Dsbot-Addons-Actor` header: a missing or blank header returns `400`, an unknown component key or a non-boolean value returns `400`, and a stale `rev` returns `409`. A successful write increments `rev` and atomically replaces `data/dsbot-addons/components.json`.

`GET /api/dsbot-addons/components/events` streams the same state as `text/event-stream` (`no-store`). On connect it sends one `event: snapshot` frame, then a fresh frame whenever a host component entry mounts or unmounts and whenever another tab changes a switch; each `data` field carries `{rev, components, hostActive}`. The browser applies those frames in place, so components mount or unmount without a reload.

| Scope | Resource / Route | Purpose |
| --- | --- | --- |
| **Core** | `data/dsbot-addons/components.json` · `GET\|PUT /api/dsbot-addons/components` · `GET /api/dsbot-addons/components/events` | Stores runtime component enable/disable switches with atomic CAS writes; the events route streams snapshots. |
| **Sidebar Enhance** | `data/dsbot-sidebar-enhance/{section-colors,settings}.json` · `GET\|PUT /api/dsbot-sidebar-enhance/{section-colors,settings}` | Syncs extended 12-color section palette and 8 UI preferences (`rev` 409 conflict guard). |
| **Group Tree** | `bot/dsbot-group-tree.sqlite` · `POST /api/dsbot-group-tree/{fork,merge,tree}` | WAL SQLite `edges` ledger and transactional fork/preview/merge workflows. |
| **Todolist** | `data/dsbot-todolist/todos.sqlite` · `GET\|PUT /api/dsbot-todolist/todos` · `POST /api/dsbot-todolist/{capture,resume-mark}` | WAL SQLite per-session items, silent breakpoint snapshots, and resume telemetry. |

</details>

## FAQ

**Can I use only Todolist or Group Tree without Sidebar Enhance?**

Yes. Keep the `dsbot-addons` shell entry installed and switch off **Sidebar Enhance** under **Settings → dsbot-addons** (or leave the `dsbot-addons/sidebar-enhance` entry unloaded in `cordis.patch.yml`). Its observers and routes unload while the settings page and other two components continue running.

**Will disabling a component delete my todos, section colors, or group lineage?**

No. Disabling only unmounts active UI and HTTP handlers. Re-enabling immediately restores access to your existing SQLite databases and JSON stores.

## Development

Development requires Node.js 22+ with no dependency installation step:

```bash
npm run build   # Regenerate lib/client.js and lib/client.js.map from src/client/
npm run check   # Verify generated artifacts match source segments byte-for-byte
npm test        # Run isolated host, storage, hook, and doc-symmetry suites
```

See [Contributing](./CONTRIBUTING.md) for module layout, client segment boundaries, English Conventional Commit rules, and [Changelog](./CHANGELOG.md) for user-visible releases.

## Related links

- [DS-Bot](https://github.com/Fei-Craft/DS-Bot) — the host multi-agent platform these components extend.
- [DeepSeekRuntime (DSH)](https://github.com/deepseek-ai/deepseek-harness) — plugin runtime, Cordis loader, and client module system.
- [Contributing](./CONTRIBUTING.md) · [中文贡献指南](./CONTRIBUTING.zh-CN.md)

## License

[Apache License 2.0](./LICENSE) — all components and repository tooling.
