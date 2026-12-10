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
  menuCapHint: "右键菜单里分组最多显示几行，超出滚动。",
  curtainLabel: "群聊只看终态（降噪折叠帘）",
  curtainHint: "折叠群聊中锚点之间的中间协作与工具进度，始终保留本人发言、图片/文件/回执、审批卡、每回合末条与流式输出。"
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
  menuCapHint: "How many sections a context menu lists before it scrolls.",
  curtainLabel: "Group signal-only collapse curtain",
  curtainHint: "Collapse intermediate bot chatter and tool progress between anchors while keeping your messages, media/files/receipts, approval cards, final replies, and live streams."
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

/** Unified settings page for sidebar-enhance. The page shell and its tab strip
 *  belong to the root dsbot-addons client; this component only contributes its
 *  own tab through window.__dsbotAddonsRegisterTab. */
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

  const curtainState = React.useState(seCurtainReadEnabled);
  const curtainEnabled = curtainState[0];
  const setCurtainEnabled = curtainState[1];

  React.useEffect(function () {
    const syncFocusCard = function () {
      setSuppressUnread(seFocusReadSuppressUnread());
      setHiddenCount(seFocusReadHiddenIds().length);
    };
    const syncCurtainCard = function () {
      setCurtainEnabled(seCurtainReadEnabled());
    };
    try {
      window.addEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
      window.addEventListener(SE_CURTAIN_EVENT, syncCurtainCard);
    } catch (e) {}
    return function () {
      try {
        window.removeEventListener(SE_FOCUS_CHANGE_EVENT, syncFocusCard);
        window.removeEventListener(SE_CURTAIN_EVENT, syncCurtainCard);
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
  const toggleCurtain = function () {
    var next = !curtainEnabled;
    seCurtainWriteEnabled(next);
    setCurtainEnabled(next);
    try { syncCollapseCurtain(); } catch (e) {}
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
        { style: { paddingRight: 8 } },
        React.createElement("div", { style: { fontSize: 13 } }, c.curtainLabel),
        React.createElement("div", { style: seSettingsMutedStyle }, c.curtainHint)
      ),
      SeSettingsSwitch(React, curtainEnabled, toggleCurtain, c.curtainLabel, "data-se-curtain-switch")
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
    React.createElement(FocusFloatGroup, { t: t }),
    React.createElement(WorkspaceLensGroup, { t: t })
  );
}

/** Workspace Lens card: save / rename / delete / apply workspace presets. */
function WorkspaceLensGroup(props) {
  const React = require("react");
  const zh = (typeof document !== "undefined" && (document.documentElement.lang || "").indexOf("zh") === 0);

  const listState = React.useState(seLensReadList);
  const lenses = listState[0];
  const setLenses = listState[1];

  const actState = React.useState(seLensReadActive);
  const activeName = actState[0];
  const setActiveName = actState[1];

  const nameState = React.useState("");
  const newName = nameState[0];
  const setNewName = nameState[1];

  const roomState = React.useState("");
  const defaultRoom = roomState[0];
  const setDefaultRoom = roomState[1];

  const editState = React.useState(null);
  const editingName = editState[0];
  const setEditingName = editState[1];

  const renameDraftState = React.useState("");
  const renameDraft = renameDraftState[0];
  const setRenameDraft = renameDraftState[1];

  React.useEffect(function () {
    const sync = function () {
      setLenses(seLensReadList());
      setActiveName(seLensReadActive());
    };
    try { window.addEventListener(SE_LENS_EVENT, sync); } catch (e) {}
    return function () {
      try { window.removeEventListener(SE_LENS_EVENT, sync); } catch (e2) {}
    };
  }, []);

  const handleSave = function () {
    var hidden = typeof seFocusReadHiddenIds === "function" ? seFocusReadHiddenIds() : [];
    var floated = typeof seFocusFloatReadRooms === "function" ? seFocusFloatReadRooms() : [];
    var res = seLensSaveSnapshot(lenses, newName, {
      hiddenSections: hidden,
      focusFloatGroups: floated,
      defaultRoomId: defaultRoom
    });
    if (!res.ok) return;
    seLensWriteState(res.list, res.saved.name);
    setLenses(res.list);
    setActiveName(res.saved.name);
    setNewName("");
    setDefaultRoom("");
  };

  const handleApply = function (name) {
    var res = seLensApplyByName(name);
    if (res && res.ok) setActiveName(name);
  };

  const handleDelete = function (name) {
    var res = seLensDelete(lenses, name, activeName);
    if (!res.ok) return;
    seLensWriteState(res.list, res.activeName);
    setLenses(res.list);
    setActiveName(res.activeName);
    if (editingName === name) setEditingName(null);
  };

  const handleRenameSubmit = function (oldName) {
    var res = seLensRename(lenses, oldName, renameDraft, activeName);
    if (!res.ok) return;
    seLensWriteState(res.list, res.activeName);
    setLenses(res.list);
    setActiveName(res.activeName);
    setEditingName(null);
    setRenameDraft("");
  };

  var inputStyle = {
    padding: "4px 8px",
    borderRadius: 6,
    border: "1px solid var(--dsw-alias-border-l3, #3a3f46)",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontSize: 12,
    minWidth: 0
  };

  return React.createElement(
    "div",
    { style: seSettingsCardStyle, "data-se-workspace-lens-group": "1" },
    React.createElement(
      "div",
      null,
      React.createElement("strong", null, zh ? "工作区镜头 (Workspace Lens)" : "Workspace Lens"),
      React.createElement(
        "div",
        { style: seSettingsMutedStyle },
        zh
          ? "将当前隐藏分组与 Focus 浮层群组存为预设，点击侧栏胶囊即可同帧原子切换。"
          : "Save hidden sections and Focus Float groups as presets for 1-click atomic switching."
      )
    ),
    React.createElement(
      "div",
      { style: Object.assign({}, seSettingsRowStyle, { flexWrap: "wrap" }) },
      React.createElement("input", {
        type: "text",
        value: newName,
        placeholder: zh ? "工作区名称" : "Workspace name",
        "data-se-lens-name-input": "1",
        onChange: function (e) { setNewName(e.target.value); },
        style: Object.assign({}, inputStyle, { flex: "1 1 130px" })
      }),
      React.createElement("input", {
        type: "text",
        value: defaultRoom,
        placeholder: zh ? "默认群 ID（可选）" : "Default room ID (optional)",
        "data-se-lens-room-input": "1",
        onChange: function (e) { setDefaultRoom(e.target.value); },
        style: Object.assign({}, inputStyle, { flex: "1 1 120px" })
      }),
      React.createElement(
        "button",
        {
          type: "button",
          "data-se-lens-save": "1",
          onClick: handleSave,
          style: seSettingsBtnStyle
        },
        zh ? "保存当前" : "Save current"
      )
    ),
    lenses.map(function (item) {
      var isActive = item.name === activeName;
      var isEditing = editingName === item.name;
      var metaText = zh
        ? (item.hiddenSections.length + " 隐藏组 · " + item.focusFloatGroups.length + " 浮层群" + (item.defaultRoomId ? (" · " + item.defaultRoomId) : ""))
        : (item.hiddenSections.length + " hidden · " + item.focusFloatGroups.length + " floated" + (item.defaultRoomId ? (" · " + item.defaultRoomId) : ""));
      return React.createElement(
        "div",
        { key: item.name, style: seSettingsRowStyle, "data-se-lens-item": item.name },
        isEditing ? React.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 6, flex: "1 1 auto" } },
          React.createElement("input", {
            type: "text",
            value: renameDraft,
            "data-se-lens-rename-input": item.name,
            onChange: function (e) { setRenameDraft(e.target.value); },
            style: Object.assign({}, inputStyle, { flex: "1 1 auto" })
          }),
          React.createElement(
            "button",
            {
              type: "button",
              "data-se-lens-rename-confirm": item.name,
              onClick: function () { handleRenameSubmit(item.name); },
              style: seSettingsBtnStyle
            },
            zh ? "确定" : "Save"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: function () { setEditingName(null); },
              style: seSettingsBtnStyle
            },
            zh ? "取消" : "Cancel"
          )
        ) : React.createElement(
          React.Fragment,
          null,
          React.createElement(
            "div",
            { style: { minWidth: 0, flex: "1 1 auto" } },
            React.createElement(
              "div",
              { style: { fontSize: 13, fontWeight: isActive ? 600 : 400 } },
              item.name + (isActive ? (zh ? "（当前）" : " (Active)") : "")
            ),
            React.createElement("div", { style: seSettingsMutedStyle }, metaText)
          ),
          React.createElement(
            "div",
            { style: { display: "flex", alignItems: "center", gap: 6, flexShrink: 0 } },
            React.createElement(
              "button",
              {
                type: "button",
                "data-se-lens-apply": item.name,
                onClick: function () { handleApply(item.name); },
                style: seSettingsBtnStyle
              },
              zh ? "应用" : "Apply"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                "data-se-lens-rename": item.name,
                onClick: function () { setEditingName(item.name); setRenameDraft(item.name); },
                style: seSettingsBtnStyle
              },
              zh ? "重命名" : "Rename"
            ),
            React.createElement(
              "button",
              {
                type: "button",
                "data-se-lens-delete": item.name,
                onClick: function () { handleDelete(item.name); },
                style: seSettingsBtnStyle
              },
              zh ? "删除" : "Delete"
            )
          )
        )
      );
    })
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

/** The root dsbot-addons shell owns the settings page, its tab strip, and the
 *  settings slot. This component only exports its panel (see the module
 *  footer); the shell renders it under the Sidebar Enhance tab while the
 *  component is switched on. */
// <<< RANK-UI
