// @segment: menu-palette
/* Extend the host section palette with six plugin-owned colors. Selecting one
 * writes the local cache and PUTs /section-colors; selecting a native color or
 * None clears the plugin key and sends {op:"clear"}. The server file is the
 * source of truth across devices; localStorage is only an origin-local cache.
 * Never write hex into host section.color, which accepts named colors only.
 * Return 1 when menu geometry changed, otherwise 2. */
function seMenuPaintColors(menu, secId, truth) {
  try {
    var box = menu.querySelector(".bt-menu-colors");
    if (!box || !secId) return 2;
    var map = seColorReadSnap();
    var cur = map[secId] || "";
    /* Store the current section on the reusable host menu so click handlers do
     * not retain the section captured when the menu first opened. */
    if (box.getAttribute("data-se-sec") !== secId) box.setAttribute("data-se-sec", secId);
    var hostDots = [];
    var dots = box.querySelectorAll(".bt-menu-color-dot");
    var i, d;
    for (i = 0; i < dots.length; i++) {
      d = dots[i];
      if (!d.hasAttribute("data-se-hex")) hostDots.push(d);
    }
    /* The host can mark None selected from its independent color state. Clear
     * every native pressed state whenever a plugin color exists; do not rely on
     * native dot ordering to identify None. */
    if (hostDots.length && cur) {
      for (i = 0; i < hostDots.length; i++) {
        if (hostDots[i].getAttribute("aria-pressed") !== "false") {
          hostDots[i].setAttribute("aria-pressed", "false");
        }
      }
    }
    var changed = false;
    /* Native colors and None clear the plugin color and synchronize the server.
     * Bind once per reusable container and read its current section attribute. */
    if (!box.__seColorHostBound) {
      box.__seColorHostBound = true;
      box.addEventListener("click", function (e) {
        try {
          var t = e.target;
          var dot = t && t.closest ? t.closest(".bt-menu-color-dot") : null;
          if (!dot || dot.hasAttribute("data-se-hex")) return;
          var id = box.getAttribute("data-se-sec") || "";
          /* Repaint immediately: choosing None when the host color is already
           * null may produce no host mutation for the observer to schedule. */
          if (id && seColorClear(id)) {
            seColorServerPush("clear", id, "");
            seMenuKickPass();
            try {
              if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(function () { seMenuKickPass(); });
              }
            } catch (e2) {}
          }
        } catch (e1) {}
      }, true);
    }
    for (i = 0; i < SE_EXTRA_COLORS.length; i++) {
      var hex = SE_EXTRA_COLORS[i];
      var mine = box.querySelector('[data-se-hex="' + hex + '"]');
      if (!mine) {
        mine = document.createElement("button");
        mine.type = "button";
        mine.className = "bt-menu-color-dot";
        mine.setAttribute("data-se-hex", hex);
        mine.setAttribute("title", hex);
        mine.setAttribute("aria-label", hex);
        mine.setAttribute("style", "background-color:" + hex);
        (function (dot, dotHex) {
          dot.addEventListener("click", function (e) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
            var id = box.getAttribute("data-se-sec") || "";
            if (!id) return;
            /* Use the cache for immediate painting and PUT the same lowercase
             * value to the host route for cross-device persistence. */
            seColorSet(id, dotHex);
            seColorServerPush("set", id, dotHex);
            var tr = seMenuSecTruth(menu);
            var acts = (tr && tr.actions) || truth.actions;
            seMenuDismiss(menu, acts);
            seMenuKickPass();
            try {
              if (typeof requestAnimationFrame === "function") {
                requestAnimationFrame(function () { seMenuKickPass(); });
              }
            } catch (e2) {}
          });
        })(mine, hex);
        box.appendChild(mine);
        changed = true;
      }
      /* Compare normalized values because persisted colors are lowercase while
       * SE_EXTRA_COLORS uses uppercase. */
      var wantPressed = (seColorNorm(cur) === seColorNorm(hex)) ? "true" : "false";
      if (mine.getAttribute("aria-pressed") !== wantPressed) {
        mine.setAttribute("aria-pressed", wantPressed);
        changed = true;
      }
    }
    if (!box.hasAttribute("data-se-colors12")) { box.setAttribute("data-se-colors12", ""); changed = true; }
    return changed ? 1 : 2;
  } catch (e) { return 2; }
}

/* Add section visibility items and the extended palette to a host menu.
 * Return 1 after geometry changes, 2 for an up-to-date or non-section menu,
 * 3 for an ineligible target, and 0 while roster/actions truth is unavailable.
 * Items precede the first separator, with hide before show. Reconcile rendered
 * items against current canHide/canShow truth because host menus are reused. */
function seMenuAppendSecItems(menu, secId) {
  try {
    if (!menu || !menu.isConnected) return 3;
    var truth = seMenuSecTruth(menu);
    if (!truth.roster || !truth.actions) return 0;
    /* Host menu kind distinguishes sections from conversation and room rows,
     * including expanded-sidebar kebab menus without section props. */
    if (truth.kind && truth.kind !== "section") return 3;
    /* Fall back to the fiber section id for the persistent menu mount hook. */
    var sid = secId || truth.sectionId;
    if (!sid) return 3;
    /* Do not inject into a menu whose fiber identifies a different section. */
    if (truth.sectionId && truth.sectionId !== sid) return 3;
    /* Paint the palette before reconciling visibility items in the same menu. */
    var paintR = seMenuPaintColors(menu, sid, truth);
    var members = seMenuSecMembers(truth.roster, sid);
    var canHide = false, canShow = false;
    for (var i = 0; i < members.length; i++) {
      if (!members[i].pinned && !members[i].hidden) canHide = true;
      if (members[i].hidden) canShow = true;
    }
    var hiddenSet = typeof seFocusReadHiddenSet === "function" ? seFocusReadHiddenSet() : {};
    var canHideSec = !hiddenSet[sid];
    var canShowSec = !!hiddenSet[sid];
    var mine = menu.querySelectorAll("[data-se-sec-item]");
    var haveHide = !!menu.querySelector('[data-se-sec-item="hide-unpinned"]');
    var haveShow = !!menu.querySelector('[data-se-sec-item="show-unpinned"]');
    var haveHideSec = !!menu.querySelector('[data-se-sec-item="hide-section"]');
    var haveShowSec = !!menu.querySelector('[data-se-sec-item="show-section"]');
    var wanted = (canHide ? 1 : 0) + (canShow ? 1 : 0) + (canHideSec ? 1 : 0) + (canShowSec ? 1 : 0);
    /* Palette changes can alter menu height even when visibility items remain
     * unchanged, so preserve the reclamp return value. */
    if (mine.length === wanted &&
        haveHide === canHide &&
        haveShow === canShow &&
        haveHideSec === canHideSec &&
        haveShowSec === canShowSec) {
      return paintR === 1 ? 1 : 2;
    }
    for (var mi = 0; mi < mine.length; mi++) { try { mine[mi].remove(); } catch (e0) {} }
    /* No actionable members: finish after removing stale plugin items. */
    if (!wanted) return paintR === 1 ? 1 : 2;
    var zh = (document.documentElement.lang || "").indexOf("zh") === 0;
    var actions = truth.actions;
    var mkItem = function (kind, hidden, label) {
      var item = document.createElement("button");
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.className = "bt-menu-item";
      item.setAttribute("data-se-sec-item", kind);
      item.appendChild(seMenuEyeSvg(hidden));
      var span = document.createElement("span");
      span.className = "bt-menu-label";
      span.textContent = label;
      item.appendChild(span);
      /* Keep item gestures out of outside-close, spring, and fold handlers. */
      item.addEventListener("pointerdown", function (e) { try { e.stopPropagation(); } catch (e1) {} });
      item.addEventListener("click", function (e) {
        try { e.preventDefault(); e.stopPropagation(); } catch (e1) {}
        seMenuDismiss(menu, actions);
        if (kind === "hide-section") {
          seFocusHideSection(sid);
          return;
        }
        if (kind === "show-section") {
          seFocusShowSection(sid);
          return;
        }
      /* Update members sequentially so one failure does not stop later writes,
       * then reconcile after the host has applied and rendered the new flags. */
        (async function () {
          for (var k = 0; k < members.length; k++) {
            var m = members[k];
            /* Hide only unpinned, visible members; show only hidden members. */
            if (kind === "hide-unpinned" && (m.pinned || m.hidden)) continue;
            if (kind === "show-unpinned" && !m.hidden) continue;
            try { await actions.setFlags(m.id, { hidden: hidden }); } catch (e4) {}
          }
          seMenuKickPass();
          /* Run one additional reconciliation after the host's render frame. */
          try {
            if (typeof requestAnimationFrame === "function") {
              requestAnimationFrame(function () { seMenuKickPass(); });
            }
          } catch (e6) {}
        })();
      });
      return item;
    };
    var frag = document.createDocumentFragment();
    if (canHide) frag.appendChild(mkItem("hide-unpinned", true, zh ? "隐藏未置顶" : "Hide unpinned"));
    if (canShow) frag.appendChild(mkItem("show-unpinned", false, zh ? "显示未置顶" : "Show unpinned"));
    if (canHideSec) frag.appendChild(mkItem("hide-section", true, zh ? "隐藏整组" : "Hide section"));
    if (canShowSec) frag.appendChild(mkItem("show-section", false, zh ? "显示整组" : "Show section"));
    var sep = menu.querySelector(".bt-menu-sep");
    if (sep && sep.parentNode === menu) menu.insertBefore(frag, sep);
    else menu.appendChild(frag);
    return 1;
  } catch (e) { return 0; }
}

function unreadNode(n) {
  if (!n || n.nodeType !== 1) return false;
  if (n.classList && (n.classList.contains("bt-dot") || n.classList.contains("bt-unread"))) return true;
  return !!(n.querySelector && n.querySelector(".bt-dot, .bt-unread"));
}

function askBadgeNode(n) {
  if (!n || n.nodeType !== 1) return false;
  if (n.classList && n.classList.contains("bt-badge-alert")) return true;
  return !!(n.querySelector && n.querySelector(".bt-badge-alert"));
}

/* Renamed in words only: the same instant pass now also serves ask-user.
 * Both label transitions and a native .bt-badge-alert appearing/disappearing
 * must bypass the 250ms throttle, otherwise the active conversation's ask
 * state can vanish inside one throttled window just like a short unread dot. */
function mutationTouchesUnread(records) {
  for (const m of records) {
    if (m.type === "attributes" && m.attributeName === "aria-label") {
      /* Only transitions of the persistent labels are immediate signals;
       * working/streaming aria churn stays on the 250ms throttle. */
      const hadUnread = UNREAD_LABEL_RE.test(m.oldValue || "");
      const hasUnread = hasUnreadLabel(m.target);
      if (hadUnread !== hasUnread) return true;
      const cur = ASK_LABEL_RE.exec(
        (m.target && typeof m.target.getAttribute === "function" && m.target.getAttribute("aria-label")) || ""
      );
      const prev = ASK_LABEL_RE.exec(m.oldValue || "");
      if ((prev && prev[2]) !== (cur && cur[2])) return true;
    }
    if (m.type === "attributes" && m.attributeName === "class") {
      const had = (m.oldValue || "").indexOf("bt-badge-alert") !== -1;
      const has = !!(m.target && m.target.classList && m.target.classList.contains("bt-badge-alert"));
      if (had !== has) return true;
    }
    if (m.type === "childList") {
      for (const n of m.addedNodes) if (unreadNode(n) || askBadgeNode(n)) return true;
      for (const n of m.removedNodes) if (unreadNode(n) || askBadgeNode(n)) return true;
    }
  }
  return false;
}

/**
 * Attach pills to rail rows, or remove them. ds-bot's own DOM is never
 * rewritten: a pill is an added child of the overlay, keyed to its row.
 */
function syncPills() {
  let overlay;
  try {
    overlay = ensureOverlay();
  } catch {
    return;
  }
  if (!overlay) return;
  let rows;
  try {
    rows = [...document.querySelectorAll(ROW_SELECTOR)].filter((r) => !seFocusRowIsHidden(r) && !r.hasAttribute(SE_FF_EXTRACTED_ATTR));
  } catch {
    return;
  }
  const live = new Set(rows);
  /* Reuse the pass snapshot shared with aggregate badges outside the window. */
  const unreadMarks = readUnreadMarksSnap();
  let nextHoldDelay = Infinity;
  for (const [row, pill] of rowToPill) {
    if (!live.has(row)) {
      pill.remove();
      rowToPill.delete(row);
      row.removeAttribute(ROW_ATTR);
      row.removeAttribute(ASK_PLACED_ATTR);
      unreadHoldUntil.delete(row);
      unreadPersistentState.delete(row);
    }
  }
  // Drop pills a previous (HMR) fibre left in the shared overlay.
  const tracked = new Set(rowToPill.values());
  for (const pill of overlay.querySelectorAll("[" + PILL_ATTR + "]")) {
    if (!tracked.has(pill)) pill.remove();
  }
  for (const row of rows) {
    const title = row.getAttribute("title") || "";
    let pill = rowToPill.get(row);
    if (!pill) {
      pill = buildPill(row);
      overlay.appendChild(pill);
      rowToPill.set(row, pill);
    } else if (pill.parentElement !== overlay) {
      overlay.appendChild(pill);
    }
    const nameEl = pill.querySelector(".bt-pill-name");
    if (nameEl && nameEl.textContent !== title) nameEl.textContent = title;

    /* The overlay pill covers native pin and unread indicators, so mirror their
     * state without removing the host DOM:
     *   pin            -> status group pin glyph
     *   unread         -> status group unread badge
     *   ask / approval -> status group state badge
     *   working        -> bottom ECG marquee
     * Row attributes let CSS hide only indicators that have replacements. */
    const nativePin = row.querySelector(".bt-pin");
    const nativeDot = row.querySelector(".bt-dot");
    const hasPin = !!nativePin;
    /* .bt-dot-wait is waiting-for-you, not unread. It must not refresh the
     * unread latch or tint the unread badge; rankCore applies the same split. */
    const working = isWorkingRow(row);

    /* Unread no longer depends on the transient .bt-dot alone: ds-bot only
     * draws it on inactive rows (!active gate) and can remove it within one
     * 250ms pass. The persistent store mark and the aria label keep the badge
     * stable, while a real dot refreshes a short hold latch so a 100ms pulse
     * is still rendered for >=UNREAD_HOLD_MS after the dot disappears. A
     * persistent source going away clears the latch immediately: the badge
     * must follow the read state, not linger for a full hold interval. */
    const quietRow = seFocusRowShouldSuppressUnread(row);
    const unreadKey = rowUnreadKey(row);
    const persistentUnread = !quietRow && ((unreadKey && unreadMarks.has(unreadKey)) || hasUnreadLabel(row));
    const stamp = typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
    const hadPersistent = unreadPersistentState.get(row) === true;
    unreadPersistentState.set(row, persistentUnread);
    /* A storage clear reaches us before React removes the dot: refreshing the
     * latch on that same pass would resurrect the badge for UNREAD_HOLD_MS.
     * Skip the dot refresh on the one pass that leaves the persistent state. */
    const persistentDropped = quietRow || (hadPersistent && !persistentUnread);
    if (persistentDropped) unreadHoldUntil.delete(row);
    /* Only a genuine unread dot refreshes the latch. Waiting rows share .bt-dot
     * but add .bt-dot-wait, matching rankCore's unread predicate. */
    if (!quietRow && nativeDot && !row.querySelector(".bt-dot-wait") && !persistentDropped) {
      unreadHoldUntil.set(row, stamp + UNREAD_HOLD_MS);
    }
    const heldUntil = quietRow ? 0 : (unreadHoldUntil.get(row) || 0);
    const hasDot = !quietRow && (persistentUnread || heldUntil > stamp);
    if (hasDot && !persistentUnread) {
      const holdLeft = heldUntil - stamp;
      if (holdLeft > 0 && holdLeft < nextHoldDelay) nextHoldDelay = holdLeft;
    }
    if (quietRow) setAttrOnce(pill, SE_PILL_QUIET_ATTR, "1");
    else if (pill.hasAttribute(SE_PILL_QUIET_ATTR)) pill.removeAttribute(SE_PILL_QUIET_ATTR);

    /* ask-user rides on the persistent aria label / BotAvatar alert badge,
     * never on .bt-dot: the dot is hidden here and gated behind !active in the
     * host, which is exactly why an active conversation waiting for an answer
     * used to show nothing in the rail. */
    const ask = askStatus(row);
    const hasAsk = ask.state !== "none";

    let group = pill.querySelector(":scope > .status-btn-group");
    let askPlaced = false;
    if (hasPin || hasDot || hasAsk) {
      if (!group) {
        group = document.createElement("span");
        group.className = "status-btn-group";
        /* No aria-hidden on the group: the ask glyph carries the host's own
         * status wording for screen readers. Pin / unread / ECG children keep
         * their individual aria-hidden so no decoration leaks into the tree. */
        /* Keep badge group first, then ECG and title, across reconciliation. */
        const ecg = pill.querySelector(":scope > .bt-pill-ecg-container");
        pill.insertBefore(group, ecg || pill.querySelector(".bt-pill-name"));
      }
      keepChild(pill, group, "bt-pill-pin", hasPin, buildPinBadge);
      /* Waiting-for-you is represented only by ask/approval; unread styling
       * must not inherit the host wait-dot variant. */
      keepChild(pill, group, "bt-unread-btn", hasDot, buildUnreadBadge);
      const askBtn = keepChild(pill, group, "bt-ask-btn", hasAsk, buildAskBadge);
      askPlaced = !!askBtn;
      if (askBtn) {
        /* Swap the ask and approval glyphs only when state changes. The
         * approval class selects the seal animation; seAskIconPaint owns SVG. */
        const approval = ask.state === "approval";
        /* Guard every attribute write: the observer watches aria-label/title,
         * so rewriting them with the same value on each pass would keep
         * re-scheduling a pass every 250ms while any ask row exists. */
        if (askBtn.dataset.askState !== ask.state) askBtn.dataset.askState = ask.state;
        askBtn.classList.toggle("bt-approval-btn", approval);
        if (askBtn.getAttribute("aria-label") !== ask.label) askBtn.setAttribute("aria-label", ask.label);
        if (askBtn.getAttribute("title") !== ask.label) askBtn.setAttribute("title", ask.label);
        seAskIconPaint(askBtn, ask.state);
      }
    } else if (group) {
      group.remove();
    }
    /* Gate the native alert replacement on the ask badge actually existing,
     * so aria-label parse failures cannot leave a "native hidden, no pill" gap. */
    row.toggleAttribute(ASK_PLACED_ATTR, askPlaced);

    keepChild(pill, pill, "bt-pill-ecg-container", working, buildEcg);
    /* Own class, NOT the host's bt-badge/bt-badge-working: those carry
     * position:absolute + 12x12 + border-radius:50% for the avatar dot, and an
     * inherited rule we do not override would reshape the pill itself. */
    pill.classList.toggle("tp-working", working);

    /* Remove legacy state classes from pills retained across HMR. */
    if (pill.classList.contains("has-dot") || pill.classList.contains("has-dot-wait")) {
      pill.classList.remove("has-dot", "has-dot-wait");
    }
    pill.classList.toggle("has-pin", hasPin);
    setAttrOnce(row, ROW_ATTR, "");
  }
  /* A held pulse must be released by a real pass, not by the next host
   * mutation: schedule a self-check just after the latch expires. */
  if (nextHoldDelay !== Infinity && typeof requestUnreadPass === "function") {
    requestUnreadPass(Math.max(0, nextHoldDelay) + 16);
  }
  attachScrollFollow();
  placePills();
}

/** Remove this fibre's rail pill DOM + overlay. Shared by the leave-rail path;
 *  disposePillLayer keeps its own teardown so HMR ownership stays per fibre. */
function dropRailLayer() {
  for (const [row, pill] of rowToPill) {
    pill.remove();
    row.removeAttribute(ROW_ATTR);
    row.removeAttribute(ASK_PLACED_ATTR);
  }
  rowToPill.clear();
  if (scrolledList) {
    scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = null;
  }
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (overlay && overlay.__tpOwner === OVERLAY_OWNER) overlay.remove();
}

/** Remove this fibre's pills, overlay, divider and listeners. HMR-safe. */
function disposePillLayer() {
  cancelPlace();
  if (scrolledList) {
    scrolledList.removeEventListener("scroll", schedulePlace, { passive: true });
    scrolledList = null;
  }
  if (listening) {
    window.removeEventListener("resize", schedulePlace);
    listening = false;
  }
  for (const pill of rowToPill.values()) pill.remove();
  for (const row of document.querySelectorAll("[" + ASK_PLACED_ATTR + "]")) {
    row.removeAttribute(ASK_PLACED_ATTR);
  }
  rowToPill.clear();
  const overlay = document.querySelector("[" + OVERLAY_ATTR + "]");
  if (overlay && overlay.__tpOwner === OVERLAY_OWNER) overlay.remove();
  /* Remove generated ungrouped heads during teardown to prevent HMR duplicates. */
  for (const uh of document.querySelectorAll("[" + SE_UNG_HEAD_ATTR + "]")) uh.remove();
}

/**
 * Scope pill CSS to `.bt-leftcol [data-title-pill]` so it cannot affect the
 * host's unrelated `.bt-pill` in the conversation header and exchange dialog.
 * Pills anchor to the avatar's top-right, with a 4.4em title cap that displays
 * four CJK characters before truncation. The 20px height and 1.35 line-height
 * preserve lowercase descenders.
 */
