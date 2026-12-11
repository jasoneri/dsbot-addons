// @segment: 30-api-store

    function addItem(rawText) {
      const text = clipText(rawText);
      if (!text) return null;
      const ts = nowIso();
      const item = {
        id: newId(),
        text,
        done: false,
        actor: ACTOR,
        source: ACTOR,
        createdAt: ts,
        updatedAt: ts,
      };
      return (items) => {
        const base = Array.isArray(items) ? items : [];
        return [
          ...base.filter((x) => x.id !== item.id),
          { ...item, order: base.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0) + 1 },
        ];
      };
    }
    function setDone(id, done) {
      const nextDone = !!done;
      return (items) => {
        const base = Array.isArray(items) ? items : [];
        const target = base.find((x) => x.id === id);
        if (!target || !!target.done === nextDone) return base;
        return base.map((x) => (x.id === id ? { ...x, done: nextDone } : x));
      };
    }
    function setText(id, text) {
      const t = clipText(text);
      return (items) => items.map((x) => (x.id === id && t ? { ...x, text: t } : x));
    }
    function delItem(id) {
      return (items) => items.filter((x) => x.id !== id);
    }
    function restoreItem(item) {
      return (items) => {
        const base = Array.isArray(items) ? items.filter((x) => x.id !== item.id) : [];
        return [...base, { ...item }].sort(
          (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
        );
      };
    }

    let btn = null;
    let panel = null;
    let styleTag = null;
    let observer = null;
    let menuObserver = null;
    let timer = null;
    let stopped = false;
    let queued = false;
    let lastRunAt = 0;
    let docListeners = [];
    let doneExpanded = false;
    let undoCtx = null;
    let undoItem = null;
    let undoContext = null;
    let undoTimer = null;
