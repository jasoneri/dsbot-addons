// @segment: css
const BASE_CSS = [
  ".bt-leftcol [" + OVERLAY_ATTR + "]{position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:0;--tp-ecg:#598c74;--tp-divider:#000}",
  /* Inherit the host's light/dark custom properties rather than maintaining a
   * separate theme switch. Only the status accents need theme-specific values. */
  "body[data-ds-dark-theme] .bt-leftcol [" + OVERLAY_ATTR + "]{--tp-ecg:#79b397;--tp-divider:#fff}",
  /* Alpha-masked waves take their current theme color from this inherited
   * variable; the same mask shape serves both sidebar layouts. */
  ".bt-leftcol{--tp-divider:#000}",
  "body[data-ds-dark-theme] .bt-leftcol{--tp-divider:#fff}",
  ".bt-leftcol [" + SE_UNG_HEAD_ATTR + "]{pointer-events:none}",
  /* Touch hosts enlarge every menu item. Restore compact sizing only for
   * section menus with a color palette; unrelated menus keep native sizing. */
  "@media (hover:none){" +
    ".bt-menu:has(> .bt-menu-colors) button,.bt-menu:has(> .bt-menu-colors) [role=menuitem]{min-height:30px}" +
    ".bt-menu .bt-menu-colors .bt-menu-color-dot{width:16px;height:16px;min-height:16px;border-radius:50%;padding:0}" +
    "}",
  /* Extended colors form two rows of six only in the marked section menu. */
  ".bt-menu-colors[data-se-colors12]{" +
    "display:flex;flex-wrap:wrap;width:126px;gap:6px;align-items:center;justify-content:flex-start}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot{" +
    "width:16px;height:16px;min-height:16px;flex:none;border-radius:50%;padding:0;" +
    "box-sizing:border-box;box-shadow:inset 0 0 0 1px rgba(0,0,0,.28)}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot[data-se-hex]{" +
    "border:0;outline:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.28)}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot[aria-pressed=true]{" +
    "box-shadow:inset 0 0 0 1px rgba(0,0,0,.28),0 0 0 2px var(--bt-ink,CanvasText)}",
  /* Match the host's small color dot between the section chevron and title. */
  ".bt-side:not(.bt-rail) .bt-sec-dot[data-se-hex]{" +
    "display:inline-block;width:6px;height:6px;min-width:6px;border-radius:50%;" +
    "margin:0 6px 0 0;flex:none;vertical-align:middle}",
  /* Real group titles start after a chevron and gap. Margin, rather than
   * padding, aligns the synthetic head's title box to the same boundary. */
  ".bt-sec-head-wrap[" + SE_UNG_HEAD_ATTR + "] .bt-sec-title{margin-left:20px}",
  "@keyframes tpWaveFlow{" +
    "0%{-webkit-mask-position:0 0;mask-position:0 0}" +
    "100%{-webkit-mask-position:40px 0;mask-position:40px 0}}",
  /* Flow-child separator between pinned and ordinary rows. */
  ".bt-side [" + WAVE_ATTR + "]{" +
    "display:block;flex:0 0 6px;width:100%;height:6px;box-sizing:border-box;" +
    "pointer-events:none;opacity:.65;background-color:var(--tp-divider,#000);" +
    "-webkit-mask-image:url(data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2240%22%20height=%226%22%20viewBox=%220%200%2040%206%22%3E%3Cpath%20d=%22M0%203%20Q10%200%2020%203%20T40%203%22%20fill=%22none%22%20stroke=%22white%22%20stroke-width=%221.6%22/%3E%3C/svg%3E);" +
    "-webkit-mask-repeat:repeat-x;-webkit-mask-size:40px 6px;-webkit-mask-position:0 0;" +
    "mask-image:url(data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2240%22%20height=%226%22%20viewBox=%220%200%2040%206%22%3E%3Cpath%20d=%22M0%203%20Q10%200%2020%203%20T40%203%22%20fill=%22none%22%20stroke=%22white%22%20stroke-width=%221.6%22/%3E%3C/svg%3E);" +
    "mask-repeat:repeat-x;mask-size:40px 6px;mask-position:0 0;" +
    "animation:tpWaveFlow 1.4s linear infinite}",
  /* Fixed positioning and host theme variables keep the flyout aligned and
   * visually integrated without introducing a separate color scheme. */
  ".sidebar-func-float{" +
    "position:fixed;display:flex;flex-direction:row;align-items:center;" +
    "gap:8px;padding:4px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:0 4px 16px rgba(0,0,0,.25);" +
    "z-index:30;pointer-events:auto;white-space:nowrap}",
  ".sidebar-func-float .bt-round{flex:none;width:36px;height:36px;min-height:36px;" +
    "padding:0;margin:0;cursor:pointer;color:var(--bt-ink)}",
  ".sidebar-func-float .bt-round:hover{background:var(--bt-hover,transparent)}",
  /* A box-shadow ring preserves subpixel geometry better than border/outline.
   * Named sections receive rings only from the persisted per-section rules;
   * unknown colors never produce a temporary default-colored ring. Higher
   * specificity of those rules is independent of stylesheet insertion order.
   * Expanded pills intentionally overhang the rail and clip their round ends.
   * WAAPI owns all fold movement; CSS transitions would double the animation. */
  ".bt-rail-sec-div .bt-rail-sec-pill{" +
    "position:relative;display:block;box-sizing:border-box;" +
    "flex-shrink:0;width:120px;height:20px;line-height:20px;text-align:center;padding:0;" +
    "border:0!important;outline:0;border-radius:999px;" +
    "background:var(--bt-glass-bg)!important;" +
    "box-shadow:none!important;" +
    "color:var(--bt-ink);font-family:inherit;font-size:13px;font-weight:500;letter-spacing:-0.4px}",
  /* Only the synthetic ungrouped head receives a neutral default ring. */
  ".bt-rail-sec-div[" + SE_UNG_HEAD_ATTR + "] .bt-rail-sec-pill{" +
    "box-shadow:0 0 0 2.5px var(--bt-ink)!important}",
  /* Long-press must open the section menu, not native text selection/callout.
   * Keep normal host click/fold behavior and touch scrolling intact. */
  ".bt-rail-sec-div .bt-rail-sec-pill{" +
    "-webkit-user-select:none;user-select:none;" +
    "-webkit-touch-callout:none;touch-action:manipulation}",
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-label{" +
    "display:block;width:100%;height:100%;box-sizing:border-box;color:currentColor;" +
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:inherit}",
  /* The optional SVG digit presentation needs explicit flex centering. */
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-num{" +
    "display:flex;align-items:center;justify-content:center}",
  /* Static folded position; the spring controls transitions between states. */
  ".bt-rail-sec[data-sec-id] .bt-rail-sec-div .bt-rail-sec-pill{" +
    "transform:translateX(-18px);width:82px}",
  /* Explicitly out-specific the host hover width before inline styles arrive. */
  ".bt-rail-sec-div.bt-rail-sec-div:hover .bt-rail-sec-pill{width:120px}",
  ".bt-rail-sec[data-sec-id] .bt-rail-sec-div:hover .bt-rail-sec-pill{width:82px}",
  /* Keep the badge left edge fixed while the pill width animates. Auto width
   * accommodates multi-digit counts without pushing the badge outside the rail. */
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-count{" +
    "position:absolute;top:-4px;left:" + SE_BADGE_LEFT_PX + "px;z-index:300;" +
    "width:auto;min-width:16px;height:16px;box-sizing:border-box;padding:0 2px;" +
    "display:flex;align-items:center;justify-content:center;" +
    "border-radius:999px;border:2.5px solid #fff;" +
    "background:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "color:#fff;font-family:inherit;font-size:10px;font-weight:700;line-height:1;" +
    "letter-spacing:0;pointer-events:none}",
  ".bt-leftcol [" + PILL_ATTR + "]{" +
    "position:absolute;left:0;top:0;z-index:0;" +
    "display:inline-flex;align-items:center;width:fit-content;height:20px;" +
    "max-width:none;padding:0 6px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "-webkit-backdrop-filter:none;backdrop-filter:none;" +
    "box-shadow:none;" +
    "color:var(--bt-ink,CanvasText);font:inherit;font-size:11px;line-height:1;cursor:default;" +
    "pointer-events:none;box-sizing:border-box;isolation:isolate;" +
    "transition:border-color .2s ease,box-shadow .2s ease}",
  /* Separate stacking levels keep text, status, and ECG predictable. */
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-name{" +
    "position:relative;z-index:40;" +
    "display:inline-block;max-width:4.4em;padding-bottom:1px;vertical-align:middle;" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
    "font-weight:500;letter-spacing:0;line-height:1.35}",
  /* Native row icons remain in the DOM as accessibility/fallback signals. */
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-pin," +
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-dot{display:none}",
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-badge-working{display:none}",
  /* Hide the native alert only after the replacement badge actually exists. */
  ".bt-rail .bt-row[" + ROW_ATTR + "][" + ASK_PLACED_ATTR + "] .bt-badge-alert{display:none}",

  /* Status badges sit outside the pill's top-left corner. */
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group{" +
    "position:absolute;top:-7px;left:-7px;z-index:300;" +
    "display:inline-flex;align-items:center;gap:3px;" +
    "pointer-events:auto}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-pin{" +
    "width:15px;height:15px;flex-shrink:0;order:-1;" +
    "display:flex;align-items:center;justify-content:center;" +
    "color:inherit;pointer-events:none;z-index:50;" +
    "transform:none!important;margin-left:0!important}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-pin svg{width:12px;height:12px;display:block;transform:scaleX(-1);fill:currentColor}",
  /* Shared tilt applies to unread only; ask/approval own tilt in keyframes. */
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > :not(.bt-pill-pin){margin-left:-3px;transform:rotate(-15deg)}",
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{margin-left:-3px;transform:none}",
  /* Visual badge rules are unscoped so the folded-section aggregate layer uses
   * exactly the same icons. Row-specific hit areas remain scoped below. */
  ".bt-unread-btn{" +
    "width:15px;height:15px;flex-shrink:0;filter:none;" +
    "display:flex;align-items:center;justify-content:center;" +
    "transform-origin:center center;" +
    "animation:avatarBreathPulse 2.4s ease-in-out infinite}",
  ".bt-unread-icon{width:16px;height:16px;display:block;overflow:visible}",
  ".bt-unread-icon path," +
  ".bt-unread-icon circle{" +
    "fill:var(--ds-accent,var(--bt-accent,#5865f2));stroke:#fff;stroke-width:2.8px;" +
    "stroke-linejoin:round;stroke-linecap:round;paint-order:stroke fill}",
  /* Distinct shapes distinguish answer and approval without relying on color.
   * Gradient stops use CSS because presentation attributes cannot color-mix. */
  ".bt-ask-btn{" +
    "width:15px;height:15px;flex-shrink:0;" +
    "display:flex;align-items:center;justify-content:center;" +
    "color:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "animation:askCuriousTilt 2.3s cubic-bezier(0.34,1.56,0.64,1) infinite}",
  ".bt-ask-btn.bt-approval-btn{" +
    "animation:sealPressBounce 2.2s cubic-bezier(0.22,1,0.36,1) infinite}",
  ".bt-ask-icon{width:16px;height:16px;display:block;overflow:visible}",
  ".bt-ask-icon .anime-sticker-stroke{" +
    "stroke:#ffffff;stroke-width:3px;" +
    "stroke-linejoin:round;stroke-linecap:round;paint-order:stroke fill}",
  ".bt-ask-icon .ask-spark{" +
    "fill:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "transform-origin:24.5px 6.5px;" +
    "animation:askSparkTwinkle 2.3s ease-in-out infinite}",
  /* Aggregate badges are decorative; only row pills get pointer hit areas. */
  ".bt-leftcol [" + PILL_ATTR + "] .bt-ask-btn{" +
    "pointer-events:auto;z-index:60}",
  ".bt-ask-icon .se-grad-lo{stop-color:color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 72%,#ffffff)}",
  ".bt-ask-icon .se-grad-mid{stop-color:var(--ds-accent,var(--bt-accent,#5865f2))}",
  ".bt-ask-icon .se-grad-hi{stop-color:color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 82%,#000000)}",
  "@keyframes askCuriousTilt{" +
    "0%,100%{transform:rotate(-15deg) translateY(0) scale(1)}" +
    "20%{transform:rotate(-25deg) translateY(-1.4px) scale(1.1)}" +
    "42%{transform:rotate(-8deg) translateY(-0.5px) scale(1.05)}" +
    "62%{transform:rotate(-18deg) translateY(0) scale(1)}}",
  "@keyframes askSparkTwinkle{" +
    "0%,100%{transform:scale(0.85) rotate(0deg);opacity:0.85}" +
    "28%{transform:scale(1.3) rotate(45deg);opacity:1}" +
    "55%{transform:scale(0.95) rotate(90deg);opacity:0.9}}",
  "@keyframes sealPressBounce{" +
    "0%,100%{transform:rotate(-15deg) scale(1);filter:drop-shadow(0 0 0 transparent)}" +
    "15%{transform:rotate(-15deg) scale(0.78) translateY(1.2px);filter:drop-shadow(0 0 0 transparent)}" +
    "32%{transform:rotate(-10deg) scale(1.22) translateY(-1px);filter:drop-shadow(0 0 5px var(--ds-accent,var(--bt-accent,#5865f2)))}" +
    "52%{transform:rotate(-16deg) scale(0.95);filter:drop-shadow(0 0 2px color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 45%,transparent))}}",
  /* Opacity/glow animations never compound with the static icon tilt. */
  "@keyframes avatarBreathPulse{" +
    "0%,100%{opacity:.75;filter:drop-shadow(0 0 0 transparent)}" +
    "50%{opacity:1;filter:drop-shadow(0 0 3px var(--bt-accent,CanvasText))}}",

  /* The working indicator is a compact ECG tab below the title pill. */
  ".bt-leftcol [" + PILL_ATTR + "].tp-working{" +
    "border-bottom:none;border-radius:6px 6px 0 0;padding-bottom:1px;" +
    "box-shadow:none}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-container{" +
    "position:absolute;left:0;right:0;bottom:-6px;height:14px;z-index:30;" +
    "overflow:hidden;pointer-events:none;opacity:.7}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track{" +
    "display:flex;width:200%;height:100%;" +
    "animation:ecgMarqueeFlow 1.6s linear infinite}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track svg{width:50%;height:100%;flex-shrink:0;display:block}",
  ".bt-leftcol [" + PILL_ATTR + "] .ecg-line{" +
    "fill:none;stroke:var(--tp-ecg,#598c74);stroke-width:1.6px;" +
    "stroke-linecap:round;stroke-linejoin:round;filter:none}",
  "@keyframes ecgMarqueeFlow{0%{transform:translateX(-50%)}100%{transform:translateX(0%)}}",
  /* Reduced motion stops animation but preserves the badges' static tilt. */
  "@media (prefers-reduced-motion: reduce){" +
    ".bt-unread-btn," +
    ".bt-ask-btn," +
    ".bt-ask-icon .ask-spark," +
    ".bt-ask-btn.bt-approval-btn," +
    ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track{animation:none}" +
    ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn," +
    ".se-sec-agg > .bt-ask-btn{transform:rotate(-15deg)}}",
  ".se-sec-agg > .bt-unread-btn{" +
    "transform:rotate(-15deg)}",
  /* Aggregate badges are absolutely positioned by JavaScript in a body layer;
   * they do not affect section height and are not clipped by the roster list.
   * Entry animation belongs to the row so it cannot override icon animations. */
  ".se-agg-layer{" +
    "position:absolute;left:0;top:0;z-index:400;pointer-events:none}",
  ".se-sec-agg{" +
    "position:absolute;display:inline-flex;align-items:center;gap:1px;" +
    "pointer-events:none;white-space:nowrap;" +
    "animation:seSecAggFlyOut .28s cubic-bezier(0.34,1.56,0.64,1) both}",
  "@keyframes seSecAggFlyOut{" +
    "0%{transform:translateX(-8px) scale(.55);opacity:0}" +
    "100%{transform:translateX(0) scale(1);opacity:1}}",
  "@media (prefers-reduced-motion: reduce){" +
    ".se-sec-agg{animation:none}}",
  /* Plugin-owned rename controls occupy the same slot as the folded pill. */
  ".bt-rail-sec-div[" + SE_RENAMING_ATTR + "] .bt-rail-sec-pill{display:none}",
  "." + SE_EDIT_CLASS + "{display:flex;align-items:center;justify-content:center;" +
    "width:82px;height:24px}",
  "." + SE_EDIT_CLASS + " input{width:82px;height:24px;padding:0 8px;border:0;" +
    "border-radius:6px;background:var(--bt-card);color:var(--bt-ink);font:inherit;" +
    "font-size:12px;line-height:16px;font-weight:600;outline:none;box-sizing:border-box;" +
    "text-align:center;box-shadow:inset 0 0 0 1.5px var(--bt-accent)}"
].join("\n");

/**
 * Count live apply calls across HMR generations on window. Replacement fibres
 * start before outgoing disposers run, so module-local counters cannot decide
 * when the final generation has released shared resources.
 */
const FIBRES_KEY = "__dshTitlePillLiveFibres";
function liveFibres() {
  try {
    const n = window[FIBRES_KEY];
    return typeof n === "number" ? n : 0;
  } catch {
    return 0;
  }
}
function bumpFibres(delta) {
  try {
    window[FIBRES_KEY] = liveFibres() + delta;
  } catch {
    // A frozen window must not break apply/dispose.
  }
}

/**
 * Replace the prior fibre's stylesheet during HMR. Skipping an existing tag
 * would leave the outgoing generation's CSS active after it is disposed.
 */
function injectStyles() {
  try {
    if (typeof document === "undefined") return null;
    const previous = document.querySelector('style[data-plugin-css="' + STYLE_MARK + '"]');
    if (previous) previous.remove();
