// @segment: ws-merge
/* Coalesce bursts of commands/change into leading and trailing deliveries.
 * The host otherwise invalidates and refetches the command directory for every
 * WebSocket frame, delaying unrelated section persistence and DOM updates.
 * The first frame is delivered immediately, the latest frame is delivered at
 * the end of each 300ms window, and every other event passes through unchanged.
 *
 * Patch WebSocket listener registration rather than its constructor so sockets
 * created before apply() are covered when they add listeners later. Wrapper
 * state is reference counted across HMR generations; disposal restores the
 * prototype and turns active wrappers into pass-through functions. */
var SE_WS_CO_EVENT = "commands/change";
var SE_WS_CO_WINDOW_MS = 300;
/* Ignore malformed, non-string, and oversized frames. The event can be at the
 * top level or under value for the host's stream envelope. */
function seWsCoIsCmdChange(ev) {
  try {
    var d = ev && ev.data;
    if (typeof d !== "string" || d.length > 8192) return false;
    if (d.indexOf(SE_WS_CO_EVENT) < 0) return false;
    var msg = JSON.parse(d);
    if (!msg) return false;
    if (msg.event === SE_WS_CO_EVENT) return true;
    var v = msg.value;
    return !!(v && v.event === SE_WS_CO_EVENT);
  } catch (e) { return false; }
}
/* Create one listener's leading/trailing coalescer. Disposal is pass-through. */
function seWsCoMake(orig) {
  var st = { timer: null, last: null, dead: false };
  var arm;
  var flush = function (self) {
    st.timer = null;
    if (st.dead) return;
    var pend = st.last;
    st.last = null;
    if (pend) {
      try { orig.call(self, pend); } catch (e0) {}
      arm(self);
    }
  };
  arm = function (self) {
    if (st.dead) return;
    st.timer = setTimeout(function () { flush(self); }, SE_WS_CO_WINDOW_MS);
  };
  var fn = function (ev) {
    if (st.dead) { try { return orig.call(this, ev); } catch (e1) {} return; }
    if (!seWsCoIsCmdChange(ev)) { try { return orig.call(this, ev); } catch (e2) {} return; }
    if (st.timer === null) {
      try { orig.call(this, ev); } catch (e3) {}
      arm(this);
      return;
    }
    st.last = ev;  // Keep only the latest frame inside the window.
  };
  return {
    fn: fn,
    dispose: function () {
      st.dead = true;
      st.last = null;
      if (st.timer !== null) { try { clearTimeout(st.timer); } catch (e4) {} st.timer = null; }
    }
  };
}
function seWsCoInstall() {
  try {
    var s = window.__wsCoGen;
    if (s && s.installed) { s.count = (s.count || 1) + 1; s.gen = (s.gen || 1) + 1; return; }
    var W = window.WebSocket;
    if (typeof W !== "function" || !W.prototype || typeof W.prototype.addEventListener !== "function") return;
    var origAdd = W.prototype.addEventListener;
    var origRemove = W.prototype.removeEventListener;
    var desc = null;
    try { desc = Object.getOwnPropertyDescriptor(W.prototype, "onmessage"); } catch (e0) {}
    var state = {
      gen: 1, count: 1, installed: true,
      origAdd: origAdd, origRemove: origRemove, onmsgDesc: desc,
      sockets: new WeakMap(), disposers: []
    };
    // A listener shared by two sockets has an independent window per socket.
    var pairsOf = function (sock) {
      var per = state.sockets.get(sock);
      if (!per) { per = new Map(); state.sockets.set(sock, per); }
      return per;
    };
    var wrapFor = function (sock, listener, cap) {
      var per = pairsOf(sock);
      var k = listener;
      var sub = per.get(k);
      if (!sub) { sub = new Map(); per.set(k, sub); }
      var w = sub.get(cap);
      if (!w) {
        w = seWsCoMake(listener);
        sub.set(cap, w);
        state.disposers.push(w.dispose);
      }
      return w;
    };
    W.prototype.addEventListener = function (type, listener, opts) {
      try {
        if (String(type) !== "message" || typeof listener !== "function") {
          return origAdd.call(this, type, listener, opts);
        }
        var cap = !!(opts === true || (opts && opts.capture));
        var w = wrapFor(this, listener, cap);
        return origAdd.call(this, type, w.fn, opts);
      } catch (e) {
        try { return origAdd.call(this, type, listener, opts); } catch (e2) {}
      }
    };
    W.prototype.removeEventListener = function (type, listener, opts) {
      try {
        if (String(type) !== "message" || typeof listener !== "function") {
          return origRemove.call(this, type, listener, opts);
        }
        var cap = !!(opts === true || (opts && opts.capture));
        var per = state.sockets.get(this);
        var sub = per && per.get(listener);
        var w = sub && sub.get(cap);
        return origRemove.call(this, type, w ? w.fn : listener, opts);
      } catch (e) {
        try { return origRemove.call(this, type, listener, opts); } catch (e2) {}
      }
    };
    // Preserve assignment semantics when onmessage has a native accessor.
    if (desc && typeof desc.set === "function") {
      try {
        Object.defineProperty(W.prototype, "onmessage", {
          configurable: true,
          enumerable: !!desc.enumerable,
          get: function () {
            var rec = this.__seWsCoOnMsg;
            if (rec) return rec.orig;
            try { return desc.get ? desc.get.call(this) : null; } catch (e) { return null; }
          },
          set: function (fn) {
            var rec = this.__seWsCoOnMsg;
            if (rec) { try { rec.dispose(); } catch (e0) {} this.__seWsCoOnMsg = null; }
            if (typeof fn !== "function") {
              try { desc.set.call(this, fn); } catch (e1) {}
              return;
            }
            var w = seWsCoMake(fn);
            this.__seWsCoOnMsg = { orig: fn, dispose: w.dispose };
            try { desc.set.call(this, w.fn); } catch (e2) {}
          }
        });
      } catch (e3) {}
    }
    window.__wsCoGen = state;
  } catch (e) {}
}
function seWsCoUninstall() {
  try {
    var s = window.__wsCoGen;
    if (!s || !s.installed) return;
    s.count = (s.count || 1) - 1;
    if (s.count > 0) return;
    s.installed = false;
    for (var i = 0; i < s.disposers.length; i++) { try { s.disposers[i](); } catch (e0) {} }
    var W = window.WebSocket;
    if (W && W.prototype) {
      try { W.prototype.addEventListener = s.origAdd; } catch (e1) {}
      try { W.prototype.removeEventListener = s.origRemove; } catch (e2) {}
      if (s.onmsgDesc) { try { Object.defineProperty(W.prototype, "onmessage", s.onmsgDesc); } catch (e3) {} }
    }
    window.__wsCoGen = null;
  } catch (e) {}
}
