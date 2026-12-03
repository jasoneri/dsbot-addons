# Contributing to dsbot-addons

[中文](./CONTRIBUTING.zh-CN.md) · English

Thank you for improving the DSH Web user layer. Keep changes focused, reproducible, and safe for both the host and personal profile data.

## Ground rules

- Use DSH's public plugin interfaces. Do not patch ds-bot, edit its installed files, or depend on private host implementation details.
- Keep the plugin's three components free of runtime npm dependencies. The shared build tooling uses Node.js built-ins only.
- Never commit credentials, session contents, personal paths, or machine-local helper commands. Tests must use temporary directories or mocks and must not read a personal DSH profile.
- Preserve documented storage keys, data paths, APIs, browser DOM contracts, and existing user-facing behavior unless a change explicitly intends and documents a compatibility change.
- Add or update tests for changes in behavior. Update user-facing documentation in the same change.

## Repository layout

```text
lib/
  index.js                 Root host orchestrator and route registration
  components/              Host modules: sidebar-enhance, group-tree, todolist
  client.js                Generated single browser bundle
src/client/
  shell/                   Unified settings shell and component switches
  sidebar-enhance/         Ordered segments (also group-tree/, todolist/)
scripts/build-client.mjs   Single-bundle zero-dependency builder
test/                      Isolated node:test suites
```

Host modules in `lib/components/` are maintained directly. Browser clients are different: edit `src/client/<component>/*.js`, not the generated `lib/client.js` or `client.js.map`. Segments run in lexicographic filename order within one component closure; each begins with `// @segment: <name>` and must split only at a top-level boundary.

The build flow is:

```text
src/client/*.js -> scripts/build-client.mjs -> lib/client.js + client.js.map
```

Do not hand-edit generated output or resolve a generated-file conflict independently of its sources.

`package.json` exposes the three component entries as subpath exports (`./sidebar-enhance`, `./group-tree`, `./todolist`); `cordis.patch.yml` registers the shell and those three as four Cordis entries.

## Development workflow

1. Use Node.js 22 or newer. No `npm install` is required.
2. Make one coherent source, test, and documentation change.
3. Regenerate affected browser artifacts and verify the repository from its root:

   ```bash
   npm run build
   npm run check
   npm test
   ```

`npm run check` compares the generated client and source map against a fresh build; stale or missing artifacts fail. The test runner uses `node --test test/*.test.mjs`. Tests for persistence use `mkdtemp`, clean up after themselves, and exercise public exports or a minimal mocked Cordis context rather than a real profile.

For installation instructions and component behavior, use the root README. The root builder remains authoritative for the browser bundle.

## Documentation and demos

- Maintain `README.md` / `README.zh-CN.md` and `CONTRIBUTING.md` / `CONTRIBUTING.zh-CN.md` as symmetric pairs. Preserve section order, commands, links, and factual claims across languages.
- The root README is the single installation and behavior reference for all three components. Give an exact installation working directory and command.
- Host demo assets externally over HTTPS and link them from the READMEs. Video demos such as WebM cannot render inline on GitHub, so present them as clickable badges. Do not embed private hosts or screenshots containing personal data. Images need meaningful alt text, explicit width, and lazy loading except for the first demonstration.
- Update [CHANGELOG.md](./CHANGELOG.md) with user-visible results, not internal task names or implementation chronology.

## Commits

Use `<type>(<scope>): <English subject>` for a package change, or `<type>: <English subject>` for repository-wide work.

- Types: `feat`, `fix`, `refactor`, `perf`, `docs`, `style`, `test`, `build`, `ci`, `chore`, `revert`.
- Scope, when present, is `dsbot-*`, or one of `shell`, `sidebar-enhance`, `group-tree`, `todolist`, `scripts`.
- Write both subject and body in English (imperative mood, printable ASCII subject at most 72 characters, no trailing period, and zero Chinese/CJK text).
- Refer to another commit by subject rather than a short hash. Do not include local working-material paths in commit messages.
- Reserve Git tags strictly for SemVer releases (`vX.Y.Z`, annotated `chore(release): vX.Y.Z`); do not create iteration, stage, or checkpoint tags.
- `Merge`, `Revert`, `fixup!`, `squash!`, and `amend!` messages are accepted by the optional local hook.

The zero-dependency `.githooks/commit-msg` and `.githooks/pre-push` scripts validate English Conventional Commits and SemVer release tags. To enable hooks and the message template locally, point Git's `core.hooksPath` at `.githooks` and `commit.template` at `.githooks/commit-template`; the scripts themselves perform no installation or configuration changes.

### Assigned identities

Project maintainers dispatch commit identity by assigned `dsbot` role type. Do not substitute an unrelated personal or tool-provided identity. Before committing, explicitly select the identity assigned to your role:

```bash
git -c user.name=<assigned-role> -c user.email=<assigned-role-email> commit
```

Role-to-address assignments and history normalization material are maintained privately in the untracked working area; do not publish addresses or local rule paths in the source tree.

## Agent working boundaries

Agent specifications, probes, verification evidence, and other working material belong in untracked `.trellis/`, not in the source tree. Public engineering rules for agents are summarized in [AGENTS.md](./AGENTS.md).

## Review checklist

- Source changes and generated artifacts agree; `npm run check` passes.
- `npm test` passes without accessing a personal profile.
- Both language versions and any linked assets were updated together.
- No secrets, personal absolute paths, private endpoints, or internal worklogs were introduced.
- The commit follows the assigned identity and English Conventional Commit rules.
