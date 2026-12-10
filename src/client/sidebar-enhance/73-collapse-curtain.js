// @segment: collapse-curtain
/* ---- Signal-Only Collapse Curtain (UX-2) --------------------------------
 * Folds consecutive intermediate Bot-to-Bot chatter and pure tool-progress
 * events between deterministic hard-keep anchors inside group chats into a
 * single muted inline divider that expands/collapses in place.
 *
 * Hard-keep anchors (never folded):
 *   1. User messages (.bt-umsg, .bt-urow, flow-kind=user/command-input/question-reply)
 *   2. Messages with non-avatar images/media, file attachments, changes cards,
 *      or structured RECEIPT deliverable artifacts
 *   3. Messages with ask_user / approval / secret / connector / handoff cards
 *   4. Error/failure rows (.bt-event-error, .bt-fail-row)
 *   5. Final Bot reply of every conversation turn
 *   6. Every item in a currently streaming / running turn
 *   7. Fail-safe: any item whose role/state cannot be positively classified
 *      as intermediate stays visible by default.
 *
 * Host DOM safety:
 *   Host React nodes are never removed or reparented; folding marks nodes with
 *   data-se-curtain-hidden="true" (and fully hidden step-process wrappers with
 *   data-se-curtain-empty="true") and removes every mark and divider on disable
 *   or component unmount.
 */

// >>> CURTAIN-CORE
var SE_CURTAIN_RECEIPT_RE = /(?:^|[\/\\._-])receipt(?:[._-][A-Za-z0-9._-]+)?\.(?:md|txt|json|html|pdf|png|jpg|jpeg|webp|gif|svg|zip|tar|gz|csv|log)$/i;
var SE_CURTAIN_DELIVERABLE_EXT_RE = /\.(?:png|jpe?g|webp|gif|svg|pdf|zip|tar|gz|tgz|csv|xlsx?|docx?|pptx?)(?:$|[?#])/i;

function seCurtainIsReceiptToken(raw) {
  if (typeof raw !== "string") return false;
  var cleaned = raw.trim().replace(/^[`'"]+|[`'",.;:!?)]+$/g, "");
  if (!cleaned || /\s/.test(cleaned)) return false;
  return SE_CURTAIN_RECEIPT_RE.test(cleaned);
}

function seCurtainIsApprovalPauseText(raw) {
  if (typeof raw !== "string" || !raw) return false;
  return /paused for your approval|停下来等你批准|承認を待っています|승인을 기다리며|esperando tu aprobación|attend votre approbation|wartet auf deine Freigabe/i.test(raw);
}

function seCurtainDividerText(count, expanded, zh) {
  var n = typeof count === "number" && count > 0 ? Math.floor(count) : 0;
  if (zh) {
    return expanded
      ? ("已展开 " + n + " 条中间协作 · 点击收起")
      : ("已折叠 " + n + " 条中间协作 · 点击展开");
  }
  var unit = n === 1 ? " intermediate turn" : " intermediate turns";
  return expanded
    ? ("Expanded " + n + unit + " · Click to collapse")
    : ("Collapsed " + n + unit + " · Click to expand");
}

function seCurtainHasExpandedKey(expandedMap, key) {
  if (!expandedMap || !key) return false;
  if (typeof expandedMap.has === "function") return !!expandedMap.has(key);
  return !!expandedMap[key];
}

function seCurtainPlan(items, opts) {
  var list = Array.isArray(items) ? items : [];
  var o = opts || {};
  var enabled = o.enabled === true;
  var isGroupRoom = o.isGroupRoom !== false;
  var roomRunning = o.roomRunning === true;
  var expandedMap = o.expandedSpanKeys || null;

  var decisions = new Array(list.length);
  for (var i0 = 0; i0 < list.length; i0++) {
    var baseItem = list[i0] || {};
    decisions[i0] = {
      index: i0,
      id: baseItem.id != null ? String(baseItem.id) : ("idx:" + i0),
      foldable: false,
      hidden: false,
      reason: !enabled ? "disabled" : (!isGroupRoom ? "not-group" : "keep"),
      spanKey: null
    };
  }

  if (!enabled || !isGroupRoom || list.length === 0) {
    return {
      enabled: enabled,
      isGroupRoom: isGroupRoom,
      totalCollapsed: 0,
      spans: [],
      decisions: decisions
    };
  }

  /* Step 1: Partition into conversation turns delimited by user messages.
   * Items before the first user message form turn 0 (autonomous bot runs). */
  var turns = [];
  var currentTurn = null;
  for (var i = 0; i < list.length; i++) {
    var item = list[i] || {};
    if (item.role === "user" || currentTurn === null) {
      currentTurn = { start: i, end: i, indices: [] };
      turns.push(currentTurn);
    }
    currentTurn.end = i;
    currentTurn.indices.push(i);
  }

  /* Step 2: Classify each turn deterministically. */
  var spans = [];
  var totalCollapsed = 0;

  for (var t = 0; t < turns.length; t++) {
    var turn = turns[t];
    var isLastTurn = t === turns.length - 1;
    var turnStreaming = isLastTurn && roomRunning;
    var lastBotIdx = -1;

    for (var k = 0; k < turn.indices.length; k++) {
      var idx = turn.indices[k];
      var it = list[idx] || {};
      if (it.isStreaming === true || it.role === "activity") turnStreaming = true;
      if (it.role === "bot") lastBotIdx = idx;
    }

    if (turnStreaming) {
      for (var kS = 0; kS < turn.indices.length; kS++) {
        var idxS = turn.indices[kS];
        decisions[idxS].foldable = false;
        decisions[idxS].hidden = false;
        decisions[idxS].reason = "streaming-turn";
      }
      continue;
    }

    /* Per-item classification inside a settled turn. */
    var rawKind = Object.create(null); // index -> "fold" | "sep" | "keep"
    for (var k2 = 0; k2 < turn.indices.length; k2++) {
      var idx2 = turn.indices[k2];
      var it2 = list[idx2] || {};
      var dec = decisions[idx2];

      if (it2.role === "user") {
        dec.reason = "user";
        rawKind[idx2] = "keep";
      } else if (it2.isStreaming === true || it2.role === "activity") {
        dec.reason = "streaming";
        rawKind[idx2] = "keep";
      } else if (it2.hasAskOrApproval === true) {
        dec.reason = "ask-or-approval";
        rawKind[idx2] = "keep";
      } else if (it2.hasMedia === true) {
        dec.reason = "media";
        rawKind[idx2] = "keep";
      } else if (it2.hasFileOrReceipt === true) {
        dec.reason = "file-or-receipt";
        rawKind[idx2] = "keep";
      } else if (it2.isError === true) {
        dec.reason = "error-failsafe";
        rawKind[idx2] = "keep";
      } else if (it2.role === "separator") {
        if (it2.isTimeSep === true && it2.isHardSeparator !== true) {
          dec.reason = "time-sep";
          rawKind[idx2] = "sep";
        } else {
          dec.reason = "hard-separator";
          rawKind[idx2] = "keep";
        }
      } else if (it2.role === "bot") {
        if (idx2 === lastBotIdx || lastBotIdx < 0) {
          dec.reason = "turn-final-bot";
          rawKind[idx2] = "keep";
        } else {
          dec.foldable = true;
          dec.reason = "intermediate-bot";
          rawKind[idx2] = "fold";
        }
      } else if (it2.role === "event" && it2.isIntermediateEvent === true) {
        dec.foldable = true;
        dec.reason = "intermediate-event";
        rawKind[idx2] = "fold";
      } else {
        /* Fail-safe: unknown/ambiguous role or non-intermediate event stays visible. */
        dec.reason = "failsafe-unknown";
        rawKind[idx2] = "keep";
      }
    }

    /* Step 3: Build contiguous foldable spans, bridging transparent time separators
     * only when strictly sandwiched between foldable items in the same turn. */
    var curIndices = [];
    var curFoldCount = 0;
    var pendingSeps = [];

    var flushSpan = function () {
      if (curFoldCount <= 0 || curIndices.length === 0) {
        curIndices = [];
        curFoldCount = 0;
        pendingSeps = [];
        return;
      }
      var firstFoldIdx = curIndices[0];
      var spanKey = "span:" + decisions[firstFoldIdx].id;
      var expanded = seCurtainHasExpandedKey(expandedMap, spanKey);
      var itemIds = [];
      for (var s = 0; s < curIndices.length; s++) {
        var si = curIndices[s];
        decisions[si].foldable = true;
        decisions[si].spanKey = spanKey;
        decisions[si].hidden = !expanded;
        itemIds.push(decisions[si].id);
      }
      if (!expanded) totalCollapsed += curFoldCount;
      spans.push({
        key: spanKey,
        startIndex: curIndices[0],
        endIndex: curIndices[curIndices.length - 1],
        indices: curIndices.slice(),
        itemIds: itemIds,
        messageCount: curFoldCount,
        expanded: expanded
      });
      curIndices = [];
      curFoldCount = 0;
      pendingSeps = [];
    };

    for (var k3 = 0; k3 < turn.indices.length; k3++) {
      var idx3 = turn.indices[k3];
      var rk = rawKind[idx3];
      if (rk === "fold") {
        if (curFoldCount > 0 && pendingSeps.length > 0) {
          for (var p = 0; p < pendingSeps.length; p++) curIndices.push(pendingSeps[p]);
        }
        pendingSeps = [];
        curIndices.push(idx3);
        curFoldCount++;
      } else if (rk === "sep") {
        if (curFoldCount > 0) pendingSeps.push(idx3);
      } else {
        flushSpan();
      }
    }
    flushSpan();
  }

  return {
    enabled: enabled,
    isGroupRoom: isGroupRoom,
    totalCollapsed: totalCollapsed,
    spans: spans,
    decisions: decisions
  };
}
// <<< CURTAIN-CORE

// >>> CURTAIN-DOM
var SE_CURTAIN_ENABLED_KEY = "dsh-sidebar-enhance:collapse-curtain-enabled";
var SE_CURTAIN_EVENT = "dsh-sidebar-enhance:collapse-curtain-change";

var seCurtainExpandedByRoom = Object.create(null);
var seCurtainToggleEl = null;

function seCurtainReadEnabled() {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(SE_CURTAIN_ENABLED_KEY) === "1";
  } catch (e) {
    return false;
  }
}

function seCurtainNotifyChange() {
  try {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_CURTAIN_EVENT, {
        detail: { enabled: seCurtainReadEnabled() }
      }));
    }
  } catch (e) {}
}

function seCurtainWriteEnabled(next) {
  var val = !!next;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SE_CURTAIN_ENABLED_KEY, val ? "1" : "0");
    }
  } catch (e) {}
  try {
    if (typeof seSettingPush === "function") seSettingPush(SE_CURTAIN_ENABLED_KEY, val);
  } catch (e2) {}
  seCurtainNotifyChange();
  return val;
}

function seCurtainIsZh() {
  try {
    return ((document.documentElement && document.documentElement.lang) || "").toLowerCase().indexOf("zh") === 0;
  } catch (e) {
    return false;
  }
}

function seCurtainFindMainHead() {
  try {
    var heads = document.querySelectorAll(".bt-head");
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      if (h && typeof h.closest === "function" && h.closest(".bt-dialog")) continue;
      return h;
    }
  } catch (e) {}
  return null;
}

function seCurtainFindMainFlow() {
  try {
    var flows = document.querySelectorAll('[data-slot="conversation.chat.flow"]');
    for (var i = 0; i < flows.length; i++) {
      if (flows[i] && typeof flows[i].closest === "function" && flows[i].closest(".bt-dialog")) continue;
      return flows[i];
    }
    var fallbacks = document.querySelectorAll("[data-bt-flow]");
    for (var j = 0; j < fallbacks.length; j++) {
      var f = fallbacks[j];
      if (f && typeof f.closest === "function" && (f.closest("[data-step-process]") || f.closest(".bt-dialog"))) continue;
      return f;
    }
  } catch (e) {}
  return null;
}

function seCurtainIsGroupRoom() {
  try {
    if (document.body && document.body.hasAttribute("data-bt-room")) return true;
    if (document.querySelector(".dsb-chat[data-bt-room]")) return true;
    var head = seCurtainFindMainHead();
    if (head && head.querySelector(".bt-head-search")) return true;
  } catch (e) {}
  return false;
}

function seCurtainActiveRoomKey() {
  try {
    var conv = document.querySelector("[data-conversation-session]");
    if (conv) {
      var sid = conv.getAttribute("data-conversation-session");
      if (sid) return sid;
    }
    var row = document.querySelector('.bt-row[aria-current="page"][data-room-id]');
    if (row) {
      var rid = row.getAttribute("data-room-id");
      if (rid) return rid;
    }
  } catch (e) {}
  return "default";
}

function seCurtainIsRoomRunning(flow, roomKey) {
  try {
    if (flow) {
      if (flow.querySelector("[data-bt-running], [data-chat-running], .bt-activity, .bt-typing-dot, .bt-typing-task")) {
        return true;
      }
      var parent = flow.parentNode;
      if (parent && typeof parent.querySelector === "function") {
        if (parent.querySelector("[data-bt-running], [data-chat-running]")) return true;
      }
    }
    if (typeof seHostStatusSource !== "undefined" && seHostStatusSource &&
        typeof seHostStatusSource.getSnapshot === "function" && roomKey && roomKey !== "default") {
      var snap = seHostStatusSource.getSnapshot();
      var entry = null;
      if (snap && typeof snap.get === "function") entry = snap.get(roomKey);
      else if (snap && typeof snap === "object") entry = snap[roomKey];
      if (entry && entry.running === true) return true;
    }
    var activeRow = document.querySelector('.bt-row[aria-current="page"][data-room-id]');
    if (activeRow && activeRow.querySelector(".bt-badge-working")) return true;
  } catch (e) {}
  return false;
}

function seCurtainHasContentMedia(el) {
  if (!el || typeof el.querySelectorAll !== "function") return false;
  if (el.querySelector(".bt-uimg, .bt-uimg-btn, .bt-uimages")) return true;
  var imgs = el.querySelectorAll("img");
  for (var i = 0; i < imgs.length; i++) {
    var img = imgs[i];
    if (img.classList && (img.classList.contains("bt-mark-img") || img.classList.contains("bt-pv-logo-img"))) {
      continue;
    }
    if (typeof img.closest === "function" && img.closest(".bt-lead, .bt-mark, .bt-group-name, .bt-event-whole")) {
      continue;
    }
    return true;
  }
  var media = el.querySelectorAll("picture, video, canvas");
  for (var j = 0; j < media.length; j++) {
    if (typeof media[j].closest === "function" && media[j].closest(".bt-lead, .bt-mark")) continue;
    return true;
  }
  return false;
}

function seCurtainHasFileOrReceipt(el) {
  if (!el || typeof el.querySelectorAll !== "function") return false;
  var structuralSel = ".bt-pfiles, .bt-pfile, .bt-ufile, .bt-uattach, .bt-queue-file, " +
    ".bt-changes-card, [data-bt-changes], .bt-file-save, .bt-sapp-card, .bt-bcard, " +
    "[data-receipt], [data-tdl-receipt], .tdl-receipt, .bt-receipt, a[download]";
  if ((typeof el.matches === "function" && el.matches(structuralSel)) || el.querySelector(structuralSel)) {
    return true;
  }
  var codes = el.querySelectorAll("code");
  for (var i = 0; i < codes.length; i++) {
    if (seCurtainIsReceiptToken(codes[i].textContent || "")) return true;
  }
  var links = el.querySelectorAll("a[href]");
  for (var j = 0; j < links.length; j++) {
    var href = links[j].getAttribute("href") || "";
    var txt = links[j].textContent || "";
    if (seCurtainIsReceiptToken(href) || seCurtainIsReceiptToken(txt)) return true;
    if (/^file:/i.test(href) || SE_CURTAIN_DELIVERABLE_EXT_RE.test(href)) return true;
  }
  return false;
}

function seCurtainHasAskOrApproval(el, roleHint) {
  if (!el) return false;
  var sel = "[data-approval-card], .bt-approval, .bt-q-inline, [data-ask], " +
    ".bt-mw-ask, .bt-sapp-ask, .bt-secret, .bt-connectors-card, .bt-connector-wait, " +
    ".bt-browser-takeover, .bt-handoff-card, .bt-view-card, .bt-card-dock";
  if ((typeof el.matches === "function" && el.matches(sel)) ||
      (typeof el.querySelector === "function" && el.querySelector(sel))) {
    return true;
  }
  if (roleHint === "event") {
    if (typeof el.querySelector === "function" && el.querySelector("button.bt-soft")) return true;
    if (seCurtainIsApprovalPauseText(el.textContent || "")) return true;
  }
  return false;
}

function seCurtainIsErrorEl(el) {
  if (!el) return false;
  if (el.classList && (el.classList.contains("bt-event-error") || el.classList.contains("bt-fail-row"))) {
    return true;
  }
  return !!(typeof el.querySelector === "function" && el.querySelector(".bt-event-error, .bt-fail-row"));
}

function seCurtainIsStreamingEl(el, roleHint) {
  if (roleHint === "activity") return true;
  if (!el) return false;
  if (el.classList && (el.classList.contains("bt-activity") || el.classList.contains("bt-typing-dot"))) {
    return true;
  }
  if (el.hasAttribute && (el.hasAttribute("data-bt-running") || el.hasAttribute("data-chat-running"))) {
    return true;
  }
  if (typeof el.querySelector === "function") {
    if (el.querySelector('[data-bt-running], [data-chat-running], .bt-activity, .bt-typing-dot, .bt-typing-task, .bt-mark[data-state="working"], .bt-mark[data-state="thinking"]')) {
      return true;
    }
  }
  return false;
}

function seCurtainInspectElement(el, roleHint) {
  var hasMedia = seCurtainHasContentMedia(el);
  var hasFileOrReceipt = seCurtainHasFileOrReceipt(el);
  var hasAskOrApproval = seCurtainHasAskOrApproval(el, roleHint);
  var isError = seCurtainIsErrorEl(el);
  var isStreaming = seCurtainIsStreamingEl(el, roleHint);
  var isIntermediateEvent = roleHint === "event" &&
    !!(el && el.classList && el.classList.contains("bt-event")) &&
    !isError && !hasAskOrApproval && !hasMedia && !hasFileOrReceipt && !isStreaming;
  return {
    hasMedia: hasMedia,
    hasFileOrReceipt: hasFileOrReceipt,
    hasAskOrApproval: hasAskOrApproval,
    isError: isError,
    isStreaming: isStreaming,
    isIntermediateEvent: isIntermediateEvent
  };
}

function seCurtainStableId(el, wrapperEl, subIdx) {
  var msgId = el && el.getAttribute ? el.getAttribute("data-bt-message-id") : null;
  if (msgId) return "msg:" + msgId;
  var innerMsg = el && el.querySelector ? el.querySelector("[data-bt-message-id]") : null;
  if (innerMsg) {
    var innerId = innerMsg.getAttribute("data-bt-message-id");
    if (innerId) return "msg:" + innerId;
  }
  var flowKey = (el && el.getAttribute && (el.getAttribute("data-chat-flow-key") || el.getAttribute("data-bt-flow-key"))) ||
    (wrapperEl && wrapperEl.getAttribute && (wrapperEl.getAttribute("data-chat-flow-key") || wrapperEl.getAttribute("data-bt-flow-key")));
  if (flowKey) return subIdx != null ? ("flow:" + flowKey + "#" + subIdx) : ("flow:" + flowKey);
  return "dom:" + (subIdx != null ? subIdx : 0);
}

function seCurtainIsNodeEmpty(node) {
  if (!node) return true;
  if (node.hasAttribute && (node.hasAttribute("data-bt-emptied") || node.hasAttribute("data-bt-empty"))) {
    return true;
  }
  var kids = node.children || [];
  if (kids.length > 0) return false;
  return (node.textContent || "").trim() === "";
}

function seCurtainClassifySubItem(subEl, wrapperEl, subIdx) {
  var role = "unknown";
  var isTimeSep = false;
  var isHardSeparator = false;
  if (subEl.classList && (subEl.classList.contains("bt-umsg") || subEl.classList.contains("bt-urow"))) {
    role = "user";
  } else if (subEl.getAttribute && subEl.getAttribute("data-bt-message-role") === "prompt") {
    role = "user";
  } else if (subEl.classList && subEl.classList.contains("bt-group-msg")) {
    role = "bot";
  } else if (subEl.classList && subEl.classList.contains("bt-activity")) {
    role = "activity";
  } else if (subEl.classList && subEl.classList.contains("bt-event")) {
    role = "event";
  } else if (subEl.classList && subEl.classList.contains("bt-part-line")) {
    role = "separator";
    isHardSeparator = true;
  } else if (subEl.classList && subEl.classList.contains("bt-time-sep")) {
    role = "separator";
    isTimeSep = true;
  } else if (subEl.querySelector && subEl.querySelector(".bt-umsg, .bt-urow, [data-bt-message-role='prompt']")) {
    role = "user";
  } else if (subEl.querySelector && subEl.querySelector(".bt-group-msg")) {
    role = "bot";
  } else if (subEl.querySelector && subEl.querySelector(".bt-activity, [data-bt-running], [data-chat-running]")) {
    role = "activity";
  } else if (subEl.querySelector && subEl.querySelector(".bt-event")) {
    role = "event";
  }
  var signals = seCurtainInspectElement(subEl, role);
  return {
    id: seCurtainStableId(subEl, wrapperEl, subIdx),
    el: subEl,
    wrapperEl: wrapperEl,
    role: role,
    isTimeSep: isTimeSep,
    isHardSeparator: isHardSeparator,
    hasMedia: signals.hasMedia,
    hasFileOrReceipt: signals.hasFileOrReceipt,
    hasAskOrApproval: signals.hasAskOrApproval,
    isError: signals.isError,
    isStreaming: signals.isStreaming,
    isIntermediateEvent: signals.isIntermediateEvent
  };
}

function seCurtainCollectItems(flow) {
  if (!flow || !flow.children) return [];
  var items = [];
  var kids = flow.children;
  for (var i = 0; i < kids.length; i++) {
    var child = kids[i];
    if (!child || child.nodeType !== 1) continue;
    if (child.hasAttribute && child.hasAttribute(SE_CURTAIN_DIVIDER_ATTR)) continue;

    var flowKind = (child.getAttribute && (child.getAttribute("data-chat-flow-kind") || child.getAttribute("data-bt-flow-kind"))) || "";
    var isStepProcess = !!(child.hasAttribute && child.hasAttribute("data-step-process"));

    if (flowKind === "turn-process") {
      if (seCurtainIsStreamingEl(child, "unknown")) {
        items.push({
          id: seCurtainStableId(child, child, i),
          el: child,
          wrapperEl: child,
          role: "activity",
          isTimeSep: false,
          isHardSeparator: false,
          hasMedia: false,
          hasFileOrReceipt: false,
          hasAskOrApproval: false,
          isError: false,
          isStreaming: true,
          isIntermediateEvent: false
        });
      }
      continue;
    }

    if (flowKind === "turn-tail") {
      var tailSlot = child.querySelector ? child.querySelector('[data-slot="conversation.chat.turnTail"]') : null;
      var tailHost = tailSlot || child;
      if (seCurtainIsNodeEmpty(tailHost)) continue;
      if (tailHost.querySelector && tailHost.querySelector(".bt-time-sep") &&
          !seCurtainHasAskOrApproval(tailHost, "separator") && !seCurtainIsErrorEl(tailHost)) {
        items.push({
          id: seCurtainStableId(child, child, i),
          el: child,
          wrapperEl: child,
          role: "separator",
          isTimeSep: true,
          isHardSeparator: false,
          hasMedia: false,
          hasFileOrReceipt: false,
          hasAskOrApproval: false,
          isError: false,
          isStreaming: false,
          isIntermediateEvent: false
        });
      } else {
        items.push(seCurtainClassifySubItem(child, child, i));
      }
      continue;
    }

    if (flowKind === "user" || flowKind === "command-input" || flowKind === "question-reply") {
      var uSig = seCurtainInspectElement(child, "user");
      items.push({
        id: seCurtainStableId(child, child, i),
        el: child,
        wrapperEl: child,
        role: "user",
        isTimeSep: false,
        isHardSeparator: false,
        hasMedia: uSig.hasMedia,
        hasFileOrReceipt: uSig.hasFileOrReceipt,
        hasAskOrApproval: uSig.hasAskOrApproval,
        isError: uSig.isError,
        isStreaming: uSig.isStreaming,
        isIntermediateEvent: false
      });
      continue;
    }

    if (isStepProcess) {
      var nodes = child.querySelectorAll ? child.querySelectorAll('[data-slot="conversation.chat.node"]') : [];
      var subCounter = 0;
      for (var n = 0; n < nodes.length; n++) {
        var slotNode = nodes[n];
        if (seCurtainIsNodeEmpty(slotNode)) continue;
        var repliesEl = slotNode.querySelector ? slotNode.querySelector(".bt-group-replies") : null;
        if (repliesEl && repliesEl.children) {
          for (var r = 0; r < repliesEl.children.length; r++) {
            var grChild = repliesEl.children[r];
            if (!grChild || grChild.nodeType !== 1) continue;
            if (grChild.hasAttribute && grChild.hasAttribute(SE_CURTAIN_DIVIDER_ATTR)) continue;
            items.push(seCurtainClassifySubItem(grChild, child, subCounter++));
          }
        } else {
          items.push(seCurtainClassifySubItem(slotNode, child, subCounter++));
        }
      }
      continue;
    }

    /* Regular top-level flowItem (e.g. turn-trigger bot post, part-line, user msg, running slot). */
    var directSlot = child.querySelector ? child.querySelector('[data-slot="conversation.chat.node"]') : null;
    if (directSlot && seCurtainIsNodeEmpty(directSlot)) {
      if (!seCurtainIsStreamingEl(child, "unknown")) continue;
    }
    var target = directSlot || child;
    var repliesTop = target.querySelector ? target.querySelector(".bt-group-replies") : null;
    if (repliesTop && repliesTop.children) {
      var topSub = 0;
      for (var tr = 0; tr < repliesTop.children.length; tr++) {
        var grTop = repliesTop.children[tr];
        if (!grTop || grTop.nodeType !== 1) continue;
        if (grTop.hasAttribute && grTop.hasAttribute(SE_CURTAIN_DIVIDER_ATTR)) continue;
        items.push(seCurtainClassifySubItem(grTop, child, topSub++));
      }
      continue;
    }

    var classified = seCurtainClassifySubItem(target, child, i);
    classified.el = child;
    classified.wrapperEl = child;
    items.push(classified);
  }
  return items;
}

function seCurtainBuildToggleSvg() {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  var paths = [
    "M4 5.5h12",
    "M6.5 10h7",
    "M8.5 14.5h3"
  ];
  for (var i = 0; i < paths.length; i++) {
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", paths[i]);
    svg.appendChild(p);
  }
  return svg;
}

function seCurtainBuildChevSvg() {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "se-curtain-chev");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  var p = document.createElementNS(ns, "path");
  p.setAttribute("d", "M6 3.5L10.5 8L6 12.5");
  svg.appendChild(p);
  return svg;
}

function seCurtainClearFlowDom(root) {
  var scope = root || document;
  try {
    var divs = scope.querySelectorAll("[" + SE_CURTAIN_DIVIDER_ATTR + "]");
    for (var i = 0; i < divs.length; i++) {
      if (divs[i].__seCurtainFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        divs[i].remove();
      }
    }
    var hidden = scope.querySelectorAll("[" + SE_CURTAIN_HIDDEN_ATTR + "]");
    for (var j = 0; j < hidden.length; j++) hidden[j].removeAttribute(SE_CURTAIN_HIDDEN_ATTR);
    var empties = scope.querySelectorAll("[" + SE_CURTAIN_EMPTY_ATTR + "]");
    for (var k = 0; k < empties.length; k++) empties[k].removeAttribute(SE_CURTAIN_EMPTY_ATTR);
    var unchained = scope.querySelectorAll("[" + SE_CURTAIN_UNCHAIN_ATTR + "]");
    for (var u = 0; u < unchained.length; u++) unchained[u].removeAttribute(SE_CURTAIN_UNCHAIN_ATTR);
  } catch (e) {}
}

function seCurtainRemoveToggle() {
  try {
    var toggles = document.querySelectorAll("[" + SE_CURTAIN_TOGGLE_ATTR + "]");
    for (var i = 0; i < toggles.length; i++) {
      if (toggles[i].__seCurtainFibre === FIBRE || (typeof liveFibres === "function" && liveFibres() === 0)) {
        toggles[i].remove();
      }
    }
  } catch (e) {}
  seCurtainToggleEl = null;
}

function seCurtainSyncToggle(isGroup, enabled, collapsedCount) {
  var head = isGroup ? seCurtainFindMainHead() : null;
  if (!isGroup || !head) {
    seCurtainRemoveToggle();
    return;
  }
  if (!seCurtainToggleEl || !seCurtainToggleEl.isConnected ||
      seCurtainToggleEl.parentNode !== head || seCurtainToggleEl.__seCurtainFibre !== FIBRE) {
    seCurtainRemoveToggle();
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bt-icon-btn se-curtain-toggle";
    btn.setAttribute(SE_CURTAIN_TOGGLE_ATTR, "true");
    btn.__seCurtainFibre = FIBRE;
    btn.appendChild(seCurtainBuildToggleSvg());
    var lbl = document.createElement("span");
    lbl.className = "se-curtain-toggle-label";
    btn.appendChild(lbl);
    btn.addEventListener("click", function (e) {
      try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
      seCurtainWriteEnabled(!seCurtainReadEnabled());
      try { syncCollapseCurtain(); } catch (e1) {}
    });
    var searchBtn = head.querySelector(".bt-head-search");
    if (searchBtn && searchBtn.parentNode === head) {
      head.insertBefore(btn, searchBtn.nextElementSibling || null);
    } else {
      head.appendChild(btn);
    }
    seCurtainToggleEl = btn;
  }

  var zh = seCurtainIsZh();
  var pressed = enabled ? "true" : "false";
  if (seCurtainToggleEl.getAttribute("aria-pressed") !== pressed) {
    seCurtainToggleEl.setAttribute("aria-pressed", pressed);
  }
  var countStr = enabled && collapsedCount > 0 ? String(collapsedCount) : "";
  var labelEl = seCurtainToggleEl.querySelector(".se-curtain-toggle-label");
  if (labelEl) {
    var nextLabel = enabled ? (zh ? ("终态" + (countStr ? (" " + countStr) : "")) : ("Signal" + (countStr ? (" " + countStr) : ""))) : "";
    if (labelEl.textContent !== nextLabel) labelEl.textContent = nextLabel;
  }
  var title = zh
    ? (enabled ? ("只看终态已开启（已折叠 " + collapsedCount + " 条）· 点击恢复全部") : "只看终态（折叠中间协作与工具进度）")
    : (enabled ? ("Signal-only on (" + collapsedCount + " collapsed) · Click to show all") : "Signal-only view (collapse intermediate chatter)");
  if (seCurtainToggleEl.getAttribute("title") !== title) seCurtainToggleEl.setAttribute("title", title);
  if (seCurtainToggleEl.getAttribute("aria-label") !== title) seCurtainToggleEl.setAttribute("aria-label", title);
}

function seCurtainRoomExpandedMap(roomKey) {
  var key = roomKey || "default";
  if (!seCurtainExpandedByRoom[key]) seCurtainExpandedByRoom[key] = Object.create(null);
  return seCurtainExpandedByRoom[key];
}

function syncCollapseCurtain() {
  var isGroup = seCurtainIsGroupRoom();
  var enabled = seCurtainReadEnabled();
  if (!isGroup) {
    seCurtainClearFlowDom(document);
    seCurtainSyncToggle(false, enabled, 0);
    return;
  }
  var flow = seCurtainFindMainFlow();
  if (!enabled || !flow) {
    seCurtainClearFlowDom(document);
    seCurtainSyncToggle(true, enabled, 0);
    return;
  }

  var roomKey = seCurtainActiveRoomKey();
  var expandedMap = seCurtainRoomExpandedMap(roomKey);
  var items = seCurtainCollectItems(flow);
  var roomRunning = seCurtainIsRoomRunning(flow, roomKey);
  var plan = seCurtainPlan(items, {
    enabled: true,
    isGroupRoom: true,
    roomRunning: roomRunning,
    expandedSpanKeys: expandedMap
  });

  /* Apply/clear per-item hidden marks and track wrapper occupancy. */
  var wrapperList = [];
  var wrapperAllHidden = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var dec = plan.decisions[i];
    if (dec && dec.hidden) {
      if (item.el.getAttribute(SE_CURTAIN_HIDDEN_ATTR) !== "true") {
        item.el.setAttribute(SE_CURTAIN_HIDDEN_ATTR, "true");
      }
    } else {
      if (item.el.hasAttribute(SE_CURTAIN_HIDDEN_ATTR)) {
        item.el.removeAttribute(SE_CURTAIN_HIDDEN_ATTR);
      }
    }
    if (item.wrapperEl && item.wrapperEl !== item.el) {
      var wIdx = wrapperList.indexOf(item.wrapperEl);
      if (wIdx < 0) {
        wIdx = wrapperList.length;
        wrapperList.push(item.wrapperEl);
        wrapperAllHidden.push(true);
      }
      if (!dec || !dec.hidden) wrapperAllHidden[wIdx] = false;
    }
  }

  /* Collapse fully-hidden step-process wrappers so no blank 16px margins remain. */
  var hiddenWrapperSet = [];
  for (var w = 0; w < wrapperList.length; w++) {
    var wEl = wrapperList[w];
    if (wrapperAllHidden[w]) {
      hiddenWrapperSet.push(wEl);
      if (wEl.getAttribute(SE_CURTAIN_EMPTY_ATTR) !== "true") {
        wEl.setAttribute(SE_CURTAIN_EMPTY_ATTR, "true");
      }
    } else if (wEl.hasAttribute(SE_CURTAIN_EMPTY_ATTR)) {
      wEl.removeAttribute(SE_CURTAIN_EMPTY_ATTR);
    }
  }

  /* Clear stale empty/hidden marks on detached or unrelated nodes in flow. */
  var allMarkedHidden = flow.querySelectorAll("[" + SE_CURTAIN_HIDDEN_ATTR + "]");
  var activeHiddenEls = [];
  for (var h0 = 0; h0 < items.length; h0++) {
    if (plan.decisions[h0] && plan.decisions[h0].hidden) activeHiddenEls.push(items[h0].el);
  }
  for (var h1 = 0; h1 < allMarkedHidden.length; h1++) {
    if (activeHiddenEls.indexOf(allMarkedHidden[h1]) < 0) {
      allMarkedHidden[h1].removeAttribute(SE_CURTAIN_HIDDEN_ATTR);
    }
  }
  var allMarkedEmpty = flow.querySelectorAll("[" + SE_CURTAIN_EMPTY_ATTR + "]");
  for (var e1 = 0; e1 < allMarkedEmpty.length; e1++) {
    if (hiddenWrapperSet.indexOf(allMarkedEmpty[e1]) < 0) {
      allMarkedEmpty[e1].removeAttribute(SE_CURTAIN_EMPTY_ATTR);
    }
  }

  /* Unchain the kept .bt-group-msg immediately following a collapsed span so
   * its speaker name stays visible even when ds-bot marked data-chain-prev. */
  var unchainTargets = [];
  for (var s0 = 0; s0 < plan.spans.length; s0++) {
    var sp0 = plan.spans[s0];
    if (sp0.expanded) continue;
    var nextIdx = sp0.endIndex + 1;
    while (nextIdx < items.length && plan.decisions[nextIdx] && plan.decisions[nextIdx].hidden) {
      nextIdx++;
    }
    if (nextIdx < items.length) {
      var nextItem = items[nextIdx];
      if (nextItem && nextItem.role === "bot" && nextItem.el) {
        var msgNode = nextItem.el.classList && nextItem.el.classList.contains("bt-group-msg")
          ? nextItem.el
          : (nextItem.el.querySelector ? nextItem.el.querySelector(".bt-group-msg") : null);
        if (msgNode && msgNode.hasAttribute && msgNode.hasAttribute("data-chain-prev")) {
          unchainTargets.push(msgNode);
        }
      }
    }
  }
  var prevUnchained = flow.querySelectorAll("[" + SE_CURTAIN_UNCHAIN_ATTR + "]");
  for (var u0 = 0; u0 < prevUnchained.length; u0++) {
    if (unchainTargets.indexOf(prevUnchained[u0]) < 0) {
      prevUnchained[u0].removeAttribute(SE_CURTAIN_UNCHAIN_ATTR);
    }
  }
  for (var u1 = 0; u1 < unchainTargets.length; u1++) {
    if (unchainTargets[u1].getAttribute(SE_CURTAIN_UNCHAIN_ATTR) !== "true") {
      unchainTargets[u1].setAttribute(SE_CURTAIN_UNCHAIN_ATTR, "true");
    }
  }

  /* Reconcile inline divider bars by stable spanKey. */
  var existingByKey = Object.create(null);
  var existingList = flow.querySelectorAll("[" + SE_CURTAIN_DIVIDER_ATTR + "]");
  for (var d0 = 0; d0 < existingList.length; d0++) {
    var dk = existingList[d0].getAttribute("data-se-curtain-span") || "";
    if (dk && !existingByKey[dk]) existingByKey[dk] = existingList[d0];
    else existingList[d0].remove();
  }

  var liveSpanKeys = Object.create(null);
  var zh = seCurtainIsZh();
  for (var s = 0; s < plan.spans.length; s++) {
    var span = plan.spans[s];
    liveSpanKeys[span.key] = true;
    var firstItem = items[span.startIndex];
    if (!firstItem || !firstItem.el) continue;

    /* Mount before wrapperEl if the whole step-process wrapper is collapsed;
     * otherwise mount right before firstItem.el inside its live container. */
    var anchorNode = (firstItem.wrapperEl && hiddenWrapperSet.indexOf(firstItem.wrapperEl) >= 0)
      ? firstItem.wrapperEl
      : firstItem.el;
    var container = anchorNode.parentNode;
    if (!container) continue;

    var divider = existingByKey[span.key] || null;
    if (!divider || divider.__seCurtainFibre !== FIBRE) {
      if (divider) divider.remove();
      divider = document.createElement("button");
      divider.type = "button";
      divider.className = "se-curtain-divider";
      divider.setAttribute(SE_CURTAIN_DIVIDER_ATTR, "true");
      divider.setAttribute("data-se-curtain-span", span.key);
      divider.__seCurtainFibre = FIBRE;
      var chip = document.createElement("span");
      chip.className = "se-curtain-chip";
      chip.appendChild(seCurtainBuildChevSvg());
      var txtSpan = document.createElement("span");
      txtSpan.className = "se-curtain-text";
      chip.appendChild(txtSpan);
      divider.appendChild(chip);
      (function (boundRoomKey, boundSpanKey) {
        divider.addEventListener("click", function (e) {
          try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
          var map = seCurtainRoomExpandedMap(boundRoomKey);
          map[boundSpanKey] = !map[boundSpanKey];
          try { syncCollapseCurtain(); } catch (e1) {}
        });
      })(roomKey, span.key);
    }

    var expAttr = span.expanded ? "true" : "false";
    if (divider.getAttribute("aria-expanded") !== expAttr) {
      divider.setAttribute("aria-expanded", expAttr);
    }
    var labelText = seCurtainDividerText(span.messageCount, span.expanded, zh);
    var textEl = divider.querySelector(".se-curtain-text");
    if (textEl && textEl.textContent !== labelText) textEl.textContent = labelText;
    if (divider.getAttribute("aria-label") !== labelText) divider.setAttribute("aria-label", labelText);

    if (divider.parentNode !== container || divider.nextElementSibling !== anchorNode) {
      container.insertBefore(divider, anchorNode);
    }
  }

  for (var oldKey in existingByKey) {
    if (Object.prototype.hasOwnProperty.call(existingByKey, oldKey) && !liveSpanKeys[oldKey]) {
      try { existingByKey[oldKey].remove(); } catch (eRm) {}
    }
  }

  seCurtainSyncToggle(true, true, plan.totalCollapsed);
}

function seCurtainDispose() {
  seCurtainExpandedByRoom = Object.create(null);
  seCurtainRemoveToggle();
  seCurtainClearFlowDom(document);
}
// <<< CURTAIN-DOM
