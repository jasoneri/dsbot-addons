// @segment: switch-core
/* Component fibre lifecycle. Each enabled component is mounted as its own
 * child Cordis fibre, which is what makes a switch immediate and scoped:
 * disposing the fibre runs that component's apply() disposer, so its DOM,
 * styles, listeners, observers, and slot registrations all leave the page
 * without touching the other two components. The core takes ctx, the module
 * table, and the key order as arguments so the offline test can drive it with
 * a mock ctx, and it references no DOM. */

// >>> ADDONS-SWITCH-CORE
function addonsCreateSwitches(ctx, modules, keys, onChange) {
  var mounted = {};

  function mount(key) {
    if (mounted[key]) return false;
    var mod = modules ? modules[key] : null;
    if (!mod || typeof mod.apply !== "function") return false;
    var fiber = null;
    try {
      fiber = ctx.plugin({
        name: "dsbot-addons/" + key,
        inject: Array.isArray(mod.inject) ? mod.inject.slice() : [],
        apply: function (scope) {
          var dispose = mod.apply(scope);
          if (typeof dispose === "function") {
            /* Cordis ignores an apply() return value; register the component's
             * disposer as the fibre's own effect so it runs on dispose. */
            scope.effect(function () {
              return dispose;
            });
          }
        },
      });
    } catch (e) {
      fiber = null;
    }
    mounted[key] = fiber === null ? true : fiber;
    if (typeof onChange === "function") onChange(key, true);
    return true;
  }

  function unmount(key) {
    if (!mounted[key]) return false;
    var fiber = mounted[key];
    delete mounted[key];
    try {
      if (fiber !== true && typeof fiber.dispose === "function") fiber.dispose();
    } catch (e) {
      // Cordis disposal is best-effort during host teardown.
    }
    if (typeof onChange === "function") onChange(key, false);
    return true;
  }

  /** Mounting needs both the user switch and a host entry that is not
   *  explicitly inactive. A missing hostActive map means "unknown", which is
   *  treated as allowed: only an explicit false from the host unmounts. */
  function setEnabled(components, hostActive) {
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var hostOn = !(hostActive && hostActive[key] === false);
      if (components && components[key] && hostOn) mount(key);
      else unmount(key);
    }
  }

  function isMounted(key) {
    return !!mounted[key];
  }

  function disposeAll() {
    for (var key in mounted) {
      if (Object.prototype.hasOwnProperty.call(mounted, key)) unmount(key);
    }
  }

  return {
    mount: mount,
    unmount: unmount,
    setEnabled: setEnabled,
    isMounted: isMounted,
    disposeAll: disposeAll,
  };
}
// <<< ADDONS-SWITCH-CORE

/** The component module table is emitted by the build just above the shell. */
function addonsComponentModules() {
  var table = {};
  try {
    if (typeof __DSBOT_ADDONS_COMPONENTS__ === "object" && __DSBOT_ADDONS_COMPONENTS__ !== null) {
      table = __DSBOT_ADDONS_COMPONENTS__;
    }
  } catch (e) {
    table = {};
  }
  return table;
}

var addonsSwitches = null;

function addonsEnsureSwitches(ctx) {
  if (addonsSwitches === null) {
    addonsSwitches = addonsCreateSwitches(ctx, addonsComponentModules(), ADDONS_COMPONENT_KEYS, null);
  }
  return addonsSwitches;
}

/** Toggle one component optimistically, then persist with revision CAS.
 *  A 409 means someone else wrote first: reload and adopt the server state.
 *  Any other failure rolls the switch back to the last confirmed state. */
function addonsToggleComponent(key, on) {
  if (addonsSwitches === null) return;
  var previous = addonsSwitchState;
  var components = addonsNormalizeComponents(previous.components);
  if (components[key] === on) return;
  components[key] = on;
  addonsSetSwitchState({ components: components, saving: true, error: null });
  addonsWriteLocal(components);
  addonsSwitches.setEnabled(components, addonsSwitchState.hostActive);
  var patch = {};
  patch[key] = on;
  addonsComponentsRequest("PUT", { rev: previous.rev, components: patch }).then(function (result) {
    if (result.status === 200 && result.body && result.body.ok === true) {
      addonsSetSwitchState({
        rev: typeof result.body.rev === "number" ? result.body.rev : previous.rev + 1,
        components: addonsNormalizeComponents(result.body.components),
        source: "server",
        saving: false,
        error: null,
      });
      addonsWriteLocal(addonsSwitchState.components);
      return;
    }
    if (result.status === 409) {
      addonsSetSwitchState({ saving: false, error: addonsCopy().stale });
      addonsLoadFromServer(addonsSwitches);
      return;
    }
    addonsSetSwitchState({ components: previous.components, rev: previous.rev, saving: false,
      error: addonsCopy().saveFailed + result.status });
    addonsWriteLocal(previous.components);
    addonsSwitches.setEnabled(previous.components, addonsSwitchState.hostActive);
  }).catch(function (error) {
    addonsSetSwitchState({ components: previous.components, rev: previous.rev, saving: false,
      error: addonsCopy().saveFailed + String(error && error.message ? error.message : error) });
    addonsWriteLocal(previous.components);
    addonsSwitches.setEnabled(previous.components, addonsSwitchState.hostActive);
  });
}
