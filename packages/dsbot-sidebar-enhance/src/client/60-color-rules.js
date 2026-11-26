// @segment: color-rules
/* Section colors live in a plugin stylesheet because the host replaces the
 * entire section head when folding. Inline custom properties disappear with
 * the old node and leave a frame without color; attribute selectors apply to
 * the replacement on its first frame.
 *
 * Emit both host id placements: on the head itself and on its collapsed
 * wrapper. The wrapper selector excludes a head with its own id, avoiding a
 * same-specificity conflict. Unset named sections have no ring, while the
 * synthetic ungrouped head has a separate neutral style. Rule text is written
 * only when changed, and the observer treats this stylesheet as plugin-owned. */
function seColorRuleCss(entries) {
  var list = entries ? entries.slice() : [];
  var lines = [];
  var seen = Object.create(null);
  /* Start with the persisted store: DOM heads can mount before their id is
   * available, but that intermediate frame must not clear valid color rules. */
  try {
    var storeMap = seColorReadSnap();
    for (var sk in storeMap) {
      if (!Object.prototype.hasOwnProperty.call(storeMap, sk)) continue;
      list.push({ key: sk, secId: sk, ung: false, ink: storeMap[sk] });
    }
  } catch (e0) {}
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    // Stored entries precede DOM observations and win for duplicate sections.
    if (!e || !e.key || seen[e.key]) continue;
    seen[e.key] = 1;
    var ink = (e.ink || "").trim();
    if (!ink) continue;
    if (e.ung) continue;
    if (!e.secId) continue;
    /* The value may be a host CSS color function as well as a validated hex.
     * Reject only characters that could break out of the declaration/rule;
     * a narrow color whitelist would discard valid host serialization. */
    if (/[;{}<>"\\\n\r]/.test(ink)) continue;
    var id = String(e.secId).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    var decl = '{box-shadow:0 0 0 2.5px ' + ink + ' !important}';
    lines.push(
      '.bt-rail-sec-div[data-sec-id="' + id + '"] .bt-rail-sec-pill' + decl,
      '.bt-rail-sec[data-sec-id="' + id + '"] .bt-rail-sec-div:not([data-sec-id]) .bt-rail-sec-pill' + decl
    );
  }
  return lines.join("\n");
}
function syncSectionColorRules(entries) {
  try {
    if (typeof document === "undefined") return;
    var css = seColorRuleCss(entries || []);
    var tag = document.querySelector('style[data-se-color-rules="' + STYLE_MARK + '"]');
    if (!css) {
      // An empty store means no rules; retain the empty node to avoid churn.
      if (tag && tag.textContent) tag.textContent = "";
      return;
    }
    if (!tag) {
      tag = document.createElement("style");
      tag.id = "se-section-color-rules";
      tag.setAttribute("data-se-color-rules", STYLE_MARK);
      (document.head || document.documentElement).appendChild(tag);
    } else if (tag.id !== "se-section-color-rules") {
      tag.id = "se-section-color-rules";
    }
    // Transfer ownership when a new HMR fibre adopts this stylesheet.
    tag.__seColorRulesOwner = FIBRE;
    if (tag.textContent !== css) tag.textContent = css;
  } catch (e) {}
}
/* Remove only stylesheets owned by the outgoing HMR generation. */
function seDropColorRules() {
  try {
    var tags = document.querySelectorAll('style[data-se-color-rules="' + STYLE_MARK + '"]');
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].__seColorRulesOwner === FIBRE && tags[i].parentNode) {
        tags[i].parentNode.removeChild(tags[i]);
      }
    }
  } catch (e) {}
}
