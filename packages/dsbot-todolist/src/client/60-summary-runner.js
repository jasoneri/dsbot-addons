// @segment: 60-summary-runner
    async function postSummary(sessionId, text) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "send", payload: { sessionId, text } }),
        });
        const ok = !!res.ok;
        if (!ok) {
          let code = "";
          try { const d = await res.json(); if (d && d.error) code = " " + (d.error.code || d.error); } catch (_) {}
          markSummarizeError("总结发送失败 HTTP " + res.status + code);
        }
        return ok;
      } catch (e) {
        markSummarizeError("总结发送失败：" + (e && e.message ? e.message : "网络错误"));
        return false;
      }
    }
    async function readRoomChat(roomId) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "room-chat", payload: { roomId } }),
        });
        const j = await res.json();
        if (!j || !j.ok) return null;
        return (j.value && j.value.items) || [];
      } catch (_) { return null; }
    }
    async function readRoomMeta(roomId) {
      try {
        const res = await fetch("/api/bot", {
          method: "POST", credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: "state", payload: {} }),
        });
        const j = await res.json();
        if (!j || !j.ok || !j.value) return null;
        const room = (j.value.rooms || []).find((r) => r && r.id === roomId);
        if (!room || !room.admin) return null;
        const bot = (j.value.bots || []).find((b) => b && b.id === room.admin);
        return bot && bot.name ? { adminId: String(room.admin), adminName: String(bot.name) } : null;
      } catch (_) { return null; }
    }
    const SUMMARY_WINDOW_TURNS = 5;
    const SUMMARY_MIN_TURNS = 3;
    const SUMMARY_MIN_MESSAGES = 2;
    const SUMMARY_MIN_CHARS = 50;
    function summaryIsOwnRequest(it) {
      if (!it) return false;
      const kind = String((it && it.kind) || "");
      if (kind && kind !== "user") return false;      return String((it && it.text) || "").indexOf(SUM_TAG) >= 0;
    }
    function summaryTurnStart(it) {
      if (!it) return false;
      if (summaryIsOwnRequest(it)) return false;      const kind = String(it.kind || "");
      if (kind) return kind === "user";
      return String(it.who || it.name || "") === "user";    }
    function summaryLineOf(it) {
      const text = String((it && it.text) || "").replace(/\s+/g, " ").trim();
      if (!text) return "";
      const who = String((it && (it.who || it.name)) || "user");
      return (who + ": " + text).slice(0, 200);
    }
    function pickSummaryWindow(items) {
      const list = Array.isArray(items) ? items : [];
      const starts = [];
      for (let i = 0; i < list.length; i++) if (summaryTurnStart(list[i])) starts.push(i);
      const userTurns = starts.length;
      const from = userTurns > SUMMARY_WINDOW_TURNS ? starts[userTurns - SUMMARY_WINDOW_TURNS] : 0;
      const picked = [];
      let selfTurn = false;
      for (let i = from; i < list.length; i++) {
        const it = list[i];
        if (summaryIsOwnRequest(it)) { selfTurn = true; continue; }
        if (summaryTurnStart(it)) selfTurn = false;
        if (selfTurn) continue;
        const line = summaryLineOf(it);
        if (!line) continue;
        picked.push({ line, chars: String((list[i] && list[i].text) || "").trim().length });
      }
      const kept = picked.length > 40 ? picked.slice(picked.length - 40) : picked;
      const lines = [];
      let charCount = 0;
      for (const it of kept) { lines.push(it.line); charCount += it.chars; }
      return { lines, userTurns, charCount };    }
    function shouldSkipSummary(win) {
      const lines = Array.isArray(win && win.lines) ? win.lines : [];
      if (lines.length < SUMMARY_MIN_MESSAGES) return true;
      return Number(win && win.charCount) < SUMMARY_MIN_CHARS;
    }
    function summaryGateMessage(win) {
      const turns = Number(win && win.userTurns) || 0;
      const reason = turns < SUMMARY_MIN_TURNS ? "不足 " + SUMMARY_MIN_TURNS + " 轮对话" : "正文过短";
      return "当前窗口内没有可总结的新进展（" + reason + "），本次不发送";
    }
    function buildSummaryRequest(adminName, materialLines) {
      const name = String(adminName == null ? "" : adminName).trim();
      if (!name) throw new Error("buildSummaryRequest: 管理员名缺失，拒绝发出无点名请求");
      const lines = (Array.isArray(materialLines) ? materialLines : [])
        .map((l) => String(l == null ? "" : l).replace(/\s+/g, " ").trim().slice(0, 200))
        .filter((l) => l)
        .slice(0, 40);
      if (!lines.length) throw new Error("buildSummaryRequest: 素材为空，拒绝构造无素材请求");
    // Prompt wording is a behavioral contract; the fixture is generated without editing these strings.
    const SUM_PROMPT_HEAD =
      "【本群进展总结】你是本群的进展记录员。任务不是概括大家在聊什么，而是从附件素材里挑出**已经做完**的那一件可交付的事，写成一条待办条目。\n" +
      "\n" +
      "按这个顺序判断，不要跳步：\n" +
      "1. 先只认「已经做完」的事：修好了、补上了、上线了、跑过一轮没问题、重建完成、补进索引、通过回归测试——这些是已发生的结果。素材里后面的话纠正前面的话时，以后面那句为准：前面说过「效果过关」「改成某某样子」，后面又说「那东西其实没动、变的是别的东西」，就当那东西没做过，改去写后面那件真做完的。\n" +
      "2. 排除不算进展的：打算做、明天再看、延到之后、待验证、请假、值班、开会安排、报修杂务、闲聊、寒暄。它们在附件里出现过，也不进条目。\n" +
      "3. 先按「能不能交给人看」筛一遍，留下产出物：会务、行政、生活类的一律不取（会议纪要、值班、请假、报修这类都不算产出物），无论它们是打算做还是已经做完。剩下的产出物有多件时，再判断它们是不是同一件事：同一件事的完成链可以合写成一条（比如修好之后上线，顺带把文档同步更新了）；同一件事里的支线小改动不写（比如顺手把某个超时告警调短）；互不相干的多件事不许合写，只取素材里最先出现的那一件，其余不写。\n" +
      "4. 落笔时只写已经做完的动作：同一件事里做完的动作照写，还没做的下一步一律不写（明天再看、以后再说、待验证、明日验证这类都不写）。只有这件事除了「已经发版、验证还没做」之外没有任何完成证据时，才整件不写。\n" +
      "5. 一件做完的事都没有，就只回一行：- 无进展；素材里只有过程证据、没有对同一件事的白话叫法，也算没有可写的事，同样只回这一行。\n" +
      "\n" +
      "输出是一条最多两行的待办：第一行以 - 开头（连字符后面跟一个空格），写清这是哪件事、哪个东西（场景或对象）——要让没参与这段对话的人也读得出在说哪个东西；第二行另起一行，写这件事做成了什么、对谁有用（结果或影响）。最多两行，不要三行；一行能说清就只写一行，不要为了凑两行把一句话拆开。整条连 - 和换行一起不超过 50 字（换行算 1 个字）。用完整词收尾，不要半句。不要把一件拆成多条。措辞用附件里的说法，不加附件里没有的细节。写清楚做的是哪个东西：即使素材里那一轮用的是笼统的说法，只要它对这件东西有更具体的叫法（比如「配置面板」），就照那个具体叫法写，别换成更笼统的词（比如只写「面板」）。但代码目录名、文件名、类名（ask-replace、client.js、.bt-xxx 这类）不算「说法」，别拿它顶替做了什么：这件事是替换，就写清换掉了什么、换成了什么；是清理，就写清删了什么，有东西原样保留也写出来。任务编号、版本代号、线路名（patrol-0946、v7、dialogs 线、11 号稿、stage3 这类）也一样不算「说法」：它们最多当附带标注，不能当这条待办的主语或唯一指认。这一条按形态判、不按清单判，别只盯着下面这几个例子：主语段里出现以「壳」「稿」「线」结尾的短内部称呼（字母或数字打头、指某个界面壳/某号稿/某条线的那种叫法），或主语本身就是版本、编号（v 加数字、单词加连字符加数字、stage 加数字），都算内部称呼，不能拿来指认这件东西。主语要写成「这东西是干什么的」：让人读得出它是界面、脚本、面板、名单、报表、侧边栏还是导出功能，而不是只读得出它在团队里的代号。素材里对同一件东西另有白话叫法（按它是哪一类东西、干什么用来叫），就用白话叫法，编号能省就省；素材里只有代号、看不出它是干什么的，就按它做的事写，别把代号当名字。过程证据（签字、验收、通过评审、效果图、截图、哈希、回归、收口、留证这类）同样不算「说法」：最多当附带标注，不能当这条待办的主语或唯一指认——要写的是被改的东西和它可见的变化（哪个东西、变成什么样）；把这些过程词剥掉后读不出「改了什么」的，这一条就不写。\n" +
      "例子（错的不要学）：`- 验收通过，签字件已归档：相关改动已完成`——这条第一行以「验收」起头、写的是过程，读的人看不出改的是哪个东西。同一件事该写成：`- 搜索框提示改成随输入即时过滤，中文输入法不再丢字`。\n" +
      "硬约束：第一行不许以验收、签字、通过、效果图、回归、收口这类词起头。50 字装不下时，先保「哪件事、做成了什么」，长名字能省就省。不要写「上一条」「本条」「最终交付」「无需再调用工具」这类在说自己的话。除这一条待办外不要输出别的内容。\n" +
      "\n" +
      "附件（仅这些素材，禁止追忆附件之外的更早内容）：\n" +
      "```\n";
      return "@" + name + " " + SUM_PROMPT_HEAD + lines.join("\n") + "\n```\n";
    }
    function sumSleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

    async function onSummarize(menuNode) {
      if (summarizeInFlight) return;
      const isRoom = store.scopeKind === "room" && !!store.scope;
      if (!isRoom) {
        markSummarizeError("当前不是群聊房，无法总结本群进展");
        return;
      }
      const sessionId = isRoom ? store.scope : (store.scope || "");
      if (!sessionId) { markSummarizeError("总结失败：未定位到当前群会话"); return; }
      const clickScope = store.scope;
      const clickScopeKind = store.scopeKind;
      summarizeInFlight = true;
      applySummarizeVisualState();      const detail = { request: null, scope: store.scope, scopeKind: store.scopeKind, sessionId, at: Date.now() };

      try {
        let baseIds = new Set();
        let baseItems = null;
        if (isRoom) {
          baseItems = await readRoomChat(sessionId);
          if (baseItems) baseIds = new Set(baseItems.map((it) => String(it.id)));
        }
        const win = pickSummaryWindow(baseItems);
        if (win.userTurns < SUMMARY_MIN_TURNS || shouldSkipSummary(win)) {
          markSummarizeError(summaryGateMessage(win));
          return;
        }
        const material = summaryMaterialLines(win.lines, clickScope);
        const materialGrams = summaryGrams(material.join("\n"));
        const meta = await readRoomMeta(sessionId);
        if (!meta) { markSummarizeError("总结失败：取不到本群管理员（state 无 admin），未发送"); return; }
        const request = buildSummaryRequest(meta.adminName, win.lines);
        try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summarize", { detail: { ...detail, request } })); } catch (_) {}
        const ok = await postSummary(sessionId, request);
        if (ok) closePlusMenuNatively(menuNode);
        try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summarize-sent", { detail: { ok, sessionId, at: Date.now() } })); } catch (_) {}
        if (!ok) return;
        const POLL_MS = 1000;
        const STABLE_MS = 1200;
        const DEADLINE_MS = SUM_REPLY_DEADLINE_MS;
        const started = Date.now();
        let body = null;
        let runKey = "";
        let candKey = "";
        let candSince = 0;
        let candText = "";
        let candName = "";
        while (Date.now() - started < DEADLINE_MS) {
          await sumSleep(POLL_MS);
          const items = await readRoomChat(sessionId);
          if (!items) continue;          const fresh = items.filter((it) =>
            !baseIds.has(String(it.id)) && isAdminBodyItem(it) &&
            (!meta.adminId || it.botId === meta.adminId) &&
            !/admin-passed|管理员未回复|\[PASS\]/i.test(String(it.text || "")));
          if (fresh.length) {
            const firstFresh = fresh[0];
            const joined = String(firstFresh.text || "");
            const key = joined.replace(/\s+/g, "");
            const now = Date.now();
            if (key !== candKey) { candKey = key; candSince = now; candText = joined; candName = firstFresh.name; }
            else if (now - candSince >= STABLE_MS) {
              body = { text: candText, name: candName };
              runKey = String(firstFresh.id);              break;
            }
          } else {
            candKey = ""; candSince = 0; candText = ""; candName = "";
          }
        }
        if (!body) { markSummarizeError("总结失败：管理员在 180 秒内未回复"); return; }

        const texts = parseSummaryBody(body.text, materialGrams);
        if (!texts.length) {
          const reason = lastSummaryReject || "no-material-support";
          if (reason === "no-progress-declared") {
            showSummaryNotice("本群窗口内没有已完成的事项，本次不写入", "·");
            store.lastOutcome = "no-progress";
            try {
              document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-rejected", {
                detail: { reason, sessionId, at: Date.now() },
              }));
            } catch (_) {}
            return;
          }
          const msg = reason === "no-list-line"
            ? "总结未写入：管理员回复里没有可解析的列表条目"
            : reason === "too-short"
              ? "总结未写入：管理员回复太短，没有可落库的完整事项"
              : "总结未写入：管理员回复里的内容与本群窗口素材零重合，已被判据拦下";
          markSummarizeError(msg);
          store.lastOutcome = reason;
          try {
            document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-rejected", {
              detail: { reason, sessionId, at: Date.now() },
            }));
          } catch (_) {}
          return;
        }
        store.lastOutcome = "added";
        if (store.scope !== clickScope || store.scopeKind !== clickScopeKind) {
          markSummarizeError("已切换到别的房，本条总结未写入");
          return;
        }
        const rawBody = String(body.text || "");
        const squeezed = rawBody.replace(/\s+/g, "");
        const mdStripped = rawBody.replace(LIST_LEAD_STRIP_RE, "").replace(/\s+/g, "");
        const needles = [];
        const c1 = squeezed.slice(0, SUM_ANCHOR_NEEDLE_LEN);
        if (c1) needles.push(c1);
        const c2 = mdStripped.slice(0, SUM_ANCHOR_NEEDLE_LEN);
        if (c2 && c2 !== c1) needles.push(c2);
        const beforeIds = new Set(store.items.map((x) => String(x.id)));
        const saved = await mutateAndSave(makeSummaryItems(texts, body.name, needles, runKey, clickScope));
        if (saved) {
          const addedIds = store.items.filter((x) => !beforeIds.has(String(x.id))).map((x) => x.id);
          const addedSkipped = texts.length - addedIds.length;
          expandPanelToFirstAdded(addedIds);
          if (addedSkipped > 0) {
            showSummaryNotice("条目已存在，跳过 " + addedSkipped + " 条重复项", "·");
            try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-dedup-notice", { detail: { skipped: addedSkipped } })); } catch (_) {}
          }
        }
      } finally {
        summarizeInFlight = false;
        applySummarizeVisualState();      }
    }
    const SUMMARIZE_DISABLED = false;
    function injectAnchorMenuItems() {
      if (stopped || typeof document === "undefined") return;
      if (SUMMARIZE_DISABLED) return;      const menus = document.querySelectorAll(".bt-plus-menu");
      for (const menu of menus) {
        if (menu.hasAttribute("data-leaving")) continue;
        const existed = menu.querySelector("[" + MENU_ITEM_ATTR + "]");
        if (existed) { applySummarizeVisualState(); continue; }        const item = document.createElement("button");
        item.setAttribute("type", "button");
        item.setAttribute("role", "menuitem");
        item.setAttribute(MENU_ITEM_ATTR, "");
        item.__dtFibre = FIBRE;
        item.appendChild(lineIcon(SUMMARY_ICON_PATHS, 15));
        const label = document.createElement("span");
        label.className = "bt-menu-label";
        label.textContent = SUM_IDLE_LABEL;
        item.appendChild(label);
        item.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (summarizeInFlight) return;          onSummarize(menu);
        });
        menu.appendChild(item);
        applySummarizeVisualState();      }
    }
    function findTurnNodeByText(text) {
      const needle = String(text || "").replace(/\s+/g, "").trim();
      if (!needle) return null;
      const holders = Array.from(document.querySelectorAll("[data-chat-turn]"));
      for (const holder of holders) {
        if (holder.hasAttribute("hidden")) continue;
        if (holder.getBoundingClientRect().height <= 0) continue;
        const t = (holder.textContent || "").replace(/\s+/g, "").trim();
        if (t && t.indexOf(needle) !== -1) return holder;
      }
      return null;
    }
    function scrollToAnchor(text) {
      const node = findTurnNodeByText(text);
      if (node) {
        try { node.scrollIntoView({ behavior: "smooth", block: "center" }); }
        catch (_) { node.scrollIntoView(); }
        return { node, turn: node.getAttribute("data-chat-turn") };
      }
      return { node: null, turn: null };
    }
