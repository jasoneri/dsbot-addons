# Changelog

All notable user-facing changes to dsbot-addons are documented in this file.
The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Sidebar Enhance: a paired up/down move row inside the section context menu reorders groups without closing the menu, keeps rapid clicks in order, and scrolls the moved group to the top of the sidebar list.
- Sidebar Enhance: Workspace Lens lets you save hidden sections, Focus Float rooms, and an optional default room as named presets in Settings and switch between them atomically from a sidebar capsule.
- Sidebar Enhance: Signal-Only Collapse Curtain adds a Settings switch and group-header toggle that folds intermediate bot chatter and tool progress between deterministic anchors (user messages, media/files/receipts, `ask_user`/approval cards, turn-final bot replies, and live streams) into an inline expandable divider.
- Sidebar Enhance: Ambient Drop-to-Room highlights Focus Float capsules, collapsed section pills, and sidebar rows on dragover, opens a 1-line inline compose bar on drop to stage attachments and send silently through `/api/bot` without switching rooms or disturbing scroll, and shows a top confirmation toast with a one-click jump action.
- Todolist: every expanded todo now shows a three-line plain-language receipt (original words, where it is stuck, and the suggested reply) with a five-button reply strip: accept, resume, complete, reword, or drop with undo. Showing the receipt writes nothing on its own.

## [0.1.0] - 2026-12-05

First unified milestone release (`0.4.6_0.1.0`, aligned with DS-Bot `v0.4.6`).

### Added

- **Unified package & live component switches:** ships `sidebar-enhance`, `group-tree`, and `todolist` in one zero-dependency `dsbot-addons` plugin loaded as four Cordis entries, with a tabbed **Settings → dsbot-addons** view, atomic CAS `components.json` persistence, and real-time SSE host-liveness sync.
- **Sidebar Enhance:** collapsed-rail session and section pills with spring animations, aggregate state badges, flowing output waveforms, a CAS-synced 12-color section palette, urgency status ranking, four always-visible scroll corners, section focus hiding/unread suppression, menu row cap (`4–10`), and a persistent Focus Float rail (`10–90%` Y position and max height).
- **Group Tree:** paired context-menu actions (`Fork` / `Merge`), transactional sub-group creation with optional `ctx.llm` background briefs, a WAL SQLite `edges` lineage tree with cycle and depth guards, and preview-first layered merges.
- **Todolist:** session-isolated WAL SQLite checklist flyout with 50-code-point validation, ephemeral deletion undo, silent out-of-band breakpoint capture via `ctx.llm`, and one-click `@admin` resume tracking.
- **Engineering foundation:** dependency-free browser bundle builder (`npm run build` / `npm run check`) with source maps, isolated `node:test` coverage, bilingual documentation, and English Conventional Commit / SemVer release hooks.
