// @segment: flip-clamp
/* Clamp the host's FLIP spring on large sectional reflows. */
var SE_FLIP_THRESHOLD = 96; // px: above this is a fold/expand reflow, not row churn
var SE_FLIP_CLAMP = 6;      // px: imperceptible slide; <8px acceptance, leaves spring overshoot room
var seFlipHooked = false;
var seOrigAnimate = null;

/* The host's useFlip() (ds-bot client.js:14616-14638) animates
 * .bt-row/.bt-rail-sec/.bt-rail-sec-div from translateY(before-top) to none;
 * folding a group yields -475/896/956px first frames that read as an up-down
 * jump. Normal row churn is 4/64px and must stay byte-identical. Clamp only
 * large |dy| to a small slide, keep the host's duration/easing so the movement
 * stays a transition (never a hard cut). Hooks Element.prototype.animate only
 * for the lifetime of the last fibre. */
function seClampFlip(frames, opts) {
  var el = this;
  if (el && typeof el.matches === "function" &&
      el.matches(".bt-row,.bt-rail-sec,.bt-rail-sec-div") &&
      Array.isArray(frames) && frames.length) {
    var k0 = frames[0];
    if (k0 && typeof k0.transform === "string") {
      var m = k0.transform.match(/translateY\(\s*(-?[0-9.]+)px\s*\)/);
      if (m) {
        var dy = parseFloat(m[1]);
        if (isFinite(dy) && Math.abs(dy) > SE_FLIP_THRESHOLD) {
          var to = (dy < 0 ? -1 : 1) * SE_FLIP_CLAMP + "px";
          var c0 = {};
          for (var p in k0) {
            if (Object.prototype.hasOwnProperty.call(k0, p)) c0[p] = k0[p];
          }
          c0.transform = k0.transform.replace(/translateY\(\s*-?[0-9.]+px\s*\)/, "translateY(" + to + ")");
          frames = [c0].concat(frames.slice(1));
        }
      }
    }
  }
  return seOrigAnimate.call(el, frames, opts);
}

function seInstallFlipHook() {
  if (seFlipHooked) return;
  var proto = typeof Element !== "undefined" && Element.prototype;
  if (!proto || typeof proto.animate !== "function") return;
  seOrigAnimate = proto.animate;
  proto.animate = seClampFlip;
  seFlipHooked = true;
}

function seRemoveFlipHook() {
  if (!seFlipHooked) return;
  var proto = typeof Element !== "undefined" && Element.prototype;
  if (proto && seOrigAnimate) proto.animate = seOrigAnimate;
  seFlipHooked = false;
  seOrigAnimate = null;
}
