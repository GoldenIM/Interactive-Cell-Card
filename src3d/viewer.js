// ตัวแสดงเซลล์ 3 มิติ (three.js) — build เป็น vendor/viewer3d.js ด้วย `npm run build:3d`
// ใช้เป็น window.Viewer3D  (โหลดโมเดลจาก models/*.glb หรือ window.CELL_MODELS ที่เป็น base64)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// id ในเกม -> ชื่อโหนดในไฟล์ GLB
const NODES = {
  animal: { nucleus: 'Nucleus', membrane: 'Cell_Membrane', cytoplasm: 'Cytoplasm', mitochondria: 'Mitochondria',
    ribosome: 'Ribosomes', er: 'Endoplasmic_Reticulum', golgi: 'Golgi_Body' },
  plant: { nucleus: 'Nucleus', membrane: 'Cell_Membrane', cytoplasm: 'Cytoplasm', mitochondria: 'Mitochondria',
    ribosome: 'Ribosomes', er: 'Endoplasmic_Reticulum', golgi: 'Golgi_Body',
    cellwall: 'Cell_Wall', chloroplast: 'Chloroplasts', vacuole: 'Central_Vacuole' }
};
const ROOT = { animal: 'Animal_Cell', plant: 'Plant_Cell' };
// ตำแหน่งปักป้าย: centre = กึ่งกลางโหนดย่อย, vertex = จุดบนพื้นผิวจริง, shell = จุดบนเปลือก (สัดส่วนของ bbox)
const ANCHOR = {
  nucleus: { mode: 'centre' }, golgi: { mode: 'centre' },
  mitochondria: { mode: 'centre', child: 'Mitochondrion_1' },
  chloroplast: { mode: 'centre', child: 'Chloroplast_1' },
  vacuole: { mode: 'centre' },
  ribosome: { mode: 'vertex', f: 0.31 }, er: { mode: 'vertex', f: 0.62 },
  membrane: { mode: 'shell', d: [0.62, 0.62, 0.48] },
  cytoplasm: { mode: 'free', y: 0.42 },   // หาที่ว่างในไซโทพลาซึม ไม่ทับแวคิวโอล/ออร์แกเนลล์อื่น
  cellwall: { mode: 'shell', d: [0.5, -0.5, 0.7] }
};
const OUTER = { membrane: 1, cytoplasm: 1, cellwall: 1 };
const SIL_COLOR = 0x9cc3e0, SIL_GLOW = 0x5f9cc8;   // เงาสีฟ้าอ่อน เข้ากับธีม
const ENV_INTENSITY = 0.9, SUN = 1.1;

const cache = {};
function loadModel(type) {
  if (cache[type]) return cache[type];
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const parse = (buf) => new Promise((res, rej) => loader.parse(buf, '', res, rej));
  const base = window.CELL_MODEL_BASE || 'models/';
  const embedded = () => window.CELL_MODELS && window.CELL_MODELS[type];
  const decode = () => {
    const bin = atob(embedded()), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return parse(u.buffer);
  };
  // เบราว์เซอร์ห้าม fetch ไฟล์ .glb เมื่อดับเบิลคลิกเปิด index.html (file://)
  // จึงโหลดโมเดลชุดเดียวกันที่ห่อเป็นสคริปต์ (models/*_cell.js สร้างด้วย tools/build-models.js) แทน
  const viaScript = () => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = base + type + '_cell.js';
    s.onload = () => { s.remove(); embedded() ? res() : rej(new Error('model script empty')); };
    s.onerror = () => { s.remove(); rej(new Error('model script not found: ' + s.src)); };
    document.head.appendChild(s);
  }).then(decode);
  let p;
  if (embedded()) p = decode();
  else if (location.protocol === 'file:') p = viaScript();
  else {
    p = fetch(base + type + '_cell.glb').then((r) => { if (!r.ok) throw new Error('model ' + r.status); return r.arrayBuffer(); })
      .then(parse).catch(viaScript);   // เซิร์ฟเวอร์ที่ไม่ยอมส่งไฟล์ .glb ก็ยังใช้สคริปต์แทนได้
  }
  cache[type] = p;
  p.catch(() => { delete cache[type]; });
  return p;
}

function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function mount(el, type, opts) {
  opts = opts || {};
  return loadModel(type).then((gltf) => build(el, type, gltf, opts));
}

function build(el, type, gltf, opts) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral tone mapping คงสีตาม vertex color ของไฟล์ (ACES ทำให้เขียว/เหลืองเพี้ยน)
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const canvas = renderer.domElement;
  canvas.className = 'stage-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', type === 'plant' ? 'โมเดล 3 มิติของเซลล์พืช' : 'โมเดล 3 มิติของเซลล์สัตว์');
  el.insertBefore(canvas, el.firstChild);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = ENV_INTENSITY;
  const sun = new THREE.DirectionalLight(0xffffff, SUN); sun.position.set(2, 3, 2); scene.add(sun);

  // ใช้ scene ที่โหลดไว้ซ้ำไม่ได้ (โหนดผูกกับ parent เดียว) จึงโคลนโมเดลพร้อมวัสดุ
  const model = gltf.scene.clone(true);
  model.traverse((o) => {
    if (o.isMesh) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      o.frustumCulled = false;
    }
  });
  const root = model.getObjectByName(ROOT[type]) || model;
  const tissue = model.getObjectByName('Tissue'); if (tissue) tissue.visible = false;
  scene.add(model);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const R = size.length() / 2;
  const camera = new THREE.PerspectiveCamera(32, 800 / 560, R * 0.05, R * 40);
  camera.position.copy(centre).add(new THREE.Vector3(0.0, 0.8, 1.0).normalize().multiplyScalar(R * 2.45));
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(centre);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false; controls.minDistance = R * 1.2; controls.maxDistance = R * 5;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.9;

  // ---- ชิ้นส่วน
  const parts = {};
  const silCache = new Map();
  function silFor(m) {
    const key = (m.transparent && m.opacity < 1 ? Math.round(m.opacity * 20) : -1) + '|' + m.side;
    if (!silCache.has(key)) {
      silCache.set(key, new THREE.MeshStandardMaterial({
        color: SIL_COLOR, emissive: SIL_GLOW, emissiveIntensity: 0.35, roughness: 0.9, metalness: 0,
        envMapIntensity: 0.25, transparent: true, opacity: m.transparent && m.opacity < 1 ? Math.min(0.55, Math.max(0.16, m.opacity * 1.1)) : 1,
        depthWrite: !(m.transparent && m.opacity < 1), side: m.side
      }));
    }
    return silCache.get(key);
  }
  const names = NODES[type];
  Object.keys(names).forEach((id) => {
    const node = model.getObjectByName(names[id]); if (!node) return;
    const meshes = [];
    node.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((m) => { m.userData.part = id; m.userData.orig = m.material; });
    parts[id] = { id, node, meshes, hidden: false, flash: 0, color: null };
  });

  function setHiddenPart(id, hidden) {
    const p = parts[id]; if (!p) return;
    p.hidden = hidden;
    p.meshes.forEach((m) => {
      const o = m.userData.orig;
      m.material = hidden ? (Array.isArray(o) ? o.map(silFor) : silFor(o)) : o;
    });
    if (p.extra) p.extra.visible = !hidden;
  }

  // ---- ไซโทพลาซึมแบบของเหลว: ผิวใสมันวาวมีระลอกคลื่น + อนุภาคไหลวนช้า ๆ (การไหลของไซโทพลาซึม)
  const liquidTime = { value: 0 };
  let liquid = null;
  if (parts.cytoplasm) (function () {
    const p = parts.cytoplasm;
    p.meshes.forEach((m) => {
      const mk = (o) => {
        const L = new THREE.MeshPhysicalMaterial({
          color: o.color ? o.color.clone() : new THREE.Color(1, 1, 1), vertexColors: !!o.vertexColors,
          transparent: true, opacity: 0.62, depthWrite: false,   // ทึบพอให้เห็นสีของไซโทพลาซึมแม้ชิ้นรอบ ๆ ยังเป็นเงา
          roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.33, specularIntensity: 1,
          envMapIntensity: 1.3, side: o.side
        });
        L.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = liquidTime;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLiqPos;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLiqPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLiqPos;\nuniform float uTime;')
            .replace('#include <normal_fragment_maps>', [
              '#include <normal_fragment_maps>',
              'vec2 lq = vLiqPos.xz * ' + (60 / R).toFixed(2) + ';',
              'float t = uTime;',
              'vec2 rip = vec2(sin(lq.x * 1.3 + t * 1.1) + sin((lq.x + lq.y) * 0.9 - t * 0.8) + 0.6 * sin(lq.y * 2.1 + t * 1.7),',
              '                cos(lq.y * 1.2 - t * 0.9) + cos((lq.x - lq.y) * 1.1 + t * 0.7) + 0.6 * cos(lq.x * 1.9 - t * 1.5));',
              'normal = normalize(normal + vec3(rip.x, 0.0, rip.y) * 0.22);'
            ].join('\n'))
            // แสงระยิบเป็นลายคลื่น (caustics) ให้ดูเป็นของเหลว
            .replace('#include <emissivemap_fragment>', [
              '#include <emissivemap_fragment>',
              'vec2 cq = vLiqPos.xz * ' + (90 / R).toFixed(2) + ';',
              'float ca = sin(cq.x + sin(cq.y * 0.8 + uTime * 0.9) * 1.6 + uTime * 0.6) * sin(cq.y * 1.1 + sin(cq.x * 0.7 - uTime * 0.7) * 1.4 - uTime * 0.5);',
              'totalEmissiveRadiance += vec3(1.0, 0.97, 0.85) * pow(abs(ca), 5.0) * 0.85;'
            ].join('\n'));
        };
        return L;
      };
      const o = m.userData.orig;
      m.userData.orig = Array.isArray(o) ? o.map(mk) : mk(o);
      m.material = m.userData.orig;
      m.renderOrder = 1;
    });
    // อนุภาคเล็ก ๆ ลอยในของเหลว
    const b = new THREE.Box3(); p.meshes.forEach((m) => b.expandByObject(m));
    const c = b.getCenter(new THREE.Vector3()), half = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const N = 110, pos = new Float32Array(N * 3), seed = [];
    for (let i = 0; i < N; i++) {
      let u, v; do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; } while (u * u + v * v > 0.72);
      seed.push({ r: Math.hypot(u, v), a: Math.atan2(v, u), y: 0.12 + Math.random() * 0.26, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 0.8 });
    }
    // ฟองไม่ลอยทับออร์แกเนลล์ (แวคิวโอล นิวเคลียส ฯลฯ): ผ่านเข้าเขตนั้นเมื่อไรจะซ่อนไว้ (ย้ายไปไกลเกินระยะกล้อง)
    const skipIds = { membrane: 1, cytoplasm: 1, cellwall: 1, ribosome: 1 }, obst = [];
    model.traverse((o) => {
      if (!o.isMesh || skipIds[o.userData.part]) return;
      let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false;
      if (vis) obst.push(new THREE.Box3().setFromObject(o).expandByScalar(R * 0.015));
    });
    const blocked = (x, z) => obst.some((bx) => x > bx.min.x && x < bx.max.x && z > bx.min.z && z < bx.max.z);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g2 = cv.getContext('2d'), gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    // ฟองอากาศเล็ก ๆ: ขอบขาว ใจกลางใส มีจุดสะท้อนแสง
    gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(0.62, 'rgba(255,255,255,.35)'); gr.addColorStop(0.8, 'rgba(255,255,255,.95)'); gr.addColorStop(0.92, 'rgba(170,140,60,.45)'); gr.addColorStop(1, 'rgba(170,140,60,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
    g2.fillStyle = 'rgba(255,255,255,.95)'; g2.beginPath(); g2.arc(24, 22, 6, 0, 7); g2.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const pmat = new THREE.PointsMaterial({ size: R * 0.03, map: tex, transparent: true, opacity: 0.9, depthWrite: false, color: 0xffffff, sizeAttenuation: true });
    const pts = new THREE.Points(geo, pmat); pts.frustumCulled = false; pts.renderOrder = 2;
    scene.add(pts);
    p.extra = pts;
    liquid = { pts, pos, seed, c, half, geo, tex, pmat,
      update(t) {
        for (let i = 0; i < N; i++) {
          const q = seed[i], a = q.a + t * 0.05 * q.sp / (0.4 + q.r);   // วนรอบเซลล์ ช้า ๆ (ไซโคลซิส)
          const x = c.x + Math.cos(a) * q.r * half.x, z = c.z + Math.sin(a) * q.r * half.z;
          pos[i * 3] = x; pos[i * 3 + 2] = z;
          pos[i * 3 + 1] = blocked(x, z) ? c.y + R * 100 : c.y + (q.y + Math.sin(t * 0.8 + q.ph) * 0.03) * half.y;
        }
        geo.attributes.position.needsUpdate = true;
      } };
    liquid.update(0);
    // ออร์แกเนลล์วาดหลังของเหลว (ลำดับ 2) จึงคงสีสดไม่ถูกของเหลวทับจนซีด ทั้งตอนเป็นสีจริงและตอนเป็นเงา
    model.traverse((o) => {
      if (!o.isMesh || OUTER[o.userData.part]) return;
      o.renderOrder = 2;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach((mt) => { if (!mt.transparent) { mt.transparent = true; mt.opacity = 1; mt.depthWrite = true; mt.needsUpdate = true; } });
    });
  })();

  // ---- จุดปักป้าย
  // จุดว่างในกล่อง b (มองจากด้านบน): ไกลจากชิ้นส่วนอื่นมากที่สุด เอนมาทางด้านหน้าเล็กน้อยให้มองเห็นง่าย
  function freeSpot(b, yf) {
    const c = b.getCenter(new THREE.Vector3()), half = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const skip = { membrane: 1, cytoplasm: 1, cellwall: 1, ribosome: 1 };
    const boxes = [];
    model.traverse((o) => {
      if (!o.isMesh || !o.visible || skip[o.userData.part]) return;
      let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false;
      if (vis) boxes.push(new THREE.Box3().setFromObject(o));
    });
    let best = null, bestScore = -Infinity;
    const N = 24;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const u = i / N * 2 - 1, v = j / N * 2 - 1;
      if (u * u + v * v > 0.62) continue;                 // อยู่ในเซลล์ ห่างขอบ
      const x = c.x + u * half.x, z = c.z + v * half.z;
      let d = Infinity;
      boxes.forEach((bx) => {
        const dx = Math.max(bx.min.x - x, 0, x - bx.max.x), dz = Math.max(bx.min.z - z, 0, z - bx.max.z);
        d = Math.min(d, Math.hypot(dx, dz));
      });
      const score = d + v * half.z * 0.06;
      if (score > bestScore) { bestScore = score; best = new THREE.Vector3(x, c.y + yf * half.y, z); }
    }
    return best || c;
  }
  const anchors = {};
  const tmp = new THREE.Vector3();
  Object.keys(parts).forEach((id) => {
    const a = ANCHOR[id] || { mode: 'centre' }, p = parts[id];
    let target = a.child ? model.getObjectByName(a.child) : p.node;
    target = target || p.node;
    const b = new THREE.Box3().setFromObject(target);
    const c = b.getCenter(new THREE.Vector3());
    if (a.mode === 'centre') anchors[id] = c;
    else if (a.mode === 'shell') {
      const half = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
      anchors[id] = new THREE.Vector3(c.x + a.d[0] * half.x, c.y + a.d[1] * half.y, c.z + a.d[2] * half.z);
    } else if (a.mode === 'free') {
      anchors[id] = freeSpot(b, a.y);
    } else {
      let best = null; // เลือกจุดยอดจริงของโมเดล ที่ตำแหน่งสัดส่วน f
      const list = [];
      p.meshes.forEach((m) => list.push(m));
      const m = list[Math.floor(list.length * 0.5)] || list[0];
      const pos = m.geometry.attributes.position, n = pos.count;
      tmp.fromBufferAttribute(pos, Math.floor(n * (a.f || 0.5))).applyMatrix4(m.matrixWorld);
      best = tmp.clone(); anchors[id] = best;
    }
  });

  // ---- ขนาด/วนวาด
  let w = 0, h = 0, dirty = true, alive = true, lastTouch = 0;
  function resize() {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    if (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(el);
  controls.addEventListener('start', () => { controls.autoRotate = false; lastTouch = performance.now(); });
  controls.addEventListener('end', () => { lastTouch = performance.now(); });
  controls.addEventListener('change', () => { dirty = true; if (opts.onView) opts.onView(); });

  // ---- แตะเพื่อเลือกชิ้นส่วน (แยกจากการลากหมุน)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const allMeshes = []; model.traverse((o) => { if (o.isMesh && o.userData.part) allMeshes.push(o); });
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 6) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(allMeshes, false);
    let hit = hits.find((x) => !OUTER[x.object.userData.part]) || hits[0];
    if (hit && opts.onPick) opts.onPick(hit.object.userData.part, e);
  });

  const clock = new THREE.Clock();
  const FLASH = new THREE.Color();
  function frame() {
    if (!alive) return;
    if (!el.isConnected) { api.dispose(); return; }
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.1);
    resize();
    if (!controls.autoRotate && performance.now() - lastTouch > 6000 && lastTouch) controls.autoRotate = true;
    let anim = false;
    if (liquid && liquid.pts.visible) { liquidTime.value += dt; liquid.update(liquidTime.value); anim = true; }
    Object.keys(parts).forEach((id) => {
      const p = parts[id]; if (p.flash <= 0) return;
      p.flash = Math.max(0, p.flash - dt / 1.4); anim = true;
      p.meshes.forEach((m) => {
        const arr = Array.isArray(m.material) ? m.material : [m.material];
        arr.forEach((mat) => {
          if (mat.emissive) {
            FLASH.set(p.color || '#ffffff');
            mat.emissive.copy(FLASH); mat.emissiveIntensity = p.flash * p.flash * 1.6;
          }
        });
      });
      if (p.flash === 0) p.meshes.forEach((m) => {
        const arr = Array.isArray(m.material) ? m.material : [m.material];
        arr.forEach((mat) => { if (mat.emissive) { mat.emissive.setRGB(0, 0, 0); mat.emissiveIntensity = 1; } });
      });
    });
    const moved = controls.update(dt);
    if (controls.autoRotate || anim || dirty || moved || lens) {
      if (lens) drawLens();
      renderer.render(scene, camera); dirty = false;
      if (controls.autoRotate && opts.onView) opts.onView();
    }
  }
  // ---- แว่นขยาย: เรนเดอร์ภาพซูมก่อน คัดลอกส่วนกลางไปที่ canvas ของแว่น แล้วจึงเรนเดอร์ภาพปกติทับ (คมชัด ไม่ใช่ขยายพิกเซล)
  let lens = null;
  function drawLens() {
    const L = lens, Wc = w, Hc = h; if (!Wc || !L.canvas) return;
    const z = L.zoom || 2.8, vw = Wc / z, vh = Hc / z;
    camera.setViewOffset(Wc, Hc, L.x - vw / 2, L.y - vh / 2, vw, vh);
    renderer.render(scene, camera);
    camera.clearViewOffset();
    const dpr = renderer.getPixelRatio(), D = L.size, cv = L.canvas;
    const px = Math.round(D * dpr);
    if (cv.width !== px) { cv.width = px; cv.height = px; }
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(canvas, (Wc / 2 - D / 2) * dpr, (Hc / 2 - D / 2) * dpr, D * dpr, D * dpr, 0, 0, px, px);
  }
  resize(); requestAnimationFrame(frame);

  const api = {
    type,
    hasPart: (id) => !!parts[id],
    setHidden(ids) { Object.keys(parts).forEach((id) => setHiddenPart(id, ids.indexOf(id) !== -1)); dirty = true; },
    reveal(id, color) {
      const p = parts[id]; if (!p) return;
      setHiddenPart(id, false); p.color = color; p.flash = 1; dirty = true;
      controls.autoRotate = true;
    },
    // ตำแหน่งจุดปักป้ายในพิกัด 800x560 ของ overlay  [x, y, อยู่ด้านหลังเซลล์หรือไม่]
    anchors() {
      const out = {}, cam = camera.position, ctr = controls.target;
      const toCam = new THREE.Vector3().subVectors(cam, ctr).normalize();
      Object.keys(anchors).forEach((id) => {
        const v = anchors[id].clone().project(camera);
        const back = new THREE.Vector3().subVectors(anchors[id], ctr).dot(toCam) < -R * 0.15;
        out[id] = [(v.x * 0.5 + 0.5) * 800, (-v.y * 0.5 + 0.5) * 560, back];
      });
      return out;
    },
    // แว่นขยาย: { x, y (px ในพื้นที่ภาพ), size (เส้นผ่านศูนย์กลาง px), zoom, canvas } หรือ null = ปิด
    setLens(L) { lens = L; dirty = true; },
    // ปิด/เปิดการลากหมุน (ตอนใช้แว่นขยาย การลากใช้เลื่อนแว่นแทน)
    setRotate(on) { controls.enabled = on; controls.autoRotate = on; if (on) lastTouch = 0; dirty = true; },
    resetView() {
      camera.position.copy(centre).add(new THREE.Vector3(0.0, 0.8, 1.0).normalize().multiplyScalar(R * 2.45));
      controls.target.copy(centre); controls.autoRotate = true; controls.update(); dirty = true;
    },
    dispose() {
      if (liquid) { liquid.geo.dispose(); liquid.tex.dispose(); liquid.pmat.dispose(); }
      if (!alive) return; alive = false; ro.disconnect(); controls.dispose();
      silCache.forEach((m) => m.dispose());
      model.traverse((o) => { if (o.isMesh) { const a = Array.isArray(o.material) ? o.material : [o.material]; a.forEach((m) => m.dispose()); } });
      pm.dispose(); renderer.dispose(); renderer.forceContextLoss();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  };
  return api;
}

// ---- ภาพนิ่งจากโมเดล (ใช้สร้างไอคอน/ภาพเซลล์ให้หน้าตาและสีตรงกับไฟล์) -> Promise<dataURL>
// opts: { only: id ชิ้นเดียว | null = ทั้งเซลล์, sil: true = ภาพเงา, size: px, dir: [x,y,z], fill: สัดส่วนกรอบ }
let snapR = null;
function snapshot(type, opts) {
  opts = opts || {};
  return loadModel(type).then((gltf) => {
    const size = opts.size || 512;
    if (!snapR) {
      snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      snapR.outputColorSpace = THREE.SRGBColorSpace; snapR.toneMapping = THREE.NeutralToneMapping;
    }
    snapR.setPixelRatio(1); snapR.setSize(size, size, false);
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(snapR);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = ENV_INTENSITY;
    const sun = new THREE.DirectionalLight(0xffffff, SUN); sun.position.set(2, 3, 2); scene.add(sun);
    const model = gltf.scene.clone(true);
    const tissue = model.getObjectByName('Tissue'); if (tissue) tissue.visible = false;
    scene.add(model); model.updateMatrixWorld(true);
    const root = model.getObjectByName(ROOT[type]) || model;
    let target = root;
    const sil = new THREE.MeshStandardMaterial({ color: SIL_COLOR, emissive: SIL_GLOW, emissiveIntensity: 0.35, roughness: 0.9, metalness: 0, envMapIntensity: 0.25 });
    if (opts.only) {
      target = model.getObjectByName(opts.member || NODES[type][opts.only]);
      if (!target) throw new Error('no part ' + opts.only);
      const keep = new Set(); target.traverse((o) => keep.add(o));
      model.traverse((o) => { if (o.isMesh && !keep.has(o)) o.visible = false; });
    }
    if (opts.sil) target.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => { const c = sil.clone(); c.side = m.side; if (m.transparent) { c.transparent = true; c.opacity = Math.min(0.85, Math.max(0.45, m.opacity * 1.6)); c.depthWrite = false; } return c; };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    // ไอคอน: วัสดุโปร่งใสเข้มขึ้นให้มองเห็นรูปทรงบนพื้นสี
    if (opts.boost && !opts.sil) target.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => { if (!m.transparent) return m; const c = m.clone(); c.opacity = Math.max(opts.boost, m.opacity); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    const box = new THREE.Box3();
    target.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
    let c = box.getCenter(new THREE.Vector3()), R = box.getSize(new THREE.Vector3()).length() / 2;
    if (opts.zoom) { // ซูมเข้าบางส่วน (เช่น ไรโบโซมที่กระจายทั้งเซลล์) รอบจุดยอดจริง
      let m = null; target.traverse((o) => { if (!m && o.isMesh) m = o; });
      const pos = m.geometry.attributes.position;
      c = new THREE.Vector3().fromBufferAttribute(pos, Math.floor(pos.count * (opts.zoomAt || 0.5))).applyMatrix4(m.matrixWorld);
      R *= opts.zoom;
    }
    const cam = new THREE.PerspectiveCamera(30, 1, R * 0.05, R * 30);
    const dir = new THREE.Vector3().fromArray(opts.dir || [0.0, 0.8, 1.0]).normalize();
    cam.position.copy(c).add(dir.multiplyScalar(R / Math.sin(THREE.MathUtils.degToRad(15)) * (opts.fill || 0.98)));
    cam.lookAt(c);
    snapR.setClearColor(0x000000, 0);
    snapR.render(scene, cam);
    const url = snapR.domElement.toDataURL(opts.mime || 'image/png');
    pm.dispose(); sil.dispose();
    return url;
  });
}

window.Viewer3D = { supported, mount, preload: loadModel, snapshot };
