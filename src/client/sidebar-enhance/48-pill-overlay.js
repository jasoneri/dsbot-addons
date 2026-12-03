// @segment: pill-overlay
/** This fibre's claim on the shared overlay, so an HMR disposer does not
 *  remove an overlay a newer fibre has already reclaimed. */
const OVERLAY_OWNER = {};

/** row -> pill for this fibre. */
const rowToPill = new Map();

/** The list element we currently listen to for scroll. */
let scrolledList = null;
/** Whether this fibre owns the window resize listener. */
let listening = false;
/** Pending rAF (or timeout) handle for a coalesced reposition. */
let placeFrame = null;

function cancelPlace() {
  if (placeFrame === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(placeFrame);
  else clearTimeout(placeFrame);
  placeFrame = null;
}

/** The pill overlay, kept as a direct child of `.bt-leftcol`.
 *  Pills stay rail-only (ROW_SELECTOR never matches the wide sidebar). */
function ensureOverlay() {
  const leftcol = document.querySelector(".bt-leftcol");
  if (!leftcol) return null;
  if (!leftcol.querySelector(".bt-side.bt-rail")) {
    const stale = document.querySelector("[" + OVERLAY_ATTR + "]");
    if (stale && stale.__tpOwner === OVERLAY_OWNER) stale.remove();
    return null;
  }
  let overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.setAttribute(OVERLAY_ATTR, "");
    overlay.setAttribute("id", "tp-overlay");
  }
  if (overlay.parentElement !== leftcol) leftcol.appendChild(overlay);
  overlay.__tpOwner = OVERLAY_OWNER;
  return overlay;
}

/** The roster list of the visible sidebar, in either state — used to follow
 *  scroll while pills are positioned in the rail overlay. */
function sidebarList() {
  const side = document.querySelector(".bt-leftcol > .bt-side");
  return side ? side.querySelector(".bt-list") : null;
}

