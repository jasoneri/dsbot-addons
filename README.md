<div align="center">

# dsbot-addons

User-layer plugins for ds-bot on DSH Web: clearer sidebars, connected group rooms, and session-scoped todos.

<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
<a href="./package.json"><img src="https://img.shields.io/badge/Node.js-%E2%89%A522-339933?style=flat-square" alt="Node.js 22 or newer"></a>

[Plugins](#plugins) · [Quick start](#quick-start) · [Contributing](./CONTRIBUTING.md) · English · [中文](./README.zh-CN.md)

</div>

Three independently installable plugins extend ds-bot through DSH's user layer, without editing the ds-bot installation.

- **Zero host intrusion.** Each plugin uses its own host modules, browser client, and profile patch; ds-bot remains untouched.
- **Self-contained delivery.** Every `plugin/` directory contains its ready-to-install ESM host, browser bundle, manifest, and profile patch.
- **Isolated data.** Plugin data stays in its documented profile-owned location. Development and tests use temporary storage, never a personal profile.

## Plugins

### dsbot-sidebar-enhance

<p align="center">
  <img src="./docs/images/sidebar-enhance/se-group-pill-spring.gif" alt="Session pill folds and unfolds beside the collapsed sidebar" width="640">
</p>

Keep collapsed sessions recognizable with name and group pills, aggregate unread/answer/approval badges, smart ranking, and a 12-color palette synchronized across browser clients.

[Features and installation](./packages/dsbot-sidebar-enhance/README.md)

### dsbot-group-tree

<p align="center">
  <img src="./docs/images/group-tree/group-tree-lineage.gif" alt="Indented fine-line lineage tree with native group navigation" width="640" loading="lazy">
</p>

Fork a group into a child room, inspect its ancestry, and merge each layer back through a review-first flow. SQLite owns the lineage; native host components own the interface.

[Features and installation](./packages/dsbot-group-tree/README.md)

### dsbot-todolist

<p align="center">
  <img src="./docs/images/todolist/todolist-flyout.gif" alt="Session-scoped todo flyout beside the top bar" width="640" loading="lazy">
</p>

Capture and complete todos in a session-isolated flyout, undo deletions, and request a single-flight group progress summary with a reply window of up to 180 seconds.

[Features and installation](./packages/dsbot-todolist/README.md)

## Quick start

1. Install and open ds-bot with its DSH Web profile.
2. Choose a plugin above and follow its standalone installation guide. Each uses `dsh plugin --profile web add file:./<package>/plugin` from its package's parent directory.
3. Reload the web interface and use the plugin's documented entry point.

## Development and verification

Development requires Node.js 22 or newer; no dependency installation is needed. From the repository root:

```bash
npm run build
npm run check
npm test
```

`npm run build` regenerates each browser client and source map from `packages/*/src/client/` using the shared `scripts/build-client.mjs`. `npm run check` verifies that committed artifacts match their sources; `npm test` runs isolated host and pure-function tests.

See [Contributing](./CONTRIBUTING.md) for the source layout, generated-artifact discipline, commit format, and bilingual documentation rules. User-facing changes are recorded in the [Changelog](./CHANGELOG.md).

## Related links

- [ds-bot](https://github.com/Fei2411/DS-Bot) — the host project these plugins extend.
- [DSH documentation](https://github.com/nicepkg/dsh) — DSH project and plugin environment.
- [Contributing](./CONTRIBUTING.md) · [中文贡献指南](./CONTRIBUTING.zh-CN.md)

## License

All three packages and the repository tooling are licensed under [Apache License 2.0](./LICENSE).
