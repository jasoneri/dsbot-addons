// @segment: tree-api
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
