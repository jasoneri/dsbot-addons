// @segment: badge-kit
/**
 * The pin badge: ds-bot's own pin glyph, mirrored horizontally, rendered in the
 * pill's status button group. The original `.bt-pin` node is never removed.
 * The glyph stands alone without a backing plate, border, or drop shadow.
 */
function buildPinBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const badge = document.createElement("span");
  badge.className = "bt-pill-pin";
  badge.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  /* Push-pin glyph with its cap at top-left after the CSS mirror. */
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", "m4.774 15.287l-2.105 3.25l.224 1.063l1.06-.227l2.104-3.248a8.4 8.4 0 0 1-1.283-.838m8.912-1.135c.014-.029.023-.061.036-.092q.08-.174.138-.357q.007-.034.016-.064a5 5 0 0 0 .098-.408v-.021c.195-1.169-.145-2.473-.923-3.651l1.11-1.714c1.279.163 2.385-.159 2.917-.982c.923-1.423-.2-3.792-2.505-5.293C12.266.068 9.65.005 8.729 1.426c-.534.824-.378 1.967.293 3.073L7.91 6.213c-1.389-.233-2.716-.016-3.703.64q-.01.002-.017.008a4 4 0 0 0-.332.254c-.017.014-.037.027-.051.041a3 3 0 0 0-.271.272c-.02.024-.048.045-.067.07a3 3 0 0 0-.29.385c-1.384 2.133-.203 5.361 2.633 7.209c2.838 1.848 6.26 1.614 7.641-.519q.132-.203.233-.421m-.815-9.958c-.887-.577-1.32-1.487-.965-2.036c.354-.547 1.361-.522 2.246.055c.889.577 1.318 1.489.965 2.036s-1.358.522-2.246-.055");
  svg.appendChild(p);
  badge.appendChild(svg);
  return badge;
}

/**
 * Compact double-exclamation unread badge. The tilted 15px hit box tucks
 * against the pill's rounded edge without a backing plate.
 */
function buildUnreadBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const btn = document.createElement("span");
  btn.className = "bt-unread-btn";
  btn.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "bt-unread-icon");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  const bang = (cx) => [
    "M " + (cx - 2.5) + " 4 C " + (cx - 2.5) + " 2.5, " + (cx + 2.5) + " 2.5, " + (cx + 2.5) + " 4 L " +
      (cx + 1.5) + " 16 C " + (cx + 1.5) + " 17.5, " + (cx - 1.5) + " 17.5, " + (cx - 1.5) + " 16 Z",
  ];
  for (const [cx, cy] of [[11, 24], [21, 24]]) {
    const stem = document.createElementNS(SVG, "path");
    stem.setAttribute("d", bang(cx)[0]);
    svg.appendChild(stem);
    const dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(cy));
    dot.setAttribute("r", "3.2");
    svg.appendChild(dot);
  }
  btn.appendChild(svg);
  return btn;
}

/**
 * Ask-user takeover: the third status glyph. The host's rail dot is gated
 * behind !active and hidden by our own CSS, so the active conversation's
 * "waiting for you" state had no visible tell at all.
 *
 * Ask and approval use distinct silhouettes and marks on a 32-unit grid.
 * The svg shell stays empty until seAskIconPaint supplies per-instance
 * The host's own aria wording is reused verbatim; the glyph stays decorative.
 */
function buildAskBadge() {
  const SVG = "http://www.w3.org/2000/svg";
  const btn = document.createElement("span");
  btn.className = "bt-ask-btn";
  btn.setAttribute("role", "img");
  btn.dataset.askState = "none";
  btn.setAttribute("data-se-icon", "none");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "bt-ask-icon");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("aria-hidden", "true");
  btn.appendChild(svg);
  return btn;
}

/* Gradient ids are unique per badge instance: several pills can carry the same
 * glyph at once, and a duplicated id makes every copy resolve to the first
 * defs. The counter is per base name (so the first Ask badge is always
 * dsAskFluentGrad1) and the document scan keeps it honest across HMR, where
 * this module re-evaluates while badges of the previous generation stay
 * mounted. */
const seGradSeq = Object.create(null);
function seUniqueGradId(base) {
  let n = seGradSeq[base] || 0;
  let id = "";
  do {
    n += 1;
    id = base + n;
  } while (document.getElementById(id));
  seGradSeq[base] = n;
  return id;
}

/* Paint (or clear) the badge body for one ask state. Idempotent: the state is
 * recorded on the element, so a pass that changes nothing touches no DOM. */
function seAskIconPaint(btn, state) {
  const svg = btn.querySelector(".bt-ask-icon");
  if (!svg) return;
  /* A badge that survived an HMR swap from the previous generation still
   * carries the old 24-grid viewBox; re-assert it before deciding anything. */
  if (svg.getAttribute("viewBox") !== "0 0 32 32") svg.setAttribute("viewBox", "0 0 32 32");
  const want = state === "approval" ? "approval" : (state === "answer" ? "answer" : "none");
  if ((btn.getAttribute("data-se-icon") || "none") === want) return;
  btn.setAttribute("data-se-icon", want);
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  if (want === "none") return;
  const SVG = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => {
    const node = document.createElementNS(SVG, tag);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  };
  const approval = want === "approval";
  const gradId = seUniqueGradId(approval ? "dsApprovalFluentGrad" : "dsAskFluentGrad");
  const defs = el("defs", {});
  const grad = el("linearGradient", { id: gradId, x1: "0%", y1: "0%", x2: "100%", y2: "100%" });
  /* Stop colours ride the stylesheet, not attributes: they are color-mix()
   * expressions over the host accent, which presentation attributes do not
   * parse. Offsets are the design's own. */
  grad.appendChild(el("stop", { class: "se-grad-lo", offset: "0%" }));
  grad.appendChild(el("stop", { class: "se-grad-mid", offset: "55%" }));
  grad.appendChild(el("stop", { class: "se-grad-hi", offset: "100%" }));
  defs.appendChild(grad);
  svg.appendChild(defs);
  svg.appendChild(el("path", {
    class: "anime-sticker-stroke",
    fill: "url(#" + gradId + ")",
    d: approval ? APPROVAL_SHAPE_D : ASK_SHAPE_D,
  }));
  if (approval) {
    svg.appendChild(el("path", {
      fill: "none", stroke: "#ffffff", "stroke-width": "3.2",
      "stroke-linecap": "round", "stroke-linejoin": "round", d: APPROVAL_MARK_D,
    }));
    return;
  }
  /* The spark is filled from the stylesheet (host accent variable). */
  svg.appendChild(el("path", { class: "ask-spark anime-sticker-stroke", d: ASK_SPARK_D }));
  svg.appendChild(el("path", {
    fill: "none", stroke: "#ffffff", "stroke-width": "2.7",
    "stroke-linecap": "round", "stroke-linejoin": "round", d: ASK_GLYPH_D,
  }));
  svg.appendChild(el("circle", {
    cx: String(ASK_DOT_CX), cy: String(ASK_DOT_CY), r: String(ASK_DOT_R), fill: "#ffffff",
  }));
}

/**
 * Working indicator: an ECG marquee under the pill. Two copies of the same
 * waveform sit side by side in a 200%-wide track that slides from -50% to 0,
 * so the line reads as one continuous pulse travelling rightward.
 * The same element expresses "working" for both roster kinds — ds-bot gives a
 * single-bot row a `.bt-badge-working` avatar dot *and* a shimmer line, while a
 * group row only has the shimmer. The ECG is the one shared vocabulary.
 */
function buildEcg() {
  const SVG = "http://www.w3.org/2000/svg";
  const box = document.createElement("span");
  box.className = "bt-pill-ecg-container";
  box.setAttribute("aria-hidden", "true");
  const track = document.createElement("span");
  track.className = "bt-pill-ecg-track";
  const WAVE =
    "M 0 7.5 L 14 7.5 C 16 6 18 6 20 7.5 L 26 7.5 L 28 9.5 L 32 1 L 36 14 L 38 7.5 L 44 7.5 C 47 5 51 5 54 7.5 L 100 7.5";
  for (let i = 0; i < 2; i += 1) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 100 15");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(SVG, "path");
    line.setAttribute("class", "ecg-line");
    line.setAttribute("d", WAVE);
    svg.appendChild(line);
    track.appendChild(svg);
  }
  box.appendChild(track);
  return box;
}

/**
 * Does this row's bot (or group) currently have work in flight?
 *
 * ds-bot has no single class for it: a single-bot row paints `.bt-badge-working`
 * on its avatar, a group row paints nothing (its members' BotMarks stay idle),
 * and the shimmer line the user mentioned only exists in the *expanded* row.
 * What both row kinds share is `aria-label`, which joins `t("Working")` in
 * whenever work is in flight (BotRow: running || away; RoomRow: members>0).
 * Match that token in either language so an unset document language still works.
 */
function isWorkingRow(row) {
  if (row.querySelector(".bt-badge-working")) return true;
  let label = "";
  try {
    label = row.getAttribute("aria-label") || "";
  } catch {
    return false;
  }
  return /(^|, )进行中(,|$)/.test(label) || /(^|, )Working(,|$)/.test(label);
}


/**
 * Build one pill (structure only; CSS lives in BASE_CSS).
 * Child order: status button group first, then the ECG strip, then the name.
 * The group and strip are absolutely positioned; only the name sets flex width.
 */
function buildPill(row) {
  const pill = document.createElement("span");
  pill.className = "bt-pill";
  pill.setAttribute(PILL_ATTR, "");
  pill.__tpFibre = FIBRE;
  const name = document.createElement("span");
  name.className = "bt-pill-name";
  name.textContent = row.getAttribute("title") || "";
  pill.appendChild(name);
  return pill;
}

/**
 * Keep one child of `container` under `className`, created on demand.
 * Returns the element, or null when it should not exist.
 */
function keepChild(pill, container, className, wanted, build) {
  let el = container.querySelector(":scope > ." + className);
  if (!wanted) {
    if (el) el.remove();
    return null;
  }
  if (!el) {
    el = build();
    if (container === pill) {
      // Before the name so a future non-absolute layout still reads pin, strip, name.
      pill.insertBefore(el, pill.querySelector(".bt-pill-name"));
    } else {
      container.appendChild(el);
    }
  }
  return el;
}

