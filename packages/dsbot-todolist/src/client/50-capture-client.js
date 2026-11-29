// @segment: 50-summary-parser
    // Dispatch Escape on the menu itself so other host escape layers remain open.
    function closePlusMenuNatively(menuNode) {
      const menu = menuNode && menuNode.isConnected ? menuNode : document.querySelector(".bt-plus-menu:not([data-leaving])");
      if (!menu) return;
      try { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); }
      catch (_) {}
    }
    function isAdminBodyItem(it) {
      if (!it || it.kind === "user") return false;
      const text = String(it.text || "");
      if (text.length < 8 && !isNoProgressBody(text)) return false;
      if (/admin-passed|管理员未回复|\[PASS\]/i.test(text)) return false;
      return true;
    }
    let lastSummaryIgnored = 0;
    let lastSummaryReject = "";
    const NO_PROGRESS_SENTINEL = "无进展";
    function isNoProgressBody(text) {
      const lines = String(text == null ? "" : text).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length !== 1) return false;
      const body = lines[0]
        .replace(/^[\s>]*(?:[-•*+]|\d+[.)、])\s*/, "")
        .replace(/[。．.！!？?、，,；;：:\s]+$/u, "")
        .replace(/\s+/g, "");
      return body === NO_PROGRESS_SENTINEL;
    }
    // Chinese summaries are compared to source material using overlapping two-character grams.
    const SUM_SUPPORT_FULL_KEEP = 0.9;
    const SUM_SUPPORT_FLOOR = 0.35;
    const SUM_SUPPORT_TAIL_MAX = 0.25;
    const SUM_SUPPORT_MIN_LEN = 8;
    const SUM_SUPPORT_MIN_TAIL = 4;
    const SUM_SUPPORT_QUOTE_MIN = 0.5;
    const SUM_SUPPORT_OUTSIDE_MAX = 0.15;
    const SUM_SUPPORT_SHORT_FLOOR = 0.2;
    const SUM_SUPPORT_CUT_MIN = 0.2;
    const SUM_SUPPORT_DRY_RUN = 8;
    const SUM_SUPPORT_HEAD_GAP_MAX = 3;
    const SUM_SPEAKER_RE = /^(?:[A-Za-z_][\w .-]{0,30}|用户|助手|群主|管理员)\s*[:：]/;
    const sumSqueeze = (s) => String(s == null ? "" : s).replace(/\s+/g, "");
    function summaryGrams(text) {
      const t = sumSqueeze(text);
      const out = new Set();
      for (let i = 0; i + 1 < t.length; i++) out.add(t.slice(i, i + 2));
      return out;
    }
    function summarySupport(text, grams) {
      const t = sumSqueeze(text);
      if (t.length < 2 || !grams || !grams.size) return 0;
      let hit = 0;
      const total = t.length - 1;
      for (let i = 0; i < total; i++) if (grams.has(t.slice(i, i + 2))) hit++;
      return hit / total;
    }
    function summaryHeadGapMax(head, grams) {
      const t = sumSqueeze(head);
      let run = 0;
      let max = 0;
      for (let i = 0; i + 1 < t.length; i++) {
        if (grams.has(t.slice(i, i + 2))) run = 0;
        else { run += 1; if (run > max) max = run; }
      }
      return max;
    }
    // Return null to use the fallback, an empty string to reject, or a supported prefix.
    function summaryDryCut(text, grams) {
      const t = sumSqueeze(text);
      let run = 0;
      for (let i = 0; i + 1 < t.length; i++) {
        if (grams.has(t.slice(i, i + 2))) run = 0;
        else {
          run += 1;
          if (run < SUM_SUPPORT_DRY_RUN) continue;
          const cutAt = i - SUM_SUPPORT_DRY_RUN + 2;
          let seen = 0;
          let orig = text.length;
          for (let k = 0; k < text.length; k++) {
            if (/\s/.test(text[k])) continue;
            if (seen === cutAt) { orig = k; break; }
            seen += 1;
          }
          const cut = text.slice(0, orig).trim().replace(/[、，,。；;：:！!？?\s]+$/, "");
          if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
          if (summarySupport(cut, grams) < SUM_SUPPORT_FLOOR) return null;
          if (summaryHeadGapMax(cut, grams) > SUM_SUPPORT_HEAD_GAP_MAX) return null;
          return cut;
        }
      }
      return null;
    }
    const SUM_META_PHRASES = [
      "上一条", "最终交付", "无需再调用工具", "无需再补充", "已完整输出",
      "未执行的承诺动作", "未执行的承诺", "承诺动作", "那一行", "本条总结", "以上就是",
    ];
    const SUM_META_AFTER = ["就是", "那一行", "已经完整", "已完整", "没有", "只有", "说的", "说了", "指的是"];
    const SUM_META_AFTER_RE = /^(?:已经|已)?(?:说了|说|输出|总结|结束|完毕|到此|所述|全部内容|补充|调用工具|交付|承诺)/;
    const SUM_META_PUNCT = /^[。．.！!？?、，,；;：:\s"'」』）)…—－]/;
    function summaryMetaAt(t, at, len) {
      const rest = t.slice(at + len);
      if (!rest) return true;
      if (SUM_META_PUNCT.test(rest)) return true;      if (SUM_META_AFTER_RE.test(rest)) return true;
      for (const p of SUM_META_AFTER) if (rest.startsWith(p)) return true;
      return false;
    }
    function summaryMetaCut(text) {
      const t = String(text == null ? "" : text);
      let at = -1;
      let atLen = 0;
      for (const p of SUM_META_PHRASES) {
        let from = 0;
        for (;;) {
          const i = t.indexOf(p, from);
          if (i < 0) break;
          if (summaryMetaAt(t, i, p.length)) {
            if (at < 0 || i < at || (i === at && p.length > atLen)) { at = i; atLen = p.length; }
            break;
          }
          from = i + 1;
        }
      }
      if (at < 0) return t;
      const cut = t.slice(0, at).replace(/[、，,。；;：:！!？?\s…—－-]+$/, "");
      if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
      return cut;
    }
    function stripSummaryMeta(line, grams) {
      return summaryMetaCut(stripSummaryMetaBySupport(line, grams));
    }
    function stripSummaryMetaBySupport(line, grams) {
      const text = String(line == null ? "" : line).trim();
      if (!text) return "";
      if (SUM_SPEAKER_RE.test(text)) return "";      if (!grams || !grams.size) return text;
      if (summarySupport(text, grams) >= SUM_SUPPORT_FULL_KEEP) return text;
      const dry = summaryDryCut(text, grams);
      if (dry !== null) return dry;      const quoteRe = /[「『“]([^」』”]{8,})[」』”]/g;
      let qm;
      let bestQuote = null;
      let bestQuoteSup = -1;
      while ((qm = quoteRe.exec(text)) !== null) {
        const insideSup = summarySupport(qm[1], grams);
        if (insideSup < SUM_SUPPORT_QUOTE_MIN) continue;
        const outsideSup = summarySupport(sumSqueeze(text.replace(qm[0], " ")), grams);
        if (outsideSup > SUM_SUPPORT_OUTSIDE_MAX) continue;
        if (insideSup > bestQuoteSup || (insideSup === bestQuoteSup && bestQuote && qm[1].trim().length > bestQuote.length)) {
          bestQuote = qm[1].trim();
          bestQuoteSup = insideSup;
        }
      }
      if (bestQuote) return bestQuote;
      if (text.length < SUM_SUPPORT_MIN_LEN) {
        return summarySupport(text, grams) >= SUM_SUPPORT_SHORT_FLOOR ? text : "";
      }
      let best = -1;
      let bl = 0;
      for (let L = SUM_SUPPORT_MIN_LEN; L <= text.length; L++) {
        const v = summarySupport(text.slice(0, L), grams);
        if (v >= best) { best = v; bl = L; }      }
      if (best < SUM_SUPPORT_FLOOR) return "";
      const rest = text.slice(bl);
      if (rest.length < SUM_SUPPORT_MIN_TAIL) return text;
      if (summarySupport(rest, grams) > SUM_SUPPORT_TAIL_MAX) return text;
      const cut = text.slice(0, bl).replace(/[、，,。；;：:！!？?\s]+$/, "");
      if ([...cut].length < SUM_SUPPORT_MIN_LEN) return "";
      return summarySupport(cut, grams) >= SUM_SUPPORT_CUT_MIN ? cut : "";
    }
    const LIST_LEAD_MARK = String.raw`(?:[-•*]|\d+[.)、])`;
    const LIST_LEAD_MARK_STRIP = String.raw`(?:[-•*+]|\d+[.)、])`;
    const LIST_LEAD_GAP = String.raw`(?:\s+|(?=\p{Script=Han}))`;
    const LIST_LEAD_RE = new RegExp(String.raw`^\s*` + LIST_LEAD_MARK + LIST_LEAD_GAP + String.raw`(\S.*)$`, "u");
    const LIST_LEAD_ANY_RE = new RegExp(String.raw`(^|\n)\s*` + LIST_LEAD_MARK + LIST_LEAD_GAP + String.raw`\S`, "u");
    const LIST_LEAD_STRIP_RE = new RegExp(String.raw`^[\s>]*` + LIST_LEAD_MARK_STRIP + String.raw`\s*`);
    function parseSummaryBody(text, grams) {
      lastSummaryIgnored = 0;
      lastSummaryReject = "";
      const body = String(text == null ? "" : text)
        .replace(/^(?:[ \t]*\r?\n)+/, "")
        .replace(/(?:\r?\n[ \t]*)+$/, "");
      if (!body.trim()) { lastSummaryReject = "no-list-line"; return []; }
      const out = [];
      let sawSentinel = false;      let sawListLine = false;
      let sawTooShort = false;      const lines = body.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        if (!raw.trim()) continue;
        if (/^\s*```/.test(raw)) continue;        const m = LIST_LEAD_RE.exec(raw);
        if (!m) continue;        sawListLine = true;
        const parts = [m[1].trim()];
        while (grams && i + 1 < lines.length) {
          const nxt = lines[i + 1];
          if (!nxt.trim() || /^\s*```/.test(nxt) || LIST_LEAD_RE.test(nxt)) break;
          if (!stripSummaryMeta(nxt.trim(), grams)) break;
          i++;
          parts.push(nxt.trim());
        }
        const item = parts.join("\n");
        if (sumSqueeze(item).replace(/[。．.！!？?、，,；;：:\s]+$/u, "") === NO_PROGRESS_SENTINEL) { sawSentinel = true; continue; }
        const t = clipSummaryText(stripSummaryMeta(item, grams));        if (!t) {
          if (!SUM_SPEAKER_RE.test(item) && sumSqueeze(item).length < SUM_SUPPORT_MIN_LEN) sawTooShort = true;
          continue;
        }
        out.push(t);
      }
      if (out.length > 1) lastSummaryIgnored = out.length - 1;
      if (!out.length) {
        if (sawSentinel) lastSummaryReject = "no-progress-declared";
        else if (!sawListLine) lastSummaryReject = "no-list-line";
        else if (sawTooShort) lastSummaryReject = "too-short";
        else lastSummaryReject = "no-material-support";
      }
      return out.slice(0, 1);    }
    const SUM_ANCHOR_NEEDLE_LEN = 16;
    const SUMMARY_ANCHOR_NEEDLES = new Map();
    const SUMMARY_NEEDLE_LS_PREFIX = "dsbot-todolist:summary-needle:";
    function summaryNeedleLsKey(id, scope) { return SUMMARY_NEEDLE_LS_PREFIX + String(scope) + "|" + String(id); }
    function persistSummaryNeedle(id, candidates, scope) {
      try {
        if (!Array.isArray(candidates) || !candidates.length) return;
        localStorage.setItem(summaryNeedleLsKey(id, scope), JSON.stringify(candidates));
      } catch (_) {}
    }
    function readSummaryNeedle(id, scope) {
      try {
        const raw = localStorage.getItem(summaryNeedleLsKey(id, scope));
        if (!raw) return null;
        const arr = JSON.parse(raw);
        return Array.isArray(arr) && arr.length ? arr.filter((x) => typeof x === "string" && x) : null;
      } catch (_) { return null; }
    }
    // Stored summaries cannot supply their own evidence; remove them from the source window.
    function summaryMaterialLines(lines, scope) {
      const src = Array.isArray(lines) ? lines : [];
      const needles = [];
      for (const it of store.items) {
        if (!it || String(it.source || "").indexOf("summary:") !== 0) continue;
        const arr = SUMMARY_ANCHOR_NEEDLES.get(it.id) || readSummaryNeedle(it.id, scope);
        if (Array.isArray(arr)) for (const n of arr) if (n) needles.push(sumSqueeze(n));
      }
      if (!needles.length) return src.slice();
      const out = [];
      for (const line of src) {
        const sq = sumSqueeze(line);
        let drop = false;
        for (const n of needles) if (n && sq.indexOf(n) >= 0) { drop = true; break; }
        if (!drop) out.push(line);
      }
      return out;
    }
    function pruneSummaryNeedleKeys(scope) {
      if (!store.ready) return;      try {
        const keep = new Set(store.items.map((x) => String(x.id)));
        for (const id of SUMMARY_ANCHOR_NEEDLES.keys()) keep.add(String(id));
        const scopedPrefix = SUMMARY_NEEDLE_LS_PREFIX + String(scope) + "|";
        const doomed = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k.indexOf(SUMMARY_NEEDLE_LS_PREFIX) !== 0) continue;
          const suffix = k.slice(SUMMARY_NEEDLE_LS_PREFIX.length);
          if (suffix.indexOf("|") < 0) { doomed.push(k); continue; }          if (k.indexOf(scopedPrefix) !== 0) continue;          if (!keep.has(k.slice(scopedPrefix.length))) doomed.push(k);
        }
        for (const k of doomed) localStorage.removeItem(k);
      } catch (_) {}
    }
    let lastSummarySkipped = 0;
    function makeSummaryItems(texts, adminName, needles, runKey, scope) {
      const ts = nowIso();
      const src = "summary:" + String(adminName || "管理员") + "#" + String(runKey || "");
      const made = texts.map((text, i) => {
        const it = {
          id: summaryItemId(runKey, i), text, done: false, actor: ACTOR,
          source: src,
          createdAt: ts, updatedAt: ts,
        };
        SUMMARY_ANCHOR_NEEDLES.set(it.id, needles);
        persistSummaryNeedle(it.id, needles, scope);        return it;
      });
      return (items) => {
        const base = Array.isArray(items) ? items : [];
        const prevIds = new Set(base.map((x) => String(x.id)));
        const updated = made.filter((m) => prevIds.has(String(m.id))).length;
        const out = mergeSummaryItems(base, made);
        lastSummarySkipped = updated;
        if (updated) {
          try { document.dispatchEvent(new CustomEvent("dsbot-todolist:summary-dedup", { detail: { skipped: updated } })); } catch (_) {}
        }
        return out;
      };
    }
    function mergeSummaryItems(baseItems, madeItems) {
      const base = Array.isArray(baseItems) ? baseItems.slice() : [];
      const made = Array.isArray(madeItems) ? madeItems : [];
      const idx = new Map();
      for (let i = 0; i < base.length; i++) idx.set(String(base[i].id), i);
      let order = base.reduce((m, x) => Math.max(m, Number(x.order) || 0), 0);
      for (const it of made) {
        const key = String(it.id);
        const at = idx.get(key);
        if (at === undefined) {
          order += 1;
          base.push({ ...it, order });
          idx.set(key, base.length - 1);
        } else {
          base[at] = { ...base[at], text: it.text, updatedAt: it.updatedAt };
        }
      }
      return base;
    }
