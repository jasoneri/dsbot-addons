// @segment: components-tab
/* Components tab: one row per component with its entry hint and a live
 * switch. The switch is wired to the fibre lifecycle, not to a reload: the
 * state flips immediately and the component mounts or disposes in place. */
function AddonsSwitchButton(React, on, disabled, label, onClick, title) {
  return React.createElement(
    "button",
    {
      type: "button",
      role: "switch",
      "aria-checked": on ? "true" : "false",
      "aria-label": label,
      title: title || undefined,
      disabled: !!disabled,
      className: "se-addon-switch" + (on ? " se-addon-switch-on" : ""),
      onClick: onClick,
    },
    React.createElement("span", { className: "se-addon-switch-thumb" })
  );
}

function AddonsComponentsTab() {
  const React = require("react");
  const state = React.useSyncExternalStore(addonsSubscribeSwitch, addonsGetSwitchState);
  const copy = addonsCopy();
  const rows = ADDONS_COMPONENT_DEFS.map(function (def) {
    const on = !!state.components[def.key];
    const hostOn = !state.hostActive || state.hostActive[def.key] !== false;
    const title = addonsText(def.title);
    return React.createElement(
      "div",
      {
        key: def.key,
        className: "se-addon-row" + (on ? " se-addon-row-on" : ""),
        "data-addons-component": def.key,
        "data-addons-enabled": on ? "true" : "false",
        "data-addons-host-active": hostOn ? "true" : "false",
      },
      React.createElement(
        "div",
        { className: "se-addon-row-main" },
        React.createElement(
          "div",
          { className: "se-addon-name-row" },
          React.createElement("span", { className: "se-addon-name" }, title),
          React.createElement(
            "span",
            {
              className: "se-addon-state" +
                (!hostOn ? " se-addon-state-host" : on ? " se-addon-state-on" : ""),
            },
            !hostOn ? copy.hostDisabled : on ? copy.enabled : copy.disabled
          )
        ),
        React.createElement("div", { className: "se-addon-desc" }, addonsText(def.summary)),
        React.createElement(
          "div",
          { className: "se-addon-entry" },
          copy.entry + " · " + addonsText(def.entry)
        )
      ),
      AddonsSwitchButton(React, on, state.saving || !hostOn, title, function () {
        addonsToggleComponent(def.key, !on);
      }, hostOn ? null : copy.hostDisabledHint)
    );
  });
  return React.createElement(
    "div",
    { className: "se-addon-stack", "data-addons-tab": "components" },
    React.createElement("div", { className: "se-addon-card" },
      React.createElement("div", { className: "se-addon-card-head" }, copy.tabComponents),
      React.createElement("div", { className: "se-addon-intro" }, copy.intro),
      state.error
        ? React.createElement("div", { className: "se-addon-error", role: "status" }, state.error)
        : null,
      rows
    )
  );
}
