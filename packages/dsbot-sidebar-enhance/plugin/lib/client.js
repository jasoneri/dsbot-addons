window.__ModuleLoader__.load({
	id: "dsbot-sidebar-enhance",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

// Browser source segments are concatenated by the repository build script.

/**
 * State key. Deliberately NOT `ds-bot:prefs`: ds-bot rewrites that key with a
 * nine-key object literal on every theme render (client.js:22160), which would
 * erase any key it does not know. This key has no other writer.
 */
const STATE_KEY = "dsh-title-pill:state";

/** Marker attribute on the injected stylesheet so a second apply is a no-op. */
const STYLE_MARK = "title-pill/base";

/** Marks a row the plugin has already decorated, and the pill itself. */
const PILL_ATTR = "data-title-pill";
const ROW_ATTR = "data-title-pill-row";
/** Set only after the ask/approval badge really exists, so rail CSS may replace
 * ds-bot's native alert without risking a "native hidden, plugin absent" gap. */
const ASK_PLACED_ATTR = "data-title-pill-ask-placed";
/** Marks ONLY the injected switch row; never reused on ds-bot's own rows. */
const SWITCH_ATTR = "data-title-pill-switch";
/** Focus-section hiding & unread-suppression attributes stamped by 69-focus-sections. */
const SE_SEC_HIDDEN_ATTR = "data-se-sec-hidden";
const SE_FOCUS_QUIET_ATTR = "data-se-focus-quiet";
const SE_PILL_QUIET_ATTR = "data-se-quiet";
const SE_HIDDEN_TRAY_ATTR = "data-se-hidden-tray";
const SE_HIDDEN_POPOVER_ATTR = "data-se-hidden-popover";
/** Focus-float body layer & extracted-row marker stamped by 64-focus-float. */
const SE_FOCUS_FLOAT_ATTR = "data-se-focus-float";
const SE_FF_EXTRACTED_ATTR = "data-se-ff-extracted";

/** The observer watches `class`; identity writes must not schedule another pass. */
function setAttrOnce(el, name, value) {
  if (!el || typeof el.getAttribute !== "function") return;
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}
function setClassOnce(el, value) {
  if (!el || el.className === value) return;
  el.className = value;
}
function removeClassesOnce(el, names) {
  if (!el || !el.classList) return;
  for (var i = 0; i < names.length; i++) {
    if (el.classList.contains(names[i])) el.classList.remove(names[i]);
  }
}
/* True when a mutation record targets a node this plugin injected or decorated;
 * its own writes echoing back must not drive another pass. Host nodes (rows,
 * .bt-leftcol, native section heads) stay observable. */
function recIsOwnMutation(rec) {
  var n = rec && rec.target;
  if (!n) return false;
  if (rec.type === "attributes" && (
    rec.attributeName === SE_SEC_HIDDEN_ATTR ||
    rec.attributeName === SE_FOCUS_QUIET_ATTR ||
    rec.attributeName === SE_PILL_QUIET_ATTR ||
    rec.attributeName === SE_FF_EXTRACTED_ATTR
  )) return true;
  var nodes = [n];
  if (rec.type === "childList") {
    nodes = nodes.concat(
      Array.prototype.slice.call(rec.addedNodes || []),
      Array.prototype.slice.call(rec.removedNodes || [])
    );
  }
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (!el) continue;
    if (el.nodeType === 3 && el.parentElement) el = el.parentElement;
    if (el.nodeType !== 1) continue;
    if (el.hasAttribute && (
      el.hasAttribute(PILL_ATTR) ||
      el.hasAttribute(SE_PILL_ATTR) ||
      el.hasAttribute(SE_UNG_HEAD_ATTR) ||
      el.hasAttribute("data-se-renaming") ||
      // Plugin-owned styles, floating controls, and icons must not retrigger passes.
      el.hasAttribute("data-se-color-rules") ||
      el.hasAttribute("data-se-wide-dot-rules") ||
      el.hasAttribute(SE_FUNC_FLOAT_ATTR) ||
      el.hasAttribute(SE_FUNC_TRIG_ATTR) ||
      el.hasAttribute("data-se-func-chev") ||
      /* r49 scroll-jump v2.1：body 级 fixed layer + 内部两枚三角钮 + SVG/path
       * 都是我们自己的节点。按钮属性 + layer 容器属性在这里直过，子树经下面
       * 的 closest 覆盖。 */
      el.hasAttribute(SE_SCROLLJUMP_ATTR) ||
      el.hasAttribute(SE_SCROLLJUMP_LAYER_ATTR) ||
      /* v3：收件箱搬进弹出组后，foot 里那枚由本插件打标隐藏；
       * 弹出组第 4 枚与镜像 badge 也是本插件节点。 */
      el.hasAttribute(SE_FUNC_IB_HIDDEN_ATTR) ||
      el.hasAttribute(SE_FUNC_IB_ITEM_ATTR) ||
      /* 升级 badge：body 级 layer + badge 自身都是本插件节点。 */
      el.hasAttribute(SE_UPD_LAYER_ATTR) ||
      el.hasAttribute(SE_UPD_BADGE_ATTR) ||
      /* Focus section tray & popover. */
      el.hasAttribute(SE_HIDDEN_TRAY_ATTR) ||
      el.hasAttribute(SE_HIDDEN_POPOVER_ATTR) ||
      /* Focus float body layer. */
      el.hasAttribute(SE_FOCUS_FLOAT_ATTR)
    )) return true;
    if (el.closest && el.closest("[" + SE_SCROLLJUMP_LAYER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_UPD_LAYER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_HIDDEN_TRAY_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_HIDDEN_POPOVER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_FOCUS_FLOAT_ATTR + "]")) return true;
    /* 宿主 rail 升级钮被浮层吸收时加的类（我们写的），其 class 变化不能反过来
     * 触发 pass，否则形成自激。 */
    if (el.classList && el.classList.contains("se-upd-absorbed")) return true;
    // The inline rename editor and body-mounted status layer are plugin-owned.
    if (el.closest && el.closest(".se-sec-edit")) return true;
    if (el.closest && el.closest("[" + OVERLAY_ATTR + "]")) return true;
    if (el.closest && el.closest(".se-agg-layer")) return true;
  }
  return false;
}

/**
 * Identity of this module evaluation — one object per HMR generation.
 *
 * dsh-hmr does not patch a module in place: it re-evaluates the whole bundle, so
 * the replacement fibre has its own copy of every module-level binding. DOM
 * however is shared. Stamping each node we create lets a disposer remove only
 * what its own generation made: the fresh fibre starts before the outgoing
 * disposer runs (see `liveFibres`), so a blanket
 * `querySelectorAll("[data-title-pill]")` in the disposer would delete the pills
 * the new fibre had just built.
 */
const FIBRE = {};

/** ds-bot's rail rows; the pill hangs off whichever id a row carries. */
const ROW_SELECTOR =
  ".bt-side.bt-rail [data-bot-id], .bt-side.bt-rail [data-room-id], .bt-side.bt-rail [data-agent-id]";

/**
 * The plugin is always active while loaded. This compatibility accessor is
 * retained for external probes; stale values in STATE_KEY are deliberately
 * ignored because that key belongs to the retired toggle.
 */
function readState() {
  // Keep the existing pass-loop and probe API; no toggle is injected.
  return { on: true };
}

/** The state accessor other layers consume. */
function __DSH_TITLE_PILL_STATE__() {
  return readState().on;
}

/**
 * Localized copy. dsh-client-locale points `<html lang>` at the active locale
 * (syncDocumentLanguage), so reading it here matches the surrounding settings
 * copy without taking a dependency on the locale service.
 */
function copy() {
  const lang = (document.documentElement.lang || "en").toLowerCase();
  return lang.startsWith("zh")
    ? { label: "显示标题浮标", aria: "显示标题浮标" }
    : { label: "Show title pill", aria: "Show title pill" };
}

/** Scan for retired controls once per module generation. */
let seSwitchRowsStripped = false;

/**
 * Remove legacy toggle UI without matching the host's own settings rows.
 * The first scan removes existing controls; later passes skip these queries.
 * A new HMR generation scans again to clean up older-generation DOM.
 */
function stripSwitchRows() {
  // A failed query is retried on the next pass rather than marked complete.
  if (seSwitchRowsStripped) return 0;
  let removed = 0;
  const stamped = [];
  try {
    stamped.push(...document.querySelectorAll(".bt-set-row[" + SWITCH_ATTR + "]"));
  } catch {
    return 0;
  }
  for (const row of stamped) {
    row.remove();
    removed++;
  }
  const legacy = [...document.querySelectorAll(".bt-set-card [" + ROW_ATTR + "]")].filter(
    (row) => {
      if (row.hasAttribute(SWITCH_ATTR)) return false;
      const sw = row.querySelector("button.bt-switch[aria-label]");
      return sw !== null && sw.getAttribute("aria-label") === copy().aria;
    }
  );
  for (const row of legacy) {
    row.remove();
    removed++;
  }
  for (const chip of document.querySelectorAll("body > .tp-toggle")) {
    chip.remove();
    removed++;
  }
  seSwitchRowsStripped = true;
  return removed;
}

/* ===================== PILL LAYER ===================== */

/**
 * The overlay lives INSIDE `.bt-leftcol` but OUTSIDE `.bt-side`/`.bt-list`, so
 * the rail's `overflow:auto` cannot clip it. Pills are positioned in the
 * overlay's coordinate space from each row's rect, and repositioned whenever
 * the list scrolls, the window resizes, the roster changes or the rail toggles.
 *
 * Why not `position:fixed`: it escapes the clip but does not follow the list's
 * scroll (measured drift up to 323px). Why not an absolute pill inside
 * `.bt-list`: `.bt-side.bt-rail > .bt-list` computes `overflow-x:auto`, so a
 * pill wider than the 87px content edge is clipped and adds a horizontal
 * scrollbar (scrollWidth 87 -> 123 with pills on).
 */
const OVERLAY_ATTR = "data-title-pill-overlay";

/* Fill the host's decorative section pill with text without changing its click
 * behavior or folding contract. */
const SE_PILL_ATTR = "data-se-pill";

/** Build compact inline SVG digits. One entry point exposes font-independent
 * glyphs that inherit currentColor; no DOM or application state is touched. */
var seDigitsSvg = (function () {
  var OUTER = 6.8, INNER = 2.7, SHIFT = 0, GAP = 1.6, SOLID_SW = 4.8,
      VIEWBOX_H = 18.5, DIGIT_H_DEFAULT = 18, MIN_HOLLOW_PX = 14;
  var INK = {"0":{"l":-0.8,"t":-1,"w":13.6,"h":18},"1":{"l":0.3,"t":-0.8,"w":11.2,"h":17.6},"2":{"l":-0.6,"t":-1,"w":13.6,"h":18},"3":{"l":-0.5,"t":-1,"w":13.6,"h":18.2},"4":{"l":-0.9,"t":-1,"w":14.1,"h":18.3},"5":{"l":-0.6,"t":-0.8,"w":13.7,"h":18},"6":{"l":-0.8,"t":-1,"w":13.8,"h":18.2},"7":{"l":-0.7,"t":-0.8,"w":13.8,"h":17.8},"8":{"l":-1,"t":-1.1,"w":14,"h":18.5},"9":{"l":-1,"t":-1,"w":13.8,"h":18.2}};
  var VDY = {"0":1.25,"1":1.25,"2":1.25,"3":1.15,"4":1.1,"5":1.05,"6":1.15,"7":1.15,"8":1.1,"9":1.15};
  var G_ = {"0":"M 6,2.4 C 8.9,2.4 9.4,5 9.4,8.1 C 9.4,11.2 8.9,13.6 6,13.6 C 3.1,13.6 2.6,11.2 2.6,8.1 C 2.6,5 3.1,2.4 6,2.4 Z","1":"M 5.9,2.6 L 5.9,13.4 M 3.7,13.4 L 8.1,13.4 M 5.9,2.6 L 4.6,3.6","2":"M 2.8,6 C 2.8,3.6 4.3,2.4 6.1,2.4 C 8.4,2.4 9.6,3.9 9.6,5.9 C 9.6,8 8,9.3 6.3,10.6 L 2.8,13.6 L 9.6,13.6","3":"M 3,5 C 3,3.5 4.4,2.4 6.1,2.4 C 8.2,2.4 9.4,3.4 9.4,5 C 9.4,6.6 8.2,7.6 6.2,7.7 M 6.2,7.7 C 8.6,7.7 9.7,8.9 9.7,10.9 C 9.7,12.9 8.2,13.8 6.1,13.8 C 4.2,13.8 3,13 2.9,11.4","4":"M 7.8,13.9 L 7.8,2.4 L 2.5,10.2 L 9.8,10.2","5":"M 9.2,2.6 L 4,2.6 L 3.6,7.5 C 4.6,6.9 5.6,6.7 6.6,6.7 C 8.6,6.7 9.7,8 9.7,10.1 C 9.7,12.4 8.3,13.8 6.1,13.8 C 4.4,13.8 3.3,13.2 2.8,12.1","6":"M 8.9,3.6 C 8,2.8 7,2.4 5.9,2.4 C 3.6,2.4 2.6,5 2.6,8.2 M 2.6,8.2 C 2.6,12 3.9,13.8 6.1,13.8 C 8.2,13.8 9.6,12.5 9.6,10.4 C 9.6,8.5 8.3,7.3 6.4,7.3 C 4.9,7.3 3.4,7.9 2.6,8.2","7":"M 2.7,2.6 L 9.7,2.6 L 5.9,13.6","8":"M 6,7.6 C 4.0,7.6 2.9,6.5 2.9,4.9 C 2.9,3.2 4.2,2.3 6,2.3 C 7.8,2.3 9.1,3.2 9.1,4.9 C 9.1,6.5 8.0,7.6 6,7.6 C 3.6,7.6 2.4,8.9 2.4,10.8 C 2.4,12.8 3.9,14.0 6,14.0 C 8.1,14.0 9.6,12.8 9.6,10.8 C 9.6,8.9 8.4,7.6 6,7.6","9":"M 3.1,12.6 C 4,13.4 5,13.8 6.1,13.8 C 8.4,13.8 9.4,11.2 9.4,8 M 9.4,8 C 9.4,4.2 8.1,2.4 5.9,2.4 C 3.8,2.4 2.4,3.7 2.4,5.8 C 2.4,7.7 3.7,8.9 5.6,8.9 C 7.1,8.9 8.6,8.3 9.4,8"};
  var seq = 0;
  return function (text, opts) {
    opts = opts || {};
    var chars = String(text == null ? '' : text).split('');
    var height = opts.height == null ? DIGIT_H_DEFAULT : opts.height;
    var solid = opts.solid == null ? (height < MIN_HOLLOW_PX) : opts.solid;
    var uid = 'se-num-' + (++seq);
    var items = [], cur = 0;
    for (var ci = 0; ci < chars.length; ci++) {
      var c0 = chars[ci], c = INK[c0] ? c0 : '0';
      items.push({ c: c, dx: +(cur - INK[c].l).toFixed(3), dy: VDY[c] });
      cur += INK[c].w + GAP;
    }
    var total = +(cur - GAP).toFixed(3);
    var pxW = +(total * height / VIEWBOX_H).toFixed(2);
    var out = items.map(function (it, i) {
      var k = it.c;
      var frame = '<rect x="' + INK[k].l + '" y="' + INK[k].t + '" width="' + INK[k].w + '" height="' + INK[k].h + '" fill="none" stroke="none"/>';
      var open = '<g data-dig="' + k + '" transform="translate(' + it.dx + ',' + it.dy + ')">';
      if (solid) {
        return open + frame + '<path d="' + G_[k] + '" fill="none" stroke="currentColor" stroke-width="' + SOLID_SW + '" stroke-linecap="round" stroke-linejoin="round"/></g>';
      }
      var id = uid + '-' + i;
      return '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="' + total + '" height="' + VIEWBOX_H + '">'
        + '<rect x="0" y="0" width="' + total + '" height="' + VIEWBOX_H + '" fill="#fff"/>'
        + '<path d="' + G_[k] + '" fill="none" stroke="#000" stroke-width="' + INNER + '" stroke-linecap="round" stroke-linejoin="round"/>'
        + '</mask></defs>'
        + open + frame
        + '<g mask="url(#' + id + ')"><path d="' + G_[k] + '" fill="none" stroke="currentColor" stroke-width="' + OUTER + '" stroke-linecap="round" stroke-linejoin="round"/></g></g>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + VIEWBOX_H + '" width="' + pxW + '" height="' + height + '"'
      + (opts.cls ? ' class="' + opts.cls + '"' : '')
      + ' role="img" aria-label="' + (opts.label == null ? chars.length + ' 个会话' : opts.label) + '"'
      + ' style="display:block;flex:none;pointer-events:none">' + out + '</svg>';
  };
})();

/* Animate section-pill translation and width with the Web Animations API.
 * The host destroys and recreates pills when folding, so CSS transitions have
 * no previous value to interpolate. Capture records the intended fold while
 * allowing the host click to proceed; reconciliation animates a live node or
 * adopts an optimistic animation when the host reaches the intended state.
 * Guards are consumed once per section, and every animation settles to no
 * remaining getAnimations() entries. */
var SE_SPRING_MS = 320;
var SE_SPRING_EASE = "cubic-bezier(0.34,1.56,0.64,1)";
var SE_SPRING_PX = 18;
/* Host persistence and roster refresh can delay the DOM fold. Retain intent
 * long enough to reconcile it, with a bounded TTL for failed interactions. */
var SE_SPRING_PENDING_TTL_MS = 6000;
/* Width and translation share one animation. Expanded pills intentionally
 * overhang the rail; their rounded ends are clipped while the label remains
 * inside the visible strip. */
var SE_PILL_W_WIDE = "120px";
var SE_PILL_W_NARROW = "82px";
/* Preserve a badge during its fade even when the host rebuilds the pill. */
var SE_BADGE_FADE_ATTR = "data-se-badge-fading";
/* Optimistic state is reconciled against the host's DOM after its refresh.
 * fill:"both" holds the final frame until structural inline styles take over,
 * preventing a flash back to the old geometry. The record contains the target
 * fold, animation, original node, and previous badge count. */
/* Keep the badge at a fixed left anchor rather than the moving right edge. */
var SE_BADGE_LEFT_PX = 73;
/* Folded labels use fixed inset values so text clears the rail edge and badge. */
var SE_FOLD_PAD_L = "16px";
var SE_FOLD_PAD_R = "12px";
var SE_MENU_LP_MS = 650;
var SE_MENU_LP_MOVE_PX = 10;
/* Bound the release guard only as a fallback for lost events. A long press may
 * outlive a short fixed timeout; release normally occurs after its click is
 * consumed or the next genuine pointerdown. */
var SE_MENU_RELEASE_WINDOW_MS = 10000;
var SE_BYPASS = "__seSpringBypass__";
/* Find the section id on either the expanded head or its collapsed wrapper.
 * The title is only a final fallback; the menu path requires a real id. */
function seSpringKey(pill) {
  var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
  if (!div) div = pill;
  if (!div) return null;
  var wrap = div.closest ? div.closest(".bt-rail-sec[data-sec-id]") : null;
  return div.getAttribute("data-sec-id")
    || (wrap && wrap.getAttribute("data-sec-id"))
    || div.getAttribute("title")
    || null;
}
/* Mirror WAAPI lifecycle as animation events for playback instrumentation. */
function seSpringAnimEvent(el, type, name) {
  if (!el || !el.dispatchEvent) return;
  var ev;
  try {
    ev = new AnimationEvent(type, { animationName: name, bubbles: true, composed: true });
  } catch (e) {
    try {
      ev = document.createEvent("AnimationEvent");
      if (ev.initAnimationEvent) ev.initAnimationEvent(type, true, false, name, 0, "");
    } catch (e2) { return; }
  }
  if (ev) el.dispatchEvent(ev);
}
function seSpringFoldOf(pill) {
  return (pill.closest && pill.closest(".bt-rail-sec[data-sec-id]")) ? "close" : "open";
}
/* Resolve the live node at settle time: another capture handler may already
 * have folded the section and caused a rebuild. */
function seResolveLive(pill, key) {
  if (!key) return pill;
  var fresh = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
           || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
  return fresh || pill;
}
/* Run a one-shot translation on the current pill, then report its actual fold.
 * Static terminal styles are written before cancelling the animation, avoiding
 * an end-frame rebound. Actual DOM structure, not intended geometry, is the
 * authority at settle time.
 *
 * Badges fade in the same window. Expanding temporarily creates a badge for
 * the previous count; collapsing reuses or creates the persistent count badge.
 * A monotonic ease-out curve avoids opacity overshoot and clipping. */
function seBadgeFade(pill, fold, prevCount) {
  if (!pill) return;
  var div = pill.closest ? pill.closest(".bt-rail-sec-div") : null;
  var name = div ? (div.getAttribute("title") || "") : "";
  var badge = pill.querySelector(":scope > .se-pill-count");
  /* Cancel stale badge animations before reusing a node after rapid toggles. */
  if (badge && typeof badge.getAnimations === "function") {
    var stale = badge.getAnimations();
    for (var i = 0; i < stale.length; i++) { try { stale[i].cancel(); } catch (e) {} }
    badge.style.opacity = "";
  }
  /* A cancelled animation may remove its badge; do not animate detached nodes. */
  if (badge && badge.parentNode !== pill) badge = null;
  // Use the spring duration but a monotonic opacity easing curve.
  var fadeEase = "ease-out";
  if (fold === "open") {
    if (!badge) {
      if (prevCount == null || prevCount === "") return;
      badge = document.createElement("span");
      setClassOnce(badge, "se-pill-count");
      badge.textContent = prevCount;
      if (name) setAttrOnce(badge, "aria-label", name + "，" + prevCount + " 个会话");
      pill.appendChild(badge);
    }
    badge.setAttribute(SE_BADGE_FADE_ATTR, "");
    var out;
    var drop = function () {
      try { out.cancel(); } catch (e) {}
      // Remove only a badge still marked as fading; a reverse toggle may own it now.
      if (badge.hasAttribute(SE_BADGE_FADE_ATTR) && badge.parentNode) {
        badge.parentNode.removeChild(badge);
      }
    };
    try {
      out = badge.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: SE_SPRING_MS, easing: fadeEase, fill: "both" });
    } catch (e) { drop(); return; }
    out.finished.then(drop, drop);
    return;
  }
  /* Folded badges use the same count source as syncSectionPills. */
  var count = seGroupCount(name);
  if (count == null) return;
  if (!badge) {
    badge = document.createElement("span");
    setClassOnce(badge, "se-pill-count");
    pill.appendChild(badge);
  }
  if (badge.textContent !== count) badge.textContent = count;
  if (name) setAttrOnce(badge, "aria-label", name + "，" + count + " 个会话");
  /* A fading badge becomes a regular folded badge once the fold is confirmed. */
  if (badge.hasAttribute && badge.hasAttribute(SE_BADGE_FADE_ATTR)) badge.removeAttribute(SE_BADGE_FADE_ATTR);
  /* fill:"both" applies the first keyframe before the animation starts. The
   * inline zero also covers an animation cancelled immediately after creation. */
  badge.style.opacity = "0";
  var inn;
  try {
    inn = badge.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: SE_SPRING_MS, easing: fadeEase, fill: "both" });
  } catch (e) { badge.style.opacity = "1"; return; }
  inn.finished.then(function () {
    try { badge.style.opacity = "1"; inn.cancel(); } catch (e) {}
  }, function () {
    /* Interrupted fade-ins still belong to a folded section; restore opacity. */
    try { badge.style.opacity = "1"; } catch (e) {}
  });
}
function seRunSpring(pill, fold, onDone, prevCount) {
  if (!pill || typeof pill.animate !== "function") { onDone(); return; }
  var toX = fold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
  var name = fold === "close" ? "seSpringClose" : "seSpringOpen";
  var fromX = fold === "close" ? "0px" : (-SE_SPRING_PX) + "px";
  // Animate width and translation together, between the folded geometries.
  var toW = fold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
  var fromW = fold === "close" ? SE_PILL_W_WIDE : SE_PILL_W_NARROW;
  /* fill:"both" is required for asynchronous host rebuilds: before the new
   * animation receives its startTime, the old geometry must already apply.
   * Otherwise a freshly mounted pill renders one frame at its terminal CSS
   * state and then jumps backward to begin the spring. */
  var opts = { duration: SE_SPRING_MS, easing: SE_SPRING_EASE, fill: "both" };
  /* Capture the key before animate(): a rebuilt node can no longer supply it. */
  var key0 = seSpringKey(pill);
  var done = false, anim;
  var finish = function () {
    if (done) return; done = true;
    var live = seResolveLive(pill, key0);
    // Read the fold from the live host structure, matching syncSectionPills.
    var realFold = seSpringFoldOf(live);
    var realX = realFold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
    var realW = realFold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    live.style.transform = "translateX(" + realX + ")";
    live.style.width = realW;
    var label = live.querySelector ? live.querySelector(".se-pill-label") : null;
    if (label) {
      if (realFold === "open") {
        var div = live.closest ? live.closest(".bt-rail-sec-div") : null;
        var railW = div ? div.clientWidth : 87;
        var pillW = parseFloat(realW) || 120;
        var overhang = Math.max(0, (pillW - railW) / 2);
        var pad = overhang > 0 ? overhang + "px" : "";
        if (label.style.paddingLeft !== pad) {
          label.style.paddingLeft = pad;
          label.style.paddingRight = pad;
        }
      } else {
        // Reuse the same folded-label insets as the synchronization pass.
        if (label.style.paddingLeft !== SE_FOLD_PAD_L) {
          label.style.paddingLeft = SE_FOLD_PAD_L;
          label.style.paddingRight = SE_FOLD_PAD_R;
        }
      }
    }
    try { anim.cancel(); } catch (e) {}
    var mem = window.__SE_SPRING_ACTIVE__;
    if (mem) {
      if (key0) delete mem[key0];
      else delete mem["__anon__"];
    }
    seSpringAnimEvent(pill, "animationend", name);
    onDone(realFold);
  };
  try {
    anim = pill.animate(
      [{ transform: "translateX(" + fromX + ")", width: fromW },
       { transform: "translateX(" + toX + ")", width: toW }],
      opts
    );
  } catch (e) { finish(); return; }
  // Badge opacity runs concurrently with the translation and width animation.
  seBadgeFade(pill, fold, prevCount);
  seSpringAnimEvent(pill, "animationstart", name);
  anim.finished.then(finish, finish);
}

/* Start the optimistic animation on the clicked node before the host rebuilds.
 * A newer click cancels the prior animation for the same section. */
var seSpringOpt = Object.create(null);
function seSpringOptimistic(pill, fold, key0, prevCount) {
  if (!pill || typeof pill.animate !== "function" || !key0) return false;
  try {
    var old = seSpringOpt[key0];
    if (old) { try { old.anim.cancel(); } catch (e0) {} delete seSpringOpt[key0]; }
    var toX = fold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
    var fromX = fold === "close" ? "0px" : (-SE_SPRING_PX) + "px";
    var toW = fold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    var fromW = fold === "close" ? SE_PILL_W_WIDE : SE_PILL_W_NARROW;
    var anim = pill.animate(
      [{ transform: "translateX(" + fromX + ")", width: fromW },
       { transform: "translateX(" + toX + ")", width: toW }],
      { duration: SE_SPRING_MS, easing: SE_SPRING_EASE, fill: "both" });
    seSpringOpt[key0] = { targetFold: fold, anim: anim, node: pill, prevCount: prevCount, done: false };
    seBadgeFade(pill, fold, prevCount);
    seSpringAnimEvent(pill, "animationstart", fold === "close" ? "seSpringClose" : "seSpringOpen");
    /* Keep the final frame until reconciliation; a removed node takes its
     * animation with it, and the drain will resolve the replacement. */
    var rec = seSpringOpt[key0];
    anim.finished.then(function () {
      if (seSpringOpt[key0] === rec) rec.done = true;
    }, function () {
      if (seSpringOpt[key0] === rec) rec.done = true;
    });
    return true;
  } catch (e) { return false; }
}
/* Take and cancel an optimistic record before structural styles take over or
 * a fallback animation starts. */
function seSpringOptTake(key0) {
  var rec = key0 ? seSpringOpt[key0] : null;
  if (!rec) return null;
  delete seSpringOpt[key0];
  try { rec.anim.cancel(); } catch (e) {}
  return rec;
}
/* Replay a captured click on the current section node after host rebuilding.
 * The bypass marker lets this synthetic event pass the capture handler. */
function seSpringReplayClick(target, key) {
  var node = target;
  if (key) {
    var fresh = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (!fresh) fresh = document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (fresh) node = fresh;
    else {
      var heads = document.querySelectorAll("[data-sec-id]");
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].getAttribute("data-sec-id") === key) { node = heads[i]; break; }
      }
    }
  }
  if (!node || !node.dispatchEvent) return;
  var evt;
  try {
    evt = new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window });
  } catch (e) {
    evt = document.createEvent("MouseEvents");
    evt.initMouseEvent("click", true, true, window, 1, 0, 0, 0, 0, false, false, false, false, 0, null);
  }
  evt[SE_BYPASS] = true;
  node.dispatchEvent(evt);
}
/* Record intent without cancelling the host click. The observer or the rAF
 * fallback runs the entrance spring after the host mounts a replacement pill,
 * keeping the fold and its visual transition in the same frame. */
function seSpringClickCapture(e) {
  if (e && e[SE_BYPASS]) return;
  // Editing a section name is not a fold gesture.
  try {
    if (e && e.target && e.target.closest && e.target.closest("." + SE_EDIT_CLASS)) return;
  } catch (e0) {}
  /* Consume the click that follows a long-press menu before recording fold
   * intent; opening a menu must not also toggle its section. */
  if (seMenuSwallowClick(e)) return;
  var t = e && e.target;
  var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
  if (!pill && t && t.closest) {
    var head = t.closest(".bt-rail-sec-div");
    if (head) pill = head.querySelector(".bt-rail-sec-pill");
  }
  if (!pill) return;
  var key = seSpringKey(pill);
  if (!key) return;
  var fromFold = seSpringFoldOf(pill);
  var targetFold = fromFold === "close" ? "open" : "close";
  /* Preserve the count before the host destroys the folded pill. */
  var prevBadge = pill.querySelector ? pill.querySelector(":scope > .se-pill-count") : null;
  var prevCount = prevBadge ? (prevBadge.textContent || null) : null;
  if (!window.__SE_SPRING_PENDING__) window.__SE_SPRING_PENDING__ = Object.create(null);
  window.__SE_SPRING_PENDING__[key] = {
    fromFold: fromFold, targetFold: targetFold, t: Date.now(), prevCount: prevCount
  };
  /* Start immediately; if WAAPI is unavailable, the drain supplies the fallback. */
  seSpringOptimistic(pill, targetFold, key, prevCount);
  // Leave the host's onClick toggle intact.
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(seSpringDrainPending);
}
/* Reconcile pending intent after the host mounts a replacement pill. The main
 * observer invokes this before each pass; the capture rAF is a fallback.
 * Per-section guards prevent duplicate entrance animations and expire cleanly. */
function seSpringDrainPending() {
  var pending = window.__SE_SPRING_PENDING__;
  if (!pending) return;
  for (var key in pending) {
    if (!Object.prototype.hasOwnProperty.call(pending, key)) continue;
    var p = pending[key];
    if (Date.now() - p.t > SE_SPRING_PENDING_TTL_MS) {
      delete pending[key];
      /* If the host never folds, discard the optimistic frame so the visible
       * state returns to the actual structure. */
      if (seSpringOpt[key]) seSpringOptTake(key);
      continue;
    }
    var live = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
            || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (!live) continue;
    var curFold = seSpringFoldOf(live);
    if (curFold !== p.targetFold) continue;  // Wait for the host toggle.
    delete pending[key];
    /* Adopt a matching optimistic animation instead of playing a second spring.
     * A mismatch is cancelled and reconciled through the normal entrance path. */
    var opt = key ? seSpringOpt[key] : null;
    if (opt) {
      var optMatches = (opt.targetFold === p.targetFold && opt.targetFold === curFold);
      seSpringOptTake(key);
      if (optMatches) {
        /* Restore the persistent count immediately on a rebuilt folded pill;
         * it should not fade in again after already being visible. */
        try {
          if (p.targetFold === "close" && live.querySelector && !live.querySelector(":scope > .se-pill-count")) {
            var ldiv = live.closest ? live.closest(".bt-rail-sec-div") : null;
            var lname = ldiv ? (ldiv.getAttribute("title") || "") : "";
            var lcnt = seGroupCount(lname);
            if (lcnt != null) {
              var lb = document.createElement("span");
              setClassOnce(lb, "se-pill-count");
              lb.textContent = lcnt;
              if (lname) setAttrOnce(lb, "aria-label", lname + "，" + lcnt + " 个会话");
              live.appendChild(lb);
            }
          }
        } catch (eB) {}
        continue;
      }
    }
    if (!window.__SE_SPRING_ACTIVE__) window.__SE_SPRING_ACTIVE__ = Object.create(null);
    var mem = window.__SE_SPRING_ACTIVE__;
    if (mem[key]) continue;  // Only one entrance spring per pending fold.
    mem[key] = true;  // seRunSpring clears this guard at settle time.
    seRunSpring(live, p.targetFold, function () {}, p.prevCount);
  }
}

/* Clamp the host's FLIP spring on large sectional reflows. */
var SE_FLIP_THRESHOLD = 96; // px: above this is a fold/expand reflow, not row churn
var SE_FLIP_CLAMP = 6;      // px: imperceptible slide; <8px acceptance, leaves spring overshoot room
var seFlipHooked = false;
var seOrigAnimate = null;

/* The host's useFlip() (ds-bot client.js:14616-14638) animates
 * .bt-row/.bt-rail-sec/.bt-rail-sec-div from translateY(before-top) to none;
 * folding a group yields -475/896/956px first frames that read as an up-down
 * jump. Normal row churn is 4/64px and must stay byte-identical. Clamp only
 * large |dy| to a small slide, keep the host's duration/easing so the movement
 * stays a transition (never a hard cut). Hooks Element.prototype.animate only
 * for the lifetime of the last fibre. */
function seClampFlip(frames, opts) {
  var el = this;
  if (el && typeof el.matches === "function" &&
      el.matches(".bt-row,.bt-rail-sec,.bt-rail-sec-div") &&
      Array.isArray(frames) && frames.length) {
    var k0 = frames[0];
    if (k0 && typeof k0.transform === "string") {
      var m = k0.transform.match(/translateY\(\s*(-?[0-9.]+)px\s*\)/);
      if (m) {
        var dy = parseFloat(m[1]);
        if (isFinite(dy) && Math.abs(dy) > SE_FLIP_THRESHOLD) {
          var to = (dy < 0 ? -1 : 1) * SE_FLIP_CLAMP + "px";
          var c0 = {};
          for (var p in k0) {
            if (Object.prototype.hasOwnProperty.call(k0, p)) c0[p] = k0[p];
          }
          c0.transform = k0.transform.replace(/translateY\(\s*-?[0-9.]+px\s*\)/, "translateY(" + to + ")");
          frames = [c0].concat(frames.slice(1));
        }
      }
    }
  }
  return seOrigAnimate.call(el, frames, opts);
}

function seInstallFlipHook() {
  if (seFlipHooked) return;
  var proto = typeof Element !== "undefined" && Element.prototype;
  if (!proto || typeof proto.animate !== "function") return;
  seOrigAnimate = proto.animate;
  proto.animate = seClampFlip;
  seFlipHooked = true;
}

function seRemoveFlipHook() {
  if (!seFlipHooked) return;
  var proto = typeof Element !== "undefined" && Element.prototype;
  if (proto && seOrigAnimate) proto.animate = seOrigAnimate;
  seFlipHooked = false;
  seOrigAnimate = null;
}
/* Open the host's native section menu on right-click or touch long-press.
 * Resolve actions and section identity from the DOM and React fiber, with a
 * host-trigger replay fallback. Never create a replacement menu DOM. Document
 * capture survives host pill rebuilds and prevents duplicate context menus.
 * Missing or changed host internals disable this integration without throwing. */
var seMenuLp = null;              // Active long-press state.
var seMenuReleaseGuard = 0;       // Expiry of the compatibility-event guard.

/* A title is not a section id: only DOM/fiber ids can open the correct menu. */
function seMenuSectionId(pill) {
  try {
    var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
    if (!div) return null;
    var id = div.getAttribute("data-sec-id");
    if (id) return id;
    var wrap = div.closest ? div.closest(".bt-rail-sec[data-sec-id]") : null;
    if (wrap) {
      id = wrap.getAttribute("data-sec-id");
      if (id) return id;
    }
  } catch (e) {}
  return null;
}

/* Read React 16/17+ fiber keys without taking a dependency on React internals. */
function seMenuFiberOf(node) {
  try {
    if (!node) return null;
    for (var k in node) {
      if (k.indexOf("__reactFiber$") === 0 || k.indexOf("__reactInternalInstance$") === 0) {
        var f = node[k];
        if (f && typeof f === "object") return f;
      }
    }
  } catch (e) {}
  return null;
}

/* Prefer actions on the section's own fiber, then fall back to a sidebar
 * ancestor. Bound the walk because this is an internal host interface. */
function seMenuFiberWalk(pill) {
  var out = { actions: null, sectionId: null, sectionActions: null };
  try {
    var f = seMenuFiberOf(pill);
    var depth = 0;
    while (f && depth < 120) {
      depth++;
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!out.sectionId && p.section && p.section.id) {
            out.sectionId = p.section.id;
            if (!out.sectionActions && p.actions && typeof p.actions.openMenu === "function") out.sectionActions = p.actions;
          }
          if (!out.actions && p.actions && typeof p.actions.openMenu === "function") out.actions = p.actions;
        }
      } catch (e) {}
      if (out.sectionActions && out.sectionId) break;
      try { f = f.return; } catch (e2) { break; }
    }
  } catch (e) {}
  out.actions = out.sectionActions || out.actions;
  return out;
}

/* Replay to the host's folder trigger when direct actions are unavailable. */
function seMenuHostTrigger(div) {
  try {
    var name = div ? (div.getAttribute("title") || "") : "";
    if (!name) return null;
    var folders = document.querySelectorAll(".bt-rail-folder[aria-label]");
    for (var i = 0; i < folders.length; i++) {
      if (folders[i].getAttribute("aria-label") === name) return folders[i];
    }
  } catch (e) {}
  return null;
}

/* Open at viewport coordinates and inject plugin items after the portal mounts. */
function seMenuOpen(pill, x, y, secId) {
  try {
    var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
    if (!div) return false;
    // The synthetic ungrouped head has no host section menu.
    if (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR)) return false;
    var walk = seMenuFiberWalk(pill);
    var id = seMenuSectionId(pill) || walk.sectionId || null;
    var inject = null;
    if (id) {
      /* Immediate, rAF, and bounded observation cover asynchronous portals.
       * Re-clamp only after appended items actually change the menu height. */
      inject = function () {
        var m = seMenuVisibleEl();
        if (!m) return false;
        var r = seMenuAppendSecItems(m, id);
        if (r === 1) seMenuReclamp(m);
        return r !== 0;  // False means roster/actions are not ready yet.
      };
    }
    if (walk.actions && id) {
      try {
        walk.actions.openMenu({ kind: "section", id: id, x: x, y: y });
        try { window.__SE_MENU_LAST__ = { path: "fiber", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
        if (inject) {
          inject();
          if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { inject(); });
          seMenuWatch(inject);
        }
        return true;
      } catch (e) { /* Fall back to the host trigger on an incompatible shape. */ }
    }
    var trig = seMenuHostTrigger(div);
    if (!trig) {
      try { window.__SE_MENU_LAST__ = { path: "none", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
      return false;
    }
    var evt;
    try {
      evt = new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: x, clientY: y, button: 2
      });
    } catch (e2) {
      evt = document.createEvent("MouseEvents");
      evt.initMouseEvent("contextmenu", true, true, window, 0, 0, 0, x, y,
        false, false, false, false, 2, null);
    }
    try { evt.__seMenuReplay = true; } catch (e3) {}
    trig.dispatchEvent(evt);
    try { window.__SE_MENU_LAST__ = { path: "host-replay", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
    // The fallback supplies the same injected items through the menu fiber.
    if (inject) {
      inject();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { inject(); });
      seMenuWatch(inject);
    }
    return true;
  } catch (e) {}
  return false;
}

/* Supply the rail rename editor that the host does not render in its narrow
 * branch. Wrap beginSectionRename idempotently and restore it on dispose.
 * Wide mode passes through unchanged. The editor submits through saveSection,
 * stops editor clicks from folding the section, and has one active instance. */
var SE_EDIT_CLASS = "se-sec-edit";
var SE_RENAMING_ATTR = "data-se-renaming";
var seRenameWraps = [];
var seRenameState = null;

/* Locate the real rail section; absence means the host should handle renaming. */
function seRenameRailDiv(id) {
  try {
    if (!id) return null;
    var direct = document.querySelector('.bt-rail-sec-div[data-sec-id="' + id + '"]');
    if (direct) return direct;
    var wrap = document.querySelector('.bt-rail-sec[data-sec-id="' + id + '"]');
    if (wrap) return wrap.querySelector(".bt-rail-sec-div");
  } catch (e) {}
  return null;
}

/* Clear state before removing a focused input: its synchronous blur handler
 * must not commit a value after Escape has cancelled the edit. */
function seRenameClose() {
  var st = seRenameState;
  seRenameState = null;
  if (!st) return;
  try {
    if (st.div && st.div.isConnected) {
      st.div.removeAttribute(SE_RENAMING_ATTR);
      var ed = st.div.querySelector("." + SE_EDIT_CLASS);
      if (ed && ed.parentNode) ed.parentNode.removeChild(ed);
    }
  } catch (e) {}
}

/* Commit only a non-empty changed name; otherwise close without writing. */
function seRenameCommit(keep) {
  var st = seRenameState;
  if (!st) return;
  var name = "";
  try { name = st.input ? String(st.input.value || "").trim() : ""; } catch (e) {}
  var id = st.id, orig = st.orig, acts = st.actions;
  var changed = !!keep && name !== "" && name !== orig;
  seRenameClose();
  // Clear the host rename flag so wide mode cannot reopen a stale editor.
  try { if (acts && typeof acts.endSectionRename === "function") acts.endSectionRename(); } catch (e) {}
  if (!changed) {
    try { window.__SE_RENAME_LAST__ = { phase: "cancel", id: id, orig: orig, at: Date.now() }; } catch (e0) {}
    return;
  }
  /* An absent id would make saveSection create a new section. Treat it as a
   * cancelled rename rather than performing an unintended persistent write. */
  if (typeof id !== "string" || id === "") {
    try { window.__SE_RENAME_LAST__ = { phase: "cancel", reason: "no-id", id: id, orig: orig, name: name, at: Date.now() }; } catch (e0) {}
    return;
  }
  try {
    var r = acts.saveSection({ id: id, name: name });
    try { window.__SE_RENAME_LAST__ = { phase: "commit", id: id, from: orig, to: name, at: Date.now() }; } catch (e0) {}
    if (r && typeof r.catch === "function") r.catch(function () {});
  } catch (e) {}
}

/* Render a plugin-owned input in the pill's rail slot. */
function seRenameStart(id, acts, origFactory) {
  try {
    var div = seRenameRailDiv(id);
    if (!div) return false;                       // Let the host handle wide mode.
    if (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR)) return false;
    seRenameClose();
    var orig = "";
    try { orig = origFactory ? origFactory() : ""; } catch (e0) {}
    if (!orig) orig = div.getAttribute("title") || "";
    var wrap = document.createElement("div");
    wrap.className = SE_EDIT_CLASS;
    var inp = document.createElement("input");
    inp.type = "text";
    inp.maxLength = 32;                           // Match the host input limit.
    inp.value = orig;
    inp.setAttribute("aria-label", "重命名分组");
    wrap.appendChild(inp);
    /* Stop the container's click from reaching the host fold handler without
     * disabling normal input cursor and selection behavior. */
    wrap.addEventListener("pointerdown", function (e) { try { e.stopPropagation(); } catch (e1) {} }, true);
    wrap.addEventListener("click", function (e) { try { e.stopPropagation(); } catch (e1) {} });
    wrap.addEventListener("dblclick", function (e) { try { e.stopPropagation(); e.preventDefault(); } catch (e1) {} });
    inp.addEventListener("keydown", function (e) {
      try {
        if (e.nativeEvent && e.nativeEvent.isComposing) return;
        if (e.key === "Enter") { e.preventDefault(); seRenameCommit(true); }
        else if (e.key === "Escape") { e.preventDefault(); seRenameCommit(false); }
      } catch (e2) {}
    });
    inp.addEventListener("blur", function () { seRenameCommit(true); });
    div.appendChild(wrap);
    setAttrOnce(div, SE_RENAMING_ATTR, "");
    seRenameState = { div: div, id: id, orig: orig, input: inp, actions: acts };
    try { window.__SE_RENAME_LAST__ = { phase: "start", id: id, orig: orig, at: Date.now() }; } catch (e0) {}
    try { inp.focus({ preventScroll: true }); inp.select(); } catch (e3) { try { inp.focus(); } catch (e4) {} }
    return true;
  } catch (e) {}
  return false;
}

/* Wrap one actions object and remember its original method for disposal. */
function seRenameWrap(acts) {
  try {
    if (!acts || typeof acts.beginSectionRename !== "function") return false;
    if (acts.__seRenameWrapped) return true;
    var orig = acts.beginSectionRename;
    var wrapped = function (id) {
      try {
        var div = seRenameRailDiv(id);
        var current = div ? (div.getAttribute("title") || "") : "";
        if (seRenameStart(id, acts, function () { return current; })) return;
      } catch (e) {}
      return orig.apply(acts, arguments);
    };
    try {
      Object.defineProperty(acts, "beginSectionRename", {
        value: wrapped, writable: true, configurable: true, enumerable: false
      });
    } catch (e1) {
      acts.beginSectionRename = wrapped;
    }
    try {
      Object.defineProperty(acts, "__seRenameWrapped", {
        value: true, writable: true, configurable: true, enumerable: false
      });
    } catch (e2) {
      acts.__seRenameWrapped = true;
    }
    seRenameWraps.push({ acts: acts, orig: orig });
    return true;
  } catch (e) {}
  return false;
}

/* The synthetic ungrouped head has no host actions, so inspect real sections. */
function seRenameHookInstall() {
  try {
    var pills = document.querySelectorAll(".bt-rail-sec-div .bt-rail-sec-pill");
    for (var i = 0; i < pills.length; i++) {
      try {
        var div = pills[i].closest ? pills[i].closest(".bt-rail-sec-div") : null;
        if (!div || (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR))) continue;
        var walk = seMenuFiberWalk(pills[i]);
        if (walk.actions && seRenameWrap(walk.actions)) return;
      } catch (e) {}
    }
  } catch (e) {}
}

/* Restore all host methods to avoid accumulating wrappers across HMR. */
function seRenameHookRestore() {
  seRenameClose();
  try {
    for (var i = 0; i < seRenameWraps.length; i++) {
      var w = seRenameWraps[i];
      try {
        if (w.acts && typeof w.orig === "function") w.acts.beginSectionRename = w.orig;
        if (w.acts) delete w.acts.__seRenameWrapped;
      } catch (e) {}
    }
  } catch (e2) {}
  seRenameWraps = [];
}

/* Touch release produces compatibility mouse events. Cancel that chain while
 * the long-press menu is open so the same gesture does not dismiss it. */

/* A hidden zero-sized host panel may share .bt-menu; require visible items. */
function seMenuVisibleOpen() {
  try {
    var menus = document.querySelectorAll(".bt-menu");
    for (var i = 0; i < menus.length; i++) {
      var m = menus[i];
      var r = m.getBoundingClientRect ? m.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) continue;
      var cs = getComputedStyle(m);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (parseFloat(cs.opacity || "1") === 0) continue;
      if (m.querySelector("button, [role=menuitem]")) return true;
    }
  } catch (e) {}
  return false;
}

/* Accept buttons and ARIA menuitems. Opacity is intentionally not a gate:
 * a menu is a valid injection target during its entry fade. */
function seMenuVisibleEl() {
  try {
    var menus = document.querySelectorAll(".bt-menu");
    for (var i = 0; i < menus.length; i++) {
      var m = menus[i];
      var r = m.getBoundingClientRect ? m.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) continue;
      var cs = getComputedStyle(m);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (m.querySelector("button, [role=menuitem]")) return m;
    }
  } catch (e) {}
  return null;
}

/* The host measures the menu before plugin items are appended and during its
 * entry animation. Ask it to re-measure on the next frame and after entry
 * animations settle, once per menu. */
function seMenuReclamp(menu) {
  try {
    if (!menu) return;
    var fireResize = function () {
      try {
        if (window.visualViewport && typeof window.visualViewport.dispatchEvent === "function") {
          window.visualViewport.dispatchEvent(new Event("resize"));
        } else {
          window.dispatchEvent(new Event("resize"));
        }
      } catch (e5) {}
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(fireResize);
    else fireResize();
    try {
      if (typeof menu.getAnimations === "function" && !menu.hasAttribute("data-se-clamp-fired")) {
        var menuAnims = menu.getAnimations();
        if (menuAnims && menuAnims.length) {
          menu.setAttribute("data-se-clamp-fired", "");
          var waits = [];
          for (var ai = 0; ai < menuAnims.length; ai++) {
            try { waits.push(menuAnims[ai].finished.catch(function () {})); } catch (e6) {}
          }
          if (waits.length && typeof Promise !== "undefined" && Promise.all) {
            Promise.all(waits).then(fireResize, fireResize);
          }
        }
      }
    } catch (e7) {}
  } catch (e) {}
}

/* Observe the body because portals need not mount inside the rail. Stop after
 * the callback succeeds or after a bounded number of mutation batches. */
var seMenuWatchObs = null;
var seMenuWatchLeft = 0;
function seMenuWatchStop() {
  try { if (seMenuWatchObs) seMenuWatchObs.disconnect(); } catch (e) {}
  seMenuWatchObs = null;
  seMenuWatchLeft = 0;
}
function seMenuWatch(onMenu) {
  try {
    if (typeof MutationObserver !== "function" || !document.body) return;
    if (seMenuWatchObs) seMenuWatchStop();
    seMenuWatchLeft = 40;
    seMenuWatchObs = new MutationObserver(function () {
      try {
        if (seMenuWatchLeft <= 0) { seMenuWatchStop(); return; }
        seMenuWatchLeft -= 1;
        var m = seMenuVisibleEl();
        if (m && onMenu(m) !== false) seMenuWatchStop();
      } catch (e0) { seMenuWatchStop(); }
    });
    seMenuWatchObs.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["style", "class"]
    });
  } catch (e) {}
}
function seMenuReleaseArm() {
  seMenuReleaseGuard = Date.now() + SE_MENU_RELEASE_WINDOW_MS;
}
function seMenuReleaseDisarm() {
  seMenuReleaseGuard = 0;
}
/* Observe menus opened by the host's wide-sidebar controls, which do not pass
 * through seMenuOpen. Menus are user-gesture driven, so the observer's first
 * gate is a timestamp comparison with no DOM access. Only a recent gesture
 * permits bounded mount checks and injection retries. Reference counting
 * scopes each observer to its module generation and its live apply calls. */
var seMenuHookObs = null;
var seMenuHookFrame = null;
var seMenuHookWant = 0;
var seMenuHookBound = false;
var seMenuHookUsers = 0;
// Do not mistake the initial performance clock for a recent gesture.
var seMenuGramAt = -1e9;
var SE_MENU_GEST_WINDOW_MS = 2500;

function seMenuHookNow() {
  return (typeof performance !== "undefined" && typeof performance.now === "function")
    ? performance.now() : Date.now();
}
function seMenuHookMark(e) {
  try {
    if (e && e.type === "keydown" && e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
  } catch (e1) {}
  seMenuGramAt = seMenuHookNow();
  /* Menu-opening controls also start a bounded frame search. This covers host
   * portals that reuse an existing node and produce no observable insertion. */
  try {
    var t = e && e.target;
    if (t && t.nodeType === 1 && t.closest &&
        t.closest(".bt-rail-sec-pill, .bt-sec-act, .bt-rail-folder, .bt-sec-head-wrap, .bt-row[data-room-id], [data-se-focus-float] [data-room-id], [aria-haspopup]")) {
      seMenuHookSchedule(30);
    }
  } catch (e2) {}
}
function seMenuHookFresh() {
  try { return seMenuHookNow() - seMenuGramAt <= SE_MENU_GEST_WINDOW_MS; } catch (e) { return false; }
}

/* Release resources only when the last local apply call has disposed. */
function seMenuHookStop() {
  try { if (seMenuHookObs) seMenuHookObs.disconnect(); } catch (e) {}
  seMenuHookObs = null;
  if (seMenuHookFrame !== null && typeof cancelAnimationFrame === "function") {
    try { cancelAnimationFrame(seMenuHookFrame); } catch (e2) {}
  }
  seMenuHookFrame = null;
  seMenuHookWant = 0;
  try {
    if (seMenuHookBound && typeof document.removeEventListener === "function") {
      document.removeEventListener("pointerdown", seMenuHookMark, true);
      document.removeEventListener("click", seMenuHookMark, true);
      document.removeEventListener("contextmenu", seMenuHookMark, true);
      document.removeEventListener("keydown", seMenuHookMark, true);
    }
  } catch (e3) {}
  seMenuHookBound = false;
}

/* A portal insertion is an unambiguous mount signal. */
function seMenuHookLanded(records) {
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (rec.type !== "childList") continue;
    var ns = rec.addedNodes;
    if (!ns || !ns.length) continue;
    for (var k = 0; k < ns.length; k++) {
      var n = ns[k];
      if (!n || n.nodeType !== 1) continue;
      if (n.classList && n.classList.contains("bt-menu")) return true;
      if (n.querySelector && n.querySelector(".bt-menu")) return true;
    }
  }
  return false;
}

/* Also catch menus reused in place or toggled through an ancestor's class. */
function seMenuHookInside(records) {
  for (var i = 0; i < records.length; i++) {
    var t = records[i].target;
    if (!t || t.nodeType !== 1) continue;
    if (t.closest && t.closest(".bt-menu")) return true;
    if (t.querySelector && t.querySelector(".bt-menu")) return true;
  }
  return false;
}

function seMenuHookPass(left) {
  seMenuHookFrame = null;
  try {
    var m = seMenuVisibleEl();
    if (m) {
      /* Cap the host section list before anything else measures the menu: it
       * decides the height every later injection and reclamp sees. */
      var cr = typeof seMenuCapSecMove === "function" ? seMenuCapSecMove(m) : 2;
      if (cr === 1) { seMenuReclamp(m); }
      // Injection may need another frame for dimensions or fiber props.
      var r = seMenuAppendSecItems(m, null);
      if (r === 1) { seMenuReclamp(m); return; }
      if (r === 0) {
        if (left > 0) seMenuHookSchedule(left - 1);
        return;
      }
      var rr = typeof seMenuAppendRoomItems === "function" ? seMenuAppendRoomItems(m) : 3;
      if (rr === 1) { seMenuReclamp(m); return; }
      if (rr !== 0) return;
    }
    if (left > 0) seMenuHookSchedule(left - 1);
  } catch (e) {}
}

function seMenuHookInstall() {
  try {
    /* Do not use the cross-generation live-fibre count here: new HMR fibres
     * mount before old ones dispose, so that count would never reach zero.
     * This local count lets the outgoing generation release its own observer. */
    seMenuHookUsers += 1;
    if (seMenuHookObs || typeof MutationObserver !== "function") return;
    try {
      if (!seMenuHookBound && typeof document.addEventListener === "function") {
        document.addEventListener("pointerdown", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("click", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("contextmenu", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("keydown", seMenuHookMark, true);
        seMenuHookBound = true;
      }
    } catch (eG) {}
    seMenuHookObserve(3);
  } catch (e) {}
}

function seMenuHookRelease() {
  try {
    if (seMenuHookUsers > 0) seMenuHookUsers -= 1;
    if (seMenuHookUsers > 0) return false;
  } catch (e0) {}
  seMenuHookStop();
  return true;
}

/* Wait a bounded number of times if body has not mounted yet. */
function seMenuHookObserve(tries) {
  try {
    if (seMenuHookObs) return;
    if (!document.body) {
      if (tries > 0 && typeof setTimeout === "function") {
        setTimeout(function () { seMenuHookObserve(tries - 1); }, 120);
      }
      return;
    }
    seMenuHookObs = new MutationObserver(function (records) {
      try {
        // Cheap first gate: unrelated streaming and roster mutations stop here.
        if (!seMenuHookFresh()) return;
        if (seMenuHookLanded(records)) { seMenuHookSchedule(3); return; }
        if (!seMenuHookInside(records)) return;
        seMenuHookSchedule(2);
      } catch (e0) {}
    });
    seMenuHookObs.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["style", "class"]
    });
  } catch (e) {}
}

function seMenuHookSchedule(tryN) {
  // Keep the longest outstanding bounded retry request for this frame.
  if (tryN > seMenuHookWant) seMenuHookWant = tryN;
  if (seMenuHookFrame !== null) return;
  if (typeof requestAnimationFrame === "function") {
    seMenuHookFrame = requestAnimationFrame(function () {
      var n = seMenuHookWant;
      seMenuHookWant = 0;
      seMenuHookPass(n);
    });
  } else {
    seMenuHookPass(0);
  }
}
/* Coalesce bursts of commands/change into leading and trailing deliveries.
 * The host otherwise invalidates and refetches the command directory for every
 * WebSocket frame, delaying unrelated section persistence and DOM updates.
 * The first frame is delivered immediately, the latest frame is delivered at
 * the end of each 300ms window, and every other event passes through unchanged.
 *
 * Patch WebSocket listener registration rather than its constructor so sockets
 * created before apply() are covered when they add listeners later. Wrapper
 * state is reference counted across HMR generations; disposal restores the
 * prototype and turns active wrappers into pass-through functions. */
var SE_WS_CO_EVENT = "commands/change";
var SE_WS_CO_WINDOW_MS = 300;
/* Ignore malformed, non-string, and oversized frames. The event can be at the
 * top level or under value for the host's stream envelope. */
function seWsCoIsCmdChange(ev) {
  try {
    var d = ev && ev.data;
    if (typeof d !== "string" || d.length > 8192) return false;
    if (d.indexOf(SE_WS_CO_EVENT) < 0) return false;
    var msg = JSON.parse(d);
    if (!msg) return false;
    if (msg.event === SE_WS_CO_EVENT) return true;
    var v = msg.value;
    return !!(v && v.event === SE_WS_CO_EVENT);
  } catch (e) { return false; }
}
/* Create one listener's leading/trailing coalescer. Disposal is pass-through. */
function seWsCoMake(orig) {
  var st = { timer: null, last: null, dead: false };
  var arm;
  var flush = function (self) {
    st.timer = null;
    if (st.dead) return;
    var pend = st.last;
    st.last = null;
    if (pend) {
      try { orig.call(self, pend); } catch (e0) {}
      arm(self);
    }
  };
  arm = function (self) {
    if (st.dead) return;
    st.timer = setTimeout(function () { flush(self); }, SE_WS_CO_WINDOW_MS);
  };
  var fn = function (ev) {
    if (st.dead) { try { return orig.call(this, ev); } catch (e1) {} return; }
    if (!seWsCoIsCmdChange(ev)) { try { return orig.call(this, ev); } catch (e2) {} return; }
    if (st.timer === null) {
      try { orig.call(this, ev); } catch (e3) {}
      arm(this);
      return;
    }
    st.last = ev;  // Keep only the latest frame inside the window.
  };
  return {
    fn: fn,
    dispose: function () {
      st.dead = true;
      st.last = null;
      if (st.timer !== null) { try { clearTimeout(st.timer); } catch (e4) {} st.timer = null; }
    }
  };
}
function seWsCoInstall() {
  try {
    var s = window.__wsCoGen;
    if (s && s.installed) { s.count = (s.count || 1) + 1; s.gen = (s.gen || 1) + 1; return; }
    var W = window.WebSocket;
    if (typeof W !== "function" || !W.prototype || typeof W.prototype.addEventListener !== "function") return;
    var origAdd = W.prototype.addEventListener;
    var origRemove = W.prototype.removeEventListener;
    var desc = null;
    try { desc = Object.getOwnPropertyDescriptor(W.prototype, "onmessage"); } catch (e0) {}
    var state = {
      gen: 1, count: 1, installed: true,
      origAdd: origAdd, origRemove: origRemove, onmsgDesc: desc,
      sockets: new WeakMap(), disposers: []
    };
    // A listener shared by two sockets has an independent window per socket.
    var pairsOf = function (sock) {
      var per = state.sockets.get(sock);
      if (!per) { per = new Map(); state.sockets.set(sock, per); }
      return per;
    };
    var wrapFor = function (sock, listener, cap) {
      var per = pairsOf(sock);
      var k = listener;
      var sub = per.get(k);
      if (!sub) { sub = new Map(); per.set(k, sub); }
      var w = sub.get(cap);
      if (!w) {
        w = seWsCoMake(listener);
        sub.set(cap, w);
        state.disposers.push(w.dispose);
      }
      return w;
    };
    W.prototype.addEventListener = function (type, listener, opts) {
      try {
        if (String(type) !== "message" || typeof listener !== "function") {
          return origAdd.call(this, type, listener, opts);
        }
        var cap = !!(opts === true || (opts && opts.capture));
        var w = wrapFor(this, listener, cap);
        return origAdd.call(this, type, w.fn, opts);
      } catch (e) {
        try { return origAdd.call(this, type, listener, opts); } catch (e2) {}
      }
    };
    W.prototype.removeEventListener = function (type, listener, opts) {
      try {
        if (String(type) !== "message" || typeof listener !== "function") {
          return origRemove.call(this, type, listener, opts);
        }
        var cap = !!(opts === true || (opts && opts.capture));
        var per = state.sockets.get(this);
        var sub = per && per.get(listener);
        var w = sub && sub.get(cap);
        return origRemove.call(this, type, w ? w.fn : listener, opts);
      } catch (e) {
        try { return origRemove.call(this, type, listener, opts); } catch (e2) {}
      }
    };
    // Preserve assignment semantics when onmessage has a native accessor.
    if (desc && typeof desc.set === "function") {
      try {
        Object.defineProperty(W.prototype, "onmessage", {
          configurable: true,
          enumerable: !!desc.enumerable,
          get: function () {
            var rec = this.__seWsCoOnMsg;
            if (rec) return rec.orig;
            try { return desc.get ? desc.get.call(this) : null; } catch (e) { return null; }
          },
          set: function (fn) {
            var rec = this.__seWsCoOnMsg;
            if (rec) { try { rec.dispose(); } catch (e0) {} this.__seWsCoOnMsg = null; }
            if (typeof fn !== "function") {
              try { desc.set.call(this, fn); } catch (e1) {}
              return;
            }
            var w = seWsCoMake(fn);
            this.__seWsCoOnMsg = { orig: fn, dispose: w.dispose };
            try { desc.set.call(this, w.fn); } catch (e2) {}
          }
        });
      } catch (e3) {}
    }
    window.__wsCoGen = state;
  } catch (e) {}
}
function seWsCoUninstall() {
  try {
    var s = window.__wsCoGen;
    if (!s || !s.installed) return;
    s.count = (s.count || 1) - 1;
    if (s.count > 0) return;
    s.installed = false;
    for (var i = 0; i < s.disposers.length; i++) { try { s.disposers[i](); } catch (e0) {} }
    var W = window.WebSocket;
    if (W && W.prototype) {
      try { W.prototype.addEventListener = s.origAdd; } catch (e1) {}
      try { W.prototype.removeEventListener = s.origRemove; } catch (e2) {}
      if (s.onmsgDesc) { try { Object.defineProperty(W.prototype, "onmessage", s.onmsgDesc); } catch (e3) {} }
    }
    window.__wsCoGen = null;
  } catch (e) {}
}
/* kind "up" cancels the touch compatibility chain at its source; "mouse" is a
 * fallback; "click" consumes the final event and releases the guard. */
function seMenuSwallowRelease(e, kind) {
  if (!e || e.__seMenuReplay) return false;
  if (!seMenuReleaseGuard) return false;
  if (Date.now() > seMenuReleaseGuard) { seMenuReleaseDisarm(); return false; }
  /* Guard only while the menu is open; the next real gesture must pass through. */
  if (!seMenuVisibleOpen()) { seMenuReleaseDisarm(); return false; }
  var t = e && e.target;
  var inMenu = !!(t && t.closest && t.closest(".bt-menu"));
  /* Let menu clicks proceed. Touch release is still cancelled because a finger
   * over the newly opened menu must not activate an item through compat events. */
  if (inMenu && kind !== "up") { seMenuReleaseDisarm(); return false; }
  try { e.preventDefault(); } catch (e1) {}
  try { e.stopImmediatePropagation(); } catch (e2) {}
  try { e.stopPropagation(); } catch (e3) {}
  /* Keep the guard through the compatibility mousedown that closes host menus. */
  if (kind === "click") seMenuReleaseDisarm();
  return true;
}
function seMenuSwallowClick(e) { return seMenuSwallowRelease(e, "click"); }

/* Long-press opens after a fixed delay. Movement, release, cancellation, and
 * scrolling cancel the pending gesture. */
function seMenuLpCancel() {
  if (!seMenuLp) return;
  var st = seMenuLp;
  seMenuLp = null;
  if (st.timer !== null) { try { clearTimeout(st.timer); } catch (e) {} }
}
function seMenuLpStart(pill, x, y, pointerId) {
  try {
    if (seMenuLp) {
      var dx = x - seMenuLp.x, dy = y - seMenuLp.y;
      /* Pointer and touch events for one contact must not restart the timer. */
      if (Math.abs(dx) <= SE_MENU_LP_MOVE_PX && Math.abs(dy) <= SE_MENU_LP_MOVE_PX) return;
      seMenuLpCancel();
    }
    var st = { pill: pill, x: x, y: y, pointerId: pointerId, timer: null };
    seMenuLp = st;
    st.timer = setTimeout(function () {
      if (seMenuLp !== st) return;
      seMenuLp = null;
      var p = st.pill;
      // Resolve a replacement if the host rebuilt the pill during the press.
      if (p && !p.isConnected) {
        var key = seSpringKey(p);
        p = key ? (document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
                 || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill')) : null;
      }
      if (!p) return;
      if (seMenuOpen(p, st.x, st.y, seMenuSectionId(p))) seMenuReleaseArm();
    }, SE_MENU_LP_MS);
  } catch (e) {}
}
function seMenuPointerDown(e) {
  try {
    if (!e || e.__seMenuReplay) return;
    // A fresh pointerdown supersedes the previous long-press release guard.
    seMenuReleaseDisarm();
    if (e.pointerType === "mouse" && e.button !== 0) { seMenuLpCancel(); return; }
    var t = e.target;
    var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
    if (!pill) { seMenuLpCancel(); return; }
    var div = pill.closest(".bt-rail-sec-div");
    if (div && div.hasAttribute(SE_UNG_HEAD_ATTR)) { seMenuLpCancel(); return; }
    seMenuLpStart(pill, e.clientX, e.clientY, e.pointerId);
  } catch (err) {}
}
function seMenuTouchStart(e) {
  try {
    if (!e) return;
    var t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    var el = t.target;
    var pill = el && el.closest ? el.closest(".bt-rail-sec-pill") : null;
    if (!pill) { seMenuLpCancel(); return; }
    seMenuLpStart(pill, t.clientX, t.clientY, t.identifier);
  } catch (err) {}
}
function seMenuPointerMove(e) {
  try {
    if (!seMenuLp) return;
    var dx = e.clientX - seMenuLp.x, dy = e.clientY - seMenuLp.y;
    if (Math.abs(dx) > SE_MENU_LP_MOVE_PX || Math.abs(dy) > SE_MENU_LP_MOVE_PX) seMenuLpCancel();
  } catch (err) {}
}
/* Cancel the compatibility chain before the host's outside-mousedown handler. */
function seMenuPointerUp(e) { seMenuLpCancel(); seMenuSwallowRelease(e, "up"); }
/* System gestures such as scrolling cancel long-press without interception. */
function seMenuPointerCancel() { seMenuLpCancel(); }
function seMenuTouchEnd(e) { seMenuLpCancel(); seMenuSwallowRelease(e, "up"); }
function seMenuMouseDown(e) { seMenuSwallowRelease(e, "mouse"); }
function seMenuMouseUp(e) { seMenuSwallowRelease(e, "mouse"); }
function seMenuScroll() { seMenuLpCancel(); }

function seMenuContextMenu(e) {
  try {
    if (!e || e.__seMenuReplay) return;
    var t = e.target;
    var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
    if (!pill) return;
    // Prevent both the native menu and a duplicate host folder context menu.
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seMenuLpCancel();
    var opened = seMenuOpen(pill, e.clientX, e.clientY,
      seMenuSectionId(pill));
    /* Touch and pen context menus are long-press gestures; mouse right-clicks
     * do not produce a compatibility chain and need no release guard. */
    if (opened && (e.pointerType === "touch" || e.pointerType === "pen")) seMenuReleaseArm();
  } catch (e2) {}
}
/* Declare the wave marker before BASE_CSS builds its selector at evaluation
 * time; a late var would produce an [undefined] selector. */
const WAVE_ATTR = "data-se-group-wave";

/* Visible ungrouped head. The rail rank core gives it tierOverride 0 and a
 * null section index, while the wide layout places it first in its container.
 * No data-sec-id prevents section pills and folding from claiming it. */
const SE_UNG_HEAD_ATTR = "data-se-ung-head";

/** This fibre's claim on the shared overlay, so an HMR disposer does not
 *  remove an overlay a newer fibre has already reclaimed. */
const OVERLAY_OWNER = {};

/** row -> pill for this fibre. */
const rowToPill = new Map();

/** The list element we currently listen to for scroll. */
let scrolledList = null;
/** Whether this fibre owns the window resize listener. */
let listening = false;
/** Pending rAF (or timeout) handle for a coalesced reposition. */
let placeFrame = null;

function cancelPlace() {
  if (placeFrame === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(placeFrame);
  else clearTimeout(placeFrame);
  placeFrame = null;
}

/** The pill overlay, kept as a direct child of `.bt-leftcol`.
 *  Pills stay rail-only (ROW_SELECTOR never matches the wide sidebar). */
function ensureOverlay() {
  const leftcol = document.querySelector(".bt-leftcol");
  if (!leftcol) return null;
  if (!leftcol.querySelector(".bt-side.bt-rail")) {
    const stale = document.querySelector("[" + OVERLAY_ATTR + "]");
    if (stale && stale.__tpOwner === OVERLAY_OWNER) stale.remove();
    return null;
  }
  let overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.setAttribute(OVERLAY_ATTR, "");
    overlay.setAttribute("id", "tp-overlay");
  }
  if (overlay.parentElement !== leftcol) leftcol.appendChild(overlay);
  overlay.__tpOwner = OVERLAY_OWNER;
  return overlay;
}

/** The roster list of the visible sidebar, in either state — used to follow
 *  scroll while pills are positioned in the rail overlay. */
function sidebarList() {
  const side = document.querySelector(".bt-leftcol > .bt-side");
  return side ? side.querySelector(".bt-list") : null;
}

/**
 * The pin badge: ds-bot's own pin glyph, mirrored horizontally, rendered in the
 * pill's status button group. The original `.bt-pin` node is never removed.
 * The glyph stands alone without a backing plate, border, or drop shadow.
 */
function buildPinBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const badge = document.createElement("span");
  badge.className = "bt-pill-pin";
  badge.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  /* Push-pin glyph with its cap at top-left after the CSS mirror. */
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", "m4.774 15.287l-2.105 3.25l.224 1.063l1.06-.227l2.104-3.248a8.4 8.4 0 0 1-1.283-.838m8.912-1.135c.014-.029.023-.061.036-.092q.08-.174.138-.357q.007-.034.016-.064a5 5 0 0 0 .098-.408v-.021c.195-1.169-.145-2.473-.923-3.651l1.11-1.714c1.279.163 2.385-.159 2.917-.982c.923-1.423-.2-3.792-2.505-5.293C12.266.068 9.65.005 8.729 1.426c-.534.824-.378 1.967.293 3.073L7.91 6.213c-1.389-.233-2.716-.016-3.703.64q-.01.002-.017.008a4 4 0 0 0-.332.254c-.017.014-.037.027-.051.041a3 3 0 0 0-.271.272c-.02.024-.048.045-.067.07a3 3 0 0 0-.29.385c-1.384 2.133-.203 5.361 2.633 7.209c2.838 1.848 6.26 1.614 7.641-.519q.132-.203.233-.421m-.815-9.958c-.887-.577-1.32-1.487-.965-2.036c.354-.547 1.361-.522 2.246.055c.889.577 1.318 1.489.965 2.036s-1.358.522-2.246-.055");
  svg.appendChild(p);
  badge.appendChild(svg);
  return badge;
}

/**
 * Compact double-exclamation unread badge. The tilted 15px hit box tucks
 * against the pill's rounded edge without a backing plate.
 */
function buildUnreadBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const btn = document.createElement("span");
  btn.className = "bt-unread-btn";
  btn.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "bt-unread-icon");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  const bang = (cx) => [
    "M " + (cx - 2.5) + " 4 C " + (cx - 2.5) + " 2.5, " + (cx + 2.5) + " 2.5, " + (cx + 2.5) + " 4 L " +
      (cx + 1.5) + " 16 C " + (cx + 1.5) + " 17.5, " + (cx - 1.5) + " 17.5, " + (cx - 1.5) + " 16 Z",
  ];
  for (const [cx, cy] of [[11, 24], [21, 24]]) {
    const stem = document.createElementNS(SVG, "path");
    stem.setAttribute("d", bang(cx)[0]);
    svg.appendChild(stem);
    const dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", "3.2");
    svg.appendChild(dot);
  }
  btn.appendChild(svg);
  return btn;
}

/**
 * Ask-user takeover: the third status glyph. The host's rail dot is gated
 * behind !active and hidden by our own CSS, so the active conversation's
 * "waiting for you" state had no visible tell at all.
 *
 * Ask and approval use distinct silhouettes and marks on a 32-unit grid.
 * The svg shell stays empty until seAskIconPaint supplies per-instance
 * The host's own aria wording is reused verbatim; the glyph stays decorative.
 */
function buildAskBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const btn = document.createElement("span");
  btn.className = "bt-ask-btn";
  btn.setAttribute("role", "img");
  btn.dataset.askState = "none";
  btn.setAttribute("data-se-icon", "none");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "bt-ask-icon");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  btn.appendChild(svg);
  return btn;
}

/* Gradient ids are unique per badge instance: several pills can carry the same
 * glyph at once, and a duplicated id makes every copy resolve to the first
 * defs. The counter is per base name (so the first Ask badge is always
 * dsAskFluentGrad1) and the document scan keeps it honest across HMR, where
 * this module re-evaluates while badges of the previous generation stay
 * mounted. */
const seGradSeq = Object.create(null);
function seUniqueGradId(base) {
  let n = seGradSeq[base] || 0;
  let id = "";
  do {
    n += 1;
    id = base + n;
  } while (document.getElementById(id));
  seGradSeq[base] = n;
  return id;
}

/* Paint (or clear) the badge body for one ask state. Idempotent: the state is
 * recorded on the element, so a pass that changes nothing touches no DOM. */
function seAskIconPaint(btn, state) {
  const svg = btn.querySelector(".bt-ask-icon");
  if (!svg) return;
  /* A badge that survived an HMR swap from the previous generation still
   * carries the old 24-grid viewBox; re-assert it before deciding anything. */
  if (svg.getAttribute("viewBox") !== "0 0 32 32") svg.setAttribute("viewBox", "0 0 32 32");
  const want = state === "approval" ? "approval" : (state === "answer" ? "answer" : "none");
  if ((btn.getAttribute("data-se-icon") || "none") === want) return;
  btn.setAttribute("data-se-icon", want);
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  if (want === "none") return;
  const SVG = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => {
    const node = document.createElementNS(SVG, tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  };
  const approval = want === "approval";
  const gradId = seUniqueGradId(approval ? "dsApprovalFluentGrad" : "dsAskFluentGrad");
  const defs = el("defs", {});
  const grad = el("linearGradient", { id: gradId, x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
  /* Stop colours ride the stylesheet, not attributes: they are color-mix()
   * expressions over the host accent, which presentation attributes do not
   * parse. Offsets are the design's own. */
  grad.appendChild(el("stop", { class: "se-grad-lo", offset: "0%" }));
  grad.appendChild(el("stop", { class: "se-grad-mid", offset: "55%" }));
  grad.appendChild(el("stop", { class: "se-grad-hi", offset: "100%" }));
  defs.appendChild(grad);
  svg.appendChild(defs);
  svg.appendChild(el("path", {
    class: "anime-sticker-stroke",
    fill: "url(#" + gradId + ")",
    d: approval ? APPROVAL_SHAPE_D : ASK_SHAPE_D,
  }));
  if (approval) {
    svg.appendChild(el("path", {
      fill: "none", stroke: "#ffffff", "stroke-width": "3.2",
      "stroke-linecap": "round", "stroke-linejoin": "round", d: APPROVAL_MARK_D,
    }));
    return;
  }
  /* The spark is filled from the stylesheet (host accent variable). */
  svg.appendChild(el("path", { class: "ask-spark anime-sticker-stroke", d: ASK_SPARK_D }));
  svg.appendChild(el("path", {
    fill: "none", stroke: "#ffffff", "stroke-width": "2.7",
    "stroke-linecap": "round", "stroke-linejoin": "round", d: ASK_GLYPH_D,
  }));
  svg.appendChild(el("circle", {
    cx: String(ASK_DOT_CX), cy: String(ASK_DOT_CY), r: String(ASK_DOT_R), fill: "#ffffff",
  }));
}

/**
 * Working indicator: an ECG marquee under the pill. Two copies of the same
 * waveform sit side by side in a 200%-wide track that slides from -50% to 0,
 * so the line reads as one continuous pulse travelling rightward.
 * The same element expresses "working" for both roster kinds — ds-bot gives a
 * single-bot row a `.bt-badge-working` avatar dot *and* a shimmer line, while a
 * group row only has the shimmer. The ECG is the one shared vocabulary.
 */
function buildEcg() {
  const SVG = "http://www.w3.org/2000/svg";
  const box = document.createElement("span");
  box.className = "bt-pill-ecg-container";
  box.setAttribute("aria-hidden", "true");
  const track = document.createElement("span");
  track.className = "bt-pill-ecg-track";
  const WAVE =
    "M 0 7.5 L 14 7.5 C 16 6 18 6 20 7.5 L 26 7.5 L 28 9.5 L 32 1 L 36 14 L 38 7.5 L 44 7.5 C 47 5 51 5 54 7.5 L 100 7.5";
  for (let i = 0; i < 2; i += 1) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 100 15");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(SVG, "path");
    line.setAttribute("class", "ecg-line");
    line.setAttribute("d", WAVE);
    svg.appendChild(line);
    track.appendChild(svg);
  }
  box.appendChild(track);
  return box;
}

/**
 * Does this row's bot (or group) currently have work in flight?
 *
 * ds-bot has no single class for it: a single-bot row paints `.bt-badge-working`
 * on its avatar, a group row paints nothing (its members' BotMarks stay idle),
 * and the shimmer line the user mentioned only exists in the *expanded* row.
 * What both row kinds share is `aria-label`, which joins `t("Working")` in
 * whenever work is in flight (BotRow: running || away; RoomRow: members>0).
 * Match that token in either language so an unset document language still works.
 */
function isWorkingRow(row) {
  if (row.querySelector(".bt-badge-working")) return true;
  let label = "";
  try {
    label = row.getAttribute("aria-label") || "";
  } catch {
    return false;
  }
  return /(^|, )进行中(,|$)/.test(label) || /(^|, )Working(,|$)/.test(label);
}


/**
 * Build one pill (structure only; CSS lives in BASE_CSS).
 * Child order: status button group first, then the ECG strip, then the name.
 * The group and strip are absolutely positioned; only the name sets flex width.
 */
function buildPill(row) {
  const pill = document.createElement("span");
  pill.className = "bt-pill";
  pill.setAttribute(PILL_ATTR, "");
  pill.__tpFibre = FIBRE;
  const name = document.createElement("span");
  name.className = "bt-pill-name";
  name.textContent = row.getAttribute("title") || "";
  pill.appendChild(name);
  return pill;
}

/**
 * Keep one child of `container` under `className`, created on demand.
 * Returns the element, or null when it should not exist.
 */
function keepChild(pill, container, className, wanted, build) {
  let el = container.querySelector(":scope > ." + className);
  if (!wanted) {
    if (el) el.remove();
    return null;
  }
  if (!el) {
    el = build();
    if (container === pill) {
      // Before the name so a future non-absolute layout still reads pin, strip, name.
      pill.insertBefore(el, pill.querySelector(".bt-pill-name"));
    } else {
      container.appendChild(el);
    }
  }
  return el;
}

/* Fill the host's folded section pill with its section name. The host keeps
 * the section id and title on .bt-rail-sec-div and supplies ink through the
 * pill's inline background. Plugin-owned CSS preserves that color across host
 * node rebuilds. The host's click-to-fold behavior is left untouched. */

/* Resolve the conversation count from the matching host folder's title. The
 * folder aria-label is the section name; no separate roster state is kept. */
function seGroupCount(name) {
  if (!name) return null;
  var folders = document.querySelectorAll(".bt-rail-folder[aria-label]");
  for (var i = 0; i < folders.length; i++) {
    if (folders[i].getAttribute("aria-label") !== name) continue;
    var m = /\(([0-9]+)\)\s*$/.exec(folders[i].getAttribute("title") || "");
    if (m) return m[1];
  }
  return null;
}
/* Render the extended palette as plugin-owned wide-sidebar dots. When both
 * color sources exist, the explicit plugin selection takes precedence in both
 * rail and wide layouts. A scoped rule hides the host dot only while a plugin
 * dot is present; clearing that color restores the native dot immediately. */
function syncWideSectionDots() {
  // Reuse the per-pass color snapshot outside active DOM synchronization.
  var colorMap = seColorReadSnap();
  var secs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec[data-sec-id]");
  var overrides = [];
  for (var i = 0; i < secs.length; i++) {
    var sec = secs[i];
    var secId = sec.getAttribute("data-sec-id") || "";
    var head = sec.querySelector(".bt-sec-head") || sec.querySelector(".bt-sec-head-wrap");
    if (!head) continue;
    var hex = secId ? (colorMap[secId] || "") : "";
    var mine = head.querySelector(".bt-sec-dot[data-se-hex]");
    /* A plugin-owned dot makes the color source and precedence unambiguous.
     * Its companion stylesheet suppresses the host dot for the same section. */
    if (!hex) {
      if (mine && mine.parentNode) mine.parentNode.removeChild(mine);
      continue;
    }
    if (head.querySelector(".bt-sec-dot:not([data-se-hex])")) {
      overrides.push({ secId: secId });
    }
    if (!mine) {
      mine = document.createElement("span");
      mine.className = "bt-sec-dot";
      mine.setAttribute("data-se-hex", hex);
      mine.setAttribute("aria-hidden", "true");
      // Match the host's chevron, color dot, then title ordering.
      var title = head.querySelector(".bt-sec-title");
      if (title && title.parentNode === head) head.insertBefore(mine, title);
      else head.appendChild(mine);
    } else if (mine.getAttribute("data-se-hex") !== hex) {
      mine.setAttribute("data-se-hex", hex);
    }
    var want = "background-color:" + hex;
    if (mine.getAttribute("style") !== want) mine.setAttribute("style", want);
    // Correct nodes retained by HMR when their host siblings are reused.
    var titleNow = head.querySelector(".bt-sec-title");
    if (titleNow && titleNow.parentNode === head && mine.nextSibling !== titleNow) {
      head.insertBefore(mine, titleNow);
    }
  }
  syncWideDotRules(overrides);
}
/* Keep overrides in an idempotent stylesheet rather than inline host styles:
 * host reconciliation may restore its own inline declarations at any time. */
function syncWideDotRules(overrides) {
  try {
    if (typeof document === "undefined") return;
    var lines = [];
    for (var i = 0; i < overrides.length; i++) {
      var o = overrides[i];
      if (!o || !o.secId) continue;
      var id = String(o.secId).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      lines.push(
        '.bt-side:not(.bt-rail) .bt-sec[data-sec-id="' + id + '"] .bt-sec-dot:not([data-se-hex])' +
        '{display:none !important}'
      );
    }
    var css = lines.join("\n");
    var tag = document.querySelector('style[data-se-wide-dot-rules="' + STYLE_MARK + '"]');
    if (!css) {
      if (tag && tag.textContent) tag.textContent = "";
      return;
    }
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "se-wide-dot-rules";
      tag.setAttribute("data-se-wide-dot-rules", STYLE_MARK);
      (document.head || document.documentElement).appendChild(tag);
    }
    tag.__seWideDotRulesOwner = FIBRE;
    if (tag.textContent !== css) tag.textContent = css;
  } catch (e) {}
}

function syncSectionPills() {
  var divs = document.querySelectorAll(".bt-leftcol .bt-rail-sec-div[data-sec-id], .bt-leftcol .bt-rail-sec[data-sec-id] .bt-rail-sec-div, .bt-leftcol .bt-rail-sec-div[data-se-ung-head]");
  // One parsed color map is shared by every section in this pass.
  var colorMap = seColorReadSnap();
  // Stylesheet rules survive host node replacement; inline variables do not.
  var ruleInks = [];
  for (var i = 0; i < divs.length; i++) {
    var div = divs[i];
    var isUng = !!(div.hasAttribute && div.hasAttribute("data-se-ung-head"));
    /* The id may be on the head or its collapsed wrapper. The synthetic
     * ungrouped head deliberately never inherits another section's id. */
    var secId = div.getAttribute("data-sec-id") || "";
    if (!secId && !isUng) {
      if (div.parentElement) secId = div.parentElement.getAttribute("data-sec-id") || "";
      if (!secId && div.closest) {
        var secScope = div.closest(".bt-rail-sec[data-sec-id]");
        if (secScope) secId = secScope.getAttribute("data-sec-id") || "";
      }
    }
    var ruleKey = isUng ? "\u0000ung" : secId;
    var pill = div.querySelector(".bt-rail-sec-pill");
    if (!pill) {
      /* A half-mounted frame has no pill yet. Keep the stored or previous rule
       * rather than erasing the section's color until the next pass. */
      if (ruleKey && !isUng && secId && colorMap[secId]) {
        ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: colorMap[secId] });
      } else if (ruleKey && seColorRuleLast[ruleKey]) {
        ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: seColorRuleLast[ruleKey] });
      }
      continue;
    }
    var name = div.getAttribute("title") || "";
    /* A newly rebuilt, undecorated pill may temporarily lack the host's inline
     * color. That absence is not evidence that the user cleared the color. */
    var wasDecorated = !!(pill.hasAttribute && pill.hasAttribute(SE_PILL_ATTR));
    var hostInk = (pill.style && pill.style.background) || "";
    // Reconcile explicit host color changes against the plugin color store.
    var storedInk = "";
    if (secId) {
      if (colorMap[secId]) storedInk = colorMap[secId];
      if (seColorReconcile(secId, hostInk)) {
        delete colorMap[secId];
        storedInk = "";
      }
    }
    var ink = storedInk || hostInk;
    /* Carry the last known color over an unfinished rebuild only. Never share
     * a color through an empty section key. */
    if (!ink && !wasDecorated && ruleKey) ink = seColorRuleLast[ruleKey] || "";
    if (ruleKey) seColorRuleLast[ruleKey] = ink || "";
    ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: ink || "" });
    setAttrOnce(pill, SE_PILL_ATTR, "");

    /* The host replaces this pill on fold toggles, so create the label lazily. */
    var label = pill.querySelector(".se-pill-label");
    if (!label) {
      label = document.createElement("span");
      setClassOnce(label, "se-pill-label");
      /* Keep badges as direct pill children: moving them into the overflow-
       * hidden label would clip them, and replacing text would silently detach
       * them before their animation cleanup could run. */
      var kids = Array.prototype.slice.call(pill.childNodes);
      for (var ki = 0; ki < kids.length; ki++) {
        var kc = kids[ki];
        if (kc.nodeType === 1 && kc.classList && kc.classList.contains("se-pill-count")) continue;
        if (kc.nodeType === 1 && kc.classList && kc.classList.contains("se-sec-agg")) continue;
        label.appendChild(kc);
      }
      pill.appendChild(label);
    }
    /* The folded structure is the same one used by the rail CSS selectors.
     * data-se-num suppresses needless SVG regeneration and observer churn. */
    var folded = !!(div.closest && div.closest(".bt-rail-sec[data-sec-id]"));
    /* Inline width has enough specificity to override the host hover width.
     * The spring animation temporarily supersedes it and writes the same final
     * value when it settles. */
    var wantW = folded ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    if (pill.style.width !== wantW) pill.style.width = wantW;
    // Expanded labels are inset by the pill's equal left/right overhang.
    if (!folded) {
      var railW = div.clientWidth;
      var pillW = parseFloat(wantW) || 120;
      var overhang = Math.max(0, (pillW - railW) / 2);
      var pad = overhang > 0 ? overhang + "px" : "";
      if (label.style.paddingLeft !== pad) {
        label.style.paddingLeft = pad;
        label.style.paddingRight = pad;
      }
    } else {
      if (label.style.paddingLeft !== SE_FOLD_PAD_L) {
        label.style.paddingLeft = SE_FOLD_PAD_L;
        label.style.paddingRight = SE_FOLD_PAD_R;
      }
    }
    // Folded pills retain the section name and expose a separate count badge.
    var count = folded ? seGroupCount(name) : null;
    var wasNum = label.hasAttribute("data-se-num");
    if (wasNum) label.removeAttribute("data-se-num");
    removeClassesOnce(label, ["se-pill-num"]);
    setClassOnce(label, "se-pill-label");
    if (label.textContent !== name || wasNum) label.textContent = name;

    // Reconcile the badge with the current fold and count without extra writes.
    var badge = pill.querySelector(":scope > .se-pill-count");
    if (folded && count != null) {
      if (!badge) {
        badge = document.createElement("span");
        setClassOnce(badge, "se-pill-count");
        pill.appendChild(badge);
      }
      if (badge.textContent !== count) badge.textContent = count;
      setAttrOnce(badge, "aria-label", name + "，" + count + " 个会话");
    } else if (badge && badge.parentNode) {
      // The expanding spring owns removal of a badge marked as fading.
      if (!badge.hasAttribute(SE_BADGE_FADE_ATTR)) badge.parentNode.removeChild(badge);
    }
  }
  /* Leave the rail-only rules intact while in wide mode, so switching back to
   * rail cannot expose an uncolored frame before synchronization runs. */
  if (divs.length) syncSectionColorRules(ruleInks);
}
/* Aggregate unread, answer, and approval signals for folded sections. A
 * body-mounted layer places badges above the pill without reserving layout
 * space or being clipped by the roster's overflow container.
 *
 * Read the section roster from its React fiber and reuse the regular status
 * badge constructors. Do not infer state when the roster is unavailable.
 * Rows are keyed by data-se-agg-for because closest() cannot cross from the
 * body-mounted layer back to their source section.
 *
 * Positioning uses the pill's viewport rect, a stable offsetHeight during
 * scale animations, and the list's visible bounds. Scroll, resize, spring
 * events, and synchronization share one rAF queue. Each batch measures every
 * target before writing any style, avoiding interleaved layout reads/writes. */

/* Read the nearest roster within a bounded fiber walk. */
function seSecAggRosterOf(cluster) {
  try {
    var f = seMenuFiberOf(cluster);
    for (var d = 0; f && d < 3; d++) {
      var p = f.memoizedProps;
      if (p && p.roster && (p.roster.bots || p.roster.rooms)) return p.roster;
      f = f.return;
    }
  } catch (e) {}
  return null;
}

/* Build only the current section's direct bot and room entries. Host unread
 * and question signals use sessionId ?? id; bot approval uses bot.id, while
 * room approval uses room.id. Keep those identities separate and deduplicate
 * without merging two entities that happen to share a session id. */
function seSecAggParts(roster, secId) {
  var out = [];
  try {
    if (!roster || !secId) return out;
    var idx = seSecAggIndex(roster);
    var cached = idx ? idx.partsBySec.get(secId) : null;
    if (cached) return cached;
    var seen = Object.create(null);
    function push(botId, part, isRoom, roomId) {
      if (!part && !botId) return;
      var key = (botId || "") + "|" + (part || "") + (isRoom && roomId ? "|" + roomId : "");
      if (seen[key]) return;
      seen[key] = 1;
      out.push({
        botId: botId || null,
        part: part || botId,
        isRoom: !!isRoom,
        roomId: roomId || null
      });
    }
    var bots = roster.bots || [];
    for (var i = 0; i < bots.length; i++) {
      var b = bots[i];
      if (!b || b.sectionId !== secId) continue;
      if (b.id === roster.mainBotId) continue;
      push(b.id, b.sessionId || b.id, false, null);
    }
    var rooms = roster.rooms || [];
    for (var r = 0; r < rooms.length; r++) {
      var room = rooms[r];
      if (!room || room.sectionId !== secId) continue;
      if (!room.id) continue;
      push(null, room.sessionId || room.id, true, room.id);
    }
    if (idx) idx.partsBySec.set(secId, out);
  } catch (e) {}
  return out;
}

/* Cache roster indexes by object identity. Array lengths also invalidate the
 * cache to cover in-place additions/removals; the host normally supplies new
 * roster objects on render. Approval lookup becomes a Set membership check. */
var seSecAggIdxCache = typeof WeakMap === "function" ? new WeakMap() : null;

function seSecAggIndex(roster) {
  if (!roster) return null;
  var bots = roster.bots || [];
  var rooms = roster.rooms || [];
  var work = roster.work;
  var appr = work && Array.isArray(work.approvals) ? work.approvals : null;
  var apprLen = appr ? appr.length : -1;
  if (seSecAggIdxCache) {
    var hit = seSecAggIdxCache.get(roster);
    if (hit && hit.bots === bots && hit.botsLen === bots.length &&
        hit.rooms === rooms && hit.roomsLen === rooms.length &&
        hit.appr === appr && hit.apprLen === apprLen &&
        hit.mainBotId === roster.mainBotId) {
      return hit;
    }
  }
  var idx = {
    bots: bots, botsLen: bots.length,
    rooms: rooms, roomsLen: rooms.length,
    appr: appr, apprLen: apprLen,
    mainBotId: roster.mainBotId,
    partsBySec: new Map(),
    approvalBot: new Set(),
    approvalRoom: new Set()
  };
  if (appr) {
    for (var i = 0; i < appr.length; i++) {
      var e = appr[i];
      if (!e || e.answerable === false) continue;
      if (e.roomId !== undefined) { idx.approvalRoom.add(e.roomId); continue; }
      if (e.taskId === undefined) continue;
      idx.approvalBot.add(e.botId);
    }
  }
  if (seSecAggIdxCache) seSecAggIdxCache.set(roster, idx);
  return idx;
}

/* Mirror the host's bot approval sources: pending learning, secret/connector/
 * mail requests, and answerable bot work approvals keyed by bot.id. */
function seSecAggApproval(roster, botId) {
  try {
    if (!botId) return false;
    var learn = roster.learning ? roster.learning[botId] : null;
    if (learn && learn.length > 0) return true;
    var maps = [roster.secretRequests, roster.connectorRequests, roster.mailRequests];
    for (var i = 0; i < maps.length; i++) {
      var arr = maps[i] ? maps[i][botId] : null;
      if (!arr || !arr.length) continue;
      for (var j = 0; j < arr.length; j++) {
        if (arr[j] && arr[j].status === "pending") return true;
      }
    }
    var idx = seSecAggIndex(roster);
    if (idx && idx.approvalBot.has(botId)) return true;
  } catch (e) {}
  return false;
}

/* Room approvals use the room id, never the bot approval sources. */
function seSecAggRoomApproval(roster, roomId) {
  try {
    if (!roomId) return false;
    var idx = seSecAggIndex(roster);
    if (idx && idx.approvalRoom.has(roomId)) return true;
  } catch (e) {}
  return false;
}

/* Questions and views are the host's pending-answer sources. */
function seSecAggAsk(roster, part) {
  try {
    if (roster.questions && roster.questions[part] !== undefined) return true;
    if (roster.views && roster.views[part] !== undefined) return true;
  } catch (e) {}
  return false;
}

var SE_AGG_LAYER_CLASS = "se-agg-layer";
var SE_AGG_FOR_ATTR = "data-se-agg-for";
// The row bottom overlaps the pill edge by this fixed amount.
var SE_AGG_OVERLAP_PX = 4;

function seSecAggLayer() {
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
  if (!layer) {
    layer = document.createElement("div");
    setClassOnce(layer, SE_AGG_LAYER_CLASS);
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
}

/* Measure without writing. Hide badges for missing, zero-sized, or clipped
 * source pills because this layer cannot rely on the host list's overflow. */
function seSecAggMeasureRow(agg, pill, listRect) {
  if (!agg) return null;
  if (!pill || typeof pill.getBoundingClientRect !== "function") {
    return { agg: agg, hide: true };
  }
  var pr = pill.getBoundingClientRect();
  if (!pr.width && !pr.height) return { agg: agg, hide: true };
  if (listRect && !(pr.bottom > listRect.top && pr.top < listRect.bottom)) {
    return { agg: agg, hide: true };
  }
  var left = pr.left + 16;
  var top = pr.top - (agg.offsetHeight || 15) + SE_AGG_OVERLAP_PX;
  return { agg: agg, hide: false, left: left + "px", top: top + "px" };
}
/* Apply only changed styles in the separate write phase. */
function seSecAggPlaceRow(t) {
  if (!t || !t.agg) return;
  var agg = t.agg;
  if (t.hide) {
    if (agg.style.visibility !== "hidden") agg.style.visibility = "hidden";
    return;
  }
  if (agg.style.visibility !== "visible") agg.style.visibility = "visible";
  if (agg.style.left !== t.left) agg.style.left = t.left;
  if (agg.style.top !== t.top) agg.style.top = t.top;
}

/* Index current section pills once, then measure all badge rows before writing. */
function seSecAggPlaceAll() {
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
  if (!layer) return;
  var rows = layer.querySelectorAll(".se-sec-agg");
  if (!rows.length) return;
  var list = sidebarList();
  var lr = list && list.getBoundingClientRect ? list.getBoundingClientRect() : null;
  var pills = Object.create(null);
  var secs = document.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var s = 0; s < secs.length; s++) {
    var sid = secs[s].getAttribute("data-sec-id") || "";
    if (!sid || pills[sid]) continue;
    var p = secs[s].querySelector(".bt-rail-sec-pill");
    if (p) pills[sid] = p;
  }
  var targets = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var secId = row.getAttribute(SE_AGG_FOR_ATTR) || "";
    if (!secId) continue;
    targets.push({ row: row, pill: pills[secId] || null });
  }
  var plans = [];
  for (var t = 0; t < targets.length; t++) {
    plans.push(seSecAggMeasureRow(targets[t].row, targets[t].pill, lr));
  }
  for (var w = 0; w < plans.length; w++) seSecAggPlaceRow(plans[w]);
}

/* One shared frame queue follows scroll and the spring's changing geometry.
 * WAAPI events are mirrored by the spring layer because they are not native
 * CSS animation events; a time-bounded window covers missing event delivery. */
var seAggPlaceFrame = null;
var seAggAnimUntil = 0;

function seSecAggFrameTick() {
  seAggPlaceFrame = null;
  seSecAggPlaceAll();
  if (Date.now() < seAggAnimUntil) seSecAggSchedulePlace();
}

function seSecAggSchedulePlace() {
  if (seAggPlaceFrame !== null) return;
  if (typeof requestAnimationFrame === "function") {
    seAggPlaceFrame = requestAnimationFrame(seSecAggFrameTick);
  } else {
    seAggPlaceFrame = setTimeout(seSecAggFrameTick, 16);
  }
}

function seSecAggAnimWindow() {
  seAggAnimUntil = Date.now() + SE_SPRING_MS + 60;
  seSecAggSchedulePlace();
}
function seSecAggAnimEvent(e) {
  var name = e && e.animationName;
  if (name === "seSpringClose" || name === "seSpringOpen" ||
      name === "seSecAggFlyOut") seSecAggAnimWindow();
}

/* Track the live roster list and bind this module generation's event closures. */
var seAggScrollList = null;
var seAggDocBound = false;
function seSecAggBindEvents() {
  var list = sidebarList();
  if (list !== seAggScrollList) {
    if (seAggScrollList && seAggScrollList.removeEventListener) {
      seAggScrollList.removeEventListener("scroll", seSecAggSchedulePlace);
    }
    if (list && list.addEventListener) {
      list.addEventListener("scroll", seSecAggSchedulePlace, { passive: true });
    }
    seAggScrollList = list;
  }
  if (!seAggDocBound) {
    try {
      document.addEventListener("animationstart", seSecAggAnimEvent, true);
      document.addEventListener("scroll", seSecAggSchedulePlace, { capture: true, passive: true });
      window.addEventListener("resize", seSecAggSchedulePlace);
      seAggDocBound = true;
    } catch (e) {}
  }
}
function seSecAggUnbindEvents() {
  if (seAggScrollList && seAggScrollList.removeEventListener) {
    seAggScrollList.removeEventListener("scroll", seSecAggSchedulePlace);
  }
  seAggScrollList = null;
  if (seAggDocBound) {
    try {
      document.removeEventListener("animationstart", seSecAggAnimEvent, true);
      document.removeEventListener("scroll", seSecAggSchedulePlace, { capture: true });
      window.removeEventListener("resize", seSecAggSchedulePlace);
    } catch (e) {}
    seAggDocBound = false;
  }
  if (seAggPlaceFrame !== null) {
    if (typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(seAggPlaceFrame); } catch (e0) {}
    } else { clearTimeout(seAggPlaceFrame); }
    seAggPlaceFrame = null;
  }
  seAggAnimUntil = 0;
}

function syncSecAgg() {
  var secs = document.querySelectorAll(".bt-rail-sec[data-sec-id]");
  var marks = readUnreadMarksSnap();
  var hiddenSet = seFocusReadHiddenSet();
  // The aggregate badge exists for folded sections, so its unread bit must not
  // be gated by the collapsed-section unread switch; that switch still governs
  // the row-level unread badges. Passing false keeps showSecAggUnread true.
  // Reuse any existing layer so reconciliation does not duplicate its rows.
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS) || null;
  var kept = Object.create(null);
  var aggListRect;
  var aggListRectDone = false;
  var newRows = [];
  for (var i = 0; i < secs.length; i++) {
    var sec = secs[i];
    var secId = sec.getAttribute("data-sec-id") || "";
    if (!secId || hiddenSet[secId]) continue;
    var div = sec.querySelector(".bt-rail-sec-div");
    var pill = div ? div.querySelector(".bt-rail-sec-pill") : null;
    var cluster = sec.querySelector(".bt-rail-folder .bt-cluster");
    // A partially mounted folded section is not ready to render.
    if (!pill || !cluster) continue;
    var agg = layer && layer.querySelector(
      '.se-sec-agg[' + SE_AGG_FOR_ATTR + '="' + secId + '"]');
    var roster = seSecAggRosterOf(cluster);
    if (!roster) continue;
    var parts = seSecAggParts(roster, secId);
    var focusState = seFocusCompute({
      suppressUnread: false,
      isCollapsed: true,
      secId: secId,
    });
    var hasU = false, hasA = false, hasP = false;
    for (var k = 0; k < parts.length; k++) {
      var it = parts[k];
      if (!focusState.showSecAggUnread) {
        hasU = false;
      } else if (!hasU && it.part && marks.has(it.part)) {
        hasU = true;
      }
      if (!hasA && seSecAggAsk(roster, it.part)) hasA = true;
      if (!hasP && (it.isRoom
        ? seSecAggRoomApproval(roster, it.roomId)
        : seSecAggApproval(roster, it.botId))) hasP = true;
      if ((hasU || !focusState.showSecAggUnread) && hasA && hasP) break;
    }
    var sig = (hasU ? "1" : "0") + (hasA ? "1" : "0") + (hasP ? "1" : "0");
    if (sig === "000") continue;
    if (!layer) layer = seSecAggLayer();
    kept[secId] = 1;
    var aggNew = false;
    if (!agg) {
      agg = document.createElement("span");
      setClassOnce(agg, "se-sec-agg");
      agg.setAttribute("aria-hidden", "true");
      setAttrOnce(agg, SE_AGG_FOR_ATTR, secId);
      layer.appendChild(agg);
      aggNew = true;
    }
    // Preserve an unchanged row so its entry animation does not restart.
    if (agg.getAttribute("data-se-agg") !== sig) {
      setAttrOnce(agg, "data-se-agg", sig);
      setAttrOnce(agg, "data-se-count", String((hasU ? 1 : 0) + (hasA ? 1 : 0) + (hasP ? 1 : 0)));
      while (agg.firstChild) agg.removeChild(agg.firstChild);
      if (hasU) agg.appendChild(buildUnreadBadge());
      if (hasA) {
        var askBtn = buildAskBadge();
        seAskIconPaint(askBtn, "answer");
        agg.appendChild(askBtn);
      }
      if (hasP) {
        var appBtn = buildAskBadge();
        seAskIconPaint(appBtn, "approval");
        appBtn.classList.add("bt-approval-btn");
        agg.appendChild(appBtn);
      }
    }
    if (aggNew) newRows.push({ row: agg, pill: pill });
  }
  /* Reconcile by section id, not ancestry, because the layer is under body.
   * This also removes any legacy rows attached outside the layer. */
  var rows = document.querySelectorAll(".se-sec-agg");
  for (var s = 0; s < rows.length; s++) {
    var el = rows[s];
    var owner = el.getAttribute(SE_AGG_FOR_ATTR) || "";
    if (!owner || !kept[owner]) {
      if (el.parentNode) el.parentNode.removeChild(el);
    }
  }
  if (layer) {
    var lrows = layer.querySelectorAll(".se-sec-agg");
    if (!lrows.length) {
      seSecAggUnbindEvents();
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }
  } else {
    var layerNow = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
    if (layerNow && !layerNow.querySelector(".se-sec-agg")) {
      seSecAggUnbindEvents();
      if (layerNow.parentNode) layerNow.parentNode.removeChild(layerNow);
    }
  }
  /* Rebind after reconciliation because the live list and HMR generation can
   * change independently of the layer node. Position new rows synchronously to
   * avoid a frame at the document origin; full placement shares the rAF queue. */
  if (document.querySelector("body > ." + SE_AGG_LAYER_CLASS)) {
    seSecAggBindEvents();
    var newPlans = [];
    for (var n = 0; n < newRows.length; n++) {
      if (!aggListRectDone) {
        var liveList = sidebarList();
        aggListRect = liveList && liveList.getBoundingClientRect
          ? liveList.getBoundingClientRect() : null;
        aggListRectDone = true;
      }
      newPlans.push(
        seSecAggMeasureRow(newRows[n].row, newRows[n].pill, aggListRect));
    }
    for (var w2 = 0; w2 < newPlans.length; w2++) seSecAggPlaceRow(newPlans[w2]);
    seSecAggSchedulePlace();
  }
}
/* Section colors live in a plugin stylesheet because the host replaces the
 * entire section head when folding. Inline custom properties disappear with
 * the old node and leave a frame without color; attribute selectors apply to
 * the replacement on its first frame.
 *
 * Emit both host id placements: on the head itself and on its collapsed
 * wrapper. The wrapper selector excludes a head with its own id, avoiding a
 * same-specificity conflict. Unset named sections have no ring, while the
 * synthetic ungrouped head has a separate neutral style. Rule text is written
 * only when changed, and the observer treats this stylesheet as plugin-owned. */
function seColorRuleCss(entries) {
  var list = entries ? entries.slice() : [];
  var lines = [];
  var seen = Object.create(null);
  /* Start with the persisted store: DOM heads can mount before their id is
   * available, but that intermediate frame must not clear valid color rules. */
  try {
    var storeMap = seColorReadSnap();
    for (var sk in storeMap) {
      if (!Object.prototype.hasOwnProperty.call(storeMap, sk)) continue;
      list.push({ key: sk, secId: sk, ung: false, ink: storeMap[sk] });
    }
  } catch (e0) {}
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    // Stored entries precede DOM observations and win for duplicate sections.
    if (!e || !e.key || seen[e.key]) continue;
    seen[e.key] = 1;
    var ink = (e.ink || "").trim();
    if (!ink) continue;
    if (e.ung) continue;
    if (!e.secId) continue;
    /* The value may be a host CSS color function as well as a validated hex.
     * Reject only characters that could break out of the declaration/rule;
     * a narrow color whitelist would discard valid host serialization. */
    if (/[;{}<>"\\\n\r]/.test(ink)) continue;
    var id = String(e.secId).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    var decl = '{box-shadow:0 0 0 2.5px ' + ink + ' !important}';
    lines.push(
      '.bt-rail-sec-div[data-sec-id="' + id + '"] .bt-rail-sec-pill' + decl,
      '.bt-rail-sec[data-sec-id="' + id + '"] .bt-rail-sec-div:not([data-sec-id]) .bt-rail-sec-pill' + decl
    );
  }
  return lines.join("\n");
}
function syncSectionColorRules(entries) {
  try {
    if (typeof document === "undefined") return;
    var css = seColorRuleCss(entries || []);
    var tag = document.querySelector('style[data-se-color-rules="' + STYLE_MARK + '"]');
    if (!css) {
      // An empty store means no rules; retain the empty node to avoid churn.
      if (tag && tag.textContent) tag.textContent = "";
      return;
    }
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "se-section-color-rules";
      tag.setAttribute("data-se-color-rules", STYLE_MARK);
      (document.head || document.documentElement).appendChild(tag);
    } else if (tag.id !== "se-section-color-rules") {
      tag.id = "se-section-color-rules";
    }
    // Transfer ownership when a new HMR fibre adopts this stylesheet.
    tag.__seColorRulesOwner = FIBRE;
    if (tag.textContent !== css) tag.textContent = css;
  } catch (e) {}
}
/* Remove only stylesheets owned by the outgoing HMR generation. */
function seDropColorRules() {
  try {
    var tags = document.querySelectorAll('style[data-se-color-rules="' + STYLE_MARK + '"]');
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].__seColorRulesOwner === FIBRE && tags[i].parentNode) {
        tags[i].parentNode.removeChild(tags[i]);
      }
    }
  } catch (e) {}
}
/** Return the section id when this rail child is a section head (expanded
  * .bt-rail-sec-div or collapsed .bt-rail-sec wrapper), else null. */
function rankHeadSecId(el) {
  if (!el || !el.matches) return null;
  if (el.matches(".bt-rail-sec-div[data-sec-id]")) return el.getAttribute("data-sec-id");
  /* Collapsed section: the wrapper itself carries data-sec-id; its inner
   * .bt-rail-sec-div has only a title (no data-sec-id). */
  if (el.matches(".bt-rail-sec[data-sec-id]")) return el.getAttribute("data-sec-id");
  var head = el.querySelector ? el.querySelector(".bt-rail-sec-div[data-sec-id]") : null;
  return head ? head.getAttribute("data-sec-id") : null;
}


function rankRowButtonOf(el) {
  if (el.matches && el.matches("button.bt-row[aria-label]")) return el;
  return el.querySelector ? el.querySelector("button.bt-row[aria-label]") : null;
}

function rankIsPinnedEl(el) {
  var btn = rankRowButtonOf(el);
  if (!btn) return false;
  if (btn.querySelector && btn.querySelector(".bt-pin")) return true;
  return tierOf(btn.getAttribute("aria-label") || "") === 1;
}
/* Move the wide sidebar's ungrouped block below its named sections with CSS
 * order. Rail ordering is handled separately by rankCore. If the host container
 * is not flex, order is inert and the native DOM sequence remains unchanged. */
function syncWideUngrouped() {
  var ung = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var i = 0; i < ung.length; i++) {
    var el = ung[i];
    if (el.style.order !== SE_WIDE_UNG_ORDER) el.style.order = SE_WIDE_UNG_ORDER;
    el.setAttribute(SE_WIDE_UNG_ATTR, "");
  }
}

/* A wave is a real flow child between a section's pinned and ordinary rows.
 * Stable owner keys let reconciliation remove duplicates, orphaned waves, and
 * separators whose section no longer qualifies. Only the separator is created;
 * no synthetic conversation rows are inserted. */

/* Ensure one wave in container.children[startIdx,endIdx). forceOne gives the
 * ungrouped fallback segment a wave even without a pinned/ordinary boundary. */
function waveEnsureIn(container, startIdx, endIdx, ownerKey, liveOwners, forceOne) {
  var kids = container.children, i;
  var lastPinned = -1, firstOrd = -1, lastPinnedEl = null, firstOrdEl = null, firstRowEl = null;
  var found = [];
  for (i = startIdx; i < endIdx; i++) {
    var el = kids[i];
    if (!el) continue;
    if (el.hasAttribute && el.hasAttribute(WAVE_ATTR)) { found.push(el); continue; }
    if (!rankRowButtonOf(el)) continue; // Ignore heads, folders, and anchors.
    if (!firstRowEl) firstRowEl = el;   // Fallback anchor with no pin split.
    if (rankIsPinnedEl(el)) { lastPinned = i; lastPinnedEl = el; }
    else if (lastPinned >= 0 && firstOrd < 0) { firstOrd = i; firstOrdEl = el; }
  }
  /* Keep only this segment's wave; a duplicate or a wave from another segment
   * is removed rather than left behind after host reconciliation. */
  var keep = null;
  for (i = 0; i < found.length; i++) {
    if (!keep && found[i].getAttribute("data-se-wave-owner") === ownerKey) keep = found[i];
  }
  for (i = 0; i < found.length; i++) if (found[i] !== keep) found[i].remove();

  var qualifies = (lastPinned >= 0 && firstOrd >= 0);
  var anchor = firstOrdEl;
  if (forceOne && !qualifies && firstRowEl) { qualifies = true; anchor = firstRowEl; }
  if (!qualifies) {
    if (keep) keep.remove();
    return;
  }
  liveOwners[ownerKey] = true;
  if (keep) {
    /* Rail waves use a fixed rank tier and must not move: insertion would
     * restart their animation. Wide waves have no tier override, so re-seat a
     * wide wave if host row changes moved it away from the actual boundary. */
    if (ownerKey.indexOf("wide:") === 0) {
      var target = firstOrdEl || firstRowEl;
      var hasSplit = !!(lastPinnedEl && firstOrdEl);
      var inPlace = target && keep.nextElementSibling === target &&
        (!hasSplit || keep.previousElementSibling === lastPinnedEl);
      if (!inPlace && target && target.parentNode === container)
        container.insertBefore(keep, target);
    }
    return;
  }
  /* Hold the element reference, not its old index: orphan removal above may
   * already have changed the live children collection. */
  var wave = document.createElement("div");
  wave.setAttribute(WAVE_ATTR, "");
  wave.setAttribute("data-se-wave-owner", ownerKey);
  wave.setAttribute("aria-hidden", "true");
  if (anchor && anchor.parentNode === container) container.insertBefore(wave, anchor);
  else container.appendChild(wave);
}

function syncGroupWaves() {
  var liveOwners = Object.create(null);
  /* The rail is flat, with section heads delimiting segments. Snapshot indices
   * and process in reverse so live-child insertions cannot shift earlier work. */
  var rail = document.querySelector(".bt-side.bt-rail .bt-list");
  if (rail) {
    var heads = [], idx = 0;
    for (idx = 0; idx < rail.children.length; idx++) {
      if (rankHeadSecId(rail.children[idx]) != null) heads.push(idx);
    }
    for (var h = heads.length - 1; h >= 0; h--) {
      var sid = rankHeadSecId(rail.children[heads[h]]);
      waveEnsureIn(rail, heads[h], h + 1 < heads.length ? heads[h + 1] : rail.children.length,
        "rail:sec:" + (sid == null ? h : sid), liveOwners);
    }
    /* Process the leading fallback segment last. It owns one wave even when no
     * section head exists, in which case the whole rail is that segment. */
    if (heads.length) waveEnsureIn(rail, 0, heads[0], "rail:ung", liveOwners, true);
    else waveEnsureIn(rail, 0, rail.children.length, "rail:ung", liveOwners, true);
  }
  /* Wide sections keep rows inside .bt-sec-body-in rather than as direct
   * children of the section wrapper. */
  var secs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec[data-sec-id]");
  for (var s = 0; s < secs.length; s++) {
    var body = secs[s].querySelector(".bt-sec-body-in") || secs[s];
    var wsid = secs[s].getAttribute("data-sec-id");
    waveEnsureIn(body, 0, body.children.length, "wide:sec:" + wsid, liveOwners);
  }
  var ungs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var u = 0; u < ungs.length; u++) {
    waveEnsureIn(ungs[u], 0, ungs[u].children.length, "wide:ung:" + u, liveOwners, true);
  }
  /* Remove waves whose owner no longer exists, including drift outside any
   * segment scanned above. */
  var allWaves = document.querySelectorAll("[" + WAVE_ATTR + "]");
  for (var w = 0; w < allWaves.length; w++) {
    var owner = allWaves[w].getAttribute("data-se-wave-owner");
    if (!owner || !liveOwners[owner]) allWaves[w].remove();
  }
}

/* Provide a visible head for the ungrouped fallback. Rail ranking gives it a
 * null section and tier zero; wide layout uses DOM order. It deliberately has
 * no data-sec-id, so it cannot be folded or colored as a real section. */
function syncUngroupedHeads() {
  /* The host can reuse a list when switching rail/wide. Remove plugin heads
   * from containers that are not valid in the current layout, but leave DOM
   * untouched during a transition with no valid container. */
  var railList0 = document.querySelector(".bt-side.bt-rail .bt-list");
  var allowed = [];
  if (railList0) {
    allowed.push(railList0);
  } else {
    var wideUngs0 = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
    for (var w0 = 0; w0 < wideUngs0.length; w0++) allowed.push(wideUngs0[w0]);
  }
  if (allowed.length) {
    var strays = document.querySelectorAll("[" + SE_UNG_HEAD_ATTR + "]");
    for (var s0 = 0; s0 < strays.length; s0++) {
      if (allowed.indexOf(strays[s0].parentNode) < 0) strays[s0].remove();
    }
  }
  var rail = railList0;
  if (rail) {
    var kids = rail.children, heads = [], idx, i;
    for (idx = 0; idx < kids.length; idx++) {
      if (rankHeadSecId(kids[idx]) != null) heads.push(idx);
    }
    var end = heads.length ? heads[0] : kids.length;
    var existing = null, firstRow = null;
    for (i = 0; i < end; i++) {
      var el = kids[i];
      if (el.hasAttribute && el.hasAttribute(SE_UNG_HEAD_ATTR)) { if (!existing) existing = el; continue; }
      if (!firstRow && rankRowButtonOf(el)) firstRow = el;
    }
    if (!existing) {
      existing = document.createElement("div");
      existing.className = "bt-rail-sec-div";
      existing.setAttribute("title", "未分组");
      existing.setAttribute(SE_UNG_HEAD_ATTR, "");
      var pill = document.createElement("span");
      pill.className = "bt-rail-sec-pill";
      existing.appendChild(pill);
    }
    for (i = 0; i < kids.length; i++) {
      if (kids[i] !== existing && kids[i].hasAttribute && kids[i].hasAttribute(SE_UNG_HEAD_ATTR)) kids[i].remove();
    }
    if (firstRow && existing.nextElementSibling !== firstRow) rail.insertBefore(existing, firstRow);
    else if (!firstRow && !existing.parentNode) rail.appendChild(existing);
  }
  var ungs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var u = 0; u < ungs.length; u++) {
    var ung = ungs[u], ek = ung.children, ex = null, fr = null, c;
    for (c = 0; c < ek.length; c++) {
      if (ek[c].hasAttribute && ek[c].hasAttribute(SE_UNG_HEAD_ATTR)) { if (!ex) ex = ek[c]; continue; }
      if (!fr && rankRowButtonOf(ek[c])) fr = ek[c];
    }
    if (!ex) {
      ex = document.createElement("div");
      ex.className = "bt-sec-head-wrap";
      ex.setAttribute(SE_UNG_HEAD_ATTR, "");
      var hd = document.createElement("div");
      hd.className = "bt-sec-head";
      var title = document.createElement("span");
      title.className = "bt-sec-title";
      title.textContent = "未分组";
      hd.appendChild(title);
      ex.appendChild(hd);
    }
    for (c = 0; c < ek.length; c++) {
      if (ek[c] !== ex && ek[c].hasAttribute && ek[c].hasAttribute(SE_UNG_HEAD_ATTR)) ek[c].remove();
    }
    if (fr && ex.nextElementSibling !== fr) ung.insertBefore(ex, fr);
    else if (!fr && !ex.parentNode) ung.appendChild(ex);
  }
}
/* ---- 侧栏 .bt-list 快捷导航钮（四角）· v4 --------------------------------
 * 几何基线：.trellis/spec/sidebar-enhance/scroll-jump-plan-v3.md（条位置、
 * 叠半、形态门禁继续有效）。v4 只把「两枚横排」扩成「四角四枚」。
 *
 * 【用户令（2026-11-30，逐字）】
 *   「se-scroll-jump 要做调整了，左上是 scroll-bt-list-top , 左下是
 *     scroll-bt-list-bottom, 右上是 scroll-previous-group, 右下是
 *     scroll-next-group 。当然 等边三角去除斜边」
 *
 * 【四角与命名】条内 2×2，位置与语义（用户 11-30 指定）：
 *   左上 scroll-bt-list-top     → bt-list 滚到顶
 *   左下 scroll-bt-list-bottom  → bt-list 滚到底
 *   右上 scroll-previous-group  → 跳上一个分组头
 *   右下 scroll-next-group      → 跳下一个分组头
 * aria-label 逐字用四个英文名（用户原话「aria-label/可见名就用这四个名」），
 * title 用中文可读名（W32 口径：滚动到 bt-list 顶部 / 滚动到 bt-list 底部 /
 * 跳到上一组 / 跳到下一组）；英文名同时落 data-se-sj-name，供量测逐字对账。
 *
 * 【形态门禁，不是视口门禁（v3 §2.4 / S1）】本段不做任何断点/媒体查询/窗口宽
 * 判断（S1 门禁要求这三类 token 在源码里零出现）。形态只由 foot 是否竖排
 * （flexDirection==="column" 或带 bt-leftcol-foot-rail 类）决定：
 *   rail（竖排 foot）→ 层矩形 = foot 矩形横向扩成 88 宽整条带
 *                      （left = foot 中心 − 44、width = 88、top = foot.top、
 *                       height = foot.height），四角贴该带四角。
 *   wide（横排 foot）→ 层 = foot 行内右侧空带（left = 末钮右缘 + 2、
 *                      width = foot.right − left、top = foot.top、height = 44）。
 * 两形态的层都是 body 级 fixed，几何对齐目标矩形，不是 foot 的子节点。
 * 两形态都必须出层。
 *
 * 【锚点（v5 §2.2，2026-11-30 用户贴图纠偏后定案）】用户 21:02 贴图指出四角
 * 锚的是「控制钮列」（chevron / gear / plug 竖排三圆钮）那个方框的四个角，
 * 不是 bt-list 下方的 44px 横条。旧横条 top = list.bottom 实测 t=731..775
 * 正压住首钮 t=752..788 的上半 23px——这是「不是你搞的这个」的直接后果。
 * 现层 = foot 矩形，四角落在宿主钮之外的空带与外侧净空里。
 *
 * 【list 让位（v5 §2.4 + 实测校准）】原 SE_SJ_LIST_RESERVE（= −9）删除：层已整体
 * 落在 foot 矩形内，与 list 无竖向交叠。仅保留 −6px 吃掉 .bt-side 的 6px 行 gap
 * ⇒ 不变量 list.bottom === foot.top、listH = 577±1（真机 584）。
 * foot.padding-top 24（SE_SJ_FOOT_PAD）保留——它是上排两格的落位空带，
 * 不是让位杠杆；用户红线「rail 态优先给 bt-list 腾可视高度」照旧成立。
 *
 * 【不插入 React 托管子树（v3 §7）】严禁向 .bt-list / .bt-side / foot 子树
 * appendChild。层是 body 级 div[data-se-scroll-jump-layer]，position:fixed；
 * 只给已有元素加属性（scope / host / form）与 body 级 data-se-sj-rail。
 *
 * 【命中盒（v5 §2.2 / §3.2）】层内 2×2，每格 22 高：
 *   rail 上排 36×22 落 l=0 / l=52（中间竖槽 x 36..52 恒空，槽心 44 ≈ 钮心 43.5），
 *        下排 24×22 落 l=0 / l=64（中间 x 24..64 恒空）。
 *        上排落在 foot 的 padding-top 24 空带里，与首钮零重叠；下排缩到圆钮
 *        外侧净空（plug 圆 (43.5,858) r=18，y=854 处横向 25.95..61.05 →
 *        左格净空 1.95px、右格 2.95px），与三枚宿主钮的圆形可点区零重叠。
 *   wide 四枚一律 50%（(barW/2)×22）：空带内无任何宿主钮，互不相交。
 * **22 高低于 v3 用户已批的 29 下限**（29 是两枚横排时代的数），这是 2×2
 * 的几何必然；Chief 2026-11-30 已拍「接受 22px 命中高」，不得再以「低于 29」
 * 打回，也不得用加高 foot 的办法换 29（那会拿走 bt-list 的高度）。
 *
 * 【角标（等边三角去除斜边）】只画构成该角的两条边，同一 stroke、2.5px、
 * var(--bt-accent, currentColor)，focus-visible 再加粗到 3.5：
 *   左上 = 顶边 + 左边；右上 = 顶边 + 右边；
 *   左下 = 左边 + 底边；右下 = 右边 + 底边。
 *
 * 【四态】不可滚→四枚全隐；在顶→隐左上；到底→隐左下；无上一组头→隐右上；
 * 无下一组头→隐右下。ε=1px。隐藏用 display:none：同时脱离渲染、指针、Tab 顺序。
 * 「上/下一组头」= 严格在当前滚动位置之上/之下最近的分组头；人在组中间时
 * 第一次按回到本组头、再按才到上一组（逐头推进，不跳空）。
 *
 * 【贴边不循环】末组按「下一组」绕回首组是一次大跨度、且与「下一组」语义相反
 * 的跳转，用户不会预期；两端本就由「滚到顶 / 滚到底」覆盖。故首/末组时隐藏对应
 * 钮，不绕回。
 *
 * 【刷新（v3 §4 / §7）】list passive scroll、list ResizeObserver、core pass、
 * window resize。list 内部滚动只重判显隐不重定位；RO/resize/pass 才重定位。
 *
 * 【dispose（v3 §7）】摘 scope/host/form 属性、移除 layer、解绑 scroll/RO/resize、
 * 清模块态。FIBRE 世代标记。
 */
var SE_SCROLLJUMP_ATTR = "data-se-scroll-jump";
var SE_SCROLLJUMP_HOST_ATTR = "data-se-scroll-jump-host";
var SE_SCROLLJUMP_LAYER_ATTR = "data-se-scroll-jump-layer";
var SE_SCROLLJUMP_SCOPE_ATTR = "data-se-sj-scope";
/* 条高 44：v5 之后 rail 层高改为 foot.height（148，四角是 36×22 / 24×22 两排），
 * 44 只剩两处用途——wide 层的行内条高，以及 85 段首帧（foot 还没量到时）的兜底高。
 * 11-28 晚曾按形态缩成 rail 28，被 Chief 判为越权并回滚。 */
var SE_SJ_BAR_HEIGHT = 44;
/* rail 层宽：foot 36 + 两侧各 26 净空 = 88（26 = (88 − 36) / 2，由钮中心
 * x = 43.5 反推；v5 §2.2）。四格中竖槽心 x = 44 落在钮中心列上，
 * 三枚宿主钮的中心永不被覆盖。 */
var SE_SJ_RAIL_W = 88;
/* rail foot 顶部内边距：24 = 角标 28 − 叠半 14 + 角标到首钮 8 + 2px 抗抖净空。 */
var SE_SJ_FOOT_PAD = 24;
/* rail list 底边吃掉的 .bt-side 行 gap（见上：6px 白拿的高度）。 */
var SE_SJ_LIST_MBE = -6;
/* rail foot 钮间距：回滚为宿主原值 8（11-28 曾收 0 换 16px，越权，已回滚）。
 * 保留常量只为让 85-css 显式写回宿主值，避免继承漂移。 */
var SE_SJ_FOOT_GAP = 8;
/* rail list 底边：v5 §2.4 的「让位」整条删除（原 SE_SJ_LIST_RESERVE = −9 是给
 * 44px 横条让位，层已整体落在 foot 矩形内，不再需要）。
 * 但 .bt-side 是 flex column 且有 6px 行 gap：实测 mbe=0 时 list.bottom=722、
 * foot.top=728，k3 稿的「list.bottom === foot.top、listH=571」不成立。
 * 故保留一个只吃 gap 的负边距 −6：list.bottom === foot.top（±0.5）、
 * listH = 577 ± 1（v4 是 580，v5 归零版是 571）——用户红线
 * 「rail 态优先给 bt-list 腾可视高度」，能白拿的 6px 不还回去。 */
/* rail 顶部按钮组（宿主 .bt-rail-top）：11-28 曾收 gap 8→4 / padding 8→0 换 20px，
 * 越权，已整条回滚并删除对应 CSS 规则；此处不留常量。 */
/* 形态标记属性（挂在 .bt-side 上，供 85-css 分形态写规则）。 */
var SE_SCROLLJUMP_FORM_ATTR = "data-se-sj-form";
/* rail 形态的 body 级标记（v5 §3.1）：85-css 用 body[data-se-sj-rail] 选择器
 * 给升级 badge 让位，替代原先的 :has(> [data-se-scroll-jump-layer])——:has()
 * 不支持的宿主会整条规则丢弃，badge 又压回右上格，等于把 bug 留成环境依赖。 */
var SE_SJ_RAIL_BODY_ATTR = "data-se-sj-rail";
/* 视觉角标 28×28 贴各自命中格的**外角**（§3.1）。四枚共用同一尺寸。 */
var SE_SJ_TRIANGLE_SIZE = 28;
var SE_SCROLLJUMP_TOP_D =
  "M6 4h12v2H6zm.707 11.707L11 11.414V20h2v-8.586l4.293 4.293l1.414-1.414L12 7.586l-6.707 6.707z";
var SE_SCROLLJUMP_BOTTOM_D =
  "M6 18h12v2H6zm5-14v8.586L6.707 8.293L5.293 9.707L12 16.414l6.707-6.707l-1.414-1.414L13 12.586V4z";
/* 组间跳用双箭头（chevrons，24 坐标系），与「滚到顶/底」的单箭头区分语义：
 * prev = 双上箭头（上一组在上方），next = 双下箭头（下一组在下方）。 */
var SE_SJ_CHEVRONS_UP_D =
  "M12 3.5L4.5 11h3.4L12 6.9 16.1 11h3.4zM12 12.5L4.5 20h3.4L12 15.9 16.1 20h3.4z";
var SE_SJ_CHEVRONS_DOWN_D =
  "M12 20.5L4.5 13h3.4L12 17.1 16.1 13h3.4zM12 11.5L4.5 4h3.4L12 8.1 16.1 4h3.4z";
/* 四枚角钮的英文名（用户 11-30 指定）→ 落 data-se-sj-name，供量测对账。 */
var SE_SJ_LABELS = {
  top: "scroll-bt-list-top",
  bottom: "scroll-bt-list-bottom",
  prev: "scroll-previous-group",
  next: "scroll-next-group"
};
/* aria-label / title（W32 口径，中文可读名）。
 * 2026-11-30 21:2x 文案更正：实现是「逐头推进」——人在组中间时第一次按
 * 回到本组头，所以 title 不能写「跳到上一组/下一组」（那是跨组语义），
 * 统一改成「上一个分组头 / 下一个分组头」。四个英文名与 data-se-sj-name 不动。 */
var SE_SJ_ARIA = {
  top: "滚动到 bt-list 顶部",
  bottom: "滚动到 bt-list 底部",
  prev: "跳到上一个分组头",
  next: "跳到下一个分组头"
};
var seSjTopBtn = null;
var seSjBottomBtn = null;
var seSjPrevBtn = null;
var seSjNextBtn = null;
var seSjLayer = null;
var seSjHost = null;       /* foot（保留 36px 紧凑规则作用域） */
var seSjScope = null;      /* .bt-side.bt-rail（list margin-block-end 让位作用域） */
var seSjList = null;
var seSjResizeBound = false;
var seSjForm = null;       /* "rail" | "wide"（形态，不是视口） */
var seSjWideNarrowWarned = false;
var seSjMissCount = 0;     /* 宿主结构缺失轮数（S6：禁止静默守卫） */
var seSjMissWarned = false;
var seSjMissReason = "";
var seSjResizeObserver = null;
var seSjObservedList = null;
/* 缓存上次定位（先比后写，§7）。 */
var seSjLastLeft = null;
var seSjLastTop = null;
var seSjLastWidth = null;
var seSjLastBarH = null;
/* 边缘容差 1px：宿主滚动可能带小数（平滑滚动中途），<=1 视为在顶。 */
var SE_SJ_EDGE_EPS = 1;

function seScrollJumpIcon(which) {
  /* 角标 = 等边三角去除斜边：只画构成该角的两条边，同一 stroke、2.5px、
   * var(--bt-accent, currentColor)，focus-visible 再加粗到 3.5（85-css）。
   * 四角对应：
   *   top（左上）   = 左边 + 顶边：M1.25 26.75 V1.25 H26.75
   *   bottom（左下）= 左边 + 底边：M1.25 1.25 V26.75 H26.75
   *   prev（右上）  = 顶边 + 右边：M1.25 1.25 H26.75 V26.75
   *   next（右下）  = 右边 + 底边：M26.75 1.25 V26.75 H1.25
   * viewBox 0 0 28 28、svg 28×28；2.5 stroke 半宽 1.25，path 内缩 1.25
   * 让描边正好贴住盒边界、不被裁半（svg 盒尺寸 = 视觉尺寸，便于量测）。 */
  var SVG = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "28");
  svg.setAttribute("height", "28");
  svg.setAttribute("viewBox", "0 0 28 28");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var OUTLINE_D = {
    top: "M1.25 26.75 V1.25 H26.75",
    bottom: "M1.25 1.25 V26.75 H26.75",
    prev: "M1.25 1.25 H26.75 V26.75",
    next: "M26.75 1.25 V26.75 H1.25"
  };
  var outline = document.createElementNS(SVG, "path");
  outline.setAttribute("d", OUTLINE_D[which] || OUTLINE_D.top);
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke", "var(--bt-accent, currentColor)");
  outline.setAttribute("stroke-width", "2.5");
  outline.setAttribute("stroke-linejoin", "miter");
  outline.setAttribute("data-se-sj-outline", "");
  svg.appendChild(outline);
  /* 箭头沿用 Boxicons v2 官方 24 坐标系，缩到 14×14（scale 0.5833），
   * 摆进各自角标的内侧空档（3.5 起，避开 2.5 描边）。
   * 组间跳用双箭头（chevrons），与「滚到顶/底」的单箭头区分。 */
  var GLYPH_TF = {
    top: "translate(3.5 3.5) scale(0.5833)",
    bottom: "translate(3.5 10.5) scale(0.5833)",
    prev: "translate(10.5 3.5) scale(0.5833)",
    next: "translate(10.5 10.5) scale(0.5833)"
  };
  var g = document.createElementNS(SVG, "g");
  g.setAttribute("transform", GLYPH_TF[which] || GLYPH_TF.top);
  var p = document.createElementNS(SVG, "path");
  var glyphD;
  if (which === "top") glyphD = SE_SCROLLJUMP_TOP_D;
  else if (which === "bottom") glyphD = SE_SCROLLJUMP_BOTTOM_D;
  else if (which === "prev") glyphD = SE_SJ_CHEVRONS_UP_D;
  else glyphD = SE_SJ_CHEVRONS_DOWN_D;
  p.setAttribute("d", glyphD);
  p.setAttribute("fill", "currentColor");
  p.setAttribute("stroke", "none");
  g.appendChild(p);
  svg.appendChild(g);
  return svg;
}

function seScrollJumpMakeBtn(which) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-scroll-jump";
  /* aria-label = 用户 11-30 指定的四个英文名（逐字，可机器核对）；
   * title = 中文可读名（W32 口径），悬停提示用。 */
  btn.setAttribute("aria-label", SE_SJ_LABELS[which] || which);
  btn.setAttribute("title", SE_SJ_ARIA[which] || which);
  btn.setAttribute(SE_SCROLLJUMP_ATTR, which);
  btn.setAttribute("data-se-sj-name", SE_SJ_LABELS[which] || which);
  btn.__seSjFibre = FIBRE;
  btn.appendChild(seScrollJumpIcon(which));
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  });
  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seScrollJumpGo(which);
  });
  return btn;
}

function seScrollJumpList() {
  /* 作用对象唯一：`.bt-side > .bt-list`（两形态同一处，不限 .bt-rail）。 */
  var side = document.querySelector(".bt-leftcol > .bt-side") ||
    document.querySelector(".bt-side");
  if (!side) return null;
  for (var i = 0; i < side.children.length; i++) {
    var c = side.children[i];
    if (c.classList && c.classList.contains("bt-list")) return c;
  }
  return null;
}

/* ---- 组间跳：以 bt-list 当前滚动位置为基准找上/下一个分组头 ------------
 * 分组头 = section 边界，按 DOM 形态三选一（与 rankHeadSecId 同口径）：
 *   rail 展开态 .bt-rail-sec-div[data-sec-id]、rail 折叠态 .bt-rail-sec[data-sec-id]、
 *   wide .bt-sec[data-sec-id]；未分组合成头 [data-se-ung-head] / .bt-sec-ungrouped
 *   同样是分组边界，一并算头。
 * 位置用「元素 rect − list rect + scrollTop」换算成内容坐标，不依赖 offsetParent
 * 链（宿主有多层定位容器）。focus 隐藏功能把分组 display:none 后 rect 全 0，
 * 直接跳过——跳转会落到下一个可见分组头。 */
function seScrollJumpHeadTops(list) {
  var tops = [];
  try {
    var lr = list.getBoundingClientRect();
    var st = list.scrollTop;
    var sel = ".bt-rail-sec-div[data-sec-id],.bt-rail-sec[data-sec-id]," +
      ".bt-sec[data-sec-id],[" + SE_UNG_HEAD_ATTR + "],.bt-sec-ungrouped";
    var els = list.querySelectorAll(sel);
    /* 同一 section 会命中两个都带 data-sec-id 的元素（宿主 rail 折叠态
     * .bt-rail-sec[data-sec-id] 包住 .bt-rail-sec-div[data-sec-id]，
     * ds-bot/client.js:49935-49942），同一位置因此被返回两次。按 data-sec-id
     * 去重留最小 top；无 id 的（合成头 / 未分组头）按取整位置去重。 */
    var byKey = {};
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) continue;
      var t = r.top - lr.top + st;
      var sid = els[i].getAttribute ? els[i].getAttribute("data-sec-id") : null;
      var key = sid ? "id:" + sid : "t:" + Math.round(t);
      if (byKey[key] === undefined || t < byKey[key]) byKey[key] = t;
    }
    for (var k in byKey) {
      if (Object.prototype.hasOwnProperty.call(byKey, k)) tops.push(byKey[k]);
    }
    tops.sort(function (a, b) { return a - b; });
  } catch (e) {}
  return tops;
}

/* dir < 0 → 严格在当前滚动位置之上最近的头；dir > 0 → 之下最近的头。
 * 找不到返回 null（贴边）。ε 与顶/底判定同源。 */
function seScrollJumpPickHead(tops, cur, dir) {
  var best = null;
  for (var i = 0; i < tops.length; i++) {
    var t = tops[i];
    if (dir < 0) {
      if (t < cur - SE_SJ_EDGE_EPS && (best === null || t > best)) best = t;
    } else if (t > cur + SE_SJ_EDGE_EPS && (best === null || t < best)) {
      best = t;
    }
  }
  return best;
}

function seScrollJumpGo(which) {
  try {
    var list = seSjList && seSjList.isConnected ? seSjList : seScrollJumpList();
    if (!list) return;
    var top;
    if (which === "top") {
      top = 0;
    } else if (which === "bottom") {
      top = Math.max(0, list.scrollHeight - list.clientHeight);
    } else {
      /* prev / next：按当前滚动位置找最近的分组头（见上方口径注释）。
       * 贴边不循环：末组再按「下一组」绕回首组是一次大跨度、且与「下一组」
       * 语义相反的跳转；两端本就由「滚到顶/底」覆盖。找不到目标时该钮已被
       * refresh 隐藏（hidden 同时脱离指针与 Tab），这里直接返回。 */
      top = seScrollJumpPickHead(
        seScrollJumpHeadTops(list), list.scrollTop, which === "prev" ? -1 : 1);
      if (top === null) return;
      /* 与 refresh 同一条可达性守卫：目标在 max 之外就滚不过去。 */
      if (top > Math.max(0, list.scrollHeight - list.clientHeight) + 0.5) return;
    }
    if (typeof list.scrollTo === "function") list.scrollTo({ top: top, behavior: "auto" });
    else list.scrollTop = top;
    seScrollJumpRefresh();
  } catch (e) {}
}

/* 显隐判定唯一写入口。hidden 属性同时管渲染、指针与 Tab 顺序（§4）。
 * 条是 body 级 fixed 层，本段拥有其全部生命周期；不存在「wrap 游离中间态」
 * 问题（v1 在 popup 里踩过的 isConnected 清理坑与本段无关）。 */
function seScrollJumpRefresh() {
  try {
    var list = seSjList;
    if (!list || !list.isConnected) return;
    var overflow = list.scrollHeight > list.clientHeight + SE_SJ_EDGE_EPS;
    var atTop = list.scrollTop <= SE_SJ_EDGE_EPS;
    var atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - SE_SJ_EDGE_EPS;
    /* 组间跳两枚：不可滚时一并隐藏；否则按「上/下是否还有分组头」显隐。
     * 下一组头若落在最大可滚位置之外（滚不到它），按不可用处理：
     * 否则点下去只会被浏览器夹到 max，成为一枚「点了没反应」的死钮。 */
    var tops = overflow ? seScrollJumpHeadTops(list) : [];
    var maxTop = Math.max(0, list.scrollHeight - list.clientHeight);
    var prevT = seScrollJumpPickHead(tops, list.scrollTop, -1);
    var nextT = seScrollJumpPickHead(tops, list.scrollTop, 1);
    var hasPrev = prevT !== null;
    var hasNext = nextT !== null && nextT <= maxTop + 0.5;
    if (seSjTopBtn) seSjTopBtn.hidden = !overflow || atTop;
    if (seSjBottomBtn) seSjBottomBtn.hidden = !overflow || atBottom;
    if (seSjPrevBtn) seSjPrevBtn.hidden = !overflow || !hasPrev;
    if (seSjNextBtn) seSjNextBtn.hidden = !overflow || !hasNext;
  } catch (e) {}
}

/* 重定位：条 top = list.bottom、left = list.left − 0.5（§2.3 / §3.1）。
 * 先比后写；list 内部滚动不调用这里（盒不动）。 */
/* 形态判定（§2.4）：只看 foot 是否竖排，不看视口。 */
function seScrollJumpFormOf(foot) {
  if (!foot) return null;
  if (foot.classList && foot.classList.contains("bt-leftcol-foot-rail")) return "rail";
  var cs = null;
  try { cs = window.getComputedStyle(foot); } catch (e0) {}
  if (cs && cs.flexDirection === "column") return "rail";
  return "wide";
}

/* 宽屏：foot 行内最后一枚原生钮的右缘（条从这里起，到 foot.right 止）。 */
function seScrollJumpWideLeft(foot) {
  var right = 0;
  try {
    var kids = foot.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (!k.getBoundingClientRect) continue;
      if (k.getAttribute && k.getAttribute(SE_SCROLLJUMP_ATTR)) continue;
      var kr = k.getBoundingClientRect();
      if (kr.width <= 0) continue;
      if (kr.right > right) right = kr.right;
    }
  } catch (e1) {}
  return right;
}

/* 命中盒尺寸与四角落位全在 85-css（v5 §2.2：rail 上排 36×22 落 l=0/52、
 * 下排 24×22 落 l=0/64、t=0/126；wide 四枚 50%/50%）。
 * JS 只写层本身的 left/top/width/height：rail 高度 = foot.height（动态读，
 * 实测 148），wide 高度 = foot.height（44）。v4 的「层高恒 44」随锚点改到
 * foot 矩形一并作废（v5 §2.2 末），seScrollJumpBarHeight() 同轮删除（死代码）。 */
function seScrollJumpReposition() {
  try {
    if (!seSjLayer) return;
    var list = seSjList;
    if (!list || !list.isConnected) return;
    var foot = seSjHost;
    var fr = foot && foot.isConnected ? foot.getBoundingClientRect() : null;
    if (!fr) return;
    var left, top, width, height;
    if (seSjForm === "wide") {
      /* wide（v5 §2.3 = v4 §2.3 原样）：层 = 两枚宿主钮右侧空带。
       * left = 末钮右缘 + 2（2px 间隙是 v5 落实的硬判据），宽 = foot.right − left。 */
      var startX = seScrollJumpWideLeft(foot);
      left = Math.round(startX) + 2;
      width = Math.round(fr.right - left);
      top = Math.round(fr.top);
      height = Math.round(fr.height);
    } else {
      /* rail（v5 §2.2）：层矩形 = foot 矩形，横向扩到 88 宽整条带；
       * 左缘 = foot 中心 − 44（实测 25.5 + 18 − 44 = −0.5 → 0）。 */
      width = SE_SJ_RAIL_W;
      left = Math.round(fr.left + fr.width / 2 - SE_SJ_RAIL_W / 2) || 0;
      top = Math.round(fr.top);
      height = Math.round(fr.height);
    }
    if (seSjLastLeft !== left) {
      seSjLayer.style.left = left + "px";
      seSjLastLeft = left;
    }
    if (seSjLastTop !== top) {
      seSjLayer.style.top = top + "px";
      seSjLastTop = top;
    }
    if (seSjLastWidth !== width) {
      seSjLayer.style.width = width + "px";
      seSjLastWidth = width;
    }
    if (seSjLastBarH !== height) {
      seSjLayer.style.height = height + "px";
      seSjLastBarH = height;
    }
  } catch (e) {}
}

function seScrollJumpOnScroll() { seScrollJumpRefresh(); }
function seScrollJumpOnResize() {
  seScrollJumpReposition();
  seScrollJumpRefresh();
}

function seScrollJumpBindList(list) {
  if (list === seSjList) return;
  if (seSjList && seSjList.removeEventListener) {
    try { seSjList.removeEventListener("scroll", seScrollJumpOnScroll); } catch (e0) {}
  }
  if (seSjResizeObserver) {
    try { seSjResizeObserver.disconnect(); } catch (eRO) {}
    seSjResizeObserver = null;
  }
  seSjObservedList = null;
  seSjList = list || null;
  if (seSjList && seSjList.addEventListener) {
    seSjList.addEventListener("scroll", seScrollJumpOnScroll, { passive: true });
    /* list 尺寸变化（宿主侧栏展开/收起、视口高度变化）→ 重定位 + 重判显隐。 */
    if (typeof ResizeObserver === "function") {
      seSjResizeObserver = new ResizeObserver(function () {
        try {
          seScrollJumpReposition();
          seScrollJumpRefresh();
        } catch (eROCb) {}
      });
      try { seSjResizeObserver.observe(seSjList); seSjObservedList = seSjList; }
      catch (eROObs) { seSjResizeObserver = null; }
    }
  }
}

function seScrollJumpDispose() {
  seScrollJumpBindList(null);
  if (seSjResizeBound) {
    try { window.removeEventListener("resize", seScrollJumpOnResize); } catch (e) {}
    seSjResizeBound = false;
  }
  /* 摘 layer（含四钮）；清引用。 */
  if (seSjLayer && seSjLayer.parentNode) seSjLayer.parentNode.removeChild(seSjLayer);
  seSjLayer = null;
  /* 摘 body 上的 rail 标记，badge 让位规则随之失效（v5 §3.1）。 */
  try { document.body.removeAttribute(SE_SJ_RAIL_BODY_ATTR); } catch (eRB) {}
  seSjTopBtn = null;
  seSjBottomBtn = null;
  seSjPrevBtn = null;
  seSjNextBtn = null;
  /* 摘 foot host 标记（36px 紧凑规则作用域；只在本世代挂上的 foot 上移除）。 */
  if (seSjHost && seSjHost.removeAttribute) {
    try { seSjHost.removeAttribute(SE_SCROLLJUMP_HOST_ATTR); } catch (eH) {}
    try { seSjHost.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (eHF) {}
  }
  seSjHost = null;
  /* 摘 side scope 属性（list margin-block-end 让位；list 回 479）。 */
  if (seSjScope && seSjScope.removeAttribute) {
    try { seSjScope.removeAttribute(SE_SCROLLJUMP_SCOPE_ATTR); } catch (eS) {}
    try { seSjScope.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (eF) {}
  }
  seSjScope = null;
  seSjForm = null;
  seSjLastLeft = null;
  seSjLastTop = null;
  seSjLastWidth = null;
  seSjLastBarH = null;
  /* 兜底：本世代节点若被宿主搬到别处，按属性+世代标记再扫一遍。 */
  try {
    var leftovers = document.querySelectorAll("[" + SE_SCROLLJUMP_LAYER_ATTR + "]");
    for (var k = 0; k < leftovers.length; k++) {
      if (leftovers[k].__seSjFibre === FIBRE && leftovers[k].parentNode) {
        leftovers[k].parentNode.removeChild(leftovers[k]);
      }
    }
  } catch (e2) {}
}

/* 每趟 pass 收尾调用：两形态都常驻（§2.1）。只在宿主结构真的缺失时才全拆，
 * 并且留可查痕迹（团队红线：禁止静默守卫）。 */
function syncScrollJump() {
  try {
    var side = document.querySelector(".bt-leftcol > .bt-side") ||
      document.querySelector(".bt-side");
    var foot = document.querySelector(".bt-leftcol-foot");
    var list = seScrollJumpList();
    if (!side || !foot || !list) {
      /* 宿主结构缺失（首屏前几帧 / 侧栏被卸载 / 切形态中间态）。
       * 团队红线：禁止静默守卫 —— 计数与 warn 必须在任何早退之前，
       * 不得因「已有 layer」而跳过（那会让 miss 计数漏掉整段缺失）。
       * 同时必须 dispose：宿主结构没了还留着 layer，就是一枚几何过期的
       * 悬空按钮（可见、可 Tab 到、位置漂到视口外）。负控实测：
       * 不 dispose 时 layer 仍 isConnected/opacity=1/top 漂到 3851。 */
      seSjMissCount++;
      seSjMissReason = "side=" + (!!side) + " foot=" + (!!foot) + " list=" + (!!list);
      /* S6 可读计数：3097 侧能直接读 window.__SE_SJ_MISS__ 判「首屏前几帧」还是
       * 「持续缺失不出条」。只在真缺失时写，不是无条件往 window 上挂状态。 */
      try {
        window.__SE_SJ_MISS__ = seSjMissCount;
        window.__SE_SJ_MISS_REASON__ = seSjMissReason;
      } catch (eW0) {}
      if (!seSjMissWarned) {
        seSjMissWarned = true;
        try {
          console.warn("[se-scroll-jump] 宿主结构缺失，本轮不建条 " +
            seSjMissReason + " missCount=" + seSjMissCount);
        } catch (eW) {}
      }
      seScrollJumpDispose();
      return;
    }

    var form = seScrollJumpFormOf(foot) || "wide";
    seSjForm = form;

    /* host 标记：让 85-css 的 36px 紧凑规则只作用于这个 foot。 */
    if (seSjHost !== foot) {
      if (seSjHost && seSjHost.removeAttribute) {
        try { seSjHost.removeAttribute(SE_SCROLLJUMP_HOST_ATTR); } catch (ePH) {}
      }
      seSjHost = foot;
    }
    if (!foot.hasAttribute(SE_SCROLLJUMP_HOST_ATTR)) {
      foot.setAttribute(SE_SCROLLJUMP_HOST_ATTR, "");
      foot.__seSjHostFibre = FIBRE;
    }

    /* scope + form 属性：让 CSS 的叠半 / 行内两套规则只作用于这个 side。
     * 只给已有元素加属性，不往里插新子节点（§7）。 */
    if (seSjScope !== side) {
      if (seSjScope && seSjScope.removeAttribute) {
        try { seSjScope.removeAttribute(SE_SCROLLJUMP_SCOPE_ATTR); } catch (ePS) {}
        try { seSjScope.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (ePF) {}
      }
      seSjScope = side;
    }
    if (!side.hasAttribute(SE_SCROLLJUMP_SCOPE_ATTR)) {
      side.setAttribute(SE_SCROLLJUMP_SCOPE_ATTR, "");
      side.__seSjScopeFibre = FIBRE;
    }
    if (foot.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      foot.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
    }
    if (side.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      side.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
      /* 形态切换：条宽/位置/条高要重算，清缓存强制重写。 */
      seSjLastLeft = null;
      seSjLastTop = null;
      seSjLastWidth = null;
      seSjLastBarH = null;
    }

    /* 收编跨 HMR 世代残株：body 下带标记的旧 layer 若不属于本世代，直接摘。 */
    var stale = document.querySelectorAll("body > [" + SE_SCROLLJUMP_LAYER_ATTR + "]");
    for (var s = 0; s < stale.length; s++) {
      if (stale[s].__seSjFibre !== FIBRE) {
        if (stale[s].parentNode) stale[s].parentNode.removeChild(stale[s]);
      }
    }

    /* 建 layer + 四钮（幂等：只在缺失时建；已存在不动）。 */
    if (!seSjLayer || !seSjLayer.isConnected) {
      seSjLayer = document.createElement("div");
      seSjLayer.setAttribute(SE_SCROLLJUMP_LAYER_ATTR, "");
      seSjLayer.__seSjFibre = FIBRE;
      seSjLastLeft = null;
      seSjLastTop = null;
      seSjLastWidth = null;
      seSjLastBarH = null;
      seSjTopBtn = seScrollJumpMakeBtn("top");
      seSjBottomBtn = seScrollJumpMakeBtn("bottom");
      seSjPrevBtn = seScrollJumpMakeBtn("prev");
      seSjNextBtn = seScrollJumpMakeBtn("next");
      /* 四角定位全在 85-css（left/right + top/bottom + 50%/28%），JS 不写
       * 每枚按钮的 inline 几何；DOM 顺序只为可读性，不影响落位。 */
      seSjLayer.appendChild(seSjTopBtn);
      seSjLayer.appendChild(seSjPrevBtn);
      seSjLayer.appendChild(seSjBottomBtn);
      seSjLayer.appendChild(seSjNextBtn);
      document.body.appendChild(seSjLayer);
    }
    /* 条自带形态属性：85-css 的「rail 下排收窄」按它生效——条在 body 下，
     * 拿不到 .bt-side 上的形态属性。 */
    if (seSjLayer.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      seSjLayer.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
    }
    /* body 上的 rail 标记（v5 §3.1）：供 85-css 给升级 badge 让位。 */
    if (form === "rail") {
      if (document.body.getAttribute(SE_SJ_RAIL_BODY_ATTR) !== "") {
        document.body.setAttribute(SE_SJ_RAIL_BODY_ATTR, "");
      }
    } else if (document.body.getAttribute(SE_SJ_RAIL_BODY_ATTR) !== null) {
      document.body.removeAttribute(SE_SJ_RAIL_BODY_ATTR);
    }

    seScrollJumpBindList(list);
    if (!seSjResizeBound) {
      window.addEventListener("resize", seScrollJumpOnResize);
      seSjResizeBound = true;
    }

    /* 宽屏空带守卫：命中盒下限 44×44 要求条宽 ≥ 88；不足时留可查痕迹，
     * 不静默缩小、也不静默不出条（团队红线）。 */
    if (form === "wide") {
      var fr = foot.getBoundingClientRect();
      var startX = seScrollJumpWideLeft(foot);
      var barW = fr.right - startX;
      if (barW < 88 && !seSjWideNarrowWarned) {
        seSjWideNarrowWarned = true;
        try {
          console.warn("[sidebar-enhance] scroll-jump: 宽屏 foot 空带仅 " +
            Math.round(barW) + "px（<88），命中盒将被压缩到 " +
            Math.round(barW / 2) + "px 宽");
        } catch (eWN) {}
      }
    }

    seScrollJumpReposition();
    seScrollJumpRefresh();
  } catch (e) {}
}
/* ---- 群聊 Focus 浮层（focus-float）· v1-rev2 --------------------------------
 * 1) 仅在群聊（kind === "room"）右键菜单新增「提取到 Focus 浮层 / 从 Focus 浮层移回」；
 * 2) 浮层挂 document.body（position:fixed; z-index:28; top:50% translateY(-50%)），
 *    left = .bt-leftcol rect.right + 10（data-leaving 窗口及侧栏 hidden 态锁 10px）；
 * 3) 绝不物理搬移宿主 React 节点：原行打 data-se-ff-extracted="true" + display:none，
 *    syncPills 同步过滤；
 * 4) 侧栏 hidden 态保活：直接无参调用父级包装 fiber 的 entry.inject() 绕过
 *    renderer 的 runInject/bindInjectSources，取 hooks.roster.getSnapshot() 与 actions。
 */
var SE_FOCUS_FLOAT_ENABLED_KEY = "dsh-sidebar-enhance:focus-float-enabled";
var SE_FOCUS_FLOAT_ROOMS_KEY = "dsh-sidebar-enhance:focus-float-rooms";
/* 两个设置项（用户 2026-11-30 23:18）：
 * - Y 坐标：浮层期望中心的视口高度百分比，10%~90%；
 * - 最大高度：浮层高度上限的视口高度百分比，10%~90%（不是常驻高度）。
 * 实际高度跟随条目数量自然增长，少群组时不出现空洞；二者合体后展示框必须整体
 * 落在 [10%, 90%] 视口带内：h = min(内容高, maxH, 0.8H)，top = clamp(y*H - h/2, 0.1H, 0.9H - h)。
 */
var SE_FOCUS_FLOAT_HEIGHT_KEY = "dsh-sidebar-enhance:focus-float-height";
var SE_FOCUS_FLOAT_HEIGHT_DEFAULT = 70;
var SE_FOCUS_FLOAT_HEIGHT_MIN = 10;
var SE_FOCUS_FLOAT_HEIGHT_MAX = 90;
var SE_FOCUS_FLOAT_Y_KEY = "dsh-sidebar-enhance:focus-float-y";
var SE_FOCUS_FLOAT_Y_DEFAULT = 50;
var SE_FOCUS_FLOAT_Y_MIN = 10;
var SE_FOCUS_FLOAT_Y_MAX = 90;
var SE_FF_BAND_MIN = 10;
var SE_FF_BAND_MAX = 90;
var SE_FOCUS_FLOAT_EVENT = "dsh-sidebar-enhance:focus-float-change";
var SE_FF_ROOM_ITEM_ATTR = "data-se-room-item";
var SE_FF_ROW_ATTR = "data-se-ff-row";
var SE_FF_GAP = 10;

var seFfCachedRoomsRaw = null;
var seFfCachedRooms = [];
var seFfEl = null;
var seFfLeftCol = null;
var seFfResizeObs = null;
var seFfResizeBound = false;
var seFfSlideRaf = 0;
var seFfLastLeft = null;
var SE_FF_DRAG_EDGE_MIN = 8;
var SE_FF_DRAGGING_ATTR = "data-se-ff-dragging";
var seFfDragState = null;
var seFfMetaCache = Object.create(null);
var seFfHostCache = {
  entry: null,
  rosterSource: null,
  actions: null,
  unsub: null,
  debuggedMiss: false
};

function seFocusFloatReadEnabled() {
  try {
    if (typeof localStorage === "undefined") return true;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_ENABLED_KEY);
    return raw === null ? true : raw !== "0";
  } catch (e) {
    return true;
  }
}

function seFocusFloatWriteEnabled(on) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_ENABLED_KEY, on ? "1" : "0");
    }
  } catch (e) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { enabled: !!on } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_ENABLED_KEY, !!on);
}

function seFocusFloatClampHeight(raw) {
  var n = Number(raw);
  if (!isFinite(n)) return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  var r = Math.round(n);
  if (r < SE_FOCUS_FLOAT_HEIGHT_MIN) return SE_FOCUS_FLOAT_HEIGHT_MIN;
  if (r > SE_FOCUS_FLOAT_HEIGHT_MAX) return SE_FOCUS_FLOAT_HEIGHT_MAX;
  return r;
}

function seFocusFloatReadHeight() {
  try {
    if (typeof localStorage === "undefined") return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_HEIGHT_KEY);
    if (raw === null || raw === "") {
      localStorage.setItem(SE_FOCUS_FLOAT_HEIGHT_KEY, String(SE_FOCUS_FLOAT_HEIGHT_DEFAULT));
      return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
    }
    return seFocusFloatClampHeight(raw);
  } catch (e) {
    return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  }
}

function seFocusFloatClampY(raw) {
  var n = Number(raw);
  if (!isFinite(n)) return SE_FOCUS_FLOAT_Y_DEFAULT;
  var r = Math.round(n);
  if (r < SE_FOCUS_FLOAT_Y_MIN) return SE_FOCUS_FLOAT_Y_MIN;
  if (r > SE_FOCUS_FLOAT_Y_MAX) return SE_FOCUS_FLOAT_Y_MAX;
  return r;
}

function seFocusFloatReadY() {
  try {
    if (typeof localStorage === "undefined") return SE_FOCUS_FLOAT_Y_DEFAULT;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_Y_KEY);
    if (raw === null || raw === "") {
      localStorage.setItem(SE_FOCUS_FLOAT_Y_KEY, String(SE_FOCUS_FLOAT_Y_DEFAULT));
      return SE_FOCUS_FLOAT_Y_DEFAULT;
    }
    return seFocusFloatClampY(raw);
  } catch (e) {
    return SE_FOCUS_FLOAT_Y_DEFAULT;
  }
}

function seFocusFloatWriteY(pct) {
  var val = seFocusFloatClampY(pct);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_Y_KEY, String(val));
    }
  } catch (e) {}
  try {
    seFfLayout();
    seFfPlacePills();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { seFfPlacePills(); });
    }
  } catch (e1) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { yPct: val } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_Y_KEY, val);
  return val;
}

function seFfApplyHeight(layer) {
  var target = layer || seFfEl;
  if (!target) return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  var pct = seFocusFloatReadHeight();
  var yPct = seFocusFloatReadY();
  try {
    if (target.style.getPropertyValue("--se-ff-height-pct") !== String(pct)) {
      target.style.setProperty("--se-ff-height-pct", String(pct));
    }
    target.setAttribute("data-se-ff-height-pct", String(pct));
    if (!seFfDragState) target.setAttribute("data-se-ff-y-pct", String(yPct));
  } catch (e) {}
  try { seFfLayout(); } catch (eL) {}
  return pct;
}

function seFocusFloatWriteHeight(pct) {
  var val = seFocusFloatClampHeight(pct);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_HEIGHT_KEY, String(val));
    }
  } catch (e) {}
  try {
    seFfApplyHeight(seFfEl);
    seFfPlacePills();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { seFfPlacePills(); });
    }
  } catch (e1) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { heightPct: val } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_HEIGHT_KEY, val);
  return val;
}

function seFocusFloatNormalizeIds(raw) {
  var arr = raw;
  if (typeof raw === "string") {
    try { arr = JSON.parse(raw); } catch (e) { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < arr.length; i++) {
    var id = arr[i] == null ? "" : String(arr[i]).trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  return out;
}

function seFocusFloatReadRooms() {
  try {
    if (typeof localStorage === "undefined") return [];
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_ROOMS_KEY);
    if (raw === seFfCachedRoomsRaw) return seFfCachedRooms.slice();
    var parsed = seFocusFloatNormalizeIds(raw);
    seFfCachedRoomsRaw = raw;
    seFfCachedRooms = parsed;
    return parsed.slice();
  } catch (e) {
    return [];
  }
}

function seFocusFloatWriteRooms(ids) {
  var norm = seFocusFloatNormalizeIds(ids);
  var raw = JSON.stringify(norm);
  seFfCachedRoomsRaw = raw;
  seFfCachedRooms = norm.slice();
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_ROOMS_KEY, raw);
    }
  } catch (e) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { rooms: norm.slice() } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_ROOMS_KEY, norm.slice());
  return norm;
}

function seFocusFloatHas(roomId) {
  if (!roomId) return false;
  var id = String(roomId);
  var list = seFocusFloatReadRooms();
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) return true;
  }
  return false;
}

function seFocusFloatExtract(roomId) {
  if (!roomId) return false;
  var id = String(roomId).trim();
  if (!id) return false;
  var list = seFocusFloatReadRooms();
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) return false;
  }
  list.push(id);
  seFocusFloatWriteRooms(list);
  return true;
}

function seFocusFloatRestore(roomId) {
  if (!roomId) return false;
  var id = String(roomId).trim();
  var list = seFocusFloatReadRooms();
  var next = [];
  var changed = false;
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) { changed = true; continue; }
    next.push(list[i]);
  }
  if (changed) seFocusFloatWriteRooms(next);
  return changed;
}

function seFocusFloatRestoreAll() {
  var list = seFocusFloatReadRooms();
  if (!list.length) return false;
  seFocusFloatWriteRooms([]);
  return true;
}

/* ---- 宿主 actions 与 hooks.roster 解析（k3 ①② 约束）----------------------- */
function seFfUnsubRoster() {
  try {
    if (typeof seFfHostCache.unsub === "function") seFfHostCache.unsub();
  } catch (e) {}
  seFfHostCache.unsub = null;
}

function seFfValidRosterSnap(r) {
  return !!(r && typeof r === "object" && (r.roomsById || Array.isArray(r.rooms)));
}

function seFfResolveHost() {
  try {
    if (seFfHostCache.rosterSource && typeof seFfHostCache.rosterSource.getSnapshot === "function") {
      var cachedSnap = seFfHostCache.rosterSource.getSnapshot();
      if (seFfValidRosterSnap(cachedSnap) && seFfHostCache.actions) {
        return { actions: seFfHostCache.actions, roster: cachedSnap };
      }
    }
  } catch (eCache) {
    seFfHostCache.rosterSource = null;
    seFfUnsubRoster();
  }

  var anchors = [];
  try {
    var toggle = document.querySelector(".bt-title-toggle");
    if (toggle) anchors.push(toggle);
    var head = document.querySelector(".bt-head, .bt-pill");
    if (head) anchors.push(head);
    var row = document.querySelector(".bt-leftcol .bt-row");
    if (row) anchors.push(row);
  } catch (eQ) {}

  var foundActions = seFfHostCache.actions || null;
  for (var ai = 0; ai < anchors.length; ai++) {
    var f = typeof seMenuFiberOf === "function" ? seMenuFiberOf(anchors[ai]) : null;
    var depth = 0;
    while (f && depth++ < 80) {
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!foundActions && p.actions && typeof p.actions.openSession === "function") {
            foundActions = p.actions;
          }
          /* k3 ②：锚点只认 memoizedProps?.entry?.inject 形状，不认组件名；
           * k3 ①：直接无参调用 entry.inject() 绕过 runInject/bindInjectSources，
           * 否则 hooks.roster 会被剥成 useRoster Hook。 */
          if (p.entry && typeof p.entry.inject === "function") {
            var inj = null;
            try { inj = p.entry.inject(); } catch (eInj) { inj = null; }
            if (inj) {
              if (!foundActions && inj.actions && typeof inj.actions.openSession === "function") {
                foundActions = inj.actions;
              }
              var rs = inj.hooks && inj.hooks.roster;
              if (rs && typeof rs.getSnapshot === "function") {
                var snap = rs.getSnapshot();
                if (seFfValidRosterSnap(snap)) {
                  seFfHostCache.entry = p.entry;
                  seFfHostCache.rosterSource = rs;
                  seFfHostCache.actions = foundActions;
                  seFfHostCache.debuggedMiss = false;
                  seFfUnsubRoster();
                  if (typeof rs.subscribe === "function") {
                    try {
                      seFfHostCache.unsub = rs.subscribe(function () {
                        try { syncFocusFloat(); } catch (eSub) {}
                      });
                    } catch (eSubReg) {}
                  }
                  return { actions: foundActions, roster: snap };
                }
              }
            }
          }
        }
      } catch (eWalk) {}
      try { f = f.return; } catch (eRet) { break; }
    }
  }

  /* 第二方案（降级兜底）：扫描主聊天区会话流节点 fiber 的 p.roster 或 memoizedState。 */
  try {
    var streamAnchors = document.querySelectorAll(".bt-chat-rows, .bt-main, [data-msg-id]");
    for (var si = 0; si < streamAnchors.length && si < 6; si++) {
      var sf = typeof seMenuFiberOf === "function" ? seMenuFiberOf(streamAnchors[si]) : null;
      var sd = 0;
      while (sf && sd++ < 60) {
        try {
          var sp = sf.memoizedProps;
          if (sp) {
            if (!foundActions && sp.actions && typeof sp.actions.openSession === "function") {
              foundActions = sp.actions;
            }
            if (seFfValidRosterSnap(sp.roster)) {
              seFfHostCache.actions = foundActions;
              return { actions: foundActions, roster: sp.roster };
            }
          }
          var ms = sf.memoizedState;
          var mc = 0;
          while (ms && mc++ < 16) {
            var val = ms.memoizedState;
            if (val && typeof val === "object" && seFfValidRosterSnap(val.current || val)) {
              seFfHostCache.actions = foundActions;
              return { actions: foundActions, roster: val.current || val };
            }
            ms = ms.next;
          }
        } catch (eS) {}
        try { sf = sf.return; } catch (eSr) { break; }
      }
    }
  } catch (eStream) {}

  if (foundActions) seFfHostCache.actions = foundActions;
  if (!seFfHostCache.debuggedMiss) {
    seFfHostCache.debuggedMiss = true;
    try {
      console.debug("[sidebar-enhance] focus-float: unable to resolve entry.inject().hooks.roster");
    } catch (eLog) {}
  }
  return null;
}

/* ---- 群聊元数据提取与兜底缓存 -------------------------------------------- */
function seFfFindRoomInRoster(roster, roomId) {
  if (!roster || !roomId) return null;
  if (roster.roomsById && roster.roomsById[roomId]) return roster.roomsById[roomId];
  if (Array.isArray(roster.rooms)) {
    for (var i = 0; i < roster.rooms.length; i++) {
      var r = roster.rooms[i];
      if (r && r.id === roomId) return r;
    }
  }
  return null;
}

function seFfHasRoomTruth(roster) {
  if (!roster) return false;
  if (roster.roomsById && typeof roster.roomsById === "object") return true;
  if (Array.isArray(roster.rooms)) return true;
  return false;
}

var seFfCollapsedSecs = Object.create(null);
var seFfStructKey = "";
var seFfRowMap = new Map();
var seFfListEl = null;
var seFfScrollBound = null;
var seFfMaskSeq = 0;

function seFfFallbackSeats(count, frame) {
  if (count <= 1) return [[0, 0, frame]];
  if (count === 2) return [[0, 0, frame * 2 / 3], [frame / 3, frame / 3, frame * 2 / 3]];
  if (count === 3) {
    var sz = frame * 5 / 9;
    var rest = frame - sz;
    return [[rest / 2, 0, sz], [0, rest, sz], [rest, rest, sz]];
  }
  var half = frame / 2;
  return [[0, 0, half], [half, 0, half], [0, half, half], [half, half, half]];
}

function seFfSectionColorCss(sec) {
  if (!sec || !sec.id) return "";
  try {
    var snap = typeof seColorReadSnap === "function" ? seColorReadSnap() : null;
    if (snap && snap[sec.id]) return snap[sec.id];
  } catch (e0) {}
  var c = sec.color || "";
  if (!c) return "";
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (/^[a-z0-9-]+$/i.test(c)) return "var(--bt-ink-" + c + ")";
  return "";
}

function seFfScalePxAttr(style, prop, ratio) {
  var raw = style[prop];
  if (!raw || raw.indexOf("px") === -1) return;
  var n = parseFloat(raw);
  if (isFinite(n) && n > 0) {
    style[prop] = (Math.round(n * ratio * 100) / 100) + "px";
  }
}

function seFfRewriteMaskIds(root, roomId) {
  try {
    var masks = root.querySelectorAll("mask[id]");
    if (!masks.length) return;
    var prefix = "se-ff-" + String(roomId).replace(/[^a-zA-Z0-9_-]/g, "") + "-";
    for (var i = 0; i < masks.length; i++) {
      var oldId = masks[i].getAttribute("id");
      if (!oldId) continue;
      var newId = prefix + i;
      masks[i].setAttribute("id", newId);
      var refs = root.querySelectorAll('[mask="url(#' + oldId.replace(/"/g, '\\"') + ')"]');
      for (var j = 0; j < refs.length; j++) {
        refs[j].setAttribute("mask", "url(#" + newId + ")");
      }
    }
  } catch (e) {}
}

function seFfCloneLiveAvatarHtml(liveRow, roomId) {
  try {
    if (!liveRow) return "";
    var src = liveRow.querySelector(":scope > .bt-cluster") || liveRow.querySelector(":scope > .bt-mark");
    if (!src) return "";
    var clone = src.cloneNode(true);
    var curW = parseFloat(clone.style && clone.style.width) || 0;
    if (!curW && liveRow.closest && liveRow.closest(".bt-side:not(.bt-rail)")) curW = 36;
    if (curW > 0 && Math.abs(curW - 44) > 0.5) {
      var ratio = 44 / curW;
      clone.style.width = "44px";
      clone.style.height = "44px";
      if (clone.style.getPropertyValue && clone.style.getPropertyValue("--bt-size")) {
        clone.style.setProperty("--bt-size", "44px");
      }
      var marks = clone.classList && clone.classList.contains("bt-cluster")
        ? clone.querySelectorAll(".bt-mark")
        : [];
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        seFfScalePxAttr(m.style, "left", ratio);
        seFfScalePxAttr(m.style, "top", ratio);
        seFfScalePxAttr(m.style, "width", ratio);
        seFfScalePxAttr(m.style, "height", ratio);
        if (m.style.getPropertyValue && m.style.getPropertyValue("--bt-size")) {
          var bs = parseFloat(m.style.getPropertyValue("--bt-size"));
          if (isFinite(bs) && bs > 0) m.style.setProperty("--bt-size", (Math.round(bs * ratio * 100) / 100) + "px");
        }
      }
    }
    if (clone.tagName) {
      clone.removeAttribute("data-live");
      clone.removeAttribute("data-poke");
    }
    var innerMarks = clone.querySelectorAll("[data-live], [data-poke]");
    for (var k = 0; k < innerMarks.length; k++) {
      innerMarks[k].removeAttribute("data-live");
      innerMarks[k].removeAttribute("data-poke");
    }
    seFfRewriteMaskIds(clone, roomId);
    return clone.outerHTML || "";
  } catch (e) {
    return "";
  }
}

function seFfCaptureMetaFromDom(roomId) {
  try {
    var row = document.querySelector('.bt-leftcol .bt-row[data-room-id="' + roomId.replace(/"/g, '\\"') + '"]');
    if (!row) return null;
    var titleEl = row.querySelector(".bt-row-title");
    var name = row.getAttribute("title") || (titleEl && titleEl.textContent) || "";
    var aria = row.getAttribute("aria-label") || "";
    if (!name && aria) name = aria.split(", ")[0] || "";
    var img = row.querySelector("img.bt-mark-img");
    var avatarSrc = img ? (img.getAttribute("src") || "") : "";
    var avatarHtml = seFfCloneLiveAvatarHtml(row, roomId);
    var pinned = !!row.querySelector(".bt-pin");
    var working = typeof isWorkingRow === "function" ? isWorkingRow(row) : !!row.querySelector(".bt-badge-working");
    var waitKind = row.querySelector(".bt-unread-wait, .bt-dot-wait") ? "wait" : "";
    var unread = !!(row.querySelector(".bt-unread:not(.bt-unread-wait)") ||
                    (row.querySelector(".bt-dot") && !row.querySelector(".bt-dot-wait")));
    if (!unread && typeof hasUnreadLabel === "function" && hasUnreadLabel(row)) unread = true;
    var ask = typeof askStatus === "function" ? askStatus(row) : { state: "none", label: "" };
    var active = row.getAttribute("aria-current") === "page";
    var prev = seFfMetaCache[roomId];
    var meta = {
      id: roomId,
      name: name || (prev && prev.name) || roomId,
      ariaLabel: aria || (prev && prev.ariaLabel) || name || roomId,
      avatarSrc: avatarSrc || (prev && prev.avatarSrc) || "",
      avatarHtml: avatarHtml || (prev && prev.avatarHtml) || "",
      pinned: pinned,
      unread: unread,
      waitKind: waitKind,
      working: working,
      ask: ask,
      active: active,
      sectionId: (prev && prev.sectionId) || null,
      sectionName: (prev && prev.sectionName) || "",
      sectionInk: (prev && prev.sectionInk) || "",
      sectionOrder: (prev && typeof prev.sectionOrder === "number") ? prev.sectionOrder : 9999,
      members: (prev && prev.members) || []
    };
    seFfMetaCache[roomId] = meta;
    return meta;
  } catch (e) {
    return null;
  }
}

function seFfBuildRoomMeta(roomId, host) {
  var domMeta = seFfCaptureMetaFromDom(roomId);
  var cached = seFfMetaCache[roomId];
  var roster = host && host.roster;
  var room = seFfFindRoomInRoster(roster, roomId);
  if (room) {
    var active = false;
    try {
      var activeId = roster.activeId || roster.currentId || roster.selectedId || roster.activeRoomId || "";
      var activeSess = roster.activeSessionId || roster.currentSessionId || "";
      active = !!(
        room.active ||
        (activeId && activeId === roomId) ||
        (activeSess && room.sessionId && activeSess === room.sessionId) ||
        (domMeta && domMeta.active)
      );
    } catch (eA) {}
    var unread = !!(room.unread || room.hasUnread || (room.unreadCount > 0));
    if (!unread && roster.unreadById && roster.unreadById[roomId]) unread = true;
    try {
      var uMarks = typeof readUnreadMarksSnap === "function" ? readUnreadMarksSnap() : null;
      if (!unread && uMarks && (uMarks.has(room.sessionId || roomId) || uMarks.has(roomId))) unread = true;
    } catch (eUm) {}
    var waitKind = "";
    if (room.waiting || room.needsApproval || room.hasQuestion) waitKind = "wait";
    if (!waitKind && domMeta && domMeta.waitKind) waitKind = domMeta.waitKind;
    var secId = room.sectionId || null;
    var secName = "";
    var secInk = "";
    var secOrder = 9999;
    if (secId && Array.isArray(roster.sections)) {
      for (var si = 0; si < roster.sections.length; si++) {
        var sec = roster.sections[si];
        if (sec && sec.id === secId) {
          secName = sec.name || "";
          secInk = seFfSectionColorCss(sec);
          secOrder = si;
          break;
        }
      }
    }
    var avatarSrc = room.avatarUrl || (room.avatar && room.avatar.image) || room.iconUrl ||
      (domMeta ? domMeta.avatarSrc : (cached ? cached.avatarSrc : "")) || "";
    var meta = {
      id: roomId,
      name: room.name || room.title || (domMeta && domMeta.name) || (cached && cached.name) || roomId,
      ariaLabel: (domMeta && domMeta.ariaLabel) || room.name || roomId,
      avatarSrc: avatarSrc,
      avatarHtml: (domMeta && domMeta.avatarHtml) || (cached && cached.avatarHtml) || "",
      pinned: !!(room.pinned || (domMeta && domMeta.pinned)),
      unread: unread || (domMeta ? domMeta.unread : false),
      waitKind: waitKind,
      working: domMeta ? domMeta.working : !!(cached && cached.working),
      ask: (domMeta && domMeta.ask) || (cached && cached.ask) || { state: "none", label: "" },
      active: active,
      sectionId: secId,
      sectionName: secName,
      sectionInk: secInk,
      sectionOrder: secOrder,
      members: Array.isArray(room.members) ? room.members.slice() : ((cached && cached.members) || [])
    };
    seFfMetaCache[roomId] = meta;
    return meta;
  }
  if (domMeta) return domMeta;
  if (cached) return cached;
  return {
    id: roomId,
    name: roomId,
    ariaLabel: roomId,
    avatarSrc: "",
    avatarHtml: "",
    pinned: false,
    unread: false,
    waitKind: "",
    working: false,
    ask: { state: "none", label: "" },
    active: false,
    sectionId: null,
    sectionName: "",
    sectionInk: "",
    sectionOrder: 9999,
    members: []
  };
}

/* ---- 浮层图标与 DOM 构造 -------------------------------------------------- */
function seFfFloatIconSvg() {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var rect1 = document.createElementNS(NS, "rect");
  rect1.setAttribute("x", "2");
  rect1.setAttribute("y", "2.5");
  rect1.setAttribute("width", "12");
  rect1.setAttribute("height", "11");
  rect1.setAttribute("rx", "2");
  rect1.setAttribute("stroke", "currentColor");
  rect1.setAttribute("stroke-width", "1.3");
  svg.appendChild(rect1);
  var rect2 = document.createElementNS(NS, "rect");
  rect2.setAttribute("x", "8");
  rect2.setAttribute("y", "5");
  rect2.setAttribute("width", "4.5");
  rect2.setAttribute("height", "6");
  rect2.setAttribute("rx", "1");
  rect2.setAttribute("fill", "currentColor");
  svg.appendChild(rect2);
  return svg;
}

function seFfReturnIconSvg() {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var p = document.createElementNS(NS, "path");
  p.setAttribute("d", "M6.5 4L2.5 8l4 4M3 8h7.5a3 3 0 0 1 0 6H9");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.appendChild(p);
  return svg;
}

function seFfMakeAvatar(meta, host) {
  if (meta.avatarHtml) {
    var box = document.createElement("div");
    box.innerHTML = meta.avatarHtml;
    var cloned = box.firstElementChild;
    if (cloned) return cloned;
  }
  var members = meta.members || [];
  var byId = host && host.roster && host.roster.byId ? host.roster.byId : {};
  if (members.length > 0) {
    var shown = members.slice(0, 4);
    var cluster = document.createElement("span");
    cluster.className = "bt-cluster";
    cluster.style.width = "44px";
    cluster.style.height = "44px";
    var seats = seFfFallbackSeats(shown.length, 44);
    for (var i = 0; i < shown.length; i++) {
      var bid = shown[i];
      var bot = byId[bid];
      var seat = seats[i] || [0, 0, 44];
      var m = document.createElement("span");
      m.className = "bt-mark se-ff-fallback-mark";
      m.style.left = seat[0] + "px";
      m.style.top = seat[1] + "px";
      m.style.width = seat[2] + "px";
      m.style.height = seat[2] + "px";
      m.style.fontSize = Math.max(9, Math.round(seat[2] * 0.44)) + "px";
      var imgUrl = bot && bot.avatar && bot.avatar.image;
      if (imgUrl) {
        var bimg = document.createElement("img");
        bimg.className = "bt-mark-img";
        bimg.src = imgUrl;
        bimg.alt = "";
        m.appendChild(bimg);
      } else {
        var bColor = (bot && bot.avatar && bot.avatar.color) || (bot && bot.color) || "";
        if (bColor && /^#[0-9a-f]{3,8}$/i.test(bColor)) m.style.background = bColor;
        else if (bColor && /^[a-z0-9-]+$/i.test(bColor)) m.style.background = "var(--bt-ink-" + bColor + ", var(--bt-accent))";
        m.textContent = ((bot && bot.name) || bid || "?").trim().slice(0, 1).toUpperCase();
      }
      cluster.appendChild(m);
    }
    return cluster;
  }
  var mark = document.createElement("span");
  mark.className = "bt-mark se-ff-fallback-mark";
  mark.style.width = "44px";
  mark.style.height = "44px";
  if (meta.avatarSrc) {
    var img = document.createElement("img");
    img.className = "bt-mark-img";
    img.src = meta.avatarSrc;
    img.alt = "";
    mark.appendChild(img);
    return mark;
  }
  mark.textContent = (meta.name || "?").trim().slice(0, 1).toUpperCase();
  return mark;
}

/* ---- 浮层定位与 ResizeObserver（k3 ③④ 约束）------------------------------ */
function seFfCancelSlideRaf() {
  if (seFfSlideRaf && typeof cancelAnimationFrame === "function") {
    try { cancelAnimationFrame(seFfSlideRaf); } catch (e) {}
  }
  seFfSlideRaf = 0;
}

function seFfAttachLeftColObserver(col) {
  if (col === seFfLeftCol) return;
  try {
    if (seFfResizeObs) seFfResizeObs.disconnect();
  } catch (e) {}
  seFfResizeObs = null;
  seFfLeftCol = col || null;
  if (!col || typeof ResizeObserver !== "function") return;
  try {
    seFfResizeObs = new ResizeObserver(function () {
      seFfPosition();
    });
    seFfResizeObs.observe(col);
  } catch (e2) {
    seFfResizeObs = null;
  }
}

function seFfPosition() {
  if (seFfDragState) return;
  if (!seFfEl || !seFfEl.isConnected) return;
  var col = null;
  try { col = document.querySelector(".bt-leftcol"); } catch (e) {}
  seFfAttachLeftColObserver(col);
  var isLeaving = !!(col && col.hasAttribute("data-leaving"));
  var anchorRight = 0;
  /* k3 ④：data-leaving 窗口及侧栏卸载后 left 锁 10px，不跟随负的 rect.right。 */
  if (col && col.isConnected && !isLeaving) {
    try {
      var rect = col.getBoundingClientRect();
      anchorRight = Math.max(0, rect.right);
    } catch (eR) {
      anchorRight = 0;
    }
  }
  var leftPx = Math.round(anchorRight + SE_FF_GAP) + "px";
  if (seFfLastLeft !== leftPx) {
    seFfEl.style.left = leftPx;
    try { seFfEl.style.setProperty("--se-ff-left", leftPx); } catch (eV) {}
    seFfLastLeft = leftPx;
  }
  if (col && col.isConnected && col.hasAttribute("data-sliding") && !isLeaving) {
    if (!seFfSlideRaf && typeof requestAnimationFrame === "function") {
      seFfSlideRaf = requestAnimationFrame(function () {
        seFfSlideRaf = 0;
        seFfPosition();
      });
    }
  } else {
    seFfCancelSlideRaf();
  }
  seFfLayout();
}

var seFfRailObs = null;
var seFfRailObsTarget = null;

/* 内容高度变化（增删群组、组头折叠）后重算 top，保证展示框始终在 10%~90% 带内。 */
function seFfObserveRail(rail) {
  if (!rail || typeof ResizeObserver !== "function") return;
  if (seFfRailObsTarget === rail && seFfRailObs) return;
  try { if (seFfRailObs) seFfRailObs.disconnect(); } catch (e) {}
  seFfRailObs = null;
  seFfRailObsTarget = rail;
  try {
    seFfRailObs = new ResizeObserver(function () {
      seFfLayout();
    });
    seFfRailObs.observe(rail);
  } catch (e2) {
    seFfRailObs = null;
  }
}

function seFfReleaseRailObserver() {
  try { if (seFfRailObs) seFfRailObs.disconnect(); } catch (e) {}
  seFfRailObs = null;
  seFfRailObsTarget = null;
}

function seFfDragBand(h, vh) {
  var safeMin = SE_FF_DRAG_EDGE_MIN;
  var bandTop = Math.max(safeMin, Math.round((vh * SE_FF_BAND_MIN) / 100));
  var bandBottom = Math.min(vh - safeMin, Math.round((vh * SE_FF_BAND_MAX) / 100));
  var minTop = bandTop;
  var maxTop = Math.max(minTop, bandBottom - h);
  return { minTop: minTop, maxTop: maxTop, bandTop: bandTop, bandBottom: bandBottom };
}

function seFfTopToYPct(top, h, vh) {
  if (!(vh > 0)) return SE_FOCUS_FLOAT_Y_DEFAULT;
  return seFocusFloatClampY(Math.round(((top + h / 2) / vh) * 100));
}

/* ---- 拖动生命周期（单测按 >>> FF-DRAG-CORE 标记抽取）----
 * 绑定/解绑成对出现：pointerdown 调 seFfBindDragListeners()；任何结束路径
 * （pointerup / pointercancel / lostpointercapture / 浮层被移除 / dispose）
 * 统一走 seFfEndDrag()。seFfDragBound 保证解绑只发生一次，seFfDragState
 * 置空后重复调用不会再写服务端。 */
// >>> FF-DRAG-CORE
var seFfDragBound = false;

function seFfOnDragMove(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  if (!st.layer || !st.layer.isConnected) {
    seFfEndDrag(false, e);
    return;
  }
  var bounds = seFfDragBand(st.dragH, st.dragVh);
  var nextTop = Math.round(st.startTop + (e.clientY - st.startClientY));
  if (nextTop < bounds.minTop) nextTop = bounds.minTop;
  if (nextTop > bounds.maxTop) nextTop = bounds.maxTop;
  if (nextTop !== st.startTop) st.moved = true;
  st.curTop = nextTop;
  var topCss = nextTop + "px";
  if (st.layer.style.top !== topCss) st.layer.style.top = topCss;
  if (st.layer.style.transform !== "none") st.layer.style.transform = "none";
  try {
    st.layer.setAttribute("data-se-ff-top", String(nextTop));
    st.layer.setAttribute("data-se-ff-y-pct", String(seFfTopToYPct(nextTop, st.dragH, st.dragVh)));
  } catch (eA) {}
}

function seFfOnDragUp(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(true, e);
}

function seFfOnDragCancel(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(false, e);
}

/* 元素被移除、捕获被抢走等异常场景下浏览器直接丢弃指针捕获：不补这条
 * 监听，pointerup 永远不会来，拖动状态与 window 监听会挂到下次 pointer
 * 事件或 dispose 才清。 */
function seFfOnDragLostCapture(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(false, e);
}

function seFfBindDragListeners() {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  window.addEventListener("pointermove", seFfOnDragMove, true);
  window.addEventListener("pointerup", seFfOnDragUp, true);
  window.addEventListener("pointercancel", seFfOnDragCancel, true);
  window.addEventListener("lostpointercapture", seFfOnDragLostCapture, true);
  seFfDragBound = true;
}

function seFfUnbindDragListeners() {
  if (!seFfDragBound) return;
  seFfDragBound = false;
  if (typeof window === "undefined" || typeof window.removeEventListener !== "function") return;
  try { window.removeEventListener("pointermove", seFfOnDragMove, true); } catch (e1) {}
  try { window.removeEventListener("pointerup", seFfOnDragUp, true); } catch (e2) {}
  try { window.removeEventListener("pointercancel", seFfOnDragCancel, true); } catch (e3) {}
  try { window.removeEventListener("lostpointercapture", seFfOnDragLostCapture, true); } catch (e4) {}
}

/* 幂等：第一次调用把 seFfDragState 置空并解绑；之后的调用在 !st 分支
 * 直接返回，不再 removeEventListener，也不会第二次写服务端。 */
function seFfEndDrag(commit, ev) {
  var st = seFfDragState;
  if (!st) {
    seFfUnbindDragListeners();
    return;
  }
  seFfDragState = null;
  seFfUnbindDragListeners();
  try {
    if (ev && typeof ev.pointerId === "number" && st.handle && st.handle.releasePointerCapture) {
      if (!st.handle.hasPointerCapture || st.handle.hasPointerCapture(ev.pointerId)) {
        st.handle.releasePointerCapture(ev.pointerId);
      }
    }
  } catch (eRel) {}
  try {
    if (st.layer && st.layer.hasAttribute(SE_FF_DRAGGING_ATTR)) {
      st.layer.removeAttribute(SE_FF_DRAGGING_ATTR);
    }
  } catch (eAttr) {}
  if (commit && st.moved && st.layer && st.layer.isConnected && st.dragVh > 0) {
    seFocusFloatWriteY(seFfTopToYPct(st.curTop, st.dragH, st.dragVh));
  } else {
    try { seFfLayout(); } catch (eLay) {}
  }
}
// <<< FF-DRAG-CORE

function seFfBuildDragHandle() {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-ff-drag-handle";
  btn.setAttribute("draggable", "false");
  btn.setAttribute("aria-label", "拖动调整垂直位置");
  btn.setAttribute("title", "上下拖动调整位置（双击重置）");
  var bar = document.createElement("span");
  bar.className = "se-ff-drag-bar";
  bar.setAttribute("aria-hidden", "true");
  btn.appendChild(bar);
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (eS) {}
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var layer = seFfEl;
    if (!layer || !layer.isConnected) return;
    var vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 0;
    if (!(vh > 0)) return;
    var rail = null;
    try { rail = layer.querySelector(".se-ff-rail"); } catch (eQ) {}
    var h = 0;
    try { h = Math.round((rail || layer).getBoundingClientRect().height); } catch (eR1) { h = 0; }
    if (!(h > 0)) {
      try { h = Math.round(layer.getBoundingClientRect().height); } catch (eR2) { h = 0; }
    }
    var startTop = 0;
    try { startTop = Math.round(layer.getBoundingClientRect().top); } catch (eR3) { startTop = 0; }
    seFfEndDrag(false);
    seFfDragState = {
      layer: layer,
      handle: btn,
      pointerId: typeof e.pointerId === "number" ? e.pointerId : null,
      startClientY: e.clientY,
      startTop: startTop,
      dragH: h,
      dragVh: vh,
      curTop: startTop,
      moved: false
    };
    try { layer.setAttribute(SE_FF_DRAGGING_ATTR, "true"); } catch (eA) {}
    try {
      if (btn.setPointerCapture && typeof e.pointerId === "number") {
        btn.setPointerCapture(e.pointerId);
      }
    } catch (eCap) {}
    seFfBindDragListeners();
  });
  btn.addEventListener("click", function (e) {
    try { e.stopPropagation(); } catch (eS) {}
  });
  btn.addEventListener("dblclick", function (e) {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch (eS) {}
    seFfEndDrag(false);
    seFocusFloatWriteY(SE_FOCUS_FLOAT_Y_DEFAULT);
  });
  return btn;
}

/**
 * 竖向布局：Y 坐标（期望中心）+ 最大高度（上限）合体约束。
 * 1) 可用带 band = [10%, 90%] × 视口高，bandH = 0.8H；
 * 2) 高度上限 maxH = min(最大高度% × H, bandH)，交给 CSS max-height；
 * 3) 实际高度 h 由内容决定（不设死高度，少群组时不出空洞），超出则内部滚动；
 * 4) top = clamp(Y% × H − h/2, bandTop, bandBottom − h)，因此框整体落在带内。
 */
function seFfLayout() {
  if (seFfDragState) return;
  var el = seFfEl;
  if (!el || !el.isConnected) return;
  var vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 0;
  if (!(vh > 0)) return;
  var rail = null;
  try { rail = el.querySelector(".se-ff-rail"); } catch (eQ) {}
  var yPct = seFocusFloatReadY();
  var maxPct = seFocusFloatReadHeight();
  var bandTop = Math.round((vh * SE_FF_BAND_MIN) / 100);
  var bandBottom = Math.round((vh * SE_FF_BAND_MAX) / 100);
  var bandH = Math.max(0, bandBottom - bandTop);
  var maxH = Math.min(Math.round((vh * maxPct) / 100), bandH);
  if (rail) {
    seFfObserveRail(rail);
    var maxCss = maxH + "px";
    if (rail.style.maxHeight !== maxCss) rail.style.maxHeight = maxCss;
  }
  var h = 0;
  try {
    h = Math.round((rail || el).getBoundingClientRect().height);
  } catch (eR) {
    h = 0;
  }
  if (!(h > 0)) h = Math.min(maxH, Math.round(vh / 2));
  if (h > bandH) h = bandH;
  var bounds = seFfDragBand(h, vh);
  var top = Math.round((vh * yPct) / 100 - h / 2);
  if (top < bounds.minTop) top = bounds.minTop;
  if (top > bounds.maxTop) top = bounds.maxTop;
  var topCss = top + "px";
  if (el.style.top !== topCss) el.style.top = topCss;
  if (el.style.transform !== "none") el.style.transform = "none";
  /* data-se-ff-top/-maxh/-h/-y-pct/-height-pct 是给外部探针（qa-gate / 判形脚本）
   * 读的观测契约：仓库内没有别的消费者，改动这些名字要同步探针。 */
  try {
    el.setAttribute("data-se-ff-top", String(top));
    el.setAttribute("data-se-ff-maxh", String(maxH));
    el.setAttribute("data-se-ff-h", String(h));
    el.setAttribute("data-se-ff-y-pct", String(yPct));
  } catch (eA) {}
}

function seFfBindResize() {
  if (seFfResizeBound || typeof window === "undefined") return;
  try {
    window.addEventListener("resize", seFfPosition, { passive: true });
    seFfResizeBound = true;
  } catch (e) {}
}

function seFfUnbindResize() {
  if (!seFfResizeBound || typeof window === "undefined") return;
  try {
    window.removeEventListener("resize", seFfPosition);
  } catch (e) {}
  seFfResizeBound = false;
}

/* ---- 浮层渲染与主同步 ---------------------------------------------------- */
function seFfEnsureLayer() {
  if (seFfEl && seFfEl.isConnected && seFfEl.__seFfFibre === FIBRE) return seFfEl;
  var old = null;
  try { old = document.querySelector("body > [" + SE_FOCUS_FLOAT_ATTR + "]"); } catch (e) {}
  if (old) {
    try { old.remove(); } catch (e2) {}
  }
  var wrap = document.createElement("div");
  wrap.className = "se-focus-float";
  wrap.setAttribute(SE_FOCUS_FLOAT_ATTR, "true");
  wrap.setAttribute("role", "region");
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  wrap.setAttribute("aria-label", zh ? "Focus 浮层" : "Focus Float");
  wrap.__seFfFibre = FIBRE;
  var list = document.createElement("div");
  list.className = "se-ff-list";
  wrap.appendChild(list);
  if (document.body) document.body.appendChild(wrap);
  seFfEl = wrap;
  seFfLastLeft = null;
  seFfBindResize();
  return wrap;
}

function seFfClearExtractedAttrs() {
  try {
    var nodes = document.querySelectorAll("[" + SE_FF_EXTRACTED_ATTR + "]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].removeAttribute(SE_FF_EXTRACTED_ATTR);
    }
  } catch (e) {}
}

var seFfFallbackMenuEl = null;

function seFfCloseFallbackMenu() {
  if (seFfFallbackMenuEl) {
    try { seFfFallbackMenuEl.remove(); } catch (e) {}
    seFfFallbackMenuEl = null;
  }
}

function seFfOpenFallbackMenu(roomId, x, y) {
  seFfCloseFallbackMenu();
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var menu = document.createElement("div");
  menu.className = "bt-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("data-se-ff-menu", roomId);
  menu.style.position = "fixed";
  menu.style.zIndex = "9999";

  function addItem(kind, label, iconSvg, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bt-menu-item";
    btn.setAttribute("role", "menuitem");
    btn.setAttribute(SE_FF_ROOM_ITEM_ATTR, kind);
    if (iconSvg) btn.appendChild(iconSvg);
    var sp = document.createElement("span");
    sp.className = "bt-menu-label";
    sp.textContent = label;
    btn.appendChild(sp);
    btn.addEventListener("pointerdown", function (ev) { try { ev.stopPropagation(); } catch (e0) {} });
    btn.addEventListener("click", function (ev) {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e0) {}
      seFfCloseFallbackMenu();
      onClick();
    });
    menu.appendChild(btn);
  }

  addItem("restore", zh ? "从 Focus 浮层移回" : "Return from Focus", seFfReturnIconSvg(), function () {
    seFocusFloatRestore(roomId);
    syncFocusFloat();
    try { if (typeof syncPills === "function") syncPills(); } catch (e1) {}
  });
  if (seFocusFloatReadRooms().length > 1) {
    addItem("restore-all", zh ? "全部放回" : "Return all", seFfReturnIconSvg(), function () {
      seFocusFloatRestoreAll();
      syncFocusFloat();
      try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
    });
  }

  document.body.appendChild(menu);
  seFfFallbackMenuEl = menu;
  try {
    var r = menu.getBoundingClientRect();
    var vw = window.innerWidth || 800;
    var vh = window.innerHeight || 600;
    var left = Math.max(8, Math.min(x, vw - r.width - 8));
    var top = Math.max(8, Math.min(y, vh - r.height - 8));
    menu.style.left = Math.round(left) + "px";
    menu.style.top = Math.round(top) + "px";
  } catch (ePos) {
    menu.style.left = Math.round(x) + "px";
    menu.style.top = Math.round(y) + "px";
  }

  var dismiss = function (ev) {
    if (ev && ev.target && menu.contains(ev.target)) return;
    seFfCloseFallbackMenu();
    document.removeEventListener("pointerdown", dismiss, true);
    document.removeEventListener("keydown", onKey, true);
  };
  var onKey = function (ev) {
    if (ev && ev.key === "Escape") dismiss();
  };
  setTimeout(function () {
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function seFfSyncButtonContent(btn, meta, host) {
  btn.setAttribute("title", meta.name);
  btn.setAttribute("aria-label", meta.ariaLabel || meta.name);
  if (meta.active) btn.setAttribute("aria-current", "page");
  else btn.removeAttribute("aria-current");
  if (typeof setAttrOnce === "function") setAttrOnce(btn, ROW_ATTR, "");
  else if (!btn.hasAttribute(ROW_ATTR)) btn.setAttribute(ROW_ATTR, "");

  var avatarSig = meta.avatarHtml ? ("html:" + meta.avatarHtml.length + ":" + meta.avatarHtml.slice(0, 96)) :
    ("mem:" + (meta.members || []).join(",") + ":" + (meta.avatarSrc || ""));
  if (btn.__seFfAvatarSig !== avatarSig) {
    var oldAva = btn.querySelector(":scope > .bt-cluster, :scope > .bt-mark");
    var newAva = seFfMakeAvatar(meta, host);
    if (oldAva) btn.replaceChild(newAva, oldAva);
    else btn.insertBefore(newAva, btn.firstChild);
    btn.__seFfAvatarSig = avatarSig;
  }

  var oldPin = btn.querySelector(":scope > .bt-pin");
  if (meta.pinned && !oldPin) {
    var pin = document.createElement("span");
    pin.className = "bt-pin";
    pin.setAttribute("aria-hidden", "true");
    btn.appendChild(pin);
  } else if (!meta.pinned && oldPin) {
    oldPin.remove();
  }

  var oldDot = btn.querySelector(":scope > .bt-dot");
  var wantWait = !!meta.waitKind;
  var wantUnread = !wantWait && !!meta.unread;
  if (wantWait || wantUnread) {
    if (!oldDot) {
      oldDot = document.createElement("span");
      oldDot.setAttribute("aria-hidden", "true");
      btn.appendChild(oldDot);
    }
    var wantCls = wantWait ? "bt-dot bt-dot-wait" : "bt-dot";
    if (oldDot.className !== wantCls) oldDot.className = wantCls;
  } else if (oldDot) {
    oldDot.remove();
  }
}

function seFfSyncRowPill(btn, pill, meta) {
  var nameEl = pill.querySelector(".bt-pill-name");
  if (nameEl && nameEl.textContent !== meta.name) nameEl.textContent = meta.name;

  var ask = meta.ask || { state: "none", label: "" };
  var hasPin = !!meta.pinned;
  var hasDot = !!meta.unread;
  var hasAsk = ask.state !== "none";
  var working = !!meta.working;

  var group = pill.querySelector(":scope > .status-btn-group");
  var askPlaced = false;
  if (hasPin || hasDot || hasAsk) {
    if (!group) {
      group = document.createElement("span");
      group.className = "status-btn-group";
      var ecg = pill.querySelector(":scope > .bt-pill-ecg-container");
      pill.insertBefore(group, ecg || pill.querySelector(".bt-pill-name"));
    }
    if (typeof keepChild === "function") {
      keepChild(pill, group, "bt-pill-pin", hasPin, buildPinBadge);
      keepChild(pill, group, "bt-unread-btn", hasDot, buildUnreadBadge);
      var askBtn = keepChild(pill, group, "bt-ask-btn", hasAsk, buildAskBadge);
      askPlaced = !!askBtn;
      if (askBtn) {
        var approval = ask.state === "approval";
        if (askBtn.dataset.askState !== ask.state) askBtn.dataset.askState = ask.state;
        askBtn.classList.toggle("bt-approval-btn", approval);
        if (askBtn.getAttribute("aria-label") !== ask.label) askBtn.setAttribute("aria-label", ask.label);
        if (askBtn.getAttribute("title") !== ask.label) askBtn.setAttribute("title", ask.label);
        if (typeof seAskIconPaint === "function") seAskIconPaint(askBtn, ask.state);
      }
    }
  } else if (group) {
    group.remove();
  }
  btn.toggleAttribute(ASK_PLACED_ATTR, askPlaced);
  if (typeof keepChild === "function" && typeof buildEcg === "function") {
    keepChild(pill, pill, "bt-pill-ecg-container", working, buildEcg);
  }
  pill.classList.toggle("tp-working", working);
  pill.classList.toggle("has-pin", hasPin);
}

function seFfBuildItem(meta, host) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bt-row se-ff-row";
  btn.setAttribute("data-room-id", meta.id);
  btn.setAttribute(SE_FF_ROW_ATTR, meta.id);
  seFfSyncButtonContent(btn, meta, host);

  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seFfCloseFallbackMenu();
    var h = seFfResolveHost() || host;
    var act = (h && h.actions) || seFfHostCache.actions;
    if (act && typeof act.openSession === "function") {
      try { act.openSession(meta.id); } catch (eOpen) {}
    } else {
      var realRow = document.querySelector('.bt-leftcol .bt-row[data-room-id="' + meta.id.replace(/"/g, '\\"') + '"]');
      if (realRow && typeof realRow.click === "function") {
        try { realRow.click(); } catch (eClick) {}
      }
    }
    try {
      if (seFfEl) {
        var btns = seFfEl.querySelectorAll("button.bt-row[data-se-ff-row]");
        for (var bi = 0; bi < btns.length; bi++) {
          if (btns[bi] === btn) btns[bi].setAttribute("aria-current", "page");
          else btns[bi].removeAttribute("aria-current");
        }
      }
    } catch (eCur) {}
  });

  var lpTimer = 0;
  var lpFired = false;
  btn.addEventListener("pointerdown", function (e) {
    lpFired = false;
    if (e.pointerType !== "touch") return;
    clearTimeout(lpTimer);
    var cx = e.clientX;
    var cy = e.clientY;
    lpTimer = setTimeout(function () {
      lpFired = true;
      seFfOpenRowMenu(meta.id, cx, cy, host);
    }, 520);
  });
  var cancelLp = function () { clearTimeout(lpTimer); };
  btn.addEventListener("pointerup", cancelLp);
  btn.addEventListener("pointercancel", cancelLp);
  btn.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") clearTimeout(lpTimer);
  });

  btn.addEventListener("contextmenu", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    if (lpFired) { lpFired = false; return; }
    seFfOpenRowMenu(meta.id, e.clientX, e.clientY, host);
  });

  return btn;
}

function seFfOpenRowMenu(roomId, x, y, host) {
  var h = seFfResolveHost() || host;
  var act = (h && h.actions) || seFfHostCache.actions;
  if (act && typeof act.openMenu === "function") {
    try {
      act.openMenu({ kind: "room", id: roomId, x: x, y: y });
      if (typeof seMenuHookMark === "function") seMenuHookMark({ target: null });
      if (typeof seMenuHookSchedule === "function") seMenuHookSchedule(8);
      setTimeout(function () {
        var liveMenu = typeof seMenuVisibleEl === "function" ? seMenuVisibleEl() : document.querySelector(".bt-menu");
        if (!liveMenu || !liveMenu.isConnected) {
          seFfOpenFallbackMenu(roomId, x, y);
        }
      }, 60);
      return;
    } catch (eMenu) {}
  }
  seFfOpenFallbackMenu(roomId, x, y);
}

function seFfGroupMetas(metas) {
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var byKey = Object.create(null);
  var groups = [];
  for (var i = 0; i < metas.length; i++) {
    var m = metas[i];
    var key = m.sectionId ? ("sec:" + m.sectionId) : "__ungrouped__";
    if (!byKey[key]) {
      byKey[key] = {
        key: key,
        secId: m.sectionId || null,
        name: m.sectionId ? (m.sectionName || m.sectionId) : (zh ? "未分组" : "Ungrouped"),
        ink: m.sectionInk || "",
        order: m.sectionId ? m.sectionOrder : 999999,
        items: []
      };
      groups.push(byKey[key]);
    }
    if (!byKey[key].ink && m.sectionInk) byKey[key].ink = m.sectionInk;
    byKey[key].items.push(m);
  }
  groups.sort(function (a, b) { return a.order - b.order; });
  return groups;
}

function seFfBuildSecHead(grp) {
  var div = document.createElement("div");
  div.className = "bt-rail-sec-div";
  div.setAttribute("title", grp.name);
  if (grp.secId) div.setAttribute("data-sec-id", grp.secId);
  else div.setAttribute("data-se-ff-ungrouped", "true");
  var pill = document.createElement("span");
  pill.className = "bt-rail-sec-pill";
  pill.setAttribute(SE_PILL_ATTR, "true");
  if (grp.secId && grp.ink) {
    pill.style.setProperty("box-shadow", "0 0 0 2.5px " + grp.ink, "important");
  }
  var label = document.createElement("span");
  label.className = "se-pill-label";
  label.textContent = grp.name;
  pill.appendChild(label);
  div.appendChild(pill);
  div.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
    seFfCollapsedSecs[grp.key] = !seFfCollapsedSecs[grp.key];
    syncFocusFloat();
  });
  return div;
}

function seFfPlacePills() {
  if (!seFfEl || !seFfListEl) return;
  var overlay = seFfEl.querySelector("[" + "data-se-ff-overlay" + "]");
  if (!overlay) return;
  var ov = overlay.getBoundingClientRect();
  var lr = seFfListEl.getBoundingClientRect();
  var plans = [];
  seFfRowMap.forEach(function (entry) {
    var btn = entry.btn;
    var pill = entry.pill;
    if (!btn.isConnected || btn.offsetParent === null) {
      plans.push({ pill: pill, visible: false, left: "", top: "" });
      return;
    }
    var r = btn.getBoundingClientRect();
    var visible = r.bottom > lr.top && r.top < lr.bottom;
    var avatar = btn.firstElementChild;
    var ar = avatar && avatar.getBoundingClientRect ? avatar.getBoundingClientRect() : r;
    var box = ar.width > 0 ? ar : r;
    plans.push({
      pill: pill,
      visible: visible,
      left: Math.round(box.left - ov.left + 26) + "px",
      top: Math.round(box.top - ov.top - 6) + "px"
    });
  });
  for (var i = 0; i < plans.length; i++) {
    var p = plans[i];
    var want = p.visible ? "" : "hidden";
    if (p.pill.style.visibility !== want) p.pill.style.visibility = want;
    if (!p.visible) continue;
    if (p.pill.style.left !== p.left) p.pill.style.left = p.left;
    if (p.pill.style.top !== p.top) p.pill.style.top = p.top;
  }
}

function syncFocusFloat() {
  seFocusFloatReadHeight();
  var enabled = seFocusFloatReadEnabled();
  var rooms = seFocusFloatReadRooms();
  var host = null;
  if (enabled && rooms.length > 0) {
    host = seFfResolveHost();
    /* 失效 ID 自愈：仅当成功拿到 roster 真值时剔除已不存在的群。 */
    if (host && seFfHasRoomTruth(host.roster)) {
      var alive = [];
      var pruned = false;
      for (var ri = 0; ri < rooms.length; ri++) {
        if (seFfFindRoomInRoster(host.roster, rooms[ri])) {
          alive.push(rooms[ri]);
        } else {
          pruned = true;
        }
      }
      if (pruned) {
        rooms = seFocusFloatWriteRooms(alive);
      }
    }
  }

  /* k3 ⑤：每 pass 幂等重打 data-se-ff-extracted；关闭或清空时剥除。 */
  var extractedSet = Object.create(null);
  if (enabled && rooms.length > 0) {
    for (var ei = 0; ei < rooms.length; ei++) extractedSet[rooms[ei]] = true;
  }
  try {
    var hostRows = document.querySelectorAll(".bt-leftcol .bt-row[data-room-id]");
    for (var hi = 0; hi < hostRows.length; hi++) {
      var hr = hostRows[hi];
      var rid = hr.getAttribute("data-room-id") || "";
      if (extractedSet[rid]) {
        if (typeof setAttrOnce === "function") setAttrOnce(hr, SE_FF_EXTRACTED_ATTR, "true");
        else if (hr.getAttribute(SE_FF_EXTRACTED_ATTR) !== "true") hr.setAttribute(SE_FF_EXTRACTED_ATTR, "true");
      } else if (hr.hasAttribute(SE_FF_EXTRACTED_ATTR)) {
        hr.removeAttribute(SE_FF_EXTRACTED_ATTR);
      }
    }
  } catch (eDom) {}

  if (!enabled || rooms.length === 0) {
    /* 拖动中移除浮层：先结束拖动（不提交），否则 window 监听与
     * data-se-ff-dragging 会挂到下次 pointer 事件或 dispose。 */
    seFfEndDrag(false);
    seFfCloseFallbackMenu();
    if (seFfScrollBound && seFfListEl) {
      try { seFfListEl.removeEventListener("scroll", seFfPlacePills); } catch (eScr) {}
      seFfScrollBound = null;
    }
    seFfRowMap.clear();
    seFfStructKey = "";
    seFfListEl = null;
    if (seFfEl) {
      try { seFfEl.remove(); } catch (eRem) {}
      seFfEl = null;
    }
    seFfLastLeft = null;
    seFfCancelSlideRaf();
    seFfAttachLeftColObserver(null);
    seFfReleaseRailObserver();
    return;
  }

  var layer = seFfEnsureLayer();
  seFfApplyHeight(layer);
  var rail = layer.querySelector(".se-ff-rail");
  if (!rail) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    rail = document.createElement("aside");
    rail.className = "se-ff-rail";
    rail.setAttribute("aria-label", "Focus");
    layer.appendChild(rail);
    seFfStructKey = "";
    seFfRowMap.clear();
  }
  var listEl = rail.querySelector(".se-ff-list");
  if (!listEl) {
    listEl = document.createElement("div");
    listEl.className = "se-ff-list";
    rail.appendChild(listEl);
    seFfStructKey = "";
  }
  var dragHandle = rail.querySelector(".se-ff-drag-handle");
  if (!dragHandle) {
    dragHandle = seFfBuildDragHandle();
    rail.insertBefore(dragHandle, listEl);
  } else if (dragHandle.nextElementSibling !== listEl) {
    rail.insertBefore(dragHandle, listEl);
  }
  seFfListEl = listEl;
  if (seFfScrollBound !== listEl) {
    if (seFfScrollBound) {
      try { seFfScrollBound.removeEventListener("scroll", seFfPlacePills); } catch (eS1) {}
    }
    listEl.addEventListener("scroll", seFfPlacePills, { passive: true });
    seFfScrollBound = listEl;
  }

  var overlay = rail.querySelector("[data-se-ff-overlay]");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "se-ff-overlay";
    overlay.setAttribute("data-se-ff-overlay", "true");
    rail.appendChild(overlay);
    seFfStructKey = "";
  }

  var metas = [];
  var metaById = Object.create(null);
  for (var i = 0; i < rooms.length; i++) {
    var m = seFfBuildRoomMeta(rooms[i], host);
    metas.push(m);
    metaById[m.id] = m;
  }
  var groups = seFfGroupMetas(metas);
  var keyParts = [];
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi];
    var collapsed = !!seFfCollapsedSecs[g.key];
    var rIds = [];
    for (var ii = 0; ii < g.items.length; ii++) rIds.push(g.items[ii].id);
    keyParts.push(g.key + (collapsed ? "!" : ":") + rIds.join(",") + ":" + g.name + ":" + g.ink);
  }
  var nextKey = keyParts.join("|");

  if (nextKey !== seFfStructKey) {
    seFfStructKey = nextKey;
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
    seFfRowMap.clear();
    for (var gj = 0; gj < groups.length; gj++) {
      var grp = groups[gj];
      var isCol = !!seFfCollapsedSecs[grp.key];
      var secEl = document.createElement("div");
      secEl.className = isCol ? "bt-rail-sec se-ff-sec" : "se-ff-sec";
      secEl.setAttribute("data-se-ff-sec", grp.key);
      if (grp.secId) secEl.setAttribute("data-sec-id", grp.secId);
      secEl.appendChild(seFfBuildSecHead(grp));
      if (!isCol) {
        for (var ik = 0; ik < grp.items.length; ik++) {
          var itemMeta = grp.items[ik];
          var btn = seFfBuildItem(itemMeta, host);
          secEl.appendChild(btn);
          var pill = typeof buildPill === "function" ? buildPill(btn) : document.createElement("span");
          seFfSyncRowPill(btn, pill, itemMeta);
          overlay.appendChild(pill);
          seFfRowMap.set(itemMeta.id, { btn: btn, pill: pill });
        }
      }
      listEl.appendChild(secEl);
    }
  } else {
    seFfRowMap.forEach(function (entry, rId) {
      var m2 = metaById[rId];
      if (!m2) return;
      seFfSyncButtonContent(entry.btn, m2, host);
      seFfSyncRowPill(entry.btn, entry.pill, m2);
    });
  }

  seFfPosition();
  seFfPlacePills();
}

function seFocusFloatDispose() {
  seFfEndDrag(false);
  seFfCloseFallbackMenu();
  if (seFfScrollBound) {
    try { seFfScrollBound.removeEventListener("scroll", seFfPlacePills); } catch (eS2) {}
    seFfScrollBound = null;
  }
  seFfRowMap.clear();
  seFfStructKey = "";
  seFfListEl = null;
  seFfCancelSlideRaf();
  seFfUnbindResize();
  seFfAttachLeftColObserver(null);
  seFfReleaseRailObserver();
  seFfUnsubRoster();
  seFfHostCache = {
    entry: null,
    rosterSource: null,
    actions: null,
    unsub: null,
    debuggedMiss: false
  };
  seFfClearExtractedAttrs();
  try {
    var layers = document.querySelectorAll("body > [" + SE_FOCUS_FLOAT_ATTR + "]");
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].__seFfFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        layers[i].remove();
      }
    }
  } catch (e) {}
  seFfEl = null;
  seFfLastLeft = null;
}

/* ---- 群聊右键菜单注入（复用 seMenuSecTruth 通路）-------------------------- */
function seMenuAppendRoomItems(menu) {
  try {
    if (!menu || !menu.isConnected) return 2;
    var clearStale = function () {
      var old = menu.querySelectorAll("[" + SE_FF_ROOM_ITEM_ATTR + "]");
      for (var i = 0; i < old.length; i++) {
        try { old[i].remove(); } catch (e0) {}
      }
      return old.length > 0;
    };
    if (!seFocusFloatReadEnabled()) {
      return clearStale() ? 1 : 2;
    }
    var truth = typeof seMenuSecTruth === "function" ? seMenuSecTruth(menu) : null;
    if (!truth || !truth.kind) return 0;
    if (truth.kind !== "room" || !truth.id) {
      return clearStale() ? 1 : 3;
    }
    var roomId = String(truth.id);
    var extracted = seFocusFloatHas(roomId);
    var wantAction = extracted ? "restore" : "extract";
    var mine = menu.querySelectorAll("[" + SE_FF_ROOM_ITEM_ATTR + "]");
    if (mine.length === 1 && mine[0].getAttribute(SE_FF_ROOM_ITEM_ATTR) === wantAction) {
      return 2;
    }
    clearStale();
    var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
    var label = extracted
      ? (zh ? "从 Focus 浮层移回" : "Return from Focus")
      : (zh ? "提取到 Focus 浮层" : "Float in Focus");
    var item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.className = "bt-menu-item";
    item.setAttribute(SE_FF_ROOM_ITEM_ATTR, wantAction);
    item.appendChild(seFfFloatIconSvg());
    var span = document.createElement("span");
    span.className = "bt-menu-label";
    span.textContent = label;
    item.appendChild(span);
    item.addEventListener("pointerdown", function (e) {
      try { e.stopPropagation(); } catch (e1) {}
    });
    item.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      if (typeof seMenuDismiss === "function") seMenuDismiss(menu, truth.actions);
      if (extracted) seFocusFloatRestore(roomId);
      else seFocusFloatExtract(roomId);
      syncFocusFloat();
      try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
    });
    var sep = menu.querySelector(".bt-menu-sep");
    if (sep && sep.parentNode === menu) menu.insertBefore(item, sep);
    else menu.appendChild(item);
    return 1;
  } catch (e) {
    return 0;
  }
}
/* Expose section creation, search, and new conversation actions from the rail.
 * A fixed body-mounted flyout avoids the host left column's containing block
 * and clipping. Its first button aligns with the trigger, actions delegate to
 * host methods or replay the native source button, and outside gestures close
 * the flyout without cancelling unrelated host interactions. */
var SE_FUNC_TRIGGER_CLASS = "show-sidebar-func";
var SE_FUNC_FLOAT_ATTR = "data-se-func-float";
var SE_FUNC_TRIG_ATTR = "data-se-func-trigger";
/* rail foot 里的收件箱触发钮：搬进弹出组后由本段打标隐藏（见 syncFuncFloat）。
 * 用 display:none 而不是摘节点——宿主是 React 托管，摘掉它会在 unmount 阶段
 * 抛 NotFoundError；display:none 同样不占 flex 布局高度，foot 仍降高。 */
var SE_FUNC_IB_HIDDEN_ATTR = "data-se-func-ib-hidden";
var SE_FUNC_IB_ITEM_ATTR = "data-se-func-ib-item";
var seFuncFloatEl = null;
var seFuncLastTrig = null;
var seFuncWarned = false;

/* 宿主升级钮定位：优先 rail 顶部区，其次展开态顶部区，最后任意。
 * 宿主 UpdateButton 无升级时整钮 return null，所以「查到节点」＝「有升级」。 */
function seHostUpdateBtn() {
  try {
    var sels = [
      ".bt-rail-top .bt-round.bt-update",
      ".bt-side-top .bt-round.bt-update",
      ".bt-round.bt-update"
    ];
    for (var i = 0; i < sels.length; i++) {
      var n = document.querySelector(sels[i]);
      if (n) return n;
    }
  } catch (e) {}
  return null;
}

/* 宿主升级 phase（idle/installing/installed/updated/failed/available）；
 * 无钮时返回 ""。 */
function seFuncUpdatePhase() {
  try {
    var n = seHostUpdateBtn();
    if (!n) return "";
    return n.getAttribute("data-phase") || "available";
  } catch (e) {}
  return "";
}

/* Resolve the host's action object from a bounded React fiber walk. */
function seHostActions() {
  try {
    var el = document.querySelector(".bt-leftcol-foot.bt-leftcol-foot-rail .bt-round") ||
             document.querySelector(".bt-rail .bt-round");
    if (!el) return null;
    var keys = Object.keys(el), fk = null;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf("__reactFiber$") === 0) { fk = keys[i]; break; }
    }
    if (!fk) return null;
    var f = el[fk], d = 0;
    while (f && d++ < 60) {
      var p = f.memoizedProps;
      if (p && p.actions && typeof p.actions.openPalette === "function" &&
          typeof p.actions.beginSectionRename === "function") return p.actions;
      f = f.return;
    }
  } catch (e) {}
  return null;
}

/* Locate a native expanded-sidebar action button by its exact label. */
function seFuncSourceBtn(label) {
  try {
    var tops = document.querySelectorAll(".bt-side-top .bt-round");
    for (var i = 0; i < tops.length; i++) {
      if (tops[i].getAttribute("aria-label") === label) return tops[i];
    }
    var all = document.querySelectorAll(".bt-round");
    for (var j = 0; j < all.length; j++) {
      if (all[j].getAttribute("aria-label") === label &&
          !all[j].hasAttribute(SE_FUNC_TRIG_ATTR)) return all[j];
    }
  } catch (e) {}
  return null;
}

/* Construct SVG nodes in the SVG namespace. Parsing/importing SVG as HTML can
 * produce unknown elements with no rendered geometry on mobile browsers. */
function seFuncIconSvg(kind) {
  var SVG = "http://www.w3.org/2000/svg";
  var doc = document;
  function el(name, attrs) {
    var n = doc.createElementNS(SVG, name);
    for (var a in attrs) n.setAttribute(a, attrs[a]);
    return n;
  }
  var svg;
  if (kind === "new-group") {
    svg = el("svg", { width: "15", height: "15", viewBox: "0 0 20 20", fill: "none",
      stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round",
      "stroke-linejoin": "round", "aria-hidden": "true" });
    svg.appendChild(el("path", { d: "M3 6A1.5 1.5 0 0 1 4.5 4.5h3.2l1.8 2h6A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z" }));
  } else if (kind === "search") {
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("circle", { cx: "8.5", cy: "8.5", r: "5.5", stroke: "currentColor", "stroke-width": "1.6", fill: "none" }));
    svg.appendChild(el("path", { d: "M13 13l4 4", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", fill: "none" }));
  } else if (kind === "inbox") {
    /* 收件箱：与宿主 InboxIcon 同形（托盘 + 折线），尺寸随 36px 圆钮。 */
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("path", {
      d: "M3 6.5A1.5 1.5 0 0 1 4.5 5h11A1.5 1.5 0 0 1 17 6.5v7A1.5 1.5 0 0 1 15.5 15h-11A1.5 1.5 0 0 1 3 13.5z",
      stroke: "currentColor", "stroke-width": "1.5", fill: "none", "stroke-linejoin": "round"
    }));
    svg.appendChild(el("path", {
      d: "M3 11h4l1 2h4l1-2h4",
      stroke: "currentColor", "stroke-width": "1.5", fill: "none", "stroke-linejoin": "round"
    }));
  } else if (kind === "update") {
    /* 升级：复刻宿主 CloudDownloadIcon（client.js:30941）。三态：
   * available/installing/failed → 云+向下箭头（箭头组带 bt-cloud-arrow）；
   * installed/updated → 云+勾。fill none、stroke currentColor、stroke-width 1.5。 */
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", fill: "none",
      stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round",
      "stroke-linejoin": "round", "aria-hidden": "true" });
    svg.appendChild(el("path", {
      d: "M6.5 15.25H5.75a3.25 3.25 0 0 1-.55-6.45 4.75 4.75 0 0 1 9.2-1.1 3.75 3.75 0 0 1 .1 7.55H13.5"
    }));
    var phase = seFuncUpdatePhase();
    if (phase === "installed" || phase === "updated") {
      svg.appendChild(el("path", { d: "M7.75 13.25l1.75 1.75 3-3.25" }));
    } else {
      var arrow = el("g", { "class": "bt-cloud-arrow" });
      arrow.appendChild(el("path", { d: "M10 9.75v7" }));
      arrow.appendChild(el("path", { d: "M7.75 14.5L10 16.75l2.25-2.25" }));
      svg.appendChild(arrow);
    }
  } else {
    svg = el("svg", { width: "18", height: "18", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("path", { d: "M10 3.5v13M3.5 10h13", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", fill: "none" }));
  }
  return svg;
}

/* Close first, then use host actions. Fall back to replaying a native button;
 * if neither path exists, close quietly and emit only one diagnostic warning. */
function seFuncRunAction(kind, label, trigger) {
  seFuncHide();
  var acts = seHostActions();
  try {
    if (kind === "search" && acts && typeof acts.openPalette === "function") {
      acts.openPalette("");
      return;
    }
    if (kind === "new-group" && acts && typeof acts.saveSection === "function") {
      seFuncRunNewGroup(acts);
      return;
    }
    if (kind === "inbox" && acts && typeof acts.openInbox === "function") {
      acts.openInbox();
      return;
    }
  } catch (e) {}
  var evt;
  try {
    evt = new MouseEvent("click", {
      bubbles: true, cancelable: true, composed: true, view: window
    });
  } catch (e) {
    evt = document.createEvent("MouseEvents");
    evt.initMouseEvent("click", true, true, window, 0, 0, 0, 0, 0,
      false, false, false, false, 0, null);
  }
  try { evt[SE_BYPASS] = true; } catch (e0) {}
  try {
    var src = seFuncSourceBtn(label);
    if (src) { src.dispatchEvent(evt); return; }
    if (kind === "new-chat" && trigger && trigger.isConnected) {
      /* The trigger retains its native handler; the bypass lets this replay
       * pass through the plugin's flyout toggle listener. */
      trigger.dispatchEvent(evt);
      return;
    }
    if (kind === "inbox") {
      /* 兜底：宿主 actions 无 openInbox 时，直接点那枚被本插件隐藏的
       * .bt-ib-trigger（节点仍在 DOM，只是 display:none，click 仍生效）。 */
      var ib = document.querySelector(".bt-leftcol-foot .bt-ib-trigger");
      if (ib && typeof ib.click === "function") { ib.click(); return; }
    }
    if (kind === "update") {
      /* 升级：不复制宿主更新弹窗，收起浮层后直接点宿主那枚 .bt-round.bt-update
       * （宿主自管 .bt-update-pop，z-index 60）。宿主钮不在则什么都不做。 */
      var up = seHostUpdateBtn();
      if (up && typeof up.click === "function") { up.click(); return; }
      return;
    }
    if (kind === "search" || kind === "new-group") {
      if (!seFuncWarned) {
        seFuncWarned = true;
        try {
          console.warn("[sidebar-enhance] sidebar-func-float: 宿主 actions 不可用，动作降级为只收浮层");
        } catch (eW) {}
      }
    }
  } catch (e1) {}
}

/* Create an empty section and begin renaming after synchronous or async save. */
function seFuncRunNewGroup(acts) {
  try {
    if (typeof acts.setSidebarPref === "function") acts.setSidebarPref("open");
    if (typeof acts.setLeftDrawer === "function") acts.setLeftDrawer(true);
    var r = acts.saveSection({});
    var after = function (sec) {
      try {
        if (sec && sec.id && typeof acts.beginSectionRename === "function") {
          acts.beginSectionRename(sec.id);
        }
      } catch (eB) {}
    };
    if (r && typeof r.then === "function") r.then(after, function () {});
    else after(r);
  } catch (e) {}
}

function seFuncHide() {
  try {
    if (seFuncFloatEl && seFuncFloatEl.parentNode) seFuncFloatEl.parentNode.removeChild(seFuncFloatEl);
  } catch (e) {}
  seFuncFloatEl = null;
}

var SE_FUNC_ITEMS = [
  { kind: "new-group", label: "新建分组" },
  { kind: "search", label: "搜索" },
  { kind: "new-chat", label: "新建" },
  /* 用户 2026-11-29 二改：升级入口收敛为 se-update-badge（可点角标），浮层
   * 不再放第 5 枚升级钮——「badge 本身就是入口，浮层里再来一枚是一式两份」。
   * badge 的图标/点击/弹窗重锚全在 67-update-badge.js。 */
  /* v3 §4：收件箱从 rail foot 搬进本弹出组（固定在末尾）。
   * 宽屏无本弹出组，宽屏的收件箱留在 .bt-side-top，不受影响。 */
  { kind: "inbox", label: "收件箱" }
];

/* 当前应渲染的条目：update 项已移除（badge 是唯一入口），此处仅保留结构。 */
function seFuncActiveItems() {
  var out = [];
  for (var i = 0; i < SE_FUNC_ITEMS.length; i++) {
    out.push(SE_FUNC_ITEMS[i]);
  }
  return out;
}

/* 条目存在性签名：phase 变化时重建 wrap（badge 图标三态依赖它）。 */
function seFuncItemSignature() {
  var phase = seFuncUpdatePhase();
  return (phase ? "u:" + phase : "u:-");
}
function seFuncEnsureFloat(trigger) {
  try {
    var sig = seFuncItemSignature();
    if (seFuncFloatEl && seFuncFloatEl.isConnected) {
      /* 条目签名不变 → 复用；变了 → 拆了重建（宿主升级钮中途出现/消失，
       * 或 phase 切换要换图标）。 */
      if (seFuncFloatEl.__seFuncSig === sig) return seFuncFloatEl;
      seFuncHide();
    }
    var wrap = document.createElement("div");
    wrap.className = "sidebar-func-float";
    wrap.setAttribute(SE_FUNC_FLOAT_ATTR, "");
    wrap.setAttribute("role", "menu");
    wrap.setAttribute("aria-label", "侧边栏功能");
    wrap.__seFuncSig = sig;
    var items = seFuncActiveItems();
    for (var k = 0; k < items.length; k++) {
      var item = items[k];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bt-round";
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("title", item.label);
      if (item.kind === "inbox") btn.setAttribute(SE_FUNC_IB_ITEM_ATTR, "");
      btn.appendChild(seFuncIconSvg(item.kind));
      btn.addEventListener("pointerdown", function (e) {
        try { e.stopPropagation(); } catch (e0) {}
      });
      (function (kind, lbl) {
        btn.addEventListener("click", function (e) {
          try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
          seFuncRunAction(kind, lbl, trigger);
        });
      })(item.kind, item.label);
      wrap.appendChild(btn);
    }
    wrap.addEventListener("pointerdown", function (e) {
      try { e.stopPropagation(); } catch (e2) {}
    });
    /* v2.1：scroll 三角钮已搬出本弹出组（用户 11-28 死线「高频按钮禁止二次
     * 点击」），现由 63-scroll-jump 段以 body 级 fixed layer 常驻渲染。
     * 本 wrap 回到三枚 36px 圆钮的纯净形态。 */
    return wrap;
  } catch (e) {}
  return null;
}

function seFuncShow(trigger) {
  try {
    if (!trigger || !trigger.isConnected) return;
    var wrap = seFuncEnsureFloat(trigger);
    if (!wrap) return;
    /* Fixed viewport positioning avoids the fixed left column becoming an
     * unexpected containing block for an absolutely positioned descendant. */
    document.body.appendChild(wrap);
    seFuncFloatEl = wrap;
    try {
      var footNow = document.querySelector(".bt-leftcol-foot");
      if (footNow) seFuncSyncInbox(footNow, wrap);
    } catch (eIB) {}
    wrap.__seFuncTrigger = trigger;
    // Ignore the opening gesture when it bubbles to the outside-close handler.
    wrap.__seFuncOpenedAt = Date.now();
    /* Measure the first button's offset and place its center on the trigger. */
    var tr = trigger.getBoundingClientRect();
    var first = null;
    try {
      first = wrap.querySelector("button");
    } catch (e0) {}
    try { wrap.style.left = "0px"; wrap.style.top = "0px"; } catch (e1) {}
    var fr0 = wrap.getBoundingClientRect();
    var firstR = first ? first.getBoundingClientRect() : fr0;
    var fxOff = first ? (firstR.left + firstR.width / 2) - fr0.left : fr0.width / 2;
    var fyOff = first ? (firstR.top + firstR.height / 2) - fr0.top : fr0.height / 2;
    try {
      wrap.style.left = Math.round(tr.left + tr.width / 2 - fxOff) + "px";
      wrap.style.top = Math.round(tr.top + tr.height / 2 - fyOff) + "px";
    } catch (e2) {}
    // Correct once after layout settles, without continuously moving the menu.
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () {
        try {
          if (!seFuncFloatEl || !trigger.isConnected) return;
          var tr2 = trigger.getBoundingClientRect();
          var cur = wrap.getBoundingClientRect();
          var first2 = null;
          try { first2 = wrap.querySelector("button"); } catch (e3) {}
          var firstR2 = first2 ? first2.getBoundingClientRect() : cur;
          var cx = first2 ? (firstR2.left + firstR2.width / 2) : (cur.left + cur.width / 2);
          var cy = first2 ? (firstR2.top + firstR2.height / 2) : (cur.top + cur.height / 2);
          var dx = (tr2.left + tr2.width / 2) - cx;
          var dy = (tr2.top + tr2.height / 2) - cy;
          if (dx || dy) {
            var base = parseFloat(wrap.style.left) || 0;
            var base2 = parseFloat(wrap.style.top) || 0;
            wrap.style.left = Math.round(base + dx) + "px";
            wrap.style.top = Math.round(base2 + dy) + "px";
          }
        } catch (e4) {}
      });
    }
  } catch (e) {}
}

/* Close on a genuine outside gesture, excluding the opening grace period,
 * flyout interior, and trigger. */
function seFuncOutsideDown(e) {
  try {
    if (!seFuncFloatEl) return;
    var openedAt = seFuncFloatEl.__seFuncOpenedAt || 0;
    if (Date.now() - openedAt < 350) return;
    var t = e && e.target;
    if (t && t.closest) {
      if (t.closest(".sidebar-func-float")) return;
      if (t.closest(".show-sidebar-func")) return;
    }
    seFuncHide();
  } catch (e) {}
}

/* Preserve the native trigger icon so leaving rail mode can restore it. */
function seFuncChevronSvg() {
  var SVG = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("data-se-func-chev", "");
  var p = document.createElementNS(SVG, "path");
  p.setAttribute("d", "m8 4l8 8l-8 8");
  svg.appendChild(p);
  return svg;
}

function seFuncSetTriggerIcon(trig) {
  try {
    var svgs = trig.querySelectorAll("svg");
    if (!svgs.length) { trig.appendChild(seFuncChevronSvg()); return; }
    if (svgs[0].hasAttribute("data-se-func-chev")) {
      for (var i = 1; i < svgs.length; i++) {
        if (!svgs[i].hasAttribute("data-se-func-chev") && svgs[i].parentNode) {
          svgs[i].parentNode.removeChild(svgs[i]);
        }
      }
      return;
    }
    if (!trig.__seFuncOrigIcon) trig.__seFuncOrigIcon = svgs[0].cloneNode(true);
    if (svgs[0].parentNode) svgs[0].parentNode.replaceChild(seFuncChevronSvg(), svgs[0]);
    for (var j = 1; j < svgs.length; j++) {
      if (!svgs[j].hasAttribute("data-se-func-chev") && svgs[j].parentNode) {
        svgs[j].parentNode.removeChild(svgs[j]);
      }
    }
  } catch (e) {}
}

function seFuncRestoreTriggerIcon(trig) {
  try {
    if (!trig) return;
    var cur = trig.querySelector("svg");
    if (cur && cur.hasAttribute("data-se-func-chev")) {
      if (trig.__seFuncOrigIcon) {
        cur.parentNode.replaceChild(trig.__seFuncOrigIcon.cloneNode(true), cur);
      } else if (cur.parentNode) {
        cur.parentNode.removeChild(cur);
      }
    }
    trig.__seFuncOrigIcon = null;
  } catch (e) {}
}

/* 把 rail foot 收件箱的未读数镜像到弹出组第 4 枚上，并隐藏 foot 里那枚。
 * 只在「foot 带 bt-leftcol-foot-rail 类」时生效（宽屏 foot 无该类、无本弹出组，
 * 宽屏的收件箱在 .bt-side-top，保持原样）。 */
function seFuncSyncInbox(foot, wrap) {
  try {
    var ib = foot.querySelector(".bt-ib-trigger");
    if (!ib) return;
    var isRailFoot = !!(foot.classList && foot.classList.contains("bt-leftcol-foot-rail"));
    if (!isRailFoot) {
      if (ib.hasAttribute(SE_FUNC_IB_HIDDEN_ATTR)) ib.removeAttribute(SE_FUNC_IB_HIDDEN_ATTR);
      return;
    }
    if (!ib.hasAttribute(SE_FUNC_IB_HIDDEN_ATTR)) {
      ib.setAttribute(SE_FUNC_IB_HIDDEN_ATTR, "");
      ib.__seFuncIbHiddenFibre = FIBRE;
    }
    if (!wrap) return;
    var itemBtn = null;
    try {
      itemBtn = wrap.querySelector("[" + SE_FUNC_IB_ITEM_ATTR + "]");
    } catch (e0) {}
    if (!itemBtn) return;
    /* 未读数：宿主 badge 文本（>99 显示 99+）。没有 badge 就清空我方镜像。 */
    var hostBadge = ib.querySelector(".bt-ib-badge");
    var count = hostBadge ? (hostBadge.textContent || "").trim() : "";
    var mine = itemBtn.querySelector(".bt-ib-badge");
    if (!count) {
      if (mine && mine.parentNode) mine.parentNode.removeChild(mine);
      return;
    }
    if (!mine) {
      mine = document.createElement("span");
      mine.className = "bt-ib-badge";
      mine.setAttribute("aria-hidden", "true");
      mine.setAttribute(SE_FUNC_IB_ITEM_ATTR + "-badge", "");
      itemBtn.appendChild(mine);
    }
    if (mine.textContent !== count) mine.textContent = count;
    var lbl = ib.getAttribute("aria-label");
    if (lbl) {
      itemBtn.setAttribute("aria-label", lbl);
      itemBtn.setAttribute("title", lbl);
    }
  } catch (e) {}
}

function syncFuncFloat() {
  try {
    var foot = document.querySelector(".bt-leftcol-foot.bt-leftcol-foot-rail");
    if (!foot) {
      if (seFuncLastTrig) {
        seFuncRestoreTriggerIcon(seFuncLastTrig);
        seFuncLastTrig = null;
      }
      seFuncHide();
      return;
    }
    var trig = null;
    var btns = foot.querySelectorAll("button.bt-round, .bt-round");
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute("aria-label") === "新建") { trig = btns[i]; break; }
    }
    if (!trig) {
      seFuncHide();
      return;
    }
    // Retain a live flyout owned by the current trigger; close true orphans.
    if (seFuncFloatEl && !seFuncFloatEl.isConnected) seFuncHide();
    else if (seFuncFloatEl && seFuncFloatEl.__seFuncTrigger !== trig &&
        (!seFuncFloatEl.__seFuncTrigger || !seFuncFloatEl.__seFuncTrigger.isConnected)) {
      seFuncHide();
    }
    seFuncSyncInbox(foot, seFuncFloatEl);
    /* 浮层开着时宿主升级钮中途出现/消失（或 phase 变化换图标）→ 重建条目。
     * 只重建条目，位置由 seFuncShow 的定位算法重算（它依赖首钮，首钮不变）。 */
    if (seFuncFloatEl && seFuncFloatEl.isConnected &&
        seFuncFloatEl.__seFuncSig !== seFuncItemSignature()) {
      var liveTrig = seFuncFloatEl.__seFuncTrigger || trig;
      try { seFuncShow(liveTrig); } catch (eRe) {}
    }
    trig.classList.add(SE_FUNC_TRIGGER_CLASS);
    trig.setAttribute(SE_FUNC_TRIG_ATTR, "");
    seFuncLastTrig = trig;
    seFuncSetTriggerIcon(trig);
    if (!trig.__seFuncBound) {
      trig.__seFuncBound = true;
      trig.addEventListener("pointerdown", function (e) {
        try { e.stopPropagation(); } catch (e0) {}
      });
      trig.addEventListener("click", function (e) {
        if (e && e[SE_BYPASS]) return;
        try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
        if (seFuncFloatEl) seFuncHide();
        else seFuncShow(trig);
      });
    }
    if (seFuncFloatEl) seFuncFloatEl.__seFuncTrigger = trig;
  } catch (e) {}
}


/**
 * Position tracked pills in overlay coordinates and mirror list clipping.
 * Measure all row/avatar rects before writing styles so geometry reads do not
 * force a synchronous reflow after each preceding pill write.
 */
function placePills() {
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (!overlay) return;
  const ov = overlay.getBoundingClientRect();
  const list = document.querySelector(".bt-side.bt-rail .bt-list");
  const lr = list ? list.getBoundingClientRect() : null;
  const plans = [];
  for (const [row, pill] of rowToPill) {
    if (!row.isConnected) continue;
    const r = row.getBoundingClientRect();
    const inList = !!list && list.contains(row);
    const visible = !inList || !lr || (r.bottom > lr.top && r.top < lr.bottom);
    /* Anchor to the avatar rather than the padded row. Single-bot rows use a
     * narrower offset than rooms, agents, and the main-bot tile. */
    const avatar = row.firstElementChild;
    const ar = avatar && avatar.getBoundingClientRect ? avatar.getBoundingClientRect() : r;
    const box = ar.width > 0 ? ar : r;
    const pillOffsetX = row.matches && row.matches("button.bt-row[data-bot-id]") ? 11 : 26;
    plans.push({
      pill: pill,
      visible: visible,
      left: Math.round(box.left - ov.left + pillOffsetX) + "px",
      top: Math.round(box.top - ov.top - 6) + "px",
    });
  }
  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    const want = p.visible ? "" : "hidden";
    if (p.pill.style.visibility !== want) p.pill.style.visibility = want;
    if (!p.visible) continue;
    if (p.pill.style.left !== p.left) p.pill.style.left = p.left;
    if (p.pill.style.top !== p.top) p.pill.style.top = p.top;
  }
}

/** Coalesce positioning to at most one callback per frame. */
function placeLayer() {
  placeFrame = null;
  placePills();
}

function schedulePlace() {
  if (placeFrame !== null) return;
  if (typeof requestAnimationFrame === "function") placeFrame = requestAnimationFrame(placeLayer);
  else placeFrame = setTimeout(placeLayer, 16);
}

/** Rebind the single scroll listener to the live roster list. */
function attachScrollFollow() {
  const list = sidebarList();
  if (list !== scrolledList) {
    if (scrolledList) scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    if (list) list.addEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = list;
  }
  if (!listening) {
    window.addEventListener("resize", schedulePlace);
    listening = true;
  }
}
/* Unread is a first-class signal for the pill. ds-bot only renders .bt-dot
 * on inactive rows (the !active gate at client.js:10127), and a just-finished
 * message can flash that dot for well under the 250ms pass window. Reading
 * only .bt-dot therefore loses unread state for the active conversation and
 * for short pulses. The pill instead combines three sources:
 *   - the persistent "ds-bot:unread" mark in localStorage,
 *   - the row aria-label "有未读 / Unread activity" (a persistent label),
 *   - a >=UNREAD_HOLD_MS latch set when a real .bt-dot is seen, so a short
 *     pulse is not collected by the next throttled pass.
 * Changes to any of these run a pass immediately (see apply()). */
const UNREAD_STORE_KEY = "ds-bot:unread";
const UNREAD_HOLD_MS = 1200;
const UNREAD_LABEL_RE = /(^|, )(有未读|Unread activity)(,|$)/;
const unreadHoldUntil = new WeakMap();
const unreadPersistentState = new WeakMap();
let requestUnreadPass = null;

/* Ask-user is a second first-class signal. ds-bot writes its state into the
 * row aria-label ("等你回答 / 等你批准" and the English equivalents) and into
 * BotAvatar's .bt-badge-alert, but the rail dot that used to carry it is gated
 * behind !active (client.js:10127) and is hidden by this pill's own CSS. When
 * the bot you are talking to is waiting for you, the rail shows nothing. Read
 * the persistent sources instead; .bt-dot / .bt-dot-wait are never consulted
 * for ask state. */
const ASK_LABEL_RE = /(^|, )(等你回答|等你批准|Waiting for your answer|Waiting for your approval)(,|$)/;
const ASK_APPROVAL_RE = /(^|, )(等你批准|Waiting for your approval)(,|$)/;
/* The two states use different shapes as well as colors, keeping them legible
 * at small sizes and under reduced contrast. */
const ASK_SHAPE_D = "M14.2 3.4 C15.2 2.4, 16.8 2.4, 17.8 3.4 L26.6 12.2 C27.6 13.2, 27.6 14.8, 26.6 15.8 L17.8 24.6 C16.8 25.6, 15.2 25.6, 14.2 24.6 L5.4 15.8 C4.4 14.8, 4.4 13.2, 5.4 12.2 Z";
const ASK_SPARK_D = "M24.5 2.5 L25.6 5.4 L28.5 6.5 L25.6 7.6 L24.5 10.5 L23.4 7.6 L20.5 6.5 L23.4 5.4 Z";
const ASK_GLYPH_D = "M13.2 11.4 C13.2 9.6, 14.5 8.6, 16.1 8.6 C17.8 8.6, 19 9.7, 19 11.2 C19 12.8, 16.3 13.4, 16.1 15.3";
const ASK_DOT_CX = 16.1;
const ASK_DOT_CY = 18.7;
const ASK_DOT_R = 1.55;
const APPROVAL_SHAPE_D = "M16 2.8 C17.8 2.8, 18.8 4.4, 20.5 4.9 C22.2 5.4, 24.1 4.8, 25.2 6.2 C26.3 7.6, 25.5 9.4, 26.2 11.1 C26.9 12.8, 28.8 13.5, 28.8 15.3 C28.8 17.1, 27.1 18, 26.5 19.7 C25.9 21.4, 26.7 23.3, 25.4 24.6 C24.1 25.9, 22.2 25.1, 20.5 25.7 C18.8 26.3, 17.8 28, 16 28 C14.2 28, 13.2 26.3, 11.5 25.7 C9.8 25.1, 7.9 25.9, 6.6 24.6 C5.3 23.3, 6.1 21.4, 5.5 19.7 C4.9 18, 3.2 17.1, 3.2 15.3 C3.2 13.5, 5.1 12.8, 5.8 11.1 C6.5 9.4, 5.7 7.6, 6.8 6.2 C7.9 4.8, 9.8 5.4, 11.5 4.9 C13.2 4.4, 14.2 2.8, 16 2.8 Z";
const APPROVAL_MARK_D = "M11.3 15.6 L14.6 18.9 L21.1 12.0";

function askStatus(row) {
  const label = (row && typeof row.getAttribute === "function" && row.getAttribute("aria-label")) || "";
  const m = ASK_LABEL_RE.exec(label);
  if (m) {
    return {
      state: ASK_APPROVAL_RE.test(label) ? "approval" : "answer",
      label: m[2],
    };
  }
  /* BotAvatar only draws its alert badge when state==="alert" (!running), but
   * when it does, the badge's own aria-label is the host's own wording — reuse
   * it verbatim instead of inventing a label. */
  const badge = row && typeof row.querySelector === "function"
    ? row.querySelector(".bt-badge-alert")
    : null;
  if (badge) {
    return { state: "answer", label: badge.getAttribute("aria-label") || "Waiting for your answer" };
  }
  return { state: "none", label: "" };
}

function readUnreadRaw() {
  try {
    const store = globalThis.localStorage;
    return store ? store.getItem(UNREAD_STORE_KEY) : null;
  } catch {
    return null;
  }
}

/* Completion unread comes from the host client's session-status store
 * (uiSession.sessionStatus -> completionUnread). That store is runtime-only in
 * this page: it is built from `api-session/status` events plus the client
 * session list, it is not persisted, and it starts empty on every reload, in
 * another browser, and on another machine. The localStorage map only carries
 * manual mark/clear, so the two sources are unioned instead of replacing each
 * other. */
var seHostStatusSource = null;

function seReadHostCompletionUnread(ids) {
  try {
    const src = seHostStatusSource;
    if (!src || typeof src.getSnapshot !== "function") return;
    const map = src.getSnapshot();
    if (!map) return;
    if (typeof map.forEach === "function") {
      map.forEach((status, id) => {
        if (status && status.completionUnread === true && id) ids.add(id);
      });
      return;
    }
    if (typeof map === "object") {
      for (const k of Object.keys(map)) {
        const status = map[k];
        if (status && status.completionUnread === true) ids.add(k);
      }
    }
  } catch {
    /* Host status is an optional source; never break the pass. */
  }
}

function readUnreadMarks() {
  const ids = new Set();
  try {
    const raw = readUnreadRaw();
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object") {
        for (const k of Object.keys(obj)) if (obj[k] === true || obj[k] === 1) ids.add(k);
      }
    }
  } catch {
    /* A corrupt store must not hide the host-derived marks. */
  }
  seReadHostCompletionUnread(ids);
  return ids;
}

/* Share one unread-store snapshot per pass. Direct reads remain available
 * outside the snapshot window; a cross-window storage event starts a new pass. */
var seUnreadSnapshot = null;
function seUnreadSnapshotBegin() {
  seUnreadSnapshot = readUnreadMarks();
  return seUnreadSnapshot;
}
function seUnreadSnapshotEnd() {
  seUnreadSnapshot = null;
}
function readUnreadMarksSnap() {
  return seUnreadSnapshot !== null ? seUnreadSnapshot : readUnreadMarks();
}

function rowUnreadKey(row) {
  if (!row || typeof row.getAttribute !== "function") return "";
  return row.getAttribute("data-bot-id") || row.getAttribute("data-room-id") ||
    row.getAttribute("data-agent-id") || "";
}

function hasUnreadLabel(row) {
  const label = (row && typeof row.getAttribute === "function" && row.getAttribute("aria-label")) || "";
  return UNREAD_LABEL_RE.test(label);
}

/* ---- 升级提示：触发钮右上角飞出的圆形 badge ------------------------------
 * 用户 2026-11-28 原话：「把 bt-round bt-update 也纳入 sidebar-func-float ，
 * 然后有升级时用 右上角飞出的 badge-pill，icon 同样是 bt-round bt-update 的 svg」；
 * 2026-11-29 纠正：「更新提示的 bt-round show-sidebar-func 的右上角飞出 badge-pill
 * 在哪了我请问」——badge 不是窗口右上角，是**触发钮**（.bt-round.show-sidebar-func，
 * 即 rail foot 里那枚「新建」）的右上角飞出。
 *
 * 【存在性判据（宿主真值）】ds-bot UpdateButton 无升级时整钮 return null
 * （client.js:50257）→「DOM 里存在 .bt-round.bt-update」＝「有升级」。
 * 判据函数复用 65 段的 seHostUpdateBtn()/seFuncUpdatePhase()。
 *
 * 【锚点】rail 态触发钮（[data-se-func-trigger] / .show-sidebar-func，由 65 段
 * syncFuncFloat 打标）。badge 的**圆心**落在触发钮**右上角外 2px**：一半压住
 * 按钮角、一半悬在外面。偏移量级沿用既有徽章语言（85-css 的 .bt-ib-badge 用
 * -3px）。触发钮 rect 每趟 pass 重读（先比后写），窗口 resize / 侧栏形态切换
 * 都跟随。无触发钮（wide / .bt-side-top）→ 不渲染 badge。
 *
 * 【形态】小圆形悬浮角标（用户 1dfe 定稿语言「右上角飞出的悬浮圆形角标」），
 * 内装 seFuncIconSvg("update") 云 svg 缩放适配；不是 32×32 云钮复刻。
 * layer 保留（body 级，pointer-events:none），badge 自身 pointer-events:auto。
 *
 * 【行为】
 *   - 有升级 → badge 出现，从触发钮右上角外侧飞入一次，之后常驻静默；
 *   - 只在「刚变为可用」或 phase 变时飞一次（seUpdFlownSig 去重）；
 *   - 宿主钮消失 → badge 立即撤除，清「已飞过」记忆；
 *   - 点击 badge = 收起任意浮层后点宿主 .bt-round.bt-update（不复制宿主弹窗）；
 *     stopPropagation，不与触发钮的浮层开合互相干扰。
 *
 * 【动画】入场沿用 sec-agg 同款曲线（.28s cubic-bezier(0.34,1.56,0.64,1)），
 * 方向从右上角飞入。prefers-reduced-motion 下 animation:none（CSS 已给）。
 *
 * 【非破坏】不向 .bt-side / .bt-list / .bt-side-top 子树插节点；只读宿主钮状态。
 * dispose 摘 layer、摘吸收类、清模块态。
 */
var SE_UPD_LAYER_ATTR = "data-se-update-badge-layer";
var SE_UPD_BADGE_ATTR = "data-se-update-badge";
/* 宿主 rail 顶部钮被浮层吸收后加的类（85-css 给 display:none!important）。
 * 守恒：有升级 ⇔ rail 态吸收，与浮层开合无关（详见下方 seUpdAbsorbRailHostBtn）。 */
var SE_UPD_ABSORBED_CLASS = "se-upd-absorbed";
var seUpdLayer = null;
var seUpdBadgeEl = null;
/* 上一次飞出的 presence 签名：相同则不重飞。 */
var seUpdFlownSig = "";
/* 上次同步时的「有升级」布尔，用于判断「刚变为可用」。 */
var seUpdWasAvailable = false;
/* 本次同步里被吸收的宿主钮（用于摘类对账）。 */
var seUpdAbsorbedBtn = null;
/* badge 定位缓存（先比后写）。 */
var seUpdLastLeft = null;
var seUpdLastTop = null;
/* badge 相对触发钮右上角的偏移：badge **圆心**落在触发钮角上。
 * 11-29 用户令「left 减少、top 增加」→ 圆心从角外 2px 收到角内 3px
 * （贴角偏内，badge 主体盖在按钮右上角、外悬 ≤6px），避让上方
 * scroll-jump 三角区。数值语言沿用 .bt-ib-badge 的 -3px 量级。 */
var SE_UPD_BADGE_OFFSET_X = -3;
var SE_UPD_BADGE_OFFSET_Y = -3;

/* 触发钮：65 段 syncFuncFloat 给 rail foot 那枚「新建」打的两个标记。
 * wide 态无此钮 → 返回 null → badge 不渲染。
 * 必须校验它仍在 rail foot 内：65 段在切到 wide 时只会恢复图标、不会摘掉旧节点上
 * 的标记属性，若节点仍 isConnected，光靠属性会误判为「有触发钮」。 */
function seUpdAnchorBtn() {
  try {
    var n = document.querySelector("[" + SE_FUNC_TRIG_ATTR + "]");
    if (!n || !n.isConnected) {
      n = document.querySelector("button.bt-round." + SE_FUNC_TRIGGER_CLASS);
    }
    if (!n || !n.isConnected) return null;
    if (!n.closest || !n.closest(".bt-leftcol-foot-rail")) return null;
    return n;
  } catch (e) {}
  return null;
}

/* badge 定位：触发钮 rect 的右上角外沿。layer 是 fixed，直接写视口坐标。
 * 三种情况把 badge 藏起来（visibility:hidden，保留节点与动画状态）：
 *   1. 量不到触发钮 rect（被折叠 / display:none），否则 fixed 会停在视口左上角；
 *   2. 功能浮层开着——浮层从触发钮中心向右展开，首钮正好压住触发钮，
 *      badge（z40）会盖在浮层第二个钮的左上角上，视觉打架；
 *   3. 浮层里本就有「升级」条目，浮层开着时 badge 是冗余信息。
 * 另外宿主升级弹层 `.bt-update-pop` 开着时也藏：弹层在 .bt-leftcol 的层叠上下文
 * 里，它的 z60 出不来，压不过 body 级 z40 的 badge，干脆让 badge 让位。 */
function seUpdPlaceBadge() {
  try {
    if (!seUpdBadgeEl || !seUpdBadgeEl.isConnected) return;
    var occupied = false;
    try { occupied = !!(seFuncFloatEl && seFuncFloatEl.isConnected); } catch (eF) {}
    if (!occupied) {
      /* 宿主弹层是否**真的显示**：节点可能是常驻的（只是 display:none /
       * visibility:hidden / opacity:0），只看 querySelector 命中会把 badge 永久
       * 藏掉。三重判据缺一不可，任一不满足都视为未开。 */
      try {
        var pop = document.querySelector(".bt-update-pop");
        if (pop) {
          var cs = window.getComputedStyle ? window.getComputedStyle(pop) : null;
          var disp = cs ? cs.display : pop.style.display;
          var vis = cs ? cs.visibility : "";
          var op = cs ? parseFloat(cs.opacity) : 1;
          if (disp !== "none" && vis !== "hidden" && !(op <= 0.01)) {
            var pr0 = pop.getBoundingClientRect();
            occupied = !!(pr0.width || pr0.height);
          }
        }
      } catch (eP) {}
    }
    var anchor = occupied ? null : seUpdAnchorBtn();
    var ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    if (!ar || (!ar.width && !ar.height)) {
      if (seUpdBadgeEl.style.visibility !== "hidden") seUpdBadgeEl.style.visibility = "hidden";
      return;
    }
    if (seUpdBadgeEl.style.visibility === "hidden") seUpdBadgeEl.style.visibility = "";
    var size = seUpdBadgeEl.offsetWidth || 16;
    /* badge 圆心 = 触发钮右上角外 2px：left/top 由圆心减半径得到。
     * 结果：徽章一半压在按钮右上角、一半悬在外面（标准角标读法）。 */
    var left = Math.round(ar.right + SE_UPD_BADGE_OFFSET_X - size / 2);
    var top = Math.round(ar.top - SE_UPD_BADGE_OFFSET_Y - size / 2);
    if (seUpdLastLeft !== left) {
      seUpdBadgeEl.style.left = left + "px";
      seUpdLastLeft = left;
    }
    if (seUpdLastTop !== top) {
      seUpdBadgeEl.style.top = top + "px";
      seUpdLastTop = top;
    }
  } catch (e) {}
}

/* 触发钮 rect / 浮层开合只在 pass 时重读，但两件事都不会产生「非本插件」的
 * DOM 变更（浮层 wrap 是我们的节点，被 00-header 过滤掉，不触发 pass），
 * 所以这里补自己的重定位时机：
 *   - window / visualViewport resize（移动端地址栏收放）；
 *   - document 捕获阶段的 click（浮层的开、关都在点击里发生；捕获在目标
 *     handler 之前跑，所以推迟一帧再量）。
 * 只绑一次，dispose 摘。 */
var seUpdBoundResize = false;
var seUpdPlaceFrame = null;

function seUpdSchedulePlace() {
  if (seUpdPlaceFrame !== null) return;
  /* 便宜的前置判据：本段没有任何东西在页面上时不排队。这个处理器挂在 document
   * 捕获阶段，会收到应用里每一次点击，早退是必须的。 */
  if (!(seUpdBadgeEl && seUpdBadgeEl.isConnected)) {
    var probe = null;
    try { probe = document.querySelector(".bt-update-pop"); } catch (ePr) {}
    if (!probe) return;
  }
  var run = function () {
    seUpdPlaceFrame = null;
    var hasBadge = !!(seUpdBadgeEl && seUpdBadgeEl.isConnected);
    var pop = null;
    try { pop = document.querySelector(".bt-update-pop"); } catch (eQ) {}
    if (!hasBadge && !pop) return;
    try { seUpdPlaceBadge(); } catch (eP) {}
    /* 只有弹层真的在 DOM 里才排重锚，避免每次点击都留定时器。 */
    if (!pop) return;
    /* 点 badge / 点浮层里的升级项都会让宿主弹层刚挂上；它自己的定位基于
     * 被 display:none 的宿主钮（rect 全零），所以这里紧接着再重锚一次。
     * 弹层可能在更晚一帧才插入（宿主 useLayoutEffect 时序），故补两个兜底；
     * 每趟兜底都先 seUpdPlaceBadge 让 badge 按「pop 已开」让位，再重锚弹层——
     * 只跑 reanchor 的话 badge 让位就再无触发点（2026-11-29 A6 探针抓到）。
     * 两趟都幂等（先比后写）。 */
    try { seUpdPlaceBadge(); } catch (ePB0) {}
    try { seUpdReanchorPop(); } catch (eR0) {}
    try {
      setTimeout(function () {
        try { seUpdPlaceBadge(); } catch (ePB1) {}
        try { seUpdReanchorPop(); } catch (eR1) {}
      }, 0);
    } catch (eT) {}
    try {
      setTimeout(function () {
        try { seUpdPlaceBadge(); } catch (ePB2) {}
        try { seUpdReanchorPop(); } catch (eR2) {}
      }, 120);
    } catch (eT2) {}
  };
  try {
    if (typeof requestAnimationFrame === "function") {
      seUpdPlaceFrame = requestAnimationFrame(run);
    } else {
      seUpdPlaceFrame = setTimeout(run, 16);
    }
  } catch (e) {
    seUpdPlaceFrame = null;
  }
}

function seUpdBindResize() {
  if (seUpdBoundResize) return;
  try {
    window.addEventListener("resize", seUpdPlaceBadge);
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener("resize", seUpdPlaceBadge);
    }
    document.addEventListener("click", seUpdSchedulePlace, true);
    /* 浮层也可能被「点空白处」经 pointerdown 关掉（seFuncOutsideDown），
     * 那种点击不一定跟一个 click，所以 pointerdown 也排一次（rAF 内合并）。 */
    document.addEventListener("pointerdown", seUpdSchedulePlace, true);
    seUpdBoundResize = true;
  } catch (e) {}
}
function seUpdUnbindResize() {
  if (!seUpdBoundResize) return;
  try {
    window.removeEventListener("resize", seUpdPlaceBadge);
    if (window.visualViewport && window.visualViewport.removeEventListener) {
      window.visualViewport.removeEventListener("resize", seUpdPlaceBadge);
    }
    document.removeEventListener("click", seUpdSchedulePlace, true);
    document.removeEventListener("pointerdown", seUpdSchedulePlace, true);
  } catch (e) {}
  if (seUpdPlaceFrame !== null) {
    try {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(seUpdPlaceFrame);
      else clearTimeout(seUpdPlaceFrame);
    } catch (eC) {}
    seUpdPlaceFrame = null;
  }
  seUpdBoundResize = false;
}

function seUpdAvailable() {
  /* 与弹出组第 5 枚同源：presence 判据。宿主 UpdateButton 无升级时整钮
   * return null（client.js:50257），所以「DOM 里存在 .bt-round.bt-update」
   * ＝「有升级」。不能用 phase 判——宿主 available 未下载态是 data-phase="idle"
   * （update.available=true 但还没点下载），phase 口径会把它漏掉。
   * phase 只负责两件事：seUpdFlownSig 去重、图标三态（installed/updated → 勾）。 */
  return seHostUpdateBtn() != null;
}

function seUpdEnsureLayer() {
  try {
    if (seUpdLayer && seUpdLayer.isConnected) return seUpdLayer;
    var layer = document.createElement("div");
    layer.setAttribute(SE_UPD_LAYER_ATTR, "");
    /* 不设 aria-hidden：badge 是真实可聚焦按钮，挂在 aria-hidden 容器里会被
     * 读屏整棵剪掉，等于把升级提示对无障碍用户藏起来。layer 自身无文本。 */
    layer.__seUpdFibre = FIBRE;
    document.body.appendChild(layer);
    seUpdLayer = layer;
    seUpdBadgeEl = null;
    return layer;
  } catch (e) {}
  return null;
}

function seUpdMakeBadge() {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-update-badge";
  btn.setAttribute(SE_UPD_BADGE_ATTR, "");
  var host = seHostUpdateBtn();
  var label = (host && host.getAttribute("aria-label")) || "有可用升级";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("title", label);
  btn.__seUpdFibre = FIBRE;
  btn.appendChild(seFuncIconSvg("update"));
  /* 指针隔离：badge 有一半压在触发钮右上角上，pointerdown/click 都要挡住，
   * 不让事件漏到下面的触发钮把浮层开出来。badge 挂在 body 级 layer 里，
   * 本来就不是触发钮的后代，所以这里挡的是文档级处理器。 */
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  });
  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    /* 收起本插件的功能浮层（若开着），再点宿主升级钮。 */
    try { if (typeof seFuncHide === "function") seFuncHide(); } catch (eH) {}
    var up = seHostUpdateBtn();
    if (up && typeof up.click === "function") up.click();
  });
  return btn;
}

/* ---- 宿主 rail 顶部钮的吸收（用户 2026-11-29：不许一式两份） -------------
 * 用户原话：「这他妈都进 sidebar-func-float 了，还留一个顶部的 bt-round
 * bt-update 干嘛……不就是因为有升级时挤占了 bt-list 的可视高度所以才移走吗，
 * 我他妈不是要一式两份这种蠢 uiux」。
 *
 * 规则：
 *   - 仅 rail 态（宿主钮在 .bt-rail-top 内）且**有升级**时，给宿主钮加
 *     se-upd-absorbed（display:none!important）→ rail-top 矮一格，
 *     .bt-list 多一格高度。
 *   - wide 态（.bt-side-top 内）不藏不碰：那里没有浮层，宿主钮是唯一入口。
 *   - 守恒：有升级 ⇔ rail 态吸收，**与浮层开合无关**。浮层收起时吸收类必须
 *     保留，否则宿主钮弹回 rail-top、腾出的格子丢回，且点升级项→收层→宿主
 *     pop 开的同屏会出现一式两份。浮层入口是触发钮（rail 态 aria-label
 *     「新建」，在 .bt-rail-top），不是宿主升级钮，吸收不影响浮层开合。
 *   - 无升级/teardown → 摘类。
 * React 外挂类可存活（与 syncFuncFloat 给触发钮加 show-sider-func 同法）。 */
function seUpdAbsorbRailHostBtn(shouldAbsorb) {
  try {
    var host = seHostUpdateBtn();
    /* 只认 rail 顶部区那枚；wide 的 .bt-side-top 钮永不吸收。 */
    var inRailTop = false;
    try {
      inRailTop = !!(host && host.closest && host.closest(".bt-rail-top"));
    } catch (eRT) {}
    var want = !!(shouldAbsorb && host && inRailTop);
    if (want) {
      if (!host.classList.contains(SE_UPD_ABSORBED_CLASS)) {
        host.classList.add(SE_UPD_ABSORBED_CLASS);
      }
      seUpdAbsorbedBtn = host;
    } else if (seUpdAbsorbedBtn) {
      /* 摘类：优先摘上次记的那枚（即使宿主已换节点也按类扫一遍兜底）。 */
      try {
        if (seUpdAbsorbedBtn.classList) seUpdAbsorbedBtn.classList.remove(SE_UPD_ABSORBED_CLASS);
      } catch (eRC) {}
      seUpdAbsorbedBtn = null;
    }
    if (!want) {
      /* 兜底：任何残留的 absorbed 类都摘掉（防宿主重渲染把带类的节点复制）。 */
      try {
        var strays = document.querySelectorAll("." + SE_UPD_ABSORBED_CLASS);
        for (var i = 0; i < strays.length; i++) {
          strays[i].classList.remove(SE_UPD_ABSORBED_CLASS);
        }
      } catch (eRS) {}
    }
  } catch (e) {}
}

/* ---- 宿主 .bt-update-pop 重锚 -------------------------------------------
 * 宿主钮被 display:none 后 rect 全零，宿主弹层会锚到左上角 (0,6)。badge 现在在
 * rail foot 触发钮的右上角（视口左下角附近），弹层若仍按「钮下方」算会跑出屏幕。
 * 改为贴 badge 展开、并夹在视口内：
 *   - 优先放 badge 正上方（foot 在底部，下方没空间），放不下才放下方；
 *   - 水平向 badge 左缘对齐，右侧越界则左移。
 * 尺寸用弹层自身 rect 实测，不猜宽高。
 * 宿主源码不可读（权限面），无法确认 pop 定位是「开层算一次」还是「持续重算」，
 * 故按防御式实现：每趟 pass 幂等覆盖 left/top（宿主若重算，下一趟拉回）。 */
var SE_UPD_POP_GAP = 6;
var SE_UPD_POP_EDGE = 8;

function seUpdReanchorPop() {
  try {
    var pop = document.querySelector(".bt-update-pop");
    if (!pop) return;
    /* 只在吸收态下重锚；未吸收时宿主钮还在，宿主的定位是对的，不干预。 */
    if (!seUpdAbsorbedBtn) return;
    var w = (typeof window !== "undefined" && window.innerWidth) || 0;
    var h = (typeof window !== "undefined" && window.innerHeight) || 0;
    if (!w || !h) return;
    var pr = null;
    try {
      pr = seUpdBadgeEl && seUpdBadgeEl.getBoundingClientRect ? seUpdBadgeEl.getBoundingClientRect() : null;
    } catch (ePR) { pr = null; }
    if (!pr || (!pr.width && !pr.height)) return;
    var popr = pop.getBoundingClientRect();
    var popW = popr.width || 280;
    var popH = popr.height || 0;
    /* 垂直：优先上方；上方塞不下且下方塞得下 → 下方；都塞不下 → 夹在视口内。 */
    var top;
    var above = Math.round(pr.top - SE_UPD_POP_GAP - popH);
    var below = Math.round(pr.bottom + SE_UPD_POP_GAP);
    if (popH && above >= SE_UPD_POP_EDGE) top = above;
    else if (popH && below + popH <= h - SE_UPD_POP_EDGE) top = below;
    else top = SE_UPD_POP_EDGE;
    if (popH) {
      var maxTop = h - SE_UPD_POP_EDGE - popH;
      if (top > maxTop) top = maxTop;
    }
    if (top < SE_UPD_POP_EDGE) top = SE_UPD_POP_EDGE;
    /* 水平：badge 左缘对齐，右侧越界则左移。 */
    var left = Math.round(pr.left);
    var maxLeft = Math.max(SE_UPD_POP_EDGE, w - SE_UPD_POP_EDGE - popW);
    if (left > maxLeft) left = maxLeft;
    if (left < SE_UPD_POP_EDGE) left = SE_UPD_POP_EDGE;
    var wantLeft = left + "px";
    var wantTop = top + "px";
    if (pop.style.left !== wantLeft) pop.style.left = wantLeft;
    if (pop.style.top !== wantTop) pop.style.top = wantTop;
  } catch (e) {}
}
var seUpdIconPhase = "";

function seUpdRefreshIcon() {
  try {
    if (!seUpdBadgeEl) return;
    var host = seHostUpdateBtn();
    var label = (host && host.getAttribute("aria-label")) || "有可用升级";
    if (seUpdBadgeEl.getAttribute("aria-label") !== label) {
      seUpdBadgeEl.setAttribute("aria-label", label);
      seUpdBadgeEl.setAttribute("title", label);
    }
    /* 图标三态由 phase 决定。性能守卫（用户 2026-11-29：badge 常驻刷新是
     * 性能缺陷）：phase 没变就不重建 svg——此前每趟 pass 无条件 replaceChild，
     * 250ms 一趟、每趟一次 DOM 替换，控制台里 badge 一直在闪。 */
    var phase = seFuncUpdatePhase();
    if (phase === seUpdIconPhase) return;
    seUpdIconPhase = phase;
    var old = seUpdBadgeEl.querySelector("svg");
    if (old) {
      var fresh = seFuncIconSvg("update");
      old.parentNode.replaceChild(fresh, old);
    }
  } catch (e) {}
}

/* 每趟 pass 收尾调用：维护 badge 的存在性、定位与飞入动画。幂等。 */
function syncUpdateBadge() {
  try {
    var available = seUpdAvailable();
    /* badge 锚在触发钮右上角；无触发钮（wide / .bt-side-top）不渲染 badge。 */
    var anchor = available ? seUpdAnchorBtn() : null;
    if (!available || !anchor) {
      /* 无升级、或无触发钮（wide / 无 rail foot）：撤 badge，清「已飞过」记忆
       * 与定位缓存。两种情况都摘吸收类——无触发钮即非 rail 形态，宿主钮不该
       * 再被藏（65 段在本函数之前已跑完，rail foot 在就一定已打标，所以这里
       * 的 anchor 为 null 只可能是真的不在 rail 形态，不会来回抖）。 */
      if (seUpdBadgeEl && seUpdBadgeEl.parentNode) seUpdBadgeEl.parentNode.removeChild(seUpdBadgeEl);
      seUpdBadgeEl = null;
      seUpdFlownSig = "";
      seUpdWasAvailable = false;
      seUpdLastLeft = null;
      seUpdLastTop = null;
      seUpdAbsorbRailHostBtn(false);
      return;
    }
    var layer = seUpdEnsureLayer();
    if (!layer) return;
    if (!seUpdBadgeEl || !seUpdBadgeEl.isConnected) {
      seUpdBadgeEl = seUpdMakeBadge();
      layer.appendChild(seUpdBadgeEl);
      seUpdLastLeft = null;
      seUpdLastTop = null;
      /* 新 badge 挂上时给一次入场动画（CSS animation 由属性触发）。 */
      seUpdBadgeEl.setAttribute("data-se-upd-enter", "");
    } else {
      seUpdRefreshIcon();
    }
    /* 「刚变为可用」→ 飞一次。签名 = phase；相同签名不重飞，避免每帧重播。 */
    var sig = seFuncUpdatePhase();
    if (!seUpdWasAvailable || seUpdFlownSig !== sig) {
      seUpdFlownSig = sig;
      if (seUpdBadgeEl) {
        /* 重播入场：移除再挂属性，强制 animation 重启。 */
        seUpdBadgeEl.removeAttribute("data-se-upd-enter");
        /* 读取 offsetWidth 强制 reflow，让 animation 能重新触发。 */
        void seUpdBadgeEl.offsetWidth;
        seUpdBadgeEl.setAttribute("data-se-upd-enter", "");
      }
    }
    seUpdWasAvailable = true;
    /* 定位：贴触发钮右上角外沿（先比后写）。触发钮 rect 每趟重读，
     * 窗口 resize / 形态切换 / 侧栏滚动都跟随。 */
    seUpdBindResize();
    seUpdPlaceBadge();
    /* 吸收与重锚：守恒 = 有升级 ⇔ rail 态吸收，与浮层开合无关。
     * （早先锚在「浮层条目在 DOM」是错的：wrap 收起即 false，浮层一收吸收类
     * 就被摘、宿主钮弹回 rail-top，腾出的格子丢回；且点升级项→收层→宿主 pop
     * 开的同屏会出现宿主钮+弹层＝一式两份。）
     * 死局担忧不成立：浮层入口是触发钮（rail 态 aria-label「新建」），不是
     * 宿主升级钮，吸收与否不影响浮层开合。wide 态由函数内 inRailTop 守卫排除。 */
    seUpdAbsorbRailHostBtn(true);
    seUpdReanchorPop();
  } catch (e) {}
}

function seUpdDispose() {
  /* 摘吸收类：本世代加过的全部清掉（含兜底扫全文档）。 */
  try { seUpdAbsorbRailHostBtn(false); } catch (eAbs) {}
  try { seUpdUnbindResize(); } catch (eRz) {}
  try {
    if (seUpdBadgeEl && seUpdBadgeEl.parentNode) seUpdBadgeEl.parentNode.removeChild(seUpdBadgeEl);
  } catch (e0) {}
  seUpdBadgeEl = null;
  try {
    if (seUpdLayer && seUpdLayer.parentNode) seUpdLayer.parentNode.removeChild(seUpdLayer);
  } catch (e1) {}
  seUpdLayer = null;
  seUpdFlownSig = "";
  seUpdWasAvailable = false;
  seUpdAbsorbedBtn = null;
  /* 兜底：本世代残株。 */
  try {
    var left = document.querySelectorAll("body > [" + SE_UPD_LAYER_ATTR + "]");
    for (var i = 0; i < left.length; i++) {
      if (left[i].__seUpdFibre === FIBRE && left[i].parentNode) {
        left[i].parentNode.removeChild(left[i]);
      }
    }
  } catch (e2) {}
}
var SE_SECTION_COLORS_KEY = "dsh-sidebar-enhance:section-colors";
/* Extend the host palette with visually distinct colors. The two palette rows
 * alternate lightness so adjacent choices remain distinguishable. */
var SE_EXTRA_COLORS = ["#F0E442", "#CC79A7", "#92400E", "#56B4E9", "#E69F00", "#65A30D"];
/* A short local grace period protects a just-selected color from stale GET
 * responses and asynchronous host reconciliation. These timestamps never
 * enter the server protocol. */
var seColorJustSet = Object.create(null);
var SE_COLOR_SET_GRACE_MS = 2500;

function seColorRead() {
  try {
    var raw = window.localStorage.getItem(SE_SECTION_COLORS_KEY);
    if (!raw) return {};
    var obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return {};
    var out = {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (typeof obj[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(obj[k])) out[k] = obj[k];
    }
    return out;
  } catch (e) { return {}; }
}

/* Share one parsed cache within a pass. Direct reads remain available outside
 * a pass. Every local write invalidates the snapshot before modifying storage,
 * so later consumers in the same pass observe the new value. Cross-window
 * storage events start a fresh pass and snapshot. */
var seColorSnapshot = null;
function seColorSnapshotBegin() {
  seColorSnapshot = seColorRead();
  return seColorSnapshot;
}
function seColorSnapshotEnd() {
  seColorSnapshot = null;
}
function seColorReadSnap() {
  return seColorSnapshot !== null ? seColorSnapshot : seColorRead();
}
function seColorSnapshotInvalidate() {
  seColorSnapshot = null;
}
function seColorWrite(map) {
  seColorSnapshotInvalidate();
  try { window.localStorage.setItem(SE_SECTION_COLORS_KEY, JSON.stringify(map || {})); } catch (e) {}
}
function seColorSet(secId, hex) {
  if (!secId || !hex) return;
  var map = seColorRead();
  map[secId] = seColorNorm(hex);
  seColorWrite(map);
  seColorJustSet[secId] = Date.now();
}
function seColorClear(secId) {
  if (!secId) return false;
  var map = seColorRead();
  if (!map[secId]) return false;
  delete map[secId];
  seColorWrite(map);
  return true;
}
/* Compare colors in lowercase: the host API stores lowercase while palette
 * constants use uppercase. Preserve non-hex fallback input unchanged. */
function seColorNorm(hex) {
  var s = String(hex || "").trim();
  if (!s) return "";
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return s;
}
/* Focus mode for sections:
 * 1) Client-side localStorage persistence for whole-section hiding
 *    (non-destructive DOM hiding via data-se-sec-hidden="true" so React
 *    reconciliation never fails on missing child nodes) + recovery tray/popover.
 * 2) Collapsed & hidden section unread badge / breathing animation suppression
 *    covering both wide (.bt-sec[data-collapsed="true"]) and rail (.bt-rail-sec
 *    / expanded flat siblings / .se-sec-agg / syncPills overlay). */

var SE_HIDDEN_SECS_KEY = "dsh-sidebar-enhance:hidden-sections";
var SE_SUPPRESS_UNREAD_KEY = "dsh-sidebar-enhance:suppress-collapsed-unread";
var SE_FOCUS_CHANGE_EVENT = "dsh-sidebar-enhance:focus-change";
var SE_FOCUS_API_KEY = "__SE_FOCUS__";

var seFocusPopoverOpen = false;
var seFocusCachedIdsRaw = null;
var seFocusCachedIds = [];
var seFocusOutsideBound = false;

function seFocusNormalizeIds(raw) {
  var arr = raw;
  if (typeof raw === "string") {
    try { arr = JSON.parse(raw); } catch (e) { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < arr.length; i++) {
    var id = arr[i] == null ? "" : String(arr[i]).trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  return out;
}

/** Pure decision helper: given section/row visibility and suppress flag, return exact rendering decisions. */
function seFocusCompute(opts) {
  var o = opts || {};
  var hiddenList = Array.isArray(o.hiddenSecIds) ? o.hiddenSecIds : [];
  var collapsedList = Array.isArray(o.collapsedSecIds) ? o.collapsedSecIds : [];
  var hiddenSet = Object.create(null);
  for (var i = 0; i < hiddenList.length; i++) {
    if (hiddenList[i]) hiddenSet[String(hiddenList[i])] = true;
  }
  var collapsedSet = Object.create(null);
  for (var j = 0; j < collapsedList.length; j++) {
    if (collapsedList[j]) collapsedSet[String(collapsedList[j])] = true;
  }
  var suppressUnread = o.suppressUnread !== false;
  var secId = o.secId ? String(o.secId) : "";
  var rowSecId = o.rowSecId ? String(o.rowSecId) : secId;
  var secHidden = !!(secId && hiddenSet[secId]);
  var rowHidden = !!(rowSecId && hiddenSet[rowSecId]);
  var rowCollapsed = !!(rowSecId && collapsedSet[rowSecId]);
  var secCollapsed = !!(secId && (o.isCollapsed === true || collapsedSet[secId]));
  return {
    secHidden: secHidden,
    rowHidden: rowHidden,
    suppressRowUnread: rowHidden || (suppressUnread && rowCollapsed),
    suppressCollapsedSecUnread: secHidden || (suppressUnread && secCollapsed),
    showSecAgg: !secHidden,
    showSecAggUnread: !secHidden && !(suppressUnread && secCollapsed),
  };
}

function seFocusReadHiddenIds() {
  try {
    if (typeof localStorage === "undefined") return [];
    var raw = localStorage.getItem(SE_HIDDEN_SECS_KEY);
    if (raw === seFocusCachedIdsRaw) return seFocusCachedIds.slice();
    var parsed = seFocusNormalizeIds(raw);
    seFocusCachedIdsRaw = raw;
    seFocusCachedIds = parsed;
    return parsed.slice();
  } catch (e) {
    return [];
  }
}

function seFocusReadHiddenSet() {
  var ids = seFocusReadHiddenIds();
  var map = Object.create(null);
  for (var i = 0; i < ids.length; i++) map[ids[i]] = true;
  return map;
}

function seFocusNotifyChange() {
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_CHANGE_EVENT));
    }
  } catch (e) {}
  try {
    if (typeof seMenuKickPass === "function") seMenuKickPass();
  } catch (e2) {}
}

function seFocusWriteHiddenIds(ids) {
  var clean = seFocusNormalizeIds(ids);
  try {
    if (typeof localStorage !== "undefined") {
      var json = JSON.stringify(clean);
      localStorage.setItem(SE_HIDDEN_SECS_KEY, json);
      seFocusCachedIdsRaw = json;
      seFocusCachedIds = clean.slice();
    }
  } catch (e) {}
  seFocusNotifyChange();
  seSettingPush(SE_HIDDEN_SECS_KEY, clean.slice());
  return clean;
}

function seFocusHideSection(secId) {
  var sid = secId == null ? "" : String(secId).trim();
  if (!sid) return seFocusReadHiddenIds();
  var cur = seFocusReadHiddenIds();
  if (cur.indexOf(sid) !== -1) return cur;
  cur.push(sid);
  return seFocusWriteHiddenIds(cur);
}

function seFocusShowSection(secId) {
  var sid = secId == null ? "" : String(secId).trim();
  if (!sid) return seFocusReadHiddenIds();
  var cur = seFocusReadHiddenIds();
  var next = cur.filter(function (item) { return item !== sid; });
  if (next.length === 0) seFocusPopoverOpen = false;
  return seFocusWriteHiddenIds(next);
}

function seFocusShowAllSections() {
  seFocusPopoverOpen = false;
  return seFocusWriteHiddenIds([]);
}

function seFocusReadSuppressUnread() {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(SE_SUPPRESS_UNREAD_KEY) !== "0";
  } catch (e) {
    return true;
  }
}

function seFocusWriteSuppressUnread(on) {
  var val = on ? "1" : "0";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_SUPPRESS_UNREAD_KEY, val);
    }
  } catch (e) {}
  seFocusNotifyChange();
  seSettingPush(SE_SUPPRESS_UNREAD_KEY, on !== false);
  return on !== false;
}

function seFocusRowIsHidden(row) {
  if (!row || row.nodeType !== 1) return false;
  if (row.getAttribute(SE_SEC_HIDDEN_ATTR) === "true") return true;
  if (row.closest && row.closest("[" + SE_SEC_HIDDEN_ATTR + '="true"]')) return true;
  return false;
}

function seFocusRowShouldSuppressUnread(row) {
  if (!row || row.nodeType !== 1) return false;
  if (seFocusRowIsHidden(row)) return true;
  if (!seFocusReadSuppressUnread()) return false;
  if (row.closest && row.closest('.bt-rail-sec[data-sec-id], .bt-sec[data-collapsed="true"]')) {
    return true;
  }
  return false;
}

function seFocusMarkHidden(el, shouldHide, stamped) {
  if (!el || el.nodeType !== 1) return;
  if (shouldHide) {
    setAttrOnce(el, SE_SEC_HIDDEN_ATTR, "true");
    if (stamped) stamped.push(el);
  } else if (el.getAttribute(SE_SEC_HIDDEN_ATTR) !== null) {
    el.removeAttribute(SE_SEC_HIDDEN_ATTR);
  }
}

function seFocusDismissPopover() {
  if (!seFocusPopoverOpen) {
    var existing = typeof document !== "undefined" ? document.querySelector("[" + SE_HIDDEN_POPOVER_ATTR + "]") : null;
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    return;
  }
  seFocusPopoverOpen = false;
  seFocusRemovePopoverDom();
}

function seFocusRemovePopoverDom() {
  if (typeof document === "undefined") return;
  var els = document.querySelectorAll("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  for (var i = 0; i < els.length; i++) {
    if (els[i].parentNode) els[i].parentNode.removeChild(els[i]);
  }
}

function seFocusOnDocPointerDown(e) {
  if (!seFocusPopoverOpen) return;
  var target = e && e.target;
  if (target && target.closest && (
    target.closest("[" + SE_HIDDEN_POPOVER_ATTR + "]") ||
    target.closest("[" + SE_HIDDEN_TRAY_ATTR + "]")
  )) return;
  seFocusDismissPopover();
}

function seFocusOnDocKeyDown(e) {
  if (!seFocusPopoverOpen) return;
  if (e && e.key === "Escape") {
    seFocusDismissPopover();
  }
}

function seFocusEnsureOutsideListeners() {
  if (seFocusOutsideBound || typeof document === "undefined") return;
  seFocusOutsideBound = true;
  try {
    document.addEventListener("pointerdown", seFocusOnDocPointerDown, true);
    document.addEventListener("keydown", seFocusOnDocKeyDown, true);
  } catch (e) {}
}

function seFocusTeardownOutsideListeners() {
  if (!seFocusOutsideBound || typeof document === "undefined") return;
  seFocusOutsideBound = false;
  try {
    document.removeEventListener("pointerdown", seFocusOnDocPointerDown, true);
    document.removeEventListener("keydown", seFocusOnDocKeyDown, true);
  } catch (e) {}
}

function seFocusRenderPopover(anchorBtn, hiddenIds, metaById) {
  if (typeof document === "undefined" || !document.body) return;
  if (!seFocusPopoverOpen || !hiddenIds.length || !anchorBtn || !anchorBtn.isConnected) {
    seFocusRemovePopoverDom();
    return;
  }
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var pop = document.querySelector("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  if (!pop) {
    pop = document.createElement("div");
    setAttrOnce(pop, SE_HIDDEN_POPOVER_ATTR, "1");
    pop.className = "se-hidden-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", zh ? "已隐藏的分组" : "Hidden sections");
    document.body.appendChild(pop);
  }

  var sig = hiddenIds.map(function (id) {
    var meta = metaById[id];
    return id + ":" + (meta && meta.name ? meta.name : id);
  }).join("|") + "|" + (zh ? "zh" : "en");

  if (pop.getAttribute("data-se-pop-sig") !== sig) {
    pop.setAttribute("data-se-pop-sig", sig);
    while (pop.firstChild) pop.removeChild(pop.firstChild);

    var head = document.createElement("div");
    head.className = "se-hidden-pop-head";
    var title = document.createElement("span");
    title.className = "se-hidden-pop-title";
    title.textContent = zh
      ? ("已隐藏 " + hiddenIds.length + " 个分组")
      : (hiddenIds.length + " hidden");
    head.appendChild(title);

    var showAllBtn = document.createElement("button");
    showAllBtn.type = "button";
    showAllBtn.className = "se-hidden-pop-all";
    showAllBtn.setAttribute("data-se-unhide-all", "1");
    showAllBtn.textContent = zh ? "全部显示" : "Show all";
    showAllBtn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      seFocusShowAllSections();
      seFocusSync();
    });
    head.appendChild(showAllBtn);
    pop.appendChild(head);

    var list = document.createElement("div");
    list.className = "se-hidden-pop-list";
    for (var i = 0; i < hiddenIds.length; i++) {
      (function (sid) {
        var meta = metaById[sid];
        var label = (meta && meta.name) ? meta.name : sid;
        var item = document.createElement("div");
        item.className = "se-hidden-pop-item";

        var nameEl = document.createElement("span");
        nameEl.className = "se-hidden-pop-name";
        nameEl.textContent = label;
        nameEl.title = label;
        item.appendChild(nameEl);

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "se-hidden-pop-restore";
        btn.setAttribute("data-se-unhide-id", sid);
        btn.textContent = zh ? "显示" : "Show";
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          seFocusShowSection(sid);
          seFocusSync();
        });
        item.appendChild(btn);
        list.appendChild(item);
      })(hiddenIds[i]);
    }
    pop.appendChild(list);
  }

  try {
    var rect = anchorBtn.getBoundingClientRect();
    var popRect = pop.getBoundingClientRect();
    var popH = popRect.height || 140;
    var popW = popRect.width || 220;
    var top = Math.max(8, Math.min(window.innerHeight - popH - 8, rect.top - popH - 6));
    if (top < 8) top = Math.min(window.innerHeight - popH - 8, rect.bottom + 6);
    var left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    pop.style.top = Math.round(top) + "px";
    pop.style.left = Math.round(left) + "px";
  } catch (ePos) {}
}

function seFocusSyncTray(sideEl, isRail, hiddenIds, metaById) {
  if (typeof document === "undefined") return;
  if (!sideEl || !hiddenIds.length) {
    var stray = document.querySelectorAll("[" + SE_HIDDEN_TRAY_ATTR + "]");
    for (var i = 0; i < stray.length; i++) {
      if (stray[i].parentNode) stray[i].parentNode.removeChild(stray[i]);
    }
    seFocusPopoverOpen = false;
    seFocusRemovePopoverDom();
    return;
  }

  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var tray = sideEl.querySelector(":scope > [" + SE_HIDDEN_TRAY_ATTR + "]");
  if (!tray) {
    tray = document.createElement("div");
    setAttrOnce(tray, SE_HIDDEN_TRAY_ATTR, "1");
    tray.className = "se-hidden-tray";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "se-hidden-tray-btn";
    btn.setAttribute("data-se-hidden-toggle", "1");
    btn.appendChild(seMenuEyeSvg(false));
    var lbl = document.createElement("span");
    lbl.className = "se-hidden-tray-label";
    btn.appendChild(lbl);
    btn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      seFocusPopoverOpen = !seFocusPopoverOpen;
      seFocusEnsureOutsideListeners();
      seFocusSync();
    });
    tray.appendChild(btn);
  }

  var foot = sideEl.querySelector(":scope > .bt-foot");
  if (foot) {
    if (tray.parentElement !== sideEl || tray.nextElementSibling !== foot) {
      sideEl.insertBefore(tray, foot);
    }
  } else if (tray.parentElement !== sideEl) {
    sideEl.appendChild(tray);
  }

  var toggleBtn = tray.querySelector("[data-se-hidden-toggle]");
  var labelEl = tray.querySelector(".se-hidden-tray-label");
  var n = hiddenIds.length;
  var wantText = isRail
    ? (zh ? ("隐" + n) : ("+" + n))
    : (zh ? ("已隐藏 " + n + " 个分组") : (n + " hidden section" + (n > 1 ? "s" : "")));
  var wantTitle = zh ? ("点击显示或恢复已隐藏分组（" + n + "）") : ("Show hidden sections (" + n + ")");
  if (labelEl && labelEl.textContent !== wantText) labelEl.textContent = wantText;
  if (toggleBtn) {
    setAttrOnce(toggleBtn, "title", wantTitle);
    setAttrOnce(toggleBtn, "aria-label", wantTitle);
    setAttrOnce(toggleBtn, "aria-expanded", seFocusPopoverOpen ? "true" : "false");
  }

  if (seFocusPopoverOpen) {
    seFocusEnsureOutsideListeners();
    seFocusRenderPopover(toggleBtn, hiddenIds, metaById);
  } else {
    seFocusRemovePopoverDom();
  }
}

function seFocusCollectDomSections(sideEl) {
  var metaById = Object.create(null);
  if (!sideEl) return metaById;

  var wideSecs = sideEl.querySelectorAll(".bt-sec[data-sec-id]");
  for (var i = 0; i < wideSecs.length; i++) {
    var ws = wideSecs[i];
    var wSid = ws.getAttribute("data-sec-id") || "";
    if (!wSid) continue;
    var titleEl = ws.querySelector(".bt-sec-title");
    var wName = titleEl ? (titleEl.textContent || "").trim() : "";
    if (!metaById[wSid]) metaById[wSid] = { id: wSid, name: wName || wSid };
  }

  var railFolded = sideEl.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var j = 0; j < railFolded.length; j++) {
    var rs = railFolded[j];
    var rSid = rs.getAttribute("data-sec-id") || "";
    if (!rSid) continue;
    var rDiv = rs.querySelector(".bt-rail-sec-div");
    var rBtn = rs.querySelector(".bt-rail-folder");
    var rName = (rDiv && rDiv.getAttribute("title")) || (rBtn && rBtn.getAttribute("aria-label")) || "";
    if (!metaById[rSid]) metaById[rSid] = { id: rSid, name: rName.trim() || rSid };
  }

  var railExpanded = sideEl.querySelectorAll(".bt-rail-sec-div[data-sec-id]");
  for (var k = 0; k < railExpanded.length; k++) {
    var rd = railExpanded[k];
    var eSid = rd.getAttribute("data-sec-id") || "";
    if (!eSid) continue;
    var eName = rd.getAttribute("title") || "";
    if (!metaById[eSid]) metaById[eSid] = { id: eSid, name: eName.trim() || eSid };
  }

  return metaById;
}

function seFocusSync() {
  if (typeof document === "undefined") return;
  var hiddenIds = seFocusReadHiddenIds();
  var hiddenSet = Object.create(null);
  for (var i = 0; i < hiddenIds.length; i++) hiddenSet[hiddenIds[i]] = true;
  var suppressUnread = seFocusReadSuppressUnread();

  var sideEl = document.querySelector(".bt-leftcol > .bt-side") || document.querySelector(".bt-side");
  if (!sideEl) return;
  var isRail = !!(sideEl.classList && sideEl.classList.contains("bt-rail"));

  if (suppressUnread) setAttrOnce(sideEl, SE_FOCUS_QUIET_ATTR, "1");
  else if (sideEl.hasAttribute(SE_FOCUS_QUIET_ATTR)) sideEl.removeAttribute(SE_FOCUS_QUIET_ATTR);

  var stamped = [];
  var metaById = seFocusCollectDomSections(sideEl);

  var wideSecs = sideEl.querySelectorAll(".bt-sec[data-sec-id]");
  for (var w = 0; w < wideSecs.length; w++) {
    var wSec = wideSecs[w];
    var wId = wSec.getAttribute("data-sec-id") || "";
    seFocusMarkHidden(wSec, !!(wId && hiddenSet[wId]), stamped);
  }

  var railFolded = sideEl.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var rf = 0; rf < railFolded.length; rf++) {
    var rfSec = railFolded[rf];
    var rfId = rfSec.getAttribute("data-sec-id") || "";
    seFocusMarkHidden(rfSec, !!(rfId && hiddenSet[rfId]), stamped);
  }

  if (isRail) {
    var list = sideEl.querySelector(".bt-list");
    if (list && list.children) {
      var curSecId = "";
      var children = list.children;
      for (var c = 0; c < children.length; c++) {
        var ch = children[c];
        if (!ch || ch.nodeType !== 1) continue;
        if (ch.matches && ch.matches(".bt-rail-sec[data-sec-id]")) {
          curSecId = "";
          continue;
        }
        var headId = rankHeadSecId(ch);
        if (headId) {
          curSecId = headId;
          seFocusMarkHidden(ch, !!hiddenSet[curSecId], stamped);
          continue;
        }
        if ((ch.hasAttribute && ch.hasAttribute(SE_UNG_HEAD_ATTR)) ||
            (ch.classList && ch.classList.contains("bt-sec-ungrouped"))) {
          curSecId = "";
          seFocusMarkHidden(ch, false, stamped);
          continue;
        }
        seFocusMarkHidden(ch, !!(curSecId && hiddenSet[curSecId]), stamped);
      }
    }
  }

  var allMarked = document.querySelectorAll("[" + SE_SEC_HIDDEN_ATTR + "]");
  for (var am = 0; am < allMarked.length; am++) {
    if (stamped.indexOf(allMarked[am]) === -1) {
      allMarked[am].removeAttribute(SE_SEC_HIDDEN_ATTR);
    }
  }

  seFocusSyncTray(sideEl, isRail, hiddenIds, metaById);
}

function seFocusTeardown() {
  seFocusPopoverOpen = false;
  seFocusTeardownOutsideListeners();
  if (typeof document === "undefined") return;
  var trays = document.querySelectorAll("[" + SE_HIDDEN_TRAY_ATTR + "]");
  for (var i = 0; i < trays.length; i++) trays[i].remove();
  var pops = document.querySelectorAll("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  for (var j = 0; j < pops.length; j++) pops[j].remove();
  var hids = document.querySelectorAll("[" + SE_SEC_HIDDEN_ATTR + "]");
  for (var k = 0; k < hids.length; k++) hids[k].removeAttribute(SE_SEC_HIDDEN_ATTR);
  var quiets = document.querySelectorAll("[" + SE_FOCUS_QUIET_ATTR + "],[" + SE_PILL_QUIET_ATTR + "]");
  for (var q = 0; q < quiets.length; q++) {
    quiets[q].removeAttribute(SE_FOCUS_QUIET_ATTR);
    quiets[q].removeAttribute(SE_PILL_QUIET_ATTR);
  }
}

try {
  if (typeof window !== "undefined") {
    window[SE_FOCUS_API_KEY] = {
      readHiddenIds: seFocusReadHiddenIds,
      hideSection: seFocusHideSection,
      showSection: seFocusShowSection,
      showAllSections: seFocusShowAllSections,
      readSuppressUnread: seFocusReadSuppressUnread,
      writeSuppressUnread: seFocusWriteSuppressUnread,
      HIDDEN_KEY: SE_HIDDEN_SECS_KEY,
      SUPPRESS_KEY: SE_SUPPRESS_UNREAD_KEY,
    };
  }
} catch (eApi) {}
/* The host section.color field accepts only its named palette. Extended colors
 * therefore use the plugin's authenticated GET/PUT section-colors route, with
 * a versioned JSON document and compare-and-swap writes.
 *
 * localStorage is the first-frame cache and an offline fallback, not the
 * synchronization authority. Selecting an extended color updates the cache
 * immediately and then sends a set intent. Selecting a host color or None
 * clears the cache and sends a clear intent. A 409 refreshes rev and retries
 * the same intent once; a network failure keeps the local selection.
 *
 * At startup, server colors replace the cache. A local-only color that the
 * server has never known is migrated with a set intent. Persistent server-known
 * markers prevent a stale cache from resurrecting a color cleared elsewhere. */
var seColorHostInk = Object.create(null);
// Retain the last color across a transient host rebuild or missing pill.
var seColorRuleLast = Object.create(null);
/* A host color changing from one non-empty value to another is an explicit
 * selection, so clear the plugin color locally and remotely. Empty values are
 * ambiguous during initial render and node reconstruction and are not treated
 * as user actions. The first observation establishes only a baseline. */
function seColorReconcile(secId, hostInk) {
  if (!secId) return false;
  var ink = hostInk || "";
  var hasPrev = Object.prototype.hasOwnProperty.call(seColorHostInk, secId);
  var prev = hasPrev ? seColorHostInk[secId] : "";
  seColorHostInk[secId] = ink;
  if (!hasPrev) return false;
  if (!prev || !ink) return false;
  if (prev === ink) return false;
  if (!seColorRead()[secId]) return false;
  var just = seColorJustSet[secId] || 0;
  if (Date.now() - just < SE_COLOR_SET_GRACE_MS) return false;
  seColorClear(secId);
  seColorServerPush("clear", secId, "");
  return true;
}

/* Cache-first reads and single-intent serialized writes. Degraded operation
 * keeps local behavior intact and reports the missing synchronization once. */
var SE_COLOR_ROUTE = "/api/dsbot-sidebar-enhance/section-colors";
var SE_COLOR_HTTP_TIMEOUT_MS = 2500;
var SE_COLOR_RETRY_MS = 800;
var SE_COLOR_PUSHED_KEY = "dsh-sidebar-enhance:color-pushed";
// Latest successful server revision, used as the CAS base for the next PUT.
var seColorRev = 0;
function seColorPushedRead() {
  try {
    var raw = window.localStorage.getItem(SE_COLOR_PUSHED_KEY);
    var obj = raw ? JSON.parse(raw) : null;
    return (obj && typeof obj === "object") ? obj : {};
  } catch (e) { return {}; }
}
/* Mark every id observed on the server, including ids written by another
 * browser. This distinguishes local migration candidates from remote clears. */
var seColorPushedIds = seColorPushedRead();
function seColorPushedMark(secId) {
  if (!secId || seColorPushedIds[secId]) return;
  seColorPushedIds[secId] = 1;
  try { window.localStorage.setItem(SE_COLOR_PUSHED_KEY, JSON.stringify(seColorPushedIds)); } catch (e) {}
}
function seColorPushedMarkAll(colors) {
  var dirty = false;
  for (var id in colors) {
    if (!Object.prototype.hasOwnProperty.call(colors, id)) continue;
    if (seColorPushedIds[id]) continue;
    seColorPushedIds[id] = 1;
    dirty = true;
  }
  if (!dirty) return;
  try { window.localStorage.setItem(SE_COLOR_PUSHED_KEY, JSON.stringify(seColorPushedIds)); } catch (e) {}
}
// Serialize writes so concurrent PUTs cannot invalidate each other's revision.
var seColorPushChain = Promise.resolve();
function seColorMapEq(a, b) {
  var ka = Object.keys(a || {}), kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  for (var i = 0; i < ka.length; i++) {
    if (a[ka[i]] !== b[ka[i]]) return false;
  }
  return true;
}
/* Resolve every request as {status,data} or null; callers branch on status. */
function seColorFetchJson(method, body) {
  return new Promise(function (resolve) {
    try {
      if (typeof fetch !== "function") { resolve(null); return; }
      var ctrl = null;
      try { if (typeof AbortController === "function") ctrl = new AbortController(); } catch (e0) {}
      var opts = { method: method, credentials: "same-origin", headers: {} };
      if (body) {
        opts.headers["content-type"] = "application/json";
        // The host requires an explicit writer identity on every mutation.
        opts.headers["X-Dsbot-Sidebar-Enhance-Actor"] = "user";
        opts.body = JSON.stringify(body);
      }
      if (ctrl) opts.signal = ctrl.signal;
      var settled = false;
      var done = function (v) {
        if (settled) return;
        settled = true;
        try { clearTimeout(timer); } catch (e1) {}
        resolve(v);
      };
      var timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e2) {}
        done(null);
      }, SE_COLOR_HTTP_TIMEOUT_MS);
      fetch(SE_COLOR_ROUTE, opts).then(function (res) {
        var st = res && typeof res.status === "number" ? res.status : 0;
        var jsonP;
        try {
          jsonP = res.json();
        } catch (e3) { done(null); return; }
        Promise.resolve(jsonP).then(function (data) { done({ status: st, data: data }); },
          function () { done({ status: st, data: null }); });
      }, function () { done(null); });
    } catch (e4) { resolve(null); }
  });
}
/* Server entries win; retain recent writes and never-seen local entries for
 * in-flight synchronization and migration. Other missing server-known entries
 * represent a remote clear and are removed. */
function seColorServerAdopt(colors) {
  var cur = seColorRead();
  var next = {};
  var now = Date.now();
  var k, k2;
  for (k in colors) {
    if (!Object.prototype.hasOwnProperty.call(colors, k)) continue;
    var v = colors[k];
    if (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v)) continue;
    next[k] = v.toLowerCase();
  }
  for (k2 in cur) {
    if (!Object.prototype.hasOwnProperty.call(cur, k2)) continue;
    if (next[k2]) continue;
    if (now - (seColorJustSet[k2] || 0) < SE_COLOR_SET_GRACE_MS) { next[k2] = cur[k2]; continue; }
    if (!seColorPushedIds[k2]) { next[k2] = cur[k2]; continue; }
  }
  if (seColorMapEq(cur, next)) return false;
  seColorWrite(next);
  return true;
}
/* Upload only never-seen local entries; successful writes mark them as known. */
function seColorMigrateLocal(serverColors) {
  var cur = seColorRead();
  for (var id in cur) {
    if (!Object.prototype.hasOwnProperty.call(cur, id)) continue;
    if (serverColors[id]) continue;
    if (seColorPushedIds[id]) continue;
    seColorServerPush("set", id, cur[id]);
  }
}
var seColorDegradedWarned = false;
function seColorDegradedWarn(reason) {
  if (seColorDegradedWarned) return;
  seColorDegradedWarned = true;
  try { console.warn("[dsbot-sidebar-enhance] section-colors GET 降级本地缓存：" + reason); } catch (e) {}
}
function seColorServerLoad() {
  return seColorFetchJson("GET").then(function (r) {
    if (!r || r.status !== 200 || !r.data || r.data.ok !== true) {
      seColorDegradedWarn(
        r ? "HTTP " + r.status : (r === null ? "网络失败/超时/无 fetch" : "响应体非法"));
      return false;
    }
    if (typeof r.data.rev === "number" && r.data.rev >= 0) seColorRev = r.data.rev;
    var colors = (r.data.colors && typeof r.data.colors === "object") ? r.data.colors : {};
    seColorPushedMarkAll(colors);
    if (seColorServerAdopt(colors)) seMenuKickPass();
    seColorMigrateLocal(colors);
    return true;
  });
}
/* One PUT, one CAS replay after a 409, and one delayed network retry. */
function seColorPut(op, secId, hex, rev) {
  var body = { op: op, id: secId, rev: rev };
  if (op === "set") body.hex = seColorNorm(hex);
  return seColorFetchJson("PUT", body);
}
function seColorPushOnce(op, secId, hex) {
  return seColorPut(op, secId, hex, seColorRev).then(function (r) {
    if (r && r.status === 200 && r.data && r.data.ok === true) {
      if (typeof r.data.rev === "number") seColorRev = r.data.rev;
      seColorPushedMark(secId);
      return true;
    }
    if (r && r.status === 409) {
      return seColorFetchJson("GET").then(function (g) {
        if (!g || g.status !== 200 || !g.data || g.data.ok !== true) return false;
        if (typeof g.data.rev === "number") seColorRev = g.data.rev;
        return seColorPut(op, secId, hex, seColorRev).then(function (r2) {
          if (r2 && r2.status === 200 && r2.data && r2.data.ok === true) {
            if (typeof r2.data.rev === "number") seColorRev = r2.data.rev;
            seColorPushedMark(secId);
            return true;
          }
          return false;
        });
      });
    }
    return false;
  }, function () { return null; }).then(function (ok) {
    if (ok !== null) return ok;
    return new Promise(function (resolve) {
      setTimeout(function () {
        seColorPut(op, secId, hex, seColorRev).then(function (r3) {
          if (r3 && r3.status === 200 && r3.data && r3.data.ok === true) {
            if (typeof r3.data.rev === "number") seColorRev = r3.data.rev;
            seColorPushedMark(secId);
            resolve(true);
            return;
          }
          resolve(false);
        });
      }, SE_COLOR_RETRY_MS);
    });
  });
}
/* All mutation paths share this queue; failure never discards the local cache. */
function seColorServerPush(op, secId, hex) {
  if (!secId) return;
  var run = function () { return seColorPushOnce(op, secId, hex); };
  var p = seColorPushChain.then(run, run);
  seColorPushChain = p.then(function () {}, function () {});
}
/* Load after module evaluation, letting the loader finish registration first. */
try {
  if (typeof setTimeout === "function") setTimeout(function () { seColorServerLoad(); }, 0);
} catch (e6) {}

/* Prepopulate persisted color rules before the first observer pass. The store
 * is independent of host mount order, so a partially initialized DOM cannot
 * erase these rules. Skip injection entirely when no colors are cached. */
function seWarmColorRules() {
  try {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    var css = seColorRuleCss();
    if (!css) return;
    var attach = function () {
      try {
        // document.head may not exist yet during early module evaluation.
        var root = document.head || document.documentElement;
        if (!root) return false;
        var tag = document.querySelector('style[data-se-color-rules="' + STYLE_MARK + '"]');
        if (!tag) {
          tag = document.createElement("style");
          tag.id = "se-section-color-rules";
          tag.setAttribute("data-se-color-rules", STYLE_MARK);
          root.appendChild(tag);
        }
        tag.__seColorRulesOwner = FIBRE;
        if (tag.textContent !== css) tag.textContent = css;
        return true;
      } catch (e) { return false; }
    };
    if (attach()) return;
    if (typeof MutationObserver === "function") {
      var obs = new MutationObserver(function () {
        if (attach()) {
          try { obs.disconnect(); } catch (e) {}
        }
      });
      obs.observe(document, { childList: true, subtree: true });
    }
  } catch (e) {}
}
seWarmColorRules();
/* ---- Server-backed settings synchronization (8 keys) --------------------
 * The eight user settings and extracted/hidden lists live on the plugin's
 * server route (data/dsbot-sidebar-enhance/settings.json) so they survive
 * browser profiles, ports and machines; localStorage keeps only the first-
 * frame cache that prevents flash-of-default on reload. Reads never wait on
 * the network; writes update the cache immediately and push through one
 * serialized CAS queue, mirroring the section-colors sync.
 *
 *   GET  /api/dsbot-sidebar-enhance/settings  → {ok, rev, settings}
 *   PUT  /api/dsbot-sidebar-enhance/settings  → {rev, settings} merge patch;
 *       stale rev returns 409 and the patch replays on the fresh base.
 *
 * Server values win on load; local-only keys (a browser that changed settings
 * while the server was down) migrate upward once. The legacy boolean keys
 * stored "1"/"0" strings; the server schema wants real booleans and clamped
 * integers, so migration normalizes before pushing.
 */
var SE_SETTINGS_ROUTE = "/api/dsbot-sidebar-enhance/settings";
var SE_SETTINGS_ACTOR_HEADER = "X-Dsbot-Sidebar-Enhance-Actor";
var SE_SETTINGS_HTTP_TIMEOUT_MS = 2500;
var SE_SETTINGS_RETRY_MS = 800;

/* Key aliases as the eight accessors know them locally, mapped to the server
 * schema names. Local keys stay unchanged (existing caches keep working). */
var SE_SETTINGS_KEYS = {
  "dsh-sidebar-enhance:focus-float-enabled": "focus-float-enabled",
  "dsh-sidebar-enhance:focus-float-rooms": "focus-float-rooms",
  "dsh-sidebar-enhance:focus-float-y": "focus-float-y",
  "dsh-sidebar-enhance:focus-float-height": "focus-float-height",
  "dsh-sidebar-enhance:hidden-sections": "hidden-sections",
  "dsh-sidebar-enhance:suppress-collapsed-unread": "suppress-collapsed-unread",
  "dsh-sidebar-enhance:menu-sec-cap": "menu-sec-cap",
  "dsh-sidebar-rank:enabled": "rank-enabled"
};

/* Parse a stored local value into its server-schema form, or null when the
 * cache holds nothing usable (missing key / unparsable). */
function seSettingParseLocal(key) {
  var raw = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch (e) { return null; }
  if (raw === null || raw === "") return null;
  var serverKey = SE_SETTINGS_KEYS[key];
  if (serverKey === "focus-float-enabled" || serverKey === "suppress-collapsed-unread" ||
      serverKey === "rank-enabled") {
    return raw !== "0";
  }
  if (serverKey === "focus-float-y" || serverKey === "focus-float-height" ||
      serverKey === "menu-sec-cap") {
    var n = Math.round(Number(raw));
    return isFinite(n) ? n : null;
  }
  try {
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : null;
  } catch (e2) { return null; }
}

/* Write the first-frame cache in the local format each accessor reads. */
function seSettingWriteLocal(key, value) {
  var serverKey = SE_SETTINGS_KEYS[key];
  var raw;
  if (serverKey === "focus-float-enabled" || serverKey === "suppress-collapsed-unread" ||
      serverKey === "rank-enabled") {
    raw = value ? "1" : "0";
  } else if (serverKey === "focus-float-y" || serverKey === "focus-float-height" ||
      serverKey === "menu-sec-cap") {
    raw = String(Math.round(value));
  } else {
    raw = JSON.stringify(Array.isArray(value) ? value : []);
  }
  try {
    window.localStorage.setItem(key, raw);
  } catch (e) {}
}

/* Latest successful server revision; the CAS base for the next PUT. */
var seSettingRev = 0;

/* Serialize writes so concurrent PUTs cannot invalidate each other's revision. */
var seSettingPushChain = Promise.resolve();

function seSettingFetchJson(method, body) {
  return new Promise(function (resolve) {
    try {
      if (typeof fetch !== "function") { resolve(null); return; }
      var ctrl = null;
      try { if (typeof AbortController === "function") ctrl = new AbortController(); } catch (e0) {}
      var opts = { method: method, credentials: "same-origin", headers: {} };
      if (body) {
        opts.headers["content-type"] = "application/json";
        // The host requires an explicit writer identity on every mutation.
        opts.headers[SE_SETTINGS_ACTOR_HEADER] = "user";
        opts.body = JSON.stringify(body);
      }
      if (ctrl) opts.signal = ctrl.signal;
      var settled = false;
      var done = function (v) {
        if (settled) return;
        settled = true;
        try { clearTimeout(timer); } catch (e1) {}
        resolve(v);
      };
      var timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e2) {}
        done(null);
      }, SE_SETTINGS_HTTP_TIMEOUT_MS);
      fetch(SE_SETTINGS_ROUTE, opts).then(function (res) {
        var st = res && typeof res.status === "number" ? res.status : 0;
        var jsonP;
        try { jsonP = res.json(); } catch (e3) { done(null); return; }
        Promise.resolve(jsonP).then(function (data) { done({ status: st, data: data }); },
          function () { done({ status: st, data: null }); });
      }, function () { done(null); });
    } catch (e4) { resolve(null); }
  });
}

function seSettingObjEq(a, b) {
  /* Primitives must compare directly: Object.keys() on a boolean/number
   * yields an empty array, which would call `true` equal to `null`. */
  var ta = typeof a, tb = typeof b;
  if (ta !== "object" || tb !== "object") return JSON.stringify(a) === JSON.stringify(b);
  var ka = Object.keys(a || {}), kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  for (var i = 0; i < ka.length; i++) {
    if (JSON.stringify(a[ka[i]]) !== JSON.stringify(b[ka[i]])) return false;
  }
  return true;
}

/* Server values win; adopt them into the first-frame caches. Returns true
 * when any cache changed (callers may need a re-render). */
function seSettingServerAdopt(settings) {
  var changed = false;
  for (var key in SE_SETTINGS_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(settings, SE_SETTINGS_KEYS[key])) continue;
    var serverValue = settings[SE_SETTINGS_KEYS[key]];
    var localValue = seSettingParseLocal(key);
    if (seSettingObjEq(serverValue, localValue) === false) {
      seSettingWriteLocal(key, serverValue);
      changed = true;
    }
  }
  return changed;
}

/* Upload local-only keys once (server never saw them); successful writes are
 * the migration itself, failures keep the cache and retry with the next push. */
function seSettingMigrateLocal(serverSettings) {
  for (var key in SE_SETTINGS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(serverSettings, SE_SETTINGS_KEYS[key])) continue;
    var localValue = seSettingParseLocal(key);
    if (localValue === null) continue;
    seSettingServerPush(key, localValue);
  }
}

var seSettingDegradedWarned = false;
function seSettingDegradedWarn(reason) {
  if (seSettingDegradedWarned) return;
  seSettingDegradedWarned = true;
  try { console.warn("[dsbot-sidebar-enhance] settings GET 降级本地缓存：" + reason); } catch (e) {}
}

function seSettingServerLoad() {
  return seSettingFetchJson("GET").then(function (r) {
    if (!r || r.status !== 200 || !r.data || r.data.ok !== true) {
      seSettingDegradedWarn(
        r ? "HTTP " + r.status : (r === null ? "网络失败/超时/无 fetch" : "响应体非法"));
      return false;
    }
    if (typeof r.data.rev === "number" && r.data.rev >= 0) seSettingRev = r.data.rev;
    var settings = (r.data.settings && typeof r.data.settings === "object") ? r.data.settings : {};
    if (seSettingServerAdopt(settings)) seSettingReReadAll();
    seSettingMigrateLocal(settings);
    return true;
  });
}

/* One PUT patch, one CAS replay after a 409, and one delayed network retry. */
function seSettingPutOnce(patch) {
  return seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r) {
    if (r && r.status === 200 && r.data && r.data.ok === true) {
      if (typeof r.data.rev === "number") seSettingRev = r.data.rev;
      return true;
    }
    if (r && r.status === 409) {
      return seSettingFetchJson("GET").then(function (g) {
        if (!g || g.status !== 200 || !g.data || g.data.ok !== true) return false;
        if (typeof g.data.rev === "number") seSettingRev = g.data.rev;
        return seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r2) {
          if (r2 && r2.status === 200 && r2.data && r2.data.ok === true) {
            if (typeof r2.data.rev === "number") seSettingRev = r2.data.rev;
            return true;
          }
          return false;
        });
      });
    }
    return false;
  }, function () { return null; }).then(function (ok) {
    if (ok !== null) return ok;
    return new Promise(function (resolve) {
      setTimeout(function () {
        seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r3) {
          if (r3 && r3.status === 200 && r3.data && r3.data.ok === true) {
            if (typeof r3.data.rev === "number") seSettingRev = r3.data.rev;
            resolve(true);
            return;
          }
          resolve(false);
        });
      }, SE_SETTINGS_RETRY_MS);
    });
  });
}

/* All mutation paths share this queue; failure never discards the local cache. */
function seSettingServerPush(serverKey, value) {
  if (!serverKey) return;
  var patch = {};
  patch[serverKey] = value;
  var run = function () { return seSettingPutOnce(patch); };
  var p = seSettingPushChain.then(run, run);
  seSettingPushChain = p.then(function () {}, function () {});
}

/* Public write bridge: called at the tail of every settings write accessor.
 * key = local localStorage key; value = already-clamped server-schema value. */
function seSettingPush(key, value) {
  var serverKey = SE_SETTINGS_KEYS[key];
  if (!serverKey) return;
  seSettingServerPush(serverKey, value);
}

/* Every reader keeps an in-module raw-string cache; after the server adopts
 * new values those caches must drop so the next read sees the fresh data. */
function seSettingReReadAll() {
  try { seFfCachedRoomsRaw = null; } catch (e0) {}
  try { seFocusCachedIdsRaw = null; } catch (e1) {}
  try { seFfApplyHeight(seFfEl); } catch (e2) {}
  try { seFfLayout(); } catch (e2b) {}
  try { if (typeof syncFocusFloat === "function") syncFocusFloat(); } catch (e3) {}
  try { if (typeof seFocusNotifyChange === "function") seFocusNotifyChange(); } catch (e4) {}
  try { if (typeof seMenuKickPass === "function") seMenuKickPass(); } catch (e5) {}
  try { if (typeof rankSchedule === "function") rankSchedule(); } catch (e6) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { synced: true } }));
    }
  } catch (e7) {}
}

/* Load after module evaluation, letting the loader finish registration first. */
try {
  if (typeof setTimeout === "function") setTimeout(function () { seSettingServerLoad(); }, 0);
} catch (e7) {}
/* Add section-wide hide/show actions through the host's setFlags API. Resolve
 * membership and actions from the menu's React fiber rather than duplicating
 * roster state. Missing roster/actions disables injection instead of guessing.
 * Each menu reconciliation reflects current pinned/hidden membership. */

/* Walk a bounded number of fibers for roster, actions, and section identity.
 * Wide kebab menus may expose only the host menu descriptor, not section props. */
function seMenuSecTruth(menu) {
  try {
    var f = seMenuFiberOf(menu);
    var depth = 0;
    var out = { roster: null, actions: null, sectionId: null, kind: null, id: null };
    while (f && depth < 40) {
      depth++;
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!out.roster && p.roster && (p.roster.bots || p.roster.rooms || p.roster.agents)) out.roster = p.roster;
          if (!out.actions && p.actions && typeof p.actions.setFlags === "function") out.actions = p.actions;
          if (!out.sectionId && p.section && p.section.id) out.sectionId = p.section.id;
          if (!out.kind && p.menu && p.menu.kind && p.menu.id) {
            out.kind = p.menu.kind;
            out.id = p.menu.id;
          }
        }
      } catch (e1) {}
      if (out.roster && out.actions && (out.sectionId || out.kind)) break;
      try { f = f.return; } catch (e2) { break; }
    }
    if (!out.sectionId && out.kind === "section") out.sectionId = out.id;
    return out;
  } catch (e) { return { roster: null, actions: null, sectionId: null, kind: null, id: null }; }
}
function seMenuSecMembers(roster, secId) {
  var out = [];
  try {
    if (!roster || !secId) return out;
    var lists = [roster.bots, roster.rooms, roster.agents];
    for (var li = 0; li < lists.length; li++) {
      var arr = lists[li];
      if (!arr || !arr.length) continue;
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || it.sectionId !== secId) continue;
        if (it.id === roster.mainBotId) continue;
        out.push(it);
      }
    }
  } catch (e) {}
  return out;
}
/* Native-sized eye icons for the two visibility actions. */
function seMenuEyeSvg(hidden) {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var eye = document.createElementNS(NS, "path");
  eye.setAttribute("d", "M8 4c3 0 5.5 2.2 6.5 4-1 1.8-3.5 4-6.5 4S2.5 9.8 1.5 8C2.5 6.2 5 4 8 4z");
  eye.setAttribute("stroke", "currentColor");
  eye.setAttribute("stroke-width", "1.2");
  svg.appendChild(eye);
  var pupil = document.createElementNS(NS, "circle");
  pupil.setAttribute("cx", "8");
  pupil.setAttribute("cy", "8");
  pupil.setAttribute("r", "1.8");
  pupil.setAttribute("fill", "currentColor");
  svg.appendChild(pupil);
  if (hidden) {
    var slash = document.createElementNS(NS, "path");
    slash.setAttribute("d", "M2.5 13.5l11-11");
    slash.setAttribute("stroke", "currentColor");
    slash.setAttribute("stroke-width", "1.4");
    slash.setAttribute("stroke-linecap", "round");
    svg.appendChild(slash);
  }
  return svg;
}
/* Reconcile immediately and again after the host's asynchronous flags update. */
function seMenuKickPass() {
  try { syncGroupWaves(); } catch (e1) {}
  try {
    if (typeof requestUnreadPass === "function") requestUnreadPass(0);
  } catch (e2) {}
}

/* Close through host behavior, never by removing a React portal ourselves.
 * Removing its DOM would leave host state open and can break later unmounting.
 * Prefer closeMenu; otherwise dispatch outside gestures on the host veil/body,
 * plus Escape, with bounded follow-up for asynchronous state updates. */
function seMenuDismiss(menu, actions) {
  try {
    if (actions && typeof actions.closeMenu === "function") { actions.closeMenu(); return; }
  } catch (e1) {}
  var vw = (window.innerWidth || 390), vh = (window.innerHeight || 900);
  var px = 2, py = 2;
  try {
    var r = menu && menu.getBoundingClientRect ? menu.getBoundingClientRect() : null;
    if (r && r.height) {
      py = r.top - 6;
      if (py < 2) py = Math.min(vh - 2, r.bottom + 6);
      if (py < 2) py = 2;
      px = Math.max(2, Math.min(vw - 2, r.left + r.width / 2));
    }
  } catch (e2) {}
  var base = {
    bubbles: true, cancelable: true, composed: true, view: window,
    clientX: px, clientY: py, button: 0
  };
  var fire = function (target, type, withPointer) {
    try {
      var Ctor = withPointer && typeof window.PointerEvent === "function"
        ? window.PointerEvent : window.MouseEvent;
      if (typeof Ctor !== "function") return;
      var init = base;
      if (Ctor === window.PointerEvent) {
        init = Object.assign({}, base, { pointerType: "mouse", isPrimary: true, pointerId: 1 });
      }
      var ev = new Ctor(type, init);
      // Deliberate host dismissal must bypass our long-press release guard.
      try { ev.__seMenuReplay = true; } catch (e7) {}
      target.dispatchEvent(ev);
    } catch (e3) {}
  };
  var outside = null;
  try { outside = document.querySelector(".bt-veil, [class*=bt-veil]"); } catch (e4) {}
  var sink = (outside && outside !== menu) ? outside : (document.body || document);
  fire(sink, "pointerdown", true);
  fire(sink, "mousedown", false);
  fire(sink, "click", false);
  try {
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", code: "Escape", keyCode: 27, which: 27,
      bubbles: true, cancelable: true
    }));
  } catch (e5) {}
  var reap = function (left) {
    try {
      if (!menu || !menu.isConnected) return;
      if (left > 0) {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(function () { reap(left - 1); });
        } else {
          setTimeout(function () { reap(left - 1); }, 32);
        }
        return;
      }
      fire(sink, "pointerdown", true);
      fire(sink, "mousedown", false);
      fire(sink, "click", false);
    } catch (e5) {}
  };
  reap(2);
}
/* Extend the host section palette with six plugin-owned colors. Selecting one
 * writes the local cache and PUTs /section-colors; selecting a native color or
 * None clears the plugin key and sends {op:"clear"}. The server file is the
 * source of truth across devices; localStorage is only an origin-local cache.
 * Never write hex into host section.color, which accepts named colors only.
 * Return 1 when menu geometry changed, otherwise 2. */
function seMenuPaintColors(menu, secId, truth) {
  try {
    var box = menu.querySelector(".bt-menu-colors");
    if (!box || !secId) return 2;
    var map = seColorReadSnap();
    var cur = map[secId] || "";
    /* Store the current section on the reusable host menu so click handlers do
     * not retain the section captured when the menu first opened. */
    if (box.getAttribute("data-se-sec") !== secId) box.setAttribute("data-se-sec", secId);
    var hostDots = [];
    var dots = box.querySelectorAll(".bt-menu-color-dot");
    var i, d;
    for (i = 0; i < dots.length; i++) {
      d = dots[i];
      if (!d.hasAttribute("data-se-hex")) hostDots.push(d);
    }
    /* The host can mark None selected from its independent color state. Clear
     * every native pressed state whenever a plugin color exists; do not rely on
     * native dot ordering to identify None. */
    if (hostDots.length && cur) {
      for (i = 0; i < hostDots.length; i++) {
        if (hostDots[i].getAttribute("aria-pressed") !== "false") {
          hostDots[i].setAttribute("aria-pressed", "false");
        }
      }
    }
    var changed = false;
    /* Native colors and None clear the plugin color and synchronize the server.
     * Bind once per reusable container and read its current section attribute. */
    if (!box.__seColorHostBound) {
      box.__seColorHostBound = true;
      box.addEventListener("click", function (e) {
        try {
          var t = e.target;
          var dot = t && t.closest ? t.closest(".bt-menu-color-dot") : null;
          if (!dot || dot.hasAttribute("data-se-hex")) return;
          var id = box.getAttribute("data-se-sec") || "";
          /* Repaint immediately: choosing None when the host color is already
           * null may produce no host mutation for the observer to schedule. */
          if (id && seColorClear(id)) {
            seColorServerPush("clear", id, "");
            seMenuKickPass();
            try {
              if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(function () { seMenuKickPass(); });
              }
            } catch (e2) {}
          }
        } catch (e1) {}
      }, true);
    }
    for (i = 0; i < SE_EXTRA_COLORS.length; i++) {
      var hex = SE_EXTRA_COLORS[i];
      var mine = box.querySelector('[data-se-hex="' + hex + '"]');
      if (!mine) {
        mine = document.createElement("button");
        mine.type = "button";
        mine.className = "bt-menu-color-dot";
        mine.setAttribute("data-se-hex", hex);
        mine.setAttribute("title", hex);
        mine.setAttribute("aria-label", hex);
        mine.setAttribute("style", "background-color:" + hex);
        (function (dot, dotHex) {
          dot.addEventListener("click", function (e) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
            var id = box.getAttribute("data-se-sec") || "";
            if (!id) return;
            /* Use the cache for immediate painting and PUT the same lowercase
             * value to the host route for cross-device persistence. */
            seColorSet(id, dotHex);
            seColorServerPush("set", id, dotHex);
            var tr = seMenuSecTruth(menu);
            var acts = (tr && tr.actions) || truth.actions;
            seMenuDismiss(menu, acts);
            seMenuKickPass();
            try {
              if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(function () { seMenuKickPass(); });
              }
            } catch (e2) {}
          });
        })(mine, hex);
        box.appendChild(mine);
        changed = true;
      }
      /* Compare normalized values because persisted colors are lowercase while
       * SE_EXTRA_COLORS uses uppercase. */
      var wantPressed = (seColorNorm(cur) === seColorNorm(hex)) ? "true" : "false";
      if (mine.getAttribute("aria-pressed") !== wantPressed) {
        mine.setAttribute("aria-pressed", wantPressed);
        changed = true;
      }
    }
    if (!box.hasAttribute("data-se-colors12")) { box.setAttribute("data-se-colors12", ""); changed = true; }
    return changed ? 1 : 2;
  } catch (e) { return 2; }
}

/* Add section visibility items and the extended palette to a host menu.
 * Return 1 after geometry changes, 2 for an up-to-date or non-section menu,
 * 3 for an ineligible target, and 0 while roster/actions truth is unavailable.
 * Items precede the first separator, with hide before show. Reconcile rendered
 * items against current canHide/canShow truth because host menus are reused. */
function seMenuAppendSecItems(menu, secId) {
  try {
    if (!menu || !menu.isConnected) return 3;
    var truth = seMenuSecTruth(menu);
    if (!truth.roster || !truth.actions) return 0;
    /* Host menu kind distinguishes sections from conversation and room rows,
     * including expanded-sidebar kebab menus without section props. */
    if (truth.kind && truth.kind !== "section") return 3;
    /* Fall back to the fiber section id for the persistent menu mount hook. */
    var sid = secId || truth.sectionId;
    if (!sid) return 3;
    /* Do not inject into a menu whose fiber identifies a different section. */
    if (truth.sectionId && truth.sectionId !== sid) return 3;
    /* Paint the palette before reconciling visibility items in the same menu. */
    var paintR = seMenuPaintColors(menu, sid, truth);
    var members = seMenuSecMembers(truth.roster, sid);
    var canHide = false, canShow = false;
    for (var i = 0; i < members.length; i++) {
      if (!members[i].pinned && !members[i].hidden) canHide = true;
      if (members[i].hidden) canShow = true;
    }
    var hiddenSet = typeof seFocusReadHiddenSet === "function" ? seFocusReadHiddenSet() : {};
    var canHideSec = !hiddenSet[sid];
    var canShowSec = !!hiddenSet[sid];
    var mine = menu.querySelectorAll("[data-se-sec-item]");
    var haveHide = !!menu.querySelector('[data-se-sec-item="hide-unpinned"]');
    var haveShow = !!menu.querySelector('[data-se-sec-item="show-unpinned"]');
    var haveHideSec = !!menu.querySelector('[data-se-sec-item="hide-section"]');
    var haveShowSec = !!menu.querySelector('[data-se-sec-item="show-section"]');
    var wanted = (canHide ? 1 : 0) + (canShow ? 1 : 0) + (canHideSec ? 1 : 0) + (canShowSec ? 1 : 0);
    /* Palette changes can alter menu height even when visibility items remain
     * unchanged, so preserve the reclamp return value. */
    if (mine.length === wanted &&
        haveHide === canHide &&
        haveShow === canShow &&
        haveHideSec === canHideSec &&
        haveShowSec === canShowSec) {
      return paintR === 1 ? 1 : 2;
    }
    for (var mi = 0; mi < mine.length; mi++) { try { mine[mi].remove(); } catch (e0) {} }
    /* No actionable members: finish after removing stale plugin items. */
    if (!wanted) return paintR === 1 ? 1 : 2;
    var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
    var actions = truth.actions;
    var mkItem = function (kind, hidden, label) {
      var item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.className = "bt-menu-item";
      item.setAttribute("data-se-sec-item", kind);
      item.appendChild(seMenuEyeSvg(hidden));
      var span = document.createElement("span");
      span.className = "bt-menu-label";
      span.textContent = label;
      item.appendChild(span);
      /* Keep item gestures out of outside-close, spring, and fold handlers. */
      item.addEventListener("pointerdown", function (e) { try { e.stopPropagation(); } catch (e1) {} });
      item.addEventListener("click", function (e) {
        try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
        seMenuDismiss(menu, actions);
        if (kind === "hide-section") {
          seFocusHideSection(sid);
          return;
        }
        if (kind === "show-section") {
          seFocusShowSection(sid);
          return;
        }
      /* Update members sequentially so one failure does not stop later writes,
       * then reconcile after the host has applied and rendered the new flags. */
        (async function () {
          for (var k = 0; k < members.length; k++) {
            var m = members[k];
            /* Hide only unpinned, visible members; show only hidden members. */
            if (kind === "hide-unpinned" && (m.pinned || m.hidden)) continue;
            if (kind === "show-unpinned" && !m.hidden) continue;
            try { await actions.setFlags(m.id, { hidden: hidden }); } catch (e4) {}
          }
          seMenuKickPass();
          /* Run one additional reconciliation after the host's render frame. */
          try {
            if (typeof requestAnimationFrame === "function") {
              requestAnimationFrame(function () { seMenuKickPass(); });
            }
          } catch (e6) {}
        })();
      });
      return item;
    };
    var frag = document.createDocumentFragment();
    if (canHide) frag.appendChild(mkItem("hide-unpinned", true, zh ? "隐藏未置顶" : "Hide unpinned"));
    if (canShow) frag.appendChild(mkItem("show-unpinned", false, zh ? "显示未置顶" : "Show unpinned"));
    if (canHideSec) frag.appendChild(mkItem("hide-section", true, zh ? "隐藏整组" : "Hide section"));
    if (canShowSec) frag.appendChild(mkItem("show-section", false, zh ? "显示整组" : "Show section"));
    var sep = menu.querySelector(".bt-menu-sep");
    if (sep && sep.parentNode === menu) menu.insertBefore(frag, sep);
    else menu.appendChild(frag);
    return 1;
  } catch (e) { return 0; }
}

function unreadNode(n) {
  if (!n || n.nodeType !== 1) return false;
  if (n.classList && (n.classList.contains("bt-dot") || n.classList.contains("bt-unread"))) return true;
  return !!(n.querySelector && n.querySelector(".bt-dot, .bt-unread"));
}

function askBadgeNode(n) {
  if (!n || n.nodeType !== 1) return false;
  if (n.classList && n.classList.contains("bt-badge-alert")) return true;
  return !!(n.querySelector && n.querySelector(".bt-badge-alert"));
}

/* Renamed in words only: the same instant pass now also serves ask-user.
 * Both label transitions and a native .bt-badge-alert appearing/disappearing
 * must bypass the 250ms throttle, otherwise the active conversation's ask
 * state can vanish inside one throttled window just like a short unread dot. */
function mutationTouchesUnread(records) {
  for (const m of records) {
    if (m.type === "attributes" && m.attributeName === "aria-label") {
      /* Only transitions of the persistent labels are immediate signals;
       * working/streaming aria churn stays on the 250ms throttle. */
      const hadUnread = UNREAD_LABEL_RE.test(m.oldValue || "");
      const hasUnread = hasUnreadLabel(m.target);
      if (hadUnread !== hasUnread) return true;
      const cur = ASK_LABEL_RE.exec(
        (m.target && typeof m.target.getAttribute === "function" && m.target.getAttribute("aria-label")) || ""
      );
      const prev = ASK_LABEL_RE.exec(m.oldValue || "");
      if ((prev && prev[2]) !== (cur && cur[2])) return true;
    }
    if (m.type === "attributes" && m.attributeName === "class") {
      const had = (m.oldValue || "").indexOf("bt-badge-alert") !== -1;
      const has = !!(m.target && m.target.classList && m.target.classList.contains("bt-badge-alert"));
      if (had !== has) return true;
    }
    if (m.type === "childList") {
      for (const n of m.addedNodes) if (unreadNode(n) || askBadgeNode(n)) return true;
      for (const n of m.removedNodes) if (unreadNode(n) || askBadgeNode(n)) return true;
    }
  }
  return false;
}

/**
 * Attach pills to rail rows, or remove them. ds-bot's own DOM is never
 * rewritten: a pill is an added child of the overlay, keyed to its row.
 */
function syncPills() {
  let overlay;
  try {
    overlay = ensureOverlay();
  } catch {
    return;
  }
  if (!overlay) return;
  let rows;
  try {
    rows = [...document.querySelectorAll(ROW_SELECTOR)].filter((r) => !seFocusRowIsHidden(r) && !r.hasAttribute(SE_FF_EXTRACTED_ATTR));
  } catch {
    return;
  }
  const live = new Set(rows);
  /* Reuse the pass snapshot shared with aggregate badges outside the window. */
  const unreadMarks = readUnreadMarksSnap();
  let nextHoldDelay = Infinity;
  for (const [row, pill] of rowToPill) {
    if (!live.has(row)) {
      pill.remove();
      rowToPill.delete(row);
      row.removeAttribute(ROW_ATTR);
      row.removeAttribute(ASK_PLACED_ATTR);
      unreadHoldUntil.delete(row);
      unreadPersistentState.delete(row);
    }
  }
  // Drop pills a previous (HMR) fibre left in the shared overlay.
  const tracked = new Set(rowToPill.values());
  for (const pill of overlay.querySelectorAll("[" + PILL_ATTR + "]")) {
    if (!tracked.has(pill)) pill.remove();
  }
  for (const row of rows) {
    const title = row.getAttribute("title") || "";
    let pill = rowToPill.get(row);
    if (!pill) {
      pill = buildPill(row);
      overlay.appendChild(pill);
      rowToPill.set(row, pill);
    } else if (pill.parentElement !== overlay) {
      overlay.appendChild(pill);
    }
    const nameEl = pill.querySelector(".bt-pill-name");
    if (nameEl && nameEl.textContent !== title) nameEl.textContent = title;

    /* The overlay pill covers native pin and unread indicators, so mirror their
     * state without removing the host DOM:
     *   pin            -> status group pin glyph
     *   unread         -> status group unread badge
     *   ask / approval -> status group state badge
     *   working        -> bottom ECG marquee
     * Row attributes let CSS hide only indicators that have replacements. */
    const nativePin = row.querySelector(".bt-pin");
    const nativeDot = row.querySelector(".bt-dot");
    const hasPin = !!nativePin;
    /* .bt-dot-wait is waiting-for-you, not unread. It must not refresh the
     * unread latch or tint the unread badge; rankCore applies the same split. */
    const working = isWorkingRow(row);

    /* Unread no longer depends on the transient .bt-dot alone: ds-bot only
     * draws it on inactive rows (!active gate) and can remove it within one
     * 250ms pass. The persistent store mark and the aria label keep the badge
     * stable, while a real dot refreshes a short hold latch so a 100ms pulse
     * is still rendered for >=UNREAD_HOLD_MS after the dot disappears. A
     * persistent source going away clears the latch immediately: the badge
     * must follow the read state, not linger for a full hold interval. */
    const quietRow = seFocusRowShouldSuppressUnread(row);
    const unreadKey = rowUnreadKey(row);
    const persistentUnread = !quietRow && ((unreadKey && unreadMarks.has(unreadKey)) || hasUnreadLabel(row));
    const stamp = typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
    const hadPersistent = unreadPersistentState.get(row) === true;
    unreadPersistentState.set(row, persistentUnread);
    /* A storage clear reaches us before React removes the dot: refreshing the
     * latch on that same pass would resurrect the badge for UNREAD_HOLD_MS.
     * Skip the dot refresh on the one pass that leaves the persistent state. */
    const persistentDropped = quietRow || (hadPersistent && !persistentUnread);
    if (persistentDropped) unreadHoldUntil.delete(row);
    /* Only a genuine unread dot refreshes the latch. Waiting rows share .bt-dot
     * but add .bt-dot-wait, matching rankCore's unread predicate. */
    if (!quietRow && nativeDot && !row.querySelector(".bt-dot-wait") && !persistentDropped) {
      unreadHoldUntil.set(row, stamp + UNREAD_HOLD_MS);
    }
    const heldUntil = quietRow ? 0 : (unreadHoldUntil.get(row) || 0);
    const hasDot = !quietRow && (persistentUnread || heldUntil > stamp);
    if (hasDot && !persistentUnread) {
      const holdLeft = heldUntil - stamp;
      if (holdLeft > 0 && holdLeft < nextHoldDelay) nextHoldDelay = holdLeft;
    }
    if (quietRow) setAttrOnce(pill, SE_PILL_QUIET_ATTR, "1");
    else if (pill.hasAttribute(SE_PILL_QUIET_ATTR)) pill.removeAttribute(SE_PILL_QUIET_ATTR);

    /* ask-user rides on the persistent aria label / BotAvatar alert badge,
     * never on .bt-dot: the dot is hidden here and gated behind !active in the
     * host, which is exactly why an active conversation waiting for an answer
     * used to show nothing in the rail. */
    const ask = askStatus(row);
    const hasAsk = ask.state !== "none";

    let group = pill.querySelector(":scope > .status-btn-group");
    let askPlaced = false;
    if (hasPin || hasDot || hasAsk) {
      if (!group) {
        group = document.createElement("span");
        group.className = "status-btn-group";
        /* No aria-hidden on the group: the ask glyph carries the host's own
         * status wording for screen readers. Pin / unread / ECG children keep
         * their individual aria-hidden so no decoration leaks into the tree. */
        /* Keep badge group first, then ECG and title, across reconciliation. */
        const ecg = pill.querySelector(":scope > .bt-pill-ecg-container");
        pill.insertBefore(group, ecg || pill.querySelector(".bt-pill-name"));
      }
      keepChild(pill, group, "bt-pill-pin", hasPin, buildPinBadge);
      /* Waiting-for-you is represented only by ask/approval; unread styling
       * must not inherit the host wait-dot variant. */
      keepChild(pill, group, "bt-unread-btn", hasDot, buildUnreadBadge);
      const askBtn = keepChild(pill, group, "bt-ask-btn", hasAsk, buildAskBadge);
      askPlaced = !!askBtn;
      if (askBtn) {
        /* Swap the ask and approval glyphs only when state changes. The
         * approval class selects the seal animation; seAskIconPaint owns SVG. */
        const approval = ask.state === "approval";
        /* Guard every attribute write: the observer watches aria-label/title,
         * so rewriting them with the same value on each pass would keep
         * re-scheduling a pass every 250ms while any ask row exists. */
        if (askBtn.dataset.askState !== ask.state) askBtn.dataset.askState = ask.state;
        askBtn.classList.toggle("bt-approval-btn", approval);
        if (askBtn.getAttribute("aria-label") !== ask.label) askBtn.setAttribute("aria-label", ask.label);
        if (askBtn.getAttribute("title") !== ask.label) askBtn.setAttribute("title", ask.label);
        seAskIconPaint(askBtn, ask.state);
      }
    } else if (group) {
      group.remove();
    }
    /* Gate the native alert replacement on the ask badge actually existing,
     * so aria-label parse failures cannot leave a "native hidden, no pill" gap. */
    row.toggleAttribute(ASK_PLACED_ATTR, askPlaced);

    keepChild(pill, pill, "bt-pill-ecg-container", working, buildEcg);
    /* Own class, NOT the host's bt-badge/bt-badge-working: those carry
     * position:absolute + 12x12 + border-radius:50% for the avatar dot, and an
     * inherited rule we do not override would reshape the pill itself. */
    pill.classList.toggle("tp-working", working);

    /* Remove legacy state classes from pills retained across HMR. */
    if (pill.classList.contains("has-dot") || pill.classList.contains("has-dot-wait")) {
      pill.classList.remove("has-dot", "has-dot-wait");
    }
    pill.classList.toggle("has-pin", hasPin);
    setAttrOnce(row, ROW_ATTR, "");
  }
  /* A held pulse must be released by a real pass, not by the next host
   * mutation: schedule a self-check just after the latch expires. */
  if (nextHoldDelay !== Infinity && typeof requestUnreadPass === "function") {
    requestUnreadPass(Math.max(0, nextHoldDelay) + 16);
  }
  attachScrollFollow();
  placePills();
}

/** Remove this fibre's rail pill DOM + overlay. Shared by the leave-rail path;
 *  disposePillLayer keeps its own teardown so HMR ownership stays per fibre. */
function dropRailLayer() {
  for (const [row, pill] of rowToPill) {
    pill.remove();
    row.removeAttribute(ROW_ATTR);
    row.removeAttribute(ASK_PLACED_ATTR);
  }
  rowToPill.clear();
  if (scrolledList) {
    scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = null;
  }
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (overlay && overlay.__tpOwner === OVERLAY_OWNER) overlay.remove();
}

/** Remove this fibre's pills, overlay, divider and listeners. HMR-safe. */
function disposePillLayer() {
  cancelPlace();
  if (scrolledList) {
    scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = null;
  }
  if (listening) {
    window.removeEventListener("resize", schedulePlace);
    listening = false;
  }
  for (const pill of rowToPill.values()) pill.remove();
  for (const row of document.querySelectorAll("[" + ASK_PLACED_ATTR + "]")) {
    row.removeAttribute(ASK_PLACED_ATTR);
  }
  rowToPill.clear();
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (overlay && overlay.__tpOwner === OVERLAY_OWNER) overlay.remove();
  /* Remove generated ungrouped heads during teardown to prevent HMR duplicates. */
  for (const uh of document.querySelectorAll("[" + SE_UNG_HEAD_ATTR + "]")) uh.remove();
}

/**
 * Scope pill CSS to `.bt-leftcol [data-title-pill]` so it cannot affect the
 * host's unrelated `.bt-pill` in the conversation header and exchange dialog.
 * Pills anchor to the avatar's top-right, with a 4.4em title cap that displays
 * four CJK characters before truncation. The 20px height and 1.35 line-height
 * preserve lowercase descenders.
 */
/* Cap the section list inside the host context menu. The host renders one
 * button per section as flat children of .bt-menu, so a workspace with many
 * sections pushes the menu past the viewport and buries the actions below.
 * Wrap only that contiguous run of section buttons in a scroll container and
 * leave every other item where the host put it, so "Move to new section…"
 * stays outside the scroller and keeps its place.
 * The cap is user-configurable (4–10, default 6) from the plugin settings;
 * the value lives in localStorage and the menu pass re-reads it on open. */
var SE_MENU_SEC_CAP_KEY = "dsh-sidebar-enhance:menu-sec-cap";
var SE_MENU_SEC_CAP_DEFAULT = 6;
var SE_MENU_SEC_CAP_MIN = 4;
var SE_MENU_SEC_CAP_MAX = 10;
/* Host geometry: .bt-menu gap 2px, every menu button 30px tall. */
var SE_MENU_SEC_ITEM_H = 30;
var SE_MENU_SEC_GAP = 2;
var SE_MENU_SEC_LIST_ATTR = "data-se-menu-sec-list";

function seMenuSecCapClamp(value) {
  var n = Math.round(Number(value));
  if (!isFinite(n)) return SE_MENU_SEC_CAP_DEFAULT;
  if (n < SE_MENU_SEC_CAP_MIN) return SE_MENU_SEC_CAP_MIN;
  if (n > SE_MENU_SEC_CAP_MAX) return SE_MENU_SEC_CAP_MAX;
  return n;
}

function seMenuSecCapRead() {
  try {
    var raw = window.localStorage.getItem(SE_MENU_SEC_CAP_KEY);
    if (raw === null || raw === "") return SE_MENU_SEC_CAP_DEFAULT;
    return seMenuSecCapClamp(raw);
  } catch (e) {
    return SE_MENU_SEC_CAP_DEFAULT;
  }
}

function seMenuSecCapWrite(value) {
  var n = seMenuSecCapClamp(value);
  try {
    window.localStorage.setItem(SE_MENU_SEC_CAP_KEY, String(n));
  } catch (e) {
    // A blocked localStorage keeps the in-memory default for this session.
  }
  try {
    seMenuKickPass();
  } catch (e2) {}
  seSettingPush(SE_MENU_SEC_CAP_KEY, n);
  return n;
}

function seMenuSecCapLabelOf(el) {
  try {
    var span = el.querySelector ? el.querySelector(".bt-menu-label") : null;
    var txt = span ? span.textContent : el.textContent;
    return String(txt == null ? "" : txt).trim();
  } catch (e) {
    return "";
  }
}

/* Mark the scroller when its last row is already visible. */
function seMenuSecCapPaintEnd() {
  try {
    var box = this;
    var end = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
    if (end) box.setAttribute("data-se-sec-end", "");
    else box.removeAttribute("data-se-sec-end");
  } catch (e) {}
}

/* Detach the scroller without moving the host buttons out of order. */
function seMenuSecCapUnwrap(menu) {
  var box = menu.querySelector("[" + SE_MENU_SEC_LIST_ATTR + "]");
  if (!box) return 2;
  try {
    while (box.firstChild) menu.insertBefore(box.firstChild, box);
    box.remove();
  } catch (e) {}
  return 1;
}

/* Return 1 when the menu geometry changed, otherwise 2. Menus without a
 * section list, or menus whose fiber exposes no roster, are left untouched. */
function seMenuCapSecMove(menu) {
  try {
    if (!menu || !menu.isConnected) return 2;
    var truth = typeof seMenuSecTruth === "function" ? seMenuSecTruth(menu) : null;
    var roster = truth && truth.roster;
    var sections = roster && roster.sections;
    if (!sections || !sections.length) return seMenuSecCapUnwrap(menu);
    var names = {};
    var si;
    for (si = 0; si < sections.length; si++) {
      var nm = sections[si] && sections[si].name;
      if (nm) names[String(nm).trim()] = 1;
    }
    /* Flatten the scroller's own children in place, so a menu that is already
     * capped keeps detecting the same run instead of flapping on every pass. */
    var kids = [];
    var i;
    var existing = menu.querySelector("[" + SE_MENU_SEC_LIST_ATTR + "]");
    for (i = 0; i < menu.children.length; i++) {
      var kid = menu.children[i];
      if (existing && kid === existing) {
        var bi;
        for (bi = 0; bi < existing.children.length; bi++) kids.push(existing.children[bi]);
      } else {
        kids.push(kid);
      }
    }
    /* The section group is one contiguous run of buttons; stop at the first
     * neighbour that is not a section, which is where the host puts the
     * "Remove from section" and "Move to new section…" actions. */
    var start = -1;
    var end = -1;
    for (i = 0; i < kids.length; i++) {
      var el = kids[i];
      var isSec = el.tagName === "BUTTON" && names[seMenuSecCapLabelOf(el)] === 1;
      if (isSec) {
        if (start < 0) start = i;
        end = i;
      } else if (start >= 0) {
        break;
      }
    }
    var run = start < 0 ? [] : kids.slice(start, end + 1);
    var cap = seMenuSecCapRead();
    if (run.length <= cap) return seMenuSecCapUnwrap(menu);
    var box = existing;
    var changed = false;
    if (!box) {
      box = document.createElement("div");
      box.setAttribute(SE_MENU_SEC_LIST_ATTR, "");
      menu.insertBefore(box, run[0]);
      changed = true;
    }
    /* Re-parent in document order so a host re-render that appended a fresh
     * section button outside the scroller still ends up in the right slot. */
    for (i = 0; i < run.length; i++) {
      if (run[i].parentNode !== box) {
        box.appendChild(run[i]);
        changed = true;
      }
    }
    /* Measure instead of trusting the desktop constant: touch hosts and
     * themes change the row height, and the cap counts rows, not pixels. */
    var itemH = SE_MENU_SEC_ITEM_H;
    var gap = SE_MENU_SEC_GAP;
    try {
      var q = run[0].getBoundingClientRect();
      if (q && q.height > 0) itemH = q.height;
    } catch (e3) {}
    try {
      var cs = window.getComputedStyle(box);
      var g = parseFloat(cs.rowGap || cs.gap);
      if (isFinite(g)) gap = g;
    } catch (e4) {}
    var maxH = Math.round(cap * itemH + (cap - 1) * gap);
    var want = String(maxH) + "px";
    if (box.style.maxHeight !== want) {
      box.style.maxHeight = want;
      changed = true;
    }
    /* Overlay scrollbars stay hidden until the user scrolls, so mark whether
     * the list is at its end and let CSS fade the cut edge only while more
     * rows remain below. */
    if (!box.__seCapScrollBound) {
      box.__seCapScrollBound = true;
      box.addEventListener("scroll", seMenuSecCapPaintEnd, { passive: true });
    }
    seMenuSecCapPaintEnd.call(box);
    return changed ? 1 : 2;
  } catch (e) {
    return 2;
  }
}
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
  /* ---- scroll-jump v5：四角贴「控制钮带」的四角，两形态常驻 --------------
   * 权威规格：.trellis/spec/sidebar-enhance/scroll-jump-plan-v5.md（v5-rev1，
   * 锚点修正增量）+ 63-scroll-jump 段头。用户 11-30 令：左上 scroll-bt-list-top、
   * 左下 scroll-bt-list-bottom、右上 scroll-previous-group、右下 scroll-next-group；
   * 21:02 贴图纠偏：四角锚的是控制钮列（chevron / gear / plug 竖排三圆钮）那个
   * 方框的四个角，不是 bt-list 下方的 44px 横条。
   *
   * 【形态，不是视口】所有规则的门槛都是形态属性 data-se-sj-form
   * （由 63-scroll-jump 段按「foot 是否竖排」写入 rail|wide），不是媒体查询。
   *
   * 【rail 几何（v5 §2.2）】层 = foot 矩形横向扩成 88 宽整条带：
   *   上排 36×22 落 l=0 / l=52（竖槽 x 36..52 恒空，槽心 44 ≈ 钮心 43.5）
   *   下排 24×22 落 l=0 / l=64（中间 x 24..64 恒空，让开 plug 圆钮）
   *   上排落在 foot 的 padding-top 24 空带里，与首钮零重叠。
   * 【list 让位】v5 §2.4 已删除（原 SE_SJ_LIST_RESERVE = −9）：层整体落在 foot
   * 矩形内，与 list 无竖向交叠，故只吃 6px 行 gap（SE_SJ_LIST_MBE = −6）、
   * 不变量 list.bottom === foot.top、listH = 577±1（真机 584）。
   *
   * 【wide 行内（v5 §2.3 = v4 §2.3）】层是 body 级 fixed，几何对齐
   * 「最后一枚原生钮右缘 + 2 → foot 右缘」的空带（JS 写）；list 零损失、
   * foot 零改动、每格 86×22。 */

  /* rail foot 的 36px 紧凑规格（宿主窄屏会放大到 56px）。
   * 门槛是形态属性，不是断点——条款 14：不许回退 36px、不许删这条覆盖。
   * 特异性：宿主 `.bt-leftcol-foot-rail>:is(.bt-round,.bt-account)` = (0,2,0)；
   * 本条加 host 属性 + 祖先类 + 形态属性 = (0,6,0) 稳压。 */
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    ">:is(.bt-round,.bt-account)," +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    " .bt-you{" +
    "width:36px;height:36px;min-width:36px;min-height:36px;flex:none;" +
    "padding:0;margin:0;box-sizing:border-box}" +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    ">:is(.bt-round,.bt-account)>svg{width:20px;height:20px}",
  /* rail：foot 顶部内边距 24（原 8）——v5 起它是「上排两格」的落位空带
   * （上排 y = foot.top..foot.top+22，宿主首钮从 +24 起），不是让位杠杆；
   * 钮间距显式写回宿主原值 8（本轮不动，不是杠杆）。
   * list 不再为横条让位（v5 §2.4）：只吃 .bt-side 的 6px 行 gap（SE_SJ_LIST_MBE）。 */
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=rail]>.bt-list{" +
    "margin-block-end:" + SE_SJ_LIST_MBE + "px}",
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=rail]>.bt-leftcol-foot," +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    "[data-se-sj-form=rail]{" +
    "padding-top:" + SE_SJ_FOOT_PAD + "px;" +
    "row-gap:" + SE_SJ_FOOT_GAP + "px}",
  /* wide：list 不让位、foot 不改高，条挂 foot 行内右侧（foot 需 relative）。 */
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=wide]>.bt-list{" +
    "margin-block-end:0px}",
  ".bt-leftcol .bt-leftcol-foot[" + SE_SCROLLJUMP_HOST_ATTR + "][data-se-sj-form=wide]{" +
    "position:relative}",
  /* 【层：body 级 fixed layer】脱离 .bt-side 的 flex 与 React 托管子树；
   * pointer-events:none 让空白区不挡宿主；z-index:26 高于 .bt-leftcol z25、
   * 低于 .sidebar-func-float z30。left/top/width/height 全由 JS 按形态写入
   * （rail = foot 矩形横向扩成 88 宽整条带、height = foot.height 实测 148；
   *  wide = 空带、height = 44）。这里的 88×44 只是首帧兜底值。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "]{" +
    "position:fixed;left:0;top:0;width:88px;height:" + SE_SJ_BAR_HEIGHT + "px;" +
    "pointer-events:none;z-index:26;display:block}",
  /* 【四枚命中盒 · 2×2】每格 22 高。wide 用百分比（层宽由空带算，四枚各 50%）；
   * rail 用显式 px（v5 §2.2：上排 36×22 落 l=0 / l=52、下排 24×22 落 l=0 / l=64），
   * 因为上下两排宽度不同，百分比表达不了。上下排都用 top/bottom 贴边，
   * 层高变化（foot.height 148）时自然落到底部两格。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]{" +
    "position:absolute;box-sizing:border-box;overflow:visible;" +
    "padding:0;margin:0;border:0;background:transparent;cursor:pointer;" +
    "color:var(--bt-ink,CanvasText);pointer-events:auto;opacity:.78;" +
    "display:block}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top]{" +
    "left:0;top:0;width:50%;height:50%}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev]{" +
    "right:0;top:0;width:50%;height:50%}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom]{" +
    "left:0;bottom:0;width:50%;height:50%}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next]{" +
    "right:0;bottom:0;width:50%;height:50%}",
  /* rail 四格显式几何：上排 36×22 贴外角（落在 foot padding-top 24 空带里，
   * 与首钮零重叠）；下排 24×22 缩到 plug 圆钮外侧净空（左格 x 0..24、
   * 右格 x 64..88，中间 x 24..64 恒空）。命中区严格这些矩形，不随 glyph 变。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top]{" +
    "left:0;top:0;width:36px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev]{" +
    "right:0;top:0;width:36px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom]{" +
    "left:0;bottom:0;width:24px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next]{" +
    "right:0;bottom:0;width:24px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "][hidden]{display:none}",
  /* 【视觉角标 = SVG stroke path】28×28 贴各自命中格的**外角**：
   *   左上 left+top、右上 right+top、左下 left+bottom、右下 right+bottom。
   * 只画构成该角的两条边（等边三角去斜边，2026-11-30 用户令）；常态 2.5px
   * var(--bt-accent)，focus-visible 加粗到 3.5。下排钮只有 ≈24.6 宽，svg 28
   * 宽会越出格 ≈3.4px——overflow:visible + pointer-events:none，纯视觉、
   * 不影响命中。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg{" +
    "position:absolute;width:" + SE_SJ_TRIANGLE_SIZE + "px;height:" + SE_SJ_TRIANGLE_SIZE + "px;" +
    "pointer-events:none;color:inherit}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top] > svg{left:0;top:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev] > svg{right:0;top:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom] > svg{left:0;bottom:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next] > svg{right:0;bottom:0}",
  /* hover / focus：抬 opacity（无 transition）；focus-visible 把轮廓 stroke
   * 加粗到 3.5（键盘可见性）。2026-11-29 用户令：斜边不渲染，垂直边
   * 常态 2.5px 且用 var(--bt-accent) 强调色；focus 在此之上再 +1px。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible{" +
    "opacity:1;outline:none}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible" +
    " svg path[data-se-sj-outline]{stroke-width:3.5}",
  /* 【收件箱搬进弹出组（§4）】rail foot 里那枚由本插件打标隐藏：display:none
   * 不占 flex 高度（foot 才能从 4 钮降成 3 钮），且不像摘节点那样让 React
   * unmount 抛 NotFoundError。宽屏 foot 无此标记，收件箱留在 .bt-side-top。 */
  ".bt-leftcol-foot[" + SE_SCROLLJUMP_HOST_ATTR + "]>.bt-ib-trigger[" + SE_FUNC_IB_HIDDEN_ATTR + "]{" +
    "display:none}",
  /* 弹出组第 4 枚（收件箱）的橙色未读徽标：相对自身按钮定位，只朝右下伸 3px
   * （相邻钮间隙 8px，不压邻钮）；z-index 30 压过相邻元素。 */
  ".sidebar-func-float .bt-round[" + SE_FUNC_IB_ITEM_ATTR + "]{position:relative}",
  ".sidebar-func-float .bt-round[" + SE_FUNC_IB_ITEM_ATTR + "] .bt-ib-badge{" +
    "position:absolute;top:auto;bottom:-3px;right:-3px;z-index:30;pointer-events:none}",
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
  /* The host section list scrolls inside the menu instead of stretching it.
   * Height comes from the user's cap; the wrapper never holds non-section
   * actions, so "Move to new section…" stays outside the scroller. */
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]{" +
    "display:flex;flex-direction:column;gap:" + SE_MENU_SEC_GAP + "px;" +
    "overflow-y:auto;overscroll-behavior:contain;min-height:0}",
  /* Fade the cut edge while rows remain below; the scroll handler clears it
   * at the end so the last row is never washed out. */
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]:not([data-se-sec-end]){" +
    "-webkit-mask-image:linear-gradient(to bottom,#000 calc(100% - 8px),transparent 100%);" +
    "mask-image:linear-gradient(to bottom,#000 calc(100% - 8px),transparent 100%)}",
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]::-webkit-scrollbar{width:6px}",
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]::-webkit-scrollbar-thumb{" +
    "background:var(--bt-line-2,currentColor);border-radius:3px;opacity:.5}",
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
    "padding:0;margin:0;cursor:pointer}",
  ".sidebar-func-float .bt-round{color:var(--bt-ink)}",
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
  /* 【宿主 rail 顶部升级钮的吸收（67-update-badge 守恒条件）】
   * 升级已进 .sidebar-func-float，rail 顶部那枚宿主 .bt-round.bt-update 必须
   * 让位——否则一式两份，且它挤占的正是 .bt-list 的可视高度。
   * 这是加在**宿主钮自身**上的类，不能套 body > [data-se-update-badge-layer]
   * 前缀。display:none!important 稳压宿主可能的 display:inline-flex。
   * wide 态的 .bt-side-top 钮不吸收（那里没有浮层，是唯一入口），由 JS 保证。 */
  ".bt-round.bt-update.se-upd-absorbed{display:none!important}",
  /* 【升级提示 badge（67-update-badge）】锚在**触发钮**右上角外沿的悬浮圆形角标。
   * 触发钮由 65 段打标（.bt-round.show-sidebar-func / [data-se-func-trigger]），
   * 用户 2026-11-29 纠正：badge 不是窗口右上角，是触发钮的右上角飞出。
   * layer 是 body 级 fixed、pointer-events:none；badge 自身 position:fixed、
   * pointer-events:auto，left/top 由 JS 按触发钮 rect 写入（不再固定 12/12）。
   * 用主题强调色实心圆 + 白色云图标：rail 底色是深色玻璃，中性描边的 18px 小圆
   * 在真机上基本看不见（用户原话「badge-pill 在哪了我请问」的根因之一）；
   * 强调色角标才是「有升级」该有的读法，也与未读点/收件箱徽章同族。
   * z-index:40 高于触发钮所在的 .sidebar-func-float(z30)、
   * 低于宿主 .bt-update-pop(z60)，升级弹窗仍压在 badge 之上。 */
  "body > [" + SE_UPD_LAYER_ATTR + "]{" +
    "position:fixed;top:0;left:0;z-index:40;pointer-events:none}",
  /* corner-shape 是继承属性：宿主 DSH CSS 的
   * @supports (corner-shape:superellipse(1.5)){:root{--dsw-corner-shape:superellipse(1.5)}}
   * 让全应用继承 squircle(1.5)，border-radius:999px 会被画成圆角方块；
   * 显式 round 恢复正圆，不支持该属性的浏览器自动忽略此行、不受影响。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge{" +
    "position:fixed;" +
    "display:inline-flex;align-items:center;justify-content:center;" +
    "width:18px;height:18px;padding:0;margin:0;box-sizing:border-box;" +
    "border:0;border-radius:999px;corner-shape:round;" +
    "background:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "color:#fff;" +
    "cursor:pointer;pointer-events:auto;" +
    "box-shadow:0 1px 6px rgba(0,0,0,.35)}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge svg{width:12px;height:12px;flex:none;display:block;stroke-width:1.8}",
  /* 视觉 18px（36px 触发钮的一半）；命中区再向外扩 8px（向上/向右），
   * 向左只扩 2px：badge 有一半压在触发钮上，往按钮方向扩太多会抢走
   * 触发钮自己的点击。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge::after{" +
    "content:\"\";position:absolute;top:-8px;right:-8px;bottom:0;left:2px}",
  /* 【升级 badge 与右上格的重叠（v5 §3.1 实测改写，2026-11-30 二版）】
   * rail 态四角层 = foot 矩形，右上格（scroll-previous-group）占 y foot.top..+22。
   * badge 锚在触发钮右上角（用户 11-29 定的锚位，不动），3097 实测视觉
   * y 746..764、与右上格只叠 4px；但命中区向上扩 8px（top:-8px）后到 738，
   * 正好盖住 prev 中心 739 —— 实测 prev 中心被 se-update-badge 命中。
   * 处置：badge 位置一律不动，只把 rail 态命中区的向上扩张收掉（top:0），
   * prev 中心即回位。曾试整枚上移 38px，实测证伪：badge 会被推进 list 末行
   * （badge 700..726 vs list.bottom 728），与「badge 不遮末行右缘」冲突。
   * 代价：prev 格底部 4px 仍被 badge 视觉压住、点不到，可接受（中心可用）。
   * 选择器用 body[data-se-sj-rail]（63 段按形态写入、dispose 摘除），
   * **不用 :has()**——不支持的宿主会整条规则丢弃，badge 又压回右上格。
   * wide 态无此重叠（层在 foot 行内右侧空带），规则只挂 rail。 */
  "body[" + SE_SJ_RAIL_BODY_ATTR + "]" +
    " > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge::after{top:0}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge:hover{" +
    "filter:brightness(1.1)}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge:focus-visible{" +
    "outline:2px solid var(--bt-ink,CanvasText);outline-offset:2px}",
  /* 入场：从触发钮右上角外侧飞入（方向与 sec-agg 的左入相反）。只在 [data-se-upd-enter]
   * 存在时播一次；JS 通过「移除-强制 reflow-再挂」重播。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge[data-se-upd-enter]{" +
    "animation:seUpdBandFlyIn .28s cubic-bezier(0.34,1.56,0.64,1) both}",
  "@keyframes seUpdBandFlyIn{" +
    "0%{transform:translate(14px,-10px) scale(.6);opacity:0}" +
    "100%{transform:translate(0,0) scale(1);opacity:1}}",
  "@media (prefers-reduced-motion: reduce){" +
    "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge[data-se-upd-enter]{animation:none}}",
  /* Plugin-owned rename controls occupy the same slot as the folded pill. */
  ".bt-rail-sec-div[" + SE_RENAMING_ATTR + "] .bt-rail-sec-pill{display:none}",
  "." + SE_EDIT_CLASS + "{display:flex;align-items:center;justify-content:center;" +
    "width:82px;height:24px}",
  "." + SE_EDIT_CLASS + " input{width:82px;height:24px;padding:0 8px;border:0;" +
    "border-radius:6px;background:var(--bt-card);color:var(--bt-ink);font:inherit;" +
    "font-size:12px;line-height:16px;font-weight:600;outline:none;box-sizing:border-box;" +
    "text-align:center;box-shadow:inset 0 0 0 1.5px var(--bt-accent)}",
  /* Whole-section hiding and collapsed/hidden unread suppression. */
  "[" + SE_SEC_HIDDEN_ATTR + '="true"]{display:none!important;animation:none!important}',
  ".bt-leftcol [" + PILL_ATTR + "][" + SE_PILL_QUIET_ATTR + "] .bt-unread-btn{" +
    "display:none!important;animation:none!important}",
  ".bt-side[" + SE_FOCUS_QUIET_ATTR + '="1"] .bt-rail-sec .bt-rail-folder .bt-dot:not(.bt-dot-wait):not([style*="bt-green"]){' +
    "display:none!important;animation:none!important}",
  ".bt-side[" + SE_FOCUS_QUIET_ATTR + '="1"] .bt-sec[data-collapsed="true"] .bt-sec-status[data-kind="unread"]{' +
    "display:none!important;animation:none!important}",
  "[" + SE_HIDDEN_TRAY_ATTR + "]{" +
    "flex-shrink:0;padding:4px 8px;display:flex;justify-content:center}",
  ".bt-side.bt-rail [" + SE_HIDDEN_TRAY_ATTR + "]{padding:4px}",
  ".se-hidden-tray-btn{" +
    "display:inline-flex;align-items:center;justify-content:center;gap:5px;" +
    "width:100%;max-width:100%;height:24px;padding:0 8px;border-radius:999px;" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.3));" +
    "background:var(--bt-card,Canvas);color:var(--bt-ink-2,var(--bt-ink,CanvasText));" +
    "font:inherit;font-size:11px;line-height:1;cursor:pointer;box-sizing:border-box;" +
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".se-hidden-tray-btn:hover{color:var(--bt-ink,CanvasText);border-color:var(--bt-accent,#5865f2)}",
  ".se-hidden-tray-btn svg{width:13px;height:13px;flex-shrink:0}",
  ".bt-side.bt-rail .se-hidden-tray-btn{padding:0 4px;font-size:10px;gap:2px}",
  "body > [" + SE_HIDDEN_POPOVER_ATTR + "]{" +
    "position:fixed;z-index:1200;min-width:210px;max-width:260px;" +
    "padding:8px;border-radius:10px;border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "background:var(--bt-card,Canvas);color:var(--bt-ink,CanvasText);" +
    "box-shadow:0 8px 24px rgba(0,0,0,.22);font:inherit;font-size:12px}",
  ".se-hidden-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;" +
    "padding:2px 4px 6px;border-bottom:1px solid var(--bt-line-2,rgba(128,128,128,.2));margin-bottom:4px}",
  ".se-hidden-pop-title{font-weight:600;font-size:11px;color:var(--bt-ink-2,var(--bt-ink,CanvasText))}",
  ".se-hidden-pop-all,.se-hidden-pop-restore{" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.35));border-radius:6px;" +
    "background:transparent;color:var(--bt-accent,#5865f2);font:inherit;font-size:11px;" +
    "padding:2px 7px;cursor:pointer;flex-shrink:0}",
  ".se-hidden-pop-all:hover,.se-hidden-pop-restore:hover{background:rgba(128,128,128,.12)}",
  ".se-hidden-pop-list{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow-y:auto}",
  ".se-hidden-pop-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 4px}",
  ".se-hidden-pop-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}",
  /* ---- Focus Float (64-focus-float) ------------------------------------- */
  ".bt-leftcol .bt-row[" + SE_FF_EXTRACTED_ATTR + '="true"]{display:none!important}',
  "body > [" + SE_FOCUS_FLOAT_ATTR + "]{" +
    "position:fixed;top:50%;transform:translateY(-50%);z-index:28;" +
    "overflow:visible;pointer-events:none;color:var(--bt-ink,CanvasText);font:inherit}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"],' +
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"] .se-ff-rail{transition:none!important}',
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-rail{" +
    "position:relative;width:88px;" +
    "height:auto;max-height:calc(var(--se-ff-height-pct,70) * 1dvh);" +
    "display:flex;flex-direction:column;align-items:center;" +
    "border-radius:20px;padding:2px 0 6px;box-sizing:border-box;pointer-events:auto;" +
    "background:var(--bt-glass-bg,var(--bt-card,Canvas));" +
    "-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);" +
    "border:.5px solid var(--bt-glass-rim,var(--bt-line-2,rgba(128,128,128,.35)));" +
    "box-shadow:var(--bt-glass-shadow,0 8px 24px rgba(0,0,0,.22))}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle{" +
    "flex:none;flex-shrink:0;width:100%;height:11px;min-height:11px;padding:0;margin:0;border:0;" +
    "background:transparent;display:flex;align-items:center;justify-content:center;" +
    "cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none;" +
    "color:var(--bt-ink-3,rgba(128,128,128,.55));outline:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-bar{" +
    "width:28px;height:3px;border-radius:999px;background:currentColor;opacity:.65;" +
    "pointer-events:none;transition:opacity 120ms ease,background-color 120ms ease}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:hover .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:focus-visible .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:active .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"] .se-ff-drag-bar{' +
    "opacity:1;background:var(--bt-accent,var(--bt-ink,CanvasText))}",
  "body:is([data-bt-effects=reduced],[data-bt-effects=off],[data-bt-os=windows]) > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-rail{" +
    "background:var(--bt-card,Canvas);-webkit-backdrop-filter:none;backdrop-filter:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-list{" +
    "width:100%;flex:0 1 auto;min-height:0;max-height:100%;overflow-y:auto;overflow-x:hidden;" +
    "border-radius:19px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:2px 0;scrollbar-width:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-list::-webkit-scrollbar{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div{" +
    "display:flex;justify-content:center;width:100%;padding:5px 0 2px;cursor:pointer;box-sizing:border-box}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div.bt-rail-sec-div:hover .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec[data-sec-id] .bt-rail-sec-div .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec[data-sec-id] .bt-rail-sec-div:hover .bt-rail-sec-pill{" +
    "width:76px;transform:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div .bt-rail-sec-pill .se-pill-label{" +
    "padding:0 6px}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div[data-se-ff-ungrouped] .bt-rail-sec-pill{" +
    "box-shadow:0 0 0 2.5px var(--bt-ink)!important}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-sec{" +
    "display:flex;flex-direction:column;align-items:center;gap:4px;width:100%}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row{" +
    "justify-content:center;width:56px;height:56px;min-height:56px;padding:0;border-radius:16px}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-overlay{" +
    "position:absolute;inset:0;pointer-events:none;overflow:visible;z-index:5}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-pin," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-dot," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-badge-working{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "][" + ASK_PLACED_ATTR + "] .bt-badge-alert{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-fallback-mark{" +
    "position:absolute;display:inline-flex;align-items:center;justify-content:center;" +
    "border-radius:50%;corner-shape:round;background:var(--bt-accent,#5865f2);color:#fff;" +
    "font-weight:600;line-height:1;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.08)}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "]{" +
    "position:absolute;left:0;top:0;z-index:0;" +
    "display:inline-flex;align-items:center;width:fit-content;height:20px;" +
    "max-width:none;padding:0 6px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none;" +
    "color:var(--bt-ink,CanvasText);font:inherit;font-size:11px;line-height:1;cursor:default;" +
    "pointer-events:none;box-sizing:border-box;isolation:isolate;" +
    "transition:border-color .2s ease,box-shadow .2s ease}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-name{" +
    "position:relative;z-index:40;display:inline-block;max-width:4.4em;padding-bottom:1px;" +
    "vertical-align:middle;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
    "font-weight:500;letter-spacing:0;line-height:1.35}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group{" +
    "position:absolute;top:-7px;left:-7px;z-index:300;display:inline-flex;align-items:center;gap:3px;pointer-events:auto}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-pin{" +
    "width:15px;height:15px;flex-shrink:0;order:-1;display:flex;align-items:center;justify-content:center;" +
    "color:inherit;pointer-events:none;z-index:50;transform:none!important;margin-left:0!important}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-pin svg{" +
    "width:12px;height:12px;display:block;transform:scaleX(-1);fill:currentColor}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > :not(.bt-pill-pin){margin-left:-3px;transform:rotate(-15deg)}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{margin-left:-3px;transform:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-ask-btn{pointer-events:auto;z-index:60}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "].tp-working{" +
    "border-bottom:none;border-radius:6px 6px 0 0;padding-bottom:1px;box-shadow:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-container{" +
    "position:absolute;left:0;right:0;bottom:-6px;height:14px;z-index:30;overflow:hidden;pointer-events:none;opacity:.7}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track{" +
    "display:flex;width:200%;height:100%;animation:ecgMarqueeFlow 1.6s linear infinite}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track svg{width:50%;height:100%;flex-shrink:0;display:block}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .ecg-line{" +
    "fill:none;stroke:var(--tp-ecg,#598c74);stroke-width:1.6px;stroke-linecap:round;stroke-linejoin:round;filter:none}",
  "@media (prefers-reduced-motion:reduce){" +
    "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track{animation:none}" +
    "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{transform:rotate(-15deg)}}",
  // dsbot-addons settings page: one tab per plugin, this build ships sidebar-enhance only.
  ".se-addon-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2,#e5e7eb);padding-bottom:0;margin-bottom:2px}",
  ".se-addon-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);" +
    "font:inherit;font-size:13px;line-height:1.4;padding:7px 12px 9px;border-radius:8px 8px 0 0;cursor:pointer;" +
    "position:relative;white-space:nowrap;transition:color 120ms ease,background 120ms ease}",
  ".se-addon-tab:hover{color:var(--dsw-alias-label-primary,#111827);background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08))}",
  ".se-addon-tab-on{color:var(--dsw-alias-label-primary,#111827);font-weight:600}",
  ".se-addon-tab-on::after{content:\"\";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;" +
    "background:var(--dsw-alias-brand-primary,#e6e8eb)}",
  ".se-addon-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#e6e8eb);outline-offset:-2px}"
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
    const tag = document.createElement("style");
    tag.dataset.plugin = "dsbot-sidebar-enhance";
    tag.dataset.pluginCss = STYLE_MARK;
    tag.textContent = BASE_CSS;
    (document.head || document.documentElement).appendChild(tag);
    return tag;
  } catch {
    // A rejected stylesheet is cosmetic; never a boot failure.
    return null;
  }
}

// >>> RANK-CORE
// Pure ranking core. No DOM / React / window here on purpose: test-rank-core.mjs
// extracts these exact bytes and runs them in a bare Function, so the fixtures
// exercise the shipped code, not a copy. The queue is fixed: pin > unread >
// ask > approval. "Working" is an ECG/animation signal, not a status-btn-group
// state, so it never creates a ranking tier.
var PIN_TOKENS = ["\u5df2\u7f6e\u9876", "Pinned"];
var ASK_TOKENS = ["\u7b49\u4f60\u56de\u7b54", "Waiting for your answer"];
var APPROVAL_TOKENS = ["\u7b49\u4f60\u6279\u51c6", "Waiting for your approval"];
var UNREAD_TOKENS = ["\u6709\u672a\u8bfb", "Unread activity"];
var KIND_RANK = { room: 0, bot: 1, agent: 2 };

/** aria-label is a ", "-joined token list; bot names may themselves contain ", ". */
function tokensOf(label) {
	return String(label == null ? "" : label).split(", ");
}
function hasToken(set, list) {
	for (var i = 0; i < list.length; i++) if (set[list[i]]) return true;
	return false;
}
/** Legacy label-only helper. DOM side still uses "=== 1" to locate the last
 *  pinned row for the wave divider; the remaining values mirror the fixed queue
 *  for callers that inspect labels. Working has no tier. */
function tierOf(label) {
	var toks = tokensOf(label), set = {}, i;
	for (i = 0; i < toks.length; i++) set[toks[i]] = true;
	if (hasToken(set, PIN_TOKENS)) return 1;
	if (hasToken(set, UNREAD_TOKENS)) return 2;
	if (hasToken(set, ASK_TOKENS)) return 3;
	if (hasToken(set, APPROVAL_TOKENS)) return 4;
	return 5;
}
/** Fixed queue: pin > unread > ask > approval. A pinned group is still one
 *  group: every pinned row sits ahead of every non-pinned row, and both groups
 *  use the same four-state queue. unreadSignal is precomputed on the DOM side
 *  via rankUnreadSignal (.bt-unread/.bt-dot markers + label-token fallback), so
 *  this core stays DOM-free and runnable in a bare Function. "Working" is not a
 *  status-btn-group state and has no branch here: a working row is ranked by
 *  its remaining signals, or falls into the ordinary layer when it has none.
 *  rankCore keeps domIndex within one tier, i.e. the host updatedAt order, so
 *  equal-signal rows never lose their at-order. */
function tierOf2(item) {
	var toks = tokensOf(item ? item.label : ""), set = {}, i;
	for (i = 0; i < toks.length; i++) set[toks[i]] = true;
	var pinned = hasToken(set, PIN_TOKENS);
	var unread = !!(item && item.unreadSignal) || hasToken(set, UNREAD_TOKENS);
	var ask = hasToken(set, ASK_TOKENS);
	var approval = hasToken(set, APPROVAL_TOKENS);
	if (pinned) {
		if (unread) return 1;
		if (ask) return 2;
		if (approval) return 3;
		return 4;
	}
	if (unread) return 5;
	if (ask) return 6;
	if (approval) return 7;
	return 8;
}
function kindRankOf(kind) {
	return Object.prototype.hasOwnProperty.call(KIND_RANK, kind) ? KIND_RANK[kind] : 3;
}
/**
 * items: [{kind, label, domIndex, unreadSignal, sectionIndex?, tierOverride?}]
 *   -> CSS order (1..N), aligned to input.
 *
 * Two modes, auto-detected:
 *  - LEGACY (no item carries sectionIndex): key (tierOf2, domIndex) ascending,
 *    the old fixed pin > unread > ask > approval queue. Existing fixtures keep
 *    the exact same behaviour.
 *  - GROUPED (any item carries sectionIndex): key
 *    (block, sectionIndex, tier, domIndex) ascending. block=0 for a grouped
 *    row, block=1 for the ungrouped tail. All sections (in host DOM order) sit
 *    above ungrouped; an ungrouped PIN can never overtake a grouped ordinary
 *    row; a section head (tierOverride=0) leads its own members; rows of two
 *    sections never interleave, so an unread in one section cannot pollute a
 *    peer -> F3 stays inside its group.
 *
 * sectionIndex === null (or undefined inside grouped mode) = ungrouped tail.
 * tierOverride lets a non-row section head sort ahead of pinned members.
 * Stable on the original input index as a last resort.
 */
function rankCore(items) {
	var grouped = false, i;
	for (i = 0; i < items.length; i++) {
		if (items[i] && items[i].sectionIndex !== undefined) { grouped = true; break; }
	}
	function tierOfItem(it) {
		return it && it.tierOverride != null ? it.tierOverride : tierOf2(it);
	}
	var idx = [];
	for (i = 0; i < items.length; i++) idx.push(i);
	idx.sort(function (a, b) {
		var A = items[a], B = items[b];
		if (!grouped) {
			var tl = tierOf2(A), tr = tierOf2(B);
			if (tl !== tr) return tl - tr;
			return (A.domIndex - B.domIndex) || (a - b);
		}
		var bl = (A.sectionIndex === null || A.sectionIndex === undefined) ? 1 : 0;
		var br = (B.sectionIndex === null || B.sectionIndex === undefined) ? 1 : 0;
		if (bl !== br) return bl - br;
		if (bl === 0) {
			var sl = A.sectionIndex, sr = B.sectionIndex;
			if (sl !== sr) return sl - sr;
		}
		var tal = tierOfItem(A), tar = tierOfItem(B);
		if (tal !== tar) return tal - tar;
		return (A.domIndex - B.domIndex) || (a - b);
	});
	var out = new Array(items.length);
	for (i = 0; i < idx.length; i++) out[idx[i]] = i + 1;
	return out;
}
// <<< RANK-CORE

// DOM-side ranking applies CSS order without moving keyed host rows. This
// preserves the host's DOM sequence and lets disabling ranking restore it.
var RANK_ENABLED_KEY = "dsh-sidebar-rank:enabled";
var RANK_CHANGE_EVENT = "dsh-sidebar-rank:change";
var RANK_STATS_KEY = "__DSH_SIDEBAR_RANK_STATS__";
var RANK_OBSERVED_ATTRS = ["aria-label", "data-bot-id", "data-room-id", "data-agent-id", "class"];
/* Marker for the expanded sidebar's reordered ungrouped container. */
var SE_WIDE_UNG_ATTR = "data-se-wide-ung";
var SE_WIDE_UNG_ORDER = "9999";
var rankCurrentList = null;
var rankListObserver = null;
var rankEnsureTimer = 0;
var rankPendingFrame = 0;

function rankStats() {
  var s = window[RANK_STATS_KEY];
  if (!s || typeof s !== "object") {
    s = { writes: 0, lastRunAt: 0 };
    window[RANK_STATS_KEY] = s;
  }
  return s;
}

/** Anything stored other than "0" counts as on; unreadable storage falls back to on. */
function rankReadEnabled() {
  try {
    var raw = window.localStorage.getItem(RANK_ENABLED_KEY);
    return raw === null ? true : raw !== "0";
  } catch {
    return true;
  }
}

function rankWriteEnabled(on) {
  try {
    window.localStorage.setItem(RANK_ENABLED_KEY, on ? "1" : "0");
  } catch {
    // storage unavailable: the in-memory state still drives this session
  }
  seSettingPush(RANK_ENABLED_KEY, !!on);
}

/** Ranking is rail-only; the expanded sidebar retains native host order. */
function rankFindList() {
  return document.querySelector(".bt-side.bt-rail .bt-list") || null;
}

function rankKindOfButton(btn) {
  if (!btn) return null;
  if (btn.hasAttribute("data-room-id")) return "room";
  if (btn.hasAttribute("data-bot-id")) return "bot";
  if (btn.hasAttribute("data-agent-id")) return "agent";
  return null;
}

function rankIsAnchor(el) {
  if (!el.classList) return true;
  if (el.classList.contains("bt-tile-wrap")) return true;
  if (el.querySelector && el.querySelector("button.bt-tile")) return true;
  return false;
}

/** Every direct child gets an explicit order: default flex order is 0, so
 *  leaving tier-5 rows untouched would put them *before* the ranked rows. */
/** ORDER-SPEC §3.2: a room row's aria-label has NO unread token, so the host's
 *  own unread markers are the primary signal. Wide rows use .bt-unread (approval
 *  rows add .bt-unread-wait), narrow rows use .bt-dot (alert rows add
 *  .bt-dot-wait); -wait means "waiting for you", not "completed & unread".
 *  Label tokens stay as a fallback if the host renames those classes. No
 *  localStorage: D-T2 forbids inventing a second source of truth. */
function rankUnreadSignal(btn) {
  if (!btn || !btn.querySelector) return false;
  if (btn.querySelector(".bt-unread:not(.bt-unread-wait)")) return true;
  if (btn.querySelector(".bt-dot") && !btn.querySelector(".bt-dot-wait")) return true;
  var toks = tokensOf(btn.getAttribute("aria-label") || ""), set = {}, i;
  for (i = 0; i < toks.length; i++) set[toks[i]] = true;
  return hasToken(set, UNREAD_TOKENS);
}

/* ORDER-SPEC §4.2 debounce state. A run only writes when the structure changed
 * (first pass, switch toggle, list node / child-set replacement) or a tracked
 * row migrated between attention tiers. Everything else -- the 700ms ensure timer,
 * pill child insertions, title jitter -- is an idempotent 0-write run. */
var rankTierSnapshot = { ready: false, list: null, on: null, els: [], tiers: [] };

/** Derive per-child section membership from the rail's real DOM shape.
  * Rail sections are flat: a `.bt-rail-sec-div[data-sec-id]` head is followed by
  * its member rows until the next head. Row buttons carry no sectionId, so the
  * head's position is the only DOM truth we have. A collapsed section renders a
  * `.bt-rail-sec[data-sec-id]` wrapper with one `.bt-rail-sec-div` head + a
  * folder button (no member rows) -- the head still anchors its section index.
  * Returns {indexByChild, secCount}: indexByChild[i] = section ordinal (0-based,
  * host order) or null for ungrouped; children without a row button (anchor,
  * head, folder) also get the current section so a head can be ranked. */

function rankSectionMap(kids) {
  var indexByChild = new Array(kids.length), secIndex = -1, i, j, el;
  var seen = {};
  for (i = 0; i < kids.length; i++) {
    el = kids[i];
    var secId = rankHeadSecId(el);
    if (secId != null) {
      if (!Object.prototype.hasOwnProperty.call(seen, secId)) {
        seen[secId] = ++secIndex;
      }
      indexByChild[i] = seen[secId];
      continue;
    }
    indexByChild[i] = secIndex >= 0 ? secIndex : null;
  }
  return { indexByChild: indexByChild, secCount: secIndex + 1 };
}

function rankApplyToList(list, on) {
  var s = rankStats();
  var kids = list.children,
    n = kids.length,
    i;
  var sec = rankSectionMap(kids);
  var items = [],
    itemEls = [],
    want = new Array(n);
  for (i = 0; i < n; i++) {
    var el = kids[i];
    if (!on) {
      want[i] = "";
      continue;
    }
    /* The ungrouped head uses a null section and tier zero so it leads only
     * so rankCore's grouped key (block=1, section n/a, tier 0, domIndex) puts it
     * at the very top of the ungrouped tail — above every ungrouped row, below
     * all grouped sections. It must NOT fall into the want="0" default (which
     * would visually pin it to the global top). */
    if (el.hasAttribute && el.hasAttribute(SE_UNG_HEAD_ATTR)) {
      items.push({
        kind: "unghead",
        label: "未分组",
        domIndex: i,
        sectionIndex: null,
        tierOverride: 0,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    /* Section heads (expanded .bt-rail-sec-div or collapsed .bt-rail-sec
     * wrapper) become rank items with tierOverride 0 so each leads its own
     * section instead of falling to want="0" at the very top. */
    var headSecId = rankHeadSecId(el);
    if (headSecId != null) {
      items.push({
        kind: "head",
        label: "",
        domIndex: i,
        sectionIndex: sec.indexByChild[i],
        tierOverride: 0,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    if (el.hasAttribute && el.hasAttribute(WAVE_ATTR)) {
      /* Place the wave between pinned (<=4) and ordinary (>=5) rows within its
       * own section, preserving its DOM boundary in visual rank order. */
      items.push({
        kind: "wave",
        label: "",
        domIndex: i,
        sectionIndex: sec.indexByChild[i],
        tierOverride: 4.5,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    if (rankIsAnchor(el)) {
      want[i] = "0";
      continue;
    }
    var btn = rankRowButtonOf(el);
    var kind = rankKindOfButton(btn);
    if (!btn || !kind) {
      want[i] = "0";
      continue;
    }
    items.push({
      kind: kind,
      label: btn.getAttribute("aria-label") || "",
      domIndex: i,
      unreadSignal: rankUnreadSignal(btn),
      sectionIndex: sec.indexByChild[i],
    });
    itemEls.push(i);
  }
  var tiersByIndex = new Array(n), k;
  for (k = 0; k < items.length; k++) {
    var it = items[k];
    var effTier = it.tierOverride != null ? it.tierOverride : tierOf2(it);
    tiersByIndex[itemEls[k]] = effTier + ":" + (it.sectionIndex == null ? "u" : it.sectionIndex);
  }
  var prev = rankTierSnapshot;
  var elsChanged = !prev.ready || prev.list !== list || prev.on !== on
    || prev.els.length !== kids.length;
  if (!elsChanged) {
    for (i = 0; i < n; i++) if (prev.els[i] !== kids[i]) { elsChanged = true; break; }
  }
  var tierMoved = false;
  if (!elsChanged) {
    for (i = 0; i < n; i++) {
      var oldTier = prev.tiers[i] == null ? null : prev.tiers[i];
      var newTier = tiersByIndex[i] == null ? null : tiersByIndex[i];
      if (oldTier !== newTier) { tierMoved = true; break; }
    }
  }
  var pass = elsChanged || tierMoved;
  rankTierSnapshot = { ready: true, list: list, on: on, els: Array.prototype.slice.call(kids), tiers: tiersByIndex };
  if (!pass) {
    s.lastRunAt = Date.now();
    return 0;
  }
  if (on && items.length) {
    var orders = rankCore(items);
    for (i = 0; i < orders.length; i++) want[itemEls[i]] = String(orders[i]);
  }
  var writes = 0;
  for (i = 0; i < n; i++) {
    var target = kids[i],
      w = want[i];
    if (target.style.order === w) continue;
    if (w === "") target.style.removeProperty("order");
    else target.style.order = w;
    writes++;
  }
  s.writes += writes;
  s.lastRunAt = Date.now();
  return writes;
}

function rankRun() {
  var list = rankFindList();
  if (list) rankApplyToList(list, rankReadEnabled());
}

function rankSchedule() {
  if (rankPendingFrame) return;
  rankPendingFrame = window.requestAnimationFrame(function () {
    rankPendingFrame = 0;
    rankRun();
  });
}

/* Rail/wide switches can retain the same .bt-list node while its parent class
 * changes, so a list observer alone misses the transition. Watch the sidebar
 * class, clear inline orders on exit, drop the rail layer, and reset the tier
 * snapshot. The ensure timer also handles full sidebar unmounting. */
var rankSideNode = null;
var rankSideObserver = null;

function rankLeaveRail() {
  var list = rankCurrentList;
  if (list && list.isConnected) rankApplyToList(list, false);
  /* rankApplyToList stores {ready:true,on:false}; M3 requires a cold snapshot
   * so the next rail entry is a structural-changed pass, not a 0-write no-op. */
  rankTierSnapshot = { ready: false, list: null, on: null, els: [], tiers: [] };
  dropRailLayer();
}

function rankEnsureSide() {
  var side = document.querySelector(".bt-side");
  if (rankSideNode && !rankSideNode.isConnected) {
    rankSideNode = null;
    if (rankSideObserver) {
      rankSideObserver.disconnect();
      rankSideObserver = null;
    }
    rankLeaveRail();
  }
  if (side === rankSideNode) return;
  if (rankSideObserver) rankSideObserver.disconnect();
  rankSideObserver = null;
  rankSideNode = side;
  if (!side) return;
  rankSideObserver = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      if (records[i].attributeName !== "class") continue;
      if (!side.classList.contains("bt-rail")) {
        rankLeaveRail();
        return;
      }
      rankSchedule();
    }
  });
  rankSideObserver.observe(side, { attributes: true, attributeFilter: ["class"] });
}

/** Reattach when rail/wide swaps replace the .bt-list node; no global observer. */
function rankEnsureList() {
  rankEnsureSide();
  var list = rankFindList();
  var replaced = list !== rankCurrentList;
  if (replaced) {
    if (rankListObserver) {
      rankListObserver.disconnect();
      rankListObserver = null;
    }
    rankCurrentList = list;
    if (list) {
      rankListObserver = new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
          // style writes are filtered out to avoid a feedback loop.
          if (records[i].attributeName === "style") continue;
          rankSchedule();
          return;
        }
      });
      rankListObserver.observe(list, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: RANK_OBSERVED_ATTRS,
      });
    }
  }
  // The 700ms ensure timer only reattaches the observer; it must NOT schedule a
  // rank pass, otherwise every timer tick would repaint all order values
  // (ORDER-SPEC §4.2 / J5). A newly attached list still needs its first pass.
  if (replaced && list) rankSchedule();
}

/** Start the CSS-order pass. Returns a cleanup that also clears our orders. */
function startRanking() {
  rankStats();
  rankEnsureList();
  var onChange = function () {
    rankSchedule();
  };
  var onEnsure = function () {
    rankEnsureList();
  };
  window.addEventListener(RANK_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("resize", rankSchedule);
  rankEnsureTimer = window.setInterval(onEnsure, 700);
  var stopped = false;
  return function stopRanking() {
    if (stopped) return;
    stopped = true;
    try {
      if (rankEnsureTimer) {
        window.clearInterval(rankEnsureTimer);
        rankEnsureTimer = 0;
      }
      if (rankPendingFrame) {
        window.cancelAnimationFrame(rankPendingFrame);
        rankPendingFrame = 0;
      }
      if (rankListObserver) {
        rankListObserver.disconnect();
        rankListObserver = null;
      }
      if (rankSideObserver) {
        rankSideObserver.disconnect();
        rankSideObserver = null;
      }
      rankSideNode = null;
      var list = rankCurrentList;
      rankCurrentList = null;
      if (list) rankApplyToList(list, false);
      window.removeEventListener(RANK_CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      window.removeEventListener("resize", rankSchedule);
    } catch {
      // Teardown is best-effort.
    }
  };
}


/**
 * Apply the plugin. One observer covers both mount points: the settings card
 * and the roster appear and disappear as the user navigates, and a rename
 * rewrites a row's `title` attribute.
 *
 * Returns a disposer. Cordis calls it when this fibre stops, and dsh-hmr stops
 * and restarts the fibre on every hot update — without one, each update would
 * leave an observer and a window listener behind.
 */

// >>> RANK-UI  (settings-page switch; React comes from the platform seed table)
var SE_SETTINGS_ZH = {
  section: "\u4fa7\u8fb9\u680f\u589e\u5f3a",
  title: "\u4fa7\u8fb9\u680f\u589e\u5f3a",
  subtitle:
    "\u7ba1\u7406\u4fa7\u8fb9\u680f\u72b6\u6001\u6392\u5e8f\u4e0e\u5206\u7ec4\u805a\u7126\u3002",
  rankLabel: "\u6309\u72b6\u6001\u8c03\u5e8f\u4fa7\u680f",
  rankHint: "置顶 › 未读 › 等你处理 › 进行中",
  supLabel: "\u6298\u53e0/\u9690\u85cf\u7ec4\u6291\u5236\u672a\u8bfb\u89d2\u6807",
  ffTitle: "\u7fa4\u804a Focus \u6d6e\u5c42",
  ffSubtitle:
    "\u5c06\u5e38\u7528\u7fa4\u804a\u63d0\u53d6\u5230\u72ec\u7acb\u60ac\u6d6e\u680f\uff1b\u4fa7\u680f\u6536\u8d77\u65f6\u4ecd\u5e38\u9a7b\uff0c\u5e76\u53ef\u81ea\u5b9a\u4e49\u9ad8\u5ea6\u3002",
  ffLabel: "\u542f\u7528\u7fa4\u804a Focus \u6d6e\u5c42",
  ffGroupTitle: "Focus \u6d6e\u5c42",
  ffGroupHint: "\u628a\u5e38\u7528\u7fa4\u804a\u63d0\u53d6\u5230\u4fa7\u680f\u5916\u7684\u60ac\u6d6e\u680f\uff0c\u4fa7\u680f\u6536\u8d77\u65f6\u4ecd\u5e38\u9a7b\u3002",
  ffYLabel: "Y \u5750\u6807",
  ffYHint: "浮层在屏幕上的上下位置，10%~90%。",
  ffMaxLabel: "\u6700\u5927\u9ad8\u5ea6",
  ffMaxHint: "浮层最高到多高，10%~90%；群少时自动变矮。",
  menuCapLabel: "\u5206\u7ec4\u83dc\u5355\u4e0a\u9650",
  menuCapHint: "右键菜单里分组最多显示几行，超出滚动。"
};
var SE_SETTINGS_EN = {
  section: "Sidebar Enhance",
  title: "Sidebar Enhance",
  subtitle:
    "Manage sidebar status ordering and section focus.",
  rankLabel: "Sidebar status order",
  rankHint: "Pinned \u203a unread \u203a waiting on you \u203a working",
  supLabel: "Suppress unread badges in collapsed/hidden sections",
  ffTitle: "Group Focus Float",
  ffSubtitle:
    "Pin group chats to a floating rail that stays visible when the sidebar collapses.",
  ffLabel: "Enable group Focus Float",
  ffGroupTitle: "Focus Float",
  ffGroupHint: "Extract frequent group chats into a floating rail outside the sidebar; it stays when the sidebar collapses.",
  ffYLabel: "Y position",
  ffYHint: "Where the float sits vertically, 10%\u201390%.",
  ffMaxLabel: "Max height",
  ffMaxHint: "Tallest the float may get, 10%\u201390%; it shrinks when there are few groups.",
  menuCapLabel: "Section rows in menus",
  menuCapHint: "How many sections a context menu lists before it scrolls."
};

/** Same language source as copy(): dsh-client-locale points <html lang> at the
 *  active locale, so reading it here needs no dependency on the locale service. */
function seSettingsCopy() {
  const lang = (document.documentElement.lang || "en").toLowerCase();
  return lang.startsWith("zh") ? SE_SETTINGS_ZH : SE_SETTINGS_EN;
}

var seSettingsCardStyle = {
  background: "var(--dsw-alias-bg-layer-1,#fff)",
  border: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  borderRadius: 12,
  padding: "16px 20px",
  boxSizing: "border-box",
};
var seSettingsMutedStyle = {
  color: "var(--dsw-alias-label-tertiary,#8b93a1)",
  fontSize: 12,
  lineHeight: 1.5,
};
var seSettingsRowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  borderTop: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  marginTop: 16,
  paddingTop: 16,
};
var seSettingsStackStyle = {
  display: "flex",
  flexDirection: "column",
  gap: 16,
};
var seSettingsNumberStyle = {
  width: 52,
  padding: "3px 6px",
  borderRadius: 6,
  border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
  background: "transparent",
  color: "inherit",
  font: "inherit",
  fontSize: 12,
  textAlign: "right",
};
var seSettingsBtnStyle = {
  padding: "4px 10px",
  borderRadius: 6,
  border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  font: "inherit",
  fontSize: 12,
};

/** The switch, in dsh-pocket's shape so it looks like the rest of the settings. */
function SeSettingsSwitch(React, on, onClick, label, extraAttr) {
  var props = {
    type: "button",
    role: "switch",
    "aria-checked": !!on,
    "aria-label": label,
    style: {
      boxSizing: "border-box",
      flexShrink: 0,
      width: 36,
      height: 20,
      padding: 2,
      border: 0,
      borderRadius: 999,
      position: "relative",
      cursor: "pointer",
      font: "inherit",
      background: on
        ? "var(--dsw-alias-brand-primary, #e6e8eb)"
        : "var(--dsw-alias-border-l3, #3a3f46)",
      transition: "background 120ms ease",
    },
    onClick: onClick,
  };
  if (extraAttr) props[extraAttr] = "";
  return React.createElement(
    "button",
    props,
    React.createElement("span", {
      style: {
        display: "block",
        width: 16,
        height: 16,
        borderRadius: "50%",
        background: on
          ? "var(--dsw-alias-label-primary-foreground, #0f1115)"
          : "var(--dsw-alias-switch-thumb, #8b9198)",
        transition: "transform 120ms ease",
        transform: on ? "translateX(16px)" : "translateX(0)",
      },
    })
  );
}

/** Settings tabs: one page ("dsbot-addons") hosts one tab per plugin of the
 *  monorepo. This build ships the sidebar-enhance tab; the other two plugins
 *  can add theirs later through window.__dsbotAddonsRegisterTab without this
 *  file's layout changing. */
var SE_ADDON_TAB_KEY = "dsh-sidebar-enhance:settings-tab";
var seAddonTabList = [];

function seAddonRegisterTab(tab) {
  if (!tab || !tab.id) return;
  for (var i = 0; i < seAddonTabList.length; i += 1) {
    if (seAddonTabList[i].id === tab.id) {
      seAddonTabList[i] = tab;
      return;
    }
  }
  seAddonTabList.push(tab);
}

function seAddonTabs() {
  if (!seAddonTabList.length) {
    seAddonRegisterTab({
      id: "sidebar-enhance",
      label: function () {
        return seSettingsCopy().section;
      },
      render: SidebarEnhanceSection,
    });
  }
  return seAddonTabList;
}

function seAddonActiveTabId() {
  var list = seAddonTabs();
  try {
    var saved = window.localStorage.getItem(SE_ADDON_TAB_KEY);
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === saved) return saved;
    }
  } catch {
    // A blocked localStorage just means the first tab wins.
  }
  return list[0].id;
}

function seAddonWriteTab(id) {
  try {
    window.localStorage.setItem(SE_ADDON_TAB_KEY, id);
  } catch {
    // Persisting the active tab is a convenience.
  }
}

/** The one settings page: a tab strip over the active plugin's panel. */
function AddonsSettingsPage(props) {
  const React = require("react");
  const list = seAddonTabs();
  const state = React.useState(seAddonActiveTabId);
  const activeId = state[0];
  const setActiveId = state[1];
  const pick = function (id) {
    if (id === activeId) return;
    seAddonWriteTab(id);
    setActiveId(id);
  };
  const tabs = list.map(function (tab) {
    const on = tab.id === activeId;
    return React.createElement(
      "button",
      {
        key: tab.id,
        type: "button",
        role: "tab",
        "aria-selected": on ? "true" : "false",
        "data-se-addon-tab": tab.id,
        className: "se-addon-tab" + (on ? " se-addon-tab-on" : ""),
        onClick: function () {
          pick(tab.id);
        },
      },
      typeof tab.label === "function" ? tab.label() : String(tab.label || tab.id)
    );
  });
  let panel = null;
  for (var i = 0; i < list.length; i += 1) {
    if (list[i].id === activeId) panel = list[i];
  }
  return React.createElement(
    "div",
    { style: seSettingsStackStyle, "data-se-addon-page": "dsbot-addons" },
    React.createElement("div", { className: "se-addon-tabs", role: "tablist" }, tabs),
    panel && panel.render ? React.createElement(panel.render, props) : null
  );
}

/** Unified settings page for sidebar-enhance. */
function SidebarEnhanceSection(props) {
  const React = require("react");
  const t = props && typeof props.t === "function" ? props.t : seSettingsCopy;
  const c = t() || seSettingsCopy();
  const zh = (typeof document !== "undefined" && (document.documentElement.lang || "").indexOf("zh") === 0);

  const state = React.useState(rankReadEnabled);
  const enabled = state[0];
  const setEnabled = state[1];

  const supState = React.useState(seFocusReadSuppressUnread);
  const suppressUnread = supState[0];
  const setSuppressUnread = supState[1];

  const hidState = React.useState(function () { return seFocusReadHiddenIds().length; });
  const hiddenCount = hidState[0];
  const setHiddenCount = hidState[1];

  const capState = React.useState(seMenuSecCapRead);
  const menuCap = capState[0];
  const setMenuCap = capState[1];

  React.useEffect(function () {
    const syncFocusCard = function () {
      setSuppressUnread(seFocusReadSuppressUnread());
      setHiddenCount(seFocusReadHiddenIds().length);
    };
    try {
      window.addEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
    } catch (e) {}
    return function () {
      try {
        window.removeEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
      } catch (e2) {}
    };
  }, []);

  const toggle = function () {
    var next = !enabled;
    rankWriteEnabled(next);
    setEnabled(next);
    try {
      window.dispatchEvent(new CustomEvent(RANK_CHANGE_EVENT, { detail: { enabled: next } }));
    } catch {
      // no CustomEvent: the listener also reads localStorage on demand
    }
    rankSchedule();
  };
  const toggleSuppress = function () {
    var next = !suppressUnread;
    seFocusWriteSuppressUnread(next);
    setSuppressUnread(next);
  };
  const restoreHidden = function () {
    seFocusShowAllSections();
    setHiddenCount(0);
  };

  return React.createElement(
    "div",
    { style: seSettingsStackStyle },
    React.createElement(
      "div",
      { style: seSettingsCardStyle },
      React.createElement(
        "div",
        null,
        React.createElement("strong", null, c.title),
      React.createElement("div", { style: seSettingsMutedStyle }, c.subtitle)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8 } },
        React.createElement("div", { style: { fontSize: 13 } }, c.rankLabel),
        React.createElement("div", { style: seSettingsMutedStyle }, c.rankHint)
      ),
      SeSettingsSwitch(React, enabled, toggle, c.rankLabel, "data-ranking-switch")
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, c.supLabel),
      SeSettingsSwitch(React, suppressUnread, toggleSuppress, c.supLabel, null)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8, minWidth: 0, flex: "1 1 auto" } },
        React.createElement("div", { style: { fontSize: 13 } }, c.menuCapLabel),
        React.createElement("div", { style: seSettingsMutedStyle }, c.menuCapHint)
      ),
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 } },
        React.createElement("input", {
          type: "range",
          min: SE_MENU_SEC_CAP_MIN,
          max: SE_MENU_SEC_CAP_MAX,
          step: 1,
          value: menuCap,
          "aria-label": c.menuCapLabel,
          "data-se-menu-cap-range": "1",
          onChange: function (e) {
            setMenuCap(seMenuSecCapWrite(e && e.target ? e.target.value : menuCap));
          },
          style: { width: 108, cursor: "pointer" }
        }),
        React.createElement(
          "span",
          {
            "data-se-menu-cap-value": "1",
            style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary,#8b93a1)", minWidth: 16 }
          },
          String(menuCap)
        )
      )
    ),
    hiddenCount > 0 ? React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "span",
        { style: { fontSize: 13 } },
        zh ? ("已隐藏 " + hiddenCount + " 个侧边栏分组") : (hiddenCount + " hidden sidebar sections")
      ),
      React.createElement(
        "button",
        { type: "button", onClick: restoreHidden, style: seSettingsBtnStyle },
        zh ? "全部显示" : "Show all"
      )
    ) : null,
    ),
    React.createElement(FocusFloatGroup, { t: t })
  );
}

/** Focus Float group: lives inside the same plugin settings page as one more group. */
function FocusFloatGroup(props) {
  const React = require("react");
  const t = props && typeof props.t === "function" ? props.t : seSettingsCopy;
  const c = t() || seSettingsCopy();
  const zh = (typeof document !== "undefined" && (document.documentElement.lang || "").indexOf("zh") === 0);

  const ffEnState = React.useState(seFocusFloatReadEnabled);
  const ffEnabled = ffEnState[0];
  const setFfEnabled = ffEnState[1];

  const ffCountState = React.useState(function () { return seFocusFloatReadRooms().length; });
  const ffCount = ffCountState[0];
  const setFfCount = ffCountState[1];

  const ffYState = React.useState(seFocusFloatReadY);
  const ffY = ffYState[0];
  const setFfY = ffYState[1];
  const ffYInputState = React.useState(function () { return String(seFocusFloatReadY()); });
  const ffYInput = ffYInputState[0];
  const setFfYInput = ffYInputState[1];

  const ffMaxState = React.useState(seFocusFloatReadHeight);
  const ffMax = ffMaxState[0];
  const setFfMax = ffMaxState[1];
  const ffMaxInputState = React.useState(function () { return String(seFocusFloatReadHeight()); });
  const ffMaxInput = ffMaxInputState[0];
  const setFfMaxInput = ffMaxInputState[1];

  React.useEffect(function () {
    const syncFfCard = function () {
      var y = seFocusFloatReadY();
      var h = seFocusFloatReadHeight();
      setFfEnabled(seFocusFloatReadEnabled());
      setFfCount(seFocusFloatReadRooms().length);
      setFfY(y);
      setFfYInput(String(y));
      setFfMax(h);
      setFfMaxInput(String(h));
    };
    try {
      window.addEventListener(SE_FOCUS_FLOAT_EVENT, syncFfCard);
    } catch (e) {}
    return function () {
      try {
        window.removeEventListener(SE_FOCUS_FLOAT_EVENT, syncFfCard);
      } catch (e2) {}
    };
  }, []);

  const toggleFocusFloat = function () {
    var next = !ffEnabled;
    seFocusFloatWriteEnabled(next);
    setFfEnabled(next);
    try { syncFocusFloat(); } catch (e) {}
    try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
  };
  const applyY = function (raw) {
    var clamped = seFocusFloatWriteY(raw);
    setFfY(clamped);
    setFfYInput(String(clamped));
  };
  const applyMax = function (raw) {
    var clamped = seFocusFloatWriteHeight(raw);
    setFfMax(clamped);
    setFfMaxInput(String(clamped));
  };
  const numberHandlers = function (apply, setInput, current) {
    return {
      onRangeChange: function (e) {
        apply(e && e.target ? e.target.value : current);
      },
      onNumberChange: function (e) {
        var txt = e && e.target ? String(e.target.value) : "";
        setInput(txt);
        var parsed = parseInt(txt, 10);
        if (isFinite(parsed) && parsed >= 10 && parsed <= 90) apply(parsed);
      },
      onNumberBlur: function (txt) {
        var parsed = parseInt(txt, 10);
        apply(isFinite(parsed) ? parsed : current);
      },
      onNumberKeyDown: function (e, txt) {
        if (e && e.key === "Enter") {
          var parsed = parseInt(txt, 10);
          apply(isFinite(parsed) ? parsed : current);
        }
      },
    };
  };
  const yH = numberHandlers(applyY, setFfYInput, ffY);
  const maxH = numberHandlers(applyMax, setFfMaxInput, ffMax);
  const restoreAllFocusFloat = function () {
    seFocusFloatRestoreAll();
    setFfCount(0);
    try { syncFocusFloat(); } catch (e) {}
    try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
  };

  const pctRow = function (label, hint, value, input, attrs, handlers) {
    return React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8, minWidth: 0, flex: "1 1 auto" } },
        React.createElement("div", { style: { fontSize: 13 } }, label),
        React.createElement("div", { style: seSettingsMutedStyle }, hint)
      ),
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 } },
        React.createElement("input", {
          type: "range",
          min: 10,
          max: 90,
          step: 1,
          value: value,
          "aria-label": label,
          "data-focus-float-range": attrs,
          onChange: handlers.onRangeChange,
          style: { width: 108, cursor: "pointer" }
        }),
        React.createElement("input", {
          type: "number",
          min: 10,
          max: 90,
          step: 1,
          value: input,
          "aria-label": label + " (%)",
          "data-focus-float-number": attrs,
          onChange: handlers.onNumberChange,
          onBlur: function () { handlers.onNumberBlur(input); },
          onKeyDown: function (e) { handlers.onNumberKeyDown(e, input); },
          style: seSettingsNumberStyle
        }),
        React.createElement(
          "span",
          {
            "data-focus-float-value": attrs,
            style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary,#8b93a1)", minWidth: 16 }
          },
          "%"
        )
      )
    );
  };

  return React.createElement(
    "div",
    { style: seSettingsCardStyle, "data-se-focus-float-group": "1" },
    React.createElement(
      "div",
      null,
      React.createElement("strong", null, c.ffGroupTitle),
      React.createElement("div", { style: seSettingsMutedStyle }, c.ffGroupHint)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, c.ffLabel),
      SeSettingsSwitch(React, ffEnabled, toggleFocusFloat, c.ffLabel, "data-focus-float-switch")
    ),
    pctRow(c.ffYLabel, c.ffYHint, ffY, ffYInput, "y", yH),
    pctRow(c.ffMaxLabel, c.ffMaxHint, ffMax, ffMaxInput, "maxh", maxH),
    ffCount > 0 ? React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "span",
        { style: { fontSize: 13 } },
        zh ? ("已提取 " + ffCount + " 个群聊到 Focus 浮层") : (ffCount + " groups in Focus Float")
      ),
      React.createElement(
        "button",
        { type: "button", onClick: restoreAllFocusFloat, style: seSettingsBtnStyle },
        zh ? "全部放回" : "Return all"
      )
    ) : null
  );
}

function SidebarEnhanceIcon() {
  const React = require("react");
  return React.createElement(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
    },
    React.createElement("rect", {
      x: 2,
      y: 2.5,
      width: 12,
      height: 11,
      rx: 2,
      stroke: "currentColor",
      strokeWidth: 1.3,
    }),
    React.createElement("line", {
      x1: 6.5,
      y1: 2.5,
      x2: 6.5,
      y2: 13.5,
      stroke: "currentColor",
      strokeWidth: 1.3,
    }),
    React.createElement("rect", {
      x: 8.5,
      y: 5,
      width: 3.5,
      height: 6,
      rx: 1,
      fill: "currentColor",
    })
  );
}

/** Register the settings section and its icon when the slots service is reachable. */
function registerSettingsSection(ctx) {
  try {
    if (!ctx || !ctx.slots) return;
    if (typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") return;
    ctx.slots.inject("settings.section", function () {
      return ctx.slots.register(
        {
          name: "settings.section",
          id: "dsbot-addons",
          order: 60,
          label: function () {
            return "dsbot-addons";
          },
          inject: function () {
            return { t: seSettingsCopy };
          },
        },
        AddonsSettingsPage
      );
    });
    ctx.slots.inject("settings.section.icon", function () {
      return ctx.slots.register(
        {
          name: "settings.section.icon",
          id: "dsbot-addons",
        },
        SidebarEnhanceIcon
      );
    });
    try {
      window.__dsbotAddonsRegisterTab = seAddonRegisterTab;
    } catch {
      // The registry hook is only for sibling plugins.
    }
  } catch {
    // The settings row is a convenience; the plugin layers stand on their own.
  }
}
// <<< RANK-UI
/* Ordered setup registry. Each layer owns its resources and returns a disposer
 * (or null). One failing setup does not prevent the others from mounting.
 * Order is significant: the first pass runs between menu observation and input
 * capture, matching the initial render and listener lifecycle. */

var SE_REGISTRARS = [
  ["wsco", seSetupWsCo],
  ["styles", seSetupStyles],
  ["ranking", seSetupRanking],
  ["settings", seSetupSettings],
  ["menuHook", seSetupMenuHook],
  ["storage", seSetupStorage],
  ["hostStatus", seSetupHostStatus],
  ["firstPass", seSetupFirstPass],
  ["springCapture", seSetupSpringCapture],
  ["menuCapture", seSetupMenuCapture],
  ["observer", seSetupObserver]
];

/* Isolate setup failures and never propagate them into the host. */
function seSetupFail(name, e) {
  try {
    console.warn("[sidebar-enhance] setup " + name + " failed:", e);
  } catch (e2) {
    // Logging failure must not affect host teardown.
  }
}

/* Shared pass state and scheduling entry points. */
function seNewPassCore() {
  const core = {
    stopped: false,
    queued: false,
    timer: null,
    holdTimer: null,
    lastRunAt: 0,
    observer: null,
    cancelObserverFrame: null,
    styleTag: null,
    /* Latch a real left-column removal until its matching re-insertion. */
    leftcolHidden: false,
    now: () =>
      typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now(),
    run: null,
    schedule: null,
    runNow: null,
    requestUnreadPass: null,
    /* Cache the sidebar shape ("rail", "wide", or ""). A transition runs both
     * cleanup and synchronization; steady-state passes do only relevant work. */
    mode: ""
  };

  core.run = () => {
    core.queued = false;
    core.timer = null;
    core.lastRunAt = core.now();
    if (core.stopped) return;
    /* Share storage snapshots within the pass; color writes invalidate theirs. */
    seUnreadSnapshotBegin();
    seColorSnapshotBegin();
    /* Unknown or transitional shapes run all layers to avoid missing cleanup. */
    var modeNow = "";
    try {
      // The rail class is on the sidebar element itself, not a descendant.
      var sideEl = document.querySelector(".bt-leftcol > .bt-side") ||
        document.querySelector(".bt-side");
      if (sideEl && sideEl.classList) {
        var isRail = sideEl.classList.contains("bt-rail");
        var hasWideSec = !!sideEl.querySelector(".bt-sec[data-sec-id]");
        if (isRail) modeNow = "rail";
        else if (hasWideSec) modeNow = "wide";
      }
    } catch (eMode) { modeNow = ""; }
    var runAll = modeNow === "" || modeNow !== core.mode;
    core.mode = modeNow;
    var runRail = runAll || modeNow === "rail";
    var runWide = runAll || modeNow === "wide";
    try {
      // Always active while loaded; clean up retired toggle controls.
      stripSwitchRows();
    } catch {
      // A card mid-mount must not stop the pill pass.
    }
    try {
      // Apply whole-section hiding and focus quiet flags before syncPills/syncSecAgg.
      seFocusSync();
    } catch {
      // A sidebar mid-mount must not break the pass.
    }
    if (runRail) {
      try {
        syncPills();
      } catch {
        // Same for the roster.
      }
      try {
        // Fill folded section pills with their title and host theme ink.
        syncSectionPills();
      } catch {
        // A half-mounted rail must not break the pass.
      }
    }
    if (runWide) {
      try {
        // Synchronize extended colors in the expanded sidebar.
        syncWideSectionDots();
      } catch {
        /* A half-mounted wide sidebar must not break the pass. */
      }
    }
    if (runRail) {
      try {
        // Aggregate pending signals without adding layout height.
        syncSecAgg();
      } catch {
        /* A rail section mid-mount must not break the pass. */
      }
    }
    if (runWide) {
      try {
        // Place the expanded sidebar's ungrouped container after named sections.
        syncWideUngrouped();
      } catch {
        /* A half-mounted expanded sidebar must not break the pass. */
      }
    }
    try {
      /* Keep one real wave separator in each qualifying section. */
      syncGroupWaves();
    } catch {
      /* A section mid-mount must not break the pass. */
    }
    try {
      // Provide a visible head for the ungrouped fallback in both layouts.
      syncUngroupedHeads();
    } catch {
      /* A half-mounted sidebar must not break the pass. */
    }
    if (runRail) {
      try {
        // Install the rail-only host rename integration when actions exist.
        seRenameHookInstall();
      } catch {
        // Missing host actions disable this layer without affecting the pass.
      }
      try {
        // Maintain the rail action trigger and its flyout.
        syncFuncFloat();
      } catch {
        // A missing rail footer must not affect other layers.
      }
    } else {
      /* Clean up the rail trigger and flyout only on a mode transition. */
      if (runAll) {
        try { syncFuncFloat(); } catch { /* Best effort during layout transitions. */ }
      }
    }
    try {
      /* r49-d: rail foot 的 .bt-list 滚到顶/滚到底快捷钮；foot 不在（wide）
       * 时该函数自行全拆，两形态每趟都要跑。 */
      syncScrollJump();
    } catch {
      /* A missing rail footer must not affect other layers. */
    }
    try {
      /* 升级提示 badge：有升级（宿主 .bt-round.bt-update 在 DOM）时贴触发钮
       * 右上角飞出一枚圆形角标，刚变为可用时飞入一次。两形态都要跑（wide 态
       * 无触发钮，函数内自行不渲染）。 */
      syncUpdateBadge();
    } catch {
      /* A missing host update button must not affect other layers. */
    }
    try {
      syncFocusFloat();
    } catch {
      /* Focus float must not affect other layers. */
    }
    seUnreadSnapshotEnd();
    seColorSnapshotEnd();
  };

  /**
   * Coalesce a burst of mutations into one pass, at most once per 250ms.
   * The host toggles classes on streaming nodes every frame; an rAF-based
   * pass re-aligns with the host's own render loop and runs once per frame.
   * A plain timer breaks that alignment. `class` stays in attributeFilter:
   * the host's working badge is a conditional render (childList) with its
   * own aria-label, so observing it is what keeps ECG state fresh.
   */
  core.schedule = () => {
    if (core.queued || core.stopped) return;
    core.queued = true;
    const wait = Math.max(0, 250 - (core.now() - core.lastRunAt));
    core.timer = setTimeout(core.run, wait);
  };

  /* An unread transition must not wait for the 250ms window: the host can
   * flash .bt-dot for far less than one pass, and the active conversation
   * (the !active gate) never draws a dot at all. Fold any pending throttled
   * pass into an immediate one so the badge follows the signal, not a timer. */
  core.runNow = () => {
    if (core.stopped) return;
    if (core.timer !== null) {
      clearTimeout(core.timer);
      core.timer = null;
    }
    core.queued = false;
    core.run();
  };

  /* syncPills() asks for a self-check just after its hold latch expires, so a
   * held short pulse is released by a real pass even if the host goes quiet. */
  core.requestUnreadPass = (delay) => {
    if (core.stopped || typeof setTimeout !== "function") return;
    if (core.holdTimer !== null) clearTimeout(core.holdTimer);
    core.holdTimer = setTimeout(() => {
      core.holdTimer = null;
      core.runNow();
    }, delay);
  };

  return core;
}

/* Install the stylesheet after the other resources, and remove it late during
 * teardown so injected nodes do not briefly revert to native host styling. */
function seSetupStyles(ctx, core) {
  core.styleTag = injectStyles();
  window.__DSH_TITLE_PILL_STATE__ = __DSH_TITLE_PILL_STATE__;
  return null;
}

/* Start ranking before observation so an existing roster is ordered on frame 1. */
function seSetupRanking(ctx, core) {
  // Sidebar status ranking (merged from dsbot-sidebar-rank). Started before the
  // observers so a roster that is already on the page gets an order on frame 1.
  // Guarded: an add-on must never stop the pill layer from mounting.
  let stopRanking = null;
  try {
    stopRanking = startRanking();
  } catch {
    stopRanking = null;
  }
  return function disposeRanking() {
    if (stopRanking) {
      stopRanking();
      stopRanking = null;
    }
  };
}

function seSetupSettings(ctx, core) {
  registerSettingsSection(ctx);
  return null;
}

/* Coalesce commands/change frames across HMR generations with __wsCoGen. */
function seSetupWsCo(ctx, core) {
  seWsCoInstall();
  return function disposeWsCo() {
    /* Restore the original wrapper only after the final generation releases it. */
    seWsCoUninstall();
  };
}

/* Expanded-sidebar kebab menus bypass seMenuOpen, so a persistent mount hook
 * injects the visibility items. Installation and release are idempotent. */
function seSetupMenuHook(ctx, core) {
  seMenuHookInstall();
  return function disposeMenuHook() {
    /* Stop the menu mount observer and release the shared persistent hook. */
    seMenuWatchStop();
    /* The final release removes the shared hook; earlier releases only decrement
     * its ownership count, as documented by seMenuHookInstall. */
    seMenuHookRelease();
  };
}

/* Mirror the persistent unread store across windows. A storage write to
 * ds-bot:unread and the host's persistent unread aria label both bypass the
 * !active transient-dot gate; storage events cover cross-window updates. */
function seSetupStorage(ctx, core) {
  const onUnreadSignal = (e) => {
    if (e && e.key &&
        e.key !== UNREAD_STORE_KEY &&
        e.key !== SE_HIDDEN_SECS_KEY &&
        e.key !== SE_SUPPRESS_UNREAD_KEY &&
        e.key !== SE_FOCUS_FLOAT_ENABLED_KEY &&
        e.key !== SE_FOCUS_FLOAT_ROOMS_KEY &&
        e.key !== SE_FOCUS_FLOAT_HEIGHT_KEY) return;
    core.runNow();
  };
  const onFocusSignal = () => {
    core.runNow();
  };
  try {
    if (typeof window.addEventListener === "function") {
      window.addEventListener("storage", onUnreadSignal);
      window.addEventListener(SE_FOCUS_CHANGE_EVENT, onFocusSignal);
      window.addEventListener(SE_FOCUS_FLOAT_EVENT, onFocusSignal);
    }
  } catch {
    // A frozen window must not break boot; the observer still covers DOM.
  }
  return function disposeStorage() {
    try {
      if (typeof window.removeEventListener === "function") {
        window.removeEventListener("storage", onUnreadSignal);
        window.removeEventListener(SE_FOCUS_CHANGE_EVENT, onFocusSignal);
        window.removeEventListener(SE_FOCUS_FLOAT_EVENT, onFocusSignal);
      }
    } catch (e) {
      /* Listener cleanup is best-effort during host teardown. */
    }
  };
}

/* Bind the host client's session-status store so completion unread comes from
 * its live `completionUnread` flag. That store is runtime-only in this page: it
 * is fed by `api-session/status` events plus the client session list, nothing is
 * persisted, so it starts empty on every reload and is not shared with another
 * browser or another machine; real cross-machine unread would need host-side
 * persistence. The service is optional: without it the pill keeps the
 * localStorage-only behavior. Injected at runtime (not in the hard `inject`
 * list) so an older host without the service still loads the plugin. */
function seSetupHostStatus(ctx, core) {
  if (!ctx || typeof ctx.inject !== "function") return null;
  const cleanups = [];
  let stopped = false;
  try {
    const fiber = ctx.inject(["uiSession"], (scope) => {
      if (stopped) return;
      try {
        const us = scope && scope.uiSession;
        const src = us && us.sessionStatus;
        if (!src || typeof src.getSnapshot !== "function") return;
        seHostStatusSource = src;
        try { document.documentElement.setAttribute("data-se-host-status", "1"); } catch (e) {}
        if (typeof src.subscribe === "function") {
          const off = src.subscribe(() => {
            try {
              if (!stopped && typeof core.runNow === "function") core.runNow();
            } catch (e) {
              /* A pass failure must not break the host status subscription. */
            }
          });
          if (typeof off === "function") cleanups.push(off);
        }
      } catch (e) {
        /* Missing service or a changed host shape: keep localStorage marks. */
      }
    });
    if (fiber && typeof fiber.dispose === "function") {
      cleanups.push(() => fiber.dispose());
    }
  } catch (e) {
    /* No runtime inject support: keep localStorage marks. */
  }
  return function disposeHostStatus() {
    stopped = true;
    for (const off of cleanups) {
      try { off(); } catch (e) {}
    }
    cleanups.length = 0;
    seHostStatusSource = null;
    try {
      if (liveFibres() === 0) document.documentElement.removeAttribute("data-se-host-status");
    } catch (e) {}
  };
}

/* Run once immediately because the host card or roster may already be mounted. */
function seSetupFirstPass(ctx, core) {
  core.run();
  return null;
}

/* Capture pill and section-head clicks before the host target-phase toggle so
 * the translateX spring can run before the click is replayed. */
function seSetupSpringCapture(ctx, core) {
  try {
    if (typeof document.addEventListener === "function") {
      document.addEventListener("click", seSpringClickCapture, true);
    }
  } catch {
    // A frozen document must not break boot; the pill still renders (no anim).
  }
  return function disposeSpringCapture() {
    try {
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("click", seSpringClickCapture, true);
      }
    } catch (e) {
      /* Listener cleanup is best-effort. */
    }
  };
}

/* Use document-level capture for context menus, touch gestures, and flyout
 * dismissal. Host folding rebuilds pill nodes, and capture must run before the
 * host contextmenu listener to avoid opening the same menu twice. */
function seSetupMenuCapture(ctx, core) {
  try {
    if (typeof document.addEventListener === "function") {
      document.addEventListener("contextmenu", seMenuContextMenu, true);
      document.addEventListener("pointerdown", seMenuPointerDown, true);
      document.addEventListener("pointermove", seMenuPointerMove, true);
      document.addEventListener("pointerup", seMenuPointerUp, true);
      document.addEventListener("pointercancel", seMenuPointerCancel, true);
      document.addEventListener("touchstart", seMenuTouchStart, { capture: true, passive: true });
      /* touchend must be non-passive to cancel the compatibility mouse chain. */
      document.addEventListener("touchend", seMenuTouchEnd, { capture: true, passive: false });
      document.addEventListener("mousedown", seMenuMouseDown, true);
      document.addEventListener("mouseup", seMenuMouseUp, true);
      document.addEventListener("scroll", seMenuScroll, { capture: true, passive: true });
      document.addEventListener("pointerdown", seFuncOutsideDown, true);
      document.addEventListener("touchstart", seFuncOutsideDown, { capture: true, passive: true });
    }
  } catch {
    // A frozen document must not break boot; the pill still renders (no menu).
  }
  return function disposeMenuCapture() {
    try {
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("contextmenu", seMenuContextMenu, true);
        document.removeEventListener("pointerdown", seMenuPointerDown, true);
        document.removeEventListener("pointermove", seMenuPointerMove, true);
        document.removeEventListener("pointerup", seMenuPointerUp, true);
        document.removeEventListener("pointercancel", seMenuPointerCancel, true);
        document.removeEventListener("touchstart", seMenuTouchStart, true);
        document.removeEventListener("touchend", seMenuTouchEnd, true);
        document.removeEventListener("mousedown", seMenuMouseDown, true);
        document.removeEventListener("mouseup", seMenuMouseUp, true);
        document.removeEventListener("scroll", seMenuScroll, true);
        document.removeEventListener("pointerdown", seFuncOutsideDown, true);
        document.removeEventListener("touchstart", seFuncOutsideDown, true);
        seFuncHide();
      }
    } catch (e) {
      /* Listener cleanup is best-effort. */
    }
    /* Cancel long-press timers and release guards so an unloaded generation
     * cannot open a menu or consume a later generation's normal click. */
    seMenuLpCancel();
    seMenuReleaseDisarm();
  };
}

/* Reveal the active conversation after a real mobile sidebar expansion. The
 * host switches the body-level `.bt-leftcol[data-left]` portal between
 * hidden/rail/drawer/open without restoring roster scroll. Cover both reveal
 * paths: a data-left transition, and removal/reinsertion of the whole column
 * with data-left still "rail". First-load insertion and ordinary scrolling do
 * not trigger reveal, and expanded-state interaction otherwise stays native. */
function seMaybeScrollToCurrent(core, records) {
  if (core.stopped || !records) return;
  const collapsed = { hidden: true, rail: true };
  const expanded = { open: true, drawer: true };
  let didExpand = false;
  /* Path A: a collapsed-to-expanded data-left transition. */
  for (const rec of records) {
    if (rec.type !== "attributes" || rec.attributeName !== "data-left") continue;
    const el = rec.target;
    if (!el || typeof el.getAttribute !== "function") continue;
    if (!el.classList || !el.classList.contains("bt-leftcol")) continue;
    if (collapsed[rec.oldValue] && expanded[el.getAttribute("data-left")]) {
      didExpand = true;
      break;
    }
  }
  /* Path B: leftcol removed on hide and reinserted on expand. The records can
   * share a batch in either order, so collect both signals before pairing them.
   * A real removal latches leftcolHidden until its matching insertion; an
   * elapsed-time window would incorrectly depend on how long the user paused. */
  if (!didExpand) {
    const isLeftcol = (n) => {
      if (!n || n.nodeType !== 1) return false;
      if (n.classList && n.classList.contains("bt-leftcol")) return true;
      return !!(n.querySelector && n.querySelector(".bt-leftcol"));
    };
    let removed = false, added = false;
    for (const rec of records) {
      if (rec.type !== "childList") continue;
      for (const n of rec.removedNodes) if (isLeftcol(n)) { removed = true; break; }
      for (const n of rec.addedNodes) if (isLeftcol(n)) { added = true; break; }
      if (removed && added) break;
    }
    /* Consume the flag only on a genuine add that follows a latched hide.
     * An add with no prior remove (first load / unrelated re-mount) leaves
     * the false flag alone, so it cannot reveal by itself. */
    if (removed) core.leftcolHidden = true;
    if (added && core.leftcolHidden) {
      didExpand = true;
      core.leftcolHidden = false;
    }
  }
  if (!didExpand) return;
  /* Match common reveal-active behavior: use block:nearest and skip when the
   * active row is already fully inside the list viewport. */
  const revealOnce = () => {
    if (core.stopped) return;
    try {
      /* Prefer the expanded (non-rail) list; the user path leaves data-left
       * at "rail", so fall back to the portal's .bt-list (the actual scroll
       * container) rather than silently finding nothing. */
      const list = document.querySelector(".bt-side:not(.bt-rail)>.bt-list")
        || document.querySelector(".bt-leftcol .bt-list");
      if (!list) return;
      const current = list.querySelector('[aria-current="page"]');
      if (!current || typeof current.scrollIntoView !== "function") return;
      const row = current.getBoundingClientRect();
      const view = list.getBoundingClientRect();
      if (row.top >= view.top - 1 && row.bottom <= view.bottom + 1) return;
      current.scrollIntoView({ block: "nearest" });
    } catch {
      /* Best effort: a mid-transition DOM must never break the host. */
    }
  };
  const reveal = () => {
    let userScrolled = false;
    const onUserScroll = () => { userScrolled = true; };
    /* A real wheel/touch gesture means the user took over scrolling. Only
     * these fire on user intent — our own scrollIntoView emits `scroll`, not
     * wheel/touchmove — so cancel the pending post-settle checks and never
     * yank the user back to the active row after they scrolled away. */
    try {
      document.addEventListener("wheel", onUserScroll, { capture: true, passive: true });
      document.addEventListener("touchmove", onUserScroll, { capture: true, passive: true });
    } catch {}
    const guardedReveal = () => { if (!userScrolled) revealOnce(); };
    revealOnce();
    setTimeout(guardedReveal, 300);
    setTimeout(() => {
      guardedReveal();
      try {
        document.removeEventListener("wheel", onUserScroll, true);
        document.removeEventListener("touchmove", onUserScroll, true);
      } catch {}
    }, 1100);
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(reveal);
  else setTimeout(reveal, 0);
}

/* Observe host DOM changes and coalesce them into render-aligned passes. */
function seSetupObserver(ctx, core) {
  let pendingRecords = [];
  let observerFrame = null;
  try {
    /* Buffer records and process at most one batch per frame. This avoids a
     * full filter/touch scan for every observer callback during streaming DOM
     * bursts, while delaying mutation handling by no more than one frame. */
    const runObserverPass = () => {
      observerFrame = null;
      const records = pendingRecords;
      pendingRecords = [];
      seSpringDrainPending();  // Animate pills created by host reconciliation.
      seMaybeScrollToCurrent(core, records);
      /* Writes to plugin-injected nodes echo through this observer. Drop them
       * before scheduling to avoid a self-sustaining pass loop. Host rows are
       * deliberately retained because they carry unread signals. */
      var hostRecords = records.filter(function (r) { return !recIsOwnMutation(r); });
      if (!hostRecords.length) return;
      if (mutationTouchesUnread(hostRecords)) core.runNow();
      else core.schedule();
    };
    core.observer = new MutationObserver((records) => {
      for (let i = 0; i < records.length; i++) pendingRecords.push(records[i]);
      if (observerFrame !== null) return;
      if (typeof requestAnimationFrame === "function") {
        observerFrame = requestAnimationFrame(runObserverPass);
      } else {
        runObserverPass();
      }
    });
    /* Keep the pending frame handle in closure scope for teardown. */
    core.cancelObserverFrame = () => {
      if (observerFrame !== null && typeof cancelAnimationFrame === "function") {
        try { cancelAnimationFrame(observerFrame); } catch (e) {}
      }
      observerFrame = null;
      pendingRecords = [];
    };
    const start = () => {
      if (core.stopped || !core.observer) return;
      if (!document.body) {
        core.timer = setTimeout(start, 120);
        return;
      }
      core.observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["title", "lang", "class", "aria-label", "data-state", "data-left"],
        attributeOldValue: true,
      });
    };
    start();
  } catch {
    // Observer failure must not break the app's own boot; the first pass ran.
  }
  return function disposeObserver() {
    try {
      if (core.observer) core.observer.disconnect();
    } catch (e) {}
    core.observer = null;
    /* Cancel pending observer work and discard its buffered records. */
    try { if (core.cancelObserverFrame) core.cancelObserverFrame(); } catch (e2) {}
    core.cancelObserverFrame = null;
    if (core.timer !== null) clearTimeout(core.timer);
    core.timer = null;
    if (core.holdTimer !== null) clearTimeout(core.holdTimer);
    core.holdTimer = null;
  };
}

/* Tear down singleton state and plugin-owned DOM in reverse ownership order:
 * ranking clears inline orders, the pill layer releases its listeners, and only
 * the final live fibre performs a whole-page cleanup. */
function seTeardownDom(core) {
  /* Idempotently cancel long-press state after listener teardown. */
  try { seMenuLpCancel(); } catch (e) {}
  try { seMenuReleaseDisarm(); } catch (e) {}
  /* Remove the editor and restore the host's beginSectionRename function. */
  try { seRenameHookRestore(); } catch (e) {}
  /* r49-d: 快捷滚动钮完整清理（监听器/观察器/本世代节点/模块态）。 */
  try { seScrollJumpDispose(); } catch (eSj) {}
  /* 升级提示 pill 清理（layer/pill/模块态）。 */
  try { seUpdDispose(); } catch (eUpd) {}
  /* Focus Float 浮层清理（layer/RO/rAF/模块态）。 */
  try { seFocusFloatDispose(); } catch (eFf) {}
  if (window.__SE_SPRING_ACTIVE__) delete window.__SE_SPRING_ACTIVE__;
  if (window.__SE_SPRING_PENDING__) delete window.__SE_SPRING_PENDING__;
  /* Cancel optimistic animations; their map entries do not cross generations. */
  try {
    for (var ok in seSpringOpt) {
      if (Object.prototype.hasOwnProperty.call(seSpringOpt, ok)) {
        try { seSpringOpt[ok].anim.cancel(); } catch (eO) {}
      }
    }
  } catch (eO2) {}
  seSpringOpt = Object.create(null);
  if (liveFibres() === 0) requestUnreadPass = null;
  try {
    // Ranking first: it only clears inline orders, it never removes nodes.
    // PILL LAYER teardown first: own pills, the overlay and its listeners.
    disposePillLayer();
    // Only this generation's leftovers. A replacement fibre that started
    // before this disposer ran owns the DOM that is on the page now, so a
    // blanket sweep would take its pills and its settings row with it.
    for (const pill of document.querySelectorAll("[" + PILL_ATTR + "]")) {
      if (pill.__tpFibre === FIBRE) pill.remove();
    }
    for (const row of document.querySelectorAll("[" + SWITCH_ATTR + "]")) {
      if (row.__tpFibre === FIBRE) row.remove();
    }
    // When the last fibre leaves, the toggle chip goes too (same ownership
    // rule as the rows above: a live replacement fibre has already stamped
    // its own). Settings-row stripping happens in the pass loop now.
    if (liveFibres() === 0) {
      // Restore the host animate() wrapper after the final fibre leaves.
      seRemoveFlipHook();
      for (const row of document.querySelectorAll("[" + SWITCH_ATTR + "]")) {
        row.remove();
      }
      for (const row of document.querySelectorAll("[" + ROW_ATTR + "]")) {
        row.removeAttribute(ROW_ATTR);
      }
      for (const row of document.querySelectorAll("[" + ASK_PLACED_ATTR + "]")) {
        row.removeAttribute(ASK_PLACED_ATTR);
      }
      // Restore native folded pills to empty bars on final teardown.
      for (const pill of document.querySelectorAll(".bt-rail-sec-pill[" + SE_PILL_ATTR + "]")) {
        // textContent="" drops every injected child at once: the .se-pill-label.
        pill.textContent = "";
        pill.removeAttribute(SE_PILL_ATTR);
      }
      // Remove generated section-color and wide-dot override stylesheets.
      seDropColorRules();
      for (const dot of document.querySelectorAll(".bt-sec-dot[data-se-hex]")) {
        dot.remove();
      }
      // Restore native host ink for any wide dots overridden by this fibre.
      for (const tag of document.querySelectorAll('style[data-se-wide-dot-rules="' + STYLE_MARK + '"]')) {
        if (tag.__seWideDotRulesOwner === FIBRE) tag.remove();
      }
      // Remove aggregate status badges, their overlay, and event bindings.
      for (const agg of document.querySelectorAll(".se-sec-agg")) {
        agg.remove();
      }
      try { seSecAggUnbindEvents(); } catch (eAgg) {}
      for (const aggLayer of document.querySelectorAll(".se-agg-layer")) {
        aggLayer.remove();
      }
      // Remove generated wave separators.
      for (const wave of document.querySelectorAll("[" + WAVE_ATTR + "]")) {
        wave.remove();
      }
      // Restore the expanded sidebar's native ungrouped ordering.
      for (const ung of document.querySelectorAll("[" + SE_WIDE_UNG_ATTR + "]")) {
        if (ung.style) ung.style.order = "";
        ung.removeAttribute(SE_WIDE_UNG_ATTR);
      }
      // Remove focus-mode section hiding, tray, and quiet flags.
      try { seFocusTeardown(); } catch (eFocus) {}
    }
    if (core.styleTag && core.styleTag.parentNode) core.styleTag.remove();
    // Only the last fibre out clears the accessor; a newer fibre may have
    // installed its own copy before this disposer ran.
    if (liveFibres() === 0 && window.__DSH_TITLE_PILL_STATE__ === __DSH_TITLE_PILL_STATE__) {
      delete window.__DSH_TITLE_PILL_STATE__;
    }
  } catch {
    // Teardown is best-effort: a half-removed page must not throw.
  }
  core.styleTag = null;
}

function apply(ctx) {
  bumpFibres(1);
  seInstallFlipHook();
  const core = seNewPassCore();
  /* Expose the pass scheduler to segments such as syncPills. */
  requestUnreadPass = core.requestUnreadPass;

  const disposers = [];
  for (const entry of SE_REGISTRARS) {
    try {
      const dispose = entry[1](ctx, core);
      if (typeof dispose === "function") disposers.push(dispose);
    } catch (e) {
      seSetupFail(entry[0], e);
    }
  }

  return function dispose() {
    if (core.stopped) return;
    core.stopped = true;
    bumpFibres(-1);
    /* Dispose in reverse registration order. */
    for (let i = disposers.length - 1; i >= 0; i--) {
      try {
        disposers[i]();
      } catch (e) {
        seSetupFail("dispose#" + i, e);
      }
    }
    disposers.length = 0;
    try {
      seTeardownDom(core);
    } catch (e) {
      seSetupFail("teardown", e);
    }
  };
}
/* One-shot sidebar section layout apply (rename / create / colour / order /
 * collapse / delete) driven by a plan document, executed inside the browser
 * session so it can use the cookie-authenticated /api/bot channel.
 *
 * The four operations the Bot tools cannot reach live here: saveSection
 * (rename, colour, collapsed), reorderSections, deleteSection. Moving groups
 * between sections is NOT done here (Bot tools own it).
 *
 * Entry points, in the order of least surprise:
 *   ?se-apply=1     run on load
 *   ?se-apply=dry   print the planned steps and write nothing
 *   window.__seSectionApply({dry:true})  run on demand from the console
 *
 * Idempotent by construction: a step whose target state already holds becomes
 * `skipped` and writes nothing, so a second run is inert. A step that cannot
 * be performed safely (both names present, deleting a section that still holds
 * entries) is recorded as `blocked` and never guessed at. One failing step does
 * not abort the batch: every step records its own outcome, and the final state
 * is re-read so the report shows what the host actually holds. */

var SE_APPLY_PLAN = {
  schema: "dsb-sidebar-apply/v1",
  renames: [
    { from: "DSH 框架与团队", to: "DSH 框架与插件", sectionId: "sec-d326802d" },
    { from: "Mac 基建与值守", to: "Mac 本机与网络", sectionId: "sec-9609e20c" },
    { from: "Plane", to: "Plane 与落板留痕", sectionId: "sec-db4d456c" },
    { from: "产品交付与对外", to: "产品与仓库交付", sectionId: "sec-591a03f3" },
  ],
  order: [
    "DSH 框架与插件", "中转站与模型", "端侧设备与账号风控", "产品与仓库交付",
    "知识与规范", "Mac 本机与网络", "Plane 与落板留痕", "归档·已收口",
  ],
  collapse: ["Mac 本机与网络", "Plane 与落板留痕", "归档·已收口"],
  createIfMissing: ["端侧设备与账号风控", "归档·已收口"],
  colors: { 端侧设备与账号风控: "green" },
  delete: [{ name: "self-repo", onlyIfEmpty: true }],
};

var SE_APPLY_KEY = "dsb-sidebar-enhance:apply-result";

/* One /api/bot call. The host answers 200 with {ok:true,value} or
 * {ok:false,code,error}; an HTTP-level 401 means the cookie is gone and the
 * caller must reload the page rather than retry in a loop. */
function seApplyCall(endpoint, payload) {
  return fetch("/api/bot", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: endpoint, payload: payload || {} }),
  }).then(function (res) {
    return res.text().then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) {}
      if (data === null) {
        throw new Error(endpoint + ": HTTP " + res.status + " " + String(text).slice(0, 160));
      }
      if (data.ok !== true) {
        var detail = data.error || data.code || "not-ok";
        throw new Error(endpoint + ": " + String(detail));
      }
      return data.value;
    });
  });
}

function seApplyFind(sections, name) {
  var want = String(name || "").trim();
  for (var i = 0; i < sections.length; i++) {
    if (String(sections[i].name || "").trim() === want) return sections[i];
  }
  return null;
}

function seApplySectionId(sections, name) {
  var hit = seApplyFind(sections, name);
  return hit ? hit.id : null;
}

/* Count the entries a section still holds, so delete never silently orphans
 * groups or Bots. */
function seApplyInUse(state, sectionId) {
  var total = 0;
  var names = [];
  var maps = [state.rooms, state.bots, state.agents];
  for (var m = 0; m < maps.length; m++) {
    var map = maps[m] || {};
    for (var key in map) {
      if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
      var entry = map[key];
      if (entry && entry.sectionId === sectionId) {
        total += 1;
        if (entry.name) names.push(entry.name);
      }
    }
  }
  return { total: total, names: names };
}

/* Turn the plan into a step list against the current state. Pure: no writes,
 * so `dry` and the real run plan identically. `kinds` limits the batch to one
 * phase, because the host assigns ids to new sections: order and delete are
 * planned from a state read AFTER the creates have landed. */
function seApplyPlanSteps(state, plan, kinds) {
  var sections = (state.sections || []).slice();
  var steps = [];

  var want = kinds ? function (k) { return kinds.indexOf(k) >= 0; } : function () { return true; };

  if (want("rename")) for (var i = 0; i < plan.renames.length; i++) {
    var ren = plan.renames[i];
    var from = seApplyFind(sections, ren.from);
    var to = seApplyFind(sections, ren.to);
    if (to && !from) {
      steps.push({ kind: "rename", label: ren.to, outcome: "skip", why: "already named " + ren.to });
    } else if (from && to && from.id !== to.id) {
      steps.push({ kind: "rename", label: ren.from, outcome: "blocked", why: "both " + ren.from + " and " + ren.to + " exist" });
    } else if (!from) {
      steps.push({ kind: "rename", label: ren.from, outcome: "skip", why: "no section named " + ren.from });
    } else {
      steps.push({ kind: "rename", label: ren.from + " -> " + ren.to, id: from.id, name: ren.to });
    }
  }

  if (want("create")) for (var c = 0; c < plan.createIfMissing.length; c++) {
    var cn = plan.createIfMissing[c];
    var found = seApplyFind(sections, cn);
    if (found) steps.push({ kind: "create", label: cn, outcome: "skip", why: "exists" });
    else steps.push({ kind: "create", label: cn, name: cn });
  }

  var colorNames = want("color") ? Object.keys(plan.colors || {}) : [];
  for (var k = 0; k < colorNames.length; k++) {
    var colorName = colorNames[k];
    var wantColor = plan.colors[colorName];
    var sec = seApplyFind(sections, colorName);
    if (!sec) steps.push({ kind: "color", label: colorName, outcome: "skip", why: "section not present yet" });
    else if (sec.color === wantColor) steps.push({ kind: "color", label: colorName, outcome: "skip", why: "already " + wantColor });
    else steps.push({ kind: "color", label: colorName, id: sec.id, color: wantColor });
  }

  /* Order only when every planned name resolves: a partial order would leave
   * the unnamed sections in an arbitrary place. */
  if (want("order")) {
  var orderIds = [];
  var missingOrder = [];
  for (var o = 0; o < plan.order.length; o++) {
    var oid = seApplySectionId(sections, plan.order[o]);
    if (oid === null) missingOrder.push(plan.order[o]);
    else orderIds.push(oid);
  }
  if (missingOrder.length) {
    steps.push({ kind: "order", label: "section order", outcome: "blocked", why: "unknown section(s): " + missingOrder.join(", ") });
  } else {
    var already = sections.length === orderIds.length && sections.every(function (sec, idx) { return sec.id === orderIds[idx]; });
    if (already) steps.push({ kind: "order", label: "section order", outcome: "skip", why: "already in planned order" });
    else steps.push({ kind: "order", label: "section order", ids: orderIds, expected: plan.order.slice() });
  }
  }

  if (want("collapse")) for (var f = 0; f < plan.collapse.length; f++) {
    var foldName = plan.collapse[f];
    var fold = seApplyFind(sections, foldName);
    if (!fold) steps.push({ kind: "collapse", label: foldName, outcome: "skip", why: "section not present yet" });
    else if (fold.collapsed === true) steps.push({ kind: "collapse", label: foldName, outcome: "skip", why: "already collapsed" });
    else steps.push({ kind: "collapse", label: foldName, id: fold.id });
  }

  if (want("delete")) for (var d = 0; d < plan.delete.length; d++) {
    var del = plan.delete[d];
    var delSec = seApplyFind(sections, del.name);
    if (!delSec) {
      steps.push({ kind: "delete", label: del.name, outcome: "skip", why: "not present" });
      continue;
    }
    if (del.onlyIfEmpty !== false) {
      var use = seApplyInUse(state, delSec.id);
      if (use.total > 0) {
        steps.push({ kind: "delete", label: del.name, outcome: "blocked", why: "still holds " + use.total + " entr(ies): " + use.names.slice(0, 4).join(", ") });
        continue;
      }
    }
    steps.push({ kind: "delete", label: del.name, id: delSec.id });
  }

  return steps;
}

function seApplyRunStep(step) {
  if (step.kind === "rename") return seApplyCall("section-save", { id: step.id, name: step.name });
  if (step.kind === "create") return seApplyCall("section-save", { name: step.name });
  if (step.kind === "color") return seApplyCall("section-save", { id: step.id, color: step.color });
  if (step.kind === "collapse") return seApplyCall("section-save", { id: step.id, collapsed: true });
  if (step.kind === "order") return seApplyCall("section-order", { ids: step.ids });
  if (step.kind === "delete") return seApplyCall("section-delete", { id: step.id });
  return Promise.reject(new Error("unknown step kind " + step.kind));
}

function seApplySummarise(run, finalState) {
  var out = { done: [], skipped: [], blocked: [], failed: [] };
  for (var i = 0; i < run.length; i++) {
    var r = run[i];
    if (r.outcome === "done") out.done.push(r);
    else if (r.outcome === "skip") out.skipped.push(r);
    else if (r.outcome === "blocked") out.blocked.push(r);
    else out.failed.push(r);
  }
  var sections = (finalState && finalState.sections) || [];
  return {
    ok: out.failed.length === 0 && out.blocked.length === 0,
    done: out.done.length,
    skipped: out.skipped.length,
    blocked: out.blocked.length,
    failed: out.failed.length,
    steps: run,
    final: sections.map(function (sec) {
      return { id: sec.id, name: sec.name, color: sec.color || null, collapsed: sec.collapsed === true };
    }),
  };
}

/* Run the plan. Resolves with the report; never throws for a step failure, so
 * the caller always gets the whole picture. */
function seApplyExecute(options) {
  var opts = options || {};
  var plan = opts.plan || SE_APPLY_PLAN;
  var dry = opts.dry === true || (opts.dry === undefined && /[?&]se-apply=dry\b/.test(location.search));
  var run = [];

  /* Phase A: rename and create — sections the plan already knows by name. */
  var PHASE_A = ["rename", "create"];
  /* Phase B: colour, collapse, order and delete — all of these must see the
   * names (and the ids the host assigned) as Phase A left them. */
  var PHASE_B = ["color", "collapse", "order", "delete"];

  function runPhase(state, kinds) {
    var steps = seApplyPlanSteps(state, plan, kinds);
    var chain = Promise.resolve();
    steps.forEach(function (step) {
      chain = chain.then(function () {
        if (step.outcome === "skip" || step.outcome === "blocked") {
          run.push(step);
          return null;
        }
        return seApplyRunStep(step).then(function () {
          step.outcome = "done";
        }, function (err) {
          step.outcome = "failed";
          step.error = String((err && err.message) || err);
        }).then(function () {
          run.push(step);
        });
      });
    });
    return chain;
  }

  return seApplyCall("state", {}).then(function (state) {
    var previewA = seApplyPlanSteps(state, plan, PHASE_A);
    var previewB = seApplyPlanSteps(state, plan, PHASE_B);
    if (dry) {
      var preview = seApplySummarise(previewA.concat(previewB), state);
      preview.dry = true;
      preview.note = "dry run: order/delete are planned against the current state, so they may read blocked until creates land";
      return preview;
    }
    return runPhase(state, PHASE_A)
      .then(function () { return seApplyCall("state", {}); })
      .then(function (state2) { return runPhase(state2, PHASE_B); })
      .then(function () { return seApplyCall("state", {}).then(function (fresh) { return seApplySummarise(run, fresh); },
                                                         function () { return seApplySummarise(run, state); }); });
  }).then(function (report) {
    try { window.__SE_APPLY__ = report; } catch (e) {}
    try { localStorage.setItem(SE_APPLY_KEY, JSON.stringify(report)); } catch (e) {}
    try {
      if (typeof console !== "undefined" && console.table) {
        console.table(report.steps.map(function (s) {
          return { kind: s.kind, label: s.label, outcome: s.outcome, why: s.why || "", error: s.error || "" };
        }));
      }
      console.log("[sidebar-enhance] section apply:", report.ok ? "OK" : "NOT OK", report);
    } catch (e) {}
    return report;
  });
}

try { window.__seSectionApply = seApplyExecute; } catch (e) {}

/* Load-time trigger, opt-in only: never touch layout behind the user's back. */
try {
  if (/[?&]se-apply(=|&|$)/.test(location.search)) {
    var seApplyDelay = /[?&]se-apply=dry\b/.test(location.search) ? 400 : 1200;
    setTimeout(function () {
      seApplyExecute().catch(function (err) {
        try { console.error("[sidebar-enhance] section apply failed:", err); } catch (e) {}
      });
    }, seApplyDelay);
  }
} catch (e) {}
module.exports = {
  apply,
  readState,
  stripSwitchRows,
  syncPills,
  disposePillLayer,
  __DSH_TITLE_PILL_STATE__,
  STATE_KEY,
  // `inject` lists Cordis services required by the client, independently of
  // package.json's dsh.client.inject package declarations.
  inject: ["slots"],
  rankCore,
  tierOf,
  tierOf2,
  readEnabled: rankReadEnabled,
  writeEnabled: rankWriteEnabled,
  ENABLED_KEY: RANK_ENABLED_KEY,
  CHANGE_EVENT: RANK_CHANGE_EVENT,
  seFocusCompute,
  seFocusReadHiddenIds,
  seFocusWriteHiddenIds,
  seFocusHideSection,
  seFocusShowSection,
  seFocusShowAllSections,
  seFocusReadSuppressUnread,
  seFocusWriteSuppressUnread,
  SE_HIDDEN_SECS_KEY,
  SE_SUPPRESS_UNREAD_KEY,
  seFocusFloatReadEnabled,
  seFocusFloatReadRooms,
  seFocusFloatReadHeight,
  seFocusFloatWriteHeight,
  seFocusFloatRestoreAll,
  SE_FOCUS_FLOAT_ENABLED_KEY,
  SE_FOCUS_FLOAT_ROOMS_KEY,
  SE_FOCUS_FLOAT_HEIGHT_KEY,
};

		return module.exports;
	}
});
