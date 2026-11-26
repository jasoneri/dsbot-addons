# dsbot-group-tree

> Fork a ds-bot group into a child room, see its lineage in a fine-line native view, and merge it back one layer at a time—with SQLite as the only machine-readable ancestry.

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/storage-SQLite%20WAL-003B57?style=flat-square" alt="SQLite WAL lineage storage"></a>
</p>

[Install](#install) · [Features](#features) · [FAQ](#faq) · [dsbot-addons](../../README.md) · English · [中文](./README.zh-CN.md)

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-fork-popup.png" alt="Native group menu opens a fork dialog with a goal for the child room" width="640">
</p>

## Install

Requires ds-bot 0.3.x on DSH Web, with Node.js SQLite support. From this package's parent directory (`packages/` in the repository):

```bash
dsh plugin --profile web add file:./dsbot-group-tree/plugin
```

Reload DSH Web and confirm the `dsbot-group-tree` entry in the web profile. The plugin creates `bot/dsbot-group-tree.sqlite` lazily on the first lineage operation; installation does not read or modify a personal profile.

## Features

### Fork

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Native menu action** | Adds Fork sub-group chat immediately before the native Delete action. | Only compatible group menus are extended; existing actions remain. |
| **Goal dialog** | Collects the child room's purpose and submits the parent id and goal. | Empty or invalid requests are rejected before room creation. |
| **Transactional workflow** | Reads the parent, creates the child through ds-bot, records the edge, writes a human-readable notice, copies selected memory, and drafts the goal. | A later failure rolls back the created room, edge, and owned files. |
| **Automatic navigation** | Opens the new room and settles the native narrow-screen drawer. | Runs after a successful fork. |

### Lineage

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **SQLite ledger** | Uses one `edges` table with WAL, a busy timeout, a versioned schema, and per-request connection cleanup. | Notices, room records, and sidecar files are never lineage sources. |
| **Safe ancestry** | Walks parent links with explicit cycle and depth limits. | Invalid graphs return stable error codes instead of truncated truth. |
| **Fine-line tree** | Renders a compact indented hierarchy with thin guide lines and ordinary native text rows. | Uses native UI classes and host theme tokens without parallel custom controls. |
| **Settings and panel views** | Shows children in native settings cards and an ancestry panel with room deep links. | Childless groups do not receive an empty lineage card. |

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-lineage.gif" alt="Fine-line indented ancestry rows navigate through native group views" width="640" loading="lazy">
</p>

### Merge

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Parent-aware action** | Shows Merge sub-group back only when SQLite reports a parent. | Root rooms do not receive the action. |
| **Layered preview** | Walks from leaf to root, prechecks each direct-parent merge, and reports progress per layer. | Preview is the default and writes nothing. |
| **Review before writing** | Add, supersede, and discard decisions are explicit; conflicting changes require a complete signature and configured environment gate. | Missing approvals or a failing gate stop the merge before parent memory changes. |
| **Protected inherited entries** | Entries inherited during fork are not automatically restored by a merge. | Applying a merge is limited to the child's direct parent. |

<p align="center">
  <img src="../../docs/images/group-tree/group-tree-merge.gif" alt="Layer-by-layer merge preview and review of child room memory" width="640" loading="lazy">
</p>

## Data and API boundary

| Resource | Purpose |
| --- | --- |
| `bot/dsbot-group-tree.sqlite` in the web profile | The sole parent-child lineage ledger; uses WAL and the `edges` table. |
| `POST /api/dsbot-group-tree/fork` | Create a child room and its lineage edge with rollback on failure. |
| `POST /api/dsbot-group-tree/tree` | Read children, ancestry, and the leaf-to-root merge projection. |
| `POST /api/dsbot-group-tree/merge` | Preview or apply a direct-parent merge with explicit decisions. |
| `bot/memory` in the web profile | Room memory accessed through existing host operations and fixed merge paths. |

Exactly these three POST routes are registered through the authenticated DSH connection service. ds-bot continues to own room state; this plugin does not edit `state.json` or provide a general-purpose host API proxy. Business failures use an `ok:false` envelope with a stable `error.code`.

## FAQ

**Why is there no fork action in a menu?**

Confirm the plugin is enabled and that the native group menu contains its Delete action. Incompatible menus are deliberately left unchanged.

**Why is merge unavailable for a room?**

The room must have a parent in the SQLite ledger. Names and notices do not create lineage.

**Does every merge write immediately?**

No. Preview is the default. Applying changes requires explicit decisions, a direct-parent target, required signatures for conflicts, and the configured gate used by the deployment environment.

**Will uninstalling delete lineage or todos inside the rooms?**

The plugin does not automatically remove its SQLite database or room memory on uninstall. Back up profile data before any manual deletion.

## More plugins

This package belongs to [dsbot-addons](../../README.md). See the root guide for the other independently installable plugins.

## Development

Browser source segments live in `src/client/` and build into `plugin/lib/client.js` plus its source map. Run `npm run build`, `npm run check`, and `npm test` from the repository root. See [Contributing](../../CONTRIBUTING.md) for generated-artifact and isolation rules.

## License

[Apache License 2.0](../../LICENSE), the same license as the repository.
