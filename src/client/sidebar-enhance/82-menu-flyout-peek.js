// @segment: menu-flyout-peek
/* ---- Menu Top-Right Icon-Only Flyout + Room Peek (UX-3) ------------------
 * Anchors a compact icon-only action toolbar at the top-right corner of the
 * host sidebar context menu (.bt-menu) for rooms, bots, and sections without
 * adding rows or height to .bt-menu. Clicking the Peek icon opens a read-only
 * floating preview card showing the latest 2-3 substantive messages plus
 * deliverable/image thumbnails (with a one-click Mark as Read button), without
 * ever switching the active conversation or disturbing scroll position.
 *
 * Host DOM safety:
 *   - Flyout and Room Peek card mount directly on document.body as fixed layers.
 *   - Never modifies or removes host .bt-menu children.
 *   - Immediately cleans up both layers and aborts in-flight fetches on menu
 *     close/data-leaving, Escape, outside click, HMR reload, or dispose().
 */

// >>> MENU-FLYOUT-CORE
var SE_FLYOUT_GAP = 6;
var SE_FLYOUT_PAD = 8;
var SE_PEEK_MIN_W = 220;
var SE_PEEK_MAX_W = 308;
var SE_PEEK_MSG_LIMIT = 3;
var SE_PEEK_TEXT_MAX = 160;
var SE_PEEK_NOISE_EVENTS = {
  done: 1,
  working: 1,
  stopped: 1,
  missed: 1,
  lookup: 1,
  resumed: 1,
  cut: 1,
  typing: 1,
  notice: 1,
  system: 1,
  divider: 1,
};
var SE_PEEK_PASS_RE = /^\s*(?:\[PASS\]|admin-passed|管理员未回复)\s*$/i;
var SE_PEEK_IMG_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|svg)(?:$|[?#])/i;

function seFlyoutClamp(v, min, max) {
  if (max < min) return min;
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

/* Compute viewport-clamped position for the icon-only flyout anchored to the
 * top-right corner of .bt-menu. Falls back to top-left outside .bt-menu when
 * right overflows, and flips above (as a horizontal row) on ultra-narrow viewports. */
function seMenuFlyoutComputeRect(menuRect, flyoutSize, viewport, opts) {
  var o = opts || {};
  var gap = typeof o.gap === "number" ? o.gap : SE_FLYOUT_GAP;
  var pad = typeof o.pad === "number" ? o.pad : SE_FLYOUT_PAD;
  var vw = Math.max(120, (viewport && viewport.width) || 1280);
  var vh = Math.max(120, (viewport && viewport.height) || 900);
  var colW = Math.max(28, (flyoutSize && flyoutSize.width) || 38);
  var colH = Math.max(28, (flyoutSize && flyoutSize.height) || 96);
  var rowW = Math.max(28, (flyoutSize && flyoutSize.rowWidth) || colH);
  var rowH = Math.max(28, (flyoutSize && flyoutSize.rowHeight) || colW);
  var mr = menuRect || { left: pad, top: pad, right: pad + 200, bottom: pad + 200, width: 200, height: 200 };
  var mRight = typeof mr.right === "number" ? mr.right : (mr.left + (mr.width || 0));
  var mBottom = typeof mr.bottom === "number" ? mr.bottom : (mr.top + (mr.height || 0));

  // 1) Preferred: top-right outside .bt-menu
  if (mRight + gap + colW <= vw - pad) {
    return {
      left: Math.round(mRight + gap),
      top: Math.round(seFlyoutClamp(mr.top, pad, vh - pad - colH)),
      width: colW,
      height: colH,
      side: "right",
      orient: "col",
    };
  }
  // 2) Flip horizontally: top-left outside .bt-menu
  if (mr.left - gap - colW >= pad) {
    return {
      left: Math.round(mr.left - gap - colW),
      top: Math.round(seFlyoutClamp(mr.top, pad, vh - pad - colH)),
      width: colW,
      height: colH,
      side: "left",
      orient: "col",
    };
  }
  // 3) Ultra-narrow fallback: horizontal row above (or below) .bt-menu top-right
  var rowLeft = Math.round(seFlyoutClamp(mRight - rowW, pad, vw - pad - rowW));
  if (mr.top - gap - rowH >= pad) {
    return {
      left: rowLeft,
      top: Math.round(mr.top - gap - rowH),
      width: rowW,
      height: rowH,
      side: "top",
      orient: "row",
    };
  }
  return {
    left: rowLeft,
    top: Math.round(seFlyoutClamp(mBottom + gap, pad, vh - pad - rowH)),
    width: rowW,
    height: rowH,
    side: "bottom",
    orient: "row",
  };
}

/* Compute viewport-clamped position and adaptive width for the Room Peek card
 * so it sits beside the flyout/menu without overlapping either whenever space
 * allows (including 584x900 rail menus), and degrades cleanly on tiny screens. */
function sePeekComputeRect(menuRect, flyoutRect, cardSize, viewport, opts) {
  var o = opts || {};
  var gap = typeof o.gap === "number" ? o.gap : SE_FLYOUT_GAP;
  var pad = typeof o.pad === "number" ? o.pad : SE_FLYOUT_PAD;
  var minW = typeof o.minWidth === "number" ? o.minWidth : SE_PEEK_MIN_W;
  var maxW = typeof o.maxWidth === "number" ? o.maxWidth : SE_PEEK_MAX_W;
  var vw = Math.max(160, (viewport && viewport.width) || 1280);
  var vh = Math.max(160, (viewport && viewport.height) || 900);
  var wantW = seFlyoutClamp((cardSize && cardSize.width) || maxW, minW, Math.min(maxW, vw - pad * 2));
  var cardH = Math.max(80, Math.min((cardSize && cardSize.height) || 260, vh - pad * 2));

  var mr = menuRect || { left: pad, top: pad, right: pad + 200, bottom: pad + 200, width: 200, height: 200 };
  var fr = flyoutRect || mr;
  var mRight = typeof mr.right === "number" ? mr.right : (mr.left + (mr.width || 0));
  var mBottom = typeof mr.bottom === "number" ? mr.bottom : (mr.top + (mr.height || 0));
  var fRight = typeof fr.right === "number" ? fr.right : (fr.left + (fr.width || 0));
  var fBottom = typeof fr.bottom === "number" ? fr.bottom : (fr.top + (fr.height || 0));
  var groupLeft = Math.min(mr.left, fr.left);
  var groupRight = Math.max(mRight, fRight);
  var groupTop = Math.min(mr.top, fr.top);
  var groupBottom = Math.max(mBottom, fBottom);

  // 1) Right of menu+flyout cluster (adapting width smoothly down to minW)
  var availRight = (vw - pad) - (groupRight + gap);
  if (availRight >= minW) {
    var wR = Math.round(Math.min(wantW, availRight));
    return {
      left: Math.round(groupRight + gap),
      top: Math.round(seFlyoutClamp(mr.top, pad, vh - pad - cardH)),
      width: wR,
      side: "right",
    };
  }
  // 2) Left of menu+flyout cluster
  var availLeft = (groupLeft - gap) - pad;
  if (availLeft >= minW) {
    var wL = Math.round(Math.min(wantW, availLeft));
    return {
      left: Math.round(groupLeft - gap - wL),
      top: Math.round(seFlyoutClamp(mr.top, pad, vh - pad - cardH)),
      width: wL,
      side: "left",
    };
  }
  // 3) Below or above the cluster on narrow viewports
  var wStack = Math.round(Math.min(wantW, vw - pad * 2));
  var leftStack = Math.round(seFlyoutClamp(mr.left, pad, vw - pad - wStack));
  if (groupBottom + gap + cardH <= vh - pad) {
    return {
      left: leftStack,
      top: Math.round(groupBottom + gap),
      width: wStack,
      side: "bottom",
    };
  }
  if (groupTop - gap - cardH >= pad) {
    return {
      left: leftStack,
      top: Math.round(groupTop - gap - cardH),
      width: wStack,
      side: "top",
    };
  }
  return {
    left: leftStack,
    top: Math.round(seFlyoutClamp(mr.top, pad, vh - pad - cardH)),
    width: wStack,
    side: "overlay",
  };
}

function sePeekExtractMarkdownImages(text) {
  var raw = typeof text === "string" ? text : "";
  var images = [];
  var cleaned = raw.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g, function (_m, alt, target) {
    var path = String(target || "").trim().replace(/^<|>$/g, "");
    if (path) images.push({ alt: String(alt || "").trim(), path: path });
    return "";
  });
  return { cleaned: cleaned, images: images };
}

function sePeekCleanExcerpt(text, maxChars) {
  var limit = typeof maxChars === "number" && maxChars > 0 ? maxChars : SE_PEEK_TEXT_MAX;
  var s = String(text == null ? "" : text)
    .replace(/\r\n?/g, "\n")
    .replace(/```[\s\S]*?```/g, function (blk) {
      var inner = blk.replace(/^```[^\n]*\n?/, "").replace(/```$/, "").trim();
      return inner ? inner.replace(/\s+/g, " ") : "[code]";
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{2,}/g, " · ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (s.length <= limit) return s;
  return s.slice(0, Math.max(1, limit - 1)).trimEnd() + "…";
}

function sePeekBaseName(p) {
  var s = String(p || "").trim();
  if (!s) return "file";
  var parts = s.split(/[\\/]/);
  return parts[parts.length - 1] || s;
}

/* Select the latest 2-3 substantive messages (with thumbnail & file descriptors)
 * from raw room-chat or chat items, in chronological order (oldest -> newest). */
function sePeekExtractMessages(items, opts) {
  var list = Array.isArray(items) ? items : [];
  var o = opts || {};
  var limit = typeof o.limit === "number" && o.limit > 0 ? Math.min(5, Math.floor(o.limit)) : SE_PEEK_MSG_LIMIT;
  var fallbackSessionId = o.fallbackSessionId ? String(o.fallbackSessionId) : "";
  var defaultBotName = o.defaultBotName ? String(o.defaultBotName) : (o.zh ? "助手" : "Bot");
  var userLabel = o.zh ? "我" : "You";

  var substantive = [];
  var fallbackEvents = [];

  for (var i = 0; i < list.length; i++) {
    var it = list[i];
    if (!it || typeof it !== "object") continue;
    var kind = String(it.kind || "");
    var sid = String(it.sessionId || fallbackSessionId || "");
    var rawText = typeof it.text === "string" ? it.text : "";

    if (kind === "event") {
      var ev = String(it.event || "");
      if (SE_PEEK_NOISE_EVENTS[ev]) continue;
      if (ev === "approval" || ev === "failed" || ev === "schedule") {
        var evText = sePeekCleanExcerpt(
          rawText || (ev === "approval" ? (o.zh ? "等待你的批准" : "Waiting for approval") : ev),
          SE_PEEK_TEXT_MAX
        );
        fallbackEvents.push({
          id: String(it.id || ("ev:" + i)),
          role: "event",
          sender: String(it.name || defaultBotName).trim() || defaultBotName,
          text: evText,
          time: typeof it.time === "number" && isFinite(it.time) ? it.time : null,
          thumbs: [],
          files: [],
        });
      }
      continue;
    }

    if (kind === "closed" && it.question && it.question.question) {
      fallbackEvents.push({
        id: String(it.id || it.callId || ("q:" + i)),
        role: "event",
        sender: defaultBotName,
        text: sePeekCleanExcerpt(String(it.question.question), SE_PEEK_TEXT_MAX),
        time: typeof it.time === "number" && isFinite(it.time) ? it.time : null,
        thumbs: [],
        files: [],
      });
      continue;
    }

    if (kind !== "user" && kind !== "bot") continue;

    var md = sePeekExtractMarkdownImages(rawText);
    var text = sePeekCleanExcerpt(md.cleaned, SE_PEEK_TEXT_MAX);

    var thumbs = [];
    var seenThumb = Object.create(null);
    var pushThumb = function (desc) {
      if (thumbs.length >= 3) return;
      var k = desc.kind + ":" + (desc.attachmentId || desc.path || "");
      if (!k || seenThumb[k]) return;
      seenThumb[k] = 1;
      thumbs.push(desc);
    };

    if (Array.isArray(it.imageRefs)) {
      for (var ri = 0; ri < it.imageRefs.length; ri++) {
        var ref = it.imageRefs[ri];
        if (!ref || !ref.attachmentId) continue;
        pushThumb({
          kind: "image",
          sessionId: sid,
          attachmentId: String(ref.attachmentId),
          mime: ref.mime || "image/png",
          alt: String(ref.name || "image"),
        });
      }
    }
    for (var mi = 0; mi < md.images.length; mi++) {
      var img = md.images[mi];
      var isDirect = /^(?:https?:\/\/|data:image\/)/i.test(img.path);
      pushThumb({
        kind: isDirect ? "direct" : "md-image",
        sessionId: sid,
        path: img.path,
        botId: it.botId ? String(it.botId) : undefined,
        alt: img.alt || sePeekBaseName(img.path),
      });
    }

    var files = [];
    var seenFile = Object.create(null);
    var pushFile = function (name, path) {
      if (files.length >= 3) return;
      var n = String(name || sePeekBaseName(path)).trim();
      if (!n || seenFile[n]) return;
      seenFile[n] = 1;
      files.push({ name: n, path: path ? String(path) : "" });
    };

    if (Array.isArray(it.files)) {
      for (var fi = 0; fi < it.files.length; fi++) {
        var f = it.files[fi];
        if (!f) continue;
        var fPath = String(f.path || "");
        var fName = String(f.name || sePeekBaseName(fPath));
        if (fPath && SE_PEEK_IMG_EXT_RE.test(fPath)) {
          pushThumb({
            kind: "md-image",
            sessionId: f.sessionId ? String(f.sessionId) : sid,
            path: fPath,
            botId: it.botId ? String(it.botId) : undefined,
            alt: fName,
          });
        } else if (fName) {
          pushFile(fName, fPath);
        }
      }
    }
    if (Array.isArray(it.fileRefs)) {
      for (var fri = 0; fri < it.fileRefs.length; fri++) {
        var fr = it.fileRefs[fri];
        if (fr && fr.name) pushFile(fr.name, "");
      }
    }

    if (!text && thumbs.length === 0 && files.length === 0) continue;
    if (kind === "bot" && SE_PEEK_PASS_RE.test(rawText) && thumbs.length === 0 && files.length === 0) continue;

    substantive.push({
      id: String(it.id || it.messageId || ("m:" + i)),
      role: kind,
      sender: kind === "user"
        ? userLabel
        : (String(it.name || defaultBotName).trim() || defaultBotName),
      text: text,
      time: typeof it.time === "number" && isFinite(it.time) ? it.time : null,
      thumbs: thumbs,
      files: files,
    });
  }

  var chosen = substantive.length > 0 ? substantive : fallbackEvents;
  if (chosen.length <= limit) return chosen;
  return chosen.slice(chosen.length - limit);
}
// <<< MENU-FLYOUT-CORE

var seFlyoutEl = null;
var seFlyoutMenu = null;
var seFlyoutTarget = null;
var seFlyoutMenuObs = null;
var seFlyoutBodyObs = null;
var seFlyoutListenersBound = false;
var seFlyoutRaf = null;

var sePeekEl = null;
var sePeekAbort = null;
var sePeekTargetKey = "";
var sePeekThumbCache = Object.create(null);
var sePeekThumbKeys = [];
var SE_PEEK_THUMB_CACHE_MAX = 24;

function seFlyoutIsZh() {
  try {
    return (document.documentElement.lang || "").toLowerCase().indexOf("zh") === 0;
  } catch (e) {
    return false;
  }
}

function seFlyoutSvg(kind) {
  var NS = "http://www.w3.org/2000/svg";
  function mk(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    }
    return n;
  }
  var svg = mk("svg", {
    width: "15",
    height: "15",
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.45",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  });
  if (kind === "peek") {
    svg.appendChild(mk("path", { d: "M1.5 8C2.8 5.2 5.2 3.8 8 3.8s5.2 1.4 6.5 4.2C13.2 10.8 10.8 12.2 8 12.2S2.8 10.8 1.5 8Z" }));
    svg.appendChild(mk("circle", { cx: "8", cy: "8", r: "2" }));
  } else if (kind === "mark-read") {
    svg.appendChild(mk("path", { d: "M1.8 8.4l2.7 2.8L10 5.4" }));
    svg.appendChild(mk("path", { d: "M6.2 8.4l2.7 2.8L14.4 5.4" }));
  } else if (kind === "focus-float") {
    svg.appendChild(mk("rect", { x: "2", y: "3", width: "7", height: "10", rx: "1.5" }));
    svg.appendChild(mk("rect", { x: "10.5", y: "3", width: "3.5", height: "10", rx: "1.5", fill: "currentColor", "fill-opacity": "0.22" }));
  } else if (kind === "close") {
    svg.appendChild(mk("path", { d: "M4 4l8 8M12 4l-8 8" }));
  } else if (kind === "file") {
    svg.appendChild(mk("path", { d: "M4 2.5h5l3 3v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" }));
    svg.appendChild(mk("path", { d: "M9 2.5v3h3" }));
  }
  return svg;
}

function seFlyoutReadUnreadSet() {
  try {
    if (typeof readUnreadMarks === "function") return readUnreadMarks();
  } catch (e) {}
  var set = new Set();
  try {
    var raw = typeof localStorage !== "undefined" ? localStorage.getItem("ds-bot:unread") : null;
    if (raw) {
      var obj = JSON.parse(raw);
      if (obj && typeof obj === "object") {
        var ks = Object.keys(obj);
        for (var i = 0; i < ks.length; i++) {
          if (obj[ks[i]] === true || obj[ks[i]] === 1) set.add(ks[i]);
        }
      }
    }
  } catch (e2) {}
  return set;
}

function seFlyoutClearLocalUnread(id) {
  try {
    if (typeof localStorage === "undefined" || !id) return;
    var raw = localStorage.getItem("ds-bot:unread");
    if (!raw) return;
    var obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || !Object.prototype.hasOwnProperty.call(obj, id)) return;
    delete obj[id];
    localStorage.setItem("ds-bot:unread", JSON.stringify(obj));
  } catch (e) {}
}

function seMenuMarkReadTarget(target) {
  if (!target) return false;
  var actions = target.actions || null;
  var ids = [];
  if (target.kind === "section") {
    var members = Array.isArray(target.sectionMembers) ? target.sectionMembers : [];
    for (var i = 0; i < members.length; i++) {
      var m = members[i];
      if (!m || !m.id) continue;
      ids.push(String(m.id));
      if (m.sessionId && String(m.sessionId) !== String(m.id)) ids.push(String(m.sessionId));
    }
  } else if (target.id) {
    ids.push(String(target.id));
    if (target.sessionId && String(target.sessionId) !== String(target.id)) ids.push(String(target.sessionId));
  }
  if (!ids.length) return false;
  var seen = Object.create(null);
  for (var j = 0; j < ids.length; j++) {
    var id = ids[j];
    if (seen[id]) continue;
    seen[id] = 1;
    try {
      if (actions && typeof actions.clearUnread === "function") {
        actions.clearUnread(id);
      } else {
        seFlyoutClearLocalUnread(id);
      }
    } catch (e) {
      seFlyoutClearLocalUnread(id);
    }
  }
  try { if (typeof seMenuKickPass === "function") seMenuKickPass(); } catch (e2) {}
  try { if (typeof syncFocusFloat === "function") syncFocusFloat(); } catch (e3) {}
  return true;
}

/* Resolve sidebar context menu identity (room, bot, or section).
 * Returns null for non-sidebar menus (message actions, dropdowns, section-add, agents). */
function seMenuFlyoutResolveTarget(menu) {
  try {
    if (!menu || !menu.isConnected) return null;
    if (menu.hasAttribute && menu.hasAttribute("data-leaving")) return null;
    var truth = typeof seMenuSecTruth === "function" ? seMenuSecTruth(menu) : null;
    if (!truth || !truth.roster) return null;
    var roster = truth.roster;
    var actions = truth.actions || null;
    var kind = truth.kind || "";
    if (kind === "section-add" || kind === "agent" || kind === "agent-session") return null;

    var unreadSet = seFlyoutReadUnreadSet();
    var hasUnread = function (entry) {
      if (!entry) return false;
      if (entry.unread || entry.hasUnread || entry.unreadCount > 0) return true;
      if (entry.id && unreadSet.has(String(entry.id))) return true;
      if (entry.sessionId && unreadSet.has(String(entry.sessionId))) return true;
      return false;
    };

    var ffEnabled = typeof seFocusFloatReadEnabled === "function" ? seFocusFloatReadEnabled() : false;

    if (kind === "section" || (!kind && truth.sectionId)) {
      var secId = truth.sectionId || truth.id;
      if (!secId) return null;
      var sections = Array.isArray(roster.sections) ? roster.sections : [];
      var sec = null;
      for (var si = 0; si < sections.length; si++) {
        if (sections[si] && String(sections[si].id) === String(secId)) { sec = sections[si]; break; }
      }
      var members = typeof seMenuSecMembers === "function" ? seMenuSecMembers(roster, secId) : [];
      var rooms = [];
      var roomIds = Object.create(null);
      if (roster.roomsById) {
        for (var rk in roster.roomsById) {
          if (Object.prototype.hasOwnProperty.call(roster.roomsById, rk)) roomIds[rk] = 1;
        }
      } else if (Array.isArray(roster.rooms)) {
        for (var rj = 0; rj < roster.rooms.length; rj++) {
          if (roster.rooms[rj] && roster.rooms[rj].id) roomIds[String(roster.rooms[rj].id)] = 1;
        }
      }
      var secUnread = false;
      var firstUnreadRoom = null;
      var firstUnread = null;
      var firstRoom = null;
      var firstMember = null;
      for (var mi = 0; mi < members.length; mi++) {
        var mem = members[mi];
        if (!mem || !mem.id) continue;
        var isRoom = !!roomIds[String(mem.id)];
        if (isRoom) rooms.push(mem);
        if (!firstMember) firstMember = { kind: isRoom ? "room" : "bot", entry: mem };
        if (isRoom && !firstRoom) firstRoom = { kind: "room", entry: mem };
        if (hasUnread(mem)) {
          secUnread = true;
          if (isRoom && !firstUnreadRoom) firstUnreadRoom = { kind: "room", entry: mem };
          if (!firstUnread) firstUnread = { kind: isRoom ? "room" : "bot", entry: mem };
        }
      }
      var chosen = firstUnreadRoom || firstUnread || firstRoom || firstMember;
      var peekTarget = chosen ? {
        kind: chosen.kind,
        id: String(chosen.entry.id),
        sessionId: String(chosen.entry.sessionId || chosen.entry.id),
        title: String(chosen.entry.name || chosen.entry.id),
        unread: hasUnread(chosen.entry),
        actions: actions,
        roster: roster,
      } : null;
      var allPinned = false;
      if (ffEnabled && rooms.length > 0 && typeof seFocusFloatHas === "function") {
        allPinned = true;
        for (var pi = 0; pi < rooms.length; pi++) {
          if (!seFocusFloatHas(rooms[pi].id)) { allPinned = false; break; }
        }
      }
      return {
        kind: "section",
        id: String(secId),
        sessionId: "",
        title: (sec && sec.name) ? String(sec.name) : String(secId),
        roster: roster,
        actions: actions,
        unread: secUnread,
        canFocusFloat: ffEnabled && rooms.length > 0,
        focusPinned: allPinned,
        peekTarget: peekTarget,
        sectionMembers: members,
        sectionRooms: rooms,
      };
    }

    var id = truth.id ? String(truth.id) : "";
    if (!id) return null;
    var room = (roster.roomsById && roster.roomsById[id]) || null;
    if (!room && Array.isArray(roster.rooms)) {
      for (var rIdx = 0; rIdx < roster.rooms.length; rIdx++) {
        if (roster.rooms[rIdx] && String(roster.rooms[rIdx].id) === id) { room = roster.rooms[rIdx]; break; }
      }
    }
    if (room || kind === "room") {
      var rTitle = (room && room.name) ? String(room.name) : id;
      var rSess = (room && room.sessionId) ? String(room.sessionId) : id;
      var rUnread = hasUnread(room || { id: id, sessionId: rSess });
      var rTarget = {
        kind: "room",
        id: id,
        sessionId: rSess,
        title: rTitle,
        roster: roster,
        actions: actions,
        unread: rUnread,
        canFocusFloat: ffEnabled,
        focusPinned: ffEnabled && typeof seFocusFloatHas === "function" ? seFocusFloatHas(id) : false,
      };
      rTarget.peekTarget = rTarget;
      return rTarget;
    }

    var bot = (roster.byId && roster.byId[id]) || null;
    if (!bot && Array.isArray(roster.bots)) {
      for (var bIdx = 0; bIdx < roster.bots.length; bIdx++) {
        if (roster.bots[bIdx] && String(roster.bots[bIdx].id) === id) { bot = roster.bots[bIdx]; break; }
      }
    }
    if (bot || kind === "bot") {
      var bTitle = (bot && bot.name) ? String(bot.name) : id;
      var bSess = (bot && bot.sessionId) ? String(bot.sessionId) : id;
      var bUnread = hasUnread(bot || { id: id, sessionId: bSess });
      var bTarget = {
        kind: "bot",
        id: id,
        sessionId: bSess,
        title: bTitle,
        roster: roster,
        actions: actions,
        unread: bUnread,
        canFocusFloat: false,
        focusPinned: false,
      };
      bTarget.peekTarget = bTarget;
      return bTarget;
    }

    return null;
  } catch (e) {
    return null;
  }
}

function sePeekApiCall(endpoint, payload, signal) {
  return fetch("/api/bot", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: endpoint, payload: payload || {} }),
    signal: signal,
  }).then(function (res) {
    return res.text().then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) {}
      if (!data || data.ok !== true) {
        var msg = (data && data.error && (data.error.message || data.error.code)) ||
          (data && (data.error || data.code)) || ("HTTP " + res.status);
        throw new Error(String(msg));
      }
      return data.value;
    });
  });
}

function sePeekCacheGet(key) {
  return Object.prototype.hasOwnProperty.call(sePeekThumbCache, key) ? sePeekThumbCache[key] : null;
}

function sePeekCacheSet(key, url) {
  if (!Object.prototype.hasOwnProperty.call(sePeekThumbCache, key)) {
    sePeekThumbKeys.push(key);
    while (sePeekThumbKeys.length > SE_PEEK_THUMB_CACHE_MAX) {
      var oldest = sePeekThumbKeys.shift();
      delete sePeekThumbCache[oldest];
    }
  }
  sePeekThumbCache[key] = url;
}

function sePeekFormatTime(ts, zh) {
  if (typeof ts !== "number" || !isFinite(ts) || ts <= 0) return "";
  try {
    var diff = Date.now() - ts;
    if (diff >= 0 && diff < 60000) return zh ? "刚刚" : "now";
    if (diff >= 0 && diff < 3600000) return Math.floor(diff / 60000) + (zh ? "分钟前" : "m");
    var d = new Date(ts);
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    return hh + ":" + mm;
  } catch (e) {
    return "";
  }
}

function sePeekLoadThumb(desc, imgEl, fallbackEl, signal) {
  if (!desc || !imgEl) return;
  if (desc.kind === "direct" && desc.path) {
    imgEl.setAttribute("src", desc.path);
    return;
  }
  var cacheKey = desc.kind + "|" + (desc.sessionId || "") + "|" + (desc.attachmentId || desc.path || "");
  var cached = sePeekCacheGet(cacheKey);
  if (cached) {
    imgEl.setAttribute("src", cached);
    return;
  }
  var req = null;
  if (desc.kind === "image" && desc.sessionId && desc.attachmentId) {
    req = sePeekApiCall("image", {
      sessionId: desc.sessionId,
      attachmentId: desc.attachmentId,
      preview: true,
    }, signal).then(function (val) {
      var b64 = val && (val.data || val.bytes);
      var mime = (val && val.mime) || desc.mime || "image/png";
      return b64 ? ("data:" + mime + ";base64," + b64) : null;
    });
  } else if (desc.kind === "md-image" && desc.sessionId && desc.path) {
    var pl = { sessionId: desc.sessionId, path: desc.path };
    if (desc.botId) pl.botId = desc.botId;
    req = sePeekApiCall("markdown-image", pl, signal).then(function (val) {
      var b64 = val && (val.bytes || val.data);
      var mime = (val && val.mime) || "image/png";
      return b64 ? ("data:" + mime + ";base64," + b64) : null;
    });
  }
  if (!req) {
    if (fallbackEl) fallbackEl.hidden = false;
    if (imgEl) imgEl.hidden = true;
    return;
  }
  req.then(function (dataUrl) {
    if (signal && signal.aborted) return;
    if (!dataUrl || !imgEl.isConnected) {
      if (fallbackEl) fallbackEl.hidden = false;
      imgEl.hidden = true;
      return;
    }
    sePeekCacheSet(cacheKey, dataUrl);
    imgEl.setAttribute("src", dataUrl);
    imgEl.hidden = false;
    if (fallbackEl) fallbackEl.hidden = true;
  }, function () {
    if (signal && signal.aborted) return;
    imgEl.hidden = true;
    if (fallbackEl) fallbackEl.hidden = false;
  });
}

function sePeekPosition() {
  try {
    if (!sePeekEl || !sePeekEl.isConnected || !seFlyoutMenu || !seFlyoutMenu.isConnected) return;
    var mr = seFlyoutMenu.getBoundingClientRect();
    var fr = (seFlyoutEl && seFlyoutEl.isConnected) ? seFlyoutEl.getBoundingClientRect() : mr;
    var pr = sePeekEl.getBoundingClientRect();
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 900;
    var placed = sePeekComputeRect(
      mr,
      fr,
      { width: SE_PEEK_MAX_W, height: pr.height > 40 ? pr.height : 240 },
      { width: vw, height: vh }
    );
    sePeekEl.style.left = placed.left + "px";
    sePeekEl.style.top = placed.top + "px";
    sePeekEl.style.width = placed.width + "px";
    sePeekEl.setAttribute("data-se-peek-side", placed.side);
  } catch (e) {}
}

function sePeekClose() {
  if (sePeekAbort) {
    try { sePeekAbort.abort(); } catch (e) {}
    sePeekAbort = null;
  }
  sePeekTargetKey = "";
  if (sePeekEl) {
    try { sePeekEl.remove(); } catch (e2) {}
    sePeekEl = null;
  }
  try {
    if (seFlyoutEl) {
      var btn = seFlyoutEl.querySelector('[data-se-flyout-act="peek"]');
      if (btn) btn.setAttribute("aria-pressed", "false");
    }
  } catch (e3) {}
}

function sePeekRenderMessages(bodyEl, messages, signal, zh) {
  while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
  if (!messages || !messages.length) {
    var empty = document.createElement("div");
    empty.className = "se-peek-state";
    empty.textContent = zh ? "暂无可预览消息" : "No messages to preview";
    bodyEl.appendChild(empty);
    return;
  }
  for (var i = 0; i < messages.length; i++) {
    var m = messages[i];
    var row = document.createElement("div");
    row.className = "se-peek-msg";
    row.setAttribute("data-se-peek-role", m.role || "bot");

    var meta = document.createElement("div");
    meta.className = "se-peek-msg-meta";
    var who = document.createElement("span");
    who.className = "se-peek-sender";
    who.textContent = m.sender || "";
    meta.appendChild(who);
    var tStr = sePeekFormatTime(m.time, zh);
    if (tStr) {
      var tm = document.createElement("span");
      tm.className = "se-peek-time";
      tm.textContent = tStr;
      meta.appendChild(tm);
    }
    row.appendChild(meta);

    if (m.text) {
      var txt = document.createElement("div");
      txt.className = "se-peek-text";
      txt.textContent = m.text;
      row.appendChild(txt);
    }

    if ((m.thumbs && m.thumbs.length) || (m.files && m.files.length)) {
      var media = document.createElement("div");
      media.className = "se-peek-media";
      for (var ti = 0; ti < (m.thumbs ? m.thumbs.length : 0); ti++) {
        var td = m.thumbs[ti];
        var box = document.createElement("span");
        box.className = "se-peek-thumb";
        box.setAttribute("title", td.alt || "");
        var img = document.createElement("img");
        img.className = "se-peek-thumb-img";
        img.setAttribute("alt", td.alt || "");
        img.setAttribute("loading", "lazy");
        var fb = document.createElement("span");
        fb.className = "se-peek-thumb-fb";
        fb.textContent = td.alt || "IMG";
        fb.hidden = true;
        (function (im, fallback) {
          im.addEventListener("error", function () {
            im.hidden = true;
            fallback.hidden = false;
          });
        })(img, fb);
        box.appendChild(img);
        box.appendChild(fb);
        media.appendChild(box);
        sePeekLoadThumb(td, img, fb, signal);
      }
      for (var fi = 0; fi < (m.files ? m.files.length : 0); fi++) {
        var fd = m.files[fi];
        var chip = document.createElement("span");
        chip.className = "se-peek-file";
        chip.setAttribute("title", fd.path || fd.name);
        chip.appendChild(seFlyoutSvg("file"));
        var fn = document.createElement("span");
        fn.className = "se-peek-file-name";
        fn.textContent = fd.name;
        chip.appendChild(fn);
        media.appendChild(chip);
      }
      row.appendChild(media);
    }
    bodyEl.appendChild(row);
  }
}

function sePeekOpen(menu, target) {
  try {
    if (!menu || !menu.isConnected || !target) return false;
    var pt = target.peekTarget || target;
    if (!pt || !pt.id) return false;
    var key = pt.kind + ":" + pt.id;
    if (sePeekEl && sePeekEl.isConnected && sePeekTargetKey === key) {
      sePeekClose();
      return true;
    }
    sePeekClose();

    var zh = seFlyoutIsZh();
    sePeekTargetKey = key;
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    sePeekAbort = ctrl;
    var signal = ctrl ? ctrl.signal : undefined;

    var card = document.createElement("div");
    card.className = "se-peek-card";
    card.setAttribute(SE_PEEK_CARD_ATTR, "");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", (zh ? "预览 " : "Peek ") + pt.title);
    card.__seFlyoutFibre = FIBRE;

    var stopHostClose = function (e) {
      try { e.stopPropagation(); } catch (e0) {}
    };
    card.addEventListener("pointerdown", stopHostClose);
    card.addEventListener("mousedown", stopHostClose);

    var head = document.createElement("div");
    head.className = "se-peek-head";
    var titleWrap = document.createElement("div");
    titleWrap.className = "se-peek-title-wrap";
    var titleEl = document.createElement("span");
    titleEl.className = "se-peek-title";
    titleEl.textContent = pt.title;
    titleWrap.appendChild(titleEl);
    var badgeEl = document.createElement("span");
    badgeEl.className = "se-peek-badge";
    badgeEl.textContent = zh ? "只读预览" : "Read-only";
    titleWrap.appendChild(badgeEl);
    head.appendChild(titleWrap);

    var acts = document.createElement("div");
    acts.className = "se-peek-head-acts";

    var markBtn = document.createElement("button");
    markBtn.type = "button";
    markBtn.className = "se-peek-act-btn";
    markBtn.setAttribute("data-se-peek-mark-read", "");
    markBtn.setAttribute("title", zh ? "标为已读" : "Mark as read");
    markBtn.setAttribute("aria-label", zh ? "标为已读" : "Mark as read");
    if (pt.unread) markBtn.setAttribute("data-se-unread", "true");
    markBtn.appendChild(seFlyoutSvg("mark-read"));
    var markSpan = document.createElement("span");
    markSpan.textContent = zh ? "已读" : "Read";
    markBtn.appendChild(markSpan);
    markBtn.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      seMenuMarkReadTarget(pt);
      pt.unread = false;
      markBtn.removeAttribute("data-se-unread");
      markBtn.setAttribute("data-se-done", "true");
      markBtn.disabled = true;
      if (seFlyoutEl) {
        var mr = seFlyoutEl.querySelector('[data-se-flyout-act="mark-read"]');
        if (mr) mr.removeAttribute("data-se-unread");
      }
    });
    acts.appendChild(markBtn);

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "se-peek-close";
    closeBtn.setAttribute("data-se-peek-close", "");
    closeBtn.setAttribute("title", zh ? "关闭预览" : "Close peek");
    closeBtn.setAttribute("aria-label", zh ? "关闭预览" : "Close peek");
    closeBtn.appendChild(seFlyoutSvg("close"));
    closeBtn.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      sePeekClose();
    });
    acts.appendChild(closeBtn);

    head.appendChild(acts);
    card.appendChild(head);

    var body = document.createElement("div");
    body.className = "se-peek-body";
    var loading = document.createElement("div");
    loading.className = "se-peek-state";
    loading.textContent = zh ? "正在拉取最近消息…" : "Loading recent messages…";
    body.appendChild(loading);
    card.appendChild(body);

    document.body.appendChild(card);
    sePeekEl = card;
    if (seFlyoutEl) {
      var pBtn = seFlyoutEl.querySelector('[data-se-flyout-act="peek"]');
      if (pBtn) pBtn.setAttribute("aria-pressed", "true");
    }
    seFlyoutPosition();
    sePeekPosition();

    var ep = pt.kind === "room" ? "room-chat" : "chat";
    var payload = pt.kind === "room" ? { roomId: pt.id } : { botId: pt.id };
    sePeekApiCall(ep, payload, signal).then(function (val) {
      if (signal && signal.aborted) return;
      if (!sePeekEl || sePeekEl !== card || !card.isConnected) return;
      var rawItems = (val && Array.isArray(val.items)) ? val.items : [];
      var msgs = sePeekExtractMessages(rawItems, {
        limit: SE_PEEK_MSG_LIMIT,
        fallbackSessionId: (val && val.sessionId) || pt.sessionId || pt.id,
        defaultBotName: pt.title,
        zh: zh,
      });
      if (!msgs.length && pt.roster && pt.roster.botTails && pt.roster.botTails[pt.id]) {
        var tail = pt.roster.botTails[pt.id];
        if (tail && tail.preview) {
          msgs = [{
            id: "tail:" + pt.id,
            role: "bot",
            sender: pt.title,
            text: sePeekCleanExcerpt(tail.preview, SE_PEEK_TEXT_MAX),
            time: tail.lastAt || null,
            thumbs: [],
            files: [],
          }];
        }
      }
      sePeekRenderMessages(body, msgs, signal, zh);
      sePeekPosition();
    }, function () {
      if (signal && signal.aborted) return;
      if (!sePeekEl || sePeekEl !== card || !card.isConnected) return;
      var tailPreview = pt.roster && pt.roster.botTails && pt.roster.botTails[pt.id] && pt.roster.botTails[pt.id].preview;
      if (tailPreview) {
        sePeekRenderMessages(body, [{
          id: "tail:" + pt.id,
          role: "bot",
          sender: pt.title,
          text: sePeekCleanExcerpt(tailPreview, SE_PEEK_TEXT_MAX),
          time: pt.roster.botTails[pt.id].lastAt || null,
          thumbs: [],
          files: [],
        }], signal, zh);
      } else {
        while (body.firstChild) body.removeChild(body.firstChild);
        var errEl = document.createElement("div");
        errEl.className = "se-peek-state";
        errEl.textContent = zh ? "暂无法预览该会话" : "Preview unavailable";
        body.appendChild(errEl);
      }
      sePeekPosition();
    });
    return true;
  } catch (e) {
    return false;
  }
}

function seFlyoutPosition() {
  try {
    if (!seFlyoutEl || !seFlyoutEl.isConnected || !seFlyoutMenu || !seFlyoutMenu.isConnected) return;
    if (seFlyoutMenu.hasAttribute && seFlyoutMenu.hasAttribute("data-leaving")) {
      seMenuFlyoutHide();
      return;
    }
    var mr = seFlyoutMenu.getBoundingClientRect();
    if (!mr || (mr.width <= 0 && mr.height <= 0)) {
      seMenuFlyoutHide();
      return;
    }
    var btnCount = seFlyoutEl.querySelectorAll("button").length || 2;
    var colW = 36;
    var colH = btnCount * 28 + Math.max(0, btnCount - 1) * 2 + 8;
    var rowW = btnCount * 28 + Math.max(0, btnCount - 1) * 2 + 8;
    var rowH = 36;
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 900;
    var placed = seMenuFlyoutComputeRect(
      mr,
      { width: colW, height: colH, rowWidth: rowW, rowHeight: rowH },
      { width: vw, height: vh }
    );
    seFlyoutEl.setAttribute("data-se-flyout-side", placed.side);
    seFlyoutEl.setAttribute("data-se-flyout-orient", placed.orient);
    seFlyoutEl.style.left = placed.left + "px";
    seFlyoutEl.style.top = placed.top + "px";
    if (sePeekEl && sePeekEl.isConnected) sePeekPosition();
  } catch (e) {}
}

function seFlyoutOnKeyDown(e) {
  try {
    if (!e || e.key !== "Escape") return;
    if (!seFlyoutEl && !sePeekEl) return;
    var menu = seFlyoutMenu;
    var actions = seFlyoutTarget && seFlyoutTarget.actions;
    seMenuFlyoutHide();
    if (menu && menu.isConnected && actions && typeof actions.closeMenu === "function") {
      try { actions.closeMenu(); } catch (e1) {}
    }
  } catch (err) {}
}

function seFlyoutOnPointerDown(e) {
  try {
    if (!seFlyoutEl && !sePeekEl) return;
    var t = e && e.target;
    if (t && typeof t.closest === "function") {
      if (t.closest("[" + SE_MENU_FLYOUT_ATTR + "]")) return;
      if (t.closest("[" + SE_PEEK_CARD_ATTR + "]")) return;
      if (t.closest(".bt-menu")) return;
    }
    seMenuFlyoutHide();
  } catch (err) {}
}

function seFlyoutOnViewportChange() {
  if (!seFlyoutMenu || !seFlyoutMenu.isConnected) {
    seMenuFlyoutHide();
    return;
  }
  seFlyoutPosition();
}

function seFlyoutBindLifecycle(menu) {
  seFlyoutUnbindLifecycle();
  try {
    if (!seFlyoutListenersBound && typeof document.addEventListener === "function") {
      document.addEventListener("keydown", seFlyoutOnKeyDown, true);
      document.addEventListener("pointerdown", seFlyoutOnPointerDown, true);
      if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("resize", seFlyoutOnViewportChange);
        window.addEventListener("scroll", seFlyoutOnViewportChange, true);
      }
      seFlyoutListenersBound = true;
    }
    if (typeof MutationObserver === "function" && menu) {
      seFlyoutMenuObs = new MutationObserver(function () {
        if (!menu.isConnected || (menu.hasAttribute && menu.hasAttribute("data-leaving"))) {
          seMenuFlyoutHide();
          return;
        }
        seFlyoutPosition();
      });
      seFlyoutMenuObs.observe(menu, {
        attributes: true,
        attributeFilter: ["data-leaving", "style", "class"],
      });
      var parent = menu.parentNode || document.body;
      if (parent) {
        seFlyoutBodyObs = new MutationObserver(function () {
          if (!menu.isConnected || (menu.hasAttribute && menu.hasAttribute("data-leaving"))) {
            seMenuFlyoutHide();
          }
        });
        seFlyoutBodyObs.observe(parent, { childList: true });
      }
    }
  } catch (e) {}
}

function seFlyoutUnbindLifecycle() {
  if (seFlyoutRaf !== null && typeof cancelAnimationFrame === "function") {
    try { cancelAnimationFrame(seFlyoutRaf); } catch (e0) {}
    seFlyoutRaf = null;
  }
  try { if (seFlyoutMenuObs) seFlyoutMenuObs.disconnect(); } catch (e1) {}
  seFlyoutMenuObs = null;
  try { if (seFlyoutBodyObs) seFlyoutBodyObs.disconnect(); } catch (e2) {}
  seFlyoutBodyObs = null;
  if (seFlyoutListenersBound) {
    try {
      if (typeof document.removeEventListener === "function") {
        document.removeEventListener("keydown", seFlyoutOnKeyDown, true);
        document.removeEventListener("pointerdown", seFlyoutOnPointerDown, true);
      }
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("resize", seFlyoutOnViewportChange);
        window.removeEventListener("scroll", seFlyoutOnViewportChange, true);
      }
    } catch (e3) {}
    seFlyoutListenersBound = false;
  }
}

function seMenuFlyoutHide() {
  sePeekClose();
  seFlyoutUnbindLifecycle();
  if (seFlyoutEl) {
    try { seFlyoutEl.remove(); } catch (e) {}
    seFlyoutEl = null;
  }
  seFlyoutMenu = null;
  seFlyoutTarget = null;
}

function seMenuFlyoutBuild(menu, target) {
  var zh = seFlyoutIsZh();
  var wrap = document.createElement("div");
  wrap.className = "se-menu-flyout";
  wrap.setAttribute(SE_MENU_FLYOUT_ATTR, "");
  wrap.setAttribute("role", "toolbar");
  wrap.setAttribute("aria-label", zh ? "快捷动作" : "Quick actions");
  wrap.setAttribute("data-se-flyout-kind", target.kind);
  wrap.setAttribute("data-se-flyout-target", target.id);
  wrap.__seFlyoutFibre = FIBRE;

  var stopHostClose = function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  };
  wrap.addEventListener("pointerdown", stopHostClose);
  wrap.addEventListener("mousedown", stopHostClose);

  var mkBtn = function (act, iconKind, label, pressed, unread, onClick) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "se-menu-flyout-btn";
    btn.setAttribute("data-se-flyout-act", act);
    btn.setAttribute("title", label);
    btn.setAttribute("aria-label", label);
    if (pressed !== null) btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    if (unread) btn.setAttribute("data-se-unread", "true");
    btn.appendChild(seFlyoutSvg(iconKind));
    btn.addEventListener("pointerdown", stopHostClose);
    btn.addEventListener("mousedown", stopHostClose);
    btn.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      onClick(btn);
    });
    wrap.appendChild(btn);
    return btn;
  };

  // 1) Room/Chat Peek
  if (target.peekTarget) {
    var peekLabel = target.kind === "section"
      ? (zh ? ("偷看分组动态：" + target.peekTarget.title) : ("Peek: " + target.peekTarget.title))
      : (zh ? "偷看最近消息" : "Peek recent messages");
    mkBtn("peek", "peek", peekLabel, false, false, function () {
      sePeekOpen(menu, target);
    });
  }

  // 2) Mark as Read
  var readLabel = target.kind === "section"
    ? (zh ? "整组标为已读" : "Mark section as read")
    : (zh ? "标为已读" : "Mark as read");
  mkBtn("mark-read", "mark-read", readLabel, null, !!target.unread, function () {
    seMenuMarkReadTarget(target);
    var acts = target.actions;
    seMenuFlyoutHide();
    if (typeof seMenuDismiss === "function") seMenuDismiss(menu, acts);
  });

  // 3) Focus Float Toggle (rooms and sections with rooms)
  if (target.canFocusFloat) {
    var ffLabel = target.kind === "section"
      ? (target.focusPinned
        ? (zh ? "将本组从 Focus 浮层移回" : "Return section from Focus")
        : (zh ? "固定本组群聊到 Focus 浮层" : "Pin section to Focus"))
      : (target.focusPinned
        ? (zh ? "从 Focus 浮层移回" : "Return from Focus")
        : (zh ? "固定到 Focus 浮层" : "Pin to Focus"));
    mkBtn("focus-float", "focus-float", ffLabel, !!target.focusPinned, false, function () {
      var acts = target.actions;
      if (target.kind === "section") {
        var rooms = target.sectionRooms || [];
        for (var i = 0; i < rooms.length; i++) {
          if (target.focusPinned) {
            if (typeof seFocusFloatRestore === "function") seFocusFloatRestore(rooms[i].id);
          } else {
            if (typeof seFocusFloatExtract === "function") seFocusFloatExtract(rooms[i].id);
          }
        }
      } else {
        if (target.focusPinned) {
          if (typeof seFocusFloatRestore === "function") seFocusFloatRestore(target.id);
        } else {
          if (typeof seFocusFloatExtract === "function") seFocusFloatExtract(target.id);
        }
      }
      seMenuFlyoutHide();
      if (typeof seMenuDismiss === "function") seMenuDismiss(menu, acts);
      try { if (typeof syncFocusFloat === "function") syncFocusFloat(); } catch (e1) {}
      try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
    });
  }

  return wrap;
}

function seMenuFlyoutSync(menu) {
  try {
    var target = seMenuFlyoutResolveTarget(menu);
    if (!target) {
      seMenuFlyoutHide();
      return false;
    }
    var sig = target.kind + "|" + target.id + "|" + (target.unread ? "1" : "0") + "|" +
      (target.canFocusFloat ? "1" : "0") + "|" + (target.focusPinned ? "1" : "0") + "|" +
      (target.peekTarget ? target.peekTarget.id : "");

    if (seFlyoutEl && seFlyoutEl.isConnected && seFlyoutMenu === menu && seFlyoutEl.__seFlyoutSig === sig) {
      seFlyoutTarget = target;
      seFlyoutPosition();
      return true;
    }

    var keepPeek = sePeekEl && sePeekEl.isConnected && seFlyoutMenu === menu &&
      seFlyoutTarget && seFlyoutTarget.id === target.id && seFlyoutTarget.kind === target.kind;
    if (!keepPeek) sePeekClose();

    if (seFlyoutEl) {
      try { seFlyoutEl.remove(); } catch (e0) {}
      seFlyoutEl = null;
    }
    seFlyoutMenu = menu;
    seFlyoutTarget = target;

    var wrap = seMenuFlyoutBuild(menu, target);
    wrap.__seFlyoutSig = sig;
    if (keepPeek) {
      var pBtn = wrap.querySelector('[data-se-flyout-act="peek"]');
      if (pBtn) pBtn.setAttribute("aria-pressed", "true");
    }
    document.body.appendChild(wrap);
    seFlyoutEl = wrap;
    seFlyoutBindLifecycle(menu);
    seFlyoutPosition();

    // Reposition once after host menu's useLayoutEffect / reclamp settles.
    if (typeof requestAnimationFrame === "function") {
      if (seFlyoutRaf !== null && typeof cancelAnimationFrame === "function") {
        try { cancelAnimationFrame(seFlyoutRaf); } catch (e1) {}
      }
      seFlyoutRaf = requestAnimationFrame(function () {
        seFlyoutRaf = null;
        seFlyoutPosition();
      });
    }
    try {
      if (typeof menu.getAnimations === "function") {
        var anims = menu.getAnimations();
        if (anims && anims.length && typeof Promise !== "undefined" && Promise.all) {
          var settled = [];
          for (var ai = 0; ai < anims.length; ai++) {
            try { settled.push(anims[ai].finished.catch(function () {})); } catch (eA) {}
          }
          if (settled.length) {
            Promise.all(settled).then(function () {
              if (seFlyoutMenu === menu) seFlyoutPosition();
            });
          }
        }
      }
    } catch (eAnim) {}
    return true;
  } catch (e) {
    return false;
  }
}

function seMenuFlyoutDispose() {
  seMenuFlyoutHide();
  try {
    if (typeof document !== "undefined") {
      var flyouts = document.querySelectorAll("[" + SE_MENU_FLYOUT_ATTR + "]");
      for (var i = 0; i < flyouts.length; i++) {
        if (flyouts[i].__seFlyoutFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
          flyouts[i].remove();
        }
      }
      var peeks = document.querySelectorAll("[" + SE_PEEK_CARD_ATTR + "]");
      for (var j = 0; j < peeks.length; j++) {
        if (peeks[j].__seFlyoutFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
          peeks[j].remove();
        }
      }
    }
  } catch (e) {}
  sePeekThumbCache = Object.create(null);
  sePeekThumbKeys = [];
}
