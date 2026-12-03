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

  var CHECKS_HEADER = "【上達ノート用チェック】";
  var PROMPT_FIRST_LINE = "イラストの練習をしています。今回のポイントに合う、工程ごとのチェックを考えてください。";
  var CHECK_PLACEHOLDER = "チェック文";
  function buildChecksPrompt(work) {
    var f = work.focus || {};
    var cat = P.categories[f.category];
    var names = (work.steps || []).map(function (s) { return s.name; });
    var lines = [PROMPT_FIRST_LINE, ""];
    lines.push("今回のポイント：" + (f.text || ""));
    if (cat) lines.push("ポイントの種類：" + cat.label);
    lines.push("工程：" + names.join("、"), "");
    lines.push("お願い");
    lines.push("・工程ごとに1〜2個、チェックを出してください");
    lines.push("・初心者向けのやさしい言葉で、「できた」と確かめられる形にしてください");
    lines.push("・かかる長さや速さには触れないでください");
    lines.push("・次の形式のコードブロック1つで答えてください（先頭行は見出し、以降は「工程名：チェック文」）", "");
    lines.push("```", CHECKS_HEADER);
    names.forEach(function (n) { lines.push(n + "：" + CHECK_PLACEHOLDER); });
    lines.push("```");
    return lines.join("\n");
  }
  function parseChecksReply(text, stepNames) {
    var lines = String(text || "").split(/\r?\n/);
    var start = -1;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].indexOf(CHECKS_HEADER) !== -1) { start = i; break; }
    }
    if (start < 0) return null;
    // 自分の相談文をそのまま貼ったときは読み取らない
    if (String(text || "").indexOf(PROMPT_FIRST_LINE) !== -1) return null;
    var out = { items: [], unmatched: [] };
    var inFence = false;
    for (var k = 0; k < start; k++) {
      if (lines[k].trim().indexOf("```") === 0) inFence = !inFence;
    }
    for (var j = start + 1; j < lines.length; j++) {
      var line = lines[j].trim();
      if (line.indexOf("```") === 0) {
        if (inFence) break;
        inFence = true;
        continue;
      }
      line = line.replace(/^[・\-*•]\s*/, "");
      if (!line) continue;
      var m = /[：:]/.exec(line);
      if (!m) continue;
      var name = line.slice(0, m.index).trim();
      var body = line.slice(m.index + 1).trim();
      if (!body || body === CHECK_PLACEHOLDER) continue;
      if ((stepNames || []).indexOf(name) !== -1) out.items.push({ step: name, text: body });
      else out.unmatched.push(line);
    }
    return out;
  }
  function applyAiChecks(work, parsed) {
    var c = copyWork(work, {}, new Date(0));
    c.updatedAt = work.updatedAt;
    if (work.updatedAt === undefined) delete c.updatedAt;
    c.steps = (work.steps || []).map(function (s, idx) {
      var kept = (s.checks || []).filter(function (k) { return k.source === "user"; })
        .map(function (k) { return JSON.parse(JSON.stringify(k)); });
      var added = [];
      (parsed.items || []).forEach(function (it) { if (it.step === s.name) added.push(it.text); });
      if (idx === 0) (parsed.unmatched || []).forEach(function (u) { added.push("その他：" + u); });
      var step = JSON.parse(JSON.stringify(s));
      step.checks = kept.concat(added.map(function (t) {
        return { id: uid(), text: t, checked: false, source: "ai" };
      }));
      return step;
    });
    return c;
  }

  var api = { DEFAULT_STEPS: DEFAULT_STEPS, uid: uid, ymd: ymd, presetChecks: presetChecks, newWork: newWork,
    currentWip: currentWip, startWork: startWork, resumeWork: resumeWork, previousFocus: previousFocus, stats: stats,
    buildChecksPrompt: buildChecksPrompt, parseChecksReply: parseChecksReply, applyAiChecks: applyAiChecks };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BN = api;
})(typeof window !== "undefined" ? window : globalThis);
