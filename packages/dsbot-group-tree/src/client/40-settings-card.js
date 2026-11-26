// @segment: settings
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
