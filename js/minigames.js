/*
 * Cell Card – มินิเกม "ภารกิจออร์แกเนลล์" (ใช้แทนการลากการ์ดช่องหน้าที่)
 * ผู้เล่นลาก (หรือแตะแล้วแตะที่ออร์แกเนลล์) เฉพาะสิ่งที่เกี่ยวข้องกับหน้าที่ของออร์แกเนลล์นั้นลงไป
 * ลากผิด = เสียโอกาส 1 ครั้ง (ตามโอกาสที่เหลือของช่องหน้าที่) ครบทุกชิ้นที่ถูก = สำเร็จ
 * MiniGame.run(card, organelle, { lives, head, onDone({mistakes, success, cancelled}) })
 */
(function (global) {
  'use strict';

  // [อีโมจิ, ข้อความ, เกี่ยวข้องหรือไม่]
  var DEFS = {
    nucleus: {
      task: 'ลาก <b>สิ่งที่นิวเคลียสเก็บและใช้ควบคุมเซลล์</b> ลงไป',
      items: [['🧬', 'DNA', 1], ['📜', 'ยีน (คำสั่งทางพันธุกรรม)', 1], ['🧵', 'โครโมโซม', 1],
        ['⚡', 'พลังงาน ATP', 0], ['🍬', 'น้ำตาลที่สร้างจากแสง', 0], ['💧', 'น้ำสำรอง', 0]],
      out: ['🧠', 'นิวเคลียสควบคุมการทำงานของเซลล์ และเก็บสารพันธุกรรมไว้ถ่ายทอดลักษณะ']
    },
    membrane: {
      task: 'ลาก <b>สารที่เซลล์ต้องการ</b> ให้ผ่านเยื่อหุ้มเซลล์เข้าไป (เยื่อเลือกผ่าน)',
      items: [['💧', 'น้ำ', 1], ['🫁', 'ออกซิเจน', 1], ['🍬', 'สารอาหาร', 1],
        ['🦠', 'ไวรัส', 0], ['☣️', 'สารพิษร้ายแรง', 0], ['🪨', 'ก้อนขยะขนาดใหญ่', 0]],
      out: ['🚪', 'เยื่อหุ้มเซลล์ห่อหุ้มเซลล์ และควบคุมสารเข้า-ออก ยอมให้เฉพาะสารบางชนิดผ่าน']
    },
    cytoplasm: {
      task: 'ลาก <b>สิ่งที่พบอยู่ในไซโทพลาซึม</b> ลงไป',
      items: [['🧫', 'ออร์แกเนลล์ที่ลอยอยู่', 1], ['🧪', 'ปฏิกิริยาเคมีของเซลล์', 1], ['💦', 'ของเหลวข้นคล้ายเจล', 1],
        ['🧱', 'ผนังเซลล์ (อยู่นอกเยื่อหุ้มเซลล์)', 0], ['🌍', 'สิ่งแวดล้อมภายนอก', 0], ['🔒', 'สารพันธุกรรมในนิวเคลียส', 0]],
      out: ['🫧', 'ไซโทพลาซึมเป็นที่อยู่ของออร์แกเนลล์ และเป็นแหล่งเกิดปฏิกิริยาเคมีของเซลล์']
    },
    mitochondria: {
      task: 'ลาก <b>วัตถุดิบสำหรับสร้างพลังงาน (ATP)</b> เข้าไปในไมโทคอนเดรีย',
      items: [['🍬', 'กลูโคส (สารอาหาร)', 1], ['🫁', 'ออกซิเจน', 1], ['🥗', 'สารอาหารที่ย่อยแล้ว', 1],
        ['☀️', 'แสงแดด', 0], ['🧬', 'DNA', 0], ['🧱', 'เซลลูโลส', 0]],
      out: ['⚡', 'ไมโทคอนเดรียสลายสารอาหารในการหายใจระดับเซลล์ ได้พลังงาน ATP ให้เซลล์']
    },
    ribosome: {
      task: 'ลาก <b>วัตถุดิบสร้างโปรตีน</b> ให้ไรโบโซมต่อเป็นสาย',
      items: [['🟡', 'กรดอะมิโน', 1], ['🟠', 'กรดอะมิโน', 1], ['🔴', 'กรดอะมิโน', 1],
        ['🧈', 'ไขมัน', 0], ['🍚', 'แป้ง', 0], ['🧪', 'สารพิษ', 0]],
      out: ['🧬', 'ไรโบโซมต่อกรดอะมิโนเป็นโปรตีน — เป็นแหล่งสังเคราะห์โปรตีนของเซลล์']
    },
    er: {
      task: 'ลาก <b>สิ่งที่ ER ลำเลียงและสร้าง</b> ลงในร่างแห',
      items: [['🧶', 'โปรตีนจากไรโบโซม', 1], ['🧈', 'ลิพิด (ไขมัน)', 1], ['🧪', 'สารพิษที่ต้องกำจัด', 1],
        ['☀️', 'แสงแดด', 0], ['🧬', 'DNA', 0], ['⚡', 'ATP สำเร็จรูป', 0]],
      out: ['🛣️', 'ER เป็นร่างแหลำเลียงสารในเซลล์ ผิวขรุขระช่วยสร้างโปรตีน ผิวเรียบสร้างลิพิดและกำจัดสารพิษ']
    },
    golgi: {
      task: 'ลาก <b>สิ่งที่กอลจิบอดีรับมาดัดแปลง บรรจุ และส่งออก</b>',
      items: [['📥', 'โปรตีนจาก ER', 1], ['🧴', 'สารที่ต้องหลั่งออกนอกเซลล์', 1], ['🎁', 'ถุงเวสิเคิลเปล่า', 1],
        ['☀️', 'แสงแดด', 0], ['🧬', 'DNA', 0], ['🍬', 'กลูโคส', 0]],
      out: ['📦', 'กอลจิบอดีดัดแปลง คัดแยก บรรจุสารลงถุง แล้วส่งไปใช้ในเซลล์หรือหลั่งออกนอกเซลล์']
    },
    cellwall: {
      task: 'ลาก <b>สิ่งที่ผนังเซลล์ทำให้เซลล์พืช</b> ลงไป',
      items: [['🌾', 'เซลลูโลส (วัสดุสร้างผนัง)', 1], ['🏗️', 'ค้ำจุนรูปร่างเซลล์', 1], ['🛡️', 'ป้องกันอันตราย', 1],
        ['⚡', 'สร้างพลังงาน ATP', 0], ['🧬', 'เก็บ DNA', 0], ['🍬', 'สร้างอาหาร', 0]],
      out: ['🧱', 'ผนังเซลล์สร้างจากเซลลูโลส ให้ความแข็งแรง ค้ำจุน คงรูปร่าง และป้องกันเซลล์พืช']
    },
    chloroplast: {
      task: 'ลาก <b>วัตถุดิบการสังเคราะห์ด้วยแสง</b> ใส่คลอโรพลาสต์',
      items: [['☀️', 'แสงแดด', 1], ['💧', 'น้ำ', 1], ['🌫️', 'คาร์บอนไดออกไซด์', 1],
        ['🍔', 'อาหารสำเร็จรูป', 0], ['🧬', 'DNA', 0], ['🔥', 'ความร้อนจากไฟ', 0]],
      out: ['🍬', 'คลอโรพลาสต์มีคลอโรฟิลล์ สังเคราะห์ด้วยแสงได้น้ำตาล (อาหาร) และปล่อยออกซิเจน']
    },
    vacuole: {
      task: 'ลาก <b>สิ่งที่แวคิวโอลเก็บสะสม</b> ไว้ในถุง',
      items: [['💧', 'น้ำ', 1], ['🥗', 'สารอาหารสำรอง', 1], ['🗑️', 'ของเสีย', 1],
        ['🧬', 'DNA', 0], ['⚡', 'ATP', 0], ['☀️', 'แสงแดด', 0]],
      out: ['🎈', 'แวคิวโอลเก็บน้ำ สารอาหาร และของเสีย ช่วยให้เซลล์พืชเต่งและคงรูปร่าง']
    }
  };

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function hearts(n, total) {
    var s = '';
    for (var i = 0; i < total; i++) s += '<i class="' + (i < n ? 'on' : 'off') + '">❤</i>';
    return s;
  }

  function run(card, org, opts) {
    var def = DEFS[org.id];
    if (!def) { opts.onDone({ mistakes: 0, success: false, cancelled: true }); return; }
    var items = shuffle(def.items.map(function (it, i) { return { i: i, emoji: it[0], label: it[1], ok: !!it[2] }; }));
    var need = items.filter(function (x) { return x.ok; }).length;
    var total = opts.lives, lives = total, got = 0, mistakes = 0, finished = false, selected = null;

    card.innerHTML = opts.head +
      '<div class="mg">' +
      '<div class="mg-top"><div class="mg-task">🎮 <b>ภารกิจ:</b> ' + def.task + '</div>' +
      '<div class="lives" id="mg-lives" title="โอกาสที่เหลือ">' + hearts(lives, total) + '</div></div>' +
      '<div class="mg-stage"><div class="mg-target" id="mg-target" role="button" tabindex="0" aria-label="ออร์แกเนลล์ปลายทาง">' +
      global.Art.icon(org.id, 'color') + '<span class="mg-need" id="mg-need">0 / ' + need + '</span><span class="mg-drop">วางที่นี่</span></div>' +
      '<div class="mg-out" id="mg-out" hidden></div></div>' +
      '<div class="mg-tray" id="mg-tray">' + items.map(function (it) {
        return '<button type="button" class="mg-chip" data-i="' + it.i + '"><span class="e">' + it.emoji + '</span><span class="t">' + esc(it.label) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="mg-foot"><button type="button" class="btn ghost sm" id="mg-back">← กลับไปใช้การ์ด</button>' +
      '<span class="mg-msg" id="mg-msg">ลากไปวางบนออร์แกเนลล์ (หรือแตะสิ่งของ แล้วแตะออร์แกเนลล์)</span></div></div>';

    var target = $('#mg-target', card), tray = $('#mg-tray', card), msg = $('#mg-msg', card);
    function say(t, cls) { msg.className = 'mg-msg ' + (cls || ''); msg.innerHTML = t; }
    function byEl(el) { var i = +el.dataset.i; return items.filter(function (x) { return x.i === i; })[0]; }

    function floatEmoji(txt) {
      var f = document.createElement('span'); f.className = 'mg-float'; f.textContent = txt; target.appendChild(f);
      setTimeout(function () { f.remove(); }, 900);
    }

    function finish(ok) {
      finished = true;
      $$('.mg-chip').forEach(function (c) { c.disabled = true; });
      var out = $('#mg-out', card);
      if (ok) {
        out.hidden = false;
        out.innerHTML = '<span class="oe">' + def.out[0] + '</span><span>' + esc(def.out[1]) + '</span>';
        target.classList.add('done');
        say('🎉 สำเร็จ!' + (mistakes ? ' (พลาด ' + mistakes + ' ครั้ง)' : ' ไม่พลาดเลย!'), 'good');
      } else {
        target.classList.add('fail');
        say('😵 หมดโอกาสแล้ว — ช่อง "หน้าที่" ถูกล็อกพร้อมเฉลย', 'bad');
      }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn big ' + (ok ? 'ok' : 'accent'); b.id = 'mg-done';
      b.textContent = ok ? '✔ เสร็จภารกิจ' : 'ต่อไป ➜';
      $('.mg-foot', card).appendChild(b);
      b.addEventListener('click', function () { opts.onDone({ mistakes: mistakes, success: ok }); });
      setTimeout(function () { b.focus(); }, 50);
    }

    function drop(chip) {
      if (finished || chip.disabled || chip.classList.contains('used')) return;
      var it = byEl(chip);
      clearSel();
      if (it.ok) {
        got++;
        chip.classList.add('used');
        chip.disabled = true;
        $('#mg-need', card).textContent = got + ' / ' + need;
        target.classList.remove('pulse'); void target.offsetWidth; target.classList.add('pulse');
        floatEmoji(it.emoji);
        target.style.setProperty('--fill', (got / need * 100) + '%');
        say('✔ ถูกต้อง! ' + esc(it.label) + ' เกี่ยวข้องกับ' + esc(org.nameTh), 'good');
        if (got >= need) finish(true);
      } else {
        mistakes++; lives--;
        chip.classList.add('wrong');
        chip.disabled = true;
        target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
        $('#mg-lives', card).innerHTML = hearts(lives, total);
        say('✗ ' + esc(it.label) + ' ไม่เกี่ยวข้องกับ' + esc(org.nameTh) + ' (เสียโอกาส 1 ครั้ง)', 'bad');
        if (lives <= 0) finish(false);
      }
    }

    function clearSel() { selected = null; $$('.mg-chip.sel').forEach(function (c) { c.classList.remove('sel'); }); target.classList.remove('armed'); }
    function $$(s) { return Array.prototype.slice.call(card.querySelectorAll(s)); }

    function overTarget(x, y) {
      var r = target.getBoundingClientRect(), pad = 24;
      return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
    }

    tray.addEventListener('pointerdown', function (e) {
      var chip = e.target.closest('.mg-chip');
      if (!chip || chip.disabled || finished) return;
      e.preventDefault();
      var sx = e.clientX, sy = e.clientY, moved = false, ghost = null;
      try { chip.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      function mv(ev) {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
          moved = true; clearSel();
          ghost = chip.cloneNode(true); ghost.className = 'mg-chip ghost';
          document.body.appendChild(ghost); chip.classList.add('lifting');
        }
        if (ghost) {
          ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
          target.classList.toggle('armed', overTarget(ev.clientX, ev.clientY));
        }
      }
      function up(ev) {
        chip.removeEventListener('pointermove', mv);
        chip.removeEventListener('pointerup', up);
        chip.removeEventListener('pointercancel', cancel);
        if (ghost) ghost.remove();
        chip.classList.remove('lifting');
        target.classList.remove('armed');
        if (!moved) { clearSel(); selected = chip; chip.classList.add('sel'); target.classList.add('armed'); say('แตะที่ออร์แกเนลล์เพื่อวาง'); }
        else if (overTarget(ev.clientX, ev.clientY)) drop(chip);
      }
      function cancel() { if (ghost) ghost.remove(); chip.classList.remove('lifting'); target.classList.remove('armed'); }
      chip.addEventListener('pointermove', mv);
      chip.addEventListener('pointerup', up);
      chip.addEventListener('pointercancel', cancel);
    });
    target.addEventListener('click', function () { if (selected) drop(selected); });
    target.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && selected) { e.preventDefault(); drop(selected); } });
    tray.addEventListener('keydown', function (e) {
      var chip = e.target.closest('.mg-chip');
      if (chip && (e.key === 'Enter' || e.key === ' ') && !chip.disabled) { e.preventDefault(); clearSel(); selected = chip; chip.classList.add('sel'); target.classList.add('armed'); target.focus(); }
    });

    $('#mg-back', card).addEventListener('click', function () {
      if (finished) return;
      opts.onDone({ mistakes: mistakes, success: false, cancelled: true });
    });
  }

  global.MiniGame = { run: run, has: function (id) { return !!DEFS[id]; } };
})(window);
