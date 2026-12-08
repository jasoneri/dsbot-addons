// @segment: 60-capture-runner

    // Dispatch Escape on the menu itself so other host escape layers remain open.
    function closePlusMenuNatively(menuNode) {
      const menu = menuNode && menuNode.isConnected ? menuNode : document.querySelector(".bt-plus-menu:not([data-leaving])");
      if (!menu) return;
      try { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); }
      catch (_) {}
    }

    function captureOutcomeMessage(data) {
      const status = String((data && data.status) || "");
      if (status === "added") return "已记入 1 条待办";
      if (status === "skipped") return (data && data.reason) || "这一窗口已经记录过，本次未重复写入";
      if (status === "no-progress") return (data && data.reason) || "本群窗口内没有可记录的进展";
      if (status === "rejected") return "未记入：" + ((data && data.reason) || "抽取结果未通过校验");
      return "本次未写入待办";
    }

    const resumeOpenIds = new Set();

    function clearPanelFeedback() {
      if (panelFeedback && panelFeedback.timer) clearTimeout(panelFeedback.timer);
      panelFeedback = null;
      if (typeof renderBanner === "function") renderBanner();
    }
    function setPanelFeedback(tone, text, opts) {
      if (panelFeedback && panelFeedback.timer) clearTimeout(panelFeedback.timer);
      const o = opts || {};
      panelFeedback = {
        tone,
        text: String(text || ""),
        retry: !!o.retry,
        timer: null,
      };
      if (o.autoHideMs && o.autoHideMs > 0) {
        panelFeedback.timer = setTimeout(() => {
          panelFeedback = null;
          if (!stopped && typeof renderBanner === "function") renderBanner();
        }, o.autoHideMs);
      }
      if (typeof renderBanner === "function") renderBanner();
    }
    function markJustAdded(id) {
      if (justAddedTimer !== null) clearTimeout(justAddedTimer);
      justAddedId = String(id || "");
      justAddedTimer = setTimeout(() => {
        justAddedTimer = null;
        justAddedId = "";
        if (panel) {
          for (const el of panel.querySelectorAll(".tdl-row-wrap[data-just-added]")) {
            el.removeAttribute("data-just-added");
          }
        }
      }, 2400);
    }

    function stopCaptureTimer() {
      if (captureJob.timer !== null) {
        clearInterval(captureJob.timer);
        captureJob.timer = null;
      }
    }

    // One click, at most one todo, no message sent into the room.
    async function onCapture(menuNode) {
      if (captureJob.scope) return;
      if (!scopeIsRoom()) {
        if (open) setPanelFeedback("error", "当前不是群聊房，无法记入待办");
        else markActionError("当前不是群聊房，无法记入待办");
        applyCaptureVisualState();
        return;
      }
      const clickScope = store.scope;
      const clickEpoch = epoch;
      clearPanelFeedback();
      captureJob.scope = clickScope;
      captureJob.startedAt = Date.now();
      stopCaptureTimer();
      captureJob.timer = setInterval(() => {
        if (stopped || !captureJob.scope) { stopCaptureTimer(); return; }
        applyCaptureVisualState();
      }, 1000);
      applyCaptureVisualState();
      const detail = { scope: clickScope, at: captureJob.startedAt };
      try {
        document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-start", { detail }));
      } catch (_) {}
      try {
        const data = await postCapture(clickScope, false);
        if (stopped || clickEpoch !== epoch || store.scope !== clickScope) {
          // The user switched rooms while the host was reading; the write still
          // belongs to the room that was clicked, so only the UI is skipped.
          return;
        }
        adoptState(data);
        store.lastOutcome = String(data.status || "");
        if (data.status === "added" && data.addedItem) {
          markJustAdded(data.addedItem.id);
          render();
          expandPanelToFirstAdded([data.addedItem.id]);
          setPanelFeedback("ok", captureOutcomeMessage(data), { autoHideMs: 4000 });
          if (!open) showNotice(captureOutcomeMessage(data), "✓", "查看待办", () => openPanel());
        } else if (data.status === "no-progress" || data.status === "skipped") {
          render();
          const msg = captureOutcomeMessage(data);
          if (open) setPanelFeedback("info", msg, { autoHideMs: 5000 });
          else showNotice(msg, "○");
        } else {
          render();
          const msg = captureOutcomeMessage(data);
          if (open) setPanelFeedback("error", msg, { retry: true });
          else markActionError(msg);
        }
        try {
          document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-done", {
            detail: { ...detail, status: data.status, added: data.status === "added" },
          }));
        } catch (_) {}
        if (data.status === "added" || data.status === "skipped" || data.status === "no-progress") {
          closePlusMenuNatively(menuNode);
        }
      } catch (e) {
        if (!stopped && clickEpoch === epoch && store.scope === clickScope) {
          const msg = e && e.message ? e.message : "记入待办失败";
          if (open) setPanelFeedback("error", msg, { retry: true });
          else markActionError(msg);
        }
        try {
          document.dispatchEvent(new CustomEvent("dsbot-todolist:capture-done", {
            detail: { ...detail, status: "error", added: false },
          }));
        } catch (_) {}
      } finally {
        stopCaptureTimer();
        captureJob.scope = "";
        captureJob.startedAt = 0;
        applyCaptureVisualState();
      }
    }

    const CAPTURE_DISABLED = false;
    function injectAnchorMenuItems() {
      if (stopped || typeof document === "undefined") return;
      if (CAPTURE_DISABLED) return;
      const menus = document.querySelectorAll(".bt-plus-menu");
      for (const menu of menus) {
        if (menu.hasAttribute("data-leaving")) continue;
        const existed = menu.querySelector("[" + MENU_ITEM_ATTR + "]");
        if (existed) { applyCaptureVisualState(); continue; }
        const item = document.createElement("button");
        item.setAttribute("type", "button");
        item.setAttribute("role", "menuitem");
        item.setAttribute(MENU_ITEM_ATTR, "");
        item.setAttribute("title", CAPTURE_TOOLTIP);
        item.__dtFibre = FIBRE;
        const iconSlot = document.createElement("span");
        iconSlot.className = "tdl-menu-ico";
        iconSlot.appendChild(lineIcon(CAPTURE_ICON_PATHS, 15));
        item.appendChild(iconSlot);
        const label = document.createElement("span");
        label.className = "bt-menu-label";
        label.textContent = CAPTURE_IDLE_LABEL;
        item.appendChild(label);
        item.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (captureJob.scope) return;
          onCapture(menu);
        });
        menu.appendChild(item);
        applyCaptureVisualState();
      }
    }

    // ---- resume hand-off -------------------------------------------------

    const RESUME_TARGET_HINT = "正在识别发送对象…";

    async function ensureResumeTarget(item) {
      const key = String(item.id);
      const cached = resumeTargetCache.get(key);
      if (cached) return cached;
      const target = await resolveHandoffTarget(store.scope, store.scopeKind);
      if (target) resumeTargetCache.set(key, target);
      return target;
    }

    // Send one resume package, then record the hand-off. Never marks the todo
    // done: only the user knows whether the work actually finished.
    async function sendResume(item, extra, ui) {
      const key = String(item.id);
      if (resumingIds.has(key)) return false;
      const ctx = captureCtx();
      const reportErr = (msg) => {
        if (open) setPanelFeedback("error", msg);
        else markActionError(msg);
      };
      const mismatch = resumeRoomMismatch(item);
      if (mismatch) {
        reportErr("这条待办来自另一个会话（" + mismatch + "），为避免错发已阻断");
        return false;
      }
      if (!scopeIsRoom()) {
        reportErr("请切到具体群聊后再恢复推进");
        return false;
      }
      const target = await ensureResumeTarget(item);
      if (!target) {
        reportErr("取不到本群管理员，未发送恢复推进");
        return false;
      }
      if (!ctxLive(ctx)) return false;
      resumingIds.add(key);
      render();
      const requestId = "tdl-resume-" + key + "-" + nonce();
      try {
        const text = resumePackageFor(item, extra);
        await botSend(ctx.scope, text, requestId);
        if (ctxLive(ctx)) {
          postResumeMark(ctx.scope, key, requestId);
          showNotice("已向 @" + target.name + " 发送恢复推进", "✓");
        }
        closePanel(false);
        return true;
      } catch (e) {
        if (ctxLive(ctx)) reportErr(e && e.message ? e.message : "恢复推进发送失败");
        return false;
      } finally {
        resumingIds.delete(key);
        if (!stopped) render();
      }
    }

    // A plain todo has no snapshot; the [▶] stays available but weak.
    function hasSnapshot(item) {
      return !!store.contexts[String(item.id)];
    }
    function canResume(item) {
      return !item.done && store.scopeState === "ready" && store.scopeKind !== "global" && !!store.scope;
    }
    function resumeTooltip(item) {
      const context = store.contexts[String(item.id)];
      const next = context && context.nextAction ? String(context.nextAction) : "";
      if (!canResume(item)) return "请切到具体会话后再恢复推进";
      if (next) return "恢复推进 · 下一步：" + next;
      return hasSnapshot(item) ? "恢复推进" : "恢复推进（手写待办，无快照）";
    }
    function badgeFor(item) {
      const context = store.contexts[String(item.id)];
      if (!context) return { text: "", kind: "", aria: "" };
      const kind = String((context.meta && context.meta.kind) || "");
      if (kind === "pending_decision") return { text: tdlReceiptBadge(kind), kind, aria: "待拍板" };
      if (kind === "in_progress") return { text: tdlReceiptBadge(kind), kind, aria: "进行中断点" };
      if (kind === "completed") return { text: tdlReceiptBadge(kind), kind, aria: "已闭环" };
      return { text: tdlReceiptBadge(kind), kind: kind || "snapshot", aria: "含上下文快照" };
    }

    // >>> TDL-RECEIPT-CORE
    // Plain-language receipt for one todo: the original words, where it is
    // stuck, and which reply the user is asked for. Every value is copied from
    // the existing item or its stored snapshot; nothing is inferred, summarized
    // or written while the card is built.
    const TDL_RECEIPT_ACTIONS = [
      { id: "accept", label: "收下" },
      { id: "resume", label: "推进" },
      { id: "complete", label: "完成" },
      { id: "edit", label: "改一句" },
      { id: "remove", label: "不要" },
    ];

    // One source for the badge copy so the row badge and the card never drift.
    function tdlReceiptBadge(kind) {
      if (kind === "pending_decision") return "◆ 待拍板";
      if (kind === "in_progress") return "▸ 断点";
      if (kind === "completed") return "✓ 已闭环";
      return "◇ 快照";
    }

    // Three display lines plus the recommended reply label. A hand-written item
    // has no snapshot, so its second line says exactly that instead of guessing.
    // inList mirrors the accept guard: the card only sits on rows that already
    // exist, so 收下 stays disabled unless the very same words are still missing.
    function tdlReceiptCard(item, context, clip, items) {
      const cut = typeof clip === "function"
        ? clip
        : (s) => [...String(s == null ? "" : s).trim()].slice(0, 50).join("");
      const text = cut(item && item.text != null ? item.text : "");
      const list = Array.isArray(items) ? items : null;
      const inList = !!(list && text && list.some((entry) => cut(entry && entry.text != null ? entry.text : "") === text));
      const has = !!context && typeof context === "object";
      const kind = has ? String((context.meta && context.meta.kind) || "") : "";
      const nextAction = has && context.nextAction != null ? String(context.nextAction).trim() : "";
      const stuck = has ? (nextAction || tdlReceiptBadge(kind)) : "还没记下现场";
      // Never recommend 收下 or 不要. A done item cannot act again, so 推进 is
      // disabled and rewording is the only live reply. An open item with a
      // recorded next step recommends 推进; everything else recommends 改一句.
      let ask;
      if (item && item.done) ask = "改一句";
      else if (nextAction) ask = "推进";
      else ask = "改一句";
      return { text, stuck, ask, kind, hasContext: has, inList, done: !!(item && item.done) };
    }

    // One explicit reply dispatches exactly one existing verb. There is no
    // default action: an unknown or missing action does nothing at all.
    function tdlReceiptRun(actionId, card, deps) {
      const d = deps || {};
      const action = TDL_RECEIPT_ACTIONS.find((entry) => entry.id === String(actionId || ""));
      if (!action || typeof d[action.id] !== "function") return false;
      d[action.id](card);
      return true;
    }

    // 收下 accepts the candidate into the list, but never clones the row the
    // card sits in. When the same words already exist in this scope, nothing
    // is written and the card says so inline.
    function tdlReceiptAccept(card, items, refs, deps, clip) {
      const cut = typeof clip === "function"
        ? clip
        : (s) => [...String(s == null ? "" : s).trim()].slice(0, 50).join("");
      const text = cut(card && card.text != null ? card.text : "");
      const list = Array.isArray(items) ? items : [];
      const exists = !!text && list.some((entry) => cut(entry && entry.text != null ? entry.text : "") === text);
      if (exists) {
        if (refs && typeof refs.setNote === "function") refs.setNote("已在清单");
        return false;
      }
      if (!text || !deps || typeof deps.add !== "function") return false;
      deps.add(text);
      return true;
    }

    // Build the card once; refreshes go through tdlReceiptUpdate so listeners
    // and focus survive re-renders. Building never calls a verb or the network.
    function tdlReceiptBuild(doc, item, context, deps, clip, items) {
      const root = doc.createElement("div");
      root.className = "tdl-ctx-card tdl-receipt";
      const lines = {};
      const line = (key, name) => {
        const row = doc.createElement("p");
        row.className = "tdl-ctx-line tdl-receipt-line";
        const k = doc.createElement("span");
        k.className = "tdl-ctx-key";
        k.textContent = key;
        const value = doc.createElement("span");
        value.className = "tdl-ctx-val";
        row.appendChild(k);
        row.appendChild(value);
        lines[name] = { row, value };
        root.appendChild(row);
      };
      line("原话 ", "text");
      line("卡在哪 ", "stuck");
      line("要你点什么 ", "ask");
      const note = doc.createElement("p");
      note.className = "tdl-ctx-foot tdl-receipt-note";
      note.hidden = true;
      note.setAttribute("role", "status");
      const setNote = (text) => {
        const value = String(text == null ? "" : text);
        note.textContent = value;
        note.hidden = !value;
      };
      const strip = doc.createElement("div");
      strip.className = "tdl-receipt-actions";
      // Two-step delete: the first click only opens this confirmation bar, so
      // nothing is written until the same person confirms. The bar reuses the
      // existing one-row confirmation styling, and the delete itself still goes
      // through the shared removeRow path with its undo offer.
      const confirm = doc.createElement("div");
      confirm.className = "tdl-resume-bar tdl-receipt-confirm";
      confirm.hidden = true;
      const confirmText = doc.createElement("span");
      confirmText.className = "tdl-receipt-confirm-text";
      confirmText.textContent = "删除这条？";
      const confirmNo = doc.createElement("button");
      confirmNo.type = "button";
      confirmNo.className = "bt-mini tdl-receipt-confirm-no";
      confirmNo.textContent = "取消";
      const confirmYes = doc.createElement("button");
      confirmYes.type = "button";
      confirmYes.className = "bt-mini tdl-receipt-confirm-yes";
      confirmYes.textContent = "删除";
      confirm.appendChild(confirmText);
      confirm.appendChild(confirmNo);
      confirm.appendChild(confirmYes);
      const liveCard = () => {
        const live = deps && typeof deps.liveItem === "function" ? deps.liveItem() : item;
        const liveContext = deps && typeof deps.liveContext === "function" ? deps.liveContext() : context;
        const liveItems = deps && typeof deps.liveItems === "function" ? deps.liveItems() : items;
        return tdlReceiptCard(live, liveContext, clip, liveItems);
      };
      const buttons = {};
      for (const action of TDL_RECEIPT_ACTIONS) {
        const button = doc.createElement("button");
        button.type = "button";
        button.className = "bt-mini tdl-receipt-btn";
        button.textContent = action.label;
        button.setAttribute("data-action", action.id);
        button.addEventListener("click", (e) => {
          if (e && typeof e.preventDefault === "function") e.preventDefault();
          if (e && typeof e.stopPropagation === "function") e.stopPropagation();
          if (button.disabled) return;
          if (action.id === "remove") {
            confirm.hidden = false;
            try { confirmNo.focus(); } catch (_) {}
            return;
          }
          const card = liveCard();
          if (!card.inList) setNote("");
          tdlReceiptRun(action.id, card, deps);
        });
        buttons[action.id] = button;
        strip.appendChild(button);
      }
      confirmNo.addEventListener("click", (e) => {
        if (e && typeof e.preventDefault === "function") e.preventDefault();
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        confirm.hidden = true;
      });
      confirmYes.addEventListener("click", (e) => {
        if (e && typeof e.preventDefault === "function") e.preventDefault();
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        confirm.hidden = true;
        tdlReceiptRun("remove", liveCard(), deps);
      });
      root.appendChild(strip);
      root.appendChild(confirm);
      root.appendChild(note);
      const refs = { root, lines, strip, buttons, confirm, confirmYes, confirmNo, note, setNote, card: null };
      tdlReceiptUpdate(refs, tdlReceiptCard(item, context, clip, items));
      return refs;
    }

    // Text, disabled states, the recommended mark and the inline note change
    // between renders.
    function tdlReceiptUpdate(refs, card) {
      if (!refs || !card) return;
      refs.card = card;
      const put = (node, value) => {
        if (node && node.textContent !== value) node.textContent = value;
      };
      put(refs.lines.text.value, card.text);
      put(refs.lines.stuck.value, card.stuck);
      put(refs.lines.ask.value, card.ask);
      for (const action of TDL_RECEIPT_ACTIONS) {
        const button = refs.buttons[action.id];
        if (!button) continue;
        const disabled = action.id === "accept" ? !!card.inList : action.id === "resume" ? !!card.done : false;
        if (button.disabled !== disabled) button.disabled = disabled;
        if (disabled) button.setAttribute("aria-disabled", "true");
        else button.removeAttribute("aria-disabled");
        // 收下 and 不要 never carry the recommendation, and a disabled target
        // must never look recommended either.
        const recommended = !disabled && action.id !== "accept" && action.id !== "remove" && action.label === card.ask;
        if (recommended && !button.hasAttribute("data-rec")) button.setAttribute("data-rec", "");
        else if (!recommended && button.hasAttribute("data-rec")) button.removeAttribute("data-rec");
      }
      if (refs.note) {
        if (card.inList) {
          refs.note.textContent = "已在清单";
          refs.note.hidden = false;
        } else if (refs.note.textContent === "已在清单") {
          refs.note.textContent = "";
          refs.note.hidden = true;
        }
      }
    }
    // <<< TDL-RECEIPT-CORE
