// @segment: ambient-drop
/* ---- Ambient Drop-to-Room (UX-4) -----------------------------------------
 * Drag screenshots, files, or text over any Focus Float capsule, collapsed
 * sidebar section pill, or sidebar room/bot row to highlight the drop target
 * with zero layout shift. Dropping opens a 1-line inline compose bar beside
 * the capsule (press Enter to send immediately or add a short instruction)
 * and delivers silently via host /api/bot (including stage-image / stage-file
 * attachment bridge) without switching the active conversation or disturbing
 * scroll position. Shows a top confirmation toast with a one-click Jump action
 * and cleans up all listeners, timers, object URLs, and DOM on dispose().
 */

// >>> AMBIENT-DROP-CORE
var SE_DROP_BAR_GAP = 8;
var SE_DROP_BAR_PAD = 8;
var SE_DROP_BAR_MIN_W = 260;
var SE_DROP_BAR_MAX_W = 420;
var SE_DROP_BAR_EST_H = 46;
var SE_DROP_MAX_FILES = 10;
var SE_DROP_STAGE_MAX_BYTES = 16 * 1024 * 1024;
var SE_DROP_UPLOAD_MAX_BYTES = 64 * 1024 * 1024;
var SE_DROP_SINGLE_LINE_MAX = 180;
var SE_DROP_IMAGE_MIME = {
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/png": "image/png",
  "image/webp": "image/webp",
  "image/gif": "image/gif",
};
var SE_DROP_IMAGE_EXT = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

function seDropClamp(v, min, max) {
  if (max < min) return min;
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

function seDropInferImageType(file) {
  if (!file) return "";
  var raw = String(file.type || "").split(";")[0].trim().toLowerCase();
  if (SE_DROP_IMAGE_MIME[raw]) return SE_DROP_IMAGE_MIME[raw];
  var name = String(file.name || "").trim();
  var m = /\.([a-z0-9]+)$/i.exec(name);
  if (m && SE_DROP_IMAGE_EXT[m[1].toLowerCase()]) {
    return SE_DROP_IMAGE_EXT[m[1].toLowerCase()];
  }
  return "";
}

function seDropHasDragPayload(dt) {
  if (!dt) return false;
  try {
    if (dt.files && dt.files.length > 0) return true;
  } catch (e0) {}
  try {
    var types = dt.types;
    if (types && typeof types.length === "number") {
      for (var i = 0; i < types.length; i++) {
        var t = String(types[i] || "").toLowerCase();
        if (t === "files" || t === "text/plain" || t === "text/uri-list") return true;
      }
    }
  } catch (e1) {}
  try {
    if (dt.items && dt.items.length > 0) {
      for (var j = 0; j < dt.items.length; j++) {
        var it = dt.items[j];
        if (it && (it.kind === "file" || it.kind === "string")) return true;
      }
    }
  } catch (e2) {}
  return false;
}

function seDropExtractPayload(dt) {
  if (!dt) return null;
  var images = [];
  var files = [];
  var rawFiles = [];
  try {
    if (dt.files && dt.files.length > 0) {
      for (var i = 0; i < dt.files.length && rawFiles.length < SE_DROP_MAX_FILES; i++) {
        if (dt.files[i]) rawFiles.push(dt.files[i]);
      }
    } else if (dt.items && dt.items.length > 0) {
      for (var j = 0; j < dt.items.length && rawFiles.length < SE_DROP_MAX_FILES; j++) {
        var item = dt.items[j];
        if (item && item.kind === "file" && typeof item.getAsFile === "function") {
          var f = item.getAsFile();
          if (f) rawFiles.push(f);
        }
      }
    }
  } catch (eF) {}

  for (var fi = 0; fi < rawFiles.length; fi++) {
    var file = rawFiles[fi];
    var imgType = seDropInferImageType(file);
    var name = String(file.name || (imgType ? "image.png" : "file")).trim() || "file";
    var size = typeof file.size === "number" && isFinite(file.size) ? file.size : 0;
    if (imgType) {
      images.push({ file: file, name: name, mediaType: imgType, size: size });
    } else {
      files.push({
        file: file,
        name: name,
        mediaType: String(file.type || "application/octet-stream").split(";")[0].trim() || "application/octet-stream",
        size: size,
      });
    }
  }

  var droppedText = "";
  try {
    if (typeof dt.getData === "function") {
      droppedText = String(dt.getData("text/plain") || "").trim();
      if (!droppedText) {
        var uriList = String(dt.getData("text/uri-list") || "")
          .split(/\r?\n/)
          .filter(function (line) { return line && line.charAt(0) !== "#"; })
          .join("\n")
          .trim();
        if (uriList) droppedText = uriList;
      }
    }
  } catch (eT) {}

  if (!images.length && !files.length && !droppedText) return null;
  return {
    images: images,
    files: files,
    droppedText: droppedText,
  };
}

function seDropIsShortSingleLine(text) {
  var s = String(text || "").trim();
  return s.length > 0 && s.length <= SE_DROP_SINGLE_LINE_MAX && s.indexOf("\n") === -1 && s.indexOf("\r") === -1;
}

function seDropComposeText(payload, inputValue, prefilledSingleLine) {
  var note = String(inputValue == null ? "" : inputValue).trim();
  var dropped = String((payload && payload.droppedText) || "").trim();
  if (prefilledSingleLine) return note;
  if (dropped && note) return note + "\n\n" + dropped;
  return note || dropped;
}

function seDropBytesToBase64(bytes) {
  var arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  var chunk = 0x8000;
  var bin = "";
  for (var i = 0; i < arr.length; i += chunk) {
    var slice = arr.subarray(i, Math.min(arr.length, i + chunk));
    bin += String.fromCharCode.apply(null, slice);
  }
  return btoa(bin);
}

/* Compute viewport-clamped position for the 1-line drop bar beside the target
 * capsule with zero overlap and zero viewport overflow on 1280x900 & 584x900. */
function seDropComputeBarRect(anchorRect, barSize, viewport, opts) {
  var o = opts || {};
  var gap = typeof o.gap === "number" ? o.gap : SE_DROP_BAR_GAP;
  var pad = typeof o.pad === "number" ? o.pad : SE_DROP_BAR_PAD;
  var minW = typeof o.minWidth === "number" ? o.minWidth : SE_DROP_BAR_MIN_W;
  var maxW = typeof o.maxWidth === "number" ? o.maxWidth : SE_DROP_BAR_MAX_W;
  var vw = Math.max(200, (viewport && viewport.width) || 1280);
  var vh = Math.max(160, (viewport && viewport.height) || 900);
  var wantW = seDropClamp((barSize && barSize.width) || maxW, Math.min(minW, vw - pad * 2), Math.min(maxW, vw - pad * 2));
  var barH = Math.max(38, Math.min((barSize && barSize.height) || SE_DROP_BAR_EST_H, vh - pad * 2));

  var ar = anchorRect || { left: pad, top: pad + 100, right: pad + 80, bottom: pad + 156, width: 80, height: 56 };
  var aRight = typeof ar.right === "number" ? ar.right : (ar.left + (ar.width || 0));
  var aBottom = typeof ar.bottom === "number" ? ar.bottom : (ar.top + (ar.height || 0));
  var aMidY = (ar.top + aBottom) / 2;
  var centeredTop = Math.round(seDropClamp(aMidY - barH / 2, pad, vh - pad - barH));

  // 1) Preferred: right of the capsule (adapting width smoothly down to minW)
  var availRight = (vw - pad) - (aRight + gap);
  if (availRight >= Math.min(minW, vw - pad * 2)) {
    return {
      left: Math.round(aRight + gap),
      top: centeredTop,
      width: Math.round(Math.min(wantW, availRight)),
      side: "right",
    };
  }
  // 2) Flip horizontally: left of the capsule
  var availLeft = (ar.left - gap) - pad;
  if (availLeft >= Math.min(minW, vw - pad * 2)) {
    var wL = Math.round(Math.min(wantW, availLeft));
    return {
      left: Math.round(ar.left - gap - wL),
      top: centeredTop,
      width: wL,
      side: "left",
    };
  }
  // 3) Narrow fallback: below or above the capsule, clamped horizontally
  var wStack = Math.round(Math.min(wantW, vw - pad * 2));
  var leftStack = Math.round(seDropClamp(ar.left, pad, vw - pad - wStack));
  if (aBottom + gap + barH <= vh - pad) {
    return {
      left: leftStack,
      top: Math.round(aBottom + gap),
      width: wStack,
      side: "bottom",
    };
  }
  return {
    left: leftStack,
    top: Math.round(seDropClamp(ar.top - gap - barH, pad, vh - pad - barH)),
    width: wStack,
    side: "top",
  };
}
// <<< AMBIENT-DROP-CORE

var seDropMounted = false;
var seDropBoundDoc = [];
var seDropBoundWin = [];
var seDropHoverEls = [];
var seDropHoverTarget = null;
var seDropBarEl = null;
var seDropBarState = null;
var seDropToastEl = null;
var seDropToastTimer = null;
var seDropAbort = null;
var seDropPreviewUrls = [];
var seDropLeaveTimer = null;

function seDropIsZh() {
  try {
    return (document.documentElement.lang || "zh").toLowerCase().indexOf("zh") === 0;
  } catch (e) {
    return true;
  }
}

function seDropIsFocusDragging() {
  try {
    if (typeof getSeFfDragState === "function") return !!getSeFfDragState();
  } catch (e0) {}
  try {
    if (typeof seFfDragState !== "undefined" && seFfDragState) return true;
  } catch (e1) {}
  return false;
}

function seDropResolveHostSafe() {
  try {
    if (typeof seFfResolveHost === "function") return seFfResolveHost();
  } catch (e) {}
  return null;
}

function seDropRectContains(rect, x, y, slop) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return false;
  var s = slop || 0;
  return x >= rect.left - s && x <= rect.right + s && y >= rect.top - s && y <= rect.bottom + s;
}

function seDropLabelFromRow(row, fallbackId) {
  try {
    var title = row && row.getAttribute ? (row.getAttribute("title") || "") : "";
    if (title.trim()) return title.trim();
    var aria = row && row.getAttribute ? (row.getAttribute("aria-label") || "") : "";
    if (aria.trim()) return aria.split(/[·,，]/)[0].trim() || aria.trim();
    var txt = row && row.textContent ? String(row.textContent).trim() : "";
    if (txt) return txt.slice(0, 48);
  } catch (e) {}
  return String(fallbackId || "");
}

function seDropLookupInRoster(roster, kind, id) {
  if (!roster || !id) return null;
  var sid = String(id);
  if (kind === "room") {
    if (roster.roomsById && roster.roomsById[sid]) return roster.roomsById[sid];
    if (Array.isArray(roster.rooms)) {
      for (var i = 0; i < roster.rooms.length; i++) {
        if (roster.rooms[i] && String(roster.rooms[i].id) === sid) return roster.rooms[i];
      }
    }
    return null;
  }
  if (roster.byId && roster.byId[sid]) return roster.byId[sid];
  if (Array.isArray(roster.bots)) {
    for (var j = 0; j < roster.bots.length; j++) {
      if (roster.bots[j] && String(roster.bots[j].id) === sid) return roster.bots[j];
    }
  }
  return null;
}

function seDropCollectSectionCandidates(secId, roster, inFocusFloat) {
  var out = [];
  var seen = Object.create(null);
  function addCandidate(kind, entry) {
    if (!entry || !entry.id) return;
    var cid = String(entry.id);
    if (seen[cid]) return;
    seen[cid] = 1;
    out.push({
      kind: kind,
      id: cid,
      sessionId: String(entry.sessionId || cid),
      title: String(entry.name || cid),
    });
  }

  if (inFocusFloat && typeof seFocusFloatReadRooms === "function") {
    var ffIds = seFocusFloatReadRooms();
    for (var fi = 0; fi < ffIds.length; fi++) {
      var rObj = seDropLookupInRoster(roster, "room", ffIds[fi]);
      if (rObj && (!secId || String(rObj.sectionId || "") === String(secId))) {
        addCandidate("room", rObj);
      }
    }
  }

  if (roster && secId) {
    if (Array.isArray(roster.rooms)) {
      for (var ri = 0; ri < roster.rooms.length; ri++) {
        var r = roster.rooms[ri];
        if (r && String(r.sectionId || "") === String(secId)) addCandidate("room", r);
      }
    }
    if (Array.isArray(roster.bots)) {
      for (var bi = 0; bi < roster.bots.length; bi++) {
        var b = roster.bots[bi];
        if (b && String(b.sectionId || "") === String(secId)) addCandidate("bot", b);
      }
    }
  }

  if (!out.length && secId) {
    try {
      var secEl = document.querySelector('.bt-leftcol [data-sec-id="' + String(secId).replace(/"/g, '\\"') + '"]');
      if (secEl) {
        var rows = secEl.querySelectorAll(".bt-row[data-room-id], .bt-row[data-bot-id], .bt-row[data-agent-id]");
        for (var k = 0; k < rows.length; k++) {
          var row = rows[k];
          var rid = row.getAttribute("data-room-id");
          var bid = row.getAttribute("data-bot-id") || row.getAttribute("data-agent-id");
          if (rid) addCandidate("room", { id: rid, name: seDropLabelFromRow(row, rid) });
          else if (bid) addCandidate("bot", { id: bid, name: seDropLabelFromRow(row, bid) });
        }
      }
    } catch (eDom) {}
  }

  return out;
}

function seDropCompanionPill(row, roomId) {
  try {
    if (roomId && typeof seFfRowMap !== "undefined" && seFfRowMap && typeof seFfRowMap.get === "function") {
      var ffEntry = seFfRowMap.get(roomId);
      if (ffEntry && ffEntry.btn === row && ffEntry.pill && ffEntry.pill.isConnected) {
        return ffEntry.pill;
      }
    }
  } catch (e0) {}
  try {
    if (row && typeof rowToPill !== "undefined" && rowToPill && typeof rowToPill.get === "function") {
      var rp = rowToPill.get(row);
      if (rp && rp.isConnected) return rp;
    }
  } catch (e1) {}
  return null;
}

function seDropHitTestOverhangingPill(x, y) {
  if (typeof x !== "number" || typeof y !== "number" || (!x && !y)) return null;
  try {
    if (typeof seFfRowMap !== "undefined" && seFfRowMap && typeof seFfRowMap.forEach === "function") {
      var foundFf = null;
      seFfRowMap.forEach(function (entry) {
        if (foundFf || !entry || !entry.pill || !entry.btn || !entry.pill.isConnected || !entry.btn.isConnected) return;
        if (entry.pill.style && entry.pill.style.visibility === "hidden") return;
        if (seDropRectContains(entry.pill.getBoundingClientRect(), x, y, 2)) {
          foundFf = { row: entry.btn, pill: entry.pill, anchorEl: entry.pill };
        }
      });
      if (foundFf) return foundFf;
    }
  } catch (e0) {}
  try {
    if (typeof rowToPill !== "undefined" && rowToPill && typeof rowToPill.forEach === "function") {
      var foundRail = null;
      rowToPill.forEach(function (pill, row) {
        if (foundRail || !pill || !row || !pill.isConnected || !row.isConnected) return;
        if (pill.style && pill.style.visibility === "hidden") return;
        if (seDropRectContains(pill.getBoundingClientRect(), x, y, 2)) {
          foundRail = { row: row, pill: pill, anchorEl: pill };
        }
      });
      if (foundRail) return foundRail;
    }
  } catch (e1) {}
  return null;
}

function seDropResolveTarget(el, clientX, clientY) {
  var node = el;
  if (node && node.nodeType === 3) node = node.parentNode;
  var host = seDropResolveHostSafe();
  var roster = host && host.roster ? host.roster : null;
  var actions = host && host.actions ? host.actions : null;

  var pillHit = null;
  var rowEl = null;
  if (node && typeof node.closest === "function") {
    rowEl = node.closest("[" + SE_FOCUS_FLOAT_ATTR + "] [data-room-id], [" + SE_FOCUS_FLOAT_ATTR + "] [data-bot-id], .bt-leftcol .bt-row[data-room-id], .bt-leftcol .bt-row[data-bot-id], .bt-leftcol .bt-row[data-agent-id]");
  }
  if (!rowEl) {
    pillHit = seDropHitTestOverhangingPill(clientX, clientY);
    if (pillHit) rowEl = pillHit.row;
  }

  if (rowEl) {
    var rid = rowEl.getAttribute("data-room-id") || "";
    var bid = rowEl.getAttribute("data-bot-id") || rowEl.getAttribute("data-agent-id") || "";
    var kind = rid ? "room" : "bot";
    var id = rid || bid;
    if (!id) return null;
    var entry = seDropLookupInRoster(roster, kind, id);
    var title = (entry && entry.name) ? String(entry.name) : seDropLabelFromRow(rowEl, id);
    var sessionId = (entry && entry.sessionId) ? String(entry.sessionId) : id;
    var pill = (pillHit && pillHit.pill) || seDropCompanionPill(rowEl, rid);
    var highlights = [rowEl];
    if (pill) highlights.push(pill);
    return {
      source: rowEl.closest && rowEl.closest("[" + SE_FOCUS_FLOAT_ATTR + "]") ? "focus-float" : "sidebar-row",
      kind: kind,
      id: id,
      sessionId: sessionId,
      title: title,
      candidates: [{ kind: kind, id: id, sessionId: sessionId, title: title }],
      anchorEl: (pillHit && pillHit.anchorEl) || pill || rowEl,
      targetEl: rowEl,
      highlightEls: highlights,
      actions: actions,
    };
  }

  var secPill = node && typeof node.closest === "function"
    ? node.closest("[" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-pill, [" + SE_FOCUS_FLOAT_ATTR + "] .bt-rail-sec-div, .bt-leftcol .bt-rail-sec-pill, .bt-leftcol .bt-rail-sec-div")
    : null;
  if (secPill) {
    var div = secPill.classList && secPill.classList.contains("bt-rail-sec-div")
      ? secPill
      : (secPill.closest ? secPill.closest(".bt-rail-sec-div") : null);
    var pillVisual = (div && div.querySelector && div.querySelector(".bt-rail-sec-pill")) || secPill;
    var inFf = !!(secPill.closest && secPill.closest("[" + SE_FOCUS_FLOAT_ATTR + "]"));
    var secId = (div && div.getAttribute && div.getAttribute("data-sec-id")) || "";
    if (!secId && div && div.closest) {
      var wrap = div.closest("[data-sec-id]");
      if (wrap) secId = wrap.getAttribute("data-sec-id") || "";
    }
    var candidates = seDropCollectSectionCandidates(secId, roster, inFf);
    if (!candidates.length) return null;
    var primary = candidates[0];
    return {
      source: inFf ? "focus-float-section" : "section-pill",
      sectionId: secId,
      sectionTitle: (div && div.getAttribute && div.getAttribute("title")) || "",
      kind: primary.kind,
      id: primary.id,
      sessionId: primary.sessionId,
      title: primary.title,
      candidates: candidates,
      anchorEl: pillVisual,
      targetEl: pillVisual,
      highlightEls: [pillVisual],
      actions: actions,
    };
  }

  return null;
}

function seDropClearHover() {
  if (seDropLeaveTimer !== null) {
    clearTimeout(seDropLeaveTimer);
    seDropLeaveTimer = null;
  }
  for (var i = 0; i < seDropHoverEls.length; i++) {
    try { seDropHoverEls[i].removeAttribute(SE_DROP_OVER_ATTR); } catch (e) {}
  }
  seDropHoverEls = [];
  seDropHoverTarget = null;
  try {
    if (document.body) document.body.removeAttribute(SE_DROP_ACTIVE_ATTR);
  } catch (e2) {}
}

function seDropSetHover(target) {
  if (seDropLeaveTimer !== null) {
    clearTimeout(seDropLeaveTimer);
    seDropLeaveTimer = null;
  }
  var nextEls = (target && target.highlightEls) ? target.highlightEls : [];
  var same = nextEls.length === seDropHoverEls.length;
  if (same) {
    for (var i = 0; i < nextEls.length; i++) {
      if (nextEls[i] !== seDropHoverEls[i]) { same = false; break; }
    }
  }
  if (!same) {
    for (var j = 0; j < seDropHoverEls.length; j++) {
      try { seDropHoverEls[j].removeAttribute(SE_DROP_OVER_ATTR); } catch (e0) {}
    }
    seDropHoverEls = nextEls.slice();
    for (var k = 0; k < seDropHoverEls.length; k++) {
      try { seDropHoverEls[k].setAttribute(SE_DROP_OVER_ATTR, "true"); } catch (e1) {}
    }
  }
  seDropHoverTarget = target || null;
  try {
    if (document.body) {
      if (seDropHoverEls.length) document.body.setAttribute(SE_DROP_ACTIVE_ATTR, "true");
      else document.body.removeAttribute(SE_DROP_ACTIVE_ATTR);
    }
  } catch (e2) {}
}

function seDropRevokePreviewUrls() {
  for (var i = 0; i < seDropPreviewUrls.length; i++) {
    try {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(seDropPreviewUrls[i]);
      }
    } catch (e) {}
  }
  seDropPreviewUrls = [];
}

function seDropReadFileBytes(file) {
  if (!file) return Promise.resolve(new Uint8Array(0));
  if (typeof file.arrayBuffer === "function") {
    return file.arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  }
  if (typeof FileReader !== "undefined") {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(new Uint8Array(reader.result || 0));
      };
      reader.onerror = function () {
        reject(new Error("Failed to read dropped file"));
      };
      reader.readAsArrayBuffer(file);
    });
  }
  return Promise.reject(new Error("File reading unavailable"));
}

function seDropApiCall(endpoint, payload, signal) {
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
      if (!res.ok || !data || data.ok !== true) {
        var msg = (data && data.error && (data.error.message || data.error.code)) ||
          (data && (data.error || data.code)) || ("HTTP " + res.status);
        throw new Error(String(msg));
      }
      return data.value;
    });
  });
}

function seDropBinaryUpload(fileEntry, sessionId, signal) {
  return fetch("/api/bot/upload", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "x-upload-kind": "file",
      "x-file-name": encodeURIComponent(fileEntry.name || "file"),
      "x-media-type": fileEntry.mediaType || "application/octet-stream",
      "x-session-id": String(sessionId || ""),
    },
    body: fileEntry.file,
    signal: signal,
  }).then(function (res) {
    return res.text().then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) {}
      if (!res.ok || !data || data.ok !== true || !data.value || !data.value.id) {
        var msg = (data && data.error && (data.error.message || data.error.code)) ||
          ("HTTP " + res.status);
        throw new Error(String(msg));
      }
      return String(data.value.id);
    });
  });
}

function seDropSendPayload(target, payload, note, prefilledSingleLine, signal) {
  var sessionId = String((target && (target.sessionId || target.id)) || "").trim();
  if (!sessionId) return Promise.reject(new Error("Missing target session"));

  var imgs = (payload && Array.isArray(payload.images)) ? payload.images : [];
  var fls = (payload && Array.isArray(payload.files)) ? payload.files : [];
  var text = seDropComposeText(payload, note, prefilledSingleLine);
  if (!text && !imgs.length && !fls.length) {
    return Promise.reject(new Error("Nothing to send"));
  }

  var stagedImages = [];
  var stagedFiles = [];
  var chain = Promise.resolve();

  for (var i = 0; i < imgs.length; i++) {
    (function (imgEntry) {
      chain = chain.then(function () {
        if (imgEntry.size > SE_DROP_STAGE_MAX_BYTES) {
          throw new Error("Image exceeds 16 MB limit: " + imgEntry.name);
        }
        return seDropReadFileBytes(imgEntry.file).then(function (bytes) {
          var b64 = seDropBytesToBase64(bytes);
          return seDropApiCall("stage-image", {
            mediaType: imgEntry.mediaType,
            data: b64,
            name: imgEntry.name,
          }, signal);
        }).then(function (val) {
          if (!val || !val.id) throw new Error("Failed to stage image: " + imgEntry.name);
          stagedImages.push(String(val.id));
        });
      });
    })(imgs[i]);
  }

  for (var j = 0; j < fls.length; j++) {
    (function (fileEntry) {
      chain = chain.then(function () {
        if (fileEntry.size > SE_DROP_UPLOAD_MAX_BYTES) {
          throw new Error("File exceeds 64 MB limit: " + fileEntry.name);
        }
        if (fileEntry.size > SE_DROP_STAGE_MAX_BYTES) {
          return seDropBinaryUpload(fileEntry, sessionId, signal).then(function (id) {
            stagedFiles.push(id);
          });
        }
        return seDropReadFileBytes(fileEntry.file).then(function (bytes) {
          var b64 = seDropBytesToBase64(bytes);
          return seDropApiCall("stage-file", {
            name: fileEntry.name,
            data: b64,
            mediaType: fileEntry.mediaType,
          }, signal);
        }).then(function (val) {
          if (!val || !val.id) throw new Error("Failed to stage file: " + fileEntry.name);
          stagedFiles.push(String(val.id));
        });
      });
    })(fls[j]);
  }

  return chain.then(function () {
    var reqId = "se-drop-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    var sendPayload = {
      sessionId: sessionId,
      text: text,
      mode: "queue",
      requestId: reqId,
    };
    if (stagedImages.length) sendPayload.images = stagedImages;
    if (stagedFiles.length) sendPayload.files = stagedFiles;
    return seDropApiCall("send", sendPayload, signal);
  });
}

function seDropSvg(kind) {
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  var paths = [];
  if (kind === "send") {
    paths = ["M13.5 2.5L7 9", "M13.5 2.5L9.5 13.5L7 9L2.5 6.5L13.5 2.5Z"];
  } else if (kind === "file") {
    paths = ["M4 2.5h5l3 3v8H4z", "M9 2.5v3h3"];
  } else if (kind === "check") {
    paths = ["M3.5 8.5l3 3 6-6.5"];
  } else if (kind === "close") {
    paths = ["M4.5 4.5l7 7", "M11.5 4.5l-7 7"];
  }
  for (var i = 0; i < paths.length; i++) {
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", paths[i]);
    svg.appendChild(p);
  }
  return svg;
}

function seDropJumpToTarget(target) {
  if (!target || !target.id) return;
  var host = seDropResolveHostSafe();
  var act = (host && host.actions) || target.actions || null;
  if (act && typeof act.openSession === "function") {
    try {
      act.openSession(target.id);
      return;
    } catch (e0) {}
  }
  try {
    var safeId = String(target.id).replace(/"/g, '\\"');
    var sel = target.kind === "room"
      ? '.bt-leftcol .bt-row[data-room-id="' + safeId + '"]'
      : '.bt-leftcol .bt-row[data-bot-id="' + safeId + '"], .bt-leftcol .bt-row[data-agent-id="' + safeId + '"]';
    var row = document.querySelector(sel);
    if (row && typeof row.click === "function") row.click();
  } catch (e1) {}
}

function seDropDismissToast() {
  if (seDropToastTimer !== null) {
    clearTimeout(seDropToastTimer);
    seDropToastTimer = null;
  }
  if (seDropToastEl) {
    try { seDropToastEl.remove(); } catch (e) {}
    seDropToastEl = null;
  }
}

function seDropShowToast(target) {
  seDropDismissToast();
  if (!document.body || !target) return;
  var zh = seDropIsZh();
  var toast = document.createElement("div");
  toast.className = "se-drop-toast";
  toast.setAttribute(SE_DROP_TOAST_ATTR, "");
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.__seDropFibre = FIBRE;

  var icon = document.createElement("span");
  icon.className = "se-drop-toast-ico";
  icon.appendChild(seDropSvg("check"));
  toast.appendChild(icon);

  var msg = document.createElement("span");
  msg.className = "se-drop-toast-msg";
  msg.textContent = (zh ? "已投递至 " : "Sent to ") + (target.title || target.id);
  toast.appendChild(msg);

  var sep = document.createElement("span");
  sep.className = "se-drop-toast-sep";
  sep.setAttribute("aria-hidden", "true");
  sep.textContent = "·";
  toast.appendChild(sep);

  var jumpBtn = document.createElement("button");
  jumpBtn.type = "button";
  jumpBtn.className = "se-drop-toast-jump";
  jumpBtn.setAttribute("data-se-drop-jump", "");
  jumpBtn.textContent = zh ? "跳转" : "Jump";
  jumpBtn.addEventListener("click", function (e) {
    try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
    seDropDismissToast();
    seDropJumpToTarget(target);
  });
  toast.appendChild(jumpBtn);

  document.body.appendChild(toast);
  seDropToastEl = toast;
  seDropToastTimer = setTimeout(function () {
    seDropDismissToast();
  }, 4500);
}

function seDropPositionBar() {
  if (!seDropBarEl || !seDropBarEl.isConnected || !seDropBarState) return;
  try {
    var ar = seDropBarState.anchorEl && seDropBarState.anchorEl.isConnected
      ? seDropBarState.anchorEl.getBoundingClientRect()
      : seDropBarState.anchorRect;
    var br = seDropBarEl.getBoundingClientRect();
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 900;
    var placed = seDropComputeBarRect(
      ar,
      { width: SE_DROP_BAR_MAX_W, height: br.height > 30 ? br.height : SE_DROP_BAR_EST_H },
      { width: vw, height: vh }
    );
    seDropBarEl.style.left = placed.left + "px";
    seDropBarEl.style.top = placed.top + "px";
    seDropBarEl.style.width = placed.width + "px";
    seDropBarEl.setAttribute("data-se-drop-side", placed.side);
  } catch (e) {}
}

function seAmbientDropClose() {
  if (seDropAbort) {
    try { seDropAbort.abort(); } catch (e0) {}
    seDropAbort = null;
  }
  seDropRevokePreviewUrls();
  if (seDropBarEl) {
    try { seDropBarEl.remove(); } catch (e1) {}
    seDropBarEl = null;
  }
  seDropBarState = null;
}

function seDropOpenBar(target, payload) {
  seAmbientDropClose();
  if (!document.body || !target || !payload) return false;

  var zh = seDropIsZh();
  var anchorRect = null;
  try {
    anchorRect = target.anchorEl && target.anchorEl.getBoundingClientRect
      ? target.anchorEl.getBoundingClientRect()
      : { left: 16, top: 140, right: 92, bottom: 196, width: 76, height: 56 };
  } catch (eR) {
    anchorRect = { left: 16, top: 140, right: 92, bottom: 196, width: 76, height: 56 };
  }

  var hasAttach = payload.images.length > 0 || payload.files.length > 0;
  var prefilledSingleLine = !hasAttach && seDropIsShortSingleLine(payload.droppedText);

  var activeTarget = {
    kind: target.kind,
    id: target.id,
    sessionId: target.sessionId,
    title: target.title,
    actions: target.actions,
  };

  var form = document.createElement("form");
  form.className = "se-drop-bar";
  form.setAttribute(SE_DROP_BAR_ATTR, "");
  form.setAttribute("role", "dialog");
  form.setAttribute("aria-label", (zh ? "直投至 " : "Drop to ") + activeTarget.title);
  form.__seDropFibre = FIBRE;

  var stopBubble = function (e) {
    try { e.stopPropagation(); } catch (e0) {}
  };
  form.addEventListener("pointerdown", stopBubble);
  form.addEventListener("mousedown", stopBubble);

  var row = document.createElement("div");
  row.className = "se-drop-row";

  // Target chip (or compact room switcher if dropped on a multi-room section pill)
  if (target.candidates && target.candidates.length > 1) {
    var sel = document.createElement("select");
    sel.className = "se-drop-target-select";
    sel.setAttribute("aria-label", zh ? "目标会话" : "Target room");
    for (var ci = 0; ci < target.candidates.length; ci++) {
      var cand = target.candidates[ci];
      var opt = document.createElement("option");
      opt.value = cand.id;
      opt.textContent = "→ " + cand.title;
      sel.appendChild(opt);
    }
    sel.value = activeTarget.id;
    sel.addEventListener("change", function () {
      var pickedId = String(sel.value || "");
      for (var k = 0; k < target.candidates.length; k++) {
        if (target.candidates[k].id === pickedId) {
          activeTarget = {
            kind: target.candidates[k].kind,
            id: target.candidates[k].id,
            sessionId: target.candidates[k].sessionId,
            title: target.candidates[k].title,
            actions: target.actions,
          };
          break;
        }
      }
    });
    row.appendChild(sel);
  } else {
    var chip = document.createElement("span");
    chip.className = "se-drop-target";
    chip.setAttribute("title", activeTarget.title);
    chip.textContent = "→ " + activeTarget.title;
    row.appendChild(chip);
  }

  // Attachment or multiline text badge
  var totalFiles = payload.images.length + payload.files.length;
  if (totalFiles > 0) {
    var attach = document.createElement("span");
    attach.className = "se-drop-attach";
    if (payload.images.length > 0) {
      var previewUrl = "";
      try {
        if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          previewUrl = URL.createObjectURL(payload.images[0].file);
          seDropPreviewUrls.push(previewUrl);
        }
      } catch (eUrl) {}
      if (previewUrl) {
        var thumb = document.createElement("img");
        thumb.className = "se-drop-thumb";
        thumb.setAttribute("src", previewUrl);
        thumb.setAttribute("alt", payload.images[0].name);
        attach.appendChild(thumb);
      }
    } else {
      attach.appendChild(seDropSvg("file"));
    }
    var aLabel = document.createElement("span");
    aLabel.className = "se-drop-attach-name";
    if (totalFiles === 1) {
      aLabel.textContent = (payload.images[0] || payload.files[0]).name;
    } else {
      aLabel.textContent = zh ? (totalFiles + " 个附件") : (totalFiles + " files");
    }
    attach.appendChild(aLabel);
    row.appendChild(attach);
  } else if (!prefilledSingleLine && payload.droppedText) {
    var txtChip = document.createElement("span");
    txtChip.className = "se-drop-attach";
    txtChip.textContent = zh
      ? ("文本 · " + payload.droppedText.length + "字")
      : ("Text · " + payload.droppedText.length + "c");
    row.appendChild(txtChip);
  }

  // 1-line native input
  var input = document.createElement("input");
  input.type = "text";
  input.className = "se-drop-input";
  input.setAttribute("autocomplete", "off");
  input.setAttribute("spellcheck", "false");
  input.placeholder = hasAttach
    ? (zh ? "附一句指令，回车直投…" : "Add a note, Enter to send…")
    : (zh ? "回车直投，或补充说明…" : "Enter to send, or add a note…");
  if (prefilledSingleLine) {
    input.value = payload.droppedText;
  }
  row.appendChild(input);

  var sendBtn = document.createElement("button");
  sendBtn.type = "submit";
  sendBtn.className = "se-drop-send";
  sendBtn.setAttribute("title", zh ? "直接投递 (Enter)" : "Send (Enter)");
  sendBtn.setAttribute("aria-label", zh ? "直接投递" : "Send");
  sendBtn.appendChild(seDropSvg("send"));
  row.appendChild(sendBtn);

  form.appendChild(row);

  var errLine = document.createElement("div");
  errLine.className = "se-drop-err";
  errLine.hidden = true;
  form.appendChild(errLine);

  var sending = false;
  var doSend = function (e) {
    if (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
    }
    if (sending) return;
    var composed = seDropComposeText(payload, input.value, prefilledSingleLine);
    if (!composed && !hasAttach) {
      input.focus();
      return;
    }
    sending = true;
    input.disabled = true;
    sendBtn.disabled = true;
    errLine.hidden = true;
    errLine.textContent = "";
    form.setAttribute("data-se-drop-sending", "true");

    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    seDropAbort = ctrl;
    var signal = ctrl ? ctrl.signal : undefined;
    var snapTarget = {
      kind: activeTarget.kind,
      id: activeTarget.id,
      sessionId: activeTarget.sessionId,
      title: activeTarget.title,
      actions: activeTarget.actions,
    };

    seDropSendPayload(snapTarget, payload, input.value, prefilledSingleLine, signal).then(function () {
      if (signal && signal.aborted) return;
      seAmbientDropClose();
      seDropShowToast(snapTarget);
    }, function (err) {
      if (signal && signal.aborted) return;
      sending = false;
      if (seDropBarEl !== form || !form.isConnected) return;
      form.removeAttribute("data-se-drop-sending");
      input.disabled = false;
      sendBtn.disabled = false;
      errLine.textContent = (err && err.message) ? String(err.message) : (zh ? "投递失败" : "Send failed");
      errLine.hidden = false;
      seDropPositionBar();
      try { input.focus({ preventScroll: true }); } catch (eF) { try { input.focus(); } catch (eF2) {} }
    });
  };

  form.addEventListener("submit", doSend);
  input.addEventListener("keydown", function (e) {
    if (e && e.key === "Escape") {
      try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
      seAmbientDropClose();
    }
  });

  document.body.appendChild(form);
  seDropBarEl = form;
  seDropBarState = {
    anchorEl: target.anchorEl,
    anchorRect: anchorRect,
  };
  seDropPositionBar();

  try {
    input.focus({ preventScroll: true });
  } catch (eFoc) {
    try { input.focus(); } catch (eFoc2) {}
  }
  return true;
}

function seDropBindDoc(type, fn, capture) {
  document.addEventListener(type, fn, capture);
  seDropBoundDoc.push({ type: type, fn: fn, capture: capture });
}

function seDropBindWin(type, fn, capture) {
  window.addEventListener(type, fn, capture);
  seDropBoundWin.push({ type: type, fn: fn, capture: capture });
}

function seAmbientDropMount() {
  if (seDropMounted) return seAmbientDropDispose;
  seDropMounted = true;

  var onDragOver = function (e) {
    if (!e || seDropIsFocusDragging()) return;
    if (!seDropHasDragPayload(e.dataTransfer)) return;
    var target = seDropResolveTarget(e.target, e.clientX, e.clientY);
    if (!target) {
      if (seDropHoverEls.length) seDropClearHover();
      return;
    }
    try { e.preventDefault(); } catch (e0) {}
    try {
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    } catch (e1) {}
    seDropSetHover(target);
  };

  var onDragEnter = function (e) {
    onDragOver(e);
  };

  var onDragLeave = function (e) {
    if (!seDropHoverEls.length) return;
    if (!e || !e.relatedTarget) {
      seDropClearHover();
      return;
    }
    if (seDropLeaveTimer !== null) clearTimeout(seDropLeaveTimer);
    var rel = e.relatedTarget;
    seDropLeaveTimer = setTimeout(function () {
      seDropLeaveTimer = null;
      var stillIn = seDropResolveTarget(rel, e.clientX, e.clientY);
      if (!stillIn) seDropClearHover();
    }, 30);
  };

  var onDrop = function (e) {
    var target = (!seDropIsFocusDragging() && e)
      ? (seDropResolveTarget(e.target, e.clientX, e.clientY) || seDropHoverTarget)
      : null;
    seDropClearHover();
    if (!target || !e || !seDropHasDragPayload(e.dataTransfer)) return;
    var payload = seDropExtractPayload(e.dataTransfer);
    if (!payload) return;
    try { e.preventDefault(); } catch (e0) {}
    try { e.stopPropagation(); } catch (e1) {}
    seDropOpenBar(target, payload);
  };

  var onDragEnd = function () {
    seDropClearHover();
  };

  var onKeyDown = function (e) {
    if (e && e.key === "Escape" && seDropBarEl) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
      seAmbientDropClose();
    }
  };

  var onPointerDown = function (e) {
    if (!seDropBarEl) return;
    var t = e && e.target;
    if (t && typeof seDropBarEl.contains === "function" && seDropBarEl.contains(t)) return;
    seAmbientDropClose();
  };

  var onResize = function () {
    if (seDropBarEl) seDropPositionBar();
  };

  seDropBindDoc("dragenter", onDragEnter, true);
  seDropBindDoc("dragover", onDragOver, true);
  seDropBindDoc("dragleave", onDragLeave, true);
  seDropBindDoc("drop", onDrop, true);
  seDropBindDoc("dragend", onDragEnd, true);
  seDropBindDoc("keydown", onKeyDown, true);
  seDropBindDoc("pointerdown", onPointerDown, true);
  seDropBindWin("blur", onDragEnd, false);
  seDropBindWin("resize", onResize, { passive: true });

  return seAmbientDropDispose;
}

function seAmbientDropDispose() {
  for (var i = 0; i < seDropBoundDoc.length; i++) {
    var d = seDropBoundDoc[i];
    try { document.removeEventListener(d.type, d.fn, d.capture); } catch (e0) {}
  }
  seDropBoundDoc = [];
  for (var j = 0; j < seDropBoundWin.length; j++) {
    var w = seDropBoundWin[j];
    try { window.removeEventListener(w.type, w.fn, w.capture); } catch (e1) {}
  }
  seDropBoundWin = [];
  seDropMounted = false;
  seDropClearHover();
  seAmbientDropClose();
  seDropDismissToast();
  try {
    var leftover = document.querySelectorAll("[" + SE_DROP_OVER_ATTR + "]");
    for (var k = 0; k < leftover.length; k++) leftover[k].removeAttribute(SE_DROP_OVER_ATTR);
  } catch (e2) {}
  try {
    var bars = document.querySelectorAll("body > [" + SE_DROP_BAR_ATTR + "]");
    for (var bi = 0; bi < bars.length; bi++) {
      if (bars[bi].__seDropFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        bars[bi].remove();
      }
    }
    var toasts = document.querySelectorAll("body > [" + SE_DROP_TOAST_ATTR + "]");
    for (var ti = 0; ti < toasts.length; ti++) {
      if (toasts[ti].__seDropFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        toasts[ti].remove();
      }
    }
  } catch (e3) {}
}
