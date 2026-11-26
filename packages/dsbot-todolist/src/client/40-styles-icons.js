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
@keyframes tdl-fly{from{opacity:0}to{opacity:1}}
@keyframes tdl-fly-svg{from{opacity:0;transform:translate(-8px,-4px) scale(.85)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){[${BTN_ATTR}]{animation:none;transition:none}[${BTN_ATTR}] svg{animation:none}}
/* Keep the hidden entry mounted so its CSS anchor survives panel toggles. */
[${BTN_ATTR}][data-panel-open]{display:none;visibility:hidden;pointer-events:none}

[${BTN_ATTR}]::after{content:"";position:absolute;inset:-5px}


[${PANEL_ATTR}]{
   width:380px;max-height:65vh;box-sizing:border-box;
}
[${PANEL_ATTR}][hidden]{display:none}
@media (prefers-reduced-motion:reduce){[${PANEL_ATTR}]{animation:none}}


.tdl-scope{margin-left:6px;color:var(--bt-ink-3);font-size:11px}
.tdl-scope:empty{display:none}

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


.tdl-summary-mark{flex:none;font-size:11px;line-height:1;color:var(--bt-ink-2);border:1px solid var(--bt-line);border-radius:4px;padding:2px 4px;white-space:nowrap;cursor:help}
.tdl-del,.tdl-plus{color:var(--bt-ink-2)}
.tdl-del:hover{color:var(--bt-ink)}


.bt-menu .tdl-plus,.bt-menu .tdl-del{
  position:relative;width:28px;min-width:28px;height:28px;min-height:0;flex:0 0 28px;
  padding:0;justify-content:center;box-sizing:border-box;
}

.bt-menu .tdl-plus::after,.bt-menu .tdl-del::after{
  content:"";position:absolute;inset:-3px
}

.tdl-error{display:flex;align-items:flex-start;gap:6px;margin:0;padding:6px 8px;font-size:12px}
.tdl-error[hidden]{display:none}
.tdl-error .tdl-mark{font-weight:700;flex:none}

.tdl-undo{position:absolute;left:8px;right:8px;bottom:8px;z-index:2;display:flex;align-items:center;justify-content:center;gap:3px;margin:0;padding:6px 10px;color:var(--bt-ink-2);font-size:12px;background:var(--bt-card);border:1px solid var(--bt-line);border-radius:8px}
.tdl-undo[hidden]{display:none}

.bt-menu .tdl-undo-btn{position:relative;width:auto;min-height:0;flex:none;padding:0;border:0;background:none;color:var(--bt-accent);font:inherit;cursor:pointer}
.bt-menu .tdl-undo-btn::after{content:"";position:absolute;inset:-8px}
.tdl-undo-btn:hover{text-decoration:underline}

.tdl-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 0}
.tdl-empty{padding:14px 6px;color:var(--bt-ink-2);font-size:13px}

.tdl-row{min-height:24px;box-sizing:border-box}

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
   max-height:calc(min(60vh,480px) + 68px);
  transition:max-height .18s ease,margin-top .18s ease,opacity .18s ease}

.tdl-expand-body{flex:1 1 auto;min-width:0;margin:0;padding:6px 8px;border:1px solid var(--bt-line);
  border-radius:8px;background:var(--bt-card);box-sizing:border-box;overflow:hidden;
  max-height:calc(min(60vh,480px) + 64px);
  transition:max-height .18s ease,opacity .18s ease,padding-top .18s ease,padding-bottom .18s ease,border-width .18s ease}

.tdl-expand-meta{margin:4px 0 0;font-size:11px;line-height:16px;color:var(--bt-ink-3);
  font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tdl-expand-meta[hidden]{display:none}

.tdl-expand-source{margin:4px 0 0;font-size:11px;line-height:16px;color:var(--bt-ink-2);
  font-variant-numeric:tabular-nums;overflow-wrap:anywhere}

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
    const SUMMARY_ICON_PATHS = ["M4 5h12", "M4 10h12", "M4 15h8"];
    const JUMP_ROUTE_PATHS = [
      "M6 14V8a3 3 0 1 1 6 0v8a3 3 0 0 0 6 0v-6",
      "M16 5a2 2 0 0 1 2-2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2a2 2 0 0 1-2-2zM4 16a2 2 0 0 1 2-2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2a2 2 0 0 1-2-2z",
    ];

    function markSummarizeError(msg) {
      const seat = document.querySelector('[data-composer-seat]');
      if (!seat) return;
      const note = document.createElement("div");
      note.className = "bt-note bt-danger tdl-sum-err";
      note.setAttribute("role", "status");
      note.textContent = msg;
      seat.insertBefore(note, seat.firstChild);
      setTimeout(() => { try { note.remove(); } catch (_) {} }, 4000);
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
    function showSummaryNotice(msg, markText) {
      const seat = document.querySelector('[data-composer-seat]');
      if (!seat) return;
      const note = document.createElement("div");
      note.className = "bt-note tdl-sum-note";
      note.setAttribute("role", "status");
      const mark = document.createElement("span");
      mark.textContent = markText || "✓";      mark.style.marginRight = "6px";
      note.append(mark, document.createTextNode(msg));
      seat.insertBefore(note, seat.firstChild);
      setTimeout(() => { try { note.remove(); } catch (_) {} }, 4000);
    }
