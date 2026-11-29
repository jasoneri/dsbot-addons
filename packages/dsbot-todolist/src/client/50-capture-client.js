// @segment: 50-capture-client

    // ---- host calls -------------------------------------------------------

    function jsonPost(url, body, headers) {
      return fetch(url, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", ...(headers || {}) },
        body: JSON.stringify(body || {}),
      });
    }

    async function errorCode(res) {
      try {
        const data = await res.json();
        if (data && data.error) return " " + (data.error.code || data.error.message || "error");
      } catch (_) {}
      return "";
    }

    // One click → POST /capture. The host owns reading, model choice, the
    // bounded repair turn and the atomic write, so the browser stays thin.
    async function postCapture(scope, rescan) {
      const res = await jsonPost(
        CAPTURE_API + "?scope=" + encodeURIComponent(scope),
        rescan ? { rescan: true } : {},
        { [ACTOR_HEADER]: ACTOR }
      );
      if (!res.ok) throw new Error("记入待办失败 HTTP " + res.status + (await errorCode(res)));
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true) {
        const code = data && data.error ? (data.error.code || data.error.message) : "ok:false";
        throw new Error("记入待办失败 " + code);
      }
      return data;
    }

    // Record that a resume package was handed off. Failure is not fatal: the
    // message already left, and the counter is only provenance.
    async function postResumeMark(scope, id, requestId) {
      try {
        const res = await jsonPost(
          RESUME_MARK_API + "?scope=" + encodeURIComponent(scope),
          { id, requestId },
          { [ACTOR_HEADER]: ACTOR }
        );
        if (!res.ok) return null;
        const data = await res.json().catch(() => ({}));
        return data && data.ok ? (data.meta || null) : null;
      } catch (_) { return null; }
    }

    // The in-process send endpoint. mode:"queue" never interrupts a running
    // turn; requestId gives the host idempotent de-duplication.
    async function botSend(sessionId, text, requestId) {
      const res = await jsonPost(BOT_API, {
        endpoint: "send",
        payload: { sessionId, text, mode: "queue", requestId },
      });
      if (!res.ok) throw new Error("发送失败 HTTP " + res.status + (await errorCode(res)));
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true) {
        const code = data && data.error ? (data.error.code || data.error.message) : "ok:false";
        throw new Error("发送失败 " + code);
      }
      return data.value;
    }

    // ---- room admin resolution -------------------------------------------

    let roomStateCache = null;
    let roomStateAt = 0;
    const ROOM_STATE_TTL_MS = 30000;

    async function readBotState(force) {
      const fresh = roomStateCache && Date.now() - roomStateAt < ROOM_STATE_TTL_MS;
      if (fresh && !force) return roomStateCache;
      const res = await jsonPost(BOT_API, { endpoint: "state", payload: {} });
      if (!res.ok) throw new Error("读取群状态失败 HTTP " + res.status);
      const data = await res.json().catch(() => ({}));
      if (!data || data.ok !== true || !data.value) throw new Error("读取群状态失败");
      roomStateCache = data.value;
      roomStateAt = Date.now();
      return roomStateCache;
    }

    // Name of who a hand-off should address: the room's admin bot in a group,
    // the bot itself in a 1:1 chat. null when it cannot be resolved.
    async function resolveHandoffTarget(scope, kind) {
      const cached = roomAdminCache.get(scope);
      if (cached) return cached;
      let state;
      try { state = await readBotState(false); } catch (_) { return null; }
      const bots = Array.isArray(state.bots) ? state.bots : [];
      if (kind === "room") {
        const rooms = Array.isArray(state.rooms) ? state.rooms : [];
        const room = rooms.find(
          (r) => r && (String(r.id) === String(scope) || String(r.sessionId) === String(scope))
        );
        if (!room || room.admin == null) return null;
        const bot = bots.find((b) => b && String(b.id) === String(room.admin));
        const target = {
          adminId: String(room.admin),
          name: bot && bot.name ? String(bot.name) : "管理员",
          kind: "room",
          roomId: String(room.id),
          sessionId: room.sessionId ? String(room.sessionId) : "",
        };
        roomAdminCache.set(scope, target);
        return target;
      }
      const bot = bots.find((b) => b && String(b.id) === String(scope));
      if (!bot || !bot.name) return null;
      const target = { adminId: String(scope), name: String(bot.name), kind: "bot" };
      roomAdminCache.set(scope, target);
      return target;
    }

    // ---- resume package --------------------------------------------------

    const RESUME_MAX_LINES = 6;

    function ctxList(value, cap) {
      if (!Array.isArray(value)) return [];
      return value
        .map((entry) => String(entry == null ? "" : entry).trim())
        .filter((entry) => entry)
        .slice(0, cap);
    }

    // Typed hand-off: goal, where it stopped, what is already done (so it is
    // not repeated), the blocker, constraints and artifacts, then the first
    // step. The instruction to re-check the live room keeps an old snapshot
    // from being trusted blindly.
    function buildResumePackage(item, context, target, extra) {
      const snap = context || {};
      const meta = snap.meta || {};
      const lines = [];
      const who = target && target.name ? "@" + target.name + " " : "";
      lines.push(who + "【恢复推进待办】" + String(item.text || ""));
      if (snap.goal) lines.push("目标：" + snap.goal);
      if (snap.currentState) lines.push("挂起时进度：" + snap.currentState);
      const done = ctxList(snap.completed, 5);
      if (done.length) lines.push("已完成（勿重复）：" + done.join("；"));
      if (snap.blocker) lines.push("当时卡点/待决：" + snap.blocker);
      const constraints = ctxList(snap.constraints, 4);
      if (constraints.length) lines.push("约束与避坑：" + constraints.join("；"));
      const artifacts = ctxList(snap.artifacts, 6);
      if (artifacts.length) lines.push("关联产物：" + artifacts.join("；"));
      if (snap.nextAction) lines.push("建议第一步：" + snap.nextAction);
      const note = String(extra == null ? "" : extra).trim();
      if (note) lines.push("补充：" + note);
      lines.push("先核对群内最新现场，勿盲信旧快照；卡点需拍板就直接列选项，否则从建议第一步开始推进。");
      return lines.slice(0, RESUME_MAX_LINES + 8).join("\n");
    }

    // A hand-written 50-character todo has no snapshot; keep the package light.
    function buildPlainResumePackage(item, target, extra) {
      const who = target && target.name ? "@" + target.name + " " : "";
      const lines = [who + "【推进待办】" + String(item.text || "")];
      const note = String(extra == null ? "" : extra).trim();
      if (note) lines.push("补充：" + note);
      lines.push("先核对群内最新上下文，然后接着推进这一条。");
      return lines.join("\n");
    }

    const resumeTargetCache = new Map();

    function resumePackageFor(item, extra) {
      const context = store.contexts[String(item.id)] || null;
      const target = resumeTargetCache.get(String(item.id)) || null;
      return context
        ? buildResumePackage(item, context, target, extra)
        : buildPlainResumePackage(item, target, extra);
    }

    // Cross-room guard: a snapshot remembers the room it came from. Sending it
    // into a different room would be a mis-delivery, so it is blocked outright.
    function resumeRoomMismatch(item) {
      const context = store.contexts[String(item.id)];
      if (!context) return null;
      const evidence = context.evidence || {};
      const roomId = evidence.roomId || context.roomId || null;
      if (roomId == null) return null;
      if (String(roomId) === String(store.scope)) return null;
      const cached = roomAdminCache.get(store.scope);
      if (cached && (String(roomId) === String(cached.roomId) || String(roomId) === String(cached.sessionId))) {
        return null;
      }
      return String(roomId);
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (_) {}
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return ok;
      } catch (_) { return false; }
    }

    // ---- jump to source --------------------------------------------------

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
    // Server-persisted anchors are tried first, then the todo text itself.
    function jumpToItemSource(item) {
      const context = store.contexts[String(item.id)] || null;
      const needles = context && context.meta && Array.isArray(context.meta.anchorNeedles)
        ? context.meta.anchorNeedles
        : [];
      for (const needle of needles) {
        const hit = scrollToAnchor(needle);
        if (hit.turn != null) return hit;
      }
      return scrollToAnchor(item.text);
    }
