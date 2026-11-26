// @segment: pill-layer
/* ===================== PILL LAYER ===================== */

/**
 * The overlay lives INSIDE `.bt-leftcol` but OUTSIDE `.bt-side`/`.bt-list`, so
 * the rail's `overflow:auto` cannot clip it. Pills are positioned in the
 * overlay's coordinate space from each row's rect, and repositioned whenever
 * the list scrolls, the window resizes, the roster changes or the rail toggles.
 *
 * Why not `position:fixed`: it escapes the clip but does not follow the list's
 * scroll (measured drift up to 323px). Why not an absolute pill inside
 * `.bt-list`: `.bt-side.bt-rail > .bt-list` computes `overflow-x:auto`, so a
 * pill wider than the 87px content edge is clipped and adds a horizontal
 * scrollbar (scrollWidth 87 -> 123 with pills on).
 */
const OVERLAY_ATTR = "data-title-pill-overlay";

/* Fill the host's decorative section pill with text without changing its click
 * behavior or folding contract. */
const SE_PILL_ATTR = "data-se-pill";

/** Build compact inline SVG digits. One entry point exposes font-independent
 * glyphs that inherit currentColor; no DOM or application state is touched. */
var seDigitsSvg = (function () {
  var OUTER = 6.8, INNER = 2.7, SHIFT = 0, GAP = 1.6, SOLID_SW = 4.8,
      VIEWBOX_H = 18.5, DIGIT_H_DEFAULT = 18, MIN_HOLLOW_PX = 14;
  var INK = {"0":{"l":-0.8,"t":-1,"w":13.6,"h":18},"1":{"l":0.3,"t":-0.8,"w":11.2,"h":17.6},"2":{"l":-0.6,"t":-1,"w":13.6,"h":18},"3":{"l":-0.5,"t":-1,"w":13.6,"h":18.2},"4":{"l":-0.9,"t":-1,"w":14.1,"h":18.3},"5":{"l":-0.6,"t":-0.8,"w":13.7,"h":18},"6":{"l":-0.8,"t":-1,"w":13.8,"h":18.2},"7":{"l":-0.7,"t":-0.8,"w":13.8,"h":17.8},"8":{"l":-1,"t":-1.1,"w":14,"h":18.5},"9":{"l":-1,"t":-1,"w":13.8,"h":18.2}};
  var VDY = {"0":1.25,"1":1.25,"2":1.25,"3":1.15,"4":1.1,"5":1.05,"6":1.15,"7":1.15,"8":1.1,"9":1.15};
  var G_ = {"0":"M 6,2.4 C 8.9,2.4 9.4,5 9.4,8.1 C 9.4,11.2 8.9,13.6 6,13.6 C 3.1,13.6 2.6,11.2 2.6,8.1 C 2.6,5 3.1,2.4 6,2.4 Z","1":"M 5.9,2.6 L 5.9,13.4 M 3.7,13.4 L 8.1,13.4 M 5.9,2.6 L 4.6,3.6","2":"M 2.8,6 C 2.8,3.6 4.3,2.4 6.1,2.4 C 8.4,2.4 9.6,3.9 9.6,5.9 C 9.6,8 8,9.3 6.3,10.6 L 2.8,13.6 L 9.6,13.6","3":"M 3,5 C 3,3.5 4.4,2.4 6.1,2.4 C 8.2,2.4 9.4,3.4 9.4,5 C 9.4,6.6 8.2,7.6 6.2,7.7 M 6.2,7.7 C 8.6,7.7 9.7,8.9 9.7,10.9 C 9.7,12.9 8.2,13.8 6.1,13.8 C 4.2,13.8 3,13 2.9,11.4","4":"M 7.8,13.9 L 7.8,2.4 L 2.5,10.2 L 9.8,10.2","5":"M 9.2,2.6 L 4,2.6 L 3.6,7.5 C 4.6,6.9 5.6,6.7 6.6,6.7 C 8.6,6.7 9.7,8 9.7,10.1 C 9.7,12.4 8.3,13.8 6.1,13.8 C 4.4,13.8 3.3,13.2 2.8,12.1","6":"M 8.9,3.6 C 8,2.8 7,2.4 5.9,2.4 C 3.6,2.4 2.6,5 2.6,8.2 M 2.6,8.2 C 2.6,12 3.9,13.8 6.1,13.8 C 8.2,13.8 9.6,12.5 9.6,10.4 C 9.6,8.5 8.3,7.3 6.4,7.3 C 4.9,7.3 3.4,7.9 2.6,8.2","7":"M 2.7,2.6 L 9.7,2.6 L 5.9,13.6","8":"M 6,7.6 C 4.0,7.6 2.9,6.5 2.9,4.9 C 2.9,3.2 4.2,2.3 6,2.3 C 7.8,2.3 9.1,3.2 9.1,4.9 C 9.1,6.5 8.0,7.6 6,7.6 C 3.6,7.6 2.4,8.9 2.4,10.8 C 2.4,12.8 3.9,14.0 6,14.0 C 8.1,14.0 9.6,12.8 9.6,10.8 C 9.6,8.9 8.4,7.6 6,7.6","9":"M 3.1,12.6 C 4,13.4 5,13.8 6.1,13.8 C 8.4,13.8 9.4,11.2 9.4,8 M 9.4,8 C 9.4,4.2 8.1,2.4 5.9,2.4 C 3.8,2.4 2.4,3.7 2.4,5.8 C 2.4,7.7 3.7,8.9 5.6,8.9 C 7.1,8.9 8.6,8.3 9.4,8"};
  var seq = 0;
  return function (text, opts) {
    opts = opts || {};
    var chars = String(text == null ? '' : text).split('');
    var height = opts.height == null ? DIGIT_H_DEFAULT : opts.height;
    var solid = opts.solid == null ? (height < MIN_HOLLOW_PX) : opts.solid;
    var uid = 'se-num-' + (++seq);
    var items = [], cur = 0;
    for (var ci = 0; ci < chars.length; ci++) {
      var c0 = chars[ci], c = INK[c0] ? c0 : '0';
      items.push({ c: c, dx: +(cur - INK[c].l).toFixed(3), dy: VDY[c] });
      cur += INK[c].w + GAP;
    }
    var total = +(cur - GAP).toFixed(3);
    var pxW = +(total * height / VIEWBOX_H).toFixed(2);
    var out = items.map(function (it, i) {
      var k = it.c;
      var frame = '<rect x="' + INK[k].l + '" y="' + INK[k].t + '" width="' + INK[k].w + '" height="' + INK[k].h + '" fill="none" stroke="none"/>';
      var open = '<g data-dig="' + k + '" transform="translate(' + it.dx + ',' + it.dy + ')">';
      if (solid) {
        return open + frame + '<path d="' + G_[k] + '" fill="none" stroke="currentColor" stroke-width="' + SOLID_SW + '" stroke-linecap="round" stroke-linejoin="round"/></g>';
      }
      var id = uid + '-' + i;
      return '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="' + total + '" height="' + VIEWBOX_H + '">'
        + '<rect x="0" y="0" width="' + total + '" height="' + VIEWBOX_H + '" fill="#fff"/>'
        + '<path d="' + G_[k] + '" fill="none" stroke="#000" stroke-width="' + INNER + '" stroke-linecap="round" stroke-linejoin="round"/>'
        + '</mask></defs>'
        + open + frame
        + '<g mask="url(#' + id + ')"><path d="' + G_[k] + '" fill="none" stroke="currentColor" stroke-width="' + OUTER + '" stroke-linecap="round" stroke-linejoin="round"/></g></g>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + VIEWBOX_H + '" width="' + pxW + '" height="' + height + '"'
      + (opts.cls ? ' class="' + opts.cls + '"' : '')
      + ' role="img" aria-label="' + (opts.label == null ? chars.length + ' 个会话' : opts.label) + '"'
      + ' style="display:block;flex:none;pointer-events:none">' + out + '</svg>';
  };
})();

