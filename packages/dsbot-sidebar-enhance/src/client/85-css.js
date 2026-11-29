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
  /* ---- scroll-jump v3：两形态常驻（rail 叠半 / wide foot 行内） -------------
   * 权威规格：.trellis/spec/sidebar-enhance/scroll-jump-plan-v3.md（k3 定案）。
   *
   * 【形态，不是视口】所有规则的门槛都是 side 上的 data-se-sj-form 属性
   * （由 63-scroll-jump 段按「foot 是否竖排」写入 rail|wide），不是媒体查询。
   * 用户在 11-28 明令 se-scroll-jump 是常驻 feature，1280 也必须出钮。
   *
   * 【rail 叠半账本（§3.1）】三条同时成立才叫叠半：
   *   foot padding-top 24（原 8）→ 首钮下移，给条底留 2px 净空
   *   list margin-block-end 16（= 22 − side.gap 6）→ list 底让出条的上半 22px
   *   条 top = list.bottom（JS 写）
   * 结果：bar.bottom − foot.top = 22（叠一半）、list +56px、foot −28px。
   *
   * 【wide 行内（§2.3）】条是 foot 的绝对定位子层，宽度/位置由 JS 按
   * 「foot 右缘 − 最后一枚原生钮右缘」写入；list 零损失、foot 零改动。 */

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
  /* rail：foot 顶部内边距 24（原 8），给叠半的条底留 2px 净空；
   * 钮间距显式写回宿主原值 8（本轮不动，不是杠杆）。 */
  ".bt-side[" + SE_SCROLLJUMP_SCOPE_ATTR + "][data-se-sj-form=rail]>.bt-list{" +
    "margin-block-end:" + SE_SJ_LIST_RESERVE + "px}",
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
  /* 【条：body 级 fixed layer】脱离 .bt-side 的 flex 与 React 托管子树；
   * pointer-events:none 让空白区不挡宿主；z-index:26 高于 .bt-leftcol z25、
   * 低于 .sidebar-func-float z30。left/top/width 全部由 JS 按形态写入。
   * height 这里只给 wide 的默认 44（命中盒下限）；rail 28 由 JS 写 inline 覆盖。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "]{" +
    "position:fixed;left:0;top:0;width:88px;height:" + SE_SJ_BAR_HEIGHT + "px;" +
    "pointer-events:none;z-index:26;display:block}",
  /* 【两枚命中盒】各占条宽一半。宽达标：rail 44×28、wide 87×44。
   * 高由 JS 按形态写 inline；这里给 wide 的 44 作默认。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]{" +
    "position:absolute;top:0;width:50%;height:" + SE_SJ_BAR_HEIGHT + "px;box-sizing:border-box;" +
    "padding:0;margin:0;border:0;background:transparent;cursor:pointer;" +
    "color:var(--bt-ink,CanvasText);pointer-events:auto;opacity:.78;" +
    "display:block}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom]{left:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top]{right:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "][hidden]{display:none}",
  /* 【视觉三角 = SVG stroke path】不用 border+clip-path：clip-path 只裁已有
   * 边框像素，不沿斜边生成描边（11-28 实证斜边零像素）。svg 28×28 贴条上半
   * top:0，跨过 foot 顶线 6px 形成「叠一半」的视觉暗示。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "] > svg{" +
    "position:absolute;top:0;width:" + SE_SJ_TRIANGLE_SIZE + "px;height:" + SE_SJ_TRIANGLE_SIZE + "px;" +
    "pointer-events:none;color:inherit}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=bottom] > svg{left:0}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "=top] > svg{right:0}",
  /* hover / focus：抬 opacity（无 transition）；focus-visible 把轮廓 stroke
   * 加粗到 3.5（键盘可见性）。2026-11-29 用户令：斜边不渲染，垂直边
   * 常态 2.5px 且用 var(--bt-accent) 强调色；focus 在此之上再 +1px。 */
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:hover," +
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible{" +
    "opacity:1;outline:none}",
  "body > [" + SE_SCROLLJUMP_LAYER_ATTR + "] .se-scroll-jump[" + SE_SCROLLJUMP_ATTR + "]:focus-visible" +
    " svg path[data-se-sj-outline]{stroke-width:3.5}",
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
  /* Match the host's small color dot between the section chevron and title. */
  ".bt-side:not(.bt-rail) .bt-sec-dot[data-se-hex]{" +
    "display:inline-block;width:6px;height:6px;min-width:6px;border-radius:50%;" +
    "margin:0 6px 0 0;flex:none;vertical-align:middle}",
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
  ".se-hidden-pop-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}"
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
