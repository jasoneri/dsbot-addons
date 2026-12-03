// @segment: tree-api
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
