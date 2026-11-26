// @segment: lineage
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
