// @segment: color-store
var SE_SECTION_COLORS_KEY = "dsh-sidebar-enhance:section-colors";
/* Extend the host palette with visually distinct colors. The two palette rows
 * alternate lightness so adjacent choices remain distinguishable. */
var SE_EXTRA_COLORS = ["#F0E442", "#CC79A7", "#92400E", "#56B4E9", "#E69F00", "#65A30D"];
/* A short local grace period protects a just-selected color from stale GET
 * responses and asynchronous host reconciliation. These timestamps never
 * enter the server protocol. */
var seColorJustSet = Object.create(null);
var SE_COLOR_SET_GRACE_MS = 2500;

function seColorRead() {
  try {
    var raw = window.localStorage.getItem(SE_SECTION_COLORS_KEY);
    if (!raw) return {};
    var obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return {};
    var out = {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (typeof obj[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(obj[k])) out[k] = obj[k];
    }
    return out;
  } catch (e) { return {}; }
}

/* Share one parsed cache within a pass. Direct reads remain available outside
 * a pass. Every local write invalidates the snapshot before modifying storage,
 * so later consumers in the same pass observe the new value. Cross-window
 * storage events start a fresh pass and snapshot. */
var seColorSnapshot = null;
function seColorSnapshotBegin() {
  seColorSnapshot = seColorRead();
  return seColorSnapshot;
}
function seColorSnapshotEnd() {
  seColorSnapshot = null;
}
function seColorReadSnap() {
  return seColorSnapshot !== null ? seColorSnapshot : seColorRead();
}
function seColorSnapshotInvalidate() {
  seColorSnapshot = null;
}
function seColorWrite(map) {
  seColorSnapshotInvalidate();
  try { window.localStorage.setItem(SE_SECTION_COLORS_KEY, JSON.stringify(map || {})); } catch (e) {}
}
function seColorSet(secId, hex) {
  if (!secId || !hex) return;
  var map = seColorRead();
  map[secId] = seColorNorm(hex);
  seColorWrite(map);
  seColorJustSet[secId] = Date.now();
}
function seColorClear(secId) {
  if (!secId) return false;
  var map = seColorRead();
  if (!map[secId]) return false;
  delete map[secId];
  seColorWrite(map);
  return true;
}
/* Compare colors in lowercase: the host API stores lowercase while palette
 * constants use uppercase. Preserve non-hex fallback input unchanged. */
function seColorNorm(hex) {
  var s = String(hex || "").trim();
  if (!s) return "";
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return s;
}
