// @segment: menu-cap
/* Cap the section list inside the host context menu. The host renders one
 * button per section as flat children of .bt-menu, so a workspace with many
 * sections pushes the menu past the viewport and buries the actions below.
 * Wrap only that contiguous run of section buttons in a scroll container and
 * leave every other item where the host put it, so "Move to new section…"
 * stays outside the scroller and keeps its place.
 * The cap is user-configurable (4–10, default 6) from the plugin settings;
 * the value lives in localStorage and the menu pass re-reads it on open. */
var SE_MENU_SEC_CAP_KEY = "dsh-sidebar-enhance:menu-sec-cap";
var SE_MENU_SEC_CAP_DEFAULT = 6;
var SE_MENU_SEC_CAP_MIN = 4;
var SE_MENU_SEC_CAP_MAX = 10;
/* Host geometry: .bt-menu gap 2px, every menu button 30px tall. */
var SE_MENU_SEC_ITEM_H = 30;
var SE_MENU_SEC_GAP = 2;
var SE_MENU_SEC_LIST_ATTR = "data-se-menu-sec-list";

function seMenuSecCapClamp(value) {
  var n = Math.round(Number(value));
  if (!isFinite(n)) return SE_MENU_SEC_CAP_DEFAULT;
  if (n < SE_MENU_SEC_CAP_MIN) return SE_MENU_SEC_CAP_MIN;
  if (n > SE_MENU_SEC_CAP_MAX) return SE_MENU_SEC_CAP_MAX;
  return n;
}

function seMenuSecCapRead() {
  try {
    var raw = window.localStorage.getItem(SE_MENU_SEC_CAP_KEY);
    if (raw === null || raw === "") return SE_MENU_SEC_CAP_DEFAULT;
    return seMenuSecCapClamp(raw);
  } catch (e) {
    return SE_MENU_SEC_CAP_DEFAULT;
  }
}

function seMenuSecCapWrite(value) {
  var n = seMenuSecCapClamp(value);
  try {
    window.localStorage.setItem(SE_MENU_SEC_CAP_KEY, String(n));
  } catch (e) {
    // A blocked localStorage keeps the in-memory default for this session.
  }
  try {
    seMenuKickPass();
  } catch (e2) {}
  seSettingPush(SE_MENU_SEC_CAP_KEY, n);
  return n;
}

function seMenuSecCapLabelOf(el) {
  try {
    var span = el.querySelector ? el.querySelector(".bt-menu-label") : null;
    var txt = span ? span.textContent : el.textContent;
    return String(txt == null ? "" : txt).trim();
  } catch (e) {
    return "";
  }
}

/* Mark the scroller when its last row is already visible. */
function seMenuSecCapPaintEnd() {
  try {
    var box = this;
    var end = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
    if (end) box.setAttribute("data-se-sec-end", "");
    else box.removeAttribute("data-se-sec-end");
  } catch (e) {}
}

/* Detach the scroller without moving the host buttons out of order. */
function seMenuSecCapUnwrap(menu) {
  var box = menu.querySelector("[" + SE_MENU_SEC_LIST_ATTR + "]");
  if (!box) return 2;
  try {
    while (box.firstChild) menu.insertBefore(box.firstChild, box);
    box.remove();
  } catch (e) {}
  return 1;
}

/* Return 1 when the menu geometry changed, otherwise 2. Menus without a
 * section list, or menus whose fiber exposes no roster, are left untouched. */
function seMenuCapSecMove(menu) {
  try {
    if (!menu || !menu.isConnected) return 2;
    var truth = typeof seMenuSecTruth === "function" ? seMenuSecTruth(menu) : null;
    var roster = truth && truth.roster;
    var sections = roster && roster.sections;
    if (!sections || !sections.length) return seMenuSecCapUnwrap(menu);
    var names = {};
    var si;
    for (si = 0; si < sections.length; si++) {
      var nm = sections[si] && sections[si].name;
      if (nm) names[String(nm).trim()] = 1;
    }
    /* Flatten the scroller's own children in place, so a menu that is already
     * capped keeps detecting the same run instead of flapping on every pass. */
    var kids = [];
    var i;
    var existing = menu.querySelector("[" + SE_MENU_SEC_LIST_ATTR + "]");
    for (i = 0; i < menu.children.length; i++) {
      var kid = menu.children[i];
      if (existing && kid === existing) {
        var bi;
        for (bi = 0; bi < existing.children.length; bi++) kids.push(existing.children[bi]);
      } else {
        kids.push(kid);
      }
    }
    /* The section group is one contiguous run of buttons; stop at the first
     * neighbour that is not a section, which is where the host puts the
     * "Remove from section" and "Move to new section…" actions. */
    var start = -1;
    var end = -1;
    for (i = 0; i < kids.length; i++) {
      var el = kids[i];
      var isSec = el.tagName === "BUTTON" && names[seMenuSecCapLabelOf(el)] === 1;
      if (isSec) {
        if (start < 0) start = i;
        end = i;
      } else if (start >= 0) {
        break;
      }
    }
    var run = start < 0 ? [] : kids.slice(start, end + 1);
    var cap = seMenuSecCapRead();
    if (run.length <= cap) return seMenuSecCapUnwrap(menu);
    var box = existing;
    var changed = false;
    if (!box) {
      box = document.createElement("div");
      box.setAttribute(SE_MENU_SEC_LIST_ATTR, "");
      menu.insertBefore(box, run[0]);
      changed = true;
    }
    /* Re-parent in document order so a host re-render that appended a fresh
     * section button outside the scroller still ends up in the right slot. */
    for (i = 0; i < run.length; i++) {
      if (run[i].parentNode !== box) {
        box.appendChild(run[i]);
        changed = true;
      }
    }
    /* Measure instead of trusting the desktop constant: touch hosts and
     * themes change the row height, and the cap counts rows, not pixels. */
    var itemH = SE_MENU_SEC_ITEM_H;
    var gap = SE_MENU_SEC_GAP;
    try {
      var q = run[0].getBoundingClientRect();
      if (q && q.height > 0) itemH = q.height;
    } catch (e3) {}
    try {
      var cs = window.getComputedStyle(box);
      var g = parseFloat(cs.rowGap || cs.gap);
      if (isFinite(g)) gap = g;
    } catch (e4) {}
    var maxH = Math.round(cap * itemH + (cap - 1) * gap);
    var want = String(maxH) + "px";
    if (box.style.maxHeight !== want) {
      box.style.maxHeight = want;
      changed = true;
    }
    /* Overlay scrollbars stay hidden until the user scrolls, so mark whether
     * the list is at its end and let CSS fade the cut edge only while more
     * rows remain below. */
    if (!box.__seCapScrollBound) {
      box.__seCapScrollBound = true;
      box.addEventListener("scroll", seMenuSecCapPaintEnd, { passive: true });
    }
    seMenuSecCapPaintEnd.call(box);
    return changed ? 1 : 2;
  } catch (e) {
    return 2;
  }
}
