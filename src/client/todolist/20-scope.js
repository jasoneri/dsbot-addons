// @segment: 20-scope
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

    function itemsUnchanged(prev, next) {
      if (prev === next) return true;
      if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return false;
      for (let i = 0; i < prev.length; i++) {
        const a = prev[i], b = next[i];
        if (!a || !b) return false;
        if (a.id !== b.id || a.text !== b.text || !!a.done !== !!b.done ||
            (Number(a.order) || 0) !== (Number(b.order) || 0) || a.source !== b.source) {
          return false;
        }
      }
      return true;
    }

    // Replaying a pure mutation on a fresh revision preserves intent after a 409 conflict.
    async function mutateAndSave(mutation) {
      if (store.scopeState !== "ready") return false;
      const ctx = captureCtx();
      const run = async () => {
        if (!ctxLive(ctx)) return false;
        const nextItems = mutation(store.items);
        if (!Array.isArray(nextItems) || itemsUnchanged(store.items, nextItems)) return true;
        let res;
        try {
          res = await put(ctx, store.rev, nextItems);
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
              const retried = mutation(base);
              if (!Array.isArray(retried) || itemsUnchanged(base, retried)) {
                adoptState({ rev: baseRev, items: base, contexts: d.contexts });
                render();
                return true;
              }
              res = await put(ctx, baseRev, retried);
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
