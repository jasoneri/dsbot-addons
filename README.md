<div align="center">

# dsbot-addons

<p>
<a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
</p>

[Plugins](#plugins) · [Quick start](#quick-start) · [Contributing](./CONTRIBUTING.md) · English · [中文](./README.zh-CN.md)


Based on [DS-Bot](https://github.com/Fei-Craft/DS-Bot)  

</div>

## Plugins

### dsbot-sidebar-enhance

https://gist.github.com/user-attachments/assets/0c4da172-7988-48b3-90dd-658947d547ae

[Features and installation](./packages/dsbot-sidebar-enhance/README.md)

### dsbot-group-tree

<p align="center">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231305034_group-tree.webp" alt="Indented fine-line lineage tree with native group navigation"  height="230">
</p>

Fork a group into a child room, inspect its ancestry, and merge each layer back through a review-first flow. SQLite owns the lineage; native host components own the interface.

[Features and installation](./packages/dsbot-group-tree/README.md)

### dsbot-todolist

<p align="left">
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231100986_todolist-summary-btn.png" alt="Session-scoped todo flyout beside the top bar" loading="lazy" height="230"> 
  <img src="https://img-cgs.101114105.xyz/file/_else/dsbot-addons/1796231225545_todolist.webp" alt="Session-scoped todo flyout beside the top bar"  height="230" loading="lazy">
</p>

Capture and complete todos in a session-isolated flyout, undo deletions, silently distill group-chat breakpoint snapshots, and resume work with one click.

[Features and installation](./packages/dsbot-todolist/README.md)

## Quick start

1. Install and open ds-bot with its DSH Web profile.
2. Choose a plugin above and follow its standalone installation guide. Each uses `dsh plugin --profile web add file:./<package>/plugin` from its package's parent directory.
3. Reload the web interface and use the plugin's documented entry point.

### Install with an AI agent

Copy this prompt to your coding agent (Claude Code, Codex, Antigravity, or a DSH bot):

```text
Clone this repository locally (or use the current checkout), confirm Node.js >= 22 and the `dsh` CLI are available, and read the plugin READMEs under `packages/` (`dsbot-sidebar-enhance`, `dsbot-group-tree`, `dsbot-todolist`). Ask which plugins to install if not specified, then `cd packages` and install each chosen plugin into the `web` profile with `dsh plugin --profile web add file:./<package>/plugin` without modifying ds-bot itself. Confirm the plugins are registered in the web profile and tell me how to reload DSH Web.
```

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
