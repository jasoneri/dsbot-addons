// @segment: settings-sync
/* ---- Server-backed settings synchronization (8 keys) --------------------
 * The eight user settings and extracted/hidden lists live on the plugin's
 * server route (data/dsbot-sidebar-enhance/settings.json) so they survive
 * browser profiles, ports and machines; localStorage keeps only the first-
 * frame cache that prevents flash-of-default on reload. Reads never wait on
 * the network; writes update the cache immediately and push through one
 * serialized CAS queue, mirroring the section-colors sync.
 *
 *   GET  /api/dsbot-sidebar-enhance/settings  → {ok, rev, settings}
 *   PUT  /api/dsbot-sidebar-enhance/settings  → {rev, settings} merge patch;
 *       stale rev returns 409 and the patch replays on the fresh base.
 *
 * Server values win on load; local-only keys (a browser that changed settings
 * while the server was down) migrate upward once. The legacy boolean keys
 * stored "1"/"0" strings; the server schema wants real booleans and clamped
 * integers, so migration normalizes before pushing.
 */
var SE_SETTINGS_ROUTE = "/api/dsbot-sidebar-enhance/settings";
var SE_SETTINGS_ACTOR_HEADER = "X-Dsbot-Sidebar-Enhance-Actor";
var SE_SETTINGS_HTTP_TIMEOUT_MS = 2500;
var SE_SETTINGS_RETRY_MS = 800;

/* Key aliases as the eight accessors know them locally, mapped to the server
 * schema names. Local keys stay unchanged (existing caches keep working). */
var SE_SETTINGS_KEYS = {
  "dsh-sidebar-enhance:focus-float-enabled": "focus-float-enabled",
  "dsh-sidebar-enhance:focus-float-rooms": "focus-float-rooms",
  "dsh-sidebar-enhance:focus-float-y": "focus-float-y",
  "dsh-sidebar-enhance:focus-float-height": "focus-float-height",
  "dsh-sidebar-enhance:hidden-sections": "hidden-sections",
  "dsh-sidebar-enhance:suppress-collapsed-unread": "suppress-collapsed-unread",
  "dsh-sidebar-enhance:menu-sec-cap": "menu-sec-cap",
  "dsh-sidebar-rank:enabled": "rank-enabled",
  "dsh-sidebar-enhance:workspace-lenses": "workspace-lenses",
  "dsh-sidebar-enhance:workspace-lens-active": "workspace-lens-active",
  "dsh-sidebar-enhance:collapse-curtain-enabled": "collapse-curtain-enabled"
};

/* Parse a stored local value into its server-schema form, or null when the
 * cache holds nothing usable (missing key / unparsable). */
function seSettingParseLocal(key) {
  var raw = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch (e) { return null; }
  if (raw === null) return null;
  var serverKey = SE_SETTINGS_KEYS[key];
  if (serverKey === "workspace-lens-active") {
    return String(raw).trim();
  }
  if (raw === "") return null;
  if (serverKey === "focus-float-enabled" || serverKey === "suppress-collapsed-unread" ||
      serverKey === "rank-enabled" || serverKey === "collapse-curtain-enabled") {
    return raw !== "0";
  }
  if (serverKey === "focus-float-y" || serverKey === "focus-float-height" ||
      serverKey === "menu-sec-cap") {
    var n = Math.round(Number(raw));
    return isFinite(n) ? n : null;
  }
  try {
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : null;
  } catch (e2) { return null; }
}

/* Write the first-frame cache in the local format each accessor reads. */
function seSettingWriteLocal(key, value) {
  var serverKey = SE_SETTINGS_KEYS[key];
  var raw;
  if (serverKey === "focus-float-enabled" || serverKey === "suppress-collapsed-unread" ||
      serverKey === "rank-enabled" || serverKey === "collapse-curtain-enabled") {
    raw = value ? "1" : "0";
  } else if (serverKey === "focus-float-y" || serverKey === "focus-float-height" ||
      serverKey === "menu-sec-cap") {
    raw = String(Math.round(value));
  } else if (serverKey === "workspace-lens-active") {
    raw = value == null ? "" : String(value).trim();
  } else {
    raw = JSON.stringify(Array.isArray(value) ? value : []);
  }
  try {
    window.localStorage.setItem(key, raw);
  } catch (e) {}
}

/* Latest successful server revision; the CAS base for the next PUT. */
var seSettingRev = 0;

/* Serialize writes so concurrent PUTs cannot invalidate each other's revision. */
var seSettingPushChain = Promise.resolve();

function seSettingFetchJson(method, body) {
  return new Promise(function (resolve) {
    try {
      if (typeof fetch !== "function") { resolve(null); return; }
      var ctrl = null;
      try { if (typeof AbortController === "function") ctrl = new AbortController(); } catch (e0) {}
      var opts = { method: method, credentials: "same-origin", headers: {} };
      if (body) {
        opts.headers["content-type"] = "application/json";
        // The host requires an explicit writer identity on every mutation.
        opts.headers[SE_SETTINGS_ACTOR_HEADER] = "user";
        opts.body = JSON.stringify(body);
      }
      if (ctrl) opts.signal = ctrl.signal;
      var settled = false;
      var done = function (v) {
        if (settled) return;
        settled = true;
        try { clearTimeout(timer); } catch (e1) {}
        resolve(v);
      };
      var timer = setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e2) {}
        done(null);
      }, SE_SETTINGS_HTTP_TIMEOUT_MS);
      fetch(SE_SETTINGS_ROUTE, opts).then(function (res) {
        var st = res && typeof res.status === "number" ? res.status : 0;
        var jsonP;
        try { jsonP = res.json(); } catch (e3) { done(null); return; }
        Promise.resolve(jsonP).then(function (data) { done({ status: st, data: data }); },
          function () { done({ status: st, data: null }); });
      }, function () { done(null); });
    } catch (e4) { resolve(null); }
  });
}

function seSettingObjEq(a, b) {
  /* Primitives must compare directly: Object.keys() on a boolean/number
   * yields an empty array, which would call `true` equal to `null`. */
  var ta = typeof a, tb = typeof b;
  if (ta !== "object" || tb !== "object") return JSON.stringify(a) === JSON.stringify(b);
  var ka = Object.keys(a || {}), kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  for (var i = 0; i < ka.length; i++) {
    if (JSON.stringify(a[ka[i]]) !== JSON.stringify(b[ka[i]])) return false;
  }
  return true;
}

/* Server values win; adopt them into the first-frame caches. Returns true
 * when any cache changed (callers may need a re-render). */
function seSettingServerAdopt(settings) {
  var changed = false;
  for (var key in SE_SETTINGS_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(settings, SE_SETTINGS_KEYS[key])) continue;
    var serverValue = settings[SE_SETTINGS_KEYS[key]];
    var localValue = seSettingParseLocal(key);
    if (seSettingObjEq(serverValue, localValue) === false) {
      seSettingWriteLocal(key, serverValue);
      changed = true;
    }
  }
  return changed;
}

/* Upload local-only keys once (server never saw them); successful writes are
 * the migration itself, failures keep the cache and retry with the next push. */
function seSettingMigrateLocal(serverSettings) {
  for (var key in SE_SETTINGS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(serverSettings, SE_SETTINGS_KEYS[key])) continue;
    var localValue = seSettingParseLocal(key);
    if (localValue === null) continue;
    seSettingServerPush(key, localValue);
  }
}

var seSettingDegradedWarned = false;
function seSettingDegradedWarn(reason) {
  if (seSettingDegradedWarned) return;
  seSettingDegradedWarned = true;
  try { console.warn("[dsbot-sidebar-enhance] settings GET 降级本地缓存：" + reason); } catch (e) {}
}

function seSettingServerLoad() {
  return seSettingFetchJson("GET").then(function (r) {
    if (!r || r.status !== 200 || !r.data || r.data.ok !== true) {
      seSettingDegradedWarn(
        r ? "HTTP " + r.status : (r === null ? "网络失败/超时/无 fetch" : "响应体非法"));
      return false;
    }
    if (typeof r.data.rev === "number" && r.data.rev >= 0) seSettingRev = r.data.rev;
    var settings = (r.data.settings && typeof r.data.settings === "object") ? r.data.settings : {};
    if (seSettingServerAdopt(settings)) seSettingReReadAll();
    seSettingMigrateLocal(settings);
    return true;
  });
}

/* One PUT patch, one CAS replay after a 409, and one delayed network retry. */
function seSettingPutOnce(patch) {
  return seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r) {
    if (r && r.status === 200 && r.data && r.data.ok === true) {
      if (typeof r.data.rev === "number") seSettingRev = r.data.rev;
      return true;
    }
    if (r && r.status === 409) {
      return seSettingFetchJson("GET").then(function (g) {
        if (!g || g.status !== 200 || !g.data || g.data.ok !== true) return false;
        if (typeof g.data.rev === "number") seSettingRev = g.data.rev;
        return seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r2) {
          if (r2 && r2.status === 200 && r2.data && r2.data.ok === true) {
            if (typeof r2.data.rev === "number") seSettingRev = r2.data.rev;
            return true;
          }
          return false;
        });
      });
    }
    return false;
  }, function () { return null; }).then(function (ok) {
    if (ok !== null) return ok;
    return new Promise(function (resolve) {
      setTimeout(function () {
        seSettingFetchJson("PUT", { rev: seSettingRev, settings: patch }).then(function (r3) {
          if (r3 && r3.status === 200 && r3.data && r3.data.ok === true) {
            if (typeof r3.data.rev === "number") seSettingRev = r3.data.rev;
            resolve(true);
            return;
          }
          resolve(false);
        });
      }, SE_SETTINGS_RETRY_MS);
    });
  });
}

/* All mutation paths share this queue; failure never discards the local cache. */
function seSettingServerPush(serverKey, value) {
  if (!serverKey) return;
  var patch = {};
  patch[serverKey] = value;
  var run = function () { return seSettingPutOnce(patch); };
  var p = seSettingPushChain.then(run, run);
  seSettingPushChain = p.then(function () {}, function () {});
}

/* Public write bridge: called at the tail of every settings write accessor.
 * key = local localStorage key; value = already-clamped server-schema value. */
function seSettingPush(key, value) {
  var serverKey = SE_SETTINGS_KEYS[key];
  if (!serverKey) return;
  seSettingServerPush(serverKey, value);
}

function seSettingPushBatch(localMap) {
  if (!localMap || typeof localMap !== "object") return;
  var patch = {};
  var count = 0;
  for (var key in localMap) {
    if (!Object.prototype.hasOwnProperty.call(localMap, key)) continue;
    var serverKey = SE_SETTINGS_KEYS[key];
    if (!serverKey) continue;
    patch[serverKey] = localMap[key];
    count++;
  }
  if (!count) return;
  var run = function () { return seSettingPutOnce(patch); };
  var p = seSettingPushChain.then(run, run);
  seSettingPushChain = p.then(function () {}, function () {});
}

/* Every reader keeps an in-module raw-string cache; after the server adopts
 * new values those caches must drop so the next read sees the fresh data. */
function seSettingReReadAll() {
  try { seFfCachedRoomsRaw = null; } catch (e0) {}
  try { seFocusCachedIdsRaw = null; } catch (e1) {}
  try { seLensCachedRaw = null; } catch (e1b) {}
  try { seFfApplyHeight(seFfEl); } catch (e2) {}
  try { seFfLayout(); } catch (e2b) {}
  try { if (typeof syncFocusFloat === "function") syncFocusFloat(); } catch (e3) {}
  try { if (typeof syncWorkspaceLens === "function") syncWorkspaceLens(); } catch (e3b) {}
  try { if (typeof seLensNotifyChange === "function") seLensNotifyChange(); } catch (e3c) {}
  try { if (typeof syncCollapseCurtain === "function") syncCollapseCurtain(); } catch (e3d) {}
  try { if (typeof seCurtainNotifyChange === "function") seCurtainNotifyChange(); } catch (e3e) {}
  try { if (typeof seFocusNotifyChange === "function") seFocusNotifyChange(); } catch (e4) {}
  try { if (typeof seMenuKickPass === "function") seMenuKickPass(); } catch (e5) {}
  try { if (typeof rankSchedule === "function") rankSchedule(); } catch (e6) {}
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(SE_FOCUS_FLOAT_EVENT, { detail: { synced: true } }));
    }
  } catch (e7) {}
}

/* Load after module evaluation, letting the loader finish registration first. */
try {
  if (typeof setTimeout === "function") setTimeout(function () { seSettingServerLoad(); }, 0);
} catch (e7) {}
