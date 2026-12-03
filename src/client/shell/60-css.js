// @segment: shell-css
/* Shell-owned stylesheet: the settings page frame, its tab strip, and the
 * Components rows. Injected once per page and refcounted across HMR
 * generations, because a replacement fibre starts before the outgoing
 * disposer runs. */
var ADDONS_STYLE_MARK = "dsbot-addons/shell";
var ADDONS_STYLE_COUNT_KEY = "__dsbotAddonsShellStyles";

var ADDONS_SHELL_CSS = [
  ".se-addon-page{display:flex;flex-direction:column;gap:16px}",
  ".se-addon-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l2,#e5e7eb);padding-bottom:0;margin-bottom:2px}",
  ".se-addon-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);" +
    "font:inherit;font-size:13px;line-height:1.4;padding:7px 12px 9px;border-radius:8px 8px 0 0;cursor:pointer;" +
    "position:relative;white-space:nowrap;transition:color 120ms ease,background 120ms ease}",
  ".se-addon-tab:hover{color:var(--dsw-alias-label-primary,#111827);background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08))}",
  ".se-addon-tab-on{color:var(--dsw-alias-label-primary,#111827);font-weight:600}",
  ".se-addon-tab-on::after{content:\"\";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;" +
    "background:var(--dsw-alias-brand-primary,#e6e8eb)}",
  ".se-addon-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#e6e8eb);outline-offset:-2px}",
  ".se-addon-stack{display:flex;flex-direction:column;gap:16px}",
  ".se-addon-card{background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l2,#e5e7eb);" +
    "border-radius:12px;padding:16px 20px;box-sizing:border-box}",
  ".se-addon-card-head{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary,#111827);margin-bottom:4px}",
  ".se-addon-intro{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#8b93a1);margin-bottom:6px}",
  ".se-addon-row{display:flex;align-items:center;gap:16px;padding:14px 0;border-top:1px solid var(--dsw-alias-border-l2,#e5e7eb)}",
  ".se-addon-row-main{flex:1;min-width:0}",
  ".se-addon-name-row{display:flex;align-items:center;gap:8px}",
  ".se-addon-name{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#111827)}",
  ".se-addon-state{font-size:11px;line-height:1.4;padding:1px 6px;border-radius:999px;" +
    "background:rgba(127,127,127,.12);color:var(--dsw-alias-label-tertiary,#8b93a1)}",
  ".se-addon-state-on{color:#1a7f37;background:rgba(26,127,55,.1)}",
  ".se-addon-state-host{color:#9a3412;background:rgba(154,52,18,.12)}",
  ".se-addon-desc{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary,#6b7280);margin-top:3px}",
  ".se-addon-entry{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#8b93a1);margin-top:4px}",
  ".se-addon-error{font-size:12px;line-height:1.5;color:#b42318;background:rgba(180,35,24,.08);" +
    "border-radius:8px;padding:6px 10px;margin:6px 0}",
  ".se-addon-switch{box-sizing:border-box;flex-shrink:0;width:36px;height:20px;padding:2px;border:0;border-radius:999px;" +
    "position:relative;cursor:pointer;font:inherit;background:var(--dsw-alias-border-l3,#3a3f46);transition:background 120ms ease}",
  ".se-addon-switch-on{background:var(--dsw-alias-brand-primary,#e6e8eb)}",
  ".se-addon-switch:disabled{opacity:.6;cursor:default}",
  ".se-addon-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;" +
    "background:var(--dsw-alias-switch-thumb,#8b9198);transition:transform 120ms ease}",
  ".se-addon-switch-on .se-addon-switch-thumb{background:var(--dsw-alias-label-primary-foreground,#0f1115);transform:translateX(16px)}",
  ".se-addon-off{display:flex;flex-direction:column;align-items:flex-start;gap:6px}",
  ".se-addon-link{appearance:none;border:1px solid var(--dsw-alias-border-l3,#3a3f46);background:transparent;color:inherit;" +
    "font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;cursor:pointer;margin-top:6px}",
].join("\n");

/**
 * Acquire the stylesheet for this generation. The refcount lives on window so
 * a replacement fibre that reused the tag keeps it while the outgoing
 * disposer releases its own claim.
 */
function addonsAcquireStyles() {
  try {
    if (typeof document === "undefined" || !document.head) return null;
    var count = typeof window[ADDONS_STYLE_COUNT_KEY] === "number" ? window[ADDONS_STYLE_COUNT_KEY] : 0;
    var tag = document.querySelector('style[data-dsbot-addons-shell="' + ADDONS_STYLE_MARK + '"]');
    if (!tag) {
      tag = document.createElement("style");
      tag.setAttribute("data-dsbot-addons-shell", ADDONS_STYLE_MARK);
      tag.textContent = ADDONS_SHELL_CSS;
      document.head.appendChild(tag);
    }
    window[ADDONS_STYLE_COUNT_KEY] = count + 1;
    return tag;
  } catch (e) {
    return null;
  }
}

function addonsReleaseStyles() {
  try {
    if (typeof document === "undefined") return;
    var count = typeof window[ADDONS_STYLE_COUNT_KEY] === "number" ? window[ADDONS_STYLE_COUNT_KEY] : 0;
    if (count > 1) {
      window[ADDONS_STYLE_COUNT_KEY] = count - 1;
      return;
    }
    window[ADDONS_STYLE_COUNT_KEY] = 0;
    var tag = document.querySelector('style[data-dsbot-addons-shell="' + ADDONS_STYLE_MARK + '"]');
    if (tag && tag.parentNode) tag.parentNode.removeChild(tag);
  } catch (e) {
    // Style cleanup is best-effort during host teardown.
  }
}
