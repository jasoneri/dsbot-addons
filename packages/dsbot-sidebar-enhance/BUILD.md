# Browser client build

`plugin/lib/client.js` and `plugin/lib/client.js.map` are generated from the
33 files in `src/client/`. Do not edit either generated file.

## Layout

```
packages/dsbot-sidebar-enhance/
  src/client/             Ordered browser source segments
  plugin/lib/client.js    Concatenated browser client
  plugin/lib/client.js.map Line-level source map with embedded source text
  plugin/lib/index.js    Authenticated host API and color persistence
  plugin/cordis.patch.yml Host registration and profile-owned dataPath
scripts/build-client.mjs  Shared zero-dependency repository builder
```

Run from the repository root:

```bash
node scripts/build-client.mjs --pkg dsbot-sidebar-enhance
node scripts/build-client.mjs --pkg dsbot-sidebar-enhance --check
node --check packages/dsbot-sidebar-enhance/plugin/lib/index.js
node --check packages/dsbot-sidebar-enhance/plugin/lib/client.js
```

The same builder supports `--all`. With neither `--pkg` nor `--all`, it builds
every package that has a `src/client` directory. It uses only Node.js built-in
modules. The plugin's `npm run build` and `npm run check` commands delegate to
the same script.

Output lines are prefixed with `BUILD_OK`, `BUILD_UNCHANGED`,
`BUILD_CHECK_OK`, or `BUILD_FAIL` and include `pkg=dsbot-sidebar-enhance`.
`--check` compares both generated files byte-for-byte; a missing or stale
client or map exits with status 1.

## Segment contract

- JavaScript segment files are concatenated in lexicographic filename order.
- Every file starts with `// @segment: <name>` on its first line. The builder
  validates and removes that declaration; no header, separator, wrapper, or
  `sourceMappingURL` comment is added.
- The combined source remains inside the existing `__ModuleLoader__.load`
  factory. Split only at top-level boundaries: declarations in one segment are
  visible to subsequent segments.
- The builder validates input and checks the combined JavaScript with
  `new Function` before writing anything.
- The v3 source map uses `sourceRoot: "../../src/client/"`, names each segment
  in `sources`, and embeds its complete original text in `sourcesContent`.
  Its line mappings account for the removed declaration, trailing newlines,
  and empty segment bodies.

The map is intentionally not linked from the client, preserving the exact
plain-concatenation output. Consumers can load `client.js.map` explicitly.
`--check` treats the map as a required artifact, not an optional supplement.

## Segments

| File | Responsibility |
| --- | --- |
| `00-header.js` | Module loader, persistent keys, shared markers, and observer filters |
| `10-pill-layer.js` | Pill overlay constants and inline digit glyphs |
| `20-spring.js` | Fold animations, optimistic transitions, and badge fades |
| `21-flip-clamp.js` | Host FLIP displacement clamp |
| `30-menu-entry.js` | Native section menu integration and rail renaming |
| `40-wide-menu.js` | Gesture-gated menu mount observation |
| `45-ws-merge.js` | Coalescing of repeated host change notifications |
| `46-gesture-menu.js` | Long-press recognition and touch compatibility events |
| `47-shared-attrs.js` | Wave and ungrouped-head markers |
| `48-pill-overlay.js` | Overlay ownership, tracking, and scroll listeners |
| `49-badge-kit.js` | Status icons and pill construction |
| `50-text-form.js` | Section pill labels and host count lookup |
| `55-section-dots.js` | Wide section dots and folded pill synchronization |
| `57-sec-agg.js` | Folded-section aggregate status badges |
| `60-color-rules.js` | Host-rebuild-safe section color styles |
| `61-shared-row.js` | Shared section and row predicates |
| `62-section-waves.js` | Ungrouped ordering, section waves, and fallback heads |
| `65-func-float.js` | Rail actions flyout and pill positioning |
| `66-signal-read.js` | Persistent unread and pending-answer signals |
| `68-color-store.js` | Local color cache and per-pass snapshots |
| `70-color-palette.js` | Color reconciliation and synchronized host storage |
| `75-hide-unpinned.js` | Section membership and native menu dismissal |
| `80-menu-palette.js` | Extended palette and section menu items |
| `85-css.js` | Scoped styles, animations, and lifecycle counters |
| `90-rank.js` | Pure ranking core, DOM ranking, and settings integration |
| `95-apply.js` | Ordered setup, synchronization passes, and disposal |
| `99-footer.js` | Module exports and loader closure |

## Lifecycle

`apply()` creates a shared pass core, runs the entries in `SE_REGISTRARS`, and
returns a disposer. Setup order is significant: ranking and styles initialize
before the first pass, then input capture and observation attach. An individual
setup failure is isolated so the remaining layers can still mount.

Disposers run in reverse order, followed by ownership-aware DOM cleanup. Shared
styles and overlays must survive an HMR replacement until its outgoing fibre
releases them; the last fibre restores host methods and removes plugin DOM.
