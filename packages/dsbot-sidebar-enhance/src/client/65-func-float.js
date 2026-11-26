// @segment: func-float
/* Expose section creation, search, and new conversation actions from the rail.
 * A fixed body-mounted flyout avoids the host left column's containing block
 * and clipping. Its first button aligns with the trigger, actions delegate to
 * host methods or replay the native source button, and outside gestures close
 * the flyout without cancelling unrelated host interactions. */
var SE_FUNC_TRIGGER_CLASS = "show-sidebar-func";
var SE_FUNC_FLOAT_ATTR = "data-se-func-float";
var SE_FUNC_TRIG_ATTR = "data-se-func-trigger";
var seFuncFloatEl = null;
var seFuncLastTrig = null;
var seFuncWarned = false;

/* Resolve the host's action object from a bounded React fiber walk. */
function seHostActions() {
  try {
    var el = document.querySelector(".bt-leftcol-foot.bt-leftcol-foot-rail .bt-round") ||
             document.querySelector(".bt-rail .bt-round");
    if (!el) return null;
    var keys = Object.keys(el), fk = null;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf("__reactFiber$") === 0) { fk = keys[i]; break; }
    }
    if (!fk) return null;
    var f = el[fk], d = 0;
    while (f && d++ < 60) {
      var p = f.memoizedProps;
      if (p && p.actions && typeof p.actions.openPalette === "function" &&
          typeof p.actions.beginSectionRename === "function") return p.actions;
      f = f.return;
    }
  } catch (e) {}
  return null;
}

/* Locate a native expanded-sidebar action button by its exact label. */
function seFuncSourceBtn(label) {
  try {
    var tops = document.querySelectorAll(".bt-side-top .bt-round");
    for (var i = 0; i < tops.length; i++) {
      if (tops[i].getAttribute("aria-label") === label) return tops[i];
    }
    var all = document.querySelectorAll(".bt-round");
    for (var j = 0; j < all.length; j++) {
      if (all[j].getAttribute("aria-label") === label &&
          !all[j].hasAttribute(SE_FUNC_TRIG_ATTR)) return all[j];
    }
  } catch (e) {}
  return null;
}

/* Construct SVG nodes in the SVG namespace. Parsing/importing SVG as HTML can
 * produce unknown elements with no rendered geometry on mobile browsers. */
function seFuncIconSvg(kind) {
  var SVG = "http://www.w3.org/2000/svg";
  var doc = document;
  function el(name, attrs) {
    var n = doc.createElementNS(SVG, name);
    for (var a in attrs) n.setAttribute(a, attrs[a]);
    return n;
  }
  var svg;
  if (kind === "new-group") {
    svg = el("svg", { width: "15", height: "15", viewBox: "0 0 20 20", fill: "none",
      stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round",
      "stroke-linejoin": "round", "aria-hidden": "true" });
    svg.appendChild(el("path", { d: "M3 6A1.5 1.5 0 0 1 4.5 4.5h3.2l1.8 2h6A1.5 1.5 0 0 1 17 8v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z" }));
  } else if (kind === "search") {
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("circle", { cx: "8.5", cy: "8.5", r: "5.5", stroke: "currentColor", "stroke-width": "1.6", fill: "none" }));
    svg.appendChild(el("path", { d: "M13 13l4 4", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", fill: "none" }));
  } else {
    svg = el("svg", { width: "18", height: "18", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("path", { d: "M10 3.5v13M3.5 10h13", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", fill: "none" }));
  }
  return svg;
}

/* Close first, then use host actions. Fall back to replaying a native button;
 * if neither path exists, close quietly and emit only one diagnostic warning. */
function seFuncRunAction(kind, label, trigger) {
  seFuncHide();
  var acts = seHostActions();
  try {
    if (kind === "search" && acts && typeof acts.openPalette === "function") {
      acts.openPalette("");
      return;
    }
    if (kind === "new-group" && acts && typeof acts.saveSection === "function") {
      seFuncRunNewGroup(acts);
      return;
    }
  } catch (e) {}
  var evt;
  try {
    evt = new MouseEvent("click", {
      bubbles: true, cancelable: true, composed: true, view: window
    });
  } catch (e) {
    evt = document.createEvent("MouseEvents");
    evt.initMouseEvent("click", true, true, window, 0, 0, 0, 0, 0,
      false, false, false, false, 0, null);
  }
  try { evt[SE_BYPASS] = true; } catch (e0) {}
  try {
    var src = seFuncSourceBtn(label);
    if (src) { src.dispatchEvent(evt); return; }
    if (kind === "new-chat" && trigger && trigger.isConnected) {
      /* The trigger retains its native handler; the bypass lets this replay
       * pass through the plugin's flyout toggle listener. */
      trigger.dispatchEvent(evt);
      return;
    }
    if (kind === "search" || kind === "new-group") {
      if (!seFuncWarned) {
        seFuncWarned = true;
        try {
          console.warn("[sidebar-enhance] sidebar-func-float: 宿主 actions 不可用，动作降级为只收浮层");
        } catch (eW) {}
      }
    }
  } catch (e1) {}
}

/* Create an empty section and begin renaming after synchronous or async save. */
function seFuncRunNewGroup(acts) {
  try {
    if (typeof acts.setSidebarPref === "function") acts.setSidebarPref("open");
    if (typeof acts.setLeftDrawer === "function") acts.setLeftDrawer(true);
    var r = acts.saveSection({});
    var after = function (sec) {
      try {
        if (sec && sec.id && typeof acts.beginSectionRename === "function") {
          acts.beginSectionRename(sec.id);
        }
      } catch (eB) {}
    };
    if (r && typeof r.then === "function") r.then(after, function () {});
    else after(r);
  } catch (e) {}
}

function seFuncHide() {
  try {
    if (seFuncFloatEl && seFuncFloatEl.parentNode) seFuncFloatEl.parentNode.removeChild(seFuncFloatEl);
  } catch (e) {}
  seFuncFloatEl = null;
}

var SE_FUNC_ITEMS = [
  { kind: "new-group", label: "新建分组" },
  { kind: "search", label: "搜索" },
  { kind: "new-chat", label: "新建" }
];
function seFuncEnsureFloat(trigger) {
  try {
    if (seFuncFloatEl && seFuncFloatEl.isConnected) return seFuncFloatEl;
    var wrap = document.createElement("div");
    wrap.className = "sidebar-func-float";
    wrap.setAttribute(SE_FUNC_FLOAT_ATTR, "");
    wrap.setAttribute("role", "menu");
    wrap.setAttribute("aria-label", "侧边栏功能");
    for (var k = 0; k < SE_FUNC_ITEMS.length; k++) {
      var item = SE_FUNC_ITEMS[k];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bt-round";
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("title", item.label);
      btn.appendChild(seFuncIconSvg(item.kind));
      btn.addEventListener("pointerdown", function (e) {
        try { e.stopPropagation(); } catch (e0) {}
      });
      (function (kind, lbl) {
        btn.addEventListener("click", function (e) {
          try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
          seFuncRunAction(kind, lbl, trigger);
        });
      })(item.kind, item.label);
      wrap.appendChild(btn);
    }
    wrap.addEventListener("pointerdown", function (e) {
      try { e.stopPropagation(); } catch (e2) {}
    });
    return wrap;
  } catch (e) {}
  return null;
}

function seFuncShow(trigger) {
  try {
    if (!trigger || !trigger.isConnected) return;
    var wrap = seFuncEnsureFloat(trigger);
    if (!wrap) return;
    /* Fixed viewport positioning avoids the fixed left column becoming an
     * unexpected containing block for an absolutely positioned descendant. */
    document.body.appendChild(wrap);
    seFuncFloatEl = wrap;
    wrap.__seFuncTrigger = trigger;
    // Ignore the opening gesture when it bubbles to the outside-close handler.
    wrap.__seFuncOpenedAt = Date.now();
    /* Measure the first button's offset and place its center on the trigger. */
    var tr = trigger.getBoundingClientRect();
    var first = null;
    try {
      first = wrap.querySelector("button");
    } catch (e0) {}
    try { wrap.style.left = "0px"; wrap.style.top = "0px"; } catch (e1) {}
    var fr0 = wrap.getBoundingClientRect();
    var firstR = first ? first.getBoundingClientRect() : fr0;
    var fxOff = first ? (firstR.left + firstR.width / 2) - fr0.left : fr0.width / 2;
    var fyOff = first ? (firstR.top + firstR.height / 2) - fr0.top : fr0.height / 2;
    try {
      wrap.style.left = Math.round(tr.left + tr.width / 2 - fxOff) + "px";
      wrap.style.top = Math.round(tr.top + tr.height / 2 - fyOff) + "px";
    } catch (e2) {}
    // Correct once after layout settles, without continuously moving the menu.
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () {
        try {
          if (!seFuncFloatEl || !trigger.isConnected) return;
          var tr2 = trigger.getBoundingClientRect();
          var cur = wrap.getBoundingClientRect();
          var first2 = null;
          try { first2 = wrap.querySelector("button"); } catch (e3) {}
          var firstR2 = first2 ? first2.getBoundingClientRect() : cur;
          var cx = first2 ? (firstR2.left + firstR2.width / 2) : (cur.left + cur.width / 2);
          var cy = first2 ? (firstR2.top + firstR2.height / 2) : (cur.top + cur.height / 2);
          var dx = (tr2.left + tr2.width / 2) - cx;
          var dy = (tr2.top + tr2.height / 2) - cy;
          if (dx || dy) {
            var base = parseFloat(wrap.style.left) || 0;
            var base2 = parseFloat(wrap.style.top) || 0;
            wrap.style.left = Math.round(base + dx) + "px";
            wrap.style.top = Math.round(base2 + dy) + "px";
          }
        } catch (e4) {}
      });
    }
  } catch (e) {}
}

/* Close on a genuine outside gesture, excluding the opening grace period,
 * flyout interior, and trigger. */
function seFuncOutsideDown(e) {
  try {
    if (!seFuncFloatEl) return;
    var openedAt = seFuncFloatEl.__seFuncOpenedAt || 0;
    if (Date.now() - openedAt < 350) return;
    var t = e && e.target;
    if (t && t.closest) {
      if (t.closest(".sidebar-func-float")) return;
      if (t.closest(".show-sidebar-func")) return;
    }
    seFuncHide();
  } catch (e) {}
}

/* Preserve the native trigger icon so leaving rail mode can restore it. */
function seFuncChevronSvg() {
  var SVG = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("data-se-func-chev", "");
  var p = document.createElementNS(SVG, "path");
  p.setAttribute("d", "m8 4l8 8l-8 8");
  svg.appendChild(p);
  return svg;
}

function seFuncSetTriggerIcon(trig) {
  try {
    var svgs = trig.querySelectorAll("svg");
    if (!svgs.length) { trig.appendChild(seFuncChevronSvg()); return; }
    if (svgs[0].hasAttribute("data-se-func-chev")) {
      for (var i = 1; i < svgs.length; i++) {
        if (!svgs[i].hasAttribute("data-se-func-chev") && svgs[i].parentNode) {
          svgs[i].parentNode.removeChild(svgs[i]);
        }
      }
      return;
    }
    if (!trig.__seFuncOrigIcon) trig.__seFuncOrigIcon = svgs[0].cloneNode(true);
    if (svgs[0].parentNode) svgs[0].parentNode.replaceChild(seFuncChevronSvg(), svgs[0]);
    for (var j = 1; j < svgs.length; j++) {
      if (!svgs[j].hasAttribute("data-se-func-chev") && svgs[j].parentNode) {
        svgs[j].parentNode.removeChild(svgs[j]);
      }
    }
  } catch (e) {}
}

function seFuncRestoreTriggerIcon(trig) {
  try {
    if (!trig) return;
    var cur = trig.querySelector("svg");
    if (cur && cur.hasAttribute("data-se-func-chev")) {
      if (trig.__seFuncOrigIcon) {
        cur.parentNode.replaceChild(trig.__seFuncOrigIcon.cloneNode(true), cur);
      } else if (cur.parentNode) {
        cur.parentNode.removeChild(cur);
      }
    }
    trig.__seFuncOrigIcon = null;
  } catch (e) {}
}

function syncFuncFloat() {
  try {
    var foot = document.querySelector(".bt-leftcol-foot.bt-leftcol-foot-rail");
    if (!foot) {
      if (seFuncLastTrig) {
        seFuncRestoreTriggerIcon(seFuncLastTrig);
        seFuncLastTrig = null;
      }
      seFuncHide();
      return;
    }
    var trig = null;
    var btns = foot.querySelectorAll("button.bt-round, .bt-round");
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute("aria-label") === "新建") { trig = btns[i]; break; }
    }
    if (!trig) {
      seFuncHide();
      return;
    }
    // Retain a live flyout owned by the current trigger; close true orphans.
    if (seFuncFloatEl && !seFuncFloatEl.isConnected) seFuncHide();
    else if (seFuncFloatEl && seFuncFloatEl.__seFuncTrigger !== trig &&
        (!seFuncFloatEl.__seFuncTrigger || !seFuncFloatEl.__seFuncTrigger.isConnected)) {
      seFuncHide();
    }
    trig.classList.add(SE_FUNC_TRIGGER_CLASS);
    trig.setAttribute(SE_FUNC_TRIG_ATTR, "");
    seFuncLastTrig = trig;
    seFuncSetTriggerIcon(trig);
    if (!trig.__seFuncBound) {
      trig.__seFuncBound = true;
      trig.addEventListener("pointerdown", function (e) {
        try { e.stopPropagation(); } catch (e0) {}
      });
      trig.addEventListener("click", function (e) {
        if (e && e[SE_BYPASS]) return;
        try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
        if (seFuncFloatEl) seFuncHide();
        else seFuncShow(trig);
      });
    }
    if (seFuncFloatEl) seFuncFloatEl.__seFuncTrigger = trig;
  } catch (e) {}
}


/**
 * Position tracked pills in overlay coordinates and mirror list clipping.
 * Measure all row/avatar rects before writing styles so geometry reads do not
 * force a synchronous reflow after each preceding pill write.
 */
function placePills() {
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (!overlay) return;
  const ov = overlay.getBoundingClientRect();
  const list = document.querySelector(".bt-side.bt-rail .bt-list");
  const lr = list ? list.getBoundingClientRect() : null;
  const plans = [];
  for (const [row, pill] of rowToPill) {
    if (!row.isConnected) continue;
    const r = row.getBoundingClientRect();
    const inList = !!list && list.contains(row);
    const visible = !inList || !lr || (r.bottom > lr.top && r.top < lr.bottom);
    /* Anchor to the avatar rather than the padded row. Single-bot rows use a
     * narrower offset than rooms, agents, and the main-bot tile. */
    const avatar = row.firstElementChild;
    const ar = avatar && avatar.getBoundingClientRect ? avatar.getBoundingClientRect() : r;
    const box = ar.width > 0 ? ar : r;
    const pillOffsetX = row.matches && row.matches("button.bt-row[data-bot-id]") ? 11 : 26;
    plans.push({
      pill: pill,
      visible: visible,
      left: Math.round(box.left - ov.left + pillOffsetX) + "px",
      top: Math.round(box.top - ov.top - 6) + "px",
    });
  }
  for (let i = 0; i < plans.length; i++) {
    const p = plans[i];
    const want = p.visible ? "" : "hidden";
    if (p.pill.style.visibility !== want) p.pill.style.visibility = want;
    if (!p.visible) continue;
    if (p.pill.style.left !== p.left) p.pill.style.left = p.left;
    if (p.pill.style.top !== p.top) p.pill.style.top = p.top;
  }
}

/** Coalesce positioning to at most one callback per frame. */
function placeLayer() {
  placeFrame = null;
  placePills();
}

function schedulePlace() {
  if (placeFrame !== null) return;
  if (typeof requestAnimationFrame === "function") placeFrame = requestAnimationFrame(placeLayer);
  else placeFrame = setTimeout(placeLayer, 16);
}

/** Rebind the single scroll listener to the live roster list. */
function attachScrollFollow() {
  const list = sidebarList();
  if (list !== scrolledList) {
    if (scrolledList) scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    if (list) list.addEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = list;
  }
  if (!listening) {
    window.addEventListener("resize", schedulePlace);
    listening = true;
  }
}
