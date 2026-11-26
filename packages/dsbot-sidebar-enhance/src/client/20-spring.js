// @segment: spring
/* Animate section-pill translation and width with the Web Animations API.
 * The host destroys and recreates pills when folding, so CSS transitions have
 * no previous value to interpolate. Capture records the intended fold while
 * allowing the host click to proceed; reconciliation animates a live node or
 * adopts an optimistic animation when the host reaches the intended state.
 * Guards are consumed once per section, and every animation settles to no
 * remaining getAnimations() entries. */
var SE_SPRING_MS = 320;
var SE_SPRING_EASE = "cubic-bezier(0.34,1.56,0.64,1)";
var SE_SPRING_PX = 18;
/* Host persistence and roster refresh can delay the DOM fold. Retain intent
 * long enough to reconcile it, with a bounded TTL for failed interactions. */
var SE_SPRING_PENDING_TTL_MS = 6000;
/* Width and translation share one animation. Expanded pills intentionally
 * overhang the rail; their rounded ends are clipped while the label remains
 * inside the visible strip. */
var SE_PILL_W_WIDE = "120px";
var SE_PILL_W_NARROW = "82px";
/* Preserve a badge during its fade even when the host rebuilds the pill. */
var SE_BADGE_FADE_ATTR = "data-se-badge-fading";
/* Optimistic state is reconciled against the host's DOM after its refresh.
 * fill:"both" holds the final frame until structural inline styles take over,
 * preventing a flash back to the old geometry. The record contains the target
 * fold, animation, original node, and previous badge count. */
/* Keep the badge at a fixed left anchor rather than the moving right edge. */
var SE_BADGE_LEFT_PX = 73;
/* Folded labels use fixed inset values so text clears the rail edge and badge. */
var SE_FOLD_PAD_L = "16px";
var SE_FOLD_PAD_R = "12px";
var SE_MENU_LP_MS = 650;
var SE_MENU_LP_MOVE_PX = 10;
/* Bound the release guard only as a fallback for lost events. A long press may
 * outlive a short fixed timeout; release normally occurs after its click is
 * consumed or the next genuine pointerdown. */
var SE_MENU_RELEASE_WINDOW_MS = 10000;
var SE_BYPASS = "__seSpringBypass__";
/* Find the section id on either the expanded head or its collapsed wrapper.
 * The title is only a final fallback; the menu path requires a real id. */
function seSpringKey(pill) {
  var div = pill && pill.closest ? pill.closest(".bt-rail-sec-div") : null;
  if (!div) div = pill;
  if (!div) return null;
  var wrap = div.closest ? div.closest(".bt-rail-sec[data-sec-id]") : null;
  return div.getAttribute("data-sec-id")
    || (wrap && wrap.getAttribute("data-sec-id"))
    || div.getAttribute("title")
    || null;
}
/* Mirror WAAPI lifecycle as animation events for playback instrumentation. */
function seSpringAnimEvent(el, type, name) {
  if (!el || !el.dispatchEvent) return;
  var ev;
  try {
    ev = new AnimationEvent(type, { animationName: name, bubbles: true, composed: true });
  } catch (e) {
    try {
      ev = document.createEvent("AnimationEvent");
      if (ev.initAnimationEvent) ev.initAnimationEvent(type, true, false, name, 0, "");
    } catch (e2) { return; }
  }
  if (ev) el.dispatchEvent(ev);
}
function seSpringFoldOf(pill) {
  return (pill.closest && pill.closest(".bt-rail-sec[data-sec-id]")) ? "close" : "open";
}
/* Resolve the live node at settle time: another capture handler may already
 * have folded the section and caused a rebuild. */
function seResolveLive(pill, key) {
  if (!key) return pill;
  var fresh = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
           || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
  return fresh || pill;
}
/* Run a one-shot translation on the current pill, then report its actual fold.
 * Static terminal styles are written before cancelling the animation, avoiding
 * an end-frame rebound. Actual DOM structure, not intended geometry, is the
 * authority at settle time.
 *
 * Badges fade in the same window. Expanding temporarily creates a badge for
 * the previous count; collapsing reuses or creates the persistent count badge.
 * A monotonic ease-out curve avoids opacity overshoot and clipping. */
function seBadgeFade(pill, fold, prevCount) {
  if (!pill) return;
  var div = pill.closest ? pill.closest(".bt-rail-sec-div") : null;
  var name = div ? (div.getAttribute("title") || "") : "";
  var badge = pill.querySelector(":scope > .se-pill-count");
  /* Cancel stale badge animations before reusing a node after rapid toggles. */
  if (badge && typeof badge.getAnimations === "function") {
    var stale = badge.getAnimations();
    for (var i = 0; i < stale.length; i++) { try { stale[i].cancel(); } catch (e) {} }
    badge.style.opacity = "";
  }
  /* A cancelled animation may remove its badge; do not animate detached nodes. */
  if (badge && badge.parentNode !== pill) badge = null;
  // Use the spring duration but a monotonic opacity easing curve.
  var fadeEase = "ease-out";
  if (fold === "open") {
    if (!badge) {
      if (prevCount == null || prevCount === "") return;
      badge = document.createElement("span");
      setClassOnce(badge, "se-pill-count");
      badge.textContent = prevCount;
      if (name) setAttrOnce(badge, "aria-label", name + "，" + prevCount + " 个会话");
      pill.appendChild(badge);
    }
    badge.setAttribute(SE_BADGE_FADE_ATTR, "");
    var out;
    var drop = function () {
      try { out.cancel(); } catch (e) {}
      // Remove only a badge still marked as fading; a reverse toggle may own it now.
      if (badge.hasAttribute(SE_BADGE_FADE_ATTR) && badge.parentNode) {
        badge.parentNode.removeChild(badge);
      }
    };
    try {
      out = badge.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: SE_SPRING_MS, easing: fadeEase, fill: "both" });
    } catch (e) { drop(); return; }
    out.finished.then(drop, drop);
    return;
  }
  /* Folded badges use the same count source as syncSectionPills. */
  var count = seGroupCount(name);
  if (count == null) return;
  if (!badge) {
    badge = document.createElement("span");
    setClassOnce(badge, "se-pill-count");
    pill.appendChild(badge);
  }
  if (badge.textContent !== count) badge.textContent = count;
  if (name) setAttrOnce(badge, "aria-label", name + "，" + count + " 个会话");
  /* A fading badge becomes a regular folded badge once the fold is confirmed. */
  if (badge.hasAttribute && badge.hasAttribute(SE_BADGE_FADE_ATTR)) badge.removeAttribute(SE_BADGE_FADE_ATTR);
  /* fill:"both" applies the first keyframe before the animation starts. The
   * inline zero also covers an animation cancelled immediately after creation. */
  badge.style.opacity = "0";
  var inn;
  try {
    inn = badge.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: SE_SPRING_MS, easing: fadeEase, fill: "both" });
  } catch (e) { badge.style.opacity = "1"; return; }
  inn.finished.then(function () {
    try { badge.style.opacity = "1"; inn.cancel(); } catch (e) {}
  }, function () {
    /* Interrupted fade-ins still belong to a folded section; restore opacity. */
    try { badge.style.opacity = "1"; } catch (e) {}
  });
}
function seRunSpring(pill, fold, onDone, prevCount) {
  if (!pill || typeof pill.animate !== "function") { onDone(); return; }
  var toX = fold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
  var name = fold === "close" ? "seSpringClose" : "seSpringOpen";
  var fromX = fold === "close" ? "0px" : (-SE_SPRING_PX) + "px";
  // Animate width and translation together, between the folded geometries.
  var toW = fold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
  var fromW = fold === "close" ? SE_PILL_W_WIDE : SE_PILL_W_NARROW;
  /* fill:"both" is required for asynchronous host rebuilds: before the new
   * animation receives its startTime, the old geometry must already apply.
   * Otherwise a freshly mounted pill renders one frame at its terminal CSS
   * state and then jumps backward to begin the spring. */
  var opts = { duration: SE_SPRING_MS, easing: SE_SPRING_EASE, fill: "both" };
  /* Capture the key before animate(): a rebuilt node can no longer supply it. */
  var key0 = seSpringKey(pill);
  var done = false, anim;
  var finish = function () {
    if (done) return; done = true;
    var live = seResolveLive(pill, key0);
    // Read the fold from the live host structure, matching syncSectionPills.
    var realFold = seSpringFoldOf(live);
    var realX = realFold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
    var realW = realFold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    live.style.transform = "translateX(" + realX + ")";
    live.style.width = realW;
    var label = live.querySelector ? live.querySelector(".se-pill-label") : null;
    if (label) {
      if (realFold === "open") {
        var div = live.closest ? live.closest(".bt-rail-sec-div") : null;
        var railW = div ? div.clientWidth : 87;
        var pillW = parseFloat(realW) || 120;
        var overhang = Math.max(0, (pillW - railW) / 2);
        var pad = overhang > 0 ? overhang + "px" : "";
        if (label.style.paddingLeft !== pad) {
          label.style.paddingLeft = pad;
          label.style.paddingRight = pad;
        }
      } else {
        // Reuse the same folded-label insets as the synchronization pass.
        if (label.style.paddingLeft !== SE_FOLD_PAD_L) {
          label.style.paddingLeft = SE_FOLD_PAD_L;
          label.style.paddingRight = SE_FOLD_PAD_R;
        }
      }
    }
    try { anim.cancel(); } catch (e) {}
    var mem = window.__SE_SPRING_ACTIVE__;
    if (mem) {
      if (key0) delete mem[key0];
      else delete mem["__anon__"];
    }
    seSpringAnimEvent(pill, "animationend", name);
    onDone(realFold);
  };
  try {
    anim = pill.animate(
      [{ transform: "translateX(" + fromX + ")", width: fromW },
       { transform: "translateX(" + toX + ")", width: toW }],
      opts
    );
  } catch (e) { finish(); return; }
  // Badge opacity runs concurrently with the translation and width animation.
  seBadgeFade(pill, fold, prevCount);
  seSpringAnimEvent(pill, "animationstart", name);
  anim.finished.then(finish, finish);
}

/* Start the optimistic animation on the clicked node before the host rebuilds.
 * A newer click cancels the prior animation for the same section. */
var seSpringOpt = Object.create(null);
function seSpringOptimistic(pill, fold, key0, prevCount) {
  if (!pill || typeof pill.animate !== "function" || !key0) return false;
  try {
    var old = seSpringOpt[key0];
    if (old) { try { old.anim.cancel(); } catch (e0) {} delete seSpringOpt[key0]; }
    var toX = fold === "close" ? (-SE_SPRING_PX) + "px" : "0px";
    var fromX = fold === "close" ? "0px" : (-SE_SPRING_PX) + "px";
    var toW = fold === "close" ? SE_PILL_W_NARROW : SE_PILL_W_WIDE;
    var fromW = fold === "close" ? SE_PILL_W_WIDE : SE_PILL_W_NARROW;
    var anim = pill.animate(
      [{ transform: "translateX(" + fromX + ")", width: fromW },
       { transform: "translateX(" + toX + ")", width: toW }],
      { duration: SE_SPRING_MS, easing: SE_SPRING_EASE, fill: "both" });
    seSpringOpt[key0] = { targetFold: fold, anim: anim, node: pill, prevCount: prevCount, done: false };
    seBadgeFade(pill, fold, prevCount);
    seSpringAnimEvent(pill, "animationstart", fold === "close" ? "seSpringClose" : "seSpringOpen");
    /* Keep the final frame until reconciliation; a removed node takes its
     * animation with it, and the drain will resolve the replacement. */
    var rec = seSpringOpt[key0];
    anim.finished.then(function () {
      if (seSpringOpt[key0] === rec) rec.done = true;
    }, function () {
      if (seSpringOpt[key0] === rec) rec.done = true;
    });
    return true;
  } catch (e) { return false; }
}
/* Take and cancel an optimistic record before structural styles take over or
 * a fallback animation starts. */
function seSpringOptTake(key0) {
  var rec = key0 ? seSpringOpt[key0] : null;
  if (!rec) return null;
  delete seSpringOpt[key0];
  try { rec.anim.cancel(); } catch (e) {}
  return rec;
}
/* Replay a captured click on the current section node after host rebuilding.
 * The bypass marker lets this synthetic event pass the capture handler. */
function seSpringReplayClick(target, key) {
  var node = target;
  if (key) {
    var fresh = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (!fresh) fresh = document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (fresh) node = fresh;
    else {
      var heads = document.querySelectorAll("[data-sec-id]");
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].getAttribute("data-sec-id") === key) { node = heads[i]; break; }
      }
    }
  }
  if (!node || !node.dispatchEvent) return;
  var evt;
  try {
    evt = new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window });
  } catch (e) {
    evt = document.createEvent("MouseEvents");
    evt.initMouseEvent("click", true, true, window, 1, 0, 0, 0, 0, false, false, false, false, 0, null);
  }
  evt[SE_BYPASS] = true;
  node.dispatchEvent(evt);
}
/* Record intent without cancelling the host click. The observer or the rAF
 * fallback runs the entrance spring after the host mounts a replacement pill,
 * keeping the fold and its visual transition in the same frame. */
function seSpringClickCapture(e) {
  if (e && e[SE_BYPASS]) return;
  // Editing a section name is not a fold gesture.
  try {
    if (e && e.target && e.target.closest && e.target.closest("." + SE_EDIT_CLASS)) return;
  } catch (e0) {}
  /* Consume the click that follows a long-press menu before recording fold
   * intent; opening a menu must not also toggle its section. */
  if (seMenuSwallowClick(e)) return;
  var t = e && e.target;
  var pill = t && t.closest ? t.closest(".bt-rail-sec-pill") : null;
  if (!pill && t && t.closest) {
    var head = t.closest(".bt-rail-sec-div");
    if (head) pill = head.querySelector(".bt-rail-sec-pill");
  }
  if (!pill) return;
  var key = seSpringKey(pill);
  if (!key) return;
  var fromFold = seSpringFoldOf(pill);
  var targetFold = fromFold === "close" ? "open" : "close";
  /* Preserve the count before the host destroys the folded pill. */
  var prevBadge = pill.querySelector ? pill.querySelector(":scope > .se-pill-count") : null;
  var prevCount = prevBadge ? (prevBadge.textContent || null) : null;
  if (!window.__SE_SPRING_PENDING__) window.__SE_SPRING_PENDING__ = Object.create(null);
  window.__SE_SPRING_PENDING__[key] = {
    fromFold: fromFold, targetFold: targetFold, t: Date.now(), prevCount: prevCount
  };
  /* Start immediately; if WAAPI is unavailable, the drain supplies the fallback. */
  seSpringOptimistic(pill, targetFold, key, prevCount);
  // Leave the host's onClick toggle intact.
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(seSpringDrainPending);
}
/* Reconcile pending intent after the host mounts a replacement pill. The main
 * observer invokes this before each pass; the capture rAF is a fallback.
 * Per-section guards prevent duplicate entrance animations and expire cleanly. */
function seSpringDrainPending() {
  var pending = window.__SE_SPRING_PENDING__;
  if (!pending) return;
  for (var key in pending) {
    if (!Object.prototype.hasOwnProperty.call(pending, key)) continue;
    var p = pending[key];
    if (Date.now() - p.t > SE_SPRING_PENDING_TTL_MS) {
      delete pending[key];
      /* If the host never folds, discard the optimistic frame so the visible
       * state returns to the actual structure. */
      if (seSpringOpt[key]) seSpringOptTake(key);
      continue;
    }
    var live = document.querySelector('[data-sec-id="' + key + '"] .bt-rail-sec-pill')
            || document.querySelector('.bt-rail-sec[data-sec-id="' + key + '"] .bt-rail-sec-pill');
    if (!live) continue;
    var curFold = seSpringFoldOf(live);
    if (curFold !== p.targetFold) continue;  // Wait for the host toggle.
    delete pending[key];
    /* Adopt a matching optimistic animation instead of playing a second spring.
     * A mismatch is cancelled and reconciled through the normal entrance path. */
    var opt = key ? seSpringOpt[key] : null;
    if (opt) {
      var optMatches = (opt.targetFold === p.targetFold && opt.targetFold === curFold);
      seSpringOptTake(key);
      if (optMatches) {
        /* Restore the persistent count immediately on a rebuilt folded pill;
         * it should not fade in again after already being visible. */
        try {
          if (p.targetFold === "close" && live.querySelector && !live.querySelector(":scope > .se-pill-count")) {
            var ldiv = live.closest ? live.closest(".bt-rail-sec-div") : null;
            var lname = ldiv ? (ldiv.getAttribute("title") || "") : "";
            var lcnt = seGroupCount(lname);
            if (lcnt != null) {
              var lb = document.createElement("span");
              setClassOnce(lb, "se-pill-count");
              lb.textContent = lcnt;
              if (lname) setAttrOnce(lb, "aria-label", lname + "，" + lcnt + " 个会话");
              live.appendChild(lb);
            }
          }
        } catch (eB) {}
        continue;
      }
    }
    if (!window.__SE_SPRING_ACTIVE__) window.__SE_SPRING_ACTIVE__ = Object.create(null);
    var mem = window.__SE_SPRING_ACTIVE__;
    if (mem[key]) continue;  // Only one entrance spring per pending fold.
    mem[key] = true;  // seRunSpring clears this guard at settle time.
    seRunSpring(live, p.targetFold, function () {}, p.prevCount);
  }
}

