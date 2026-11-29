// @segment: rank
    const tag = document.createElement("style");
    tag.dataset.plugin = "dsbot-sidebar-enhance";
    tag.dataset.pluginCss = STYLE_MARK;
    tag.textContent = BASE_CSS;
    (document.head || document.documentElement).appendChild(tag);
    return tag;
  } catch {
    // A rejected stylesheet is cosmetic; never a boot failure.
    return null;
  }
}

// >>> RANK-CORE
// Pure ranking core. No DOM / React / window here on purpose: test-rank-core.mjs
// extracts these exact bytes and runs them in a bare Function, so the fixtures
// exercise the shipped code, not a copy. The queue is fixed: pin > unread >
// ask > approval. "Working" is an ECG/animation signal, not a status-btn-group
// state, so it never creates a ranking tier.
var PIN_TOKENS = ["\u5df2\u7f6e\u9876", "Pinned"];
var ASK_TOKENS = ["\u7b49\u4f60\u56de\u7b54", "Waiting for your answer"];
var APPROVAL_TOKENS = ["\u7b49\u4f60\u6279\u51c6", "Waiting for your approval"];
var UNREAD_TOKENS = ["\u6709\u672a\u8bfb", "Unread activity"];
var KIND_RANK = { room: 0, bot: 1, agent: 2 };

/** aria-label is a ", "-joined token list; bot names may themselves contain ", ". */
function tokensOf(label) {
	return String(label == null ? "" : label).split(", ");
}
function hasToken(set, list) {
	for (var i = 0; i < list.length; i++) if (set[list[i]]) return true;
	return false;
}
/** Legacy label-only helper. DOM side still uses "=== 1" to locate the last
 *  pinned row for the wave divider; the remaining values mirror the fixed queue
 *  for callers that inspect labels. Working has no tier. */
function tierOf(label) {
	var toks = tokensOf(label), set = {}, i;
	for (i = 0; i < toks.length; i++) set[toks[i]] = true;
	if (hasToken(set, PIN_TOKENS)) return 1;
	if (hasToken(set, UNREAD_TOKENS)) return 2;
	if (hasToken(set, ASK_TOKENS)) return 3;
	if (hasToken(set, APPROVAL_TOKENS)) return 4;
	return 5;
}
/** Fixed queue: pin > unread > ask > approval. A pinned group is still one
 *  group: every pinned row sits ahead of every non-pinned row, and both groups
 *  use the same four-state queue. unreadSignal is precomputed on the DOM side
 *  via rankUnreadSignal (.bt-unread/.bt-dot markers + label-token fallback), so
 *  this core stays DOM-free and runnable in a bare Function. "Working" is not a
 *  status-btn-group state and has no branch here: a working row is ranked by
 *  its remaining signals, or falls into the ordinary layer when it has none.
 *  rankCore keeps domIndex within one tier, i.e. the host updatedAt order, so
 *  equal-signal rows never lose their at-order. */
function tierOf2(item) {
	var toks = tokensOf(item ? item.label : ""), set = {}, i;
	for (i = 0; i < toks.length; i++) set[toks[i]] = true;
	var pinned = hasToken(set, PIN_TOKENS);
	var unread = !!(item && item.unreadSignal) || hasToken(set, UNREAD_TOKENS);
	var ask = hasToken(set, ASK_TOKENS);
	var approval = hasToken(set, APPROVAL_TOKENS);
	if (pinned) {
		if (unread) return 1;
		if (ask) return 2;
		if (approval) return 3;
		return 4;
	}
	if (unread) return 5;
	if (ask) return 6;
	if (approval) return 7;
	return 8;
}
function kindRankOf(kind) {
	return Object.prototype.hasOwnProperty.call(KIND_RANK, kind) ? KIND_RANK[kind] : 3;
}
/**
 * items: [{kind, label, domIndex, unreadSignal, sectionIndex?, tierOverride?}]
 *   -> CSS order (1..N), aligned to input.
 *
 * Two modes, auto-detected:
 *  - LEGACY (no item carries sectionIndex): key (tierOf2, domIndex) ascending,
 *    the old fixed pin > unread > ask > approval queue. Existing fixtures keep
 *    the exact same behaviour.
 *  - GROUPED (any item carries sectionIndex): key
 *    (block, sectionIndex, tier, domIndex) ascending. block=0 for a grouped
 *    row, block=1 for the ungrouped tail. All sections (in host DOM order) sit
 *    above ungrouped; an ungrouped PIN can never overtake a grouped ordinary
 *    row; a section head (tierOverride=0) leads its own members; rows of two
 *    sections never interleave, so an unread in one section cannot pollute a
 *    peer -> F3 stays inside its group.
 *
 * sectionIndex === null (or undefined inside grouped mode) = ungrouped tail.
 * tierOverride lets a non-row section head sort ahead of pinned members.
 * Stable on the original input index as a last resort.
 */
function rankCore(items) {
	var grouped = false, i;
	for (i = 0; i < items.length; i++) {
		if (items[i] && items[i].sectionIndex !== undefined) { grouped = true; break; }
	}
	function tierOfItem(it) {
		return it && it.tierOverride != null ? it.tierOverride : tierOf2(it);
	}
	var idx = [];
	for (i = 0; i < items.length; i++) idx.push(i);
	idx.sort(function (a, b) {
		var A = items[a], B = items[b];
		if (!grouped) {
			var tl = tierOf2(A), tr = tierOf2(B);
			if (tl !== tr) return tl - tr;
			return (A.domIndex - B.domIndex) || (a - b);
		}
		var bl = (A.sectionIndex === null || A.sectionIndex === undefined) ? 1 : 0;
		var br = (B.sectionIndex === null || B.sectionIndex === undefined) ? 1 : 0;
		if (bl !== br) return bl - br;
		if (bl === 0) {
			var sl = A.sectionIndex, sr = B.sectionIndex;
			if (sl !== sr) return sl - sr;
		}
		var tal = tierOfItem(A), tar = tierOfItem(B);
		if (tal !== tar) return tal - tar;
		return (A.domIndex - B.domIndex) || (a - b);
	});
	var out = new Array(items.length);
	for (i = 0; i < idx.length; i++) out[idx[i]] = i + 1;
	return out;
}
// <<< RANK-CORE

// DOM-side ranking applies CSS order without moving keyed host rows. This
// preserves the host's DOM sequence and lets disabling ranking restore it.
var RANK_ENABLED_KEY = "dsh-sidebar-rank:enabled";
var RANK_CHANGE_EVENT = "dsh-sidebar-rank:change";
var RANK_STATS_KEY = "__DSH_SIDEBAR_RANK_STATS__";
var RANK_OBSERVED_ATTRS = ["aria-label", "data-bot-id", "data-room-id", "data-agent-id", "class"];
/* Marker for the expanded sidebar's reordered ungrouped container. */
var SE_WIDE_UNG_ATTR = "data-se-wide-ung";
var SE_WIDE_UNG_ORDER = "9999";
var rankCurrentList = null;
var rankListObserver = null;
var rankEnsureTimer = 0;
var rankPendingFrame = 0;

function rankStats() {
  var s = window[RANK_STATS_KEY];
  if (!s || typeof s !== "object") {
    s = { writes: 0, lastRunAt: 0 };
    window[RANK_STATS_KEY] = s;
  }
  return s;
}

/** Anything stored other than "0" counts as on; unreadable storage falls back to on. */
function rankReadEnabled() {
  try {
    var raw = window.localStorage.getItem(RANK_ENABLED_KEY);
    return raw === null ? true : raw !== "0";
  } catch {
    return true;
  }
}

function rankWriteEnabled(on) {
  try {
    window.localStorage.setItem(RANK_ENABLED_KEY, on ? "1" : "0");
  } catch {
    // storage unavailable: the in-memory state still drives this session
  }
}

/** Ranking is rail-only; the expanded sidebar retains native host order. */
function rankFindList() {
  return document.querySelector(".bt-side.bt-rail .bt-list") || null;
}

function rankKindOfButton(btn) {
  if (!btn) return null;
  if (btn.hasAttribute("data-room-id")) return "room";
  if (btn.hasAttribute("data-bot-id")) return "bot";
  if (btn.hasAttribute("data-agent-id")) return "agent";
  return null;
}

function rankIsAnchor(el) {
  if (!el.classList) return true;
  if (el.classList.contains("bt-tile-wrap")) return true;
  if (el.querySelector && el.querySelector("button.bt-tile")) return true;
  return false;
}

/** Every direct child gets an explicit order: default flex order is 0, so
 *  leaving tier-5 rows untouched would put them *before* the ranked rows. */
/** ORDER-SPEC §3.2: a room row's aria-label has NO unread token, so the host's
 *  own unread markers are the primary signal. Wide rows use .bt-unread (approval
 *  rows add .bt-unread-wait), narrow rows use .bt-dot (alert rows add
 *  .bt-dot-wait); -wait means "waiting for you", not "completed & unread".
 *  Label tokens stay as a fallback if the host renames those classes. No
 *  localStorage: D-T2 forbids inventing a second source of truth. */
function rankUnreadSignal(btn) {
  if (!btn || !btn.querySelector) return false;
  if (btn.querySelector(".bt-unread:not(.bt-unread-wait)")) return true;
  if (btn.querySelector(".bt-dot") && !btn.querySelector(".bt-dot-wait")) return true;
  var toks = tokensOf(btn.getAttribute("aria-label") || ""), set = {}, i;
  for (i = 0; i < toks.length; i++) set[toks[i]] = true;
  return hasToken(set, UNREAD_TOKENS);
}

/* ORDER-SPEC §4.2 debounce state. A run only writes when the structure changed
 * (first pass, switch toggle, list node / child-set replacement) or a tracked
 * row migrated between attention tiers. Everything else -- the 700ms ensure timer,
 * pill child insertions, title jitter -- is an idempotent 0-write run. */
var rankTierSnapshot = { ready: false, list: null, on: null, els: [], tiers: [] };

/** Derive per-child section membership from the rail's real DOM shape.
  * Rail sections are flat: a `.bt-rail-sec-div[data-sec-id]` head is followed by
  * its member rows until the next head. Row buttons carry no sectionId, so the
  * head's position is the only DOM truth we have. A collapsed section renders a
  * `.bt-rail-sec[data-sec-id]` wrapper with one `.bt-rail-sec-div` head + a
  * folder button (no member rows) -- the head still anchors its section index.
  * Returns {indexByChild, secCount}: indexByChild[i] = section ordinal (0-based,
  * host order) or null for ungrouped; children without a row button (anchor,
  * head, folder) also get the current section so a head can be ranked. */

function rankSectionMap(kids) {
  var indexByChild = new Array(kids.length), secIndex = -1, i, j, el;
  var seen = {};
  for (i = 0; i < kids.length; i++) {
    el = kids[i];
    var secId = rankHeadSecId(el);
    if (secId != null) {
      if (!Object.prototype.hasOwnProperty.call(seen, secId)) {
        seen[secId] = ++secIndex;
      }
      indexByChild[i] = seen[secId];
      continue;
    }
    indexByChild[i] = secIndex >= 0 ? secIndex : null;
  }
  return { indexByChild: indexByChild, secCount: secIndex + 1 };
}

function rankApplyToList(list, on) {
  var s = rankStats();
  var kids = list.children,
    n = kids.length,
    i;
  var sec = rankSectionMap(kids);
  var items = [],
    itemEls = [],
    want = new Array(n);
  for (i = 0; i < n; i++) {
    var el = kids[i];
    if (!on) {
      want[i] = "";
      continue;
    }
    /* The ungrouped head uses a null section and tier zero so it leads only
     * so rankCore's grouped key (block=1, section n/a, tier 0, domIndex) puts it
     * at the very top of the ungrouped tail — above every ungrouped row, below
     * all grouped sections. It must NOT fall into the want="0" default (which
     * would visually pin it to the global top). */
    if (el.hasAttribute && el.hasAttribute(SE_UNG_HEAD_ATTR)) {
      items.push({
        kind: "unghead",
        label: "未分组",
        domIndex: i,
        sectionIndex: null,
        tierOverride: 0,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    /* Section heads (expanded .bt-rail-sec-div or collapsed .bt-rail-sec
     * wrapper) become rank items with tierOverride 0 so each leads its own
     * section instead of falling to want="0" at the very top. */
    var headSecId = rankHeadSecId(el);
    if (headSecId != null) {
      items.push({
        kind: "head",
        label: "",
        domIndex: i,
        sectionIndex: sec.indexByChild[i],
        tierOverride: 0,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    if (el.hasAttribute && el.hasAttribute(WAVE_ATTR)) {
      /* Place the wave between pinned (<=4) and ordinary (>=5) rows within its
       * own section, preserving its DOM boundary in visual rank order. */
      items.push({
        kind: "wave",
        label: "",
        domIndex: i,
        sectionIndex: sec.indexByChild[i],
        tierOverride: 4.5,
        unreadSignal: false,
      });
      itemEls.push(i);
      continue;
    }
    if (rankIsAnchor(el)) {
      want[i] = "0";
      continue;
    }
    var btn = rankRowButtonOf(el);
    var kind = rankKindOfButton(btn);
    if (!btn || !kind) {
      want[i] = "0";
      continue;
    }
    items.push({
      kind: kind,
      label: btn.getAttribute("aria-label") || "",
      domIndex: i,
      unreadSignal: rankUnreadSignal(btn),
      sectionIndex: sec.indexByChild[i],
    });
    itemEls.push(i);
  }
  var tiersByIndex = new Array(n), k;
  for (k = 0; k < items.length; k++) {
    var it = items[k];
    var effTier = it.tierOverride != null ? it.tierOverride : tierOf2(it);
    tiersByIndex[itemEls[k]] = effTier + ":" + (it.sectionIndex == null ? "u" : it.sectionIndex);
  }
  var prev = rankTierSnapshot;
  var elsChanged = !prev.ready || prev.list !== list || prev.on !== on
    || prev.els.length !== kids.length;
  if (!elsChanged) {
    for (i = 0; i < n; i++) if (prev.els[i] !== kids[i]) { elsChanged = true; break; }
  }
  var tierMoved = false;
  if (!elsChanged) {
    for (i = 0; i < n; i++) {
      var oldTier = prev.tiers[i] == null ? null : prev.tiers[i];
      var newTier = tiersByIndex[i] == null ? null : tiersByIndex[i];
      if (oldTier !== newTier) { tierMoved = true; break; }
    }
  }
  var pass = elsChanged || tierMoved;
  rankTierSnapshot = { ready: true, list: list, on: on, els: Array.prototype.slice.call(kids), tiers: tiersByIndex };
  if (!pass) {
    s.lastRunAt = Date.now();
    return 0;
  }
  if (on && items.length) {
    var orders = rankCore(items);
    for (i = 0; i < orders.length; i++) want[itemEls[i]] = String(orders[i]);
  }
  var writes = 0;
  for (i = 0; i < n; i++) {
    var target = kids[i],
      w = want[i];
    if (target.style.order === w) continue;
    if (w === "") target.style.removeProperty("order");
    else target.style.order = w;
    writes++;
  }
  s.writes += writes;
  s.lastRunAt = Date.now();
  return writes;
}

function rankRun() {
  var list = rankFindList();
  if (list) rankApplyToList(list, rankReadEnabled());
}

function rankSchedule() {
  if (rankPendingFrame) return;
  rankPendingFrame = window.requestAnimationFrame(function () {
    rankPendingFrame = 0;
    rankRun();
  });
}

/* Rail/wide switches can retain the same .bt-list node while its parent class
 * changes, so a list observer alone misses the transition. Watch the sidebar
 * class, clear inline orders on exit, drop the rail layer, and reset the tier
 * snapshot. The ensure timer also handles full sidebar unmounting. */
var rankSideNode = null;
var rankSideObserver = null;

function rankLeaveRail() {
  var list = rankCurrentList;
  if (list && list.isConnected) rankApplyToList(list, false);
  /* rankApplyToList stores {ready:true,on:false}; M3 requires a cold snapshot
   * so the next rail entry is a structural-changed pass, not a 0-write no-op. */
  rankTierSnapshot = { ready: false, list: null, on: null, els: [], tiers: [] };
  dropRailLayer();
}

function rankEnsureSide() {
  var side = document.querySelector(".bt-side");
  if (rankSideNode && !rankSideNode.isConnected) {
    rankSideNode = null;
    if (rankSideObserver) {
      rankSideObserver.disconnect();
      rankSideObserver = null;
    }
    rankLeaveRail();
  }
  if (side === rankSideNode) return;
  if (rankSideObserver) rankSideObserver.disconnect();
  rankSideObserver = null;
  rankSideNode = side;
  if (!side) return;
  rankSideObserver = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      if (records[i].attributeName !== "class") continue;
      if (!side.classList.contains("bt-rail")) {
        rankLeaveRail();
        return;
      }
      rankSchedule();
    }
  });
  rankSideObserver.observe(side, { attributes: true, attributeFilter: ["class"] });
}

/** Reattach when rail/wide swaps replace the .bt-list node; no global observer. */
function rankEnsureList() {
  rankEnsureSide();
  var list = rankFindList();
  var replaced = list !== rankCurrentList;
  if (replaced) {
    if (rankListObserver) {
      rankListObserver.disconnect();
      rankListObserver = null;
    }
    rankCurrentList = list;
    if (list) {
      rankListObserver = new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
          // style writes are filtered out to avoid a feedback loop.
          if (records[i].attributeName === "style") continue;
          rankSchedule();
          return;
        }
      });
      rankListObserver.observe(list, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: RANK_OBSERVED_ATTRS,
      });
    }
  }
  // The 700ms ensure timer only reattaches the observer; it must NOT schedule a
  // rank pass, otherwise every timer tick would repaint all order values
  // (ORDER-SPEC §4.2 / J5). A newly attached list still needs its first pass.
  if (replaced && list) rankSchedule();
}

/** Start the CSS-order pass. Returns a cleanup that also clears our orders. */
function startRanking() {
  rankStats();
  rankEnsureList();
  var onChange = function () {
    rankSchedule();
  };
  var onEnsure = function () {
    rankEnsureList();
  };
  window.addEventListener(RANK_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("resize", rankSchedule);
  rankEnsureTimer = window.setInterval(onEnsure, 700);
  var stopped = false;
  return function stopRanking() {
    if (stopped) return;
    stopped = true;
    try {
      if (rankEnsureTimer) {
        window.clearInterval(rankEnsureTimer);
        rankEnsureTimer = 0;
      }
      if (rankPendingFrame) {
        window.cancelAnimationFrame(rankPendingFrame);
        rankPendingFrame = 0;
      }
      if (rankListObserver) {
        rankListObserver.disconnect();
        rankListObserver = null;
      }
      if (rankSideObserver) {
        rankSideObserver.disconnect();
        rankSideObserver = null;
      }
      rankSideNode = null;
      var list = rankCurrentList;
      rankCurrentList = null;
      if (list) rankApplyToList(list, false);
      window.removeEventListener(RANK_CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      window.removeEventListener("resize", rankSchedule);
    } catch {
      // Teardown is best-effort.
    }
  };
}

// >>> RANK-UI  (settings-page switch; React comes from the platform seed table)
var RANK_ZH = {
  section: "\u6309\u72b6\u6001\u8c03\u5e8f\u4fa7\u680f",
  title: "\u6309\u72b6\u6001\u8c03\u5e8f\u4fa7\u680f",
  subtitle:
    "\u7f6e\u9876 \u203a \u5df2\u5b8c\u6210\u672a\u8bfb \u203a \u5f85\u56de\u7b54/\u5f85\u6279\u51c6 \u203a \u8fdb\u884c\u4e2d\uff1b\u540c\u5c42\u6309\u5b8c\u6210\u65f6\u95f4\u5012\u5e8f\uff0c\u65e0\u72b6\u6001\u7684\u4e0d\u52a8\u3002",
  switchLabel: "\u542f\u7528\u8c03\u5e8f",
};
var RANK_EN = {
  section: "Sidebar status order",
  title: "Sidebar status order",
  subtitle:
    "Pinned \u203a completed & unread \u203a waiting for you \u203a working; within a tier rows keep the host's newest-first order, rows with no status keep their place.",
  switchLabel: "Enable reordering",
};

/** Same language source as copy(): dsh-client-locale points <html lang> at the
 *  active locale, so reading it here needs no dependency on the locale service. */
function rankCopy() {
  const lang = (document.documentElement.lang || "en").toLowerCase();
  return lang.startsWith("zh") ? RANK_ZH : RANK_EN;
}

var rankCardStyle = {
  background: "var(--dsw-alias-bg-layer-1,#fff)",
  border: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  borderRadius: 12,
  padding: "16px 20px",
  maxWidth: 480,
};
var rankMutedStyle = {
  color: "var(--dsw-alias-label-tertiary,#8b93a1)",
  fontSize: 12,
  lineHeight: 1.5,
};
var rankRowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  borderTop: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  marginTop: 16,
  paddingTop: 16,
};

/** The switch, in dsh-pocket's shape so it looks like the rest of the settings. */
function RankSwitch(React, on, onClick, label) {
  return React.createElement(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": !!on,
      "aria-label": label,
      "data-ranking-switch": "",
      style: {
        boxSizing: "border-box",
        flexShrink: 0,
        width: 36,
        height: 20,
        padding: 2,
        border: 0,
        borderRadius: 999,
        position: "relative",
        cursor: "pointer",
        font: "inherit",
        background: on
          ? "var(--dsw-alias-brand-primary, #e6e8eb)"
          : "var(--dsw-alias-border-l3, #3a3f46)",
        transition: "background 120ms ease",
      },
      onClick: onClick,
    },
    React.createElement("span", {
      style: {
        display: "block",
        width: 16,
        height: 16,
        borderRadius: "50%",
        background: on
          ? "var(--dsw-alias-label-primary-foreground, #0f1115)"
          : "var(--dsw-alias-switch-thumb, #8b9198)",
        transition: "transform 120ms ease",
        transform: on ? "translateX(16px)" : "translateX(0)",
      },
    })
  );
}

/** One settings page: the switch that turns sidebar reordering on and off. */
function SidebarRankSection(props) {
  const React = require("react");
  const t = props && typeof props.t === "function" ? props.t : rankCopy;
  const c = t() || rankCopy();
  const zh = (typeof document !== "undefined" && (document.documentElement.lang || "").indexOf("zh") === 0);
  const state = React.useState(rankReadEnabled);
  const enabled = state[0];
  const setEnabled = state[1];
  const supState = React.useState(seFocusReadSuppressUnread);
  const suppressUnread = supState[0];
  const setSuppressUnread = supState[1];
  const hidState = React.useState(function () { return seFocusReadHiddenIds().length; });
  const hiddenCount = hidState[0];
  const setHiddenCount = hidState[1];

  React.useEffect(function () {
    const syncFocusCard = function () {
      setSuppressUnread(seFocusReadSuppressUnread());
      setHiddenCount(seFocusReadHiddenIds().length);
    };
    try {
      window.addEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
    } catch (e) {}
    return function () {
      try {
        window.removeEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
      } catch (e2) {}
    };
  }, []);

  const toggle = function () {
    var next = !enabled;
    rankWriteEnabled(next);
    setEnabled(next);
    try {
      window.dispatchEvent(new CustomEvent(RANK_CHANGE_EVENT, { detail: { enabled: next } }));
    } catch {
      // no CustomEvent: the listener also reads localStorage on demand
    }
    rankSchedule();
  };
  const toggleSuppress = function () {
    var next = !suppressUnread;
    seFocusWriteSuppressUnread(next);
    setSuppressUnread(next);
  };
  const restoreHidden = function () {
    seFocusShowAllSections();
    setHiddenCount(0);
  };
  const supLabel = zh ? "折叠/隐藏组抑制未读角标" : "Suppress unread badges in collapsed/hidden sections";
  return React.createElement(
    "div",
    { style: rankCardStyle },
    React.createElement(
      "div",
      null,
      React.createElement("strong", null, c.title),
      React.createElement("div", { style: rankMutedStyle }, c.subtitle)
    ),
    React.createElement(
      "div",
      { style: rankRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, c.switchLabel),
      RankSwitch(React, enabled, toggle, c.switchLabel)
    ),
    React.createElement(
      "div",
      { style: rankRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, supLabel),
      RankSwitch(React, suppressUnread, toggleSuppress, supLabel)
    ),
    hiddenCount > 0 ? React.createElement(
      "div",
      { style: rankRowStyle },
      React.createElement(
        "span",
        { style: { fontSize: 13 } },
        zh ? ("已隐藏 " + hiddenCount + " 个侧边栏分组") : (hiddenCount + " hidden sidebar sections")
      ),
      React.createElement(
        "button",
        {
          type: "button",
          onClick: restoreHidden,
          style: {
            padding: "4px 10px",
            borderRadius: 6,
            border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
            background: "transparent",
            color: "inherit",
            cursor: "pointer",
            font: "inherit",
            fontSize: 12,
          },
        },
        zh ? "全部显示" : "Show all"
      )
    ) : null
  );
}

/** Register the settings section when the slots service is reachable. A missing
 *  slot must never break the pill layer, so every step is guarded. */
function registerRankSection(ctx) {
  try {
    if (!ctx || !ctx.slots) return;
    if (typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") return;
    ctx.slots.inject("settings.section", function () {
      return ctx.slots.register(
        {
          name: "settings.section",
          id: "title-pill-ranking",
          order: 60,
          label: function () {
            return rankCopy().section;
          },
          inject: function () {
            return { t: rankCopy };
          },
        },
        SidebarRankSection
      );
    });
  } catch {
    // The settings row is a convenience; the ranking pass stands on its own.
  }
}
// <<< RANK-UI

/**
 * Apply the plugin. One observer covers both mount points: the settings card
 * and the roster appear and disappear as the user navigates, and a rename
 * rewrites a row's `title` attribute.
 *
 * Returns a disposer. Cordis calls it when this fibre stops, and dsh-hmr stops
 * and restarts the fibre on every hot update — without one, each update would
 * leave an observer and a window listener behind.
 */

