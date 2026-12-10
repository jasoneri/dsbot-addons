// @segment: gesture-menu
/* kind "up" cancels the touch compatibility chain at its source; "mouse" is a
 * fallback; "click" consumes the final event and releases the guard. */
function seMenuSwallowRelease(e, kind) {
  if (!e || e.__seMenuReplay) return false;
  if (!seMenuReleaseGuard) return false;
  if (Date.now() > seMenuReleaseGuard) { seMenuReleaseDisarm(); return false; }
  /* Guard only while the menu is open; the next real gesture must pass through. */
  if (!seMenuVisibleOpen()) { seMenuReleaseDisarm(); return false; }
  var t = e && e.target;
  var inMenu = !!(t && t.closest && t.closest(".bt-menu, [" + SE_MENU_FLYOUT_ATTR + "], [" + SE_PEEK_CARD_ATTR + "]"));
  /* Let menu clicks proceed. Touch release is still cancelled because a finger
   * over the newly opened menu must not activate an item through compat events. */
  if (inMenu && kind !== "up") { seMenuReleaseDisarm(); return false; }
  try { e.preventDefault(); } catch (e1) {}
  try { e.stopImmediatePropagation(); } catch (e2) {}
  try { e.stopPropagation(); } catch (e3) {}
  /* Keep the guard through the compatibility mousedown that closes host menus. */
  if (kind === "click") seMenuReleaseDisarm();
  return true;
}
function seMenuSwallowClick(e) { return seMenuSwallowRelease(e, "click"); }

/* Long-press opens after a fixed delay. Movement, release, cancellation, and
 * scrolling cancel the pending gesture. */
function seMenuLpCancel() {
  if (!seMenuLp) return;
  var st = seMenuLp;
  seMenuLp = null;
  if (st.timer !== null) { try { clearTimeout(st.timer); } catch (e) {} }
}
function seMenuLpStart(pill, x, y, pointerId) {
  try {
    if (seMenuLp) {
      var dx = x - seMenuLp.x, dy = y - seMenuLp.y;
      /* Pointer and touch events for one contact must not restart the timer. */
      if (Math.abs(dx) <= SE_MENU_LP_MOVE_PX && Math.abs(dy) <= SE_MENU_LP_MOVE_PX) return;
      seMenuLpCancel();
    }
    var st = { pill: pill, x: x, y: y, pointerId: pointerId, timer: null };
    seMenuLp = st;
    st.timer = setTimeout(function () {
      if (seMenuLp !== st) return;
      seMenuLp = null;
      var p = st.pill;
      // Resolve a replacement if the host rebuilt the pill during the press.
      if (p && !p.isConnected) {
        var key = seSpringKey(p);
        p = key ? (document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
                 || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill')) : null;
      }
      if (!p) return;
      if (seMenuOpen(p, st.x, st.y, seMenuSectionId(p))) seMenuReleaseArm();
    }, SE_MENU_LP_MS);
  } catch (e) {}
}
function seMenuPointerDown(e) {
  try {
    if (!e || e.__seMenuReplay) return;
    // A fresh pointerdown supersedes the previous long-press release guard.
    seMenuReleaseDisarm();
    if (e.pointerType === "mouse" && e.button !== 0) { seMenuLpCancel(); return; }
    var t = e.target;
    var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
    if (!pill) { seMenuLpCancel(); return; }
    var div = pill.closest(".bt-rail-sec-div");
    if (div && div.hasAttribute(SE_UNG_HEAD_ATTR)) { seMenuLpCancel(); return; }
    seMenuLpStart(pill, e.clientX, e.clientY, e.pointerId);
  } catch (err) {}
}
function seMenuTouchStart(e) {
  try {
    if (!e) return;
    var t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    var el = t.target;
    var pill = el && el.closest ? el.closest(".bt-rail-sec-pill") : null;
    if (!pill) { seMenuLpCancel(); return; }
    seMenuLpStart(pill, t.clientX, t.clientY, t.identifier);
  } catch (err) {}
}
function seMenuPointerMove(e) {
  try {
    if (!seMenuLp) return;
    var dx = e.clientX - seMenuLp.x, dy = e.clientY - seMenuLp.y;
    if (Math.abs(dx) > SE_MENU_LP_MOVE_PX || Math.abs(dy) > SE_MENU_LP_MOVE_PX) seMenuLpCancel();
  } catch (err) {}
}
/* Cancel the compatibility chain before the host's outside-mousedown handler. */
function seMenuPointerUp(e) { seMenuLpCancel(); seMenuSwallowRelease(e, "up"); }
/* System gestures such as scrolling cancel long-press without interception. */
function seMenuPointerCancel() { seMenuLpCancel(); }
function seMenuTouchEnd(e) { seMenuLpCancel(); seMenuSwallowRelease(e, "up"); }
function seMenuMouseDown(e) { seMenuSwallowRelease(e, "mouse"); }
function seMenuMouseUp(e) { seMenuSwallowRelease(e, "mouse"); }
function seMenuScroll() { seMenuLpCancel(); }

function seMenuContextMenu(e) {
  try {
    if (!e || e.__seMenuReplay) return;
    var t = e.target;
    var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
    if (!pill) return;
    // Prevent both the native menu and a duplicate host folder context menu.
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seMenuLpCancel();
    var opened = seMenuOpen(pill, e.clientX, e.clientY,
      seMenuSectionId(pill));
    /* Touch and pen context menus are long-press gestures; mouse right-clicks
     * do not produce a compatibility chain and need no release guard. */
    if (opened && (e.pointerType === "touch" || e.pointerType === "pen")) seMenuReleaseArm();
  } catch (e2) {}
}
