// @segment: scroll-jump
// >>> SCROLL-JUMP
/* ---- 侧栏 .bt-list 快捷导航钮（四角）· v4 --------------------------------
 * 几何基线：.trellis/spec/sidebar-enhance/scroll-jump-plan-v3.md（条位置、
 * 叠半、形态门禁继续有效）。v4 只把「两枚横排」扩成「四角四枚」。
 *
 * 【用户令（2026-11-30，逐字）】
 *   「se-scroll-jump 要做调整了，左上是 scroll-bt-list-top , 左下是
 *     scroll-bt-list-bottom, 右上是 scroll-previous-group, 右下是
 *     scroll-next-group 。当然 等边三角去除斜边」
 *
 * 【四角与命名】条内 2×2，位置与语义（用户 11-30 指定）：
 *   左上 scroll-bt-list-top     → bt-list 滚到顶
 *   左下 scroll-bt-list-bottom  → bt-list 滚到底
 *   右上 scroll-previous-group  → 跳上一个分组头
 *   右下 scroll-next-group      → 跳下一个分组头
 * aria-label 逐字用四个英文名（用户原话「aria-label/可见名就用这四个名」），
 * title 用中文可读名（W32 口径：滚动到 bt-list 顶部 / 滚动到 bt-list 底部 /
 * 跳到上一组 / 跳到下一组）；英文名同时落 data-se-sj-name，供量测逐字对账。
 *
 * 【形态门禁，不是视口门禁（v3 §2.4 / S1）】本段不做任何断点/媒体查询/窗口宽
 * 判断（S1 门禁要求这三类 token 在源码里零出现）。形态只由 foot 是否竖排
 * （flexDirection==="column" 或带 bt-leftcol-foot-rail 类）决定：
 *   rail（竖排 foot）→ 层矩形 = foot 矩形横向扩成 88 宽整条带
 *                      （left = foot 中心 − 44、width = 88、top = foot.top、
 *                       height = foot.height），四角贴该带四角。
 *   wide（横排 foot）→ 层 = foot 行内右侧空带（left = 末钮右缘 + 2、
 *                      width = foot.right − left、top = foot.top、height = 44）。
 * 两形态的层都是 body 级 fixed，几何对齐目标矩形，不是 foot 的子节点。
 * 两形态都必须出层。
 *
 * 【锚点（v5 §2.2，2026-11-30 用户贴图纠偏后定案）】用户 21:02 贴图指出四角
 * 锚的是「控制钮列」（chevron / gear / plug 竖排三圆钮）那个方框的四个角，
 * 不是 bt-list 下方的 44px 横条。旧横条 top = list.bottom 实测 t=731..775
 * 正压住首钮 t=752..788 的上半 23px——这是「不是你搞的这个」的直接后果。
 * 现层 = foot 矩形，四角落在宿主钮之外的空带与外侧净空里。
 *
 * 【list 让位（v5 §2.4 + 实测校准）】原 SE_SJ_LIST_RESERVE（= −9）删除：层已整体
 * 落在 foot 矩形内，与 list 无竖向交叠。仅保留 −6px 吃掉 .bt-side 的 6px 行 gap
 * ⇒ 不变量 list.bottom === foot.top、listH = 577±1（真机 584）。
 * foot.padding-top 24（SE_SJ_FOOT_PAD）保留——它是上排两格的落位空带，
 * 不是让位杠杆；用户红线「rail 态优先给 bt-list 腾可视高度」照旧成立。
 *
 * 【不插入 React 托管子树（v3 §7）】严禁向 .bt-list / .bt-side / foot 子树
 * appendChild。层是 body 级 div[data-se-scroll-jump-layer]，position:fixed；
 * 只给已有元素加属性（scope / host / form）与 body 级 data-se-sj-rail。
 *
 * 【命中盒（v5 §2.2 / §3.2）】层内 2×2，每格 22 高：
 *   rail 上排 36×22 落 l=0 / l=52（中间竖槽 x 36..52 恒空，槽心 44 ≈ 钮心 43.5），
 *        下排 24×22 落 l=0 / l=64（中间 x 24..64 恒空）。
 *        上排落在 foot 的 padding-top 24 空带里，与首钮零重叠；下排缩到圆钮
 *        外侧净空（plug 圆 (43.5,858) r=18，y=854 处横向 25.95..61.05 →
 *        左格净空 1.95px、右格 2.95px），与三枚宿主钮的圆形可点区零重叠。
 *   wide 四枚一律 50%（(barW/2)×22）：空带内无任何宿主钮，互不相交。
 * **22 高低于 v3 用户已批的 29 下限**（29 是两枚横排时代的数），这是 2×2
 * 的几何必然；Chief 2026-11-30 已拍「接受 22px 命中高」，不得再以「低于 29」
 * 打回，也不得用加高 foot 的办法换 29（那会拿走 bt-list 的高度）。
 *
 * 【角标（等边三角去除斜边）】只画构成该角的两条边，同一 stroke、2.5px、
 * var(--bt-accent, currentColor)，focus-visible 再加粗到 3.5：
 *   左上 = 顶边 + 左边；右上 = 顶边 + 右边；
 *   左下 = 左边 + 底边；右下 = 右边 + 底边。
 *
 * 【四态】不可滚→四枚全隐；在顶→隐左上；到底→隐左下；无上一组头→隐右上；
 * 无下一组头→隐右下。ε=1px。隐藏用 display:none：同时脱离渲染、指针、Tab 顺序。
 * 「上/下一组头」= 严格在当前滚动位置之上/之下最近的分组头；人在组中间时
 * 第一次按回到本组头、再按才到上一组（逐头推进，不跳空）。
 *
 * 【贴边不循环】末组按「下一组」绕回首组是一次大跨度、且与「下一组」语义相反
 * 的跳转，用户不会预期；两端本就由「滚到顶 / 滚到底」覆盖。故首/末组时隐藏对应
 * 钮，不绕回。
 *
 * 【刷新（v3 §4 / §7）】list passive scroll、list ResizeObserver、core pass、
 * window resize。list 内部滚动只重判显隐不重定位；RO/resize/pass 才重定位。
 *
 * 【dispose（v3 §7）】摘 scope/host/form 属性、移除 layer、解绑 scroll/RO/resize、
 * 清模块态。FIBRE 世代标记。
 */
var SE_SCROLLJUMP_ATTR = "data-se-scroll-jump";
var SE_SCROLLJUMP_HOST_ATTR = "data-se-scroll-jump-host";
var SE_SCROLLJUMP_LAYER_ATTR = "data-se-scroll-jump-layer";
var SE_SCROLLJUMP_SCOPE_ATTR = "data-se-sj-scope";
/* 条高 44：v5 之后 rail 层高改为 foot.height（148，四角是 36×22 / 24×22 两排），
 * 44 只剩两处用途——wide 层的行内条高，以及 85 段首帧（foot 还没量到时）的兜底高。
 * 11-28 晚曾按形态缩成 rail 28，被 Chief 判为越权并回滚。 */
var SE_SJ_BAR_HEIGHT = 44;
/* rail 层宽：foot 36 + 两侧各 26 净空 = 88（26 = (88 − 36) / 2，由钮中心
 * x = 43.5 反推；v5 §2.2）。四格中竖槽心 x = 44 落在钮中心列上，
 * 三枚宿主钮的中心永不被覆盖。 */
var SE_SJ_RAIL_W = 88;
/* rail foot 顶部内边距：24 = 角标 28 − 叠半 14 + 角标到首钮 8 + 2px 抗抖净空。 */
var SE_SJ_FOOT_PAD = 24;
/* rail list 底边吃掉的 .bt-side 行 gap（见上：6px 白拿的高度）。 */
var SE_SJ_LIST_MBE = -6;
/* rail foot 钮间距：回滚为宿主原值 8（11-28 曾收 0 换 16px，越权，已回滚）。
 * 保留常量只为让 85-css 显式写回宿主值，避免继承漂移。 */
var SE_SJ_FOOT_GAP = 8;
/* rail list 底边：v5 §2.4 的「让位」整条删除（原 SE_SJ_LIST_RESERVE = −9 是给
 * 44px 横条让位，层已整体落在 foot 矩形内，不再需要）。
 * 但 .bt-side 是 flex column 且有 6px 行 gap：实测 mbe=0 时 list.bottom=722、
 * foot.top=728，k3 稿的「list.bottom === foot.top、listH=571」不成立。
 * 故保留一个只吃 gap 的负边距 −6：list.bottom === foot.top（±0.5）、
 * listH = 577 ± 1（v4 是 580，v5 归零版是 571）——用户红线
 * 「rail 态优先给 bt-list 腾可视高度」，能白拿的 6px 不还回去。 */
/* rail 顶部按钮组（宿主 .bt-rail-top）：11-28 曾收 gap 8→4 / padding 8→0 换 20px，
 * 越权，已整条回滚并删除对应 CSS 规则；此处不留常量。 */
/* 形态标记属性（挂在 .bt-side 上，供 85-css 分形态写规则）。 */
var SE_SCROLLJUMP_FORM_ATTR = "data-se-sj-form";
/* rail 形态的 body 级标记（v5 §3.1）：85-css 用 body[data-se-sj-rail] 选择器
 * 给升级 badge 让位，替代原先的 :has(> [data-se-scroll-jump-layer])——:has()
 * 不支持的宿主会整条规则丢弃，badge 又压回右上格，等于把 bug 留成环境依赖。 */
var SE_SJ_RAIL_BODY_ATTR = "data-se-sj-rail";
/* 视觉角标 24×24 贴各自命中格的**外角**（A1 柔化微弧角标）。四枚共用同一尺寸。 */
var SE_SJ_TRIANGLE_SIZE = 24;
var SE_SJ_ACTIVE_ATTR = "data-se-sj-active";
var SE_SJ_ACTIVE_MS = 1500;
var SE_SCROLLJUMP_TOP_D =
  "M6 4h12v2H6zm.707 11.707L11 11.414V20h2v-8.586l4.293 4.293l1.414-1.414L12 7.586l-6.707 6.707z";
var SE_SCROLLJUMP_BOTTOM_D =
  "M6 18h12v2H6zm5-14v8.586L6.707 8.293L5.293 9.707L12 16.414l6.707-6.707l-1.414-1.414L13 12.586V4z";
/* 组间跳用双箭头（chevrons，24 坐标系），与「滚到顶/底」的单箭头区分语义：
 * prev = 双上箭头（上一组在上方），next = 双下箭头（下一组在下方）。 */
var SE_SJ_CHEVRONS_UP_D =
  "M12 3.5L4.5 11h3.4L12 6.9 16.1 11h3.4zM12 12.5L4.5 20h3.4L12 15.9 16.1 20h3.4z";
var SE_SJ_CHEVRONS_DOWN_D =
  "M12 20.5L4.5 13h3.4L12 17.1 16.1 13h3.4zM12 11.5L4.5 4h3.4L12 8.1 16.1 4h3.4z";
/* 四枚角钮的英文名（用户 11-30 指定）→ 落 data-se-sj-name，供量测对账。 */
var SE_SJ_LABELS = {
  top: "scroll-bt-list-top",
  bottom: "scroll-bt-list-bottom",
  prev: "scroll-previous-group",
  next: "scroll-next-group"
};
/* aria-label / title（W32 口径，中文可读名）。
 * 2026-11-30 21:2x 文案更正：实现是「逐头推进」——人在组中间时第一次按
 * 回到本组头，所以 title 不能写「跳到上一组/下一组」（那是跨组语义），
 * 统一改成「上一个分组头 / 下一个分组头」。四个英文名与 data-se-sj-name 不动。 */
var SE_SJ_ARIA = {
  top: "滚动到 bt-list 顶部",
  bottom: "滚动到 bt-list 底部",
  prev: "跳到上一个分组头",
  next: "跳到下一个分组头"
};
var seSjTopBtn = null;
var seSjBottomBtn = null;
var seSjPrevBtn = null;
var seSjNextBtn = null;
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
var seSjScrollTimer = null;
var seSjPointerInside = false;
var seSjPointerRaf = null;
/* 边缘容差 1px：宿主滚动可能带小数（平滑滚动中途），<=1 视为在顶。 */
var SE_SJ_EDGE_EPS = 1;

function seScrollJumpReducedMotion() {
  try {
    return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { return false; }
}

function seScrollJumpSetActive(active) {
  if (!seSjLayer) return;
  if (active) {
    if (!seSjLayer.hasAttribute(SE_SJ_ACTIVE_ATTR)) {
      seSjLayer.setAttribute(SE_SJ_ACTIVE_ATTR, "");
    }
  } else if (seSjLayer.hasAttribute(SE_SJ_ACTIVE_ATTR)) {
    seSjLayer.removeAttribute(SE_SJ_ACTIVE_ATTR);
  }
}

function seScrollJumpActivateScroll() {
  seScrollJumpSetActive(true);
  if (seSjScrollTimer !== null) {
    clearTimeout(seSjScrollTimer);
    seSjScrollTimer = null;
  }
  seSjScrollTimer = setTimeout(function () {
    seSjScrollTimer = null;
    if (!seSjPointerInside) seScrollJumpSetActive(false);
  }, SE_SJ_ACTIVE_MS);
}

function seScrollJumpSetVisible(btn, show) {
  if (!btn) return;
  btn.__seSjWantHidden = !show;
  var currentlyVisible = !btn.hidden;
  if (currentlyVisible === show) return;
  if (btn.__seSjRevealAnim) {
    try { btn.__seSjRevealAnim.cancel(); } catch (e0) {}
    btn.__seSjRevealAnim = null;
  }
  var reduced = seScrollJumpReducedMotion();
  var canAnimate = typeof btn.animate === "function";
  if (show) {
    btn.hidden = false;
    if (canAnimate) {
      try {
        btn.__seSjRevealAnim = btn.animate(
          reduced
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [{ opacity: 0, transform: "scale(0.92)" }, { opacity: 1, transform: "scale(1)" }],
          {
            duration: reduced ? 160 : (typeof SE_SPRING_MS === "number" ? SE_SPRING_MS : 320),
            easing: reduced ? "ease-out" : (typeof SE_SPRING_EASE === "string" ? SE_SPRING_EASE : "cubic-bezier(0.34,1.56,0.64,1)")
          }
        );
      } catch (e1) {}
    }
  } else if (canAnimate && btn.isConnected) {
    try {
      var anim = btn.animate(
        reduced
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.92)" }],
        {
          duration: reduced ? 160 : (typeof SE_SPRING_MS === "number" ? SE_SPRING_MS : 320),
          easing: reduced ? "ease-out" : (typeof SE_SPRING_EASE === "string" ? SE_SPRING_EASE : "cubic-bezier(0.34,1.56,0.64,1)")
        }
      );
      btn.__seSjRevealAnim = anim;
      anim.onfinish = function () {
        if (btn.__seSjRevealAnim === anim) btn.__seSjRevealAnim = null;
        if (btn.__seSjWantHidden) btn.hidden = true;
      };
    } catch (e2) {
      btn.hidden = true;
    }
  } else {
    btn.hidden = true;
  }
}

function seScrollJumpBounce(btn) {
  if (!btn || seScrollJumpReducedMotion() || typeof btn.animate !== "function") return;
  if (btn.__seSjBounceAnim) {
    try { btn.__seSjBounceAnim.cancel(); } catch (e0) {}
    btn.__seSjBounceAnim = null;
  }
  try {
    var down = btn.animate(
      [{ transform: "scale(1)" }, { transform: "scale(0.88)" }],
      { duration: 180, easing: "ease-out" }
    );
    btn.__seSjBounceAnim = down;
    down.onfinish = function () {
      if (btn.__seSjBounceAnim !== down) return;
      try {
        var up = btn.animate(
          [{ transform: "scale(0.88)" }, { transform: "scale(1)" }],
          {
            duration: 200,
            easing: typeof SE_SPRING_EASE === "string" ? SE_SPRING_EASE : "cubic-bezier(0.34,1.56,0.64,1)"
          }
        );
        btn.__seSjBounceAnim = up;
        up.onfinish = function () {
          if (btn.__seSjBounceAnim === up) btn.__seSjBounceAnim = null;
        };
      } catch (e2) {}
    };
  } catch (e1) {}
}

function seScrollJumpIcon(which) {
  /* A1 柔化微弧角标（24×24，7px 四分之一圆弧内弯，1.5px round cap）：
   * 描边颜色与线宽全部交由 85-css 三态控制，SVG 不写死 stroke/stroke-width。 */
  var SVG = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("width", "24");
  svg.setAttribute("height", "24");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var OUTLINE_D = {
    top: "M0.75 23.25 V7.75 A7 7 0 0 1 7.75 0.75 H23.25",
    bottom: "M0.75 0.75 V16.25 A7 7 0 0 0 7.75 23.25 H23.25",
    prev: "M0.75 0.75 H16.25 A7 7 0 0 1 23.25 7.75 V23.25",
    next: "M23.25 0.75 V16.25 A7 7 0 0 1 16.25 23.25 H0.75"
  };
  var outline = document.createElementNS(SVG, "path");
  outline.setAttribute("d", OUTLINE_D[which] || OUTLINE_D.top);
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke-linecap", "round");
  outline.setAttribute("stroke-linejoin", "round");
  outline.setAttribute("data-se-sj-outline", "");
  svg.appendChild(outline);
  /* 10px 方向箭头/双 chevron 摆进各自角标的内侧空档（避开 7px 圆弧与 1.5px 描边）。 */
  var GLYPH_TF = {
    top: "translate(6 6) scale(0.4167)",
    bottom: "translate(6 8) scale(0.4167)",
    prev: "translate(8 6) scale(0.4167)",
    next: "translate(8 8) scale(0.4167)"
  };
  var g = document.createElementNS(SVG, "g");
  g.setAttribute("transform", GLYPH_TF[which] || GLYPH_TF.top);
  g.setAttribute("data-se-sj-glyph", "");
  var p = document.createElementNS(SVG, "path");
  var glyphD;
  if (which === "top") glyphD = SE_SCROLLJUMP_TOP_D;
  else if (which === "bottom") glyphD = SE_SCROLLJUMP_BOTTOM_D;
  else if (which === "prev") glyphD = SE_SJ_CHEVRONS_UP_D;
  else glyphD = SE_SJ_CHEVRONS_DOWN_D;
  p.setAttribute("d", glyphD);
  p.setAttribute("fill", "currentColor");
  p.setAttribute("stroke", "none");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  g.appendChild(p);
  svg.appendChild(g);
  return svg;
}

function seScrollJumpMakeBtn(which) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-scroll-jump";
  /* aria-label = 用户 11-30 指定的四个英文名（逐字，可机器核对）；
   * title = 中文可读名（W32 口径），悬停提示用。 */
  btn.setAttribute("aria-label", SE_SJ_LABELS[which] || which);
  btn.setAttribute("title", SE_SJ_ARIA[which] || which);
  btn.setAttribute(SE_SCROLLJUMP_ATTR, which);
  btn.setAttribute("data-se-sj-name", SE_SJ_LABELS[which] || which);
  btn.__seSjFibre = FIBRE;
  var backdrop = document.createElement("span");
  backdrop.className = "se-sj-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  btn.appendChild(backdrop);
  btn.appendChild(seScrollJumpIcon(which));
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  });
  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seScrollJumpBounce(btn);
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

/* ---- 组间跳：以 bt-list 当前滚动位置为基准找上/下一个分组头 ------------
 * 分组头 = section 边界，按 DOM 形态三选一（与 rankHeadSecId 同口径）：
 *   rail 展开态 .bt-rail-sec-div[data-sec-id]、rail 折叠态 .bt-rail-sec[data-sec-id]、
 *   wide .bt-sec[data-sec-id]；未分组合成头 [data-se-ung-head] / .bt-sec-ungrouped
 *   同样是分组边界，一并算头。
 * 位置用「元素 rect − list rect + scrollTop」换算成内容坐标，不依赖 offsetParent
 * 链（宿主有多层定位容器）。focus 隐藏功能把分组 display:none 后 rect 全 0，
 * 直接跳过——跳转会落到下一个可见分组头。 */
function seScrollJumpHeadTops(list) {
  var tops = [];
  try {
    var lr = list.getBoundingClientRect();
    var st = list.scrollTop;
    var sel = ".bt-rail-sec-div[data-sec-id],.bt-rail-sec[data-sec-id]," +
      ".bt-sec[data-sec-id],[" + SE_UNG_HEAD_ATTR + "],.bt-sec-ungrouped";
    var els = list.querySelectorAll(sel);
    /* 同一 section 会命中两个都带 data-sec-id 的元素（宿主 rail 折叠态
     * .bt-rail-sec[data-sec-id] 包住 .bt-rail-sec-div[data-sec-id]，
     * ds-bot/client.js:49935-49942），同一位置因此被返回两次。按 data-sec-id
     * 去重留最小 top；无 id 的（合成头 / 未分组头）按取整位置去重。 */
    var byKey = {};
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.width <= 0 && r.height <= 0) continue;
      var t = r.top - lr.top + st;
      var sid = els[i].getAttribute ? els[i].getAttribute("data-sec-id") : null;
      var key = sid ? "id:" + sid : "t:" + Math.round(t);
      if (byKey[key] === undefined || t < byKey[key]) byKey[key] = t;
    }
    for (var k in byKey) {
      if (Object.prototype.hasOwnProperty.call(byKey, k)) tops.push(byKey[k]);
    }
    tops.sort(function (a, b) { return a - b; });
  } catch (e) {}
  return tops;
}

/* dir < 0 → 严格在当前滚动位置之上最近的头；dir > 0 → 之下最近的头。
 * 找不到返回 null（贴边）。ε 与顶/底判定同源。 */
function seScrollJumpPickHead(tops, cur, dir) {
  var best = null;
  for (var i = 0; i < tops.length; i++) {
    var t = tops[i];
    if (dir < 0) {
      if (t < cur - SE_SJ_EDGE_EPS && (best === null || t > best)) best = t;
    } else if (t > cur + SE_SJ_EDGE_EPS && (best === null || t < best)) {
      best = t;
    }
  }
  return best;
}

function seScrollJumpGo(which) {
  try {
    var list = seSjList && seSjList.isConnected ? seSjList : seScrollJumpList();
    if (!list) return;
    var top;
    if (which === "top") {
      top = 0;
    } else if (which === "bottom") {
      top = Math.max(0, list.scrollHeight - list.clientHeight);
    } else {
      /* prev / next：按当前滚动位置找最近的分组头（见上方口径注释）。
       * 贴边不循环：末组再按「下一组」绕回首组是一次大跨度、且与「下一组」
       * 语义相反的跳转；两端本就由「滚到顶/底」覆盖。找不到目标时该钮已被
       * refresh 隐藏（hidden 同时脱离指针与 Tab），这里直接返回。 */
      top = seScrollJumpPickHead(
        seScrollJumpHeadTops(list), list.scrollTop, which === "prev" ? -1 : 1);
      if (top === null) return;
      /* 与 refresh 同一条可达性守卫：目标在 max 之外就滚不过去。 */
      if (top > Math.max(0, list.scrollHeight - list.clientHeight) + 0.5) return;
    }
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
    /* 组间跳两枚：不可滚时一并隐藏；否则按「上/下是否还有分组头」显隐。
     * 下一组头若落在最大可滚位置之外（滚不到它），按不可用处理：
     * 否则点下去只会被浏览器夹到 max，成为一枚「点了没反应」的死钮。 */
    var tops = overflow ? seScrollJumpHeadTops(list) : [];
    var maxTop = Math.max(0, list.scrollHeight - list.clientHeight);
    var prevT = seScrollJumpPickHead(tops, list.scrollTop, -1);
    var nextT = seScrollJumpPickHead(tops, list.scrollTop, 1);
    var hasPrev = prevT !== null;
    var hasNext = nextT !== null && nextT <= maxTop + 0.5;
    seScrollJumpSetVisible(seSjTopBtn, overflow && !atTop);
    seScrollJumpSetVisible(seSjBottomBtn, overflow && !atBottom);
    seScrollJumpSetVisible(seSjPrevBtn, overflow && hasPrev);
    seScrollJumpSetVisible(seSjNextBtn, overflow && hasNext);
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

/* 命中盒尺寸与四角落位全在 85-css（v5 §2.2：rail 上排 36×22 落 l=0/52、
 * 下排 24×22 落 l=0/64、t=0/126；wide 四枚 50%/50%）。
 * JS 只写层本身的 left/top/width/height：rail 高度 = foot.height（动态读，
 * 实测 148），wide 高度 = foot.height（44）。v4 的「层高恒 44」随锚点改到
 * foot 矩形一并作废（v5 §2.2 末），seScrollJumpBarHeight() 同轮删除（死代码）。 */
function seScrollJumpReposition() {
  try {
    if (!seSjLayer) return;
    var list = seSjList;
    if (!list || !list.isConnected) return;
    var foot = seSjHost;
    var fr = foot && foot.isConnected ? foot.getBoundingClientRect() : null;
    if (!fr) return;
    var left, top, width, height;
    if (seSjForm === "wide") {
      /* wide（v5 §2.3 = v4 §2.3 原样）：层 = 两枚宿主钮右侧空带。
       * left = 末钮右缘 + 2（2px 间隙是 v5 落实的硬判据），宽 = foot.right − left。 */
      var startX = seScrollJumpWideLeft(foot);
      left = Math.round(startX) + 2;
      width = Math.round(fr.right - left);
      top = Math.round(fr.top);
      height = Math.round(fr.height);
    } else {
      /* rail（v5 §2.2）：层矩形 = foot 矩形，横向扩到 88 宽整条带；
       * 左缘 = foot 中心 − 44（实测 25.5 + 18 − 44 = −0.5 → 0）。
       * 底边贴齐侧栏容器【外层】内底边（用户 12-06 两次亲测反馈：下排两角标
       * 悬空，下方多一截黑隙）。第一版减掉 side 自身 padding-bottom 是算反了
       * —— .bt-side 是 flex 容器，其 rect.bottom 本就含自身 padding，减完
       * 恰好回到 foot.bottom，等于白算。黑隙真正来自外层
       * .bt-leftcol[data-left=rail] 的 padding-bottom:
       * max(24px, env(safe-area-inset-bottom))（在 .bt-side 之下、
       * leftcol 视觉底边之上）。因此直接锚外层 .bt-leftcol（退化为
       * .bt-side），目标底边 = colRect.bottom − borderBottomWidth，**不减
       * paddingBottom** —— 我们要盖掉的正是这段 padding 空隙。有黑隙时
       * bottom = max(fr.bottom, col 内底)，命中盒只增不减，与 plug 圆钮
       * （foot 上半区）距离只会更宽裕；col 底与 foot 齐平时几何与旧版一致。 */
      width = SE_SJ_RAIL_W;
      left = Math.round(fr.left + fr.width / 2 - SE_SJ_RAIL_W / 2) || 0;
      top = Math.round(fr.top);
      var col = foot.closest ?
        (foot.closest(".bt-leftcol") || foot.closest(".bt-side")) : null;
      var cr = col && col.isConnected ? col.getBoundingClientRect() : null;
      var sideBottom = fr.bottom;
      if (cr) {
        var cb = window.getComputedStyle ? window.getComputedStyle(col) : null;
        var borderB = parseFloat(cb && cb.borderBottomWidth) || 0;
        sideBottom = cr.bottom - borderB;
      }
      var bottom = Math.max(Math.round(fr.bottom), Math.round(sideBottom));
      height = Math.max(Math.round(fr.height), bottom - Math.round(fr.top));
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
    if (seSjLastBarH !== height) {
      seSjLayer.style.height = height + "px";
      seSjLastBarH = height;
    }
  } catch (e) {}
}

function seScrollJumpOnScroll() {
  seScrollJumpRefresh();
  seScrollJumpActivateScroll();
}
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
  if (seSjScrollTimer !== null) {
    clearTimeout(seSjScrollTimer);
    seSjScrollTimer = null;
  }
  if (seSjPointerRaf !== null) {
    try {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(seSjPointerRaf);
    } catch (eR) {}
    seSjPointerRaf = null;
  }
  seSjPointerInside = false;
  if (seSjResizeBound) {
    try { window.removeEventListener("resize", seScrollJumpOnResize); } catch (e) {}
    seSjResizeBound = false;
  }
  /* 摘 layer（含四钮）；清引用。 */
  if (seSjLayer && seSjLayer.parentNode) seSjLayer.parentNode.removeChild(seSjLayer);
  seSjLayer = null;
  /* 摘 body 上的 rail 标记，badge 让位规则随之失效（v5 §3.1）。 */
  try { document.body.removeAttribute(SE_SJ_RAIL_BODY_ATTR); } catch (eRB) {}
  seSjTopBtn = null;
  seSjBottomBtn = null;
  seSjPrevBtn = null;
  seSjNextBtn = null;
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

    /* 建 layer + 四钮（幂等：只在缺失时建；已存在不动）。 */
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
      seSjPrevBtn = seScrollJumpMakeBtn("prev");
      seSjNextBtn = seScrollJumpMakeBtn("next");
      /* 四角定位全在 85-css（left/right + top/bottom + 50%/28%），JS 不写
       * 每枚按钮的 inline 几何；DOM 顺序只为可读性，不影响落位。 */
      seSjLayer.appendChild(seSjTopBtn);
      seSjLayer.appendChild(seSjPrevBtn);
      seSjLayer.appendChild(seSjBottomBtn);
      seSjLayer.appendChild(seSjNextBtn);
      seSjLayer.addEventListener("pointerenter", function () {
        seSjPointerInside = true;
        seScrollJumpSetActive(true);
      });
      seSjLayer.addEventListener("pointermove", function () {
        if (seSjPointerRaf !== null) return;
        var sched = typeof requestAnimationFrame === "function"
          ? requestAnimationFrame
          : function (fn) { return setTimeout(fn, 0); };
        seSjPointerRaf = sched(function () {
          seSjPointerRaf = null;
          seSjPointerInside = true;
          seScrollJumpSetActive(true);
        });
      });
      seSjLayer.addEventListener("pointerleave", function () {
        seSjPointerInside = false;
        if (seSjScrollTimer === null) seScrollJumpSetActive(false);
      });
      document.body.appendChild(seSjLayer);
    }
    /* 条自带形态属性：85-css 的「rail 下排收窄」按它生效——条在 body 下，
     * 拿不到 .bt-side 上的形态属性。 */
    if (seSjLayer.getAttribute(SE_SCROLLJUMP_FORM_ATTR) !== form) {
      seSjLayer.setAttribute(SE_SCROLLJUMP_FORM_ATTR, form);
    }
    /* body 上的 rail 标记（v5 §3.1）：供 85-css 给升级 badge 让位。 */
    if (form === "rail") {
      if (document.body.getAttribute(SE_SJ_RAIL_BODY_ATTR) !== "") {
        document.body.setAttribute(SE_SJ_RAIL_BODY_ATTR, "");
      }
    } else if (document.body.getAttribute(SE_SJ_RAIL_BODY_ATTR) !== null) {
      document.body.removeAttribute(SE_SJ_RAIL_BODY_ATTR);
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
// <<< SCROLL-JUMP
