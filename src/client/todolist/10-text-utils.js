// @segment: 10-text-utils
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

