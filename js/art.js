/*
 * Cell Card – ภาพ SVG ของเซลล์และออร์แกเนลล์ (สร้างด้วยโค้ด แยกชั้นตามชิ้นส่วน)
 * Art.defs()            -> <svg> ซ่อน ที่มี gradient / pattern / filter ใช้ร่วมกัน (ใส่ครั้งเดียวใน body)
 * Art.cell(type, opts)  -> { svg, anchors }  ภาพเซลล์เต็ม แต่ละชิ้นอยู่ใน <g class="part" data-id="...">
 *                          ภายในมี .art (ภาพสี) และ .sil (ภาพเงา) ให้ CSS สลับ/ทำ animation
 * Art.icon(id, mode)    -> <svg> ภาพเดี่ยวของชิ้นส่วน (mode: 'color' | 'sil')
 */
(function (global) {
  'use strict';

  function rngOf(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function n(v) { return Math.round(v * 10) / 10; }
  function rad(d) { return d * Math.PI / 180; }

  // Catmull-Rom -> cubic Bezier (closed)
  function smoothClosed(p) {
    var L = p.length, d = 'M' + n(p[0][0]) + ' ' + n(p[0][1]);
    for (var i = 0; i < L; i++) {
      var p0 = p[(i - 1 + L) % L], p1 = p[i], p2 = p[(i + 1) % L], p3 = p[(i + 2) % L];
      d += 'C' + n(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + n(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        n(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + n(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + n(p2[0]) + ' ' + n(p2[1]);
    }
    return d + 'Z';
  }
  function smoothOpen(p) {
    var L = p.length, d = 'M' + n(p[0][0]) + ' ' + n(p[0][1]);
    for (var i = 0; i < L - 1; i++) {
      var p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(i + 2, L - 1)];
      d += 'C' + n(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + n(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        n(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + n(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + n(p2[0]) + ' ' + n(p2[1]);
    }
    return d;
  }
  function blobPts(cx, cy, rx, ry, count, wob, seed) {
    var r = rngOf(seed), pts = [];
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2, k = 1 + (r() * 2 - 1) * wob;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return pts;
  }
  function rr(x, y, w, h, r) {
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w) + ' ' + (y + r) +
      'V' + (y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r) + ' ' + (y + h) +
      'H' + (x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + h - r) +
      'V' + (y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + r) + ' ' + y + 'Z';
  }
  function arcPts(cx, cy, R, a0, a1, wobAmp, wobFreq, phase) {
    var pts = [], steps = Math.max(6, Math.round(Math.abs(a1 - a0) / 6));
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * i / steps;
      var rr2 = R + Math.sin(i * wobFreq + phase) * wobAmp;
      pts.push([cx + Math.cos(rad(a)) * rr2, cy + Math.sin(rad(a)) * rr2]);
    }
    return pts;
  }
  // tube = เส้นสองชั้น (ขอบเข้ม + ไส้สว่าง) ให้ดูเป็นท่อ/ถุงเยื่อ
  function tube(d, dark, light, w1, w2) {
    return '<path d="' + d + '" fill="none" stroke="' + dark + '" stroke-width="' + w1 + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + light + '" stroke-width="' + w2 + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  /* -------------------- ออร์แกเนลล์แต่ละชนิด -------------------- */

  function mito(cx, cy, w, h, rot) {
    var s = '<g transform="translate(' + cx + ' ' + cy + ') rotate(' + rot + ')">';
    s += '<rect x="' + (-w / 2) + '" y="' + (-h / 2) + '" width="' + w + '" height="' + h + '" rx="' + (h / 2) + '" fill="url(#g-mito)" stroke="#b8480b" stroke-width="2.4"/>';
    var iw = w - 9, ih = h - 9;
    s += '<rect x="' + (-iw / 2) + '" y="' + (-ih / 2) + '" width="' + iw + '" height="' + ih + '" rx="' + (ih / 2) + '" fill="#ffe3c2" stroke="#e8590c" stroke-width="1.8"/>';
    var x0 = -w / 2 + h * 0.42, x1 = w / 2 - h * 0.42, k = Math.max(3, Math.round((x1 - x0) / 11));
    for (var i = 0; i <= k; i++) {
      var x = x0 + (x1 - x0) * i / k, top = i % 2 === 0;
      var ya = top ? -ih / 2 + 1 : ih / 2 - 1, yb = top ? ih * 0.2 : -ih * 0.2;
      s += '<path d="M' + n(x) + ' ' + n(ya) + 'L' + n(x) + ' ' + n(yb) + '" stroke="#e8590c" stroke-width="3.4" stroke-linecap="round"/>';
    }
    return s + '</g>';
  }

  function chloro(cx, cy, w, h, rot) {
    var s = '<g transform="translate(' + cx + ' ' + cy + ') rotate(' + rot + ')">';
    s += '<ellipse rx="' + (w / 2) + '" ry="' + (h / 2) + '" fill="#217b29" stroke="#14501a" stroke-width="2.2"/>';
    s += '<ellipse rx="' + (w / 2 - 4) + '" ry="' + (h / 2 - 4) + '" fill="url(#g-chloro)" stroke="#8ce99a" stroke-width="1.2"/>';
    // stroma lamellae
    s += '<path d="M' + n(-w / 2 + 10) + ' 1 Q 0 ' + n(-h * 0.12) + ' ' + n(w / 2 - 10) + ' 1" fill="none" stroke="#2b8a3e" stroke-width="1.6" opacity=".7"/>';
    // grana (กองไทลาคอยด์)
    var m = Math.max(3, Math.round(w / 24)), sw = Math.min(13, w / (m + 2)), tH = Math.max(2.4, h / 16), gap = 1.1;
    for (var i = 0; i < m; i++) {
      var x = -w / 2 + w * (i + 0.85) / (m + 0.7);
      var ext = (h / 2 - 6) * Math.sqrt(Math.max(0, 1 - Math.pow(x / (w / 2 - 6), 2)));
      var cnt = Math.max(2, Math.min(5, Math.floor((ext * 1.7) / (tH + gap))));
      var stackH = cnt * (tH + gap) - gap, y0 = -stackH / 2 + (i % 2 ? h * 0.06 : -h * 0.06);
      for (var j = 0; j < cnt; j++) {
        s += '<rect x="' + n(x - sw / 2) + '" y="' + n(y0 + j * (tH + gap)) + '" width="' + n(sw) + '" height="' + n(tH) + '" rx="' + n(tH / 2) + '" fill="#237a35" stroke="#145224" stroke-width=".5"/>';
      }
    }
    return s + '</g>';
  }

  function nucleus(cx, cy, r, seed) {
    var rnd = rngOf(seed || 7), s = '<g>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#g-nuc)" stroke="#4a6f9e" stroke-width="6"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r - 5.5) + '" fill="none" stroke="#dbe8f5" stroke-width="1.4" opacity=".9"/>';
    // nuclear pores
    for (var a = 0; a < 360; a += 24) {
      var px = cx + Math.cos(rad(a)) * r, py = cy + Math.sin(rad(a)) * r;
      s += '<circle cx="' + n(px) + '" cy="' + n(py) + '" r="2.6" fill="#ffffff"/>';
    }
    // chromatin
    for (var c = 0; c < 7; c++) {
      var pts = [], ang = rnd() * Math.PI * 2, rad0 = r * (0.25 + rnd() * 0.45);
      var x = cx + Math.cos(ang) * rad0, y = cy + Math.sin(ang) * rad0;
      for (var k = 0; k < 5; k++) {
        pts.push([x, y]);
        x += (rnd() - 0.5) * r * 0.32; y += (rnd() - 0.5) * r * 0.32;
        var dx = x - cx, dy = y - cy, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd > r * 0.78) { x = cx + dx / dd * r * 0.78; y = cy + dy / dd * r * 0.78; }
      }
      s += '<path d="' + smoothOpen(pts) + '" fill="none" stroke="#5b7fb0" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>';
    }
    // nucleolus
    s += '<circle cx="' + n(cx - r * 0.18) + '" cy="' + n(cy + r * 0.14) + '" r="' + n(r * 0.3) + '" fill="url(#g-nucleolus)"/>';
    return s + '</g>';
  }

  function ribo(x, y, s) {
    s = s || 1;
    return '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(3.3 * s) + '" fill="#8c5c33" stroke="#4e3018" stroke-width=".7"/>' +
      '<circle cx="' + n(x + 2.4 * s) + '" cy="' + n(y - 1.7 * s) + '" r="' + n(2.1 * s) + '" fill="#c08a5a" stroke="#4e3018" stroke-width=".6"/>';
  }

  // ER ผิวขรุขระรอบนิวเคลียส: คืนค่า {er, ribos}
  function roughER(cx, cy, specs) {
    var er = '', ribos = '';
    specs.forEach(function (sp, si) {
      var pts = arcPts(cx, cy, sp.R, sp.a0, sp.a1, 3.2, 0.9, si);
      er += tube(smoothOpen(pts), '#7e2814', '#e07a5f', 12, 6.5);
      var steps = Math.round(Math.abs(sp.a1 - sp.a0) / 7);
      for (var i = 0; i <= steps; i++) {
        var a = sp.a0 + (sp.a1 - sp.a0) * i / steps, side = (i % 2 ? 1 : -1);
        var R = sp.R + Math.sin(i * 0.9 * 6 / 7 + si) * 0 + side * 8.6;
        ribos += ribo(cx + Math.cos(rad(a)) * R, cy + Math.sin(rad(a)) * R, 0.72);
      }
    });
    return { er: er, ribos: ribos };
  }

  function smoothER(paths) {
    return paths.map(function (p) { return tube(smoothOpen(p), '#7e2814', '#f2a48f', 9, 4.5); }).join('');
  }

  function golgi(cx, cy, dir, R0, step, count, span, vesicles) {
    var s = '';
    for (var i = 0; i < count; i++) {
      var R = R0 + i * step, sp = span - Math.abs(i - (count - 1) / 2) * 7;
      var a0 = dir - sp / 2, a1 = dir + sp / 2;
      var pts = arcPts(cx, cy, R, a0, a1, 1.6, 1.3, i * 1.7);
      s += tube(smoothOpen(pts), '#a61e5d', '#f48cc0', 11, 6);
      [pts[0], pts[pts.length - 1]].forEach(function (p) {
        s += '<circle cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" r="6.2" fill="#f48cc0" stroke="#a61e5d" stroke-width="2"/>';
      });
    }
    (vesicles || []).forEach(function (v) {
      s += '<circle cx="' + v[0] + '" cy="' + v[1] + '" r="' + (v[2] || 5.5) + '" fill="#f48cc0" stroke="#a61e5d" stroke-width="2"/>';
    });
    return s;
  }

  function vacuole(d) {
    return '<path d="' + d + '" fill="url(#g-vac)" stroke="#1c7ed6" stroke-width="4.5"/>' +
      '<path d="' + d + '" fill="none" stroke="#d0ebff" stroke-width="1.5" transform="translate(0 0)" opacity=".8" stroke-dasharray="2 9"/>';
  }

  function scatter(count, seed, inside, obstacles, maxTry) {
    var r = rngOf(seed), out = [], tries = 0;
    while (out.length < count && tries < (maxTry || 6000)) {
      tries++;
      var x = inside.x0 + r() * (inside.x1 - inside.x0), y = inside.y0 + r() * (inside.y1 - inside.y0);
      if (!inside.test(x, y)) continue;
      var bad = obstacles.some(function (o) {
        var dx = (x - o[0]) / (o[2]), dy = (y - o[1]) / (o[3] || o[2]);
        return dx * dx + dy * dy < 1;
      });
      if (bad) continue;
      if (out.some(function (p) { return Math.abs(p[0] - x) < 9 && Math.abs(p[1] - y) < 9; })) continue;
      out.push([x, y]);
    }
    return out;
  }

  /* -------------------- เลย์เอาต์ของเซลล์ -------------------- */

  var LAYOUTS = {};

  LAYOUTS.animal = function () {
    var body = smoothClosed(blobPts(400, 280, 352, 238, 14, 0.035, 11));
    var inEllipse = function (cx, cy, rx, ry) { return function (x, y) { var a = (x - cx) / rx, b = (y - cy) / ry; return a * a + b * b < 1; }; };
    var NX = 370, NY = 265;
    var rer = roughER(NX, NY, [
      { R: 114, a0: 126, a1: 174 }, { R: 114, a0: 184, a1: 238 },
      { R: 133, a0: 120, a1: 168 }, { R: 133, a0: 177, a1: 234 },
      { R: 152, a0: 128, a1: 171 }, { R: 152, a0: 180, a1: 226 }
    ]);
    var mitos = [[545, 135, 112, 50, 18], [688, 262, 104, 46, 84], [465, 452, 108, 48, -10], [140, 232, 100, 44, 72], [300, 96, 96, 42, -8]];
    var anchors = {
      nucleus: [NX, NY], membrane: [649, 448], cytoplasm: [505, 218], mitochondria: [545, 135],
      ribosome: [612, 186], er: [228, 262], golgi: [600, 330]
    };
    var obst = [[NX, NY, 168], [600, 330, 78], [250, 430, 72]].concat(mitos.map(function (m) { return [m[0], m[1], 60]; }))
      .concat(Object.keys(anchors).map(function (k) { return [anchors[k][0], anchors[k][1], 18]; }));
    var freeR = scatter(52, 5, { x0: 60, x1: 740, y0: 50, y1: 510, test: inEllipse(400, 280, 322, 210) }, obst);
    var poly = '';
    for (var i = 0; i < 7; i++) { var a = i * 0.9; poly += ribo(612 + Math.cos(a) * (6 + i * 2.6), 186 + Math.sin(a) * (6 + i * 2.6), 0.95); }
    var granules = scatter(130, 9, { x0: 60, x1: 740, y0: 50, y1: 510, test: inEllipse(400, 280, 330, 220) }, [], 3000)
      .map(function (p, i) { return '<circle cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" r="' + (1.2 + (i % 3) * 0.6) + '" fill="#c9b56a" opacity=".45"/>'; }).join('');

    return {
      viewBox: '0 0 800 560',
      anchors: anchors,
      parts: [
        { id: 'cytoplasm', svg: '<path d="' + body + '" fill="url(#g-cyto)"/>' + granules },
        { id: 'membrane', svg: '<path d="' + body + '" fill="none" stroke="#c9403b" stroke-width="13"/><path d="' + body + '" fill="none" stroke="#f7a8a0" stroke-width="4.5"/>' },
        { id: 'er', svg: rer.er + smoothER([
          [[178, 398], [212, 418], [248, 404], [288, 424], [322, 410]],
          [[198, 452], [238, 444], [274, 465], [312, 456]],
          [[212, 418], [222, 446]], [[288, 424], [298, 452]], [[282, 392], [288, 424]]
        ]) },
        { id: 'nucleus', svg: nucleus(NX, NY, 92, 3) },
        { id: 'golgi', svg: golgi(526, 330, 0, 58, 13, 5, 74, [[654, 298, 6], [664, 350, 5.5], [646, 398, 6.5], [640, 258, 5], [676, 322, 4.5]]) },
        { id: 'mitochondria', svg: mitos.map(function (m) { return mito(m[0], m[1], m[2], m[3], m[4]); }).join('') },
        { id: 'ribosome', svg: rer.ribos + freeR.map(function (p) { return ribo(p[0], p[1], 0.9); }).join('') + poly }
      ]
    };
  };

  LAYOUTS.plant = function () {
    var inner = rr(50, 50, 700, 460, 20);
    var vac = smoothClosed(blobPts(455, 300, 235, 158, 12, 0.04, 21));
    var NX = 148, NY = 178;
    var rer = roughER(NX, NY, [
      { R: 92, a0: 8, a1: 58 }, { R: 92, a0: 68, a1: 118 },
      { R: 110, a0: 12, a1: 56 }, { R: 110, a0: 66, a1: 112 }
    ]);
    var chls = [[330, 92, 96, 48, 6], [505, 86, 96, 48, -6], [660, 108, 96, 48, 22], [716, 240, 92, 46, 84], [706, 410, 94, 46, -70], [520, 480, 94, 46, 4], [320, 474, 94, 46, -6]];
    var mts = [[240, 88, 74, 34, -18], [615, 478, 74, 34, 12], [420, 478, 74, 34, 4]];
    var anchors = {
      cellwall: [770, 300], membrane: [50, 240], cytoplasm: [405, 128], vacuole: [455, 300],
      nucleus: [NX, NY], er: [200, 262], golgi: [120, 430], mitochondria: [240, 88],
      chloroplast: [505, 86], ribosome: [262, 150]
    };
    var obst = [[NX, NY, 125], [110, 430, 72], [125, 330, 52], [455, 300, 248, 172]]
      .concat(chls.map(function (c) { return [c[0], c[1], 52]; }))
      .concat(mts.map(function (m) { return [m[0], m[1], 42]; }))
      .concat(Object.keys(anchors).map(function (k) { return [anchors[k][0], anchors[k][1], 18]; }));
    var inRect = function (x, y) { return x > 64 && x < 736 && y > 64 && y < 496; };
    var freeR = scatter(40, 4, { x0: 60, x1: 740, y0: 60, y1: 500, test: inRect }, obst);
    var poly = '';
    for (var i = 0; i < 6; i++) { var a = i * 0.95; poly += ribo(262 + Math.cos(a) * (5 + i * 2.6), 150 + Math.sin(a) * (5 + i * 2.6), 0.95); }
    var granules = scatter(110, 8, { x0: 55, x1: 745, y0: 55, y1: 505, test: inRect }, [[455, 300, 236, 160]], 3000)
      .map(function (p, i) { return '<circle cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" r="' + (1.2 + (i % 3) * 0.6) + '" fill="#c9b56a" opacity=".45"/>'; }).join('');
    var wallD = rr(16, 16, 768, 528, 40) + rr(42, 42, 716, 476, 26);

    return {
      viewBox: '0 0 800 560',
      anchors: anchors,
      parts: [
        { id: 'cellwall', svg: '<path d="' + wallD + '" fill="url(#g-wall)" fill-rule="evenodd" stroke="#3f7a1f" stroke-width="2"/>' +
          '<path d="' + wallD + '" fill="url(#p-wall)" fill-rule="evenodd"/>' +
          '<path d="' + rr(29, 29, 742, 502, 33) + '" fill="none" stroke="#d6f0b8" stroke-width="1.2" stroke-dasharray="14 6" opacity=".7"/>' },
        { id: 'cytoplasm', svg: '<path d="' + inner + '" fill="url(#g-cyto)"/>' + granules },
        { id: 'membrane', svg: '<path d="' + inner + '" fill="none" stroke="#c9a227" stroke-width="9"/><path d="' + inner + '" fill="none" stroke="#fff0a8" stroke-width="3"/>' },
        { id: 'vacuole', svg: vacuole(vac) },
        { id: 'er', svg: rer.er + smoothER([
          [[70, 312], [100, 326], [135, 312], [170, 330]],
          [[92, 352], [128, 346], [160, 364]],
          [[100, 326], [110, 349]], [[104, 278], [100, 312]]
        ]) },
        { id: 'nucleus', svg: nucleus(NX, NY, 72, 5) },
        { id: 'golgi', svg: golgi(70, 430, 0, 38, 11, 5, 78, [[170, 404, 5.5], [178, 440, 5], [164, 476, 6], [186, 462, 4.2]]) },
        { id: 'mitochondria', svg: mts.map(function (m) { return mito(m[0], m[1], m[2], m[3], m[4]); }).join('') },
        { id: 'chloroplast', svg: chls.map(function (c) { return chloro(c[0], c[1], c[2], c[3], c[4]); }).join('') },
        { id: 'ribosome', svg: rer.ribos + freeR.map(function (p) { return ribo(p[0], p[1], 0.9); }).join('') + poly }
      ]
    };
  };

  /* -------------------- ไอคอนเดี่ยว (ใช้เป็นภาพเงาโจทย์) -------------------- */

  var ICONS = {
    nucleus: function () { return nucleus(120, 120, 88, 9); },
    membrane: function () {
      var s = '', N = 46, rx = 90, ry = 78;
      for (var i = 0; i < N; i++) {
        var a = i / N * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        var ox = 120 + c * (rx + 9), oy = 120 + sn * (ry + 9), ix = 120 + c * (rx - 9), iy = 120 + sn * (ry - 9);
        var tx = -c, ty = -sn;
        s += '<path d="M' + n(ox + tx * 3) + ' ' + n(oy + ty * 3) + 'L' + n(ox + tx * 8.5) + ' ' + n(oy + ty * 8.5) + 'M' + n(ix - tx * 3) + ' ' + n(iy - ty * 3) + 'L' + n(ix - tx * 8.5) + ' ' + n(iy - ty * 8.5) + '" stroke="#c2255c" stroke-width="1.6"/>';
        s += '<circle cx="' + n(ox) + '" cy="' + n(oy) + '" r="4.6" fill="#f06595" stroke="#a61e4d" stroke-width=".8"/>';
        s += '<circle cx="' + n(ix) + '" cy="' + n(iy) + '" r="4.6" fill="#f06595" stroke="#a61e4d" stroke-width=".8"/>';
      }
      // โปรตีนฝังในเยื่อ
      [[30, 1], [150, 1.1], [255, 0.9]].forEach(function (p) {
        var a = rad(p[0]);
        s += '<ellipse cx="' + n(120 + Math.cos(a) * rx) + '" cy="' + n(120 + Math.sin(a) * ry) + '" rx="' + (9 * p[1]) + '" ry="' + (16 * p[1]) + '" transform="rotate(' + n(p[0] + 90) + ' ' + n(120 + Math.cos(a) * rx) + ' ' + n(120 + Math.sin(a) * ry) + ')" fill="#cc5de8" stroke="#862e9c" stroke-width="1.2"/>';
      });
      return s;
    },
    cytoplasm: function () {
      var blob = smoothClosed(blobPts(120, 120, 100, 88, 10, 0.06, 4));
      var holes = [[108, 112, 30], [172, 92, 12], [70, 158, 13], [160, 160, 15], [62, 88, 9], [128, 178, 8], [118, 52, 9]];
      var hd = holes.map(function (h) { return 'M' + (h[0] - h[2]) + ' ' + h[1] + 'a' + h[2] + ' ' + h[2] + ' 0 1 0 ' + (h[2] * 2) + ' 0a' + h[2] + ' ' + h[2] + ' 0 1 0 ' + (-h[2] * 2) + ' 0Z'; }).join('');
      var dots = scatter(40, 3, { x0: 25, x1: 215, y0: 35, y1: 205, test: function (x, y) { var a = (x - 120) / 92, b = (y - 120) / 80; return a * a + b * b < 1; } },
        holes.map(function (h) { return [h[0], h[1], h[2] + 5]; }), 2000)
        .map(function (p) { return '<circle cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" r="2" fill="#c9b56a"/>'; }).join('');
      return '<path d="' + blob + hd + '" fill="url(#g-cyto)" fill-rule="evenodd" stroke="#c9b56a" stroke-width="3"/>' + dots;
    },
    mitochondria: function () { return mito(120, 120, 196, 92, -18); },
    ribosome: function () {
      var s = '';
      // mRNA
      s += '<path d="M14 150 Q 40 140 60 150 T 110 150 T 160 150 T 226 148" fill="none" stroke="#e8590c" stroke-width="5" stroke-linecap="round"/>';
      // small subunit
      s += '<path d="' + smoothClosed(blobPts(122, 166, 70, 28, 10, 0.08, 6)) + '" fill="#c08a5a" stroke="#4e3018" stroke-width="3"/>';
      // large subunit
      s += '<path d="' + smoothClosed(blobPts(120, 104, 78, 52, 12, 0.07, 2)) + '" fill="#8c5c33" stroke="#4e3018" stroke-width="3"/>';
      // สายโปรตีนที่กำลังสร้าง
      var pts = [[150, 62], [166, 44], [186, 40], [198, 26], [214, 22], [224, 10]];
      pts.forEach(function (p, i) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (7 - i * 0.4) + '" fill="#fcc419" stroke="#e67700" stroke-width="1.6"/>'; });
      return s;
    },
    er: function () {
      var s = '', rib = '';
      for (var i = 0; i < 4; i++) {
        var y = 48 + i * 30, pts = [];
        for (var x = 26; x <= 200; x += 14) pts.push([x, y + Math.sin(x / 22 + i) * 6]);
        s += tube(smoothOpen(pts), '#7e2814', '#e07a5f', 15, 9);
        pts.forEach(function (p, k) { if (k % 1 === 0) { rib += ribo(p[0] + 4, p[1] - 10, 0.75) + ribo(p[0] - 3, p[1] + 10, 0.75); } });
      }
      // ส่วนผิวเรียบ (ท่อ)
      s += smoothER([[[150, 180], [178, 168], [204, 186], [224, 170]], [[120, 206], [152, 196], [178, 214], [212, 206]], [[178, 168], [176, 196]], [[200, 160], [212, 140]]]);
      return s + rib;
    },
    golgi: function () { return golgi(120, 262, -90, 78, 17, 5, 72, [[54, 80, 8], [186, 78, 7], [96, 40, 9], [150, 36, 7.5], [30, 120, 6], [212, 124, 6.5]]); },
    cellwall: function () {
      var d = rr(18, 18, 204, 204, 30) + rr(44, 44, 152, 152, 14);
      return '<path d="' + d + '" fill="url(#g-wall)" fill-rule="evenodd" stroke="#3f7a1f" stroke-width="2.5"/>' +
        '<path d="' + d + '" fill="url(#p-wall)" fill-rule="evenodd"/>' +
        // ช่องพลาสโมเดสมาตา
        [[120, 18, 120, 44], [120, 196, 120, 222], [18, 120, 44, 120], [196, 120, 222, 120]].map(function (l) {
          return '<path d="M' + l[0] + ' ' + l[1] + 'L' + l[2] + ' ' + l[3] + '" stroke="#e0f5c8" stroke-width="5" stroke-dasharray="4 4"/>';
        }).join('');
    },
    chloroplast: function () { return chloro(120, 120, 206, 112, -14); },
    vacuole: function () {
      var d = smoothClosed(blobPts(120, 122, 98, 82, 10, 0.08, 12));
      return vacuole(d) + '<ellipse cx="88" cy="88" rx="26" ry="12" fill="#fff" opacity=".45" transform="rotate(-30 88 88)"/>' +
        '<circle cx="146" cy="150" r="7" fill="#a5d8ff" stroke="#1c7ed6" stroke-width="1.5"/><circle cx="96" cy="160" r="4.5" fill="#a5d8ff" stroke="#1c7ed6" stroke-width="1.2"/>';
    }
  };

  /* -------------------- public API -------------------- */

  function defs() {
    return '<svg width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false"><defs>' +
      '<radialGradient id="g-nuc" cx="40%" cy="38%" r="70%"><stop offset="0" stop-color="#f4f8fc"/><stop offset=".55" stop-color="#bcd3ec"/><stop offset="1" stop-color="#7ea6d8"/></radialGradient>' +
      '<radialGradient id="g-nucleolus" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#7a6e86"/><stop offset="1" stop-color="#3f3648"/></radialGradient>' +
      '<linearGradient id="g-mito" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa94d"/><stop offset="1" stop-color="#f76707"/></linearGradient>' +
      '<radialGradient id="g-chloro" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#8fd18a"/><stop offset="1" stop-color="#2f8f36"/></radialGradient>' +
      '<radialGradient id="g-vac" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#e7f5ff"/><stop offset="1" stop-color="#a5d8ff"/></radialGradient>' +
      '<radialGradient id="g-cyto" cx="45%" cy="40%" r="75%"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#f3e7b5"/></radialGradient>' +
      '<linearGradient id="g-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8dc6e"/><stop offset="1" stop-color="#5e9e30"/></linearGradient>' +
      '<pattern id="p-wall" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 5H10" stroke="#e0f5c8" stroke-width="1.4" opacity=".55"/></pattern>' +
      '<filter id="f-sil" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0.61  0 0 0 0 0.76  0 0 0 0 0.88  0 0 0 1 0" result="flat"/><feMorphology in="SourceAlpha" operator="dilate" radius="2.2" result="d"/><feFlood flood-color="#6fa3c9" flood-opacity=".9"/><feComposite in2="d" operator="in" result="rim"/><feGaussianBlur in="rim" stdDeviation="3.5" result="glow"/><feMerge><feMergeNode in="glow"/><feMergeNode in="rim"/><feMergeNode in="flat"/></feMerge></filter>' +
      '</defs></svg>';
  }

  var cache = {};
  function cell(type, opts) {
    opts = opts || {};
    if (!cache[type]) cache[type] = LAYOUTS[type]();
    var L = cache[type];
    var parts = L.parts.map(function (p) {
      return '<g class="part" data-id="' + p.id + '"><g class="art">' + p.svg + '</g>' +
        (opts.noSil ? '' : '<g class="sil" filter="url(#f-sil)">' + p.svg + '</g>') + '</g>';
    }).join('');
    var svg = '<svg class="cell-svg cell-' + type + '" viewBox="' + L.viewBox + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ภาพ' + (type === 'plant' ? 'เซลล์พืช' : 'เซลล์สัตว์') + '">' +
      '<g class="parts">' + parts + '</g><g class="fx"></g><g class="tags"></g></svg>';
    return { svg: svg, anchors: L.anchors, order: L.parts.map(function (p) { return p.id; }) };
  }

  function icon(id, mode) {
    var body = ICONS[id] ? ICONS[id]() : '';
    var filt = mode === 'sil' ? ' filter="url(#f-sil)"' : '';
    return '<svg class="org-icon ' + (mode === 'sil' ? 'is-sil' : 'is-color') + '" viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g' + filt + '>' + body + '</g></svg>';
  }

  global.Art = { defs: defs, cell: cell, icon: icon };
})(window);
