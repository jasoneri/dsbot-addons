// @segment: 00-header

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

