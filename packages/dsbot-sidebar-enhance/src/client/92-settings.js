// @segment: settings
// >>> RANK-UI  (settings-page switch; React comes from the platform seed table)
var SE_SETTINGS_ZH = {
  section: "\u4fa7\u8fb9\u680f\u589e\u5f3a",
  title: "\u4fa7\u8fb9\u680f\u589e\u5f3a",
  subtitle:
    "\u7ba1\u7406\u4fa7\u8fb9\u680f\u72b6\u6001\u6392\u5e8f\u4e0e\u5206\u7ec4\u805a\u7126\u3002",
  rankLabel: "\u6309\u72b6\u6001\u8c03\u5e8f\u4fa7\u680f",
  rankHint: "置顶 › 未读 › 等你处理 › 进行中",
  supLabel: "\u6298\u53e0/\u9690\u85cf\u7ec4\u6291\u5236\u672a\u8bfb\u89d2\u6807",
  ffTitle: "\u7fa4\u804a Focus \u6d6e\u5c42",
  ffSubtitle:
    "\u5c06\u5e38\u7528\u7fa4\u804a\u63d0\u53d6\u5230\u72ec\u7acb\u60ac\u6d6e\u680f\uff1b\u4fa7\u680f\u6536\u8d77\u65f6\u4ecd\u5e38\u9a7b\uff0c\u5e76\u53ef\u81ea\u5b9a\u4e49\u9ad8\u5ea6\u3002",
  ffLabel: "\u542f\u7528\u7fa4\u804a Focus \u6d6e\u5c42",
  ffGroupTitle: "Focus \u6d6e\u5c42",
  ffGroupHint: "\u628a\u5e38\u7528\u7fa4\u804a\u63d0\u53d6\u5230\u4fa7\u680f\u5916\u7684\u60ac\u6d6e\u680f\uff0c\u4fa7\u680f\u6536\u8d77\u65f6\u4ecd\u5e38\u9a7b\u3002",
  ffYLabel: "Y \u5750\u6807",
  ffYHint: "浮层在屏幕上的上下位置，10%~90%。",
  ffMaxLabel: "\u6700\u5927\u9ad8\u5ea6",
  ffMaxHint: "浮层最高到多高，10%~90%；群少时自动变矮。",
  menuCapLabel: "\u5206\u7ec4\u83dc\u5355\u4e0a\u9650",
  menuCapHint: "右键菜单里分组最多显示几行，超出滚动。"
};
var SE_SETTINGS_EN = {
  section: "Sidebar Enhance",
  title: "Sidebar Enhance",
  subtitle:
    "Manage sidebar status ordering and section focus.",
  rankLabel: "Sidebar status order",
  rankHint: "Pinned \u203a unread \u203a waiting on you \u203a working",
  supLabel: "Suppress unread badges in collapsed/hidden sections",
  ffTitle: "Group Focus Float",
  ffSubtitle:
    "Pin group chats to a floating rail that stays visible when the sidebar collapses.",
  ffLabel: "Enable group Focus Float",
  ffGroupTitle: "Focus Float",
  ffGroupHint: "Extract frequent group chats into a floating rail outside the sidebar; it stays when the sidebar collapses.",
  ffYLabel: "Y position",
  ffYHint: "Where the float sits vertically, 10%\u201390%.",
  ffMaxLabel: "Max height",
  ffMaxHint: "Tallest the float may get, 10%\u201390%; it shrinks when there are few groups.",
  menuCapLabel: "Section rows in menus",
  menuCapHint: "How many sections a context menu lists before it scrolls."
};

/** Same language source as copy(): dsh-client-locale points <html lang> at the
 *  active locale, so reading it here needs no dependency on the locale service. */
function seSettingsCopy() {
  const lang = (document.documentElement.lang || "en").toLowerCase();
  return lang.startsWith("zh") ? SE_SETTINGS_ZH : SE_SETTINGS_EN;
}

var seSettingsCardStyle = {
  background: "var(--dsw-alias-bg-layer-1,#fff)",
  border: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  borderRadius: 12,
  padding: "16px 20px",
  boxSizing: "border-box",
};
var seSettingsMutedStyle = {
  color: "var(--dsw-alias-label-tertiary,#8b93a1)",
  fontSize: 12,
  lineHeight: 1.5,
};
var seSettingsRowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  borderTop: "1px solid var(--dsw-alias-border-l2,#e5e7eb)",
  marginTop: 16,
  paddingTop: 16,
};
var seSettingsStackStyle = {
  display: "flex",
  flexDirection: "column",
  gap: 16,
};
var seSettingsNumberStyle = {
  width: 52,
  padding: "3px 6px",
  borderRadius: 6,
  border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
  background: "transparent",
  color: "inherit",
  font: "inherit",
  fontSize: 12,
  textAlign: "right",
};
var seSettingsBtnStyle = {
  padding: "4px 10px",
  borderRadius: 6,
  border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  font: "inherit",
  fontSize: 12,
};

/** The switch, in dsh-pocket's shape so it looks like the rest of the settings. */
function SeSettingsSwitch(React, on, onClick, label, extraAttr) {
  var props = {
    type: "button",
    role: "switch",
    "aria-checked": !!on,
    "aria-label": label,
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
  };
  if (extraAttr) props[extraAttr] = "";
  return React.createElement(
    "button",
    props,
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

/** Settings tabs: one page ("dsbot-addons") hosts one tab per plugin of the
 *  monorepo. This build ships the sidebar-enhance tab; the other two plugins
 *  can add theirs later through window.__dsbotAddonsRegisterTab without this
 *  file's layout changing. */
var SE_ADDON_TAB_KEY = "dsh-sidebar-enhance:settings-tab";
var seAddonTabList = [];

function seAddonRegisterTab(tab) {
  if (!tab || !tab.id) return;
  for (var i = 0; i < seAddonTabList.length; i += 1) {
    if (seAddonTabList[i].id === tab.id) {
      seAddonTabList[i] = tab;
      return;
    }
  }
  seAddonTabList.push(tab);
}

function seAddonTabs() {
  if (!seAddonTabList.length) {
    seAddonRegisterTab({
      id: "sidebar-enhance",
      label: function () {
        return seSettingsCopy().section;
      },
      render: SidebarEnhanceSection,
    });
  }
  return seAddonTabList;
}

function seAddonActiveTabId() {
  var list = seAddonTabs();
  try {
    var saved = window.localStorage.getItem(SE_ADDON_TAB_KEY);
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === saved) return saved;
    }
  } catch {
    // A blocked localStorage just means the first tab wins.
  }
  return list[0].id;
}

function seAddonWriteTab(id) {
  try {
    window.localStorage.setItem(SE_ADDON_TAB_KEY, id);
  } catch {
    // Persisting the active tab is a convenience.
  }
}

/** The one settings page: a tab strip over the active plugin's panel. */
function AddonsSettingsPage(props) {
  const React = require("react");
  const list = seAddonTabs();
  const state = React.useState(seAddonActiveTabId);
  const activeId = state[0];
  const setActiveId = state[1];
  const pick = function (id) {
    if (id === activeId) return;
    seAddonWriteTab(id);
    setActiveId(id);
  };
  const tabs = list.map(function (tab) {
    const on = tab.id === activeId;
    return React.createElement(
      "button",
      {
        key: tab.id,
        type: "button",
        role: "tab",
        "aria-selected": on ? "true" : "false",
        "data-se-addon-tab": tab.id,
        className: "se-addon-tab" + (on ? " se-addon-tab-on" : ""),
        onClick: function () {
          pick(tab.id);
        },
      },
      typeof tab.label === "function" ? tab.label() : String(tab.label || tab.id)
    );
  });
  let panel = null;
  for (var i = 0; i < list.length; i += 1) {
    if (list[i].id === activeId) panel = list[i];
  }
  return React.createElement(
    "div",
    { style: seSettingsStackStyle, "data-se-addon-page": "dsbot-addons" },
    React.createElement("div", { className: "se-addon-tabs", role: "tablist" }, tabs),
    panel && panel.render ? React.createElement(panel.render, props) : null
  );
}

/** Unified settings page for sidebar-enhance. */
function SidebarEnhanceSection(props) {
  const React = require("react");
  const t = props && typeof props.t === "function" ? props.t : seSettingsCopy;
  const c = t() || seSettingsCopy();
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

  const capState = React.useState(seMenuSecCapRead);
  const menuCap = capState[0];
  const setMenuCap = capState[1];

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

  return React.createElement(
    "div",
    { style: seSettingsStackStyle },
    React.createElement(
      "div",
      { style: seSettingsCardStyle },
      React.createElement(
        "div",
        null,
        React.createElement("strong", null, c.title),
      React.createElement("div", { style: seSettingsMutedStyle }, c.subtitle)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8 } },
        React.createElement("div", { style: { fontSize: 13 } }, c.rankLabel),
        React.createElement("div", { style: seSettingsMutedStyle }, c.rankHint)
      ),
      SeSettingsSwitch(React, enabled, toggle, c.rankLabel, "data-ranking-switch")
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, c.supLabel),
      SeSettingsSwitch(React, suppressUnread, toggleSuppress, c.supLabel, null)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8, minWidth: 0, flex: "1 1 auto" } },
        React.createElement("div", { style: { fontSize: 13 } }, c.menuCapLabel),
        React.createElement("div", { style: seSettingsMutedStyle }, c.menuCapHint)
      ),
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 } },
        React.createElement("input", {
          type: "range",
          min: SE_MENU_SEC_CAP_MIN,
          max: SE_MENU_SEC_CAP_MAX,
          step: 1,
          value: menuCap,
          "aria-label": c.menuCapLabel,
          "data-se-menu-cap-range": "1",
          onChange: function (e) {
            setMenuCap(seMenuSecCapWrite(e && e.target ? e.target.value : menuCap));
          },
          style: { width: 108, cursor: "pointer" }
        }),
        React.createElement(
          "span",
          {
            "data-se-menu-cap-value": "1",
            style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary,#8b93a1)", minWidth: 16 }
          },
          String(menuCap)
        )
      )
    ),
    hiddenCount > 0 ? React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "span",
        { style: { fontSize: 13 } },
        zh ? ("已隐藏 " + hiddenCount + " 个侧边栏分组") : (hiddenCount + " hidden sidebar sections")
      ),
      React.createElement(
        "button",
        { type: "button", onClick: restoreHidden, style: seSettingsBtnStyle },
        zh ? "全部显示" : "Show all"
      )
    ) : null,
    ),
    React.createElement(FocusFloatGroup, { t: t })
  );
}

/** Focus Float group: lives inside the same plugin settings page as one more group. */
function FocusFloatGroup(props) {
  const React = require("react");
  const t = props && typeof props.t === "function" ? props.t : seSettingsCopy;
  const c = t() || seSettingsCopy();
  const zh = (typeof document !== "undefined" && (document.documentElement.lang || "").indexOf("zh") === 0);

  const ffEnState = React.useState(seFocusFloatReadEnabled);
  const ffEnabled = ffEnState[0];
  const setFfEnabled = ffEnState[1];

  const ffCountState = React.useState(function () { return seFocusFloatReadRooms().length; });
  const ffCount = ffCountState[0];
  const setFfCount = ffCountState[1];

  const ffYState = React.useState(seFocusFloatReadY);
  const ffY = ffYState[0];
  const setFfY = ffYState[1];
  const ffYInputState = React.useState(function () { return String(seFocusFloatReadY()); });
  const ffYInput = ffYInputState[0];
  const setFfYInput = ffYInputState[1];

  const ffMaxState = React.useState(seFocusFloatReadHeight);
  const ffMax = ffMaxState[0];
  const setFfMax = ffMaxState[1];
  const ffMaxInputState = React.useState(function () { return String(seFocusFloatReadHeight()); });
  const ffMaxInput = ffMaxInputState[0];
  const setFfMaxInput = ffMaxInputState[1];

  React.useEffect(function () {
    const syncFfCard = function () {
      var y = seFocusFloatReadY();
      var h = seFocusFloatReadHeight();
      setFfEnabled(seFocusFloatReadEnabled());
      setFfCount(seFocusFloatReadRooms().length);
      setFfY(y);
      setFfYInput(String(y));
      setFfMax(h);
      setFfMaxInput(String(h));
    };
    try {
      window.addEventListener(SE_FOCUS_FLOAT_EVENT, syncFfCard);
    } catch (e) {}
    return function () {
      try {
        window.removeEventListener(SE_FOCUS_FLOAT_EVENT, syncFfCard);
      } catch (e2) {}
    };
  }, []);

  const toggleFocusFloat = function () {
    var next = !ffEnabled;
    seFocusFloatWriteEnabled(next);
    setFfEnabled(next);
    try { syncFocusFloat(); } catch (e) {}
    try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
  };
  const applyY = function (raw) {
    var clamped = seFocusFloatWriteY(raw);
    setFfY(clamped);
    setFfYInput(String(clamped));
  };
  const applyMax = function (raw) {
    var clamped = seFocusFloatWriteHeight(raw);
    setFfMax(clamped);
    setFfMaxInput(String(clamped));
  };
  const numberHandlers = function (apply, setInput, current) {
    return {
      onRangeChange: function (e) {
        apply(e && e.target ? e.target.value : current);
      },
      onNumberChange: function (e) {
        var txt = e && e.target ? String(e.target.value) : "";
        setInput(txt);
        var parsed = parseInt(txt, 10);
        if (isFinite(parsed) && parsed >= 10 && parsed <= 90) apply(parsed);
      },
      onNumberBlur: function (txt) {
        var parsed = parseInt(txt, 10);
        apply(isFinite(parsed) ? parsed : current);
      },
      onNumberKeyDown: function (e, txt) {
        if (e && e.key === "Enter") {
          var parsed = parseInt(txt, 10);
          apply(isFinite(parsed) ? parsed : current);
        }
      },
    };
  };
  const yH = numberHandlers(applyY, setFfYInput, ffY);
  const maxH = numberHandlers(applyMax, setFfMaxInput, ffMax);
  const restoreAllFocusFloat = function () {
    seFocusFloatRestoreAll();
    setFfCount(0);
    try { syncFocusFloat(); } catch (e) {}
    try { if (typeof syncPills === "function") syncPills(); } catch (e2) {}
  };

  const pctRow = function (label, hint, value, input, attrs, handlers) {
    return React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "div",
        { style: { paddingRight: 8, minWidth: 0, flex: "1 1 auto" } },
        React.createElement("div", { style: { fontSize: 13 } }, label),
        React.createElement("div", { style: seSettingsMutedStyle }, hint)
      ),
      React.createElement(
        "div",
        { style: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 } },
        React.createElement("input", {
          type: "range",
          min: 10,
          max: 90,
          step: 1,
          value: value,
          "aria-label": label,
          "data-focus-float-range": attrs,
          onChange: handlers.onRangeChange,
          style: { width: 108, cursor: "pointer" }
        }),
        React.createElement("input", {
          type: "number",
          min: 10,
          max: 90,
          step: 1,
          value: input,
          "aria-label": label + " (%)",
          "data-focus-float-number": attrs,
          onChange: handlers.onNumberChange,
          onBlur: function () { handlers.onNumberBlur(input); },
          onKeyDown: function (e) { handlers.onNumberKeyDown(e, input); },
          style: seSettingsNumberStyle
        }),
        React.createElement(
          "span",
          {
            "data-focus-float-value": attrs,
            style: { fontSize: 12, color: "var(--dsw-alias-label-tertiary,#8b93a1)", minWidth: 16 }
          },
          "%"
        )
      )
    );
  };

  return React.createElement(
    "div",
    { style: seSettingsCardStyle, "data-se-focus-float-group": "1" },
    React.createElement(
      "div",
      null,
      React.createElement("strong", null, c.ffGroupTitle),
      React.createElement("div", { style: seSettingsMutedStyle }, c.ffGroupHint)
    ),
    React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement("span", { style: { fontSize: 13 } }, c.ffLabel),
      SeSettingsSwitch(React, ffEnabled, toggleFocusFloat, c.ffLabel, "data-focus-float-switch")
    ),
    pctRow(c.ffYLabel, c.ffYHint, ffY, ffYInput, "y", yH),
    pctRow(c.ffMaxLabel, c.ffMaxHint, ffMax, ffMaxInput, "maxh", maxH),
    ffCount > 0 ? React.createElement(
      "div",
      { style: seSettingsRowStyle },
      React.createElement(
        "span",
        { style: { fontSize: 13 } },
        zh ? ("已提取 " + ffCount + " 个群聊到 Focus 浮层") : (ffCount + " groups in Focus Float")
      ),
      React.createElement(
        "button",
        { type: "button", onClick: restoreAllFocusFloat, style: seSettingsBtnStyle },
        zh ? "全部放回" : "Return all"
      )
    ) : null
  );
}

function SidebarEnhanceIcon() {
  const React = require("react");
  return React.createElement(
    "svg",
    {
      width: 16,
      height: 16,
      viewBox: "0 0 16 16",
      fill: "none",
      "aria-hidden": "true",
    },
    React.createElement("rect", {
      x: 2,
      y: 2.5,
      width: 12,
      height: 11,
      rx: 2,
      stroke: "currentColor",
      strokeWidth: 1.3,
    }),
    React.createElement("line", {
      x1: 6.5,
      y1: 2.5,
      x2: 6.5,
      y2: 13.5,
      stroke: "currentColor",
      strokeWidth: 1.3,
    }),
    React.createElement("rect", {
      x: 8.5,
      y: 5,
      width: 3.5,
      height: 6,
      rx: 1,
      fill: "currentColor",
    })
  );
}

/** Register the settings section and its icon when the slots service is reachable. */
function registerSettingsSection(ctx) {
  try {
    if (!ctx || !ctx.slots) return;
    if (typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") return;
    ctx.slots.inject("settings.section", function () {
      return ctx.slots.register(
        {
          name: "settings.section",
          id: "dsbot-addons",
          order: 60,
          label: function () {
            return "dsbot-addons";
          },
          inject: function () {
            return { t: seSettingsCopy };
          },
        },
        AddonsSettingsPage
      );
    });
    ctx.slots.inject("settings.section.icon", function () {
      return ctx.slots.register(
        {
          name: "settings.section.icon",
          id: "dsbot-addons",
        },
        SidebarEnhanceIcon
      );
    });
    try {
      window.__dsbotAddonsRegisterTab = seAddonRegisterTab;
    } catch {
      // The registry hook is only for sibling plugins.
    }
  } catch {
    // The settings row is a convenience; the plugin layers stand on their own.
  }
}
// <<< RANK-UI
