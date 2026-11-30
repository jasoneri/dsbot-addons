// @segment: section-dots
/* Render the extended palette as plugin-owned wide-sidebar dots. When both
 * color sources exist, the explicit plugin selection takes precedence in both
 * rail and wide layouts. A scoped rule hides the host dot only while a plugin
 * dot is present; clearing that color restores the native dot immediately. */
function syncWideSectionDots() {
  // Reuse the per-pass color snapshot outside active DOM synchronization.
  var colorMap = seColorReadSnap();
  var secs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec[data-sec-id]");
  var overrides = [];
  for (var i = 0; i < secs.length; i++) {
    var sec = secs[i];
    var secId = sec.getAttribute("data-sec-id") || "";
    var head = sec.querySelector(".bt-sec-head") || sec.querySelector(".bt-sec-head-wrap");
    if (!head) continue;
    var hex = secId ? (colorMap[secId] || "") : "";
    var mine = head.querySelector(".bt-sec-dot[data-se-hex]");
    /* A plugin-owned dot makes the color source and precedence unambiguous.
     * Its companion stylesheet suppresses the host dot for the same section. */
    if (!hex) {
      if (mine && mine.parentNode) mine.parentNode.removeChild(mine);
      continue;
    }
    if (head.querySelector(".bt-sec-dot:not([data-se-hex])")) {
      overrides.push({ secId: secId });
    }
    if (!mine) {
      mine = document.createElement("span");
      mine.className = "bt-sec-dot";
      mine.setAttribute("data-se-hex", hex);
      mine.setAttribute("aria-hidden", "true");
      // Match the host's chevron, color dot, then title ordering.
      var title = head.querySelector(".bt-sec-title");
      if (title && title.parentNode === head) head.insertBefore(mine, title);
      else head.appendChild(mine);
    } else if (mine.getAttribute("data-se-hex") !== hex) {
      mine.setAttribute("data-se-hex", hex);
    }
    var want = "background-color:" + hex;
    if (mine.getAttribute("style") !== want) mine.setAttribute("style", want);
    // Correct nodes retained by HMR when their host siblings are reused.
    var titleNow = head.querySelector(".bt-sec-title");
    if (titleNow && titleNow.parentNode === head && mine.nextSibling !== titleNow) {
      head.insertBefore(mine, titleNow);
    }
  }
  syncWideDotRules(overrides);
}
/* Keep overrides in an idempotent stylesheet rather than inline host styles:
 * host reconciliation may restore its own inline declarations at any time. */
function syncWideDotRules(overrides) {
  try {
    if (typeof document === "undefined") return;
    var lines = [];
    for (var i = 0; i < overrides.length; i++) {
      var o = overrides[i];
      if (!o || !o.secId) continue;
      var id = String(o.secId).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      lines.push(
        '.bt-side:not(.bt-rail) .bt-sec[data-sec-id="' + id + '"] .bt-sec-dot:not([data-se-hex])' +
        '{display:none !important}'
      );
    }
    var css = lines.join("\n");
    var tag = document.querySelector('style[data-se-wide-dot-rules="' + STYLE_MARK + '"]');
    if (!css) {
      if (tag && tag.textContent) tag.textContent = "";
      return;
    }
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "se-wide-dot-rules";
      tag.setAttribute("data-se-wide-dot-rules", STYLE_MARK);
      (document.head || document.documentElement).appendChild(tag);
    }
    tag.__seWideDotRulesOwner = FIBRE;
    if (tag.textContent !== css) tag.textContent = css;
  } catch (e) {}
}

function syncSectionPills() {
  var divs = document.querySelectorAll(".bt-leftcol .bt-rail-sec-div[data-sec-id], .bt-leftcol .bt-rail-sec[data-sec-id] .bt-rail-sec-div, .bt-leftcol .bt-rail-sec-div[data-se-ung-head]");
  // One parsed color map is shared by every section in this pass.
  var colorMap = seColorReadSnap();
  // Stylesheet rules survive host node replacement; inline variables do not.
  var ruleInks = [];
  for (var i = 0; i < divs.length; i++) {
    var div = divs[i];
    var isUng = !!(div.hasAttribute && div.hasAttribute("data-se-ung-head"));
    /* The id may be on the head or its collapsed wrapper. The synthetic
     * ungrouped head deliberately never inherits another section's id. */
    var secId = div.getAttribute("data-sec-id") || "";
    if (!secId && !isUng) {
      if (div.parentElement) secId = div.parentElement.getAttribute("data-sec-id") || "";
      if (!secId && div.closest) {
        var secScope = div.closest(".bt-rail-sec[data-sec-id]");
        if (secScope) secId = secScope.getAttribute("data-sec-id") || "";
      }
    }
    var ruleKey = isUng ? "\u0000ung" : secId;
    var pill = div.querySelector(".bt-rail-sec-pill");
    if (!pill) {
      /* A half-mounted frame has no pill yet. Keep the stored or previous rule
       * rather than erasing the section's color until the next pass. */
      if (ruleKey && !isUng && secId && colorMap[secId]) {
        ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: colorMap[secId] });
      } else if (ruleKey && seColorRuleLast[ruleKey]) {
        ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: seColorRuleLast[ruleKey] });
      }
      continue;
    }
    var name = div.getAttribute("title") || "";
    /* A newly rebuilt, undecorated pill may temporarily lack the host's inline
     * color. That absence is not evidence that the user cleared the color. */
    var wasDecorated = !!(pill.hasAttribute && pill.hasAttribute(SE_PILL_ATTR));
    var hostInk = (pill.style && pill.style.background) || "";
    // Reconcile explicit host color changes against the plugin color store.
    var storedInk = "";
    if (secId) {
      if (colorMap[secId]) storedInk = colorMap[secId];
      if (seColorReconcile(secId, hostInk)) {
        delete colorMap[secId];
        storedInk = "";
      }
    }
    var ink = storedInk || hostInk;
    /* Carry the last known color over an unfinished rebuild only. Never share
     * a color through an empty section key. */
    if (!ink && !wasDecorated && ruleKey) ink = seColorRuleLast[ruleKey] || "";
    if (ruleKey) seColorRuleLast[ruleKey] = ink || "";
    ruleInks.push({ key: ruleKey, secId: secId, ung: isUng, ink: ink || "" });
    setAttrOnce(pill, SE_PILL_ATTR, "");

    /* The host replaces this pill on fold toggles, so create the label lazily. */
    var label = pill.querySelector(".se-pill-label");
    if (!label) {
      label = document.createElement("span");
      setClassOnce(label, "se-pill-label");
      /* Keep badges as direct pill children: moving them into the overflow-
       * hidden label would clip them, and replacing text would silently detach
       * them before their animation cleanup could run. */
      var kids = Array.prototype.slice.call(pill.childNodes);
      for (var ki = 0; ki < kids.length; ki++) {
        var kc = kids[ki];
        if (kc.nodeType === 1 && kc.classList && kc.classList.contains("se-pill-count")) continue;
        if (kc.nodeType === 1 && kc.classList && kc.classList.contains("se-sec-agg")) continue;
        label.appendChild(kc);
      }
      pill.appendChild(label);
    }
    /* The folded structure is the same one used by the rail CSS selectors.
     * data-se-num suppresses needless SVG regeneration and observer churn. */
    var folded = !!(div.closest && div.closest(".bt-rail-sec[data-sec-id]"));
    /* Inline width has enough specificity to override the host hover width.
     * The spring animation temporarily supersedes it and writes the same final
     * value when it settles. */
    var wantW = folded ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    if (pill.style.width !== wantW) pill.style.width = wantW;
    // Expanded labels are inset by the pill's equal left/right overhang.
    if (!folded) {
      var railW = div.clientWidth;
      var pillW = parseFloat(wantW) || 120;
      var overhang = Math.max(0, (pillW - railW) / 2);
      var pad = overhang > 0 ? overhang + "px" : "";
      if (label.style.paddingLeft !== pad) {
        label.style.paddingLeft = pad;
        label.style.paddingRight = pad;
      }
    } else {
      if (label.style.paddingLeft !== SE_FOLD_PAD_L) {
        label.style.paddingLeft = SE_FOLD_PAD_L;
        label.style.paddingRight = SE_FOLD_PAD_R;
      }
    }
    // Folded pills retain the section name and expose a separate count badge.
    var count = folded ? seGroupCount(name) : null;
    var wasNum = label.hasAttribute("data-se-num");
    if (wasNum) label.removeAttribute("data-se-num");
    removeClassesOnce(label, ["se-pill-num"]);
    setClassOnce(label, "se-pill-label");
    if (label.textContent !== name || wasNum) label.textContent = name;

    // Reconcile the badge with the current fold and count without extra writes.
    var badge = pill.querySelector(":scope > .se-pill-count");
    if (folded && count != null) {
      if (!badge) {
        badge = document.createElement("span");
        setClassOnce(badge, "se-pill-count");
        pill.appendChild(badge);
      }
      if (badge.textContent !== count) badge.textContent = count;
      setAttrOnce(badge, "aria-label", name + "，" + count + " 个会话");
    } else if (badge && badge.parentNode) {
      // The expanding spring owns removal of a badge marked as fading.
      if (!badge.hasAttribute(SE_BADGE_FADE_ATTR)) badge.parentNode.removeChild(badge);
    }
  }
  /* Leave the rail-only rules intact while in wide mode, so switching back to
   * rail cannot expose an uncolored frame before synchronization runs. */
  if (divs.length) syncSectionColorRules(ruleInks);
}
