// @segment: section-waves
/* Move the wide sidebar's ungrouped block below its named sections with CSS
 * order. Rail ordering is handled separately by rankCore. If the host container
 * is not flex, order is inert and the native DOM sequence remains unchanged. */
function syncWideUngrouped() {
  var ung = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var i = 0; i < ung.length; i++) {
    var el = ung[i];
    if (el.style.order !== SE_WIDE_UNG_ORDER) el.style.order = SE_WIDE_UNG_ORDER;
    el.setAttribute(SE_WIDE_UNG_ATTR, "");
  }
}

/* A wave is a real flow child between a section's pinned and ordinary rows.
 * Stable owner keys let reconciliation remove duplicates, orphaned waves, and
 * separators whose section no longer qualifies. Only the separator is created;
 * no synthetic conversation rows are inserted. */

/* Ensure one wave in container.children[startIdx,endIdx). forceOne gives the
 * ungrouped fallback segment a wave even without a pinned/ordinary boundary. */
function waveEnsureIn(container, startIdx, endIdx, ownerKey, liveOwners, forceOne) {
  var kids = container.children, i;
  var lastPinned = -1, firstOrd = -1, lastPinnedEl = null, firstOrdEl = null, firstRowEl = null;
  var found = [];
  for (i = startIdx; i < endIdx; i++) {
    var el = kids[i];
    if (!el) continue;
    if (el.hasAttribute && el.hasAttribute(WAVE_ATTR)) { found.push(el); continue; }
    if (!rankRowButtonOf(el)) continue; // Ignore heads, folders, and anchors.
    if (!firstRowEl) firstRowEl = el;   // Fallback anchor with no pin split.
    if (rankIsPinnedEl(el)) { lastPinned = i; lastPinnedEl = el; }
    else if (lastPinned >= 0 && firstOrd < 0) { firstOrd = i; firstOrdEl = el; }
  }
  /* Keep only this segment's wave; a duplicate or a wave from another segment
   * is removed rather than left behind after host reconciliation. */
  var keep = null;
  for (i = 0; i < found.length; i++) {
    if (!keep && found[i].getAttribute("data-se-wave-owner") === ownerKey) keep = found[i];
  }
  for (i = 0; i < found.length; i++) if (found[i] !== keep) found[i].remove();

  var qualifies = (lastPinned >= 0 && firstOrd >= 0);
  var anchor = firstOrdEl;
  if (forceOne && !qualifies && firstRowEl) { qualifies = true; anchor = firstRowEl; }
  if (!qualifies) {
    if (keep) keep.remove();
    return;
  }
  liveOwners[ownerKey] = true;
  if (keep) {
    /* Rail waves use a fixed rank tier and must not move: insertion would
     * restart their animation. Wide waves have no tier override, so re-seat a
     * wide wave if host row changes moved it away from the actual boundary. */
    if (ownerKey.indexOf("wide:") === 0) {
      var target = firstOrdEl || firstRowEl;
      var hasSplit = !!(lastPinnedEl && firstOrdEl);
      var inPlace = target && keep.nextElementSibling === target &&
        (!hasSplit || keep.previousElementSibling === lastPinnedEl);
      if (!inPlace && target && target.parentNode === container)
        container.insertBefore(keep, target);
    }
    return;
  }
  /* Hold the element reference, not its old index: orphan removal above may
   * already have changed the live children collection. */
  var wave = document.createElement("div");
  wave.setAttribute(WAVE_ATTR, "");
  wave.setAttribute("data-se-wave-owner", ownerKey);
  wave.setAttribute("aria-hidden", "true");
  if (anchor && anchor.parentNode === container) container.insertBefore(wave, anchor);
  else container.appendChild(wave);
}

function syncGroupWaves() {
  var liveOwners = Object.create(null);
  /* The rail is flat, with section heads delimiting segments. Snapshot indices
   * and process in reverse so live-child insertions cannot shift earlier work. */
  var rail = document.querySelector(".bt-side.bt-rail .bt-list");
  if (rail) {
    var heads = [], idx = 0;
    for (idx = 0; idx < rail.children.length; idx++) {
      if (rankHeadSecId(rail.children[idx]) != null) heads.push(idx);
    }
    for (var h = heads.length - 1; h >= 0; h--) {
      var sid = rankHeadSecId(rail.children[heads[h]]);
      waveEnsureIn(rail, heads[h], h + 1 < heads.length ? heads[h + 1] : rail.children.length,
        "rail:sec:" + (sid == null ? h : sid), liveOwners);
    }
    /* Process the leading fallback segment last. It owns one wave even when no
     * section head exists, in which case the whole rail is that segment. */
    if (heads.length) waveEnsureIn(rail, 0, heads[0], "rail:ung", liveOwners, true);
    else waveEnsureIn(rail, 0, rail.children.length, "rail:ung", liveOwners, true);
  }
  /* Wide sections keep rows inside .bt-sec-body-in rather than as direct
   * children of the section wrapper. */
  var secs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec[data-sec-id]");
  for (var s = 0; s < secs.length; s++) {
    var body = secs[s].querySelector(".bt-sec-body-in") || secs[s];
    var wsid = secs[s].getAttribute("data-sec-id");
    waveEnsureIn(body, 0, body.children.length, "wide:sec:" + wsid, liveOwners);
  }
  var ungs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var u = 0; u < ungs.length; u++) {
    waveEnsureIn(ungs[u], 0, ungs[u].children.length, "wide:ung:" + u, liveOwners, true);
  }
  /* Remove waves whose owner no longer exists, including drift outside any
   * segment scanned above. */
  var allWaves = document.querySelectorAll("[" + WAVE_ATTR + "]");
  for (var w = 0; w < allWaves.length; w++) {
    var owner = allWaves[w].getAttribute("data-se-wave-owner");
    if (!owner || !liveOwners[owner]) allWaves[w].remove();
  }
}

/* Provide a visible head for the ungrouped fallback. Rail ranking gives it a
 * null section and tier zero; wide layout uses DOM order. It deliberately has
 * no data-sec-id, so it cannot be folded or colored as a real section. */
function syncUngroupedHeads() {
  /* The host can reuse a list when switching rail/wide. Remove plugin heads
   * from containers that are not valid in the current layout, but leave DOM
   * untouched during a transition with no valid container. */
  var railList0 = document.querySelector(".bt-side.bt-rail .bt-list");
  var allowed = [];
  if (railList0) {
    allowed.push(railList0);
  } else {
    var wideUngs0 = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
    for (var w0 = 0; w0 < wideUngs0.length; w0++) allowed.push(wideUngs0[w0]);
  }
  if (allowed.length) {
    var strays = document.querySelectorAll("[" + SE_UNG_HEAD_ATTR + "]");
    for (var s0 = 0; s0 < strays.length; s0++) {
      if (allowed.indexOf(strays[s0].parentNode) < 0) strays[s0].remove();
    }
  }
  var rail = railList0;
  if (rail) {
    var kids = rail.children, heads = [], idx, i;
    for (idx = 0; idx < kids.length; idx++) {
      if (rankHeadSecId(kids[idx]) != null) heads.push(idx);
    }
    var end = heads.length ? heads[0] : kids.length;
    var existing = null, firstRow = null;
    for (i = 0; i < end; i++) {
      var el = kids[i];
      if (el.hasAttribute && el.hasAttribute(SE_UNG_HEAD_ATTR)) { if (!existing) existing = el; continue; }
      if (!firstRow && rankRowButtonOf(el)) firstRow = el;
    }
    if (!existing) {
      existing = document.createElement("div");
      existing.className = "bt-rail-sec-div";
      existing.setAttribute("title", "未分组");
      existing.setAttribute(SE_UNG_HEAD_ATTR, "");
      var pill = document.createElement("span");
      pill.className = "bt-rail-sec-pill";
      existing.appendChild(pill);
    }
    for (i = 0; i < kids.length; i++) {
      if (kids[i] !== existing && kids[i].hasAttribute && kids[i].hasAttribute(SE_UNG_HEAD_ATTR)) kids[i].remove();
    }
    if (firstRow && existing.nextElementSibling !== firstRow) rail.insertBefore(existing, firstRow);
    else if (!firstRow && !existing.parentNode) rail.appendChild(existing);
  }
  var ungs = document.querySelectorAll(".bt-side:not(.bt-rail) .bt-sec-ungrouped");
  for (var u = 0; u < ungs.length; u++) {
    var ung = ungs[u], ek = ung.children, ex = null, fr = null, c;
    for (c = 0; c < ek.length; c++) {
      if (ek[c].hasAttribute && ek[c].hasAttribute(SE_UNG_HEAD_ATTR)) { if (!ex) ex = ek[c]; continue; }
      if (!fr && rankRowButtonOf(ek[c])) fr = ek[c];
    }
    if (!ex) {
      ex = document.createElement("div");
      ex.className = "bt-sec-head-wrap";
      ex.setAttribute(SE_UNG_HEAD_ATTR, "");
      var hd = document.createElement("div");
      hd.className = "bt-sec-head";
      var title = document.createElement("span");
      title.className = "bt-sec-title";
      title.textContent = "未分组";
      hd.appendChild(title);
      ex.appendChild(hd);
    }
    for (c = 0; c < ek.length; c++) {
      if (ek[c] !== ex && ek[c].hasAttribute && ek[c].hasAttribute(SE_UNG_HEAD_ATTR)) ek[c].remove();
    }
    if (fr && ex.nextElementSibling !== fr) ung.insertBefore(ex, fr);
    else if (!fr && !ex.parentNode) ung.appendChild(ex);
  }
}
