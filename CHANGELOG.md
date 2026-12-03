# Changelog

All notable user-facing changes to dsbot-addons are documented in this file.
The project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Components:** the `dsbot-addons` settings page lists all three components with live switches; switching a component off removes its interface, styles, and listeners immediately, and switching it back on mounts it again without a reload.
- **Sidebar Enhance:** four always-visible scroll corners on the collapsed control column (list top and bottom, previous and next group head), each painted as a two-edge triangle.
- **Sidebar Enhance:** Float in Focus lifts any session row into a free-floating rail-shaped panel that keeps the host section heads and name pills, survives collapsing the whole sidebar, and follows two settings for vertical position and maximum height.
- **Sidebar Enhance:** the settings entry is now a single `dsbot-addons` page whose sections render as tabs, so sibling plugins can append their own tab.
- **Sidebar Enhance:** context menus list at most six sections and scroll the rest; the cap is adjustable between four and ten rows in settings, and the section list scrolls on its own so "Move to new section…" and the actions below keep their place.

### Changed

- **Packaging:** the three components ship as one `dsbot-addons` plugin installed once. Every existing route and data path is preserved, so current profiles keep their data without migration.
- **Host entries:** DSH loads the package as four Cordis entries: the `dsbot-addons` shell plus `dsbot-addons/sidebar-enhance`, `dsbot-addons/group-tree`, and `dsbot-addons/todolist`; the Components tab marks a component as disabled in the DSH host when its entry is not loaded and keeps it unmounted.
- **Components:** closing a component entry in the DSH profile now removes its interface from open pages immediately, without a reload, through the live component-events stream.
- **Group Tree:** the fork and merge context-menu actions now share one row of two half-width buttons (fork left, merge right) when the room has a parent; without a parent the menu keeps the single fork row.
- **Todolist:** group-chat summaries no longer pause the live room; instead the plugin silently distills group breakpoints into captured snapshots that can be resumed with one click.

## [0.1.0] - 2026-11-26

### Added

- **Sidebar Enhance:** readable collapsed-sidebar session and section pills, aggregate status badges, a synchronized 12-color palette, smart ranking, and responsive sidebar controls.
- **Group Tree:** native group actions to fork and merge rooms, with a SQLite-backed lineage ledger, fine-line indented lineage views, cycle and depth protection, and review-first layered merges.
- **Todolist:** a session-scoped todo flyout with persistent CAS writes, deletion undo, and single-flight group progress summaries that allow up to 180 seconds for a reply.
- **Engineering foundation:** a shared dependency-free browser client builder with reproducibility checks and source maps, isolated `node:test` coverage, bilingual documentation, and local demo assets for all three plugins.
