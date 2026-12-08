// @segment: 70-panel-view

    function ensureBtn() {
      if (btn) return btn;
      btn = document.createElement("button");
      btn.setAttribute(BTN_ATTR, "");
      btn.setAttribute("type", "button");
      btn.setAttribute("aria-label", "打开待办清单");
      btn.setAttribute("title", "待办清单");
      btn.setAttribute("aria-controls", PANEL_ID);
      btn.setAttribute("aria-expanded", "false");
      btn.__dtFibre = FIBRE;
      btn.appendChild(checklistSvg());
      const entrySpin = makeSpinner("bt-mem-spin tdl-entry-spin");
      btn.appendChild(entrySpin);
      const btnCount = document.createElement("span");
      btnCount.className = "tdl-count";
      btn.appendChild(btnCount);
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        togglePanel();
      });
      return btn;
    }

    function ensurePanel() {
      if (panel && panel.isConnected) return panel;
      resetRowCache();
      panel = document.createElement("div");
      panel.setAttribute(PANEL_ATTR, "");
      panel.id = PANEL_ID;
      panel.classList.add("bt-menu");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "待办清单");
      panel.__dtFibre = FIBRE;
      panel.hidden = true;

      const head = document.createElement("div");
      head.className = "bt-menu-sub-head tdl-head";
      const title = document.createElement("span");
      title.textContent = "待办";
      const scopeLabel = document.createElement("span");
      scopeLabel.className = "tdl-scope";
      const headCapture = document.createElement("button");
      headCapture.type = "button";
      headCapture.className = "bt-soft bt-soft-sm bt-with-icon tdl-head-capture";
      headCapture.setAttribute("title", CAPTURE_TOOLTIP);
      headCapture.hidden = true;
      const headCapIco = document.createElement("span");
      headCapIco.className = "tdl-head-capture-ico";
      headCapIco.appendChild(lineIcon(CAPTURE_ICON_PATHS, 13));
      const headCapLbl = document.createElement("span");
      headCapLbl.className = "tdl-head-capture-label";
      headCapLbl.textContent = CAPTURE_IDLE_LABEL;
      headCapture.append(headCapIco, headCapLbl);
      headCapture.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (captureJob.scope) return;
        onCapture(null);
      });
      head.append(title, scopeLabel, headCapture);

      const banner = document.createElement("div");
      banner.className = "bt-plg-banner tdl-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.hidden = true;

      const err = document.createElement("div");
      err.className = "bt-plg-banner tdl-error";
      err.setAttribute("data-tone", "error");
      err.hidden = true;

      const composer = document.createElement("div");
      composer.className = "tdl-new";
      const plus = document.createElement("button");
      plus.className = "bt-icon-btn tdl-plus";
      plus.setAttribute("type", "button");
      plus.setAttribute("aria-label", "新建待办");
      plus.appendChild(lineIcon(PLUS_PATHS, 16));
      const input = document.createElement("textarea");
      input.className = "bt-input bt-bs-input bt-bs-area tdl-new-input tdl-new-area";
      input.rows = 1;
      input.setAttribute("placeholder", "新建待办，回车添加（Shift+Enter 换行）");
      input.setAttribute("aria-label", "新建待办内容");
      const hint = document.createElement("span");
      hint.className = "tdl-hint";
      hint.textContent = "≤" + MAX_TEXT;
      composer.append(plus, input, hint);

      const list = document.createElement("div");
      list.className = "tdl-list";

      input.addEventListener("input", () => {
        store.draft = input.value;
        hint.textContent = [...input.value].length + "/" + MAX_TEXT;
        autoGrow(input);
      });
      const resetInput = () => { input.value = ""; autoGrow(input); hint.textContent = "0/" + MAX_TEXT; };
      const submit = () => {
        const t = clipText(store.draft || input.value);
        if (!t) return;
        const mut = addItem(t);
        if (!mut) return;
        const backup = store.draft;
        store.draft = "";
        resetInput();
        mutateAndSave(mut).then((ok) => {
          if (!ok) {
            store.draft = backup;
            if (!open) return;
            input.value = backup;
            autoGrow(input);
            hint.textContent = [...backup].length + "/" + MAX_TEXT;
            input.focus();
          }
        });
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          submit();
        }
      });
      plus.addEventListener("click", () => {
        submit();
        input.focus();
      });

      const undo = document.createElement("div");
      undo.className = "bt-note tdl-undo";
      undo.hidden = true;
      const undoMsg = document.createElement("span");
      undoMsg.textContent = "已删除 ·";
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "tdl-undo-btn";
      undoBtn.textContent = "撤销";
      undoBtn.setAttribute("aria-label", "撤销删除");
      undoBtn.addEventListener("click", () => {
        if (!undoItem || !undoCtx || !ctxLive(undoCtx)) { clearUndo(); return; }
        const target = undoItem;
        const savedContext = undoContext;
        clearUndo();
        mutateAndSave(restoreItem(target)).then((ok) => {
          // The server cascades snapshots away with the row; keep the copy for
          // this session so the row still shows its state until the next load.
          if (ok && savedContext) {
            store.contexts[String(target.id)] = savedContext;
            render();
          }
        });
      });
      undo.append(undoMsg, undoBtn);

      const status = document.createElement("span");
      status.className = "tdl-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.setAttribute("data-visible", "false");
      panelStatus = status;

      panel.append(head, banner, err, undo, composer, status, list);
      (document.body || document.documentElement).appendChild(panel);
      applyCaptureVisualState();
      return panel;
    }

    function renderBanner() {
      if (!panel) return;
      const banner = panel.querySelector(".tdl-banner");
      if (!banner) return;
      const busyHere = isCapturingScope(store.scope);
      if (busyHere) {
        banner.hidden = false;
        banner.setAttribute("data-tone", "busy");
        banner.setAttribute("role", "status");
        const text = captureBannerText();
        const existingText = banner.querySelector(".tdl-banner-text");
        if (banner.dataset.mode === "busy" && existingText) {
          if (existingText.textContent !== text) existingText.textContent = text;
          return;
        }
        banner.dataset.mode = "busy";
        banner.textContent = "";
        const ico = document.createElement("span");
        ico.className = "tdl-banner-ico";
        ico.appendChild(makeSpinner("bt-model-spin"));
        const msg = document.createElement("span");
        msg.className = "tdl-banner-text bt-shimmer";
        msg.textContent = text;
        banner.append(ico, msg);
        return;
      }
      if (panelFeedback && panelFeedback.text) {
        const fb = panelFeedback;
        const sig = fb.tone + "|" + fb.text + "|" + (fb.retry ? "1" : "0");
        banner.hidden = false;
        banner.setAttribute("data-tone", fb.tone);
        banner.setAttribute("role", fb.tone === "error" ? "alert" : "status");
        if (banner.dataset.mode === sig) return;
        banner.dataset.mode = sig;
        banner.textContent = "";
        const ico = document.createElement("span");
        ico.className = "tdl-banner-ico";
        ico.setAttribute("aria-hidden", "true");
        ico.textContent = fb.tone === "ok" ? "✓" : (fb.tone === "error" ? "!" : "○");
        const msg = document.createElement("span");
        msg.className = "tdl-banner-text";
        msg.textContent = fb.text;
        banner.append(ico, msg);
        const actions = document.createElement("span");
        actions.className = "bt-plg-banner-actions";
        if (fb.retry && store.scopeKind === "room") {
          const retryBtn = document.createElement("button");
          retryBtn.type = "button";
          retryBtn.className = "bt-mini tdl-banner-btn";
          retryBtn.textContent = "重试";
          retryBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            onCapture(null);
          });
          actions.appendChild(retryBtn);
        }
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "bt-icon-btn tdl-banner-x";
        closeBtn.setAttribute("aria-label", "关闭提示");
        closeBtn.textContent = "×";
        closeBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearPanelFeedback();
        });
        actions.appendChild(closeBtn);
        banner.appendChild(actions);
        return;
      }
      banner.dataset.mode = "";
      banner.hidden = true;
    }

    function headEl() {
      return document.querySelector(".bt-head");
    }
    function anchorEl() {
      const h = headEl();
      return (h && (h.querySelector(".bt-island") || h.querySelector(".bt-pill"))) || h;
    }
    function mountBtn() {
      if (stopped || !btn) return;
      if (btn.isConnected && btn.parentElement && btn.parentElement.classList &&
          btn.parentElement.classList.contains("bt-head")) return;
      const head = headEl();
      if (!head) return;
      if (getComputedStyle(head).position === "static") head.style.position = "relative";
      head.appendChild(btn);
      btn.style.removeProperty("left");
      btn.style.removeProperty("top");
    }

    function place() {
      if (stopped) return;
      ensureBtn();
      mountBtn();
      ensurePanel();
      if (btn) {
        btn.setAttribute(
          "aria-label",
          "打开待办清单，" + pendingCount() + " 项未完成"
        );
      }
      if (panel && !panel.hidden) placePanel();
    }

    let relockObserver = null;
    function ensureRelock() {
      if (relockObserver || typeof MutationObserver !== "function" || !document.body) return;
      relockObserver = new MutationObserver(() => {
        if (stopped || !btn) return;
        if (btn.isConnected && btn.parentElement && btn.parentElement.classList &&
            btn.parentElement.classList.contains("bt-head")) return;
        mountBtn();
      });
      relockObserver.observe(document.body, { childList: true, subtree: true });
    }
    function stopRelock() {
      if (relockObserver) { relockObserver.disconnect(); relockObserver = null; }
    }

    function placePanel() {
      const narrow = window.innerWidth <= NARROW;
      const target = anchorEl();
      const tr = target ? target.getBoundingClientRect() : null;
      if (narrow) {
        const pod = document.querySelector(".bt-head .bt-goal-pod");
        const anchorBottom = pod ? pod.getBoundingClientRect().bottom : (tr ? tr.bottom : 50);
        const w = Math.min(380, window.innerWidth - 24);
        const anchorLeft = tr ? tr.left : (window.innerWidth - w) / 2;
        const left = Math.round(Math.max(12, Math.min(window.innerWidth - w - 12, anchorLeft)));
        const top = Math.round(anchorBottom + 12);
        panel.dataset.pos = "anchor-bottom";
        panel.style.left = left + "px";
        panel.style.right = "auto";
        panel.style.width = w + "px";
        panel.style.top = top + "px";
        panel.style.bottom = "auto";
        panel.style.maxHeight = Math.min(Math.round(window.innerHeight * 0.65), Math.max(120, window.innerHeight - top - 12)) + "px";
      } else {
        panel.dataset.pos = "left";
        const left = Math.max(12, Math.round((tr ? tr.left : window.innerWidth / 2 - 190) - 392));
        panel.style.left = left + "px";
        panel.style.right = "auto";
        panel.style.width = "380px";
        panel.style.top = Math.round(tr ? tr.top : 10) + "px";
        panel.style.bottom = "auto";
        panel.style.maxHeight = "65vh";
      }
    }

    // Reuse rows by id so rendering preserves focus, expansion, and uncommitted edits.
    function rowFor(item) {
      const key = String(item.id);
      const cached = rowCache.get(key);
      if (cached) {
        cached.sync(item);
        return cached.wrap;
      }
      const built = buildRow(item);
      rowCache.set(key, built);
      return built.wrap;
    }

    function shortStamp(iso) {
      try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        const pad = (n) => String(n).padStart(2, "0");
        return pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
      } catch (_) { return ""; }
    }

    // One delete path shared by the row trash button and the receipt strip, so
    // both keep the same undo offer and snapshot restore.
    function removeRow(item) {
      editing.delete(item.id);
      const ctx = captureCtx();
      const deleted = { ...item };
      const savedContext = store.contexts[String(item.id)] || null;
      mutateAndSave(delItem(item.id)).then((ok) => {
        if (!ok) return;
        delete store.contexts[String(item.id)];
        if (ctxLive(ctx)) showUndo(ctx, deleted, savedContext);
        render();
      });
    }

    function buildRow(item) {
      const wrap = document.createElement("div");
      wrap.className = "tdl-row-wrap";
      wrap.dataset.dtid = item.id;
      let cur = item;
      const row = document.createElement("div");
      row.className = "bt-task-line tdl-row";

      const checkWrap = document.createElement("label");
      checkWrap.className = "tdl-check-wrap";
      const check = document.createElement("input");
      check.className = "tdl-check";
      check.setAttribute("type", "checkbox");
      check.checked = !!item.done;
      check.setAttribute("aria-label", (item.done ? "取消完成：" : "标记完成：") + item.text);
      check.addEventListener("change", () => {
        editing.delete(item.id);
        mutateAndSave(setDone(item.id, check.checked));
      });
      checkWrap.appendChild(check);

      // Left of the title, right of the checkbox: a stable spot that cannot be
      // hit while ticking the checkbox.
      const resumeBtn = document.createElement("button");
      resumeBtn.className = "bt-icon-btn tdl-resume";
      resumeBtn.setAttribute("type", "button");
      const resumeIco = document.createElement("span");
      resumeIco.className = "tdl-resume-ico";
      resumeIco.appendChild(lineIcon(PLAY_PATHS, 14, "0 0 24 24", "2"));
      resumeBtn.appendChild(resumeIco);

      const label = document.createElement("div");
      label.className = "tdl-row-label" + (item.done ? " tdl-done" : "");
      label.dataset.dtid = item.id;
      label.setAttribute("role", "button");
      label.setAttribute("tabindex", "0");
      const labelFull = editing.has(item.id) ? editing.get(item.id) : item.text;
      const setLabelText = (fullText) => {
        const pv = rowLabelPreview(fullText);
        if (label.textContent !== pv.text) label.textContent = pv.text;
        if (pv.truncated) {
          if (label.getAttribute("aria-label") !== String(fullText)) label.setAttribute("aria-label", String(fullText));
        } else if (label.hasAttribute("aria-label")) {
          label.removeAttribute("aria-label");
        }
      };
      setLabelText(labelFull);
      const commit = () => {
        const val = editing.get(item.id);
        if (val == null || clipText(val) === cur.text) {
          editing.delete(item.id);
          return;
        }
        mutateAndSave(setText(item.id, val)).then((ok) => {
          if (ok) editing.delete(item.id);
          else render();
        });
      };

      const badge = document.createElement("span");
      badge.className = "bt-tag tdl-badge";

      const del = document.createElement("button");
      del.className = "bt-icon-btn tdl-del";
      del.setAttribute("type", "button");
      const delLabelText = [...String(item.text || "")];
      del.setAttribute("aria-label", "删除待办：" + (delLabelText.length > 20 ? delLabelText.slice(0, 20).join("") + "…" : delLabelText.join("")));
      del.appendChild(lineIcon(TRASH_PATHS, 16));
      del.addEventListener("click", () => { removeRow(cur); });

      row.append(checkWrap, resumeBtn, label, badge, del);

      const rowId = "tdl-exp-row-" + String(item.id);
      const bodyId = "tdl-exp-body-" + String(item.id);
      const expandRow = document.createElement("div");
      expandRow.className = "tdl-expand-row";
      expandRow.id = rowId;
      expandRow.dataset.closed = "true";
      expandRow.setAttribute(ANCHOR_ENTRY_ATTR, "");

      const expandBody = document.createElement("div");
      expandBody.className = "tdl-expand-body";
      expandBody.id = bodyId;
      expandBody.dataset.closed = "true";
      expandRow.append(expandBody);

      let bodyBuilt = false;
      let jumpBtn = null;
      let expandText = null;
      let resumeBar = null;
      let resumeTargetEl = null;
      let resumeNote = null;
      let resumeSend = null;
      let resumeCopy = null;
      let ctxCard = null;
      let receipt = null;
      let receiptDetail = null;
      let syncReceiptCard = () => {};
      let renderMeta = () => {};
      let renderCtx = () => {};

      let createdText = "";
      try {
        const d = new Date(item.createdAt);
        if (!isNaN(d.getTime())) createdText = d.toLocaleString("zh-CN", { hour12: false });
      } catch (_) {}

      label.setAttribute("aria-controls", rowId + " " + bodyId);

      const announce = (text, visible) => {
        if (!panelStatus) return;
        const seq = ++panelStatusSeq;
        panelStatus.setAttribute("data-visible", visible ? "true" : "false");
        panelStatus.textContent = "";
        const write = () => {
          if (seq !== panelStatusSeq || !panelStatus) return;
          panelStatus.textContent = text;
        };
        try { requestAnimationFrame(write); } catch (_) { write(); }
      };

      const ctxLine = (key, value) => {
        if (!value) return null;
        const p = document.createElement("p");
        p.className = "tdl-ctx-line";
        const k = document.createElement("span");
        k.className = "tdl-ctx-key";
        k.textContent = key;
        const v = document.createElement("span");
        v.className = "tdl-ctx-val";
        v.textContent = String(value);
        p.append(k, v);
        return p;
      };

      const ensureBody = () => {
        if (bodyBuilt) return;
        bodyBuilt = true;

        jumpBtn = document.createElement("button");
        jumpBtn.className = "bt-icon-btn tdl-expand-jump";
        jumpBtn.setAttribute("type", "button");
        jumpBtn.setAttribute("aria-label", "跳到来源轮次");
        jumpBtn.appendChild(lineIcon(JUMP_ROUTE_PATHS, 16, "0 0 24 24", "2"));

        resumeBar = document.createElement("div");
        resumeBar.className = "tdl-resume-bar";
        resumeTargetEl = document.createElement("span");
        resumeTargetEl.className = "bt-tag tdl-resume-target";
        resumeTargetEl.textContent = RESUME_TARGET_HINT;
        resumeNote = document.createElement("input");
        resumeNote.type = "text";
        resumeNote.className = "bt-input tdl-resume-note";
        resumeNote.setAttribute("placeholder", "补充一句…");
        resumeNote.setAttribute("aria-label", "恢复推进补充说明");
        resumeCopy = document.createElement("button");
        resumeCopy.type = "button";
        resumeCopy.className = "bt-mini tdl-resume-copy";
        resumeCopy.textContent = "复制包";
        resumeCopy.setAttribute("aria-label", "复制恢复推进包");
        resumeSend = document.createElement("button");
        resumeSend.type = "button";
        resumeSend.className = "bt-fb-primary tdl-resume-send";
        resumeSend.textContent = "发送";
        resumeSend.setAttribute("aria-label", "发送恢复推进");
        resumeBar.append(resumeTargetEl, resumeNote, resumeCopy, resumeSend);

        // Receipt card: three plain-language lines plus the five-reply strip.
        // It renders for every row, including hand-written items with no
        // snapshot, and it never writes anything by merely appearing.
        const receiptDeps = {
          liveItem: () => cur,
          liveContext: () => store.contexts[String(item.id)] || null,
          liveItems: () => store.items,
          accept: (card) => {
            if (store.scopeState !== "ready") return;
            tdlReceiptAccept(card, store.items, receipt, {
              add: (text) => mutateAndSave(addItem(text)),
            }, clipText);
          },
          resume: () => {
            if (cur.done || !canResume(cur)) {
              if (open) setPanelFeedback("info", "请切到具体会话后再恢复推进", { autoHideMs: 4000 });
              return;
            }
            sendResume(cur, "", null);
          },
          complete: () => {
            if (store.scopeState !== "ready") return;
            mutateAndSave(setDone(cur.id, true));
          },
          edit: () => {
            if (store.scopeState !== "ready" || !expandText) return;
            try { expandText.focus(); expandText.select(); } catch (_) {}
          },
          remove: () => {
            if (store.scopeState !== "ready") return;
            removeRow(cur);
          },
        };
        receipt = tdlReceiptBuild(document, cur, store.contexts[String(item.id)] || null, receiptDeps, clipText, store.items);
        ctxCard = receipt.root;
        receiptDetail = document.createElement("div");
        receiptDetail.className = "tdl-receipt-detail";
        ctxCard.appendChild(receiptDetail);

        syncReceiptCard = () => {
          const context = store.contexts[String(item.id)] || null;
          const card = tdlReceiptCard(cur, context, clipText, store.items);
          tdlReceiptUpdate(receipt, card);
          receiptDetail.textContent = "";
          if (context) {
            const rows = [
              ctxLine("进度 ", context.currentState),
              ctxLine("卡点 ", context.blocker),
            ];
            for (const node of rows) if (node) receiptDetail.appendChild(node);
            const artifacts = Array.isArray(context.artifacts) ? context.artifacts.slice(0, 4) : [];
            if (artifacts.length) {
              const chips = document.createElement("div");
              chips.className = "tdl-ctx-chips";
              for (const artifact of artifacts) {
                const chip = document.createElement("span");
                chip.className = "bt-tag tdl-ctx-chip";
                chip.textContent = String(artifact);
                chip.setAttribute("title", String(artifact));
                chips.appendChild(chip);
              }
              receiptDetail.appendChild(chips);
            }
            const meta = context.meta || {};
            const parts = [];
            const savedAt = shortStamp(context.capturedAt || cur.createdAt);
            if (savedAt) parts.push("存自 " + savedAt);
            if (Number.isFinite(meta.sourceTurn) && meta.sourceTurn > 0) parts.push("第 " + meta.sourceTurn + " 轮");
            if (Number(meta.resumeCount) > 0) parts.push("已推进 " + meta.resumeCount + " 次");
            if (parts.length) {
              const foot = document.createElement("p");
              foot.className = "tdl-ctx-foot";
              foot.textContent = parts.join(" · ");
              receiptDetail.appendChild(foot);
            }
          }
          const writable = store.scopeState === "ready";
          const button = receipt.buttons;
          if (button.accept) button.accept.disabled = !writable || !!card.inList;
          if (button.complete) button.complete.disabled = !writable;
          if (button.edit) button.edit.disabled = !writable;
          if (button.remove) button.remove.disabled = !writable;
          if (button.resume) {
            button.resume.disabled = !!cur.done || !canResume(cur);
            const why = canResume(cur) ? "恢复推进" : "请切到具体会话后再恢复推进";
            if (button.resume.getAttribute("title") !== why) button.resume.setAttribute("title", why);
          }
          // A disabled button must never keep the recommended mark, and the
          // disabled state must be exposed to assistive tech.
          for (const entry of Object.values(button)) {
            if (!entry) continue;
            if (entry.disabled) entry.setAttribute("aria-disabled", "true");
            else entry.removeAttribute("aria-disabled");
            if (entry.disabled && entry.hasAttribute("data-rec")) entry.removeAttribute("data-rec");
          }
        };

        expandText = document.createElement("textarea");
        expandText.className = "tdl-expand-text";
        expandText.setAttribute("aria-label", "待办全文");
        expandText.value = editing.has(item.id) ? editing.get(item.id) : cur.text;
        expandText.rows = 1;
        expandText.dataset.dtid = item.id;
        expandText.__dtId = item.id;
        if (store.scopeState !== "ready") expandText.readOnly = true;

        const expandMeta = document.createElement("p");
        expandMeta.className = "tdl-expand-meta";
        renderMeta = () => {
          const turn = expandRow.getAttribute(ANCHOR_TURN_ATTR);
          const parts = [];
          if (createdText) parts.push("创建于 " + createdText);
          if (turn) parts.push("来源：第 " + turn + " 轮");
          expandMeta.textContent = parts.join(" · ");
          expandMeta.hidden = parts.length === 0;
        };
        renderMeta();

        renderCtx = () => { syncReceiptCard(); };

        let targetState = "idle";
        const setTargetDisplay = (state, text) => {
          if (!resumeTargetEl) return;
          targetState = state;
          resumeTargetEl.dataset.state = state;
          resumeTargetEl.textContent = "";
          if (state === "loading") {
            resumeTargetEl.append(makeSpinner("bt-loading-spin"), document.createTextNode(text));
          } else {
            resumeTargetEl.textContent = text;
          }
          if (state === "error") resumeTargetEl.setAttribute("data-tone", "error");
          else resumeTargetEl.removeAttribute("data-tone");
          resumeTargetEl.setAttribute("title", text);
          if (resumeSend) {
            const busy = resumingIds.has(String(cur.id));
            resumeSend.disabled = busy || state === "error";
          }
        };
        const refreshTarget = () => {
          if (!resumeTargetEl) return;
          const cached = resumeTargetCache.get(String(item.id));
          if (cached) {
            setTargetDisplay("ready", "发给 @" + cached.name);
            return;
          }
          setTargetDisplay("loading", RESUME_TARGET_HINT);
          ensureResumeTarget(cur).then((target) => {
            if (!resumeTargetEl) return;
            if (target) setTargetDisplay("ready", "发给 @" + target.name);
            else setTargetDisplay("error", "未识别到发送对象");
          }).catch(() => {
            if (resumeTargetEl) setTargetDisplay("error", "读取发送对象失败");
          });
        };

        const doSend = (extra) => {
          if (!resumeSend || targetState === "error") return;
          resumeSend.disabled = true;
          sendResume(cur, extra, null).finally(() => {
            if (resumeSend) resumeSend.disabled = targetState === "error";
          });
        };

        resumeSend.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          doSend(resumeNote ? resumeNote.value : "");
        });
        resumeNote.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            doSend(resumeNote.value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setExpanded(false);
          }
        });
        resumeCopy.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const text = resumePackageFor(cur, resumeNote ? resumeNote.value : "");
          copyText(text).then((ok) => {
            announce(ok ? "恢复推进包已复制" : "复制失败，请手动选择", true);
          });
        });

        jumpBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const hit = jumpToItemSource(cur);
          if (hit && hit.turn != null) {
            expandRow.setAttribute(ANCHOR_TURN_ATTR, String(hit.turn));
            expandRow.removeAttribute(ANCHOR_MISS_ATTR);
            showNotice("已跳到第 " + hit.turn + " 轮");
            closePanel(false);
            const landed = hit.node && typeof hit.node.focus === "function" ? hit.node : null;
            if (landed) {
              try {
                if (!landed.hasAttribute("tabindex")) landed.setAttribute("tabindex", "-1");
                landed.focus({ preventScroll: true });
              } catch (_) {}
            }
            renderMeta();
          } else {
            expandRow.setAttribute(ANCHOR_MISS_ATTR, "");
            expandRow.removeAttribute(ANCHOR_TURN_ATTR);
            announce("未找到来源轮次，可稍后重试", true);
            renderMeta();
          }
        });

        expandText.addEventListener("input", () => {
          editing.set(item.id, expandText.value);
          setLabelText(expandText.value);
          fitExpandText(expandText);
        });
        expandText.addEventListener("change", commit);
        expandText.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commit();
            expandText.blur();
          }
        });

        expandBody.append(ctxCard, resumeBar, expandText, expandMeta);
        expandRow.insertBefore(jumpBtn, expandBody);
        jumpBtn.setAttribute("inert", "");
        expandBody.setAttribute("inert", "");
        refreshTarget();
        renderCtx();
      };

      let expanded = expandedRows.has(item.id);
      const applyExpanded = () => {
        expandRow.dataset.closed = expanded ? "false" : "true";
        expandBody.dataset.closed = expanded ? "false" : "true";
        if (jumpBtn) {
          if (expanded) jumpBtn.removeAttribute("inert");
          else jumpBtn.setAttribute("inert", "");
        }
        if (expanded) expandBody.removeAttribute("inert");
        else expandBody.setAttribute("inert", "");
        label.setAttribute("aria-expanded", expanded ? "true" : "false");
      };
      if (expanded) ensureBody();
      applyExpanded();
      if (expanded && expandText) {
        try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {}
      }
      const setExpanded = (next, focusTarget) => {
        if (expanded === next) return;
        expanded = next;
        if (next) expandedRows.add(item.id); else expandedRows.delete(item.id);
        if (next) ensureBody();
        applyExpanded();
        if (next && expandText) fitExpandText(expandText);
        announce(next ? "已展开来源信息" : "已收起", false);
        if (focusTarget) { try { focusTarget.focus(); } catch (_) {} }
      };
      label.addEventListener("click", (e) => {
        if (e.detail > 1) return;
        setExpanded(!expanded);
      });
      label.addEventListener("keydown", (e) => {
        const isEnter = e.key === "Enter" && !e.shiftKey && !e.altKey;
        const isSpace = e.key === " " || e.key === "Spacebar";
        if (!isEnter && !isSpace) return;
        e.preventDefault();
        setExpanded(!expanded);
      });

      // Click opens the one-row confirmation and focuses its note input; Shift+Click sends right away.
      resumeBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (cur.done || !canResume(cur)) return;
        const key = String(cur.id);
        if (e.shiftKey) {
          resumeOpenIds.add(key);
          if (!expanded) setExpanded(true);
          syncResume();
          sendResume(cur, resumeNote ? resumeNote.value : "", null);
          return;
        }
        if (expanded && resumeOpenIds.has(key)) {
          resumeOpenIds.delete(key);
          setExpanded(false);
          return;
        }
        resumeOpenIds.add(key);
        if (!expanded) setExpanded(true);
        syncResume();
        if (resumeNote) { try { resumeNote.focus(); } catch (_) {} }
      });

      if (store.scopeState !== "ready") {
        check.disabled = true;
        del.disabled = true;
      }
      wrap.append(row, expandRow);

      const syncResume = () => {
        const badgeInfo = badgeFor(cur);
        if (badge.textContent !== badgeInfo.text) badge.textContent = badgeInfo.text;
        if (badge.getAttribute("aria-label") !== (badgeInfo.aria || "")) {
          if (badgeInfo.aria) badge.setAttribute("aria-label", badgeInfo.aria);
          else badge.removeAttribute("aria-label");
        }
        if (badge.getAttribute("data-kind") !== badgeInfo.kind) {
          if (badgeInfo.kind) badge.setAttribute("data-kind", badgeInfo.kind);
          else badge.removeAttribute("data-kind");
        }
        const tone = badgeInfo.kind === "pending_decision" ? "warn" : "";
        if (badge.getAttribute("data-tone") !== tone) {
          if (tone) badge.setAttribute("data-tone", tone);
          else badge.removeAttribute("data-tone");
        }
        badge.hidden = !badgeInfo.text;
        const isJustAdded = justAddedId && String(cur.id) === justAddedId;
        if (isJustAdded && !wrap.hasAttribute("data-just-added")) wrap.setAttribute("data-just-added", "");
        else if (!isJustAdded && wrap.hasAttribute("data-just-added")) wrap.removeAttribute("data-just-added");
        // Completed rows hide [▶] entirely; unchecking brings it back.
        const showResume = !cur.done;
        resumeBtn.hidden = !showResume;
        const plain = !hasSnapshot(cur);
        if (plain) resumeBtn.setAttribute("data-tdl-ctx", "plain");
        else resumeBtn.removeAttribute("data-tdl-ctx");
        const resuming = resumingIds.has(String(cur.id));
        if (resuming) {
          resumeBtn.setAttribute("data-resuming", "");
          resumeBtn.setAttribute("aria-busy", "true");
          if (!resumeIco.querySelector(".bt-mem-spin")) {
            resumeIco.textContent = "";
            resumeIco.appendChild(makeSpinner("bt-mem-spin"));
          }
        } else {
          resumeBtn.removeAttribute("data-resuming");
          resumeBtn.removeAttribute("aria-busy");
          if (resumeIco.querySelector(".bt-mem-spin")) {
            resumeIco.textContent = "";
            resumeIco.appendChild(lineIcon(PLAY_PATHS, 14, "0 0 24 24", "2"));
          }
        }
        const disabled = !canResume(cur) || resuming;
        if (resumeBtn.disabled !== disabled) resumeBtn.disabled = disabled;
        const tip = resuming ? "正在发送恢复推进…" : resumeTooltip(cur);
        if (resumeBtn.getAttribute("title") !== tip) resumeBtn.setAttribute("title", tip);
        const aria = (cur.done ? "已完成：" : (resuming ? "正在发送恢复推进：" : "恢复推进：")) + cur.text;
        if (resumeBtn.getAttribute("aria-label") !== aria) resumeBtn.setAttribute("aria-label", aria);
        if (bodyBuilt) {
          const wantResumeBar = showResume && (!plain || resumeOpenIds.has(String(cur.id)));
          if (resumeBar) resumeBar.hidden = !wantResumeBar;
          if (resumeSend) {
            const targetFailed = resumeTargetEl && resumeTargetEl.dataset.state === "error";
            resumeSend.disabled = resuming || !!targetFailed;
            const hasSpin = !!resumeSend.querySelector(".bt-loading-spin");
            if (resuming && !hasSpin) {
              resumeSend.textContent = "";
              resumeSend.append(makeSpinner("bt-loading-spin"), document.createTextNode("发送中…"));
            } else if (!resuming && (hasSpin || resumeSend.textContent !== "发送")) {
              resumeSend.textContent = "发送";
            }
          }
          renderCtx();
        }
      };

      const sync = (next) => {
        cur = next;
        const done = !!next.done;
        const text = editing.has(item.id) ? editing.get(item.id) : next.text;
        if (check.checked !== done) check.checked = done;
        const checkAria = (done ? "取消完成：" : "标记完成：") + text;
        if (check.getAttribute("aria-label") !== checkAria) check.setAttribute("aria-label", checkAria);
        const cls = "tdl-row-label" + (done ? " tdl-done" : "");
        if (label.className !== cls) label.className = cls;
        setLabelText(text);
        const delChars = [...String(text || "")];
        const delName = "删除待办：" + (delChars.length > 20 ? delChars.slice(0, 20).join("") + "…" : delChars.join(""));
        if (del.getAttribute("aria-label") !== delName) del.setAttribute("aria-label", delName);
        if (bodyBuilt) {
          const focused = document.activeElement === expandText;
          if (!focused && !editing.has(item.id) && expandText.value !== next.text) {
            expandText.value = next.text;
            if (expanded) { try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {} }
          }
          const ro = store.scopeState !== "ready";
          if (expandText.readOnly !== ro) expandText.readOnly = ro;
        }
        const dis = store.scopeState !== "ready";
        if (check.disabled !== dis) check.disabled = dis;
        if (del.disabled !== dis) del.disabled = dis;
        syncResume();
        const shouldExpand = expandedRows.has(item.id);
        if (shouldExpand !== expanded) {
          expanded = shouldExpand;
          if (shouldExpand) ensureBody();
          applyExpanded();
          if (shouldExpand && expandText) {
            try { requestAnimationFrame(() => fitExpandText(expandText)); } catch (_) {}
          }
        }
      };
      syncResume();
      return { wrap, sync };
    }

    function renderUndo() {
      if (!panel) return;
      const bar = panel.querySelector(".tdl-undo");
      if (!bar) return;
      const hidden = !(undoItem && undoCtx && ctxLive(undoCtx));
      if (bar.hidden !== hidden) bar.hidden = hidden;
    }
    function clearUndo() {
      if (undoTimer !== null) { clearTimeout(undoTimer); undoTimer = null; }
      undoCtx = null;
      undoItem = null;
      undoContext = null;
      renderUndo();
    }
    function showUndo(ctx, item, context) {
      if (undoTimer !== null) clearTimeout(undoTimer);
      undoCtx = ctx;
      undoItem = { ...item };
      undoContext = context ? { ...context } : null;
      renderUndo();
      undoTimer = setTimeout(() => {
        undoTimer = null;
        undoCtx = null;
        undoItem = null;
        undoContext = null;
        renderUndo();
      }, 4000);
    }

    function pruneExpandedRows() {
      if (!store.ready) return;
      if (!expandedRows.size) return;
      const live = new Set(store.items.map((x) => String(x.id)));
      for (const id of expandedRows) if (!live.has(String(id))) expandedRows.delete(id);
    }

    function positionRows(container, rows) {
      let anchor = null;
      for (let i = rows.length - 1; i >= 0; i--) {
        const node = rows[i];
        if (node.parentNode !== container || node.nextSibling !== anchor) {
          container.insertBefore(node, anchor);
        }
        anchor = node;
      }
    }

    function sweepRows(container, rows, keep) {
      const wanted = new Set(rows);
      for (const child of [...container.childNodes]) {
        if (wanted.has(child)) continue;
        if (keep && keep.has(child)) continue;
        container.removeChild(child);
      }
    }

    // Collapsed content must leave both the tab order and the accessibility tree.
    function applyDoneInert() {
      const outer = doneBodyNode && doneBodyNode.parentNode;
      if (!outer) return;
      const wantInert = !doneExpanded;
      const has = outer.hasAttribute("inert");
      if (wantInert && !has && outer.contains(document.activeElement)) {
        try { if (doneToggleNode) doneToggleNode.focus(); } catch (_) {}
      }
      if (wantInert && !has) outer.setAttribute("inert", "");
      else if (!wantInert && has) outer.removeAttribute("inert");
    }

    function ensureDoneSec() {
      if (doneSecNode) return;
      const sec = document.createElement("div");
      sec.className = "bt-sec tdl-done-group";
      sec.dataset.collapsed = doneExpanded ? "false" : "true";
      const headWrap = document.createElement("div");
      headWrap.className = "bt-sec-head-wrap";
      const secId = "tdl-done-" + newId();
      const toggle = document.createElement("button");
      toggle.className = "bt-sec-head tdl-done-toggle";
      toggle.setAttribute("type", "button");
      toggle.setAttribute("aria-controls", secId);
      const caret = document.createElement("span");
      caret.className = "bt-sec-chev";
      caret.appendChild(lineIcon(CHEVRON_PATHS, 14));
      const title = document.createElement("span");
      title.className = "bt-sec-title";
      title.textContent = "已完成";
      const cnt = document.createElement("span");
      cnt.className = "bt-sec-count";
      toggle.append(caret, title, cnt);
      toggle.addEventListener("click", () => {
        doneExpanded = !doneExpanded;
        sec.dataset.collapsed = doneExpanded ? "false" : "true";
        toggle.setAttribute("aria-expanded", doneExpanded ? "true" : "false");
        applyDoneInert();
        const n = doneCountNode ? doneCountNode.textContent : "";
        toggle.setAttribute("aria-label", (doneExpanded ? "折叠" : "展开") + "已完成待办，" + n + " 项");
      });
      headWrap.appendChild(toggle);
      const bodyOuter = document.createElement("div");
      bodyOuter.className = "bt-sec-body";
      const bodyIn = document.createElement("div");
      bodyIn.className = "bt-sec-body-in tdl-done-list";
      bodyIn.id = secId;
      bodyOuter.appendChild(bodyIn);
      sec.append(bodyOuter, headWrap);
      doneSecNode = sec;
      doneBodyNode = bodyIn;
      doneToggleNode = toggle;
      doneCountNode = cnt;
      applyDoneInert();
    }

    function syncDoneSec(n) {
      if (!doneSecNode) return;
      const collapsed = doneExpanded ? "false" : "true";
      if (doneSecNode.dataset.collapsed !== collapsed) doneSecNode.dataset.collapsed = collapsed;
      applyDoneInert();
      const expanded = doneExpanded ? "true" : "false";
      if (doneToggleNode.getAttribute("aria-expanded") !== expanded) doneToggleNode.setAttribute("aria-expanded", expanded);
      const cntText = String(n);
      if (doneCountNode.textContent !== cntText) doneCountNode.textContent = cntText;
      const aria = (doneExpanded ? "折叠" : "展开") + "已完成待办，" + cntText + " 项";
      if (doneToggleNode.getAttribute("aria-label") !== aria) doneToggleNode.setAttribute("aria-label", aria);
    }

    function pruneRowCache() {
      if (!rowCache.size) return;
      for (const [key, entry] of [...rowCache]) {
        if (!entry.wrap.isConnected) rowCache.delete(key);
      }
    }

    function resetRowCache() {
      rowCache.clear();
      doneSecNode = null;
      doneBodyNode = null;
      doneToggleNode = null;
      doneCountNode = null;
      emptyNode = null;
      lastErrMsg = "";
    }

    function render() {
      if (stopped || !panel) return;
      pruneExpandedRows();
      const err = panel.querySelector(".tdl-error");
      const list = panel.querySelector(".tdl-list");
      const footInput = panel.querySelector(".tdl-new-input");
      const scopeEl = panel.querySelector(".tdl-scope");
      const resolving = store.scopeState === "resolving";
      const suspended = store.scopeState === "suspended";
      const writable = store.scopeState === "ready";
      const listLoading = resolving || (writable && !store.ready && !store.error);
      const scopeTextNow = resolving ? "" : scopeText(store.scopeKind, store.scopeLabel);
      if (scopeEl && scopeEl.textContent !== scopeTextNow) scopeEl.textContent = scopeTextNow;
      applyCaptureVisualState();
      renderUndo();
      const composer = panel.querySelector(".tdl-new");
      if (composer) composer.toggleAttribute("inert", !writable);

      const pending = pendingCount();
      const count = btn ? btn.querySelector(".tdl-count") : null;
      if (count) {
        const countText = pending > 0 ? String(pending) : "";
        if (count.textContent !== countText) count.textContent = countText;
        if (btn) btn.setAttribute("aria-label", pending > 0 ? ("打开待办清单，" + pending + " 项未完成") : "打开待办清单");
      }

      if (store.error) {
        if (err.hidden) err.hidden = false;
        if (lastErrMsg !== store.error.msg) {
          lastErrMsg = store.error.msg;
          err.textContent = "";
          const mark = document.createElement("span");
          mark.className = "tdl-mark";
          mark.textContent = "!";
          const msg = document.createElement("span");
          msg.textContent = store.error.msg;
          err.append(mark, msg);
        }
      } else {
        if (lastErrMsg !== "") {
          lastErrMsg = "";
          err.textContent = "";
        }
        if (!err.hidden) err.hidden = true;
      }

      const active = document.activeElement;
      const isRowInput =
        active && active.classList && active.classList.contains("tdl-expand-text");
      const activeId = isRowInput ? active.__dtId : null;
      let selStart = null,
        selEnd = null;
      if (isRowInput) {
        try {
          selStart = active.selectionStart;
          selEnd = active.selectionEnd;
        } catch (_) {
        }
      }
      const sorted = [...store.items].sort(
        (a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (Number(a.order) || 0) - (Number(b.order) || 0)
      );
      const keep = new Set();
      if (!sorted.length) {
        if (!emptyNode) {
          emptyNode = document.createElement("div");
        }
        if (listLoading) {
          const loadText = resolving ? "正在定位当前会话…" : "正在读取待办…";
          if (emptyNode.className !== "bt-empty tdl-loading" || emptyNode.dataset.loadText !== loadText) {
            emptyNode.className = "bt-empty tdl-loading";
            emptyNode.dataset.loadText = loadText;
            emptyNode.textContent = "";
            emptyNode.append(makeSpinner("bt-model-spin"), document.createTextNode(loadText));
          }
        } else {
          const emptyText = suspended
            ? "侧栏已收起，展开侧栏后显示该会话的待办。"
            : (store.lastOutcome === "no-progress"
              ? "本群最近没有可记录的进展。"
              : (store.scopeKind === "room"
                ? "还没有待办。回车新建，或点右上角「记入待办」提炼本群进展。"
                : "还没有待办，在输入框回车添加。"));
          if (emptyNode.className !== "bt-empty tdl-empty" || emptyNode.textContent !== emptyText) {
            emptyNode.className = "bt-empty tdl-empty";
            emptyNode.dataset.loadText = "";
            emptyNode.textContent = emptyText;
          }
        }
        keep.add(emptyNode);
        if (list.firstChild !== emptyNode) list.insertBefore(emptyNode, list.firstChild);
      }
      const doneItems = sorted.filter((x) => x.done);
      const undoneRows = [];
      for (const item of sorted) {
        if (item.done) continue;
        undoneRows.push(rowFor(item));
      }
      let doneRows = [];
      if (doneItems.length) {
        ensureDoneSec();
        doneRows = doneItems.map((item) => rowFor(item));
      }
      positionRows(list, undoneRows);
      if (doneRows.length) positionRows(doneBodyNode, doneRows);
      sweepRows(list, undoneRows, keep);
      if (doneRows.length) {
        sweepRows(doneBodyNode, doneRows, null);
        if (panel.lastChild !== doneSecNode) panel.appendChild(doneSecNode);
      } else if (doneSecNode) {
        if (doneSecNode.parentNode) doneSecNode.remove();
        if (doneBodyNode && doneBodyNode.firstChild) doneBodyNode.textContent = "";
      }
      syncDoneSec(doneItems.length);
      pruneRowCache();

      if (activeId != null && document.activeElement !== active) {
        const restored = panel.querySelector(
          '.tdl-expand-text[data-dtid="' + CSS.escape(String(activeId)) + '"]'
        );
        if (restored) {
          restored.focus();
          if (selStart != null) {
            try {
              restored.setSelectionRange(selStart, selEnd);
            } catch (_) {}
          }
        }
      }

      if (footInput && document.activeElement !== footInput) {
        footInput.value = store.draft;
        autoGrow(footInput);
      }
    }
