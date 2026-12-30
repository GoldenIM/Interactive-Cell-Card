// ห่อโมเดล models/*.glb เป็นสคริปต์ models/*.js เพื่อให้ 3 มิติขึ้นเมื่อดับเบิลคลิกเปิด index.html (file://)
// ใช้: node tools/build-models.js   (รันใหม่ทุกครั้งที่เปลี่ยนไฟล์ .glb)
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'models');
for (const t of ['plant', 'animal']) {
  const b64 = fs.readFileSync(path.join(dir, t + '_cell.glb')).toString('base64');
  const out = path.join(dir, t + '_cell.js');
  fs.writeFileSync(out, '(window.CELL_MODELS = window.CELL_MODELS || {}).' + t + ' = "' + b64 + '";\n');
  console.log('built', out, (b64.length / 1024).toFixed(0) + ' KB');
}
