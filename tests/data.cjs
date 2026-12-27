const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const payload = JSON.parse(fs.readFileSync(path.join(ROOT, "questions.json"), "utf8"));
const qs = payload.questions;

assert.strictEqual(payload.title, "王者总账");
assert.deepStrictEqual(payload.counts, { all: 60, single: 20, multiple: 20, judge: 20 });
assert.strictEqual(qs.length, 60);

const ids = new Set();
const perKind = { single: 0, multiple: 0, judge: 0 };
for (const q of qs) {
  assert.ok(!ids.has(q.id), "duplicate id " + q.id);
  ids.add(q.id);
  perKind[q.kind]++;
  assert.ok(q.stem && q.stem.trim().length > 0, q.id + " stem empty");
  assert.ok(!/\t|\n|\r/.test(q.stem), q.id + " stem has control whitespace");
  assert.ok(!/【答案】/.test(q.stem), q.id + " stem still has answer marker");
  assert.ok(Array.isArray(q.answer) && q.answer.length > 0, q.id + " no answer");
  assert.ok(!q.note, q.id + " unexpected note");
  for (const n of [q.stem, ...q.options.map(o => o.text)]) {
    assert.ok(!/【答案】/.test(n), q.id + " leaked answer marker");
  }
  if (q.kind === "judge") {
    assert.deepStrictEqual(q.options.map(o => o.key), ["T", "F"], q.id);
    assert.strictEqual(q.options[0].text, "正确", q.id);
    assert.strictEqual(q.options[1].text, "错误", q.id);
    assert.ok(q.answer.length === 1 && ["T", "F"].includes(q.answer[0]), q.id + " bad judge answer");
  } else {
    assert.deepStrictEqual(q.options.map(o => o.key), ["A", "B", "C", "D"], q.id);
    for (const o of q.options) assert.ok(o.text.trim().length > 0, q.id + " empty option " + o.key);
    for (const a of q.answer) assert.ok(["A", "B", "C", "D"].includes(a), q.id + " bad answer " + a);
    assert.strictEqual(new Set(q.answer).size, q.answer.length, q.id + " duplicate answer");
    if (q.kind === "single") assert.strictEqual(q.answer.length, 1, q.id);
    else assert.ok(q.answer.length >= 2, q.id + " multi should have >=2");
  }
}
assert.deepStrictEqual(perKind, { single: 20, multiple: 20, judge: 20 });
for (let i = 1; i <= 20; i++) {
  const nn = String(i).padStart(2, "0");
  for (const kind of ["single", "multiple", "judge"]) {
    const q = qs.find(x => x.id === kind + "-" + nn);
    assert.ok(q, "missing " + kind + "-" + nn);
    assert.strictEqual(q.kind, kind);
    assert.strictEqual(q.number, i, kind + "-" + nn + " number");
  }
}

// 与标注版原卷（爸爸手写答案）核对：每题答案、顺序
const S = id => qs.find(q => q.id === id);
const single = ["A","C","B","B","A","A","D","D","A","D","D","C","B","A","D","D","C","D","B","A"];
const multi = ["ABD","BD","ABCD","ABC","BD","CD","AB","ABC","ABC","CD","AB","ABCD","ABC","AD","BCD","AB","BD","AB","ACD","BCD"];
const judge = ["T","F","F","T","T","T","F","F","F","T","T","T","T","T","F","T","T","T","F","F"];
single.forEach((a, i) => assert.deepStrictEqual(S("single-" + String(i + 1).padStart(2, "0")).answer, a.split(""), "single " + (i + 1)));
multi.forEach((a, i) => assert.deepStrictEqual(S("multiple-" + String(i + 1).padStart(2, "0")).answer, a.split(""), "multiple " + (i + 1)));
judge.forEach((a, i) => assert.deepStrictEqual(S("judge-" + String(i + 1).padStart(2, "0")).answer, [a], "judge " + (i + 1)));

// 抽查题干与选项没有被截坏
assert.strictEqual(S("single-01").stem, "下列各项中，属于反映企业特定日期财务状况的财务报表是（ ）。");
assert.deepStrictEqual(S("single-01").options.map(o => o.text), ["资产负债表", "所有者权益变动表", "利润表", "现金流量表"]);
assert.strictEqual(S("judge-01").stem, "一般纳税人企业可以开具增值税专用发票也可以开普通发票。");
assert.deepStrictEqual(S("single-07").answer, ["D"]);
assert.deepStrictEqual(S("multiple-03").answer, ["A", "B", "C", "D"]);
assert.deepStrictEqual(S("judge-20").answer, ["F"]);

// questions.js 与 questions.json 同内容
const code = fs.readFileSync(path.join(ROOT, "questions.js"), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(code, sandbox);
assert.deepStrictEqual(JSON.parse(JSON.stringify(sandbox.window.QUIZ_DATA)), payload);

// 静态资源与关键品牌字眼
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
assert.ok(html.includes("王者总账") && html.includes("KING'S LEDGER"));
for (const f of ["arena.css", "assets/sounds/arena-entry.mp3", "assets/sounds/arena-quiz.mp3", "assets/sounds/dunk.wav", "assets/sounds/man.mp3", "favicon.svg", "manifest.webmanifest"]) {
  assert.ok(fs.existsSync(path.join(ROOT, f)), "missing " + f);
}
for (const f of ["assets/sounds/arena-dj.mp3", "assets/sounds/lebron-call.mp3"]) {
  assert.ok(!fs.existsSync(path.join(ROOT, f)), "retired audio should be gone: " + f);
}
for (const [needle, label] of [["#i-cavs", "Cavaliers C emblem"], ["#i-lj", "crown LJ emblem"], ["#i-witness", "Witness eye emblem"], ["CLEVELAND · 2016 · CHAMPIONS", "champion banner"]]) {
  assert.ok(html.includes(needle), "index.html missing " + label);
}
assert.ok(!html.includes("Kevin MacLeod") && !html.includes("lebron-call.mp3") && !html.includes("arena-dj.mp3"), "retired audio credits / references removed");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8"));
assert.ok(manifest.name.startsWith("王者总账"));
assert.strictEqual(manifest.theme_color, "#12070b");

console.log("data OK: 60 questions (single 20 / multiple 20 / judge 20), all answers match, questions.js === questions.json, assets present");
