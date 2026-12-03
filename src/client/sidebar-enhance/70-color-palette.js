// @segment: color-palette
/* The host section.color field accepts only its named palette. Extended colors
 * therefore use the plugin's authenticated GET/PUT section-colors route, with
 * a versioned JSON document and compare-and-swap writes.
 *
 * localStorage is the first-frame cache and an offline fallback, not the
 * synchronization authority. Selecting an extended color updates the cache
 * immediately and then sends a set intent. Selecting a host color or None
 * clears the cache and sends a clear intent. A 409 refreshes rev and retries
 * the same intent once; a network failure keeps the local selection.
 *
 * At startup, server colors replace the cache. A local-only color that the
 * server has never known is migrated with a set intent. Persistent server-known
 * markers prevent a stale cache from resurrecting a color cleared elsewhere. */
var seColorHostInk = Object.create(null);
// Retain the last color across a transient host rebuild or missing pill.
var seColorRuleLast = Object.create(null);
/* A host color changing from one non-empty value to another is an explicit
 * selection, so clear the plugin color locally and remotely. Empty values are
 * ambiguous during initial render and node reconstruction and are not treated
 * as user actions. The first observation establishes only a baseline. */
function seColorReconcile(secId, hostInk) {
  if (!secId) return false;
  var ink = hostInk || "";
  var hasPrev = Object.prototype.hasOwnProperty.call(seColorHostInk, secId);
  var prev = hasPrev ? seColorHostInk[secId] : "";
  seColorHostInk[secId] = ink;
  if (!hasPrev) return false;
  if (!prev || !ink) return false;
  if (prev === ink) return false;
  if (!seColorRead()[secId]) return false;
  var just = seColorJustSet[secId] || 0;
  if (Date.now() - just < SE_COLOR_SET_GRACE_MS) return false;
  seColorClear(secId);
  seColorServerPush("clear", secId, "");
  return true;
}

/* Cache-first reads and single-intent serialized writes. Degraded operation
 * keeps local behavior intact and reports the missing synchronization once. */
var SE_COLOR_ROUTE = "/api/dsbot-sidebar-enhance/section-colors";
var SE_COLOR_HTTP_TIMEOUT_MS = 2500;
var SE_COLOR_RETRY_MS = 800;
var SE_COLOR_PUSHED_KEY = "dsh-sidebar-enhance:color-pushed";
// Latest successful server revision, used as the CAS base for the next PUT.
var seColorRev = 0;
function seColorPushedRead() {
  try {
    var raw = window.localStorage.getItem(SE_COLOR_PUSHED_KEY);
    var obj = raw ? JSON.parse(raw) : null;
    return (obj && typeof obj === "object") ? obj : {};
  } catch (e) { return {}; }
}
/* Mark every id observed on the server, including ids written by another
 * browser. This distinguishes local migration candidates from remote clears. */
var seColorPushedIds = seColorPushedRead();
function seColorPushedMark(secId) {
  if (!secId || seColorPushedIds[secId]) return;
  seColorPushedIds[secId] = 1;
  try { window.localStorage.setItem(SE_COLOR_PUSHED_KEY, JSON.stringify(seColorPushedIds)); } catch (e) {}
}
function seColorPushedMarkAll(colors) {
  var dirty = false;
  for (var id in colors) {
    if (!Object.prototype.hasOwnProperty.call(colors, id)) continue;
    if (seColorPushedIds[id]) continue;
    seColorPushedIds[id] = 1;
    dirty = true;
  }
  if (!dirty) return;
  try { window.localStorage.setItem(SE_COLOR_PUSHED_KEY, JSON.stringify(seColorPushedIds)); } catch (e) {}
}
// Serialize writes so concurrent PUTs cannot invalidate each other's revision.
var seColorPushChain = Promise.resolve();
function seColorMapEq(a, b) {
  var ka = Object.keys(a || {}), kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  for (var i = 0; i < ka.length; i++) {
    if (a[ka[i]] !== b[ka[i]]) return false;
  }
  return true;
}
/* Resolve every request as {status,data} or null; callers branch on status. */
function seColorFetchJson(method, body) {
  return new Promise(function (resolve) {
    try {
      if (typeof fetch !== "function") { resolve(null); return; }
      var ctrl = null;
      try { if (typeof AbortController === "function") ctrl = new AbortController(); } catch (e0) {}
      var opts = { method: method, credentials: "same-origin", headers: {} };
      if (body) {
        opts.headers["content-type"] = "application/json";
        // The host requires an explicit writer identity on every mutation.
        opts.headers["X-Dsbot-Sidebar-Enhance-Actor"] = "user";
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
      }, SE_COLOR_HTTP_TIMEOUT_MS);
      fetch(SE_COLOR_ROUTE, opts).then(function (res) {
        var st = res && typeof res.status === "number" ? res.status : 0;
        var jsonP;
        try {
          jsonP = res.json();
        } catch (e3) { done(null); return; }
        Promise.resolve(jsonP).then(function (data) { done({ status: st, data: data }); },
          function () { done({ status: st, data: null }); });
      }, function () { done(null); });
    } catch (e4) { resolve(null); }
  });
}
/* Server entries win; retain recent writes and never-seen local entries for
 * in-flight synchronization and migration. Other missing server-known entries
 * represent a remote clear and are removed. */
function seColorServerAdopt(colors) {
  var cur = seColorRead();
  var next = {};
  var now = Date.now();
  var k, k2;
  for (k in colors) {
    if (!Object.prototype.hasOwnProperty.call(colors, k)) continue;
    var v = colors[k];
    if (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v)) continue;
    next[k] = v.toLowerCase();
  }
  for (k2 in cur) {
    if (!Object.prototype.hasOwnProperty.call(cur, k2)) continue;
    if (next[k2]) continue;
    if (now - (seColorJustSet[k2] || 0) < SE_COLOR_SET_GRACE_MS) { next[k2] = cur[k2]; continue; }
    if (!seColorPushedIds[k2]) { next[k2] = cur[k2]; continue; }
  }
  if (seColorMapEq(cur, next)) return false;
  seColorWrite(next);
  return true;
}
/* Upload only never-seen local entries; successful writes mark them as known. */
function seColorMigrateLocal(serverColors) {
  var cur = seColorRead();
  for (var id in cur) {
    if (!Object.prototype.hasOwnProperty.call(cur, id)) continue;
    if (serverColors[id]) continue;
    if (seColorPushedIds[id]) continue;
    seColorServerPush("set", id, cur[id]);
  }
}
var seColorDegradedWarned = false;
function seColorDegradedWarn(reason) {
  if (seColorDegradedWarned) return;
  seColorDegradedWarned = true;
  try { console.warn("[dsbot-sidebar-enhance] section-colors GET 降级本地缓存：" + reason); } catch (e) {}
}
function seColorServerLoad() {
  return seColorFetchJson("GET").then(function (r) {
    if (!r || r.status !== 200 || !r.data || r.data.ok !== true) {
      seColorDegradedWarn(
        r ? "HTTP " + r.status : (r === null ? "网络失败/超时/无 fetch" : "响应体非法"));
      return false;
    }
    if (typeof r.data.rev === "number" && r.data.rev >= 0) seColorRev = r.data.rev;
    var colors = (r.data.colors && typeof r.data.colors === "object") ? r.data.colors : {};
    seColorPushedMarkAll(colors);
    if (seColorServerAdopt(colors)) seMenuKickPass();
    seColorMigrateLocal(colors);
    return true;
  });
}
/* One PUT, one CAS replay after a 409, and one delayed network retry. */
function seColorPut(op, secId, hex, rev) {
  var body = { op: op, id: secId, rev: rev };
  if (op === "set") body.hex = seColorNorm(hex);
  return seColorFetchJson("PUT", body);
}
function seColorPushOnce(op, secId, hex) {
  return seColorPut(op, secId, hex, seColorRev).then(function (r) {
    if (r && r.status === 200 && r.data && r.data.ok === true) {
      if (typeof r.data.rev === "number") seColorRev = r.data.rev;
      seColorPushedMark(secId);
      return true;
    }
    if (r && r.status === 409) {
      return seColorFetchJson("GET").then(function (g) {
        if (!g || g.status !== 200 || !g.data || g.data.ok !== true) return false;
        if (typeof g.data.rev === "number") seColorRev = g.data.rev;
        return seColorPut(op, secId, hex, seColorRev).then(function (r2) {
          if (r2 && r2.status === 200 && r2.data && r2.data.ok === true) {
            if (typeof r2.data.rev === "number") seColorRev = r2.data.rev;
            seColorPushedMark(secId);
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
        seColorPut(op, secId, hex, seColorRev).then(function (r3) {
          if (r3 && r3.status === 200 && r3.data && r3.data.ok === true) {
            if (typeof r3.data.rev === "number") seColorRev = r3.data.rev;
            seColorPushedMark(secId);
            resolve(true);
            return;
          }
          resolve(false);
        });
      }, SE_COLOR_RETRY_MS);
    });
  });
}
/* All mutation paths share this queue; failure never discards the local cache. */
function seColorServerPush(op, secId, hex) {
  if (!secId) return;
  var run = function () { return seColorPushOnce(op, secId, hex); };
  var p = seColorPushChain.then(run, run);
  seColorPushChain = p.then(function () {}, function () {});
}
/* Load after module evaluation, letting the loader finish registration first. */
try {
  if (typeof setTimeout === "function") setTimeout(function () { seColorServerLoad(); }, 0);
} catch (e6) {}

/* Prepopulate persisted color rules before the first observer pass. The store
 * is independent of host mount order, so a partially initialized DOM cannot
 * erase these rules. Skip injection entirely when no colors are cached. */
function seWarmColorRules() {
  try {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    var css = seColorRuleCss();
    if (!css) return;
    var attach = function () {
      try {
        // document.head may not exist yet during early module evaluation.
        var root = document.head || document.documentElement;
        if (!root) return false;
        var tag = document.querySelector('style[data-se-color-rules="' + STYLE_MARK + '"]');
        if (!tag) {
          tag = document.createElement("style");
          tag.id = "se-section-color-rules";
          tag.setAttribute("data-se-color-rules", STYLE_MARK);
          root.appendChild(tag);
        }
        tag.__seColorRulesOwner = FIBRE;
        if (tag.textContent !== css) tag.textContent = css;
        return true;
      } catch (e) { return false; }
    };
    if (attach()) return;
    if (typeof MutationObserver === "function") {
      var obs = new MutationObserver(function () {
        if (attach()) {
          try { obs.disconnect(); } catch (e) {}
        }
      });
      obs.observe(document, { childList: true, subtree: true });
    }
  } catch (e) {}
}
seWarmColorRules();
