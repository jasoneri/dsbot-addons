// @segment: signal-read
/* Unread is a first-class signal for the pill. ds-bot only renders .bt-dot
 * on inactive rows (the !active gate at client.js:10127), and a just-finished
 * message can flash that dot for well under the 250ms pass window. Reading
 * only .bt-dot therefore loses unread state for the active conversation and
 * for short pulses. The pill instead combines three sources:
 *   - the persistent "ds-bot:unread" mark in localStorage,
 *   - the row aria-label "有未读 / Unread activity" (a persistent label),
 *   - a >=UNREAD_HOLD_MS latch set when a real .bt-dot is seen, so a short
 *     pulse is not collected by the next throttled pass.
 * Changes to any of these run a pass immediately (see apply()). */
const UNREAD_STORE_KEY = "ds-bot:unread";
const UNREAD_HOLD_MS = 1200;
const UNREAD_LABEL_RE = /(^|, )(有未读|Unread activity)(,|$)/;
const unreadHoldUntil = new WeakMap();
const unreadPersistentState = new WeakMap();
let requestUnreadPass = null;

/* Ask-user is a second first-class signal. ds-bot writes its state into the
 * row aria-label ("等你回答 / 等你批准" and the English equivalents) and into
 * BotAvatar's .bt-badge-alert, but the rail dot that used to carry it is gated
 * behind !active (client.js:10127) and is hidden by this pill's own CSS. When
 * the bot you are talking to is waiting for you, the rail shows nothing. Read
 * the persistent sources instead; .bt-dot / .bt-dot-wait are never consulted
 * for ask state. */
const ASK_LABEL_RE = /(^|, )(等你回答|等你批准|Waiting for your answer|Waiting for your approval)(,|$)/;
const ASK_APPROVAL_RE = /(^|, )(等你批准|Waiting for your approval)(,|$)/;
/* The two states use different shapes as well as colors, keeping them legible
 * at small sizes and under reduced contrast. */
const ASK_SHAPE_D = "M14.2 3.4 C15.2 2.4, 16.8 2.4, 17.8 3.4 L26.6 12.2 C27.6 13.2, 27.6 14.8, 26.6 15.8 L17.8 24.6 C16.8 25.6, 15.2 25.6, 14.2 24.6 L5.4 15.8 C4.4 14.8, 4.4 13.2, 5.4 12.2 Z";
const ASK_SPARK_D = "M24.5 2.5 L25.6 5.4 L28.5 6.5 L25.6 7.6 L24.5 10.5 L23.4 7.6 L20.5 6.5 L23.4 5.4 Z";
const ASK_GLYPH_D = "M13.2 11.4 C13.2 9.6, 14.5 8.6, 16.1 8.6 C17.8 8.6, 19 9.7, 19 11.2 C19 12.8, 16.3 13.4, 16.1 15.3";
const ASK_DOT_CX = 16.1;
const ASK_DOT_CY = 18.7;
const ASK_DOT_R = 1.55;
const APPROVAL_SHAPE_D = "M16 2.8 C17.8 2.8, 18.8 4.4, 20.5 4.9 C22.2 5.4, 24.1 4.8, 25.2 6.2 C26.3 7.6, 25.5 9.4, 26.2 11.1 C26.9 12.8, 28.8 13.5, 28.8 15.3 C28.8 17.1, 27.1 18, 26.5 19.7 C25.9 21.4, 26.7 23.3, 25.4 24.6 C24.1 25.9, 22.2 25.1, 20.5 25.7 C18.8 26.3, 17.8 28, 16 28 C14.2 28, 13.2 26.3, 11.5 25.7 C9.8 25.1, 7.9 25.9, 6.6 24.6 C5.3 23.3, 6.1 21.4, 5.5 19.7 C4.9 18, 3.2 17.1, 3.2 15.3 C3.2 13.5, 5.1 12.8, 5.8 11.1 C6.5 9.4, 5.7 7.6, 6.8 6.2 C7.9 4.8, 9.8 5.4, 11.5 4.9 C13.2 4.4, 14.2 2.8, 16 2.8 Z";
const APPROVAL_MARK_D = "M11.3 15.6 L14.6 18.9 L21.1 12.0";

function askStatus(row) {
  const label = (row && typeof row.getAttribute === "function" && row.getAttribute("aria-label")) || "";
  const m = ASK_LABEL_RE.exec(label);
  if (m) {
    return {
      state: ASK_APPROVAL_RE.test(label) ? "approval" : "answer",
      label: m[2],
    };
  }
  /* BotAvatar only draws its alert badge when state==="alert" (!running), but
   * when it does, the badge's own aria-label is the host's own wording — reuse
   * it verbatim instead of inventing a label. */
  const badge = row && typeof row.querySelector === "function"
    ? row.querySelector(".bt-badge-alert")
    : null;
  if (badge) {
    return { state: "answer", label: badge.getAttribute("aria-label") || "Waiting for your answer" };
  }
  return { state: "none", label: "" };
}

function readUnreadRaw() {
  try {
    const store = globalThis.localStorage;
    return store ? store.getItem(UNREAD_STORE_KEY) : null;
  } catch {
    return null;
  }
}

/* Completion unread comes from the host client's session-status store
 * (uiSession.sessionStatus -> completionUnread). That store is runtime-only in
 * this page: it is built from `api-session/status` events plus the client
 * session list, it is not persisted, and it starts empty on every reload, in
 * another browser, and on another machine. The localStorage map only carries
 * manual mark/clear, so the two sources are unioned instead of replacing each
 * other. */
var seHostStatusSource = null;

function seReadHostCompletionUnread(ids) {
  try {
    const src = seHostStatusSource;
    if (!src || typeof src.getSnapshot !== "function") return;
    const map = src.getSnapshot();
    if (!map) return;
    if (typeof map.forEach === "function") {
      map.forEach((status, id) => {
        if (status && status.completionUnread === true && id) ids.add(id);
      });
      return;
    }
    if (typeof map === "object") {
      for (const k of Object.keys(map)) {
        const status = map[k];
        if (status && status.completionUnread === true) ids.add(k);
      }
    }
  } catch {
    /* Host status is an optional source; never break the pass. */
  }
}

function readUnreadMarks() {
  const ids = new Set();
  try {
    const raw = readUnreadRaw();
    if (raw) {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object") {
        for (const k of Object.keys(obj)) if (obj[k] === true || obj[k] === 1) ids.add(k);
      }
    }
  } catch {
    /* A corrupt store must not hide the host-derived marks. */
  }
  seReadHostCompletionUnread(ids);
  return ids;
}

/* Share one unread-store snapshot per pass. Direct reads remain available
 * outside the snapshot window; a cross-window storage event starts a new pass. */
var seUnreadSnapshot = null;
function seUnreadSnapshotBegin() {
  seUnreadSnapshot = readUnreadMarks();
  return seUnreadSnapshot;
}
function seUnreadSnapshotEnd() {
  seUnreadSnapshot = null;
}
function readUnreadMarksSnap() {
  return seUnreadSnapshot !== null ? seUnreadSnapshot : readUnreadMarks();
}

function rowUnreadKey(row) {
  if (!row || typeof row.getAttribute !== "function") return "";
  return row.getAttribute("data-bot-id") || row.getAttribute("data-room-id") ||
    row.getAttribute("data-agent-id") || "";
}

function hasUnreadLabel(row) {
  const label = (row && typeof row.getAttribute === "function" && row.getAttribute("aria-label")) || "";
  return UNREAD_LABEL_RE.test(label);
}

