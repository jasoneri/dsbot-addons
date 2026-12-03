// @segment: switch-store
/* Component switch state shared by the Components tab and the lifecycle code.
 *
 * localStorage is the first-frame source (no flash of disabled UI), and the
 * server is the source of truth: GET /api/dsbot-addons/components right after
 * mount replaces the local guess and, if they differ, remounts the fibres. */
var addonsSwitchState = {
  rev: 0,
  components: { sidebarEnhance: true, groupTree: true, todolist: true },
  /* Host liveness reported by GET. Only an explicit false disables mounting;
   * a missing field, an unreachable route, or an offline browser keeps every
   * component eligible so a stale read never tears the page down. */
  hostActive: { sidebarEnhance: true, groupTree: true, todolist: true },
  source: "local",
  saving: false,
  error: null,
};
var addonsSwitchListeners = [];

function addonsGetSwitchState() {
  return addonsSwitchState;
}

function addonsSubscribeSwitch(listener) {
  addonsSwitchListeners.push(listener);
  return function () {
    var i = addonsSwitchListeners.indexOf(listener);
    if (i >= 0) addonsSwitchListeners.splice(i, 1);
  };
}

function addonsSetSwitchState(patch) {
  var next = {};
  for (var key in addonsSwitchState) {
    if (Object.prototype.hasOwnProperty.call(addonsSwitchState, key)) next[key] = addonsSwitchState[key];
  }
  for (var patchKey in patch) {
    if (Object.prototype.hasOwnProperty.call(patch, patchKey)) next[patchKey] = patch[patchKey];
  }
  addonsSwitchState = next;
  var listeners = addonsSwitchListeners.slice();
  for (var i = 0; i < listeners.length; i++) {
    try {
      listeners[i]();
    } catch (e) {
      // A failing subscriber must not block the others.
    }
  }
}

/** Keep only known keys with boolean values; missing keys keep the default. */
function addonsNormalizeComponents(raw) {
  var out = {};
  for (var i = 0; i < ADDONS_COMPONENT_KEYS.length; i++) {
    var key = ADDONS_COMPONENT_KEYS[i];
    if (raw !== null && typeof raw === "object" && typeof raw[key] === "boolean") {
      out[key] = raw[key];
    } else {
      out[key] = ADDONS_DEFAULT_COMPONENTS[key];
    }
  }
  return out;
}

/** Dense host-liveness map with graceful degradation: absent or non-boolean
 *  values mean "not known to be disabled", which mounts the component. */
function addonsNormalizeHostActive(raw) {
  var out = {};
  for (var i = 0; i < ADDONS_COMPONENT_KEYS.length; i++) {
    var key = ADDONS_COMPONENT_KEYS[i];
    out[key] = raw !== null && typeof raw === "object" && raw[key] === false ? false : true;
  }
  return out;
}

function addonsReadLocal() {
  try {
    var raw = window.localStorage.getItem(ADDONS_PREFS_KEY);
    if (!raw) return addonsNormalizeComponents(null);
    return addonsNormalizeComponents(JSON.parse(raw));
  } catch (e) {
    return addonsNormalizeComponents(null);
  }
}

function addonsWriteLocal(components) {
  try {
    window.localStorage.setItem(ADDONS_PREFS_KEY, JSON.stringify(components));
  } catch (e) {
    // Persisting the first-frame hint is a convenience; the server store holds.
  }
}

function addonsReadActiveTab() {
  try {
    return window.localStorage.getItem(ADDONS_TAB_KEY) || "components";
  } catch (e) {
    return "components";
  }
}

function addonsWriteActiveTab(id) {
  try {
    window.localStorage.setItem(ADDONS_TAB_KEY, id);
  } catch (e) {
    // Persisting the active tab is a convenience.
  }
}

/** One request against the switch route; resolves to {status, body}. */
function addonsComponentsRequest(method, payload) {
  var headers = { accept: "application/json" };
  var init = { method: method, credentials: "same-origin", headers: headers };
  if (payload !== null) {
    headers["content-type"] = "application/json";
    headers[ADDONS_ACTOR_HEADER] = ADDONS_ACTOR;
    init.body = JSON.stringify(payload);
  }
  return fetch(ADDONS_COMPONENTS_API, init).then(function (response) {
    return response.text().then(function (text) {
      var body = null;
      try {
        body = JSON.parse(text);
      } catch (e) {
        body = null;
      }
      return { status: response.status, body: body };
    });
  });
}

function addonsLoadFromServer(switches) {
  return addonsComponentsRequest("GET", null).then(function (result) {
    if (result.status !== 200 || !result.body || result.body.ok !== true) return false;
    var rev = typeof result.body.rev === "number" ? result.body.rev : 0;
    if (rev < addonsSwitchState.rev) return false;
    var components = addonsNormalizeComponents(result.body.components);
    var hostActive = addonsNormalizeHostActive(result.body.hostActive);
    addonsSetSwitchState({
      rev: rev,
      components: components,
      hostActive: hostActive,
      source: "server",
      error: null,
    });
    addonsWriteLocal(components);
    if (switches && addonsSwitches === switches) switches.setEnabled(components, hostActive);
    return true;
  }).catch(function () {
    return false;
  });
}

/** Live server pushes for the switches and host liveness. The stream sends a
 *  full {rev, components, hostActive} snapshot on connect and on every host
 *  flip or successful PUT, so another tab's toggle applies here without a
 *  reload. EventSource reconnects on its own; a missing constructor (tests,
 *  old browsers) degrades to a no-op. Returns an idempotent close(). */
function addonsSubscribeEvents(switches) {
  if (typeof EventSource !== "function") return function () {};
  var source = null;
  try {
    source = new EventSource(ADDONS_COMPONENTS_EVENTS_API, { withCredentials: true });
  } catch (e) {
    return function () {};
  }
  var closed = false;
  var onSnapshot = function (event) {
    var body = null;
    try {
      body = JSON.parse(event.data);
    } catch (e) {
      return;
    }
    if (body === null || typeof body !== "object") return;
    var rev = typeof body.rev === "number" ? body.rev : addonsSwitchState.rev;
    if (rev < addonsSwitchState.rev) return;
    var components = addonsNormalizeComponents(body.components);
    var hostActive = addonsNormalizeHostActive(body.hostActive);
    addonsSetSwitchState({
      rev: rev,
      components: components,
      hostActive: hostActive,
      source: "server",
      error: null,
    });
    addonsWriteLocal(components);
    if (switches && addonsSwitches === switches) switches.setEnabled(components, hostActive);
  };
  try {
    source.addEventListener("snapshot", onSnapshot);
  } catch (e) {
    // A constructor without addEventListener is unusable; close it below.
  }
  return function close() {
    if (closed) return;
    closed = true;
    try {
      source.removeEventListener("snapshot", onSnapshot);
    } catch (e) {
      // Best-effort listener removal.
    }
    try {
      source.close();
    } catch (e) {
      // Best-effort connection teardown.
    }
  };
}
