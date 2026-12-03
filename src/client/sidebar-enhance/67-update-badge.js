// @segment: update-badge
/* ---- 升级提示：触发钮右上角飞出的圆形 badge ------------------------------
 * 用户 2026-11-28 原话：「把 bt-round bt-update 也纳入 sidebar-func-float ，
 * 然后有升级时用 右上角飞出的 badge-pill，icon 同样是 bt-round bt-update 的 svg」；
 * 2026-11-29 纠正：「更新提示的 bt-round show-sidebar-func 的右上角飞出 badge-pill
 * 在哪了我请问」——badge 不是窗口右上角，是**触发钮**（.bt-round.show-sidebar-func，
 * 即 rail foot 里那枚「新建」）的右上角飞出。
 *
 * 【存在性判据（宿主真值）】ds-bot UpdateButton 无升级时整钮 return null
 * （client.js:50257）→「DOM 里存在 .bt-round.bt-update」＝「有升级」。
 * 判据函数复用 65 段的 seHostUpdateBtn()/seFuncUpdatePhase()。
 *
 * 【锚点】rail 态触发钮（[data-se-func-trigger] / .show-sidebar-func，由 65 段
 * syncFuncFloat 打标）。badge 的**圆心**落在触发钮**右上角外 2px**：一半压住
 * 按钮角、一半悬在外面。偏移量级沿用既有徽章语言（85-css 的 .bt-ib-badge 用
 * -3px）。触发钮 rect 每趟 pass 重读（先比后写），窗口 resize / 侧栏形态切换
 * 都跟随。无触发钮（wide / .bt-side-top）→ 不渲染 badge。
 *
 * 【形态】小圆形悬浮角标（用户 1dfe 定稿语言「右上角飞出的悬浮圆形角标」），
 * 内装 seFuncIconSvg("update") 云 svg 缩放适配；不是 32×32 云钮复刻。
 * layer 保留（body 级，pointer-events:none），badge 自身 pointer-events:auto。
 *
 * 【行为】
 *   - 有升级 → badge 出现，从触发钮右上角外侧飞入一次，之后常驻静默；
 *   - 只在「刚变为可用」或 phase 变时飞一次（seUpdFlownSig 去重）；
 *   - 宿主钮消失 → badge 立即撤除，清「已飞过」记忆；
 *   - 点击 badge = 收起任意浮层后点宿主 .bt-round.bt-update（不复制宿主弹窗）；
 *     stopPropagation，不与触发钮的浮层开合互相干扰。
 *
 * 【动画】入场沿用 sec-agg 同款曲线（.28s cubic-bezier(0.34,1.56,0.64,1)），
 * 方向从右上角飞入。prefers-reduced-motion 下 animation:none（CSS 已给）。
 *
 * 【非破坏】不向 .bt-side / .bt-list / .bt-side-top 子树插节点；只读宿主钮状态。
 * dispose 摘 layer、摘吸收类、清模块态。
 */
var SE_UPD_LAYER_ATTR = "data-se-update-badge-layer";
var SE_UPD_BADGE_ATTR = "data-se-update-badge";
/* 宿主 rail 顶部钮被浮层吸收后加的类（85-css 给 display:none!important）。
 * 守恒：有升级 ⇔ rail 态吸收，与浮层开合无关（详见下方 seUpdAbsorbRailHostBtn）。 */
var SE_UPD_ABSORBED_CLASS = "se-upd-absorbed";
var seUpdLayer = null;
var seUpdBadgeEl = null;
/* 上一次飞出的 presence 签名：相同则不重飞。 */
var seUpdFlownSig = "";
/* 上次同步时的「有升级」布尔，用于判断「刚变为可用」。 */
var seUpdWasAvailable = false;
/* 本次同步里被吸收的宿主钮（用于摘类对账）。 */
var seUpdAbsorbedBtn = null;
/* badge 定位缓存（先比后写）。 */
var seUpdLastLeft = null;
var seUpdLastTop = null;
/* badge 相对触发钮右上角的偏移：badge **圆心**落在触发钮角上。
 * 11-29 用户令「left 减少、top 增加」→ 圆心从角外 2px 收到角内 3px
 * （贴角偏内，badge 主体盖在按钮右上角、外悬 ≤6px），避让上方
 * scroll-jump 三角区。数值语言沿用 .bt-ib-badge 的 -3px 量级。 */
var SE_UPD_BADGE_OFFSET_X = -3;
var SE_UPD_BADGE_OFFSET_Y = -3;

/* 触发钮：65 段 syncFuncFloat 给 rail foot 那枚「新建」打的两个标记。
 * wide 态无此钮 → 返回 null → badge 不渲染。
 * 必须校验它仍在 rail foot 内：65 段在切到 wide 时只会恢复图标、不会摘掉旧节点上
 * 的标记属性，若节点仍 isConnected，光靠属性会误判为「有触发钮」。 */
function seUpdAnchorBtn() {
  try {
    var n = document.querySelector("[" + SE_FUNC_TRIG_ATTR + "]");
    if (!n || !n.isConnected) {
      n = document.querySelector("button.bt-round." + SE_FUNC_TRIGGER_CLASS);
    }
    if (!n || !n.isConnected) return null;
    if (!n.closest || !n.closest(".bt-leftcol-foot-rail")) return null;
    return n;
  } catch (e) {}
  return null;
}

/* badge 定位：触发钮 rect 的右上角外沿。layer 是 fixed，直接写视口坐标。
 * 三种情况把 badge 藏起来（visibility:hidden，保留节点与动画状态）：
 *   1. 量不到触发钮 rect（被折叠 / display:none），否则 fixed 会停在视口左上角；
 *   2. 功能浮层开着——浮层从触发钮中心向右展开，首钮正好压住触发钮，
 *      badge（z40）会盖在浮层第二个钮的左上角上，视觉打架；
 *   3. 浮层里本就有「升级」条目，浮层开着时 badge 是冗余信息。
 * 另外宿主升级弹层 `.bt-update-pop` 开着时也藏：弹层在 .bt-leftcol 的层叠上下文
 * 里，它的 z60 出不来，压不过 body 级 z40 的 badge，干脆让 badge 让位。 */
function seUpdPlaceBadge() {
  try {
    if (!seUpdBadgeEl || !seUpdBadgeEl.isConnected) return;
    var occupied = false;
    try { occupied = !!(seFuncFloatEl && seFuncFloatEl.isConnected); } catch (eF) {}
    if (!occupied) {
      /* 宿主弹层是否**真的显示**：节点可能是常驻的（只是 display:none /
       * visibility:hidden / opacity:0），只看 querySelector 命中会把 badge 永久
       * 藏掉。三重判据缺一不可，任一不满足都视为未开。 */
      try {
        var pop = document.querySelector(".bt-update-pop");
        if (pop) {
          var cs = window.getComputedStyle ? window.getComputedStyle(pop) : null;
          var disp = cs ? cs.display : pop.style.display;
          var vis = cs ? cs.visibility : "";
          var op = cs ? parseFloat(cs.opacity) : 1;
          if (disp !== "none" && vis !== "hidden" && !(op <= 0.01)) {
            var pr0 = pop.getBoundingClientRect();
            occupied = !!(pr0.width || pr0.height);
          }
        }
      } catch (eP) {}
    }
    var anchor = occupied ? null : seUpdAnchorBtn();
    var ar = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    if (!ar || (!ar.width && !ar.height)) {
      if (seUpdBadgeEl.style.visibility !== "hidden") seUpdBadgeEl.style.visibility = "hidden";
      return;
    }
    if (seUpdBadgeEl.style.visibility === "hidden") seUpdBadgeEl.style.visibility = "";
    var size = seUpdBadgeEl.offsetWidth || 16;
    /* badge 圆心 = 触发钮右上角外 2px：left/top 由圆心减半径得到。
     * 结果：徽章一半压在按钮右上角、一半悬在外面（标准角标读法）。 */
    var left = Math.round(ar.right + SE_UPD_BADGE_OFFSET_X - size / 2);
    var top = Math.round(ar.top - SE_UPD_BADGE_OFFSET_Y - size / 2);
    if (seUpdLastLeft !== left) {
      seUpdBadgeEl.style.left = left + "px";
      seUpdLastLeft = left;
    }
    if (seUpdLastTop !== top) {
      seUpdBadgeEl.style.top = top + "px";
      seUpdLastTop = top;
    }
  } catch (e) {}
}

/* 触发钮 rect / 浮层开合只在 pass 时重读，但两件事都不会产生「非本插件」的
 * DOM 变更（浮层 wrap 是我们的节点，被 00-header 过滤掉，不触发 pass），
 * 所以这里补自己的重定位时机：
 *   - window / visualViewport resize（移动端地址栏收放）；
 *   - document 捕获阶段的 click（浮层的开、关都在点击里发生；捕获在目标
 *     handler 之前跑，所以推迟一帧再量）。
 * 只绑一次，dispose 摘。 */
var seUpdBoundResize = false;
var seUpdPlaceFrame = null;

function seUpdSchedulePlace() {
  if (seUpdPlaceFrame !== null) return;
  /* 便宜的前置判据：本段没有任何东西在页面上时不排队。这个处理器挂在 document
   * 捕获阶段，会收到应用里每一次点击，早退是必须的。 */
  if (!(seUpdBadgeEl && seUpdBadgeEl.isConnected)) {
    var probe = null;
    try { probe = document.querySelector(".bt-update-pop"); } catch (ePr) {}
    if (!probe) return;
  }
  var run = function () {
    seUpdPlaceFrame = null;
    var hasBadge = !!(seUpdBadgeEl && seUpdBadgeEl.isConnected);
    var pop = null;
    try { pop = document.querySelector(".bt-update-pop"); } catch (eQ) {}
    if (!hasBadge && !pop) return;
    try { seUpdPlaceBadge(); } catch (eP) {}
    /* 只有弹层真的在 DOM 里才排重锚，避免每次点击都留定时器。 */
    if (!pop) return;
    /* 点 badge / 点浮层里的升级项都会让宿主弹层刚挂上；它自己的定位基于
     * 被 display:none 的宿主钮（rect 全零），所以这里紧接着再重锚一次。
     * 弹层可能在更晚一帧才插入（宿主 useLayoutEffect 时序），故补两个兜底；
     * 每趟兜底都先 seUpdPlaceBadge 让 badge 按「pop 已开」让位，再重锚弹层——
     * 只跑 reanchor 的话 badge 让位就再无触发点（2026-11-29 A6 探针抓到）。
     * 两趟都幂等（先比后写）。 */
    try { seUpdPlaceBadge(); } catch (ePB0) {}
    try { seUpdReanchorPop(); } catch (eR0) {}
    try {
      setTimeout(function () {
        try { seUpdPlaceBadge(); } catch (ePB1) {}
        try { seUpdReanchorPop(); } catch (eR1) {}
      }, 0);
    } catch (eT) {}
    try {
      setTimeout(function () {
        try { seUpdPlaceBadge(); } catch (ePB2) {}
        try { seUpdReanchorPop(); } catch (eR2) {}
      }, 120);
    } catch (eT2) {}
  };
  try {
    if (typeof requestAnimationFrame === "function") {
      seUpdPlaceFrame = requestAnimationFrame(run);
    } else {
      seUpdPlaceFrame = setTimeout(run, 16);
    }
  } catch (e) {
    seUpdPlaceFrame = null;
  }
}

function seUpdBindResize() {
  if (seUpdBoundResize) return;
  try {
    window.addEventListener("resize", seUpdPlaceBadge);
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener("resize", seUpdPlaceBadge);
    }
    document.addEventListener("click", seUpdSchedulePlace, true);
    /* 浮层也可能被「点空白处」经 pointerdown 关掉（seFuncOutsideDown），
     * 那种点击不一定跟一个 click，所以 pointerdown 也排一次（rAF 内合并）。 */
    document.addEventListener("pointerdown", seUpdSchedulePlace, true);
    seUpdBoundResize = true;
  } catch (e) {}
}
function seUpdUnbindResize() {
  if (!seUpdBoundResize) return;
  try {
    window.removeEventListener("resize", seUpdPlaceBadge);
    if (window.visualViewport && window.visualViewport.removeEventListener) {
      window.visualViewport.removeEventListener("resize", seUpdPlaceBadge);
    }
    document.removeEventListener("click", seUpdSchedulePlace, true);
    document.removeEventListener("pointerdown", seUpdSchedulePlace, true);
  } catch (e) {}
  if (seUpdPlaceFrame !== null) {
    try {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(seUpdPlaceFrame);
      else clearTimeout(seUpdPlaceFrame);
    } catch (eC) {}
    seUpdPlaceFrame = null;
  }
  seUpdBoundResize = false;
}

function seUpdAvailable() {
  /* 与弹出组第 5 枚同源：presence 判据。宿主 UpdateButton 无升级时整钮
   * return null（client.js:50257），所以「DOM 里存在 .bt-round.bt-update」
   * ＝「有升级」。不能用 phase 判——宿主 available 未下载态是 data-phase="idle"
   * （update.available=true 但还没点下载），phase 口径会把它漏掉。
   * phase 只负责两件事：seUpdFlownSig 去重、图标三态（installed/updated → 勾）。 */
  return seHostUpdateBtn() != null;
}

function seUpdEnsureLayer() {
  try {
    if (seUpdLayer && seUpdLayer.isConnected) return seUpdLayer;
    var layer = document.createElement("div");
    layer.setAttribute(SE_UPD_LAYER_ATTR, "");
    /* 不设 aria-hidden：badge 是真实可聚焦按钮，挂在 aria-hidden 容器里会被
     * 读屏整棵剪掉，等于把升级提示对无障碍用户藏起来。layer 自身无文本。 */
    layer.__seUpdFibre = FIBRE;
    document.body.appendChild(layer);
    seUpdLayer = layer;
    seUpdBadgeEl = null;
    return layer;
  } catch (e) {}
  return null;
}

function seUpdMakeBadge() {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-update-badge";
  btn.setAttribute(SE_UPD_BADGE_ATTR, "");
  var host = seHostUpdateBtn();
  var label = (host && host.getAttribute("aria-label")) || "有可用升级";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("title", label);
  btn.__seUpdFibre = FIBRE;
  btn.appendChild(seFuncIconSvg("update"));
  /* 指针隔离：badge 有一半压在触发钮右上角上，pointerdown/click 都要挡住，
   * 不让事件漏到下面的触发钮把浮层开出来。badge 挂在 body 级 layer 里，
   * 本来就不是触发钮的后代，所以这里挡的是文档级处理器。 */
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  });
  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    /* 收起本插件的功能浮层（若开着），再点宿主升级钮。 */
    try { if (typeof seFuncHide === "function") seFuncHide(); } catch (eH) {}
    var up = seHostUpdateBtn();
    if (up && typeof up.click === "function") up.click();
  });
  return btn;
}

/* ---- 宿主 rail 顶部钮的吸收（用户 2026-11-29：不许一式两份） -------------
 * 用户原话：「这他妈都进 sidebar-func-float 了，还留一个顶部的 bt-round
 * bt-update 干嘛……不就是因为有升级时挤占了 bt-list 的可视高度所以才移走吗，
 * 我他妈不是要一式两份这种蠢 uiux」。
 *
 * 规则：
 *   - 仅 rail 态（宿主钮在 .bt-rail-top 内）且**有升级**时，给宿主钮加
 *     se-upd-absorbed（display:none!important）→ rail-top 矮一格，
 *     .bt-list 多一格高度。
 *   - wide 态（.bt-side-top 内）不藏不碰：那里没有浮层，宿主钮是唯一入口。
 *   - 守恒：有升级 ⇔ rail 态吸收，**与浮层开合无关**。浮层收起时吸收类必须
 *     保留，否则宿主钮弹回 rail-top、腾出的格子丢回，且点升级项→收层→宿主
 *     pop 开的同屏会出现一式两份。浮层入口是触发钮（rail 态 aria-label
 *     「新建」，在 .bt-rail-top），不是宿主升级钮，吸收不影响浮层开合。
 *   - 无升级/teardown → 摘类。
 * React 外挂类可存活（与 syncFuncFloat 给触发钮加 show-sider-func 同法）。 */
function seUpdAbsorbRailHostBtn(shouldAbsorb) {
  try {
    var host = seHostUpdateBtn();
    /* 只认 rail 顶部区那枚；wide 的 .bt-side-top 钮永不吸收。 */
    var inRailTop = false;
    try {
      inRailTop = !!(host && host.closest && host.closest(".bt-rail-top"));
    } catch (eRT) {}
    var want = !!(shouldAbsorb && host && inRailTop);
    if (want) {
      if (!host.classList.contains(SE_UPD_ABSORBED_CLASS)) {
        host.classList.add(SE_UPD_ABSORBED_CLASS);
      }
      seUpdAbsorbedBtn = host;
    } else if (seUpdAbsorbedBtn) {
      /* 摘类：优先摘上次记的那枚（即使宿主已换节点也按类扫一遍兜底）。 */
      try {
        if (seUpdAbsorbedBtn.classList) seUpdAbsorbedBtn.classList.remove(SE_UPD_ABSORBED_CLASS);
      } catch (eRC) {}
      seUpdAbsorbedBtn = null;
    }
    if (!want) {
      /* 兜底：任何残留的 absorbed 类都摘掉（防宿主重渲染把带类的节点复制）。 */
      try {
        var strays = document.querySelectorAll("." + SE_UPD_ABSORBED_CLASS);
        for (var i = 0; i < strays.length; i++) {
          strays[i].classList.remove(SE_UPD_ABSORBED_CLASS);
        }
      } catch (eRS) {}
    }
  } catch (e) {}
}

/* ---- 宿主 .bt-update-pop 重锚 -------------------------------------------
 * 宿主钮被 display:none 后 rect 全零，宿主弹层会锚到左上角 (0,6)。badge 现在在
 * rail foot 触发钮的右上角（视口左下角附近），弹层若仍按「钮下方」算会跑出屏幕。
 * 改为贴 badge 展开、并夹在视口内：
 *   - 优先放 badge 正上方（foot 在底部，下方没空间），放不下才放下方；
 *   - 水平向 badge 左缘对齐，右侧越界则左移。
 * 尺寸用弹层自身 rect 实测，不猜宽高。
 * 宿主源码不可读（权限面），无法确认 pop 定位是「开层算一次」还是「持续重算」，
 * 故按防御式实现：每趟 pass 幂等覆盖 left/top（宿主若重算，下一趟拉回）。 */
var SE_UPD_POP_GAP = 6;
var SE_UPD_POP_EDGE = 8;

function seUpdReanchorPop() {
  try {
    var pop = document.querySelector(".bt-update-pop");
    if (!pop) return;
    /* 只在吸收态下重锚；未吸收时宿主钮还在，宿主的定位是对的，不干预。 */
    if (!seUpdAbsorbedBtn) return;
    var w = (typeof window !== "undefined" && window.innerWidth) || 0;
    var h = (typeof window !== "undefined" && window.innerHeight) || 0;
    if (!w || !h) return;
    var pr = null;
    try {
      pr = seUpdBadgeEl && seUpdBadgeEl.getBoundingClientRect ? seUpdBadgeEl.getBoundingClientRect() : null;
    } catch (ePR) { pr = null; }
    if (!pr || (!pr.width && !pr.height)) return;
    var popr = pop.getBoundingClientRect();
    var popW = popr.width || 280;
    var popH = popr.height || 0;
    /* 垂直：优先上方；上方塞不下且下方塞得下 → 下方；都塞不下 → 夹在视口内。 */
    var top;
    var above = Math.round(pr.top - SE_UPD_POP_GAP - popH);
    var below = Math.round(pr.bottom + SE_UPD_POP_GAP);
    if (popH && above >= SE_UPD_POP_EDGE) top = above;
    else if (popH && below + popH <= h - SE_UPD_POP_EDGE) top = below;
    else top = SE_UPD_POP_EDGE;
    if (popH) {
      var maxTop = h - SE_UPD_POP_EDGE - popH;
      if (top > maxTop) top = maxTop;
    }
    if (top < SE_UPD_POP_EDGE) top = SE_UPD_POP_EDGE;
    /* 水平：badge 左缘对齐，右侧越界则左移。 */
    var left = Math.round(pr.left);
    var maxLeft = Math.max(SE_UPD_POP_EDGE, w - SE_UPD_POP_EDGE - popW);
    if (left > maxLeft) left = maxLeft;
    if (left < SE_UPD_POP_EDGE) left = SE_UPD_POP_EDGE;
    var wantLeft = left + "px";
    var wantTop = top + "px";
    if (pop.style.left !== wantLeft) pop.style.left = wantLeft;
    if (pop.style.top !== wantTop) pop.style.top = wantTop;
  } catch (e) {}
}
var seUpdIconPhase = "";

function seUpdRefreshIcon() {
  try {
    if (!seUpdBadgeEl) return;
    var host = seHostUpdateBtn();
    var label = (host && host.getAttribute("aria-label")) || "有可用升级";
    if (seUpdBadgeEl.getAttribute("aria-label") !== label) {
      seUpdBadgeEl.setAttribute("aria-label", label);
      seUpdBadgeEl.setAttribute("title", label);
    }
    /* 图标三态由 phase 决定。性能守卫（用户 2026-11-29：badge 常驻刷新是
     * 性能缺陷）：phase 没变就不重建 svg——此前每趟 pass 无条件 replaceChild，
     * 250ms 一趟、每趟一次 DOM 替换，控制台里 badge 一直在闪。 */
    var phase = seFuncUpdatePhase();
    if (phase === seUpdIconPhase) return;
    seUpdIconPhase = phase;
    var old = seUpdBadgeEl.querySelector("svg");
    if (old) {
      var fresh = seFuncIconSvg("update");
      old.parentNode.replaceChild(fresh, old);
    }
  } catch (e) {}
}

/* 每趟 pass 收尾调用：维护 badge 的存在性、定位与飞入动画。幂等。 */
function syncUpdateBadge() {
  try {
    var available = seUpdAvailable();
    /* badge 锚在触发钮右上角；无触发钮（wide / .bt-side-top）不渲染 badge。 */
    var anchor = available ? seUpdAnchorBtn() : null;
    if (!available || !anchor) {
      /* 无升级、或无触发钮（wide / 无 rail foot）：撤 badge，清「已飞过」记忆
       * 与定位缓存。两种情况都摘吸收类——无触发钮即非 rail 形态，宿主钮不该
       * 再被藏（65 段在本函数之前已跑完，rail foot 在就一定已打标，所以这里
       * 的 anchor 为 null 只可能是真的不在 rail 形态，不会来回抖）。 */
      if (seUpdBadgeEl && seUpdBadgeEl.parentNode) seUpdBadgeEl.parentNode.removeChild(seUpdBadgeEl);
      seUpdBadgeEl = null;
      seUpdFlownSig = "";
      seUpdWasAvailable = false;
      seUpdLastLeft = null;
      seUpdLastTop = null;
      seUpdAbsorbRailHostBtn(false);
      return;
    }
    var layer = seUpdEnsureLayer();
    if (!layer) return;
    if (!seUpdBadgeEl || !seUpdBadgeEl.isConnected) {
      seUpdBadgeEl = seUpdMakeBadge();
      layer.appendChild(seUpdBadgeEl);
      seUpdLastLeft = null;
      seUpdLastTop = null;
      /* 新 badge 挂上时给一次入场动画（CSS animation 由属性触发）。 */
      seUpdBadgeEl.setAttribute("data-se-upd-enter", "");
    } else {
      seUpdRefreshIcon();
    }
    /* 「刚变为可用」→ 飞一次。签名 = phase；相同签名不重飞，避免每帧重播。 */
    var sig = seFuncUpdatePhase();
    if (!seUpdWasAvailable || seUpdFlownSig !== sig) {
      seUpdFlownSig = sig;
      if (seUpdBadgeEl) {
        /* 重播入场：移除再挂属性，强制 animation 重启。 */
        seUpdBadgeEl.removeAttribute("data-se-upd-enter");
        /* 读取 offsetWidth 强制 reflow，让 animation 能重新触发。 */
        void seUpdBadgeEl.offsetWidth;
        seUpdBadgeEl.setAttribute("data-se-upd-enter", "");
      }
    }
    seUpdWasAvailable = true;
    /* 定位：贴触发钮右上角外沿（先比后写）。触发钮 rect 每趟重读，
     * 窗口 resize / 形态切换 / 侧栏滚动都跟随。 */
    seUpdBindResize();
    seUpdPlaceBadge();
    /* 吸收与重锚：守恒 = 有升级 ⇔ rail 态吸收，与浮层开合无关。
     * （早先锚在「浮层条目在 DOM」是错的：wrap 收起即 false，浮层一收吸收类
     * 就被摘、宿主钮弹回 rail-top，腾出的格子丢回；且点升级项→收层→宿主 pop
     * 开的同屏会出现宿主钮+弹层＝一式两份。）
     * 死局担忧不成立：浮层入口是触发钮（rail 态 aria-label「新建」），不是
     * 宿主升级钮，吸收与否不影响浮层开合。wide 态由函数内 inRailTop 守卫排除。 */
    seUpdAbsorbRailHostBtn(true);
    seUpdReanchorPop();
  } catch (e) {}
}

function seUpdDispose() {
  /* 摘吸收类：本世代加过的全部清掉（含兜底扫全文档）。 */
  try { seUpdAbsorbRailHostBtn(false); } catch (eAbs) {}
  try { seUpdUnbindResize(); } catch (eRz) {}
  try {
    if (seUpdBadgeEl && seUpdBadgeEl.parentNode) seUpdBadgeEl.parentNode.removeChild(seUpdBadgeEl);
  } catch (e0) {}
  seUpdBadgeEl = null;
  try {
    if (seUpdLayer && seUpdLayer.parentNode) seUpdLayer.parentNode.removeChild(seUpdLayer);
  } catch (e1) {}
  seUpdLayer = null;
  seUpdFlownSig = "";
  seUpdWasAvailable = false;
  seUpdAbsorbedBtn = null;
  /* 兜底：本世代残株。 */
  try {
    var left = document.querySelectorAll("body > [" + SE_UPD_LAYER_ATTR + "]");
    for (var i = 0; i < left.length; i++) {
      if (left[i].__seUpdFibre === FIBRE && left[i].parentNode) {
        left[i].parentNode.removeChild(left[i]);
      }
    }
  } catch (e2) {}
}
