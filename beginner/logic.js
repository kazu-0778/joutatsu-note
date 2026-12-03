/* 初心者モードのロジック（ブラウザでも Node でも動く） */
(function (root) {
  "use strict";
  var P = (typeof module !== "undefined" && module.exports) ? require("./presets.js") : root.BN_PRESETS;
  var DEFAULT_STEPS = P.DEFAULT_STEPS;

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function ymd(date) {
    var m = date.getMonth() + 1, d = date.getDate();
    return date.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
  }
  function presetChecks(category, pointIndex, stepName) {
    var cat = P.categories[category];
    var pt = cat && cat.points[pointIndex];
    var list = (pt && pt.checks && pt.checks[stepName]) || [];
    return list.map(function (text) {
      return { id: uid(), text: text, checked: false, source: "preset" };
    });
  }
  function newWork(opts, now) {
    var custom = typeof opts.text === "string" && opts.text !== "";
    var text = custom ? opts.text : "";
    if (!custom) {
      var cat = P.categories[opts.category];
      var pt = cat && cat.points[opts.pointIndex];
      text = pt ? pt.text : "";
    }
    return {
      id: uid(),
      mode: "focus",
      status: "wip",
      title: opts.title || "",
      tags: [],
      focus: { category: opts.category, text: text, custom: custom },
      steps: DEFAULT_STEPS.map(function (name) {
        return {
          id: uid(), name: name, done: false,
          checks: custom ? [] : presetChecks(opts.category, opts.pointIndex, name),
          tasks: []
        };
      }),
      createdAt: ymd(now),
      updatedAt: now.toISOString()
    };
  }

  function copyWork(w, patch, now) {
    var c = {};
    for (var k in w) c[k] = w[k];
    for (var k2 in patch) { if (patch[k2] === undefined) delete c[k2]; else c[k2] = patch[k2]; }
    c.updatedAt = now.toISOString();
    return c;
  }
  function isWip(w) { return w.status === "wip" && !w.paused; }
  function currentWip(works) {
    var best = null;
    (works || []).forEach(function (w) {
      if (isWip(w) && (!best || String(w.updatedAt) > String(best.updatedAt))) best = w;
    });
    return best;
  }
  // 「描きかけは1枚」の制約はここ（startWork / resumeWork）だけに置く
  function pauseOthers(works, exceptId, now) {
    return (works || []).filter(function (w) { return isWip(w) && w.id !== exceptId; })
      .map(function (w) { return copyWork(w, { paused: true }, now); });
  }
  function startWork(works, work, now) {
    return { save: pauseOthers(works, work.id, now).concat([copyWork(work, {}, now)]) };
  }
  function resumeWork(works, id, now) {
    var target = (works || []).filter(function (w) { return w.id === id; })[0];
    if (!target) return { save: [] };
    return { save: pauseOthers(works, id, now).concat([copyWork(target, { paused: undefined }, now)]) };
  }
  function previousFocus(works) {
    var list = works || [];
    function t(w, k) { return String(w[k] || ""); }
    var done = list.filter(function (w) { return w.status === "done"; }).sort(function (a, b) {
      return t(a, "completedAt").localeCompare(t(b, "completedAt")) || t(a, "updatedAt").localeCompare(t(b, "updatedAt"));
    });
    if (done.length) return done[done.length - 1].focus || null;
    var paused = list.filter(function (w) { return w.status === "wip" && w.paused; }).sort(function (a, b) {
      return t(a, "updatedAt").localeCompare(t(b, "updatedAt"));
    });
    return paused.length ? (paused[paused.length - 1].focus || null) : null;
  }
  function stats(works) {
    var r = { drawn: 0, stepsDone: 0, yes: 0, some: 0, byFocus: [] };
    var idx = {};
    (works || []).forEach(function (w) {
      (w.steps || []).forEach(function (s) { if (s.done) r.stepsDone++; });
      if (w.status !== "done") return;
      r.drawn++;
      var res = w.focusReview && w.focusReview.result;
      if (res === "yes") r.yes++; else if (res === "some") r.some++;
      var text = w.focus && w.focus.text;
      if (text) {
        if (idx[text] === undefined) { idx[text] = r.byFocus.length; r.byFocus.push({ text: text, count: 0 }); }
        r.byFocus[idx[text]].count++;
      }
    });
    return r;
  }

  var api = { DEFAULT_STEPS: DEFAULT_STEPS, uid: uid, ymd: ymd, presetChecks: presetChecks, newWork: newWork,
    currentWip: currentWip, startWork: startWork, resumeWork: resumeWork, previousFocus: previousFocus, stats: stats };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BN = api;
})(typeof window !== "undefined" ? window : globalThis);
