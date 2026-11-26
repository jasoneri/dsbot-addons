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
