// @segment: header
// Browser source segments are concatenated by the repository build script into
// one dsbot-addons factory section; this component runs inside its own closure.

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
/** Workspace Lens capsule & popover stamped by 72-workspace-lens. */
const SE_LENS_PILL_ATTR = "data-se-lens-pill";
const SE_LENS_MENU_ATTR = "data-se-lens-menu";
/** Signal-only collapse curtain markers stamped by 73-collapse-curtain. */
const SE_CURTAIN_HIDDEN_ATTR = "data-se-curtain-hidden";
const SE_CURTAIN_EMPTY_ATTR = "data-se-curtain-empty";
const SE_CURTAIN_UNCHAIN_ATTR = "data-se-curtain-unchain";
const SE_CURTAIN_DIVIDER_ATTR = "data-se-curtain-divider";
const SE_CURTAIN_TOGGLE_ATTR = "data-se-curtain-toggle";
/** Menu top-right icon flyout & Room Peek card stamped by 82-menu-flyout-peek. */
const SE_MENU_FLYOUT_ATTR = "data-se-menu-flyout";
const SE_PEEK_CARD_ATTR = "data-se-peek-card";
/** Ambient Drop-to-Room hover target, compose bar & toast stamped by 83-ambient-drop. */
const SE_DROP_OVER_ATTR = "data-se-drop-over";
const SE_DROP_BAR_ATTR = "data-se-drop-bar";
const SE_DROP_TOAST_ATTR = "data-se-drop-toast";
const SE_DROP_ACTIVE_ATTR = "data-se-drop-active";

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
    rec.attributeName === SE_FF_EXTRACTED_ATTR ||
    rec.attributeName === SE_CURTAIN_HIDDEN_ATTR ||
    rec.attributeName === SE_CURTAIN_EMPTY_ATTR ||
    rec.attributeName === SE_CURTAIN_UNCHAIN_ATTR ||
    rec.attributeName === SE_DROP_OVER_ATTR ||
    rec.attributeName === SE_DROP_ACTIVE_ATTR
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
      el.hasAttribute(SE_FOCUS_FLOAT_ATTR) ||
      el.hasAttribute(SE_LENS_PILL_ATTR) ||
      el.hasAttribute(SE_LENS_MENU_ATTR) ||
      el.hasAttribute(SE_CURTAIN_DIVIDER_ATTR) ||
      el.hasAttribute(SE_CURTAIN_TOGGLE_ATTR) ||
      el.hasAttribute(SE_MENU_FLYOUT_ATTR) ||
      el.hasAttribute(SE_PEEK_CARD_ATTR) ||
      el.hasAttribute(SE_DROP_BAR_ATTR) ||
      el.hasAttribute(SE_DROP_TOAST_ATTR)
    )) return true;
    if (el.closest && el.closest("[" + SE_SCROLLJUMP_LAYER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_UPD_LAYER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_HIDDEN_TRAY_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_HIDDEN_POPOVER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_FOCUS_FLOAT_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_LENS_PILL_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_LENS_MENU_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_CURTAIN_DIVIDER_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_CURTAIN_TOGGLE_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_MENU_FLYOUT_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_PEEK_CARD_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_DROP_BAR_ATTR + "]")) return true;
    if (el.closest && el.closest("[" + SE_DROP_TOAST_ATTR + "]")) return true;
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

