// @segment: scroll-jump
/* ---- 侧栏 .bt-list 快捷滚动钮（滚到顶 / 滚到底）· v3 定案 ---------------
 * 唯一权威规格：.trellis/spec/sidebar-enhance/scroll-jump-plan-v3.md（k3 定案）。
 *
 * 【用户决策死线（11-28 最终）】
 *   - 「se-scroll-jump 不是响应式独有」：常驻 feature，584 与 1280 都出钮。
 *   - 「高频操作按钮禁止藏在需要二次点击才展开的容器内，必须常驻可见」
 *   - 「斜边三角形态保留，不是等价 .bt-round 圆钮」
 *   - 「与 bt-leftcol-foot 有维和的空间，y 坐标高度要叠一半」
 *   - 「foot 36px 紧凑规则不许回退」
 *
 * 【形态门禁，不是视口门禁（§2.4 / S1）】本段不做任何断点/媒体查询/窗口宽
 * 判断（S1 门禁要求这三类 token 在源码里零出现）。形态只由 foot 是否竖排
 * （flexDirection==="column" 或带 bt-leftcol-foot-rail 类）决定：
 *   rail（竖排 foot）→ 条 = list 满宽 88×44，top = list.bottom，叠半进 foot。
 *   wide（横排 foot）→ 条 = foot 行内右侧空带（barW = foot.right − lastBtn.right），
 *                      top = foot.top，作为 foot 的绝对定位子层，list 零损失。
 * 两形态都必须出条（v2 的「1280 零节点」是自造条款，已删除）。
 *
 * 【叠半账本（§3.1，rail）】三条一起改才成立：
 *   foot.padding-top = 24（CSS 按 form 属性给）
 *   list.margin-block-end = 22 − side.gap = 16（CSS 按 form 属性给）
 *   条 top = list.bottom（JS 写）
 * → bar.bottom − foot.top = 22（叠一半）；bar.bottom − 首钮顶 = −2（2px 净空）。
 *
 * 【不插入 React 托管子树（§7）】严禁向 .bt-list / .bt-side / foot 子树
 * appendChild。条是 body 级 div[data-se-scroll-jump-layer]，position:fixed；
 * 只给已有元素加属性（scope / host / form）。
 *
 * 【命中盒与三角（§3.1 / §3.2）】两枚命中盒各占条宽一半、高 44（rail 44×44，
 * wide 87×44，均 ≥44 下限）；视觉三角 28×28 描边（1.5px currentColor，
 * focus 2.5）贴条上半 top:0，跨过 foot 顶线 6px。图标 Boxicons v2 官方 path
 * 逐字沿用。**左钮用 bottom path（↓滚到底）、右钮用 top path（↑滚到顶）**。
 *
 * 【四态（§4）】不可滚→都隐；在顶→隐上显下；中间→都显；到底→显上隐下。
 * ε=1px。隐藏用 display:none：同时脱离渲染、指针、Tab 顺序。
 *
 * 【刷新（§4 / §7）】list passive scroll、list ResizeObserver、core pass、
 * window resize。list 内部滚动只重判显隐不重定位；RO/resize/pass 才重定位。
 *
 * 【dispose（§7）】摘 scope/host/form 属性、移除 layer、解绑 scroll/RO/resize、
 * 清模块态。FIBRE 世代标记。
 */
var SE_SCROLLJUMP_ATTR = "data-se-scroll-jump";
var SE_SCROLLJUMP_HOST_ATTR = "data-se-scroll-jump-host";
var SE_SCROLLJUMP_LAYER_ATTR = "data-se-scroll-jump-layer";
var SE_SCROLLJUMP_SCOPE_ATTR = "data-se-sj-scope";
/* 条高：44 = 命中盒下限（规格 :220 / N2 / N3 / W4），rail 与 wide 同值。
 * 11-28 晚曾按形态缩成 rail 28，被 Chief 判为越权并回滚——条高不是本轮杠杆。 */
var SE_SJ_BAR_HEIGHT = 44;
/* 叠半量：wide 条高的一半（22）。rail 的叠半见 SE_SJ_FOOT_PAD 注释。 */
var SE_SJ_OVERLAP = 22;
/* rail foot 顶部内边距：24 = 三角 28 − 叠半 14 + 三角到首钮 8 + 2px 抗抖净空。 */
var SE_SJ_FOOT_PAD = 24;
/* rail foot 钮间距：回滚为宿主原值 8（11-28 曾收 0 换 16px，越权，已回滚）。
 * 保留常量只为让 85-css 显式写回宿主值，避免继承漂移。 */
var SE_SJ_FOOT_GAP = 8;
/* rail list 底部让位（唯一在册的 y 杠杆）。
 * 11-28 定 1：每减 1px → list 高 +1、条顶与三角同步下移 1px；命中盒高由
 * SE_SJ_RAIL_HIT_HEIGHT 派生（三角 28 + 让位），顶边贴 layer 顶。
 * 1 = 用户指定的 top:15px（44 − (28 + 1) = 15）。
 * 11-29 用户令：layer top 再下移 10px、bt-list 再高 10px → 让位 1−10=−9
 * （584 实测 layer.top 721→731）。不变量仍闭合：foot.top = list.bottom +
 * 让位 + side.gap 6 保持不动、btnTop 不动、盒底 = btnTop − 2 成立。 */
var SE_SJ_LIST_RESERVE = -9;
/* rail 顶部按钮组（宿主 .bt-rail-top）：11-28 曾收 gap 8→4 / padding 8→0 换 20px，
 * 越权，已整条回滚并删除对应 CSS 规则；此处不留常量。 */
/* 形态标记属性（挂在 .bt-side 上，供 85-css 分形态写规则）。 */
var SE_SCROLLJUMP_FORM_ATTR = "data-se-sj-form";
/* 视觉三角 28×28 贴各自命中盒外上角（§3.1）。 */
var SE_SJ_TRIANGLE_SIZE = 28;
/* rail 命中盒高 = 三角高 + 让位。命中盒顶边贴 layer 顶（= list 底），
 * 故底边恒落在 btnTop − 2（不变量，见 §2.2），钮一格不会被盖；
 * 让位越小 → 盒越矮 → 三角越贴近首钮、list 越高。让位 1 时盒高 29、
 * 三角顶比改前低 15px，等价于用户指定的 top:15px。
 * wide 不受影响，仍用 SE_SJ_BAR_HEIGHT(44)。 */
var SE_SJ_RAIL_HIT_HEIGHT = SE_SJ_TRIANGLE_SIZE + SE_SJ_LIST_RESERVE;
var SE_SCROLLJUMP_TOP_D =
  "M6 4h12v2H6zm.707 11.707L11 11.414V20h2v-8.586l4.293 4.293l1.414-1.414L12 7.586l-6.707 6.707z";
var SE_SCROLLJUMP_BOTTOM_D =
  "M6 18h12v2H6zm5-14v8.586L6.707 8.293L5.293 9.707L12 16.414l6.707-6.707l-1.414-1.414L13 12.586V4z";
var seSjTopBtn = null;
var seSjBottomBtn = null;
var seSjLayer = null;
var seSjHost = null;       /* foot（保留 36px 紧凑规则作用域） */
var seSjScope = null;      /* .bt-side.bt-rail（list margin-block-end 让位作用域） */
var seSjList = null;
var seSjResizeBound = false;
var seSjForm = null;       /* "rail" | "wide"（形态，不是视口） */
var seSjWideNarrowWarned = false;
var seSjMissCount = 0;     /* 宿主结构缺失轮数（S6：禁止静默守卫） */
var seSjMissWarned = false;
var seSjMissReason = "";
var seSjResizeObserver = null;
var seSjObservedList = null;
/* 缓存上次定位（先比后写，§7）。 */
var seSjLastLeft = null;
var seSjLastTop = null;
var seSjLastWidth = null;
var seSjLastBarH = null;
/* 边缘容差 1px：宿主滚动可能带小数（平滑滚动中途），<=1 视为在顶。 */
var SE_SJ_EDGE_EPS = 1;

function seScrollJumpIcon(which) {
  /* v2.1 修复：三角轮廓从「CSS border + clip-path」改为 SVG stroke path。
   * 根因：clip-path 只裁已有 border 像素，不会沿斜边生成新描边，导致 ⌐/¬
   * 形态（顶边+竖边，斜边零像素）。改用一条带 stroke 的 path 画三角轮廓。
   *
   * 2026-11-29 用户令：斜边不渲染，只留两条直角边（顶边 + 竖边），
   * 线宽 1.5 → 2.5、颜色 currentColor → var(--bt-accent, currentColor)。
   * 因此 path 不再闭合（去掉 Z），斜边像素归零；两条边仍是同一 stroke。
   *
   * viewBox 0 0 28 28、svg 28×28；2.5 stroke 半宽 1.25，path 内缩 1.25
   * 让描边正好贴住盒边界、不被裁半。内缩而非 overflow:visible，是为了让
   * svg 盒尺寸 = 视觉尺寸 28，N6 的「三角 bbox 28×28 ±1」直接对得上 svg 盒。
   */
  var SVG = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "28");
  svg.setAttribute("height", "28");
  svg.setAttribute("viewBox", "0 0 28 28");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  /* 外层轮廓 path：两条直角边，不画斜边（2026-11-29 用户令）。
   * bottom（左钮，直角左上）：M26.75 1.25 H1.25 V26.75
   *   顶边从右到左，再沿左边向下；斜边不画（无 Z、无第三段）。
   * top（右钮，直角右上）：M1.25 1.25 H26.75 V26.75
   *   顶边从左到右，再沿右边向下；斜边不画（无 Z、无第三段）。
   * 内缩 1.25 = 2.5 stroke 半宽，描边不越出 28 盒。 */
  var outline = document.createElementNS(SVG, "path");
  outline.setAttribute("d", which === "top"
    ? "M1.25 1.25 H26.75 V26.75"
    : "M26.75 1.25 H1.25 V26.75");
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke", "var(--bt-accent, currentColor)");
  outline.setAttribute("stroke-width", "2.5");
  outline.setAttribute("stroke-linejoin", "miter");
  outline.setAttribute("data-se-sj-outline", "");
  svg.appendChild(outline);
  /* 箭头 path 沿用 Boxicons v2 官方（24 坐标系）。svg viewBox 已是 28，需要把
   * 24 的箭头映射到 28 里的合适位置：用 <g transform="translate(...) scale(...)">
   * 把箭头缩到 14×14 并摆到三角质心附近（距直角边约 1/3，§3.1）。
   * 缩放 14/24 ≈ 0.5833；左钮（bottom）箭头放左上三角质心 ≈ (9.3, 9.3)，
   * translate(2.3, 2.3)；右钮（top）质心 ≈ (18.7, 9.3)，translate(11.7, 2.3)。 */
  var g = document.createElementNS(SVG, "g");
  g.setAttribute("transform", which === "top"
    ? "translate(11.7 2.3) scale(0.5833)"
    : "translate(2.3 2.3) scale(0.5833)");
  var p = document.createElementNS(SVG, "path");
  /* §3.2：左钮 = ↓ 滚到底 = bottom path；右钮 = ↑ 滚到顶 = top path。
   * 「which」语义是「点击后的滚动方向」，与 path 同名——别弄反。 */
  p.setAttribute("d", which === "top" ? SE_SCROLLJUMP_TOP_D : SE_SCROLLJUMP_BOTTOM_D);
  p.setAttribute("fill", "currentColor");
  p.setAttribute("stroke", "none");
  g.appendChild(p);
  svg.appendChild(g);
  return svg;
}

function seScrollJumpMakeBtn(which) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-scroll-jump";
  var label = which === "top" ? "滚动到顶部" : "滚动到底部";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("title", label);
  btn.setAttribute(SE_SCROLLJUMP_ATTR, which);
  btn.__seSjFibre = FIBRE;
  btn.appendChild(seScrollJumpIcon(which));
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  });
  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seScrollJumpGo(which);
  });
  return btn;
}

function seScrollJumpList() {
  /* 作用对象唯一：`.bt-side > .bt-list`（两形态同一处，不限 .bt-rail）。 */
  var side = document.querySelector(".bt-leftcol > .bt-side") ||
    document.querySelector(".bt-side");
  if (!side) return null;
  for (var i = 0; i < side.children.length; i++) {
    var c = side.children[i];
    if (c.classList && c.classList.contains("bt-list")) return c;
  }
  return null;
}

function seScrollJumpGo(which) {
  try {
    var list = seSjList && seSjList.isConnected ? seSjList : seScrollJumpList();
    if (!list) return;
    var top = which === "top" ? 0 : Math.max(0, list.scrollHeight - list.clientHeight);
    if (typeof list.scrollTo === "function") list.scrollTo({ top: top, behavior: "auto" });
    else list.scrollTop = top;
    seScrollJumpRefresh();
  } catch (e) {}
}

/* 显隐判定唯一写入口。hidden 属性同时管渲染、指针与 Tab 顺序（§4）。
 * 条是 body 级 fixed 层，本段拥有其全部生命周期；不存在「wrap 游离中间态」
 * 问题（v1 在 popup 里踩过的 isConnected 清理坑与本段无关）。 */
function seScrollJumpRefresh() {
  try {
    var list = seSjList;
    if (!list || !list.isConnected) return;
    var overflow = list.scrollHeight > list.clientHeight + SE_SJ_EDGE_EPS;
    var atTop = list.scrollTop <= SE_SJ_EDGE_EPS;
    var atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - SE_SJ_EDGE_EPS;
    if (seSjTopBtn) seSjTopBtn.hidden = !overflow || atTop;
    if (seSjBottomBtn) seSjBottomBtn.hidden = !overflow || atBottom;
  } catch (e) {}
}

/* 重定位：条 top = list.bottom、left = list.left − 0.5（§2.3 / §3.1）。
 * 先比后写；list 内部滚动不调用这里（盒不动）。 */
/* 形态判定（§2.4）：只看 foot 是否竖排，不看视口。 */
function seScrollJumpFormOf(foot) {
  if (!foot) return null;
  if (foot.classList && foot.classList.contains("bt-leftcol-foot-rail")) return "rail";
  var cs = null;
  try { cs = window.getComputedStyle(foot); } catch (e0) {}
  if (cs && cs.flexDirection === "column") return "rail";
  return "wide";
}

/* 宽屏：foot 行内最后一枚原生钮的右缘（条从这里起，到 foot.right 止）。 */
function seScrollJumpWideLeft(foot) {
  var right = 0;
  try {
    var kids = foot.children;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (!k.getBoundingClientRect) continue;
      if (k.getAttribute && k.getAttribute(SE_SCROLLJUMP_ATTR)) continue;
      var kr = k.getBoundingClientRect();
      if (kr.width <= 0) continue;
      if (kr.right > right) right = kr.right;
    }
  } catch (e1) {}
  return right;
}

/* 条（layer）高：两形态同值 44，恒不变——它只是「三角+让位」的容器。
 * 11-28 曾把 rail 的 layer 缩到 28，被 Chief 判为越权并回滚。 */
function seScrollJumpBarHeight() {
  return SE_SJ_BAR_HEIGHT;
}

/* 命中盒高：rail = 三角 28 + 让位（让位 1 → 29），wide = 44。
 * 命中盒顶边恒贴 layer 顶（top:0）——layer 顶 = list 底，所以让位每减 1px，
 * list 底与三角同步下移 1px（让位 1 时三角比原位置低 15px = 用户要的 top:15），
 * 盒底则停在 list 底 + 29 = btnTop − 2，钮一格不被盖。 */
function seScrollJumpHitHeight() {
  return seSjForm === "rail" ? SE_SJ_RAIL_HIT_HEIGHT : SE_SJ_BAR_HEIGHT;
}

function seScrollJumpApplyBarHeight() {
  if (!seSjLayer) return;
  var h = seScrollJumpBarHeight();
  var hitH = seScrollJumpHitHeight();
  if (seSjLastBarH === h + ":" + hitH) return;
  seSjLayer.style.height = h + "px";
  /* 命中盒：顶边不动（贴 layer 顶），只按形态改高度，底边随之落位。 */
  if (seSjBottomBtn) seSjBottomBtn.style.height = hitH + "px";
  if (seSjTopBtn) seSjTopBtn.style.height = hitH + "px";
  seSjLastBarH = h + ":" + hitH;
}

/* 重定位（§2.2 / §2.3）。两形态分两路，先比后写；list 内部滚动不调用。 */
function seScrollJumpReposition() {
  try {
    if (!seSjLayer) return;
    var list = seSjList;
    if (!list || !list.isConnected) return;
    seScrollJumpApplyBarHeight();
    var lr = list.getBoundingClientRect();
    var left, top, width;
    if (seSjForm === "wide") {
      var foot = seSjHost;
      var fr = foot && foot.isConnected ? foot.getBoundingClientRect() : null;
      if (!fr) return;
      var startX = seScrollJumpWideLeft(foot);
      left = Math.round(startX);
      width = Math.round(fr.right - startX);
      top = Math.round(fr.top);
    } else {
      /* rail：条 = list 满宽（88），左对齐 list 左缘，top = list 底边。 */
      width = Math.max(88, Math.round(lr.width));
      left = Math.round(lr.left - (width - lr.width) / 2);
      top = Math.round(lr.bottom);
    }
    if (seSjLastLeft !== left) {
      seSjLayer.style.left = left + "px";
      seSjLastLeft = left;
    }
    if (seSjLastTop !== top) {
      seSjLayer.style.top = top + "px";
      seSjLastTop = top;
    }
    if (seSjLastWidth !== width) {
      seSjLayer.style.width = width + "px";
      seSjLastWidth = width;
    }
  } catch (e) {}
}

function seScrollJumpOnScroll() { seScrollJumpRefresh(); }
function seScrollJumpOnResize() {
  seScrollJumpReposition();
  seScrollJumpRefresh();
}

function seScrollJumpBindList(list) {
  if (list === seSjList) return;
  if (seSjList && seSjList.removeEventListener) {
    try { seSjList.removeEventListener("scroll", seScrollJumpOnScroll); } catch (e0) {}
  }
  if (seSjResizeObserver) {
    try { seSjResizeObserver.disconnect(); } catch (eRO) {}
    seSjResizeObserver = null;
  }
  seSjObservedList = null;
  seSjList = list || null;
  if (seSjList && seSjList.addEventListener) {
    seSjList.addEventListener("scroll", seScrollJumpOnScroll, { passive: true });
    /* list 尺寸变化（宿主侧栏展开/收起、视口高度变化）→ 重定位 + 重判显隐。 */
    if (typeof ResizeObserver === "function") {
      seSjResizeObserver = new ResizeObserver(function () {
        try {
          seScrollJumpReposition();
          seScrollJumpRefresh();
        } catch (eROCb) {}
      });
      try { seSjResizeObserver.observe(seSjList); seSjObservedList = seSjList; }
      catch (eROObs) { seSjResizeObserver = null; }
    }
  }
}

function seScrollJumpDispose() {
  seScrollJumpBindList(null);
  if (seSjResizeBound) {
    try { window.removeEventListener("resize", seScrollJumpOnResize); } catch (e) {}
    seSjResizeBound = false;
  }
  /* 摘 layer（含两钮）；清引用。 */
  if (seSjLayer && seSjLayer.parentNode) seSjLayer.parentNode.removeChild(seSjLayer);
  seSjLayer = null;
  seSjTopBtn = null;
  seSjBottomBtn = null;
  /* 摘 foot host 标记（36px 紧凑规则作用域；只在本世代挂上的 foot 上移除）。 */
  if (seSjHost && seSjHost.removeAttribute) {
    try { seSjHost.removeAttribute(SE_SCROLLJUMP_HOST_ATTR); } catch (eH) {}
    try { seSjHost.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (eHF) {}
  }
  seSjHost = null;
  /* 摘 side scope 属性（list margin-block-end 让位；list 回 479）。 */
  if (seSjScope && seSjScope.removeAttribute) {
    try { seSjScope.removeAttribute(SE_SCROLLJUMP_SCOPE_ATTR); } catch (eS) {}
    try { seSjScope.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (eF) {}
  }
  seSjScope = null;
  seSjForm = null;
  seSjLastLeft = null;
  seSjLastTop = null;
  seSjLastWidth = null;
  seSjLastBarH = null;
  /* 兜底：本世代节点若被宿主搬到别处，按属性+世代标记再扫一遍。 */
  try {
    var leftovers = document.querySelectorAll("[" + SE_SCROLLJUMP_LAYER_ATTR + "]");
    for (var k = 0; k < leftovers.length; k++) {
      if (leftovers[k].__seSjFibre === FIBRE && leftovers[k].parentNode) {
        leftovers[k].parentNode.removeChild(leftovers[k]);
      }
    }
  } catch (e2) {}
}

/* 每趟 pass 收尾调用：两形态都常驻（§2.1）。只在宿主结构真的缺失时才全拆，
 * 并且留可查痕迹（团队红线：禁止静默守卫）。 */
function syncScrollJump() {
  try {
    var side = document.querySelector(".bt-leftcol > .bt-side") ||
      document.querySelector(".bt-side");
    var foot = document.querySelector(".bt-leftcol-foot");
    var list = seScrollJumpList();
    if (!side || !foot || !list) {
      /* 宿主结构缺失（首屏前几帧 / 侧栏被卸载 / 切形态中间态）。
       * 团队红线：禁止静默守卫 —— 计数与 warn 必须在任何早退之前，
       * 不得因「已有 layer」而跳过（那会让 miss 计数漏掉整段缺失）。
       * 同时必须 dispose：宿主结构没了还留着 layer，就是一枚几何过期的
       * 悬空按钮（可见、可 Tab 到、位置漂到视口外）。负控实测：
       * 不 dispose 时 layer 仍 isConnected/opacity=1/top 漂到 3851。 */
      seSjMissCount++;
      seSjMissReason = "side=" + (!!side) + " foot=" + (!!foot) + " list=" + (!!list);
      /* S6 可读计数：3097 侧能直接读 window.__SE_SJ_MISS__ 判「首屏前几帧」还是
       * 「持续缺失不出条」。只在真缺失时写，不是无条件往 window 上挂状态。 */
      try {
        window.__SE_SJ_MISS__ = seSjMissCount;
        window.__SE_SJ_MISS_REASON__ = seSjMissReason;
      } catch (eW0) {}
      if (!seSjMissWarned) {
        seSjMissWarned = true;
        try {
          console.warn("[se-scroll-jump] 宿主结构缺失，本轮不建条 " +
            seSjMissReason + " missCount=" + seSjMissCount);
        } catch (eW) {}
      }
      seScrollJumpDispose();
      return;
    }

    var form = seScrollJumpFormOf(foot) || "wide";
    seSjForm = form;

    /* host 标记：让 85-css 的 36px 紧凑规则只作用于这个 foot。 */
    if (seSjHost !== foot) {
      if (seSjHost && seSjHost.removeAttribute) {
        try { seSjHost.removeAttribute(SE_SCROLLJUMP_HOST_ATTR); } catch (ePH) {}
      }
      seSjHost = foot;
    }
    if (!foot.hasAttribute(SE_SCROLLJUMP_HOST_ATTR)) {
      foot.setAttribute(SE_SCROLLJUMP_HOST_ATTR, "");
      foot.__seSjHostFibre = FIBRE;
    }

    /* scope + form 属性：让 CSS 的叠半 / 行内两套规则只作用于这个 side。
     * 只给已有元素加属性，不往里插新子节点（§7）。 */
    if (seSjScope !== side) {
      if (seSjScope && seSjScope.removeAttribute) {
        try { seSjScope.removeAttribute(SE_SCROLLJUMP_SCOPE_ATTR); } catch (ePS) {}
        try { seSjScope.removeAttribute(SE_SCROLLJUMP_FORM_ATTR); } catch (ePF) {}
      }
      seSjScope = side;
    }
    if (!side.hasAttribute(SE_SCROLLJUMP_SCOPE_ATTR)) {
      side.setAttribute(SE_SCROLLJUMP_SCOPE_ATTR, "");
      side.__seSjScopeFibre = FIBRE;
    }
    if (foot.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      foot.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
    }
    if (side.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      side.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
      /* 形态切换：条宽/位置/条高要重算，清缓存强制重写。 */
      seSjLastLeft = null;
      seSjLastTop = null;
      seSjLastWidth = null;
      seSjLastBarH = null;
    }

    /* 收编跨 HMR 世代残株：body 下带标记的旧 layer 若不属于本世代，直接摘。 */
    var stale = document.querySelectorAll("body > [" + SE_SCROLLJUMP_LAYER_ATTR + "]");
    for (var s = 0; s < stale.length; s++) {
      if (stale[s].__seSjFibre !== FIBRE) {
        if (stale[s].parentNode) stale[s].parentNode.removeChild(stale[s]);
      }
    }

    /* 建 layer + 两钮（幂等：只在缺失时建；已存在不动）。 */
    if (!seSjLayer || !seSjLayer.isConnected) {
      seSjLayer = document.createElement("div");
      seSjLayer.setAttribute(SE_SCROLLJUMP_LAYER_ATTR, "");
      seSjLayer.__seSjFibre = FIBRE;
      seSjLastLeft = null;
      seSjLastTop = null;
      seSjLastWidth = null;
      seSjLastBarH = null;
      seSjTopBtn = seScrollJumpMakeBtn("top");
      seSjBottomBtn = seScrollJumpMakeBtn("bottom");
      /* §3.2：左钮 = ↓ 滚到底 = bottom；右钮 = ↑ 滚到顶 = top。
       * DOM 顺序：bottom 在前（左）、top 在后（右），CSS 用 left/right 锚定。 */
      seSjLayer.appendChild(seSjBottomBtn);
      seSjLayer.appendChild(seSjTopBtn);
      document.body.appendChild(seSjLayer);
    }

    seScrollJumpBindList(list);
    if (!seSjResizeBound) {
      window.addEventListener("resize", seScrollJumpOnResize);
      seSjResizeBound = true;
    }

    /* 宽屏空带守卫：命中盒下限 44×44 要求条宽 ≥ 88；不足时留可查痕迹，
     * 不静默缩小、也不静默不出条（团队红线）。 */
    if (form === "wide") {
      var fr = foot.getBoundingClientRect();
      var startX = seScrollJumpWideLeft(foot);
      var barW = fr.right - startX;
      if (barW < 88 && !seSjWideNarrowWarned) {
        seSjWideNarrowWarned = true;
        try {
          console.warn("[sidebar-enhance] scroll-jump: 宽屏 foot 空带仅 " +
            Math.round(barW) + "px（<88），命中盒将被压缩到 " +
            Math.round(barW / 2) + "px 宽");
        } catch (eWN) {}
      }
    }

    seScrollJumpReposition();
    seScrollJumpRefresh();
  } catch (e) {}
}
