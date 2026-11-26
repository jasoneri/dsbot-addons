/*
 * Browser integration for group forking, merging, and lineage navigation.
 *
 * All data comes from the plugin's authenticated HTTP routes. The client never
 * writes host state files or session event streams. It augments the existing
 * context menu and settings surfaces without replacing native host controls.
 */
window.__ModuleLoader__.load({
  id: "dsbot-group-tree",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const ReactDOM = require("react-dom");
    const h = React.createElement;
    const { useState, useSyncExternalStore } = React;

    // Cordis service names; package-level client inject entries control loading.
    const inject = ["slots", "uiWorkspace", "sessions"];

    // Components cannot access apply()'s context, so share the required services
    // through the factory closure without assuming optional shims provide them.
    let services = { uiWorkspace: null, sessions: null };

    // Cancel navigation timers during lifecycle cleanup and hot reloads.
    const navDisposers = new Set();

    // Navigation retry bounds.
    const NAV_SETTLE_MS = 20000;
    const NAV_MISSING_GRACE_MS = 8000;
    const NAV_RETRY_MS = 250;

    // Distinguish unavailable, incomplete, and complete tree responses. Reported
    // failure signals always take precedence over a positive completeness flag.
    const notReady = () => ({
      ready: false, hasParent: false, parentRoomId: null, parentName: null, groups: [],
      groupsComplete: false, partial: false, counts: null, reason: "",
      direction: "leaf-to-root", leafRoomId: null, rootRoomId: null, layerCount: 0,
      mergeOrder: [], mergeSteps: [],
    });

    // Use reported counts without treating absent data as an empty lineage.
    function treeCompleteness(data) {
      const d = data && typeof data === "object" ? data : {};
      const num = (v) => (typeof v === "number" && isFinite(v) ? v : 0);
      const counts = {
        inspected: num(d.inspected),
        failed: num(d.failed),
        skipped: num(d.skipped),
        total: num(d.total),
        truncated: !!d.truncated,
      };
      const incomplete = d.groupsComplete === false
        || d.partial === true
        || d.ok === false
        || counts.failed > 0
        || counts.skipped > 0
        || counts.truncated;
      return { groupsComplete: !incomplete, partial: incomplete, counts };
    }

    // Keep incomplete-result explanations grounded in reported measurements.
    function incompleteWhy(counts) {
      const c = counts || {};
      const bits = ["已读 " + c.inspected + " / 共 " + c.total + " 个会话"];
      if (c.failed) bits.push("读取失败 " + c.failed + " 个");
      if (c.skipped) bits.push("未读 " + c.skipped + " 个");
      if (c.truncated) bits.push("会话数超过单次读取上限");
      return "这次只拿到部分血缘记录，不能当成完整清单（" + bits.join("，") +
        "）。等读取完整后再判断有没有子群；重开设置页会重新查询。";
    }

    // Use POST for the host contract; retain a GET fallback for older hosts.
    async function treeRequest(roomId, method) {
      const url = "/api/dsbot-group-tree/tree" +
        (method === "GET" ? "?roomId=" + encodeURIComponent(roomId || "") : "");
      const opts = method === "GET"
        ? { method: "GET" }
        : { method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ roomId: roomId || null }) };
      return fetch(url, opts);
    }

    async function fetchTree(roomId) {
      let res;
      try { res = await treeRequest(roomId, "POST"); } catch { res = null; }
      if (!res || !res.ok) {
        try { res = await treeRequest(roomId, "GET"); } catch { res = null; }
      }
      if (!res || !res.ok) return notReady();
      const data = await res.json().catch(() => ({}));
      if (data.implemented === false) return notReady();
      // Preserve partial responses for the UI; reject other business failures.
      if (data.ok === false && data.partial !== true) return notReady();
      return normalizeTree(data, roomId);
    }

    // Accept documented lineage fields and legacy node arrays without inferring
    // relationships that are absent from the response.
    function normalizeTree(data, roomId) {
      let hasParent = typeof data.hasParent === "boolean" ? data.hasParent : false;
      let parentRoomId = typeof data.parentRoomId === "string" && data.parentRoomId
        ? data.parentRoomId : null;
      let parentName = typeof data.parentName === "string" && data.parentName
        ? data.parentName : null;
      if (parentRoomId) hasParent = true;
      if (!hasParent && Array.isArray(data.parents) && data.parents.length) {
        hasParent = true;
        const p = data.parents[0];
        if (p && typeof p === "object") {
          parentRoomId = p.parentRoomId || p.id || parentRoomId;
          parentName = p.parentName || p.name || parentName;
        }
      }
      const nodes = Array.isArray(data.groups) ? data.groups
        : Array.isArray(data.nodes) ? data.nodes
        : Array.isArray(data.tree) ? data.tree : [];
      const groups = [];
      for (const n of nodes) {
        if (!n || typeof n !== "object") continue;
        const id = n.childRoomId || n.id || n.roomId || "";
        const pr = n.parentRoomId || null;
        if (!hasParent && pr && (id === roomId || n.childRoomId === roomId)) {
          hasParent = true;
          parentRoomId = pr;
          parentName = n.parentName || parentName;
        }
        groups.push({
          id: id,
          name: n.childName || n.name || n.roomName || id,
          forkedAt: n.forkedAt || null,
          pending: Number(n.pending ?? n.pendingCount ?? 0) || 0,
          conflicts: Number(n.conflicts ?? n.conflictCount ?? 0) || 0,
          parentRoomId: pr,
        });
      }
      const completeness = treeCompleteness(data);
      return {
        ready: true, hasParent, parentRoomId, parentName, groups,
        groupsComplete: completeness.groupsComplete,
        partial: completeness.partial,
        counts: completeness.counts,
        reason: completeness.groupsComplete ? "" : incompleteWhy(completeness.counts),
        direction: typeof data.direction === "string" ? data.direction : "leaf-to-root",
        leafRoomId: typeof data.leafRoomId === "string" ? data.leafRoomId : null,
        rootRoomId: typeof data.rootRoomId === "string" ? data.rootRoomId : null,
        layerCount: Number(data.layerCount) || 0,
        mergeOrder: Array.isArray(data.mergeOrder) ? data.mergeOrder : [],
        mergeSteps: Array.isArray(data.mergeSteps) ? data.mergeSteps : [],
      };
    }

    // Align the server's leaf-to-root merge plan with dialog rows. The root is a
    // terminal destination, not a write operation.
    function mergePlan(tree) {
      const order = Array.isArray(tree.mergeOrder) ? tree.mergeOrder : [];
      const steps = Array.isArray(tree.mergeSteps) ? tree.mergeSteps : [];
      const rows = [];
      if (order.length) {
        let si = 0;
        for (let i = 0; i < order.length; i++) {
          const item = order[i] || {};
          const isRoot = item.action === "root" || !item.parentRoomId;
          const step = isRoot ? null : (steps[si] || null);
          if (step) si += 1;
          const from = item.name || item.roomId ||
                       (step && (step.fromName || step.fromRoomId)) || "子群聊";
          const to = item.parentName || item.parentRoomId ||
                     (step && (step.toName || step.toRoomId)) || "父群聊";
          rows.push({
            index: i, action: isRoot ? "root" : "merge",
            text: isRoot ? "最终汇入「" + from + "」" : "「" + from + "」汇入「" + to + "」",
            fromRoomId: step && step.fromRoomId ? step.fromRoomId : "",
            toRoomId: step && step.toRoomId ? step.toRoomId : "",
          });
        }
      } else {
        for (let i = 0; i < steps.length; i++) {
          const step = steps[i] || {};
          rows.push({
            index: i, action: "merge",
            text: "「" + (step.fromName || step.fromRoomId) + "」汇入「" +
                  (step.toName || step.toRoomId) + "」",
            fromRoomId: step.fromRoomId || "", toRoomId: step.toRoomId || "",
          });
        }
        if (tree.rootRoomId) {
          rows.push({ index: rows.length, action: "root",
            text: "最终汇入「" + tree.rootRoomId + "」", fromRoomId: "", toRoomId: "" });
        }
      }
      // Fall back to a direct parent only when no explicit merge steps exist.
      if (!rows.length && tree.parentRoomId) {
        rows.push({
          index: 0, action: "merge",
          text: "「" + (tree.leafRoomId || "子群聊") + "」汇入「" +
                (tree.parentName || tree.parentRoomId) + "」",
          fromRoomId: tree.leafRoomId || "", toRoomId: tree.parentRoomId,
        });
      }
      const writes = rows.filter((r) => r.action === "merge" && r.fromRoomId && r.toRoomId);
      return { rows, writes, total: writes.length };
    }
    function snapshotOf() {
      try {
        const l = services.sessions && services.sessions.list;
        return l && typeof l.getSnapshot === "function" ? l.getSnapshot() : null;
      } catch { return null; }
    }
    function activeRoomId() {
      const snap = snapshotOf();
      const byId = snap && snap.byId ? snap.byId : {};
      for (const id of Object.keys(byId)) {
        const s = byId[id];
        if (s && s.retainedBy && (s.retainedBy.mainView ?? 0) > 0) return id;
      }
      return null;
    }
    // The active panel row supplies a room id; mainView otherwise exposes only
    // the retained session id, so the room-specific tree route needs the DOM id.
    function activePanelRoomId() {
      try {
        const row = document.querySelector('.bt-row[aria-current="page"][data-room-id]');
        const id = row && row.getAttribute("data-room-id");
        if (id) return id;
      } catch { /* The host DOM is not ready. */ }
      return activeRoomId() || "";
    }
    const isShown = (room) => {
      const snap = snapshotOf();
      const s = snap && snap.byId ? snap.byId[room] : undefined;
      return !!s && (s.retainedBy?.mainView ?? 0) > 0;
    };
    const isKnown = (room) => {
      const snap = snapshotOf();
      return !!snap && !!snap.byId && snap.byId[room] !== undefined;
    };
    const listReady = () => {
      const snap = snapshotOf();
      return !!snap && !!snap.byId && Object.keys(snap.byId).length > 0;
    };

    // Wait for a newly created session to appear before opening it. Stop when it
    // is visible or after the settle/grace limits; all timers share one cleanup.
    function openRoom(room) {
      const { uiWorkspace, sessions } = services;
      if (!uiWorkspace || typeof uiWorkspace.openSession !== "function") return;
      const start = Date.now();
      let readyAt;
      let timer = null;
      let done = false;
      let dispose = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        if (dispose) navDisposers.delete(dispose);
      };
      const attempt = () => {
        if (done) return;
        try {
          if (isShown(room)) return finish();
          if (Date.now() - start > NAV_SETTLE_MS) return finish();
          if (readyAt === undefined && listReady()) readyAt = Date.now();
          if (!isKnown(room) && readyAt !== undefined &&
              Date.now() - readyAt > NAV_MISSING_GRACE_MS) return finish();
          if (!isKnown(room) && sessions && typeof sessions.refresh === "function") {
            void Promise.resolve(sessions.refresh()).catch(() => {});
          }
          uiWorkspace.openSession(room);
        } catch { /* Retry until the settle deadline if a service is not ready. */ }
        if (!done) timer = setTimeout(attempt, NAV_RETRY_MS);
      };
      dispose = () => finish();
      navDisposers.add(dispose);
      timer = setTimeout(attempt, 0);
    }

    // Consume ?room= links once. Strip the query before navigation so a refresh
    // cannot replay it; invalid targets expire through the same grace period.
    const ROOM_QUERY = "room";
    function readRoom() {
      try {
        const room = new URLSearchParams(window.location.search).get(ROOM_QUERY);
        if (typeof room !== "string") return null;
        const trimmed = room.trim();
        return trimmed || null;
      } catch { return null; }
    }
    function stripRoom() {
      try {
        const url = new URL(window.location.href);
        if (!url.searchParams.has(ROOM_QUERY)) return;
        url.searchParams.delete(ROOM_QUERY);
        const search = url.searchParams.toString();
        window.history.replaceState(
          window.history.state, "",
          url.pathname + (search ? "?" + search : "") + url.hash
        );
      } catch { /* Retain the query if history replacement is unavailable. */ }
    }

    // Share the popup store between native listeners, observers, and React.
    const listeners = new Set();
    let store = { popup: null };
    const setStore = (patch) => {
      store = Object.assign({}, store, patch);
      for (const fn of Array.from(listeners)) fn(store);
    };
    const subscribe = (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    };
    const useTreeState = () =>
      useSyncExternalStore(subscribe, () => store, () => store);

    // Return focus to the originating menu item, its replacement, or the room row.
    // The native menu unmounts after its exit transition, so use ordered fallbacks.
    let popupTrigger = null;
    function restorePopupFocus(t) {
      const focus = (el) => {
        if (!el || !el.isConnected || el.disabled) return false;
        el.focus({ preventScroll: true });
        return document.activeElement === el;
      };
      if (focus(t.el)) return;
      const item = document.querySelector(
        '.bt-menu:not([data-leaving]) [data-bt-tree="' + t.kind + '"]');
      if (focus(item)) return;
      const rows = document.querySelectorAll('.bt-row[data-room-id]');
      for (const row of rows) {
        if (row.getAttribute('data-room-id') === t.roomId && focus(row)) return;
      }
    }
    function closePopup() {
      const t = popupTrigger;
      popupTrigger = null;
      setStore({ popup: null });
      // Restore focus after React unmounts the dialog.
      if (t) setTimeout(() => restorePopupFocus(t), 0);
    }
    // Dialogs for creating a child room and merging ancestry from leaf to root.
    // Keep the close icon consistent with the host's small line icons.
    function closeSvg() {
      return h("svg", {
        width: 15, height: 15, viewBox: "0 0 20 20", fill: "none",
        stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": "true",
      }, h("path", { d: "M5 5l10 10M15 5L5 15" }));
    }

    // Focus the actual input or action after the native menu finishes closing.
    function focusPopup(kind) {
      const layer = document.querySelector('[data-bt-tree-layer="popup"]');
      const dialog = layer && layer.querySelector('[role="dialog"]');
      if (!dialog) return;
      let target = kind === "merge"
        ? dialog.querySelector('[data-bt-tree-confirm]')
        : dialog.querySelector('#bt-tree-goal');
      if (!target || target.disabled) target = dialog.querySelector('button:not([disabled])');
      if (target) target.focus({ preventScroll: true });
    }

    function GroupTreePopup({ popup, onClose }) {
      const [text, setText] = useState("");
      const [result, setResult] = useState(null);
      const [pending, setPending] = useState(false);
      // Merge progress is indexed by mergeOrder; null means not started.
      const [mergeProgress, setMergeProgress] = useState(null);
      const [mergeRunning, setMergeRunning] = useState(false);
      const [mergeDone, setMergeDone] = useState(false);
      const [mergeFail, setMergeFail] = useState("");

      const isMerge = popup.kind === "merge";

      // Require an explicit success receipt with a child room id. HTTP 200 alone
      // is insufficient because business failures use the same transport status.
      const accept = async () => {
        const goal = text.trim();
        if (!goal || pending) return;
        setPending(true);
        setResult(null);
        let navigateTo = null;
        try {
          const res = await fetch("/api/dsbot-group-tree/fork", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ parentRoomId: popup.roomId, prompt: goal }),
          });
          const data = await res.json().catch(() => ({}));
          const placeholder = data.implemented === false;
          const submitted = res.ok && data.ok !== false && !placeholder &&
            typeof data.childRoomId === "string" && !!data.childRoomId;
          if (submitted) {
            // Navigate immediately on success instead of rendering a receipt.
            navigateTo = data.childRoomId;
          } else {
            const reason = data.message
              ? data.message
              : placeholder
                ? "服务端返回 implemented=false" + (data.implemented === false ? "（未实现）" : "")
                : "HTTP " + res.status;
            setResult("提交没成功，目标没送出去：" + reason);
          }
        } catch (err) {
          setResult("提交没成功，目标没送出去：" + err.message);
        } finally {
          setPending(false);
          if (navigateTo) {
            // Do not restore focus to the old room after successful navigation.
            popupTrigger = null;
            closePopup();
            // Let the host's existing pointer handler close the navigation drawer.
            document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
            openRoom(navigateTo);
          }
        }
      };

      const scrim = h("div", {
        className: "bt-tree-sheet-scrim", "data-bt-tree-scrim": "", "aria-hidden": "true", onMouseDown: onClose,
      });

      if (isMerge) {
        const tree = popup.tree || notReady();
        const plan = mergePlan(tree);
        const total = plan.total;
        const progressOf = (i) => {
          if (mergeProgress && mergeProgress[i]) return mergeProgress[i];
          return plan.rows[i].action === "root" ? "终点" : "待开始";
        };
        const startMerge = async () => {
          if (mergeRunning || mergeDone || !plan.writes.length) return;
          setMergeRunning(true);
          setMergeFail("");
          const progress = plan.rows.map((r) => r.action === "root" ? "终点" : "待开始");
          setMergeProgress(progress.slice());
          let n = 0;
          for (const row of plan.writes) {
            n += 1;
            const label = "第 " + n + "/" + total + " 层 · ";
            progress[row.index] = label + "正在汇入";
            setMergeProgress(progress.slice());
            const payload = { childRoomId: row.fromRoomId, parentRoomId: row.toRoomId };
            try {
              const pre = await fetch("/api/dsbot-group-tree/merge", {
                method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ ...payload, apply: false }),
              });
              const preData = await pre.json().catch(() => ({}));
              if (!pre.ok || preData.ok === false || preData.preview !== true) {
                throw new Error((preData.error && preData.error.message) ||
                                preData.message || ("预检 HTTP " + pre.status));
              }
              const go = await fetch("/api/dsbot-group-tree/merge", {
                method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ ...payload, apply: true }),
              });
              const goData = await go.json().catch(() => ({}));
              if (!go.ok || goData.ok === false || goData.applied !== true) {
                throw new Error((goData.error && goData.error.message) ||
                                goData.message || ("汇入 HTTP " + go.status));
              }
              progress[row.index] = label + "已核对";
              setMergeProgress(progress.slice());
            } catch (err) {
              progress[row.index] = label + "失败";
              setMergeProgress(progress.slice());
              setMergeFail("第 " + n + " 层汇入失败：" +
                           (err && err.message ? err.message : String(err)));
              setMergeRunning(false);
              return;
            }
          }
          setMergeDone(true);
          setMergeRunning(false);
        };
        return h(
          "div", { className: "bt-tree-sheet-layer", "data-bt-tree-layer": "popup",
                   "data-bt-tree-kind": "merge" },
          scrim,
          h("div", { className: "bt-tree-sheet", "data-bt-tree-sheet": "merge",
                     role: "dialog", "aria-modal": "true", "aria-label": "汇入子群" },
            h("div", { className: "bt-tree-sheet-head" },
              h("h2", { className: "bt-tree-sheet-title" }, "汇入子群"),
              h("span", { className: "bt-tree-sheet-head-gap" }),
              h("button", { type: "button", className: "bt-tree-sheet-close",
                            "aria-label": "关闭汇入子群弹层", onClick: onClose }, closeSvg())),
            h("ol", { className: "bt-tree-sheet-body", "data-bt-tree-steps": "" },
              ...plan.rows.map((row) => h("li", {
                key: row.index, className: "bt-tree-sheet-step",
                "data-bt-tree-step": "", "data-bt-tree-step-index": String(row.index),
                "data-bt-tree-step-action": row.action,
                "data-bt-tree-step-from": row.fromRoomId,
                "data-bt-tree-step-to": row.toRoomId,
              },
                h("span", { className: "bt-tree-sheet-step-copy" }, row.text),
                h("span", { className: "bt-tree-sheet-step-go", "aria-live": "polite" },
                  progressOf(row.index)))),
              mergeFail
                ? h("li", { className: "bt-tree-sheet-step", "data-bt-tree-merge-fail": "",
                            role: "status", "aria-live": "assertive" },
                    h("span", { className: "bt-tree-sheet-step-copy" }, "⚠ " + mergeFail))
                : null),
            h("div", { className: "bt-tree-sheet-foot" },
              h("button", { type: "button", className: "bt-tree-sheet-btn", "data-bt-tree-btn-soft": "", onClick: onClose }, "取消"),
              h("button", { type: "button", className: "bt-tree-sheet-btn bt-tree-sheet-btn-primary",
                            "data-bt-tree-confirm": "",
                            disabled: mergeRunning || mergeDone || !plan.writes.length,
                            onClick: startMerge },
                mergeDone ? "已汇入" : mergeRunning ? "汇入中…" : "开始汇入"))
          )
        );
      }

      return h(
        "div", { className: "bt-tree-sheet-layer", "data-bt-tree-layer": "popup",
                 "data-bt-tree-kind": "fork" },
        scrim,
        h("div", { className: "bt-tree-sheet", role: "dialog", "aria-modal": "true",
                   "aria-label": "切出子群聊" },
          h("div", { className: "bt-tree-sheet-head" },
            h("h2", { className: "bt-tree-sheet-title" }, "切出子群聊"),
            h("span", { className: "bt-tree-sheet-head-gap" }),
            h("button", { type: "button", className: "bt-tree-sheet-close",
                          "aria-label": "关闭切出子群聊弹层", onClick: onClose }, closeSvg())),
          h("div", { className: "bt-tree-sheet-body" },
            h("label", { className: "bt-set-row bt-bs-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "从「" + popup.roomName + "」切出子群聊"),
                h("span", { className: "bt-set-hint" }, "先写下这次的目标，它会作为子群的说明。"))),
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "目标"),
                h("textarea", {
                  id: "bt-tree-goal", className: "bt-bs-input bt-bs-area", value: text, rows: 4,
                  placeholder: "例如：专门查 comfy 崩溃",
                  onChange: (event) => setText(event.target.value),
                }))),
            // Successful forks navigate away; only failures render a result.
            result
              ? h("span", { className: "bt-note bt-danger", role: "status", "aria-live": "polite",
                            "data-bt-tree-result": "fail" }, "⚠ " + result)
              : null),
          h("div", { className: "bt-tree-sheet-foot" },
            h("button", { type: "button", className: "bt-tree-sheet-btn", "data-bt-tree-btn-soft": "", onClick: onClose }, "取消"),
            h("button", { type: "button", className: "bt-tree-sheet-btn bt-tree-sheet-btn-primary",
                          "data-bt-tree-accept": "", disabled: pending, onClick: accept },
              pending ? "提交中…" : "新建子群聊"))
        )
      );
    }

    function GroupTreeRoot() {
      const state = useTreeState();
      return ReactDOM.createPortal(
        h(React.Fragment, null,
          state.popup
            ? h(GroupTreePopup, { popup: state.popup, onClose: closePopup })
            : null),
        document.body
      );
    }
    // Settings cards share the observer registered by apply().
    const SETTINGS_MOUNTS = [".bt-settings-form", ".bt-drawer-body.bt-set-body"];

    // Reuse native setting classes rather than duplicating their row styling.
    function makeSection(kind, title, roomId) {
      const sec = document.createElement("section");
      sec.className = "bt-set-section";
      sec.setAttribute("data-bot-tree-section", kind);
      sec.setAttribute("data-bt-tree-room", roomId || "");
      const h3 = document.createElement("h3");
      h3.textContent = title;
      const card = document.createElement("div");
      card.className = "bt-set-card";
      card.setAttribute("data-bt-tree-card", "");
      sec.appendChild(h3);
      sec.appendChild(card);
      return { sec, card };
    }
    // Render a card only when the response contains child rooms.
    function renderTreeSections(host, roomId, tree) {
      const groups = tree.groups || [];
      // Mount beside the native .bt-bs sections, not on the outer container.
      const mount = host.querySelector(".bt-bs") || host;
      if (groups.length === 0) return;

      const treeCard = makeSection("tree", "子群聊", roomId);
      // Native hint and row classes supply spacing, hover, and text decoration.
      const lede = document.createElement("div");
      lede.className = "bt-set-hint";
      lede.setAttribute("data-bt-tree-lede", "");
      lede.textContent = "本群有 " + groups.length + " 个子群聊。";
      treeCard.card.appendChild(lede);
      for (const g of groups) {
        // Identify navigation through data attributes, leaving native classes intact.
        const link = document.createElement("a");
        link.className = "bt-set-row bt-bs-row";
        link.title = g.name; // Expose full names when labels are ellipsized.
        const copy = document.createElement("span");
        copy.className = "bt-set-copy";
        const label = document.createElement("span");
        label.className = "bt-bs-label";
        label.textContent = g.name;
        copy.appendChild(label);
        link.appendChild(copy);
        const go = document.createElement("span");
        go.className = "bt-tree-set-go";
        go.setAttribute("aria-hidden", "true");
        go.textContent = "›";
        link.appendChild(go);
        link.href = "?room=" + encodeURIComponent(g.id);
        link.setAttribute("data-bt-tree-jump", g.id);
        treeCard.card.appendChild(link);
      }
      mount.appendChild(treeCard.sec);
    }

    function augmentSettings() {
      const roomId = activeRoomId() || "";
      const states = augmentSettings._states;      // Mount key -> response state.
      const rendered = augmentSettings._rendered;  // Mount node -> render version.
      const now = Date.now();
      for (const sel of SETTINGS_MOUNTS) {
        // Relocate the current mount on every pass; host rerenders replace nodes.
        const hosts = Array.from(document.querySelectorAll(sel))
          .filter((h) => h.querySelector(".bt-set-section"));
        if (hosts.length === 0) continue;

        const key = sel + "|" + roomId;
        let state = states.get(key);
        if (!state) {
          // No placeholder card is mounted before a response arrives.
          state = { rev: 0, tree: notReady(), queriedAt: 0, fetching: false };
          states.set(key, state);
        }
        // Throttle each mount key and allow only one request at a time.
        if (!state.fetching && now - state.queriedAt > 5000) {
          state.fetching = true;
          state.queriedAt = now;
          fetchTree(roomId).then((tree) => {
            state.fetching = false;
            state.tree = tree;
            state.rev += 1;
            augmentSettings();                    // Reconcile as soon as data arrives.
          }).catch(() => {
            state.fetching = false;
            state.tree = notReady();             // Do not render a card after failure.
            state.rev += 1;
            augmentSettings();
          });
        }
        for (const h of hosts) {
          // Track cleanup at the actual mount, which the host may replace.
          const mount = h.querySelector(".bt-bs") || h;
          const own = Array.from(mount.children)
            .filter((n) => n.hasAttribute && n.hasAttribute("data-bot-tree-section"));
          const mark = rendered.get(mount);
          const expected = (state.tree.groups || []).length > 0 ? 1 : 0;
          // Skip rendering when the mount, room, response, and card count match.
          if (mark && mark.key === key && mark.rev === state.rev && own.length === expected) continue;
          for (const n of own) n.remove();
          renderTreeSections(h, roomId, state.tree);
          rendered.set(mount, { key: key, rev: state.rev });
        }
      }
    }
    augmentSettings._states = new Map();       // Mount key -> response state.
    augmentSettings._rendered = new WeakMap(); // Mount node -> render version.
    // The lineage panel mounts only plugin-owned nodes inside the native panel.
    // Ancestors come from mergeOrder; descendants are fetched breadth-first with
    // explicit node and depth limits. SQLite remains the sole lineage source.
    const GT_MAX_NODES = 64;      // Maximum number of lineage nodes per render.
    const GT_MAX_DEPTH = 16;      // Maximum descendant depth.
    const GT_REFRESH_MS = 30000;  // Refresh interval while the panel is visible.
    const PANEL_MOUNT = ".bt-panel-view";

    // Prefer the host-rendered sidebar title, then response names, then ids.
    function roomTitle(roomId) {
      try {
        const rows = document.querySelectorAll(".bt-row[data-room-id]");
        for (const row of rows) {
          if (row.getAttribute("data-room-id") !== roomId) continue;
          const title = row.querySelector(".bt-row-title");
          const text = ((title && title.textContent) || row.getAttribute("title") || "").trim();
          if (text) return text;
        }
      } catch { /* Fall back to response names or ids while the DOM is unavailable. */ }
      return "";
    }

    // Build ancestors, self, and descendants from measured tree responses.
    async function buildLineageModel(roomId) {
      const root = await fetchTree(roomId);
      if (!root || !root.ready) return null;
      const names = new Map();
      const nameOf = (id, fallback) => {
        const hit = names.get(id);
        if (hit) return hit;
        const title = roomTitle(id);
        const value = fallback || title || id;
        names.set(id, value);
        return value;
      };
      const order = Array.isArray(root.mergeOrder) ? root.mergeOrder : [];
      const chain = [];
      for (const item of order) {
        const id = item && typeof item.roomId === "string" ? item.roomId : "";
        if (!id) continue;
        chain.push({ id, name: nameOf(id, item.name) });
      }
      // Remove the queried leaf; the remaining mergeOrder entries are ancestors.
      let selfName = "";
      if (chain.length && chain[0].id === roomId) {
        selfName = chain[0].name;
        chain.shift();
      }
      if (!selfName) selfName = nameOf(roomId, "");
      const ancestors = chain.slice().reverse();

      const childrenOf = new Map();
      const toNode = (g) => {
        if (!g || !g.id) return null;
        const name = nameOf(g.id, g.name);
        names.set(g.id, name);
        return { id: g.id, name };
      };
      childrenOf.set(roomId, (root.groups || []).map(toNode).filter(Boolean));

      // Fetch each deeper descendant level from the same lineage endpoint.
      const visited = new Set([roomId]);
      let frontier = [roomId];
      let truncated = false;
      for (let depth = 1; depth <= GT_MAX_DEPTH && frontier.length; depth += 1) {
        const next = [];
        for (const parentId of frontier) {
          if (parentId !== roomId) {
            const node = await fetchTree(parentId);
            const groups = node && node.ready ? (node.groups || []).map(toNode).filter(Boolean) : [];
            childrenOf.set(parentId, groups);
          }
          for (const child of childrenOf.get(parentId) || []) {
            if (visited.has(child.id)) continue;
            if (visited.size >= GT_MAX_NODES) { truncated = true; break; }
            visited.add(child.id);
            next.push(child.id);
          }
        }
        frontier = truncated ? [] : next;
      }
      if (frontier.length) truncated = true;

      const buildSub = (id, depth) => {
        const node = { id, name: nameOf(id, ""), role: "descendant", children: [] };
        if (depth >= GT_MAX_DEPTH) return node;
        for (const child of childrenOf.get(id) || []) {
          node.children.push(buildSub(child.id, depth + 1));
        }
        return node;
      };
      const self = { id: roomId, name: selfName, role: "self", children: [] };
      for (const child of childrenOf.get(roomId) || []) {
        self.children.push(buildSub(child.id, 1));
      }
      let top = self;
      for (let i = ancestors.length - 1; i >= 0; i -= 1) {
        top = { id: ancestors[i].id, name: ancestors[i].name, role: "ancestor", children: [top] };
      }
      return {
        roomId,
        root: top,
        counts: {
          ancestors: ancestors.length,
          descendants: Math.max(0, visited.size - 1),
          nodes: ancestors.length + visited.size,
        },
        truncated,
        // Preserve backend completeness signals for display, not graph inference.
        partial: root.partial === true || root.groupsComplete === false,
      };
    }

    // Encode hierarchy with fixed-width guide cells rather than inline offsets.
    // A guide is enabled when its node has a following sibling; the final cell
    // terminates the vertical segment for the last sibling.
    function layoutTree(model) {
      const lines = [];
      const walk = (node, level, isLast, continues) => {
        const guides = level === 1 ? [] : continues.concat([isLast ? 0 : 1]);
        lines.push({
          id: node.id,
          name: node.name,
          role: node.role || "descendant",
          branch: "",
          level,
          depth: level,
          guides,
          child: level === 1 ? 0 : 1,
        });
        const children = node.children || [];
        for (let i = 0; i < children.length; i += 1) {
          walk(children[i], level + 1, i === children.length - 1, guides);
        }
      };
      if (model && model.root) walk(model.root, 1, true, []);
      return lines;
    }

    // Host theme tokens keep the custom tree and dialogs visually integrated.
    const TREE_SHEET_CSS = [
      ".bt-tree-sheet-layer{position:fixed;inset:var(--dsh-frame-chrome-top,0px) 0 0;z-index:70;pointer-events:auto;font-family:var(--bt-font)}",
      ".bt-tree-sheet-scrim{position:absolute;inset:0;background:rgba(0,0,0,.32);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}",
      "body[data-ds-dark-theme] .bt-tree-sheet-scrim{background:rgba(0,0,0,.5)}",
      ".bt-tree-sheet{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:min(520px,calc(100vw - 32px));max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--bt-line-2,rgba(128,128,128,.55));border-radius:20px;background:var(--bt-main,#f5f5f5);box-shadow:var(--bt-dialog-shadow,0 24px 80px rgba(0,0,0,.24));color:var(--bt-ink);animation:bt-tree-sheet-in .18s ease-out,bt-tree-scrim-in .18s ease-out}",
      /* Fade the dialog and scrim without scaling native dialog content. */
      "@keyframes bt-tree-sheet-in{from{opacity:0}to{opacity:1}}",
      "@keyframes bt-tree-scrim-in{from{opacity:0}to{opacity:1}}",
      ".bt-tree-sheet-head{height:60px;min-height:60px;display:flex;align-items:center;gap:8px;padding:0 14px 0 24px;border-bottom:.5px solid var(--bt-line)}",
      ".bt-tree-sheet-title{margin:0;font-size:17px;line-height:24px;font-weight:600;color:var(--bt-ink)}",
      ".bt-tree-sheet-head-gap{flex:1;min-width:0}",
      ".bt-tree-sheet-close{width:28px;height:28px;min-width:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:transparent;color:var(--bt-ink-2,inherit);cursor:pointer}",
      ".bt-tree-sheet-close:hover,.bt-tree-sheet-close:focus-visible{background:var(--bt-hover,rgba(128,128,128,.16));color:var(--bt-ink);outline:none}",
      ".bt-tree-sheet-body{flex:1;min-height:0;overflow-y:auto;padding:22px 28px 24px;display:flex;flex-direction:column;gap:12px}",
      ".bt-tree-sheet-body>label{margin:0}",
      ".bt-tree-sheet-body textarea.bt-bs-input:focus-visible{outline:2px solid var(--bt-accent,#5b7cfa);outline-offset:2px}",
      ".bt-tree-sheet-step{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:.5px solid var(--bt-line-2,rgba(128,128,128,.35));color:var(--bt-ink-2,inherit)}",
      ".bt-tree-sheet-step:last-child{border-bottom:0}",
      ".bt-tree-sheet-step-copy{min-width:0;overflow-wrap:anywhere}",
      ".bt-tree-sheet-step-go{flex:none;font-size:12px;color:var(--bt-ink-3,rgba(128,128,128,.85))}",
      ".bt-tree-sheet-foot{min-height:52px;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:8px 16px;border-top:.5px solid var(--bt-line-2,rgba(128,128,128,.55))}",
      ".bt-tree-sheet-btn{height:36px;padding:0 16px;border-radius:999px;border:0;background:var(--bt-hover);color:var(--bt-ink);font:inherit;cursor:pointer}",
      ".bt-tree-sheet-btn:hover,.bt-tree-sheet-btn:focus-visible{background:var(--bt-active);outline:none}",
      ".bt-tree-sheet-btn-primary{background:var(--bt-accent);color:var(--bt-accent-ink,#fff)}",
      ".bt-tree-sheet-btn:disabled{opacity:.55;cursor:not-allowed}",
    ].join("\n");

    // Scope plugin styles to its own elements and reuse native setting classes.
    const TREE_CSS = [
      /* Style navigation affordances by identity attributes, not native classes. */
      "a[data-bt-tree-jump] > .bt-tree-set-go{flex:none;margin-left:auto;padding-left:8px;color:var(--bt-ink-3,rgba(128,128,128,.85));font-size:16px;line-height:1;transition:color .12s ease}",
      "a[data-bt-tree-jump]:hover > .bt-tree-set-go,a[data-bt-tree-jump]:focus-within > .bt-tree-set-go{color:var(--bt-accent,#5b7cfa)}",
      /* Ellipsize long names without adding plugin classes to native elements. */
      "a[data-bt-tree-jump] .bt-bs-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      /* Panel and tree layout. */
      "[data-bt-tree-panel]>.bt-set-card{padding:12px 16px}",
      ".bt-gt{font-family:var(--bt-font,inherit);font-size:12.5px;line-height:1.8;overflow:hidden;padding:2px 4px}",
      ".bt-gt-line{position:relative;display:flex;align-items:center;min-width:0;min-height:32px;padding:0 4px;margin:0 -4px;border-radius:6px}",
      /* Guide cells supply actual indentation and sibling connector lines. */
      ".bt-gt-rail{display:flex;flex:none;align-self:stretch;pointer-events:none}",
      ".bt-gt-guide{position:relative;display:block;width:14px;flex:none;align-self:stretch}",
      ".bt-gt-guide[data-on=\"1\"]::before{content:\"\";position:absolute;left:6px;top:0;bottom:0;width:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      ".bt-gt-guide-own::before{content:\"\";position:absolute;left:6px;top:0;height:50%;width:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      ".bt-gt-guide-own[data-on=\"1\"]::before{height:auto;bottom:0}",
      ".bt-gt-guide-own::after{content:\"\";position:absolute;left:6px;top:50%;width:8px;height:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      /* The anchor makes the entire lineage row interactive. */
      ".bt-gt-line:hover{background:var(--bt-hover,rgba(128,128,128,.16))}",
      /* Style lineage anchors without inline layout offsets. */
      ".bt-gt-node{flex:1;min-width:0;align-self:stretch;line-height:32px;color:var(--bt-ink-2,inherit);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px;border-radius:4px}",
      ".bt-gt-node:focus-visible{outline:2px solid var(--bt-accent,#5b7cfa);outline-offset:-2px}",
      /* The selected room uses a subtle fill and accent marker. */
      ".bt-gt-node[aria-current=\"true\"]{position:relative;background:var(--bt-active,rgba(128,128,128,.18));border-radius:6px;color:var(--bt-accent,#5b7cfa);font-weight:600}",
      ".bt-gt-node[aria-current=\"true\"]::before{content:\"\";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:2px;background:var(--bt-accent,#5b7cfa)}",
      /* Keep loading, empty, and error hints visually centered. */
      "[data-bt-tree-panel] [data-bt-tree-state-hint]{text-align:center;padding:18px 8px}",
      "[data-bt-tree-panel][data-bt-gt-status=\"error\"] .bt-gt-state{flex-direction:column;align-items:center;gap:10px;padding:18px 8px}",
      "[data-bt-tree-panel][data-bt-gt-status=\"error\"] .bt-gt-state .bt-set-hint{flex:none;text-align:center}",
      ".bt-gt-state{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".bt-gt-state .bt-set-hint{flex:1;min-width:0;margin:0}",
    ].join("\n");

    function injectTreeCss() {
      if (typeof document === "undefined" || !document.head) return;
      if (document.querySelector('style[data-bt-tree-tt-css]')) return;
      const style = document.createElement("style");
      style.setAttribute("data-bt-tree-tt-css", "");
      style.textContent = TREE_CSS;
      document.head.appendChild(style);
    }

    function injectTreeSheetCss() {
      if (typeof document === "undefined" || !document.head) return;
      if (document.getElementById("bt-tree-sheet-css")) return;
      const style = document.createElement("style");
      style.id = "bt-tree-sheet-css";
      style.textContent = TREE_SHEET_CSS;
      document.head.appendChild(style);
    }

    // Keep one native settings card shell across loading, error, empty, and ready states.
    function panelSectionShell(roomId) {
      const sec = document.createElement("section");
      sec.className = "bt-set-section";
      sec.setAttribute("data-bt-tree-panel", "");
      sec.setAttribute("data-bt-tree-room", roomId || "");
      const h3 = document.createElement("h3");
      h3.textContent = "血缘";
      const card = document.createElement("div");
      card.className = "bt-set-card";
      card.setAttribute("data-bt-tree-card", "");
      sec.appendChild(h3);
      sec.appendChild(card);
      return { sec, card };
    }

    // Loading and empty states use a native hint; errors also offer retry.
    function renderPanelState(roomId, kind, onRetry) {
      const { sec, card } = panelSectionShell(roomId);
      sec.setAttribute("data-bt-gt-status", kind);
      if (kind === "error") {
        const row = document.createElement("div");
        row.className = "bt-gt-state";
        const hint = document.createElement("div");
        // Scope status styling through data attributes.
        hint.className = "bt-set-hint";
        hint.setAttribute("data-bt-tree-state-hint", "");
        hint.textContent = "血缘暂不可用，稍后再试";
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "bt-tree-sheet-btn";
        retry.setAttribute("data-bt-gt-retry", "");
        retry.textContent = "重试";
        retry.addEventListener("click", () => {
          if (typeof onRetry === "function") onRetry();
        });
        row.appendChild(hint);
        row.appendChild(retry);
        card.appendChild(row);
        injectTreeSheetCss();
        return sec;
      }
      const hint = document.createElement("div");
      hint.className = "bt-set-hint";
      hint.setAttribute("data-bt-tree-state-hint", "");
      hint.textContent = kind === "loading" ? "正在读取血缘…" : "这是根群，暂无子群";
      card.appendChild(hint);
      return sec;
    }

    // Render the ready tree with native room deep links.
    function renderPanelSection(model) {
      const { sec, card } = panelSectionShell(model.roomId);
      sec.setAttribute("data-bt-gt-status", "ready");
      // Report measured totals and flag partial or truncated results.
      const meta = document.createElement("div");
      meta.className = "bt-set-hint";
      meta.setAttribute("data-bt-tree-meta", "");
      const total = model.counts.nodes;
      meta.textContent = "共 " + total + " 个相关群聊" +
        (model.partial ? " · 读取不完整" : model.truncated ? " · 已截断" : "") +
        "，点名称跳到对应群聊";
      const tree = document.createElement("div");
      tree.className = "bt-gt";
      tree.setAttribute("role", "tree");
      tree.setAttribute("aria-label", "群聊血缘树");
      for (const line of layoutTree(model)) {
        const row = document.createElement("div");
        row.className = "bt-gt-line";
        row.setAttribute("role", "treeitem");
        row.setAttribute("aria-level", String(line.level));
        row.setAttribute("data-bt-gt-node", line.id);
        // Guide cells provide indentation without inline style attributes.
        if (line.guides.length) {
          const rail = document.createElement("span");
          rail.className = "bt-gt-rail";
          rail.setAttribute("aria-hidden", "true");
          for (let k = 0; k < line.guides.length; k += 1) {
            const cell = document.createElement("i");
            cell.className = "bt-gt-guide" +
              (k === line.guides.length - 1 ? " bt-gt-guide-own" : "");
            cell.setAttribute("data-on", line.guides[k] ? "1" : "0");
            rail.appendChild(cell);
          }
          row.appendChild(rail);
        }
        const node = document.createElement("a");
        node.className = "bt-gt-node";
        node.href = "?room=" + encodeURIComponent(line.id);
        node.textContent = line.name;
        // Preserve full names for ellipsized labels.
        node.title = line.name;
        node.setAttribute("data-bt-gt-role", line.role);
        if (line.role === "self") node.setAttribute("aria-current", "true");
        row.appendChild(node);
        tree.appendChild(row);
      }
      card.appendChild(meta);
      card.appendChild(tree);
      return sec;
    }

    const gtStates = new Map();        // Panel key -> response state.
    const gtRendered = new WeakMap();  // Panel node -> render version.

    function panelBody(panel) {
      return panel.querySelector(
        ".bt-panel-body, .bt-panel-content, .bt-drawer-body, .bt-bs") || panel;
    }

    function augmentPanelTree() {
      const roomId = activePanelRoomId() || "";
      if (!roomId) return;
      const panels = Array.from(document.querySelectorAll(PANEL_MOUNT))
        .filter((el) => el.isConnected && el.getClientRects().length > 0);
      if (panels.length === 0) return;
      const key = "panel|" + roomId;
      let state = gtStates.get(key);
      if (!state) {
        state = { rev: 0, model: null, queriedAt: 0, fetching: false, loading: false, error: "" };
        gtStates.set(key, state);
      }
      const now = Date.now();
      if (!state.fetching && now - state.queriedAt > GT_REFRESH_MS) {
        state.fetching = true;
        state.queriedAt = now;
        // Show loading only when no previous model is available.
        state.loading = true;
        state.error = "";
        state.rev += 1;
        buildLineageModel(roomId).then((model) => {
          state.fetching = false;
          state.loading = false;
          state.model = model;
          // A null model means an unavailable response; a rejection means request failure.
          state.error = model ? "" : "not-ready";
          state.rev += 1;
          augmentPanelTree();
        }).catch(() => {
          state.fetching = false;
          state.loading = false;
          state.model = null;
          state.error = "failed";
          state.rev += 1;
          augmentPanelTree();
        });
      }
      for (const panel of panels) {
        const host = panelBody(panel);
        const own = Array.from(host.children)
          .filter((n) => n.hasAttribute && n.hasAttribute("data-bt-tree-panel"));
        let kind = "";
        if (state.loading && !state.model) kind = "loading";
        else if (state.error) kind = "error";
        else if (state.model) {
          // Incomplete data still uses the ready state to expose its warning.
          const hasLineage = state.model.counts.ancestors > 0 || state.model.counts.descendants > 0;
          kind = hasLineage || state.model.partial ? "ready" : "empty";
        }
        if (!kind) {
          for (const n of own) n.remove();
          gtRendered.delete(panel);
          continue;
        }
        const mark = gtRendered.get(panel);
        if (mark && mark.key === key && mark.rev === state.rev &&
            mark.kind === kind && own.length === 1) continue;
        for (const n of own) n.remove();
        injectTreeCss();
        // Retry resets only this panel's throttle; lineage data remains untouched.
        const retry = () => {
          state.queriedAt = 0;
          state.error = "";
          state.rev += 1;
          augmentPanelTree();
        };
        const sec = kind === "ready"
          ? renderPanelSection(state.model)
          : renderPanelState(roomId, kind, retry);
        host.appendChild(sec);
        gtRendered.set(panel, { key, rev: state.rev, kind });
      }
    }
    // Add fork and merge to the native session-management group before Delete.
    // Preserve the host's separators and use its icon and label conventions.
    function menuIcon(kind) {
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("width", "15");
      svg.setAttribute("height", "15");
      svg.setAttribute("viewBox", "0 0 20 20");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.5");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      const paths = kind === "fork"
        ? ["M6 3v7a3 3 0 0 0 3 3h5", "M11 10l3 3-3 3"]
        : ["M6 17v-7a3 3 0 0 1 3-3h5", "M11 4l3 3-3 3"];
      for (const d of paths) {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      }
      return svg;
    }

    function menuButton(kind, label, onClick) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "menuitem");
      button.setAttribute("data-bt-tree", kind);
      const span = document.createElement("span");
      span.className = "bt-menu-label";
      span.textContent = label;
      button.appendChild(menuIcon(kind));
      button.appendChild(span);
      button.addEventListener("click", onClick);
      return button;
    }

    // Match the host's viewport bottom, including visual viewport offsets.
    function viewBottom() {
      const vv = typeof window !== "undefined" ? window.visualViewport : null;
      return vv ? vv.height + vv.offsetTop : window.innerHeight;
    }

    // Measure layout height rather than a transform-scaled bounding rectangle,
    // then adjust only the vertical position until entry animations settle.
    function menuOverflow(menu) {
      const top = parseFloat(getComputedStyle(menu).top);
      if (!isFinite(top)) return null;
      return top + menu.offsetHeight - viewBottom();
    }

    function reclampMenu(menu) {
      if (!menu || !menu.isConnected) return;
      let rounds = 0;
      const pull = () => {
        if (!menu || !menu.isConnected) return;
        const overflow = menuOverflow(menu);
        if (overflow === null) return;
        menu.setAttribute("data-bt-tree-overflow", String(Math.round(overflow)));
        if (overflow > 0) {
          // Reuse the host's top coordinate system for vertical clamping.
          const cur = parseFloat(getComputedStyle(menu).top);
          if (isFinite(cur)) menu.style.top = Math.max(0, cur - overflow) + "px";
        }
        // Recheck while fonts and row heights settle during the entry animation.
        if (rounds++ < 20 && menu.isConnected) {
          if (typeof requestAnimationFrame === "function") requestAnimationFrame(pull);
          else setTimeout(pull, 16);
        }
      };
      pull();
      // Verify the final layout after the entry animation completes.
      if (typeof menu.addEventListener === "function") {
        const onEnd = (ev) => {
          if (ev.target !== menu) return;
          rounds = 0;
          pull();
          menu.removeEventListener("animationend", onEnd);
        };
        menu.addEventListener("animationend", onEnd);
      }
    }

    // Limit only augmented menus on short viewports; native menus are untouched.
    const MENU_CSS =
      ".bt-menu[data-bt-tree-augmented]{max-height:calc(100vh - 16px);overflow-y:auto}";
    function injectMenuCss() {
      if (typeof document === "undefined" || !document.head) return;
      if (document.querySelector('style[data-bt-tree-css]')) return;
      const style = document.createElement("style");
      style.setAttribute("data-bt-tree-css", "");
      style.textContent = MENU_CSS;
      document.head.appendChild(style);
    }

    function insertSessionAction(menu, button) {
      const items = Array.from(menu.querySelectorAll('button[role="menuitem"]'));
      const text = (b) => (b.innerText || b.textContent || "").trim();
      const del =
        items.find((b) => b.classList.contains("bt-danger") && /Delete/.test(text(b))) ||
        items.find((b) => /^Delete group$|^Delete$/.test(text(b))) ||
        items.find((b) => b.classList.contains("bt-danger"));
      // Do not inject into unrelated menus without a Delete action.
      if (!del) return;
      menu.insertBefore(button, del);
      // Both action insertion paths share this overflow correction.
      reclampMenu(menu);
    }

    // Merge appears only for rooms with a parent in the lineage response.
    function augmentMerge(menu, roomId, roomName) {
      if (menu.hasAttribute("data-bt-tree-lineage-checked")) return;
      menu.setAttribute("data-bt-tree-lineage-checked", "");
      fetchTree(roomId).then((tree) => {
        if (!menu.isConnected || menu.hasAttribute("data-leaving")) return;
        if (!tree.ready || !tree.hasParent) return;
        if (menu.querySelector('[data-bt-tree="merge"]')) return;
        const button = menuButton("merge", "汇入子群", () => {
          popupTrigger = { el: button, kind: "merge", roomId };
          setStore({ popup: { kind: "merge", roomId, roomName, tree } });
          // Close through the host's existing pointer path.
          document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          setTimeout(() => focusPopup("merge"), 0);
        });
        insertSessionAction(menu, button);
      }).catch(() => { /* Retain the native menu and fork action on query failure. */ });
    }
    function apply(ctx) {
      services = { uiWorkspace: ctx.uiWorkspace, sessions: ctx.sessions };
      injectTreeSheetCss();

      // Consume this plugin's room links once; remove the query before navigating.
      const deepLinkedRoom = readRoom();
      if (deepLinkedRoom) {
        stripRoom();
        openRoom(deepLinkedRoom);
      }

      let pending = null;
      let pendingTimer = null;

      // Observe native context menus and dialogs without cancelling their events.
      // Dispose listeners and pending navigation work with the plugin lifecycle.
      ctx.effect(() => {
        const onContextMenu = (event) => {
          const target = event.target instanceof Element ? event.target : null;
          const row = target && target.closest(".bt-row[data-room-id]");
          if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
          if (!row) {
            pending = null; // Ignore non-room rows and retain the native menu.
            return;
          }
          const titleNode = row.querySelector(".bt-row-title");
          pending = {
            roomId: row.getAttribute("data-room-id"),
            roomName: (
              (titleNode && titleNode.textContent) ||
              row.getAttribute("title") || row.getAttribute("aria-label") || "这个群聊"
            ).trim(),
          };
          pendingTimer = setTimeout(() => { pending = null; pendingTimer = null; }, 600);
        };
        const onKeyDown = (event) => {
          if (event.key === "Escape" && store.popup) closePopup();
        };
        document.addEventListener("contextmenu", onContextMenu, true);
        document.addEventListener("keydown", onKeyDown, true);
        return () => {
          document.removeEventListener("contextmenu", onContextMenu, true);
          document.removeEventListener("keydown", onKeyDown, true);
          if (pendingTimer) clearTimeout(pendingTimer);
          pendingTimer = null;
          pending = null;
          for (const d of Array.from(navDisposers)) { try { d(); } catch (e) { /* Ignore cleanup failures. */ } }
          navDisposers.clear();
        };
      });

      // Augment native menus and settings after the host renders or updates them.
      ctx.effect(() => {
        const augment = () => {
          if (pending) {
            const menus = Array.from(document.querySelectorAll(".bt-menu"));
            const menu = menus.find((m) =>
              !m.hasAttribute("data-leaving") &&
              !m.hasAttribute("data-bt-tree-augmented") &&
              !!m.querySelector('button[role="menuitem"]'));
            if (menu) {
              const room = pending;
              pending = null;
              if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
              menu.setAttribute("data-bt-tree-augmented", "");
              injectMenuCss();

              const button = menuButton("fork", "切出子群聊", () => {
                popupTrigger = { el: button, kind: "fork", roomId: room.roomId };
                setStore({ popup: { kind: "fork", roomId: room.roomId, roomName: room.roomName } });
                document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
                setTimeout(() => focusPopup("fork"), 0);
              });
              insertSessionAction(menu, button);
              augmentMerge(menu, room.roomId, room.roomName);
            }
          }
          augmentSettings();
          augmentPanelTree();
        };
        const observer = new MutationObserver(augment);
        observer.observe(document.body, { childList: true, subtree: true });
        augment();
        return () => observer.disconnect();
      });

      // Register the overlay immediately or when its host slot becomes available.
      ctx.slots.inject("shell.overlay", () =>
        ctx.slots.register({ name: "shell.overlay", id: "bot-tree-popup", order: 65 }, GroupTreeRoot)
      );
    }
    // Expose pure model helpers for the offline browser harness.
    module.exports = { apply, inject, __btTest: { buildLineageModel, layoutTree } };
    return module.exports;
  },
});
