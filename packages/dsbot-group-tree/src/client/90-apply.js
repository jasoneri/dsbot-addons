// @segment: apply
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
