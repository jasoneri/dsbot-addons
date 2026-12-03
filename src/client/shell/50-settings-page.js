// @segment: settings-page
/* The dsbot-addons settings entry and page shell.
 *
 * Both the section registration and the tab strip live here, in the root
 * client, so the entry survives when Sidebar Enhance is switched off. Tab 2
 * renders the Sidebar Enhance panel exported by that component while it is
 * enabled, and a pointer back to the Components tab while it is not. */
var ADDONS_PAGE_LABEL = "dsbot-addons";

function AddonsSettingsIcon() {
  const React = require("react");
  const mod = addonsComponentModules()["sidebar-enhance"];
  if (mod && typeof mod.settingsIcon === "function") {
    return React.createElement(mod.settingsIcon);
  }
  return React.createElement(
    "svg",
    { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
    React.createElement("rect", {
      x: 2, y: 2.5, width: 12, height: 11, rx: 2,
      stroke: "currentColor", strokeWidth: 1.3,
    }),
    React.createElement("path", {
      d: "M5 6.5h6M5 9.5h4",
      stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round",
    })
  );
}

function AddonsSidebarTab(props) {
  const React = require("react");
  const state = React.useSyncExternalStore(addonsSubscribeSwitch, addonsGetSwitchState);
  const copy = addonsCopy();
  const hostOn = !state.hostActive || state.hostActive.sidebarEnhance !== false;
  if (state.components.sidebarEnhance && hostOn) {
    const mod = addonsComponentModules()["sidebar-enhance"];
    if (mod && typeof mod.settingsPanel === "function") {
      return React.createElement(mod.settingsPanel, props || {});
    }
    return null;
  }
  const hostBlocked = !!state.components.sidebarEnhance && !hostOn;
  return React.createElement(
    "div",
    { className: "se-addon-stack", "data-addons-tab": "sidebar-enhance" },
    React.createElement(
      "div",
      { className: "se-addon-card se-addon-off" },
      React.createElement("div", { className: "se-addon-name" },
        hostBlocked ? copy.sidebarHostOffTitle : copy.sidebarOffTitle),
      React.createElement("div", { className: "se-addon-desc" },
        hostBlocked ? copy.sidebarHostOffBody : copy.sidebarOffBody),
      React.createElement(
        "button",
        {
          type: "button",
          className: "se-addon-link",
          onClick: function () {
            if (props && typeof props.goComponents === "function") props.goComponents();
          },
        },
        copy.goComponents
      )
    )
  );
}

function AddonsSettingsPage() {
  const React = require("react");
  const state = React.useState(addonsReadActiveTab);
  const activeId = state[0];
  const setActiveId = state[1];
  const copy = addonsCopy();
  const tabs = [
    { id: "components", label: copy.tabComponents, render: AddonsComponentsTab },
    { id: "sidebar-enhance", label: copy.tabSidebar, render: AddonsSidebarTab },
  ];
  var active = tabs[0];
  for (var i = 0; i < tabs.length; i++) {
    if (tabs[i].id === activeId) active = tabs[i];
  }
  function pick(id) {
    if (id === activeId) return;
    addonsWriteActiveTab(id);
    setActiveId(id);
  }
  var buttons = tabs.map(function (tab) {
    const on = tab.id === active.id;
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
      tab.label
    );
  });
  return React.createElement(
    "div",
    { className: "se-addon-page", "data-se-addon-page": "dsbot-addons" },
    React.createElement("div", { className: "se-addon-tabs", role: "tablist" }, buttons),
    React.createElement(active.render, { goComponents: function () { pick("components"); } })
  );
}

/** Register the section and its icon when the slots service is reachable.
 *  Slot registrations are tied to the root fibre and disappear with it. */
function addonsRegisterSettings(ctx) {
  try {
    if (!ctx || !ctx.slots) return;
    if (typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") return;
    ctx.slots.inject(ADDONS_SETTINGS_SLOT, function () {
      return ctx.slots.register(
        {
          name: ADDONS_SETTINGS_SLOT,
          id: "dsbot-addons",
          order: 60,
          label: function () {
            return ADDONS_PAGE_LABEL;
          },
        },
        AddonsSettingsPage
      );
    });
    ctx.slots.inject(ADDONS_SETTINGS_ICON_SLOT, function () {
      return ctx.slots.register(
        {
          name: ADDONS_SETTINGS_ICON_SLOT,
          id: "dsbot-addons",
        },
        AddonsSettingsIcon
      );
    });
  } catch (e) {
    // The settings entry is a convenience; the components stand on their own.
  }
}
