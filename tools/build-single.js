// รวมทุกไฟล์เป็น HTML ไฟล์เดียว (สำหรับอัปโหลดเข้า MLM ที่รับไฟล์เดียว)
// ใช้: node tools/build-single.js   -> dist/cell-mystery.html
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
  '<style>\n' + fs.readFileSync(path.join(root, href), 'utf8') + '\n</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) =>
  '<script>\n' + fs.readFileSync(path.join(root, src), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>');

// ฝังโมเดล 3D เป็น base64 (เปิดจากไฟล์เดียวหรือ file:// ได้ ไม่ต้อง fetch)
const models = {};
for (const t of ['plant', 'animal']) {
  const f = path.join(root, 'models', t + '_cell.glb');
  if (fs.existsSync(f)) models[t] = fs.readFileSync(f).toString('base64');
}
// ภาพไอคอน/ภาพเซลล์ที่เรนเดอร์จากโมเดล (img/3d/*.webp) ฝังเป็น data URI
const images = {};
const imgDir = path.join(root, 'img', '3d');
if (fs.existsSync(imgDir)) for (const f of fs.readdirSync(imgDir)) {
  if (f.endsWith('.webp')) images[f.slice(0, -5)] = 'data:image/webp;base64,' + fs.readFileSync(path.join(imgDir, f)).toString('base64');
}
html = html.replace('<script>\n', () => '<script>window.CELL_MODELS = ' + JSON.stringify(models) + ';\nwindow.CELL_IMAGES = ' + JSON.stringify(images) + ';</script>\n<script>\n');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'cell-mystery.html');
fs.writeFileSync(out, html);
console.log('built', out, (html.length / 1024).toFixed(1) + ' KB');
