// @segment: focus-float
/* ---- 群聊 Focus 浮层（focus-float）· v1-rev2 --------------------------------
 * 1) 仅在群聊（kind === "room"）右键菜单新增「提取到 Focus 浮层 / 从 Focus 浮层移回」；
 * 2) 浮层挂 document.body（position:fixed; z-index:28; top:50% translateY(-50%)），
 *    left = .bt-leftcol rect.right + 10（data-leaving 窗口及侧栏 hidden 态锁 10px）；
 * 3) 绝不物理搬移宿主 React 节点：原行打 data-se-ff-extracted="true" + display:none，
 *    syncPills 同步过滤；
 * 4) 侧栏 hidden 态保活：直接无参调用父级包装 fiber 的 entry.inject() 绕过
 *    renderer 的 runInject/bindInjectSources，取 hooks.roster.getSnapshot() 与 actions。
 */
var SE_FOCUS_FLOAT_ENABLED_KEY = "dsh-sidebar-enhance:focus-float-enabled";
var SE_FOCUS_FLOAT_ROOMS_KEY = "dsh-sidebar-enhance:focus-float-rooms";
/* 两个设置项（用户 2026-11-30 23:18）：
 * - Y 坐标：浮层期望中心的视口高度百分比，10%~90%；
 * - 最大高度：浮层高度上限的视口高度百分比，10%~90%（不是常驻高度）。
 * 实际高度跟随条目数量自然增长，少群组时不出现空洞；二者合体后展示框必须整体
 * 落在 [10%, 90%] 视口带内：h = min(内容高, maxH, 0.8H)，top = clamp(y*H - h/2, 0.1H, 0.9H - h)。
 */
var SE_FOCUS_FLOAT_HEIGHT_KEY = "dsh-sidebar-enhance:focus-float-height";
var SE_FOCUS_FLOAT_HEIGHT_DEFAULT = 70;
var SE_FOCUS_FLOAT_HEIGHT_MIN = 10;
var SE_FOCUS_FLOAT_HEIGHT_MAX = 90;
var SE_FOCUS_FLOAT_Y_KEY = "dsh-sidebar-enhance:focus-float-y";
var SE_FOCUS_FLOAT_Y_DEFAULT = 50;
var SE_FOCUS_FLOAT_Y_MIN = 10;
var SE_FOCUS_FLOAT_Y_MAX = 90;
var SE_FF_BAND_MIN = 10;
var SE_FF_BAND_MAX = 90;
var SE_FOCUS_FLOAT_EVENT = "dsh-sidebar-enhance:focus-float-change";
var SE_FF_ROOM_ITEM_ATTR = "data-se-room-item";
var SE_FF_ROW_ATTR = "data-se-ff-row";
var SE_FF_GAP = 10;

var seFfCachedRoomsRaw = null;
var seFfCachedRooms = [];
var seFfEl = null;
var seFfLeftCol = null;
var seFfResizeObs = null;
var seFfResizeBound = false;
var seFfSlideRaf = 0;
var seFfLastLeft = null;
var SE_FF_DRAG_EDGE_MIN = 8;
var SE_FF_DRAGGING_ATTR = "data-se-ff-dragging";
var seFfDragState = null;
var seFfMetaCache = Object.create(null);
var seFfHostCache = {
  entry: null,
  rosterSource: null,
  actions: null,
  unsub: null,
  debuggedMiss: false
};

function seFocusFloatReadEnabled() {
  try {
    if (typeof localStorage === "undefined") return true;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_ENABLED_KEY);
    return raw === null ? true : raw !== "0";
  } catch (e) {
    return true;
  }
}

function seFocusFloatWriteEnabled(on) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_ENABLED_KEY, on ? "1" : "0");
    }
  } catch (e) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { enabled: !!on } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_ENABLED_KEY, !!on);
}

function seFocusFloatClampHeight(raw) {
  var n = Number(raw);
  if (!isFinite(n)) return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  var r = Math.round(n);
  if (r < SE_FOCUS_FLOAT_HEIGHT_MIN) return SE_FOCUS_FLOAT_HEIGHT_MIN;
  if (r > SE_FOCUS_FLOAT_HEIGHT_MAX) return SE_FOCUS_FLOAT_HEIGHT_MAX;
  return r;
}

function seFocusFloatReadHeight() {
  try {
    if (typeof localStorage === "undefined") return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_HEIGHT_KEY);
    if (raw === null || raw === "") {
      localStorage.setItem(SE_FOCUS_FLOAT_HEIGHT_KEY, String(SE_FOCUS_FLOAT_HEIGHT_DEFAULT));
      return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
    }
    return seFocusFloatClampHeight(raw);
  } catch (e) {
    return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  }
}

function seFocusFloatClampY(raw) {
  var n = Number(raw);
  if (!isFinite(n)) return SE_FOCUS_FLOAT_Y_DEFAULT;
  var r = Math.round(n);
  if (r < SE_FOCUS_FLOAT_Y_MIN) return SE_FOCUS_FLOAT_Y_MIN;
  if (r > SE_FOCUS_FLOAT_Y_MAX) return SE_FOCUS_FLOAT_Y_MAX;
  return r;
}

function seFocusFloatReadY() {
  try {
    if (typeof localStorage === "undefined") return SE_FOCUS_FLOAT_Y_DEFAULT;
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_Y_KEY);
    if (raw === null || raw === "") {
      localStorage.setItem(SE_FOCUS_FLOAT_Y_KEY, String(SE_FOCUS_FLOAT_Y_DEFAULT));
      return SE_FOCUS_FLOAT_Y_DEFAULT;
    }
    return seFocusFloatClampY(raw);
  } catch (e) {
    return SE_FOCUS_FLOAT_Y_DEFAULT;
  }
}

function seFocusFloatWriteY(pct) {
  var val = seFocusFloatClampY(pct);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_Y_KEY, String(val));
    }
  } catch (e) {}
  try {
    seFfLayout();
    seFfPlacePills();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { seFfPlacePills(); });
    }
  } catch (e1) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { yPct: val } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_Y_KEY, val);
  return val;
}

function seFfApplyHeight(layer) {
  var target = layer || seFfEl;
  if (!target) return SE_FOCUS_FLOAT_HEIGHT_DEFAULT;
  var pct = seFocusFloatReadHeight();
  var yPct = seFocusFloatReadY();
  try {
    if (target.style.getPropertyValue("--se-ff-height-pct") !== String(pct)) {
      target.style.setProperty("--se-ff-height-pct", String(pct));
    }
    target.setAttribute("data-se-ff-height-pct", String(pct));
    if (!seFfDragState) target.setAttribute("data-se-ff-y-pct", String(yPct));
  } catch (e) {}
  try { seFfLayout(); } catch (eL) {}
  return pct;
}

function seFocusFloatWriteHeight(pct) {
  var val = seFocusFloatClampHeight(pct);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_HEIGHT_KEY, String(val));
    }
  } catch (e) {}
  try {
    seFfApplyHeight(seFfEl);
    seFfPlacePills();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(function () { seFfPlacePills(); });
    }
  } catch (e1) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { heightPct: val } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_HEIGHT_KEY, val);
  return val;
}

function seFocusFloatNormalizeIds(raw) {
  var arr = raw;
  if (typeof raw === "string") {
    try { arr = JSON.parse(raw); } catch (e) { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  var out = [];
  var seen = Object.create(null);
  for (var i = 0; i < arr.length; i++) {
    var id = arr[i] == null ? "" : String(arr[i]).trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  return out;
}

function seFocusFloatReadRooms() {
  try {
    if (typeof localStorage === "undefined") return [];
    var raw = localStorage.getItem(SE_FOCUS_FLOAT_ROOMS_KEY);
    if (raw === seFfCachedRoomsRaw) return seFfCachedRooms.slice();
    var parsed = seFocusFloatNormalizeIds(raw);
    seFfCachedRoomsRaw = raw;
    seFfCachedRooms = parsed;
    return parsed.slice();
  } catch (e) {
    return [];
  }
}

function seFocusFloatWriteRooms(ids) {
  var norm = seFocusFloatNormalizeIds(ids);
  var raw = JSON.stringify(norm);
  seFfCachedRoomsRaw = raw;
  seFfCachedRooms = norm.slice();
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_FOCUS_FLOAT_ROOMS_KEY, raw);
    }
  } catch (e) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { rooms: norm.slice() } }));
    }
  } catch (e2) {}
  seSettingPush(SE_FOCUS_FLOAT_ROOMS_KEY, norm.slice());
  return norm;
}

function seFocusFloatHas(roomId) {
  if (!roomId) return false;
  var id = String(roomId);
  var list = seFocusFloatReadRooms();
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) return true;
  }
  return false;
}

function seFocusFloatExtract(roomId) {
  if (!roomId) return false;
  var id = String(roomId).trim();
  if (!id) return false;
  var list = seFocusFloatReadRooms();
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) return false;
  }
  list.push(id);
  seFocusFloatWriteRooms(list);
  return true;
}

function seFocusFloatRestore(roomId) {
  if (!roomId) return false;
  var id = String(roomId).trim();
  var list = seFocusFloatReadRooms();
  var next = [];
  var changed = false;
  for (var i = 0; i < list.length; i++) {
    if (list[i] === id) { changed = true; continue; }
    next.push(list[i]);
  }
  if (changed) seFocusFloatWriteRooms(next);
  return changed;
}

function seFocusFloatRestoreAll() {
  var list = seFocusFloatReadRooms();
  if (!list.length) return false;
  seFocusFloatWriteRooms([]);
  return true;
}

/* ---- 宿主 actions 与 hooks.roster 解析（k3 ①② 约束）----------------------- */
function seFfUnsubRoster() {
  try {
    if (typeof seFfHostCache.unsub === "function") seFfHostCache.unsub();
  } catch (e) {}
  seFfHostCache.unsub = null;
}

function seFfValidRosterSnap(r) {
  return !!(r && typeof r === "object" && (r.roomsById || Array.isArray(r.rooms)));
}

function seFfResolveHost() {
  try {
    if (seFfHostCache.rosterSource && typeof seFfHostCache.rosterSource.getSnapshot === "function") {
      var cachedSnap = seFfHostCache.rosterSource.getSnapshot();
      if (seFfValidRosterSnap(cachedSnap) && seFfHostCache.actions) {
        return { actions: seFfHostCache.actions, roster: cachedSnap };
      }
    }
  } catch (eCache) {
    seFfHostCache.rosterSource = null;
    seFfUnsubRoster();
  }

  var anchors = [];
  try {
    var toggle = document.querySelector(".bt-title-toggle");
    if (toggle) anchors.push(toggle);
    var head = document.querySelector(".bt-head, .bt-pill");
    if (head) anchors.push(head);
    var row = document.querySelector(".bt-leftcol .bt-row");
    if (row) anchors.push(row);
  } catch (eQ) {}

  var foundActions = seFfHostCache.actions || null;
  for (var ai = 0; ai < anchors.length; ai++) {
    var f = typeof seMenuFiberOf === "function" ? seMenuFiberOf(anchors[ai]) : null;
    var depth = 0;
    while (f && depth++ < 80) {
      try {
        var p = f.memoizedProps;
        if (p) {
          if (!foundActions && p.actions && typeof p.actions.openSession === "function") {
            foundActions = p.actions;
          }
          /* k3 ②：锚点只认 memoizedProps?.entry?.inject 形状，不认组件名；
           * k3 ①：直接无参调用 entry.inject() 绕过 runInject/bindInjectSources，
           * 否则 hooks.roster 会被剥成 useRoster Hook。 */
          if (p.entry && typeof p.entry.inject === "function") {
            var inj = null;
            try { inj = p.entry.inject(); } catch (eInj) { inj = null; }
            if (inj) {
              if (!foundActions && inj.actions && typeof inj.actions.openSession === "function") {
                foundActions = inj.actions;
              }
              var rs = inj.hooks && inj.hooks.roster;
              if (rs && typeof rs.getSnapshot === "function") {
                var snap = rs.getSnapshot();
                if (seFfValidRosterSnap(snap)) {
                  seFfHostCache.entry = p.entry;
                  seFfHostCache.rosterSource = rs;
                  seFfHostCache.actions = foundActions;
                  seFfHostCache.debuggedMiss = false;
                  seFfUnsubRoster();
                  if (typeof rs.subscribe === "function") {
                    try {
                      seFfHostCache.unsub = rs.subscribe(function () {
                        try { syncFocusFloat(); } catch (eSub) {}
                      });
                    } catch (eSubReg) {}
                  }
                  return { actions: foundActions, roster: snap };
                }
              }
            }
          }
        }
      } catch (eWalk) {}
      try { f = f.return; } catch (eRet) { break; }
    }
  }

  /* 第二方案（降级兜底）：扫描主聊天区会话流节点 fiber 的 p.roster 或 memoizedState。 */
  try {
    var streamAnchors = document.querySelectorAll(".bt-chat-rows, .bt-main, [data-msg-id]");
    for (var si = 0; si < streamAnchors.length && si < 6; si++) {
      var sf = typeof seMenuFiberOf === "function" ? seMenuFiberOf(streamAnchors[si]) : null;
      var sd = 0;
      while (sf && sd++ < 60) {
        try {
          var sp = sf.memoizedProps;
          if (sp) {
            if (!foundActions && sp.actions && typeof sp.actions.openSession === "function") {
              foundActions = sp.actions;
            }
            if (seFfValidRosterSnap(sp.roster)) {
              seFfHostCache.actions = foundActions;
              return { actions: foundActions, roster: sp.roster };
            }
          }
          var ms = sf.memoizedState;
          var mc = 0;
          while (ms && mc++ < 16) {
            var val = ms.memoizedState;
            if (val && typeof val === "object" && seFfValidRosterSnap(val.current || val)) {
              seFfHostCache.actions = foundActions;
              return { actions: foundActions, roster: val.current || val };
            }
            ms = ms.next;
          }
        } catch (eS) {}
        try { sf = sf.return; } catch (eSr) { break; }
      }
    }
  } catch (eStream) {}

  if (foundActions) seFfHostCache.actions = foundActions;
  if (!seFfHostCache.debuggedMiss) {
    seFfHostCache.debuggedMiss = true;
    try {
      console.debug("[sidebar-enhance] focus-float: unable to resolve entry.inject().hooks.roster");
    } catch (eLog) {}
  }
  return null;
}

/* ---- 群聊元数据提取与兜底缓存 -------------------------------------------- */
function seFfFindRoomInRoster(roster, roomId) {
  if (!roster || !roomId) return null;
  if (roster.roomsById && roster.roomsById[roomId]) return roster.roomsById[roomId];
  if (Array.isArray(roster.rooms)) {
    for (var i = 0; i < roster.rooms.length; i++) {
      var r = roster.rooms[i];
      if (r && r.id === roomId) return r;
    }
  }
  return null;
}

function seFfHasRoomTruth(roster) {
  if (!roster) return false;
  if (roster.roomsById && typeof roster.roomsById === "object") return true;
  if (Array.isArray(roster.rooms)) return true;
  return false;
}

var seFfCollapsedSecs = Object.create(null);
var seFfStructKey = "";
var seFfRowMap = new Map();
var seFfListEl = null;
var seFfScrollBound = null;
var seFfMaskSeq = 0;

function seFfFallbackSeats(count, frame) {
  if (count <= 1) return [[0, 0, frame]];
  if (count === 2) return [[0, 0, frame * 2 / 3], [frame / 3, frame / 3, frame * 2 / 3]];
  if (count === 3) {
    var sz = frame * 5 / 9;
    var rest = frame - sz;
    return [[rest / 2, 0, sz], [0, rest, sz], [rest, rest, sz]];
  }
  var half = frame / 2;
  return [[0, 0, half], [half, 0, half], [0, half, half], [half, half, half]];
}

function seFfSectionColorCss(sec) {
  if (!sec || !sec.id) return "";
  try {
    var snap = typeof seColorReadSnap === "function" ? seColorReadSnap() : null;
    if (snap && snap[sec.id]) return snap[sec.id];
  } catch (e0) {}
  var c = sec.color || "";
  if (!c) return "";
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (/^[a-z0-9-]+$/i.test(c)) return "var(--bt-ink-" + c + ")";
  return "";
}

function seFfScalePxAttr(style, prop, ratio) {
  var raw = style[prop];
  if (!raw || raw.indexOf("px") === -1) return;
  var n = parseFloat(raw);
  if (isFinite(n) && n > 0) {
    style[prop] = (Math.round(n * ratio * 100) / 100) + "px";
  }
}

function seFfRewriteMaskIds(root, roomId) {
  try {
    var masks = root.querySelectorAll("mask[id]");
    if (!masks.length) return;
    var prefix = "se-ff-" + String(roomId).replace(/[^a-zA-Z0-9_-]/g, "") + "-";
    for (var i = 0; i < masks.length; i++) {
      var oldId = masks[i].getAttribute("id");
      if (!oldId) continue;
      var newId = prefix + i;
      masks[i].setAttribute("id", newId);
      var refs = root.querySelectorAll('[mask="url(#' + oldId.replace(/"/g, '\\"') + ')"]');
      for (var j = 0; j < refs.length; j++) {
        refs[j].setAttribute("mask", "url(#" + newId + ")");
      }
    }
  } catch (e) {}
}

function seFfCloneLiveAvatarHtml(liveRow, roomId) {
  try {
    if (!liveRow) return "";
    var src = liveRow.querySelector(":scope > .bt-cluster") || liveRow.querySelector(":scope > .bt-mark");
    if (!src) return "";
    var clone = src.cloneNode(true);
    var curW = parseFloat(clone.style && clone.style.width) || 0;
    if (!curW && liveRow.closest && liveRow.closest(".bt-side:not(.bt-rail)")) curW = 36;
    if (curW > 0 && Math.abs(curW - 44) > 0.5) {
      var ratio = 44 / curW;
      clone.style.width = "44px";
      clone.style.height = "44px";
      if (clone.style.getPropertyValue && clone.style.getPropertyValue("--bt-size")) {
        clone.style.setProperty("--bt-size", "44px");
      }
      var marks = clone.classList && clone.classList.contains("bt-cluster")
        ? clone.querySelectorAll(".bt-mark")
        : [];
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        seFfScalePxAttr(m.style, "left", ratio);
        seFfScalePxAttr(m.style, "top", ratio);
        seFfScalePxAttr(m.style, "width", ratio);
        seFfScalePxAttr(m.style, "height", ratio);
        if (m.style.getPropertyValue && m.style.getPropertyValue("--bt-size")) {
          var bs = parseFloat(m.style.getPropertyValue("--bt-size"));
          if (isFinite(bs) && bs > 0) m.style.setProperty("--bt-size", (Math.round(bs * ratio * 100) / 100) + "px");
        }
      }
    }
    if (clone.tagName) {
      clone.removeAttribute("data-live");
      clone.removeAttribute("data-poke");
    }
    var innerMarks = clone.querySelectorAll("[data-live], [data-poke]");
    for (var k = 0; k < innerMarks.length; k++) {
      innerMarks[k].removeAttribute("data-live");
      innerMarks[k].removeAttribute("data-poke");
    }
    seFfRewriteMaskIds(clone, roomId);
    return clone.outerHTML || "";
  } catch (e) {
    return "";
  }
}

function seFfCaptureMetaFromDom(roomId) {
  try {
    var row = document.querySelector('.bt-leftcol .bt-row[data-room-id="' + roomId.replace(/"/g, '\\"') + '"]');
    if (!row) return null;
    var titleEl = row.querySelector(".bt-row-title");
    var name = row.getAttribute("title") || (titleEl && titleEl.textContent) || "";
    var aria = row.getAttribute("aria-label") || "";
    if (!name && aria) name = aria.split(", ")[0] || "";
    var img = row.querySelector("img.bt-mark-img");
    var avatarSrc = img ? (img.getAttribute("src") || "") : "";
    var avatarHtml = seFfCloneLiveAvatarHtml(row, roomId);
    var pinned = !!row.querySelector(".bt-pin");
    var working = typeof isWorkingRow === "function" ? isWorkingRow(row) : !!row.querySelector(".bt-badge-working");
    var waitKind = row.querySelector(".bt-unread-wait, .bt-dot-wait") ? "wait" : "";
    var unread = !!(row.querySelector(".bt-unread:not(.bt-unread-wait)") ||
                    (row.querySelector(".bt-dot") && !row.querySelector(".bt-dot-wait")));
    if (!unread && typeof hasUnreadLabel === "function" && hasUnreadLabel(row)) unread = true;
    var ask = typeof askStatus === "function" ? askStatus(row) : { state: "none", label: "" };
    var active = row.getAttribute("aria-current") === "page";
    var prev = seFfMetaCache[roomId];
    var meta = {
      id: roomId,
      name: name || (prev && prev.name) || roomId,
      ariaLabel: aria || (prev && prev.ariaLabel) || name || roomId,
      avatarSrc: avatarSrc || (prev && prev.avatarSrc) || "",
      avatarHtml: avatarHtml || (prev && prev.avatarHtml) || "",
      pinned: pinned,
      unread: unread,
      waitKind: waitKind,
      working: working,
      ask: ask,
      active: active,
      sectionId: (prev && prev.sectionId) || null,
      sectionName: (prev && prev.sectionName) || "",
      sectionInk: (prev && prev.sectionInk) || "",
      sectionOrder: (prev && typeof prev.sectionOrder === "number") ? prev.sectionOrder : 9999,
      members: (prev && prev.members) || []
    };
    seFfMetaCache[roomId] = meta;
    return meta;
  } catch (e) {
    return null;
  }
}

function seFfBuildRoomMeta(roomId, host) {
  var domMeta = seFfCaptureMetaFromDom(roomId);
  var cached = seFfMetaCache[roomId];
  var roster = host && host.roster;
  var room = seFfFindRoomInRoster(roster, roomId);
  if (room) {
    var active = false;
    try {
      var activeId = roster.activeId || roster.currentId || roster.selectedId || roster.activeRoomId || "";
      var activeSess = roster.activeSessionId || roster.currentSessionId || "";
      active = !!(
        room.active ||
        (activeId && activeId === roomId) ||
        (activeSess && room.sessionId && activeSess === room.sessionId) ||
        (domMeta && domMeta.active)
      );
    } catch (eA) {}
    var unread = !!(room.unread || room.hasUnread || (room.unreadCount > 0));
    if (!unread && roster.unreadById && roster.unreadById[roomId]) unread = true;
    try {
      var uMarks = typeof readUnreadMarksSnap === "function" ? readUnreadMarksSnap() : null;
      if (!unread && uMarks && (uMarks.has(room.sessionId || roomId) || uMarks.has(roomId))) unread = true;
    } catch (eUm) {}
    var waitKind = "";
    if (room.waiting || room.needsApproval || room.hasQuestion) waitKind = "wait";
    if (!waitKind && domMeta && domMeta.waitKind) waitKind = domMeta.waitKind;
    var secId = room.sectionId || null;
    var secName = "";
    var secInk = "";
    var secOrder = 9999;
    if (secId && Array.isArray(roster.sections)) {
      for (var si = 0; si < roster.sections.length; si++) {
        var sec = roster.sections[si];
        if (sec && sec.id === secId) {
          secName = sec.name || "";
          secInk = seFfSectionColorCss(sec);
          secOrder = si;
          break;
        }
      }
    }
    var avatarSrc = room.avatarUrl || (room.avatar && room.avatar.image) || room.iconUrl ||
      (domMeta ? domMeta.avatarSrc : (cached ? cached.avatarSrc : "")) || "";
    var meta = {
      id: roomId,
      name: room.name || room.title || (domMeta && domMeta.name) || (cached && cached.name) || roomId,
      ariaLabel: (domMeta && domMeta.ariaLabel) || room.name || roomId,
      avatarSrc: avatarSrc,
      avatarHtml: (domMeta && domMeta.avatarHtml) || (cached && cached.avatarHtml) || "",
      pinned: !!(room.pinned || (domMeta && domMeta.pinned)),
      unread: unread || (domMeta ? domMeta.unread : false),
      waitKind: waitKind,
      working: domMeta ? domMeta.working : !!(cached && cached.working),
      ask: (domMeta && domMeta.ask) || (cached && cached.ask) || { state: "none", label: "" },
      active: active,
      sectionId: secId,
      sectionName: secName,
      sectionInk: secInk,
      sectionOrder: secOrder,
      members: Array.isArray(room.members) ? room.members.slice() : ((cached && cached.members) || [])
    };
    seFfMetaCache[roomId] = meta;
    return meta;
  }
  if (domMeta) return domMeta;
  if (cached) return cached;
  return {
    id: roomId,
    name: roomId,
    ariaLabel: roomId,
    avatarSrc: "",
    avatarHtml: "",
    pinned: false,
    unread: false,
    waitKind: "",
    working: false,
    ask: { state: "none", label: "" },
    active: false,
    sectionId: null,
    sectionName: "",
    sectionInk: "",
    sectionOrder: 9999,
    members: []
  };
}

/* ---- 浮层图标与 DOM 构造 -------------------------------------------------- */
function seFfFloatIconSvg() {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var rect1 = document.createElementNS(NS, "rect");
  rect1.setAttribute("x", "2");
  rect1.setAttribute("y", "2.5");
  rect1.setAttribute("width", "12");
  rect1.setAttribute("height", "11");
  rect1.setAttribute("rx", "2");
  rect1.setAttribute("stroke", "currentColor");
  rect1.setAttribute("stroke-width", "1.3");
  svg.appendChild(rect1);
  var rect2 = document.createElementNS(NS, "rect");
  rect2.setAttribute("x", "8");
  rect2.setAttribute("y", "5");
  rect2.setAttribute("width", "4.5");
  rect2.setAttribute("height", "6");
  rect2.setAttribute("rx", "1");
  rect2.setAttribute("fill", "currentColor");
  svg.appendChild(rect2);
  return svg;
}

function seFfReturnIconSvg() {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  var p = document.createElementNS(NS, "path");
  p.setAttribute("d", "M6.5 4L2.5 8l4 4M3 8h7.5a3 3 0 0 1 0 6H9");
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "1.5");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  svg.appendChild(p);
  return svg;
}

function seFfMakeAvatar(meta, host) {
  if (meta.avatarHtml) {
    var box = document.createElement("div");
    box.innerHTML = meta.avatarHtml;
    var cloned = box.firstElementChild;
    if (cloned) return cloned;
  }
  var members = meta.members || [];
  var byId = host && host.roster && host.roster.byId ? host.roster.byId : {};
  if (members.length > 0) {
    var shown = members.slice(0, 4);
    var cluster = document.createElement("span");
    cluster.className = "bt-cluster";
    cluster.style.width = "44px";
    cluster.style.height = "44px";
    var seats = seFfFallbackSeats(shown.length, 44);
    for (var i = 0; i < shown.length; i++) {
      var bid = shown[i];
      var bot = byId[bid];
      var seat = seats[i] || [0, 0, 44];
      var m = document.createElement("span");
      m.className = "bt-mark se-ff-fallback-mark";
      m.style.left = seat[0] + "px";
      m.style.top = seat[1] + "px";
      m.style.width = seat[2] + "px";
      m.style.height = seat[2] + "px";
      m.style.fontSize = Math.max(9, Math.round(seat[2] * 0.44)) + "px";
      var imgUrl = bot && bot.avatar && bot.avatar.image;
      if (imgUrl) {
        var bimg = document.createElement("img");
        bimg.className = "bt-mark-img";
        bimg.src = imgUrl;
        bimg.alt = "";
        m.appendChild(bimg);
      } else {
        var bColor = (bot && bot.avatar && bot.avatar.color) || (bot && bot.color) || "";
        if (bColor && /^#[0-9a-f]{3,8}$/i.test(bColor)) m.style.background = bColor;
        else if (bColor && /^[a-z0-9-]+$/i.test(bColor)) m.style.background = "var(--bt-ink-" + bColor + ", var(--bt-accent))";
        m.textContent = ((bot && bot.name) || bid || "?").trim().slice(0, 1).toUpperCase();
      }
      cluster.appendChild(m);
    }
    return cluster;
  }
  var mark = document.createElement("span");
  mark.className = "bt-mark se-ff-fallback-mark";
  mark.style.width = "44px";
  mark.style.height = "44px";
  if (meta.avatarSrc) {
    var img = document.createElement("img");
    img.className = "bt-mark-img";
    img.src = meta.avatarSrc;
    img.alt = "";
    mark.appendChild(img);
    return mark;
  }
  mark.textContent = (meta.name || "?").trim().slice(0, 1).toUpperCase();
  return mark;
}

/* ---- 浮层定位与 ResizeObserver（k3 ③④ 约束）------------------------------ */
function seFfCancelSlideRaf() {
  if (seFfSlideRaf && typeof cancelAnimationFrame === "function") {
    try { cancelAnimationFrame(seFfSlideRaf); } catch (e) {}
  }
  seFfSlideRaf = 0;
}

function seFfAttachLeftColObserver(col) {
  if (col === seFfLeftCol) return;
  try {
    if (seFfResizeObs) seFfResizeObs.disconnect();
  } catch (e) {}
  seFfResizeObs = null;
  seFfLeftCol = col || null;
  if (!col || typeof ResizeObserver !== "function") return;
  try {
    seFfResizeObs = new ResizeObserver(function () {
      seFfPosition();
    });
    seFfResizeObs.observe(col);
  } catch (e2) {
    seFfResizeObs = null;
  }
}

function seFfPosition() {
  if (seFfDragState) return;
  if (!seFfEl || !seFfEl.isConnected) return;
  var col = null;
  try { col = document.querySelector(".bt-leftcol"); } catch (e) {}
  seFfAttachLeftColObserver(col);
  var isLeaving = !!(col && col.hasAttribute("data-leaving"));
  var anchorRight = 0;
  /* k3 ④：data-leaving 窗口及侧栏卸载后 left 锁 10px，不跟随负的 rect.right。 */
  if (col && col.isConnected && !isLeaving) {
    try {
      var rect = col.getBoundingClientRect();
      anchorRight = Math.max(0, rect.right);
    } catch (eR) {
      anchorRight = 0;
    }
  }
  var leftPx = Math.round(anchorRight + SE_FF_GAP) + "px";
  if (seFfLastLeft !== leftPx) {
    seFfEl.style.left = leftPx;
    try { seFfEl.style.setProperty("--se-ff-left", leftPx); } catch (eV) {}
    seFfLastLeft = leftPx;
  }
  if (col && col.isConnected && col.hasAttribute("data-sliding") && !isLeaving) {
    if (!seFfSlideRaf && typeof requestAnimationFrame === "function") {
      seFfSlideRaf = requestAnimationFrame(function () {
        seFfSlideRaf = 0;
        seFfPosition();
      });
    }
  } else {
    seFfCancelSlideRaf();
  }
  seFfLayout();
}

var seFfRailObs = null;
var seFfRailObsTarget = null;

/* 内容高度变化（增删群组、组头折叠）后重算 top，保证展示框始终在 10%~90% 带内。 */
function seFfObserveRail(rail) {
  if (!rail || typeof ResizeObserver !== "function") return;
  if (seFfRailObsTarget === rail && seFfRailObs) return;
  try { if (seFfRailObs) seFfRailObs.disconnect(); } catch (e) {}
  seFfRailObs = null;
  seFfRailObsTarget = rail;
  try {
    seFfRailObs = new ResizeObserver(function () {
      seFfLayout();
    });
    seFfRailObs.observe(rail);
  } catch (e2) {
    seFfRailObs = null;
  }
}

function seFfReleaseRailObserver() {
  try { if (seFfRailObs) seFfRailObs.disconnect(); } catch (e) {}
  seFfRailObs = null;
  seFfRailObsTarget = null;
}

function seFfDragBand(h, vh) {
  var safeMin = SE_FF_DRAG_EDGE_MIN;
  var bandTop = Math.max(safeMin, Math.round((vh * SE_FF_BAND_MIN) / 100));
  var bandBottom = Math.min(vh - safeMin, Math.round((vh * SE_FF_BAND_MAX) / 100));
  var minTop = bandTop;
  var maxTop = Math.max(minTop, bandBottom - h);
  return { minTop: minTop, maxTop: maxTop, bandTop: bandTop, bandBottom: bandBottom };
}

function seFfTopToYPct(top, h, vh) {
  if (!(vh > 0)) return SE_FOCUS_FLOAT_Y_DEFAULT;
  return seFocusFloatClampY(Math.round(((top + h / 2) / vh) * 100));
}

/* ---- 拖动生命周期（单测按 >>> FF-DRAG-CORE 标记抽取）----
 * 绑定/解绑成对出现：pointerdown 调 seFfBindDragListeners()；任何结束路径
 * （pointerup / pointercancel / lostpointercapture / 浮层被移除 / dispose）
 * 统一走 seFfEndDrag()。seFfDragBound 保证解绑只发生一次，seFfDragState
 * 置空后重复调用不会再写服务端。 */
// >>> FF-DRAG-CORE
var seFfDragBound = false;

function seFfOnDragMove(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  if (!st.layer || !st.layer.isConnected) {
    seFfEndDrag(false, e);
    return;
  }
  var bounds = seFfDragBand(st.dragH, st.dragVh);
  var nextTop = Math.round(st.startTop + (e.clientY - st.startClientY));
  if (nextTop < bounds.minTop) nextTop = bounds.minTop;
  if (nextTop > bounds.maxTop) nextTop = bounds.maxTop;
  if (nextTop !== st.startTop) st.moved = true;
  st.curTop = nextTop;
  var topCss = nextTop + "px";
  if (st.layer.style.top !== topCss) st.layer.style.top = topCss;
  if (st.layer.style.transform !== "none") st.layer.style.transform = "none";
  try {
    st.layer.setAttribute("data-se-ff-top", String(nextTop));
    st.layer.setAttribute("data-se-ff-y-pct", String(seFfTopToYPct(nextTop, st.dragH, st.dragVh)));
  } catch (eA) {}
}

function seFfOnDragUp(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(true, e);
}

function seFfOnDragCancel(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(false, e);
}

/* 元素被移除、捕获被抢走等异常场景下浏览器直接丢弃指针捕获：不补这条
 * 监听，pointerup 永远不会来，拖动状态与 window 监听会挂到下次 pointer
 * 事件或 dispose 才清。 */
function seFfOnDragLostCapture(e) {
  var st = seFfDragState;
  if (!st) return;
  if (typeof st.pointerId === "number" && typeof e.pointerId === "number" && e.pointerId !== st.pointerId) return;
  seFfEndDrag(false, e);
}

function seFfBindDragListeners() {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  window.addEventListener("pointermove", seFfOnDragMove, true);
  window.addEventListener("pointerup", seFfOnDragUp, true);
  window.addEventListener("pointercancel", seFfOnDragCancel, true);
  window.addEventListener("lostpointercapture", seFfOnDragLostCapture, true);
  seFfDragBound = true;
}

function seFfUnbindDragListeners() {
  if (!seFfDragBound) return;
  seFfDragBound = false;
  if (typeof window === "undefined" || typeof window.removeEventListener !== "function") return;
  try { window.removeEventListener("pointermove", seFfOnDragMove, true); } catch (e1) {}
  try { window.removeEventListener("pointerup", seFfOnDragUp, true); } catch (e2) {}
  try { window.removeEventListener("pointercancel", seFfOnDragCancel, true); } catch (e3) {}
  try { window.removeEventListener("lostpointercapture", seFfOnDragLostCapture, true); } catch (e4) {}
}

/* 幂等：第一次调用把 seFfDragState 置空并解绑；之后的调用在 !st 分支
 * 直接返回，不再 removeEventListener，也不会第二次写服务端。 */
function seFfEndDrag(commit, ev) {
  var st = seFfDragState;
  if (!st) {
    seFfUnbindDragListeners();
    return;
  }
  seFfDragState = null;
  seFfUnbindDragListeners();
  try {
    if (ev && typeof ev.pointerId === "number" && st.handle && st.handle.releasePointerCapture) {
      if (!st.handle.hasPointerCapture || st.handle.hasPointerCapture(ev.pointerId)) {
        st.handle.releasePointerCapture(ev.pointerId);
      }
    }
  } catch (eRel) {}
  try {
    if (st.layer && st.layer.hasAttribute(SE_FF_DRAGGING_ATTR)) {
      st.layer.removeAttribute(SE_FF_DRAGGING_ATTR);
    }
  } catch (eAttr) {}
  if (commit && st.moved && st.layer && st.layer.isConnected && st.dragVh > 0) {
    seFocusFloatWriteY(seFfTopToYPct(st.curTop, st.dragH, st.dragVh));
  } else {
    try { seFfLayout(); } catch (eLay) {}
  }
}
// <<< FF-DRAG-CORE

function seFfBuildDragHandle() {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "se-ff-drag-handle";
  btn.setAttribute("draggable", "false");
  btn.setAttribute("aria-label", "拖动调整垂直位置");
  btn.setAttribute("title", "上下拖动调整位置（双击重置）");
  var bar = document.createElement("span");
  bar.className = "se-ff-drag-bar";
  bar.setAttribute("aria-hidden", "true");
  btn.appendChild(bar);
  btn.addEventListener("pointerdown", function (e) {
    try { e.stopPropagation(); } catch (eS) {}
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var layer = seFfEl;
    if (!layer || !layer.isConnected) return;
    var vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 0;
    if (!(vh > 0)) return;
    var rail = null;
    try { rail = layer.querySelector(".se-ff-rail"); } catch (eQ) {}
    var h = 0;
    try { h = Math.round((rail || layer).getBoundingClientRect().height); } catch (eR1) { h = 0; }
    if (!(h > 0)) {
      try { h = Math.round(layer.getBoundingClientRect().height); } catch (eR2) { h = 0; }
    }
    var startTop = 0;
    try { startTop = Math.round(layer.getBoundingClientRect().top); } catch (eR3) { startTop = 0; }
    seFfEndDrag(false);
    seFfDragState = {
      layer: layer,
      handle: btn,
      pointerId: typeof e.pointerId === "number" ? e.pointerId : null,
      startClientY: e.clientY,
      startTop: startTop,
      dragH: h,
      dragVh: vh,
      curTop: startTop,
      moved: false
    };
    try { layer.setAttribute(SE_FF_DRAGGING_ATTR, "true"); } catch (eA) {}
    try {
      if (btn.setPointerCapture && typeof e.pointerId === "number") {
        btn.setPointerCapture(e.pointerId);
      }
    } catch (eCap) {}
    seFfBindDragListeners();
  });
  btn.addEventListener("click", function (e) {
    try { e.stopPropagation(); } catch (eS) {}
  });
  btn.addEventListener("dblclick", function (e) {
    try {
      e.preventDefault();
      e.stopPropagation();
    } catch (eS) {}
    seFfEndDrag(false);
    seFocusFloatWriteY(SE_FOCUS_FLOAT_Y_DEFAULT);
  });
  return btn;
}

/**
 * 竖向布局：Y 坐标（期望中心）+ 最大高度（上限）合体约束。
 * 1) 可用带 band = [10%, 90%] × 视口高，bandH = 0.8H；
 * 2) 高度上限 maxH = min(最大高度% × H, bandH)，交给 CSS max-height；
 * 3) 实际高度 h 由内容决定（不设死高度，少群组时不出空洞），超出则内部滚动；
 * 4) top = clamp(Y% × H − h/2, bandTop, bandBottom − h)，因此框整体落在带内。
 */
function seFfLayout() {
  if (seFfDragState) return;
  var el = seFfEl;
  if (!el || !el.isConnected) return;
  var vh = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 0;
  if (!(vh > 0)) return;
  var rail = null;
  try { rail = el.querySelector(".se-ff-rail"); } catch (eQ) {}
  var yPct = seFocusFloatReadY();
  var maxPct = seFocusFloatReadHeight();
  var bandTop = Math.round((vh * SE_FF_BAND_MIN) / 100);
  var bandBottom = Math.round((vh * SE_FF_BAND_MAX) / 100);
  var bandH = Math.max(0, bandBottom - bandTop);
  var maxH = Math.min(Math.round((vh * maxPct) / 100), bandH);
  if (rail) {
    seFfObserveRail(rail);
    var maxCss = maxH + "px";
    if (rail.style.maxHeight !== maxCss) rail.style.maxHeight = maxCss;
  }
  var h = 0;
  try {
    h = Math.round((rail || el).getBoundingClientRect().height);
  } catch (eR) {
    h = 0;
  }
  if (!(h > 0)) h = Math.min(maxH, Math.round(vh / 2));
  if (h > bandH) h = bandH;
  var bounds = seFfDragBand(h, vh);
  var top = Math.round((vh * yPct) / 100 - h / 2);
  if (top < bounds.minTop) top = bounds.minTop;
  if (top > bounds.maxTop) top = bounds.maxTop;
  var topCss = top + "px";
  if (el.style.top !== topCss) el.style.top = topCss;
  if (el.style.transform !== "none") el.style.transform = "none";
  /* data-se-ff-top/-maxh/-h/-y-pct/-height-pct 是给外部探针（qa-gate / 判形脚本）
   * 读的观测契约：仓库内没有别的消费者，改动这些名字要同步探针。 */
  try {
    el.setAttribute("data-se-ff-top", String(top));
    el.setAttribute("data-se-ff-maxh", String(maxH));
    el.setAttribute("data-se-ff-h", String(h));
    el.setAttribute("data-se-ff-y-pct", String(yPct));
  } catch (eA) {}
}

function seFfBindResize() {
  if (seFfResizeBound || typeof window === "undefined") return;
  try {
    window.addEventListener("resize", seFfPosition, { passive: true });
    seFfResizeBound = true;
  } catch (e) {}
}

function seFfUnbindResize() {
  if (!seFfResizeBound || typeof window === "undefined") return;
  try {
    window.removeEventListener("resize", seFfPosition);
  } catch (e) {}
  seFfResizeBound = false;
}

/* ---- 浮层渲染与主同步 ---------------------------------------------------- */
function seFfEnsureLayer() {
  if (seFfEl && seFfEl.isConnected && seFfEl.__seFfFibre === FIBRE) return seFfEl;
  var old = null;
  try { old = document.querySelector("body > [" + SE_FOCUS_FLOAT_ATTR + "]"); } catch (e) {}
  if (old) {
    try { old.remove(); } catch (e2) {}
  }
  var wrap = document.createElement("div");
  wrap.className = "se-focus-float";
  wrap.setAttribute(SE_FOCUS_FLOAT_ATTR, "true");
  wrap.setAttribute("role", "region");
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  wrap.setAttribute("aria-label", zh ? "Focus 浮层" : "Focus Float");
  wrap.__seFfFibre = FIBRE;
  var list = document.createElement("div");
  list.className = "se-ff-list";
  wrap.appendChild(list);
  if (document.body) document.body.appendChild(wrap);
  seFfEl = wrap;
  seFfLastLeft = null;
  seFfBindResize();
  return wrap;
}

function seFfClearExtractedAttrs() {
  try {
    var nodes = document.querySelectorAll("[" + SE_FF_EXTRACTED_ATTR + "]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].removeAttribute(SE_FF_EXTRACTED_ATTR);
    }
  } catch (e) {}
}

var seFfFallbackMenuEl = null;

function seFfCloseFallbackMenu() {
  if (seFfFallbackMenuEl) {
    try { seFfFallbackMenuEl.remove(); } catch (e) {}
    seFfFallbackMenuEl = null;
  }
}

function seFfOpenFallbackMenu(roomId, x, y) {
  seFfCloseFallbackMenu();
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var menu = document.createElement("div");
  menu.className = "bt-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("data-se-ff-menu", roomId);
  menu.style.position = "fixed";
  menu.style.zIndex = "9999";

  function addItem(kind, label, iconSvg, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bt-menu-item";
    btn.setAttribute("role", "menuitem");
    btn.setAttribute(SE_FF_ROOM_ITEM_ATTR, kind);
    if (iconSvg) btn.appendChild(iconSvg);
    var sp = document.createElement("span");
    sp.className = "bt-menu-label";
    sp.textContent = label;
    btn.appendChild(sp);
    btn.addEventListener("pointerdown", function (ev) { try { ev.stopPropagation(); } catch (e0) {} });
    btn.addEventListener("click", function (ev) {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e0) {}
      seFfCloseFallbackMenu();
      onClick();
    });
    menu.appendChild(btn);
  }

  addItem("restore", zh ? "从 Focus 浮层移回" : "Return from Focus", seFfReturnIconSvg(), function () {
    seFocusFloatRestore(roomId);
    syncFocusFloat();
    try { if (typeof syncPills === "function") syncPills(); } catch (e1) {}
  });
  if (seFocusFloatReadRooms().length > 1) {
    addItem("restore-all", zh ? "全部放回" : "Return all", seFfReturnIconSvg(), function () {
      seFocusFloatRestoreAll();
      syncFocusFloat();
      try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
    });
  }

  document.body.appendChild(menu);
  seFfFallbackMenuEl = menu;
  try {
    var r = menu.getBoundingClientRect();
    var vw = window.innerWidth || 800;
    var vh = window.innerHeight || 600;
    var left = Math.max(8, Math.min(x, vw - r.width - 8));
    var top = Math.max(8, Math.min(y, vh - r.height - 8));
    menu.style.left = Math.round(left) + "px";
    menu.style.top = Math.round(top) + "px";
  } catch (ePos) {
    menu.style.left = Math.round(x) + "px";
    menu.style.top = Math.round(y) + "px";
  }

  var dismiss = function (ev) {
    if (ev && ev.target && menu.contains(ev.target)) return;
    seFfCloseFallbackMenu();
    document.removeEventListener("pointerdown", dismiss, true);
    document.removeEventListener("keydown", onKey, true);
  };
  var onKey = function (ev) {
    if (ev && ev.key === "Escape") dismiss();
  };
  setTimeout(function () {
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function seFfSyncButtonContent(btn, meta, host) {
  btn.setAttribute("title", meta.name);
  btn.setAttribute("aria-label", meta.ariaLabel || meta.name);
  if (meta.active) btn.setAttribute("aria-current", "page");
  else btn.removeAttribute("aria-current");
  if (typeof setAttrOnce === "function") setAttrOnce(btn, ROW_ATTR, "");
  else if (!btn.hasAttribute(ROW_ATTR)) btn.setAttribute(ROW_ATTR, "");

  var avatarSig = meta.avatarHtml ? ("html:" + meta.avatarHtml.length + ":" + meta.avatarHtml.slice(0, 96)) :
    ("mem:" + (meta.members || []).join(",") + ":" + (meta.avatarSrc || ""));
  if (btn.__seFfAvatarSig !== avatarSig) {
    var oldAva = btn.querySelector(":scope > .bt-cluster, :scope > .bt-mark");
    var newAva = seFfMakeAvatar(meta, host);
    if (oldAva) btn.replaceChild(newAva, oldAva);
    else btn.insertBefore(newAva, btn.firstChild);
    btn.__seFfAvatarSig = avatarSig;
  }

  var oldPin = btn.querySelector(":scope > .bt-pin");
  if (meta.pinned && !oldPin) {
    var pin = document.createElement("span");
    pin.className = "bt-pin";
    pin.setAttribute("aria-hidden", "true");
    btn.appendChild(pin);
  } else if (!meta.pinned && oldPin) {
    oldPin.remove();
  }

  var oldDot = btn.querySelector(":scope > .bt-dot");
  var wantWait = !!meta.waitKind;
  var wantUnread = !wantWait && !!meta.unread;
  if (wantWait || wantUnread) {
    if (!oldDot) {
      oldDot = document.createElement("span");
      oldDot.setAttribute("aria-hidden", "true");
      btn.appendChild(oldDot);
    }
    var wantCls = wantWait ? "bt-dot bt-dot-wait" : "bt-dot";
    if (oldDot.className !== wantCls) oldDot.className = wantCls;
  } else if (oldDot) {
    oldDot.remove();
  }
}

function seFfSyncRowPill(btn, pill, meta) {
  var nameEl = pill.querySelector(".bt-pill-name");
  if (nameEl && nameEl.textContent !== meta.name) nameEl.textContent = meta.name;

  var ask = meta.ask || { state: "none", label: "" };
  var hasPin = !!meta.pinned;
  var hasDot = !!meta.unread;
  var hasAsk = ask.state !== "none";
  var working = !!meta.working;

  var group = pill.querySelector(":scope > .status-btn-group");
  var askPlaced = false;
  if (hasPin || hasDot || hasAsk) {
    if (!group) {
      group = document.createElement("span");
      group.className = "status-btn-group";
      var ecg = pill.querySelector(":scope > .bt-pill-ecg-container");
      pill.insertBefore(group, ecg || pill.querySelector(".bt-pill-name"));
    }
    if (typeof keepChild === "function") {
      keepChild(pill, group, "bt-pill-pin", hasPin, buildPinBadge);
      keepChild(pill, group, "bt-unread-btn", hasDot, buildUnreadBadge);
      var askBtn = keepChild(pill, group, "bt-ask-btn", hasAsk, buildAskBadge);
      askPlaced = !!askBtn;
      if (askBtn) {
        var approval = ask.state === "approval";
        if (askBtn.dataset.askState !== ask.state) askBtn.dataset.askState = ask.state;
        askBtn.classList.toggle("bt-approval-btn", approval);
        if (askBtn.getAttribute("aria-label") !== ask.label) askBtn.setAttribute("aria-label", ask.label);
        if (askBtn.getAttribute("title") !== ask.label) askBtn.setAttribute("title", ask.label);
        if (typeof seAskIconPaint === "function") seAskIconPaint(askBtn, ask.state);
      }
    }
  } else if (group) {
    group.remove();
  }
  btn.toggleAttribute(ASK_PLACED_ATTR, askPlaced);
  if (typeof keepChild === "function" && typeof buildEcg === "function") {
    keepChild(pill, pill, "bt-pill-ecg-container", working, buildEcg);
  }
  pill.classList.toggle("tp-working", working);
  pill.classList.toggle("has-pin", hasPin);
}

function seFfBuildItem(meta, host) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bt-row se-ff-row";
  btn.setAttribute("data-room-id", meta.id);
  btn.setAttribute(SE_FF_ROW_ATTR, meta.id);
  seFfSyncButtonContent(btn, meta, host);

  btn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    seFfCloseFallbackMenu();
    var h = seFfResolveHost() || host;
    var act = (h && h.actions) || seFfHostCache.actions;
    if (act && typeof act.openSession === "function") {
      try { act.openSession(meta.id); } catch (eOpen) {}
    } else {
      var realRow = document.querySelector('.bt-leftcol .bt-row[data-room-id="' + meta.id.replace(/"/g, '\\"') + '"]');
      if (realRow && typeof realRow.click === "function") {
        try { realRow.click(); } catch (eClick) {}
      }
    }
    try {
      if (seFfEl) {
        var btns = seFfEl.querySelectorAll("button.bt-row[data-se-ff-row]");
        for (var bi = 0; bi < btns.length; bi++) {
          if (btns[bi] === btn) btns[bi].setAttribute("aria-current", "page");
          else btns[bi].removeAttribute("aria-current");
        }
      }
    } catch (eCur) {}
  });

  var lpTimer = 0;
  var lpFired = false;
  btn.addEventListener("pointerdown", function (e) {
    lpFired = false;
    if (e.pointerType !== "touch") return;
    clearTimeout(lpTimer);
    var cx = e.clientX;
    var cy = e.clientY;
    lpTimer = setTimeout(function () {
      lpFired = true;
      seFfOpenRowMenu(meta.id, cx, cy, host);
    }, 520);
  });
  var cancelLp = function () { clearTimeout(lpTimer); };
  btn.addEventListener("pointerup", cancelLp);
  btn.addEventListener("pointercancel", cancelLp);
  btn.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") clearTimeout(lpTimer);
  });

  btn.addEventListener("contextmenu", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
    if (lpFired) { lpFired = false; return; }
    seFfOpenRowMenu(meta.id, e.clientX, e.clientY, host);
  });

  return btn;
}

function seFfOpenRowMenu(roomId, x, y, host) {
  var h = seFfResolveHost() || host;
  var act = (h && h.actions) || seFfHostCache.actions;
  if (act && typeof act.openMenu === "function") {
    try {
      act.openMenu({ kind: "room", id: roomId, x: x, y: y });
      if (typeof seMenuHookMark === "function") seMenuHookMark({ target: null });
      if (typeof seMenuHookSchedule === "function") seMenuHookSchedule(8);
      setTimeout(function () {
        var liveMenu = typeof seMenuVisibleEl === "function" ? seMenuVisibleEl() : document.querySelector(".bt-menu");
        if (!liveMenu || !liveMenu.isConnected) {
          seFfOpenFallbackMenu(roomId, x, y);
        }
      }, 60);
      return;
    } catch (eMenu) {}
  }
  seFfOpenFallbackMenu(roomId, x, y);
}

function seFfGroupMetas(metas) {
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var byKey = Object.create(null);
  var groups = [];
  for (var i = 0; i < metas.length; i++) {
    var m = metas[i];
    var key = m.sectionId ? ("sec:" + m.sectionId) : "__ungrouped__";
    if (!byKey[key]) {
      byKey[key] = {
        key: key,
        secId: m.sectionId || null,
        name: m.sectionId ? (m.sectionName || m.sectionId) : (zh ? "未分组" : "Ungrouped"),
        ink: m.sectionInk || "",
        order: m.sectionId ? m.sectionOrder : 999999,
        items: []
      };
      groups.push(byKey[key]);
    }
    if (!byKey[key].ink && m.sectionInk) byKey[key].ink = m.sectionInk;
    byKey[key].items.push(m);
  }
  groups.sort(function (a, b) { return a.order - b.order; });
  return groups;
}

function seFfBuildSecHead(grp) {
  var div = document.createElement("div");
  div.className = "bt-rail-sec-div";
  div.setAttribute("title", grp.name);
  if (grp.secId) div.setAttribute("data-sec-id", grp.secId);
  else div.setAttribute("data-se-ff-ungrouped", "true");
  var pill = document.createElement("span");
  pill.className = "bt-rail-sec-pill";
  pill.setAttribute(SE_PILL_ATTR, "true");
  if (grp.secId && grp.ink) {
    pill.style.setProperty("box-shadow", "0 0 0 2.5px " + grp.ink, "important");
  }
  var label = document.createElement("span");
  label.className = "se-pill-label";
  label.textContent = grp.name;
  pill.appendChild(label);
  div.appendChild(pill);
  div.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
    seFfCollapsedSecs[grp.key] = !seFfCollapsedSecs[grp.key];
    syncFocusFloat();
  });
  return div;
}

function seFfPlacePills() {
  if (!seFfEl || !seFfListEl) return;
  var overlay = seFfEl.querySelector("[" + "data-se-ff-overlay" + "]");
  if (!overlay) return;
  var ov = overlay.getBoundingClientRect();
  var lr = seFfListEl.getBoundingClientRect();
  var plans = [];
  seFfRowMap.forEach(function (entry) {
    var btn = entry.btn;
    var pill = entry.pill;
    if (!btn.isConnected || btn.offsetParent === null) {
      plans.push({ pill: pill, visible: false, left: "", top: "" });
      return;
    }
    var r = btn.getBoundingClientRect();
    var visible = r.bottom > lr.top && r.top < lr.bottom;
    var avatar = btn.firstElementChild;
    var ar = avatar && avatar.getBoundingClientRect ? avatar.getBoundingClientRect() : r;
    var box = ar.width > 0 ? ar : r;
    plans.push({
      pill: pill,
      visible: visible,
      left: Math.round(box.left - ov.left + 26) + "px",
      top: Math.round(box.top - ov.top - 6) + "px"
    });
  });
  for (var i = 0; i < plans.length; i++) {
    var p = plans[i];
    var want = p.visible ? "" : "hidden";
    if (p.pill.style.visibility !== want) p.pill.style.visibility = want;
    if (!p.visible) continue;
    if (p.pill.style.left !== p.left) p.pill.style.left = p.left;
    if (p.pill.style.top !== p.top) p.pill.style.top = p.top;
  }
}

function syncFocusFloat() {
  seFocusFloatReadHeight();
  var enabled = seFocusFloatReadEnabled();
  var rooms = seFocusFloatReadRooms();
  var host = null;
  if (enabled && rooms.length > 0) {
    host = seFfResolveHost();
    /* 失效 ID 自愈：仅当成功拿到 roster 真值时剔除已不存在的群。 */
    if (host && seFfHasRoomTruth(host.roster)) {
      var alive = [];
      var pruned = false;
      for (var ri = 0; ri < rooms.length; ri++) {
        if (seFfFindRoomInRoster(host.roster, rooms[ri])) {
          alive.push(rooms[ri]);
        } else {
          pruned = true;
        }
      }
      if (pruned) {
        rooms = seFocusFloatWriteRooms(alive);
      }
    }
  }

  /* k3 ⑤：每 pass 幂等重打 data-se-ff-extracted；关闭或清空时剥除。 */
  var extractedSet = Object.create(null);
  if (enabled && rooms.length > 0) {
    for (var ei = 0; ei < rooms.length; ei++) extractedSet[rooms[ei]] = true;
  }
  try {
    var hostRows = document.querySelectorAll(".bt-leftcol .bt-row[data-room-id]");
    for (var hi = 0; hi < hostRows.length; hi++) {
      var hr = hostRows[hi];
      var rid = hr.getAttribute("data-room-id") || "";
      if (extractedSet[rid]) {
        if (typeof setAttrOnce === "function") setAttrOnce(hr, SE_FF_EXTRACTED_ATTR, "true");
        else if (hr.getAttribute(SE_FF_EXTRACTED_ATTR) !== "true") hr.setAttribute(SE_FF_EXTRACTED_ATTR, "true");
      } else if (hr.hasAttribute(SE_FF_EXTRACTED_ATTR)) {
        hr.removeAttribute(SE_FF_EXTRACTED_ATTR);
      }
    }
  } catch (eDom) {}

  if (!enabled || rooms.length === 0) {
    /* 拖动中移除浮层：先结束拖动（不提交），否则 window 监听与
     * data-se-ff-dragging 会挂到下次 pointer 事件或 dispose。 */
    seFfEndDrag(false);
    seFfCloseFallbackMenu();
    if (seFfScrollBound && seFfListEl) {
      try { seFfListEl.removeEventListener("scroll", seFfPlacePills); } catch (eScr) {}
      seFfScrollBound = null;
    }
    seFfRowMap.clear();
    seFfStructKey = "";
    seFfListEl = null;
    if (seFfEl) {
      try { seFfEl.remove(); } catch (eRem) {}
      seFfEl = null;
    }
    seFfLastLeft = null;
    seFfCancelSlideRaf();
    seFfAttachLeftColObserver(null);
    seFfReleaseRailObserver();
    return;
  }

  var layer = seFfEnsureLayer();
  seFfApplyHeight(layer);
  var rail = layer.querySelector(".se-ff-rail");
  if (!rail) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    rail = document.createElement("aside");
    rail.className = "se-ff-rail";
    rail.setAttribute("aria-label", "Focus");
    layer.appendChild(rail);
    seFfStructKey = "";
    seFfRowMap.clear();
  }
  var listEl = rail.querySelector(".se-ff-list");
  if (!listEl) {
    listEl = document.createElement("div");
    listEl.className = "se-ff-list";
    rail.appendChild(listEl);
    seFfStructKey = "";
  }
  var dragHandle = rail.querySelector(".se-ff-drag-handle");
  if (!dragHandle) {
    dragHandle = seFfBuildDragHandle();
    rail.insertBefore(dragHandle, listEl);
  } else if (dragHandle.nextElementSibling !== listEl) {
    rail.insertBefore(dragHandle, listEl);
  }
  seFfListEl = listEl;
  if (seFfScrollBound !== listEl) {
    if (seFfScrollBound) {
      try { seFfScrollBound.removeEventListener("scroll", seFfPlacePills); } catch (eS1) {}
    }
    listEl.addEventListener("scroll", seFfPlacePills, { passive: true });
    seFfScrollBound = listEl;
  }

  var overlay = rail.querySelector("[data-se-ff-overlay]");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "se-ff-overlay";
    overlay.setAttribute("data-se-ff-overlay", "true");
    rail.appendChild(overlay);
    seFfStructKey = "";
  }

  var metas = [];
  var metaById = Object.create(null);
  for (var i = 0; i < rooms.length; i++) {
    var m = seFfBuildRoomMeta(rooms[i], host);
    metas.push(m);
    metaById[m.id] = m;
  }
  var groups = seFfGroupMetas(metas);
  var keyParts = [];
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi];
    var collapsed = !!seFfCollapsedSecs[g.key];
    var rIds = [];
    for (var ii = 0; ii < g.items.length; ii++) rIds.push(g.items[ii].id);
    keyParts.push(g.key + (collapsed ? "!" : ":") + rIds.join(",") + ":" + g.name + ":" + g.ink);
  }
  var nextKey = keyParts.join("|");

  if (nextKey !== seFfStructKey) {
    seFfStructKey = nextKey;
    while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
    seFfRowMap.clear();
    for (var gj = 0; gj < groups.length; gj++) {
      var grp = groups[gj];
      var isCol = !!seFfCollapsedSecs[grp.key];
      var secEl = document.createElement("div");
      secEl.className = isCol ? "bt-rail-sec se-ff-sec" : "se-ff-sec";
      secEl.setAttribute("data-se-ff-sec", grp.key);
      if (grp.secId) secEl.setAttribute("data-sec-id", grp.secId);
      secEl.appendChild(seFfBuildSecHead(grp));
      if (!isCol) {
        for (var ik = 0; ik < grp.items.length; ik++) {
          var itemMeta = grp.items[ik];
          var btn = seFfBuildItem(itemMeta, host);
          secEl.appendChild(btn);
          var pill = typeof buildPill === "function" ? buildPill(btn) : document.createElement("span");
          seFfSyncRowPill(btn, pill, itemMeta);
          overlay.appendChild(pill);
          seFfRowMap.set(itemMeta.id, { btn: btn, pill: pill });
        }
      }
      listEl.appendChild(secEl);
    }
  } else {
    seFfRowMap.forEach(function (entry, rId) {
      var m2 = metaById[rId];
      if (!m2) return;
      seFfSyncButtonContent(entry.btn, m2, host);
      seFfSyncRowPill(entry.btn, entry.pill, m2);
    });
  }

  seFfPosition();
  seFfPlacePills();
}

function seFocusFloatDispose() {
  seFfEndDrag(false);
  seFfCloseFallbackMenu();
  if (seFfScrollBound) {
    try { seFfScrollBound.removeEventListener("scroll", seFfPlacePills); } catch (eS2) {}
    seFfScrollBound = null;
  }
  seFfRowMap.clear();
  seFfStructKey = "";
  seFfListEl = null;
  seFfCancelSlideRaf();
  seFfUnbindResize();
  seFfAttachLeftColObserver(null);
  seFfReleaseRailObserver();
  seFfUnsubRoster();
  seFfHostCache = {
    entry: null,
    rosterSource: null,
    actions: null,
    unsub: null,
    debuggedMiss: false
  };
  seFfClearExtractedAttrs();
  try {
    var layers = document.querySelectorAll("body > [" + SE_FOCUS_FLOAT_ATTR + "]");
    for (var i = 0; i < layers.length; i++) {
      if (layers[i].__seFfFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        layers[i].remove();
      }
    }
  } catch (e) {}
  seFfEl = null;
  seFfLastLeft = null;
}

/* ---- 群聊右键菜单注入（复用 seMenuSecTruth 通路）-------------------------- */
function seMenuAppendRoomItems(menu) {
  try {
    if (!menu || !menu.isConnected) return 2;
    var clearStale = function () {
      var old = menu.querySelectorAll("[" + SE_FF_ROOM_ITEM_ATTR + "]");
      for (var i = 0; i < old.length; i++) {
        try { old[i].remove(); } catch (e0) {}
      }
      return old.length > 0;
    };
    if (!seFocusFloatReadEnabled()) {
      return clearStale() ? 1 : 2;
    }
    var truth = typeof seMenuSecTruth === "function" ? seMenuSecTruth(menu) : null;
    if (!truth || !truth.kind) return 0;
    if (truth.kind !== "room" || !truth.id) {
      return clearStale() ? 1 : 3;
    }
    var roomId = String(truth.id);
    var extracted = seFocusFloatHas(roomId);
    var wantAction = extracted ? "restore" : "extract";
    var mine = menu.querySelectorAll("[" + SE_FF_ROOM_ITEM_ATTR + "]");
    if (mine.length === 1 && mine[0].getAttribute(SE_FF_ROOM_ITEM_ATTR) === wantAction) {
      return 2;
    }
    clearStale();
    var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
    var label = extracted
      ? (zh ? "从 Focus 浮层移回" : "Return from Focus")
      : (zh ? "提取到 Focus 浮层" : "Float in Focus");
    var item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.className = "bt-menu-item";
    item.setAttribute(SE_FF_ROOM_ITEM_ATTR, wantAction);
    item.appendChild(seFfFloatIconSvg());
    var span = document.createElement("span");
    span.className = "bt-menu-label";
    span.textContent = label;
    item.appendChild(span);
    item.addEventListener("pointerdown", function (e) {
      try { e.stopPropagation(); } catch (e1) {}
    });
    item.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      if (typeof seMenuDismiss === "function") seMenuDismiss(menu, truth.actions);
      if (extracted) seFocusFloatRestore(roomId);
      else seFocusFloatExtract(roomId);
      syncFocusFloat();
      try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
    });
    var sep = menu.querySelector(".bt-menu-sep");
    if (sep && sep.parentNode === menu) menu.insertBefore(item, sep);
    else menu.appendChild(item);
    return 1;
  } catch (e) {
    return 0;
  }
}
