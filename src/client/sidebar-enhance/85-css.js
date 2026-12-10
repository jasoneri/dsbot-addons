// @segment: css
const BASE_CSS = [
  ".bt-leftcol [" + OVERLAY_ATTR + "]{position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:0;--tp-ecg:#598c74;--tp-divider:#000}",
  /* Inherit the host's light/dark custom properties rather than maintaining a
   * separate theme switch. Only the status accents need theme-specific values. */
  "body[data-ds-dark-theme] .bt-leftcol [" + OVERLAY_ATTR + "]{--tp-ecg:#79b397;--tp-divider:#fff}",
  /* Alpha-masked waves take their current theme color from this inherited
   * variable; the same mask shape serves both sidebar layouts. */
  ".bt-leftcol{--tp-divider:#000}",
  "body[data-ds-dark-theme] .bt-leftcol{--tp-divider:#fff}",
  ".bt-leftcol [" + SE_UNG_HEAD_ATTR + "]{pointer-events:none}",
  /* ---- scroll-jump v5：四角贴「控制钮带」的四角，两形态常驻 --------------
   * 权威规格：.trellis/spec/sidebar-enhance/scroll-jump-plan-v5.md（v5-rev1，
   * 锚点修正增量）+ 63-scroll-jump 段头。用户 11-30 令：左上 scroll-bt-list-top、
   * 左下 scroll-bt-list-bottom、右上 scroll-previous-group、右下 scroll-next-group；
   * 21:02 贴图纠偏：四角锚的是控制钮列（chevron / gear / plug 竖排三圆钮）那个
   * 方框的四个角，不是 bt-list 下方的 44px 横条。
   *
   * 【形态，不是视口】所有规则的门槛都是形态属性 data-se-sj-form
   * （由 63-scroll-jump 段按「foot 是否竖排」写入 rail|wide），不是媒体查询。
   *
   * 【rail 几何（v5 §2.2）】层 = foot 矩形横向扩成 88 宽整条带：
   *   上排 36×22 落 l=0 / l=52（竖槽 x 36..52 恒空，槽心 44 ≈ 钮心 43.5）
   *   下排 24×22 落 l=0 / l=64（中间 x 24..64 恒空，让开 plug 圆钮）
   *   上排落在 foot 的 padding-top 24 空带里，与首钮零重叠。
   * 【list 让位】v5 §2.4 已删除（原 SE_SJ_LIST_RESERVE = −9）：层整体落在 foot
   * 矩形内，与 list 无竖向交叠，故只吃 6px 行 gap（SE_SJ_LIST_MBE = −6）、
   * 不变量 list.bottom === foot.top、listH = 577±1（真机 584）。
   *
   * 【wide 行内（v5 §2.3 = v4 §2.3）】层是 body 级 fixed，几何对齐
   * 「最后一枚原生钮右缘 + 2 → foot 右缘」的空带（JS 写）；list 零损失、
   * foot 零改动、每格 86×22。 */

  /* rail foot 的 36px 紧凑规格（宿主窄屏会放大到 56px）。
   * 门槛是形态属性，不是断点——条款 14：不许回退 36px、不许删这条覆盖。
   * 特异性：宿主 `.bt-leftcol-foot-rail>:is(.bt-round,.bt-account)` = (0,2,0)；
   * 本条加 host 属性 + 祖先类 + 形态属性 = (0,6,0) 稳压。 */
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    ">:is(.bt-round,.bt-account)," +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    " .bt-you{" +
    "width:36px;height:36px;min-width:36px;min-height:36px;flex:none;" +
    "padding:0;margin:0;box-sizing:border-box}" +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    ">:is(.bt-round,.bt-account)>svg{width:20px;height:20px}",
  /* rail：foot 顶部内边距 24（原 8）——v5 起它是「上排两格」的落位空带
   * （上排 y = foot.top..foot.top+22，宿主首钮从 +24 起），不是让位杠杆；
   * 钮间距显式写回宿主原值 8（本轮不动，不是杠杆）。
   * list 不再为横条让位（v5 §2.4）：只吃 .bt-side 的 6px 行 gap（SE_SJ_LIST_MBE）。 */
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=rail]>.bt-list{" +
    "margin-block-end:" + SE_SJ_LIST_MBE + "px}",
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=rail]>.bt-leftcol-foot," +
  ".bt-leftcol .bt-leftcol-foot.bt-leftcol-foot-rail[" + SE_SCROLLJUMP_HOST_ATTR + "]" +
    "[data-se-sj-form=rail]{" +
    "padding-top:" + SE_SJ_FOOT_PAD + "px;" +
    "row-gap:" + SE_SJ_FOOT_GAP + "px}",
  /* wide：list 不让位、foot 不改高，条挂 foot 行内右侧（foot 需 relative）。 */
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=wide]>.bt-list{" +
    "margin-block-end:0px}",
  ".bt-leftcol .bt-leftcol-foot[" + SE_SCROLLJUMP_HOST_ATTR + "][data-se-sj-form=wide]{" +
    "position:relative}",
  /* 【层：body 级 fixed layer】脱离 .bt-side 的 flex 与 React 托管子树；
   * pointer-events:none 让空白区不挡宿主；z-index:26 高于 .bt-leftcol z25、
   * 低于 .sidebar-func-float z30。left/top/width/height 全由 JS 按形态写入
   * （rail = foot 矩形横向扩成 88 宽整条带、height = foot.height 实测 148；
   *  wide = 空带、height = 44）。这里的 88×44 只是首帧兜底值。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "]{" +
    "position:fixed;left:0;top:0;width:88px;height:" + SE_SJ_BAR_HEIGHT + "px;" +
    "pointer-events:none;z-index:26;display:block}",
  /* 【四枚命中盒 · 2×2】每格 22 高。wide 用百分比（层宽由空带算，四枚各 50%）；
   * rail 用显式 px（v5 §2.2：上排 36×22 落 l=0 / l=52、下排 24×22 落 l=0 / l=64），
   * 因为上下两排宽度不同，百分比表达不了。上下排都用 top/bottom 贴边，
   * 层高变化（foot.height 148）时自然落到底部两格。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]{" +
    "position:absolute;box-sizing:border-box;overflow:visible;" +
    "padding:0;margin:0;border:0;background:transparent;cursor:pointer;" +
    "color:var(--bt-ink,CanvasText);pointer-events:auto;opacity:.85;" +
    "display:block;transition:opacity 180ms ease}",
  "body[data-ds-dark-theme] > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]{" +
    "opacity:.95}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top]{" +
    "left:0;top:0;width:50%;height:50%;transform-origin:left top}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev]{" +
    "right:0;top:0;width:50%;height:50%;transform-origin:right top}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom]{" +
    "left:0;bottom:0;width:50%;height:50%;transform-origin:left bottom}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next]{" +
    "right:0;bottom:0;width:50%;height:50%;transform-origin:right bottom}",
  /* rail 四格显式几何：上排 36×22 贴外角（落在 foot padding-top 24 空带里，
   * 与首钮零重叠）；下排 24×22 缩到 plug 圆钮外侧净空（左格 x 0..24、
   * 右格 x 64..88，中间 x 24..64 恒空）。命中区严格这些矩形，不随 glyph 变。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top]{" +
    "left:0;top:0;width:36px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev]{" +
    "right:0;top:0;width:36px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom]{" +
    "left:0;bottom:0;width:24px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SCROLLJUMP_FORM_ATTR + "=rail]" +
    " .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next]{" +
    "right:0;bottom:0;width:24px;height:22px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "][hidden]{display:none}",
  /* 【视觉角标 A1 · 三态】24×24 圆角肘部（7px 内弯圆弧 + 1.5px round cap）：
   * 常态 1.5px var(--bt-line-2) opacity .85（暗色 .95），glyph 隐；
   * 浮现态（滚动中/指针邻近 data-se-sj-active）1.5px var(--bt-ink) opacity 1，浮出 10px 方向 glyph；
   * hover/focus 2px var(--bt-accent) opacity 1，glyph 后显现 16×16 磨砂圆托。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > .se-sj-backdrop{" +
    "position:absolute;width:16px;height:16px;border-radius:10px;pointer-events:none;" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 72%,transparent);" +
    "backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);" +
    "opacity:0;transition:opacity 180ms ease}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top] > .se-sj-backdrop{left:3px;top:3px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev] > .se-sj-backdrop{right:3px;top:3px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom] > .se-sj-backdrop{left:3px;bottom:3px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next] > .se-sj-backdrop{right:3px;bottom:3px}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg{" +
    "position:absolute;width:" + SE_SJ_TRIANGLE_SIZE + "px;height:" + SE_SJ_TRIANGLE_SIZE + "px;" +
    "pointer-events:none;color:inherit}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg path[data-se-sj-outline]{" +
    "stroke:var(--bt-line-2,currentColor);stroke-width:1.5;transition:stroke 180ms ease,stroke-width 180ms ease}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg g[data-se-sj-glyph]{" +
    "opacity:0;transition:opacity 180ms ease}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top] > svg{left:0;top:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=prev] > svg{right:0;top:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom] > svg{left:0;bottom:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=next] > svg{right:0;bottom:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SJ_ACTIVE_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]{" +
    "opacity:1}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SJ_ACTIVE_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg path[data-se-sj-outline]{" +
    "stroke:var(--bt-ink,currentColor)}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "][" + SE_SJ_ACTIVE_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg g[data-se-sj-glyph]{" +
    "opacity:1}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible{" +
    "opacity:1;outline:none;color:var(--bt-accent,currentColor)}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover > .se-sj-backdrop," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible > .se-sj-backdrop{" +
    "opacity:1}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover > svg path[data-se-sj-outline]," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible > svg path[data-se-sj-outline]{" +
    "stroke:var(--bt-accent,currentColor);stroke-width:2}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover > svg g[data-se-sj-glyph]," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible > svg g[data-se-sj-glyph]{" +
    "opacity:1}",
  /* 【收件箱搬进弹出组（§4）】rail foot 里那枚由本插件打标隐藏：display:none
   * 不占 flex 高度（foot 才能从 4 钮降成 3 钮），且不像摘节点那样让 React
   * unmount 抛 NotFoundError。宽屏 foot 无此标记，收件箱留在 .bt-side-top。 */
  ".bt-leftcol-foot[" + SE_SCROLLJUMP_HOST_ATTR + "]>.bt-ib-trigger[" + SE_FUNC_IB_HIDDEN_ATTR + "]{" +
    "display:none}",
  /* 弹出组第 4 枚（收件箱）的橙色未读徽标：相对自身按钮定位，只朝右下伸 3px
   * （相邻钮间隙 8px，不压邻钮）；z-index 30 压过相邻元素。 */
  ".sidebar-func-float .bt-round[" + SE_FUNC_IB_ITEM_ATTR + "]{position:relative}",
  ".sidebar-func-float .bt-round[" + SE_FUNC_IB_ITEM_ATTR + "] .bt-ib-badge{" +
    "position:absolute;top:auto;bottom:-3px;right:-3px;z-index:30;pointer-events:none}",
  /* Touch hosts enlarge every menu item. Restore compact sizing only for
   * section menus with a color palette; unrelated menus keep native sizing. */
  "@media (hover:none){" +
    ".bt-menu:has(> .bt-menu-colors) button,.bt-menu:has(> .bt-menu-colors) [role=menuitem]{min-height:30px}" +
    ".bt-menu .bt-menu-colors .bt-menu-color-dot{width:16px;height:16px;min-height:16px;border-radius:50%;padding:0}" +
    "}",
  /* Extended colors form two rows of six only in the marked section menu. */
  ".bt-menu-colors[data-se-colors12]{" +
    "display:flex;flex-wrap:wrap;width:126px;gap:6px;align-items:center;justify-content:flex-start}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot{" +
    "width:16px;height:16px;min-height:16px;flex:none;border-radius:50%;padding:0;" +
    "box-sizing:border-box;box-shadow:inset 0 0 0 1px rgba(0,0,0,.28)}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot[data-se-hex]{" +
    "border:0;outline:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.28)}",
  ".bt-menu-colors[data-se-colors12] .bt-menu-color-dot[aria-pressed=true]{" +
    "box-shadow:inset 0 0 0 1px rgba(0,0,0,.28),0 0 0 2px var(--bt-ink,CanvasText)}",
  /* Paired section move row (§3A): two half-width buttons in one row, same
   * geometry as the group-tree fork/merge row. Native host move buttons are
   * hidden by marking, never by removal. */
  ".se-move-menu-row{display:flex;align-items:center;gap:2px}",
  ".se-move-menu-row>button{flex:1 1 0;min-width:0}",
  ".se-move-menu-row>button .bt-menu-label{flex:0 1 auto}",
  ".se-move-menu-row>button:disabled{opacity:.38;color:var(--bt-ink-3);cursor:default}",
  ".se-move-menu-row>button:disabled:hover{background:none}",
  ".se-move-menu-rank{flex:0 0 auto;padding:0 4px;font-size:11px;line-height:16px;color:var(--bt-ink-3);font-variant-numeric:tabular-nums;user-select:none}",
  "[data-se-move-native-hidden]{display:none!important}",
  /* Match the host's small color dot between the section chevron and title. */
  ".bt-side:not(.bt-rail) .bt-sec-dot[data-se-hex]{" +
    "display:inline-block;width:6px;height:6px;min-width:6px;border-radius:50%;" +
    "margin:0 6px 0 0;flex:none;vertical-align:middle}",
  /* The host section list scrolls inside the menu instead of stretching it.
   * Height comes from the user's cap; the wrapper never holds non-section
   * actions, so "Move to new section…" stays outside the scroller. */
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]{" +
    "display:flex;flex-direction:column;gap:" + SE_MENU_SEC_GAP + "px;" +
    "overflow-y:auto;overscroll-behavior:contain;min-height:0}",
  /* Fade the cut edge while rows remain below; the scroll handler clears it
   * at the end so the last row is never washed out. */
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]:not([data-se-sec-end]){" +
    "-webkit-mask-image:linear-gradient(to bottom,#000 calc(100% - 8px),transparent 100%);" +
    "mask-image:linear-gradient(to bottom,#000 calc(100% - 8px),transparent 100%)}",
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]::-webkit-scrollbar{width:6px}",
  ".bt-menu>[" + SE_MENU_SEC_LIST_ATTR + "]::-webkit-scrollbar-thumb{" +
    "background:var(--bt-line-2,currentColor);border-radius:3px;opacity:.5}",
  /* Real group titles start after a chevron and gap. Margin, rather than
   * padding, aligns the synthetic head's title box to the same boundary. */
  ".bt-sec-head-wrap[" + SE_UNG_HEAD_ATTR + "] .bt-sec-title{margin-left:20px}",
  "@keyframes tpWaveFlow{" +
    "0%{-webkit-mask-position:0 0;mask-position:0 0}" +
    "100%{-webkit-mask-position:40px 0;mask-position:40px 0}}",
  /* Flow-child separator between pinned and ordinary rows. */
  ".bt-side [" + WAVE_ATTR + "]{" +
    "display:block;flex:0 0 6px;width:100%;height:6px;box-sizing:border-box;" +
    "pointer-events:none;opacity:.65;background-color:var(--tp-divider,#000);" +
    "-webkit-mask-image:url(data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2240%22%20height=%226%22%20viewBox=%220%200%2040%206%22%3E%3Cpath%20d=%22M0%203%20Q10%200%2020%203%20T40%203%22%20fill=%22none%22%20stroke=%22white%22%20stroke-width=%221.6%22/%3E%3C/svg%3E);" +
    "-webkit-mask-repeat:repeat-x;-webkit-mask-size:40px 6px;-webkit-mask-position:0 0;" +
    "mask-image:url(data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2240%22%20height=%226%22%20viewBox=%220%200%2040%206%22%3E%3Cpath%20d=%22M0%203%20Q10%200%2020%203%20T40%203%22%20fill=%22none%22%20stroke=%22white%22%20stroke-width=%221.6%22/%3E%3C/svg%3E);" +
    "mask-repeat:repeat-x;mask-size:40px 6px;mask-position:0 0;" +
    "animation:tpWaveFlow 1.4s linear infinite}",
  /* Fixed positioning and host theme variables keep the flyout aligned and
   * visually integrated without introducing a separate color scheme. */
  ".sidebar-func-float{" +
    "position:fixed;display:flex;flex-direction:row;align-items:center;" +
    "gap:8px;padding:4px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:0 4px 16px rgba(0,0,0,.25);" +
    "z-index:30;pointer-events:auto;white-space:nowrap}",
  ".sidebar-func-float .bt-round{flex:none;width:36px;height:36px;min-height:36px;" +
    "padding:0;margin:0;cursor:pointer}",
  ".sidebar-func-float .bt-round{color:var(--bt-ink)}",
  ".sidebar-func-float .bt-round:hover{background:var(--bt-hover,transparent)}",
  /* A box-shadow ring preserves subpixel geometry better than border/outline.
   * Named sections receive rings only from the persisted per-section rules;
   * unknown colors never produce a temporary default-colored ring. Higher
   * specificity of those rules is independent of stylesheet insertion order.
   * Expanded pills intentionally overhang the rail and clip their round ends.
   * WAAPI owns all fold movement; CSS transitions would double the animation. */
  ".bt-rail-sec-div .bt-rail-sec-pill{" +
    "position:relative;display:block;box-sizing:border-box;" +
    "flex-shrink:0;width:120px;height:20px;line-height:20px;text-align:center;padding:0;" +
    "border:0!important;outline:0;border-radius:999px;" +
    "background:var(--bt-glass-bg)!important;" +
    "box-shadow:none!important;" +
    "color:var(--bt-ink);font-family:inherit;font-size:13px;font-weight:500;letter-spacing:-0.4px}",
  /* Only the synthetic ungrouped head receives a neutral default ring. */
  ".bt-rail-sec-div[" + SE_UNG_HEAD_ATTR + "] .bt-rail-sec-pill{" +
    "box-shadow:0 0 0 2.5px var(--bt-ink)!important}",
  /* Long-press must open the section menu, not native text selection/callout.
   * Keep normal host click/fold behavior and touch scrolling intact. */
  ".bt-rail-sec-div .bt-rail-sec-pill{" +
    "-webkit-user-select:none;user-select:none;" +
    "-webkit-touch-callout:none;touch-action:manipulation}",
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-label{" +
    "display:block;width:100%;height:100%;box-sizing:border-box;color:currentColor;" +
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:inherit}",
  /* The optional SVG digit presentation needs explicit flex centering. */
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-num{" +
    "display:flex;align-items:center;justify-content:center}",
  /* Static folded position; the spring controls transitions between states. */
  ".bt-rail-sec[data-sec-id] .bt-rail-sec-div .bt-rail-sec-pill{" +
    "transform:translateX(-18px);width:82px}",
  /* Explicitly out-specific the host hover width before inline styles arrive. */
  ".bt-rail-sec-div.bt-rail-sec-div:hover .bt-rail-sec-pill{width:120px}",
  ".bt-rail-sec[data-sec-id] .bt-rail-sec-div:hover .bt-rail-sec-pill{width:82px}",
  /* Keep the badge left edge fixed while the pill width animates. Auto width
   * accommodates multi-digit counts without pushing the badge outside the rail. */
  ".bt-rail-sec-div .bt-rail-sec-pill .se-pill-count{" +
    "position:absolute;top:-4px;left:" + SE_BADGE_LEFT_PX + "px;z-index:300;" +
    "width:auto;min-width:16px;height:16px;box-sizing:border-box;padding:0 2px;" +
    "display:flex;align-items:center;justify-content:center;" +
    "border-radius:999px;border:2.5px solid #fff;" +
    "background:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "color:#fff;font-family:inherit;font-size:10px;font-weight:700;line-height:1;" +
    "letter-spacing:0;pointer-events:none}",
  ".bt-leftcol [" + PILL_ATTR + "]{" +
    "position:absolute;left:0;top:0;z-index:0;" +
    "display:inline-flex;align-items:center;width:fit-content;height:20px;" +
    "max-width:none;padding:0 6px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "-webkit-backdrop-filter:none;backdrop-filter:none;" +
    "box-shadow:none;" +
    "color:var(--bt-ink,CanvasText);font:inherit;font-size:11px;line-height:1;cursor:default;" +
    "pointer-events:none;box-sizing:border-box;isolation:isolate;" +
    "transition:border-color .2s ease,box-shadow .2s ease}",
  /* Separate stacking levels keep text, status, and ECG predictable. */
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-name{" +
    "position:relative;z-index:40;" +
    "display:inline-block;max-width:4.4em;padding-bottom:1px;vertical-align:middle;" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
    "font-weight:500;letter-spacing:0;line-height:1.35}",
  /* Native row icons remain in the DOM as accessibility/fallback signals. */
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-pin," +
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-dot{display:none}",
  ".bt-rail .bt-row[" + ROW_ATTR + "] .bt-badge-working{display:none}",
  /* Hide the native alert only after the replacement badge actually exists. */
  ".bt-rail .bt-row[" + ROW_ATTR + "][" + ASK_PLACED_ATTR + "] .bt-badge-alert{display:none}",

  /* Status badges sit outside the pill's top-left corner. */
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group{" +
    "position:absolute;top:-7px;left:-7px;z-index:300;" +
    "display:inline-flex;align-items:center;gap:3px;" +
    "pointer-events:auto}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-pin{" +
    "width:15px;height:15px;flex-shrink:0;order:-1;" +
    "display:flex;align-items:center;justify-content:center;" +
    "color:inherit;pointer-events:none;z-index:50;" +
    "transform:none!important;margin-left:0!important}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-pin svg{width:12px;height:12px;display:block;transform:scaleX(-1);fill:currentColor}",
  /* Shared tilt applies to unread only; ask/approval own tilt in keyframes. */
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > :not(.bt-pill-pin){margin-left:-3px;transform:rotate(-15deg)}",
  ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{margin-left:-3px;transform:none}",
  /* Visual badge rules are unscoped so the folded-section aggregate layer uses
   * exactly the same icons. Row-specific hit areas remain scoped below. */
  ".bt-unread-btn{" +
    "width:15px;height:15px;flex-shrink:0;filter:none;" +
    "display:flex;align-items:center;justify-content:center;" +
    "transform-origin:center center;" +
    "animation:avatarBreathPulse 2.4s ease-in-out infinite}",
  ".bt-unread-icon{width:16px;height:16px;display:block;overflow:visible}",
  ".bt-unread-icon path," +
  ".bt-unread-icon circle{" +
    "fill:var(--ds-accent,var(--bt-accent,#5865f2));stroke:#fff;stroke-width:2.8px;" +
    "stroke-linejoin:round;stroke-linecap:round;paint-order:stroke fill}",
  /* Distinct shapes distinguish answer and approval without relying on color.
   * Gradient stops use CSS because presentation attributes cannot color-mix. */
  ".bt-ask-btn{" +
    "width:15px;height:15px;flex-shrink:0;" +
    "display:flex;align-items:center;justify-content:center;" +
    "color:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "animation:askCuriousTilt 2.3s cubic-bezier(0.34,1.56,0.64,1) infinite}",
  ".bt-ask-btn.bt-approval-btn{" +
    "animation:sealPressBounce 2.2s cubic-bezier(0.22,1,0.36,1) infinite}",
  ".bt-ask-icon{width:16px;height:16px;display:block;overflow:visible}",
  ".bt-ask-icon .anime-sticker-stroke{" +
    "stroke:#ffffff;stroke-width:3px;" +
    "stroke-linejoin:round;stroke-linecap:round;paint-order:stroke fill}",
  ".bt-ask-icon .ask-spark{" +
    "fill:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "transform-origin:24.5px 6.5px;" +
    "animation:askSparkTwinkle 2.3s ease-in-out infinite}",
  /* Aggregate badges are decorative; only row pills get pointer hit areas. */
  ".bt-leftcol [" + PILL_ATTR + "] .bt-ask-btn{" +
    "pointer-events:auto;z-index:60}",
  ".bt-ask-icon .se-grad-lo{stop-color:color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 72%,#ffffff)}",
  ".bt-ask-icon .se-grad-mid{stop-color:var(--ds-accent,var(--bt-accent,#5865f2))}",
  ".bt-ask-icon .se-grad-hi{stop-color:color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 82%,#000000)}",
  "@keyframes askCuriousTilt{" +
    "0%,100%{transform:rotate(-15deg) translateY(0) scale(1)}" +
    "20%{transform:rotate(-25deg) translateY(-1.4px) scale(1.1)}" +
    "42%{transform:rotate(-8deg) translateY(-0.5px) scale(1.05)}" +
    "62%{transform:rotate(-18deg) translateY(0) scale(1)}}",
  "@keyframes askSparkTwinkle{" +
    "0%,100%{transform:scale(0.85) rotate(0deg);opacity:0.85}" +
    "28%{transform:scale(1.3) rotate(45deg);opacity:1}" +
    "55%{transform:scale(0.95) rotate(90deg);opacity:0.9}}",
  "@keyframes sealPressBounce{" +
    "0%,100%{transform:rotate(-15deg) scale(1);filter:drop-shadow(0 0 0 transparent)}" +
    "15%{transform:rotate(-15deg) scale(0.78) translateY(1.2px);filter:drop-shadow(0 0 0 transparent)}" +
    "32%{transform:rotate(-10deg) scale(1.22) translateY(-1px);filter:drop-shadow(0 0 5px var(--ds-accent,var(--bt-accent,#5865f2)))}" +
    "52%{transform:rotate(-16deg) scale(0.95);filter:drop-shadow(0 0 2px color-mix(in srgb,var(--ds-accent,var(--bt-accent,#5865f2)) 45%,transparent))}}",
  /* Opacity/glow animations never compound with the static icon tilt. */
  "@keyframes avatarBreathPulse{" +
    "0%,100%{opacity:.75;filter:drop-shadow(0 0 0 transparent)}" +
    "50%{opacity:1;filter:drop-shadow(0 0 3px var(--bt-accent,CanvasText))}}",

  /* The working indicator is a compact ECG tab below the title pill. */
  ".bt-leftcol [" + PILL_ATTR + "].tp-working{" +
    "border-bottom:none;border-radius:6px 6px 0 0;padding-bottom:1px;" +
    "box-shadow:none}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-container{" +
    "position:absolute;left:0;right:0;bottom:-6px;height:14px;z-index:30;" +
    "overflow:hidden;pointer-events:none;opacity:.7}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track{" +
    "display:flex;width:200%;height:100%;" +
    "animation:ecgMarqueeFlow 1.6s linear infinite}",
  ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track svg{width:50%;height:100%;flex-shrink:0;display:block}",
  ".bt-leftcol [" + PILL_ATTR + "] .ecg-line{" +
    "fill:none;stroke:var(--tp-ecg,#598c74);stroke-width:1.6px;" +
    "stroke-linecap:round;stroke-linejoin:round;filter:none}",
  "@keyframes ecgMarqueeFlow{0%{transform:translateX(-50%)}100%{transform:translateX(0%)}}",
  /* Reduced motion stops animation but preserves the badges' static tilt. */
  "@media (prefers-reduced-motion: reduce){" +
    ".bt-unread-btn," +
    ".bt-ask-btn," +
    ".bt-ask-icon .ask-spark," +
    ".bt-ask-btn.bt-approval-btn," +
    ".bt-leftcol [" + PILL_ATTR + "] .bt-pill-ecg-track{animation:none}" +
    ".bt-leftcol [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn," +
    ".se-sec-agg > .bt-ask-btn{transform:rotate(-15deg)}}",
  ".se-sec-agg > .bt-unread-btn{" +
    "transform:rotate(-15deg)}",
  /* Aggregate badges are absolutely positioned by JavaScript in a body layer;
   * they do not affect section height and are not clipped by the roster list.
   * Entry animation belongs to the row so it cannot override icon animations. */
  ".se-agg-layer{" +
    "position:absolute;left:0;top:0;z-index:400;pointer-events:none}",
  ".se-sec-agg{" +
    "position:absolute;display:inline-flex;align-items:center;gap:1px;" +
    "pointer-events:none;white-space:nowrap;" +
    "animation:seSecAggFlyOut .28s cubic-bezier(0.34,1.56,0.64,1) both}",
  "@keyframes seSecAggFlyOut{" +
    "0%{transform:translateX(-8px) scale(.55);opacity:0}" +
    "100%{transform:translateX(0) scale(1);opacity:1}}",
  "@media (prefers-reduced-motion: reduce){" +
    ".se-sec-agg{animation:none}}",
  /* 【宿主 rail 顶部升级钮的吸收（67-update-badge 守恒条件）】
   * 升级已进 .sidebar-func-float，rail 顶部那枚宿主 .bt-round.bt-update 必须
   * 让位——否则一式两份，且它挤占的正是 .bt-list 的可视高度。
   * 这是加在**宿主钮自身**上的类，不能套 body > [data-se-update-badge-layer]
   * 前缀。display:none!important 稳压宿主可能的 display:inline-flex。
   * wide 态的 .bt-side-top 钮不吸收（那里没有浮层，是唯一入口），由 JS 保证。 */
  ".bt-round.bt-update.se-upd-absorbed{display:none!important}",
  /* 【升级提示 badge（67-update-badge）】锚在**触发钮**右上角外沿的悬浮圆形角标。
   * 触发钮由 65 段打标（.bt-round.show-sidebar-func / [data-se-func-trigger]），
   * 用户 2026-11-29 纠正：badge 不是窗口右上角，是触发钮的右上角飞出。
   * layer 是 body 级 fixed、pointer-events:none；badge 自身 position:fixed、
   * pointer-events:auto，left/top 由 JS 按触发钮 rect 写入（不再固定 12/12）。
   * 用主题强调色实心圆 + 白色云图标：rail 底色是深色玻璃，中性描边的 18px 小圆
   * 在真机上基本看不见（用户原话「badge-pill 在哪了我请问」的根因之一）；
   * 强调色角标才是「有升级」该有的读法，也与未读点/收件箱徽章同族。
   * z-index:40 高于触发钮所在的 .sidebar-func-float(z30)、
   * 低于宿主 .bt-update-pop(z60)，升级弹窗仍压在 badge 之上。 */
  "body > [" + SE_UPD_LAYER_ATTR + "]{" +
    "position:fixed;top:0;left:0;z-index:40;pointer-events:none}",
  /* corner-shape 是继承属性：宿主 DSH CSS 的
   * @supports (corner-shape:superellipse(1.5)){:root{--dsw-corner-shape:superellipse(1.5)}}
   * 让全应用继承 squircle(1.5)，border-radius:999px 会被画成圆角方块；
   * 显式 round 恢复正圆，不支持该属性的浏览器自动忽略此行、不受影响。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge{" +
    "position:fixed;" +
    "display:inline-flex;align-items:center;justify-content:center;" +
    "width:18px;height:18px;padding:0;margin:0;box-sizing:border-box;" +
    "border:0;border-radius:999px;corner-shape:round;" +
    "background:var(--ds-accent,var(--bt-accent,#5865f2));" +
    "color:#fff;" +
    "cursor:pointer;pointer-events:auto;" +
    "box-shadow:0 1px 6px rgba(0,0,0,.35)}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge svg{width:12px;height:12px;flex:none;display:block;stroke-width:1.8}",
  /* 视觉 18px（36px 触发钮的一半）；命中区再向外扩 8px（向上/向右），
   * 向左只扩 2px：badge 有一半压在触发钮上，往按钮方向扩太多会抢走
   * 触发钮自己的点击。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge::after{" +
    "content:\"\";position:absolute;top:-8px;right:-8px;bottom:0;left:2px}",
  /* 【升级 badge 与右上格的重叠（v5 §3.1 实测改写，2026-11-30 二版）】
   * rail 态四角层 = foot 矩形，右上格（scroll-previous-group）占 y foot.top..+22。
   * badge 锚在触发钮右上角（用户 11-29 定的锚位，不动），3097 实测视觉
   * y 746..764、与右上格只叠 4px；但命中区向上扩 8px（top:-8px）后到 738，
   * 正好盖住 prev 中心 739 —— 实测 prev 中心被 se-update-badge 命中。
   * 处置：badge 位置一律不动，只把 rail 态命中区的向上扩张收掉（top:0），
   * prev 中心即回位。曾试整枚上移 38px，实测证伪：badge 会被推进 list 末行
   * （badge 700..726 vs list.bottom 728），与「badge 不遮末行右缘」冲突。
   * 代价：prev 格底部 4px 仍被 badge 视觉压住、点不到，可接受（中心可用）。
   * 选择器用 body[data-se-sj-rail]（63 段按形态写入、dispose 摘除），
   * **不用 :has()**——不支持的宿主会整条规则丢弃，badge 又压回右上格。
   * wide 态无此重叠（层在 foot 行内右侧空带），规则只挂 rail。 */
  "body[" + SE_SJ_RAIL_BODY_ATTR + "]" +
    " > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge::after{top:0}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge:hover{" +
    "filter:brightness(1.1)}",
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge:focus-visible{" +
    "outline:2px solid var(--bt-ink,CanvasText);outline-offset:2px}",
  /* 入场：从触发钮右上角外侧飞入（方向与 sec-agg 的左入相反）。只在 [data-se-upd-enter]
   * 存在时播一次；JS 通过「移除-强制 reflow-再挂」重播。 */
  "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge[data-se-upd-enter]{" +
    "animation:seUpdBandFlyIn .28s cubic-bezier(0.34,1.56,0.64,1) both}",
  "@keyframes seUpdBandFlyIn{" +
    "0%{transform:translate(14px,-10px) scale(.6);opacity:0}" +
    "100%{transform:translate(0,0) scale(1);opacity:1}}",
  "@media (prefers-reduced-motion: reduce){" +
    "body > [" + SE_UPD_LAYER_ATTR + "] .se-update-badge[data-se-upd-enter]{animation:none}}",
  /* Plugin-owned rename controls occupy the same slot as the folded pill. */
  ".bt-rail-sec-div[" + SE_RENAMING_ATTR + "] .bt-rail-sec-pill{display:none}",
  "." + SE_EDIT_CLASS + "{display:flex;align-items:center;justify-content:center;" +
    "width:82px;height:24px}",
  "." + SE_EDIT_CLASS + " input{width:82px;height:24px;padding:0 8px;border:0;" +
    "border-radius:6px;background:var(--bt-card);color:var(--bt-ink);font:inherit;" +
    "font-size:12px;line-height:16px;font-weight:600;outline:none;box-sizing:border-box;" +
    "text-align:center;box-shadow:inset 0 0 0 1.5px var(--bt-accent)}",
  /* Whole-section hiding and collapsed/hidden unread suppression. */
  "[" + SE_SEC_HIDDEN_ATTR + '="true"]{display:none!important;animation:none!important}',
  ".bt-leftcol [" + PILL_ATTR + "][" + SE_PILL_QUIET_ATTR + "] .bt-unread-btn{" +
    "display:none!important;animation:none!important}",
  ".bt-side[" + SE_FOCUS_QUIET_ATTR + '="1"] .bt-rail-sec .bt-rail-folder .bt-dot:not(.bt-dot-wait):not([style*="bt-green"]){' +
    "display:none!important;animation:none!important}",
  ".bt-side[" + SE_FOCUS_QUIET_ATTR + '="1"] .bt-sec[data-collapsed="true"] .bt-sec-status[data-kind="unread"]{' +
    "display:none!important;animation:none!important}",
  "[" + SE_HIDDEN_TRAY_ATTR + "]{" +
    "flex-shrink:0;padding:4px 8px;display:flex;justify-content:center}",
  ".bt-side.bt-rail [" + SE_HIDDEN_TRAY_ATTR + "]{padding:4px}",
  ".se-hidden-tray-btn{" +
    "display:inline-flex;align-items:center;justify-content:center;gap:5px;" +
    "width:100%;max-width:100%;height:24px;padding:0 8px;border-radius:999px;" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.3));" +
    "background:var(--bt-card,Canvas);color:var(--bt-ink-2,var(--bt-ink,CanvasText));" +
    "font:inherit;font-size:11px;line-height:1;cursor:pointer;box-sizing:border-box;" +
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".se-hidden-tray-btn:hover{color:var(--bt-ink,CanvasText);border-color:var(--bt-accent,#5865f2)}",
  ".se-hidden-tray-btn svg{width:13px;height:13px;flex-shrink:0}",
  ".bt-side.bt-rail .se-hidden-tray-btn{padding:0 4px;font-size:10px;gap:2px}",
  "body > [" + SE_HIDDEN_POPOVER_ATTR + "]{" +
    "position:fixed;z-index:1200;min-width:210px;max-width:260px;" +
    "padding:8px;border-radius:10px;border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "background:var(--bt-card,Canvas);color:var(--bt-ink,CanvasText);" +
    "box-shadow:0 8px 24px rgba(0,0,0,.22);font:inherit;font-size:12px}",
  ".se-hidden-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;" +
    "padding:2px 4px 6px;border-bottom:1px solid var(--bt-line-2,rgba(128,128,128,.2));margin-bottom:4px}",
  ".se-hidden-pop-title{font-weight:600;font-size:11px;color:var(--bt-ink-2,var(--bt-ink,CanvasText))}",
  ".se-hidden-pop-all,.se-hidden-pop-restore{" +
    "border:1px solid var(--bt-line-2,rgba(128,128,128,.35));border-radius:6px;" +
    "background:transparent;color:var(--bt-accent,#5865f2);font:inherit;font-size:11px;" +
    "padding:2px 7px;cursor:pointer;flex-shrink:0}",
  ".se-hidden-pop-all:hover,.se-hidden-pop-restore:hover{background:rgba(128,128,128,.12)}",
  ".se-hidden-pop-list{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow-y:auto}",
  ".se-hidden-pop-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 4px}",
  ".se-hidden-pop-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}",
  /* ---- Focus Float (64-focus-float) ------------------------------------- */
  ".bt-leftcol .bt-row[" + SE_FF_EXTRACTED_ATTR + '="true"]{display:none!important}',
  "body > [" + SE_FOCUS_FLOAT_ATTR + "]{" +
    "position:fixed;top:50%;transform:translateY(-50%);z-index:28;" +
    "overflow:visible;pointer-events:none;color:var(--bt-ink,CanvasText);font:inherit}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"],' +
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"] .se-ff-rail{transition:none!important}',
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-rail{" +
    "position:relative;width:88px;" +
    "height:auto;max-height:calc(var(--se-ff-height-pct,70) * 1dvh);" +
    "display:flex;flex-direction:column;align-items:center;" +
    "border-radius:20px;padding:2px 0 6px;box-sizing:border-box;pointer-events:auto;" +
    "background:var(--bt-glass-bg,var(--bt-card,Canvas));" +
    "-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);" +
    "border:.5px solid var(--bt-glass-rim,var(--bt-line-2,rgba(128,128,128,.35)));" +
    "box-shadow:var(--bt-glass-shadow,0 8px 24px rgba(0,0,0,.22))}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle{" +
    "flex:none;flex-shrink:0;width:100%;height:11px;min-height:11px;padding:0;margin:0;border:0;" +
    "background:transparent;display:flex;align-items:center;justify-content:center;" +
    "cursor:ns-resize;touch-action:none;user-select:none;-webkit-user-select:none;" +
    "color:var(--bt-ink-3,rgba(128,128,128,.55));outline:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-bar{" +
    "width:28px;height:3px;border-radius:999px;background:currentColor;opacity:.65;" +
    "pointer-events:none;transition:opacity 120ms ease,background-color 120ms ease}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:hover .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:focus-visible .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-drag-handle:active .se-ff-drag-bar," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + '][data-se-ff-dragging="true"] .se-ff-drag-bar{' +
    "opacity:1;background:var(--bt-accent,var(--bt-ink,CanvasText))}",
  "body:is([data-bt-effects=reduced],[data-bt-effects=off],[data-bt-os=windows]) > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-rail{" +
    "background:var(--bt-card,Canvas);-webkit-backdrop-filter:none;backdrop-filter:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-list{" +
    "width:100%;flex:0 1 auto;min-height:0;max-height:100%;overflow-y:auto;overflow-x:hidden;" +
    "border-radius:19px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:2px 0;scrollbar-width:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-list::-webkit-scrollbar{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div{" +
    "display:flex;justify-content:center;width:100%;padding:5px 0 2px;cursor:pointer;box-sizing:border-box}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div.bt-rail-sec-div:hover .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec[data-sec-id] .bt-rail-sec-div .bt-rail-sec-pill," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec[data-sec-id] .bt-rail-sec-div:hover .bt-rail-sec-pill{" +
    "width:76px;transform:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div .bt-rail-sec-pill .se-pill-label{" +
    "padding:0 6px}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div[data-se-ff-ungrouped] .bt-rail-sec-pill{" +
    "box-shadow:0 0 0 2.5px var(--bt-ink)!important}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-sec{" +
    "display:flex;flex-direction:column;align-items:center;gap:4px;width:100%}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row{" +
    "justify-content:center;width:56px;height:56px;min-height:56px;padding:0;border-radius:16px}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-overlay{" +
    "position:absolute;inset:0;pointer-events:none;overflow:visible;z-index:5}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-pin," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-dot," +
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "] .bt-badge-working{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .bt-row[" + ROW_ATTR + "][" + ASK_PLACED_ATTR + "] .bt-badge-alert{display:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] .se-ff-fallback-mark{" +
    "position:absolute;display:inline-flex;align-items:center;justify-content:center;" +
    "border-radius:50%;corner-shape:round;background:var(--bt-accent,#5865f2);color:#fff;" +
    "font-weight:600;line-height:1;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.08)}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "]{" +
    "position:absolute;left:0;top:0;z-index:0;" +
    "display:inline-flex;align-items:center;width:fit-content;height:20px;" +
    "max-width:none;padding:0 6px;border-radius:999px;" +
    "background:var(--bt-card,Canvas);border:1px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none;" +
    "color:var(--bt-ink,CanvasText);font:inherit;font-size:11px;line-height:1;cursor:default;" +
    "pointer-events:none;box-sizing:border-box;isolation:isolate;" +
    "transition:border-color .2s ease,box-shadow .2s ease}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-name{" +
    "position:relative;z-index:40;display:inline-block;max-width:4.4em;padding-bottom:1px;" +
    "vertical-align:middle;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
    "font-weight:500;letter-spacing:0;line-height:1.35}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group{" +
    "position:absolute;top:-7px;left:-7px;z-index:300;display:inline-flex;align-items:center;gap:3px;pointer-events:auto}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-pin{" +
    "width:15px;height:15px;flex-shrink:0;order:-1;display:flex;align-items:center;justify-content:center;" +
    "color:inherit;pointer-events:none;z-index:50;transform:none!important;margin-left:0!important}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-pin svg{" +
    "width:12px;height:12px;display:block;transform:scaleX(-1);fill:currentColor}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > :not(.bt-pill-pin){margin-left:-3px;transform:rotate(-15deg)}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{margin-left:-3px;transform:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-ask-btn{pointer-events:auto;z-index:60}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "].tp-working{" +
    "border-bottom:none;border-radius:6px 6px 0 0;padding-bottom:1px;box-shadow:none}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-container{" +
    "position:absolute;left:0;right:0;bottom:-6px;height:14px;z-index:30;overflow:hidden;pointer-events:none;opacity:.7}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track{" +
    "display:flex;width:200%;height:100%;animation:ecgMarqueeFlow 1.6s linear infinite}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track svg{width:50%;height:100%;flex-shrink:0;display:block}",
  "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .ecg-line{" +
    "fill:none;stroke:var(--tp-ecg,#598c74);stroke-width:1.6px;stroke-linecap:round;stroke-linejoin:round;filter:none}",
  "@media (prefers-reduced-motion:reduce){" +
    "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .bt-pill-ecg-track{animation:none}" +
    "body > [" + SE_FOCUS_FLOAT_ATTR + "] [" + PILL_ATTR + "] .status-btn-group > .bt-ask-btn{transform:rotate(-15deg)}}",
  /* ---- Workspace Lens Capsule (72-workspace-lens) ----------------------- */
  "body > [" + SE_LENS_PILL_ATTR + "]{" +
    "position:fixed;top:10px;z-index:29;display:inline-flex;align-items:center;gap:6px;" +
    "height:28px;max-width:160px;padding:0 11px;border-radius:999px;" +
    "background:var(--bt-glass-bg,var(--bt-card,Canvas));" +
    "-webkit-backdrop-filter:blur(20px) saturate(180%);backdrop-filter:blur(20px) saturate(180%);" +
    "border:.5px solid var(--bt-glass-rim,var(--bt-line-2,rgba(128,128,128,.35)));" +
    "box-shadow:var(--bt-glass-shadow,0 4px 14px rgba(0,0,0,.18));" +
    "color:var(--bt-ink,CanvasText);font:inherit;font-size:12px;font-weight:500;" +
    "cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  "body > [" + SE_LENS_PILL_ATTR + "]:hover{background:var(--bt-hover,var(--bt-card,Canvas))}",
  "body > [" + SE_LENS_MENU_ATTR + "]{position:fixed;z-index:9999}",
  /* ---- Signal-Only Collapse Curtain (73-collapse-curtain) --------------- */
  "[" + SE_CURTAIN_HIDDEN_ATTR + '="true"]{display:none!important}',
  "[" + SE_CURTAIN_EMPTY_ATTR + '="true"]{display:none!important}',
  ".bt-group-msg[" + SE_CURTAIN_UNCHAIN_ATTR + '="true"]{margin-top:8px}',
  ".bt-group-msg[" + SE_CURTAIN_UNCHAIN_ATTR + '="true"]>.bt-group-name{display:inline!important}',
  ".bt-group-msg[" + SE_CURTAIN_UNCHAIN_ATTR + '="true"]>.bt-group-name:has(>.bt-lead){display:flex!important}',
  "[" + SE_CURTAIN_DIVIDER_ATTR + "]{" +
    "display:flex;align-items:center;gap:10px;width:100%;margin:8px 0;padding:2px 0;" +
    "border:0;background:transparent;cursor:pointer;font:inherit;font-size:11.5px;line-height:16px;" +
    "color:var(--bt-ink-3,#8b93a1);box-sizing:border-box;text-align:center}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + "]::before,[" + SE_CURTAIN_DIVIDER_ATTR + "]::after{" +
    "content:\"\";flex:1;height:1px;background:var(--bt-line,rgba(128,128,128,.22))}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + "] .se-curtain-chip{" +
    "display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:2px 10px;" +
    "border-radius:999px;border:1px solid var(--bt-line,rgba(128,128,128,.22));" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 60%,transparent);" +
    "color:var(--bt-ink-3,#8b93a1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" +
    "transition:color .12s ease,border-color .12s ease,background-color .12s ease}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + "]:hover .se-curtain-chip," +
  "[" + SE_CURTAIN_DIVIDER_ATTR + "]:focus-visible .se-curtain-chip{" +
    "color:var(--bt-ink,CanvasText);border-color:var(--bt-line-2,rgba(128,128,128,.4));" +
    "background:var(--bt-hover,rgba(128,128,128,.08))}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + "]:focus-visible{outline:none}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + "] .se-curtain-chev{" +
    "width:12px;height:12px;flex:none;transition:transform .14s ease}",
  "[" + SE_CURTAIN_DIVIDER_ATTR + '][aria-expanded="true"] .se-curtain-chev{transform:rotate(90deg)}',
  "[" + SE_CURTAIN_DIVIDER_ATTR + "] .se-curtain-text{overflow:hidden;text-overflow:ellipsis}",
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + "]{" +
    "flex:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;" +
    "height:28px;min-width:28px;width:auto;padding:0 6px;margin-left:2px;" +
    "border-radius:999px;border:1px solid transparent;background:transparent;" +
    "color:var(--bt-ink-2,var(--bt-ink,CanvasText));pointer-events:auto;" +
    "-webkit-app-region:no-drag;cursor:pointer;font:inherit;font-size:11.5px;font-weight:500;" +
    "line-height:1;white-space:nowrap;box-sizing:border-box;" +
    "transition:background-color .12s ease,color .12s ease,border-color .12s ease}",
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + '][aria-pressed="false"]{width:28px;padding:0;gap:0}',
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + "]:hover{background:var(--bt-hover,rgba(128,128,128,.1));color:var(--bt-ink,CanvasText)}",
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + '][aria-pressed="true"]{' +
    "padding:0 8px;background:color-mix(in srgb,var(--bt-accent,#5865f2) 14%,transparent);" +
    "border-color:color-mix(in srgb,var(--bt-accent,#5865f2) 34%,transparent);" +
    "color:var(--bt-accent,#5865f2)}",
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + "] svg{width:15px;height:15px;flex:none;display:block}",
  ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + "] .se-curtain-toggle-label:empty{display:none}",
  "@media (max-width:640px){" +
    ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + '][aria-pressed="true"]{width:28px;padding:0;gap:0}' +
    ".bt-head > [" + SE_CURTAIN_TOGGLE_ATTR + "] .se-curtain-toggle-label{display:none}}",
  /* ---- Menu Top-Right Icon Flyout + Room Peek (82-menu-flyout-peek) ----- */
  "body > [" + SE_MENU_FLYOUT_ATTR + "]{" +
    "position:fixed;z-index:61;pointer-events:auto;" +
    "display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px;" +
    "border-radius:calc(12px*var(--bt-r,1));" +
    "background:var(--bt-card,Canvas);" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:var(--bt-glass-shadow,0 8px 24px rgba(0,0,0,.22)),0 0 0 1px rgba(228,228,228,.04);" +
    "color:var(--bt-ink,CanvasText);font-family:var(--bt-font,inherit);box-sizing:border-box;" +
    "animation:seFlyoutIn .16s cubic-bezier(0.22,1,0.36,1) both}",
  "body[data-ds-dark-theme] > [" + SE_MENU_FLYOUT_ATTR + "]{" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 96%,var(--bt-ink,CanvasText) 4%)}",
  "body > [" + SE_MENU_FLYOUT_ATTR + '][data-se-flyout-orient="row"]{flex-direction:row}',
  "body > [" + SE_MENU_FLYOUT_ATTR + "] .se-menu-flyout-btn{" +
    "position:relative;display:inline-flex;align-items:center;justify-content:center;" +
    "width:28px;height:28px;min-width:28px;min-height:28px;padding:0;margin:0;border:0;" +
    "border-radius:calc(6px*var(--bt-r,1));background:transparent;" +
    "color:var(--bt-ink-2,var(--bt-ink,CanvasText));cursor:pointer;box-sizing:border-box;" +
    "transition:background-color .12s ease,color .12s ease}",
  "body > [" + SE_MENU_FLYOUT_ATTR + "] .se-menu-flyout-btn:hover," +
  "body > [" + SE_MENU_FLYOUT_ATTR + "] .se-menu-flyout-btn:focus-visible{" +
    "background:var(--bt-hover,rgba(128,128,128,.12));color:var(--bt-ink,CanvasText);outline:none}",
  "body > [" + SE_MENU_FLYOUT_ATTR + '] .se-menu-flyout-btn[aria-pressed="true"]{' +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 16%,transparent);" +
    "color:var(--bt-accent,#5865f2)}",
  "body > [" + SE_MENU_FLYOUT_ATTR + '] .se-menu-flyout-btn[data-se-unread="true"]{' +
    "color:var(--bt-accent,#5865f2)}",
  "body > [" + SE_MENU_FLYOUT_ATTR + '] .se-menu-flyout-btn[data-se-unread="true"]::after{' +
    "content:\"\";position:absolute;top:4px;right:4px;width:5px;height:5px;border-radius:50%;" +
    "background:var(--bt-accent,#5865f2);pointer-events:none}",
  "body > [" + SE_MENU_FLYOUT_ATTR + "] .se-menu-flyout-btn svg{width:15px;height:15px;display:block;flex:none}",
  "body > [" + SE_PEEK_CARD_ATTR + "]{" +
    "position:fixed;z-index:62;pointer-events:auto;box-sizing:border-box;" +
    "max-height:min(420px,calc(100dvh - 16px));display:flex;flex-direction:column;" +
    "border-radius:calc(12px*var(--bt-r,1));" +
    "background:var(--bt-card,Canvas);" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:var(--bt-glass-shadow,0 10px 28px rgba(0,0,0,.26)),0 0 0 1px rgba(228,228,228,.04);" +
    "color:var(--bt-ink,CanvasText);font-family:var(--bt-font,inherit);font-size:12px;line-height:1.45;" +
    "overflow:hidden;animation:seFlyoutIn .16s cubic-bezier(0.22,1,0.36,1) both}",
  "body[data-ds-dark-theme] > [" + SE_PEEK_CARD_ATTR + "]{" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 96%,var(--bt-ink,CanvasText) 4%)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-head{" +
    "display:flex;align-items:center;justify-content:space-between;gap:6px;" +
    "padding:8px 10px;border-bottom:.5px solid var(--bt-line-2,rgba(128,128,128,.24));flex:none}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-title-wrap{" +
    "display:flex;align-items:center;gap:6px;min-width:0;flex:1 1 auto}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-title{" +
    "font-weight:600;font-size:12.5px;color:var(--bt-ink,CanvasText);" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-badge{" +
    "flex:none;padding:1px 5px;border-radius:999px;font-size:10px;line-height:1.3;" +
    "background:var(--bt-hover,rgba(128,128,128,.12));color:var(--bt-ink-3,#8b93a1)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-head-acts{" +
    "display:inline-flex;align-items:center;gap:4px;flex:none}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-act-btn{" +
    "display:inline-flex;align-items:center;gap:3px;height:24px;padding:0 7px;border:0;" +
    "border-radius:calc(6px*var(--bt-r,1));background:transparent;" +
    "color:var(--bt-ink-2,var(--bt-ink,CanvasText));font:inherit;font-size:11px;font-weight:500;" +
    "cursor:pointer;white-space:nowrap;transition:background-color .12s ease,color .12s ease}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-act-btn:hover:not(:disabled){" +
    "background:var(--bt-hover,rgba(128,128,128,.12));color:var(--bt-ink,CanvasText)}",
  "body > [" + SE_PEEK_CARD_ATTR + '] .se-peek-act-btn[data-se-unread="true"]{' +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 14%,transparent);color:var(--bt-accent,#5865f2)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-act-btn:disabled{opacity:.48;cursor:default}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-act-btn svg{width:13px;height:13px;flex:none}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-close{" +
    "display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;" +
    "border-radius:calc(6px*var(--bt-r,1));background:transparent;color:var(--bt-ink-3,#8b93a1);cursor:pointer}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-close:hover{" +
    "background:var(--bt-hover,rgba(128,128,128,.12));color:var(--bt-ink,CanvasText)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-close svg{width:14px;height:14px;display:block}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-body{" +
    "display:flex;flex-direction:column;gap:8px;padding:8px 10px 10px;" +
    "overflow-y:auto;overscroll-behavior:contain;min-height:48px}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-state{" +
    "padding:10px 4px;text-align:center;font-size:11.5px;color:var(--bt-ink-3,#8b93a1)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-msg{" +
    "display:flex;flex-direction:column;gap:3px;padding:6px 8px;" +
    "border-radius:calc(8px*var(--bt-r,1));" +
    "background:color-mix(in srgb,var(--bt-hover,rgba(128,128,128,.1)) 70%,transparent)}",
  "body > [" + SE_PEEK_CARD_ATTR + '] .se-peek-msg[data-se-peek-role="user"]{' +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 10%,transparent)}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-msg-meta{" +
    "display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;line-height:1.2}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-sender{" +
    "font-weight:600;color:var(--bt-ink,CanvasText);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-time{" +
    "flex:none;font-size:10.5px;color:var(--bt-ink-3,#8b93a1);font-variant-numeric:tabular-nums}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-text{" +
    "font-size:12px;color:var(--bt-ink-2,var(--bt-ink,CanvasText));word-break:break-word;" +
    "display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-media{" +
    "display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:3px}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-thumb{" +
    "position:relative;display:inline-flex;align-items:center;justify-content:center;" +
    "width:44px;height:44px;border-radius:6px;overflow:hidden;flex:none;" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.3));" +
    "background:var(--bt-hover,rgba(128,128,128,.12))}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-thumb-img{" +
    "width:100%;height:100%;object-fit:cover;display:block}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-thumb-fb{" +
    "font-size:9px;padding:2px;text-align:center;color:var(--bt-ink-3,#8b93a1);" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:40px}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-file{" +
    "display:inline-flex;align-items:center;gap:4px;max-width:100%;height:22px;padding:0 6px;" +
    "border-radius:6px;border:.5px solid var(--bt-line-2,rgba(128,128,128,.3));" +
    "background:var(--bt-card,Canvas);color:var(--bt-ink-2,var(--bt-ink,CanvasText));font-size:10.5px}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-file svg{width:12px;height:12px;flex:none}",
  "body > [" + SE_PEEK_CARD_ATTR + "] .se-peek-file-name{" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px}",
  "@keyframes seFlyoutIn{0%{opacity:0;transform:translateY(-3px) scale(.97)}100%{opacity:1;transform:none}}",
  "@media (prefers-reduced-motion:reduce){" +
    "body > [" + SE_MENU_FLYOUT_ATTR + "],body > [" + SE_PEEK_CARD_ATTR + "]{animation:none}}",
  /* ---- Ambient Drop-to-Room (83-ambient-drop) --------------------------- */
  "[" + SE_DROP_OVER_ATTR + '="true"]{' +
    "outline:2px solid var(--bt-accent,#5865f2)!important;" +
    "outline-offset:1px!important;" +
    "box-shadow:0 0 0 4px color-mix(in srgb,var(--bt-accent,#5865f2) 22%,transparent),var(--bt-glass-shadow,0 4px 14px rgba(0,0,0,.18))!important;" +
    "transition:box-shadow .12s ease,outline-color .12s ease}",
  "[" + PILL_ATTR + "][" + SE_DROP_OVER_ATTR + '="true"]{' +
    "border-color:var(--bt-accent,#5865f2)!important;" +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 14%,var(--bt-card,Canvas))!important;" +
    "outline:none!important;" +
    "box-shadow:0 0 0 2px color-mix(in srgb,var(--bt-accent,#5865f2) 32%,transparent)!important}",
  "body > [" + SE_DROP_BAR_ATTR + "]{" +
    "position:fixed;z-index:63;pointer-events:auto;box-sizing:border-box;" +
    "display:flex;flex-direction:column;gap:4px;padding:6px 7px;" +
    "border-radius:calc(12px*var(--bt-r,1));" +
    "background:var(--bt-card,Canvas);" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:var(--bt-glass-shadow,0 10px 28px rgba(0,0,0,.26)),0 0 0 1px color-mix(in srgb,var(--bt-accent,#5865f2) 26%,transparent);" +
    "color:var(--bt-ink,CanvasText);font-family:var(--bt-font,inherit);font-size:12px;line-height:1.3;" +
    "animation:seFlyoutIn .15s cubic-bezier(0.22,1,0.36,1) both}",
  "body[data-ds-dark-theme] > [" + SE_DROP_BAR_ATTR + "]{" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 96%,var(--bt-ink,CanvasText) 4%)}",
  "body > [" + SE_DROP_BAR_ATTR + '] .se-drop-row{' +
    "display:flex;align-items:center;gap:6px;min-width:0;width:100%}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-target," +
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-target-select{" +
    "flex:0 1 auto;max-width:108px;height:26px;padding:0 7px;border-radius:999px;" +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 13%,transparent);" +
    "border:.5px solid color-mix(in srgb,var(--bt-accent,#5865f2) 32%,transparent);" +
    "color:var(--bt-accent,#5865f2);font:inherit;font-size:11px;font-weight:600;line-height:24px;" +
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-target-select{cursor:pointer;outline:none;padding-right:16px}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-attach{" +
    "flex:0 1 auto;display:inline-flex;align-items:center;gap:4px;max-width:112px;height:26px;" +
    "padding:0 6px;border-radius:calc(7px*var(--bt-r,1));" +
    "background:var(--bt-hover,rgba(128,128,128,.12));" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.26));" +
    "color:var(--bt-ink-2,var(--bt-ink,CanvasText));font-size:11px;box-sizing:border-box}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-attach svg{width:12px;height:12px;flex:none}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-thumb{" +
    "width:18px;height:18px;border-radius:4px;object-fit:cover;flex:none;display:block;" +
    "background:var(--bt-card,Canvas);border:.5px solid var(--bt-line-2,rgba(128,128,128,.3))}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-attach-name{" +
    "overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-input{" +
    "flex:1 1 80px;min-width:60px;height:28px;padding:0 6px;border:0;outline:none;" +
    "background:transparent;color:var(--bt-ink,CanvasText);font:inherit;font-size:12.5px;box-sizing:border-box}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-input::placeholder{color:var(--bt-ink-3,#8b93a1)}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-send{" +
    "flex:none;display:inline-flex;align-items:center;justify-content:center;" +
    "width:28px;height:28px;padding:0;margin:0;border:0;border-radius:calc(7px*var(--bt-r,1));" +
    "background:var(--bt-accent,#5865f2);color:#fff;cursor:pointer;box-sizing:border-box;" +
    "transition:opacity .12s ease,transform .12s ease}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-send:hover:not(:disabled){opacity:.9}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-send:disabled{opacity:.48;cursor:default}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-send svg{width:14px;height:14px;display:block}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-err{" +
    "padding:2px 6px 1px;font-size:11px;color:#e05252;line-height:1.3;word-break:break-word}",
  "body > [" + SE_DROP_BAR_ATTR + "] .se-drop-err[hidden]{display:none}",
  "body > [" + SE_DROP_TOAST_ATTR + "]{" +
    "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:64;pointer-events:auto;" +
    "display:inline-flex;align-items:center;gap:6px;max-width:calc(100vw - 24px);height:32px;" +
    "padding:0 12px;border-radius:999px;box-sizing:border-box;" +
    "background:var(--bt-card,Canvas);" +
    "border:.5px solid var(--bt-line-2,rgba(128,128,128,.35));" +
    "box-shadow:var(--bt-glass-shadow,0 8px 24px rgba(0,0,0,.22));" +
    "color:var(--bt-ink,CanvasText);font-family:var(--bt-font,inherit);font-size:12px;font-weight:500;" +
    "white-space:nowrap;animation:seDropToastIn .18s cubic-bezier(0.22,1,0.36,1) both}",
  "body[data-ds-dark-theme] > [" + SE_DROP_TOAST_ATTR + "]{" +
    "background:color-mix(in srgb,var(--bt-card,Canvas) 96%,var(--bt-ink,CanvasText) 4%)}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-ico{" +
    "display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;" +
    "border-radius:50%;background:color-mix(in srgb,var(--bt-accent,#5865f2) 16%,transparent);" +
    "color:var(--bt-accent,#5865f2);flex:none}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-ico svg{width:11px;height:11px;display:block}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-msg{" +
    "overflow:hidden;text-overflow:ellipsis;max-width:220px}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-sep{color:var(--bt-ink-3,#8b93a1)}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-jump{" +
    "padding:2px 6px;margin:0 -4px 0 0;border:0;border-radius:999px;background:transparent;" +
    "color:var(--bt-accent,#5865f2);font:inherit;font-size:12px;font-weight:600;cursor:pointer;" +
    "transition:background-color .12s ease}",
  "body > [" + SE_DROP_TOAST_ATTR + "] .se-drop-toast-jump:hover{" +
    "background:color-mix(in srgb,var(--bt-accent,#5865f2) 14%,transparent)}",
  "@keyframes seDropToastIn{0%{opacity:0;transform:translate(-50%,-6px) scale(.97)}100%{opacity:1;transform:translate(-50%,0) scale(1)}}",
  "@media (prefers-reduced-motion:reduce){" +
    "body > [" + SE_DROP_BAR_ATTR + "],body > [" + SE_DROP_TOAST_ATTR + "]{animation:none}}"
].join("\n");

/**
 * Count live apply calls across HMR generations on window. Replacement fibres
 * start before outgoing disposers run, so module-local counters cannot decide
 * when the final generation has released shared resources.
 */
const FIBRES_KEY = "__dshTitlePillLiveFibres";
function liveFibres() {
  try {
    const n = window[FIBRES_KEY];
    return typeof n === "number" ? n : 0;
  } catch {
    return 0;
  }
}
function bumpFibres(delta) {
  try {
    window[FIBRES_KEY] = liveFibres() + delta;
  } catch {
    // A frozen window must not break apply/dispose.
  }
}

/**
 * Replace the prior fibre's stylesheet during HMR. Skipping an existing tag
 * would leave the outgoing generation's CSS active after it is disposed.
 */
function injectStyles() {
  try {
    if (typeof document === "undefined") return null;
    const previous = document.querySelector('style[data-plugin-css="' + STYLE_MARK + '"]');
    if (previous) previous.remove();
    const tag = document.createElement("style");
    tag.dataset.plugin = "dsbot-sidebar-enhance";
    tag.dataset.pluginCss = STYLE_MARK;
    tag.textContent = BASE_CSS;
    (document.head || document.documentElement).appendChild(tag);
    return tag;
  } catch {
    // A rejected stylesheet is cosmetic; never a boot failure.
    return null;
  }
}
