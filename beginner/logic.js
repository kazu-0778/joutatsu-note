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

  var api = { DEFAULT_STEPS: DEFAULT_STEPS, uid: uid, ymd: ymd, presetChecks: presetChecks, newWork: newWork };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BN = api;
})(typeof window !== "undefined" ? window : globalThis);
