// @segment: menu-entry
/* Open the host's native section menu on right-click or touch long-press.
 * Resolve actions and section identity from the DOM and React fiber, with a
 * host-trigger replay fallback. Never create a replacement menu DOM. Document
 * capture survives host pill rebuilds and prevents duplicate context menus.
 * Missing or changed host internals disable this integration without throwing. */
var seMenuLp = null;              // Active long-press state.
var seMenuReleaseGuard = 0;       // Expiry of the compatibility-event guard.

/* A title is not a section id: only DOM/fiber ids can open the correct menu. */
function seMenuSectionId(pill) {
  try {
    var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
    if (!div) return null;
    var id = div.getAttribute("data-sec-id");
    if (id) return id;
    var wrap = div.closest ? div.closest(".bt-rail-sec[data-sec-id]") : null;
    if (wrap) {
      id = wrap.getAttribute("data-sec-id");
      if (id) return id;
    }
  } catch (e) {}
  return null;
}

/* Read React 16/17+ fiber keys without taking a dependency on React internals. */
function seMenuFiberOf(node) {
  try {
    if (!node) return null;
    for (var k in node) {
      if (k.indexOf("__reactFiber$") === 0 || k.indexOf("__reactInternalInstance$") === 0) {
        var f = node[k];
        if (f && typeof f === "object") return f;
      }
    }
  } catch (e) {}
  return null;
}

/* Prefer actions on the section's own fiber, then fall back to a sidebar
 * ancestor. Bound the walk because this is an internal host interface. */
function seMenuFiberWalk(pill) {
  var out = { actions: null, sectionId: null, sectionActions: null };
  try {
    var f = seMenuFiberOf(pill);
    var depth = 0;
    while (f && depth < 120) {
      depth++;
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!out.sectionId && p.section && p.section.id) {
            out.sectionId = p.section.id;
            if (!out.sectionActions && p.actions && typeof p.actions.openMenu === "function") out.sectionActions = p.actions;
          }
          if (!out.actions && p.actions && typeof p.actions.openMenu === "function") out.actions = p.actions;
        }
      } catch (e) {}
      if (out.sectionActions && out.sectionId) break;
      try { f = f.return; } catch (e2) { break; }
    }
  } catch (e) {}
  out.actions = out.sectionActions || out.actions;
  return out;
}

/* Replay to the host's folder trigger when direct actions are unavailable. */
function seMenuHostTrigger(div) {
  try {
    var name = div ? (div.getAttribute("title") || "") : "";
    if (!name) return null;
    var folders = document.querySelectorAll(".bt-rail-folder[aria-label]");
    for (var i = 0; i < folders.length; i++) {
      if (folders[i].getAttribute("aria-label") === name) return folders[i];
    }
  } catch (e) {}
  return null;
}

/* Open at viewport coordinates and inject plugin items after the portal mounts. */
function seMenuOpen(pill, x, y, secId) {
  try {
    var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
    if (!div) return false;
    // The synthetic ungrouped head has no host section menu.
    if (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR)) return false;
    var walk = seMenuFiberWalk(pill);
    var id = seMenuSectionId(pill) || walk.sectionId || null;
    var inject = null;
    if (id) {
      /* Immediate, rAF, and bounded observation cover asynchronous portals.
       * Re-clamp only after appended items actually change the menu height. */
      inject = function () {
        var m = seMenuVisibleEl();
        if (!m) return false;
        var r = seMenuAppendSecItems(m, id);
        if (r === 1) seMenuReclamp(m);
        if (r !== 0 && typeof seMenuFlyoutSync === "function") seMenuFlyoutSync(m);
        return r !== 0;  // False means roster/actions are not ready yet.
      };
    }
    if (walk.actions && id) {
      try {
        walk.actions.openMenu({ kind: "section", id: id, x: x, y: y });
        try { window.__SE_MENU_LAST__ = { path: "fiber", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
        if (inject) {
          inject();
          if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { inject(); });
          seMenuWatch(inject);
        }
        return true;
      } catch (e) { /* Fall back to the host trigger on an incompatible shape. */ }
    }
    var trig = seMenuHostTrigger(div);
    if (!trig) {
      try { window.__SE_MENU_LAST__ = { path: "none", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
      return false;
    }
    var evt;
    try {
      evt = new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: x, clientY: y, button: 2
      });
    } catch (e2) {
      evt = document.createEvent("MouseEvents");
      evt.initMouseEvent("contextmenu", true, true, window, 0, 0, 0, x, y,
        false, false, false, false, 2, null);
    }
    try { evt.__seMenuReplay = true; } catch (e3) {}
    trig.dispatchEvent(evt);
    try { window.__SE_MENU_LAST__ = { path: "host-replay", id: id, x: x, y: y, at: Date.now() }; } catch (e0) {}
    // The fallback supplies the same injected items through the menu fiber.
    if (inject) {
      inject();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(function () { inject(); });
      seMenuWatch(inject);
    }
    return true;
  } catch (e) {}
  return false;
}

/* Supply the rail rename editor that the host does not render in its narrow
 * branch. Wrap beginSectionRename idempotently and restore it on dispose.
 * Wide mode passes through unchanged. The editor submits through saveSection,
 * stops editor clicks from folding the section, and has one active instance. */
var SE_EDIT_CLASS = "se-sec-edit";
var SE_RENAMING_ATTR = "data-se-renaming";
var seRenameWraps = [];
var seRenameState = null;

/* Locate the real rail section; absence means the host should handle renaming. */
function seRenameRailDiv(id) {
  try {
    if (!id) return null;
    var direct = document.querySelector('.bt-rail-sec-div[data-sec-id="' + id + '"]');
    if (direct) return direct;
    var wrap = document.querySelector('.bt-rail-sec[data-sec-id="' + id + '"]');
    if (wrap) return wrap.querySelector(".bt-rail-sec-div");
  } catch (e) {}
  return null;
}

/* Clear state before removing a focused input: its synchronous blur handler
 * must not commit a value after Escape has cancelled the edit. */
function seRenameClose() {
  var st = seRenameState;
  seRenameState = null;
  if (!st) return;
  try {
    if (st.div && st.div.isConnected) {
      st.div.removeAttribute(SE_RENAMING_ATTR);
      var ed = st.div.querySelector("." + SE_EDIT_CLASS);
      if (ed && ed.parentNode) ed.parentNode.removeChild(ed);
    }
  } catch (e) {}
}

/* Commit only a non-empty changed name; otherwise close without writing. */
function seRenameCommit(keep) {
  var st = seRenameState;
  if (!st) return;
  var name = "";
  try { name = st.input ? String(st.input.value || "").trim() : ""; } catch (e) {}
  var id = st.id, orig = st.orig, acts = st.actions;
  var changed = !!keep && name !== "" && name !== orig;
  seRenameClose();
  // Clear the host rename flag so wide mode cannot reopen a stale editor.
  try { if (acts && typeof acts.endSectionRename === "function") acts.endSectionRename(); } catch (e) {}
  if (!changed) {
    try { window.__SE_RENAME_LAST__ = { phase: "cancel", id: id, orig: orig, at: Date.now() }; } catch (e0) {}
    return;
  }
  /* An absent id would make saveSection create a new section. Treat it as a
   * cancelled rename rather than performing an unintended persistent write. */
  if (typeof id !== "string" || id === "") {
    try { window.__SE_RENAME_LAST__ = { phase: "cancel", reason: "no-id", id: id, orig: orig, name: name, at: Date.now() }; } catch (e0) {}
    return;
  }
  try {
    var r = acts.saveSection({ id: id, name: name });
    try { window.__SE_RENAME_LAST__ = { phase: "commit", id: id, from: orig, to: name, at: Date.now() }; } catch (e0) {}
    if (r && typeof r.catch === "function") r.catch(function () {});
  } catch (e) {}
}

/* Render a plugin-owned input in the pill's rail slot. */
function seRenameStart(id, acts, origFactory) {
  try {
    var div = seRenameRailDiv(id);
    if (!div) return false;                       // Let the host handle wide mode.
    if (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR)) return false;
    seRenameClose();
    var orig = "";
    try { orig = origFactory ? origFactory() : ""; } catch (e0) {}
    if (!orig) orig = div.getAttribute("title") || "";
    var wrap = document.createElement("div");
    wrap.className = SE_EDIT_CLASS;
    var inp = document.createElement("input");
    inp.type = "text";
    inp.maxLength = 32;                           // Match the host input limit.
    inp.value = orig;
    inp.setAttribute("aria-label", "重命名分组");
    wrap.appendChild(inp);
    /* Stop the container's click from reaching the host fold handler without
     * disabling normal input cursor and selection behavior. */
    wrap.addEventListener("pointerdown", function (e) { try { e.stopPropagation(); } catch (e1) {} }, true);
    wrap.addEventListener("click", function (e) { try { e.stopPropagation(); } catch (e1) {} });
    wrap.addEventListener("dblclick", function (e) { try { e.stopPropagation(); e.preventDefault(); } catch (e1) {} });
    inp.addEventListener("keydown", function (e) {
      try {
        if (e.nativeEvent && e.nativeEvent.isComposing) return;
        if (e.key === "Enter") { e.preventDefault(); seRenameCommit(true); }
        else if (e.key === "Escape") { e.preventDefault(); seRenameCommit(false); }
      } catch (e2) {}
    });
    inp.addEventListener("blur", function () { seRenameCommit(true); });
    div.appendChild(wrap);
    setAttrOnce(div, SE_RENAMING_ATTR, "");
    seRenameState = { div: div, id: id, orig: orig, input: inp, actions: acts };
    try { window.__SE_RENAME_LAST__ = { phase: "start", id: id, orig: orig, at: Date.now() }; } catch (e0) {}
    try { inp.focus({ preventScroll: true }); inp.select(); } catch (e3) { try { inp.focus(); } catch (e4) {} }
    return true;
  } catch (e) {}
  return false;
}

/* Wrap one actions object and remember its original method for disposal. */
function seRenameWrap(acts) {
  try {
    if (!acts || typeof acts.beginSectionRename !== "function") return false;
    if (acts.__seRenameWrapped) return true;
    var orig = acts.beginSectionRename;
    var wrapped = function (id) {
      try {
        var div = seRenameRailDiv(id);
        var current = div ? (div.getAttribute("title") || "") : "";
        if (seRenameStart(id, acts, function () { return current; })) return;
      } catch (e) {}
      return orig.apply(acts, arguments);
    };
    try {
      Object.defineProperty(acts, "beginSectionRename", {
        value: wrapped, writable: true, configurable: true, enumerable: false
      });
    } catch (e1) {
      acts.beginSectionRename = wrapped;
    }
    try {
      Object.defineProperty(acts, "__seRenameWrapped", {
        value: true, writable: true, configurable: true, enumerable: false
      });
    } catch (e2) {
      acts.__seRenameWrapped = true;
    }
    seRenameWraps.push({ acts: acts, orig: orig });
    return true;
  } catch (e) {}
  return false;
}

/* The synthetic ungrouped head has no host actions, so inspect real sections. */
function seRenameHookInstall() {
  try {
    var pills = document.querySelectorAll(".bt-rail-sec-div .bt-rail-sec-pill");
    for (var i = 0; i < pills.length; i++) {
      try {
        var div = pills[i].closest ? pills[i].closest(".bt-rail-sec-div") : null;
        if (!div || (div.hasAttribute && div.hasAttribute(SE_UNG_HEAD_ATTR))) continue;
        var walk = seMenuFiberWalk(pills[i]);
        if (walk.actions && seRenameWrap(walk.actions)) return;
      } catch (e) {}
    }
  } catch (e) {}
}

/* Restore all host methods to avoid accumulating wrappers across HMR. */
function seRenameHookRestore() {
  seRenameClose();
  try {
    for (var i = 0; i < seRenameWraps.length; i++) {
      var w = seRenameWraps[i];
      try {
        if (w.acts && typeof w.orig === "function") w.acts.beginSectionRename = w.orig;
        if (w.acts) delete w.acts.__seRenameWrapped;
      } catch (e) {}
    }
  } catch (e2) {}
  seRenameWraps = [];
}

/* Touch release produces compatibility mouse events. Cancel that chain while
 * the long-press menu is open so the same gesture does not dismiss it. */

/* A hidden zero-sized host panel may share .bt-menu; require visible items. */
function seMenuVisibleOpen() {
  try {
    var menus = document.querySelectorAll(".bt-menu");
    for (var i = 0; i < menus.length; i++) {
      var m = menus[i];
      var r = m.getBoundingClientRect ? m.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) continue;
      var cs = getComputedStyle(m);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (parseFloat(cs.opacity || "1") === 0) continue;
      if (m.querySelector("button, [role=menuitem]")) return true;
    }
  } catch (e) {}
  return false;
}

/* Accept buttons and ARIA menuitems. Opacity is intentionally not a gate:
 * a menu is a valid injection target during its entry fade. */
function seMenuVisibleEl() {
  try {
    var menus = document.querySelectorAll(".bt-menu");
    for (var i = 0; i < menus.length; i++) {
      var m = menus[i];
      var r = m.getBoundingClientRect ? m.getBoundingClientRect() : null;
      if (!r || r.width <= 0 || r.height <= 0) continue;
      var cs = getComputedStyle(m);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      if (m.querySelector("button, [role=menuitem]")) return m;
    }
  } catch (e) {}
  return null;
}

/* The host measures the menu before plugin items are appended and during its
 * entry animation. Ask it to re-measure on the next frame and after entry
 * animations settle, once per menu. */
function seMenuReclamp(menu) {
  try {
    if (!menu) return;
    var fireResize = function () {
      try {
        if (window.visualViewport && typeof window.visualViewport.dispatchEvent === "function") {
          window.visualViewport.dispatchEvent(new Event("resize"));
        } else {
          window.dispatchEvent(new Event("resize"));
        }
      } catch (e5) {}
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(fireResize);
    else fireResize();
    try {
      if (typeof menu.getAnimations === "function" && !menu.hasAttribute("data-se-clamp-fired")) {
        var menuAnims = menu.getAnimations();
        if (menuAnims && menuAnims.length) {
          menu.setAttribute("data-se-clamp-fired", "");
          var waits = [];
          for (var ai = 0; ai < menuAnims.length; ai++) {
            try { waits.push(menuAnims[ai].finished.catch(function () {})); } catch (e6) {}
          }
          if (waits.length && typeof Promise !== "undefined" && Promise.all) {
            Promise.all(waits).then(fireResize, fireResize);
          }
        }
      }
    } catch (e7) {}
  } catch (e) {}
}

/* Observe the body because portals need not mount inside the rail. Stop after
 * the callback succeeds or after a bounded number of mutation batches. */
var seMenuWatchObs = null;
var seMenuWatchLeft = 0;
function seMenuWatchStop() {
  try { if (seMenuWatchObs) seMenuWatchObs.disconnect(); } catch (e) {}
  seMenuWatchObs = null;
  seMenuWatchLeft = 0;
}
function seMenuWatch(onMenu) {
  try {
    if (typeof MutationObserver !== "function" || !document.body) return;
    if (seMenuWatchObs) seMenuWatchStop();
    seMenuWatchLeft = 40;
    seMenuWatchObs = new MutationObserver(function () {
      try {
        if (seMenuWatchLeft <= 0) { seMenuWatchStop(); return; }
        seMenuWatchLeft -= 1;
        var m = seMenuVisibleEl();
        if (m && onMenu(m) !== false) seMenuWatchStop();
      } catch (e0) { seMenuWatchStop(); }
    });
    seMenuWatchObs.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ["style", "class"]
    });
  } catch (e) {}
}
function seMenuReleaseArm() {
  seMenuReleaseGuard = Date.now() + SE_MENU_RELEASE_WINDOW_MS;
}
function seMenuReleaseDisarm() {
  seMenuReleaseGuard = 0;
}
