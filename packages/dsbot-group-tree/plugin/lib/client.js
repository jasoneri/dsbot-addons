/*
 * Browser integration for group forking, merging, and lineage navigation.
 *
 * All data comes from the plugin's authenticated HTTP routes. The client never
 * writes host state files or session event streams. It augments the existing
 * context menu and group info panel without replacing native host controls.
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
    const { useEffect, useRef, useState, useSyncExternalStore } = React;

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
      ready: false, hasParent: false, parentRoomId: null, parentName: null,
      subtree: null, name: "", groupsComplete: false, partial: false,
      counts: null, reason: "",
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

    // One POST returns the whole connected subtree; there are no per-level calls.
    async function fetchTree(roomId) {
      let res;
      try {
        res = await fetch("/api/dsbot-group-tree/tree", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ roomId: roomId || null }),
        });
      } catch { return notReady(); }
      if (!res || !res.ok) return notReady();
      const data = await res.json().catch(() => ({}));
      if (data.implemented === false || data.ok === false) return notReady();
      return normalizeTree(data, roomId);
    }

    // Shared JSON POST for fork and merge; business failures become thrown errors.
    async function postJson(path, body) {
      const res = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(
          (data.error && data.error.message) || data.message || ("HTTP " + res.status)
        );
      }
      return data;
    }

    // Keep only documented subtree fields and fill role defaults from position.
    function normalizeNode(node, selfId) {
      if (!node || typeof node !== "object") return null;
      const id = typeof node.id === "string" ? node.id : "";
      if (!id) return null;
      const role = node.role === "self" || node.role === "ancestor" || node.role === "descendant"
        ? node.role
        : id === selfId ? "self" : "descendant";
      const children = Array.isArray(node.children)
        ? node.children.map((child) => normalizeNode(child, selfId)).filter(Boolean)
        : [];
      return {
        id,
        name: typeof node.name === "string" && node.name ? node.name : id,
        prompt: typeof node.prompt === "string" ? node.prompt : "",
        forkedAt: typeof node.forkedAt === "string" ? node.forkedAt : null,
        status: node.status === "merged" ? "merged" : "active",
        mergedAt: typeof node.mergedAt === "string" ? node.mergedAt : null,
        role,
        children,
      };
    }

    // Accept the host's single subtree response; no client-side graph inference.
    function normalizeTree(data, roomId) {
      const subtree = normalizeNode(data.subtree, roomId);
      if (!subtree) return notReady();
      const completeness = treeCompleteness(data);
      const parentRoomId = typeof data.parentRoomId === "string" && data.parentRoomId
        ? data.parentRoomId : null;
      const parentName = typeof data.parentName === "string" && data.parentName
        ? data.parentName : null;
      const hasParent = typeof data.hasParent === "boolean"
        ? data.hasParent
        : subtree.role !== "self";
      return {
        ready: true,
        hasParent: hasParent || !!parentRoomId,
        parentRoomId,
        parentName,
        subtree,
        name: subtree.name,
        groupsComplete: completeness.groupsComplete,
        partial: completeness.partial,
        counts: completeness.counts,
        reason: completeness.groupsComplete ? "" : incompleteWhy(completeness.counts),
      };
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
    // Fork and merge dialogs reuse the host's native memory-layer shell and
    // settings form classes so desktop and mobile match ds-bot exactly.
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

    // Close the dialog, then let the host's own navigation settle the new room.
    function navigateToRoom(roomId) {
      if (!roomId) { closePopup(); return; }
      popupTrigger = null;
      closePopup();
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      openRoom(roomId);
    }

    function fetchForkInspect(parentRoomId) {
      return postJson("/api/dsbot-group-tree/fork", { parentRoomId, mode: "inspect" });
    }

    function fetchMergePreview(childRoomId, parentRoomId) {
      return postJson("/api/dsbot-group-tree/merge", {
        childRoomId,
        ...(parentRoomId ? { parentRoomId } : {}),
        apply: false,
      });
    }

    function hintRow(text) {
      return h("div", { className: "bt-set-row" },
        h("span", { className: "bt-set-hint" }, text));
    }

    function errorRow(text) {
      return h("div", { className: "bt-set-row" },
        h("span", { className: "bt-danger bt-set-hint", role: "alert" }, text));
    }

    function checkRow(label, checked, onChange, hint, key) {
      // Native classes stay unstacked with plugin classes (11-26 red line); the
      // checkbox row is targeted by a plugin data attribute instead of bt-gt-check.
      return h("label", { key, className: "bt-set-row bt-bs-row", "data-bt-tree-check": "" },
        h("span", { className: "bt-set-copy" },
          h("span", { className: "bt-bs-label" }, label),
          hint ? h("span", { className: "bt-set-hint" }, hint) : null),
        h("input", { type: "checkbox", checked, onChange }));
    }

    function DialogShell({ label, kind, onClose, children, foot }) {
      return h("div", {
        className: "bt-mem-layer", "data-bt-tree-layer": "popup",
        "data-bt-tree-kind": kind,
      },
        h("div", { className: "bt-scrim bt-mem-scrim", "data-bt-tree-scrim": "",
                   "aria-hidden": "true", onMouseDown: onClose }),
        h("div", { className: "bt-mem", role: "dialog", "aria-modal": "true",
                   "aria-label": label },
          h("div", { className: "bt-mem-head" },
            h("h2", null, label),
            h("span", { className: "bt-mem-head-gap" }),
            h("button", { type: "button", className: "bt-icon-btn",
                          "aria-label": "关闭" + label, onClick: onClose }, closeSvg())),
          h("div", { className: "bt-mem-body" }, children),
          h("div", { className: "bt-mem-foot" }, foot)));
    }

    function ForkDialog({ popup, onClose }) {
      const [name, setName] = useState(() => (popup.roomName || "父群") + " · 分支");
      const nameEdited = useRef(false);
      const [goal, setGoal] = useState("");
      const [inspect, setInspect] = useState({ status: "loading", topics: [] });
      const [pickedTopics, setPickedTopics] = useState([]);
      const [includeSummary, setIncludeSummary] = useState(false);
      const [pending, setPending] = useState(false);
      const [error, setError] = useState("");

      useEffect(() => {
        let cancelled = false;
        setInspect({ status: "loading", topics: [] });
        fetchForkInspect(popup.roomId).then((data) => {
          if (cancelled) return;
          const topics = Array.isArray(data.topics)
            ? data.topics.filter((topic) => typeof topic === "string" && topic)
            : [];
          setInspect({ status: "ready", topics });
          if (!nameEdited.current) {
            const fallback = (popup.roomName || "父群") + " · 分支";
            setName(typeof data.defaultChildName === "string" && data.defaultChildName
              ? data.defaultChildName : fallback);
          }
        }).catch(() => {
          if (!cancelled) setInspect({ status: "failed", topics: [] });
        });
        return () => { cancelled = true; };
      }, [popup.roomId, popup.roomName]);

      const toggleTopic = (topic) => {
        setPickedTopics((prev) => prev.includes(topic)
          ? prev.filter((item) => item !== topic)
          : [...prev, topic]);
      };

      const submit = async () => {
        const prompt = goal.trim();
        if (!prompt || pending) return;
        setPending(true);
        setError("");
        try {
          const data = await postJson("/api/dsbot-group-tree/fork", {
            parentRoomId: popup.roomId,
            prompt,
            ...(name.trim() ? { childName: name.trim() } : {}),
            ...(pickedTopics.length ? { carriedTopics: pickedTopics } : {}),
            ...(includeSummary ? { includeParentSummary: true } : {}),
          });
          if (typeof data.childRoomId !== "string" || !data.childRoomId) {
            throw new Error("服务端没有返回子群 id");
          }
          navigateToRoom(data.childRoomId);
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      return h(DialogShell, {
        label: "切出子群", kind: "fork", onClose,
        foot: h("div", { className: "bt-gt-foot-actions" },
          h("button", { type: "button", className: "bt-soft", onClick: onClose }, "取消"),
          h("button", { type: "button", className: "bt-send", "data-bt-tree-accept": "",
                        disabled: pending || !goal.trim(), onClick: submit },
            pending ? "提交中…" : "新建子群")),
      },
        h("section", { className: "bt-set-section" },
          h("h3", null, "子群信息"),
          h("div", { className: "bt-set-card" },
            h("label", { className: "bt-set-row bt-bs-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "子群名称")),
              h("input", {
                className: "bt-bs-input", value: name, maxLength: 60,
                placeholder: "子群名称",
                onChange: (event) => {
                  nameEdited.current = true;
                  setName(event.target.value);
                },
              })),
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "本次目标")),
              h("textarea", {
                id: "bt-tree-goal", className: "bt-bs-input bt-bs-area",
                value: goal, rows: 4, placeholder: "例如：专门查 comfy 崩溃",
                onChange: (event) => setGoal(event.target.value),
              })),
            inspect.status === "loading" ? hintRow("正在读取父群记忆主题…") : null,
            inspect.status === "failed" ? hintRow("父群信息读取失败，可直接填写名称和目标") : null,
            ...inspect.topics.map((topic) => checkRow(
              topic,
              pickedTopics.includes(topic),
              () => toggleTopic(topic),
              undefined,
              topic,
            )),
            checkRow("附带父群近期摘要", includeSummary,
              () => setIncludeSummary((value) => !value),
              "勾选后会用当前模型总结父群近期进展写入子群背景"),
            error ? errorRow(error) : null)));
    }

    function MergeDialog({ popup, onClose }) {
      const [preview, setPreview] = useState(null);
      const [previewStatus, setPreviewStatus] = useState("loading");
      const [summary, setSummary] = useState("");
      const [selected, setSelected] = useState([]);
      const [postToParent, setPostToParent] = useState(false);
      const [pending, setPending] = useState(false);
      const [error, setError] = useState("");
      const [done, setDone] = useState(null);
      const [archiveArmed, setArchiveArmed] = useState(false);

      const applyPreview = (data) => {
        setPreview(data);
        setPreviewStatus("ready");
        setSummary(typeof data.draftSummary === "string" ? data.draftSummary : "");
        const memories = Array.isArray(data.newMemories) ? data.newMemories : [];
        setSelected(memories.map((item) => item.normalized));
      };

      useEffect(() => {
        let cancelled = false;
        setPreviewStatus("loading");
        fetchMergePreview(popup.roomId, popup.parentRoomId).then((data) => {
          if (!cancelled) applyPreview(data);
        }).catch((err) => {
          if (cancelled) return;
          setPreviewStatus("failed");
          setError(err && err.message ? err.message : String(err));
        });
        return () => { cancelled = true; };
      }, [popup.roomId, popup.parentRoomId]);

      const redraft = async () => {
        if (previewStatus === "loading" || pending) return;
        setPreviewStatus("loading");
        setError("");
        try {
          applyPreview(await fetchMergePreview(popup.roomId, popup.parentRoomId));
        } catch (err) {
          setPreviewStatus("failed");
          setError(err && err.message ? err.message : String(err));
        }
      };

      const toggleMemory = (key) => {
        setSelected((prev) => prev.includes(key)
          ? prev.filter((item) => item !== key)
          : [...prev, key]);
      };

      const parentRoomId = (preview && preview.parentRoomId) || popup.parentRoomId || "";
      const parentName = (preview && preview.parentName) || popup.parentName || "父群";
      const childName = (preview && preview.childName) || popup.roomName || "子群";
      const memories = preview && Array.isArray(preview.newMemories) ? preview.newMemories : [];
      const skipped = preview && preview.skippedCounts ? preview.skippedCounts : null;
      const draftHint = previewStatus === "loading" ? "正在整理子群结论…"
        : preview && preview.draftStatus === "unavailable" ? "模型不可用，可手动填写结论简报"
        : preview && preview.draftStatus === "empty" ? "子群没有可总结的消息，可手动填写"
        : preview && preview.draftStatus === "ok" ? "已由模型起草，可直接修改" : "";

      const submit = async () => {
        if (pending || done) return;
        const text = summary.trim();
        const picked = memories
          .filter((item) => selected.includes(item.normalized))
          .map((item) => item.text);
        if (!text && picked.length === 0) {
          setError("请填写结论简报或勾选至少一条新增记忆");
          return;
        }
        setPending(true);
        setError("");
        try {
          const data = await postJson("/api/dsbot-group-tree/merge", {
            childRoomId: popup.roomId,
            ...(parentRoomId ? { parentRoomId } : {}),
            summary: text,
            selectedMemories: picked,
            postToParent,
            apply: true,
          });
          if (data.applied !== true) throw new Error(data.message || "汇回没有完成");
          setDone(data);
          refreshLineagePanel();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      const archive = async () => {
        if (pending) return;
        if (!archiveArmed) { setArchiveArmed(true); return; }
        setPending(true);
        setError("");
        try {
          await postJson("/api/dsbot-group-tree/merge", {
            childRoomId: popup.roomId,
            action: "archive-child",
          });
          refreshLineagePanel();
          navigateToRoom(parentRoomId);
        } catch (err) {
          setArchiveArmed(false);
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      if (done) {
        return h(DialogShell, {
          label: "汇回父群", kind: "merge", onClose,
          foot: h("div", { className: "bt-gt-foot-actions" },
            h("button", { type: "button", className: "bt-soft bt-danger",
                          disabled: pending, onClick: archive },
              archiveArmed ? "再点一次确认归档" : "归档删掉此子群"),
            h("button", { type: "button", className: "bt-soft", onClick: onClose }, "留在这里"),
            h("button", { type: "button", className: "bt-send",
                          onClick: () => navigateToRoom(parentRoomId) }, "跳回父群")),
        },
          h("section", { className: "bt-set-section" },
            h("h3", null, "汇回完成"),
            h("div", { className: "bt-set-card" },
              h("div", { className: "bt-set-row" },
                h("span", { className: "bt-set-copy" },
                  h("span", { className: "bt-bs-label" },
                    "已写入 " + (done.writeCount || 0) + " 条记忆"),
                  h("span", { className: "bt-set-hint" },
                    done.postedToParent
                      ? "结论简报已发进父群会话并唤醒父群"
                      : "结论简报已静默沉淀到父群记忆目录"))),
              h("div", { className: "bt-set-row" },
                h("span", { className: "bt-set-copy" },
                  h("span", { className: "bt-set-hint" },
                    "交接文件：" + (done.handoffFile || "（未生成）")))),
              error ? errorRow(error) : null)));
      }

      return h(DialogShell, {
        label: "汇回父群", kind: "merge", onClose,
        foot: h("div", { className: "bt-gt-foot-actions" },
          h("button", { type: "button", className: "bt-soft", onClick: onClose }, "取消"),
          h("button", { type: "button", className: "bt-send", "data-bt-tree-confirm": "",
                        title: "汇回父群：" + childName,
                        "aria-label": "汇回父群：" + childName,
                        disabled: pending || previewStatus !== "ready", onClick: submit },
            pending ? "汇回中…" : "汇回父群")),
      },
        h("section", { className: "bt-set-section" },
          h("h3", null, "汇回目标"),
          h("div", { className: "bt-set-card" },
            h("div", { className: "bt-set-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" },
                  "将「" + childName + "」的结论汇回父群「" + parentName + "」"))),
            preview && preview.status === "merged" && preview.mergedAt
              ? hintRow("此前已汇回：" + preview.mergedAt)
              : null,
            previewStatus === "loading" ? hintRow("正在整理子群结论与新增记忆…") : null,
            previewStatus === "failed" ? errorRow(error) : null,
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "结论简报"),
                draftHint ? h("span", { className: "bt-set-hint" }, draftHint) : null),
              h("textarea", {
                className: "bt-bs-input bt-bs-area", value: summary, rows: 8,
                placeholder: "写下这次分支的结论、产出和遗留项",
                onChange: (event) => setSummary(event.target.value),
              })),
            h("div", { className: "bt-set-row" },
              h("button", { type: "button", className: "bt-soft bt-soft-sm",
                            disabled: pending || previewStatus === "loading",
                            onClick: redraft }, "重新起草")),
            checkRow("同时发进父群会话并唤醒父群继续讨论", postToParent,
              () => setPostToParent((value) => !value)),
            error && previewStatus !== "failed" ? errorRow(error) : null)),
        h("section", { className: "bt-set-section" },
          h("h3", null, "子群净新增记忆"),
          h("div", { className: "bt-set-card" },
            skipped
              ? hintRow("已跳过继承 " + skipped.inherited + " 条、父群已有 " +
                        skipped.existing + " 条")
              : null,
            memories.length === 0
              ? hintRow("本次无新增记忆，仅汇回结论简报")
              : memories.map((item) => checkRow(
                  item.text,
                  selected.includes(item.normalized),
                  () => toggleMemory(item.normalized),
                  item.file ? "来源：" + item.file : "",
                  item.normalized,
                )))));
    }

    function GroupTreePopup({ popup, onClose }) {
      return popup.kind === "merge"
        ? h(MergeDialog, { popup, onClose })
        : h(ForkDialog, { popup, onClose });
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
    // The lineage panel mounts only plugin-owned nodes inside the native panel.
    // One tree response carries the whole connected subtree, so rendering never
    // performs per-level requests. SQLite remains the sole lineage source.
    const GT_REFRESH_MS = 30000;  // Refresh interval while the panel is visible.
    const PANEL_MOUNT = ".bt-panel-view";

    function countSubtree(node) {
      const counts = { nodes: 0, ancestors: 0, descendants: 0, merged: 0 };
      const walk = (current) => {
        if (!current) return;
        counts.nodes += 1;
        if (current.role === "ancestor") counts.ancestors += 1;
        if (current.role === "descendant") counts.descendants += 1;
        if (current.status === "merged") counts.merged += 1;
        for (const child of current.children || []) walk(child);
      };
      walk(node);
      return counts;
    }

    // Wrap the host's single subtree response for the panel.
    async function buildLineageModel(roomId) {
      const tree = await fetchTree(roomId);
      if (!tree || !tree.ready || !tree.subtree) return null;
      return {
        roomId,
        subtree: tree.subtree,
        hasParent: tree.hasParent === true,
        parentRoomId: tree.parentRoomId,
        parentName: tree.parentName,
        partial: tree.partial === true,
        reason: tree.reason || "",
        counts: countSubtree(tree.subtree),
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
          status: node.status === "merged" ? "merged" : "active",
          prompt: node.prompt || "",
          forkedAt: node.forkedAt || null,
          mergedAt: node.mergedAt || null,
          level,
          guides,
        });
        const children = node.children || [];
        for (let i = 0; i < children.length; i += 1) {
          walk(children[i], level + 1, i === children.length - 1, guides);
        }
      };
      if (model && model.subtree) walk(model.subtree, 1, true, []);
      return lines;
    }

    // The subtree root is the topmost ancestor; the dialog must name the
    // current room, so find the self node instead of using the root's name.
    function selfNameOf(node, roomId) {
      let hit = "";
      const walk = (current) => {
        if (!current || hit) return;
        if (current.role === "self" || current.id === roomId) {
          hit = current.name || roomId;
          return;
        }
        for (const child of current.children || []) walk(child);
      };
      walk(node);
      return hit || roomId;
    }

    // Full context stays in the native tooltip while the row shows the name.
    function nodeTitle(line) {
      const bits = [line.name];
      if (line.prompt) bits.push("目标：" + line.prompt);
      if (line.forkedAt) bits.push("切出：" + line.forkedAt);
      if (line.status === "merged" && line.mergedAt) bits.push("汇回：" + line.mergedAt);
      return bits.join(" · ");
    }

    // Host theme tokens keep the tree and dialogs visually integrated. Only
    // thin tree guides, action-bar alignment, checkbox and menu fallbacks are
    // plugin styles; all shells and forms reuse native ds-bot classes.
    const GT_CSS = [
      ".bt-menu[data-bt-tree-augmented]{max-height:calc(100vh - 16px);overflow-y:auto}",
      ".bt-tree-menu-row{display:flex;gap:2px}",
      ".bt-tree-menu-row>button{flex:1 1 0;min-width:0}",
      ".bt-tree-menu-row>button .bt-menu-label{flex:0 1 auto}",
      "[data-bt-tree-panel]>.bt-set-card{padding:12px 16px}",
      ".bt-gt{font-family:var(--bt-font,inherit);font-size:12.5px;line-height:1.8;overflow:hidden;padding:2px 4px}",
      ".bt-gt-line{position:relative;display:flex;align-items:center;min-width:0;min-height:32px;padding:0 4px;margin:0 -4px;border-radius:6px}",
      ".bt-gt-line:hover{background:var(--bt-hover,rgba(128,128,128,.16))}",
      ".bt-gt-rail{display:flex;flex:none;align-self:stretch;pointer-events:none}",
      ".bt-gt-guide{position:relative;display:block;width:14px;flex:none;align-self:stretch}",
      ".bt-gt-guide[data-on=\"1\"]::before{content:\"\";position:absolute;left:6px;top:0;bottom:0;width:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      ".bt-gt-guide-own::before{content:\"\";position:absolute;left:6px;top:0;height:50%;width:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      ".bt-gt-guide-own[data-on=\"1\"]::before{height:auto;bottom:0}",
      ".bt-gt-guide-own::after{content:\"\";position:absolute;left:6px;top:50%;width:8px;height:1px;background:var(--bt-line-2,rgba(128,128,128,.35))}",
      ".bt-gt-node{flex:1;min-width:0;line-height:32px;color:var(--bt-ink-2,inherit);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px;border-radius:4px}",
      ".bt-gt-node:focus-visible{outline:2px solid var(--bt-accent,#5b7cfa);outline-offset:-2px}",
      ".bt-gt-node[aria-current=\"true\"]{position:relative;background:var(--bt-active,rgba(128,128,128,.18));border-radius:6px;color:var(--bt-accent,#5b7cfa);font-weight:600}",
      ".bt-gt-node[aria-current=\"true\"]::before{content:\"\";position:absolute;left:0;top:6px;bottom:6px;width:3px;border-radius:2px;background:var(--bt-accent,#5b7cfa)}",
      ".bt-gt-tag{flex:none;margin-left:6px;padding:0 6px;border-radius:999px;border:.5px solid var(--bt-line-2,rgba(128,128,128,.55));color:var(--bt-ink-3,rgba(128,128,128,.85));font-size:11px;line-height:18px}",
      ".bt-gt-actions{display:flex;gap:8px;flex-wrap:wrap;padding:12px 0 2px}",
      "[data-bt-tree-panel] [data-bt-tree-state-hint]{text-align:center;padding:18px 8px}",
      "[data-bt-tree-panel][data-bt-gt-status=\"error\"] .bt-gt-state{flex-direction:column;align-items:center;gap:10px;padding:18px 8px}",
      "[data-bt-tree-panel][data-bt-gt-status=\"error\"] .bt-gt-state .bt-set-hint{flex:none;text-align:center}",
      ".bt-gt-state{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".bt-gt-state .bt-set-hint{flex:1;min-width:0;margin:0}",
      ".bt-gt-foot-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;width:100%;flex-wrap:wrap}",
      "[data-bt-tree-check]{justify-content:space-between}",
      "[data-bt-tree-check] input[type=\"checkbox\"]{flex:none;margin:0;accent-color:var(--bt-accent,#5b7cfa)}",
      "@media (max-width:584px){.bt-gt-foot-actions{justify-content:stretch}.bt-gt-foot-actions>.bt-send,.bt-gt-foot-actions>.bt-soft{flex:1 1 0;min-width:0}}",
    ].join("\n");

    function injectGtCss() {
      if (typeof document === "undefined" || !document.head) return;
      if (document.querySelector("style[data-bt-tree-tt-css]")) return;
      const style = document.createElement("style");
      style.setAttribute("data-bt-tree-tt-css", "");
      style.textContent = GT_CSS;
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

    function nativeButton(kind, label, onClick) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "bt-soft bt-soft-sm";
      button.setAttribute("data-bt-tree", kind);
      button.textContent = label;
      button.addEventListener("click", onClick);
      return button;
    }

    // Loading and empty states use a native hint; empty roots keep the fork
    // action visible so mobile users can create the first child group.
    function renderPanelState(roomId, kind, onRetry, roomName) {
      const { sec, card } = panelSectionShell(roomId);
      sec.setAttribute("data-bt-gt-status", kind);
      if (kind === "error") {
        const row = document.createElement("div");
        row.className = "bt-gt-state";
        const hint = document.createElement("div");
        hint.className = "bt-set-hint";
        hint.setAttribute("data-bt-tree-state-hint", "");
        hint.textContent = "血缘暂不可用，稍后再试";
        const retry = nativeButton("retry", "重试", () => {
          if (typeof onRetry === "function") onRetry();
        });
        retry.removeAttribute("data-bt-tree");
        retry.setAttribute("data-bt-gt-retry", "");
        row.appendChild(hint);
        row.appendChild(retry);
        card.appendChild(row);
        return sec;
      }
      const hint = document.createElement("div");
      hint.className = "bt-set-hint";
      hint.setAttribute("data-bt-tree-state-hint", "");
      hint.textContent = kind === "loading" ? "正在读取血缘…" : "这是根群，暂无子群";
      card.appendChild(hint);
      if (kind === "empty") {
        const actions = document.createElement("div");
        actions.className = "bt-gt-actions";
        const fork = nativeButton("fork", "切出子群", () => {
          popupTrigger = { el: fork, kind: "fork", roomId };
          setStore({
            popup: { kind: "fork", roomId, roomName: roomName || roomId },
          });
          setTimeout(() => focusPopup("fork"), 0);
        });
        actions.appendChild(fork);
        card.appendChild(actions);
      }
      return sec;
    }

    // Render the ready tree with native room deep links and room actions.
    function renderPanelSection(model) {
      const { sec, card } = panelSectionShell(model.roomId);
      sec.setAttribute("data-bt-gt-status", "ready");
      const meta = document.createElement("div");
      meta.className = "bt-set-hint";
      meta.setAttribute("data-bt-tree-meta", "");
      meta.textContent = "共 " + model.counts.nodes + " 个相关群聊" +
        (model.counts.merged ? " · " + model.counts.merged + " 个已汇回" : "") +
        (model.partial ? " · 读取不完整" : "") +
        "，点名称跳到对应群聊";
      if (model.partial && model.reason) meta.title = model.reason;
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
        node.title = nodeTitle(line);
        node.setAttribute("data-bt-gt-role", line.role);
        if (line.role === "self") node.setAttribute("aria-current", "true");
        row.appendChild(node);
        if (line.status === "merged") {
          const tag = document.createElement("span");
          tag.className = "bt-gt-tag";
          tag.textContent = "已汇回";
          row.appendChild(tag);
        }
        tree.appendChild(row);
      }
      const actions = document.createElement("div");
      actions.className = "bt-gt-actions";
      const selfName = selfNameOf(model.subtree, model.roomId);
      const fork = nativeButton("fork", "切出子群", () => {
        popupTrigger = { el: fork, kind: "fork", roomId: model.roomId };
        setStore({ popup: { kind: "fork", roomId: model.roomId, roomName: selfName } });
        setTimeout(() => focusPopup("fork"), 0);
      });
      actions.appendChild(fork);
      if (model.hasParent && model.parentRoomId) {
        const merge = nativeButton("merge", "汇回父群", () => {
          popupTrigger = { el: merge, kind: "merge", roomId: model.roomId };
          setStore({
            popup: {
              kind: "merge",
              roomId: model.roomId,
              roomName: selfName,
              parentRoomId: model.parentRoomId,
              parentName: model.parentName || "父群",
            },
          });
          setTimeout(() => focusPopup("merge"), 0);
        });
        actions.appendChild(merge);
      }
      card.appendChild(meta);
      card.appendChild(tree);
      card.appendChild(actions);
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
        state.loading = true;
        state.error = "";
        state.rev += 1;
        buildLineageModel(roomId).then((model) => {
          state.fetching = false;
          state.loading = false;
          state.model = model;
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
          const hasLineage = state.model.counts.ancestors > 0 ||
            state.model.counts.descendants > 0;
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
        injectGtCss();
        const retry = () => {
          state.queriedAt = 0;
          state.error = "";
          state.rev += 1;
          augmentPanelTree();
        };
        const sec = kind === "ready"
          ? renderPanelSection(state.model)
          : renderPanelState(
              roomId,
              kind,
              retry,
              selfNameOf(state.model && state.model.subtree, roomId),
            );
        host.appendChild(sec);
        gtRendered.set(panel, { key, rev: state.rev, kind });
      }
    }

    // Merge completion invalidates the visible panel's cache immediately.
    function refreshLineagePanel() {
      const roomId = activePanelRoomId() || "";
      const state = gtStates.get("panel|" + roomId);
      if (state) {
        state.queriedAt = 0;
        state.rev += 1;
      }
      augmentPanelTree();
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

    function insertSessionAction(menu, button) {
      const items = Array.from(menu.querySelectorAll('button[role="menuitem"]'));
      const text = (b) => (b.innerText || b.textContent || "").trim();
      const del =
        items.find((b) => b.classList.contains("bt-danger") && /Delete/.test(text(b))) ||
        items.find((b) => /^Delete group$|^Delete$/.test(text(b))) ||
        items.find((b) => b.classList.contains("bt-danger"));
      // Do not inject into unrelated menus without a Delete action.
      if (!del) return;
      // Menu items speak in two-character verbs ("切出" / "汇入"); the longer
      // "切出子群聊" name belongs to the popup title. Normalize here, at the
      // single insertion point shared by the single-item and paired-row paths,
      // so both states read the same.
      if (button.getAttribute("data-bt-tree") === "fork") {
        const forkLabel = button.querySelector(".bt-menu-label");
        if (forkLabel) forkLabel.textContent = "切出";
      }
      menu.insertBefore(button, del);
      // Both action insertion paths share this overflow correction.
      reclampMenu(menu);
    }

    // Merge appears only for rooms with a parent in the lineage response.
    // When it does, the fork row upgrades in place into one line with two
    // half buttons ("切出" | "汇入"); without a parent, or on any query
    // failure, the single fork menuitem stays exactly as inserted.
    function augmentMerge(menu, roomId, roomName) {
      // Idempotent per room: the same open menu must not refetch for the same
      // room, but a menu reused for another room must not be blocked by the
      // previous room's marker (the old boolean marker survived menu reuse).
      if (menu.getAttribute("data-bt-tree-lineage-room") === roomId) return;
      menu.setAttribute("data-bt-tree-lineage-room", roomId);
      fetchTree(roomId).then((tree) => {
        // The host may close or rebuild the menu while the query is in flight.
        // Redirect the response to the menu that is open now instead of
        // dropping it on a detached node; if that menu already handled this
        // room, leave it alone.
        let target = menu;
        if (!target.isConnected || target.hasAttribute("data-leaving")) {
          // Only a visible menu counts: the todolist panel also carries
          // .bt-menu on this page, but it is hidden (zero size).
          target = Array.from(document.querySelectorAll('.bt-menu[role=menu]:not([data-leaving])'))
            .find((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            }) || null;
          if (!target || target.getAttribute("data-bt-tree-lineage-room") === roomId) return;
          target.setAttribute("data-bt-tree-lineage-room", roomId);
        }
        if (!tree.ready || !tree.hasParent) return;
        const forkButton = target.querySelector('[data-bt-tree="fork"]');
        if (!forkButton || target.querySelector('[data-bt-tree="merge"]')) return;
        const row = document.createElement("div");
        row.className = "bt-tree-menu-row";
        row.setAttribute("role", "group");
        row.setAttribute("data-bt-tree-row", "");
        row.setAttribute("aria-label", "切出与汇入");
        // replaceWith keeps the row at the fork item's exact position, so
        // neither Delete nor any sibling moves; the fork item keeps its
        // listeners and its data-bt-tree hook through the move.
        forkButton.replaceWith(row);
        row.appendChild(forkButton);
        const mergeButton = menuButton("merge", "汇入", () => {
          popupTrigger = { el: mergeButton, kind: "merge", roomId };
          setStore({
            popup: {
              kind: "merge",
              roomId,
              roomName,
              parentRoomId: tree.parentRoomId || "",
              parentName: tree.parentName || "父群",
            },
          });
          // Close through the host's existing pointer path.
          document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          setTimeout(() => focusPopup("merge"), 0);
        });
        row.appendChild(mergeButton);
        reclampMenu(target);
      }).catch(() => { /* Retain the native menu and fork action on query failure. */ });
    }
    function apply(ctx) {
      services = { uiWorkspace: ctx.uiWorkspace, sessions: ctx.sessions };
      injectGtCss();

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
              injectGtCss();

              const button = menuButton("fork", "切出子群", () => {
                popupTrigger = { el: button, kind: "fork", roomId: room.roomId };
                setStore({ popup: { kind: "fork", roomId: room.roomId, roomName: room.roomName } });
                document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
                setTimeout(() => focusPopup("fork"), 0);
              });
              insertSessionAction(menu, button);
              augmentMerge(menu, room.roomId, room.roomName);
            }
          }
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
