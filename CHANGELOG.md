# Changelog

All notable user-facing changes to dsbot-addons are documented in this file.
The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- **Todolist:** replaced live group-chat summary injection with silent host-side `Capture to To-do` (`记入待办`) via `ctx.llm`, backed by zero-dependency `node:sqlite` (`todos.sqlite`) with structured snapshots, evidence-grounded validation + 1-shot repair, state-aware `done` mapping, and a left-side one-click resume action (`mode: "queue"`).

## [0.1.0] - 2026-11-26

### Added

- **Sidebar Enhance:** readable collapsed-sidebar session and section pills, aggregate status badges, a synchronized 12-color palette, smart ranking, and responsive sidebar controls.
- **Group Tree:** native group actions to fork and merge rooms, with a SQLite-backed lineage ledger, fine-line indented lineage views, cycle and depth protection, and review-first layered merges.
- **Todolist:** a session-scoped todo flyout with persistent CAS writes, deletion undo, and single-flight group progress summaries that allow up to 180 seconds for a reply.
- **Engineering foundation:** a shared dependency-free browser client builder with reproducibility checks and source maps, isolated `node:test` coverage, bilingual documentation, and local demo assets for all three plugins.
