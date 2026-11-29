// @segment: sections-apply
/* One-shot sidebar section layout apply (rename / create / colour / order /
 * collapse / delete) driven by a plan document, executed inside the browser
 * session so it can use the cookie-authenticated /api/bot channel.
 *
 * The four operations the Bot tools cannot reach live here: saveSection
 * (rename, colour, collapsed), reorderSections, deleteSection. Moving groups
 * between sections is NOT done here (Bot tools own it).
 *
 * Entry points, in the order of least surprise:
 *   ?se-apply=1     run on load
 *   ?se-apply=dry   print the planned steps and write nothing
 *   window.__seSectionApply({dry:true})  run on demand from the console
 *
 * Idempotent by construction: a step whose target state already holds becomes
 * `skipped` and writes nothing, so a second run is inert. A step that cannot
 * be performed safely (both names present, deleting a section that still holds
 * entries) is recorded as `blocked` and never guessed at. One failing step does
 * not abort the batch: every step records its own outcome, and the final state
 * is re-read so the report shows what the host actually holds. */

var SE_APPLY_PLAN = {
  schema: "dsb-sidebar-apply/v1",
  renames: [
    { from: "DSH 框架与团队", to: "DSH 框架与插件", sectionId: "sec-d326802d" },
    { from: "Mac 基建与值守", to: "Mac 本机与网络", sectionId: "sec-9609e20c" },
    { from: "Plane", to: "Plane 与落板留痕", sectionId: "sec-db4d456c" },
    { from: "产品交付与对外", to: "产品与仓库交付", sectionId: "sec-591a03f3" },
  ],
  order: [
    "DSH 框架与插件", "中转站与模型", "端侧设备与账号风控", "产品与仓库交付",
    "知识与规范", "Mac 本机与网络", "Plane 与落板留痕", "归档·已收口",
  ],
  collapse: ["Mac 本机与网络", "Plane 与落板留痕", "归档·已收口"],
  createIfMissing: ["端侧设备与账号风控", "归档·已收口"],
  colors: { 端侧设备与账号风控: "green" },
  delete: [{ name: "self-repo", onlyIfEmpty: true }],
};

var SE_APPLY_KEY = "dsb-sidebar-enhance:apply-result";

/* One /api/bot call. The host answers 200 with {ok:true,value} or
 * {ok:false,code,error}; an HTTP-level 401 means the cookie is gone and the
 * caller must reload the page rather than retry in a loop. */
function seApplyCall(endpoint, payload) {
  return fetch("/api/bot", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: endpoint, payload: payload || {} }),
  }).then(function (res) {
    return res.text().then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) {}
      if (data === null) {
        throw new Error(endpoint + ": HTTP " + res.status + " " + String(text).slice(0, 160));
      }
      if (data.ok !== true) {
        var detail = data.error || data.code || "not-ok";
        throw new Error(endpoint + ": " + String(detail));
      }
      return data.value;
    });
  });
}

function seApplyFind(sections, name) {
  var want = String(name || "").trim();
  for (var i = 0; i < sections.length; i++) {
    if (String(sections[i].name || "").trim() === want) return sections[i];
  }
  return null;
}

function seApplySectionId(sections, name) {
  var hit = seApplyFind(sections, name);
  return hit ? hit.id : null;
}

/* Count the entries a section still holds, so delete never silently orphans
 * groups or Bots. */
function seApplyInUse(state, sectionId) {
  var total = 0;
  var names = [];
  var maps = [state.rooms, state.bots, state.agents];
  for (var m = 0; m < maps.length; m++) {
    var map = maps[m] || {};
    for (var key in map) {
      if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
      var entry = map[key];
      if (entry && entry.sectionId === sectionId) {
        total += 1;
        if (entry.name) names.push(entry.name);
      }
    }
  }
  return { total: total, names: names };
}

/* Turn the plan into a step list against the current state. Pure: no writes,
 * so `dry` and the real run plan identically. `kinds` limits the batch to one
 * phase, because the host assigns ids to new sections: order and delete are
 * planned from a state read AFTER the creates have landed. */
function seApplyPlanSteps(state, plan, kinds) {
  var sections = (state.sections || []).slice();
  var steps = [];

  var want = kinds ? function (k) { return kinds.indexOf(k) >= 0; } : function () { return true; };

  if (want("rename")) for (var i = 0; i < plan.renames.length; i++) {
    var ren = plan.renames[i];
    var from = seApplyFind(sections, ren.from);
    var to = seApplyFind(sections, ren.to);
    if (to && !from) {
      steps.push({ kind: "rename", label: ren.to, outcome: "skip", why: "already named " + ren.to });
    } else if (from && to && from.id !== to.id) {
      steps.push({ kind: "rename", label: ren.from, outcome: "blocked", why: "both " + ren.from + " and " + ren.to + " exist" });
    } else if (!from) {
      steps.push({ kind: "rename", label: ren.from, outcome: "skip", why: "no section named " + ren.from });
    } else {
      steps.push({ kind: "rename", label: ren.from + " -> " + ren.to, id: from.id, name: ren.to });
    }
  }

  if (want("create")) for (var c = 0; c < plan.createIfMissing.length; c++) {
    var cn = plan.createIfMissing[c];
    var found = seApplyFind(sections, cn);
    if (found) steps.push({ kind: "create", label: cn, outcome: "skip", why: "exists" });
    else steps.push({ kind: "create", label: cn, name: cn });
  }

  var colorNames = want("color") ? Object.keys(plan.colors || {}) : [];
  for (var k = 0; k < colorNames.length; k++) {
    var colorName = colorNames[k];
    var wantColor = plan.colors[colorName];
    var sec = seApplyFind(sections, colorName);
    if (!sec) steps.push({ kind: "color", label: colorName, outcome: "skip", why: "section not present yet" });
    else if (sec.color === wantColor) steps.push({ kind: "color", label: colorName, outcome: "skip", why: "already " + wantColor });
    else steps.push({ kind: "color", label: colorName, id: sec.id, color: wantColor });
  }

  /* Order only when every planned name resolves: a partial order would leave
   * the unnamed sections in an arbitrary place. */
  if (want("order")) {
  var orderIds = [];
  var missingOrder = [];
  for (var o = 0; o < plan.order.length; o++) {
    var oid = seApplySectionId(sections, plan.order[o]);
    if (oid === null) missingOrder.push(plan.order[o]);
    else orderIds.push(oid);
  }
  if (missingOrder.length) {
    steps.push({ kind: "order", label: "section order", outcome: "blocked", why: "unknown section(s): " + missingOrder.join(", ") });
  } else {
    var already = sections.length === orderIds.length && sections.every(function (sec, idx) { return sec.id === orderIds[idx]; });
    if (already) steps.push({ kind: "order", label: "section order", outcome: "skip", why: "already in planned order" });
    else steps.push({ kind: "order", label: "section order", ids: orderIds, expected: plan.order.slice() });
  }
  }

  if (want("collapse")) for (var f = 0; f < plan.collapse.length; f++) {
    var foldName = plan.collapse[f];
    var fold = seApplyFind(sections, foldName);
    if (!fold) steps.push({ kind: "collapse", label: foldName, outcome: "skip", why: "section not present yet" });
    else if (fold.collapsed === true) steps.push({ kind: "collapse", label: foldName, outcome: "skip", why: "already collapsed" });
    else steps.push({ kind: "collapse", label: foldName, id: fold.id });
  }

  if (want("delete")) for (var d = 0; d < plan.delete.length; d++) {
    var del = plan.delete[d];
    var delSec = seApplyFind(sections, del.name);
    if (!delSec) {
      steps.push({ kind: "delete", label: del.name, outcome: "skip", why: "not present" });
      continue;
    }
    if (del.onlyIfEmpty !== false) {
      var use = seApplyInUse(state, delSec.id);
      if (use.total > 0) {
        steps.push({ kind: "delete", label: del.name, outcome: "blocked", why: "still holds " + use.total + " entr(ies): " + use.names.slice(0, 4).join(", ") });
        continue;
      }
    }
    steps.push({ kind: "delete", label: del.name, id: delSec.id });
  }

  return steps;
}

function seApplyRunStep(step) {
  if (step.kind === "rename") return seApplyCall("section-save", { id: step.id, name: step.name });
  if (step.kind === "create") return seApplyCall("section-save", { name: step.name });
  if (step.kind === "color") return seApplyCall("section-save", { id: step.id, color: step.color });
  if (step.kind === "collapse") return seApplyCall("section-save", { id: step.id, collapsed: true });
  if (step.kind === "order") return seApplyCall("section-order", { ids: step.ids });
  if (step.kind === "delete") return seApplyCall("section-delete", { id: step.id });
  return Promise.reject(new Error("unknown step kind " + step.kind));
}

function seApplySummarise(run, finalState) {
  var out = { done: [], skipped: [], blocked: [], failed: [] };
  for (var i = 0; i < run.length; i++) {
    var r = run[i];
    if (r.outcome === "done") out.done.push(r);
    else if (r.outcome === "skip") out.skipped.push(r);
    else if (r.outcome === "blocked") out.blocked.push(r);
    else out.failed.push(r);
  }
  var sections = (finalState && finalState.sections) || [];
  return {
    ok: out.failed.length === 0 && out.blocked.length === 0,
    done: out.done.length,
    skipped: out.skipped.length,
    blocked: out.blocked.length,
    failed: out.failed.length,
    steps: run,
    final: sections.map(function (sec) {
      return { id: sec.id, name: sec.name, color: sec.color || null, collapsed: sec.collapsed === true };
    }),
  };
}

/* Run the plan. Resolves with the report; never throws for a step failure, so
 * the caller always gets the whole picture. */
function seApplyExecute(options) {
  var opts = options || {};
  var plan = opts.plan || SE_APPLY_PLAN;
  var dry = opts.dry === true || (opts.dry === undefined && /[?&]se-apply=dry\b/.test(location.search));
  var run = [];

  /* Phase A: rename and create — sections the plan already knows by name. */
  var PHASE_A = ["rename", "create"];
  /* Phase B: colour, collapse, order and delete — all of these must see the
   * names (and the ids the host assigned) as Phase A left them. */
  var PHASE_B = ["color", "collapse", "order", "delete"];

  function runPhase(state, kinds) {
    var steps = seApplyPlanSteps(state, plan, kinds);
    var chain = Promise.resolve();
    steps.forEach(function (step) {
      chain = chain.then(function () {
        if (step.outcome === "skip" || step.outcome === "blocked") {
          run.push(step);
          return null;
        }
        return seApplyRunStep(step).then(function () {
          step.outcome = "done";
        }, function (err) {
          step.outcome = "failed";
          step.error = String((err && err.message) || err);
        }).then(function () {
          run.push(step);
        });
      });
    });
    return chain;
  }

  return seApplyCall("state", {}).then(function (state) {
    var previewA = seApplyPlanSteps(state, plan, PHASE_A);
    var previewB = seApplyPlanSteps(state, plan, PHASE_B);
    if (dry) {
      var preview = seApplySummarise(previewA.concat(previewB), state);
      preview.dry = true;
      preview.note = "dry run: order/delete are planned against the current state, so they may read blocked until creates land";
      return preview;
    }
    return runPhase(state, PHASE_A)
      .then(function () { return seApplyCall("state", {}); })
      .then(function (state2) { return runPhase(state2, PHASE_B); })
      .then(function () { return seApplyCall("state", {}).then(function (fresh) { return seApplySummarise(run, fresh); },
                                                         function () { return seApplySummarise(run, state); }); });
  }).then(function (report) {
    try { window.__SE_APPLY__ = report; } catch (e) {}
    try { localStorage.setItem(SE_APPLY_KEY, JSON.stringify(report)); } catch (e) {}
    try {
      if (typeof console !== "undefined" && console.table) {
        console.table(report.steps.map(function (s) {
          return { kind: s.kind, label: s.label, outcome: s.outcome, why: s.why || "", error: s.error || "" };
        }));
      }
      console.log("[sidebar-enhance] section apply:", report.ok ? "OK" : "NOT OK", report);
    } catch (e) {}
    return report;
  });
}

try { window.__seSectionApply = seApplyExecute; } catch (e) {}

/* Load-time trigger, opt-in only: never touch layout behind the user's back. */
try {
  if (/[?&]se-apply(=|&|$)/.test(location.search)) {
    var seApplyDelay = /[?&]se-apply=dry\b/.test(location.search) ? 400 : 1200;
    setTimeout(function () {
      seApplyExecute().catch(function (err) {
        try { console.error("[sidebar-enhance] section apply failed:", err); } catch (e) {}
      });
    }, seApplyDelay);
  }
} catch (e) {}
