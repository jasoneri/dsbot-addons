// @segment: 00-header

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

