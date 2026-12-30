// รันด้วย: node tests/engine.test.js
global.window = global;
require('../js/data.js');
const E = require('../js/engine.js');
const eng = new E.Engine(window.CELL_DATA);
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };

// name checks
ok(E.checkName('ไซโตพลาสซึม', eng.byId.cytoplasm.accept.th), 'cytoplasm variant');
ok(E.checkName(' Mitochondrion ', eng.byId.mitochondria.accept.en), 'mito en');
ok(E.checkName('ไมโทคอนเดรยี', eng.byId.mitochondria.accept.th), 'mito typo');
ok(!E.checkName('ไรโบโซม', eng.byId.nucleus.accept.th), 'wrong name');
ok(!E.checkName('lysosome', eng.byId.ribosome.accept.en), 'lysosome != ribosome');
ok(E.checkName('Golgi apparatus', eng.byId.golgi.accept.en), 'golgi');
ok(E.checkName('ER', eng.byId.er.accept.en), 'ER');
ok(!E.checkName('e', eng.byId.er.accept.en), 'e');
ok(E.checkName('เอนโดพลาสมิกเรติคูลัมชนิดผิวเรียบ', eng.byId.er.accept.th), 'ER contains');
// function checks
const f = (id, s) => E.checkFunction(s, eng.byId[id].funcKeywords).ok;
ok(f('nucleus', 'ควบคุมการทำงานของเซลล์'), 'nuc func');
ok(f('mitochondria', 'สร้างพลังงาน'), 'mito func');
ok(f('ribosome', 'สังเคราะห์โปรตีน'), 'ribo func');
ok(!f('ribosome', 'สร้างพลังงาน'), 'ribo wrong');
ok(!f('golgi', 'ลำเลียงสาร'), 'golgi needs packaging');
ok(f('golgi', 'บรรจุสารแล้วส่งออกนอกเซลล์'), 'golgi ok');
ok(f('membrane', 'ควบคุมสารเข้า ออกเซลล์'), 'membrane');
ok(f('chloroplast', 'สังเคราะห์ด้วยแสง'), 'chloro');
ok(f('vacuole', 'เก็บน้ำ'), 'vacuole');
ok(f('cellwall', 'ให้ความแข็งแรง'), 'wall');

// รอบเดียว: ถามทุกชิ้น ไม่ซ้ำ, ชื่อ+หน้าที่ ช่องละ 1 คะแนน
const card = (q, key, right) => q.cards[key].find(c => right ? c.card === q.organelleId : c.card !== q.organelleId);
for (let s = 0; s < 300; s++) {
  for (const cell of ['plant', 'animal']) {
    const gs = eng.newGame({ cellType: cell, seed: s });
    ok(gs.level === 'standard' && gs.questions.length === (cell === 'plant' ? 10 : 7), 'all parts ' + cell);
    ok(new Set(gs.askedIds).size === gs.questions.length && gs.shownIds.length === 0, 'unique, none pre-shown');
    ok(gs.maxPerQuestion === 2, 'max 2 per question');
    gs.questions.forEach(q => ['th', 'func'].forEach(k => {
      const d = q.cards[k];
      ok(d.length === 4 && new Set(d.map(c => c.card)).size === 4, 'four distinct cards');
      ok(d.filter(c => c.card === q.organelleId).length === 1, 'exactly one right card');
      ok(d.every(c => eng.byId[c.card].cellTypes.includes(cell)), 'distractors from same cell');
    }));
  }
}
// ระดับเก่าจาก MLM ใช้เป็นรอบมาตรฐาน
ok(eng.newGame({ cellType: 'plant', level: 'hard', seed: 1 }).level === 'standard', 'legacy level -> standard');

// คะแนนจากการ์ด: ชื่อถูก, หน้าที่ผิด 1 ครั้งแล้วถูก = ได้เต็ม 2
const g = eng.newGame({ cellType: 'animal', seed: 1 });
const q0 = g.questions[0];
eng.openQuestion(g, 0, 1000);
let r = eng.submit(g, 0, { th: card(q0, 'th', true) }, 2000);
ok(r.results.th.result === 'correct' && !r.done, 'name card right');
r = eng.submit(g, 0, { func: card(q0, 'func', false) }, 3000);
ok(r.results.func.result === 'wrong' && r.results.func.hint, 'wrong func card gives hint');
r = eng.submit(g, 0, { func: card(q0, 'func', true) }, 4000);
ok(r.done && r.passed && r.score === 2, 'full score despite one miss');
ok(q0.fields.func.entries[0].value === card(q0, 'func', false).text, 'entry stores card text');
// ผิด 2 ครั้งแล้วถูก = ยังได้เต็ม, ผิด 3 ครั้ง = 0 และเฉลย
const q1 = g.questions[1], wrong1 = q1.cards.func.filter(c => c.card !== q1.organelleId);
eng.submit(g, 1, { th: card(q1, 'th', true), func: wrong1[0] });
eng.submit(g, 1, { func: wrong1[1] });
r = eng.submit(g, 1, { func: card(q1, 'func', true) });
ok(r.passed && r.score === 2, 'full score despite two misses');
const q2 = g.questions[2], w2 = q2.cards.th.filter(c => c.card !== q2.organelleId);
w2.forEach(c => { r = eng.submit(g, 2, { th: c }); });
ok(r.results.th.result === 'failed' && r.results.th.answer === eng.byId[q2.organelleId].nameTh, 'name fails after 3 wrong cards');
// ทำนอกรอบ: ใช้การ์ดชุดเดิม คะแนนรอบจริงไม่เปลี่ยน
eng.submit(g, 2, { func: card(q2, 'func', true) });
ok(q2.done && q2.passed && q2.score === 1, '1 point passes');
let threw = false; try { eng.startPractice(g, 2); } catch (e) { threw = true; } ok(threw, 'no practice for passed card');
const q3 = g.questions[3];
['th', 'func'].forEach(k => q3.cards[k].filter(c => c.card !== q3.organelleId).forEach(c => eng.submit(g, 3, { [k]: c })));
ok(q3.done && !q3.passed && q3.score === 0 && !eng.revealedIds(g).includes(q3.organelleId), '0 points does not pass');
eng.startPractice(g, 3, 5000);
r = eng.submitPractice(g, 3, { th: card(q3, 'th', true), func: card(q3, 'func', true) }, 6000);
ok(r.done && r.passed && q3.practice.passed && q3.score === 0, 'practice passes, score unchanged');
ok(eng.revealedIds(g).includes(q3.organelleId), 'revealed after practice');
// ข้อความหน้าที่ของแต่ละชิ้นยังผ่านคำสำคัญของตัวเอง (ใช้ตรวจแบบพิมพ์ผ่าน API)
eng.data.organelles.forEach(o => ok(f(o.id, o.function), 'own function ' + o.id));
const res = eng.result(g);
ok(res.questions[3].practice.label === 'ทำนอกรอบ' && res.time === null, 'result practice label, untimed');

// ดาวนับจากจำนวนครั้งที่ผิด (รวมทั้งเกม) และได้เมื่อเล่นจบ
ok(res.stars === 0 && res.totalWrong === 1 + 2 + 3 + 6, 'no stars before finish, wrong total');
[['animal', 3, 3], ['animal', 4, 2], ['animal', 7, 2], ['animal', 8, 1], ['plant', 4, 3], ['plant', 5, 2], ['plant', 10, 2], ['plant', 11, 1]]
  .forEach(([c, w, s]) => ok(E.starsFor(c, w) === s, 'stars ' + c + ' ' + w));
g.questions.forEach((q, i) => { if (!q.done) eng.submit(g, i, { th: card(q, 'th', true), func: card(q, 'func', true) }); });
ok(g.finished && eng.result(g).stars === 1, 'finished with 12 wrong = 1 star');

// มินิเกม: พลาด 1 ครั้งแล้วสำเร็จ = ได้เต็ม 1; พลาด 3 ครั้ง = เฉลย
{
  const g2 = eng.newGame({ cellType: 'animal', seed: 5 });
  const q = g2.questions[0];
  eng.submit(g2, 0, { th: card(q, 'th', true) });
  let r2 = eng.submitGame(g2, 0, 'func', 1, true, 1000);
  ok(q.fields.func.score === 1 && r2.done && r2.passed && r2.score === 2, 'minigame 1 mistake = still full');
  const g3 = eng.newGame({ cellType: 'animal', seed: 6 });
  r2 = eng.submitGame(g3, 0, 'func', 3, false, 1000);
  ok(g3.questions[0].fields.func.status === 'failed', 'minigame 3 mistakes fails');
  ok(eng.submitGame(g3, 1, 'func', 0, false, 1000) === null, 'no-op when nothing happened');
}
console.log(fail ? fail + ' failures' : 'all passed');
process.exit(fail ? 1 : 0);
