/*
 * Cell Card – หน้าจอและการโต้ตอบ (ใช้ CellEngine สำหรับตรรกะทั้งหมด)
 */
(function () {
  'use strict';

  var E = window.CellEngine;
  var engine = new E.Engine(window.CELL_DATA);
  var LV = E.LEVELS, FL = E.FIELD_LABELS, CL = E.CELL_LABELS;
  
  var state = {
    cell: 'plant', level: E.DEFAULT_LEVEL,
    game: null, mode: 'play',
    modal: null,        // { qi, practice, run, closable, phase: 'ask'|'done'|'review' }
    muted: false, tags: true, lens: false, view3d: true, v3: null, sumV3: null,
    ticker: null
  };

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(v) { return String(Math.round(v * 100) / 100); }
  function fmtTime(ms) {
    var s = Math.max(0, Math.floor((ms || 0) / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function org(id) { return engine.byId[id]; }
  function visibleLen(s) { return s.replace(/[ัิ-ฺ็-๎]/g, '').length; }

  /* ---------------- sound (WebAudio, ไม่ต้องโหลดไฟล์) ---------------- */
  var Sound = {
    ctx: null,
    play: function (kind) {
      if (state.muted) return;
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        var ctx = this.ctx, t = ctx.currentTime;
        var seq = {
          tap: [[540, .05]], ok: [[660, .08], [990, .14]], bad: [[240, .12], [190, .2]],
          fail: [[330, .14], [247, .26]], win: [[523, .09], [659, .09], [784, .09], [1047, .3]], open: [[392, .06], [587, .1]]
        }[kind] || [];
        seq.forEach(function (s) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = (kind === 'bad' || kind === 'fail') ? 'triangle' : 'sine';
          o.frequency.value = s[0];
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + s[1]);
          o.connect(g); g.connect(ctx.destination);
          o.start(t); o.stop(t + s[1] + 0.03);
          t += s[1] * 0.9;
        });
      } catch (e) { /* ignore */ }
    }
  };

  /* ---------------- toast & popup ---------------- */
  var toastTimer;
  function toast(html, ms) {
    var t = $('#toast');
    t.innerHTML = html;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  var popupDone = null;
  function popup(opts) {
    var card = $('#popup-card');
    card.classList.toggle('wide', !!opts.wide);
    card.innerHTML = (opts.emoji ? '<div class="emoji">' + opts.emoji + '</div>' : '') +
      '<h3>' + opts.title + '</h3>' + (opts.body || '') +
      '<div class="btns">' + opts.buttons.map(function (b, i) {
        return '<button class="btn ' + (b.cls || '') + '" data-i="' + i + '">' + b.label + '</button>';
      }).join('') + '</div>';
    $('#popup').hidden = false;
    popupDone = function (i) {
      $('#popup').hidden = true;
      popupDone = null;
      var b = opts.buttons[i];
      if (b && b.onClick) b.onClick();
    };
    $$('#popup-card .btns .btn').forEach(function (btn) {
      btn.addEventListener('click', function () { popupDone(+btn.dataset.i); });
    });
    setTimeout(function () { var f = $('#popup-card .btns .btn'); if (f) f.focus(); }, 30);
  }

  /* ---------------- เกณฑ์การให้คะแนน ----------------
     ตอบถูกภายในจำนวนครั้งที่กำหนด = ได้เต็ม ไม่หักคะแนน • ดาวนับจากจำนวนครั้งที่ตอบผิดทั้งเกม (ยิ่งผิดน้อย ยิ่งได้ดาวมาก) */
  function starLimits() { return state.mode === 'compare' ? CC.STAR_LIMITS : E.STAR_LIMITS[(state.game && state.game.cellType) || state.cell] || E.STAR_LIMITS.plant; }
  function starRuleHtml(got) {
    var c = starLimits();
    return '<div class="rule3">' + [[3, 'ผิดไม่เกิน ' + c[1] + ' ครั้ง'], [2, 'ผิดไม่เกิน ' + c[0] + ' ครั้ง'], [1, 'เล่นจนจบ']].map(function (r) {
      return '<div class="' + (r[0] === got ? 'me' : '') + '"><span class="st">' + cuteStars(r[0], r[0]) + '</span>' + r[1] + (r[0] === got ? '<b>คุณได้ระดับนี้</b>' : '') + '</div>';
    }).join('') + '</div>';
  }
  // ขวดทดลองบอกผล: r = 1 เต็มขวดสีเขียว ✓ • 0.5 ครึ่งขวดสีเหลือง ✓ • 0 ขวดเปล่าสีแดง ✕
  var flaskSeq = 0;
  function flask(r) {
    var id = 'fl' + (++flaskSeq), c = r >= 1 ? '#18b06d' : r ? '#ffb91f' : '#e2475f', d = 'M43 22V41L26 70Q23 77 31 77H69Q77 77 74 70L57 41V22';
    return '<svg class="flask" viewBox="17 15 68 68" aria-hidden="true"><clipPath id="' + id + '"><path d="' + d + 'Z"/></clipPath>' +
      (r ? '<rect clip-path="url(#' + id + ')" x="20" y="' + (r >= 1 ? 36 : 56) + '" width="60" height="50" fill="' + c + '"/>' : '') +
      '<path d="' + d + 'M38 21H62" fill="none" stroke="#0f3557" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="72" cy="70" r="12" fill="' + c + '" stroke="#fff" stroke-width="3"/><path d="' + (r ? 'M65.5 70l4.5 4.5 8-9' : 'M67.5 65.5l9 9M76.5 65.5l-9 9') +
      '" fill="none" stroke="' + (r ? '#0f3557' : '#fff') + '" stroke-width="4" stroke-linecap="round"/></svg>';
  }
  function showRules() {
    Sound.play('tap');
    var cmp = state.mode === 'compare', row = function (r, t) { return '<li>' + flask(r) + '<span>' + t + '</span></li>'; };
    var body = cmp
      ? '<ul class="rules">' + row(1, '<b>ตอบถูก ได้ข้อละ 1 คะแนน</b> ตอบผิดก่อนถูกก็ไม่หักคะแนน') +
        row(0, '<b>ตอบผิดจนครบ ได้ 0 คะแนน</b> แล้วดูเฉลย') + '</ul>' +
        '<p>แยกกลุ่ม ' + CC.COUNTS.sort + ' ข้อ ตอบได้ ' + CC.TRIES.sort + ' ครั้ง<br>จริงหรือไม่จริง ' + CC.COUNTS.tf + ' ข้อ ตอบได้ครั้งเดียว<br>ถามตอบ ' + CC.COUNTS.pick + ' ข้อ ตอบได้ ' + CC.TRIES.pick + ' ครั้ง</p>'
      : '<p>การ์ดละ 2 คะแนน: ชื่อ 1 หน้าที่ 1 ช่องละตอบได้ 3 ครั้ง ผิดก่อนถูกก็ไม่หักคะแนน</p>' +
        '<ul class="rules">' + row(1, '<b>2 คะแนน</b> ผ่าน ได้ชิ้นส่วน') + row(0.5, '<b>1 คะแนน</b> ผ่าน ได้ชิ้นส่วน') + row(0, '<b>0 คะแนน</b> ยังไม่ผ่าน ลองใหม่ได้ตอนจบเกม') + '</ul>';
    popup({ title: 'เกณฑ์การให้คะแนน', body: body + '<h4>ยิ่งผิดน้อย ยิ่งได้ดาวมาก</h4>' + starRuleHtml(), wide: true, buttons: [{ label: 'เข้าใจแล้ว', cls: 'ok' }] });
  }

  /* ---------------- ดูข้อที่ผิด (เปิดได้ทั้งระหว่างเล่นและหน้าสรุป) ---------------- */
  function totalWrong() { return state.mode === 'compare' ? (state.cmp ? CC.result(state.cmp).totalWrong : 0) : (state.game ? engine.result(state.game).totalWrong : 0); }
  function wrongRow(title, slot, x, answer) {
    return '<div class="w"><b>' + esc(title) + '</b> ' + slot + ' ผิด ' + x.wrongCount + ' ครั้ง' +
      x.entries.filter(function (e) { return !e.correct; }).map(function (e) { return '<div>' + (/^🎮/.test(e.value) ? 'เล่นภารกิจพลาด' : 'เลือก <s>' + esc(e.value) + '</s>') + '</div>'; }).join('') +
      (x.status === 'open' ? '<div>ยังตอบอยู่</div>' : '<div class="a">' + (x.status === 'correct' ? 'ตอบถูกในที่สุด: ' : 'เฉลย: ') + esc(answer) + '</div>') + '</div>';
  }
  function showWrong() {
    var html = '';
    if (state.mode === 'compare') {
      CC.result(state.cmp).rounds.forEach(function (rd) { rd.items.forEach(function (x) { if (x.wrongCount) html += wrongRow(x.prompt, '', x, x.answer); }); });
    } else {
      engine.result(state.game).questions.forEach(function (q) {
        // ยังตอบชื่อไม่เสร็จ: ไม่บอกชื่อ เพื่อไม่ให้เฉลยหลุด
        var named = q.fields.every(function (f) { return f.field !== 'th' || f.status !== 'open'; });
        q.fields.forEach(function (f) { if (f.wrongCount) html += wrongRow(named ? q.nameTh : 'การ์ดที่ ' + q.label, f.field === 'th' ? 'ช่องชื่อ' : 'ช่องหน้าที่', f, f.answer); });
      });
    }
    popup({ title: 'ผิดรวม ' + totalWrong() + ' ครั้ง', body: '<div class="wrongs">' + (html || '<p>ยังไม่ผิดเลย เก่งมาก!</p>') + '</div>', wide: true, buttons: [{ label: 'ปิด', cls: 'ok' }] });
  }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.btn-wrong')) { Sound.play('tap'); showWrong(); } });

  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.btn-rules')) showRules(); });

  /* ---------------- screens ---------------- */
  // ภาพจากโมเดล 3 มิติ (img/3d/*.webp ที่เรนเดอร์จากไฟล์ GLB) — ไฟล์รวมเดียวใช้ window.CELL_IMAGES แทน
  function imgUrl(name) { var I = window.CELL_IMAGES; return I && I[name] ? I[name] : 'img/3d/' + name + '.webp'; }
  function iconType(id) {
    var t = (state.game && state.game.cellType) || state.cell, o = org(id);
    if (o && o.cellTypes.indexOf(t) === -1) t = o.cellTypes[0];
    return t;
  }
  var svgIcon = Art.icon;
  Art._svgIcon = svgIcon;
  Art.icon = function (id, mode) {
    if (!org(id)) return svgIcon(id, mode);
    var sil = mode === 'sil';
    return '<img class="org-icon org-img ' + (sil ? 'is-sil' : 'is-color') + '" src="' + imgUrl(iconType(id) + '-' + id + (sil ? '-sil' : '')) +
      '" alt="" draggable="false" onerror="this.outerHTML=Art._svgIcon(\'' + id + '\',\'' + (sil ? 'sil' : 'color') + '\')">';
  };
  function cellImg(t) { return '<img class="cell-img" src="' + imgUrl('cell-' + t) + '" alt="" draggable="false">'; }

  function show(name) {
    if (name !== 'game' && state.v3) { state.v3.dispose(); state.v3 = null; }
    if (name !== 'summary' && state.sumV3) { state.sumV3.dispose(); state.sumV3 = null; }
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + name); });
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ดาวน่ารัก: ดาวอ้วนมุมโค้งมน หน้ายิ้มตาแป๋ว แก้มชมพู / ดาวที่ยังไม่ได้ = ดาวขาวขอบฟ้าหลับตา
     (gradient ใช้ id ไม่ซ้ำต่อดวง: ถ้าใช้ id เดียวกัน ดาวในหน้าที่ซ่อนอยู่จะทำให้สีหายเป็นสีทึบ) */
  function roundStarPath(cx, cy, R, r, k) {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    function lerp(p, q, t) { return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
    var d = '';
    for (var j = 0; j < 10; j++) {
      var P = pts[j], prev = pts[(j + 9) % 10], next = pts[(j + 1) % 10], t = j % 2 ? k * 0.6 : k;
      var A = lerp(P, prev, t), B = lerp(P, next, t);
      d += (j ? 'L' : 'M') + A[0].toFixed(2) + ' ' + A[1].toFixed(2) + 'Q' + P[0].toFixed(2) + ' ' + P[1].toFixed(2) + ' ' + B[0].toFixed(2) + ' ' + B[1].toFixed(2);
    }
    return d + 'Z';
  }
  var STAR_OUT = roundStarPath(20, 21.6, 18.2, 9.6, 0.32), STAR_IN = roundStarPath(20, 21.2, 14.6, 7.9, 0.32);
  var starSeq = 0;
  function cuteStar(on, cls) {
    var id = 'st' + (++starSeq), body;
    if (on) {
      body = '<defs><linearGradient id="' + id + 'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff176"/><stop offset=".55" stop-color="#ffd43b"/><stop offset="1" stop-color="#ffa41b"/></linearGradient>' +
        '<radialGradient id="' + id + 'b" cx=".5" cy=".35" r=".6"><stop offset="0" stop-color="#fffbe0" stop-opacity=".9"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></radialGradient></defs>' +
        '<path d="' + STAR_OUT + '" fill="#f08c00"/>' +                                            // ขอบส้มเข้ม
        '<path d="' + STAR_OUT + '" fill="url(#' + id + 'a)" transform="translate(20 21.6) scale(.9) translate(-20 -21.6)"/>' +
        '<path d="' + STAR_IN + '" fill="url(#' + id + 'b)"/>' +                                   // แสงนุ่มด้านใน
        '<ellipse cx="13.4" cy="13.6" rx="3.4" ry="1.8" fill="#fff" opacity=".85" transform="rotate(-38 13.4 13.6)"/>' +
        '<circle cx="11.2" cy="17.6" r=".9" fill="#fff" opacity=".8"/>' +
        '<ellipse cx="16.3" cy="21.6" rx="1.75" ry="2.1" fill="#4a2c0f"/><ellipse cx="23.7" cy="21.6" rx="1.75" ry="2.1" fill="#4a2c0f"/>' +
        '<circle cx="16.9" cy="20.8" r=".7" fill="#fff"/><circle cx="24.3" cy="20.8" r=".7" fill="#fff"/>' +
        '<path d="M17.8 24.9 Q20 27.4 22.2 24.9 Q20 25.8 17.8 24.9Z" fill="#c2410c" stroke="#4a2c0f" stroke-width=".9" stroke-linejoin="round"/>' +
        '<ellipse cx="12.9" cy="25" rx="2.1" ry="1.2" fill="#ff6b9d" opacity=".65"/><ellipse cx="27.1" cy="25" rx="2.1" ry="1.2" fill="#ff6b9d" opacity=".65"/>';
    } else {
      body = '<path d="' + STAR_OUT + '" fill="#fff" stroke="#8fb4d0" stroke-width="1.6" stroke-linejoin="round"/>' +
        '<ellipse cx="13.6" cy="14" rx="2.8" ry="1.4" fill="#d8f0ff" transform="rotate(-38 13.6 14)"/>' +
        '<path d="M14.6 21.8 Q16.3 23.2 18 21.8 M22 21.8 Q23.7 23.2 25.4 21.8" fill="none" stroke="#8fb4d0" stroke-width="1.1" stroke-linecap="round"/>' +
        '<path d="M18.6 25.4 Q20 26.2 21.4 25.4" fill="none" stroke="#8fb4d0" stroke-width="1" stroke-linecap="round"/>';
    }
    return '<svg class="cute-star ' + (on ? 'on' : 'off') + (cls ? ' ' + cls : '') + '" viewBox="0 0 40 40" aria-hidden="true">' + body + '</svg>';
  }
  function cuteStars(n, total) { var h = ''; for (var i = 0; i < total; i++) h += cuteStar(i < n); return h; }

  /* ================= HOME ================= */
  function renderHome() {
    var counts = { plant: engine.organellesFor('plant').length, animal: engine.organellesFor('animal').length };
    $('#screen-home').innerHTML =
      '<div class="home">' +
      '<header class="hero"><h1 id="home-title">Cell Card</h1><p>เปิดการ์ดปริศนา เติมชิ้นส่วนเซลล์ให้สมบูรณ์!</p></header>' +
      '<div class="pick-row" id="pick-cell">' +
      ['plant', 'animal'].map(function (t) {
        return '<button class="pick" data-cell="' + t + '" aria-pressed="' + (state.cell === t) + '">' +
          '<div class="thumb">' + cellImg(t) + '</div><h2>' + CL[t] + '</h2><div class="meta">' + counts[t] + ' การ์ด</div></button>';
      }).join('') +
      '<button class="pick pick-compare" data-cell="compare" aria-pressed="' + (state.cell === 'compare') + '">' +
      '<div class="thumb duo">' + cellImg('plant') + '<span class="vs">VS</span>' + cellImg('animal') + '</div>' +
      '<h2>เปรียบเทียบเซลล์</h2><div class="meta">3 ด่าน ' + (CC.COUNTS.sort + CC.COUNTS.tf + CC.COUNTS.pick) + ' ข้อ</div></button>' +
      '</div>' +

      '<div class="start-row"><button class="btn big ok" id="btn-start">เริ่มเกม</button></div>' +

      '<details class="panel howto"><summary>วิธีเล่น</summary><ol>' +
      '<li>แตะป้ายหมายเลข แล้วขูดการ์ดเพื่อดูภาพชิ้นส่วน</li>' +
      '<li>ลากการ์ดชื่อ แล้วลากการ์ดหน้าที่มาวางในช่อง หรือแตะการ์ดแล้วแตะช่องก็ได้ ช่องละตอบได้ 3 ครั้ง</li>' +
      '<li>ช่องหน้าที่เล่น 🎮 ภารกิจแทนการ์ดได้</li>' +
      '<li>ได้ 1 หรือ 2 คะแนนถือว่าผ่าน ชิ้นส่วนในเซลล์จะเปลี่ยนจากเงาเป็นสี</li>' +
      '<li>ยิ่งผิดน้อย ยิ่งได้ดาวมาก ชิ้นที่ยังไม่ผ่านลองใหม่ได้ตอนจบเกม โดยไม่คิดคะแนน</li>' +
      '</ol></details></div>';

    $('#pick-cell').addEventListener('click', function (e) {
      var b = e.target.closest('.pick'); if (!b) return;
      state.cell = b.dataset.cell; Sound.play('tap');
      $$('#pick-cell .pick').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    });
    $('#btn-start').addEventListener('click', function () { if (state.cell === 'compare') startCompare(); else startGame(state.cell, state.level); });
  }

  /* ================= GAME ================= */
  function startGame(cell, level) {
    if (!CL[cell]) return;
    if (!LV[level]) level = E.DEFAULT_LEVEL;   // ไม่แบ่งระดับแล้ว
    state.cell = cell; state.level = level;
    state.game = engine.newGame({ cellType: cell, level: level });
    state.cmp = null;
    state.mode = 'play';
    closeModal(true);
    show('game');
    renderGame();
    Sound.play('open');
  }

  function renderGame() {
    var g = state.game, lv = LV[g.level], practice = state.mode === 'practice';
    if (state.v3) { state.v3.dispose(); state.v3 = null; }
    mountToken++;
    $('#screen-game').innerHTML =
      '<div class="hud panel">' +
      '<button class="btn ghost sm icon-btn" id="btn-exit" aria-label="ออกจากเกม" title="ออกจากเกม">✕</button>' +
      '<div class="grow"><b class="where">' + CL[g.cellType] + '</b>' +
      (practice ? '<span class="chip practice">🔁 ทำนอกรอบ</span>' : '') + '</div>' +
      '<span class="stat" id="hud-score" title="คะแนน">คะแนน <b>0</b>/' + (g.maxPerQuestion * g.questions.length) + '</span>' +
      '<button class="stat btn-wrong" id="hud-wrong" title="ดูข้อที่ผิด">ผิด <b>0</b> ครั้ง</button>' +
      (lv.timed ? '<span class="stat" id="hud-time" title="เวลารวม">⏱ <b>00:00</b></span>' : '') +
      '<button class="btn ghost sm icon-btn" id="btn-lens" aria-pressed="' + state.lens + '" title="แว่นขยายส่องเซลล์">🔍</button>' +
      '<button class="btn ghost sm icon-btn" id="btn-tags" aria-pressed="' + state.tags + '" title="แสดง/ซ่อนชื่อบนภาพ">🏷️</button>' +
      '<button class="btn ghost sm icon-btn btn-rules" title="เกณฑ์การให้คะแนน" aria-label="ดูเกณฑ์การให้คะแนน">📋</button>' +
      '<button class="btn ghost sm icon-btn" id="btn-sound" title="เปิด/ปิดเสียง">' + (state.muted ? '🔇' : '🔊') + '</button>' +
      '</div>' +
      '<div class="game-grid">' +
      '<div class="panel stage-wrap"><div class="stage" id="stage">' + Art.cell(g.cellType).svg + '</div>' +
      '<div class="stage-caption"><span id="stage-tip">แตะชิ้นที่มีสีเพื่อดูหน้าที่</span></div></div>' +
      '<aside class="panel side">' +
      (practice ? '<div class="banner"><b>ลองใหม่นอกรอบ</b><br>ไม่คิดคะแนน</div>' : '') +
      '<h2>' + (practice ? 'แตะป้ายที่ยังไม่ผ่าน' : 'แตะป้ายเพื่อเปิดการ์ด') + '</h2>' +
      '<div class="progress" aria-hidden="true"><i id="prog"></i></div>' +
      '<div class="tiles' + (g.questions.length > 9 ? ' many' : '') + '" id="tiles"></div>' +
      '<div class="actions" id="side-actions"></div>' +
      '</aside></div>';

    var svg = $('#stage svg');
    svg.classList.toggle('no-tags', !state.tags);
    applyCellState(svg);
    renderTiles();
    updateHud();

    $('#btn-exit').addEventListener('click', confirmExit);
    $('#btn-tags').addEventListener('click', function () {
      state.tags = !state.tags; this.setAttribute('aria-pressed', state.tags);
      $('#stage svg').classList.toggle('no-tags', !state.tags);
    });
    $('#btn-sound').addEventListener('click', function () {
      state.muted = !state.muted; this.textContent = state.muted ? '🔇' : '🔊';
    });
    $('#stage').addEventListener('click', onPartClick);
    setupLens($('#stage'));
    // ใช้ภาพ 3 มิติเสมอ (ภาพ 2 มิติเหลือไว้เฉพาะเครื่องที่ไม่รองรับ WebGL)
    if (window.Viewer3D && Viewer3D.supported()) enter3D();
    $('#btn-lens').addEventListener('click', function () {
      state.lens = !state.lens; this.setAttribute('aria-pressed', state.lens);
      $('#stage').classList.toggle('lens-on', state.lens);
      if (state.v3) state.v3.setRotate(!state.lens);
      if (!state.lens) { var lg = $('#stage .lens-glass'); if (lg) lg.hidden = true; if (state.v3) state.v3.setLens(null); }
      else toast('🔍 <b>แว่นขยาย:</b> เลื่อนเมาส์ (หรือลากนิ้ว) บนเซลล์เพื่อส่องดูโครงสร้างข้างใน' + (state.v3 ? ' (ปิดแว่นขยายเพื่อหมุนเซลล์)' : ''));
    });
    $('#tiles').addEventListener('click', function (e) {
      var t = e.target.closest('.tile'); if (!t) return;
      onTile(+t.dataset.qi);
    });
    startTicker();
  }

  function confirmExit() {
    if (state.mode === 'practice') { gotoSummary(); return; }
    if (state.game && state.game.finished) { gotoSummary(); return; }
    popup({
      title: 'ออกจากเกมนี้?',
      body: '<p>ความคืบหน้าของเกมนี้จะหายไป</p>',
      buttons: [{ label: 'เล่นต่อ', cls: 'ghost' }, { label: 'ออกจากเกม', cls: 'bad', onClick: function () { stopTicker(); renderHome(); show('home'); } }]
    });
  }

  // ตั้งสถานะ เงา/สี ของแต่ละชิ้นในภาพเซลล์
  function applyCellState(svg) {
    var g = state.game, revealed = engine.revealedIds(g), asked = g.askedIds;
    if (state.v3) state.v3.setHidden(asked.filter(function (id) { return revealed.indexOf(id) === -1; }));
    $$('.part', svg).forEach(function (p) {
      var id = p.dataset.id;
      p.classList.toggle('hidden', asked.indexOf(id) !== -1 && revealed.indexOf(id) === -1);
    });
    renderTags(svg);
  }

  // มุมมอง 3 มิติ: ป้ายอาจซ้อนกัน จึงขยับป้ายในแนวตั้งให้แยกจากกัน (จุดปักยังอยู่ที่เดิม)
  function spreadLabels(anchors, revealed, k) {
    var items = Object.keys(anchors).map(function (id) {
      var a = anchors[id], hid = revealed.indexOf(id) === -1;
      var w = (hid ? 32 : visibleLen(org(id).nameTh) * 9.4 + 22) * k;
      var lim = w / 2 + 4;
      return { id: id, x: Math.min(800 - lim, Math.max(lim, a[0])), w: w, ty: a[1] < 45 * k ? a[1] + 34 * k : a[1] - 34 * k, y: a[1] };
    });
    for (var pass = 0; pass < 8; pass++) {
      var moved = false;
      for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
        var p = items[i], q = items[j];
        if (Math.abs(p.x - q.x) < (p.w + q.w) / 2 + 4 && Math.abs(p.ty - q.ty) < 34 * k) {
          var d = (34 * k - Math.abs(p.ty - q.ty)) / 2 + 1, up = p.ty <= q.ty;
          p.ty += up ? -d : d; q.ty += up ? d : -d; moved = true;
        }
      }
      if (!moved) break;
    }
    var out = {};
    items.forEach(function (it) { out[it.id] = Math.min(560 - 18 * k, Math.max(18 * k, it.ty)); });
    return out;
  }

  function renderTags(svg, newId) {
    var g = state.game, L = Art.cell(g.cellType), tags = $('.tags', svg);
    if (state.v3) { L = { anchors: state.v3.anchors() }; newId = null; }
    var revealed = engine.revealedIds(g), out = '';
    // ป้ายชื่อโตตามจอ ให้อ่านออกทั้งบนมือถือและจอโปรเจกเตอร์หน้าห้อง
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    var k = Math.max(1, Math.min(1.7, rem * 1.05 / (15 * (svg.clientWidth || 800) / 800)));
    var ly = spreadLabels(L.anchors, revealed, k), n = function (v) { return v.toFixed(1); };
    Object.keys(L.anchors).forEach(function (id) {
      var a = L.anchors[id], x = a[0], y = a[1], hidden = revealed.indexOf(id) === -1, back = a[2] ? ' back' : '', ty = ly[id];
      var name = hidden ? '?' : org(id).nameTh, w = (hidden ? 32 : visibleLen(name) * 9.4 + 22) * k, h = (hidden ? 32 : 28) * k;
      var lim = w / 2 + 4, cx = Math.min(800 - lim, Math.max(lim, x));
      out += '<g class="tag' + (hidden ? ' q' : '') + (id === newId ? ' new' : '') + back + '"><line x1="' + n(x) + '" y1="' + n(y) + '" x2="' + n(cx) + '" y2="' + n(ty) + '"/>' +
        '<circle class="dot" cx="' + n(x) + '" cy="' + n(y) + '" r="5"/><rect x="' + n(cx - w / 2) + '" y="' + n(ty - h / 2) + '" width="' + n(w) + '" height="' + n(h) + '" rx="' + n(h / 2) + '"/>' +
        '<text x="' + n(cx) + '" y="' + n(ty + 1) + '" style="font-size:' + n((hidden ? 19 : 15) * k) + 'px">' + esc(name) + '</text></g>';
    });
    tags.innerHTML = out;
  }

  function setupLens(stage) {
    var lens = document.createElement('div'); lens.className = 'lens-glass'; lens.hidden = true; stage.appendChild(lens);
    stage.classList.toggle('lens-on', state.lens);
    var Z = 2.8, inner = null;
    function build() {
      var src = $('svg.cell-svg', stage); if (!src) return;
      lens.innerHTML = ''; inner = src.cloneNode(true); inner.classList.add('lens-svg'); lens.appendChild(inner);
    }
    function hide() { lens.hidden = true; if (state.v3) state.v3.setLens(null); }
    function move(e) {
      if (!state.lens) return;
      var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { hide(); return; }
      if (state.v3) { // 3 มิติ: viewer เรนเดอร์ภาพซูมลง canvas ในแว่น
        var cv = $('canvas', lens);
        if (!cv) { lens.innerHTML = '<canvas class="lens-canvas"></canvas>'; cv = $('canvas', lens); inner = null; }
        lens.hidden = false;
        var D = lens.offsetWidth;
        lens.style.left = (x - D / 2) + 'px'; lens.style.top = (y - D / 2) + 'px';
        state.v3.setLens({ x: x, y: y, size: D, zoom: Z, canvas: cv });
        return;
      }
      if (inner && !inner.isConnected) inner = null;
      if (lens.hidden || !inner) { lens.hidden = false; build(); }
      var R = lens.offsetWidth / 2;
      lens.style.left = (x - R) + 'px'; lens.style.top = (y - R) + 'px';
      inner.style.width = (r.width * Z) + 'px';
      inner.style.left = (R - x * Z) + 'px'; inner.style.top = (R - y * Z) + 'px';
    }
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerdown', function (e) { if (!state.v3) lens.hidden = true; move(e); });
    stage.addEventListener('pointerleave', hide);
  }

  // ---- มุมมอง 3 มิติ
  var mountToken = 0, tagRaf = 0;
  function overlayHtml() {
    return '<svg class="cell-svg overlay3d' + (state.tags ? '' : ' no-tags') + '" viewBox="0 0 800 560" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g class="tags"></g><g class="fx"></g></svg>';
  }
  function setTip() {
    var t = $('#stage-tip'); if (t) t.textContent = state.v3 ? 'ลากเพื่อหมุนเซลล์ แตะชิ้นที่มีสีเพื่อดูหน้าที่' : 'แตะชิ้นที่มีสีเพื่อดูหน้าที่';
  }
  function queueTags() {
    if (tagRaf) return;
    tagRaf = requestAnimationFrame(function () {
      tagRaf = 0; var svg = $('#stage svg'); if (svg && state.v3 && state.game) renderTags(svg);
    });
  }
  // เปิดม่านหลังโมเดลวาดเฟรมแรกเสร็จแล้ว จะได้ไม่เห็นภาพ 2 มิติหรือกรอบว่างแวบขึ้นมา
  function showStage(el) {
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('loading3d'); }); });
  }
  function enter3D() {
    var stage = $('#stage'); if (!stage || state.v3) return;
    var g = state.game, token = ++mountToken;
    stage.classList.add('loading3d');
    Viewer3D.mount(stage, g.cellType, { onPick: pick3D, onView: queueTags }).then(function (v) {
      if (token !== mountToken || !stage.isConnected || state.game !== g) { v.dispose(); return; }
      state.v3 = v;
      stage.classList.add('is3d'); showStage(stage);
      if (state.lens) v.setRotate(false);
      var old = $('svg.cell-svg', stage); if (old) old.remove();
      stage.insertAdjacentHTML('beforeend', overlayHtml());
      setTip(); applyCellState($('#stage svg'));
    }).catch(function (err) {
      if (token !== mountToken) return;
      stage.classList.remove('loading3d'); state.view3d = false;
      toast('⚠️ โหลดโมเดล 3 มิติไม่สำเร็จ จึงแสดงแบบ 2 มิติแทน');
      if (window.console) console.error(err);
    });
  }
  function exit3D() {
    mountToken++;
    var stage = $('#stage'); if (!stage) return;
    stage.classList.remove('loading3d');
    if (state.v3) {
      state.v3.dispose(); state.v3 = null;
      stage.classList.remove('is3d');
      var ov = $('svg.cell-svg', stage); if (ov) ov.remove();
      stage.insertAdjacentHTML('afterbegin', Art.cell(state.game.cellType).svg);
      var svg = $('svg.cell-svg', stage); svg.classList.toggle('no-tags', !state.tags);
      applyCellState(svg);
      stage.classList.toggle('lens-on', state.lens);
    }
    setTip();
  }
  function pick3D(id) {
    var g = state.game, o = org(id); if (!o || !g || !state.v3) return;
    var hidden = g.askedIds.indexOf(id) !== -1 && engine.revealedIds(g).indexOf(id) === -1;
    if (hidden) { toast('🔒 <b>ชิ้นนี้ยังเป็นปริศนา!</b> แตะป้ายหมายเลขเพื่อเปิดโจทย์'); return; }
    var A = state.v3.anchors()[id];
    state.v3.reveal(id, o.color);
    if (A) spawnFx($('#stage svg'), A, o.color);
    toast('<b>' + esc(o.nameTh) + '</b><br>' + esc(o.function), 5200);
  }

  function onPartClick(e) {
    var p = e.target.closest('.part'); if (!p) return;
    var o = org(p.dataset.id);
    if (p.classList.contains('hidden')) {
      p.classList.remove('pulse'); void p.getBoundingClientRect(); p.classList.add('pulse');
      toast('🔒 <b>ชิ้นนี้ยังเป็นปริศนา!</b> แตะป้ายหมายเลขเพื่อเปิดโจทย์');
    } else {
      p.classList.remove('wiggle'); void p.getBoundingClientRect(); p.classList.add('wiggle');
      setTimeout(function () { p.classList.remove('wiggle'); }, 800);
      var A = Art.cell(state.game.cellType).anchors[p.dataset.id];
      if (A) spawnFx($('#stage svg'), A, o.color);
      toast('<b>' + esc(o.nameTh) + '</b><br>' + esc(o.function), 5200);
    }
  }

  function tileState(q) {
    var pp = q.practice && q.practice.passed;
    if (q.done) return q.passed ? 'pass' : (pp ? 'ppass' : 'fail');
    return q.openedAt ? 'started' : 'new';
  }

  function renderTiles() {
    var g = state.game, practice = state.mode === 'practice';
    $('#tiles').innerHTML = g.questions.map(function (q, i) {
      var st = tileState(q), o = org(q.organelleId), inner, label = 'ป้ายที่ ' + q.label;
      if (st === 'new' || st === 'started') {
        inner = '<span class="no">' + q.label + '</span>' + (st === 'started' ? '<span class="q">ทำต่อ</span>' : '');
        label += st === 'started' ? ' (ทำค้างไว้)' : ' (ยังไม่เปิด)';
      } else if (st === 'pass' || st === 'ppass') {
        inner = '<span class="corner">' + q.label + '</span>' + Art.icon(o.id, 'color');
        label += ' ' + o.nameTh + (st === 'pass' ? ' ผ่าน' : ' ผ่านนอกรอบ');
      } else {
        inner = '<span class="corner">' + q.label + '</span>' + Art.icon(o.id, 'sil');
        label += ' ยังไม่ผ่าน';
      }
      var dim = practice && st !== 'fail';
      return '<button class="tile ' + st + (st === 'new' ? ' new' : '') + (dim ? ' dim' : '') + '" data-qi="' + i + '" aria-label="' + esc(label) + '"' + (dim ? ' tabindex="-1"' : '') + '>' + inner + '</button>';
    }).join('');

    var acts = $('#side-actions');
    if (practice) {
      var left = g.questions.filter(function (q) { return tileState(q) === 'fail'; }).length;
      acts.innerHTML = (left ? '' : '<div class="banner" style="width:100%">เติมสีครบทุกชิ้นแล้ว!</div>') +
        '<button class="btn accent" id="btn-to-summary">กลับไปหน้าสรุป</button>';
    } else if (g.finished) {
      acts.innerHTML = '<button class="btn ok big" id="btn-to-summary">ดูผลสรุป</button>';
    } else {
      acts.innerHTML = '';
    }
    var b = $('#btn-to-summary'); if (b) b.addEventListener('click', gotoSummary);
  }

  function updateHud(bump) {
    var g = state.game; if (!g) return;
    var r = engine.result(g);
    var sc = $('#hud-score b'), ps = $('#hud-wrong b');
    if (!sc) return;
    // นับคะแนนทันทีที่ตอบถูกแต่ละช่อง ไม่ต้องรอจบการ์ด
    sc.textContent = fmt(r.questions.reduce(function (s, q) { return s + q.fields.reduce(function (a, f) { return a + f.score; }, 0); }, 0));
    ps.textContent = r.totalWrong;
    var done = g.questions.filter(function (q) { return q.done; }).length;
    $('#prog').style.width = (done / g.questions.length * 100) + '%';
    if (bump) { ['#hud-score'].forEach(function (s) { var el = $(s); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }); }
    tick();
  }

  function runningTime() {
    var g = state.game, total = 0, now = Date.now();
    g.questions.forEach(function (q) {
      if (q.done) total += q.timeMs;
      else if (q.openedAt) total += now - q.openedAt;
    });
    return total;
  }
  function tick() {
    var g = state.game; if (!g || !LV[g.level].timed) return;
    var ht = $('#hud-time b'); if (ht) ht.textContent = fmtTime(runningTime());
    var m = state.modal, qt = $('#q-timer');
    if (m && qt && !m.practice) {
      var q = g.questions[m.qi];
      qt.textContent = '⏱ ' + fmtTime(q.done ? q.timeMs : Date.now() - q.openedAt);
    }
  }
  function startTicker() { stopTicker(); state.ticker = setInterval(tick, 250); }
  function stopTicker() { if (state.ticker) clearInterval(state.ticker); state.ticker = null; }

  function onTile(qi) {
    var g = state.game, q = g.questions[qi];
    Sound.play('tap');
    if (state.mode === 'practice') {
      if (tileState(q) === 'fail') openQuestion(qi, true);
      return;
    }
    if (q.done) openReview(qi);
    else openQuestion(qi, false);
  }

  /* ================= QUESTION MODAL ================= */
  function openQuestion(qi, practice) {
    var g = state.game, lv = LV[g.level];
    var run = null;
    if (practice) run = engine.currentPracticeRun(g, qi) || engine.startPractice(g, qi, Date.now());
    else engine.openQuestion(g, qi, Date.now());
    state.modal = { qi: qi, practice: !!practice, run: run, closable: practice || !lv.timed, phase: 'ask' };
    state.modal.field = firstOpenKey();
    renderQuestion();
    openModal();
    renderTiles();
    focusFirstOpen();
  }

  function openReview(qi) {
    state.modal = { qi: qi, practice: false, run: null, closable: true, phase: 'review' };
    renderDone(true);
    openModal();
  }

  function openModal() {
    $('#modal').hidden = false;
    if (state.v3) state.v3.pause(true);
    document.body.style.overflow = 'hidden';
  }
  function closeModal(force) {
    var m = state.modal;
    if (!force && m && !m.closable && m.phase === 'ask') return;
    $('#modal').hidden = true;
    if (state.v3) state.v3.pause(false);
    $('#popup').hidden = true;
    document.body.style.overflow = '';
    state.modal = null;
    if (state.game && $('#tiles')) renderTiles();
  }

  function firstOpenKey() {
    var fields = currentFields();
    return LV[state.game.level].fields.map(function (f) { return f.key; }).filter(function (k) { return fields[k].status === 'open'; })[0] || null;
  }
  // ปุ่มปิด / Esc: ถ้าตอบครบแล้วต้องไปหน้าผลก่อน ถ้าอยู่หน้าผลแล้วให้เติมชิ้นส่วนลงเซลล์เหมือนกดปุ่มหลัก
  function dismiss() {
    var m = state.modal; if (!m) return;
    if (m.phase === 'done') claim(m.passed);
    else if (m.phase === 'ask' && !firstOpenKey()) finishQuestion();
    else closeModal();
  }
  function currentFields() {
    var m = state.modal, g = state.game;
    return m.practice ? m.run.fields : g.questions[m.qi].fields;
  }

  function deckFor(key) {
    var m = state.modal, q = state.game.questions[m.qi];
    return (q.cards && q.cards[key]) || engine.makeCards(state.game.cellType, q.organelleId)[key];
  }
  // แสดงทีละช่อง: ชื่อก่อน แล้วจึงหน้าที่ (ตัวหนังสือจึงใหญ่พอให้เห็นจากหลังห้อง)
  function fieldHtml(f, o, isLast) {
    var key = f.key, last = f.entries.length ? f.entries[f.entries.length - 1].value : '';
    var wrongTexts = f.entries.filter(function (e) { return !e.correct; }).map(function (e) { return e.value; });
    var slot, bank = '', msg = '', next = '';
    if (f.status === 'open') {
      slot = '<button type="button" class="drop-slot" data-key="' + key + '" aria-label="ช่อง' + FL[key] + ' (วางการ์ดที่นี่)">วางการ์ดคำตอบที่นี่</button>';
      bank = '<div class="card-bank ' + key + '" data-key="' + key + '">' + deckFor(key).map(function (c) {
        var used = wrongTexts.indexOf(c.text) !== -1;
        return '<button type="button" class="ans-card' + (used ? ' used' : '') + '" data-key="' + key + '" data-card="' + c.card + '"' + (used ? ' disabled aria-disabled="true"' : '') + '>' + esc(c.text) + '</button>';
      }).join('') + '</div>';
      if (f.wrongs) msg = '<b class="bad">ยังไม่ใช่ ลองได้อีก ' + (E.MAX_TRIES - f.wrongs) + ' ครั้ง</b> <span class="hint">คำใบ้: ' + esc(engine.hintText(o, key)) + '</span>';
    } else {
      var ok = f.status === 'correct';
      slot = '<div class="drop-slot filled ' + (ok ? 'ok' : 'failed') + '" data-key="' + key + '">' + (ok ? '' : 'เฉลย: ') + esc(ok && !/^🎮/.test(last) ? last : engine.answerText(o, key)) + '</div>';
      msg = ok ? '<b class="good">' + (f.wrongs ? 'ถูกในครั้งที่ ' + (f.wrongs + 1) : 'ถูกตั้งแต่ครั้งแรก!') + (state.modal.practice ? '' : ' ได้ ' + fmt(f.score) + ' คะแนน') + '</b>'
        : '<b class="bad">ไม่เป็นไร นี่คือคำตอบที่ถูก จำไว้นะ</b>';
      next = '<button type="button" class="btn big ok" id="q-next">' + (isLast ? 'ดูผลการ์ดนี้' : 'ต่อไป') + '</button>';
    }
    return '<div class="field ' + f.status + '" data-key="' + key + '">' + slot + bank + '<div class="field-msg">' + msg + '</div>' + next + '</div>';
  }

  /* ---------- ลากการ์ดคำตอบ (หรือแตะการ์ด แล้วแตะช่อง) ---------- */
  var drag = null, picked = null;
  function bindCards() {
    picked = null;
    $$('#q-form .ans-card:not([disabled])').forEach(function (c) {
      c.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        drag = { el: c, x: e.clientX, y: e.clientY, ghost: null, id: e.pointerId };
      });
      c.addEventListener('click', function () {
        if (c._dragged) { c._dragged = false; return; }
        selectCard(picked === c ? null : c);
      });
    });
    $$('#q-form .drop-slot:not(.filled)').forEach(function (sl) {
      sl.addEventListener('click', function () { if (picked && picked.dataset.key === sl.dataset.key) placeCard(picked); else if (!picked) toast('แตะหรือลากการ์ดมาวางในช่องนี้'); });
    });
  }
  function selectCard(c) {
    picked = c;
    $$('#q-form .ans-card').forEach(function (x) { x.classList.toggle('picked', x === c); });
    $$('#q-form .drop-slot').forEach(function (sl) { sl.classList.toggle('ready', !!c && sl.dataset.key === c.dataset.key); });
    if (c) Sound.play('tap');
  }
  function slotUnder(x, y, key) {
    var el = document.elementFromPoint(x, y), sl = el && el.closest('.drop-slot');
    return sl && !sl.classList.contains('filled') && sl.dataset.key === key ? sl : null;
  }
  document.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.ghost) {
      if (Math.hypot(dx, dy) < 8) return;
      var g = drag.el.cloneNode(true); g.classList.add('ghost'); g.classList.remove('picked');
      var r = drag.el.getBoundingClientRect();
      g.style.width = r.width + 'px'; drag.ox = drag.x - r.left; drag.oy = drag.y - r.top;
      document.body.appendChild(g); drag.ghost = g; drag.el.classList.add('dragging');
      selectCard(null);
      $$('#q-form .drop-slot').forEach(function (sl) { sl.classList.toggle('ready', sl.dataset.key === drag.el.dataset.key && !sl.classList.contains('filled')); });
    }
    e.preventDefault();
    drag.ghost.style.left = (e.clientX - drag.ox) + 'px'; drag.ghost.style.top = (e.clientY - drag.oy) + 'px';
    $$('#q-form .drop-slot').forEach(function (sl) { sl.classList.remove('over'); });
    var sl = slotUnder(e.clientX, e.clientY, drag.el.dataset.key); if (sl) sl.classList.add('over');
  }, { passive: false });
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    var d = drag; drag = null;
    if (!d.ghost) return;
    d.el._dragged = true;
    d.ghost.remove(); d.el.classList.remove('dragging');
    $$('#q-form .drop-slot').forEach(function (sl) { sl.classList.remove('over', 'ready'); });
    var sl = e && e.type === 'pointerup' && slotUnder(e.clientX, e.clientY, d.el.dataset.key);
    if (sl) placeCard(d.el);
    setTimeout(function () { d.el._dragged = false; }, 0);
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);

  function placeCard(c) {
    var m = state.modal, g = state.game; if (!m || m.phase !== 'ask') return;
    var key = c.dataset.key, cid = c.dataset.card;
    var item = deckFor(key).filter(function (x) { return x.card === cid; })[0]; if (!item) return;
    var a = {}; a[key] = { card: item.card, text: item.text };
    m.revealed = true;
    var res = m.practice ? engine.submitPractice(g, m.qi, a, Date.now()) : engine.submit(g, m.qi, a, Date.now());
    afterSubmit(res);
  }

  function modalHead(title) {
    var m = state.modal, g = state.game, q = g.questions[m.qi], lv = LV[g.level];
    var timed = lv.timed && !m.practice;
    return '<div class="m-head"><span class="chip">การ์ดที่ ' + q.label + '</span>' +
      '<h2 id="q-title">' + title + '</h2>' +
      (m.practice ? '<span class="chip practice">ไม่คิดคะแนน</span>' : '') +
      (timed ? '<span class="timer" id="q-timer">⏱ ' + fmtTime(q.done ? q.timeMs : Date.now() - (q.openedAt || Date.now())) + '</span>' : '') +
      ((m.closable || m.phase !== 'ask') ? '<button class="btn ghost sm icon-btn" id="q-close" aria-label="ปิด">✕</button>' : '') +
      '</div>';
  }

  function renderQuestion() {
    var m = state.modal, g = state.game, q = g.questions[m.qi], o = org(q.organelleId), lv = LV[g.level];
    var fields = currentFields(), keys = lv.fields.map(function (f) { return f.key; }), at = Math.max(0, keys.indexOf(m.field)), key = keys[at];
    if (key === 'func') m.revealed = true;   // รู้ชื่อแล้ว ไม่ต้องขูดซ้ำเมื่อกลับมาทำต่อ
    var steps = keys.map(function (k, i) { return '<span class="q-step' + (i === at ? ' on' : '') + '">' + (i + 1) + ' ' + (k === 'func' ? 'หน้าที่' : 'ชื่อ') + '</span>'; }).join('');
    $('#modal-card').innerHTML = modalHead(key === 'func' ? esc(o.nameTh) + ' ทำหน้าที่อะไร' : 'ส่วนนี้ชื่ออะไร') +
      '<div class="m-body">' +
      '<div class="q-visual"><div class="q-steps">' + steps + '</div><div class="sil-box">' + Art.icon(o.id, 'color') + '</div>' +
      '<button type="button" class="btn ghost" id="q-reveal" hidden>เผยภาพเลย</button>' +
      (key === 'func' && fields[key].status === 'open' && window.MiniGame && MiniGame.has(o.id) ? '<button type="button" class="btn ghost" id="mg-start">🎮 เล่นภารกิจแทน</button>' : '') + '</div>' +
      '<form class="q-form" id="q-form" autocomplete="off" novalidate>' + fieldHtml(fields[key], o, at === keys.length - 1) + '</form></div>';
    bindModalCommon();
    $('#q-form').addEventListener('submit', function (e) { e.preventDefault(); });
    bindCards();
    var mg = $('#mg-start'), nx = $('#q-next');
    if (mg) mg.addEventListener('click', startMission);
    if (nx) nx.addEventListener('click', function () {
      m.field = firstOpenKey();
      if (m.field) { renderQuestion(); focusFirstOpen(); } else finishQuestion();
    });
    showPart3D($('.sil-box'), o.id);
    initScratch();
  }
  // โมเดล 3 มิติของชิ้นนี้ในกรอบ ลากหมุนได้ (ระหว่างโหลดหรือเครื่องไม่มี WebGL จะเห็นภาพนิ่งแทน)
  function showPart3D(box, id) {
    if (!box || !state.view3d || !window.Viewer3D || !Viewer3D.supported()) return;
    Viewer3D.part(box, state.game.cellType, id).catch(function (e) { if (window.console) console.error(e); });
  }

  /* ---------- มินิเกมภารกิจ (แทนการพิมพ์ช่องหน้าที่) ---------- */
  function startMission() {
    var m = state.modal, g = state.game, q = g.questions[m.qi], o = org(q.organelleId);
    var f = currentFields().func;
    var run = m.practice;
    m.revealed = true;
    Sound.play('open');
    MiniGame.run($('#modal-card'), o, {
      lives: E.MAX_TRIES - f.wrongs,
      head: modalHead('ภารกิจ: ' + o.nameTh),
      onDone: function (r) {
        bindModalCommon();
        var res = engine.submitGame(g, m.qi, 'func', r.mistakes, r.success, Date.now(), run);
        if (!res) { renderQuestion(); focusFirstOpen(); return; }
        afterSubmit(res);
      }
    });
    bindModalCommon();
  }

  // หน้าการ์ดขูด: เลนส์กล้องจุลทรรศน์กับเซลล์รอบ ๆ โทนฟ้าสว่าง
  function drawCover(x, S) {
    var g = x.createLinearGradient(0, 0, S * .4, S);
    g.addColorStop(0, '#d9f2ff'); g.addColorStop(.55, '#a8deff'); g.addColorStop(1, '#7cc8fa');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    function blob(cx, cy, r, rot, fill, line, core) {   // เซลล์ทรงมนขอบหยัก
      x.save(); x.translate(cx, cy); x.rotate(rot); x.beginPath();
      for (var i = 0; i <= 60; i++) { var a = i / 60 * Math.PI * 2, k = r * (1 + .07 * Math.sin(3 * a) + .05 * Math.cos(2 * a)); x.lineTo(Math.cos(a) * k * 1.1, Math.sin(a) * k * .92); }
      x.closePath(); x.fillStyle = fill; x.fill(); x.lineWidth = 4; x.strokeStyle = line; x.stroke();
      x.beginPath(); x.arc(r * .16, r * .08, r * .34, 0, 7); x.fillStyle = core; x.fill();
      x.beginPath(); x.arc(r * .24, r * .02, r * .12, 0, 7); x.fillStyle = 'rgba(255,255,255,.75)'; x.fill();
      [[-.55, -.3], [-.4, .45], [.6, -.45]].forEach(function (p) { x.beginPath(); x.arc(p[0] * r, p[1] * r, r * .09, 0, 7); x.fillStyle = core; x.fill(); });
      x.restore();
    }
    blob(30, 40, 46, .3, '#c9f3dc', '#fff', '#7fd9ab');
    blob(276, 66, 40, 2.1, '#ffdfe6', '#fff', '#ff9fb2');
    blob(24, 232, 34, 1.2, '#fff0bf', '#fff', '#ffce54');
    blob(284, 244, 44, -.5, '#cfe6ff', '#fff', '#7db4f5');
    // เลนส์
    x.save(); x.shadowColor = 'rgba(20,90,150,.28)'; x.shadowBlur = 36; x.shadowOffsetY = 14;
    x.beginPath(); x.arc(150, 126, 90, 0, 7); x.fillStyle = '#fff'; x.fill(); x.restore();
    g = x.createRadialGradient(130, 98, 10, 150, 126, 78);
    g.addColorStop(0, '#f4fbff'); g.addColorStop(1, '#cdeaff');
    x.beginPath(); x.arc(150, 126, 77, 0, 7); x.fillStyle = g; x.fill();
    x.beginPath(); x.arc(150, 126, 66, Math.PI * 1.08, Math.PI * 1.42); x.lineWidth = 8; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.stroke();
    g = x.createLinearGradient(0, 70, 0, 180); g.addColorStop(0, '#2f9bf0'); g.addColorStop(1, '#1268b8');
    x.fillStyle = g; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '600 124px Mitr, sans-serif'; x.fillText('?', 150, 170);
    function star(cx, cy, r, col) { x.beginPath(); for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 - Math.PI / 2, b = a + Math.PI / 2; if (!i) x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + Math.cos(b) * r, cy + Math.sin(b) * r); } x.fillStyle = col; x.fill(); }
    star(236, 32, 15, '#ffc93c'); star(58, 112, 11, '#fff'); star(250, 160, 12, '#fff'); star(66, 186, 13, '#ffc93c');
  }

  /* ---------- ขูดเผยภาพ (เฉพาะตอนไม่จับเวลา: Easy / Medium / ทำนอกรอบ) ---------- */
  function initScratch() {
    var m = state.modal, g = state.game;
    if (!m || m.revealed) return;
    if (LV[g.level].timed && !m.practice) return;          // Hard รอบจริงเวลาเดิน ไม่ขูด
    var box = $('.sil-box'); if (!box || $('.scratch', box)) return;
    var S = 300, Q = 2, c = document.createElement('canvas');   // Q = ความละเอียดเผื่อจอโปรเจกเตอร์
    c.width = c.height = S * Q; c.className = 'scratch'; box.appendChild(c);
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.scale(Q, Q); drawCover(ctx, S);
    var tip = document.createElement('div'); tip.className = 'scratch-tip';
    tip.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 26V9.5a4 4 0 0 1 8 0V21l11.2 2.6c2.8.7 4.6 3.3 4.2 6.2l-1.2 8.4C38.7 42 35.6 45 31.8 45H25c-2.4 0-4.6-1-6.2-2.8L8.6 31.1a3.7 3.7 0 0 1 5.300-5.200z" fill="#ffd9b8" stroke="#0f3557" stroke-width="3" stroke-linejoin="round"/></svg><span>ขูดเพื่อดูภาพ</span>';
    box.appendChild(tip);
    var rb = $('#q-reveal');
    function reveal() {
      if (m.revealed) return; m.revealed = true;
      c.classList.add('gone'); tip.classList.add('gone'); if (rb) rb.hidden = true;
      setTimeout(function () { c.remove(); tip.remove(); }, 600);
      Sound.play('ok');
    }
    if (rb) { rb.hidden = false; rb.addEventListener('click', reveal); }
    var down = false, last = null, n = 0;
    function pt(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * S, (e.clientY - r.top) / r.height * S]; }
    c.addEventListener('pointerdown', function (e) { down = true; tip.classList.add('gone'); last = pt(e); try { c.setPointerCapture(e.pointerId); } catch (x) { /* */ } e.preventDefault(); scratch(e); });
    c.addEventListener('pointermove', function (e) { if (down) scratch(e); });
    c.addEventListener('pointerup', function () { down = false; last = null; check(); });
    c.addEventListener('pointercancel', function () { down = false; last = null; });
    function scratch(e) {
      var p = pt(e);
      ctx.globalCompositeOperation = 'destination-out'; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 44;
      ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0] + .01, p[1]); ctx.stroke(); last = p;
      if (++n % 8 === 0) check();
    }
    function check() {
      var d = ctx.getImageData(0, 0, S * Q, S * Q).data, clear = 0, tot = 0;
      for (var k = 3; k < d.length; k += 260) { tot++; if (d[k] < 40) clear++; }
      if (clear / tot > 0.42) reveal();
    }
  }

  function bindModalCommon() {
    var c = $('#q-close');
    if (c) c.addEventListener('click', dismiss);
  }

  function focusFirstOpen(keys) {
    setTimeout(function () {
      var sel = (keys || []).map(function (k) { return '#q-form .ans-card[data-key="' + k + '"]:not([disabled])'; }).join(',');
      var el = (sel && $(sel)) || $('#q-form .ans-card:not([disabled])');
      if (el) el.focus({ preventScroll: true });
    }, 60);
  }

  function afterSubmit(res) {
    var m = state.modal, key = m.field, r = res.results[key], ok = r && r.result === 'correct';
    updateHud(!m.practice && ok);
    if (ok && res.done) { finishQuestion(); return; }
    renderQuestion();
    Sound.play(ok ? 'ok' : r && r.result === 'failed' ? 'fail' : 'bad');
    if (!ok) { var f = $('#q-form .drop-slot'); if (f) f.classList.add('shake'); }
    if ($('#q-next')) $('#q-next').focus({ preventScroll: true }); else focusFirstOpen();
  }

  function finishQuestion() {
    var m = state.modal, g = state.game;
    m.phase = 'done';
    renderDone(false);
    renderTiles();
  }

  function confettiHtml() {
    var colors = ['#34d399', '#22d3ee', '#ffc542', '#ff5d73', '#a78bfa', '#ffffff'], s = '<div class="confetti">';
    for (var i = 0; i < 26; i++) {
      s += '<i style="left:' + (Math.random() * 100) + '%;background:' + colors[i % colors.length] + ';--x:' + Math.round(Math.random() * 120 - 60) + 'px;animation-delay:' + (Math.random() * 0.4).toFixed(2) + 's"></i>';
    }
    return s + '</div>';
  }

  function renderDone(review) {
    var m = state.modal, g = state.game, q = g.questions[m.qi], o = org(q.organelleId), lv = LV[g.level];
    var fields = m.practice ? m.run.fields : q.fields;
    var passed = m.practice ? m.run.passed : q.passed;
    var score = m.practice ? m.run.score : q.score;
    var everRevealed = passed || (q.practice && q.practice.passed);
    m.passed = passed;
    var r = score / g.maxPerQuestion, title, btns;
    if (m.practice) title = passed ? 'ผ่านแล้ว! ได้ชิ้นส่วน' : 'ยังไม่ผ่าน ลองอีกครั้งนะ';
    else title = r === 1 ? 'เยี่ยมมาก! ได้ 2 คะแนน' : passed ? 'ผ่านแล้ว! ได้ 1 คะแนน' : 'ยังไม่ผ่าน ได้ 0 คะแนน';
    if (review) btns = '<button class="btn big ok" id="q-claim">ปิด</button>';
    else if (passed) btns = '<button class="btn big ok" id="q-claim">นำชิ้นส่วนไปใส่ในเซลล์</button>';
    else btns = m.practice ? '<button class="btn big ok" id="q-retry">ลองอีกครั้ง</button><button class="btn big ghost" id="q-claim">ปิด</button>'
      : '<button class="btn big ok" id="q-claim">กลับไปที่เซลล์</button>';
    var rows = lv.fields.map(function (fd) {
      var f = fields[fd.key], ok = f.status === 'correct';
      return '<li class="' + (ok ? 'ok' : 'no') + '"><b>' + (ok ? '✓' : '✕') + '</b> ' + (fd.key === 'func' ? 'หน้าที่' : 'ชื่อ') + ': ' + esc(engine.answerText(o, fd.key)) + (f.wrongs ? ' <small>ผิด ' + f.wrongs + ' ครั้ง</small>' : '') + '</li>';
    }).join('');
    var showColor = review ? everRevealed : passed;
    $('#modal-card').innerHTML = modalHead(esc(o.nameTh)) +
      '<div class="m-body"><div class="q-visual q-result ' + (passed && !review ? 'win' : 'lose') + '">' +
      '<div class="big-icon">' + Art.icon(o.id, showColor ? 'color' : 'sil') + (passed && !review ? confettiHtml() : '') + '</div></div>' +
      '<div class="q-sum"><div class="got">' + flask(r) + '<div><h3>' + title + '</h3><span>' + (m.practice ? 'ไม่คิดคะแนน' : fmt(score) + '/' + g.maxPerQuestion) + '</span></div></div>' +
      '<ul class="slots">' + rows + '</ul>' +
      '<p class="func">' + esc(o.function) + '</p>' +
      '<div class="q-actions">' + btns + '</div></div></div>';
    if (showColor) showPart3D($('.big-icon'), o.id);
    bindModalCommon();
    $('#q-claim').addEventListener('click', dismiss);
    var rt = $('#q-retry');
    if (rt) rt.addEventListener('click', function () { var qi = m.qi; openQuestion(qi, true); });
    if (passed && !review) Sound.play('win');
    setTimeout(function () { var b = $('#q-claim'); if (b) b.focus(); }, 50);
  }

  function claim(reveal) {
    var m = state.modal, g = state.game; if (!m || !g) return;   // กดซ้ำเร็ว ๆ
    var id = g.questions[m.qi].organelleId;
    closeModal(true);
    updateHud();
    if (reveal) revealPart(id);
    var allDone = g.finished && state.mode === 'play' && !g._announced;
    if (allDone) {
      g._announced = true;
      setTimeout(announceFinish, reveal ? 1700 : 300);
    }
  }

  function revealPart(id) {
    var svg = $('#stage svg'); if (!svg) return;
    var p = $('.part[data-id="' + id + '"]', svg);
    if (state.v3) {
      var st3 = $('#stage'), r3 = st3.getBoundingClientRect();
      if (r3.top < 0 || r3.bottom > window.innerHeight) st3.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(function () {
        if (!state.v3) return;
        state.v3.reveal(id, org(id).color);
        var A3 = state.v3.anchors()[id]; if (A3) spawnFx(svg, A3, org(id).color);
        renderTags(svg); Sound.play('ok');
      }, 380);
      return;
    }
    var stage = $('#stage'), rect = stage.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () {
      p.classList.remove('hidden');
      p.classList.add('revealing');
      spawnFx(svg, Art.cell(state.game.cellType).anchors[id], org(id).color);
      renderTags(svg, id);
      Sound.play('ok');
      setTimeout(function () { p.classList.remove('revealing'); }, 1300);
    }, 380);
  }

  function spawnFx(svg, at, color) {
    var fx = $('.fx', svg), x = at[0], y = at[1], s = '';
    s += '<circle class="ring" cx="' + x + '" cy="' + y + '" r="26" style="stroke:' + color + '"/>';
    var cols = [color, '#ffffff', '#ffd43b', color];
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2 + Math.random() * 0.3, d = 60 + Math.random() * 70;
      s += '<circle class="spark" cx="' + x + '" cy="' + y + '" r="' + (4 + Math.random() * 4).toFixed(1) + '" fill="' + cols[i % 4] + '" stroke="#1a2352" stroke-width="1" style="--dx:' + Math.round(Math.cos(a) * d) + 'px;--dy:' + Math.round(Math.sin(a) * d) + 'px"/>';
    }
    var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.innerHTML = s;
    fx.appendChild(g);
    setTimeout(function () { g.remove(); }, 1300);
  }

  function announceFinish() {
    var r = engine.result(state.game);
    popup({
      title: 'ทำครบทุกป้ายแล้ว!',
      body: '<p>ได้ <b>' + fmt(r.score.earned) + '/' + r.score.max + '</b> คะแนน ผิดรวม ' + r.totalWrong + ' ครั้ง</p>',
      buttons: [{ label: 'ดูภาพเซลล์', cls: 'ghost' }, { label: 'ดูผลสรุป', cls: 'ok', onClick: gotoSummary }]
    });
  }

  /* ================= SUMMARY ================= */
  function gotoSummary() {
    closeModal(true);
    renderSummary();
    show('summary');
  }

  // หน้าสรุป: เซลล์ 3 มิติ (สีจริงทุกชิ้น) พร้อมหมุดหมายเลขตามคำอธิบาย
  var sumToken = 0, pinRaf = 0;
  function mountSummary3D(type, order) {
    var st = $('#sum-stage'), tok = ++sumToken;
    st.classList.add('loading3d');
    function pins() {
      pinRaf = 0;
      var v = state.sumV3, ov = $('#sum-stage svg'); if (!v || !ov) return;
      var A = v.anchors(), out = '';
      order.forEach(function (id, i) {
        var a = A[id]; if (!a) return;
        out += pinHtml(a, i);
      });
      $('.tags', ov).innerHTML = out;
    }
    Viewer3D.mount(st, type, {
      onPick: function (id) { var o = org(id); if (o) toast('<b>' + esc(o.nameTh) + '</b><br>' + esc(o.function), 5200); },
      onView: function () { if (!pinRaf) pinRaf = requestAnimationFrame(pins); }
    }).then(function (v) {
      if (tok !== sumToken || !st.isConnected || !$('#screen-summary').classList.contains('active')) { v.dispose(); return; }
      if (state.sumV3) state.sumV3.dispose();
      state.sumV3 = v; v.setHidden([]);
      st.classList.add('is3d'); showStage(st);
      var old = $('svg.cell-svg', st); if (old) old.remove();
      st.insertAdjacentHTML('beforeend', overlayHtml().replace(' no-tags', ''));
      pins();
    }).catch(function () { st.classList.remove('loading3d'); });
  }

  function heroHtml(stars, title, score, wrong, actions) {
    var h = '';
    for (var i = 0; i < 3; i++) h += '<span class="' + (i < stars ? '' : 'off') + '">' + cuteStar(i < stars) + '</span>';
    return '<section class="panel sum-hero"><h2>' + title + '</h2><div class="end">' +
      '<div class="stars" role="img" aria-label="ได้ ' + stars + ' ดาว">' + h + '</div>' +
      '<div class="num">คะแนน<b>' + fmt(score.earned) + '/' + score.max + '</b></div>' +
      '<div class="num">ผิดรวม<b>' + wrong + ' ครั้ง</b></div></div>' +
      '<h3>ยิ่งผิดน้อย ยิ่งได้ดาวมาก</h3>' + starRuleHtml(stars) +
      '<div class="sum-actions">' + (wrong ? '<button class="btn ghost btn-wrong">ดูข้อที่ผิด ' + wrong + ' ครั้ง</button>' : '') + actions +
      '<button class="btn ok big" id="btn-again">เล่นอีกครั้ง</button></div></section>';
  }
  var SUM_FOOT = '<div class="sum-actions"><button class="btn ghost" id="btn-home">กลับหน้าแรก</button><button class="btn ghost" id="btn-json">ดาวน์โหลดผล (JSON)</button></div>';

  function renderSummary() {
    var g = state.game, r = engine.result(g), L = Art.cell(g.cellType, { noSil: true });
    var stars = r.stars, title = stars === 3 ? 'ยอดเยี่ยม! นักชีววิทยาตัวจริง' : stars === 2 ? 'เก่งมาก!' : 'เล่นจบแล้ว ลองให้ผิดน้อยลงอีกนิดนะ';
    var pr = function (q) { return q.practice && q.practice.passed; };
    var remaining = r.questions.filter(function (q) { return !q.passed && !pr(q); }).length;
    state.mode = 'play';
    var list = r.questions.map(function (q) {
      return '<div>' + flask(q.score / q.max) + '<span><b>' + esc(q.nameTh) + '</b>' + fmt(q.score) + '/' + q.max + ' ' + (q.passed ? 'ผ่าน' : pr(q) ? 'ผ่านตอนลองใหม่' : 'ยังไม่ผ่าน') + '</span></div>';
    }).join('');
    var order = Object.keys(L.anchors);
    var legend = order.map(function (id, i) {
      var o = org(id);
      return '<div class="legend-item"><span class="pinno">' + (i + 1) + '</span>' + Art.icon(id, 'color') + '<div><h4>' + esc(o.nameTh) + '</h4><p>' + esc(o.function) + '</p></div></div>';
    }).join('');

    $('#screen-summary').innerHTML =
      '<div class="summary">' + heroHtml(stars, title, r.score, r.totalWrong, remaining ? '<button class="btn warn" id="btn-practice">ลองใหม่ชิ้นที่ยังไม่ผ่าน (' + remaining + ')</button>' : '') +
      '<section class="panel sum-section"><h3>ผลของแต่ละการ์ด</h3><div class="res-list">' + list + '</div></section>' +
      '<section class="panel sum-section"><h3>' + CL[g.cellType] + 'ที่สมบูรณ์</h3>' +
      '<div class="full-cell"><div class="stage" id="sum-stage">' + L.svg + '</div><div class="legend">' + legend + '</div></div></section>' + SUM_FOOT + '</div>';

    // หมุดหมายเลขบนภาพเซลล์สมบูรณ์
    var svg = $('#sum-stage svg');
    $('.tags', svg).innerHTML = order.map(function (id, i) { return pinHtml(L.anchors[id], i); }).join('');
    svg.addEventListener('click', function (e) {
      var p = e.target.closest('.part'); if (!p) return;
      var o = org(p.dataset.id);
      toast('<b>' + esc(o.nameTh) + '</b><br>' + esc(o.function), 5200);
    });
    if (state.view3d && window.Viewer3D && Viewer3D.supported()) mountSummary3D(g.cellType, order);

    var bp = $('#btn-practice');
    if (bp) bp.addEventListener('click', function () { state.mode = 'practice'; show('game'); renderGame(); });
    $('#btn-again').addEventListener('click', function () { startGame(g.cellType, g.level); });
    $('#btn-home').addEventListener('click', function () { stopTicker(); renderHome(); show('home'); });
    $('#btn-json').addEventListener('click', downloadJson);
    Sound.play(stars >= 2 ? 'win' : 'ok');
    stopTicker();
  }
  function pinHtml(a, i) {
    return '<g class="pin' + (a[2] ? ' back' : '') + '"><circle cx="' + a[0].toFixed(1) + '" cy="' + a[1].toFixed(1) + '" r="24"/><text x="' + a[0].toFixed(1) + '" y="' + (a[1] + 1).toFixed(1) + '">' + (i + 1) + '</text></g>';
  }

  function downloadJson() {
    var cmp = state.mode === 'compare' && state.cmp;
    var r = cmp ? CC.result(state.cmp) : engine.result(state.game);
    if (cmp) { r.cellType = 'compare'; r.level = 'all'; }
    var blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cell-mystery-' + r.cellType + '-' + r.level + '-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ================= COMPARE: เปรียบเทียบเซลล์พืชกับเซลล์สัตว์ ================= */
  var CC = window.CellCompare;
  function startCompare() {
    if (state.v3) { state.v3.dispose(); state.v3 = null; }
    stopTicker(); closeModal(true);
    state.cell = 'compare'; state.mode = 'compare'; state.game = null;
    state.cmp = CC.newCompare(); state.cmpFb = null;
    show('game'); renderCompare();
    Sound.play('open');
  }

  function cmpIcon(name) { return '<img class="cmp-ico" src="' + imgUrl(name) + '" alt="" draggable="false" onerror="this.remove()">'; }
  function firstOpen(rd) { for (var i = 0; i < rd.items.length; i++) if (rd.items[i].status === 'open') return i; return -1; }

  // ทีละข้อทุกด่าน ตัวหนังสือจึงใหญ่พอให้เห็นจากหลังห้อง
  function renderCompare() {
    var c = state.cmp, r = c.round, rd = c.rounds[r], sc = CC.score(c), T = rd.type, fb = state.cmpFb;
    var roundDone = firstOpen(rd) === -1, i = fb ? fb.i : firstOpen(rd), it = rd.items[i], d = CC.def(T, it.ref), open = it.status === 'open';
    var steps = CC.ROUNDS.map(function (x, n) { return '<span class="q-step' + (n === r ? ' on' : '') + '">' + (n + 1) + ' ' + x.title + '</span>'; }).join('');
    var used = it.entries.filter(function (e) { return !e.correct; }).map(function (e) { return e.value; });
    var msg = '', next = '';
    if (!open) {
      msg = '<div class="field-msg">' + (fb.ok ? '<b class="good">' + (it.wrongs ? 'ถูกในครั้งที่ ' + (it.wrongs + 1) : 'ถูกต้อง!') + ' ได้ 1 คะแนน</b>' : '<b class="bad">ไม่เป็นไร ดูเฉลยแล้วจำไว้นะ</b>') + '</div><p class="func">' + esc(fb.why) + '</p>';
      next = '<button class="btn ok big" id="cmp-next">' + (!roundDone ? 'ข้อต่อไป' : r < c.rounds.length - 1 ? 'ไปด่านที่ ' + (r + 2) : 'ดูผลสรุป') + '</button>';
      msg = '<div class="cmp-after"><div>' + msg + '</div>' + next + '</div>';
    } else msg = '<div class="field-msg">' + (it.wrongs ? '<b class="bad">ยังไม่ใช่ ลองได้อีก ' + (CC.TRIES[T] - it.wrongs) + ' ครั้ง</b>' : '') + '</div>';
    var answer = open ? '' : '<div class="drop-slot filled ' + (fb.ok ? 'ok' : 'failed') + '">' + (fb.ok ? '' : 'เฉลย: ') + esc(fb.answer) + '</div>';
    var bin = function (v, label, inner) {
      var x = used.indexOf(label) !== -1;
      return '<button type="button" class="cmp-bin bin-' + v + (x ? ' x' : '') + '" data-bin="' + v + '"' + (x ? ' disabled' : '') + '>' + inner + '<b>' + label + '</b></button>';
    };
    var ask = function (t) { return '<div class="ask-line"><h2>' + t + '</h2>' + (open ? msg : '') + '</div>'; };
    var body;
    if (T === 'sort') {
      body = '<div class="cmp-play"><' + (open ? 'button type="button" class="cmp-card item" data-i="' + i + '"' : 'div class="cmp-card item placed"') + '>' + cmpIcon(d.icon) + '<span>' + esc(d.name) + '</span></' + (open ? 'button' : 'div') + '>' +
        '<div>' + ask('พบในเซลล์แบบไหน') + (open ? '<div class="cmp-bins">' + ['plant', 'both', 'animal'].map(function (b) {
          return bin(b, CC.BINS[b].label, '<span class="bin-imgs">' + (b === 'both' ? cellImg('plant') + cellImg('animal') : cellImg(b)) + '</span>');
        }).join('') + '</div>' : answer + msg) + '</div></div>';
    } else if (T === 'tf') {
      body = ask('จริงหรือไม่จริง') + '<' + (open ? 'button type="button" class="cmp-card big" data-i="' + i + '"' : 'div class="cmp-card big placed"') + '>' + esc(d.text) + '</' + (open ? 'button' : 'div') + '>' +
        (open ? '<div class="cmp-tf">' + bin('true', 'จริง', '<i class="mk ok">✓</i>') + bin('false', 'ไม่จริง', '<i class="mk no">✕</i>') + '</div>' : answer + msg);
    } else {
      body = ask(esc(d.q)) + (open ? '<button type="button" class="drop-slot cmp-bin" data-bin="slot">วางการ์ดคำตอบที่นี่</button><div class="card-bank">' + it.order.map(function (v) {
        return '<button type="button" class="cmp-card" data-i="' + i + '" data-v="' + v + '"' + (used.indexOf(d.cards[v]) !== -1 ? ' disabled' : '') + '>' + esc(d.cards[v]) + '</button>';
      }).join('') + '</div>' : answer + msg);
    }
    $('#screen-game').innerHTML =
      '<div class="hud panel">' +
      '<button class="btn ghost sm icon-btn" id="cmp-exit" aria-label="ออกจากเกม" title="ออกจากเกม">✕</button>' +
      '<div class="grow"><b class="where">ด่าน ' + (r + 1) + ' ข้อ ' + (i + 1) + '/' + rd.items.length + '</b></div>' +
      '<span class="stat" title="คะแนน">คะแนน <b>' + fmt(sc.earned) + '</b>/' + sc.max + '</span>' +
      '<button class="stat btn-wrong" title="ดูข้อที่ผิด">ผิด <b>' + totalWrong() + '</b> ครั้ง</button>' +
      '<button class="btn ghost sm icon-btn btn-rules" title="เกณฑ์การให้คะแนน" aria-label="ดูเกณฑ์การให้คะแนน">📋</button>' +
      '<button class="btn ghost sm icon-btn" id="btn-sound" title="เปิด/ปิดเสียง">' + (state.muted ? '🔇' : '🔊') + '</button></div>' +
      '<section class="cmp round-' + T + '"><div class="q-steps">' + steps + '</div>' + body + '</section>';

    $('#cmp-exit').addEventListener('click', function () {
      if (c.finished) { renderCompareSummary(); show('summary'); return; }
      popup({ title: 'ออกจากโหมดเปรียบเทียบ?', body: '<p>ความคืบหน้าจะหายไป</p>',
        buttons: [{ label: 'เล่นต่อ', cls: 'ghost' }, { label: 'ออก', cls: 'bad', onClick: function () { renderHome(); show('home'); } }] });
    });
    $('#btn-sound').addEventListener('click', function () { state.muted = !state.muted; this.textContent = state.muted ? '🔇' : '🔊'; });
    var nx = $('#cmp-next');
    if (nx) {
      nx.addEventListener('click', function () {
        state.cmpFb = null;
        if (!roundDone) renderCompare();
        else if (r < c.rounds.length - 1) { c.round++; Sound.play('open'); renderCompare(); window.scrollTo(0, 0); }
        else { renderCompareSummary(); show('summary'); }
      });
      nx.focus({ preventScroll: true });
    }
    if (open) {
      // มีการ์ดใบเดียวให้ตอบ: แตะช่องได้เลย ไม่ต้องแตะการ์ดก่อน
      dragKit($('#screen-game .cmp'), '.cmp-card:not([disabled]):not(.placed)', '.cmp-bin:not(.x)', onCompareDrop, T !== 'pick');
    }
  }

  function onCompareDrop(card, bin) {
    var c = state.cmp, r = c.round, rd = c.rounds[r], i = +card.dataset.i, v;
    if (rd.type === 'sort') v = bin.dataset.bin;
    else if (rd.type === 'tf') v = bin.dataset.bin === 'true';
    else { if (bin.dataset.bin !== 'slot') return; v = +card.dataset.v; }
    var res = CC.answer(c, r, i, v, Date.now()); if (!res) return;
    Sound.play(res.result === 'correct' ? 'ok' : res.result === 'failed' ? 'fail' : 'bad');
    var shown = rd.items[i].entries[rd.items[i].entries.length - 1].value;
    state.cmpFb = res.result === 'wrong' ? null : { i: i, ok: res.result === 'correct', answer: res.answer || shown, why: res.why };
    renderCompare();
    if (res.result !== 'correct') { var t = $('#screen-game .cmp-bins, #screen-game .drop-slot'); if (t) t.classList.add('shake'); }
  }

  // ลากวางแบบใช้ซ้ำได้ (เมาส์/นิ้ว) + แตะการ์ดแล้วแตะช่อง
  function dragKit(root, cardSel, binSel, onDrop, single) {
    if (!root) return;
    var sel = null, d = null;
    function pick(c) {
      sel = c; $$(cardSel, root).forEach(function (x) { x.classList.toggle('picked', x === c); });
      $$(binSel, root).forEach(function (b) { b.classList.toggle('ready', !!c); });
    }
    function binAt(x, y) { var el = document.elementFromPoint(x, y), b = el && el.closest(binSel); return b && root.contains(b) ? b : null; }
    function move(e) {
      if (!d || e.pointerId !== d.id) return;
      if (!d.ghost) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
        var r = d.el.getBoundingClientRect(), g = d.el.cloneNode(true);
        g.classList.add('ghost'); g.classList.remove('picked'); g.style.width = r.width + 'px';
        d.ox = d.x - r.left; d.oy = d.y - r.top; document.body.appendChild(g); d.ghost = g; d.el.classList.add('dragging');
        pick(null); $$(binSel, root).forEach(function (b) { b.classList.add('ready'); });
      }
      e.preventDefault();
      d.ghost.style.left = (e.clientX - d.ox) + 'px'; d.ghost.style.top = (e.clientY - d.oy) + 'px';
      $$(binSel, root).forEach(function (b) { b.classList.remove('over'); });
      var b = binAt(e.clientX, e.clientY); if (b) b.classList.add('over');
    }
    function up(e) {
      if (!d || e.pointerId !== d.id) return;
      var x = d; d = null;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!x.ghost) return;
      x.el._dragged = true; setTimeout(function () { x.el._dragged = false; }, 0);
      x.ghost.remove(); x.el.classList.remove('dragging');
      $$(binSel, root).forEach(function (b) { b.classList.remove('over', 'ready'); });
      var b = e.type === 'pointerup' && binAt(e.clientX, e.clientY);
      if (b) onDrop(x.el, b);
    }
    $$(cardSel, root).forEach(function (c) {
      c.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        d = { el: c, x: e.clientX, y: e.clientY, id: e.pointerId };
        window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
      c.addEventListener('click', function () { if (c._dragged) return; pick(sel === c ? null : c); if (sel) Sound.play('tap'); });
    });
    $$(binSel, root).forEach(function (b) {
      b.addEventListener('click', function () { if (!sel && single) sel = $(cardSel, root); if (sel) { var c = sel; pick(null); onDrop(c, b); } else toast('แตะหรือลากการ์ดมาวางในช่องนี้'); });
    });
  }

  function renderCompareSummary() {
    var c = state.cmp, r = CC.result(c), stars = r.stars;
    var title = stars === 3 ? 'ยอดเยี่ยม! แยกเซลล์ได้แม่นมาก' : stars === 2 ? 'เก่งมาก!' : 'เล่นจบแล้ว ดูตารางแล้วลองใหม่นะ';
    var table = '<table class="cmp-table"><thead><tr><th>ลักษณะ</th><th>เซลล์พืช</th><th>เซลล์สัตว์</th></tr></thead><tbody>' +
      CC.TABLE.map(function (row) { return '<tr><td>' + esc(row[0]) + '</td><td>' + esc(row[1]) + '</td><td>' + esc(row[2]) + '</td></tr>'; }).join('') + '</tbody></table>';
    var detail = r.rounds.map(function (rd, ri) {
      return '<section class="panel sum-section"><h3>ด่าน ' + (ri + 1) + ' ' + rd.title + ' ได้ ' + fmt(rd.score) + '/' + rd.max + '</h3><div class="res-list">' +
        rd.items.map(function (x) { return '<div>' + flask(x.score) + '<span><b>' + esc(x.prompt) + '</b>' + esc(x.answer) + '</span></div>'; }).join('') + '</div></section>';
    }).join('');
    $('#screen-summary').innerHTML = '<div class="summary">' + heroHtml(stars, title, r.score, r.totalWrong, '') + detail +
      '<section class="panel sum-section"><h3>ตารางสรุปความแตกต่าง</h3>' + table + '</section>' + SUM_FOOT + '</div>';
    $('#btn-again').addEventListener('click', startCompare);
    $('#btn-home').addEventListener('click', function () { renderHome(); show('home'); });
    $('#btn-json').addEventListener('click', downloadJson);
    Sound.play(stars >= 2 ? 'win' : 'ok');
  }

  /* ================= global events ================= */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('#popup').hidden) { if (popupDone) popupDone(0); return; }
    if (!$('#modal').hidden && state.modal && (state.modal.closable || state.modal.phase !== 'ask')) dismiss();
  });
  $('#modal').addEventListener('click', function (e) {
    if (e.target === this && state.modal && (state.modal.closable || state.modal.phase !== 'ask') && state.modal.phase === 'ask') dismiss();
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var svg = $('#screen-game.active #stage svg');
      if (svg && state.game) renderTags(svg);
    }, 200);
  });

  // ใช้ทดสอบเกมจากคอนโซลของเบราว์เซอร์
  window.CellMystery = {
    start: startGame,
    startCompare: startCompare,
    getResult: function () { return state.mode === 'compare' && state.cmp ? CC.result(state.cmp) : state.game ? engine.result(state.game) : null; },
    engine: engine
  };

  /* ================= boot ================= */
  document.body.insertAdjacentHTML('afterbegin', Art.defs());
  var params = new URLSearchParams(location.search);
  if (CL[params.get('cell')] || params.get('cell') === 'compare') state.cell = params.get('cell');
  if (LV[params.get('level')]) state.level = params.get('level');
  if (params.get('mute') === '1') state.muted = true;
  renderHome();
  if (params.get('autostart') === '1') { if (state.cell === 'compare') startCompare(); else startGame(state.cell, state.level); }
  else {
    show('home');
    // โหลดโมเดลรอไว้ตั้งแต่หน้าแรก พอกดเริ่มเกมเซลล์จะขึ้นทันที
    if (window.Viewer3D && Viewer3D.supported()) setTimeout(function () {
      Viewer3D.preload('plant').then(function () { return Viewer3D.preload('animal'); }).catch(function () { /* จะลองใหม่ตอนเริ่มเกม */ });
    }, 600);
  }
})();
