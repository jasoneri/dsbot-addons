// @segment: lineage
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
      style.id = "bt-tree-lineage-style";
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
