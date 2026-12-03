// @segment: text-form
/* Fill the host's folded section pill with its section name. The host keeps
 * the section id and title on .bt-rail-sec-div and supplies ink through the
 * pill's inline background. Plugin-owned CSS preserves that color across host
 * node rebuilds. The host's click-to-fold behavior is left untouched. */

/* Resolve the conversation count from the matching host folder's title. The
 * folder aria-label is the section name; no separate roster state is kept. */
function seGroupCount(name) {
  if (!name) return null;
  var folders = document.querySelectorAll(".bt-rail-folder[aria-label]");
  for (var i = 0; i < folders.length; i++) {
    if (folders[i].getAttribute("aria-label") !== name) continue;
    var m = /\(([0-9]+)\)\s*$/.exec(folders[i].getAttribute("title") || "");
    if (m) return m[1];
  }
  return null;
}
