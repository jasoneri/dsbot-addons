// @segment: hide-unpinned
/* Add section-wide hide/show actions through the host's setFlags API. Resolve
 * membership and actions from the menu's React fiber rather than duplicating
 * roster state. Missing roster/actions disables injection instead of guessing.
 * Each menu reconciliation reflects current pinned/hidden membership. */

/* Walk a bounded number of fibers for roster, actions, and section identity.
 * Wide kebab menus may expose only the host menu descriptor, not section props. */
function seMenuSecTruth(menu) {
  try {
    var f = seMenuFiberOf(menu);
    var depth = 0;
    var out = { roster: null, actions: null, sectionId: null, kind: null, id: null };
    while (f && depth < 40) {
      depth++;
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!out.roster && p.roster && (p.roster.bots || p.roster.rooms || p.roster.agents)) out.roster = p.roster;
          if (!out.actions && p.actions && typeof p.actions.setFlags === "function") out.actions = p.actions;
          if (!out.sectionId && p.section && p.section.id) out.sectionId = p.section.id;
          if (!out.kind && p.menu && p.menu.kind && p.menu.id) {
            out.kind = p.menu.kind;
            out.id = p.menu.id;
          }
        }
      } catch (e1) {}
      if (out.roster && out.actions && (out.sectionId || out.kind)) break;
      try { f = f.return; } catch (e2) { break; }
    }
    if (!out.sectionId && out.kind === "section") out.sectionId = out.id;
    return out;
  } catch (e) { return { roster: null, actions: null, sectionId: null, kind: null, id: null }; }
}
function seMenuSecMembers(roster, secId) {
  var out = [];
  try {
    if (!roster || !secId) return out;
    var lists = [roster.bots, roster.rooms, roster.agents];
    for (var li = 0; li < lists.length; li++) {
      var arr = lists[li];
      if (!arr || !arr.length) continue;
      for (var i = 0; i < arr.length; i++) {
        var it = arr[i];
        if (!it || it.sectionId !== secId) continue;
        if (it.id === roster.mainBotId) continue;
        out.push(it);
      }
    }
  } catch (e) {}
  return out;
}
/* Native-sized eye icons for the two visibility actions. */
function seMenuEyeSvg(hidden) {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var eye = document.createElementNS(NS, "path");
  eye.setAttribute("d", "M8 4c3 0 5.5 2.2 6.5 4-1 1.8-3.5 4-6.5 4S2.5 9.8 1.5 8C2.5 6.2 5 4 8 4z");
  eye.setAttribute("stroke", "currentColor");
  eye.setAttribute("stroke-width", "1.2");
  svg.appendChild(eye);
  var pupil = document.createElementNS(NS, "circle");
  pupil.setAttribute("cx", "8");
  pupil.setAttribute("cy", "8");
  pupil.setAttribute("r", "1.8");
  pupil.setAttribute("fill", "currentColor");
  svg.appendChild(pupil);
  if (hidden) {
    var slash = document.createElementNS(NS, "path");
    slash.setAttribute("d", "M2.5 13.5l11-11");
    slash.setAttribute("stroke", "currentColor");
    slash.setAttribute("stroke-width", "1.4");
    slash.setAttribute("stroke-linecap", "round");
    svg.appendChild(slash);
  }
  return svg;
}
/* Reconcile immediately and again after the host's asynchronous flags update. */
function seMenuKickPass() {
  try { syncGroupWaves(); } catch (e1) {}
  try {
    if (typeof requestUnreadPass === "function") requestUnreadPass(0);
  } catch (e2) {}
}

/* Close through host behavior, never by removing a React portal ourselves.
 * Removing its DOM would leave host state open and can break later unmounting.
 * Prefer closeMenu; otherwise dispatch outside gestures on the host veil/body,
 * plus Escape, with bounded follow-up for asynchronous state updates. */
function seMenuDismiss(menu, actions) {
  try {
    if (actions && typeof actions.closeMenu === "function") { actions.closeMenu(); return; }
  } catch (e1) {}
  var vw = (window.innerWidth || 390), vh = (window.innerHeight || 900);
  var px = 2, py = 2;
  try {
    var r = menu && menu.getBoundingClientRect ? menu.getBoundingClientRect() : null;
    if (r && r.height) {
      py = r.top - 6;
      if (py < 2) py = Math.min(vh - 2, r.bottom + 6);
      if (py < 2) py = 2;
      px = Math.max(2, Math.min(vw - 2, r.left + r.width / 2));
    }
  } catch (e2) {}
  var base = {
    bubbles: true, cancelable: true, composed: true, view: window,
    clientX: px, clientY: py, button: 0
  };
  var fire = function (target, type, withPointer) {
    try {
      var Ctor = withPointer && typeof window.PointerEvent === "function"
        ? window.PointerEvent : window.MouseEvent;
      if (typeof Ctor !== "function") return;
      var init = base;
      if (Ctor === window.PointerEvent) {
        init = Object.assign({}, base, { pointerType: "mouse", isPrimary: true, pointerId: 1 });
      }
      var ev = new Ctor(type, init);
      // Deliberate host dismissal must bypass our long-press release guard.
      try { ev.__seMenuReplay = true; } catch (e7) {}
      target.dispatchEvent(ev);
    } catch (e3) {}
  };
  var outside = null;
  try { outside = document.querySelector(".bt-veil, [class*=bt-veil]"); } catch (e4) {}
  var sink = (outside && outside !== menu) ? outside : (document.body || document);
  fire(sink, "pointerdown", true);
  fire(sink, "mousedown", false);
  fire(sink, "click", false);
  try {
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape", code: "Escape", keyCode: 27, which: 27,
      bubbles: true, cancelable: true
    }));
  } catch (e5) {}
  var reap = function (left) {
    try {
      if (!menu || !menu.isConnected) return;
      if (left > 0) {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(function () { reap(left - 1); });
        } else {
          setTimeout(function () { reap(left - 1); }, 32);
        }
        return;
      }
      fire(sink, "pointerdown", true);
      fire(sink, "mousedown", false);
      fire(sink, "click", false);
    } catch (e5) {}
  };
  reap(2);
}
