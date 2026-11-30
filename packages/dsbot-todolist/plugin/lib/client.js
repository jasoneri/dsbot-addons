
window.__ModuleLoader__.load({
  id: "dsbot-todolist",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const API = "/api/dsbot-todolist/todos";
    const CAPTURE_API = "/api/dsbot-todolist/capture";
    const RESUME_MARK_API = "/api/dsbot-todolist/resume-mark";
    const BOT_API = "/api/bot";
    const ACTOR = "user";
    const ACTOR_HEADER = "X-Dsbot-Todolist-Actor";
    const GLOBAL_SCOPE = "global";
    const MAX_TEXT = 50;
    const ROW_LABEL_MAX_LINES = 2;
    const STYLE_MARK = "dsbot-todolist/base";
    const BTN_ATTR = "data-tdl-entry-btn";
    const PANEL_ATTR = "data-tdl-panel";
    const PANEL_ID = "dsbot-todolist-panel";
    const NARROW = 720;
    const FIBRE = {};
    let liveFibres = 0;

    const GEN_KEY = "__DSH_TODOLIST_GENERATIONS__";
    let selfDispose = null;
    const MENU_ITEM_ATTR = "data-tdl-capture-item";
    const ANCHOR_ENTRY_ATTR = "data-dt-anchor-entry";
    const ANCHOR_MISS_ATTR = "data-dt-anchor-miss";
    const ANCHOR_TURN_ATTR = "data-dt-anchor-turn";

    // One click asks the host to distill at most one todo. The host never sends
    // anything into the room, so the group keeps working while we read.
    const captureJob = { scope: "", startedAt: 0, timer: null };
    let panelFeedback = null;
    let justAddedId = "";
    let justAddedTimer = null;
    const CAPTURE_IDLE_LABEL = "记入待办";
    const CAPTURE_BUSY_LABEL = "提炼中";
    const CAPTURE_TOOLTIP = "将当前进展或待拍板断点提炼为 1 条待办（不暂停群内工作）";
    const CAPTURE_NON_ROOM_TOOLTIP = "仅在群聊房可用";

    function isCapturingScope(scope) {
      return !!captureJob.scope && (!scope || captureJob.scope === scope);
    }
    function captureElapsedSec() {
      if (!captureJob.startedAt) return 0;
      return Math.max(0, Math.floor((Date.now() - captureJob.startedAt) / 1000));
    }
    function captureBusyText() {
      const sec = captureElapsedSec();
      return sec >= 1 ? (CAPTURE_BUSY_LABEL + " " + sec + "s") : (CAPTURE_BUSY_LABEL + "…");
    }
    function captureBannerText() {
      const sec = captureElapsedSec();
      return sec >= 1 ? ("正在读取本群消息并提炼待办… " + sec + "s") : "正在读取本群消息并提炼待办…";
    }
    function captureMenuUsable() {
      return !captureJob.scope && store.scopeState === "ready" && store.scopeKind === "room";
    }
    function makeSpinner(cls) {
      const sp = document.createElement("span");
      sp.className = "tdl-spin " + (cls || "bt-model-spin");
      sp.setAttribute("aria-hidden", "true");
      return sp;
    }
    function applyCaptureVisualState() {
      if (typeof document === "undefined") return;
      const busyHere = isCapturingScope(store.scope);
      const busyAny = !!captureJob.scope;
      const usable = captureMenuUsable();
      const tip = store.scopeKind === "room" ? CAPTURE_TOOLTIP : CAPTURE_NON_ROOM_TOOLTIP;
      for (const item of document.querySelectorAll("[" + MENU_ITEM_ATTR + "]")) {
        const iconSlot = item.querySelector(".tdl-menu-ico");
        const label = item.querySelector(".bt-menu-label");
        if (busyHere) {
          if (!item.hasAttribute("data-capturing")) item.setAttribute("data-capturing", "");
          if (item.getAttribute("aria-busy") !== "true") item.setAttribute("aria-busy", "true");
          if (iconSlot && !iconSlot.querySelector(".bt-model-spin")) {
            iconSlot.textContent = "";
            iconSlot.appendChild(makeSpinner("bt-model-spin tdl-spin-ico"));
          }
          if (label) {
            label.classList.add("bt-shimmer");
            const txt = captureBusyText();
            if (label.textContent !== txt) label.textContent = txt;
          }
        } else {
          if (item.hasAttribute("data-capturing")) item.removeAttribute("data-capturing");
          if (item.hasAttribute("aria-busy")) item.removeAttribute("aria-busy");
          if (iconSlot && iconSlot.querySelector(".bt-model-spin")) {
            iconSlot.textContent = "";
            iconSlot.appendChild(lineIcon(CAPTURE_ICON_PATHS, 15));
          }
          if (label) {
            label.classList.remove("bt-shimmer");
            if (label.textContent !== CAPTURE_IDLE_LABEL) label.textContent = CAPTURE_IDLE_LABEL;
          }
        }
        if (item.disabled === usable) item.disabled = !usable;
        item.setAttribute("title", busyHere ? "正在读取本群消息并提炼待办…" : tip);
      }
      if (btn) {
        if (busyHere) {
          if (!btn.hasAttribute("data-capturing")) btn.setAttribute("data-capturing", "");
          if (btn.getAttribute("aria-busy") !== "true") btn.setAttribute("aria-busy", "true");
          btn.setAttribute("title", "正在提炼当前群进展…");
        } else {
          if (btn.hasAttribute("data-capturing")) btn.removeAttribute("data-capturing");
          if (btn.hasAttribute("aria-busy")) btn.removeAttribute("aria-busy");
          btn.setAttribute("title", "待办清单");
        }
      }
      if (panel) {
        const headBtn = panel.querySelector(".tdl-head-capture");
        if (headBtn) {
          const isRoom = store.scopeState === "ready" && store.scopeKind === "room";
          headBtn.hidden = !isRoom;
          headBtn.disabled = !usable;
          if (busyHere) {
            headBtn.setAttribute("data-capturing", "");
            headBtn.setAttribute("aria-busy", "true");
          } else {
            headBtn.removeAttribute("data-capturing");
            headBtn.removeAttribute("aria-busy");
          }
          const ico = headBtn.querySelector(".tdl-head-capture-ico");
          const txtEl = headBtn.querySelector(".tdl-head-capture-label");
          if (ico) {
            const hasSpin = !!ico.querySelector(".bt-loading-spin");
            if (busyHere && !hasSpin) {
              ico.textContent = "";
              ico.appendChild(makeSpinner("bt-loading-spin"));
            } else if (!busyHere && hasSpin) {
              ico.textContent = "";
              ico.appendChild(lineIcon(CAPTURE_ICON_PATHS, 13));
            }
          }
          if (txtEl) {
            txtEl.classList.toggle("bt-shimmer", busyHere);
            const nextTxt = busyHere ? captureBusyText() : (busyAny ? "提炼中…" : CAPTURE_IDLE_LABEL);
            if (txtEl.textContent !== nextTxt) txtEl.textContent = nextTxt;
          }
        }
        if (typeof renderBanner === "function") renderBanner();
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
        if (el.__dtFibre === FIBRE) continue;
        el.setAttribute("data-tdl-stale", "");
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
        el.remove();
      }
    }

    let epoch = 0;
    let scopeGen = 0;
    const inflight = new Map();
    const store = {
      scopeState: "resolving", scope: "", scopeLabel: "", scopeKind: "",
      rev: 0, items: [], contexts: {}, ready: false, error: null, draft: "", lastOutcome: "",
    };
    const editing = new Map();
    const expandedRows = new Set();
    const rowCache = new Map();
    // One hand-off per todo at a time; a second click is ignored, not queued.
    const resumingIds = new Set();
    const roomAdminCache = new Map();
    let doneSecNode = null;
    let doneBodyNode = null;
    let doneToggleNode = null;
    let doneCountNode = null;
    let emptyNode = null;
    let lastErrMsg = "";
    let open = false;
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
        contexts: Object.keys(store.contexts).length,
        ready: store.ready,
        error: store.error ? { ...store.error } : null,
        open,
        pendingDraft: store.draft,
        editing: Object.fromEntries(editing),
        resuming: Array.from(resumingIds),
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
    function nonce() {
      try {
        if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
      } catch {}
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
      if (!root) return null;
      try {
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
      return null;
    }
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
    function scopeUrlFor(scopeKey, withContext) {
      return API + "?scope=" + encodeURIComponent(scopeKey) + (withContext ? "&withContext=1" : "");
    }
    function captureCtx() {
      return { scope: store.scope, epoch, requestId: ++scopeGen };
    }
    function ctxLive(ctx) {
      return !stopped && ctx.epoch === epoch && ctx.scope === store.scope && store.scopeState === "ready";
    }
    function scopeIsRoom() {
      return store.scopeState === "ready" && store.scopeKind === "room" && !!store.scope;
    }

    // Snapshots ride along with the list so a row can show its state badge
    // without a second round trip. Items keep exactly their eight fields.
    async function fetchGet(ctx) {
      const res = await fetch(scopeUrlFor(ctx.scope, true), { method: "GET", credentials: "same-origin" });
      if (!res.ok) throw new Error("读取失败 HTTP " + res.status);
      const data = await res.json().catch(() => ({}));
      if (data && data.ok === false) {
        throw new Error("读取失败 " + ((data.error && data.error.code) || "ok:false"));
      }
      if (!ctxLive(ctx)) return false;
      store.rev = typeof data.rev === "number" ? data.rev : 0;
      store.items = Array.isArray(data.items) ? data.items : [];
      store.contexts = data.contexts && typeof data.contexts === "object" ? data.contexts : {};
      store.ready = true;
      return true;
    }

    function adoptState(data) {
      if (!data || typeof data !== "object") return;
      if (typeof data.rev === "number") store.rev = data.rev;
      if (Array.isArray(data.items)) store.items = data.items;
      if (data.contexts && typeof data.contexts === "object") store.contexts = data.contexts;
      store.ready = true;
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
      epoch++;
      clearUndo();
      if (typeof clearPanelFeedback === "function") clearPanelFeedback();
      store.scopeState = "ready";
      store.scope = sc.key;
      store.scopeLabel = sc.label;
      store.scopeKind = sc.kind;
      editing.clear();
      expandedRows.clear();
      if (typeof resumeOpenIds !== "undefined") resumeOpenIds.clear();
      resumingIds.clear();
      store.draft = "";
      store.rev = 0;
      store.items = [];
      store.contexts = {};
      store.ready = false;
      store.error = null;
      store.lastOutcome = "";
      applyCaptureVisualState();
      render();
      load();
      return true;
    }

    function switchScopeIfNeeded() {
      if (stopped) return false;
      const sc = currentScope();
      if (sc) return applyScope(sc);

      if (!sidebarShown()) {
        if (store.scopeState !== "suspended") {
          epoch++;
          clearUndo();
          store.scopeState = "suspended";
          store.error = null;
          render();
          return true;
        }
        return false;
      }
      if (isRailSidebar() && store.scope &&
          (store.scopeState === "ready" || store.scopeState === "suspended") &&
          scopePresentInSidebar(store.scope)) {
        if (store.scopeState === "suspended") {
          epoch++;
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
        clearUndo();
        store.scopeState = "resolving";
        store.scope = ""; store.scopeLabel = ""; store.scopeKind = "";
        editing.clear(); expandedRows.clear(); resumingIds.clear();
        store.draft = ""; store.rev = 0; store.items = []; store.contexts = {}; store.ready = false; store.error = null; store.lastOutcome = "";
        render();
      }
      return false;
    }

    function put(ctx, rev, items) {
      return fetch(scopeUrlFor(ctx.scope), {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json", [ACTOR_HEADER]: ACTOR },
        body: JSON.stringify({ rev, items }),
      });
    }

    // Replaying a pure mutation on a fresh revision preserves intent after a 409 conflict.
    async function mutateAndSave(mutation) {
      if (store.scopeState !== "ready") return false;
      const ctx = captureCtx();
      const run = async () => {
        if (!ctxLive(ctx)) return false;
        let res;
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
            const fresh = await fetch(scopeUrlFor(ctx.scope, true), { method: "GET", credentials: "same-origin" });
            if (fresh.ok) {
              const d = await fresh.json().catch(() => ({}));
              const base = Array.isArray(d.items) ? d.items : store.items;
              const baseRev = typeof d.rev === "number" ? d.rev : store.rev;
              if (d.contexts && typeof d.contexts === "object") store.contexts = d.contexts;
              res = await put(ctx, baseRev, mutation(base));
            }
          } catch (e) {
            if (!ctxLive(ctx)) return false;
            store.error = { phase: "save", msg: e && e.message ? e.message : "保存冲突后重取失败" };
            render();
            return false;
          }
        }
        if (!ctxLive(ctx)) return false;
        if (!res.ok) {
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
        adoptState(data);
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
    let doneExpanded = false;
    let undoCtx = null;
    let undoItem = null;
    let undoContext = null;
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

    // ---- host calls -------------------------------------------------------

    function jsonPost(url, body, headers) {
      return fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", ...(headers || {}) },
        body: JSON.stringify(body || {}),
      });
    }

    async function errorCode(res) {
      try {
        const data = await res.json();
        if (data && data.error) return " " + (data.error.code || data.error.message || "error");
      } catch (_) {}
      return "";
    }

    // One click → POST /capture. The host owns reading, model choice, the
    // bounded repair turn and the atomic write, so the browser stays thin.
    async function postCapture(scope, rescan) {
      const res = await jsonPost(
        CAPTURE_API + "?scope=" + encodeURIComponent(scope),
        rescan ? { rescan: true } : {},
        { [ACTOR_HEADER]: ACTOR }
      );
      if (!res.ok) throw new Error("记入待办失败 HTTP " + res.status + (await errorCode(res)));
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true) {
        const code = data && data.error ? (data.error.code || data.error.message) : "ok:false";
        throw new Error("记入待办失败 " + code);
      }
      return data;
    }

    // Record that a resume package was handed off. Failure is not fatal: the
    // message already left, and the counter is only provenance.
    async function postResumeMark(scope, id, requestId) {
      try {
        const res = await jsonPost(
          RESUME_MARK_API + "?scope=" + encodeURIComponent(scope),
          { id, requestId },
          { [ACTOR_HEADER]: ACTOR }
        );
        if (!res.ok) return null;
        const data = await res.json().catch(() => ({}));
        return data && data.ok ? (data.meta || null) : null;
      } catch (_) { return null; }
    }

    // The in-process send endpoint. mode:"queue" never interrupts a running
    // turn; requestId gives the host idempotent de-duplication.
    async function botSend(sessionId, text, requestId) {
      const res = await jsonPost(BOT_API, {
        endpoint: "send",
        payload: { sessionId, text, mode: "queue", requestId },
      });
      if (!res.ok) throw new Error("发送失败 HTTP " + res.status + (await errorCode(res)));
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true) {
        const code = data && data.error ? (data.error.code || data.error.message) : "ok:false";
        throw new Error("发送失败 " + code);
      }
      return data.value;
    }

    // ---- room admin resolution -------------------------------------------

    let roomStateCache = null;
    let roomStateAt = 0;
    const ROOM_STATE_TTL_MS = 30000;

    async function readBotState(force) {
      const fresh = roomStateCache && Date.now() - roomStateAt < ROOM_STATE_TTL_MS;
      if (fresh && !force) return roomStateCache;
      const res = await jsonPost(BOT_API, { endpoint: "state", payload: {} });
      if (!res.ok) throw new Error("读取群状态失败 HTTP " + res.status);
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true || !data.value) throw new Error("读取群状态失败");
      roomStateCache = data.value;
      roomStateAt = Date.now();
      return roomStateCache;
    }

    // Name of who a hand-off should address: the room's admin bot in a group,
    // the bot itself in a 1:1 chat. null when it cannot be resolved.
    async function resolveHandoffTarget(scope, kind) {
      const cached = roomAdminCache.get(scope);
      if (cached) return cached;
      let state;
      try { state = await readBotState(false); } catch (_) { return null; }
      const bots = Array.isArray(state.bots) ? state.bots : [];
      if (kind === "room") {
        const rooms = Array.isArray(state.rooms) ? state.rooms : [];
        const room = rooms.find(
          (r) => r && (String(r.id) === String(scope) || String(r.sessionId) === String(scope))
        );
        if (!room || room.admin == null) return null;
        const bot = bots.find((b) => b && String(b.id) === String(room.admin));
        const target = {
          adminId: String(room.admin),
          name: bot && bot.name ? String(bot.name) : "管理员",
          kind: "room",
          roomId: String(room.id),
          sessionId: room.sessionId ? String(room.sessionId) : "",
        };
        roomAdminCache.set(scope, target);
        return target;
      }
      const bot = bots.find((b) => b && String(b.id) === String(scope));
      if (!bot || !bot.name) return null;
      const target = { adminId: String(scope), name: String(bot.name), kind: "bot" };
      roomAdminCache.set(scope, target);
      return target;
    }

    // ---- resume package --------------------------------------------------

    const RESUME_MAX_LINES = 6;

    function ctxList(value, cap) {
      if (!Array.isArray(value)) return [];
      return value
        .map((entry) => String(entry == null ? "" : entry).trim())
        .filter((entry) => entry)
        .slice(0, cap);
    }

    // Typed hand-off: goal, where it stopped, what is already done (so it is
    // not repeated), the blocker, constraints and artifacts, then the first
    // step. The instruction to re-check the live room keeps an old snapshot
    // from being trusted blindly.
    function buildResumePackage(item, context, target, extra) {
      const snap = context || {};
      const meta = snap.meta || {};
      const lines = [];
      const who = target && target.name ? "@" + target.name + " " : "";
      lines.push(who + "【恢复推进待办】" + String(item.text || ""));
      if (snap.goal) lines.push("目标：" + snap.goal);
      if (snap.currentState) lines.push("挂起时进度：" + snap.currentState);
      const done = ctxList(snap.completed, 5);
      if (done.length) lines.push("已完成（勿重复）：" + done.join("；"));
      if (snap.blocker) lines.push("当时卡点/待决：" + snap.blocker);
      const constraints = ctxList(snap.constraints, 4);
      if (constraints.length) lines.push("约束与避坑：" + constraints.join("；"));
      const artifacts = ctxList(snap.artifacts, 6);
      if (artifacts.length) lines.push("关联产物：" + artifacts.join("；"));
      if (snap.nextAction) lines.push("建议第一步：" + snap.nextAction);
      const note = String(extra == null ? "" : extra).trim();
      if (note) lines.push("补充：" + note);
      lines.push("先核对群内最新现场，勿盲信旧快照；卡点需拍板就直接列选项，否则从建议第一步开始推进。");
      return lines.slice(0, RESUME_MAX_LINES + 8).join("\n");
    }

    // A hand-written 50-character todo has no snapshot; keep the package light.
    function buildPlainResumePackage(item, target, extra) {
      const who = target && target.name ? "@" + target.name + " " : "";
      const lines = [who + "【推进待办】" + String(item.text || "")];
      const note = String(extra == null ? "" : extra).trim();
      if (note) lines.push("补充：" + note);
      lines.push("先核对群内最新上下文，然后接着推进这一条。");
      return lines.join("\n");
    }

    const resumeTargetCache = new Map();

    function resumePackageFor(item, extra) {
      const context = store.contexts[String(item.id)] || null;
      const target = resumeTargetCache.get(String(item.id)) || null;
      return context
        ? buildResumePackage(item, context, target, extra)
        : buildPlainResumePackage(item, target, extra);
    }

    // Cross-room guard: a snapshot remembers the room it came from. Sending it
    // into a different room would be a mis-delivery, so it is blocked outright.
    function resumeRoomMismatch(item) {
      const context = store.contexts[String(item.id)];
      if (!context) return null;
      const evidence = context.evidence || {};
      const roomId = evidence.roomId || context.roomId || null;
      if (roomId == null) return null;
      if (String(roomId) === String(store.scope)) return null;
      const cached = roomAdminCache.get(store.scope);
      if (cached && (String(roomId) === String(cached.roomId) || String(roomId) === String(cached.sessionId))) {
        return null;
      }
      return String(roomId);
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (_) {}
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }

    // ---- jump to source --------------------------------------------------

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
    // Server-persisted anchors are tried first, then the todo text itself.
    function jumpToItemSource(item) {
      const context = store.contexts[String(item.id)] || null;
      const needles = context && context.meta && Array.isArray(context.meta.anchorNeedles)
        ? context.meta.anchorNeedles
        : [];
      for (const needle of needles) {
        const hit = scrollToAnchor(needle);
        if (hit.turn != null) return hit;
      }
      return scrollToAnchor(item.text);
    }

    // Dispatch Escape on the menu itself so other host escape layers remain open.
    function closePlusMenuNatively(menuNode) {
      const menu = menuNode && menuNode.isConnected ? menuNode : document.querySelector(".bt-plus-menu:not([data-leaving])");
      if (!menu) return;
      try { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); }
      catch (_) {}
    }

    function captureOutcomeMessage(data) {
      const status = String((data && data.status) || "");
      if (status === "added") return "已记入 1 条待办";
      if (status === "skipped") return (data && data.reason) || "这一窗口已经记录过，本次未重复写入";
      if (status === "no-progress") return (data && data.reason) || "本群窗口内没有可记录的进展";
      if (status === "rejected") return "未记入：" + ((data && data.reason) || "抽取结果未通过校验");
      return "本次未写入待办";
    }

    const resumeOpenIds = new Set();

    function clearPanelFeedback() {
      if (panelFeedback && panelFeedback.timer) clearTimeout(panelFeedback.timer);
      panelFeedback = null;
      if (typeof renderBanner === "function") renderBanner();
    }
    function setPanelFeedback(tone, text, opts) {
      if (panelFeedback && panelFeedback.timer) clearTimeout(panelFeedback.timer);
      const o = opts || {};
      panelFeedback = {
        tone,
        text: String(text || ""),
        retry: !!o.retry,
        timer: null,
      };
      if (o.autoHideMs && o.autoHideMs > 0) {
        panelFeedback.timer = setTimeout(() => {
          panelFeedback = null;
          if (!stopped && typeof renderBanner === "function") renderBanner();
        }, o.autoHideMs);
      }
      if (typeof renderBanner === "function") renderBanner();
    }
    function markJustAdded(id) {
      if (justAddedTimer !== null) clearTimeout(justAddedTimer);
      justAddedId = String(id || "");
      justAddedTimer = setTimeout(() => {
        justAddedTimer = null;
        justAddedId = "";
        if (panel) {
          for (const el of panel.querySelectorAll(".tdl-row-wrap[data-just-added]")) {
            el.removeAttribute("data-just-added");
          }
        }
      }, 2400);
    }

    function stopCaptureTimer() {
      if (captureJob.timer !== null) {
        clearInterval(captureJob.timer);
        captureJob.timer = null;
      }
    }

    // One click, at most one todo, no message sent into the room.
    async function onCapture(menuNode) {
      if (captureJob.scope) return;
      if (!scopeIsRoom()) {
        if (open) setPanelFeedback("error", "当前不是群聊房，无法记入待办");
        else markActionError("当前不是群聊房，无法记入待办");
        applyCaptureVisualState();
        return;
      }
      const clickScope = store.scope;
      const clickEpoch = epoch;
      clearPanelFeedback();
      captureJob.scope = clickScope;
      captureJob.startedAt = Date.now();
      stopCaptureTimer();
      captureJob.timer = setInterval(() => {
        if (stopped || !captureJob.scope) { stopCaptureTimer(); return; }
        applyCaptureVisualState();
      }, 1000);
      applyCaptureVisualState();
      const detail = { scope: clickScope, at: captureJob.startedAt };
      try {
        document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-start", { detail }));
      } catch (_) {}
      try {
        const data = await postCapture(clickScope, false);
        if (stopped || clickEpoch !== epoch || store.scope !== clickScope) {
          // The user switched rooms while the host was reading; the write still
          // belongs to the room that was clicked, so only the UI is skipped.
          return;
        }
        adoptState(data);
        store.lastOutcome = String(data.status || "");
        if (data.status === "added" && data.addedItem) {
          markJustAdded(data.addedItem.id);
          render();
          expandPanelToFirstAdded([data.addedItem.id]);
          setPanelFeedback("ok", captureOutcomeMessage(data), { autoHideMs: 4000 });
          if (!open) showNotice(captureOutcomeMessage(data), "✓", "查看待办", () => openPanel());
        } else if (data.status === "no-progress" || data.status === "skipped") {
          render();
          const msg = captureOutcomeMessage(data);
          if (open) setPanelFeedback("info", msg, { autoHideMs: 5000 });
          else showNotice(msg, "○");
        } else {
          render();
          const msg = captureOutcomeMessage(data);
          if (open) setPanelFeedback("error", msg, { retry: true });
          else markActionError(msg);
        }
        try {
          document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-done", {
            detail: { ...detail, status: data.status, added: data.status === "added" },
          }));
        } catch (_) {}
        if (data.status === "added" || data.status === "skipped" || data.status === "no-progress") {
          closePlusMenuNatively(menuNode);
        }
      } catch (e) {
        if (!stopped && clickEpoch === epoch && store.scope === clickScope) {
          const msg = e && e.message ? e.message : "记入待办失败";
          if (open) setPanelFeedback("error", msg, { retry: true });
          else markActionError(msg);
        }
        try {
          document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-done", {
            detail: { ...detail, status: "error", added: false },
          }));
        } catch (_) {}
      } finally {
        stopCaptureTimer();
        captureJob.scope = "";
        captureJob.startedAt = 0;
        applyCaptureVisualState();
      }
    }

    const CAPTURE_DISABLED = false;
    function injectAnchorMenuItems() {
      if (stopped || typeof document === "undefined") return;
      if (CAPTURE_DISABLED) return;
      const menus = document.querySelectorAll(".bt-plus-menu");
      for (const menu of menus) {
        if (menu.hasAttribute("data-leaving")) continue;
        const existed = menu.querySelector("[" + MENU_ITEM_ATTR + "]");
        if (existed) { applyCaptureVisualState(); continue; }
        const item = document.createElement("button");
        item.setAttribute("type", "button");
        item.setAttribute("role", "menuitem");
        item.setAttribute(MENU_ITEM_ATTR, "");
        item.setAttribute("title", CAPTURE_TOOLTIP);
        item.__dtFibre = FIBRE;
        const iconSlot = document.createElement("span");
        iconSlot.className = "tdl-menu-ico";
        iconSlot.appendChild(lineIcon(CAPTURE_ICON_PATHS, 15));
        item.appendChild(iconSlot);
        const label = document.createElement("span");
        label.className = "bt-menu-label";
        label.textContent = CAPTURE_IDLE_LABEL;
        item.appendChild(label);
        item.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (captureJob.scope) return;
          onCapture(menu);
        });
        menu.appendChild(item);
        applyCaptureVisualState();
      }
    }

    // ---- resume hand-off -------------------------------------------------

    const RESUME_TARGET_HINT = "正在识别发送对象…";

    async function ensureResumeTarget(item) {
      const key = String(item.id);
      const cached = resumeTargetCache.get(key);
      if (cached) return cached;
      const target = await resolveHandoffTarget(store.scope, store.scopeKind);
      if (target) resumeTargetCache.set(key, target);
      return target;
    }

    // Send one resume package, then record the hand-off. Never marks the todo
    // done: only the user knows whether the work actually finished.
    async function sendResume(item, extra, ui) {
      const key = String(item.id);
      if (resumingIds.has(key)) return false;
      const ctx = captureCtx();
      const reportErr = (msg) => {
        if (open) setPanelFeedback("error", msg);
        else markActionError(msg);
      };
      const mismatch = resumeRoomMismatch(item);
      if (mismatch) {
        reportErr("这条待办来自另一个会话（" + mismatch + "），为避免错发已阻断");
        return false;
      }
      if (!scopeIsRoom()) {
        reportErr("请切到具体群聊后再恢复推进");
        return false;
      }
      const target = await ensureResumeTarget(item);
      if (!target) {
        reportErr("取不到本群管理员，未发送恢复推进");
        return false;
      }
      if (!ctxLive(ctx)) return false;
      resumingIds.add(key);
      render();
      const requestId = "tdl-resume-" + key + "-" + nonce();
      try {
        const text = resumePackageFor(item, extra);
        await botSend(ctx.scope, text, requestId);
        if (ctxLive(ctx)) {
          postResumeMark(ctx.scope, key, requestId);
          showNotice("已向 @" + target.name + " 发送恢复推进", "✓");
        }
        closePanel(false);
        return true;
      } catch (e) {
        if (ctxLive(ctx)) reportErr(e && e.message ? e.message : "恢复推进发送失败");
        return false;
      } finally {
        resumingIds.delete(key);
        if (!stopped) render();
      }
    }

    // A plain todo has no snapshot; the [▶] stays available but weak.
    function hasSnapshot(item) {
      return !!store.contexts[String(item.id)];
    }
    function canResume(item) {
      return !item.done && store.scopeState === "ready" && store.scopeKind !== "global" && !!store.scope;
    }
    function resumeTooltip(item) {
      const context = store.contexts[String(item.id)];
      const next = context && context.nextAction ? String(context.nextAction) : "";
      if (!canResume(item)) return "请切到具体会话后再恢复推进";
      if (next) return "恢复推进 · 下一步：" + next;
      return hasSnapshot(item) ? "恢复推进" : "恢复推进（手写待办，无快照）";
    }
    function badgeFor(item) {
      const context = store.contexts[String(item.id)];
      if (!context) return { text: "", kind: "", aria: "" };
      const kind = String((context.meta && context.meta.kind) || "");
      if (kind === "pending_decision") return { text: "◆ 待拍板", kind, aria: "待拍板" };
      if (kind === "in_progress") return { text: "▸ 断点", kind, aria: "进行中断点" };
      if (kind === "completed") return { text: "✓ 已闭环", kind, aria: "已闭环" };
      return { text: "◇ 快照", kind: kind || "snapshot", aria: "含上下文快照" };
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
      const entrySpin = makeSpinner("bt-mem-spin tdl-entry-spin");
      btn.appendChild(entrySpin);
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
      panel.id = PANEL_ID;
      panel.classList.add("bt-menu");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "待办清单");
      panel.__dtFibre = FIBRE;
      panel.hidden = true;

      const head = document.createElement("div");
      head.className = "bt-menu-sub-head tdl-head";
      const title = document.createElement("span");
      title.textContent = "待办";
      const scopeLabel = document.createElement("span");
      scopeLabel.className = "tdl-scope";
      const headCapture = document.createElement("button");
      headCapture.type = "button";
      headCapture.className = "bt-soft bt-soft-sm bt-with-icon tdl-head-capture";
      headCapture.setAttribute("title", CAPTURE_TOOLTIP);
      headCapture.hidden = true;
      const headCapIco = document.createElement("span");
      headCapIco.className = "tdl-head-capture-ico";
      headCapIco.appendChild(lineIcon(CAPTURE_ICON_PATHS, 13));
      const headCapLbl = document.createElement("span");
      headCapLbl.className = "tdl-head-capture-label";
      headCapLbl.textContent = CAPTURE_IDLE_LABEL;
      headCapture.append(headCapIco, headCapLbl);
      headCapture.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (captureJob.scope) return;
        onCapture(null);
      });
      head.append(title, scopeLabel, headCapture);

      const banner = document.createElement("div");
      banner.className = "bt-plg-banner tdl-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.hidden = true;

      const err = document.createElement("div");
      err.className = "bt-plg-banner tdl-error";
      err.setAttribute("data-tone", "error");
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
            store.draft = backup;
            if (!open) return;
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
        const savedContext = undoContext;
        clearUndo();
        mutateAndSave(restoreItem(target)).then((ok) => {
          // The server cascades snapshots away with the row; keep the copy for
          // this session so the row still shows its state until the next load.
          if (ok && savedContext) {
            store.contexts[String(target.id)] = savedContext;
            render();
          }
        });
      });
      undo.append(undoMsg, undoBtn);

      const status = document.createElement("span");
      status.className = "tdl-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.setAttribute("data-visible", "false");
      panelStatus = status;

      panel.append(head, banner, err, undo, composer, status, list);
      (document.body || document.documentElement).appendChild(panel);
      applyCaptureVisualState();
      return panel;
    }

    function renderBanner() {
      if (!panel) return;
      const banner = panel.querySelector(".tdl-banner");
      if (!banner) return;
      const busyHere = isCapturingScope(store.scope);
      if (busyHere) {
        banner.hidden = false;
        banner.setAttribute("data-tone", "busy");
        banner.setAttribute("role", "status");
        const text = captureBannerText();
        const existingText = banner.querySelector(".tdl-banner-text");
        if (banner.dataset.mode === "busy" && existingText) {
          if (existingText.textContent !== text) existingText.textContent = text;
          return;
        }
        banner.dataset.mode = "busy";
        banner.textContent = "";
        const ico = document.createElement("span");
        ico.className = "tdl-banner-ico";
        ico.appendChild(makeSpinner("bt-model-spin"));
        const msg = document.createElement("span");
        msg.className = "tdl-banner-text bt-shimmer";
        msg.textContent = text;
        banner.append(ico, msg);
        return;
      }
      if (panelFeedback && panelFeedback.text) {
        const fb = panelFeedback;
        const sig = fb.tone + "|" + fb.text + "|" + (fb.retry ? "1" : "0");
        banner.hidden = false;
        banner.setAttribute("data-tone", fb.tone);
        banner.setAttribute("role", fb.tone === "error" ? "alert" : "status");
        if (banner.dataset.mode === sig) return;
        banner.dataset.mode = sig;
        banner.textContent = "";
        const ico = document.createElement("span");
        ico.className = "tdl-banner-ico";
        ico.setAttribute("aria-hidden", "true");
        ico.textContent = fb.tone === "ok" ? "✓" : (fb.tone === "error" ? "!" : "○");
        const msg = document.createElement("span");
        msg.className = "tdl-banner-text";
        msg.textContent = fb.text;
        banner.append(ico, msg);
        const actions = document.createElement("span");
        actions.className = "bt-plg-banner-actions";
        if (fb.retry && store.scopeKind === "room") {
          const retryBtn = document.createElement("button");
          retryBtn.type = "button";
          retryBtn.className = "bt-mini tdl-banner-btn";
          retryBtn.textContent = "重试";
          retryBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            onCapture(null);
          });
          actions.appendChild(retryBtn);
        }
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "bt-icon-btn tdl-banner-x";
        closeBtn.setAttribute("aria-label", "关闭提示");
        closeBtn.textContent = "×";
        closeBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearPanelFeedback();
        });
        actions.appendChild(closeBtn);
        banner.appendChild(actions);
        return;
      }
      banner.dataset.mode = "";
      banner.hidden = true;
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
      head.appendChild(btn);
      btn.style.removeProperty("left");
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

    function shortStamp(iso) {
      try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        const pad = (n) => String(n).padStart(2, "0");
        return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      } catch (_) { return ""; }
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

      // Left of the title, right of the checkbox: a stable spot that cannot be
      // hit while ticking the checkbox.
      const resumeBtn = document.createElement("button");
      resumeBtn.className = "bt-icon-btn tdl-resume";
      resumeBtn.setAttribute("type", "button");
      const resumeIco = document.createElement("span");
      resumeIco.className = "tdl-resume-ico";
      resumeIco.appendChild(lineIcon(PLAY_PATHS, 14, "0 0 24 24", "2"));
      resumeBtn.appendChild(resumeIco);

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

      const badge = document.createElement("span");
      badge.className = "bt-tag tdl-badge";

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
        const savedContext = store.contexts[String(item.id)] || null;
        mutateAndSave(delItem(item.id)).then((ok) => {
          if (!ok) return;
          delete store.contexts[String(item.id)];
          if (ctxLive(ctx)) showUndo(ctx, deleted, savedContext);
          render();
        });
      });

      row.append(checkWrap, resumeBtn, label, badge, del);

      const rowId = "tdl-exp-row-" + String(item.id);
      const bodyId = "tdl-exp-body-" + String(item.id);
      const expandRow = document.createElement("div");
      expandRow.className = "tdl-expand-row";
      expandRow.id = rowId;
      expandRow.dataset.closed = "true";
      expandRow.setAttribute(ANCHOR_ENTRY_ATTR, "");

      const expandBody = document.createElement("div");
      expandBody.className = "tdl-expand-body";
      expandBody.id = bodyId;
      expandBody.dataset.closed = "true";
      expandRow.append(expandBody);

      let bodyBuilt = false;
      let jumpBtn = null;
      let expandText = null;
      let resumeBar = null;
      let resumeTargetEl = null;
      let resumeNote = null;
      let resumeSend = null;
      let resumeCopy = null;
      let ctxCard = null;
      let renderMeta = () => {};
      let renderCtx = () => {};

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

      const ctxLine = (key, value) => {
        if (!value) return null;
        const p = document.createElement("p");
        p.className = "tdl-ctx-line";
        const k = document.createElement("span");
        k.className = "tdl-ctx-key";
        k.textContent = key;
        const v = document.createElement("span");
        v.className = "tdl-ctx-val";
        v.textContent = String(value);
        p.append(k, v);
        return p;
      };

      // Snapshot card: progress, blocker, next step, artifacts, provenance.
      const buildCtxCard = () => {
        const context = store.contexts[String(item.id)];
        if (!context) { ctxCard.hidden = true; return; }
        ctxCard.hidden = false;
        ctxCard.textContent = "";
        const rows = [
          ctxLine("进度 ", context.currentState),
          ctxLine("卡点 ", context.blocker),
          ctxLine("下一步 ", context.nextAction),
        ];
        for (const node of rows) if (node) ctxCard.appendChild(node);
        const artifacts = Array.isArray(context.artifacts) ? context.artifacts.slice(0, 4) : [];
        if (artifacts.length) {
          const chips = document.createElement("div");
          chips.className = "tdl-ctx-chips";
          for (const artifact of artifacts) {
            const chip = document.createElement("span");
            chip.className = "bt-tag tdl-ctx-chip";
            chip.textContent = String(artifact);
            chip.setAttribute("title", String(artifact));
            chips.appendChild(chip);
          }
          ctxCard.appendChild(chips);
        }
        const meta = context.meta || {};
        const parts = [];
        const savedAt = shortStamp(context.capturedAt || item.createdAt);
        if (savedAt) parts.push("存自 " + savedAt);
        if (Number.isFinite(meta.sourceTurn) && meta.sourceTurn > 0) parts.push("第 " + meta.sourceTurn + " 轮");
        if (Number(meta.resumeCount) > 0) parts.push("已推进 " + meta.resumeCount + " 次");
        if (parts.length) {
          const foot = document.createElement("p");
          foot.className = "tdl-ctx-foot";
          foot.textContent = parts.join(" · ");
          ctxCard.appendChild(foot);
        }
      };

      const ensureBody = () => {
        if (bodyBuilt) return;
        bodyBuilt = true;

        jumpBtn = document.createElement("button");
        jumpBtn.className = "bt-icon-btn tdl-expand-jump";
        jumpBtn.setAttribute("type", "button");
        jumpBtn.setAttribute("aria-label", "跳到来源轮次");
        jumpBtn.appendChild(lineIcon(JUMP_ROUTE_PATHS, 16, "0 0 24 24", "2"));

        resumeBar = document.createElement("div");
        resumeBar.className = "tdl-resume-bar";
        resumeTargetEl = document.createElement("span");
        resumeTargetEl.className = "bt-tag tdl-resume-target";
        resumeTargetEl.textContent = RESUME_TARGET_HINT;
        resumeNote = document.createElement("input");
        resumeNote.type = "text";
        resumeNote.className = "bt-input tdl-resume-note";
        resumeNote.setAttribute("placeholder", "补充一句…");
        resumeNote.setAttribute("aria-label", "恢复推进补充说明");
        resumeCopy = document.createElement("button");
        resumeCopy.type = "button";
        resumeCopy.className = "bt-mini tdl-resume-copy";
        resumeCopy.textContent = "复制包";
        resumeCopy.setAttribute("aria-label", "复制恢复推进包");
        resumeSend = document.createElement("button");
        resumeSend.type = "button";
        resumeSend.className = "bt-fb-primary tdl-resume-send";
        resumeSend.textContent = "发送";
        resumeSend.setAttribute("aria-label", "发送恢复推进");
        resumeBar.append(resumeTargetEl, resumeNote, resumeCopy, resumeSend);

        ctxCard = document.createElement("div");
        ctxCard.className = "tdl-ctx-card";
        ctxCard.hidden = true;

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
          if (createdText) parts.push("创建于 " + createdText);
          if (turn) parts.push("来源：第 " + turn + " 轮");
          expandMeta.textContent = parts.join(" · ");
          expandMeta.hidden = parts.length === 0;
        };
        renderMeta();

        renderCtx = () => { buildCtxCard(); };

        let targetState = "idle";
        const setTargetDisplay = (state, text) => {
          if (!resumeTargetEl) return;
          targetState = state;
          resumeTargetEl.dataset.state = state;
          resumeTargetEl.textContent = "";
          if (state === "loading") {
            resumeTargetEl.append(makeSpinner("bt-loading-spin"), document.createTextNode(text));
          } else {
            resumeTargetEl.textContent = text;
          }
          if (state === "error") resumeTargetEl.setAttribute("data-tone", "error");
          else resumeTargetEl.removeAttribute("data-tone");
          resumeTargetEl.setAttribute("title", text);
          if (resumeSend) {
            const busy = resumingIds.has(String(cur.id));
            resumeSend.disabled = busy || state === "error";
          }
        };
        const refreshTarget = () => {
          if (!resumeTargetEl) return;
          const cached = resumeTargetCache.get(String(item.id));
          if (cached) {
            setTargetDisplay("ready", "发给 @" + cached.name);
            return;
          }
          setTargetDisplay("loading", RESUME_TARGET_HINT);
          ensureResumeTarget(cur).then((target) => {
            if (!resumeTargetEl) return;
            if (target) setTargetDisplay("ready", "发给 @" + target.name);
            else setTargetDisplay("error", "未识别到发送对象");
          }).catch(() => {
            if (resumeTargetEl) setTargetDisplay("error", "读取发送对象失败");
          });
        };

        const doSend = (extra) => {
          if (!resumeSend || targetState === "error") return;
          resumeSend.disabled = true;
          sendResume(cur, extra, null).finally(() => {
            if (resumeSend) resumeSend.disabled = targetState === "error";
          });
        };

        resumeSend.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          doSend(resumeNote ? resumeNote.value : "");
        });
        resumeNote.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            doSend(resumeNote.value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setExpanded(false);
          }
        });
        resumeCopy.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const text = resumePackageFor(cur, resumeNote ? resumeNote.value : "");
          copyText(text).then((ok) => {
            announce(ok ? "恢复推进包已复制" : "复制失败，请手动选择", true);
          });
        });

        jumpBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const hit = jumpToItemSource(cur);
          if (hit && hit.turn != null) {
            expandRow.setAttribute(ANCHOR_TURN_ATTR, String(hit.turn));
            expandRow.removeAttribute(ANCHOR_MISS_ATTR);
            showNotice("已跳到第 " + hit.turn + " 轮");
            closePanel(false);
            const landed = hit.node && typeof hit.node.focus === "function" ? hit.node : null;
            if (landed) {
              try {
                if (!landed.hasAttribute("tabindex")) landed.setAttribute("tabindex", "-1");
                landed.focus({ preventScroll: true });
              } catch (_) {}
            }
            renderMeta();
          } else {
            expandRow.setAttribute(ANCHOR_MISS_ATTR, "");
            expandRow.removeAttribute(ANCHOR_TURN_ATTR);
            announce("未找到来源轮次，可稍后重试", true);
            renderMeta();
          }
        });

        expandText.addEventListener("input", () => {
          editing.set(item.id, expandText.value);
          setLabelText(expandText.value);
          fitExpandText(expandText);
        });
        expandText.addEventListener("change", commit);
        expandText.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit();
            expandText.blur();
          }
        });

        expandBody.append(resumeBar, ctxCard, expandText, expandMeta);
        expandRow.insertBefore(jumpBtn, expandBody);
        jumpBtn.setAttribute("inert", "");
        expandBody.setAttribute("inert", "");
        refreshTarget();
        renderCtx();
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

      // Click opens the one-row confirmation and focuses its note input; Shift+Click sends right away.
      resumeBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (cur.done || !canResume(cur)) return;
        const key = String(cur.id);
        if (e.shiftKey) {
          resumeOpenIds.add(key);
          if (!expanded) setExpanded(true);
          syncResume();
          sendResume(cur, resumeNote ? resumeNote.value : "", null);
          return;
        }
        if (expanded && resumeOpenIds.has(key)) {
          resumeOpenIds.delete(key);
          setExpanded(false);
          return;
        }
        resumeOpenIds.add(key);
        if (!expanded) setExpanded(true);
        syncResume();
        if (resumeNote) { try { resumeNote.focus(); } catch (_) {} }
      });

      if (store.scopeState !== "ready") {
        check.disabled = true;
        del.disabled = true;
      }
      wrap.append(row, expandRow);

      const syncResume = () => {
        const badgeInfo = badgeFor(cur);
        if (badge.textContent !== badgeInfo.text) badge.textContent = badgeInfo.text;
        if (badge.getAttribute("aria-label") !== (badgeInfo.aria || "")) {
          if (badgeInfo.aria) badge.setAttribute("aria-label", badgeInfo.aria);
          else badge.removeAttribute("aria-label");
        }
        if (badge.getAttribute("data-kind") !== badgeInfo.kind) {
          if (badgeInfo.kind) badge.setAttribute("data-kind", badgeInfo.kind);
          else badge.removeAttribute("data-kind");
        }
        const tone = badgeInfo.kind === "pending_decision" ? "warn" : "";
        if (badge.getAttribute("data-tone") !== tone) {
          if (tone) badge.setAttribute("data-tone", tone);
          else badge.removeAttribute("data-tone");
        }
        badge.hidden = !badgeInfo.text;
        const isJustAdded = justAddedId && String(cur.id) === justAddedId;
        if (isJustAdded && !wrap.hasAttribute("data-just-added")) wrap.setAttribute("data-just-added", "");
        else if (!isJustAdded && wrap.hasAttribute("data-just-added")) wrap.removeAttribute("data-just-added");
        // Completed rows hide [▶] entirely; unchecking brings it back.
        const showResume = !cur.done;
        resumeBtn.hidden = !showResume;
        const plain = !hasSnapshot(cur);
        if (plain) resumeBtn.setAttribute("data-tdl-ctx", "plain");
        else resumeBtn.removeAttribute("data-tdl-ctx");
        const resuming = resumingIds.has(String(cur.id));
        if (resuming) {
          resumeBtn.setAttribute("data-resuming", "");
          resumeBtn.setAttribute("aria-busy", "true");
          if (!resumeIco.querySelector(".bt-mem-spin")) {
            resumeIco.textContent = "";
            resumeIco.appendChild(makeSpinner("bt-mem-spin"));
          }
        } else {
          resumeBtn.removeAttribute("data-resuming");
          resumeBtn.removeAttribute("aria-busy");
          if (resumeIco.querySelector(".bt-mem-spin")) {
            resumeIco.textContent = "";
            resumeIco.appendChild(lineIcon(PLAY_PATHS, 14, "0 0 24 24", "2"));
          }
        }
        const disabled = !canResume(cur) || resuming;
        if (resumeBtn.disabled !== disabled) resumeBtn.disabled = disabled;
        const tip = resuming ? "正在发送恢复推进…" : resumeTooltip(cur);
        if (resumeBtn.getAttribute("title") !== tip) resumeBtn.setAttribute("title", tip);
        const aria = (cur.done ? "已完成：" : (resuming ? "正在发送恢复推进：" : "恢复推进：")) + cur.text;
        if (resumeBtn.getAttribute("aria-label") !== aria) resumeBtn.setAttribute("aria-label", aria);
        if (bodyBuilt) {
          const wantResumeBar = showResume && (!plain || resumeOpenIds.has(String(cur.id)));
          if (resumeBar) resumeBar.hidden = !wantResumeBar;
          if (resumeSend) {
            const targetFailed = resumeTargetEl && resumeTargetEl.dataset.state === "error";
            resumeSend.disabled = resuming || !!targetFailed;
            const hasSpin = !!resumeSend.querySelector(".bt-loading-spin");
            if (resuming && !hasSpin) {
              resumeSend.textContent = "";
              resumeSend.append(makeSpinner("bt-loading-spin"), document.createTextNode("发送中…"));
            } else if (!resuming && (hasSpin || resumeSend.textContent !== "发送")) {
              resumeSend.textContent = "发送";
            }
          }
          renderCtx();
        }
      };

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
        syncResume();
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
      syncResume();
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
      undoContext = null;
      renderUndo();
    }
    function showUndo(ctx, item, context) {
      if (undoTimer !== null) clearTimeout(undoTimer);
      undoCtx = ctx;
      undoItem = { ...item };
      undoContext = context ? { ...context } : null;
      renderUndo();
      undoTimer = setTimeout(() => {
        undoTimer = null;
        undoCtx = null;
        undoItem = null;
        undoContext = null;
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
      let anchor = null;
      for (let i = rows.length - 1; i >= 0; i--) {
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
      pruneExpandedRows();
      const err = panel.querySelector(".tdl-error");
      const list = panel.querySelector(".tdl-list");
      const footInput = panel.querySelector(".tdl-new-input");
      const scopeEl = panel.querySelector(".tdl-scope");
      const resolving = store.scopeState === "resolving";
      const suspended = store.scopeState === "suspended";
      const writable = store.scopeState === "ready";
      const listLoading = resolving || (writable && !store.ready && !store.error);
      const scopeTextNow = resolving ? "" : scopeText(store.scopeKind, store.scopeLabel);
      if (scopeEl && scopeEl.textContent !== scopeTextNow) scopeEl.textContent = scopeTextNow;
      applyCaptureVisualState();
      renderUndo();
      const composer = panel.querySelector(".tdl-new");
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
          mark.textContent = "!";
          const msg = document.createElement("span");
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
        }
        if (listLoading) {
          const loadText = resolving ? "正在定位当前会话…" : "正在读取待办…";
          if (emptyNode.className !== "bt-empty tdl-loading" || emptyNode.dataset.loadText !== loadText) {
            emptyNode.className = "bt-empty tdl-loading";
            emptyNode.dataset.loadText = loadText;
            emptyNode.textContent = "";
            emptyNode.append(makeSpinner("bt-model-spin"), document.createTextNode(loadText));
          }
        } else {
          const emptyText = suspended
            ? "侧栏已收起，展开侧栏后显示该会话的待办。"
            : (store.lastOutcome === "no-progress"
              ? "本群最近没有可记录的进展。"
              : (store.scopeKind === "room"
                ? "还没有待办。回车新建，或点右上角「记入待办」提炼本群进展。"
                : "还没有待办，在输入框回车添加。"));
          if (emptyNode.className !== "bt-empty tdl-empty" || emptyNode.textContent !== emptyText) {
            emptyNode.className = "bt-empty tdl-empty";
            emptyNode.dataset.loadText = "";
            emptyNode.textContent = emptyText;
          }
        }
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
        autoGrow(footInput);
      }
    }

    function setBtnExpanded(on) {
      if (btn) btn.setAttribute("aria-expanded", on ? "true" : "false");
    }
    function togglePanel() {
      open ? closePanel() : openPanel();
    }
    function openPanel() {
      open = true;
      doneExpanded = false;
      ensurePanel();
      panel.hidden = false;
      if (panelStatus) {
        panelStatus.setAttribute("data-visible", "false");
        panelStatus.textContent = "";
        panelStatusSeq++;
      }
      if (btn) btn.setAttribute("data-panel-open", "");
      setBtnExpanded(true);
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
        panelStatusSeq++;
      }
      closeVisiblePanels();
      if (btn) btn.removeAttribute("data-panel-open");
      setBtnExpanded(false);
      if (btn && restoreFocus === true) {
        btn.focus();
      } else if (btn && restoreFocus === "defer") {
        setTimeout(() => { if (!open && btn.isConnected) btn.focus(); }, 0);
      }
      place();
    }

    function onKey(e) {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        closePanel(true);
      }
    }

    function onPointerDown(e) {
      if (hasForeignGeneration()) {
        purgeForeignGenerations();
        closeVisiblePanels();
      }
      if (!open) return;
      const t = e.target;
      if (panel && panel.contains(t)) return;
      if (btn && btn.contains(t)) return;
      const focusWasInPanel = !!(panel && panel.contains(document.activeElement));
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
          switchScopeIfNeeded();
          place();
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
        injectAnchorMenuItems();
      } catch {}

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
        stopRelock();
        if (observer) observer.disconnect();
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
        if (undoTimer !== null) clearTimeout(undoTimer);
        undoTimer = null; undoCtx = null; undoItem = null; undoContext = null;
        if (typeof stopCaptureTimer === "function") stopCaptureTimer();
        captureJob.scope = ""; captureJob.startedAt = 0;
        if (typeof clearPanelFeedback === "function") clearPanelFeedback();
        if (justAddedTimer !== null) clearTimeout(justAddedTimer);
        justAddedTimer = null; justAddedId = "";
        if (typeof resumeOpenIds !== "undefined") resumeOpenIds.clear();
        resumingIds.clear();
        roomAdminCache.clear();
        resumeTargetCache.clear();
        roomStateCache = null;
        roomStateAt = 0;
        clearToast();
        if (liveFibres === 0 && window.__DSH_TODOLIST_STATE__ === snapshot) {
          delete window.__DSH_TODOLIST_STATE__;
        }
        btn = null;
        panel = null;
        panelStatus = null;
        panelStatusSeq = 0;
        resetRowCache();
      };
      const regSelf = genRegistry();
      selfDispose = disposeSelf;
      if (regSelf) regSelf.push(disposeSelf);
      return (disposeSelf);
    }

    module.exports = { apply, snapshot };
    return module.exports;
  },
});
