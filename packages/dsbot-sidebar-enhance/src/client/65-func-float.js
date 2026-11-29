// @segment: func-float
/* Expose section creation, search, and new conversation actions from the rail.
 * A fixed body-mounted flyout avoids the host left column's containing block
 * and clipping. Its first button aligns with the trigger, actions delegate to
 * host methods or replay the native source button, and outside gestures close
 * the flyout without cancelling unrelated host interactions. */
var SE_FUNC_TRIGGER_CLASS = "show-sidebar-func";
var SE_FUNC_FLOAT_ATTR = "data-se-func-float";
var SE_FUNC_TRIG_ATTR = "data-se-func-trigger";
/* rail foot 里的收件箱触发钮：搬进弹出组后由本段打标隐藏（见 syncFuncFloat）。
 * 用 display:none 而不是摘节点——宿主是 React 托管，摘掉它会在 unmount 阶段
 * 抛 NotFoundError；display:none 同样不占 flex 布局高度，foot 仍降高。 */
var SE_FUNC_IB_HIDDEN_ATTR = "data-se-func-ib-hidden";
var SE_FUNC_IB_ITEM_ATTR = "data-se-func-ib-item";
var seFuncFloatEl = null;
var seFuncLastTrig = null;
var seFuncWarned = false;

/* 宿主升级钮定位：优先 rail 顶部区，其次展开态顶部区，最后任意。
 * 宿主 UpdateButton 无升级时整钮 return null，所以「查到节点」＝「有升级」。 */
function seHostUpdateBtn() {
  try {
    var sels = [
      ".bt-rail-top .bt-round.bt-update",
      ".bt-side-top .bt-round.bt-update",
      ".bt-round.bt-update"
    ];
    for (var i = 0; i < sels.length; i++) {
      var n = document.querySelector(sels[i]);
      if (n) return n;
    }
  } catch (e) {}
  return null;
}

/* 宿主升级 phase（idle/installing/installed/updated/failed/available）；
 * 无钮时返回 ""。 */
function seFuncUpdatePhase() {
  try {
    var n = seHostUpdateBtn();
    if (!n) return "";
    return n.getAttribute("data-phase") || "available";
  } catch (e) {}
  return "";
}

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
  } else if (kind === "inbox") {
    /* 收件箱：与宿主 InboxIcon 同形（托盘 + 折线），尺寸随 36px 圆钮。 */
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", "aria-hidden": "true" });
    svg.appendChild(el("path", {
      d: "M3 6.5A1.5 1.5 0 0 1 4.5 5h11A1.5 1.5 0 0 1 17 6.5v7A1.5 1.5 0 0 1 15.5 15h-11A1.5 1.5 0 0 1 3 13.5z",
      stroke: "currentColor", "stroke-width": "1.5", fill: "none", "stroke-linejoin": "round"
    }));
    svg.appendChild(el("path", {
      d: "M3 11h4l1 2h4l1-2h4",
      stroke: "currentColor", "stroke-width": "1.5", fill: "none", "stroke-linejoin": "round"
    }));
  } else if (kind === "update") {
    /* 升级：复刻宿主 CloudDownloadIcon（client.js:30941）。三态：
   * available/installing/failed → 云+向下箭头（箭头组带 bt-cloud-arrow）；
   * installed/updated → 云+勾。fill none、stroke currentColor、stroke-width 1.5。 */
    svg = el("svg", { width: "16", height: "16", viewBox: "0 0 20 20", fill: "none",
      stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round",
      "stroke-linejoin": "round", "aria-hidden": "true" });
    svg.appendChild(el("path", {
      d: "M6.5 15.25H5.75a3.25 3.25 0 0 1-.55-6.45 4.75 4.75 0 0 1 9.2-1.1 3.75 3.75 0 0 1 .1 7.55H13.5"
    }));
    var phase = seFuncUpdatePhase();
    if (phase === "installed" || phase === "updated") {
      svg.appendChild(el("path", { d: "M7.75 13.25l1.75 1.75 3-3.25" }));
    } else {
      var arrow = el("g", { "class": "bt-cloud-arrow" });
      arrow.appendChild(el("path", { d: "M10 9.75v7" }));
      arrow.appendChild(el("path", { d: "M7.75 14.5L10 16.75l2.25-2.25" }));
      svg.appendChild(arrow);
    }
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
    if (kind === "inbox" && acts && typeof acts.openInbox === "function") {
      acts.openInbox();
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
    if (kind === "inbox") {
      /* 兜底：宿主 actions 无 openInbox 时，直接点那枚被本插件隐藏的
       * .bt-ib-trigger（节点仍在 DOM，只是 display:none，click 仍生效）。 */
      var ib = document.querySelector(".bt-leftcol-foot .bt-ib-trigger");
      if (ib && typeof ib.click === "function") { ib.click(); return; }
    }
    if (kind === "update") {
      /* 升级：不复制宿主更新弹窗，收起浮层后直接点宿主那枚 .bt-round.bt-update
       * （宿主自管 .bt-update-pop，z-index 60）。宿主钮不在则什么都不做。 */
      var up = seHostUpdateBtn();
      if (up && typeof up.click === "function") { up.click(); return; }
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
  { kind: "new-chat", label: "新建" },
  /* 用户 2026-11-29 二改：升级入口收敛为 se-update-badge（可点角标），浮层
   * 不再放第 5 枚升级钮——「badge 本身就是入口，浮层里再来一枚是一式两份」。
   * badge 的图标/点击/弹窗重锚全在 67-update-badge.js。 */
  /* v3 §4：收件箱从 rail foot 搬进本弹出组（固定在末尾）。
   * 宽屏无本弹出组，宽屏的收件箱留在 .bt-side-top，不受影响。 */
  { kind: "inbox", label: "收件箱" }
];

/* 当前应渲染的条目：update 项已移除（badge 是唯一入口），此处仅保留结构。 */
function seFuncActiveItems() {
  var out = [];
  for (var i = 0; i < SE_FUNC_ITEMS.length; i++) {
    out.push(SE_FUNC_ITEMS[i]);
  }
  return out;
}

/* 条目存在性签名：phase 变化时重建 wrap（badge 图标三态依赖它）。 */
function seFuncItemSignature() {
  var phase = seFuncUpdatePhase();
  return (phase ? "u:" + phase : "u:-");
}
function seFuncEnsureFloat(trigger) {
  try {
    var sig = seFuncItemSignature();
    if (seFuncFloatEl && seFuncFloatEl.isConnected) {
      /* 条目签名不变 → 复用；变了 → 拆了重建（宿主升级钮中途出现/消失，
       * 或 phase 切换要换图标）。 */
      if (seFuncFloatEl.__seFuncSig === sig) return seFuncFloatEl;
      seFuncHide();
    }
    var wrap = document.createElement("div");
    wrap.className = "sidebar-func-float";
    wrap.setAttribute(SE_FUNC_FLOAT_ATTR, "");
    wrap.setAttribute("role", "menu");
    wrap.setAttribute("aria-label", "侧边栏功能");
    wrap.__seFuncSig = sig;
    var items = seFuncActiveItems();
    for (var k = 0; k < items.length; k++) {
      var item = items[k];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bt-round";
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("title", item.label);
      if (item.kind === "inbox") btn.setAttribute(SE_FUNC_IB_ITEM_ATTR, "");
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
    /* v2.1：scroll 三角钮已搬出本弹出组（用户 11-28 死线「高频按钮禁止二次
     * 点击」），现由 63-scroll-jump 段以 body 级 fixed layer 常驻渲染。
     * 本 wrap 回到三枚 36px 圆钮的纯净形态。 */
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
    try {
      var footNow = document.querySelector(".bt-leftcol-foot");
      if (footNow) seFuncSyncInbox(footNow, wrap);
    } catch (eIB) {}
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

/* 把 rail foot 收件箱的未读数镜像到弹出组第 4 枚上，并隐藏 foot 里那枚。
 * 只在「foot 带 bt-leftcol-foot-rail 类」时生效（宽屏 foot 无该类、无本弹出组，
 * 宽屏的收件箱在 .bt-side-top，保持原样）。 */
function seFuncSyncInbox(foot, wrap) {
  try {
    var ib = foot.querySelector(".bt-ib-trigger");
    if (!ib) return;
    var isRailFoot = !!(foot.classList && foot.classList.contains("bt-leftcol-foot-rail"));
    if (!isRailFoot) {
      if (ib.hasAttribute(SE_FUNC_IB_HIDDEN_ATTR)) ib.removeAttribute(SE_FUNC_IB_HIDDEN_ATTR);
      return;
    }
    if (!ib.hasAttribute(SE_FUNC_IB_HIDDEN_ATTR)) {
      ib.setAttribute(SE_FUNC_IB_HIDDEN_ATTR, "");
      ib.__seFuncIbHiddenFibre = FIBRE;
    }
    if (!wrap) return;
    var itemBtn = null;
    try {
      itemBtn = wrap.querySelector("[" + SE_FUNC_IB_ITEM_ATTR + "]");
    } catch (e0) {}
    if (!itemBtn) return;
    /* 未读数：宿主 badge 文本（>99 显示 99+）。没有 badge 就清空我方镜像。 */
    var hostBadge = ib.querySelector(".bt-ib-badge");
    var count = hostBadge ? (hostBadge.textContent || "").trim() : "";
    var mine = itemBtn.querySelector(".bt-ib-badge");
    if (!count) {
      if (mine && mine.parentNode) mine.parentNode.removeChild(mine);
      return;
    }
    if (!mine) {
      mine = document.createElement("span");
      mine.className = "bt-ib-badge";
      mine.setAttribute("aria-hidden", "true");
      mine.setAttribute(SE_FUNC_IB_ITEM_ATTR + "-badge", "");
      itemBtn.appendChild(mine);
    }
    if (mine.textContent !== count) mine.textContent = count;
    var lbl = ib.getAttribute("aria-label");
    if (lbl) {
      itemBtn.setAttribute("aria-label", lbl);
      itemBtn.setAttribute("title", lbl);
    }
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
    seFuncSyncInbox(foot, seFuncFloatEl);
    /* 浮层开着时宿主升级钮中途出现/消失（或 phase 变化换图标）→ 重建条目。
     * 只重建条目，位置由 seFuncShow 的定位算法重算（它依赖首钮，首钮不变）。 */
    if (seFuncFloatEl && seFuncFloatEl.isConnected &&
        seFuncFloatEl.__seFuncSig !== seFuncItemSignature()) {
      var liveTrig = seFuncFloatEl.__seFuncTrigger || trig;
      try { seFuncShow(liveTrig); } catch (eRe) {}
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
