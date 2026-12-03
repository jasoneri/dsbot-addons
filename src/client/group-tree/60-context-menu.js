// @segment: menu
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
