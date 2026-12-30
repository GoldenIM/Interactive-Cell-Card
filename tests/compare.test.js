// รันด้วย: node tests/compare.test.js
const C = require('../js/compare.js');
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };

// เนื้อหา: id ไม่ซ้ำ, การ์ดถามตอบ 4 ใบไม่ซ้ำ, คำตอบอยู่ในช่วง
const ids = [...C.ITEMS, ...C.TF, ...C.PICK].map(x => x.id);
ok(new Set(ids).size === ids.length, 'unique ids');
C.PICK.forEach(p => { ok(p.cards.length === 4 && new Set(p.cards).size === 4 && p.answer >= 0 && p.answer < 4, 'pick cards ' + p.id); });
const has = f => require('fs').existsSync(require('path').join(__dirname, '../img/3d', f + '.webp'));
C.PICK.forEach(p => { ok(!p.img || has(p.img), 'img ' + p.id); ok(!p.imgs || (p.imgs.length === 4 && p.imgs.every(has)), 'imgs ' + p.id); });
C.ITEMS.forEach(x => ok(['plant', 'animal', 'both'].includes(x.group) && x.why, 'item ' + x.id));

// การสุ่ม: ครบจำนวน, มีชิ้นเฉพาะพืช/สัตว์ทุกชิ้น, จริง/ไม่จริงมีอย่างละ ≥ 2
for (let s = 0; s < 300; s++) {
  const g = C.newCompare({ seed: s });
  const [so, tf, pk] = g.rounds;
  ok(so.items.length === C.COUNTS.sort && tf.items.length === C.COUNTS.tf && pk.items.length === C.COUNTS.pick, 'counts');
  ok(new Set(so.items.map(x => x.ref)).size === so.items.length, 'sort unique');
  ['cellwall', 'chloroplast', 'vacuole', 'centriole'].forEach(id => ok(so.items.some(x => x.ref === id), 'has ' + id));
  const t = tf.items.filter(x => C.def('tf', x.ref).answer).length;
  ok(t >= 2 && tf.items.length - t >= 2, 'tf mix');
  ok(new Set(pk.items.map(x => x.ref)).size === pk.items.length, 'pick unique');
  ['look', 'choose'].forEach(k => ok(pk.items.filter(x => C.def('pick', x.ref).kind === k).length === 1, 'one ' + k + ' question'));
  pk.items.forEach(x => ok([...x.order].sort().join() === '0,1,2,3', 'order perm'));
}

// คะแนน
const g = C.newCompare({ seed: 7 });
const s0 = C.def('sort', g.rounds[0].items[0].ref);
const wrongBin = ['plant', 'both', 'animal'].find(b => b !== s0.group);
let r = C.answer(g, 0, 0, wrongBin);
ok(r.result === 'wrong' && r.triesLeft === 1, 'sort wrong');
r = C.answer(g, 0, 0, s0.group);
ok(r.result === 'correct' && r.score === 1, 'sort full score after one wrong');
ok(C.answer(g, 0, 0, s0.group) === null, 'closed item returns null');
// แยกกลุ่มผิดครบ 2 ครั้ง = เฉลย
const s1 = C.def('sort', g.rounds[0].items[1].ref), wb = ['plant', 'both', 'animal'].find(b => b !== s1.group);
C.answer(g, 0, 1, wb); r = C.answer(g, 0, 1, wb);
ok(r.result === 'failed' && r.answer === C.BINS[s1.group].label, 'sort failed reveals');
// จริง/ไม่จริง ตอบครั้งเดียว
const t0 = C.def('tf', g.rounds[1].items[0].ref);
r = C.answer(g, 1, 0, !t0.answer);
ok(r.result === 'failed' && g.rounds[1].items[0].score === 0 && r.why, 'tf single try');
// ถามตอบ
const p0 = C.def('pick', g.rounds[2].items[0].ref);
r = C.answer(g, 2, 0, p0.answer);
ok(r.result === 'correct' && r.score === 1, 'pick correct');
// เล่นให้จบ
g.rounds.forEach((rd, ri) => rd.items.forEach((x, i) => { const d = C.def(rd.type, x.ref); C.answer(g, ri, i, rd.type === 'sort' ? d.group : d.answer); }));
ok(g.finished, 'finished');
const res = C.result(g);
ok(res.schema === 'cell-mystery/compare-result@1' && res.rounds.length === 3 && res.score.max === 18, 'result shape');
ok(res.score.earned === 18 - 1 - 1, 'total score ' + res.score.earned);
ok(res.totalWrong === 4 && res.stars === 3 && C.starsFor(5) === 2 && C.starsFor(8) === 2 && C.starsFor(9) === 1, 'stars from wrong count');
console.log(fail ? fail + ' failures' : 'all passed');
process.exit(fail ? 1 : 0);
