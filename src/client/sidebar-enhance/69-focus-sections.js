// @segment: focus-sections
/* Focus mode for sections:
 * 1) Client-side localStorage persistence for whole-section hiding
 *    (non-destructive DOM hiding via data-se-sec-hidden="true" so React
 *    reconciliation never fails on missing child nodes) + recovery tray/popover.
 * 2) Collapsed & hidden section unread badge / breathing animation suppression
 *    covering both wide (.bt-sec[data-collapsed="true"]) and rail (.bt-rail-sec
 *    / expanded flat siblings / .se-sec-agg / syncPills overlay). */

var SE_HIDDEN_SECS_KEY = "dsh-sidebar-enhance:hidden-sections";
var SE_SUPPRESS_UNREAD_KEY = "dsh-sidebar-enhance:suppress-collapsed-unread";
var SE_FOCUS_CHANGE_EVENT = "dsh-sidebar-enhance:focus-change";
var SE_FOCUS_API_KEY = "__SE_FOCUS__";

var seFocusPopoverOpen = false;
var seFocusCachedIdsRaw = null;
var seFocusCachedIds = [];
var seFocusOutsideBound = false;

function seFocusNormalizeIds(raw) {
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

/** Pure decision helper: given section/row visibility and suppress flag, return exact rendering decisions. */
function seFocusCompute(opts) {
  var o = opts || {};
  var hiddenList = Array.isArray(o.hiddenSecIds) ? o.hiddenSecIds : [];
  var collapsedList = Array.isArray(o.collapsedSecIds) ? o.collapsedSecIds : [];
  var hiddenSet = Object.create(null);
  for (var i = 0; i < hiddenList.length; i++) {
    if (hiddenList[i]) hiddenSet[String(hiddenList[i])] = true;
  }
  var collapsedSet = Object.create(null);
  for (var j = 0; j < collapsedList.length; j++) {
    if (collapsedList[j]) collapsedSet[String(collapsedList[j])] = true;
  }
  var suppressUnread = o.suppressUnread !== false;
  var secId = o.secId ? String(o.secId) : "";
  var rowSecId = o.rowSecId ? String(o.rowSecId) : secId;
  var secHidden = !!(secId && hiddenSet[secId]);
  var rowHidden = !!(rowSecId && hiddenSet[rowSecId]);
  var rowCollapsed = !!(rowSecId && collapsedSet[rowSecId]);
  var secCollapsed = !!(secId && (o.isCollapsed === true || collapsedSet[secId]));
  return {
    secHidden: secHidden,
    rowHidden: rowHidden,
    suppressRowUnread: rowHidden || (suppressUnread && rowCollapsed),
    suppressCollapsedSecUnread: secHidden || (suppressUnread && secCollapsed),
    showSecAgg: !secHidden,
    showSecAggUnread: !secHidden && !(suppressUnread && secCollapsed),
  };
}

function seFocusReadHiddenIds() {
  try {
    if (typeof localStorage === "undefined") return [];
    var raw = localStorage.getItem(SE_HIDDEN_SECS_KEY);
    if (raw === seFocusCachedIdsRaw) return seFocusCachedIds.slice();
    var parsed = seFocusNormalizeIds(raw);
    seFocusCachedIdsRaw = raw;
    seFocusCachedIds = parsed;
    return parsed.slice();
  } catch (e) {
    return [];
  }
}

function seFocusReadHiddenSet() {
  var ids = seFocusReadHiddenIds();
  var map = Object.create(null);
  for (var i = 0; i < ids.length; i++) map[ids[i]] = true;
  return map;
}

function seFocusNotifyChange() {
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_CHANGE_EVENT));
    }
  } catch (e) {}
  try {
    if (typeof seMenuKickPass === "function") seMenuKickPass();
  } catch (e2) {}
}

function seFocusWriteHiddenIds(ids) {
  var clean = seFocusNormalizeIds(ids);
  try {
    if (typeof localStorage !== "undefined") {
      var json = JSON.stringify(clean);
      localStorage.setItem(SE_HIDDEN_SECS_KEY, json);
      seFocusCachedIdsRaw = json;
      seFocusCachedIds = clean.slice();
    }
  } catch (e) {}
  seFocusNotifyChange();
  seSettingPush(SE_HIDDEN_SECS_KEY, clean.slice());
  return clean;
}

function seFocusHideSection(secId) {
  var sid = secId == null ? "" : String(secId).trim();
  if (!sid) return seFocusReadHiddenIds();
  var cur = seFocusReadHiddenIds();
  if (cur.indexOf(sid) !== -1) return cur;
  cur.push(sid);
  return seFocusWriteHiddenIds(cur);
}

function seFocusShowSection(secId) {
  var sid = secId == null ? "" : String(secId).trim();
  if (!sid) return seFocusReadHiddenIds();
  var cur = seFocusReadHiddenIds();
  var next = cur.filter(function (item) { return item !== sid; });
  if (next.length === 0) seFocusPopoverOpen = false;
  return seFocusWriteHiddenIds(next);
}

function seFocusShowAllSections() {
  seFocusPopoverOpen = false;
  return seFocusWriteHiddenIds([]);
}

function seFocusReadSuppressUnread() {
  try {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem(SE_SUPPRESS_UNREAD_KEY) !== "0";
  } catch (e) {
    return true;
  }
}

function seFocusWriteSuppressUnread(on) {
  var val = on ? "1" : "0";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_SUPPRESS_UNREAD_KEY, val);
    }
  } catch (e) {}
  seFocusNotifyChange();
  seSettingPush(SE_SUPPRESS_UNREAD_KEY, on !== false);
  return on !== false;
}

function seFocusRowIsHidden(row) {
  if (!row || row.nodeType !== 1) return false;
  if (row.getAttribute(SE_SEC_HIDDEN_ATTR) === "true") return true;
  if (row.closest && row.closest("[" + SE_SEC_HIDDEN_ATTR + '="true"]')) return true;
  return false;
}

function seFocusRowShouldSuppressUnread(row) {
  if (!row || row.nodeType !== 1) return false;
  if (seFocusRowIsHidden(row)) return true;
  if (!seFocusReadSuppressUnread()) return false;
  if (row.closest && row.closest('.bt-rail-sec[data-sec-id], .bt-sec[data-collapsed="true"]')) {
    return true;
  }
  return false;
}

function seFocusMarkHidden(el, shouldHide, stamped) {
  if (!el || el.nodeType !== 1) return;
  if (shouldHide) {
    setAttrOnce(el, SE_SEC_HIDDEN_ATTR, "true");
    if (stamped) stamped.push(el);
  } else if (el.getAttribute(SE_SEC_HIDDEN_ATTR) !== null) {
    el.removeAttribute(SE_SEC_HIDDEN_ATTR);
  }
}

function seFocusDismissPopover() {
  if (!seFocusPopoverOpen) {
    var existing = typeof document !== "undefined" ? document.querySelector("[" + SE_HIDDEN_POPOVER_ATTR + "]") : null;
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    return;
  }
  seFocusPopoverOpen = false;
  seFocusRemovePopoverDom();
}

function seFocusRemovePopoverDom() {
  if (typeof document === "undefined") return;
  var els = document.querySelectorAll("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  for (var i = 0; i < els.length; i++) {
    if (els[i].parentNode) els[i].parentNode.removeChild(els[i]);
  }
}

function seFocusOnDocPointerDown(e) {
  if (!seFocusPopoverOpen) return;
  var target = e && e.target;
  if (target && target.closest && (
    target.closest("[" + SE_HIDDEN_POPOVER_ATTR + "]") ||
    target.closest("[" + SE_HIDDEN_TRAY_ATTR + "]")
  )) return;
  seFocusDismissPopover();
}

function seFocusOnDocKeyDown(e) {
  if (!seFocusPopoverOpen) return;
  if (e && e.key === "Escape") {
    seFocusDismissPopover();
  }
}

function seFocusEnsureOutsideListeners() {
  if (seFocusOutsideBound || typeof document === "undefined") return;
  seFocusOutsideBound = true;
  try {
    document.addEventListener("pointerdown", seFocusOnDocPointerDown, true);
    document.addEventListener("keydown", seFocusOnDocKeyDown, true);
  } catch (e) {}
}

function seFocusTeardownOutsideListeners() {
  if (!seFocusOutsideBound || typeof document === "undefined") return;
  seFocusOutsideBound = false;
  try {
    document.removeEventListener("pointerdown", seFocusOnDocPointerDown, true);
    document.removeEventListener("keydown", seFocusOnDocKeyDown, true);
  } catch (e) {}
}

function seFocusRenderPopover(anchorBtn, hiddenIds, metaById) {
  if (typeof document === "undefined" || !document.body) return;
  if (!seFocusPopoverOpen || !hiddenIds.length || !anchorBtn || !anchorBtn.isConnected) {
    seFocusRemovePopoverDom();
    return;
  }
  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var pop = document.querySelector("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  if (!pop) {
    pop = document.createElement("div");
    setAttrOnce(pop, SE_HIDDEN_POPOVER_ATTR, "1");
    pop.className = "se-hidden-popover";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", zh ? "已隐藏的分组" : "Hidden sections");
    document.body.appendChild(pop);
  }

  var sig = hiddenIds.map(function (id) {
    var meta = metaById[id];
    return id + ":" + (meta && meta.name ? meta.name : id);
  }).join("|") + "|" + (zh ? "zh" : "en");

  if (pop.getAttribute("data-se-pop-sig") !== sig) {
    pop.setAttribute("data-se-pop-sig", sig);
    while (pop.firstChild) pop.removeChild(pop.firstChild);

    var head = document.createElement("div");
    head.className = "se-hidden-pop-head";
    var title = document.createElement("span");
    title.className = "se-hidden-pop-title";
    title.textContent = zh
      ? ("已隐藏 " + hiddenIds.length + " 个分组")
      : (hiddenIds.length + " hidden");
    head.appendChild(title);

    var showAllBtn = document.createElement("button");
    showAllBtn.type = "button";
    showAllBtn.className = "se-hidden-pop-all";
    showAllBtn.setAttribute("data-se-unhide-all", "1");
    showAllBtn.textContent = zh ? "全部显示" : "Show all";
    showAllBtn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      seFocusShowAllSections();
      seFocusSync();
    });
    head.appendChild(showAllBtn);
    pop.appendChild(head);

    var list = document.createElement("div");
    list.className = "se-hidden-pop-list";
    for (var i = 0; i < hiddenIds.length; i++) {
      (function (sid) {
        var meta = metaById[sid];
        var label = (meta && meta.name) ? meta.name : sid;
        var item = document.createElement("div");
        item.className = "se-hidden-pop-item";

        var nameEl = document.createElement("span");
        nameEl.className = "se-hidden-pop-name";
        nameEl.textContent = label;
        nameEl.title = label;
        item.appendChild(nameEl);

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "se-hidden-pop-restore";
        btn.setAttribute("data-se-unhide-id", sid);
        btn.textContent = zh ? "显示" : "Show";
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          seFocusShowSection(sid);
          seFocusSync();
        });
        item.appendChild(btn);
        list.appendChild(item);
      })(hiddenIds[i]);
    }
    pop.appendChild(list);
  }

  try {
    var rect = anchorBtn.getBoundingClientRect();
    var popRect = pop.getBoundingClientRect();
    var popH = popRect.height || 140;
    var popW = popRect.width || 220;
    var top = Math.max(8, Math.min(window.innerHeight - popH - 8, rect.top - popH - 6));
    if (top < 8) top = Math.min(window.innerHeight - popH - 8, rect.bottom + 6);
    var left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    pop.style.top = Math.round(top) + "px";
    pop.style.left = Math.round(left) + "px";
  } catch (ePos) {}
}

function seFocusSyncTray(sideEl, isRail, hiddenIds, metaById) {
  if (typeof document === "undefined") return;
  if (!sideEl || !hiddenIds.length) {
    var stray = document.querySelectorAll("[" + SE_HIDDEN_TRAY_ATTR + "]");
    for (var i = 0; i < stray.length; i++) {
      if (stray[i].parentNode) stray[i].parentNode.removeChild(stray[i]);
    }
    seFocusPopoverOpen = false;
    seFocusRemovePopoverDom();
    return;
  }

  var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
  var tray = sideEl.querySelector(":scope > [" + SE_HIDDEN_TRAY_ATTR + "]");
  if (!tray) {
    tray = document.createElement("div");
    setAttrOnce(tray, SE_HIDDEN_TRAY_ATTR, "1");
    tray.className = "se-hidden-tray";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "se-hidden-tray-btn";
    btn.setAttribute("data-se-hidden-toggle", "1");
    btn.appendChild(seMenuEyeSvg(false));
    var lbl = document.createElement("span");
    lbl.className = "se-hidden-tray-label";
    btn.appendChild(lbl);
    btn.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      seFocusPopoverOpen = !seFocusPopoverOpen;
      seFocusEnsureOutsideListeners();
      seFocusSync();
    });
    tray.appendChild(btn);
  }

  var foot = sideEl.querySelector(":scope > .bt-foot");
  if (foot) {
    if (tray.parentElement !== sideEl || tray.nextElementSibling !== foot) {
      sideEl.insertBefore(tray, foot);
    }
  } else if (tray.parentElement !== sideEl) {
    sideEl.appendChild(tray);
  }

  var toggleBtn = tray.querySelector("[data-se-hidden-toggle]");
  var labelEl = tray.querySelector(".se-hidden-tray-label");
  var n = hiddenIds.length;
  var wantText = isRail
    ? (zh ? ("隐" + n) : ("+" + n))
    : (zh ? ("已隐藏 " + n + " 个分组") : (n + " hidden section" + (n > 1 ? "s" : "")));
  var wantTitle = zh ? ("点击显示或恢复已隐藏分组（" + n + "）") : ("Show hidden sections (" + n + ")");
  if (labelEl && labelEl.textContent !== wantText) labelEl.textContent = wantText;
  if (toggleBtn) {
    setAttrOnce(toggleBtn, "title", wantTitle);
    setAttrOnce(toggleBtn, "aria-label", wantTitle);
    setAttrOnce(toggleBtn, "aria-expanded", seFocusPopoverOpen ? "true" : "false");
  }

  if (seFocusPopoverOpen) {
    seFocusEnsureOutsideListeners();
    seFocusRenderPopover(toggleBtn, hiddenIds, metaById);
  } else {
    seFocusRemovePopoverDom();
  }
}

function seFocusCollectDomSections(sideEl) {
  var metaById = Object.create(null);
  if (!sideEl) return metaById;

  var wideSecs = sideEl.querySelectorAll(".bt-sec[data-sec-id]");
  for (var i = 0; i < wideSecs.length; i++) {
    var ws = wideSecs[i];
    var wSid = ws.getAttribute("data-sec-id") || "";
    if (!wSid) continue;
    var titleEl = ws.querySelector(".bt-sec-title");
    var wName = titleEl ? (titleEl.textContent || "").trim() : "";
    if (!metaById[wSid]) metaById[wSid] = { id: wSid, name: wName || wSid };
  }

  var railFolded = sideEl.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var j = 0; j < railFolded.length; j++) {
    var rs = railFolded[j];
    var rSid = rs.getAttribute("data-sec-id") || "";
    if (!rSid) continue;
    var rDiv = rs.querySelector(".bt-rail-sec-div");
    var rBtn = rs.querySelector(".bt-rail-folder");
    var rName = (rDiv && rDiv.getAttribute("title")) || (rBtn && rBtn.getAttribute("aria-label")) || "";
    if (!metaById[rSid]) metaById[rSid] = { id: rSid, name: rName.trim() || rSid };
  }

  var railExpanded = sideEl.querySelectorAll(".bt-rail-sec-div[data-sec-id]");
  for (var k = 0; k < railExpanded.length; k++) {
    var rd = railExpanded[k];
    var eSid = rd.getAttribute("data-sec-id") || "";
    if (!eSid) continue;
    var eName = rd.getAttribute("title") || "";
    if (!metaById[eSid]) metaById[eSid] = { id: eSid, name: eName.trim() || eSid };
  }

  return metaById;
}

function seFocusSync() {
  if (typeof document === "undefined") return;
  var hiddenIds = seFocusReadHiddenIds();
  var hiddenSet = Object.create(null);
  for (var i = 0; i < hiddenIds.length; i++) hiddenSet[hiddenIds[i]] = true;
  var suppressUnread = seFocusReadSuppressUnread();

  var sideEl = document.querySelector(".bt-leftcol > .bt-side") || document.querySelector(".bt-side");
  if (!sideEl) return;
  var isRail = !!(sideEl.classList && sideEl.classList.contains("bt-rail"));

  if (suppressUnread) setAttrOnce(sideEl, SE_FOCUS_QUIET_ATTR, "1");
  else if (sideEl.hasAttribute(SE_FOCUS_QUIET_ATTR)) sideEl.removeAttribute(SE_FOCUS_QUIET_ATTR);

  var stamped = [];
  var metaById = seFocusCollectDomSections(sideEl);

  var wideSecs = sideEl.querySelectorAll(".bt-sec[data-sec-id]");
  for (var w = 0; w < wideSecs.length; w++) {
    var wSec = wideSecs[w];
    var wId = wSec.getAttribute("data-sec-id") || "";
    seFocusMarkHidden(wSec, !!(wId && hiddenSet[wId]), stamped);
  }

  var railFolded = sideEl.querySelectorAll(".bt-rail-sec[data-sec-id]");
  for (var rf = 0; rf < railFolded.length; rf++) {
    var rfSec = railFolded[rf];
    var rfId = rfSec.getAttribute("data-sec-id") || "";
    seFocusMarkHidden(rfSec, !!(rfId && hiddenSet[rfId]), stamped);
  }

  if (isRail) {
    var list = sideEl.querySelector(".bt-list");
    if (list && list.children) {
      var curSecId = "";
      var children = list.children;
      for (var c = 0; c < children.length; c++) {
        var ch = children[c];
        if (!ch || ch.nodeType !== 1) continue;
        if (ch.matches && ch.matches(".bt-rail-sec[data-sec-id]")) {
          curSecId = "";
          continue;
        }
        var headId = rankHeadSecId(ch);
        if (headId) {
          curSecId = headId;
          seFocusMarkHidden(ch, !!hiddenSet[curSecId], stamped);
          continue;
        }
        if ((ch.hasAttribute && ch.hasAttribute(SE_UNG_HEAD_ATTR)) ||
            (ch.classList && ch.classList.contains("bt-sec-ungrouped"))) {
          curSecId = "";
          seFocusMarkHidden(ch, false, stamped);
          continue;
        }
        seFocusMarkHidden(ch, !!(curSecId && hiddenSet[curSecId]), stamped);
      }
    }
  }

  var allMarked = document.querySelectorAll("[" + SE_SEC_HIDDEN_ATTR + "]");
  for (var am = 0; am < allMarked.length; am++) {
    if (stamped.indexOf(allMarked[am]) === -1) {
      allMarked[am].removeAttribute(SE_SEC_HIDDEN_ATTR);
    }
  }

  seFocusSyncTray(sideEl, isRail, hiddenIds, metaById);
}

function seFocusTeardown() {
  seFocusPopoverOpen = false;
  seFocusTeardownOutsideListeners();
  if (typeof document === "undefined") return;
  var trays = document.querySelectorAll("[" + SE_HIDDEN_TRAY_ATTR + "]");
  for (var i = 0; i < trays.length; i++) trays[i].remove();
  var pops = document.querySelectorAll("[" + SE_HIDDEN_POPOVER_ATTR + "]");
  for (var j = 0; j < pops.length; j++) pops[j].remove();
  var hids = document.querySelectorAll("[" + SE_SEC_HIDDEN_ATTR + "]");
  for (var k = 0; k < hids.length; k++) hids[k].removeAttribute(SE_SEC_HIDDEN_ATTR);
  var quiets = document.querySelectorAll("[" + SE_FOCUS_QUIET_ATTR + "],[" + SE_PILL_QUIET_ATTR + "]");
  for (var q = 0; q < quiets.length; q++) {
    quiets[q].removeAttribute(SE_FOCUS_QUIET_ATTR);
    quiets[q].removeAttribute(SE_PILL_QUIET_ATTR);
  }
}

try {
  if (typeof window !== "undefined") {
    window[SE_FOCUS_API_KEY] = {
      readHiddenIds: seFocusReadHiddenIds,
      hideSection: seFocusHideSection,
      showSection: seFocusShowSection,
      showAllSections: seFocusShowAllSections,
      readSuppressUnread: seFocusReadSuppressUnread,
      writeSuppressUnread: seFocusWriteSuppressUnread,
      HIDDEN_KEY: SE_HIDDEN_SECS_KEY,
      SUPPRESS_KEY: SE_SUPPRESS_UNREAD_KEY,
    };
  }
} catch (eApi) {}
