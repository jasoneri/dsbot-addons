// @segment: navigation
    function snapshotOf() {
      try {
        const l = services.sessions && services.sessions.list;
        return l && typeof l.getSnapshot === "function" ? l.getSnapshot() : null;
      } catch { return null; }
    }
    function activeRoomId() {
      const snap = snapshotOf();
      const byId = snap && snap.byId ? snap.byId : {};
      for (const id of Object.keys(byId)) {
        const s = byId[id];
        if (s && s.retainedBy && (s.retainedBy.mainView ?? 0) > 0) return id;
      }
      return null;
    }
    // The active panel row supplies a room id; mainView otherwise exposes only
    // the retained session id, so the room-specific tree route needs the DOM id.
    function activePanelRoomId() {
      try {
        const row = document.querySelector('.bt-row[aria-current="page"][data-room-id]');
        const id = row && row.getAttribute("data-room-id");
        if (id) return id;
      } catch { /* The host DOM is not ready. */ }
      return activeRoomId() || "";
    }
    const isShown = (room) => {
      const snap = snapshotOf();
      const s = snap && snap.byId ? snap.byId[room] : undefined;
      return !!s && (s.retainedBy?.mainView ?? 0) > 0;
    };
    const isKnown = (room) => {
      const snap = snapshotOf();
      return !!snap && !!snap.byId && snap.byId[room] !== undefined;
    };
    const listReady = () => {
      const snap = snapshotOf();
      return !!snap && !!snap.byId && Object.keys(snap.byId).length > 0;
    };

    // Wait for a newly created session to appear before opening it. Stop when it
    // is visible or after the settle/grace limits; all timers share one cleanup.
    function openRoom(room) {
      const { uiWorkspace, sessions } = services;
      if (!uiWorkspace || typeof uiWorkspace.openSession !== "function") return;
      const start = Date.now();
      let readyAt;
      let timer = null;
      let done = false;
      let dispose = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        if (dispose) navDisposers.delete(dispose);
      };
      const attempt = () => {
        if (done) return;
        try {
          if (isShown(room)) return finish();
          if (Date.now() - start > NAV_SETTLE_MS) return finish();
          if (readyAt === undefined && listReady()) readyAt = Date.now();
          if (!isKnown(room) && readyAt !== undefined &&
              Date.now() - readyAt > NAV_MISSING_GRACE_MS) return finish();
          if (!isKnown(room) && sessions && typeof sessions.refresh === "function") {
            void Promise.resolve(sessions.refresh()).catch(() => {});
          }
          uiWorkspace.openSession(room);
        } catch { /* Retry until the settle deadline if a service is not ready. */ }
        if (!done) timer = setTimeout(attempt, NAV_RETRY_MS);
      };
      dispose = () => finish();
      navDisposers.add(dispose);
      timer = setTimeout(attempt, 0);
    }

    // Consume ?room= links once. Strip the query before navigation so a refresh
    // cannot replay it; invalid targets expire through the same grace period.
    const ROOM_QUERY = "room";
    function readRoom() {
      try {
        const room = new URLSearchParams(window.location.search).get(ROOM_QUERY);
        if (typeof room !== "string") return null;
        const trimmed = room.trim();
        return trimmed || null;
      } catch { return null; }
    }
    function stripRoom() {
      try {
        const url = new URL(window.location.href);
        if (!url.searchParams.has(ROOM_QUERY)) return;
        url.searchParams.delete(ROOM_QUERY);
        const search = url.searchParams.toString();
        window.history.replaceState(
          window.history.state, "",
          url.pathname + (search ? "?" + search : "") + url.hash
        );
      } catch { /* Retain the query if history replacement is unavailable. */ }
    }

    // Share the popup store between native listeners, observers, and React.
    const listeners = new Set();
    let store = { popup: null };
    const setStore = (patch) => {
      store = Object.assign({}, store, patch);
      for (const fn of Array.from(listeners)) fn(store);
    };
    const subscribe = (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    };
    const useTreeState = () =>
      useSyncExternalStore(subscribe, () => store, () => store);

    // Return focus to the originating menu item, its replacement, or the room row.
    // The native menu unmounts after its exit transition, so use ordered fallbacks.
    let popupTrigger = null;
    function restorePopupFocus(t) {
      const focus = (el) => {
        if (!el || !el.isConnected || el.disabled) return false;
        el.focus({ preventScroll: true });
        return document.activeElement === el;
      };
      if (focus(t.el)) return;
      const item = document.querySelector(
        '.bt-menu:not([data-leaving]) [data-bt-tree="' + t.kind + '"]');
      if (focus(item)) return;
      const rows = document.querySelectorAll('.bt-row[data-room-id]');
      for (const row of rows) {
        if (row.getAttribute('data-room-id') === t.roomId && focus(row)) return;
      }
    }
    function closePopup() {
      const t = popupTrigger;
      popupTrigger = null;
      setStore({ popup: null });
      // Restore focus after React unmounts the dialog.
      if (t) setTimeout(() => restorePopupFocus(t), 0);
    }
