// @segment: shared-row
/** Return the section id when this rail child is a section head (expanded
  * .bt-rail-sec-div or collapsed .bt-rail-sec wrapper), else null. */
function rankHeadSecId(el) {
  if (!el || !el.matches) return null;
  if (el.matches(".bt-rail-sec-div[data-sec-id]")) return el.getAttribute("data-sec-id");
  /* Collapsed section: the wrapper itself carries data-sec-id; its inner
   * .bt-rail-sec-div has only a title (no data-sec-id). */
  if (el.matches(".bt-rail-sec[data-sec-id]")) return el.getAttribute("data-sec-id");
  var head = el.querySelector ? el.querySelector(".bt-rail-sec-div[data-sec-id]") : null;
  return head ? head.getAttribute("data-sec-id") : null;
}


function rankRowButtonOf(el) {
  if (el.matches && el.matches("button.bt-row[aria-label]")) return el;
  return el.querySelector ? el.querySelector("button.bt-row[aria-label]") : null;
}

function rankIsPinnedEl(el) {
  var btn = rankRowButtonOf(el);
  if (!btn) return false;
  if (btn.querySelector && btn.querySelector(".bt-pin")) return true;
  return tierOf(btn.getAttribute("aria-label") || "") === 1;
}
