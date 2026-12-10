// @segment: wide-menu
/* Observe menus opened by the host's wide-sidebar controls, which do not pass
 * through seMenuOpen. Menus are user-gesture driven, so the observer's first
 * gate is a timestamp comparison with no DOM access. Only a recent gesture
 * permits bounded mount checks and injection retries. Reference counting
 * scopes each observer to its module generation and its live apply calls. */
var seMenuHookObs = null;
var seMenuHookFrame = null;
var seMenuHookWant = 0;
var seMenuHookBound = false;
var seMenuHookUsers = 0;
// Do not mistake the initial performance clock for a recent gesture.
var seMenuGramAt = -1e9;
var SE_MENU_GEST_WINDOW_MS = 2500;

function seMenuHookNow() {
  return (typeof performance !== "undefined" && typeof performance.now === "function")
    ? performance.now() : Date.now();
}
function seMenuHookMark(e) {
  try {
    if (e && e.type === "keydown" && e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
  } catch (e1) {}
  seMenuGramAt = seMenuHookNow();
  /* Menu-opening controls also start a bounded frame search. This covers host
   * portals that reuse an existing node and produce no observable insertion. */
  try {
    var t = e && e.target;
    if (t && t.nodeType === 1 && t.closest &&
        t.closest(".bt-rail-sec-pill, .bt-sec-act, .bt-rail-folder, .bt-sec-head-wrap, .bt-row[data-room-id], .bt-row[data-bot-id], [data-se-focus-float] [data-room-id], [aria-haspopup]")) {
      seMenuHookSchedule(30);
    }
  } catch (e2) {}
}
function seMenuHookFresh() {
  try { return seMenuHookNow() - seMenuGramAt <= SE_MENU_GEST_WINDOW_MS; } catch (e) { return false; }
}

/* Release resources only when the last local apply call has disposed. */
function seMenuHookStop() {
  try { if (seMenuHookObs) seMenuHookObs.disconnect(); } catch (e) {}
  seMenuHookObs = null;
  if (seMenuHookFrame !== null && typeof cancelAnimationFrame === "function") {
    try { cancelAnimationFrame(seMenuHookFrame); } catch (e2) {}
  }
  seMenuHookFrame = null;
  seMenuHookWant = 0;
  try {
    if (seMenuHookBound && typeof document.removeEventListener === "function") {
      document.removeEventListener("pointerdown", seMenuHookMark, true);
      document.removeEventListener("click", seMenuHookMark, true);
      document.removeEventListener("contextmenu", seMenuHookMark, true);
      document.removeEventListener("keydown", seMenuHookMark, true);
    }
  } catch (e3) {}
  seMenuHookBound = false;
}

/* A portal insertion is an unambiguous mount signal. */
function seMenuHookLanded(records) {
  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (rec.type !== "childList") continue;
    var ns = rec.addedNodes;
    if (!ns || !ns.length) continue;
    for (var k = 0; k < ns.length; k++) {
      var n = ns[k];
      if (!n || n.nodeType !== 1) continue;
      if (n.classList && n.classList.contains("bt-menu")) return true;
      if (n.querySelector && n.querySelector(".bt-menu")) return true;
    }
  }
  return false;
}

/* Also catch menus reused in place or toggled through an ancestor's class. */
function seMenuHookInside(records) {
  for (var i = 0; i < records.length; i++) {
    var t = records[i].target;
    if (!t || t.nodeType !== 1) continue;
    if (t.closest && t.closest(".bt-menu")) return true;
    if (t.querySelector && t.querySelector(".bt-menu")) return true;
  }
  return false;
}

function seMenuHookPass(left) {
  seMenuHookFrame = null;
  try {
    var m = seMenuVisibleEl();
    if (m) {
      /* Cap the host section list before anything else measures the menu: it
       * decides the height every later injection and reclamp sees. */
      var cr = typeof seMenuCapSecMove === "function" ? seMenuCapSecMove(m) : 2;
      if (cr === 1) { seMenuReclamp(m); }
      // Injection may need another frame for dimensions or fiber props.
      var r = seMenuAppendSecItems(m, null);
      if (r === 1) {
        seMenuReclamp(m);
        if (typeof seMenuFlyoutSync === "function") seMenuFlyoutSync(m);
        return;
      }
      if (r === 0) {
        if (left > 0) seMenuHookSchedule(left - 1);
        return;
      }
      var rr = typeof seMenuAppendRoomItems === "function" ? seMenuAppendRoomItems(m) : 3;
      if (rr === 1) {
        seMenuReclamp(m);
        if (typeof seMenuFlyoutSync === "function") seMenuFlyoutSync(m);
        return;
      }
      if (rr !== 0) {
        if (typeof seMenuFlyoutSync === "function") seMenuFlyoutSync(m);
        return;
      }
    } else if (typeof seMenuFlyoutHide === "function") {
      seMenuFlyoutHide();
    }
    if (left > 0) seMenuHookSchedule(left - 1);
  } catch (e) {}
}

function seMenuHookInstall() {
  try {
    /* Do not use the cross-generation live-fibre count here: new HMR fibres
     * mount before old ones dispose, so that count would never reach zero.
     * This local count lets the outgoing generation release its own observer. */
    seMenuHookUsers += 1;
    if (seMenuHookObs || typeof MutationObserver !== "function") return;
    try {
      if (!seMenuHookBound && typeof document.addEventListener === "function") {
        document.addEventListener("pointerdown", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("click", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("contextmenu", seMenuHookMark, { capture: true, passive: true });
        document.addEventListener("keydown", seMenuHookMark, true);
        seMenuHookBound = true;
      }
    } catch (eG) {}
    seMenuHookObserve(3);
  } catch (e) {}
}

function seMenuHookRelease() {
  try {
    if (seMenuHookUsers > 0) seMenuHookUsers -= 1;
    if (seMenuHookUsers > 0) return false;
  } catch (e0) {}
  seMenuHookStop();
  return true;
}

/* Wait a bounded number of times if body has not mounted yet. */
function seMenuHookObserve(tries) {
  try {
    if (seMenuHookObs) return;
    if (!document.body) {
      if (tries > 0 && typeof setTimeout === "function") {
        setTimeout(function () { seMenuHookObserve(tries - 1); }, 120);
      }
      return;
    }
    seMenuHookObs = new MutationObserver(function (records) {
      try {
        // Cheap first gate: unrelated streaming and roster mutations stop here.
        if (!seMenuHookFresh()) return;
        if (seMenuHookLanded(records)) { seMenuHookSchedule(3); return; }
        if (!seMenuHookInside(records)) return;
        seMenuHookSchedule(2);
      } catch (e0) {}
    });
    seMenuHookObs.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["style", "class"]
    });
  } catch (e) {}
}

function seMenuHookSchedule(tryN) {
  // Keep the longest outstanding bounded retry request for this frame.
  if (tryN > seMenuHookWant) seMenuHookWant = tryN;
  if (seMenuHookFrame !== null) return;
  if (typeof requestAnimationFrame === "function") {
    seMenuHookFrame = requestAnimationFrame(function () {
      var n = seMenuHookWant;
      seMenuHookWant = 0;
      seMenuHookPass(n);
    });
  } else {
    seMenuHookPass(0);
  }
}
