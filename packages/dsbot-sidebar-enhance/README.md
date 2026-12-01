# dsbot-sidebar-enhance

> Keep every collapsed ds-bot session recognizable with a live name pill, then add group colors, aggregate status badges, smart ranking, and responsive controls without replacing the host UI.

<p align="center">
  <a href="../../CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.1.0-blue?style=flat-square" alt="Version 0.1.0"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-green?style=flat-square" alt="Apache-2.0 license"></a>
  <a href="./plugin/package.json"><img src="https://img.shields.io/badge/dependencies-none-339933?style=flat-square" alt="No runtime dependencies"></a>
</p>

[Install](#install) · [Features](#features) · [FAQ](#faq) · [dsbot-addons](../../README.md) · English · [中文](./README.zh-CN.md)

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-group-pill-spring.gif" alt="Session pill uses a damped spring to fold and unfold beside the avatar rail" width="640">
</p>

## Install

Requires ds-bot 0.3.x on DSH Web. From this package's parent directory (`packages/` in the repository), mount the plugin into the web profile:

```bash
dsh plugin --profile web add file:./dsbot-sidebar-enhance/plugin
```

Reload DSH Web. The Cordis entry id is `dsbot-sidebar-enhance`; verify the plugin in the profile's plugin list or logs rather than relying on a machine-local helper script.

## Features

### Session and section pills

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Always-on session pill** | Shows the current session name beside the collapsed avatar rail and follows scrolling and resizing. | Appears only while the sidebar is collapsed. |
| **Section pills** | Turns blank section separators into named, color-outlined pills with session counts. | Uses existing host sections. |
| **Damped spring** | Plays a bounded fold/unfold animation before forwarding the original click. | Host rebuilding does not lose the click. |
| **Native section menu** | Opens the host's own section menu on right-click or a narrow-screen long press. | No replacement menu is created. |
| **Aggregate badges** | Collapsed section pills aggregate unread, awaiting-answer, and awaiting-approval states from their members. | States remain distinct in grayscale. |

### Colors and membership

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **12-color palette** | Presents twelve section colors in two rows, including the host palette and six additional colors. | Open a section's native menu. |
| **Cross-client synchronization** | Stores extended colors in plugin-owned JSON behind a revision/CAS API, with a browser cache for immediate rendering. | The host's five-color field is not overloaded. |
| **Stable outlines and dots** | Restores outlines after host rebuilds and supplies wide-screen dots for added colors. | Uses host theme tokens and existing DOM. |
| **Hide unpinned** | Adds hide/show actions for unpinned sessions to desktop and narrow-screen section menus. | The host still owns membership state. |

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-group-pill-palette12.gif" alt="Section menu shows twelve synchronized colors and the selected outline" width="640" loading="lazy">
</p>

More demonstrations: [aggregate badges](../../docs/images/sidebar-enhance/se-badge-trio.gif) · [output waveform](../../docs/images/sidebar-enhance/se-pill-ecg-wave.gif) · [color rules](../../docs/images/sidebar-enhance/se-color-rules.png) · [hide unpinned](../../docs/images/sidebar-enhance/se-group-pill-hide-unpinned.gif).

### Ranking and wide-screen controls

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Smart ranking** | Orders sessions by pinned, unread, awaiting answer, awaiting approval, then ordinary state. | Ranking can be switched in Settings; grouped sections keep independent queues. |
| **Section layout** | Moves Ungrouped after named sections, gives it a visible head, and draws a pinned divider when needed. | Applies to collapsed and expanded layouts. |
| **Action flyout** | Opens New group, Search, and New session from the collapsed footer. | Each action calls the host operation. |
| **Output waveform** | Replaces the ordinary working badge with a flowing line under the active pill. | Runs only while the session is generating. |

<p align="center">
  <img src="../../docs/images/sidebar-enhance/se-func-float.gif" alt="Collapsed sidebar footer opens native new group, search, and new session actions" width="640" loading="lazy">
</p>

### Scroll corners and focus float

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Four scroll corners** | Four always-visible corner buttons sit on the collapsed control column: list top and bottom on the left, previous and next group head on the right. Each corner paints two edges only, so the marks stay triangles without a hypotenuse. | Always visible in both layouts; the expanded layout places them inside the native footer row and keeps the session list height unchanged. |
| **Group-head jumps** | Previous and next stop at the nearest section head above or below the current scroll position and never wrap around. | A corner disables itself when no head is reachable in that direction. |
| **Focus float** | Right-click a session row and choose Float in Focus to lift it into a free-floating rail-shaped panel beside the sidebar; the panel keeps the host's section heads and name pills rather than a bespoke list. | The source row is hidden while floating and returns when moved back. |
| **Float survives collapse** | The float is a body-level fixed layer, so collapsing the whole sidebar leaves it on screen and still switchable. | Left offset tracks the sidebar edge and locks to 10px once the sidebar is gone. |
| **Float geometry** | Two settings control vertical position (10–90% of the viewport) and maximum height (10–90%); the rendered height follows the content, so few groups never leave a hollow panel. | Both values are clamped so the panel can never leave the 10–90% band. |

### Settings page

| Feature | Behavior | Trigger / boundary |
| --- | --- | --- |
| **Add-ons entry** | The plugin registers one settings entry named `dsbot-addons` and renders its sections as tabs inside that page. | Sibling plugins can append a tab through `window.__dsbotAddonsRegisterTab`; the entry stays a single settings section. |
| **In-page groups** | Ranking, the focus float, and its two sliders are separate cards in the same page. | Cards inherit the host page width and never set their own maximum. |
| **Section rows in menus** | Context menus list at most six sections (adjustable 4–10) and scroll the rest; only the section list scrolls, so "Move to new section…" and the actions below keep their place. | Applies to every session and agent menu; menus with fewer sections than the cap stay exactly as the host draws them. |

## Data and API boundary

| Resource | Purpose |
| --- | --- |
| `data/dsbot-sidebar-enhance/section-colors.json` in the web profile | Revisioned extended section colors, written atomically by the host plugin. |
| `GET /api/dsbot-sidebar-enhance/section-colors` | Read the current revision and complete color map. |
| `PUT /api/dsbot-sidebar-enhance/section-colors` | Set or clear one color with an explicit actor header and current revision. |
| Browser `dsh-sidebar-enhance:*`, `dsh-sidebar-rank:*`, `dsh-title-pill:state` keys | Existing client preferences, caches, and ranking state. |

Writes use `rev` compare-and-swap; a stale revision returns HTTP 409. Routes are registered through the authenticated DSH connection service. The plugin never edits ds-bot's own data files.

## FAQ

**Why is the session pill missing?**

Collapse the sidebar, confirm that `dsbot-sidebar-enhance` is enabled in the web profile, and reload the client. The pill is intentionally unavailable in the expanded layout.

**Do added colors overwrite ds-bot's section color?**

No. The six added colors live in the plugin's separate store and browser cache. The host's own color choices retain their native behavior.

**Why did a color update report a conflict?**

Another client saved first. Read the latest revision and retry the same set or clear operation; the browser client performs this replay.

**Can the always-on pill be disabled?**

No separate pill toggle is provided. Disable the plugin to remove its UI. Ranking has its own Settings switch.

## More plugins

This package belongs to [dsbot-addons](../../README.md). See the root guide for the other independently installable plugins.

## Development

Author browser changes in `src/client/`; `plugin/lib/client.js` and `client.js.map` are generated artifacts. From the repository root, use `npm run build` and `npm run check` with the shared builder described in [Contributing](../../CONTRIBUTING.md). Host behavior and ranking are covered by `npm test`.

## License

[Apache License 2.0](../../LICENSE), the same license as the repository.
