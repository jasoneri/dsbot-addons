// @segment: 90-apply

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

