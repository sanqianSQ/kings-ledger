(function () {
  "use strict";

  var DATA = window.QUIZ_DATA;
  if (!DATA || !Array.isArray(DATA.questions)) {
    document.getElementById("homeView").innerHTML = "<p style='padding:24px'>题库加载失败，请刷新页面重试。</p>";
    return;
  }

  var STORE_KEY = "kings-ledger-v1";
  var QUESTIONS = DATA.questions;
  var byId = {};
  QUESTIONS.forEach(function (q) { byId[q.id] = q; });

  var KIND_LABEL = { single: "单项选择", multiple: "多项选择", judge: "判断题" };
  var KIND_SHORT = { single: "单选", multiple: "多选", judge: "判断" };
  var MODE_LABEL = { classic: "经典版", shuffle: "乱序版" };
  var INSTRUCTION = {
    single: "点击一个选项，马上看答案",
    multiple: "可多选 · 选好所有答案后提交",
    judge: "判断这句话，点击「对」或「错」"
  };

  var POOLS = {
    all: QUESTIONS.map(function (q) { return q.id; }),
    single: QUESTIONS.filter(function (q) { return q.kind === "single"; }).map(function (q) { return q.id; }),
    multiple: QUESTIONS.filter(function (q) { return q.kind === "multiple"; }).map(function (q) { return q.id; }),
    judge: QUESTIONS.filter(function (q) { return q.kind === "judge"; }).map(function (q) { return q.id; })
  };

  var CORRECT_QUOTES = [
    "这就是天选之子的手感。",
    "好球，把气势打出来。",
    "这题拿捏，下一个回合继续。",
    "篮板、推进、命中，一气呵成。",
    "主场的声音，你听见了吗。",
    "稳，球进了，分也记上了。",
    "防守给你压力，你用答案回应。",
    "这一球，够硬。",
    "节奏在你手里。",
    "账面上，又多了一场胜利。"
  ];
  var COMBO_LINES = {
    3: "连击 3 球，手感来了。",
    5: "连续 5 球命中，得分上双。球馆起立。",
    10: "连续得分上双停不下来 —— 天选之子模式。"
  };
  var WRONG_QUOTES = [
    "打铁而已，回放看过了，下一球打回来。",
    "这球弹框而出，别急，调整一下出手点。",
    "失误不可怕，可怕的是不回放。录像已经收好。",
    "篮筐今天不听话，下一球让它听话。",
    "没进就是没进，回去复盘，再来。",
    "这一球记在录像回放里了，回头把它打成高光。",
    "手感会回来的，先把这球看明白。",
    "别低头，系列赛才刚开始。",
    "打铁声很响，但你还有下一次出手。",
    "问题不大，录像回放已经替你记仇了。"
  ];
  var EGG_DENIALS = ["真不是彩蛋", "说了不是彩蛋", "真不是，别戳了", "你这人怎么不信呢", "都说了不是彩蛋"];
  var EGG_REAL_TEXT = "2016 年，1 比 3 落后，然后连赢三场。你也是，别提前认输。";

  var $ = function (id) { return document.getElementById(id); };

  function defaultState() {
    return {
      version: 1,
      seen: {},
      totals: { attempts: 0, correct: 0 },
      wrong: {},
      favorites: [],
      maxCombo: 0,
      lastMode: "classic",
      points: 0,
      audioOn: true,
      shotClock: false,
      session: null
    };
  }
  var state = defaultState();
  var view = "home";
  var setupFrom = "home";
  var setupMode = "classic";
  var setupScope = "all";
  var setupDraw = "10";
  var wrongTab = "active";
  var confirmCallback = null;
  var toastTimer = null;
  var activeTrigger = null;
  var eggCount = 0;
  var eggReal = false;

  /* ---------------- utils ---------------- */
  function svgUse(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function shuffleDifferent(keys) {
    if (keys.length < 2) return keys.slice();
    var original = keys.join("");
    var out = shuffle(keys);
    var guard = 0;
    while (out.join("") === original && guard < 30) { out = shuffle(keys); guard++; }
    if (out.join("") === original) { out.push(out.shift()); }
    return out;
  }
  function pickQuote(list, last) {
    if (!list.length) return "";
    var pool = list.length > 1 ? list.filter(function (x) { return x !== last; }) : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function optionKeys(q) { return q.options.map(function (o) { return o.key; }); }
  function optionByKey(q, key) {
    for (var i = 0; i < q.options.length; i++) if (q.options[i].key === key) return q.options[i];
    return null;
  }
  function isCorrect(q, selected) {
    var wanted = q.answer.slice().sort();
    var got = selected.slice().sort();
    return wanted.length === got.length && wanted.every(function (k, i) { return k === got[i]; });
  }
  function cleanKeys(q, keys) {
    if (!Array.isArray(keys)) return [];
    var allowed = optionKeys(q);
    return allowed.filter(function (k) { return keys.indexOf(k) !== -1; });
  }
  function optionOrderOf(s, q) {
    var order = s && s.optionOrders && s.optionOrders[q.id];
    if (!Array.isArray(order)) order = optionKeys(q);
    var allowed = optionKeys(q);
    var ok = order.length === allowed.length && allowed.every(function (k) { return order.indexOf(k) !== -1; });
    return ok ? order : optionKeys(q);
  }
  function displayKeyFor(s, q, origKey) {
    if (q.kind === "judge") return origKey === "T" ? "对" : "错";
    var order = optionOrderOf(s, q);
    var idx = order.indexOf(origKey);
    return idx >= 0 ? "ABCD".charAt(idx) : origKey;
  }
  function keyMapOf(s, q) {
    var map = {};
    optionOrderOf(s, q).forEach(function (k, i) { map[k] = q.kind === "judge" ? (k === "T" ? "对" : "错") : "ABCD".charAt(i); });
    return map;
  }
  function localizeNote(s, q, note) {
    if (!note) return "";
    if (q.kind === "judge" || !s || s.mode !== "shuffle") return note;
    var map = keyMapOf(s, q);
    return note.replace(/(^|[^A-Za-z0-9])([A-D]+)(?![A-Za-z0-9])/g, function (whole, pre, seq) {
      var mapped = seq.split("").map(function (ch) { return map[ch] || ch; }).sort(function (a, b) { return "ABCD".indexOf(a) - "ABCD".indexOf(b); }).join("");
      return pre + mapped;
    });
  }
  function shortAnswer(q, keys, s) {
    if (q.kind === "judge") {
      var opt = optionByKey(q, keys[0]);
      return keys[0] === "T" ? "正确（√）" : (opt ? "错误（×）" : keys.join("、"));
    }
    return keys.map(function (k) { return displayKeyFor(s, q, k); }).join("、");
  }
  function answerAnnouncement(q, keys, s) {
    if (q.kind === "judge") return shortAnswer(q, keys, s);
    return keys.map(function (k) {
      var opt = optionByKey(q, k);
      return displayKeyFor(s, q, k) + (opt ? " " + opt.text : "");
    }).join("；");
  }

  /* ---------------- persistence ---------------- */
  function normalizeSession(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.order)) return null;
    var order = [];
    var seen = {};
    raw.order.forEach(function (id) {
      if (byId[id] && !seen[id]) { seen[id] = true; order.push(id); }
    });
    if (!order.length) return null;
    if (raw.mode !== "classic" && raw.mode !== "shuffle") return null;
    var s = {
      id: raw.id || Date.now(),
      mode: raw.mode,
      scope: raw.scope || "all",
      draw: raw.draw || "10",
      title: raw.title || "练习",
      order: order,
      optionOrders: {},
      pos: 0,
      answers: {},
      drafts: {},
      combo: 0,
      maxCombo: 0,
      startedAt: raw.startedAt || Date.now(),
      lastQuote: ""
    };
    var pos = Number(raw.pos);
    s.pos = Number.isFinite(pos) ? Math.max(0, Math.min(order.length - 1, Math.floor(pos))) : 0;
    order.forEach(function (id) {
      var q = byId[id];
      var allowed = optionKeys(q);
      var ro = raw.optionOrders && raw.optionOrders[id];
      var valid = Array.isArray(ro) && ro.length === allowed.length && allowed.every(function (k) { return ro.indexOf(k) !== -1; });
      s.optionOrders[id] = valid ? ro.slice() : (s.mode === "shuffle" && q.kind !== "judge" ? shuffleDifferent(allowed) : allowed.slice());
    });
    var rawAnswers = raw.answers && typeof raw.answers === "object" ? raw.answers : {};
    Object.keys(rawAnswers).forEach(function (id) {
      if (!byId[id] || !seen[id]) return;
      var q = byId[id];
      var keys = cleanKeys(q, rawAnswers[id] && rawAnswers[id].selected);
      if (!keys.length) {
        if (rawAnswers[id] && rawAnswers[id].timedOut) s.answers[id] = { selected: [], correct: false, timedOut: true };
        return;
      }
      if (q.kind !== "multiple" && keys.length > 1) keys = keys.slice(0, 1);
      s.answers[id] = { selected: keys, correct: isCorrect(q, keys) };
    });
    var rawDrafts = raw.drafts && typeof raw.drafts === "object" ? raw.drafts : {};
    Object.keys(rawDrafts).forEach(function (id) {
      if (!byId[id] || !seen[id] || s.answers[id] || byId[id].kind !== "multiple") return;
      var keys = cleanKeys(byId[id], rawDrafts[id]);
      if (keys.length) s.drafts[id] = keys;
    });
    s.combo = Math.max(0, Math.floor(Number(raw.combo) || 0));
    s.maxCombo = Math.max(s.combo, Math.floor(Number(raw.maxCombo) || 0));
    s.title = raw.title || scopeTitle(raw.scope || "all", raw.draw || "10", order.length);
    return s;
  }

  function loadState() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return;
      var fresh = defaultState();
      if (saved.lastMode === "classic" || saved.lastMode === "shuffle") fresh.lastMode = saved.lastMode;
      if (saved.seen && typeof saved.seen === "object") {
        Object.keys(saved.seen).forEach(function (id) { if (byId[id]) fresh.seen[id] = true; });
      }
      if (saved.totals && typeof saved.totals === "object") {
        fresh.totals.attempts = Math.max(0, Math.floor(Number(saved.totals.attempts) || 0));
        fresh.totals.correct = Math.max(0, Math.min(fresh.totals.attempts, Math.floor(Number(saved.totals.correct) || 0)));
      }
      if (saved.wrong && typeof saved.wrong === "object") {
        Object.keys(saved.wrong).forEach(function (id) {
          var r = saved.wrong[id];
          if (!byId[id] || !r || typeof r !== "object") return;
          fresh.wrong[id] = {
            status: r.status === "corrected" ? "corrected" : "active",
            wrongCount: Math.max(1, Math.floor(Number(r.wrongCount) || 1)),
            lastWrong: Number(r.lastWrong) || 0,
            correctedAt: r.status === "corrected" ? (Number(r.correctedAt) || 0) : null
          };
        });
      }
      if (Array.isArray(saved.favorites)) {
        saved.favorites.forEach(function (id) { if (byId[id] && fresh.favorites.indexOf(id) === -1) fresh.favorites.push(id); });
      }
      fresh.maxCombo = Math.max(0, Math.floor(Number(saved.maxCombo) || 0));
      fresh.points = Math.max(0, Math.floor(Number(saved.points) || 0));
      fresh.audioOn = saved.audioOn !== false;
      fresh.shotClock = saved.shotClock === true;
      fresh.session = normalizeSession(saved.session);
      state = fresh;
    } catch (err) {
      /* Storage 不可用时本轮照常能刷，只是不落盘。 */
    }
  }
  function saveState() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (err) { /* ignore */ }
  }

  /* ---------------- session helpers ---------------- */
  function scopeTitle(scope, draw, count) {
    if (scope === "all") return "全部题目";
    if (scope === "single") return "单项选择";
    if (scope === "multiple") return "多项选择";
    if (scope === "judge") return "判断题";
    if (scope === "random") return "随机抽题 · " + count + " 题";
    if (scope === "wrong") return "录像回放重练";
    if (scope === "favorite") return "高光集锦重练";
    return "练习";
  }
  function wrongCounts() {
    var active = 0, corrected = 0;
    Object.keys(state.wrong).forEach(function (id) {
      if (state.wrong[id].status === "corrected") corrected++; else active++;
    });
    return { active: active, corrected: corrected, total: active + corrected };
  }
  function poolFor(scope) {
    if (scope === "wrong") return QUESTIONS.filter(function (q) { return state.wrong[q.id] && state.wrong[q.id].status === "active"; }).map(function (q) { return q.id; });
    if (scope === "favorite") return QUESTIONS.filter(function (q) { return state.favorites.indexOf(q.id) !== -1; }).map(function (q) { return q.id; });
    if (scope === "random") return POOLS.all.slice();
    return POOLS[scope] ? POOLS[scope].slice() : [];
  }
  function makeSession(mode, scope, draw) {
    var ids = poolFor(scope);
    if (scope === "random") {
      ids = shuffle(ids);
      if (draw !== "all") ids = ids.slice(0, Math.min(parseInt(draw, 10) || 10, ids.length));
    }
    var s = {
      id: Date.now(),
      mode: mode,
      scope: scope,
      draw: draw,
      title: scopeTitle(scope, draw, ids.length),
      order: ids,
      optionOrders: {},
      pos: 0,
      answers: {},
      drafts: {},
      combo: 0,
      maxCombo: 0,
      startedAt: Date.now(),
      lastQuote: ""
    };
    ids.forEach(function (id) {
      var q = byId[id];
      var keys = optionKeys(q);
      s.optionOrders[id] = (mode === "shuffle" && q.kind !== "judge") ? shuffleDifferent(keys) : keys.slice();
    });
    return s;
  }
  function currentSession() { return state.session; }
  function currentQuestion() {
    var s = state.session;
    return s ? byId[s.order[s.pos]] : null;
  }
  function counts(s) {
    var answered = 0, correct = 0;
    if (!s) return { answered: 0, correct: 0, wrong: 0, total: 0 };
    s.order.forEach(function (id) {
      if (s.answers[id]) { answered++; if (s.answers[id].correct) correct++; }
    });
    return { answered: answered, correct: correct, wrong: answered - correct, total: s.order.length };
  }
  function allAnswered(s) { return !!s && s.order.length > 0 && counts(s).answered === s.order.length; }
  function hasUnfinished() { return !!state.session && state.session.order.length > 0 && !allAnswered(state.session); }
  function sessionLabel(s) { return MODE_LABEL[s.mode] + " · " + s.title; }

  /* ---------------- views ---------------- */
  function showView(name) {
    view = name;
    if (name !== "quiz") clearFx();
    ["home", "setup", "quiz", "wrong", "fav"].forEach(function (v) {
      var el = $(v + "View");
      if (el) el.hidden = v !== name;
    });
    $("bottomNav").hidden = name !== "quiz";
    $("backBtn").hidden = name === "home";
    syncAudio();
    syncShotClock();
  }
  function scrollTop() { window.scrollTo({ top: 0, behavior: "auto" }); }

  function goHome() {
    closeAllTransient();
    showView("home");
    renderHome();
    scrollTop();
  }
  function closeAllTransient() {
    ["feedbackOverlay", "sheetOverlay", "resultOverlay", "confirmOverlay", "infoOverlay", "eggOverlay"].forEach(function (id) {
      if (!$(id).hidden) closeOverlay($(id));
    });
  }
  function goBack() {
    if (view === "setup") {
      if (setupFrom === "wrong") { showView("wrong"); renderWrong(); scrollTop(); }
      else if (setupFrom === "fav") { showView("fav"); renderFav(); scrollTop(); }
      else goHome();
    } else {
      goHome();
    }
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    var done = Object.keys(state.seen).length;
    $("homePoints").textContent = String(state.points || 0);
    $("homeDone").textContent = String(done);
    $("homeAcc").textContent = state.totals.attempts ? Math.round((state.totals.correct / state.totals.attempts) * 100) + "%" : "—";
    $("homeMaxCombo").textContent = String(state.maxCombo || 0);
    var wc = wrongCounts();
    $("homeWrongMeta").textContent = "待订正 " + wc.active + " · 已订正 " + wc.corrected;
    $("homeWrongBadge").hidden = wc.active === 0;
    $("homeWrongBadge").textContent = String(wc.active);
    $("homeFavMeta").textContent = "已收藏 " + state.favorites.length + " 题";
    $("homeFavBadge").hidden = state.favorites.length === 0;
    $("homeFavBadge").textContent = String(state.favorites.length);

    var s = state.session;
    var resume = hasUnfinished();
    $("resumeCard").hidden = !resume;
    if (resume) {
      var c = counts(s);
      $("resumeTitle").textContent = sessionLabel(s);
      $("resumeMeta").textContent = "已答 " + c.answered + " / " + c.total + " · 命中 " + c.correct + " 球";
      $("resumeBtn").innerHTML = '回到场上<svg class="icon"><use href="#i-arrow"></use></svg>';
    }
    $("startBtn").querySelector("span").textContent = state.session ? "抛镁粉 · 开新的一轮" : "抛镁粉 · 上场";
  }

  /* ---------------- setup ---------------- */
  function openSetup(from, presetScope) {
    setupFrom = from || "home";
    setupMode = (state.lastMode === "shuffle") ? "shuffle" : "classic";
    setupScope = presetScope || "all";
    setupDraw = "10";
    showView("setup");
    renderSetup();
    scrollTop();
  }
  function scopeCount(scope) {
    if (scope === "wrong") return wrongCounts().active;
    if (scope === "favorite") return state.favorites.length;
    return POOLS[scope] ? POOLS[scope].length : 0;
  }
  function renderSetup() {
    var wc = wrongCounts();
    $("scopeWrongMeta").textContent = "待订正 " + wc.active + " 题";
    $("scopeFavMeta").textContent = "已收藏 " + state.favorites.length + " 题";
    Array.prototype.forEach.call($("modeGrid").querySelectorAll("button[data-mode]"), function (btn) {
      var on = btn.dataset.mode === setupMode;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("modeNote").textContent = setupMode === "shuffle"
      ? "乱序版：单选、多选选项每轮重新洗牌；同一轮里刷新也不会变，判断题固定「对 / 错」。"
      : "经典版：选项顺序和卷面一致，适合先熟悉原题。";
    Array.prototype.forEach.call($("scopeGrid").querySelectorAll("button[data-scope]"), function (btn) {
      var scope = btn.dataset.scope;
      var empty = (scope === "wrong" && wc.active === 0) || (scope === "favorite" && state.favorites.length === 0);
      btn.disabled = empty;
      btn.classList.toggle("is-selected", scope === setupScope);
      btn.setAttribute("aria-pressed", scope === setupScope ? "true" : "false");
    });
    $("drawRow").hidden = setupScope !== "random";
    Array.prototype.forEach.call($("drawRow").querySelectorAll("button[data-draw]"), function (btn) {
      var on = btn.dataset.draw === setupDraw;
      btn.classList.toggle("is-selected", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var hint = "";
    if (setupScope === "random") {
      hint = setupDraw === "all"
        ? "从全部 " + QUESTIONS.length + " 题里随机排列，题目顺序也打乱；每道题的选项仍按你选的版本处理。"
        : "从 " + QUESTIONS.length + " 题里随机抽 " + setupDraw + " 道，题目顺序也打乱；每道题的选项仍按你选的版本处理。";
    } else if (setupScope === "wrong") {
      hint = wc.active ? "只练录像回放里待订正的 " + wc.active + " 题。命中就变「已订正」，再打铁会重新挂回待订正。" : "录像回放里暂时没有待订正的题，先去打几轮吧。";
    } else if (setupScope === "favorite") {
      hint = state.favorites.length ? "只练高光集锦里收藏的 " + state.favorites.length + " 题。" : "还没有收藏，刷题时点星星就能收进高光集锦。";
    } else {
      hint = scopeTitle(setupScope) + "，共 " + scopeCount(setupScope) + " 题，按原题顺序。";
    }
    $("scopeHint").textContent = hint;
    var emptySelection = (setupScope === "wrong" && wc.active === 0) || (setupScope === "favorite" && state.favorites.length === 0);
    $("beginRoundBtn").disabled = emptySelection;
    $("beginRoundBtn").querySelector("span").textContent = setupScope === "random" ? "随机抽题 · 开打" : "开打";
    var scBtn = $("shotClockToggle");
    if (scBtn) {
      scBtn.classList.toggle("is-on", !!state.shotClock);
      scBtn.setAttribute("aria-pressed", state.shotClock ? "true" : "false");
    }
  }
  function startRound() {
    var s = makeSession(setupMode, setupScope, setupDraw);
    if (!s.order.length) { showToast(setupScope === "wrong" ? "录像回放里没有待订正的题" : "这个范围里暂时没有题"); return; }
    state.lastMode = setupMode;
    state.session = s;
    saveState();
    chalkFrom($("beginRoundBtn"));
    showView("quiz");
    renderQuiz();
    scrollTop();
    $("liveRegion").textContent = "开始" + MODE_LABEL[s.mode] + "的" + s.title + "，共 " + s.order.length + " 题。";
  }

  /* ---------------- quiz rendering ---------------- */
  function renderOverview(s) {
    var c = counts(s);
    $("roundLabel").textContent = sessionLabel(s);
    $("answeredNumber").textContent = String(c.answered);
    $("totalNumber").textContent = String(c.total);
    $("accuracyText").textContent = c.answered ? Math.round((c.correct / c.answered) * 100) + "%" : "—";
    var nextScore = String(c.correct * 2);
    if ($("roundScore").textContent !== nextScore) {
      $("roundScore").textContent = nextScore;
      var scoreBox = $("roundScore").parentElement;
      scoreBox.classList.remove("is-bump");
      void scoreBox.offsetWidth;
      scoreBox.classList.add("is-bump");
      window.setTimeout(function () { scoreBox.classList.remove("is-bump"); }, 520);
    }
    $("correctNumber").textContent = String(c.correct);
    $("wrongNumber").textContent = String(c.wrong);
    $("comboNumber").textContent = String(s.combo || 0);
    $("comboLabel").textContent = (s.combo || 0) >= 5 ? "连续得分上双" : "连击";
    $("comboStat").classList.toggle("is-hot", (s.combo || 0) >= 3);
    $("progressFill").style.width = (c.total ? (c.answered / c.total) * 100 : 0) + "%";
    $("progressTrack").setAttribute("aria-valuemax", String(c.total));
    $("progressTrack").setAttribute("aria-valuenow", String(c.answered));
    $("progressTrack").setAttribute("aria-valuetext", "已答 " + c.answered + " / " + c.total + " 题");
    $("sheetCount").textContent = c.answered + "/" + c.total;
  }
  function renderOption(s, q, option, displayIndex, answer, draft) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option";
    btn.dataset.key = option.key;
    btn.setAttribute("aria-pressed", "false");

    var key = document.createElement("span");
    key.className = "option-key";
    key.setAttribute("aria-hidden", "true");
    key.textContent = q.kind === "judge" ? (option.key === "T" ? "对" : "错") : "ABCD".charAt(displayIndex);

    var text = document.createElement("span");
    text.className = "option-text";
    text.textContent = option.text;

    var mark = document.createElement("span");
    mark.className = "option-mark";
    mark.setAttribute("aria-hidden", "true");

    if (answer) {
      btn.disabled = true;
      var isRight = q.answer.indexOf(option.key) !== -1;
      var isPicked = answer.selected.indexOf(option.key) !== -1;
      if (isRight) {
        btn.classList.add("is-correct");
        mark.innerHTML = svgUse("check");
      } else if (isPicked) {
        btn.classList.add("is-wrong");
        mark.innerHTML = svgUse("x");
      } else {
        btn.classList.add("is-dim");
      }
    } else {
      var selected = draft.indexOf(option.key) !== -1;
      if (selected) {
        btn.classList.add("is-selected");
        btn.setAttribute("aria-pressed", "true");
        mark.innerHTML = svgUse("check");
      }
    }
    btn.appendChild(key);
    btn.appendChild(text);
    btn.appendChild(mark);
    return btn;
  }
  function renderOptions(s, q) {
    var wrap = $("options");
    var answer = s.answers[q.id] || null;
    var draft = s.drafts[q.id] || [];
    wrap.innerHTML = "";
    var order = optionOrderOf(s, q);
    order.forEach(function (origKey, displayIndex) {
      var option = optionByKey(q, origKey);
      if (option) wrap.appendChild(renderOption(s, q, option, displayIndex, answer, draft));
    });
  }
  function renderInline(s, q) {
    var answer = s.answers[q.id];
    var box = $("inlineResult");
    if (!answer) { box.hidden = true; box.classList.remove("is-wrong"); return; }
    box.hidden = false;
    box.classList.toggle("is-wrong", !answer.correct);
    $("inlineSymbol").innerHTML = svgUse(answer.correct ? "check" : "x");
    $("inlineTitle").textContent = answer.correct ? "好球！" : (answer.timedOut || !answer.selected.length ? "24 秒违例" : "打铁了");
    $("inlineDetail").textContent = "正确答案：" + shortAnswer(q, q.answer, s);
  }
  function renderFavButton(q) {
    var on = state.favorites.indexOf(q.id) !== -1;
    var btn = $("favBtn");
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? "取消收藏本题" : "收藏本题");
    $("favLabel").textContent = on ? "已收藏" : "收藏";
  }
  function renderQuestion(s, q) {
    var card = $("questionCard");
    card.dataset.kind = q.kind;
    $("typeLabel").textContent = KIND_LABEL[q.kind];
    $("questionIndex").innerHTML = String(s.pos + 1).padStart(2, "0") + "<small> / " + s.order.length + "</small>";
    $("questionStem").textContent = q.stem;
    $("instruction").textContent = INSTRUCTION[q.kind];
    renderFavButton(q);
    renderOptions(s, q);

    var answer = s.answers[q.id];
    var multiAction = $("multiAction");
    if (q.kind === "multiple" && !answer) {
      var draft = s.drafts[q.id] || [];
      multiAction.hidden = false;
      $("multiHint").textContent = draft.length ? "已选 " + draft.length + " 项，还可以继续选" : "可以选多项，选好所有答案后提交";
      $("submitBtn").disabled = draft.length === 0;
      $("submitBtn").textContent = draft.length ? "提交答案（" + draft.length + " 项）" : "提交答案";
    } else {
      multiAction.hidden = true;
      $("submitBtn").disabled = true;
    }
    renderInline(s, q);
  }
  function renderNav(s) {
    $("prevBtn").disabled = s.pos === 0;
    var done = allAnswered(s);
    $("nextLabel").textContent = done ? "看成绩" : "下一题";
    $("nextBtn").setAttribute("aria-label", done ? "查看本轮成绩" : "下一题");
  }
  function renderQuiz() {
    var s = currentSession();
    if (!s) { goHome(); return; }
    var q = currentQuestion();
    if (!q) { goHome(); return; }
    renderOverview(s);
    renderQuestion(s, q);
    renderNav(s);
    syncAudio();
    syncShotClock();
  }

  /* ---------------- quiz interactions ---------------- */
  function showToast(message) {
    var toast = $("toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("is-visible"); }, 1900);
  }
  function syncBodyLock() {
    var open = false;
    Array.prototype.forEach.call(document.querySelectorAll(".overlay"), function (ov) { if (!ov.hidden) open = true; });
    document.body.classList.toggle("modal-open", open);
  }
  function visibleOverlay() {
    var shown = [];
    Array.prototype.forEach.call(document.querySelectorAll(".overlay"), function (ov) { if (!ov.hidden) shown.push(ov); });
    return shown.length ? shown[shown.length - 1] : null;
  }
  function openOverlay(overlay, focusTarget) {
    if (!activeTrigger) activeTrigger = document.activeElement;
    if (overlay.id !== "feedbackOverlay") clearFx();
    overlay.hidden = false;
    syncBodyLock();
    syncShotClock();
    window.setTimeout(function () {
      if (focusTarget && document.contains(focusTarget)) focusTarget.focus({ preventScroll: true });
    }, 40);
  }
  function closeOverlay(overlay) {
    overlay.hidden = true;
    if (overlay.id === "confirmOverlay") confirmCallback = null;
    if (overlay.id === "eggOverlay") { eggCount = 0; eggReal = false; }
    if (overlay.id === "eggOverlay" && $("easterCard")) $("easterCard").classList.remove("is-real", "bump");
    syncBodyLock();
    activeTrigger = null;
    syncShotClock();
  }
  function focusFirstOption() {
    if (view !== "quiz") return;
    window.setTimeout(function () {
      var first = $("options").querySelector("button.option");
      if (first && !first.disabled) first.focus({ preventScroll: true });
    }, 30);
  }
  function scrollToCard() {
    if (view !== "quiz") return;
    var top = $("questionCard").getBoundingClientRect().top + window.pageYOffset - 10;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
  function answerRow(tag, keys, origKeys, q, s, extraClass) {
    var order = optionOrderOf(s, q);
    var sorted = keys.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    var items;
    if (!sorted.length) {
      items = '<div class="answer-item is-empty"><span class="answer-key">∅</span><span class="answer-text">超时没出手（24 秒违例）</span></div>';
    } else {
      items = sorted.map(function (key) {
        var option = optionByKey(q, key);
        return '<div class="answer-item"><span class="answer-key">' + escapeHtml(displayKeyFor(s, q, key)) +
          '</span><span class="answer-text">' + escapeHtml(option ? option.text : "") + "</span></div>";
      }).join("");
    }
    return '<div class="answer-row ' + (extraClass || "") + '"><span class="answer-tag">' + escapeHtml(tag) +
      '</span><div class="answer-value">' + items + "</div></div>";
  }
  function nextUnansweredIndex(s) {
    for (var step = 1; step <= s.order.length; step++) {
      var idx = (s.pos + step) % s.order.length;
      if (!s.answers[s.order[idx]]) return idx;
    }
    return -1;
  }
  function updateWrongBook(id, correct) {
    var rec = state.wrong[id];
    var now = Date.now();
    if (!correct) {
      if (rec) {
        rec.status = "active";
        rec.wrongCount = (rec.wrongCount || 0) + 1;
        rec.lastWrong = now;
        rec.correctedAt = null;
      } else {
        state.wrong[id] = { status: "active", wrongCount: 1, lastWrong: now, correctedAt: null };
      }
    } else if (rec && rec.status === "active") {
      rec.status = "corrected";
      rec.correctedAt = now;
    }
  }
  function openFeedback(q, answer, s) {
    var correct = answer.correct;
    var timedOut = !!(answer.timedOut || !answer.selected.length);
    $("feedbackIcon").classList.toggle("is-wrong", !correct);
    $("feedbackIcon").classList.toggle("is-timeout", timedOut && !correct);
    $("feedbackIcon").innerHTML = svgUse(correct ? "check" : "x");
    $("feedbackEyebrow").textContent = timedOut
      ? "24 秒违例 · 进攻超时"
      : correct
        ? ((s.combo || 0) >= 5
          ? "连续得分上双 ×" + s.combo + " · 命中 +2"
          : ((s.combo || 0) >= 2 ? "连续得分 ×" + s.combo + " · 命中 +2" : "命中 +2 · SWISH"))
        : "打铁 · 未命中";
    $("feedbackTitle").textContent = timedOut ? "超时了，球没出手" : correct ? "好球！" : "打铁了";
    $("feedbackSubtitle").textContent = s.lastQuote || "";
    $("answerPanel").innerHTML =
      answerRow("正确答案", q.answer, null, q, s, "is-right") +
      answerRow("你的答案", answer.selected, null, q, s, "is-yours" + (correct ? "" : " is-wrong"));
    var note = $("feedbackNote");
    if (q.note) {
      note.hidden = false;
      $("feedbackNoteText").textContent = localizeNote(s, q, q.note);
    } else {
      note.hidden = true;
      $("feedbackNoteText").textContent = "";
    }
    $("continueLabel").textContent = nextUnansweredIndex(s) === -1 ? "查看成绩" : "下一题";
    $("liveRegion").textContent = (correct ? "回答正确。" : timedOut ? "24 秒违例，超时未答。" : "回答错误。") + "正确答案：" + answerAnnouncement(q, q.answer, s) + "。" + (s.lastQuote || "");
    openOverlay($("feedbackOverlay"), $("continueBtn"));
  }
  function submitAnswer(keys) {
    var q = currentQuestion();
    var s = currentSession();
    if (!q || !s || s.answers[q.id]) return;
    var selected = cleanKeys(q, keys);
    if (!selected.length) return;
    if (q.kind !== "multiple") selected = selected.slice(0, 1);
    var correct = isCorrect(q, selected);
    s.answers[q.id] = { selected: selected, correct: correct };
    delete s.drafts[q.id];
    s.combo = correct ? (s.combo || 0) + 1 : 0;
    if (s.combo > (s.maxCombo || 0)) s.maxCombo = s.combo;
    if (s.combo > (state.maxCombo || 0)) state.maxCombo = s.combo;
    if (correct && COMBO_LINES[s.combo]) s.lastQuote = COMBO_LINES[s.combo];
    else s.lastQuote = correct ? pickQuote(CORRECT_QUOTES, s.lastQuote) : pickQuote(WRONG_QUOTES, s.lastQuote);
    state.totals.attempts += 1;
    if (correct) {
      state.totals.correct += 1;
      state.points = (Number(state.points) || 0) + 2;
    }
    state.seen[q.id] = true;
    updateWrongBook(q.id, correct);
    saveState();
    renderQuiz();
    playSfx(correct ? "dunk" : "man");
    triggerFx(correct);
    openFeedback(q, s.answers[q.id], s);
  }
  function redoCurrent() {
    var q = currentQuestion();
    var s = currentSession();
    if (!q || !s) return;
    delete s.answers[q.id];
    delete s.drafts[q.id];
    shotKey = "";
    shotLeftMs = 24000;
    clearFx();
    saveState();
    closeOverlay($("feedbackOverlay"));
    renderQuiz();
    if (view === "quiz") scrollToCard();
    focusFirstOption();
  }
  function goToIndex(index) {
    var s = currentSession();
    if (!s || index < 0 || index >= s.order.length) return;
    s.pos = index;
    clearFx();
    saveState();
    renderQuiz();
    scrollToCard();
  }
  function goNext() {
    var s = currentSession();
    if (!s) return;
    if (allAnswered(s)) { showResult(); return; }
    if (s.pos < s.order.length - 1) {
      goToIndex(s.pos + 1);
    } else {
      var first = -1;
      for (var i = 0; i < s.order.length; i++) { if (!s.answers[s.order[i]]) { first = i; break; } }
      if (first !== -1) goToIndex(first); else showResult();
    }
  }
  function goPrev() {
    var s = currentSession();
    if (s && s.pos > 0) goToIndex(s.pos - 1);
  }
  function continueAfterFeedback() {
    var s = currentSession();
    if (!s) return;
    var next = nextUnansweredIndex(s);
    closeOverlay($("feedbackOverlay"));
    clearFx();
    if (next === -1) {
      showResult();
    } else {
      s.pos = next;
      saveState();
      renderQuiz();
      scrollToCard();
      focusFirstOption();
    }
  }
  function toggleFavorite() {
    var q = currentQuestion();
    if (!q) return;
    var at = state.favorites.indexOf(q.id);
    var added = at === -1;
    if (added) state.favorites.push(q.id); else state.favorites.splice(at, 1);
    saveState();
    renderFavButton(q);
    $("liveRegion").textContent = added ? "已收藏本题。" : "已取消收藏本题。";
    showToast(added ? "已收进高光集锦" : "已取消收藏");
  }

  /* ---------------- answer sheet ---------------- */
  function buildPalette() {
    var s = currentSession();
    if (!s) return;
    var grid = $("paletteGrid");
    grid.innerHTML = "";
    s.order.forEach(function (id, index) {
      var q = byId[id];
      var answer = s.answers[id];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "palette-item";
      btn.textContent = String(index + 1);
      if (answer) btn.classList.add(answer.correct ? "is-right" : "is-wrong");
      if (index === s.pos) btn.classList.add("is-current");
      btn.setAttribute("aria-label", "第 " + (index + 1) + " 题，" + KIND_LABEL[q.kind] + (answer ? (answer.correct ? "，答对" : "，答错") : "，未答"));
      btn.addEventListener("click", function () {
        closeOverlay($("sheetOverlay"));
        goToIndex(index);
        focusFirstOption();
      });
      grid.appendChild(btn);
    });
    var c = counts(s);
    $("paletteSummary").textContent = "已答 " + c.answered + " / " + c.total + " · 答对 " + c.correct + " · 答错 " + c.wrong;
  }
  function openSheet() { buildPalette(); openOverlay($("sheetOverlay"), $("closeSheetBtn")); }

  /* ---------------- result ---------------- */
  function verdictLines(c) {
    if (c.correct === c.total) return ["天选之子，实至名归。", "全中。这一夜，球馆只喊你的名字。"];
    if (c.correct === 0) return ["今晚手感冰凉，回去看录像，下一场再打。", "0 分不是终点，是反弹的起点。"];
    if (c.wrong === 1) return ["就差一球，三双变准三双。下一场补回来。"];
    var pct = c.total ? (c.correct / c.total) * 100 : 0;
    if (pct >= 80) return ["全明星级的命中率，稳得很。"];
    if (pct >= 60) return ["首发水准，再抠几处细节就能打关键球。"];
    return ["替补登场也有亮点，录像回放已经替你记好了。"];
  }
  function showResult() {
    var s = currentSession();
    if (!s || !allAnswered(s)) return;
    var c = counts(s);
    var pct = c.total ? Math.round((c.correct / c.total) * 100) : 0;
    var perfect = c.total > 0 && c.correct === c.total;
    $("resultPct").textContent = pct + "%";
    $("scoreRing").style.setProperty("--pct", pct + "%");
    $("resultEyebrow").textContent = "FINAL BOX SCORE · " + (s.mode === "shuffle" ? "乱序版" : "经典版");
    $("resultTitle").textContent = perfect ? "总冠军！" : pct >= 80 ? "全明星之夜" : pct >= 60 ? "首发表现" : "比赛结束";
    $("resultCard").classList.toggle("is-champion", perfect);
    $("champCrown").hidden = !perfect;
    var lines = verdictLines(c);
    $("resultQuip").innerHTML = lines.map(function (l) { return "<p>" + escapeHtml(l) + "</p>"; }).join("");
    $("resultSub").innerHTML = "<span>本轮得分 " + (c.correct * 2) + " 分</span> · <span>共 " + c.total + " 题</span> · <span>命中 " + c.correct + "</span> · <span>打铁 " + c.wrong + "</span> · <span>最高连击 ×" + (s.maxCombo || 0) + "</span>";
    var kinds = [];
    s.order.forEach(function (id) { var k = byId[id].kind; if (kinds.indexOf(k) === -1) kinds.push(k); });
    kinds.sort(function (a, b) { return ["single", "multiple", "judge"].indexOf(a) - ["single", "multiple", "judge"].indexOf(b); });
    $("resultBreakdown").innerHTML = kinds.map(function (kind) {
      var total = 0, got = 0;
      s.order.forEach(function (id) {
        if (byId[id].kind !== kind) return;
        total++;
        if (s.answers[id] && s.answers[id].correct) got++;
      });
      return '<span class="breakdown-chip">' + KIND_LABEL[kind] + " 答对 " + got + " / " + total + "</span>";
    }).join("");
    $("reviewBtn").textContent = c.wrong ? "回看错题" : "回看题目";
    openOverlay($("resultOverlay"), $("retryRoundBtn"));
    syncAudio();
    $("liveRegion").textContent = "赛后数据：本轮得分 " + (c.correct * 2) + " 分，命中率 " + pct + "%，命中 " + c.correct + " 题，打铁 " + c.wrong + " 题。" + lines.join("");
  }
  function reviewAfterResult() {
    var s = currentSession();
    if (!s) return;
    var target = 0;
    for (var i = 0; i < s.order.length; i++) {
      if (s.answers[s.order[i]] && !s.answers[s.order[i]].correct) { target = i; break; }
    }
    closeOverlay($("resultOverlay"));
    goToIndex(target);
    showToast(counts(s).wrong ? "已回到第一道错题" : "回到题目里看看");
  }
  function retryRound() {
    var s = currentSession();
    if (!s) return;
    var fresh = makeSession(s.mode, s.scope, s.draw);
    if (!fresh.order.length) {
      showToast(s.scope === "wrong" ? "录像回放里没有待订正的题了，去首页看看吧" : "这个范围里暂时没有题");
      renderQuiz();
      return;
    }
    state.session = fresh;
    saveState();
    renderQuiz();
    scrollTop();
    showToast("新的一场，开打");
    $("liveRegion").textContent = "新的一场开始，共 " + fresh.order.length + " 题。";
    if (view === "quiz") focusFirstOption();
  }

  /* ---------------- confirm ---------------- */
  function openConfirm(title, text, okLabel, callback) {
    $("confirmTitle").textContent = title;
    $("confirmText").textContent = text;
    $("confirmOkBtn").textContent = okLabel || "确定";
    confirmCallback = callback;
    openOverlay($("confirmOverlay"), $("confirmCancelBtn"));
  }
  function resetRound() {
    var s = currentSession();
    if (!s) return;
    var fresh = makeSession(s.mode, s.scope, s.draw);
    closeOverlay($("sheetOverlay"));
    closeOverlay($("feedbackOverlay"));
    if (!fresh.order.length) {
      state.session = null;
      saveState();
      goHome();
      showToast(s.scope === "wrong" ? "录像回放里的待订正已经清空了" : "这个范围里暂时没有题");
      return;
    }
    state.session = fresh;
    saveState();
    renderQuiz();
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast("这一轮已经重新开打");
    focusFirstOption();
  }

  /* ---------------- wrong book / favorites views ---------------- */
  function wrongStatusTag(status) { return status === "corrected" ? "已订正" : "待订正"; }
  function renderWrong() {
    var wc = wrongCounts();
    $("wrongActiveCount").textContent = String(wc.active);
    $("wrongCorrectedCount").textContent = String(wc.corrected);
    Array.prototype.forEach.call($("wrongTabs").querySelectorAll("button[data-wtab]"), function (tab) {
      var on = tab.dataset.wtab === wrongTab;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
    });
    var ids = Object.keys(state.wrong).filter(function (id) { return state.wrong[id].status === wrongTab; });
    ids.sort(function (a, b) {
      var ra = state.wrong[a], rb = state.wrong[b];
      var ta = wrongTab === "active" ? ra.lastWrong : ra.correctedAt;
      var tb = wrongTab === "active" ? rb.lastWrong : rb.correctedAt;
      return (tb || 0) - (ta || 0);
    });
    var list = $("wrongList");
    if (!ids.length) {
      list.innerHTML = '<div class="empty-state"><div class="empty-mark">' + svgUse(wrongTab === "active" ? "check" : "book") + '</div><strong>' +
        (wrongTab === "active" ? "录像里没有待订正的球" : "还没有已订正的球") + '</strong><span>' +
        (wrongTab === "active" ? "答错的题会自动进录像室等你复盘。" : "重练命中后，会留在这里作纪念。") + '</span></div>';
    } else {
      list.innerHTML = ids.map(function (id) {
        var q = byId[id];
        var r = state.wrong[id];
        var extra = r.status === "active" ? "打铁 " + r.wrongCount + " 次" : "已订正 · 共打铁 " + r.wrongCount + " 次";
        return '<article class="list-item" data-id="' + escapeHtml(id) + '">' +
          '<div class="item-meta"><span class="item-type kind-' + q.kind + '">' + KIND_SHORT[q.kind] + '</span>' +
          '<span class="item-num">原题第 ' + q.number + ' 题</span>' +
          '<span class="item-status ' + r.status + '">' + wrongStatusTag(r.status) + '</span>' +
          '<span class="item-extra">' + extra + '</span></div>' +
          '<p class="item-stem">' + escapeHtml(q.stem) + '</p>' +
          '<div class="item-foot"><button class="text-button item-remove" type="button" data-remove-wrong="' + escapeHtml(id) + '">' + svgUse("close") + '移出录像回放</button></div>' +
          '</article>';
      }).join("");
    }
    var btn = $("practiceWrongBtn");
    btn.disabled = wc.active === 0;
    btn.querySelector("span").textContent = "重练待订正（" + wc.active + "）";
    $("clearWrongBtn").disabled = wc.total === 0;
  }
  function renderFav() {
    var ids = state.favorites.slice().reverse();
    var list = $("favList");
    if (!ids.length) {
      list.innerHTML = '<div class="empty-state"><div class="empty-mark">' + svgUse("star") + '</div><strong>还没有高光集锦</strong><span>刷题时点题目右上角的星星，就把这道题收进集锦了。</span></div>';
    } else {
      list.innerHTML = ids.map(function (id) {
        var q = byId[id];
        return '<article class="list-item" data-id="' + escapeHtml(id) + '">' +
          '<div class="item-meta"><span class="item-type kind-' + q.kind + '">' + KIND_SHORT[q.kind] + '</span>' +
          '<span class="item-num">原题第 ' + q.number + ' 题</span></div>' +
          '<p class="item-stem">' + escapeHtml(q.stem) + '</p>' +
          '<div class="item-foot"><button class="text-button item-remove" type="button" data-unfav="' + escapeHtml(id) + '">' + svgUse("star") + '取消收藏</button></div>' +
          '</article>';
      }).join("");
    }
    var btn = $("practiceFavBtn");
    btn.disabled = ids.length === 0;
    btn.querySelector("span").textContent = "重练收藏（" + ids.length + "）";
  }
  function openWrongView() {
    wrongTab = "active";
    showView("wrong");
    renderWrong();
    scrollTop();
  }
  function openFavView() {
    showView("fav");
    renderFav();
    scrollTop();
  }
  function removeFromWrong(id) {
    delete state.wrong[id];
    saveState();
    renderWrong();
    renderHome();
    showToast("已移出录像回放");
    if (view === "wrong") { /* stay */ }
  }
  function clearWrongBook() {
    var total = wrongCounts().total;
    if (!total) return;
    openConfirm("清空录像回放？", "待订正和已订正的 " + total + " 条录像都会清掉，答题进度和收藏不受影响。", "清空", function () {
      state.wrong = {};
      saveState();
      renderWrong();
      renderHome();
      showToast("录像回放已清空");
    });
  }
  function unfavorite(id) {
    var at = state.favorites.indexOf(id);
    if (at !== -1) state.favorites.splice(at, 1);
    saveState();
    renderFav();
    renderHome();
    showToast("已取消收藏");
  }

  /* ---------------- easter egg ---------------- */
  function renderEgg() {
    var card = $("easterCard");
    if (eggCount >= 10) {
      eggReal = true;
      card.classList.add("is-real");
      $("eggEyebrow").textContent = "彩蛋 · 你赢了";
      $("eggText").textContent = EGG_REAL_TEXT;
      $("eggSub").hidden = true;
      $("eggSub").textContent = "";
      $("eggPeckBtn").textContent = "收下啦";
      $("liveRegion").textContent = EGG_REAL_TEXT;
    } else {
      eggReal = false;
      card.classList.remove("is-real");
      $("eggEyebrow").textContent = "DO NOT POKE";
      $("eggText").textContent = EGG_DENIALS[eggCount % EGG_DENIALS.length];
      $("eggSub").hidden = false;
      $("eggSub").textContent = eggCount === 0 ? "都说了不是，手别停。" : "都说了不是彩蛋，还戳。";
      $("eggPeckBtn").textContent = "继续戳";
    }
    card.classList.remove("bump");
    void card.offsetWidth;
    card.classList.add("bump");
  }
  function openEgg() {
    eggCount = 0;
    eggReal = false;
    renderEgg();
    openOverlay($("eggOverlay"), $("eggPeckBtn"));
  }
  function peckEgg() {
    if (eggReal) { closeOverlay($("eggOverlay")); return; }
    eggCount++;
    renderEgg();
    if (eggReal) $("liveRegion").textContent = "真正的彩蛋：" + EGG_REAL_TEXT;
  }

  /* ---------------- arena audio ---------------- */
  /* 进场（setup）放 LeBron 入场播报循环；答题（quiz）放用户给的主场进攻音乐循环。
     dunk 是扣篮重击，man 是答错/超时的玩梗音。旧喊名已撤掉，好听的喊名等素材。 */
  var BGM_VOLUME = { entry: 0.46, quiz: 0.34 };
  var DUCK_FACTOR = 0.32;
  var AUDIO = { entry: null, quiz: null, dunk: null, man: null };
  var bgmDuckTimer = null;
  var currentBgmKey = null;
  function initAudio() {
    if (AUDIO.entry) return;
    try {
      AUDIO.entry = new Audio("./assets/sounds/arena-entry.mp3");
      AUDIO.entry.loop = true;
      AUDIO.entry.preload = "auto";
      AUDIO.entry.volume = BGM_VOLUME.entry;
      AUDIO.quiz = new Audio("./assets/sounds/arena-quiz.mp3");
      AUDIO.quiz.loop = true;
      AUDIO.quiz.preload = "auto";
      AUDIO.quiz.volume = BGM_VOLUME.quiz;
      AUDIO.dunk = new Audio("./assets/sounds/dunk.wav");
      AUDIO.dunk.preload = "auto";
      AUDIO.dunk.volume = 1;
      AUDIO.man = new Audio("./assets/sounds/man.mp3");
      AUDIO.man.preload = "auto";
      AUDIO.man.volume = 1;
    } catch (err) { /* 没有音频环境时静默降级。 */ }
  }
  function desiredBgm() {
    if (!state.audioOn || document.hidden) return null;
    if (view === "setup" && setupFrom === "home") return "entry";
    if (view === "quiz" && state.session && !allAnswered(state.session)) return "quiz";
    return null;
  }
  function pauseElement(el, reset) {
    if (!el) return;
    try {
      if (!el.paused) el.pause();
      if (reset) el.currentTime = 0;
    } catch (err) { /* ignore */ }
  }
  function clearDuckTimer() {
    if (bgmDuckTimer) { window.clearTimeout(bgmDuckTimer); bgmDuckTimer = null; }
  }
  function stopAllAudio(reset) {
    clearDuckTimer();
    ["entry", "quiz", "dunk", "man"].forEach(function (key) {
      pauseElement(AUDIO[key], reset);
    });
    ["entry", "quiz"].forEach(function (key) {
      if (!AUDIO[key]) return;
      try { AUDIO[key].volume = BGM_VOLUME[key]; } catch (err) { /* ignore */ }
    });
  }
  function syncAudio() {
    initAudio();
    var want = desiredBgm();
    if (!want) {
      currentBgmKey = null;
      stopAllAudio(true);
      return;
    }
    if (currentBgmKey !== want) {
      currentBgmKey = want;
      clearDuckTimer();
      ["entry", "quiz"].forEach(function (key) {
        if (key === want || !AUDIO[key]) return;
        pauseElement(AUDIO[key], true);
        try { AUDIO[key].volume = BGM_VOLUME[key]; } catch (err) { /* ignore */ }
      });
      ["dunk", "man"].forEach(function (key) { pauseElement(AUDIO[key], true); });
    }
    var el = AUDIO[want];
    if (!el) return;
    if (el.paused) {
      try {
        el.volume = bgmDuckTimer ? BGM_VOLUME[want] * DUCK_FACTOR : BGM_VOLUME[want];
        var p = el.play();
        if (p && typeof p.then === "function") {
          p.then(function () {
            /* play() 是异步的：回来时只认当前意图。若已静音/退出/切歌就补一刀；
               不能因为同一首曲子被同步重入 syncAudio 就误停（开打时 showView + renderQuiz 会连续同步两次）。 */
            if (currentBgmKey !== want || !state.audioOn || document.hidden) pauseElement(el, false);
          }).catch(function () {});
        }
      } catch (err) { /* ignore */ }
    }
  }
  function duckBgm() {
    if (!currentBgmKey) return;
    var el = AUDIO[currentBgmKey];
    if (!el) return;
    try { el.volume = BGM_VOLUME[currentBgmKey] * DUCK_FACTOR; } catch (err) { /* ignore */ }
    clearDuckTimer();
    bgmDuckTimer = window.setTimeout(function () {
      bgmDuckTimer = null;
      if (currentBgmKey && AUDIO[currentBgmKey] && state.audioOn) {
        try { AUDIO[currentBgmKey].volume = BGM_VOLUME[currentBgmKey]; } catch (err) { /* ignore */ }
      }
    }, 1500);
  }
  function playSfx(kind) {
    if (!state.audioOn) return;
    initAudio();
    var el = AUDIO[kind];
    if (!el) return;
    try {
      el.currentTime = 0;
      var p = el.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (err) { /* ignore */ }
    if (kind === "dunk" || kind === "man") duckBgm();
  }
  function updateSoundButton() {
    var btn = $("soundBtn");
    if (!btn) return;
    var on = !!state.audioOn;
    btn.classList.toggle("is-muted", !on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? "关闭声音" : "打开声音");
    btn.title = on ? "声音：开" : "声音：关";
    var use = $("soundIconUse");
    if (use) use.setAttribute("href", on ? "#i-sound" : "#i-mute");
  }
  function toggleAudio() {
    state.audioOn = !state.audioOn;
    saveState();
    updateSoundButton();
    syncAudio();
    showToast(state.audioOn ? "声音已开" : "已静音");
  }

  /* ---------------- chalk toss ---------------- */
  var chalkTimer = null;
  function burstChalk(x, y) {
    var layer = $("chalkLayer");
    if (!layer) return;
    layer.innerHTML = "";
    var colors = ["#fbf1da", "#f5c04a", "#ffffff", "#e7c78a"];
    for (var i = 0; i < 38; i++) {
      var p = document.createElement("i");
      var ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
      var dist = 60 + Math.random() * 190;
      p.style.left = x + "px";
      p.style.top = y + "px";
      p.style.setProperty("--dx", (Math.cos(ang) * dist).toFixed(1) + "px");
      p.style.setProperty("--dy", (Math.sin(ang) * dist + 80).toFixed(1) + "px");
      p.style.setProperty("--sz", (3 + Math.random() * 9).toFixed(1) + "px");
      p.style.setProperty("--rot", (Math.random() * 360).toFixed(0) + "deg");
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.1).toFixed(2) + "s";
      layer.appendChild(p);
    }
    if (chalkTimer) window.clearTimeout(chalkTimer);
    chalkTimer = window.setTimeout(function () { layer.innerHTML = ""; }, 1400);
  }
  function chalkFrom(el) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;
    burstChalk(r.left + r.width / 2, r.top + r.height * 0.42);
  }

  /* ---------------- court fx ---------------- */
  var fxTimer = null;
  function triggerFx(correct) {
    var fx = $("courtFx"), card = $("questionCard");
    if (!fx || !card) return;
    fx.classList.remove("is-dunk", "is-miss");
    card.classList.remove("fx-good", "fx-bad");
    void fx.offsetWidth;
    void card.offsetWidth;
    fx.classList.add(correct ? "is-dunk" : "is-miss");
    card.classList.add(correct ? "fx-good" : "fx-bad");
    $("fxPop").textContent = correct ? "+2" : "打铁";
    if (fxTimer) window.clearTimeout(fxTimer);
    fxTimer = window.setTimeout(function () {
      fx.classList.remove("is-dunk", "is-miss");
      card.classList.remove("fx-good", "fx-bad");
    }, 1200);
  }
  function clearFx() {
    var fx = $("courtFx"), card = $("questionCard");
    if (fx) fx.classList.remove("is-dunk", "is-miss");
    if (card) card.classList.remove("fx-good", "fx-bad");
    if (fxTimer) { window.clearTimeout(fxTimer); fxTimer = null; }
  }

  /* ---------------- 24s shot clock ---------------- */
  var shotTimer = null;
  var shotKey = "";
  var shotLeftMs = 24000;
  var shotLastTick = 0;
  function stopShotTick() {
    if (shotTimer) { window.clearInterval(shotTimer); shotTimer = null; }
  }
  function renderShotClock() {
    var wrap = $("shotClock");
    if (!wrap) return;
    var secs = Math.max(0, Math.ceil(shotLeftMs / 1000));
    $("shotClockNum").textContent = String(secs);
    wrap.classList.toggle("is-low", shotLeftMs <= 5000);
    wrap.classList.toggle("is-critical", shotLeftMs <= 3000);
  }
  function tickShot() {
    if (!shotTimer) return;
    var now = Date.now();
    shotLeftMs -= (now - shotLastTick);
    shotLastTick = now;
    if (shotLeftMs <= 0) {
      shotLeftMs = 0;
      renderShotClock();
      timeoutAnswer();
      return;
    }
    renderShotClock();
  }
  function pauseShotTick() {
    if (!shotTimer) return;
    var now = Date.now();
    shotLeftMs -= (now - shotLastTick);
    shotLastTick = now;
    stopShotTick();
  }
  function syncShotClock() {
    var wrap = $("shotClock");
    if (!wrap) return;
    var s = currentSession(), q = currentQuestion();
    var unanswered = !!(s && q && !s.answers[q.id]);
    var show = !!state.shotClock && view === "quiz" && unanswered;
    wrap.hidden = !show;
    if (!show) { pauseShotTick(); return; }
    var key = s.id + ":" + s.pos + ":" + q.id;
    if (key !== shotKey) { shotKey = key; shotLeftMs = 24000; }
    renderShotClock();
    if (visibleOverlay() || document.hidden) { pauseShotTick(); return; }
    if (!shotTimer) {
      shotLastTick = Date.now();
      shotTimer = window.setInterval(tickShot, 200);
    }
  }
  function timeoutAnswer() {
    var q = currentQuestion(), s = currentSession();
    stopShotTick();
    if (!q || !s || s.answers[q.id]) { syncShotClock(); return; }
    s.answers[q.id] = { selected: [], correct: false, timedOut: true };
    delete s.drafts[q.id];
    s.combo = 0;
    s.lastQuote = "24 秒到了，球没出手。下一回合，果断一点。";
    state.totals.attempts += 1;
    state.seen[q.id] = true;
    updateWrongBook(q.id, false);
    saveState();
    renderQuiz();
    playSfx("man");
    triggerFx(false);
    openFeedback(q, s.answers[q.id], s);
  }

  /* ---------------- events ---------------- */
  function handleOptionClick(event) {
    var btn = event.target.closest ? event.target.closest("button.option") : null;
    if (!btn || btn.disabled) return;
    var q = currentQuestion();
    var s = currentSession();
    if (!q || !s || s.answers[q.id]) return;
    var key = btn.dataset.key;
    if (q.kind === "multiple") {
      var draft = (s.drafts[q.id] || []).slice();
      var at = draft.indexOf(key);
      if (at === -1) draft.push(key); else draft.splice(at, 1);
      draft = cleanKeys(q, draft);
      if (draft.length) s.drafts[q.id] = draft; else delete s.drafts[q.id];
      saveState();
      renderQuiz();
    } else {
      submitAnswer([key]);
    }
  }
  function bindEvents() {
    $("backBtn").addEventListener("click", goBack);
    $("infoBtn").addEventListener("click", function () { openOverlay($("infoOverlay"), $("infoCloseBtn")); });
    $("infoCloseBtn").addEventListener("click", function () { closeOverlay($("infoOverlay")); });
    $("infoOkBtn").addEventListener("click", function () { closeOverlay($("infoOverlay")); });

    $("startBtn").addEventListener("click", function () {
      chalkFrom($("startBtn"));
      openSetup("home", "all");
    });
    $("resumeBtn").addEventListener("click", function () {
      if (!hasUnfinished()) { renderHome(); return; }
      chalkFrom($("resumeBtn"));
      closeAllTransient();
      showView("quiz");
      renderQuiz();
      scrollTop();
    });
    $("soundBtn").addEventListener("click", toggleAudio);
    $("shotClockToggle").addEventListener("click", function () {
      state.shotClock = !state.shotClock;
      shotKey = "";
      shotLeftMs = 24000;
      stopShotTick();
      saveState();
      renderSetup();
      showToast(state.shotClock ? "24 秒进攻计时已开启" : "24 秒进攻计时已关闭");
    });
    document.addEventListener("visibilitychange", function () { syncAudio(); syncShotClock(); });
    $("newRoundBtn").addEventListener("click", function () { openSetup("home", "all"); });
    $("openWrongBtn").addEventListener("click", openWrongView);
    $("openFavBtn").addEventListener("click", openFavView);

    $("modeGrid").addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-mode]");
      if (!btn) return;
      setupMode = btn.dataset.mode;
      renderSetup();
    });
    $("scopeGrid").addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-scope]");
      if (!btn || btn.disabled) return;
      setupScope = btn.dataset.scope;
      renderSetup();
    });
    $("drawRow").addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-draw]");
      if (!btn) return;
      setupDraw = btn.dataset.draw;
      renderSetup();
    });
    $("beginRoundBtn").addEventListener("click", startRound);

    $("options").addEventListener("click", handleOptionClick);
    $("submitBtn").addEventListener("click", function () {
      var q = currentQuestion();
      var s = currentSession();
      if (!q || !s) return;
      var draft = s.drafts[q.id] || [];
      if (draft.length) submitAnswer(draft);
    });
    $("favBtn").addEventListener("click", toggleFavorite);
    $("prevBtn").addEventListener("click", goPrev);
    $("nextBtn").addEventListener("click", goNext);
    $("openSheetBtn").addEventListener("click", openSheet);
    $("closeSheetBtn").addEventListener("click", function () { closeOverlay($("sheetOverlay")); });
    $("resetBtn").addEventListener("click", function () {
      openConfirm("重新开打这一轮？", "这一轮的答题记录会清空，题目范围不变；乱序版会重新洗牌。", "重新开打", resetRound);
    });
    $("confirmCancelBtn").addEventListener("click", function () { closeOverlay($("confirmOverlay")); });
    $("confirmOkBtn").addEventListener("click", function () {
      var cb = confirmCallback;
      confirmCallback = null;
      closeOverlay($("confirmOverlay"));
      if (cb) cb();
    });
    $("redoInline").addEventListener("click", redoCurrent);
    $("redoFromSheet").addEventListener("click", redoCurrent);
    $("continueBtn").addEventListener("click", continueAfterFeedback);
    $("resultCloseBtn").addEventListener("click", function () { closeOverlay($("resultOverlay")); });
    $("reviewBtn").addEventListener("click", reviewAfterResult);
    $("retryRoundBtn").addEventListener("click", function () { closeOverlay($("resultOverlay")); retryRound(); });
    $("resultHomeBtn").addEventListener("click", function () { closeOverlay($("resultOverlay")); goHome(); });

    $("wrongTabs").addEventListener("click", function (event) {
      var tab = event.target.closest("button[data-wtab]");
      if (!tab) return;
      wrongTab = tab.dataset.wtab;
      renderWrong();
    });
    $("wrongList").addEventListener("click", function (event) {
      var btn = event.target.closest ? event.target.closest("button[data-remove-wrong]") : null;
      if (btn) removeFromWrong(btn.dataset.removeWrong);
    });
    $("favList").addEventListener("click", function (event) {
      var btn = event.target.closest ? event.target.closest("button[data-unfav]") : null;
      if (btn) unfavorite(btn.dataset.unfav);
    });
    $("practiceWrongBtn").addEventListener("click", function () {
      if (wrongCounts().active === 0) { showToast("录像回放里没有待订正的题"); return; }
      openSetup("wrong", "wrong");
    });
    $("practiceFavBtn").addEventListener("click", function () {
      if (!state.favorites.length) { showToast("还没有收藏"); return; }
      openSetup("fav", "favorite");
    });
    $("clearWrongBtn").addEventListener("click", clearWrongBook);

    $("eggBtn").addEventListener("click", openEgg);
    $("eggPeckBtn").addEventListener("click", peckEgg);
    $("eggCloseBtn").addEventListener("click", function () { closeOverlay($("eggOverlay")); });

    Array.prototype.forEach.call(document.querySelectorAll(".overlay"), function (overlay) {
      overlay.addEventListener("click", function (event) {
        if (event.target !== overlay) return;
        closeOverlay(overlay);
      });
    });
    document.addEventListener("keydown", function (event) {
      var overlay = visibleOverlay();
      if (!overlay) return;
      if (event.key === "Escape") { event.preventDefault(); closeOverlay(overlay); return; }
      if (event.key !== "Tab") return;
      var focusable = Array.prototype.slice.call(
        overlay.querySelectorAll("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])")
      ).filter(function (el) { return el.offsetParent !== null; });
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  /* ---------------- boot ---------------- */
  loadState();
  bindEvents();
  updateSoundButton();
  showView("home");
  renderHome();
})();
