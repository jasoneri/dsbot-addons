// @segment: sec-agg
/* Aggregate unread, answer, and approval signals for folded sections. A
 * body-mounted layer places badges above the pill without reserving layout
 * space or being clipped by the roster's overflow container.
 *
 * Read the section roster from its React fiber and reuse the regular status
 * badge constructors. Do not infer state when the roster is unavailable.
 * Rows are keyed by data-se-agg-for because closest() cannot cross from the
 * body-mounted layer back to their source section.
 *
 * Positioning uses the pill's viewport rect, a stable offsetHeight during
 * scale animations, and the list's visible bounds. Scroll, resize, spring
 * events, and synchronization share one rAF queue. Each batch measures every
 * target before writing any style, avoiding interleaved layout reads/writes. */

/* Read the nearest roster within a bounded fiber walk. */
function seSecAggRosterOf(cluster) {
  try {
    var f = seMenuFiberOf(cluster);
    for (var d = 0; f && d < 3; d++) {
      var p = f.memoizedProps;
      if (p && p.roster && (p.roster.bots || p.roster.rooms)) return p.roster;
      f = f.return;
    }
  } catch (e) {}
  return null;
}

/* Build only the current section's direct bot and room entries. Host unread
 * and question signals use sessionId ?? id; bot approval uses bot.id, while
 * room approval uses room.id. Keep those identities separate and deduplicate
 * without merging two entities that happen to share a session id. */
function seSecAggParts(roster, secId) {
  var out = [];
  try {
    if (!roster || !secId) return out;
    var idx = seSecAggIndex(roster);
    var cached = idx ? idx.partsBySec.get(secId) : null;
    if (cached) return cached;
    var seen = Object.create(null);
    function push(botId, part, isRoom, roomId) {
      if (!part && !botId) return;
      var key = (botId || "") + "|" + (part || "") + (isRoom && roomId ? "|" + roomId : "");
      if (seen[key]) return;
      seen[key] = 1;
      out.push({
        botId: botId || null,
        part: part || botId,
        isRoom: !!isRoom,
        roomId: roomId || null
      });
    }
    var bots = roster.bots || [];
    for (var i = 0; i < bots.length; i++) {
      var b = bots[i];
      if (!b || b.sectionId !== secId) continue;
      if (b.id === roster.mainBotId) continue;
      push(b.id, b.sessionId || b.id, false, null);
    }
    var rooms = roster.rooms || [];
    for (var r = 0; r < rooms.length; r++) {
      var room = rooms[r];
      if (!room || room.sectionId !== secId) continue;
      if (!room.id) continue;
      push(null, room.sessionId || room.id, true, room.id);
    }
    if (idx) idx.partsBySec.set(secId, out);
  } catch (e) {}
  return out;
}

/* Cache roster indexes by object identity. Array lengths also invalidate the
 * cache to cover in-place additions/removals; the host normally supplies new
 * roster objects on render. Approval lookup becomes a Set membership check. */
var seSecAggIdxCache = typeof WeakMap === "function" ? new WeakMap() : null;

function seSecAggIndex(roster) {
  if (!roster) return null;
  var bots = roster.bots || [];
  var rooms = roster.rooms || [];
  var work = roster.work;
  var appr = work && Array.isArray(work.approvals) ? work.approvals : null;
  var apprLen = appr ? appr.length : -1;
  if (seSecAggIdxCache) {
    var hit = seSecAggIdxCache.get(roster);
    if (hit && hit.bots === bots && hit.botsLen === bots.length &&
        hit.rooms === rooms && hit.roomsLen === rooms.length &&
        hit.appr === appr && hit.apprLen === apprLen &&
        hit.mainBotId === roster.mainBotId) {
      return hit;
    }
  }
  var idx = {
    bots: bots, botsLen: bots.length,
    rooms: rooms, roomsLen: rooms.length,
    appr: appr, apprLen: apprLen,
    mainBotId: roster.mainBotId,
    partsBySec: new Map(),
    approvalBot: new Set(),
    approvalRoom: new Set()
  };
  if (appr) {
    for (var i = 0; i < appr.length; i++) {
      var e = appr[i];
      if (!e || e.answerable === false) continue;
      if (e.roomId !== undefined) { idx.approvalRoom.add(e.roomId); continue; }
      if (e.taskId === undefined) continue;
      idx.approvalBot.add(e.botId);
    }
  }
  if (seSecAggIdxCache) seSecAggIdxCache.set(roster, idx);
  return idx;
}

/* Mirror the host's bot approval sources: pending learning, secret/connector/
 * mail requests, and answerable bot work approvals keyed by bot.id. */
function seSecAggApproval(roster, botId) {
  try {
    if (!botId) return false;
    var learn = roster.learning ? roster.learning[botId] : null;
    if (learn && learn.length > 0) return true;
    var maps = [roster.secretRequests, roster.connectorRequests, roster.mailRequests];
    for (var i = 0; i < maps.length; i++) {
      var arr = maps[i] ? maps[i][botId] : null;
      if (!arr || !arr.length) continue;
      for (var j = 0; j < arr.length; j++) {
        if (arr[j] && arr[j].status === "pending") return true;
      }
    }
    var idx = seSecAggIndex(roster);
    if (idx && idx.approvalBot.has(botId)) return true;
  } catch (e) {}
  return false;
}

/* Room approvals use the room id, never the bot approval sources. */
function seSecAggRoomApproval(roster, roomId) {
  try {
    if (!roomId) return false;
    var idx = seSecAggIndex(roster);
    if (idx && idx.approvalRoom.has(roomId)) return true;
  } catch (e) {}
  return false;
}

/* Questions and views are the host's pending-answer sources. */
function seSecAggAsk(roster, part) {
  try {
    if (roster.questions && roster.questions[part] !== undefined) return true;
    if (roster.views && roster.views[part] !== undefined) return true;
  } catch (e) {}
  return false;
}

var SE_AGG_LAYER_CLASS = "se-agg-layer";
var SE_AGG_FOR_ATTR = "data-se-agg-for";
// The row bottom overlaps the pill edge by this fixed amount.
var SE_AGG_OVERLAP_PX = 4;

function seSecAggLayer() {
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
  if (!layer) {
    layer = document.createElement("div");
    setClassOnce(layer, SE_AGG_LAYER_CLASS);
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
}

/* Measure without writing. Hide badges for missing, zero-sized, or clipped
 * source pills because this layer cannot rely on the host list's overflow. */
function seSecAggMeasureRow(agg, pill, listRect) {
  if (!agg) return null;
  if (!pill || typeof pill.getBoundingClientRect !== "function") {
    return { agg: agg, hide: true };
  }
  var pr = pill.getBoundingClientRect();
  if (!pr.width && !pr.height) return { agg: agg, hide: true };
  if (listRect && !(pr.bottom > listRect.top && pr.top < listRect.bottom)) {
    return { agg: agg, hide: true };
  }
  var left = pr.left + 16;
  var top = pr.top - (agg.offsetHeight || 15) + SE_AGG_OVERLAP_PX;
  return { agg: agg, hide: false, left: left + "px", top: top + "px" };
}
/* Apply only changed styles in the separate write phase. */
function seSecAggPlaceRow(t) {
  if (!t || !t.agg) return;
  var agg = t.agg;
  if (t.hide) {
    if (agg.style.visibility !== "hidden") agg.style.visibility = "hidden";
    return;
  }
  if (agg.style.visibility !== "visible") agg.style.visibility = "visible";
  if (agg.style.left !== t.left) agg.style.left = t.left;
  if (agg.style.top !== t.top) agg.style.top = t.top;
}

/* Index current section pills once, then measure all badge rows before writing. */
function seSecAggPlaceAll() {
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
  if (!layer) return;
  var rows = layer.querySelectorAll(".se-sec-agg");
  if (!rows.length) return;
  var list = sidebarList();
  var lr = list && list.getBoundingClientRect ? list.getBoundingClientRect() : null;
  var pills = Object.create(null);
  var secs = document.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var s = 0; s < secs.length; s++) {
    var sid = secs[s].getAttribute("data-sec-id") || "";
    if (!sid || pills[sid]) continue;
    var p = secs[s].querySelector(".bt-rail-sec-pill");
    if (p) pills[sid] = p;
  }
  var targets = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var secId = row.getAttribute(SE_AGG_FOR_ATTR) || "";
    if (!secId) continue;
    targets.push({ row: row, pill: pills[secId] || null });
  }
  var plans = [];
  for (var t = 0; t < targets.length; t++) {
    plans.push(seSecAggMeasureRow(targets[t].row, targets[t].pill, lr));
  }
  for (var w = 0; w < plans.length; w++) seSecAggPlaceRow(plans[w]);
}

/* One shared frame queue follows scroll and the spring's changing geometry.
 * WAAPI events are mirrored by the spring layer because they are not native
 * CSS animation events; a time-bounded window covers missing event delivery. */
var seAggPlaceFrame = null;
var seAggAnimUntil = 0;

function seSecAggFrameTick() {
  seAggPlaceFrame = null;
  seSecAggPlaceAll();
  if (Date.now() < seAggAnimUntil) seSecAggSchedulePlace();
}

function seSecAggSchedulePlace() {
  if (seAggPlaceFrame !== null) return;
  if (typeof requestAnimationFrame === "function") {
    seAggPlaceFrame = requestAnimationFrame(seSecAggFrameTick);
  } else {
    seAggPlaceFrame = setTimeout(seSecAggFrameTick, 16);
  }
}

function seSecAggAnimWindow() {
  seAggAnimUntil = Date.now() + SE_SPRING_MS + 60;
  seSecAggSchedulePlace();
}
function seSecAggAnimEvent(e) {
  var name = e && e.animationName;
  if (name === "seSpringClose" || name === "seSpringOpen" ||
      name === "seSecAggFlyOut") seSecAggAnimWindow();
}

/* Track the live roster list and bind this module generation's event closures. */
var seAggScrollList = null;
var seAggDocBound = false;
function seSecAggBindEvents() {
  var list = sidebarList();
  if (list !== seAggScrollList) {
    if (seAggScrollList && seAggScrollList.removeEventListener) {
      seAggScrollList.removeEventListener("scroll", seSecAggSchedulePlace);
    }
    if (list && list.addEventListener) {
      list.addEventListener("scroll", seSecAggSchedulePlace, { passive: true });
    }
    seAggScrollList = list;
  }
  if (!seAggDocBound) {
    try {
      document.addEventListener("animationstart", seSecAggAnimEvent, true);
      document.addEventListener("scroll", seSecAggSchedulePlace, { capture: true, passive: true });
      window.addEventListener("resize", seSecAggSchedulePlace);
      seAggDocBound = true;
    } catch (e) {}
  }
}
function seSecAggUnbindEvents() {
  if (seAggScrollList && seAggScrollList.removeEventListener) {
    seAggScrollList.removeEventListener("scroll", seSecAggSchedulePlace);
  }
  seAggScrollList = null;
  if (seAggDocBound) {
    try {
      document.removeEventListener("animationstart", seSecAggAnimEvent, true);
      document.removeEventListener("scroll", seSecAggSchedulePlace, { capture: true });
      window.removeEventListener("resize", seSecAggSchedulePlace);
    } catch (e) {}
    seAggDocBound = false;
  }
  if (seAggPlaceFrame !== null) {
    if (typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(seAggPlaceFrame); } catch (e0) {}
    } else { clearTimeout(seAggPlaceFrame); }
    seAggPlaceFrame = null;
  }
  seAggAnimUntil = 0;
}

function syncSecAgg() {
  var secs = document.querySelectorAll(".bt-rail-sec[data-sec-id]");
  var marks = readUnreadMarksSnap();
  var hiddenSet = seFocusReadHiddenSet();
  // The aggregate badge exists for folded sections, so its unread bit must not
  // be gated by the collapsed-section unread switch; that switch still governs
  // the row-level unread badges. Passing false keeps showSecAggUnread true.
  // Reuse any existing layer so reconciliation does not duplicate its rows.
  var layer = document.querySelector("body > ." + SE_AGG_LAYER_CLASS) || null;
  var kept = Object.create(null);
  var aggListRect;
  var aggListRectDone = false;
  var newRows = [];
  for (var i = 0; i < secs.length; i++) {
    var sec = secs[i];
    var secId = sec.getAttribute("data-sec-id") || "";
    if (!secId || hiddenSet[secId]) continue;
    var div = sec.querySelector(".bt-rail-sec-div");
    var pill = div ? div.querySelector(".bt-rail-sec-pill") : null;
    var cluster = sec.querySelector(".bt-rail-folder .bt-cluster");
    // A partially mounted folded section is not ready to render.
    if (!pill || !cluster) continue;
    var agg = layer && layer.querySelector(
      '.se-sec-agg[' + SE_AGG_FOR_ATTR + '="' + secId + '"]');
    var roster = seSecAggRosterOf(cluster);
    if (!roster) continue;
    var parts = seSecAggParts(roster, secId);
    var focusState = seFocusCompute({
      suppressUnread: false,
      isCollapsed: true,
      secId: secId,
    });
    var hasU = false, hasA = false, hasP = false;
    for (var k = 0; k < parts.length; k++) {
      var it = parts[k];
      if (!focusState.showSecAggUnread) {
        hasU = false;
      } else if (!hasU && it.part && marks.has(it.part)) {
        hasU = true;
      }
      if (!hasA && seSecAggAsk(roster, it.part)) hasA = true;
      if (!hasP && (it.isRoom
        ? seSecAggRoomApproval(roster, it.roomId)
        : seSecAggApproval(roster, it.botId))) hasP = true;
      if ((hasU || !focusState.showSecAggUnread) && hasA && hasP) break;
    }
    var sig = (hasU ? "1" : "0") + (hasA ? "1" : "0") + (hasP ? "1" : "0");
    if (sig === "000") continue;
    if (!layer) layer = seSecAggLayer();
    kept[secId] = 1;
    var aggNew = false;
    if (!agg) {
      agg = document.createElement("span");
      setClassOnce(agg, "se-sec-agg");
      agg.setAttribute("aria-hidden", "true");
      setAttrOnce(agg, SE_AGG_FOR_ATTR, secId);
      layer.appendChild(agg);
      aggNew = true;
    }
    // Preserve an unchanged row so its entry animation does not restart.
    if (agg.getAttribute("data-se-agg") !== sig) {
      setAttrOnce(agg, "data-se-agg", sig);
      setAttrOnce(agg, "data-se-count", String((hasU ? 1 : 0) + (hasA ? 1 : 0) + (hasP ? 1 : 0)));
      while (agg.firstChild) agg.removeChild(agg.firstChild);
      if (hasU) agg.appendChild(buildUnreadBadge());
      if (hasA) {
        var askBtn = buildAskBadge();
        seAskIconPaint(askBtn, "answer");
        agg.appendChild(askBtn);
      }
      if (hasP) {
        var appBtn = buildAskBadge();
        seAskIconPaint(appBtn, "approval");
        appBtn.classList.add("bt-approval-btn");
        agg.appendChild(appBtn);
      }
    }
    if (aggNew) newRows.push({ row: agg, pill: pill });
  }
  /* Reconcile by section id, not ancestry, because the layer is under body.
   * This also removes any legacy rows attached outside the layer. */
  var rows = document.querySelectorAll(".se-sec-agg");
  for (var s = 0; s < rows.length; s++) {
    var el = rows[s];
    var owner = el.getAttribute(SE_AGG_FOR_ATTR) || "";
    if (!owner || !kept[owner]) {
      if (el.parentNode) el.parentNode.removeChild(el);
    }
  }
  if (layer) {
    var lrows = layer.querySelectorAll(".se-sec-agg");
    if (!lrows.length) {
      seSecAggUnbindEvents();
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }
  } else {
    var layerNow = document.querySelector("body > ." + SE_AGG_LAYER_CLASS);
    if (layerNow && !layerNow.querySelector(".se-sec-agg")) {
      seSecAggUnbindEvents();
      if (layerNow.parentNode) layerNow.parentNode.removeChild(layerNow);
    }
  }
  /* Rebind after reconciliation because the live list and HMR generation can
   * change independently of the layer node. Position new rows synchronously to
   * avoid a frame at the document origin; full placement shares the rAF queue. */
  if (document.querySelector("body > ." + SE_AGG_LAYER_CLASS)) {
    seSecAggBindEvents();
    var newPlans = [];
    for (var n = 0; n < newRows.length; n++) {
      if (!aggListRectDone) {
        var liveList = sidebarList();
        aggListRect = liveList && liveList.getBoundingClientRect
          ? liveList.getBoundingClientRect() : null;
        aggListRectDone = true;
      }
      newPlans.push(
        seSecAggMeasureRow(newRows[n].row, newRows[n].pill, aggListRect));
    }
    for (var w2 = 0; w2 < newPlans.length; w2++) seSecAggPlaceRow(newPlans[w2]);
    seSecAggSchedulePlace();
  }
}
