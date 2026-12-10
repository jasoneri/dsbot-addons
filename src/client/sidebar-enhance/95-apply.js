// @segment: apply
/* Ordered setup registry. Each layer owns its resources and returns a disposer
 * (or null). One failing setup does not prevent the others from mounting.
 * Order is significant: the first pass runs between menu observation and input
 * capture, matching the initial render and listener lifecycle. */

var SE_REGISTRARS = [
  ["wsco", seSetupWsCo],
  ["styles", seSetupStyles],
  ["ranking", seSetupRanking],
  ["menuHook", seSetupMenuHook],
  ["storage", seSetupStorage],
  ["hostStatus", seSetupHostStatus],
  ["firstPass", seSetupFirstPass],
  ["springCapture", seSetupSpringCapture],
  ["menuCapture", seSetupMenuCapture],
  ["ambientDrop", seSetupAmbientDrop],
  ["observer", seSetupObserver]
];

/* Isolate setup failures and never propagate them into the host. */
function seSetupFail(name, e) {
  try {
    console.warn("[sidebar-enhance] setup " + name + " failed:", e);
  } catch (e2) {
    // Logging failure must not affect host teardown.
  }
}

/* Shared pass state and scheduling entry points. */
function seNewPassCore() {
  const core = {
    stopped: false,
    queued: false,
    timer: null,
    holdTimer: null,
    lastRunAt: 0,
    observer: null,
    cancelObserverFrame: null,
    styleTag: null,
    /* Latch a real left-column removal until its matching re-insertion. */
    leftcolHidden: false,
    now: () =>
      typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now(),
    run: null,
    schedule: null,
    runNow: null,
    requestUnreadPass: null,
    /* Cache the sidebar shape ("rail", "wide", or ""). A transition runs both
     * cleanup and synchronization; steady-state passes do only relevant work. */
    mode: ""
  };

  core.run = () => {
    core.queued = false;
    core.timer = null;
    core.lastRunAt = core.now();
    if (core.stopped) return;
    /* Share storage snapshots within the pass; color writes invalidate theirs. */
    seUnreadSnapshotBegin();
    seColorSnapshotBegin();
    /* Unknown or transitional shapes run all layers to avoid missing cleanup. */
    var modeNow = "";
    try {
      // The rail class is on the sidebar element itself, not a descendant.
      var sideEl = document.querySelector(".bt-leftcol > .bt-side") ||
        document.querySelector(".bt-side");
      if (sideEl && sideEl.classList) {
        var isRail = sideEl.classList.contains("bt-rail");
        var hasWideSec = !!sideEl.querySelector(".bt-sec[data-sec-id]");
        if (isRail) modeNow = "rail";
        else if (hasWideSec) modeNow = "wide";
      }
    } catch (eMode) { modeNow = ""; }
    var runAll = modeNow === "" || modeNow !== core.mode;
    core.mode = modeNow;
    var runRail = runAll || modeNow === "rail";
    var runWide = runAll || modeNow === "wide";
    try {
      // Always active while loaded; clean up retired toggle controls.
      stripSwitchRows();
    } catch {
      // A card mid-mount must not stop the pill pass.
    }
    try {
      // Apply whole-section hiding and focus quiet flags before syncPills/syncSecAgg.
      seFocusSync();
    } catch {
      // A sidebar mid-mount must not break the pass.
    }
    if (runRail) {
      try {
        syncPills();
      } catch {
        // Same for the roster.
      }
      try {
        // Fill folded section pills with their title and host theme ink.
        syncSectionPills();
      } catch {
        // A half-mounted rail must not break the pass.
      }
    }
    if (runWide) {
      try {
        // Synchronize extended colors in the expanded sidebar.
        syncWideSectionDots();
      } catch {
        /* A half-mounted wide sidebar must not break the pass. */
      }
    }
    if (runRail) {
      try {
        // Aggregate pending signals without adding layout height.
        syncSecAgg();
      } catch {
        /* A rail section mid-mount must not break the pass. */
      }
    }
    if (runWide) {
      try {
        // Place the expanded sidebar's ungrouped container after named sections.
        syncWideUngrouped();
      } catch {
        /* A half-mounted expanded sidebar must not break the pass. */
      }
    }
    try {
      /* Keep one real wave separator in each qualifying section. */
      syncGroupWaves();
    } catch {
      /* A section mid-mount must not break the pass. */
    }
    try {
      // Provide a visible head for the ungrouped fallback in both layouts.
      syncUngroupedHeads();
    } catch {
      /* A half-mounted sidebar must not break the pass. */
    }
    if (runRail) {
      try {
        // Install the rail-only host rename integration when actions exist.
        seRenameHookInstall();
      } catch {
        // Missing host actions disable this layer without affecting the pass.
      }
      try {
        // Maintain the rail action trigger and its flyout.
        syncFuncFloat();
      } catch {
        // A missing rail footer must not affect other layers.
      }
    } else {
      /* Clean up the rail trigger and flyout only on a mode transition. */
      if (runAll) {
        try { syncFuncFloat(); } catch { /* Best effort during layout transitions. */ }
      }
    }
    try {
      /* r49-d: rail foot 的 .bt-list 滚到顶/滚到底快捷钮；foot 不在（wide）
       * 时该函数自行全拆，两形态每趟都要跑。 */
      syncScrollJump();
    } catch {
      /* A missing rail footer must not affect other layers. */
    }
    try {
      /* 升级提示 badge：有升级（宿主 .bt-round.bt-update 在 DOM）时贴触发钮
       * 右上角飞出一枚圆形角标，刚变为可用时飞入一次。两形态都要跑（wide 态
       * 无触发钮，函数内自行不渲染）。 */
      syncUpdateBadge();
    } catch {
      /* A missing host update button must not affect other layers. */
    }
    try {
      syncFocusFloat();
    } catch {
      /* Focus float must not affect other layers. */
    }
    try {
      syncWorkspaceLens();
    } catch {
      /* Workspace lens must not affect other layers. */
    }
    try {
      syncCollapseCurtain();
    } catch {
      /* Collapse curtain must not affect other layers. */
    }
    seUnreadSnapshotEnd();
    seColorSnapshotEnd();
  };

  /**
   * Coalesce a burst of mutations into one pass, at most once per 250ms.
   * The host toggles classes on streaming nodes every frame; an rAF-based
   * pass re-aligns with the host's own render loop and runs once per frame.
   * A plain timer breaks that alignment. `class` stays in attributeFilter:
   * the host's working badge is a conditional render (childList) with its
   * own aria-label, so observing it is what keeps ECG state fresh.
   */
  core.schedule = () => {
    if (core.queued || core.stopped) return;
    core.queued = true;
    const wait = Math.max(0, 250 - (core.now() - core.lastRunAt));
    core.timer = setTimeout(core.run, wait);
  };

  /* An unread transition must not wait for the 250ms window: the host can
   * flash .bt-dot for far less than one pass, and the active conversation
   * (the !active gate) never draws a dot at all. Fold any pending throttled
   * pass into an immediate one so the badge follows the signal, not a timer. */
  core.runNow = () => {
    if (core.stopped) return;
    if (core.timer !== null) {
      clearTimeout(core.timer);
      core.timer = null;
    }
    core.queued = false;
    core.run();
  };

  /* syncPills() asks for a self-check just after its hold latch expires, so a
   * held short pulse is released by a real pass even if the host goes quiet. */
  core.requestUnreadPass = (delay) => {
    if (core.stopped || typeof setTimeout !== "function") return;
    if (core.holdTimer !== null) clearTimeout(core.holdTimer);
    core.holdTimer = setTimeout(() => {
      core.holdTimer = null;
      core.runNow();
    }, delay);
  };

  return core;
}

/* Install the stylesheet after the other resources, and remove it late during
 * teardown so injected nodes do not briefly revert to native host styling. */
function seSetupStyles(ctx, core) {
  core.styleTag = injectStyles();
  window.__DSH_TITLE_PILL_STATE__ = __DSH_TITLE_PILL_STATE__;
  return null;
}

/* Start ranking before observation so an existing roster is ordered on frame 1. */
function seSetupRanking(ctx, core) {
  // Sidebar status ranking (merged from dsbot-sidebar-rank). Started before the
  // observers so a roster that is already on the page gets an order on frame 1.
  // Guarded: an add-on must never stop the pill layer from mounting.
  let stopRanking = null;
  try {
    stopRanking = startRanking();
  } catch {
    stopRanking = null;
  }
  return function disposeRanking() {
    if (stopRanking) {
      stopRanking();
      stopRanking = null;
    }
  };
}

/* Coalesce commands/change frames across HMR generations with __wsCoGen. */
function seSetupWsCo(ctx, core) {
  seWsCoInstall();
  return function disposeWsCo() {
    /* Restore the original wrapper only after the final generation releases it. */
    seWsCoUninstall();
  };
}

/* Expanded-sidebar kebab menus bypass seMenuOpen, so a persistent mount hook
 * injects the visibility items. Installation and release are idempotent. */
function seSetupMenuHook(ctx, core) {
  seMenuHookInstall();
  return function disposeMenuHook() {
    /* Stop the menu mount observer and release the shared persistent hook. */
    seMenuWatchStop();
    /* The final release removes the shared hook; earlier releases only decrement
     * its ownership count, as documented by seMenuHookInstall. */
    seMenuHookRelease();
  };
}

/* Mirror the persistent unread store across windows. A storage write to
 * ds-bot:unread and the host's persistent unread aria label both bypass the
 * !active transient-dot gate; storage events cover cross-window updates. */
function seSetupStorage(ctx, core) {
  const onUnreadSignal = (e) => {
    if (e && e.key &&
        e.key !== UNREAD_STORE_KEY &&
        e.key !== SE_HIDDEN_SECS_KEY &&
        e.key !== SE_SUPPRESS_UNREAD_KEY &&
        e.key !== SE_FOCUS_FLOAT_ENABLED_KEY &&
        e.key !== SE_FOCUS_FLOAT_ROOMS_KEY &&
        e.key !== SE_FOCUS_FLOAT_HEIGHT_KEY &&
        e.key !== SE_LENS_LIST_KEY &&
        e.key !== SE_LENS_ACTIVE_KEY &&
        e.key !== SE_CURTAIN_ENABLED_KEY) return;
    core.runNow();
  };
  const onFocusSignal = () => {
    core.runNow();
  };
  try {
    if (typeof window.addEventListener === "function") {
      window.addEventListener("storage", onUnreadSignal);
      window.addEventListener(SE_FOCUS_CHANGE_EVENT, onFocusSignal);
      window.addEventListener(SE_FOCUS_FLOAT_EVENT, onFocusSignal);
      window.addEventListener(SE_LENS_EVENT, onFocusSignal);
      window.addEventListener(SE_CURTAIN_EVENT, onFocusSignal);
    }
  } catch {
    // A frozen window must not break boot; the observer still covers DOM.
  }
  return function disposeStorage() {
    try {
      if (typeof window.removeEventListener === "function") {
        window.removeEventListener("storage", onUnreadSignal);
        window.removeEventListener(SE_FOCUS_CHANGE_EVENT, onFocusSignal);
        window.removeEventListener(SE_FOCUS_FLOAT_EVENT, onFocusSignal);
        window.removeEventListener(SE_LENS_EVENT, onFocusSignal);
        window.removeEventListener(SE_CURTAIN_EVENT, onFocusSignal);
      }
    } catch (e) {
      /* Listener cleanup is best-effort during host teardown. */
    }
  };
}

/* Bind the host client's session-status store so completion unread comes from
 * its live `completionUnread` flag. That store is runtime-only in this page: it
 * is fed by `api-session/status` events plus the client session list, nothing is
 * persisted, so it starts empty on every reload and is not shared with another
 * browser or another machine; real cross-machine unread would need host-side
 * persistence. The service is optional: without it the pill keeps the
 * localStorage-only behavior. Injected at runtime (not in the hard `inject`
 * list) so an older host without the service still loads the plugin. */
function seSetupHostStatus(ctx, core) {
  if (!ctx || typeof ctx.inject !== "function") return null;
  const cleanups = [];
  let stopped = false;
  try {
    const fiber = ctx.inject(["uiSession"], (scope) => {
      if (stopped) return;
      try {
        const us = scope && scope.uiSession;
        const src = us && us.sessionStatus;
        if (!src || typeof src.getSnapshot !== "function") return;
        seHostStatusSource = src;
        try { document.documentElement.setAttribute("data-se-host-status", "1"); } catch (e) {}
        if (typeof src.subscribe === "function") {
          const off = src.subscribe(() => {
            try {
              if (!stopped && typeof core.runNow === "function") core.runNow();
            } catch (e) {
              /* A pass failure must not break the host status subscription. */
            }
          });
          if (typeof off === "function") cleanups.push(off);
        }
      } catch (e) {
        /* Missing service or a changed host shape: keep localStorage marks. */
      }
    });
    if (fiber && typeof fiber.dispose === "function") {
      cleanups.push(() => fiber.dispose());
    }
  } catch (e) {
    /* No runtime inject support: keep localStorage marks. */
  }
  return function disposeHostStatus() {
    stopped = true;
    for (const off of cleanups) {
      try { off(); } catch (e) {}
    }
    cleanups.length = 0;
    seHostStatusSource = null;
    try {
      if (liveFibres() === 0) document.documentElement.removeAttribute("data-se-host-status");
    } catch (e) {}
  };
}

/* Run once immediately because the host card or roster may already be mounted. */
function seSetupFirstPass(ctx, core) {
  core.run();
  return null;
}

/* Capture pill and section-head clicks before the host target-phase toggle so
 * the translateX spring can run before the click is replayed. */
function seSetupSpringCapture(ctx, core) {
  try {
    if (typeof document.addEventListener === "function") {
      document.addEventListener("click", seSpringClickCapture, true);
    }
  } catch {
    // A frozen document must not break boot; the pill still renders (no anim).
  }
  return function disposeSpringCapture() {
    try {
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("click", seSpringClickCapture, true);
      }
    } catch (e) {
      /* Listener cleanup is best-effort. */
    }
  };
}

/* Use document-level capture for context menus, touch gestures, and flyout
 * dismissal. Host folding rebuilds pill nodes, and capture must run before the
 * host contextmenu listener to avoid opening the same menu twice. */
function seSetupMenuCapture(ctx, core) {
  try {
    if (typeof document.addEventListener === "function") {
      document.addEventListener("contextmenu", seMenuContextMenu, true);
      document.addEventListener("pointerdown", seMenuPointerDown, true);
      document.addEventListener("pointermove", seMenuPointerMove, true);
      document.addEventListener("pointerup", seMenuPointerUp, true);
      document.addEventListener("pointercancel", seMenuPointerCancel, true);
      document.addEventListener("touchstart", seMenuTouchStart, { capture: true, passive: true });
      /* touchend must be non-passive to cancel the compatibility mouse chain. */
      document.addEventListener("touchend", seMenuTouchEnd, { capture: true, passive: false });
      document.addEventListener("mousedown", seMenuMouseDown, true);
      document.addEventListener("mouseup", seMenuMouseUp, true);
      document.addEventListener("scroll", seMenuScroll, { capture: true, passive: true });
      document.addEventListener("pointerdown", seFuncOutsideDown, true);
      document.addEventListener("touchstart", seFuncOutsideDown, { capture: true, passive: true });
    }
  } catch {
    // A frozen document must not break boot; the pill still renders (no menu).
  }
  return function disposeMenuCapture() {
    try {
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("contextmenu", seMenuContextMenu, true);
        document.removeEventListener("pointerdown", seMenuPointerDown, true);
        document.removeEventListener("pointermove", seMenuPointerMove, true);
        document.removeEventListener("pointerup", seMenuPointerUp, true);
        document.removeEventListener("pointercancel", seMenuPointerCancel, true);
        document.removeEventListener("touchstart", seMenuTouchStart, true);
        document.removeEventListener("touchend", seMenuTouchEnd, true);
        document.removeEventListener("mousedown", seMenuMouseDown, true);
        document.removeEventListener("mouseup", seMenuMouseUp, true);
        document.removeEventListener("scroll", seMenuScroll, true);
        document.removeEventListener("pointerdown", seFuncOutsideDown, true);
        document.removeEventListener("touchstart", seFuncOutsideDown, true);
        seFuncHide();
      }
    } catch (e) {
      /* Listener cleanup is best-effort. */
    }
    /* Cancel long-press timers and release guards so an unloaded generation
     * cannot open a menu or consume a later generation's normal click. */
    seMenuLpCancel();
    seMenuReleaseDisarm();
  };
}

/* Reveal the active conversation after a real mobile sidebar expansion. The
 * host switches the body-level `.bt-leftcol[data-left]` portal between
 * hidden/rail/drawer/open without restoring roster scroll. Cover both reveal
 * paths: a data-left transition, and removal/reinsertion of the whole column
 * with data-left still "rail". First-load insertion and ordinary scrolling do
 * not trigger reveal, and expanded-state interaction otherwise stays native. */
function seMaybeScrollToCurrent(core, records) {
  if (core.stopped || !records) return;
  const collapsed = { hidden: true, rail: true };
  const expanded = { open: true, drawer: true };
  let didExpand = false;
  /* Path A: a collapsed-to-expanded data-left transition. */
  for (const rec of records) {
    if (rec.type !== "attributes" || rec.attributeName !== "data-left") continue;
    const el = rec.target;
    if (!el || typeof el.getAttribute !== "function") continue;
    if (!el.classList || !el.classList.contains("bt-leftcol")) continue;
    if (collapsed[rec.oldValue] && expanded[el.getAttribute("data-left")]) {
      didExpand = true;
      break;
    }
  }
  /* Path B: leftcol removed on hide and reinserted on expand. The records can
   * share a batch in either order, so collect both signals before pairing them.
   * A real removal latches leftcolHidden until its matching insertion; an
   * elapsed-time window would incorrectly depend on how long the user paused. */
  if (!didExpand) {
    const isLeftcol = (n) => {
      if (!n || n.nodeType !== 1) return false;
      if (n.classList && n.classList.contains("bt-leftcol")) return true;
      return !!(n.querySelector && n.querySelector(".bt-leftcol"));
    };
    let removed = false, added = false;
    for (const rec of records) {
      if (rec.type !== "childList") continue;
      for (const n of rec.removedNodes) if (isLeftcol(n)) { removed = true; break; }
      for (const n of rec.addedNodes) if (isLeftcol(n)) { added = true; break; }
      if (removed && added) break;
    }
    /* Consume the flag only on a genuine add that follows a latched hide.
     * An add with no prior remove (first load / unrelated re-mount) leaves
     * the false flag alone, so it cannot reveal by itself. */
    if (removed) core.leftcolHidden = true;
    if (added && core.leftcolHidden) {
      didExpand = true;
      core.leftcolHidden = false;
    }
  }
  if (!didExpand) return;
  /* Match common reveal-active behavior: use block:nearest and skip when the
   * active row is already fully inside the list viewport. */
  const revealOnce = () => {
    if (core.stopped) return;
    try {
      /* Prefer the expanded (non-rail) list; the user path leaves data-left
       * at "rail", so fall back to the portal's .bt-list (the actual scroll
       * container) rather than silently finding nothing. */
      const list = document.querySelector(".bt-side:not(.bt-rail)>.bt-list")
        || document.querySelector(".bt-leftcol .bt-list");
      if (!list) return;
      const current = list.querySelector('[aria-current="page"]');
      if (!current || typeof current.scrollIntoView !== "function") return;
      const row = current.getBoundingClientRect();
      const view = list.getBoundingClientRect();
      if (row.top >= view.top - 1 && row.bottom <= view.bottom + 1) return;
      current.scrollIntoView({ block: "nearest" });
    } catch {
      /* Best effort: a mid-transition DOM must never break the host. */
    }
  };
  const reveal = () => {
    let userScrolled = false;
    const onUserScroll = () => { userScrolled = true; };
    /* A real wheel/touch gesture means the user took over scrolling. Only
     * these fire on user intent — our own scrollIntoView emits `scroll`, not
     * wheel/touchmove — so cancel the pending post-settle checks and never
     * yank the user back to the active row after they scrolled away. */
    try {
      document.addEventListener("wheel", onUserScroll, { capture: true, passive: true });
      document.addEventListener("touchmove", onUserScroll, { capture: true, passive: true });
    } catch {}
    const guardedReveal = () => { if (!userScrolled) revealOnce(); };
    revealOnce();
    setTimeout(guardedReveal, 300);
    setTimeout(() => {
      guardedReveal();
      try {
        document.removeEventListener("wheel", onUserScroll, true);
        document.removeEventListener("touchmove", onUserScroll, true);
      } catch {}
    }, 1100);
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(reveal);
  else setTimeout(reveal, 0);
}

/* Mount Ambient Drop-to-Room drag listeners and return a clean disposer. */
function seSetupAmbientDrop(ctx, core) {
  return seAmbientDropMount();
}

/* Observe host DOM changes and coalesce them into render-aligned passes. */
function seSetupObserver(ctx, core) {
  let pendingRecords = [];
  let observerFrame = null;
  try {
    /* Buffer records and process at most one batch per frame. This avoids a
     * full filter/touch scan for every observer callback during streaming DOM
     * bursts, while delaying mutation handling by no more than one frame. */
    const runObserverPass = () => {
      observerFrame = null;
      const records = pendingRecords;
      pendingRecords = [];
      seSpringDrainPending();  // Animate pills created by host reconciliation.
      seMaybeScrollToCurrent(core, records);
      /* Writes to plugin-injected nodes echo through this observer. Drop them
       * before scheduling to avoid a self-sustaining pass loop. Host rows are
       * deliberately retained because they carry unread signals. */
      var hostRecords = records.filter(function (r) { return !recIsOwnMutation(r); });
      if (!hostRecords.length) return;
      if (mutationTouchesUnread(hostRecords)) core.runNow();
      else core.schedule();
    };
    core.observer = new MutationObserver((records) => {
      for (let i = 0; i < records.length; i++) pendingRecords.push(records[i]);
      if (observerFrame !== null) return;
      if (typeof requestAnimationFrame === "function") {
        observerFrame = requestAnimationFrame(runObserverPass);
      } else {
        runObserverPass();
      }
    });
    /* Keep the pending frame handle in closure scope for teardown. */
    core.cancelObserverFrame = () => {
      if (observerFrame !== null && typeof cancelAnimationFrame === "function") {
        try { cancelAnimationFrame(observerFrame); } catch (e) {}
      }
      observerFrame = null;
      pendingRecords = [];
    };
    const start = () => {
      if (core.stopped || !core.observer) return;
      if (!document.body) {
        core.timer = setTimeout(start, 120);
        return;
      }
      core.observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["title", "lang", "class", "aria-label", "data-state", "data-left", "data-bt-room", "data-bt-running", "data-chat-running"],
        attributeOldValue: true,
      });
    };
    start();
  } catch {
    // Observer failure must not break the app's own boot; the first pass ran.
  }
  return function disposeObserver() {
    try {
      if (core.observer) core.observer.disconnect();
    } catch (e) {}
    core.observer = null;
    /* Cancel pending observer work and discard its buffered records. */
    try { if (core.cancelObserverFrame) core.cancelObserverFrame(); } catch (e2) {}
    core.cancelObserverFrame = null;
    if (core.timer !== null) clearTimeout(core.timer);
    core.timer = null;
    if (core.holdTimer !== null) clearTimeout(core.holdTimer);
    core.holdTimer = null;
  };
}

/* Tear down singleton state and plugin-owned DOM in reverse ownership order:
 * ranking clears inline orders, the pill layer releases its listeners, and only
 * the final live fibre performs a whole-page cleanup. */
function seTeardownDom(core) {
  /* Idempotently cancel long-press state after listener teardown. */
  try { seMenuLpCancel(); } catch (e) {}
  try { seMenuReleaseDisarm(); } catch (e) {}
  /* Remove the editor and restore the host's beginSectionRename function. */
  try { seRenameHookRestore(); } catch (e) {}
  /* r49-d: 快捷滚动钮完整清理（监听器/观察器/本世代节点/模块态）。 */
  try { seScrollJumpDispose(); } catch (eSj) {}
  /* 升级提示 pill 清理（layer/pill/模块态）。 */
  try { seUpdDispose(); } catch (eUpd) {}
  /* Focus Float 浮层清理（layer/RO/rAF/模块态）。 */
  try { seFocusFloatDispose(); } catch (eFf) {}
  /* Workspace Lens 胶囊清理。 */
  try { seLensDispose(); } catch (eLn) {}
  /* Signal-only collapse curtain cleanup. */
  try { seCurtainDispose(); } catch (eCu) {}
  /* Menu top-right icon flyout & Room Peek cleanup. */
  try { seMenuFlyoutDispose(); } catch (eMf) {}
  /* Ambient Drop-to-Room cleanup. */
  try { seAmbientDropDispose(); } catch (eAd) {}
  if (window.__SE_SPRING_ACTIVE__) delete window.__SE_SPRING_ACTIVE__;
  if (window.__SE_SPRING_PENDING__) delete window.__SE_SPRING_PENDING__;
  /* Cancel optimistic animations; their map entries do not cross generations. */
  try {
    for (var ok in seSpringOpt) {
      if (Object.prototype.hasOwnProperty.call(seSpringOpt, ok)) {
        try { seSpringOpt[ok].anim.cancel(); } catch (eO) {}
      }
    }
  } catch (eO2) {}
  seSpringOpt = Object.create(null);
  if (liveFibres() === 0) requestUnreadPass = null;
  try {
    // Ranking first: it only clears inline orders, it never removes nodes.
    // PILL LAYER teardown first: own pills, the overlay and its listeners.
    disposePillLayer();
    // Only this generation's leftovers. A replacement fibre that started
    // before this disposer ran owns the DOM that is on the page now, so a
    // blanket sweep would take its pills and its settings row with it.
    for (const pill of document.querySelectorAll("[" + PILL_ATTR + "]")) {
      if (pill.__tpFibre === FIBRE) pill.remove();
    }
    for (const row of document.querySelectorAll("[" + SWITCH_ATTR + "]")) {
      if (row.__tpFibre === FIBRE) row.remove();
    }
    // When the last fibre leaves, the toggle chip goes too (same ownership
    // rule as the rows above: a live replacement fibre has already stamped
    // its own). Settings-row stripping happens in the pass loop now.
    if (liveFibres() === 0) {
      // Restore the host animate() wrapper after the final fibre leaves.
      seRemoveFlipHook();
      for (const row of document.querySelectorAll("[" + SWITCH_ATTR + "]")) {
        row.remove();
      }
      for (const row of document.querySelectorAll("[" + ROW_ATTR + "]")) {
        row.removeAttribute(ROW_ATTR);
      }
      for (const row of document.querySelectorAll("[" + ASK_PLACED_ATTR + "]")) {
        row.removeAttribute(ASK_PLACED_ATTR);
      }
      // Restore native folded pills to empty bars on final teardown.
      for (const pill of document.querySelectorAll(".bt-rail-sec-pill[" + SE_PILL_ATTR + "]")) {
        // textContent="" drops every injected child at once: the .se-pill-label.
        pill.textContent = "";
        pill.removeAttribute(SE_PILL_ATTR);
      }
      // Remove generated section-color and wide-dot override stylesheets.
      seDropColorRules();
      for (const dot of document.querySelectorAll(".bt-sec-dot[data-se-hex]")) {
        dot.remove();
      }
      // Restore native host ink for any wide dots overridden by this fibre.
      for (const tag of document.querySelectorAll('style[data-se-wide-dot-rules="' + STYLE_MARK + '"]')) {
        if (tag.__seWideDotRulesOwner === FIBRE) tag.remove();
      }
      // Remove aggregate status badges, their overlay, and event bindings.
      for (const agg of document.querySelectorAll(".se-sec-agg")) {
        agg.remove();
      }
      try { seSecAggUnbindEvents(); } catch (eAgg) {}
      for (const aggLayer of document.querySelectorAll(".se-agg-layer")) {
        aggLayer.remove();
      }
      // Remove generated wave separators.
      for (const wave of document.querySelectorAll("[" + WAVE_ATTR + "]")) {
        wave.remove();
      }
      // Restore the expanded sidebar's native ungrouped ordering.
      for (const ung of document.querySelectorAll("[" + SE_WIDE_UNG_ATTR + "]")) {
        if (ung.style) ung.style.order = "";
        ung.removeAttribute(SE_WIDE_UNG_ATTR);
      }
      // Remove focus-mode section hiding, tray, and quiet flags.
      try { seFocusTeardown(); } catch (eFocus) {}
      // Remove paired section move rows and restore native move buttons.
      try { seMoveDisposeDom(); } catch (eMove) {}
    }
    if (core.styleTag && core.styleTag.parentNode) core.styleTag.remove();
    // Only the last fibre out clears the accessor; a newer fibre may have
    // installed its own copy before this disposer ran.
    if (liveFibres() === 0 && window.__DSH_TITLE_PILL_STATE__ === __DSH_TITLE_PILL_STATE__) {
      delete window.__DSH_TITLE_PILL_STATE__;
    }
  } catch {
    // Teardown is best-effort: a half-removed page must not throw.
  }
  core.styleTag = null;
}

function apply(ctx) {
  bumpFibres(1);
  seInstallFlipHook();
  const core = seNewPassCore();
  /* Expose the pass scheduler to segments such as syncPills. */
  requestUnreadPass = core.requestUnreadPass;

  const disposers = [];
  for (const entry of SE_REGISTRARS) {
    try {
      const dispose = entry[1](ctx, core);
      if (typeof dispose === "function") disposers.push(dispose);
    } catch (e) {
      seSetupFail(entry[0], e);
    }
  }

  return function dispose() {
    if (core.stopped) return;
    core.stopped = true;
    bumpFibres(-1);
    /* Dispose in reverse registration order. */
    for (let i = disposers.length - 1; i >= 0; i--) {
      try {
        disposers[i]();
      } catch (e) {
        seSetupFail("dispose#" + i, e);
      }
    }
    disposers.length = 0;
    try {
      seTeardownDom(core);
    } catch (e) {
      seSetupFail("teardown", e);
    }
  };
}
