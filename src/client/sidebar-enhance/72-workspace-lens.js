// @segment: workspace-lens
/* ---- Workspace Lens (UX-5): 1-click atomic snapshot switcher -----------
 * Saves { name, hiddenSections, focusFloatGroups, defaultRoomId? } presets
 * into the plugin's CAS settings store (via 71-settings-sync.js). Clicking the
 * sidebar capsule switches hiddenSections + focusFloatGroups in a single frame
 * (<50ms) and optionally opens defaultRoomId.
 */

// >>> LENS-CORE
function seLensNormalizeIdList(arr) {
  if (!Array.isArray(arr)) return [];
  var out = [];
  var seen = {};
  for (var i = 0; i < arr.length; i++) {
    var id = arr[i] == null ? "" : String(arr[i]).trim();
    if (!id || seen[id]) continue;
    seen[id] = true;
    out.push(id);
  }
  return out;
}

function seLensNormalizeEntry(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  var name = typeof entry.name === "string" ? entry.name.trim() : "";
  if (!name || name.length > 48) return null;
  var item = {
    name: name,
    hiddenSections: seLensNormalizeIdList(entry.hiddenSections),
    focusFloatGroups: seLensNormalizeIdList(entry.focusFloatGroups)
  };
  if (typeof entry.defaultRoomId === "string" && entry.defaultRoomId.trim()) {
    item.defaultRoomId = entry.defaultRoomId.trim();
  }
  return item;
}

function seLensNormalizeList(raw) {
  var arr = raw;
  if (typeof raw === "string") {
    try { arr = JSON.parse(raw); } catch (e) { arr = []; }
  }
  if (!Array.isArray(arr)) return [];
  var out = [];
  var seen = {};
  for (var i = 0; i < arr.length && out.length < 32; i++) {
    var item = seLensNormalizeEntry(arr[i]);
    if (!item || seen[item.name]) continue;
    seen[item.name] = true;
    out.push(item);
  }
  return out;
}

function seLensSaveSnapshot(list, name, snapshot) {
  var cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > 48) return { ok: false, reason: "invalid-name", list: seLensNormalizeList(list) };
  var cur = seLensNormalizeList(list);
  var nextItem = seLensNormalizeEntry({
    name: cleanName,
    hiddenSections: snapshot && snapshot.hiddenSections,
    focusFloatGroups: snapshot && snapshot.focusFloatGroups,
    defaultRoomId: snapshot && snapshot.defaultRoomId
  });
  var out = [];
  var replaced = false;
  for (var i = 0; i < cur.length; i++) {
    if (cur[i].name === cleanName) {
      out.push(nextItem);
      replaced = true;
    } else {
      out.push(cur[i]);
    }
  }
  if (!replaced) {
    if (out.length >= 32) return { ok: false, reason: "limit-reached", list: cur };
    out.push(nextItem);
  }
  return { ok: true, list: out, saved: nextItem };
}

function seLensRename(list, oldName, newName, activeName) {
  var from = typeof oldName === "string" ? oldName.trim() : "";
  var to = typeof newName === "string" ? newName.trim() : "";
  var cur = seLensNormalizeList(list);
  if (!from || !to || to.length > 48) return { ok: false, reason: "invalid-name", list: cur, activeName: activeName || "" };
  var found = false;
  for (var i = 0; i < cur.length; i++) {
    if (cur[i].name === from) found = true;
    else if (cur[i].name === to) return { ok: false, reason: "duplicate-name", list: cur, activeName: activeName || "" };
  }
  if (!found) return { ok: false, reason: "not-found", list: cur, activeName: activeName || "" };
  var out = [];
  for (var j = 0; j < cur.length; j++) {
    var entry = cur[j];
    if (entry.name === from) {
      out.push(seLensNormalizeEntry({
        name: to,
        hiddenSections: entry.hiddenSections,
        focusFloatGroups: entry.focusFloatGroups,
        defaultRoomId: entry.defaultRoomId
      }));
    } else {
      out.push(entry);
    }
  }
  var nextActive = activeName === from ? to : (activeName || "");
  return { ok: true, list: out, activeName: nextActive };
}

function seLensDelete(list, name, activeName) {
  var target = typeof name === "string" ? name.trim() : "";
  var cur = seLensNormalizeList(list);
  var out = [];
  var removed = false;
  for (var i = 0; i < cur.length; i++) {
    if (cur[i].name === target) { removed = true; continue; }
    out.push(cur[i]);
  }
  if (!removed) return { ok: false, reason: "not-found", list: cur, activeName: activeName || "" };
  var nextActive = activeName === target ? "" : (activeName || "");
  return { ok: true, list: out, activeName: nextActive };
}

function seLensNext(list, activeName) {
  var cur = seLensNormalizeList(list);
  if (!cur.length) return null;
  if (!activeName) return cur[0];
  for (var i = 0; i < cur.length; i++) {
    if (cur[i].name === activeName) return cur[(i + 1) % cur.length];
  }
  return cur[0];
}

function seLensApplyAtomic(opts) {
  var o = opts || {};
  var cur = seLensNormalizeList(o.list);
  var targetName = typeof o.targetName === "string" ? o.targetName.trim() : "";
  var target = null;
  for (var i = 0; i < cur.length; i++) {
    if (cur[i].name === targetName) { target = cur[i]; break; }
  }
  if (!target) return { ok: false, reason: "not-found", rolledBack: false };
  var prev = typeof o.readCurrent === "function" ? o.readCurrent() : null;
  var applied = false;
  try {
    var res = o.writeAtomic({
      hiddenSections: target.hiddenSections.slice(),
      focusFloatGroups: target.focusFloatGroups.slice(),
      activeName: target.name
    });
    applied = res !== false;
  } catch (e) {
    applied = false;
  }
  if (!applied) {
    if (prev && typeof o.writeAtomic === "function") {
      try {
        o.writeAtomic({
          hiddenSections: seLensNormalizeIdList(prev.hiddenSections),
          focusFloatGroups: seLensNormalizeIdList(prev.focusFloatGroups),
          activeName: typeof prev.activeName === "string" ? prev.activeName : ""
        });
      } catch (e2) {}
    }
    return { ok: false, reason: "write-failed", rolledBack: !!prev };
  }
  if (target.defaultRoomId && typeof o.openRoom === "function") {
    try { o.openRoom(target.defaultRoomId); } catch (e3) {}
  }
  return { ok: true, applied: target, prev: prev };
}
// <<< LENS-CORE

var SE_LENS_LIST_KEY = "dsh-sidebar-enhance:workspace-lenses";
var SE_LENS_ACTIVE_KEY = "dsh-sidebar-enhance:workspace-lens-active";
var SE_LENS_EVENT = "dsh-sidebar-enhance:workspace-lens-change";

var seLensCachedRaw = null;
var seLensCachedList = [];
var seLensPillEl = null;
var seLensMenuEl = null;
var seLensLeftCol = null;
var seLensResizeObs = null;
var seLensResizeBound = false;
var seLensLastLeft = null;

function seLensReadList() {
  try {
    if (typeof localStorage === "undefined") return [];
    var raw = localStorage.getItem(SE_LENS_LIST_KEY);
    if (raw === seLensCachedRaw) return seLensCachedList.slice();
    var parsed = seLensNormalizeList(raw);
    seLensCachedRaw = raw;
    seLensCachedList = parsed;
    return parsed.slice();
  } catch (e) {
    return [];
  }
}

function seLensReadActive() {
  try {
    if (typeof localStorage === "undefined") return "";
    return (localStorage.getItem(SE_LENS_ACTIVE_KEY) || "").trim();
  } catch (e) {
    return "";
  }
}

function seLensNotifyChange() {
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_LENS_EVENT));
    }
  } catch (e) {}
}

function seLensWriteState(list, activeName) {
  var norm = seLensNormalizeList(list);
  var raw = JSON.stringify(norm);
  var active = typeof activeName === "string" ? activeName.trim() : "";
  seLensCachedRaw = raw;
  seLensCachedList = norm.slice();
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_LENS_LIST_KEY, raw);
      localStorage.setItem(SE_LENS_ACTIVE_KEY, active);
    }
  } catch (e) {}
  if (typeof seSettingPushBatch === "function") {
    var batch = {};
    batch[SE_LENS_LIST_KEY] = norm;
    batch[SE_LENS_ACTIVE_KEY] = active;
    seSettingPushBatch(batch);
  }
  seLensNotifyChange();
  try { syncWorkspaceLens(); } catch (e2) {}
  return norm;
}

function seLensApplyByName(targetName) {
  var list = seLensReadList();
  return seLensApplyAtomic({
    list: list,
    targetName: targetName,
    readCurrent: function () {
      return {
        hiddenSections: typeof seFocusReadHiddenIds === "function" ? seFocusReadHiddenIds() : [],
        focusFloatGroups: typeof seFocusFloatReadRooms === "function" ? seFocusFloatReadRooms() : [],
        activeName: seLensReadActive()
      };
    },
    writeAtomic: function (next) {
      var hid = seLensNormalizeIdList(next.hiddenSections);
      var ff = seLensNormalizeIdList(next.focusFloatGroups);
      var act = typeof next.activeName === "string" ? next.activeName.trim() : "";
      try {
        if (typeof localStorage !== "undefined") {
          var hidRaw = JSON.stringify(hid);
          localStorage.setItem(SE_HIDDEN_SECS_KEY, hidRaw);
          if (typeof seFocusCachedIdsRaw !== "undefined") seFocusCachedIdsRaw = hidRaw;
          if (typeof seFocusCachedIds !== "undefined") seFocusCachedIds = hid.slice();

          var ffRaw = JSON.stringify(ff);
          localStorage.setItem(SE_FOCUS_FLOAT_ROOMS_KEY, ffRaw);
          if (typeof seFfCachedRoomsRaw !== "undefined") seFfCachedRoomsRaw = ffRaw;
          if (typeof seFfCachedRooms !== "undefined") seFfCachedRooms = ff.slice();

          localStorage.setItem(SE_LENS_ACTIVE_KEY, act);
        }
      } catch (e) {
        return false;
      }
      /* Same-frame synchronous DOM reconciliation (<50ms, no two-beat flicker). */
      try { if (typeof seFocusSync === "function") seFocusSync(); } catch (e1) {}
      try { if (typeof syncFocusFloat === "function") syncFocusFloat(); } catch (e2) {}
      try { if (typeof syncPills === "function") syncPills(); } catch (e3) {}
      try { if (typeof syncGroupWaves === "function") syncGroupWaves(); } catch (e4) {}
      try { syncWorkspaceLens(); } catch (e5) {}
      if (typeof seSettingPushBatch === "function") {
        var batch = {};
        batch[SE_HIDDEN_SECS_KEY] = hid;
        batch[SE_FOCUS_FLOAT_ROOMS_KEY] = ff;
        batch[SE_LENS_ACTIVE_KEY] = act;
        seSettingPushBatch(batch);
      }
      try {
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent(SE_FOCUS_CHANGE_EVENT));
          window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { rooms: ff.slice() } }));
          window.dispatchEvent(new CustomEvent(SE_LENS_EVENT, { detail: { active: act } }));
        }
      } catch (e6) {}
      return true;
    },
    openRoom: function (roomId) {
      if (typeof seFfResolveHost === "function") {
        var h = seFfResolveHost();
        if (h && h.actions && typeof h.actions.openSession === "function") {
          h.actions.openSession(roomId);
        }
      }
    }
  });
}

function seLensCloseMenu() {
  if (seLensMenuEl) {
    try { seLensMenuEl.remove(); } catch (e) {}
    seLensMenuEl = null;
  }
}

function seLensOpenMenu(anchor) {
  seLensCloseMenu();
  var list = seLensReadList();
  if (!list.length || !document.body) return;
  var active = seLensReadActive();
  var menu = document.createElement("div");
  menu.className = "bt-menu se-lens-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute(SE_LENS_MENU_ATTR, "true");
  menu.__seLensFibre = FIBRE;

  for (var i = 0; i < list.length; i++) {
    (function (entry) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bt-menu-item";
      btn.setAttribute("role", "menuitem");
      btn.setAttribute("data-se-lens-choice", entry.name);
      var lbl = document.createElement("span");
      lbl.className = "bt-menu-label";
      lbl.textContent = entry.name;
      btn.appendChild(lbl);
      if (entry.name === active) {
        var chk = document.createElement("span");
        chk.className = "bt-menu-check";
        chk.textContent = "✓";
        btn.appendChild(chk);
      }
      btn.addEventListener("pointerdown", function (e) { try { e.stopPropagation(); } catch (e0) {} });
      btn.addEventListener("click", function (e) {
        try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
        seLensCloseMenu();
        seLensApplyByName(entry.name);
      });
      menu.appendChild(btn);
    })(list[i]);
  }

  document.body.appendChild(menu);
  seLensMenuEl = menu;
  try {
    var ar = anchor.getBoundingClientRect();
    var mr = menu.getBoundingClientRect();
    var vw = window.innerWidth || 800;
    var vh = window.innerHeight || 600;
    menu.style.left = Math.round(Math.max(8, Math.min(ar.left, vw - mr.width - 8))) + "px";
    menu.style.top = Math.round(Math.max(8, Math.min(ar.bottom + 4, vh - mr.height - 8))) + "px";
  } catch (ePos) {}

  var dismiss = function (ev) {
    if (ev && ev.target && (menu.contains(ev.target) || (anchor && anchor.contains(ev.target)))) return;
    seLensCloseMenu();
    document.removeEventListener("pointerdown", dismiss, true);
    document.removeEventListener("keydown", onKey, true);
  };
  var onKey = function (ev) { if (ev && ev.key === "Escape") dismiss(); };
  setTimeout(function () {
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function seLensAttachLeftColObserver(col) {
  if (col === seLensLeftCol) return;
  try { if (seLensResizeObs) seLensResizeObs.disconnect(); } catch (e) {}
  seLensResizeObs = null;
  seLensLeftCol = col || null;
  if (!col || typeof ResizeObserver !== "function") return;
  try {
    seLensResizeObs = new ResizeObserver(function () { seLensPosition(); });
    seLensResizeObs.observe(col);
  } catch (e2) { seLensResizeObs = null; }
}

function seLensPosition() {
  if (!seLensPillEl || !seLensPillEl.isConnected) return;
  var col = null;
  try { col = document.querySelector(".bt-leftcol"); } catch (e) {}
  seLensAttachLeftColObserver(col);
  var isLeaving = !!(col && col.hasAttribute("data-leaving"));
  var leftPx = "54px";
  if (col && col.isConnected && !isLeaving) {
    try {
      var rect = col.getBoundingClientRect();
      leftPx = Math.round(Math.max(0, rect.right) + 10) + "px";
    } catch (eR) {}
  }
  if (seLensLastLeft !== leftPx) {
    seLensPillEl.style.left = leftPx;
    seLensLastLeft = leftPx;
  }
}

function syncWorkspaceLens() {
  var list = seLensReadList();
  if (!list.length) {
    seLensCloseMenu();
    if (seLensPillEl) {
      try { seLensPillEl.remove(); } catch (e) {}
      seLensPillEl = null;
    }
    seLensLastLeft = null;
    seLensAttachLeftColObserver(null);
    return;
  }
  if (!seLensPillEl || !seLensPillEl.isConnected || seLensPillEl.__seLensFibre !== FIBRE) {
    var old = null;
    try { old = document.querySelector("body > [" + SE_LENS_PILL_ATTR + "]"); } catch (e0) {}
    if (old) { try { old.remove(); } catch (e1) {} }
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "se-lens-pill";
    btn.setAttribute(SE_LENS_PILL_ATTR, "true");
    btn.__seLensFibre = FIBRE;
    btn.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      seLensCloseMenu();
      var next = seLensNext(seLensReadList(), seLensReadActive());
      if (next) seLensApplyByName(next.name);
    });
    btn.addEventListener("contextmenu", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
      seLensOpenMenu(btn);
    });
    if (document.body) document.body.appendChild(btn);
    seLensPillEl = btn;
    seLensLastLeft = null;
    if (!seLensResizeBound && typeof window !== "undefined") {
      try {
        window.addEventListener("resize", seLensPosition, { passive: true });
        seLensResizeBound = true;
      } catch (e2) {}
    }
  }
  var active = seLensReadActive();
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var label = active || (zh ? "工作区" : "Lens");
  if (seLensPillEl.textContent !== label) seLensPillEl.textContent = label;
  var title = zh
    ? ("点击切换工作区 (" + list.length + ") · 右键选择")
    : ("Click to cycle workspace (" + list.length + ") · Right-click to pick");
  if (seLensPillEl.getAttribute("title") !== title) seLensPillEl.setAttribute("title", title);
  if (seLensPillEl.getAttribute("aria-label") !== title) seLensPillEl.setAttribute("aria-label", title);
  seLensPosition();
}

function seLensDispose() {
  seLensCloseMenu();
  seLensAttachLeftColObserver(null);
  if (seLensResizeBound && typeof window !== "undefined") {
    try { window.removeEventListener("resize", seLensPosition); } catch (e) {}
    seLensResizeBound = false;
  }
  try {
    var els = document.querySelectorAll("body > [" + SE_LENS_PILL_ATTR + "], body > [" + SE_LENS_MENU_ATTR + "]");
    for (var i = 0; i < els.length; i++) {
      if (els[i].__seLensFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        els[i].remove();
      }
    }
  } catch (e2) {}
  seLensPillEl = null;
  seLensLastLeft = null;
}
