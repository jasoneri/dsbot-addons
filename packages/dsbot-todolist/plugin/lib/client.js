
window.__ModuleLoader__.load({
  id: "dsbot-todolist",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const API = "/api/dsbot-todolist/todos";
    const ACTOR = "user";    const GLOBAL_SCOPE = "global";    const MAX_TEXT = 50;
    const ROW_LABEL_MAX_LINES = 2;
    const MIN_KEEP = 30;    const STYLE_MARK = "dsbot-todolist/base";
    const BTN_ATTR = "data-tdl-entry-btn";
    const PANEL_ATTR = "data-tdl-panel";
    const PANEL_ID = "dsbot-todolist-panel";    const NARROW = 720;
    const FIBRE = {};
    let liveFibres = 0;

    const GEN_KEY = "__DSH_TODOLIST_GENERATIONS__";
    let selfDispose = null;
    const MENU_ITEM_ATTR = "data-dt-anchor-menu";
    const ANCHOR_ENTRY_ATTR = "data-dt-anchor-entry";
    const ANCHOR_MISS_ATTR = "data-dt-anchor-miss";
    const ANCHOR_TURN_ATTR = "data-dt-anchor-turn";
    let summarizeInFlight = false;
    const SUM_TAG = "【本群进展总结】";
    // One click sends exactly once; the deadline bounds polling, never resends.
    const SUM_REPLY_DEADLINE_MS = 180000;
    const SUM_IDLE_LABEL = "总结本群进展";
    const SUM_BUSY_LABEL = "总结中…";
    function applySummarizeVisualState() {
      if (typeof document === "undefined") return;
      const items = document.querySelectorAll("[" + MENU_ITEM_ATTR + "]");
      for (const item of items) {
        const label = item.querySelector(".bt-menu-label");
        if (summarizeInFlight) {
          if (!item.hasAttribute("data-summarizing")) item.setAttribute("data-summarizing", "");
          if (item.getAttribute("aria-busy") !== "true") item.setAttribute("aria-busy", "true");
          if (!item.disabled) item.disabled = true;
          if (label && label.textContent !== SUM_BUSY_LABEL) label.textContent = SUM_BUSY_LABEL;
        } else {
          if (item.hasAttribute("data-summarizing")) item.removeAttribute("data-summarizing");
          if (item.hasAttribute("aria-busy")) item.removeAttribute("aria-busy");
          if (item.disabled) item.disabled = false;
          if (label && label.textContent !== SUM_IDLE_LABEL) label.textContent = SUM_IDLE_LABEL;
        }
      }
    }
    function genRegistry() {
      if (typeof window === "undefined") return null;
      const w = window;
      if (!Array.isArray(w[GEN_KEY])) w[GEN_KEY] = [];
      return w[GEN_KEY];
    }
    function sweepForeignNodes() {
      if (typeof document === "undefined") return;
      for (const el of document.querySelectorAll("[" + BTN_ATTR + "],[" + PANEL_ATTR + "]")) {
        if (el.__dtFibre === FIBRE) continue;        el.setAttribute("data-tdl-stale", "");
        el.style.setProperty("display", "none", "important");
        el.style.setProperty("pointer-events", "none", "important");
        if (el.hasAttribute(PANEL_ATTR)) el.hidden = true;
        el.remove();
      }
    }
    function purgeForeignGenerations() {
      const reg = genRegistry();
      if (reg) {
        for (const d of reg.slice()) {
          if (d === selfDispose) continue;
          try { d(); } catch {}
        }
      }
      sweepForeignNodes();
    }
    function hasForeignGeneration() {
      const reg = genRegistry();
      if (reg) for (const d of reg) if (d !== selfDispose) return true;
      if (typeof document === "undefined") return false;
      for (const el of document.querySelectorAll("[" + BTN_ATTR + "],[" + PANEL_ATTR + "]")) {
        if (el.__dtFibre !== FIBRE) return true;
      }
      return false;
    }
    function closeVisiblePanels() {
      purgeForeignGenerations();
      if (typeof document === "undefined") return;
      for (const el of document.querySelectorAll("[" + PANEL_ATTR + "]")) {
        if (el === panel) continue;
        el.hidden = true;
        el.remove();      }
    }
    let epoch = 0;
    let scopeGen = 0;
    const inflight = new Map();
    const store = { scopeState: "resolving", scope: "", scopeLabel: "", scopeKind: "", rev: 0, items: [], ready: false, error: null, draft: "", lastOutcome: "" };
    const editing = new Map();    const expandedRows = new Set();    const rowCache = new Map();    let doneSecNode = null;    let doneBodyNode = null;    let doneToggleNode = null;    let doneCountNode = null;    let emptyNode = null;    let lastErrMsg = "";    let open = false;
    let panelStatus = null;
    let panelStatusSeq = 0;

    const NS = "http://www.w3.org/2000/svg";

    function snapshot() {
      return {
        scopeState: store.scopeState,
        scope: store.scope,
        scopeLabel: store.scopeLabel,
        scopeKind: store.scopeKind,
        rev: store.rev,
        items: store.items.map((x) => ({ ...x })),
        ready: store.ready,
        error: store.error ? { ...store.error } : null,
        open,
        pendingDraft: store.draft,
        editing: Object.fromEntries(editing),
      };
    }
    function pendingCount() {
      return store.items.reduce((n, x) => n + (x.done ? 0 : 1), 0);
    }

    function newId() {
      try {
        if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
      } catch {}
      return "i-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
    }
    function fnv1a32(str) {
      let h = 0x811c9dc5;
      const s = String(str);
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
      }
      return h >>> 0;
    }
    function summaryItemId(runKey, index) {
      if (!runKey) throw new Error("summaryItemId: runKey 为空，拒绝派生 id");
      return "sum-" + fnv1a32(String(runKey)).toString(16).padStart(8, "0") + "-" + index;
    }
    function clipText(s) {
      return [...String(s == null ? "" : s).trim()].slice(0, MAX_TEXT).join("");
    }
    function rowLabelPreview(s) {
      const text = String(s == null ? "" : s);
      const lines = [];
      let more = false;
      for (const line of text.split("\n")) {
        const t = line.trim();
        if (!t) continue;
        if (lines.length >= ROW_LABEL_MAX_LINES) { more = true; break; }
        lines.push(t);
      }
      return { text: lines.length ? lines.join("\n") : text, truncated: more };
    }
    function clipSummaryText(s) {
      const chars = [...String(s == null ? "" : s).trim()];
      const floor = MIN_KEEP;
      if (chars.length <= MAX_TEXT) return chars.join("");
      const head = chars.slice(0, MAX_TEXT);
      const lastIn = (set, arr) => {
        for (let i = arr.length - 1; i >= 0; i--) if (set.indexOf(arr[i]) >= 0) return i;
        return -1;
      };
      const strong = lastIn("。；！？\n", head);
      if (strong >= 0 && strong + 1 >= floor) {
        if (head[strong] === "\n") return head.slice(0, strong).join("").replace(/\s+$/u, "");
        return head.slice(0, strong + 1).join("");      }
      const cut = chars.slice(0, MAX_TEXT - 1);
      const weak = lastIn("，、", cut);
      if (weak >= 0 && weak + 1 >= floor) return cut.slice(0, weak + 1).join("") + "…";
      return cut.join("") + "…";
    }
    function autoGrow(ta) {
      try {
        const cs = getComputedStyle(ta);
        const line = parseFloat(cs.lineHeight) || 19;
        const padV = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) || 0;
        const borderV = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) || 0;
        const min = line + padV + borderV;
        const max = line * 4 + padV + borderV;
        ta.style.height = "auto";
        const h = Math.max(min, Math.min(max, ta.scrollHeight));
        ta.style.height = h + "px";
        ta.style.overflowY = ta.scrollHeight > max ? "auto" : "hidden";
      } catch (_) {}
    }
    function fitExpandText(ta) {
      try {
        const cs = getComputedStyle(ta);
        const borderV = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        ta.style.height = "0px";
        const h = ta.scrollHeight;
        ta.style.height = h > 0 ? (h + borderV) + "px" : "auto";
      } catch (_) {}
    }
    function nowIso() {
      return new Date().toISOString();
    }

    function sidebarRoot() {
      try {
        return document.querySelector(".bt-side") || document.querySelector(".bt-leftcol");
      } catch (_) { return null; }
    }
    function sidebarShown() {
      const root = sidebarRoot();
      if (!root) return false;
      try {
        const r = root.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      } catch (_) { return true; }
    }
    const scopeLabels = new Map();
    const GENERIC_LABELS = { room: "群聊", bot: "机器人", agent: "Agent", global: "全局待办" };
    const SCOPE_STATUS_TAIL = /\s*[·・|｜\-–—:：,，、;；]?\s*[（(【\[]?\s*(?:已)?置顶\s*[)）】\]]?\s*$/;
    function cleanScopeName(raw) {
      const orig = String(raw == null ? "" : raw).trim();
      let s = orig;
      for (let i = 0; i < 3; i++) {
        const next = s.replace(SCOPE_STATUS_TAIL, "").trim();
        if (next === s) break;
        s = next;
      }
      return s || orig;
    }
    function scopeText(kind, label) {
      if (kind !== "global") return "";
      const t = String(label == null ? "" : label).trim();
      return "· " + (!t || t === GENERIC_LABELS.global ? "全局" : t);
    }
    function labelFor(key, kind, raw) {
      const k = String(key);
      const text = cleanScopeName(raw);
      const generic = GENERIC_LABELS[kind] || "";
      if (text && text !== generic) { scopeLabels.set(k, text); return text; }
      return scopeLabels.get(k) || generic;
    }
    // Search only the sidebar: message bubbles also carry conversation data attributes.
    function readSelectedScope() {
      const root = sidebarRoot();
      if (!root) return null;      try {
        const hits = root.querySelectorAll('[aria-current="page"]');
        for (const sel of hits) {
          const nameEl = sel.querySelector(".bt-row-title, .bt-tile-name");
          let raw = nameEl ? String(nameEl.textContent || "").trim() : "";
          if (!raw) raw = String(sel.getAttribute("aria-label") || "").trim();
          if (!raw) raw = String(sel.getAttribute("title") || "").trim();
          if (!raw) {
            const img = sel.querySelector("img[alt]");
            if (img) raw = String(img.getAttribute("alt") || "").trim();
          }
          if (sel.hasAttribute("data-room-id")) {
            const key = sel.getAttribute("data-room-id");
            if (key) return { key, label: labelFor(key, "room", raw), kind: "room" };
          }
          if (sel.hasAttribute("data-bot-id")) {
            const key = sel.getAttribute("data-bot-id");
            if (key) return { key, label: labelFor(key, "bot", raw), kind: "bot" };
          }
          if (sel.hasAttribute("data-agent-id")) {
            const key = sel.getAttribute("data-agent-id");
            if (key) return { key, label: labelFor(key, "agent", raw), kind: "agent" };
          }
        }
      } catch (_) {}
      return null;    }
    function hasPendingSessionRow() {
      const root = sidebarRoot();
      if (!root) return false;
      return !!(root.querySelector("[data-room-id], [data-bot-id], [data-agent-id]"));
    }
    function currentScope() {
      return readSelectedScope();
    }
    function isRailSidebar() {
      const root = sidebarRoot();
      return !!(root && root.classList && root.classList.contains("bt-rail"));
    }
    function scopePresentInSidebar(key) {
      const root = sidebarRoot();
      if (!root || !key) return false;
      try {
        const k = CSS.escape(String(key));
        return !!root.querySelector(
          '[data-room-id="' + k + '"],[data-bot-id="' + k + '"],[data-agent-id="' + k + '"]'
        );
      } catch (_) { return false; }
    }
    function scopeUrlFor(scopeKey) {
      return API + "?scope=" + encodeURIComponent(scopeKey);
    }
    function captureCtx() {
      return { scope: store.scope, epoch, requestId: ++scopeGen };
    }
    function ctxLive(ctx) {
      return !stopped && ctx.epoch === epoch && ctx.scope === store.scope && store.scopeState === "ready";
    }

    async function fetchGet(ctx) {
      const res = await fetch(scopeUrlFor(ctx.scope), { method: "GET", credentials: "same-origin" });
      if (!res.ok) throw new Error("读取失败 HTTP " + res.status);
      const data = await res.json().catch(() => ({}));
      if (data && data.ok === false) {
        throw new Error("读取失败 " + ((data.error && data.error.code) || "ok:false"));
      }
      if (!ctxLive(ctx)) return false;      store.rev = typeof data.rev === "number" ? data.rev : 0;
      store.items = Array.isArray(data.items) ? data.items : [];
      store.ready = true;
      return true;
    }

    async function load() {
      if (store.scopeState !== "ready") { render(); return false; }
      store.error = null;
      const ctx = captureCtx();
      try {
        await fetchGet(ctx);
        if (ctxLive(ctx)) render();
        return true;
      } catch (e) {
        if (!ctxLive(ctx)) return false;
        store.error = { phase: "load", msg: e && e.message ? e.message : "读取失败" };
        render();
        return false;
      }
    }

    // Invalidate in-flight requests and all local edit state before switching scopes.
    function applyScope(sc) {
      if (store.scope && sc.key === store.scope &&
          (store.scopeState === "ready" || store.scopeState === "suspended")) {
        if (store.scopeState === "suspended") {
          epoch++;
          store.scopeState = "ready";
          if (sc.label) store.scopeLabel = sc.label;
          render();
          load();
          return true;
        }
        if (store.scopeLabel !== sc.label) {
          store.scopeLabel = sc.label;
          const scopeEl = panel && panel.querySelector(".tdl-scope");
          if (scopeEl) scopeEl.textContent = scopeText(store.scopeKind, store.scopeLabel);
        }
        return false;
      }
      epoch++;      clearUndo();      store.scopeState = "ready";
      store.scope = sc.key;
      store.scopeLabel = sc.label;
      store.scopeKind = sc.kind;
      editing.clear();
      expandedRows.clear();
      store.draft = "";
      store.rev = 0;
      store.items = [];
      store.ready = false;
      store.error = null;
      store.lastOutcome = "";      render();      load();
      return true;
    }

    function switchScopeIfNeeded() {
      if (stopped) return false;
      const sc = currentScope();
      if (sc) return applyScope(sc);

      if (!sidebarShown()) {
        if (store.scopeState !== "suspended") {
          epoch++;          clearUndo();          store.scopeState = "suspended";
          store.error = null;
          render();
          return true;
        }
        return false;
      }
      if (isRailSidebar() && store.scope &&
          (store.scopeState === "ready" || store.scopeState === "suspended") &&
          scopePresentInSidebar(store.scope)) {
        if (store.scopeState === "suspended") {          epoch++;
          store.scopeState = "ready";
          render();
          load();
          return true;
        }
        return false;
      }
      if (!hasPendingSessionRow()) {
        return applyScope({ key: GLOBAL_SCOPE, label: GENERIC_LABELS.global, kind: "global" });
      }
      if (store.scopeState === "ready" || store.scopeState === "suspended") {
        epoch++;
        clearUndo();        store.scopeState = "resolving";
        store.scope = ""; store.scopeLabel = ""; store.scopeKind = "";
        editing.clear(); expandedRows.clear();
        store.draft = ""; store.rev = 0; store.items = []; store.ready = false; store.error = null; store.lastOutcome = "";
        render();
      }
      return false;
    }

    function put(ctx, rev, items) {
      return fetch(scopeUrlFor(ctx.scope), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "X-Dsbot-Todolist-Actor": ACTOR },
        body: JSON.stringify({ rev, items }),
      });
    }

    // Replaying a pure mutation on a fresh revision preserves intent after a 409 conflict.
    async function mutateAndSave(mutation) {
      if (store.scopeState !== "ready") return false;
      const ctx = captureCtx();
      const run = async () => {
        if (!ctxLive(ctx)) return false;        let res;
        try {
          res = await put(ctx, store.rev, mutation(store.items));
        } catch (e) {
          if (!ctxLive(ctx)) return false;
          store.error = { phase: "save", msg: e && e.message ? e.message : "保存失败" };
          render();
          return false;
        }
        if (res.status === 409 && ctxLive(ctx)) {
          try {
            const fresh = await fetch(scopeUrlFor(ctx.scope), { method: "GET", credentials: "same-origin" });
            if (fresh.ok) {
              const d = await fresh.json().catch(() => ({}));
              const base = Array.isArray(d.items) ? d.items : store.items;
              const baseRev = typeof d.rev === "number" ? d.rev : store.rev;
              res = await put(ctx, baseRev, mutation(base));            }
          } catch (e) {
            if (!ctxLive(ctx)) return false;
            store.error = { phase: "save", msg: e && e.message ? e.message : "保存冲突后重取失败" };
            render();
            return false;
          }
        }
        if (!ctxLive(ctx)) return false;        if (!res.ok) {
          let code = "";
          try {
            const d = await res.json();
            if (d && d.error && d.error.code) code = " " + d.error.code;
          } catch {}
          store.error = { phase: "save", msg: "保存失败 HTTP " + res.status + code };
          render();
          return false;
        }
        const data = await res.json().catch(() => ({}));
        store.rev = typeof data.rev === "number" ? data.rev : store.rev;
        store.items = Array.isArray(data.items) ? data.items : mutation(store.items);
        store.ready = true;
        render();
        return true;
      };
      const prev = inflight.get(ctx.scope) || Promise.resolve();
      const next = prev.then(run, run);
      inflight.set(ctx.scope, next);
      return next;
    }

    function addItem(rawText) {
      const text = clipText(rawText);
      if (!text) return null;
      const ts = nowIso();
      const item = {
        id: newId(),
        text,
        done: false,
        actor: ACTOR,
        source: ACTOR,
        createdAt: ts,
        updatedAt: ts,
      };
      return (items) => {
        const base = Array.isArray(items) ? items : [];
        return [
          ...base.filter((x) => x.id !== item.id),
          { ...item, order: base.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1 },
        ];
      };
    }
    function setDone(id, done) {
      return (items) => items.map((x) => (x.id === id ? { ...x, done: !!done } : x));
    }
    function setText(id, text) {
      const t = clipText(text);
      return (items) => items.map((x) => (x.id === id && t ? { ...x, text: t } : x));
    }
    function delItem(id) {
      return (items) => items.filter((x) => x.id !== id);
    }
    function restoreItem(item) {
      return (items) => {
        const base = Array.isArray(items) ? items.filter((x) => x.id !== item.id) : [];
        return [...base, { ...item }].sort(
          (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
        );
      };
    }

    let btn = null;
    let panel = null;
    let styleTag = null;
    let observer = null;
    let menuObserver = null;
    let timer = null;
    let stopped = false;
    let queued = false;
    let lastRunAt = 0;
    let docListeners = [];
    let doneExpanded = false;    let undoCtx = null;
    let undoItem = null;
    let undoTimer = null;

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
    // Dispatch Escape on the menu itself so other host escape layers remain open.
    function closePlusMenuNatively(menuNode) {
      const menu = menuNode && menuNode.isConnected ? menuNode : document.querySelector(".bt-plus-menu:not([data-leaving])");
      if (!menu) return;
      try { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); }
      catch (_) {}
    }
    function isAdminBodyItem(it) {
      if (!it || it.kind === "user") return false;
      const text = String(it.text || "");
      if (text.length < 8 && !isNoProgressBody(text)) return false;
      if (/admin-passed|管理员未回复|\[PASS\]/i.test(text)) return false;
      return true;
    }
    let lastSummaryIgnored = 0;
    let lastSummaryReject = "";
    const NO_PROGRESS_SENTINEL = "无进展";
    function isNoProgressBody(text) {
      const lines = String(text == null ? "" : text).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length !== 1) return false;
      const body = lines[0]
        .replace(/^[\s>]*(?:[-•*+]|\d+[.)、])\s*/, "")
        .replace(/[。．.！!？?、，,；;：:\s]+$/u, "")
        .replace(/\s+/g, "");
      return body === NO_PROGRESS_SENTINEL;
    }
    // Chinese summaries are compared to source material using overlapping two-character grams.
    const SUM_SUPPORT_FULL_KEEP = 0.9;
    const SUM_SUPPORT_FLOOR = 0.35;
    const SUM_SUPPORT_TAIL_MAX = 0.25;
    const SUM_SUPPORT_MIN_LEN = 8;
    const SUM_SUPPORT_MIN_TAIL = 4;
    const SUM_SUPPORT_QUOTE_MIN = 0.5;
    const SUM_SUPPORT_OUTSIDE_MAX = 0.15;
    const SUM_SUPPORT_SHORT_FLOOR = 0.2;
    const SUM_SUPPORT_CUT_MIN = 0.2;
    const SUM_SUPPORT_DRY_RUN = 8;
    const SUM_SUPPORT_HEAD_GAP_MAX = 3;
    const SUM_SPEAKER_RE = /^(?:[A-Za-z_][\w .-]{0,30}|用户|助手|群主|管理员)\s*[:：]/;
    const sumSqueeze = (s) => String(s == null ? "" : s).replace(/\s+/g, "");
    function summaryGrams(text) {
      const t = sumSqueeze(text);
      const out = new Set();
      for (let i = 0; i + 1 < t.length; i++) out.add(t.slice(i, i + 2));
      return out;
    }
    function summarySupport(text, grams) {
      const t = sumSqueeze(text);
      if (t.length < 2 || !grams || !grams.size) return 0;
      let hit = 0;
      const total = t.length - 1;
      for (let i = 0; i < total; i++) if (grams.has(t.slice(i, i + 2))) hit++;
      return hit / total;
    }
    function summaryHeadGapMax(head, grams) {
      const t = sumSqueeze(head);
      let run = 0;
      let max = 0;
      for (let i = 0; i + 1 < t.length; i++) {
        if (grams.has(t.slice(i, i + 2))) run = 0;
        else { run += 1; if (run > max) max = run; }
      }
      return max;
    }
    // Return null to use the fallback, an empty string to reject, or a supported prefix.
    function summaryDryCut(text, grams) {
      const t = sumSqueeze(text);
      let run = 0;
      for (let i = 0; i + 1 < t.length; i++) {
        if (grams.has(t.slice(i, i + 2))) run = 0;
        else {
          run += 1;
          if (run < SUM_SUPPORT_DRY_RUN) continue;
          const cutAt = i - SUM_SUPPORT_DRY_RUN + 2;
          let seen = 0;
          let orig = text.length;
          for (let k = 0; k < text.length; k++) {
            if (/\s/.test(text[k])) continue;
            if (seen === cutAt) { orig = k; break; }
            seen += 1;
          }
          const cut = text.slice(0, orig).trim().replace(/[、，,。；;：:！!？?\s]+$/, "");
          if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
          if (summarySupport(cut, grams) < SUM_SUPPORT_FLOOR) return null;
          if (summaryHeadGapMax(cut, grams) > SUM_SUPPORT_HEAD_GAP_MAX) return null;
          return cut;
        }
      }
      return null;
    }
    const SUM_META_PHRASES = [
      "上一条", "最终交付", "无需再调用工具", "无需再补充", "已完整输出",
      "未执行的承诺动作", "未执行的承诺", "承诺动作", "那一行", "本条总结", "以上就是",
    ];
    const SUM_META_AFTER = ["就是", "那一行", "已经完整", "已完整", "没有", "只有", "说的", "说了", "指的是"];
    const SUM_META_AFTER_RE = /^(?:已经|已)?(?:说了|说|输出|总结|结束|完毕|到此|所述|全部内容|补充|调用工具|交付|承诺)/;
    const SUM_META_PUNCT = /^[。．.！!？?、，,；;：:\s"'」』）)…—－]/;
    function summaryMetaAt(t, at, len) {
      const rest = t.slice(at + len);
      if (!rest) return true;
      if (SUM_META_PUNCT.test(rest)) return true;      if (SUM_META_AFTER_RE.test(rest)) return true;
      for (const p of SUM_META_AFTER) if (rest.startsWith(p)) return true;
      return false;
    }
    function summaryMetaCut(text) {
      const t = String(text == null ? "" : text);
      let at = -1;
      let atLen = 0;
      for (const p of SUM_META_PHRASES) {
        let from = 0;
        for (;;) {
          const i = t.indexOf(p, from);
          if (i < 0) break;
          if (summaryMetaAt(t, i, p.length)) {
            if (at < 0 || i < at || (i === at && p.length > atLen)) { at = i; atLen = p.length; }
            break;
          }
          from = i + 1;
        }
      }
      if (at < 0) return t;
      const cut = t.slice(0, at).replace(/[、，,。；;：:！!？?\s…—－-]+$/, "");
      if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
      return cut;
    }
    function stripSummaryMeta(line, grams) {
      return summaryMetaCut(stripSummaryMetaBySupport(line, grams));
    }
    function stripSummaryMetaBySupport(line, grams) {
      const text = String(line == null ? "" : line).trim();
      if (!text) return "";
      if (SUM_SPEAKER_RE.test(text)) return "";      if (!grams || !grams.size) return text;
      if (summarySupport(text, grams) >= SUM_SUPPORT_FULL_KEEP) return text;
      const dry = summaryDryCut(text, grams);
      if (dry !== null) return dry;      const quoteRe = /[「『“]([^」』”]{8,})[」』”]/g;
      let qm;
      let bestQuote = null;
      let bestQuoteSup = -1;
      while ((qm = quoteRe.exec(text)) !== null) {
        const insideSup = summarySupport(qm[1], grams);
        if (insideSup < SUM_SUPPORT_QUOTE_MIN) continue;
        const outsideSup = summarySupport(sumSqueeze(text.replace(qm[0], " ")), grams);
        if (outsideSup > SUM_SUPPORT_OUTSIDE_MAX) continue;
        if (insideSup > bestQuoteSup || (insideSup === bestQuoteSup && bestQuote && qm[1].trim().length > bestQuote.length)) {
          bestQuote = qm[1].trim();
          bestQuoteSup = insideSup;
        }
      }
      if (bestQuote) return bestQuote;
      if (text.length < SUM_SUPPORT_MIN_LEN) {
        return summarySupport(text, grams) >= SUM_SUPPORT_SHORT_FLOOR ? text : "";
      }
      let best = -1;
      let bl = 0;
      for (let L = SUM_SUPPORT_MIN_LEN; L <= text.length; L++) {
        const v = summarySupport(text.slice(0, L), grams);
        if (v >= best) { best = v; bl = L; }      }
      if (best < SUM_SUPPORT_FLOOR) return "";
      const rest = text.slice(bl);
      if (rest.length < SUM_SUPPORT_MIN_TAIL) return text;
      if (summarySupport(rest, grams) > SUM_SUPPORT_TAIL_MAX) return text;
      const cut = text.slice(0, bl).replace(/[、，,。；;：:！!？?\s]+$/, "");
      if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
      return summarySupport(cut, grams) >= SUM_SUPPORT_CUT_MIN ? cut : "";
    }
    const LIST_LEAD_MARK = String.raw`(?:[-•*]|\d+[.)、])`;
    const LIST_LEAD_MARK_STRIP = String.raw`(?:[-•*+]|\d+[.)、])`;
    const LIST_LEAD_GAP = String.raw`(?:\s+|(?=\p{Script=Han}))`;
    const LIST_LEAD_RE = new RegExp(String.raw`^\s*` + LIST_LEAD_MARK + LIST_LEAD_GAP + String.raw`(\S.*)$`, "u");
    const LIST_LEAD_ANY_RE = new RegExp(String.raw`(^|\n)\s*` + LIST_LEAD_MARK + LIST_LEAD_GAP + String.raw`\S`, "u");
    const LIST_LEAD_STRIP_RE = new RegExp(String.raw`^[\s>]*` + LIST_LEAD_MARK_STRIP + String.raw`\s*`);
    function parseSummaryBody(text, grams) {
      lastSummaryIgnored = 0;
      lastSummaryReject = "";
      const body = String(text == null ? "" : text)
        .replace(/^(?:[ \t]*\r?\n)+/, "")
        .replace(/(?:\r?\n[ \t]*)+$/, "");
      if (!body.trim()) { lastSummaryReject = "no-list-line"; return []; }
      const out = [];
      let sawSentinel = false;      let sawListLine = false;
      let sawTooShort = false;      const lines = body.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        if (!raw.trim()) continue;
        if (/^\s*```/.test(raw)) continue;        const m = LIST_LEAD_RE.exec(raw);
        if (!m) continue;        sawListLine = true;
        const parts = [m[1].trim()];
        while (grams && i + 1 < lines.length) {
          const nxt = lines[i + 1];
          if (!nxt.trim() || /^\s*```/.test(nxt) || LIST_LEAD_RE.test(nxt)) break;
          if (!stripSummaryMeta(nxt.trim(), grams)) break;
          i++;
          parts.push(nxt.trim());
        }
        const item = parts.join("\n");
        if (sumSqueeze(item).replace(/[。．.！!？?、，,；;：:\s]+$/u, "") === NO_PROGRESS_SENTINEL) { sawSentinel = true; continue; }
        const t = clipSummaryText(stripSummaryMeta(item, grams));        if (!t) {
          if (!SUM_SPEAKER_RE.test(item) && sumSqueeze(item).length < SUM_SUPPORT_MIN_LEN) sawTooShort = true;
          continue;
        }
        out.push(t);
      }
      if (out.length > 1) lastSummaryIgnored = out.length - 1;
      if (!out.length) {
        if (sawSentinel) lastSummaryReject = "no-progress-declared";
        else if (!sawListLine) lastSummaryReject = "no-list-line";
        else if (sawTooShort) lastSummaryReject = "too-short";
        else lastSummaryReject = "no-material-support";
      }
      return out.slice(0, 1);    }
    const SUM_ANCHOR_NEEDLE_LEN = 16;
    const SUMMARY_ANCHOR_NEEDLES = new Map();
    const SUMMARY_NEEDLE_LS_PREFIX = "dsbot-todolist:summary-needle:";
    function summaryNeedleLsKey(id, scope) { return SUMMARY_NEEDLE_LS_PREFIX + String(scope) + "|" + String(id); }
    function persistSummaryNeedle(id, candidates, scope) {
      try {
        if (!Array.isArray(candidates) || !candidates.length) return;
        localStorage.setItem(summaryNeedleLsKey(id, scope), JSON.stringify(candidates));
      } catch (_) {}
    }
    function readSummaryNeedle(id, scope) {
      try {
        const raw = localStorage.getItem(summaryNeedleLsKey(id, scope));
        if (!raw) return null;
        const arr = JSON.parse(raw);
        return Array.isArray(arr) && arr.length ? arr.filter((x) => typeof x === "string" && x) : null;
      } catch (_) { return null; }
    }
    // Stored summaries cannot supply their own evidence; remove them from the source window.
    function summaryMaterialLines(lines, scope) {
      const src = Array.isArray(lines) ? lines : [];
      const needles = [];
      for (const it of store.items) {
        if (!it || String(it.source || "").indexOf("summary:") !== 0) continue;
        const arr = SUMMARY_ANCHOR_NEEDLES.get(it.id) || readSummaryNeedle(it.id, scope);
        if (Array.isArray(arr)) for (const n of arr) if (n) needles.push(sumSqueeze(n));
      }
      if (!needles.length) return src.slice();
      const out = [];
      for (const line of src) {
        const sq = sumSqueeze(line);
        let drop = false;
        for (const n of needles) if (n && sq.indexOf(n) >= 0) { drop = true; break; }
        if (!drop) out.push(line);
      }
      return out;
    }
    function pruneSummaryNeedleKeys(scope) {
      if (!store.ready) return;      try {
        const keep = new Set(store.items.map((x) => String(x.id)));
        for (const id of SUMMARY_ANCHOR_NEEDLES.keys()) keep.add(String(id));
        const scopedPrefix = SUMMARY_NEEDLE_LS_PREFIX + String(scope) + "|";
        const doomed = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf(SUMMARY_NEEDLE_LS_PREFIX) !== 0) continue;
          const suffix = k.slice(SUMMARY_NEEDLE_LS_PREFIX.length);
          if (suffix.indexOf("|") < 0) { doomed.push(k); continue; }          if (k.indexOf(scopedPrefix) !== 0) continue;          if (!keep.has(k.slice(scopedPrefix.length))) doomed.push(k);
        }
        for (const k of doomed) localStorage.removeItem(k);
      } catch (_) {}
    }
    let lastSummarySkipped = 0;
    function makeSummaryItems(texts, adminName, needles, runKey, scope) {
      const ts = nowIso();
      const src = "summary:" + String(adminName || "管理员") + "#" + String(runKey || "");
      const made = texts.map((text, i) => {
        const it = {
          id: summaryItemId(runKey, i), text, done: false, actor: ACTOR,
          source: src,
          createdAt: ts, updatedAt: ts,
        };
        SUMMARY_ANCHOR_NEEDLES.set(it.id, needles);
        persistSummaryNeedle(it.id, needles, scope);        return it;
      });
      return (items) => {
        const base = Array.isArray(items) ? items : [];
        const prevIds = new Set(base.map((x) => String(x.id)));
        const updated = made.filter((m) => prevIds.has(String(m.id))).length;
        const out = mergeSummaryItems(base, made);
        lastSummarySkipped = updated;
        if (updated) {
          try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-dedup", { detail: { skipped: updated } })); } catch (_) {}
        }
        return out;
      };
    }
    function mergeSummaryItems(baseItems, madeItems) {
      const base = Array.isArray(baseItems) ? baseItems.slice() : [];
      const made = Array.isArray(madeItems) ? madeItems : [];
      const idx = new Map();
      for (let i = 0; i < base.length; i++) idx.set(String(base[i].id), i);
      let order = base.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0);
      for (const it of made) {
        const key = String(it.id);
        const at = idx.get(key);
        if (at === undefined) {
          order += 1;
          base.push({ ...it, order });
          idx.set(key, base.length - 1);
        } else {
          base[at] = { ...base[at], text: it.text, updatedAt: it.updatedAt };
        }
      }
      return base;
    }
    async function postSummary(sessionId, text) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "send", payload: { sessionId, text } }),
        });
        const ok = !!res.ok;
        if (!ok) {
          let code = "";
          try { const d = await res.json(); if (d && d.error) code = " " + (d.error.code || d.error); } catch (_) {}
          markSummarizeError("总结发送失败 HTTP " + res.status + code);
        }
        return ok;
      } catch (e) {
        markSummarizeError("总结发送失败：" + (e && e.message ? e.message : "网络错误"));
        return false;
      }
    }
    async function readRoomChat(roomId) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "room-chat", payload: { roomId } }),
        });
        const j = await res.json();
        if (!j || !j.ok) return null;
        return (j.value && j.value.items) || [];
      } catch (_) { return null; }
    }
    async function readRoomMeta(roomId) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST", credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "state", payload: {} }),
        });
        const j = await res.json();
        if (!j || !j.ok || !j.value) return null;
        const room = (j.value.rooms || []).find((r) => r && r.id === roomId);
        if (!room || !room.admin) return null;
        const bot = (j.value.bots || []).find((b) => b && b.id === room.admin);
        return bot && bot.name ? { adminId: String(room.admin), adminName: String(bot.name) } : null;
      } catch (_) { return null; }
    }
    const SUMMARY_WINDOW_TURNS = 5;
    const SUMMARY_MIN_TURNS = 3;
    const SUMMARY_MIN_MESSAGES = 2;
    const SUMMARY_MIN_CHARS = 50;
    function summaryIsOwnRequest(it) {
      if (!it) return false;
      const kind = String((it && it.kind) || "");
      if (kind && kind !== "user") return false;      return String((it && it.text) || "").indexOf(SUM_TAG) >= 0;
    }
    function summaryTurnStart(it) {
      if (!it) return false;
      if (summaryIsOwnRequest(it)) return false;      const kind = String(it.kind || "");
      if (kind) return kind === "user";
      return String(it.who || it.name || "") === "user";    }
    function summaryLineOf(it) {
      const text = String((it && it.text) || "").replace(/\s+/g, " ").trim();
      if (!text) return "";
      const who = String((it && (it.who || it.name)) || "user");
      return (who + ": " + text).slice(0, 200);
    }
    function pickSummaryWindow(items) {
      const list = Array.isArray(items) ? items : [];
      const starts = [];
      for (let i = 0; i < list.length; i++) if (summaryTurnStart(list[i])) starts.push(i);
      const userTurns = starts.length;
      const from = userTurns > SUMMARY_WINDOW_TURNS ? starts[userTurns - SUMMARY_WINDOW_TURNS] : 0;
      const picked = [];
      let selfTurn = false;
      for (let i = from; i < list.length; i++) {
        const it = list[i];
        if (summaryIsOwnRequest(it)) { selfTurn = true; continue; }
        if (summaryTurnStart(it)) selfTurn = false;
        if (selfTurn) continue;
        const line = summaryLineOf(it);
        if (!line) continue;
        picked.push({ line, chars: String((list[i] && list[i].text) || "").trim().length });
      }
      const kept = picked.length > 40 ? picked.slice(picked.length - 40) : picked;
      const lines = [];
      let charCount = 0;
      for (const it of kept) { lines.push(it.line); charCount += it.chars; }
      return { lines, userTurns, charCount };    }
    function shouldSkipSummary(win) {
      const lines = Array.isArray(win && win.lines) ? win.lines : [];
      if (lines.length < SUMMARY_MIN_MESSAGES) return true;
      return Number(win && win.charCount) < SUMMARY_MIN_CHARS;
    }
    function summaryGateMessage(win) {
      const turns = Number(win && win.userTurns) || 0;
      const reason = turns < SUMMARY_MIN_TURNS ? "不足 " + SUMMARY_MIN_TURNS + " 轮对话" : "正文过短";
      return "当前窗口内没有可总结的新进展（" + reason + "），本次不发送";
    }
    function buildSummaryRequest(adminName, materialLines) {
      const name = String(adminName == null ? "" : adminName).trim();
      if (!name) throw new Error("buildSummaryRequest: 管理员名缺失，拒绝发出无点名请求");
      const lines = (Array.isArray(materialLines) ? materialLines : [])
        .map((l) => String(l == null ? "" : l).replace(/\s+/g, " ").trim().slice(0, 200))
        .filter((l) => l)
        .slice(0, 40);
      if (!lines.length) throw new Error("buildSummaryRequest: 素材为空，拒绝构造无素材请求");
    // Prompt wording is a behavioral contract; the fixture is generated without editing these strings.
    const SUM_PROMPT_HEAD =
      "【本群进展总结】你是本群的进展记录员。任务不是概括大家在聊什么，而是从附件素材里挑出**已经做完**的那一件可交付的事，写成一条待办条目。\n" +
      "\n" +
      "按这个顺序判断，不要跳步：\n" +
      "1. 先只认「已经做完」的事：修好了、补上了、上线了、跑过一轮没问题、重建完成、补进索引、通过回归测试——这些是已发生的结果。素材里后面的话纠正前面的话时，以后面那句为准：前面说过「效果过关」「改成某某样子」，后面又说「那东西其实没动、变的是别的东西」，就当那东西没做过，改去写后面那件真做完的。\n" +
      "2. 排除不算进展的：打算做、明天再看、延到之后、待验证、请假、值班、开会安排、报修杂务、闲聊、寒暄。它们在附件里出现过，也不进条目。\n" +
      "3. 先按「能不能交给人看」筛一遍，留下产出物：会务、行政、生活类的一律不取（会议纪要、值班、请假、报修这类都不算产出物），无论它们是打算做还是已经做完。剩下的产出物有多件时，再判断它们是不是同一件事：同一件事的完成链可以合写成一条（比如修好之后上线，顺带把文档同步更新了）；同一件事里的支线小改动不写（比如顺手把某个超时告警调短）；互不相干的多件事不许合写，只取素材里最先出现的那一件，其余不写。\n" +
      "4. 落笔时只写已经做完的动作：同一件事里做完的动作照写，还没做的下一步一律不写（明天再看、以后再说、待验证、明日验证这类都不写）。只有这件事除了「已经发版、验证还没做」之外没有任何完成证据时，才整件不写。\n" +
      "5. 一件做完的事都没有，就只回一行：- 无进展；素材里只有过程证据、没有对同一件事的白话叫法，也算没有可写的事，同样只回这一行。\n" +
      "\n" +
      "输出是一条最多两行的待办：第一行以 - 开头（连字符后面跟一个空格），写清这是哪件事、哪个东西（场景或对象）——要让没参与这段对话的人也读得出在说哪个东西；第二行另起一行，写这件事做成了什么、对谁有用（结果或影响）。最多两行，不要三行；一行能说清就只写一行，不要为了凑两行把一句话拆开。整条连 - 和换行一起不超过 50 字（换行算 1 个字）。用完整词收尾，不要半句。不要把一件拆成多条。措辞用附件里的说法，不加附件里没有的细节。写清楚做的是哪个东西：即使素材里那一轮用的是笼统的说法，只要它对这件东西有更具体的叫法（比如「配置面板」），就照那个具体叫法写，别换成更笼统的词（比如只写「面板」）。但代码目录名、文件名、类名（ask-replace、client.js、.bt-xxx 这类）不算「说法」，别拿它顶替做了什么：这件事是替换，就写清换掉了什么、换成了什么；是清理，就写清删了什么，有东西原样保留也写出来。任务编号、版本代号、线路名（patrol-0946、v7、dialogs 线、11 号稿、stage3 这类）也一样不算「说法」：它们最多当附带标注，不能当这条待办的主语或唯一指认。这一条按形态判、不按清单判，别只盯着下面这几个例子：主语段里出现以「壳」「稿」「线」结尾的短内部称呼（字母或数字打头、指某个界面壳/某号稿/某条线的那种叫法），或主语本身就是版本、编号（v 加数字、单词加连字符加数字、stage 加数字），都算内部称呼，不能拿来指认这件东西。主语要写成「这东西是干什么的」：让人读得出它是界面、脚本、面板、名单、报表、侧边栏还是导出功能，而不是只读得出它在团队里的代号。素材里对同一件东西另有白话叫法（按它是哪一类东西、干什么用来叫），就用白话叫法，编号能省就省；素材里只有代号、看不出它是干什么的，就按它做的事写，别把代号当名字。过程证据（签字、验收、通过评审、效果图、截图、哈希、回归、收口、留证这类）同样不算「说法」：最多当附带标注，不能当这条待办的主语或唯一指认——要写的是被改的东西和它可见的变化（哪个东西、变成什么样）；把这些过程词剥掉后读不出「改了什么」的，这一条就不写。\n" +
      "例子（错的不要学）：`- 验收通过，签字件已归档：相关改动已完成`——这条第一行以「验收」起头、写的是过程，读的人看不出改的是哪个东西。同一件事该写成：`- 搜索框提示改成随输入即时过滤，中文输入法不再丢字`。\n" +
      "硬约束：第一行不许以验收、签字、通过、效果图、回归、收口这类词起头。50 字装不下时，先保「哪件事、做成了什么」，长名字能省就省。不要写「上一条」「本条」「最终交付」「无需再调用工具」这类在说自己的话。除这一条待办外不要输出别的内容。\n" +
      "\n" +
      "附件（仅这些素材，禁止追忆附件之外的更早内容）：\n" +
      "```\n";
      return "@" + name + " " + SUM_PROMPT_HEAD + lines.join("\n") + "\n```\n";
    }
    function sumSleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

    async function onSummarize(menuNode) {
      if (summarizeInFlight) return;
      const isRoom = store.scopeKind === "room" && !!store.scope;
      if (!isRoom) {
        markSummarizeError("当前不是群聊房，无法总结本群进展");
        return;
      }
      const sessionId = isRoom ? store.scope : (store.scope || "");
      if (!sessionId) { markSummarizeError("总结失败：未定位到当前群会话"); return; }
      const clickScope = store.scope;
      const clickScopeKind = store.scopeKind;
      summarizeInFlight = true;
      applySummarizeVisualState();      const detail = { request: null, scope: store.scope, scopeKind: store.scopeKind, sessionId, at: Date.now() };

      try {
        let baseIds = new Set();
        let baseItems = null;
        if (isRoom) {
          baseItems = await readRoomChat(sessionId);
          if (baseItems) baseIds = new Set(baseItems.map((it) => String(it.id)));
        }
        const win = pickSummaryWindow(baseItems);
        if (win.userTurns < SUMMARY_MIN_TURNS || shouldSkipSummary(win)) {
          markSummarizeError(summaryGateMessage(win));
          return;
        }
        const material = summaryMaterialLines(win.lines, clickScope);
        const materialGrams = summaryGrams(material.join("\n"));
        const meta = await readRoomMeta(sessionId);
        if (!meta) { markSummarizeError("总结失败：取不到本群管理员（state 无 admin），未发送"); return; }
        const request = buildSummaryRequest(meta.adminName, win.lines);
        try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summarize", { detail: { ...detail, request } })); } catch (_) {}
        const ok = await postSummary(sessionId, request);
        if (ok) closePlusMenuNatively(menuNode);
        try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summarize-sent", { detail: { ok, sessionId, at: Date.now() } })); } catch (_) {}
        if (!ok) return;
        const POLL_MS = 1000;
        const STABLE_MS = 1200;
        const DEADLINE_MS = SUM_REPLY_DEADLINE_MS;
        const started = Date.now();
        let body = null;
        let runKey = "";
        let candKey = "";
        let candSince = 0;
        let candText = "";
        let candName = "";
        while (Date.now() - started < DEADLINE_MS) {
          await sumSleep(POLL_MS);
          const items = await readRoomChat(sessionId);
          if (!items) continue;          const fresh = items.filter((it) =>
            !baseIds.has(String(it.id)) && isAdminBodyItem(it) &&
            (!meta.adminId || it.botId === meta.adminId) &&
            !/admin-passed|管理员未回复|\[PASS\]/i.test(String(it.text || "")));
          if (fresh.length) {
            const firstFresh = fresh[0];
            const joined = String(firstFresh.text || "");
            const key = joined.replace(/\s+/g, "");
            const now = Date.now();
            if (key !== candKey) { candKey = key; candSince = now; candText = joined; candName = firstFresh.name; }
            else if (now - candSince >= STABLE_MS) {
              body = { text: candText, name: candName };
              runKey = String(firstFresh.id);              break;
            }
          } else {
            candKey = ""; candSince = 0; candText = ""; candName = "";
          }
        }
        if (!body) { markSummarizeError("总结失败：管理员在 180 秒内未回复"); return; }

        const texts = parseSummaryBody(body.text, materialGrams);
        if (!texts.length) {
          const reason = lastSummaryReject || "no-material-support";
          if (reason === "no-progress-declared") {
            showSummaryNotice("本群窗口内没有已完成的事项，本次不写入", "·");
            store.lastOutcome = "no-progress";
            try {
              document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-rejected", {
                detail: { reason, sessionId, at: Date.now() },
              }));
            } catch (_) {}
            return;
          }
          const msg = reason === "no-list-line"
            ? "总结未写入：管理员回复里没有可解析的列表条目"
            : reason === "too-short"
              ? "总结未写入：管理员回复太短，没有可落库的完整事项"
              : "总结未写入：管理员回复里的内容与本群窗口素材零重合，已被判据拦下";
          markSummarizeError(msg);
          store.lastOutcome = reason;
          try {
            document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-rejected", {
              detail: { reason, sessionId, at: Date.now() },
            }));
          } catch (_) {}
          return;
        }
        store.lastOutcome = "added";
        if (store.scope !== clickScope || store.scopeKind !== clickScopeKind) {
          markSummarizeError("已切换到别的房，本条总结未写入");
          return;
        }
        const rawBody = String(body.text || "");
        const squeezed = rawBody.replace(/\s+/g, "");
        const mdStripped = rawBody.replace(LIST_LEAD_STRIP_RE, "").replace(/\s+/g, "");
        const needles = [];
        const c1 = squeezed.slice(0, SUM_ANCHOR_NEEDLE_LEN);
        if (c1) needles.push(c1);
        const c2 = mdStripped.slice(0, SUM_ANCHOR_NEEDLE_LEN);
        if (c2 && c2 !== c1) needles.push(c2);
        const beforeIds = new Set(store.items.map((x) => String(x.id)));
        const saved = await mutateAndSave(makeSummaryItems(texts, body.name, needles, runKey, clickScope));
        if (saved) {
          const addedIds = store.items.filter((x) => !beforeIds.has(String(x.id))).map((x) => x.id);
          const addedSkipped = texts.length - addedIds.length;
          expandPanelToFirstAdded(addedIds);
          if (addedSkipped > 0) {
            showSummaryNotice("条目已存在，跳过 " + addedSkipped + " 条重复项", "·");
            try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-dedup-notice", { detail: { skipped: addedSkipped } })); } catch (_) {}
          }
        }
      } finally {
        summarizeInFlight = false;
        applySummarizeVisualState();      }
    }
    const SUMMARIZE_DISABLED = false;
    function injectAnchorMenuItems() {
      if (stopped || typeof document === "undefined") return;
      if (SUMMARIZE_DISABLED) return;      const menus = document.querySelectorAll(".bt-plus-menu");
      for (const menu of menus) {
        if (menu.hasAttribute("data-leaving")) continue;
        const existed = menu.querySelector("[" + MENU_ITEM_ATTR + "]");
        if (existed) { applySummarizeVisualState(); continue; }        const item = document.createElement("button");
        item.setAttribute("type", "button");
        item.setAttribute("role", "menuitem");
        item.setAttribute(MENU_ITEM_ATTR, "");
        item.__dtFibre = FIBRE;
        item.appendChild(lineIcon(SUMMARY_ICON_PATHS, 15));
        const label = document.createElement("span");
        label.className = "bt-menu-label";
        label.textContent = SUM_IDLE_LABEL;
        item.appendChild(label);
        item.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (summarizeInFlight) return;          onSummarize(menu);
        });
        menu.appendChild(item);
        applySummarizeVisualState();      }
    }
    function findTurnNodeByText(text) {
      const needle = String(text || "").replace(/\s+/g, "").trim();
      if (!needle) return null;
      const holders = Array.from(document.querySelectorAll("[data-chat-turn]"));
      for (const holder of holders) {
        if (holder.hasAttribute("hidden")) continue;
        if (holder.getBoundingClientRect().height <= 0) continue;
        const t = (holder.textContent || "").replace(/\s+/g, "").trim();
        if (t && t.indexOf(needle) !== -1) return holder;
      }
      return null;
    }
    function scrollToAnchor(text) {
      const node = findTurnNodeByText(text);
      if (node) {
        try { node.scrollIntoView({ behavior: "smooth", block: "center" }); }
        catch (_) { node.scrollIntoView(); }
        return { node, turn: node.getAttribute("data-chat-turn") };
      }
      return { node: null, turn: null };
    }

    function ensureBtn() {
      if (btn) return btn;
      btn = document.createElement("button");
      btn.setAttribute(BTN_ATTR, "");
      btn.setAttribute("type", "button");
      btn.setAttribute("aria-label", "打开待办清单");
      btn.setAttribute("title", "待办清单");
      btn.setAttribute("aria-controls", PANEL_ID);
      btn.setAttribute("aria-expanded", "false");
      btn.__dtFibre = FIBRE;
      btn.appendChild(checklistSvg());
      const btnCount = document.createElement("span");
      btnCount.className = "tdl-count";
      btn.appendChild(btnCount);
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePanel();
      });
      return btn;
    }

    function ensurePanel() {
      if (panel && panel.isConnected) return panel;
      resetRowCache();
      panel = document.createElement("div");
      panel.setAttribute(PANEL_ATTR, "");
      panel.id = PANEL_ID;      panel.classList.add("bt-menu");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "待办清单");
      panel.__dtFibre = FIBRE;
      panel.hidden = true;

      const head = document.createElement("div");
      head.className = "bt-menu-sub-head";
      const title = document.createElement("span");
      title.textContent = "待办";
      const scopeLabel = document.createElement("span");
      scopeLabel.className = "tdl-scope";
      head.append(title, scopeLabel);

      const err = document.createElement("div");
      err.className = "bt-note bt-danger tdl-error";
      err.hidden = true;

      const composer = document.createElement("div");
      composer.className = "tdl-new";
      const plus = document.createElement("button");
      plus.className = "bt-icon-btn tdl-plus";
      plus.setAttribute("type", "button");
      plus.setAttribute("aria-label", "新建待办");
      plus.appendChild(lineIcon(PLUS_PATHS, 16));
      const input = document.createElement("textarea");
      input.className = "bt-input bt-bs-input bt-bs-area tdl-new-input tdl-new-area";
      input.rows = 1;
      input.setAttribute("placeholder", "新建待办，回车添加（Shift+Enter 换行）");
      input.setAttribute("aria-label", "新建待办内容");
      const hint = document.createElement("span");
      hint.className = "tdl-hint";
      hint.textContent = "≤" + MAX_TEXT;
      composer.append(plus, input, hint);

      const list = document.createElement("div");
      list.className = "tdl-list";

      input.addEventListener("input", () => {
        store.draft = input.value;
        hint.textContent = [...input.value].length + "/" + MAX_TEXT;
        autoGrow(input);
      });
      const resetInput = () => { input.value = ""; autoGrow(input); hint.textContent = "0/" + MAX_TEXT; };
      const submit = () => {
        const t = clipText(store.draft || input.value);
        if (!t) return;
        const mut = addItem(t);
        if (!mut) return;
        const backup = store.draft;
        store.draft = "";
        resetInput();
        mutateAndSave(mut).then((ok) => {
          if (!ok) {
            store.draft = backup;            if (!open) return;
            input.value = backup;
            autoGrow(input);
            hint.textContent = [...backup].length + "/" + MAX_TEXT;
            input.focus();
          }
        });
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          submit();
        }
      });
      plus.addEventListener("click", () => {
        submit();
        input.focus();
      });

      const undo = document.createElement("div");
      undo.className = "bt-note tdl-undo";
      undo.hidden = true;
      const undoMsg = document.createElement("span");
      undoMsg.textContent = "已删除 ·";
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "tdl-undo-btn";
      undoBtn.textContent = "撤销";
      undoBtn.setAttribute("aria-label", "撤销删除");
      undoBtn.addEventListener("click", () => {
        if (!undoItem || !undoCtx || !ctxLive(undoCtx)) { clearUndo(); return; }
        const target = undoItem;
        clearUndo();
        mutateAndSave(restoreItem(target));
      });
      undo.append(undoMsg, undoBtn);

      const status = document.createElement("span");
      status.className = "tdl-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.setAttribute("data-visible", "false");
      panelStatus = status;

      panel.append(head, err, undo, composer, status, list);
      (document.body || document.documentElement).appendChild(panel);
      return panel;
    }

    function headEl() {
      return document.querySelector(".bt-head");
    }
    function anchorEl() {
      const h = headEl();
      return (h && (h.querySelector(".bt-island") || h.querySelector(".bt-pill"))) || h;
    }
    function mountBtn() {
      if (stopped || !btn) return;
      if (btn.isConnected && btn.parentElement && btn.parentElement.classList &&
          btn.parentElement.classList.contains("bt-head")) return;
      const head = headEl();
      if (!head) return;
      if (getComputedStyle(head).position === "static") head.style.position = "relative";
      head.appendChild(btn);      btn.style.removeProperty("left");
      btn.style.removeProperty("top");
    }

    function place() {
      if (stopped) return;
      ensureBtn();
      mountBtn();
      ensurePanel();
      if (btn) {
        btn.setAttribute(
          "aria-label",
          "打开待办清单，" + pendingCount() + " 项未完成"
        );
      }
      if (panel && !panel.hidden) placePanel();
    }

    let relockObserver = null;
    function ensureRelock() {
      if (relockObserver || typeof MutationObserver !== "function" || !document.body) return;
      relockObserver = new MutationObserver(() => {
        if (stopped || !btn) return;
        if (btn.isConnected && btn.parentElement && btn.parentElement.classList &&
            btn.parentElement.classList.contains("bt-head")) return;
        mountBtn();
      });
      relockObserver.observe(document.body, { childList: true, subtree: true });
    }
    function stopRelock() {
      if (relockObserver) { relockObserver.disconnect(); relockObserver = null; }
    }

    function placePanel() {
      const narrow = window.innerWidth <= NARROW;
      const target = anchorEl();
      const tr = target ? target.getBoundingClientRect() : null;
      if (narrow) {
        const pod = document.querySelector(".bt-head .bt-goal-pod");
        const anchorBottom = pod ? pod.getBoundingClientRect().bottom : (tr ? tr.bottom : 50);
        const w = Math.min(380, window.innerWidth - 24);
        const anchorLeft = tr ? tr.left : (window.innerWidth - w) / 2;
        const left = Math.round(Math.max(12, Math.min(window.innerWidth - w - 12, anchorLeft)));
        const top = Math.round(anchorBottom + 12);
        panel.dataset.pos = "anchor-bottom";
        panel.style.left = left + "px";
        panel.style.right = "auto";
        panel.style.width = w + "px";
        panel.style.top = top + "px";
        panel.style.bottom = "auto";
        panel.style.maxHeight = Math.min(Math.round(window.innerHeight * 0.65), Math.max(120, window.innerHeight - top - 12)) + "px";
      } else {
        panel.dataset.pos = "left";
        const left = Math.max(12, Math.round((tr ? tr.left : window.innerWidth / 2 - 190) - 392));
        panel.style.left = left + "px";
        panel.style.right = "auto";
        panel.style.width = "380px";
        panel.style.top = Math.round(tr ? tr.top : 10) + "px";
        panel.style.bottom = "auto";
        panel.style.maxHeight = "65vh";
      }
    }

    // Reuse rows by id so rendering preserves focus, expansion, and uncommitted edits.
    function rowFor(item) {
      const key = String(item.id);
      const cached = rowCache.get(key);
      if (cached) {
        cached.sync(item);
        return cached.wrap;
      }
      const built = buildRow(item);
      rowCache.set(key, built);
      return built.wrap;
    }

    function buildRow(item) {
      const wrap = document.createElement("div");
      wrap.className = "tdl-row-wrap";
      wrap.dataset.dtid = item.id;
      let cur = item;
      const row = document.createElement("div");
      row.className = "bt-task-line tdl-row";

      const checkWrap = document.createElement("label");
      checkWrap.className = "tdl-check-wrap";
      const check = document.createElement("input");
      check.className = "tdl-check";
      check.setAttribute("type", "checkbox");
      check.checked = !!item.done;
      check.setAttribute("aria-label", (item.done ? "取消完成：" : "标记完成：") + item.text);
      check.addEventListener("change", () => {
        editing.delete(item.id);
        mutateAndSave(setDone(item.id, check.checked));
      });
      checkWrap.appendChild(check);

      const srcStr = String(item.source || "");
      const isSummary = /^summary:/.test(srcStr);
      let summaryBotName = "";
      let summaryWhen = "";
      let summaryMark = null;
      if (isSummary) {
        const hash = srcStr.indexOf("#");
        summaryBotName = srcStr.slice("summary:".length, hash === -1 ? undefined : hash) || "管理员";
        try {
          const when = new Date(item.createdAt);
          if (!isNaN(when.getTime())) summaryWhen = when.toLocaleString("zh-CN", { hour12: false });
        } catch (_) {}
        summaryMark = document.createElement("span");
        summaryMark.className = "tdl-summary-mark";
        summaryMark.setAttribute("data-dt-summary-mark", "");
        summaryMark.setAttribute("title", "由 " + summaryBotName + " 总结生成 · 来源：" + summaryWhen);
        summaryMark.textContent = "总结";
      }

      const label = document.createElement("div");
      label.className = "tdl-row-label" + (item.done ? " tdl-done" : "");
      label.dataset.dtid = item.id;
      label.setAttribute("role", "button");
      label.setAttribute("tabindex", "0");
      const labelFull = editing.has(item.id) ? editing.get(item.id) : item.text;
      const setLabelText = (fullText) => {
        const pv = rowLabelPreview(fullText);
        if (label.textContent !== pv.text) label.textContent = pv.text;
        if (pv.truncated) {
          if (label.getAttribute("aria-label") !== String(fullText)) label.setAttribute("aria-label", String(fullText));
        } else if (label.hasAttribute("aria-label")) {
          label.removeAttribute("aria-label");
        }
      };
      setLabelText(labelFull);
      const commit = () => {
        const val = editing.get(item.id);
        if (val == null || clipText(val) === cur.text) {
          editing.delete(item.id);
          return;
        }
        mutateAndSave(setText(item.id, val)).then((ok) => {
          if (ok) editing.delete(item.id);
          else render();
        });
      };

      const del = document.createElement("button");
      del.className = "bt-icon-btn tdl-del";
      del.setAttribute("type", "button");
      const delLabelText = [...String(item.text || "")];
      del.setAttribute("aria-label", "删除待办：" + (delLabelText.length > 20 ? delLabelText.slice(0, 20).join("") + "…" : delLabelText.join("")));
      del.appendChild(lineIcon(TRASH_PATHS, 16));
      del.addEventListener("click", () => {
        editing.delete(item.id);
        const ctx = captureCtx();
        const deleted = { ...cur };
        mutateAndSave(delItem(item.id)).then((ok) => {
          if (ok && ctxLive(ctx)) showUndo(ctx, deleted);
        });
      });

      row.append(checkWrap, label, del);
      if (summaryMark) row.insertBefore(summaryMark, del);

      const rowId = "tdl-exp-row-" + String(item.id);
      const bodyId = "tdl-exp-body-" + String(item.id);
      const expandRow = document.createElement("div");
      expandRow.className = "tdl-expand-row";
      expandRow.id = rowId;
      expandRow.dataset.closed = "true";
      expandRow.setAttribute(ANCHOR_ENTRY_ATTR, "");      if (isSummary) expandRow.setAttribute("data-dt-summary-anchor", "");

      const expandBody = document.createElement("div");
      expandBody.className = "tdl-expand-body";
      expandBody.id = bodyId;
      expandBody.dataset.closed = "true";
      expandRow.append(expandBody);

      let bodyBuilt = false;
      let jumpBtn = null;
      let expandText = null;
      let renderMeta = () => {};

      let createdText = "";
      try {
        const d = new Date(item.createdAt);
        if (!isNaN(d.getTime())) createdText = d.toLocaleString("zh-CN", { hour12: false });
      } catch (_) {}

      label.setAttribute("aria-controls", rowId + " " + bodyId);

      const announce = (text, visible) => {
        if (!panelStatus) return;
        const seq = ++panelStatusSeq;
        panelStatus.setAttribute("data-visible", visible ? "true" : "false");
        panelStatus.textContent = "";
        const write = () => {
          if (seq !== panelStatusSeq || !panelStatus) return;
          panelStatus.textContent = text;
        };
        try { requestAnimationFrame(write); } catch (_) { write(); }
      };
      const ensureBody = () => {
        if (bodyBuilt) return;
        bodyBuilt = true;

        jumpBtn = document.createElement("button");
        jumpBtn.className = "bt-icon-btn tdl-expand-jump";
        jumpBtn.setAttribute("type", "button");
        jumpBtn.setAttribute("aria-label", isSummary ? "跳到总结原文" : "跳到来源轮次");
        jumpBtn.appendChild(lineIcon(JUMP_ROUTE_PATHS, 16, "0 0 24 24", "2"));

        expandText = document.createElement("textarea");
        expandText.className = "tdl-expand-text";
        expandText.setAttribute("aria-label", "待办全文");
        expandText.value = editing.has(item.id) ? editing.get(item.id) : cur.text;
        expandText.rows = 1;
        expandText.dataset.dtid = item.id;
        expandText.__dtId = item.id;
        if (store.scopeState !== "ready") expandText.readOnly = true;

        const expandMeta = document.createElement("p");
        expandMeta.className = "tdl-expand-meta";
        renderMeta = () => {
          const turn = expandRow.getAttribute(ANCHOR_TURN_ATTR);
          const parts = [];
          if (createdText && !isSummary) parts.push("创建于 " + createdText);
          if (turn) parts.push((isSummary ? "总结原文：第 " : "来源：第 ") + turn + " 轮");
          expandMeta.textContent = parts.join(" · ");
          expandMeta.hidden = parts.length === 0;
        };
        renderMeta();

        let summarySource = null;
        if (isSummary) {
          summarySource = document.createElement("p");
          summarySource.className = "tdl-expand-source";
          summarySource.setAttribute("data-dt-summary-source", "");
          summarySource.textContent =
            "由 " + summaryBotName + " 总结生成" + (summaryWhen ? " · " + summaryWhen : "");
        }

        jumpBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const needles = SUMMARY_ANCHOR_NEEDLES.get(item.id) || readSummaryNeedle(item.id, store.scope) || null;
          let hit = null;
          if (isSummary && needles && needles.length) {
            for (const needle of needles) {
              hit = scrollToAnchor(needle);
              if (hit && hit.turn != null) break;
            }
          } else {
            hit = scrollToAnchor(cur.text);
          }
          if (hit && hit.turn != null) {
            expandRow.setAttribute(ANCHOR_TURN_ATTR, String(hit.turn));
            expandRow.removeAttribute(ANCHOR_MISS_ATTR);
            showSummaryNotice(isSummary ? "已跳到总结原文" : "已跳到第 " + hit.turn + " 轮");
            closePanel(false);
            const landed = hit.node && typeof hit.node.focus === "function" ? hit.node : null;
            if (landed) {
              try {
                if (!landed.hasAttribute("tabindex")) landed.setAttribute("tabindex", "-1");
                landed.focus({ preventScroll: true });
              } catch (_) {}
            }
            renderMeta();          } else {
            expandRow.setAttribute(ANCHOR_MISS_ATTR, "");
            expandRow.removeAttribute(ANCHOR_TURN_ATTR);
            announce("未找到来源轮次，可稍后重试", true);            renderMeta();
          }
        });

        expandText.addEventListener("input", () => {
          editing.set(item.id, expandText.value);
          setLabelText(expandText.value);
          fitExpandText(expandText);        });
        expandText.addEventListener("change", commit);
        expandText.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit();
            expandText.blur();
          }
        });

        if (summarySource) expandBody.append(expandText, summarySource, expandMeta);
        else expandBody.append(expandText, expandMeta);
        expandRow.insertBefore(jumpBtn, expandBody);
        jumpBtn.setAttribute("inert", "");
        expandBody.setAttribute("inert", "");
      };

      let expanded = expandedRows.has(item.id);
      const applyExpanded = () => {
        expandRow.dataset.closed = expanded ? "false" : "true";
        expandBody.dataset.closed = expanded ? "false" : "true";
        if (jumpBtn) {
          if (expanded) jumpBtn.removeAttribute("inert");
          else jumpBtn.setAttribute("inert", "");
        }
        if (expanded) expandBody.removeAttribute("inert");
        else expandBody.setAttribute("inert", "");
        label.setAttribute("aria-expanded", expanded ? "true" : "false");
      };
      if (expanded) ensureBody();
      applyExpanded();
      if (expanded && expandText) {
        try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {}
      }
      const setExpanded = (next, focusTarget) => {
        if (expanded === next) return;
        expanded = next;
        if (next) expandedRows.add(item.id); else expandedRows.delete(item.id);
        if (next) ensureBody();
        applyExpanded();
        if (next && expandText) fitExpandText(expandText);
        announce(next ? "已展开来源信息" : "已收起", false);
        if (focusTarget) { try { focusTarget.focus(); } catch (_) {} }
      };
      label.addEventListener("click", (e) => {
        if (e.detail > 1) return;
        setExpanded(!expanded);
      });
      label.addEventListener("keydown", (e) => {
        const isEnter = e.key === "Enter" && !e.shiftKey && !e.altKey;
        const isSpace = e.key === " " || e.key === "Spacebar";
        if (!isEnter && !isSpace) return;
        e.preventDefault();
        setExpanded(!expanded);
      });

      if (store.scopeState !== "ready") {
        check.disabled = true;
        del.disabled = true;
      }
      wrap.append(row, expandRow);

      const sync = (next) => {
        cur = next;
        const done = !!next.done;
        const text = editing.has(item.id) ? editing.get(item.id) : next.text;
        if (check.checked !== done) check.checked = done;
        const checkAria = (done ? "取消完成：" : "标记完成：") + text;
        if (check.getAttribute("aria-label") !== checkAria) check.setAttribute("aria-label", checkAria);
        const cls = "tdl-row-label" + (done ? " tdl-done" : "");
        if (label.className !== cls) label.className = cls;
        setLabelText(text);
        const delChars = [...String(text || "")];
        const delName = "删除待办：" + (delChars.length > 20 ? delChars.slice(0, 20).join("") + "…" : delChars.join(""));
        if (del.getAttribute("aria-label") !== delName) del.setAttribute("aria-label", delName);
        if (bodyBuilt) {
          const focused = document.activeElement === expandText;
          if (!focused && !editing.has(item.id) && expandText.value !== next.text) {
            expandText.value = next.text;
            if (expanded) { try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {} }
          }
          const ro = store.scopeState !== "ready";
          if (expandText.readOnly !== ro) expandText.readOnly = ro;
        }
        const dis = store.scopeState !== "ready";
        if (check.disabled !== dis) check.disabled = dis;
        if (del.disabled !== dis) del.disabled = dis;
        const shouldExpand = expandedRows.has(item.id);
        if (shouldExpand !== expanded) {
          expanded = shouldExpand;
          if (shouldExpand) ensureBody();
          applyExpanded();
          if (shouldExpand && expandText) {
            try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {}
          }
        }
      };
      return { wrap, sync };
    }

    function renderUndo() {
      if (!panel) return;
      const bar = panel.querySelector(".tdl-undo");
      if (!bar) return;
      const hidden = !(undoItem && undoCtx && ctxLive(undoCtx));
      if (bar.hidden !== hidden) bar.hidden = hidden;
    }
    function clearUndo() {
      if (undoTimer !== null) { clearTimeout(undoTimer); undoTimer = null; }
      undoCtx = null;
      undoItem = null;
      renderUndo();
    }
    function showUndo(ctx, item) {
      if (undoTimer !== null) clearTimeout(undoTimer);
      undoCtx = ctx;
      undoItem = { ...item };
      renderUndo();
      undoTimer = setTimeout(() => {
        undoTimer = null;
        undoCtx = null;
        undoItem = null;
        renderUndo();
      }, 4000);
    }

    function pruneExpandedRows() {
      if (!store.ready) return;
      if (!expandedRows.size) return;
      const live = new Set(store.items.map((x) => String(x.id)));
      for (const id of expandedRows) if (!live.has(String(id))) expandedRows.delete(id);
    }

    function positionRows(container, rows) {
      let anchor = null;      for (let i = rows.length - 1; i >= 0; i--) {
        const node = rows[i];
        if (node.parentNode !== container || node.nextSibling !== anchor) {
          container.insertBefore(node, anchor);
        }
        anchor = node;
      }
    }

    function sweepRows(container, rows, keep) {
      const wanted = new Set(rows);
      for (const child of [...container.childNodes]) {
        if (wanted.has(child)) continue;
        if (keep && keep.has(child)) continue;
        container.removeChild(child);
      }
    }

    // Collapsed content must leave both the tab order and the accessibility tree.
    function applyDoneInert() {
      const outer = doneBodyNode && doneBodyNode.parentNode;
      if (!outer) return;
      const wantInert = !doneExpanded;
      const has = outer.hasAttribute("inert");
      if (wantInert && !has && outer.contains(document.activeElement)) {
        try { if (doneToggleNode) doneToggleNode.focus(); } catch (_) {}
      }
      if (wantInert && !has) outer.setAttribute("inert", "");
      else if (!wantInert && has) outer.removeAttribute("inert");
    }

    function ensureDoneSec() {
      if (doneSecNode) return;
      const sec = document.createElement("div");
      sec.className = "bt-sec tdl-done-group";
      sec.dataset.collapsed = doneExpanded ? "false" : "true";
      const headWrap = document.createElement("div");
      headWrap.className = "bt-sec-head-wrap";
      const secId = "tdl-done-" + newId();
      const toggle = document.createElement("button");
      toggle.className = "bt-sec-head tdl-done-toggle";
      toggle.setAttribute("type", "button");
      toggle.setAttribute("aria-controls", secId);
      const caret = document.createElement("span");
      caret.className = "bt-sec-chev";
      caret.appendChild(lineIcon(CHEVRON_PATHS, 14));
      const title = document.createElement("span");
      title.className = "bt-sec-title";
      title.textContent = "已完成";
      const cnt = document.createElement("span");
      cnt.className = "bt-sec-count";
      toggle.append(caret, title, cnt);
      toggle.addEventListener("click", () => {
        doneExpanded = !doneExpanded;
        sec.dataset.collapsed = doneExpanded ? "false" : "true";
        toggle.setAttribute("aria-expanded", doneExpanded ? "true" : "false");
        applyDoneInert();
        const n = doneCountNode ? doneCountNode.textContent : "";
        toggle.setAttribute("aria-label", (doneExpanded ? "折叠" : "展开") + "已完成待办，" + n + " 项");
      });
      headWrap.appendChild(toggle);
      const bodyOuter = document.createElement("div");
      bodyOuter.className = "bt-sec-body";
      const bodyIn = document.createElement("div");
      bodyIn.className = "bt-sec-body-in tdl-done-list";
      bodyIn.id = secId;
      bodyOuter.appendChild(bodyIn);
      sec.append(bodyOuter, headWrap);
      doneSecNode = sec;
      doneBodyNode = bodyIn;
      doneToggleNode = toggle;
      doneCountNode = cnt;
      applyDoneInert();
    }

    function syncDoneSec(n) {
      if (!doneSecNode) return;
      const collapsed = doneExpanded ? "false" : "true";
      if (doneSecNode.dataset.collapsed !== collapsed) doneSecNode.dataset.collapsed = collapsed;
      applyDoneInert();
      const expanded = doneExpanded ? "true" : "false";
      if (doneToggleNode.getAttribute("aria-expanded") !== expanded) doneToggleNode.setAttribute("aria-expanded", expanded);
      const cntText = String(n);
      if (doneCountNode.textContent !== cntText) doneCountNode.textContent = cntText;
      const aria = (doneExpanded ? "折叠" : "展开") + "已完成待办，" + cntText + " 项";
      if (doneToggleNode.getAttribute("aria-label") !== aria) doneToggleNode.setAttribute("aria-label", aria);
    }

    function pruneRowCache() {
      if (!rowCache.size) return;
      for (const [key, entry] of [...rowCache]) {
        if (!entry.wrap.isConnected) rowCache.delete(key);
      }
    }

    function resetRowCache() {
      rowCache.clear();
      doneSecNode = null;
      doneBodyNode = null;
      doneToggleNode = null;
      doneCountNode = null;
      emptyNode = null;
      lastErrMsg = "";
    }

    function render() {
      if (stopped || !panel) return;
      pruneSummaryNeedleKeys(store.scope);      pruneExpandedRows();      const err = panel.querySelector(".tdl-error");
      const list = panel.querySelector(".tdl-list");
      const footInput = panel.querySelector(".tdl-new-input");
      const scopeEl = panel.querySelector(".tdl-scope");
      const resolving = store.scopeState === "resolving";
      const suspended = store.scopeState === "suspended";
      const writable = store.scopeState === "ready";
      const scopeTextNow = resolving ? "" : scopeText(store.scopeKind, store.scopeLabel);
      if (scopeEl && scopeEl.textContent !== scopeTextNow) scopeEl.textContent = scopeTextNow;
      renderUndo();      const composer = panel.querySelector(".tdl-new");
      if (composer) composer.toggleAttribute("inert", !writable);

      const pending = pendingCount();
      const count = btn ? btn.querySelector(".tdl-count") : null;
      if (count) {
        const countText = pending > 0 ? String(pending) : "";
        if (count.textContent !== countText) count.textContent = countText;
        if (btn) btn.setAttribute("aria-label", pending > 0 ? ("打开待办清单，" + pending + " 项未完成") : "打开待办清单");
      }

      if (store.error) {
        if (err.hidden) err.hidden = false;
        if (lastErrMsg !== store.error.msg) {
          lastErrMsg = store.error.msg;
          err.textContent = "";
          const mark = document.createElement("span");
          mark.className = "tdl-mark";
          mark.textContent = "!";          const msg = document.createElement("span");
          msg.textContent = store.error.msg;
          err.append(mark, msg);
        }
      } else {
        if (lastErrMsg !== "") {
          lastErrMsg = "";
          err.textContent = "";
        }
        if (!err.hidden) err.hidden = true;
      }

      const active = document.activeElement;
      const isRowInput =
        active && active.classList && active.classList.contains("tdl-expand-text");
      const activeId = isRowInput ? active.__dtId : null;
      let selStart = null,
        selEnd = null;
      if (isRowInput) {
        try {
          selStart = active.selectionStart;
          selEnd = active.selectionEnd;
        } catch (_) {
        }
      }
      const sorted = [...store.items].sort(
        (a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (Number(a.order) || 0) - (Number(b.order) || 0)
      );
      const keep = new Set();
      if (!sorted.length) {
        if (!emptyNode) {
          emptyNode = document.createElement("div");
          emptyNode.className = "tdl-empty";
        }
        const emptyText = resolving
          ? "正在定位当前会话…"
          : (suspended ? "侧栏已收起，展开侧栏后显示该会话的待办。"
            : (store.lastOutcome === "no-progress" ? "本群最近没有可记录的进展。" : "还没有待办，在输入框回车添加。"));
        if (emptyNode.textContent !== emptyText) emptyNode.textContent = emptyText;
        keep.add(emptyNode);
        if (list.firstChild !== emptyNode) list.insertBefore(emptyNode, list.firstChild);
      }
      const doneItems = sorted.filter((x) => x.done);
      const undoneRows = [];
      for (const item of sorted) {
        if (item.done) continue;
        undoneRows.push(rowFor(item));
      }
      let doneRows = [];
      if (doneItems.length) {
        ensureDoneSec();
        doneRows = doneItems.map((item) => rowFor(item));
      }
      positionRows(list, undoneRows);
      if (doneRows.length) positionRows(doneBodyNode, doneRows);
      sweepRows(list, undoneRows, keep);
      if (doneRows.length) {
        sweepRows(doneBodyNode, doneRows, null);
        if (panel.lastChild !== doneSecNode) panel.appendChild(doneSecNode);
      } else if (doneSecNode) {
        if (doneSecNode.parentNode) doneSecNode.remove();
        if (doneBodyNode && doneBodyNode.firstChild) doneBodyNode.textContent = "";
      }
      syncDoneSec(doneItems.length);
      pruneRowCache();

      if (activeId != null && document.activeElement !== active) {
        const restored = panel.querySelector(
          '.tdl-expand-text[data-dtid="' + CSS.escape(String(activeId)) + '"]'
        );
        if (restored) {
          restored.focus();
          if (selStart != null) {
            try {
              restored.setSelectionRange(selStart, selEnd);
            } catch (_) {}
          }
        }
      }

      if (footInput && document.activeElement !== footInput) {
        footInput.value = store.draft;
        autoGrow(footInput);      }
    }

    function setExpanded(on) {
      if (btn) btn.setAttribute("aria-expanded", on ? "true" : "false");
    }
    function togglePanel() {
      open ? closePanel() : openPanel();
    }
    function openPanel() {
      open = true;
      doneExpanded = false;      ensurePanel();
      panel.hidden = false;
      if (panelStatus) {
        panelStatus.setAttribute("data-visible", "false");
        panelStatus.textContent = "";
        panelStatusSeq++;      }
      if (btn) btn.setAttribute("data-panel-open", "");
      setExpanded(true);
      placePanel();
      render();
      const input = panel.querySelector(".tdl-new-input");
      if (input) setTimeout(() => input.focus(), 0);
    }
    function closePanel(restoreFocus) {
      if (!open) return;
      open = false;
      if (panel) panel.hidden = true;
      if (panelStatus) {
        panelStatus.setAttribute("data-visible", "false");
        panelStatus.textContent = "";
        panelStatusSeq++;      }
      closeVisiblePanels();
      if (btn) btn.removeAttribute("data-panel-open");
      setExpanded(false);
      if (btn && restoreFocus === true) {
        btn.focus();      } else if (btn && restoreFocus === "defer") {
        setTimeout(() => { if (!open && btn.isConnected) btn.focus(); }, 0);
      }
      place();
    }

    function onKey(e) {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        closePanel(true);      }
    }

    function onPointerDown(e) {
      if (hasForeignGeneration()) {
        purgeForeignGenerations();
        closeVisiblePanels();
      }
      if (!open) return;
      const t = e.target;
      if (panel && panel.contains(t)) return;
      if (btn && btn.contains(t)) return;      const focusWasInPanel = !!(panel && panel.contains(document.activeElement));
      const targetFocusable = !!(t && t.closest && t.closest('button,a[href],input,textarea,select,[tabindex]:not([tabindex="-1"])'));
      closePanel(focusWasInPanel && !targetFocusable ? "defer" : false);
    }

    const now = () =>
      typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    function schedule() {
      if (queued || stopped) return;
      queued = true;
      const wait = Math.max(0, 200 - (now() - lastRunAt));
      timer = setTimeout(() => {
        queued = false;
        timer = null;
        lastRunAt = now();
        if (stopped) return;
        try {
          switchScopeIfNeeded();          place();
        } catch {}
      }, wait);
    }

    // Every listener and observer is owned by this generation and removed by its disposer.
    function apply() {
      selfDispose = null;
      purgeForeignGenerations();

      liveFibres++;
      styleTag = injectStyles();
      window.__DSH_TODOLIST_STATE__ = snapshot;

      ensureBtn();
      ensurePanel();
      if (!switchScopeIfNeeded()) render();
      place();

      docListeners.push([document, "keydown", onKey]);
      document.addEventListener("keydown", onKey);
      docListeners.push([document, "pointerdown", onPointerDown]);
      document.addEventListener("pointerdown", onPointerDown);
      docListeners.push([window, "resize", schedule]);
      window.addEventListener("resize", schedule);

      try {
        observer = new MutationObserver(schedule);
        const start = () => {
          if (stopped || !observer) return;
          if (!document.body) {
            timer = setTimeout(start, 120);
            return;
          }
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["aria-current", "data-room-id", "data-bot-id", "data-agent-id"],
          });
        };
        start();
      } catch {}

      try {
        menuObserver = new MutationObserver(() => injectAnchorMenuItems());
        if (document.body) menuObserver.observe(document.body, { childList: true, subtree: true });
        injectAnchorMenuItems();      } catch {}

      ensureRelock();

      const disposeSelf = () => {
        if (stopped) return;
        stopped = true;
        liveFibres--;
        const reg2 = genRegistry();
        if (reg2) {
          const i = reg2.indexOf(disposeSelf);
          if (i >= 0) reg2.splice(i, 1);
        }
        stopRelock();        if (observer) observer.disconnect();
        observer = null;
        if (menuObserver) menuObserver.disconnect();
        menuObserver = null;
        for (const mi of document.querySelectorAll("[" + MENU_ITEM_ATTR + "]")) {
          if (mi.__dtFibre === FIBRE) mi.remove();
        }
        if (timer !== null) clearTimeout(timer);
        timer = null;
        for (const [target, ev, fn] of docListeners) {
          target.removeEventListener(ev, fn);
        }
        docListeners = [];
        if (btn && btn.__dtFibre === FIBRE) btn.remove();
        if (panel && panel.__dtFibre === FIBRE) panel.remove();
        if (styleTag && styleTag.parentNode) styleTag.remove();
        if (undoTimer !== null) clearTimeout(undoTimer);        undoTimer = null; undoCtx = null; undoItem = null;
        if (liveFibres === 0 && window.__DSH_TODOLIST_STATE__ === snapshot) {
          delete window.__DSH_TODOLIST_STATE__;
        }
        btn = null;
        panel = null;
        panelStatus = null;        panelStatusSeq = 0;
        resetRowCache();      };
      const regSelf = genRegistry();
      selfDispose = disposeSelf;      if (regSelf) regSelf.push(disposeSelf);
      return (disposeSelf);
    }

    module.exports = { apply, snapshot };
    return module.exports;
  },
});
