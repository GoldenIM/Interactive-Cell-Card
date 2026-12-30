/*
 * Cell Card – Game Engine (ตรรกะเกมล้วน ไม่แตะ DOM)
 * ใช้ได้ทั้งในเบราว์เซอร์ (window.CellEngine) และ Node (module.exports) เพื่อทดสอบ
 */
(function (global) {
  'use strict';

  var MAX_TRIES = 3;

  // รอบเดียว (ไม่แบ่งระดับ): ถามทุกชิ้นของเซลล์ ตอบด้วยการลากการ์ด ชื่อภาษาไทย + หน้าที่ ช่องละ 1 คะแนน
  var LEVELS = {
    standard: {
      key: 'standard', label: 'ทั้งเซลล์', labelTh: 'ทั้งเซลล์', count: 'all',
      fields: [{ key: 'th', max: 1 }, { key: 'func', max: 1 }],
      pass: 1, timed: false, minBasic: 0
    }
  };
  // ดาวนับจากจำนวนครั้งที่ตอบผิดทั้งเกม: เล่นจบ = 1 ดาว, ผิดไม่เกิน [0] = 2 ดาว, ผิดไม่เกิน [1] = 3 ดาว
  var STAR_LIMITS = { animal: [7, 3], plant: [10, 4] };
  var DEFAULT_LEVEL = 'standard';
  var CARD_CHOICES = 4;   // การ์ดให้เลือกต่อช่อง (ถูก 1 + ตัวหลอก)

  var FIELD_LABELS = { th: 'ชื่อภาษาไทย', en: 'ชื่อภาษาอังกฤษ', func: 'หน้าที่' };
  var CELL_LABELS = { plant: 'เซลล์พืช', animal: 'เซลล์สัตว์' };

  function starsFor(cellType, wrong) {
    var c = STAR_LIMITS[cellType] || STAR_LIMITS.plant;
    return wrong <= c[1] ? 3 : wrong <= c[0] ? 2 : 1;
  }

  /* ---------------- utilities ---------------- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function uid() {
    return 'cm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ---------------- answer checking ---------------- */
  // ทำให้ข้อความเป็นรูปแบบมาตรฐานก่อนเทียบ
  function normalize(s) {
    if (s == null) return '';
    s = String(s).normalize ? String(s).normalize('NFC') : String(s);
    s = s.toLowerCase();
    s = s.replace(/ํา/g, 'ำ');           // นิคหิต+อา -> สระอำ
    s = s.replace(/[​-‍﻿]/g, '');        // zero-width
    s = s.replace(/[\s\-_.,;:!?"'“”‘’()\[\]{}\/\\|+*•·…]+/g, '');
    s = s.replace(/ๆ/g, '');
    return s;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1);
    for (var j = 0; j <= n; j++) prev[j] = j;
    for (var i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var c = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  function allowedTypos(len) {
    if (len >= 11) return 2;
    if (len >= 6) return 1;
    return 0;
  }

  // ตรวจชื่อ: ตรงกัน / พิมพ์ผิดเล็กน้อย / มีชื่อที่ถูกอยู่ในคำตอบ (เช่น "เอนโดพลาสมิกเรติคูลัมชนิดเรียบ")
  function checkName(input, acceptList) {
    var x = normalize(input);
    if (!x) return false;
    for (var i = 0; i < acceptList.length; i++) {
      var a = normalize(acceptList[i]);
      if (!a) continue;
      if (x === a) return true;
      if (levenshtein(x, a) <= allowedTypos(a.length)) return true;
      if (a.length >= 4 && x.indexOf(a) !== -1 && x.length <= a.length + 12) return true;
    }
    return false;
  }

  // ตรวจหน้าที่แบบยืดหยุ่นด้วยคำสำคัญ
  function checkFunction(input, spec) {
    var x = normalize(input);
    if (x.length < 2 || !spec || !spec.groups) return { ok: false, matched: [] };
    var matched = [];
    spec.groups.forEach(function (group, gi) {
      for (var k = 0; k < group.length; k++) {
        var kw = normalize(group[k]);
        if (kw && x.indexOf(kw) !== -1) { matched.push(gi); return; }
      }
    });
    var ok = matched.length >= (spec.min || 1);
    (spec.must || []).forEach(function (gi) { if (matched.indexOf(gi) === -1) ok = false; });
    return { ok: ok, matched: matched };
  }

  function enHint(nameEn) {
    // "Golgi body" -> "G _ _ _ _   _ _ _ _ (10 ตัวอักษร)"
    var letters = nameEn.replace(/\s/g, '').length;
    var pattern = nameEn.split(' ').map(function (w, wi) {
      return w.split('').map(function (ch, i) { return (i === 0 && wi === 0) ? ch.toUpperCase() : '_'; }).join(' ');
    }).join('   ');
    return 'ขึ้นต้นด้วยตัว "' + nameEn.charAt(0).toUpperCase() + '"  ' + pattern + '  (' + letters + ' ตัวอักษร)';
  }

  /* ---------------- engine ---------------- */
  function Engine(data) {
    this.data = data;
    this.byId = {};
    var self = this;
    data.organelles.forEach(function (o) { self.byId[o.id] = o; });
  }

  Engine.prototype.organellesFor = function (cellType) {
    return this.data.organelles.filter(function (o) { return o.cellTypes.indexOf(cellType) !== -1; });
  };

  Engine.prototype.questionCount = function (cellType, levelKey) {
    var lv = LEVELS[levelKey], pool = this.organellesFor(cellType);
    return lv.count === 'all' ? pool.length : Math.min(lv.count, pool.length);
  };

  Engine.prototype.pickOrganelles = function (cellType, levelKey, rng) {
    var lv = LEVELS[levelKey];
    var pool = this.organellesFor(cellType);
    var n = this.questionCount(cellType, levelKey);
    var basic = shuffle(pool.filter(function (o) { return o.basic; }), rng);
    var other = shuffle(pool.filter(function (o) { return !o.basic; }), rng);
    var picked;
    if (lv.count === 'all') {
      picked = pool.slice();
    } else if (lv.minBasic === 'prefer') {
      // Easy: สุ่มจากชิ้นพื้นฐานก่อน ขาดเท่าไรค่อยเติมจากชิ้นอื่น
      picked = basic.slice(0, n).concat(other).slice(0, n);
    } else {
      // Medium: ชิ้นพื้นฐานอย่างน้อย minBasic ชิ้น ที่เหลือสุ่มรวม
      var need = Math.min(lv.minBasic, basic.length, n);
      picked = basic.slice(0, need);
      var rest = shuffle(basic.slice(need).concat(other), rng);
      picked = picked.concat(rest.slice(0, n - need));
    }
    return shuffle(picked, rng).map(function (o) { return o.id; });
  };

  function makeFields(levelKey) {
    var f = {};
    LEVELS[levelKey].fields.forEach(function (d) {
      f[d.key] = { key: d.key, max: d.max, wrongs: 0, entries: [], status: 'open', score: 0 };
    });
    return f;
  }

  Engine.prototype.newGame = function (opts) {
    // ระดับเดิม (easy/medium/hard) จาก MLM เก่าจะถูกใช้เป็นรอบมาตรฐาน
    var cellType = opts.cellType, levelKey = LEVELS[opts.level] ? opts.level : DEFAULT_LEVEL;
    if (!CELL_LABELS[cellType]) throw new Error('unknown cell type ' + cellType);
    var seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9);
    var rng = mulberry32(seed);
    var ids = this.pickOrganelles(cellType, levelKey, rng);
    var now = opts.now || Date.now();
    var lv = LEVELS[levelKey], self = this;
    return {
      id: uid(),
      seed: seed,
      cellType: cellType,
      level: levelKey,
      startedAt: now,
      endedAt: null,
      finished: false,
      maxPerQuestion: lv.fields.reduce(function (s, f) { return s + f.max; }, 0),
      askedIds: ids,
      shownIds: this.organellesFor(cellType).map(function (o) { return o.id; })
        .filter(function (id) { return ids.indexOf(id) === -1; }),
      questions: ids.map(function (id, i) {
        return {
          label: i + 1, organelleId: id, fields: makeFields(levelKey),
          openedAt: null, finishedAt: null, timeMs: 0,
          done: false, passed: false, score: 0,
          cards: self.makeCards(cellType, id, rng),
          practice: null
        };
      })
    };
  };

  // การ์ดคำตอบของแต่ละช่อง: คำตอบถูก + ตัวหลอกจากส่วนประกอบอื่นของเซลล์เดียวกัน (สุ่มลำดับ)
  Engine.prototype.makeCards = function (cellType, id, rng) {
    rng = rng || Math.random;
    var self = this, others = shuffle(this.organellesFor(cellType).filter(function (o) { return o.id !== id; }), rng);
    var pick = [id].concat(others.slice(0, CARD_CHOICES - 1).map(function (o) { return o.id; }));
    function deck(key) {
      return shuffle(pick, rng).map(function (cid) { return { card: cid, text: self.answerText(self.byId[cid], key) }; });
    }
    return { th: deck('th'), en: deck('en'), func: deck('func') };
  };

  Engine.prototype.openQuestion = function (game, qi, now) {
    var q = game.questions[qi];
    if (!q.openedAt) q.openedAt = now || Date.now();
    return q;
  };

  Engine.prototype.fieldPotential = function (field) {
    if (field.status === 'correct') return field.score;
    if (field.status === 'failed') return 0;
    return field.max;
  };

  Engine.prototype.checkField = function (org, key, value) {
    if (key === 'th') return checkName(value, org.accept.th);
    if (key === 'en') return checkName(value, org.accept.en);
    if (key === 'func') return checkFunction(value, org.funcKeywords).ok;
    return false;
  };

  // ตรวจช่องที่ยังเปิดอยู่ (ข้ามช่องที่ว่าง) – ใช้ร่วมกันทั้งรอบจริงและทำนอกรอบ
  Engine.prototype._grade = function (org, fields, answers, now) {
    var self = this, results = {};
    Object.keys(fields).forEach(function (key) {
      var f = fields[key];
      if (f.status !== 'open') return;
      var val = answers[key], ok;
      if (typeof val === 'boolean') {          // ผลจากมินิเกม: true = สำเร็จ, false = พลาด
        ok = val; val = ok ? '🎮 มินิเกม (สำเร็จ)' : '🎮 มินิเกม (พลาด)';
      } else if (val && typeof val === 'object') {   // การ์ดที่ลากมาวาง: { card: id ของส่วนประกอบ, text }
        ok = val.card === org.id; val = String(val.text || val.card);
      } else {
        if (val == null || String(val).trim() === '') return;
        val = String(val).trim();
        ok = self.checkField(org, key, val);
      }
      f.entries.push({ value: val, correct: ok, at: now });
      if (ok) {
        f.status = 'correct';
        f.score = f.max;   // ตอบถูกภายใน 3 ครั้ง = ได้เต็ม ไม่หักคะแนน
        results[key] = { result: 'correct', score: f.score, wrongs: f.wrongs };
      } else {
        f.wrongs += 1;
        if (f.wrongs >= MAX_TRIES) {
          f.status = 'failed'; f.score = 0;
          results[key] = { result: 'failed', wrongs: f.wrongs, answer: self.answerText(org, key) };
        } else {
          results[key] = { result: 'wrong', wrongs: f.wrongs, triesLeft: MAX_TRIES - f.wrongs, hint: self.hintText(org, key) };
        }
      }
    });
    var done = Object.keys(fields).every(function (k) { return fields[k].status !== 'open'; });
    var score = Object.keys(fields).reduce(function (s, k) { return s + fields[k].score; }, 0);
    return { results: results, done: done, score: score };
  };

  Engine.prototype.submit = function (game, qi, answers, now) {
    now = now || Date.now();
    var q = game.questions[qi];
    if (q.done) throw new Error('question already done');
    if (!q.openedAt) q.openedAt = now;
    var org = this.byId[q.organelleId];
    var g = this._grade(org, q.fields, answers, now);
    if (g.done) {
      q.done = true;
      q.finishedAt = now;
      q.timeMs = now - q.openedAt;
      q.score = g.score;
      q.passed = g.score >= LEVELS[game.level].pass - 1e-9;
      if (game.questions.every(function (x) { return x.done; })) {
        game.finished = true;
        game.endedAt = now;
      }
    }
    return { results: g.results, done: g.done, passed: q.passed, score: g.score, gameFinished: game.finished };
  };

  /* ---------- ทำนอกรอบ (practice) ---------- */
  Engine.prototype.startPractice = function (game, qi, now) {
    var q = game.questions[qi];
    if (!q.done || q.passed) throw new Error('practice only for unpassed questions');
    if (!q.practice) q.practice = { runs: [], passed: false };
    if (q.practice.passed) throw new Error('already passed in practice');
    var run = { startedAt: now || Date.now(), finishedAt: null, fields: makeFields(game.level), done: false, passed: false, score: 0 };
    q.practice.runs.push(run);
    return run;
  };

  Engine.prototype.currentPracticeRun = function (game, qi) {
    var p = game.questions[qi].practice;
    if (!p || !p.runs.length) return null;
    var r = p.runs[p.runs.length - 1];
    return r.done ? null : r;
  };

  Engine.prototype.submitPractice = function (game, qi, answers, now) {
    now = now || Date.now();
    var q = game.questions[qi];
    var run = this.currentPracticeRun(game, qi) || this.startPractice(game, qi, now);
    var g = this._grade(this.byId[q.organelleId], run.fields, answers, now);
    if (g.done) {
      run.done = true; run.finishedAt = now; run.score = g.score;
      run.passed = g.score >= LEVELS[game.level].pass - 1e-9;
      if (run.passed) q.practice.passed = true;
    }
    return { results: g.results, done: g.done, passed: run.passed, score: g.score, practice: true };
  };

  // ส่งผลมินิเกมของช่องหนึ่ง: พลาด n ครั้ง = ผิด n ครั้ง แล้วถ้าสำเร็จ = ตอบถูก (ใช้สูตรคะแนนเดิม)
  Engine.prototype.submitGame = function (game, qi, key, mistakes, succeed, now, practice) {
    now = now || Date.now();
    var self = this, q = game.questions[qi];
    var fields = practice ? (this.currentPracticeRun(game, qi) || this.startPractice(game, qi, now)).fields : q.fields;
    if (!fields[key] || fields[key].status !== 'open') return null;
    if (!mistakes && !succeed) return null;
    function call(v) {
      var a = {}; a[key] = v;
      return practice ? self.submitPractice(game, qi, a, now) : self.submit(game, qi, a, now);
    }
    var out = null;
    for (var i = 0; i < mistakes; i++) {
      if (fields[key].status !== 'open') break;
      out = call(false);
    }
    if (succeed && fields[key].status === 'open') out = call(true);
    return out;
  };

  Engine.prototype.revealedIds = function (game) {
    var ids = game.shownIds.slice();
    game.questions.forEach(function (q) {
      if (q.passed || (q.practice && q.practice.passed)) ids.push(q.organelleId);
    });
    return ids;
  };

  Engine.prototype.answerText = function (org, key) {
    if (key === 'th') return org.nameTh;
    if (key === 'en') return org.nameEn;
    return org.funcShort || org.function;
  };
  Engine.prototype.hintText = function (org, key) {
    if (key === 'th') return org.hint.th;
    if (key === 'en') return enHint(org.nameEn);
    return org.hint.func;
  };

  /* ---------- ผลลัพธ์ JSON สำหรับหน้าสรุปและ MLM ---------- */
  Engine.prototype.result = function (game) {
    var self = this, lv = LEVELS[game.level];
    var earned = 0, max = 0, wrong = 0, passed = 0, timeTotal = 0, doneCount = 0;
    var questions = game.questions.map(function (q) {
      var org = self.byId[q.organelleId];
      var fields = Object.keys(q.fields).map(function (k) {
        var f = q.fields[k];
        return {
          field: k, label: FIELD_LABELS[k], max: f.max, score: f.score, status: f.status,
          wrongCount: f.wrongs,
          entries: f.entries.map(function (e) { return { value: e.value, correct: e.correct }; }),
          answer: self.answerText(org, k)
        };
      });
      var qWrong = fields.reduce(function (s, f) { return s + f.wrongCount; }, 0);
      earned += q.score; max += game.maxPerQuestion; wrong += qWrong;
      if (q.passed) passed++;
      if (q.done) { doneCount++; timeTotal += q.timeMs; }
      var practice = null;
      if (q.practice && q.practice.runs.length) {
        practice = {
          label: 'ทำนอกรอบ',
          attempts: q.practice.runs.length,
          passed: q.practice.passed,
          runs: q.practice.runs.map(function (r) {
            return {
              done: r.done, passed: r.passed, scoreIfCounted: r.score,
              fields: Object.keys(r.fields).map(function (k) {
                var f = r.fields[k];
                return { field: k, status: f.status, wrongCount: f.wrongs, entries: f.entries.map(function (e) { return { value: e.value, correct: e.correct }; }) };
              })
            };
          })
        };
      }
      return {
        label: q.label, organelleId: q.organelleId, nameTh: org.nameTh, nameEn: org.nameEn,
        function: org.function,
        done: q.done, passed: q.passed, score: q.score, max: game.maxPerQuestion,
        wrongCount: qWrong, wrongFields: fields.filter(function (f) { return f.wrongCount > 0; }).map(function (f) { return f.field; }),
        timeMs: lv.timed ? q.timeMs : null,
        fields: fields,
        practice: practice
      };
    });
    return {
      schema: 'cell-mystery/result@1',
      gameId: game.id,
      cellType: game.cellType, cellLabel: CELL_LABELS[game.cellType],
      level: game.level, levelLabel: lv.label,
      startedAt: new Date(game.startedAt).toISOString(),
      endedAt: game.endedAt ? new Date(game.endedAt).toISOString() : null,
      finished: game.finished,
      score: { earned: earned, max: max, percent: max ? Math.round(earned / max * 1000) / 10 : 0 },
      passThreshold: lv.pass, maxPerQuestion: game.maxPerQuestion,
      questionCount: game.questions.length,
      passedCount: passed,
      practicePassedCount: game.questions.filter(function (q) { return q.practice && q.practice.passed; }).length,
      totalWrong: wrong,
      stars: game.finished ? starsFor(game.cellType, wrong) : 0,
      time: lv.timed ? { totalMs: timeTotal, averageMs: doneCount ? Math.round(timeTotal / doneCount) : 0 } : null,
      questions: questions
    };
  };

  var api = {
    Engine: Engine,
    LEVELS: LEVELS,
    DEFAULT_LEVEL: DEFAULT_LEVEL,
    FIELD_LABELS: FIELD_LABELS,
    CELL_LABELS: CELL_LABELS,
    MAX_TRIES: MAX_TRIES,
    STAR_LIMITS: STAR_LIMITS,
    starsFor: starsFor,
    normalize: normalize,
    checkName: checkName,
    checkFunction: checkFunction,
    enHint: enHint
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CellEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
