// รวม three.js + ตัวแสดงเซลล์ 3D เป็นไฟล์เดียว: src3d/viewer.js -> vendor/viewer3d.js
// ใช้: npm install (ครั้งแรก) แล้ว npm run build:3d
const path = require('path');
const root = path.join(__dirname, '..');
require('esbuild').build({
  entryPoints: [path.join(root, 'src3d', 'viewer.js')],
  outfile: path.join(root, 'vendor', 'viewer3d.js'),
  bundle: true, minify: true, format: 'iife', target: 'es2019', legalComments: 'none'
}).then(() => {
  const s = require('fs').statSync(path.join(root, 'vendor', 'viewer3d.js')).size;
  console.log('built vendor/viewer3d.js', (s / 1024).toFixed(0) + ' KB');
}).catch(() => process.exit(1));
