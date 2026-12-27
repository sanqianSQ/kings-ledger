/* 王者总账 · KING'S LEDGER — 端到端验收（playwright-core + 本机 Edge，无外网依赖） */
const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const PREVIEWS = path.join(ROOT, "previews");
fs.mkdirSync(PREVIEWS, { recursive: true });

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
].filter(Boolean);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".ico": "image/x-icon"
};

const SINGLES = ["A","C","B","B","A","A","D","D","A","D","D","C","B","A","D","D","C","D","B","A"];
const MULTIS = ["ABD","BD","ABCD","ABC","BD","CD","AB","ABC","ABC","CD","AB","ABCD","ABC","AD","BCD","AB","BD","AB","ACD","BCD"];
const JUDGES = ["T","F","F","T","T","T","F","F","F","T","T","T","T","T","F","T","T","T","F","F"];

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
        let rel = urlPath === "/" ? "/index.html" : urlPath;
        const file = path.normalize(path.join(ROOT, rel));
        if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end("not found"); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
        fs.createReadStream(file).pipe(res);
      } catch (err) {
        res.writeHead(500); res.end("server error");
      }
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

const INIT_SCRIPT = function () {
  window.__nowOffset = 0;
  const realNow = Date.now.bind(Date);
  Date.now = function () { return realNow() + (window.__nowOffset || 0); };
  window.__audioLog = [];
  window.__audioInstances = [];
  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.loop = false;
      this.preload = "";
      this.volume = 1;
      this.currentTime = 0;
      this.paused = true;
      window.__audioInstances.push(this);
    }
    play() {
      this.paused = false;
      window.__audioLog.push({ src: this.src, type: "play", at: realNow() });
      return Promise.resolve();
    }
    pause() {
      if (this.paused) return;
      this.paused = true;
      window.__audioLog.push({ src: this.src, type: "pause", at: realNow() });
    }
  }
  window.Audio = FakeAudio;
};

async function newPage(browser, base, viewport) {
  const context = await browser.newContext({ viewport: viewport || { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", err => errors.push("pageerror: " + err.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
  await page.goto(base, { waitUntil: "load" });
  return { context, page, errors };
}

const state = page => page.evaluate(() => JSON.parse(localStorage.getItem("kings-ledger-v1") || "null"));
const audio = page => page.evaluate(() => ({
  instances: window.__audioInstances.map(a => ({ src: a.src, paused: a.paused, loop: a.loop, volume: a.volume, currentTime: a.currentTime })),
  log: window.__audioLog.slice()
}));
const playsOf = (a, needle) => a.log.filter(e => e.type === "play" && e.src.indexOf(needle) !== -1).length;
const inst = (a, needle) => a.instances.find(i => i.src.indexOf(needle) !== -1);
const near = (v, want, label) => assert.ok(Math.abs(v - want) < 0.001, label + " expected ~" + want + ", got " + v);
const allSilent = (a, label) => {
  for (const needle of ["arena-entry.mp3", "arena-quiz.mp3", "dunk.wav", "man.mp3"]) {
    const x = inst(a, needle);
    assert.ok(x, label + ": " + needle + " instance exists");
    assert.strictEqual(x.paused, true, label + ": " + needle + " paused");
  }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (page, name, fullPage) => { await page.screenshot({ path: path.join(PREVIEWS, name), fullPage: !!fullPage }); console.log("  screenshot", name); };
const waitFeedback = page => page.waitForFunction(() => {
  const o = document.getElementById("feedbackOverlay");
  return o && !o.hidden && document.getElementById("feedbackTitle").textContent.length > 0;
}, null, { timeout: 6000 });
const waitHidden = (page, id) => page.waitForFunction(elId => document.getElementById(elId).hidden, id, { timeout: 6000 });
const noOverflow = async (page, label) => {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert.ok(m.sw <= m.iw + 1, label + " horizontal overflow: scrollWidth=" + m.sw + " innerWidth=" + m.iw);
};
async function gotoSetup(page) {
  await page.click("#startBtn");
  await page.waitForFunction(() => !document.getElementById("setupView").hidden);
}
async function beginRound(page) {
  await page.click("#beginRoundBtn");
  await page.waitForFunction(() => !document.getElementById("quizView").hidden);
  await sleep(120);
}

async function testA(browser, base) {
  console.log("[A] 首页 / 设置 / 音频 / 单题反馈 / 战术板 / 24秒违例 / 断点续刷");
  const { context, page, errors } = await newPage(browser, base);
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.title(), "王者总账 · KING'S LEDGER");
  assert.strictEqual(await page.textContent("#homePoints"), "0");
  assert.ok((await page.textContent("#startBtn")).includes("抛镁粉"));
  assert.ok((await page.textContent(".home-hero")).includes("把每一道题，打成你的主场"));
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "true");
  let a = await audio(page);
  for (const needle of ["arena-entry.mp3", "arena-quiz.mp3", "dunk.wav", "man.mp3"]) {
    assert.strictEqual(a.instances.filter(i => i.src.includes(needle)).length, 1, needle + " Audio created once");
  }
  allSilent(a, "home");
  for (const needle of ["arena-entry.mp3", "arena-quiz.mp3", "dunk.wav", "man.mp3"]) {
    assert.strictEqual(playsOf(a, needle), 0, "no " + needle + " play on home");
  }
  await noOverflow(page, "home 390");
  await sleep(300);
  await shot(page, "01-home.png", true);

  // 静音开关 + 持久化
  await page.click("#soundBtn");
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "false");
  assert.strictEqual(await page.getAttribute("#soundIconUse", "href"), "#i-mute");
  assert.strictEqual((await state(page)).audioOn, false);
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "false", "muted after reload");
  assert.strictEqual((await state(page)).audioOn, false);
  await page.click("#soundBtn");
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "true");
  assert.strictEqual(await page.getAttribute("#soundIconUse", "href"), "#i-sound");
  assert.strictEqual((await state(page)).audioOn, true);

  // 抛镁粉 + 赛前布置
  await page.click("#startBtn");
  const chalkCount = await page.evaluate(() => document.querySelectorAll("#chalkLayer i").length);
  assert.ok(chalkCount > 0, "chalk particles generated on startBtn click, got " + chalkCount);
  await page.waitForFunction(() => !document.getElementById("setupView").hidden);
  assert.strictEqual(await page.getAttribute("#shotClockToggle", "aria-pressed"), "false", "shot clock off by default");
  assert.ok((await page.textContent("#modeNote")).includes("经典版"));
  assert.ok((await page.textContent("#scopeGrid")).includes("60 题"));
  await noOverflow(page, "setup 390");
  await page.evaluate(() => document.getElementById("toast").classList.remove("is-visible"));
  await sleep(250);
  await shot(page, "02-setup.png", true);
  a = await audio(page);
  let entry = inst(a, "arena-entry.mp3");
  assert.strictEqual(entry.paused, false, "entry BGM starts on setup from home");
  assert.strictEqual(entry.loop, true, "entry BGM loops");
  near(entry.volume, 0.46, "entry BGM volume");
  assert.strictEqual(playsOf(a, "arena-entry.mp3"), 1, "entry BGM played once");
  assert.strictEqual(inst(a, "arena-quiz.mp3").paused, true, "quiz BGM quiet on setup");
  assert.strictEqual(inst(a, "dunk.wav").paused, true, "dunk quiet on setup");
  assert.strictEqual(inst(a, "man.mp3").paused, true, "man quiet on setup");

  // 开打：进场 BGM 暂停归零，切答题 BGM
  await beginRound(page);
  a = await audio(page);
  entry = inst(a, "arena-entry.mp3");
  assert.strictEqual(entry.paused, true, "entry BGM stops in quiz");
  assert.strictEqual(entry.currentTime, 0, "entry BGM reset after leaving setup");
  let bgm = inst(a, "arena-quiz.mp3");
  assert.strictEqual(bgm.paused, false, "quiz BGM playing in quiz");
  assert.strictEqual(bgm.loop, true, "quiz BGM loops");
  near(bgm.volume, 0.34, "quiz BGM volume");
  assert.strictEqual(playsOf(a, "arena-quiz.mp3"), 1, "quiz BGM starts once at round begin");
  assert.strictEqual(inst(a, "dunk.wav").paused, true);
  assert.strictEqual(inst(a, "man.mp3").paused, true);
  assert.strictEqual(await page.textContent("#roundLabel"), "经典版 · 全部题目");
  assert.strictEqual(await page.textContent("#totalNumber"), "60");
  assert.strictEqual(await page.textContent("#typeLabel"), "单项选择");
  assert.strictEqual(await page.evaluate(() => document.getElementById("shotClock").hidden), true, "shot clock hidden when disabled");
  assert.ok((await page.textContent("#questionStem")).includes("财务报表"));
  await noOverflow(page, "quiz 390");
  await sleep(250);
  await shot(page, "03-quiz-single.png");

  // 答对：好球 / +2 / 生涯总分 / 扣篮重击 / 答题 BGM 压低声
  await page.click('#options .option[data-key="A"]');
  await waitFeedback(page);
  assert.strictEqual(await page.textContent("#feedbackTitle"), "好球！");
  assert.ok((await page.textContent("#feedbackEyebrow")).includes("命中 +2"));
  assert.strictEqual(await page.textContent("#roundScore"), "2");
  let st = await state(page);
  assert.strictEqual(st.points, 2);
  assert.strictEqual(st.totals.correct, 1);
  assert.strictEqual(st.session.answers["single-01"].correct, true);
  assert.strictEqual(st.session.combo, 1);
  assert.strictEqual(st.maxCombo, 1);
  assert.ok((await page.getAttribute("#feedbackIcon", "class")).indexOf("is-wrong") === -1);
  a = await audio(page);
  assert.strictEqual(playsOf(a, "dunk.wav"), 1, "dunk plays on correct");
  assert.strictEqual(playsOf(a, "man.mp3"), 0, "no miss sound on correct");
  assert.strictEqual(playsOf(a, "arena-entry.mp3"), 1, "entry BGM only played in setup, not during quiz");
  bgm = inst(a, "arena-quiz.mp3");
  assert.strictEqual(inst(a, "dunk.wav").paused, false, "dunk sound is audible");
  assert.strictEqual(bgm.paused, false, "quiz BGM keeps rolling during feedback");
  near(bgm.volume, 0.34 * 0.32, "quiz BGM ducked under dunk");
  assert.strictEqual(playsOf(a, "arena-quiz.mp3"), 1, "feedback does not restart BGM");
  await sleep(220);
  assert.ok((await page.getAttribute("#courtFx", "class")).includes("is-dunk"), "dunk fx active");
  assert.ok((await page.getAttribute("#questionCard", "class")).includes("fx-good"), "card glow active");
  await shot(page, "04-feedback-good.png");

  // 反馈浮层打开时，顶栏喇叭必须真实可点：只静音，不关闭反馈。
  await page.click("#soundBtn", { timeout: 3000 });
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "false", "mute toggles while feedback overlay is open");
  assert.strictEqual(await page.evaluate(() => document.getElementById("feedbackOverlay").hidden), false, "mute click does not pass through to overlay");
  a = await audio(page);
  allSilent(a, "after muting over feedback");
  assert.strictEqual((await state(page)).audioOn, false);
  await page.click("#soundBtn", { timeout: 3000 });
  assert.strictEqual(await page.getAttribute("#soundBtn", "aria-pressed"), "true", "unmute toggles back");
  a = await audio(page);
  bgm = inst(a, "arena-quiz.mp3");
  assert.strictEqual(bgm.paused, false, "unmute resumes quiz BGM behind feedback");
  near(bgm.volume, 0.34, "unmute restores full BGM volume");
  assert.strictEqual(inst(a, "arena-entry.mp3").paused, true, "unmute does not bring back entry BGM");
  assert.strictEqual(inst(a, "dunk.wav").paused, true, "unmute does not replay old dunk");
  assert.strictEqual(await page.evaluate(() => document.getElementById("feedbackOverlay").hidden), false);
  await page.click("#continueBtn");
  await waitHidden(page, "feedbackOverlay");
  assert.ok((await page.textContent("#questionIndex")).replace(/\s+/g, " ").includes("02 / 60"));

  // 答错：打铁 / 错题本 active / man 音效 / 抖动变暗
  await page.click('#options .option[data-key="B"]');
  await waitFeedback(page);
  assert.strictEqual(await page.textContent("#feedbackTitle"), "打铁了");
  assert.ok((await page.textContent("#feedbackEyebrow")).includes("打铁"));
  assert.strictEqual(await page.textContent("#roundScore"), "2", "wrong answer gives no points");
  st = await state(page);
  assert.strictEqual(st.points, 2);
  assert.strictEqual(st.totals.attempts, 2);
  assert.strictEqual(st.totals.correct, 1);
  assert.strictEqual(st.session.combo, 0);
  assert.strictEqual(st.session.answers["single-02"].correct, false);
  assert.strictEqual(st.wrong["single-02"].status, "active");
  assert.strictEqual(st.wrong["single-02"].wrongCount, 1);
  assert.ok((await page.getAttribute("#feedbackIcon", "class")).includes("is-wrong"));
  a = await audio(page);
  assert.strictEqual(playsOf(a, "man.mp3"), 1, "man sound plays on wrong");
  assert.strictEqual(playsOf(a, "dunk.wav"), 1, "wrong answer does not add dunk plays");
  bgm = inst(a, "arena-quiz.mp3");
  assert.strictEqual(bgm.paused, false, "quiz BGM continues during miss feedback");
  near(bgm.volume, 0.34 * 0.32, "quiz BGM ducked under man");
  assert.strictEqual(inst(a, "man.mp3").paused, false, "man sound is audible");
  await sleep(200);
  assert.ok((await page.getAttribute("#courtFx", "class")).includes("is-miss"), "miss fx active");
  assert.ok((await page.getAttribute("#questionCard", "class")).includes("fx-bad"), "card shake/dim active");
  await shot(page, "05-feedback-bad.png");
  await sleep(1500);
  a = await audio(page);
  near(inst(a, "arena-quiz.mp3").volume, 0.34, "quiz BGM volume recovers after duck window");
  await page.click("#continueBtn");
  await waitHidden(page, "feedbackOverlay");

  // 战术板
  await page.click("#openSheetBtn");
  await page.waitForFunction(() => !document.getElementById("sheetOverlay").hidden);
  await sleep(320);
  const pal = await page.evaluate(() => Array.from(document.querySelectorAll("#paletteGrid .palette-item")).map(b => b.className));
  assert.strictEqual(pal.length, 60);
  assert.ok(pal[0].includes("is-right"));
  assert.ok(pal[1].includes("is-wrong"));
  assert.ok(pal[2].includes("is-current"));
  assert.ok((await page.textContent("#paletteSummary")).includes("已答 2 / 60 · 答对 1 · 答错 1"));
  await shot(page, "06-tactics-board.png");
  await page.click("#closeSheetBtn");
  await waitHidden(page, "sheetOverlay");

  // 回首页：生涯总分 / 续刷卡片 / 徽章
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.textContent("#homePoints"), "2");
  assert.strictEqual(await page.textContent("#homeDone"), "2");
  assert.strictEqual(await page.textContent("#homeWrongBadge"), "1");
  assert.strictEqual(await page.evaluate(() => document.getElementById("resumeCard").hidden), false);
  assert.ok((await page.textContent("#resumeMeta")).includes("已答 2 / 60 · 命中 1 球"));
  assert.ok((await page.textContent("#startBtn")).includes("开新的一轮"));
  a = await audio(page);
  allSilent(a, "back home from quiz");
  assert.strictEqual(playsOf(a, "arena-entry.mp3"), 1, "returning home does not replay entry BGM");

  // 24 秒进攻计时：默认关 -> 开启 -> 倒计时 -> 开战术板暂停 -> 继续 -> 超时违例
  await gotoSetup(page);
  await page.click("#shotClockToggle");
  assert.strictEqual(await page.getAttribute("#shotClockToggle", "aria-pressed"), "true");
  assert.strictEqual((await state(page)).shotClock, true);
  await page.evaluate(() => document.getElementById("toast").classList.remove("is-visible"));
  await sleep(180);
  await shot(page, "07-setup-shotclock-on.png", true);
  a = await audio(page);
  entry = inst(a, "arena-entry.mp3");
  assert.strictEqual(entry.paused, false, "entry BGM replays when starting a new round from home");
  near(entry.volume, 0.46, "entry BGM volume on new round");
  assert.strictEqual(playsOf(a, "arena-entry.mp3"), 2, "entry BGM second play");
  await beginRound(page);
  assert.strictEqual(await page.evaluate(() => document.getElementById("shotClock").hidden), false, "shot clock visible when on");
  assert.strictEqual(await page.textContent("#shotClockNum"), "24");
  await sleep(120);
  await shot(page, "16-quiz-shotclock.png");
  a = await audio(page);
  bgm = inst(a, "arena-quiz.mp3");
  entry = inst(a, "arena-entry.mp3");
  assert.strictEqual(bgm.paused, false, "quiz BGM starts again on new round");
  assert.strictEqual(entry.paused, true, "entry BGM stops when new round begins");
  await page.evaluate(() => { window.__nowOffset += 3200; });
  await sleep(520);
  let num = parseInt(await page.textContent("#shotClockNum"), 10);
  assert.ok(num <= 21 && num >= 19, "shot clock ticks down (got " + num + ")");
  await page.click("#openSheetBtn");
  await page.waitForFunction(() => !document.getElementById("sheetOverlay").hidden);
  await page.click("#closeSheetBtn"); // reopen below after a full pause window; simpler: open paused state check next
  await waitHidden(page, "sheetOverlay");
  // 打开战术板并保持打开，冻结数字
  await page.click("#openSheetBtn");
  await page.waitForFunction(() => !document.getElementById("sheetOverlay").hidden);
  const frozen = await page.textContent("#shotClockNum");
  await page.evaluate(() => { window.__nowOffset += 6000; });
  await sleep(700);
  assert.strictEqual(await page.textContent("#shotClockNum"), frozen, "shot clock paused while tactical board open");
  await page.click("#closeSheetBtn");
  await waitHidden(page, "sheetOverlay");
  await sleep(1150);
  const resumed = parseInt(await page.textContent("#shotClockNum"), 10);
  assert.ok(resumed < parseInt(frozen, 10), "shot clock resumes after closing board (" + frozen + " -> " + resumed + ")");
  await page.evaluate(() => { window.__nowOffset += 30000; });
  await page.waitForFunction(() => !document.getElementById("feedbackOverlay").hidden, null, { timeout: 4000 });
  assert.ok((await page.textContent("#feedbackTitle")).includes("超时"), "timeout feedback title: " + await page.textContent("#feedbackTitle"));
  assert.ok((await page.textContent("#feedbackEyebrow")).includes("24 秒违例"));
  assert.ok((await page.textContent("#answerPanel")).includes("超时没出手"));
  st = await state(page);
  assert.strictEqual(st.session.answers["single-01"].timedOut, true);
  assert.strictEqual(st.session.answers["single-01"].correct, false);
  assert.deepStrictEqual(st.session.answers["single-01"].selected, []);
  assert.strictEqual(st.session.answers["single-01"].correct, false);
  assert.strictEqual(st.wrong["single-01"].status, "active");
  assert.strictEqual(st.session.combo, 0);
  assert.strictEqual(st.points, 2, "timeout gives no points");
  assert.strictEqual(await page.textContent("#roundScore"), "0", "new round score zero");
  a = await audio(page);
  assert.strictEqual(playsOf(a, "man.mp3"), 2, "man sound also on timeout");
  assert.strictEqual(playsOf(a, "dunk.wav"), 1, "timeout does not play dunk");
  await sleep(250);
  await shot(page, "08-shotclock-timeout.png");
  await page.click("#continueBtn");
  await waitHidden(page, "feedbackOverlay");
  await sleep(160);
  assert.strictEqual(await page.evaluate(() => document.getElementById("shotClock").hidden), false);
  assert.strictEqual(await page.textContent("#shotClockNum"), "24", "new question resets to 24s");

  // 断点续刷：刷新后进度 / 生涯总分 / 错题还在
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.textContent("#homePoints"), "2");
  assert.strictEqual(await page.textContent("#homeWrongBadge"), "2");
  assert.strictEqual(await page.textContent("#homeDone"), "2");
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.textContent("#homePoints"), "2");
  assert.strictEqual(await page.textContent("#homeWrongBadge"), "2");
  assert.strictEqual(await page.evaluate(() => document.getElementById("resumeCard").hidden), false);
  assert.ok((await page.textContent("#resumeMeta")).includes("已答 1 / 60"), "timed-out answer persisted as answered");
  st = await state(page);
  assert.strictEqual(st.session.answers["single-01"].timedOut, true);
  assert.strictEqual(st.audioOn, true);
  assert.strictEqual(st.shotClock, true);
  await page.click("#resumeBtn");
  await page.waitForFunction(() => !document.getElementById("quizView").hidden);
  await sleep(200);
  assert.ok((await page.textContent("#questionIndex")).includes("02"), "resume lands on next unanswered after timed-out q1");
  a = await audio(page);
  assert.strictEqual(inst(a, "arena-quiz.mp3").paused, false, "resume starts quiz BGM");
  assert.strictEqual(inst(a, "arena-entry.mp3").paused, true, "resume never plays entry BGM");
  near(inst(a, "arena-quiz.mp3").volume, 0.34, "resume BGM volume");

  // 反馈浮层打开时点返回：关掉浮层回首页，所有声音停干净。
  await page.click('#options .option[data-key="C"]');
  await waitFeedback(page);
  assert.strictEqual((await page.textContent("#feedbackTitle")).trim(), "好球！");
  await page.click("#backBtn", { timeout: 3000 });
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.evaluate(() => document.getElementById("feedbackOverlay").hidden), true, "back over feedback closes it");
  a = await audio(page);
  allSilent(a, "back home from feedback overlay");
  assert.deepStrictEqual(errors, [], "no console/page errors in A");
  await context.close();
  console.log("  [A] OK");
}

async function testB(browser, base) {
  console.log("[B] 经典版全部 60 题满分通关：单选 20 / 多选 20 / 判断 20 / 总冠军 / 再来一场");
  const { context, page, errors } = await newPage(browser, base, { width: 390, height: 844 });
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  await gotoSetup(page);
  await beginRound(page);
  for (let i = 0; i < 60; i++) {
    if (i < 20) {
      await page.click('#options .option[data-key="' + SINGLES[i] + '"]');
    } else if (i < 40) {
      const ans = MULTIS[i - 20];
      for (const k of ans) {
        await page.click('#options .option[data-key="' + k + '"]');
      }
      await page.waitForFunction(() => !document.getElementById("submitBtn").disabled);
      if (i === 20) {
        assert.strictEqual(await page.textContent("#typeLabel"), "多项选择");
        assert.ok((await page.textContent("#multiHint")).includes("可"));
        await shot(page, "09-quiz-multiple.png");
      }
      await page.click("#submitBtn");
    } else {
      if (i === 40) assert.strictEqual(await page.textContent("#typeLabel"), "判断题");
      await page.click('#options .option[data-key="' + JUDGES[i - 40] + '"]');
    }
    await waitFeedback(page);
    const title = (await page.textContent("#feedbackTitle")).trim();
    assert.ok(title.includes("好球"), "q" + (i + 1) + " should be correct, got: " + title);
    if (i === 0) assert.strictEqual(await page.textContent("#roundScore"), "2");
    if (i === 3) assert.strictEqual((await page.textContent("#comboLabel")).trim(), "连击", "4-streak still shows 连击");
    if (i === 4) {
      assert.strictEqual((await page.textContent("#comboLabel")).trim(), "连续得分上双", "5-streak switches the label");
      assert.ok((await page.textContent("#feedbackEyebrow")).includes("连续得分上双 ×5"));
    }
    if (i === 9) assert.ok((await page.textContent("#feedbackEyebrow")).includes("连续得分上双 ×10"));
    if (i === 20) assert.strictEqual(await page.textContent("#roundScore"), "42", "20 singles => 40 + first multi => 42");
    if (i === 40) assert.strictEqual(await page.textContent("#roundScore"), "82", "40 correct => 80 + first judge => 82");
    if (i === 59) {
      const a = await audio(page);
      assert.strictEqual(playsOf(a, "dunk.wav"), 60, "60 correct dunk cues");
      assert.strictEqual(playsOf(a, "man.mp3"), 0, "no wrong cues");
      assert.strictEqual(playsOf(a, "arena-entry.mp3"), 1, "entry BGM only played once at initial setup");
      assert.strictEqual(inst(a, "arena-entry.mp3").paused, true, "entry BGM stays stopped through classic round");
      assert.strictEqual(playsOf(a, "arena-quiz.mp3"), 1, "quiz BGM plays once, not once per question");
      assert.strictEqual(inst(a, "arena-quiz.mp3").paused, true, "quiz BGM stops once round is fully answered");
      assert.strictEqual(inst(a, "dunk.wav").paused, false, "last dunk cue still plays in final feedback");
      assert.strictEqual((await page.textContent("#continueLabel")).trim(), "查看成绩");
    }
    await page.click("#continueBtn");
    if (i < 59) await waitHidden(page, "feedbackOverlay");
  }
  await page.waitForFunction(() => !document.getElementById("resultOverlay").hidden, null, { timeout: 6000 });
  await sleep(380);
  assert.strictEqual((await page.textContent("#resultTitle")).trim(), "总冠军！");
  assert.strictEqual(await page.evaluate(() => document.getElementById("champCrown").hidden), false, "champion ring visible");
  assert.ok((await page.getAttribute("#resultCard", "class")).includes("is-champion"));
  assert.strictEqual(await page.textContent("#resultPct"), "100%");
  assert.ok((await page.textContent("#resultEyebrow")).includes("FINAL BOX SCORE · 经典版"));
  assert.ok(await page.evaluate(() => {
    const b = document.querySelector("#resultCard .champ-banner");
    return b && getComputedStyle(b).display !== "none" && b.textContent.includes("CLEVELAND · 2016 · CHAMPIONS");
  }), "champion banner visible on perfect classic run");
  let aAfterResult = await audio(page);
  allSilent(aAfterResult, "champion result overlay");
  const sub = await page.textContent("#resultSub");
  assert.ok(sub.includes("本轮得分 120 分"), "result score: " + sub);
  assert.ok(sub.includes("命中 60"));
  assert.ok(sub.includes("打铁 0"));
  assert.ok(sub.includes("最高连击 ×60"));
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll("#resultBreakdown .breakdown-chip").length), 3);
  let st = await state(page);
  assert.strictEqual(st.points, 120);
  assert.strictEqual(st.totals.attempts, 60);
  assert.strictEqual(st.totals.correct, 60);
  assert.strictEqual(st.maxCombo, 60);
  assert.strictEqual(Object.keys(st.wrong).length, 0, "perfect run leaves no wrong records");
  assert.strictEqual(Object.keys(st.seen).length, 60);
  assert.strictEqual(st.session.maxCombo, 60);
  await shot(page, "10-result-champion.png");

  // 再打一场：新一轮清零，BGM 再起
  await page.click("#retryRoundBtn");
  await page.waitForFunction(() => document.getElementById("resultOverlay").hidden && !document.getElementById("quizView").hidden);
  await sleep(250);
  assert.strictEqual(await page.textContent("#answeredNumber"), "0");
  assert.strictEqual(await page.textContent("#roundScore"), "0");
  assert.strictEqual(await page.textContent("#comboNumber"), "0");
  const a = await audio(page);
  const quizRetry = inst(a, "arena-quiz.mp3");
  assert.strictEqual(quizRetry.paused, false, "quiz BGM restarts on retry");
  near(quizRetry.volume, 0.34, "quiz BGM volume after retry");
  assert.strictEqual(playsOf(a, "arena-quiz.mp3"), 2, "retry starts a fresh quiz BGM play");
  assert.strictEqual(inst(a, "arena-entry.mp3").paused, true, "retry goes straight to quiz, no entry BGM");
  st = await state(page);
  assert.strictEqual(st.session.answers ? Object.keys(st.session.answers).length : 0, 0);
  assert.strictEqual(st.points, 120, "career points persist across rounds");
  await noOverflow(page, "quiz after retry 390");
  assert.deepStrictEqual(errors, [], "no console/page errors in B");
  await context.close();
  console.log("  [B] OK");
}

async function testC(browser, base) {
  console.log("[C] 录像回放 / 高光集锦 / 彩蛋 / 说明 / 重开确认 / 清空录像");
  const { context, page, errors } = await newPage(browser, base, { width: 390, height: 844 });
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  await gotoSetup(page);
  await beginRound(page);
  // q1 答错
  await page.click('#options .option[data-key="B"]');
  await waitFeedback(page);
  assert.strictEqual((await page.textContent("#feedbackTitle")).trim(), "打铁了");
  await page.click("#continueBtn");
  await waitHidden(page, "feedbackOverlay");
  // q2 收藏切换
  await page.click("#favBtn");
  assert.strictEqual(await page.getAttribute("#favBtn", "aria-pressed"), "true");
  assert.ok((await page.getAttribute("#favBtn", "class")).includes("is-active"));
  assert.ok((await page.textContent("#favLabel")).includes("已收藏"));
  assert.ok((await page.textContent("#toast")).includes("已收进高光集锦"));
  let st = await state(page);
  assert.deepStrictEqual(st.favorites, ["single-02"]);
  await page.click("#favBtn");
  assert.strictEqual(await page.getAttribute("#favBtn", "aria-pressed"), "false");
  assert.strictEqual((await state(page)).favorites.length, 0);
  await page.click("#favBtn");
  assert.deepStrictEqual((await state(page)).favorites, ["single-02"]);

  // 首页续刷 + 徽章
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.strictEqual(await page.textContent("#homeWrongBadge"), "1");
  assert.strictEqual(await page.textContent("#homeFavBadge"), "1");
  assert.ok((await page.textContent("#homeWrongMeta")).includes("待订正 1 · 已订正 0"));
  assert.ok((await page.textContent("#homeFavMeta")).includes("已收藏 1 题"));
  await page.evaluate(() => document.getElementById("toast").classList.remove("is-visible"));
  await sleep(260);
  await shot(page, "11-home-resume.png", true);

  // 录像回放视图
  await page.click("#openWrongBtn");
  await page.waitForFunction(() => !document.getElementById("wrongView").hidden);
  assert.strictEqual(await page.textContent("#wrongActiveCount"), "1");
  assert.strictEqual(await page.textContent("#wrongCorrectedCount"), "0");
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll("#wrongList .list-item").length), 1);
  const wrongText = await page.textContent("#wrongList");
  assert.ok(wrongText.includes("待订正"));
  assert.ok(wrongText.includes("打铁 1 次"));
  assert.ok((await page.textContent(".view-title")).length > 0);
  await sleep(200);
  await shot(page, "12-film-room.png", true);

  // 重练录像：答对 -> 已订正 -> 1/1 总冠军
  let aBeforeReview = await audio(page);
  const entryPlaysBeforeReview = playsOf(aBeforeReview, "arena-entry.mp3");
  await page.click("#practiceWrongBtn");
  await page.waitForFunction(() => !document.getElementById("setupView").hidden);
  assert.ok((await page.getAttribute('#scopeGrid button[data-scope="wrong"]', "class")).includes("is-selected"));
  assert.ok((await page.textContent("#scopeHint")).includes("录像回放"));
  let aReviewSetup = await audio(page);
  assert.strictEqual(inst(aReviewSetup, "arena-entry.mp3").paused, true, "review setup does not play entry BGM");
  assert.strictEqual(inst(aReviewSetup, "arena-quiz.mp3").paused, true, "review setup does not play quiz BGM");
  assert.strictEqual(playsOf(aReviewSetup, "arena-entry.mp3"), entryPlaysBeforeReview, "review setup adds no entry BGM play");
  await beginRound(page);
  aReviewSetup = await audio(page);
  assert.strictEqual(inst(aReviewSetup, "arena-quiz.mp3").paused, false, "review round starts quiz BGM");
  assert.strictEqual(inst(aReviewSetup, "arena-entry.mp3").paused, true, "review round does not bring back entry BGM");
  assert.strictEqual(await page.textContent("#totalNumber"), "1");
  assert.ok((await page.textContent("#roundLabel")).includes("录像回放重练"));
  await page.click('#options .option[data-key="A"]');
  await waitFeedback(page);
  assert.strictEqual((await page.textContent("#feedbackTitle")).trim(), "好球！");
  await page.click("#continueBtn");
  await page.waitForFunction(() => !document.getElementById("resultOverlay").hidden, null, { timeout: 6000 });
  await sleep(360);
  assert.strictEqual((await page.textContent("#resultTitle")).trim(), "总冠军！");
  assert.strictEqual(await page.textContent("#resultPct"), "100%");
  assert.ok((await page.textContent("#resultSub")).includes("本轮得分 2 分 · 共 1 题"));
  assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector("#resultCard .champ-banner")).display !== "none"), "champion banner visible on 1/1 replay");
  st = await state(page);
  assert.strictEqual(st.wrong["single-01"].status, "corrected");
  assert.strictEqual(st.points, 2, "points earned in a wrong-book replay accumulate");
  await page.click("#resultCloseBtn");
  await waitHidden(page, "resultOverlay");
  const aAfterReview = await audio(page);
  allSilent(aAfterReview, "finished review round");
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  assert.ok((await page.textContent("#homeWrongMeta")).includes("待订正 0 · 已订正 1"));
  assert.strictEqual(await page.evaluate(() => document.getElementById("homeWrongBadge").hidden), true, "badge hidden when no active wrong");
  st = await state(page);
  assert.strictEqual(st.wrong["single-01"].status, "corrected");

  // 录像回放：已订正 tab
  await page.click("#openWrongBtn");
  await page.waitForFunction(() => !document.getElementById("wrongView").hidden);
  assert.strictEqual(await page.textContent("#wrongActiveCount"), "0");
  assert.strictEqual(await page.textContent("#wrongCorrectedCount"), "1");
  assert.ok((await page.textContent("#wrongList")).includes("没有待订正的球"));
  assert.ok((await page.textContent("#wrongList")).includes("录像"));
  await page.click('#wrongTabs button[data-wtab="corrected"]');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll("#wrongList .list-item").length), 1);
  assert.ok((await page.textContent("#wrongList")).includes("已订正"));
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);

  // 高光集锦：重练收藏，答错 -> 非满分结算 + 重新挂回待订正
  await page.click("#openFavBtn");
  await page.waitForFunction(() => !document.getElementById("favView").hidden);
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll("#favList .list-item").length), 1);
  assert.ok((await page.textContent("#favList")).includes("所有者权益变动表") || (await page.textContent("#favList")).length > 20);
  aBeforeReview = await audio(page);
  const entryPlaysBeforeFav = playsOf(aBeforeReview, "arena-entry.mp3");
  await page.click("#practiceFavBtn");
  await page.waitForFunction(() => !document.getElementById("setupView").hidden);
  assert.ok((await page.getAttribute('#scopeGrid button[data-scope="favorite"]', "class")).includes("is-selected"));
  aReviewSetup = await audio(page);
  assert.strictEqual(inst(aReviewSetup, "arena-entry.mp3").paused, true, "favorite review setup does not play entry BGM");
  assert.strictEqual(inst(aReviewSetup, "arena-quiz.mp3").paused, true, "favorite review setup does not play quiz BGM");
  assert.strictEqual(playsOf(aReviewSetup, "arena-entry.mp3"), entryPlaysBeforeFav, "favorite review setup adds no entry BGM play");
  await beginRound(page);
  aReviewSetup = await audio(page);
  assert.strictEqual(inst(aReviewSetup, "arena-quiz.mp3").paused, false, "favorite review round starts quiz BGM");
  assert.strictEqual(inst(aReviewSetup, "arena-entry.mp3").paused, true, "favorite review round does not bring back entry BGM");
  assert.strictEqual(await page.textContent("#totalNumber"), "1");
  await page.click('#options .option[data-key="A"]');
  await waitFeedback(page);
  assert.strictEqual((await page.textContent("#feedbackTitle")).trim(), "打铁了");
  await page.click("#continueBtn");
  await page.waitForFunction(() => !document.getElementById("resultOverlay").hidden, null, { timeout: 6000 });
  await sleep(360);
  assert.strictEqual((await page.textContent("#resultTitle")).trim(), "比赛结束");
  assert.strictEqual(await page.textContent("#resultPct"), "0%");
  assert.strictEqual(await page.evaluate(() => document.getElementById("champCrown").hidden), true, "no ring for 0%");
  assert.strictEqual(await page.evaluate(() => document.getElementById("resultCard").classList.contains("is-champion")), false);
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector("#resultCard .champ-banner")).display), "none", "no champion banner for a miss");
  const aAfterFavMiss = await audio(page);
  allSilent(aAfterFavMiss, "miss result overlay");
  st = await state(page);
  assert.strictEqual(st.wrong["single-02"].status, "active", "wrong again in highlights -> back to active");
  await shot(page, "13-result-miss.png");
  await page.click("#resultCloseBtn");
  await waitHidden(page, "resultOverlay");

  // 彩蛋
  await page.click("#eggBtn");
  await page.waitForFunction(() => !document.getElementById("eggOverlay").hidden);
  assert.strictEqual((await page.textContent("#eggText")).trim(), "真不是彩蛋");
  for (let i = 0; i < 10; i++) await page.click("#eggPeckBtn");
  await page.waitForFunction(() => document.getElementById("eggText").textContent.includes("2016"));
  assert.ok((await page.getAttribute("#easterCard", "class")).includes("is-real"));
  assert.ok((await page.textContent("#eggText")).includes("1 比 3 落后"));
  assert.strictEqual(await page.evaluate(() => document.getElementById("eggSub").hidden), true);
  await sleep(280);
  await shot(page, "14-easter-real.png");
  await page.click("#eggPeckBtn");
  await waitHidden(page, "eggOverlay");

  // 说明
  await page.click("#infoBtn");
  await page.waitForFunction(() => !document.getElementById("infoOverlay").hidden);
  assert.strictEqual((await page.textContent("#infoTitle")).trim(), "关于王者总账");
  const info = await page.textContent(".info-copy");
  assert.ok(info.includes("60 道客观题") && info.includes("单项选择 20 道") && info.includes("多项选择 20 道") && info.includes("判断 20 道"));
  assert.ok(info.includes("LeBron 进场播报") && info.includes("主场进攻音乐") && info.includes("扣篮") && info.includes("SamsterBirdies") && info.includes("CC0"), "info describes new sounds");
  assert.ok(!info.includes("Kevin MacLeod") && !info.includes("拖长音喊名"), "old DJ / call credits removed");
  await sleep(260);
  await shot(page, "15-info.png");
  await page.click("#infoOkBtn");
  await waitHidden(page, "infoOverlay");

  // 战术板 -> 清空本轮确认
  await page.click("#openSheetBtn");
  await page.waitForFunction(() => !document.getElementById("sheetOverlay").hidden);
  await page.click("#resetBtn");
  await page.waitForFunction(() => !document.getElementById("confirmOverlay").hidden);
  assert.strictEqual((await page.textContent("#confirmTitle")).trim(), "重新开打这一轮？");
  assert.strictEqual((await page.textContent("#confirmOkBtn")).trim(), "重新开打");
  await page.click("#confirmCancelBtn");
  await waitHidden(page, "confirmOverlay");
  assert.strictEqual((await page.textContent("#confirmOkBtn")).trim(), "重新开打");
  await page.click("#resetBtn");
  await page.waitForFunction(() => !document.getElementById("confirmOverlay").hidden);
  await page.click("#confirmOkBtn");
  await page.waitForFunction(() => document.getElementById("confirmOverlay").hidden && document.getElementById("sheetOverlay").hidden);
  await sleep(220);
  assert.strictEqual(await page.textContent("#answeredNumber"), "0");
  assert.strictEqual(await page.textContent("#roundScore"), "0");
  assert.strictEqual(await page.textContent("#totalNumber"), "1");
  const aAfterReset = await audio(page);
  assert.strictEqual(inst(aAfterReset, "arena-quiz.mp3").paused, false, "quiz BGM plays after reset round");
  assert.strictEqual(inst(aAfterReset, "arena-entry.mp3").paused, true, "reset round stays on quiz BGM");

  // 清空录像回放
  await page.click("#backBtn");
  await page.waitForFunction(() => !document.getElementById("homeView").hidden);
  await page.click("#openWrongBtn");
  await page.waitForFunction(() => !document.getElementById("wrongView").hidden);
  assert.ok((await page.textContent("#wrongActiveCount")).length > 0);
  await page.click("#clearWrongBtn");
  await page.waitForFunction(() => !document.getElementById("confirmOverlay").hidden);
  assert.strictEqual((await page.textContent("#confirmTitle")).trim(), "清空录像回放？");
  await page.click("#confirmOkBtn");
  await page.waitForFunction(() => document.getElementById("confirmOverlay").hidden);
  st = await state(page);
  assert.deepStrictEqual(st.wrong, {}, "wrong book cleared");
  assert.deepStrictEqual(st.favorites, ["single-02"], "favorites unaffected by clearing film room");
  assert.ok((await page.textContent("#wrongList")).includes("录像"));
  assert.deepStrictEqual(errors, [], "no console/page errors in C");
  await context.close();
  console.log("  [C] OK");
}

async function testD(browser, base) {
  console.log("[D] 多视口横向溢出检查（360 / 390 / 768）");
  for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }]) {
    const { context, page, errors } = await newPage(browser, base, vp);
    await page.waitForFunction(() => !document.getElementById("homeView").hidden);
    await noOverflow(page, "home " + vp.width);
    await gotoSetup(page);
    await noOverflow(page, "setup " + vp.width);
    await page.click('#scopeGrid button[data-scope="random"]');
    await noOverflow(page, "setup random " + vp.width);
    await beginRound(page);
    await noOverflow(page, "quiz " + vp.width);
    await page.click("#openSheetBtn");
    await page.waitForFunction(() => !document.getElementById("sheetOverlay").hidden);
    await sleep(320);
    await noOverflow(page, "palette " + vp.width);
    await page.click("#closeSheetBtn");
    await waitHidden(page, "sheetOverlay");
    await page.click("#backBtn");
    await page.waitForFunction(() => !document.getElementById("homeView").hidden);
    await page.click("#openWrongBtn");
    await page.waitForFunction(() => !document.getElementById("wrongView").hidden);
    await noOverflow(page, "wrong " + vp.width);
    await page.click("#backBtn");
    await page.waitForFunction(() => !document.getElementById("homeView").hidden);
    await page.click("#openFavBtn");
    await page.waitForFunction(() => !document.getElementById("favView").hidden);
    await noOverflow(page, "fav " + vp.width);
    assert.deepStrictEqual(errors, [], "no console/page errors at " + vp.width);
    await context.close();
    console.log("  viewport", vp.width + "x" + vp.height, "OK");
  }
}

(async () => {
  const exe = EDGE_CANDIDATES.find(p => fs.existsSync(p));
  assert.ok(exe, "Edge not found; set EDGE_PATH");
  const { server, port } = await startServer();
  const base = "http://127.0.0.1:" + port + "/index.html";
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--disable-gpu", "--no-first-run"] });
  let failed = false;
  try {
    await testA(browser, base);
    await testB(browser, base);
    await testC(browser, base);
    await testD(browser, base);
    console.log("E2E OK: all flows passed; previews in previews/");
  } catch (err) {
    failed = true;
    console.error("E2E FAILED:", err && err.stack ? err.stack : err);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    await new Promise(r => server.close(r));
  }
  if (failed) process.exit(1);
})();
