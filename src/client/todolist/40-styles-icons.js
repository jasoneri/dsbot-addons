// @segment: 40-styles-icons

    const PLUGIN_CSS = `
/* Anchor to the direct pill child only; an island may contain another pill. */
.bt-head > .bt-island,.bt-head > .bt-pill{anchor-name:--tdl-pill!important}
[${BTN_ATTR}]{pointer-events:auto;-webkit-app-region:no-drag}
[${BTN_ATTR}]{
  position:absolute;z-index:30;display:flex;align-items:center;justify-content:center;
  position-anchor:--tdl-pill!important;left:auto!important;
  right:calc(anchor(--tdl-pill left) - 10px)!important;top:calc(anchor(--tdl-pill bottom) - 10px)!important;
  margin:0!important;
  width:24px;height:24px;padding:0;box-sizing:border-box;
  border:.5px solid var(--bt-glass-rim);border-radius:5px;
  background:var(--bt-glass-bg);color:var(--bt-ink);
  -webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);
  box-shadow:var(--bt-glass-shadow);cursor:pointer;
   transition:background-color .12s ease,opacity .18s ease;
  animation:tdl-fly .22s cubic-bezier(.2,.8,.2,1) both;
}
[${BTN_ATTR}]:hover{background:var(--bt-hover)}

[${BTN_ATTR}]:active{transform:scale(.94)}
[${BTN_ATTR}]:focus-visible{outline:2px solid var(--bt-accent);outline-offset:2px}
[${BTN_ATTR}] svg{width:15px;height:15px;display:block;animation:tdl-fly-svg .22s cubic-bezier(.2,.8,.2,1) both}
[${BTN_ATTR}] .tdl-entry-spin{display:none;width:13px;height:13px;color:var(--bt-accent)}
[${BTN_ATTR}][data-capturing]{border-color:color-mix(in srgb,var(--bt-accent) 55%,var(--bt-glass-rim));cursor:progress}
[${BTN_ATTR}][data-capturing] svg,[${BTN_ATTR}][data-capturing] .tdl-count{display:none}
[${BTN_ATTR}][data-capturing] .tdl-entry-spin{display:block}
@keyframes tdl-fly{from{opacity:0}to{opacity:1}}
@keyframes tdl-fly-svg{from{opacity:0;transform:translate(-8px,-4px) scale(.85)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){[${BTN_ATTR}]{animation:none;transition:none}[${BTN_ATTR}] svg{animation:none}}
/* Keep the hidden entry mounted so its CSS anchor survives panel toggles. */
[${BTN_ATTR}][data-panel-open]{display:none;visibility:hidden;pointer-events:none}

[${BTN_ATTR}]::after{content:"";position:absolute;inset:-5px}

/* Self-contained spinner ring paired with ds-bot's bt-*-spin class whitelist so
   it always renders circular even before lazy host menus mount, while still
   respecting body[data-bt-effects=off] and prefers-reduced-motion. */
.tdl-spin{
  flex:none;display:inline-block;width:14px;height:14px;border-radius:50%;
  border:1.8px solid color-mix(in srgb,var(--bt-ink) 18%,transparent);
  border-top-color:var(--bt-accent);box-sizing:border-box;
  animation:tdl-spin .7s linear infinite;
}
.tdl-spin.bt-loading-spin{width:11px;height:11px;border-width:1.6px}
.tdl-spin.bt-mem-spin{width:13px;height:13px;border-width:1.8px;border-color:color-mix(in srgb,currentColor 26%,transparent);border-top-color:currentColor}
@keyframes tdl-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.tdl-spin{animation-duration:1.8s}}

/* + menu capture item loader alignment and active busy state */
[${MENU_ITEM_ATTR}] .tdl-menu-ico{flex:none;width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;margin:0 1px}
[${MENU_ITEM_ATTR}] .tdl-spin-ico{width:14px;height:14px}
[${MENU_ITEM_ATTR}][data-capturing]{opacity:1!important;color:var(--bt-ink)!important;cursor:progress!important}
[${MENU_ITEM_ATTR}][data-capturing] .bt-menu-label{font-variant-numeric:tabular-nums}


[${PANEL_ATTR}]{
   width:380px;max-height:65vh;box-sizing:border-box;
}
[${PANEL_ATTR}][hidden]{display:none}
@media (prefers-reduced-motion:reduce){[${PANEL_ATTR}]{animation:none}}


.tdl-head{display:flex;align-items:center;gap:6px}
.tdl-scope{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--bt-ink-3);font-size:11px}
.tdl-scope:empty{display:none}
.bt-menu .tdl-head-capture{
  flex:none;width:auto;min-width:0;min-height:0;margin:0 0 0 auto;padding:0 10px 0 8px;
  display:inline-flex;align-items:center;gap:5px;
}
.bt-menu .tdl-head-capture[hidden]{display:none}
.bt-menu .tdl-head-capture[data-capturing]{color:var(--bt-accent)}
.tdl-head-capture-ico{flex:none;width:13px;height:13px;display:inline-flex;align-items:center;justify-content:center}
.tdl-head-capture-ico svg{width:13px;height:13px;margin:0}
.tdl-head-capture-ico .bt-loading-spin{border-top-color:var(--bt-accent)}

/* The banner and the error strip reuse ds-bot's native .bt-plg-banner chrome;
   only the mild tone borders and in-menu button sizing stay local. */
.tdl-banner{display:flex;align-items:center;gap:7px;margin:2px 2px 4px}
.tdl-banner[hidden]{display:none}
.tdl-banner[data-tone="busy"]{border-color:color-mix(in srgb,var(--bt-accent) 36%,transparent)}
.tdl-banner[data-tone="ok"]{border-color:color-mix(in srgb,var(--bt-green,var(--bt-accent)) 38%,transparent)}
.tdl-banner-ico{flex:none;width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:12px}
.tdl-banner[data-tone="busy"] .bt-model-spin{border-top-color:var(--bt-accent)}
.tdl-banner-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.tdl-banner-actions{display:flex;align-items:center;gap:4px;margin-left:auto;flex:none}
.bt-menu .tdl-banner-btn{width:auto;min-width:0;min-height:0;margin:0}
.bt-menu .tdl-banner-x{width:20px;min-width:20px;height:20px;min-height:0;margin:0;justify-content:center;opacity:.7}
.bt-menu .tdl-banner-x:hover{opacity:1}

/* Global toast mounted on document.body, reusing ds-bot's native .bt-toast
   chrome (.bt-toast-text / .bt-toast-link / .bt-icon-btn.bt-toast-close) and
   its data-leaving exit. Only tone colors and stacking stay local. */
.tdl-toast{z-index:2147483600;max-width:min(92vw,520px)}
.tdl-toast[data-tone="ok"] .bt-toast-text::before{background:var(--bt-green,var(--bt-accent))}
.tdl-toast[data-tone="info"] .bt-toast-text::before{background:var(--bt-ink-3)}
.tdl-toast .bt-toast-link{color:var(--bt-accent)}
@media (prefers-reduced-motion:reduce){.tdl-toast[data-leaving]{transition:none}}

[${BTN_ATTR}] .tdl-count{
  position:absolute;right:1px;bottom:0;pointer-events:none;
  font-size:12px;line-height:1;font-variant-numeric:tabular-nums;
   color:var(--bt-ink);
  -webkit-text-stroke:2px var(--bt-accent);
}

.tdl-done-group{flex:0 0 auto;margin-top:2px}
/* The nested selector overrides the host overflow rule without inline styles. */
.tdl-done-group .tdl-done-list{min-height:0;max-height:132px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;border-top:2px solid var(--bt-accent)}

.bt-sec.tdl-done-group[data-collapsed=false] .bt-sec-chev{transform:rotate(-90deg)}


.tdl-del,.tdl-plus{color:var(--bt-ink-2)}
.tdl-del:hover{color:var(--bt-ink)}


.bt-menu .tdl-plus,.bt-menu .tdl-del{
  position:relative;width:28px;min-width:28px;height:28px;min-height:0;flex:0 0 28px;
  padding:0;justify-content:center;box-sizing:border-box;
}

.bt-menu .tdl-plus::after,.bt-menu .tdl-del::after{
  content:"";position:absolute;inset:-3px
}

/* The host's touch media query forces min-height:44px on .bt-menu button;
   every rule below restates min-height:0 so the 24px control stays 24px. */
.bt-menu .tdl-resume{
  position:relative;display:inline-flex;align-items:center;justify-content:center;
  width:24px;min-width:24px;height:24px;min-height:0;flex:0 0 24px;margin:0;padding:0;
  box-sizing:border-box;border:0;border-radius:4px;background:none;
  color:var(--bt-accent);cursor:pointer;
}
.bt-menu .tdl-resume::after{content:"";position:absolute;inset:-4px}
.bt-menu .tdl-resume svg{width:14px;height:14px;display:block;margin:0}
.bt-menu .tdl-resume:hover:not(:disabled){background:var(--bt-hover)}
.bt-menu .tdl-resume:focus-visible{outline:2px solid var(--bt-accent);outline-offset:-2px}
.bt-menu .tdl-resume[data-tdl-ctx="plain"]{color:var(--bt-ink-2)}
.bt-menu .tdl-resume:disabled{color:var(--bt-ink-3);opacity:.5;cursor:default}
.bt-menu .tdl-resume[data-resuming]{color:var(--bt-accent);opacity:1;cursor:progress}
.tdl-resume-ico{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px}
.tdl-resume-ico .bt-mem-spin{width:12px;height:12px;border-width:1.8px}

.tdl-badge[data-kind="pending_decision"]{color:var(--bt-accent);border-color:color-mix(in srgb,var(--bt-accent) 45%,transparent)}
.tdl-badge[data-kind="completed"]{color:var(--bt-ink-3)}
.tdl-badge:empty{display:none}

.tdl-loading{display:flex;align-items:center;gap:8px}
.tdl-loading .bt-model-spin{width:13px;height:13px}
.tdl-row-wrap[data-just-added] .tdl-row{border-radius:6px;animation:tdl-row-flash 2.2s ease-out both}
@keyframes tdl-row-flash{0%{background:color-mix(in srgb,var(--bt-accent) 18%,transparent)}100%{background:transparent}}
@media (prefers-reduced-motion:reduce){.tdl-row-wrap[data-just-added] .tdl-row{animation:none;background:color-mix(in srgb,var(--bt-accent) 10%,transparent)}}

.tdl-error[hidden]{display:none}
.tdl-error .tdl-mark{font-weight:700;flex:none}

.tdl-undo{position:absolute;left:8px;right:8px;bottom:8px;z-index:2;display:flex;align-items:center;justify-content:center;gap:3px;margin:0;padding:6px 10px;color:var(--bt-ink-2);font-size:12px;background:var(--bt-card);border:1px solid var(--bt-line);border-radius:8px}
.tdl-undo[hidden]{display:none}

.bt-menu .tdl-undo-btn{position:relative;width:auto;min-height:0;flex:none;padding:0;border:0;background:none;color:var(--bt-accent);font:inherit;cursor:pointer}
.bt-menu .tdl-undo-btn::after{content:"";position:absolute;inset:-8px}
.tdl-undo-btn:hover{text-decoration:underline}

.tdl-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 0}
.tdl-empty{padding:14px 6px}

.tdl-row{min-height:24px;box-sizing:border-box;gap:6px}

.tdl-check{flex:none;width:18px;height:18px;margin:0;padding:0;cursor:pointer;accent-color:var(--bt-accent)}
.tdl-check:focus-visible{outline:2px solid var(--bt-accent);outline-offset:2px}

.tdl-check-wrap{position:relative;display:inline-flex;align-items:center;flex:none}
.tdl-check-wrap::after{content:"";position:absolute;inset:-3px}
/* The label is a disclosure button; only the expanded textarea edits text. */

.tdl-row-label{
  flex:1 1 auto;min-width:0;padding:2px 0;margin:0;border:0;background:none;
  color:var(--bt-ink);font:inherit;font-size:13px;line-height:19px;
  white-space:pre-line;overflow:hidden;overflow-wrap:anywhere;
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  text-overflow:ellipsis;cursor:pointer;
}
.tdl-row-label:hover{color:var(--bt-ink)}
.tdl-row-label:focus-visible{outline:2px solid var(--bt-accent);outline-offset:2px}
.tdl-row-label.tdl-done{text-decoration:line-through;color:var(--bt-ink-2)}

.tdl-new{display:flex;align-items:center;gap:6px;padding:6px 2px 2px}
.tdl-new input,.tdl-new textarea{flex:1 1 auto;min-width:0}
.tdl-new input::placeholder,.tdl-new textarea::placeholder{color:var(--bt-ink-2)}
.tdl-new input:focus,.tdl-new textarea:focus{outline:none}
/* Override the host textarea minimum height while preserving its visual tokens. */
.bt-menu .tdl-new-area{min-height:0;height:36px;max-height:96px;padding:7px 8px;margin:0;resize:none;
  background:var(--bt-card);border:1px solid var(--bt-line);line-height:20px;text-align:left;overflow-y:hidden;box-shadow:none}
.bt-menu .tdl-new-area:focus,.bt-menu .tdl-new-area:focus-visible{background:var(--bt-card);border-color:var(--bt-line-2);box-shadow:none}

.bt-menu .tdl-new-area:hover:not(:disabled):not(:focus){border-color:var(--bt-line)}

.tdl-expand-row{display:flex;align-items:flex-start;gap:6px;box-sizing:border-box;
  margin:2px 8px 0 0;overflow:hidden;
   max-height:calc(min(60vh,480px) + 300px);
  transition:max-height .18s ease,margin-top .18s ease,opacity .18s ease}

.tdl-expand-body{flex:1 1 auto;min-width:0;margin:0;padding:6px 8px;border:1px solid var(--bt-line);
  border-radius:8px;background:var(--bt-card);box-sizing:border-box;overflow:hidden;
  max-height:calc(min(60vh,480px) + 296px);
  transition:max-height .18s ease,opacity .18s ease,padding-top .18s ease,padding-bottom .18s ease,border-width .18s ease}

.tdl-expand-meta{margin:4px 0 0;font-size:11px;line-height:16px;color:var(--bt-ink-3);
  font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdl-expand-meta[hidden]{display:none}

.tdl-expand-row[data-closed=true]{max-height:0;margin-top:0;opacity:0;pointer-events:none}
.tdl-expand-body[data-closed=true]{max-height:0;margin-top:0;margin-bottom:0;
  padding-top:0;padding-bottom:0;border-width:0;opacity:0;pointer-events:none}
/* Do not put backticks inside this template literal. */

.bt-menu .tdl-expand-jump{position:relative;width:28px;min-width:28px;height:28px;min-height:0;
  flex:0 0 28px;align-self:flex-start;padding:0;justify-content:center;box-sizing:border-box;
  border-radius:4px;background:none;color:var(--bt-ink-2);cursor:pointer}

.bt-menu .tdl-expand-jump svg{margin:0}
.bt-menu .tdl-expand-jump:hover{background:var(--bt-hover);color:var(--bt-ink)}
/* Use an inset focus ring because the expanded row clips overflow. */
.bt-menu .tdl-expand-jump:focus-visible{outline:2px solid var(--bt-accent);outline-offset:-2px}

/* One-row light confirmation: who it goes to, an optional note, and send. */
.tdl-resume-bar{display:flex;align-items:center;gap:6px;flex-wrap:nowrap;margin:0 0 6px;
  padding:4px 6px;border:1px solid var(--bt-line-2);border-radius:6px;background:var(--bt-card);
  font-size:12px;line-height:18px;color:var(--bt-ink-2);box-sizing:border-box}
.tdl-resume-bar[hidden]{display:none}
.tdl-resume-bar .tdl-resume-target{flex:none;max-width:46%}
.tdl-resume-bar .tdl-resume-target[data-state="loading"]{color:var(--bt-ink-2)}
.bt-menu .tdl-resume-note{flex:1 1 auto;min-width:0;width:auto;min-height:0;height:24px;margin:0;box-shadow:none}
.bt-menu .tdl-resume-note:focus,.bt-menu .tdl-resume-note:focus-visible{outline:none;box-shadow:none}
.bt-menu .tdl-resume-send{width:auto;min-width:0;min-height:0;margin:0}
.bt-menu .tdl-resume-send .bt-loading-spin{border-color:color-mix(in srgb,currentColor 32%,transparent);border-top-color:currentColor}
.bt-menu .tdl-resume-copy{width:auto;min-width:0;min-height:0;margin:0}

/* Read-only snapshot card: four compact lines plus provenance. */
.tdl-ctx-card{margin:0 0 6px;padding:6px 8px;border:1px solid var(--bt-line);border-radius:6px;
  background:var(--bt-card);font-size:11px;line-height:16px;color:var(--bt-ink-2);
  box-sizing:border-box;overflow-wrap:anywhere}
.tdl-ctx-card[hidden]{display:none}
.tdl-ctx-line{display:flex;gap:4px;margin:0;padding:0}
.tdl-ctx-key{flex:none;color:var(--bt-ink-3);white-space:nowrap}
.tdl-ctx-val{flex:1 1 auto;min-width:0;color:var(--bt-ink-2);display:-webkit-box;
  -webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.tdl-ctx-chips{display:flex;flex-wrap:wrap;gap:3px;margin:2px 0 0}
.tdl-ctx-chip{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdl-ctx-foot{margin:4px 0 0;color:var(--bt-ink-3);font-variant-numeric:tabular-nums;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* Receipt card: three plain-language lines above the five-reply strip. */
.tdl-receipt-detail{margin:0}
.tdl-receipt-detail:empty{display:none}
.tdl-receipt-actions{display:flex;flex-wrap:wrap;gap:8px 4px;margin:5px 0 1px}
.bt-menu .tdl-receipt-btn{width:auto;min-width:0;min-height:32px;height:32px;margin:0;padding:0 10px;
  box-sizing:border-box;border:1px solid var(--bt-line);border-radius:5px;background:var(--bt-card);
  color:var(--bt-ink-2);font-size:11px;line-height:30px;cursor:pointer}
.bt-menu .tdl-receipt-btn[data-action="remove"]{margin-left:auto;color:var(--bt-danger);
  border-color:color-mix(in srgb,var(--bt-danger) 45%,transparent)}
.bt-menu .tdl-receipt-btn:hover:not(:disabled){background:var(--bt-hover);color:var(--bt-ink)}
.bt-menu .tdl-receipt-btn[data-action="remove"]:hover:not(:disabled){color:var(--bt-danger)}
.bt-menu .tdl-receipt-btn:focus-visible{outline:2px solid var(--bt-accent);outline-offset:1px}
.bt-menu .tdl-receipt-btn[data-rec]{border-color:color-mix(in srgb,var(--bt-accent) 55%,transparent);color:var(--bt-accent)}
.bt-menu .tdl-receipt-btn:disabled{opacity:.5;cursor:default}
.tdl-receipt-confirm{margin:5px 0 1px}
.tdl-receipt-confirm-text{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bt-menu .tdl-receipt-confirm-no,.bt-menu .tdl-receipt-confirm-yes{width:auto;min-width:0;min-height:32px;
  height:32px;margin:0;padding:0 10px}
.bt-menu .tdl-receipt-confirm-yes{color:var(--bt-danger);
  border-color:color-mix(in srgb,var(--bt-danger) 45%,transparent)}

/* One live region avoids competing announcements; keep it in the accessibility tree. */
.tdl-status{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
  clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}

.tdl-status[data-visible=true]{position:static;width:auto;height:auto;margin:2px 0 0;
  padding:0 8px;overflow:visible;clip:auto;clip-path:none;white-space:normal;
  font-size:11px;line-height:16px;color:var(--bt-ink-3);font-variant-numeric:tabular-nums}

.tdl-expand-row[data-dt-anchor-miss] .tdl-expand-jump{color:var(--bt-danger)}

.tdl-expand-body textarea{display:block;width:100%;min-height:0;height:auto;
  max-height:min(60vh,480px);
  border:0;border-bottom:1px solid transparent;background:none;color:var(--bt-ink);font:inherit;font-size:13px;line-height:19px;
  resize:none;overflow-y:auto;box-sizing:border-box;outline:none;padding:2px 0;white-space:pre-wrap;word-break:break-all}
.tdl-expand-body textarea:focus,.tdl-expand-body textarea:focus-visible{outline:none;border-bottom-color:var(--bt-accent);box-shadow:none}
.tdl-new .tdl-hint{flex:none;font-size:10px;color:var(--bt-ink-3);font-variant-numeric:tabular-nums}
@media (max-width:720px){
   [${PANEL_ATTR}]{max-height:65vh}
}
`;

    function injectStyles() {
      const mark = 'style[data-plugin-css="' + STYLE_MARK + '"]';
      let tag = document.querySelector(mark);
      if (!tag) {
        tag = document.createElement("style");
        tag.setAttribute("data-plugin-css", STYLE_MARK);
        tag.textContent = PLUGIN_CSS;
        (document.head || document.documentElement).appendChild(tag);
      }
      return tag;
    }

    function checklistSvg() {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      for (const d of ["m3 7 2 2 4-4", "M13 7h8", "m3 17 2 2 4-4", "M13 17h8"]) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      }
      return svg;
    }

    function lineIcon(paths, size, viewBox, strokeWidth) {
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", viewBox || "0 0 20 20");
      svg.setAttribute("width", String(size || 16));
      svg.setAttribute("height", String(size || 16));
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", strokeWidth || "1.6");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      for (const d of paths) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      }
      return svg;
    }
    const CHEVRON_PATHS = ["M7.5 4.5L13 10l-5.5 5.5"];
    const PLUS_PATHS = ["M10 4v12", "M4 10h12"];
    const TRASH_PATHS = ["M4.5 6h11", "M8 6V4.2h4V6", "M6.5 6l.8 10h5.4l.8-10"];
    const CAPTURE_ICON_PATHS = ["M4 5h12", "M4 10h12", "M4 15h8"];
    const PLAY_PATHS = ["M7 4.5l8 5.5-8 5.5z"];
    const JUMP_ROUTE_PATHS = [
      "M6 14V8a3 3 0 1 1 6 0v8a3 3 0 0 0 6 0v-6",
      "M16 5a2 2 0 0 1 2-2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2a2 2 0 0 1-2-2zM4 16a2 2 0 0 1 2-2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2a2 2 0 0 1-2-2z",
    ];

    // One global toast mounted on document.body that reuses ds-bot's native
    // .bt-toast chrome. A single instance is re-used; hover/focus pauses the
    // auto-dismiss, and dispose clears both the node and its timer.
    const TOAST_MIN_MS = 3800;
    const TOAST_MAX_MS = 4500;
    let toastNode = null;
    let toastTimer = null;
    let toastDeadline = 0;
    let toastHold = false;

    function toastNodeFor() {
      if (typeof document === "undefined") return null;
      if (toastNode && toastNode.isConnected) return toastNode;
      const stale = document.querySelector(".tdl-toast");
      if (stale) { try { stale.remove(); } catch (_) {} }
      const el = document.createElement("div");
      el.className = "bt-toast tdl-toast";
      el.setAttribute("role", "status");
      el.__dtFibre = FIBRE;
      el.addEventListener("mouseenter", toastHoldStart);
      el.addEventListener("focusin", toastHoldStart);
      el.addEventListener("mouseleave", toastHoldEnd);
      el.addEventListener("focusout", toastHoldEnd);
      (document.body || document.documentElement).appendChild(el);
      toastNode = el;
      return el;
    }

    function clearToast() {
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      toastHold = false;
      const el = toastNode;
      toastNode = null;
      if (el) { try { el.remove(); } catch (_) {} }
    }

    function toastDismiss() {
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      const el = toastNode;
      if (!el) return;
      toastNode = null;
      toastHold = false;
      el.setAttribute("data-leaving", "");
      const done = () => { try { el.remove(); } catch (_) {} };
      try { el.addEventListener("transitionend", done, { once: true }); } catch (_) {}
      setTimeout(done, 340);
    }

    function toastHoldStart() {
      if (!toastNode || toastHold) return;
      toastHold = true;
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
    }
    function toastHoldEnd() {
      if (!toastNode || !toastHold) return;
      toastHold = false;
      if (toastTimer === null && toastDeadline > 0) {
        const left = Math.max(0, toastDeadline - Date.now());
        toastTimer = setTimeout(() => { toastTimer = null; toastDismiss(); }, Math.max(60, left));
      }
    }

    function showToast(message, tone, linkText, linkAction) {
      const el = toastNodeFor();
      if (!el) return;
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      toastHold = false;
      el.removeAttribute("data-leaving");
      el.textContent = "";
      const text = document.createElement("span");
      text.className = "bt-toast-text";
      text.textContent = String(message || "");
      el.appendChild(text);
      if (linkText && typeof linkAction === "function") {
        const link = document.createElement("button");
        link.type = "button";
        link.className = "bt-toast-link tdl-toast-link";
        link.textContent = linkText;
        link.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          try { linkAction(); } catch (_) {}
          toastDismiss();
        });
        el.appendChild(link);
      }
      const close = document.createElement("button");
      close.type = "button";
      close.className = "bt-icon-btn bt-toast-close";
      close.setAttribute("aria-label", "关闭提示");
      close.textContent = "×";
      close.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toastDismiss();
      });
      el.appendChild(close);
      if (tone) el.setAttribute("data-tone", tone);
      else el.removeAttribute("data-tone");
      const span = Math.max(0, TOAST_MAX_MS - TOAST_MIN_MS);
      const wait = span > 0 ? TOAST_MIN_MS + Math.random() * span : TOAST_MIN_MS;
      toastDeadline = Date.now() + wait;
      toastTimer = setTimeout(() => { toastTimer = null; toastDismiss(); }, wait);
    }

    function markActionError(msg) {
      showToast(msg || "操作失败", "error");
    }
    function showNotice(msg, markText, linkText, linkAction) {
      showToast(msg || "", markText === "✓" ? "ok" : "info", linkText, linkAction);
    }
    function expandPanelToFirstAdded(ids) {
      if (!Array.isArray(ids) || !ids.length) return;
      if (!open) openPanel();
      if (!panel) return;
      const first = ids[0];
      const row = panel.querySelector('.tdl-row-wrap[data-dtid="' + CSS.escape(String(first)) + '"]');
      if (row) {
        try { row.scrollIntoView({ block: "nearest" }); } catch (_) {}
      }
    }
