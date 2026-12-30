/*
 * Cell Card – โหมดเปรียบเทียบเซลล์พืชกับเซลล์สัตว์ (เนื้อหา + ตรรกะล้วน ไม่แตะ DOM)
 * ใช้ได้ทั้งในเบราว์เซอร์ (window.CellCompare) และ Node (module.exports) เพื่อทดสอบ
 *
 * 3 ด่าน
 *   sort : ลากการ์ดส่วนประกอบลงกลุ่ม "เซลล์พืชเท่านั้น / มีทั้งสองเซลล์ / เซลล์สัตว์เท่านั้น"
 *   tf   : ลากข้อความลงช่อง "จริง / ไม่จริง" (ตอบได้ครั้งเดียว)
 *   pick : คำถามความแตกต่าง ลากการ์ดคำตอบ 1 ใบจาก 4 ใบ (มีข้อที่ดูภาพแล้วตอบ และข้อที่เลือกคำตอบเป็นภาพ)
 * คะแนนข้อละ 1 ไม่หักคะแนนเมื่อตอบผิดก่อนถูก • ตอบได้: sort 2 ครั้ง, tf 1 ครั้ง, pick 3 ครั้ง ครบแล้วยังผิด = 0 และเฉลย
 */
(function (global) {
  'use strict';

  var MAX_TRIES = 3;
  var TRIES = { sort: 2, tf: 1, pick: 3 };
  // ดาวนับจากจำนวนครั้งที่ตอบผิด: เล่นจบ = 1 ดาว, ผิดไม่เกิน [0] = 2 ดาว, ผิดไม่เกิน [1] = 3 ดาว
  var STAR_LIMITS = [8, 4];
  function starsFor(wrong) { return wrong <= STAR_LIMITS[1] ? 3 : wrong <= STAR_LIMITS[0] ? 2 : 1; }
  var BINS = {
    plant: { key: 'plant', label: 'เซลล์พืชเท่านั้น', emoji: '🌿' },
    both: { key: 'both', label: 'มีทั้งสองเซลล์', emoji: '🤝' },
    animal: { key: 'animal', label: 'เซลล์สัตว์เท่านั้น', emoji: '🐾' }
  };

  // icon = ชื่อไฟล์ภาพใน img/3d (เรนเดอร์จากโมเดล 3 มิติ)
  var ITEMS = [
    { id: 'cellwall', name: 'ผนังเซลล์', group: 'plant', icon: 'plant-cellwall', why: 'ผนังเซลล์มีเฉพาะในเซลล์พืช ช่วยให้เซลล์แข็งแรงและคงรูปร่าง เซลล์สัตว์มีเพียงเยื่อหุ้มเซลล์' },
    { id: 'chloroplast', name: 'คลอโรพลาสต์', group: 'plant', icon: 'plant-chloroplast', why: 'คลอโรพลาสต์มีเฉพาะในเซลล์พืช (ส่วนที่มีสีเขียว) ใช้สังเคราะห์ด้วยแสง เซลล์สัตว์ไม่มี' },
    { id: 'vacuole', name: 'แวคิวโอลขนาดใหญ่', group: 'plant', icon: 'plant-vacuole', why: 'เซลล์พืชมีแวคิวโอลขนาดใหญ่ ส่วนเซลล์สัตว์มีแวคิวโอลขนาดเล็กหรือไม่มีเลย' },
    { id: 'centriole', name: 'เซนทริโอล', group: 'animal', icon: 'animal-centriole', why: 'เซนทริโอลพบในเซลล์สัตว์ ช่วยในการแบ่งเซลล์ แต่ไม่พบในเซลล์พืชชั้นสูง' },
    { id: 'nucleus', name: 'นิวเคลียส', group: 'both', icon: 'plant-nucleus', why: 'นิวเคลียสพบทั้งในเซลล์พืชและเซลล์สัตว์ ทำหน้าที่ควบคุมการทำงานของเซลล์' },
    { id: 'membrane', name: 'เยื่อหุ้มเซลล์', group: 'both', icon: 'animal-membrane', why: 'เยื่อหุ้มเซลล์พบทั้งสองเซลล์ ควบคุมการผ่านเข้าออกของสาร' },
    { id: 'cytoplasm', name: 'ไซโทพลาซึม', group: 'both', icon: 'animal-cytoplasm', why: 'ไซโทพลาซึมพบทั้งสองเซลล์ เป็นของเหลวที่มีออร์แกเนลล์ต่าง ๆ อยู่' },
    { id: 'mitochondria', name: 'ไมโทคอนเดรีย', group: 'both', icon: 'plant-mitochondria', why: 'ไมโทคอนเดรียพบทั้งสองเซลล์ เป็นแหล่งสร้างพลังงาน แม้เซลล์พืชจะมีคลอโรพลาสต์ก็ยังต้องใช้' },
    { id: 'ribosome', name: 'ไรโบโซม', group: 'both', icon: 'plant-ribosome', why: 'ไรโบโซมพบทั้งสองเซลล์ ใช้สังเคราะห์โปรตีน' },
    { id: 'er', name: 'ร่างแหเอนโดพลาซึม', group: 'both', icon: 'animal-er', why: 'ร่างแหเอนโดพลาซึมพบทั้งสองเซลล์ ช่วยลำเลียงและสังเคราะห์สาร' },
    { id: 'golgi', name: 'กอลจิบอดี', group: 'both', icon: 'plant-golgi', why: 'กอลจิบอดีพบทั้งสองเซลล์ ดัดแปลงและบรรจุสารก่อนส่งออก' }
  ];

  var TF = [
    { id: 'tf-wall-animal', text: 'เซลล์สัตว์มีผนังเซลล์', answer: false, why: 'ผนังเซลล์มีเฉพาะในเซลล์พืช เซลล์สัตว์มีเพียงเยื่อหุ้มเซลล์' },
    { id: 'tf-membrane-both', text: 'ทั้งเซลล์พืชและเซลล์สัตว์มีเยื่อหุ้มเซลล์', answer: true, why: 'เยื่อหุ้มเซลล์พบในทั้งสองเซลล์ (เซลล์พืชมีผนังเซลล์อยู่ด้านนอกอีกชั้น)' },
    { id: 'tf-chloro-plant', text: 'เซลล์พืชที่มีสีเขียวมีคลอโรพลาสต์ จึงสร้างอาหารเองได้', answer: true, why: 'คลอโรพลาสต์มีคลอโรฟิลล์ ใช้สังเคราะห์ด้วยแสงเพื่อสร้างอาหาร' },
    { id: 'tf-chloro-animal', text: 'เซลล์สัตว์มีคลอโรพลาสต์', answer: false, why: 'เซลล์สัตว์ไม่มีคลอโรพลาสต์ จึงสร้างอาหารเองไม่ได้' },
    { id: 'tf-shape-plant', text: 'เซลล์พืชมีรูปร่างค่อนข้างเป็นเหลี่ยม เพราะมีผนังเซลล์', answer: true, why: 'ผนังเซลล์ที่แข็งแรงทำให้เซลล์พืชคงรูปร่างเป็นเหลี่ยม' },
    { id: 'tf-shape-animal', text: 'เซลล์สัตว์ส่วนใหญ่มีรูปร่างค่อนข้างกลม', answer: true, why: 'เซลล์สัตว์ไม่มีผนังเซลล์ รูปร่างจึงค่อนข้างกลมและเปลี่ยนแปลงได้' },
    { id: 'tf-mito-animal-only', text: 'ไมโทคอนเดรียพบเฉพาะในเซลล์สัตว์', answer: false, why: 'ไมโทคอนเดรียพบทั้งในเซลล์พืชและเซลล์สัตว์' },
    { id: 'tf-vacuole-size', text: 'แวคิวโอลของเซลล์พืชมักมีขนาดใหญ่กว่าของเซลล์สัตว์', answer: true, why: 'เซลล์พืชมีแวคิวโอลขนาดใหญ่ ส่วนเซลล์สัตว์มีขนาดเล็กหรือไม่มี' },
    { id: 'tf-nucleus-plant', text: 'เซลล์พืชไม่มีนิวเคลียส', answer: false, why: 'เซลล์พืชมีนิวเคลียสเช่นเดียวกับเซลล์สัตว์' },
    { id: 'tf-centriole', text: 'เซนทริโอลพบในเซลล์สัตว์ แต่ไม่พบในเซลล์พืชชั้นสูง', answer: true, why: 'เซนทริโอลช่วยในการแบ่งเซลล์ของเซลล์สัตว์' },
    { id: 'tf-plant-no-mito', text: 'เซลล์พืชไม่ต้องมีไมโทคอนเดรีย เพราะมีคลอโรพลาสต์แล้ว', answer: false, why: 'คลอโรพลาสต์สร้างอาหาร ส่วนไมโทคอนเดรียสลายอาหารให้เป็นพลังงาน เซลล์พืชจึงต้องมีทั้งสองอย่าง' },
    { id: 'tf-ribosome-both', text: 'ไรโบโซมพบได้ทั้งในเซลล์พืชและเซลล์สัตว์', answer: true, why: 'ทุกเซลล์ต้องสังเคราะห์โปรตีน จึงมีไรโบโซม' }
  ];

  // answer = ลำดับการ์ดที่ถูกใน cards
  var PICK = [
    { id: 'pk-shape', q: 'ส่วนใดทำให้เซลล์พืชคงรูปร่างเป็นเหลี่ยม แต่เซลล์สัตว์ไม่มี?', cards: ['ผนังเซลล์', 'เยื่อหุ้มเซลล์', 'ไซโทพลาซึม', 'นิวเคลียส'], answer: 0, why: 'ผนังเซลล์แข็งแรง ช่วยค้ำจุนให้เซลล์พืชคงรูปร่าง' },
    { id: 'pk-food', q: 'ส่วนใดทำให้เซลล์พืชสร้างอาหารเองได้ แต่เซลล์สัตว์ไม่มี?', cards: ['คลอโรพลาสต์', 'ไมโทคอนเดรีย', 'ไรโบโซม', 'กอลจิบอดี'], answer: 0, why: 'คลอโรพลาสต์ใช้สังเคราะห์ด้วยแสง เซลล์สัตว์ไม่มีจึงต้องกินอาหาร' },
    { id: 'pk-centriole', q: 'ส่วนใดพบในเซลล์สัตว์ แต่ไม่พบในเซลล์พืชชั้นสูง?', cards: ['เซนทริโอล', 'ผนังเซลล์', 'คลอโรพลาสต์', 'นิวเคลียส'], answer: 0, why: 'เซนทริโอลพบในเซลล์สัตว์ ช่วยในการแบ่งเซลล์' },
    { id: 'pk-energy', q: 'ส่วนใดพบทั้งในเซลล์พืชและเซลล์สัตว์ และเป็นแหล่งสร้างพลังงานของเซลล์?', cards: ['ไมโทคอนเดรีย', 'คลอโรพลาสต์', 'แวคิวโอลขนาดใหญ่', 'ผนังเซลล์'], answer: 0, why: 'ไมโทคอนเดรียสร้างพลังงานจากการหายใจระดับเซลล์ พบในทั้งสองเซลล์' },
    { id: 'pk-vacuole', q: 'ส่วนใดในเซลล์พืชมักมีขนาดใหญ่มาก ใช้เก็บน้ำและช่วยให้เซลล์เต่ง?', cards: ['แวคิวโอล', 'นิวเคลียส', 'คลอโรพลาสต์', 'กอลจิบอดี'], answer: 0, why: 'แวคิวโอลขนาดใหญ่เก็บน้ำและสาร ช่วยรักษาแรงดันเต่งของเซลล์พืช' },
    { id: 'pk-same', q: 'ข้อใดเป็นส่วนประกอบที่เซลล์พืชและเซลล์สัตว์ "มีเหมือนกัน"?', cards: ['นิวเคลียส', 'ผนังเซลล์', 'คลอโรพลาสต์', 'เซนทริโอล'], answer: 0, why: 'นิวเคลียสพบในทั้งสองเซลล์ ส่วนตัวเลือกอื่นพบเพียงชนิดเดียว' },
    { id: 'pk-microscope', q: 'ส่องกล้องจุลทรรศน์แล้วเห็นเซลล์รูปร่างค่อนข้างกลม ไม่มีผนังเซลล์และไม่มีคลอโรพลาสต์ น่าจะเป็นเซลล์อะไร?', cards: ['เซลล์สัตว์', 'เซลล์พืช', 'เซลล์ใบไม้', 'เซลล์สาหร่าย'], answer: 0, why: 'ไม่มีผนังเซลล์และคลอโรพลาสต์ เป็นลักษณะของเซลล์สัตว์' },
    // ดูภาพแล้วตอบ: img = ภาพในโจทย์ (ชื่อไฟล์ใน img/3d), imgName = ชื่อภาพ แสดงในรายการข้อที่ผิดหลังตอบแล้วเท่านั้น
    { id: 'pi-plant', kind: 'look', img: 'cell-plant', imgName: 'เซลล์พืช', q: 'รู้ได้อย่างไรว่าภาพนี้คือเซลล์พืช?', cards: ['มีผนังเซลล์และคลอโรพลาสต์', 'มีนิวเคลียส', 'มีไมโทคอนเดรีย', 'มีเยื่อหุ้มเซลล์'], answer: 0, why: 'ผนังเซลล์และคลอโรพลาสต์พบในเซลล์พืช แต่ไม่พบในเซลล์สัตว์ ส่วนข้ออื่นพบในทั้งสองเซลล์' },
    { id: 'pi-animal', kind: 'look', img: 'cell-animal', imgName: 'เซลล์สัตว์', q: 'ภาพนี้คือเซลล์อะไร สังเกตจากอะไร?', cards: ['เซลล์สัตว์ ไม่มีผนังเซลล์', 'เซลล์พืช มีผนังเซลล์', 'เซลล์สัตว์ มีคลอโรพลาสต์', 'เซลล์พืช ไม่มีนิวเคลียส'], answer: 0, why: 'เซลล์สัตว์มีเยื่อหุ้มเซลล์อยู่นอกสุด ไม่มีผนังเซลล์ รูปร่างจึงค่อนข้างกลม' },
    { id: 'pi-chloroplast', kind: 'look', img: 'plant-chloroplast', imgName: 'คลอโรพลาสต์', q: 'ส่วนนี้พบเฉพาะในเซลล์พืช ทำหน้าที่อะไร?', cards: ['สร้างอาหารโดยใช้แสง', 'ควบคุมเซลล์', 'เก็บน้ำและสารต่าง ๆ', 'ช่วยในการแบ่งเซลล์'], answer: 0, why: 'ภาพนี้คือคลอโรพลาสต์ ใช้พลังงานแสงสร้างอาหารให้เซลล์พืช' },
    { id: 'pi-mitochondria', kind: 'look', img: 'plant-mitochondria', imgName: 'ไมโทคอนเดรีย', q: 'ส่วนในภาพพบในเซลล์แบบไหน?', cards: ['ทั้งเซลล์พืชและเซลล์สัตว์', 'เซลล์พืชเท่านั้น', 'เซลล์สัตว์เท่านั้น', 'ไม่พบในทั้งสองเซลล์'], answer: 0, why: 'ภาพนี้คือไมโทคอนเดรีย สร้างพลังงานให้เซลล์ จึงพบในทั้งสองเซลล์' },
    // เลือกคำตอบเป็นภาพ: imgs = ภาพของการ์ดแต่ละใบ, cards = ชื่อที่เฉลยหลังตอบ
    { id: 'pc-green', kind: 'choose', q: 'ภาพใดคือส่วนที่ทำให้เซลล์พืชมีสีเขียว?', cards: ['คลอโรพลาสต์', 'แวคิวโอล', 'ไมโทคอนเดรีย', 'กอลจิบอดี'], imgs: ['plant-chloroplast', 'plant-vacuole', 'plant-mitochondria', 'plant-golgi'], answer: 0, why: 'คลอโรพลาสต์มีสารสีเขียวชื่อคลอโรฟิลล์ พบในเซลล์พืช ไม่พบในเซลล์สัตว์' },
    { id: 'pc-centriole', kind: 'choose', q: 'ภาพใดพบในเซลล์สัตว์ แต่ไม่พบในเซลล์พืชชั้นสูง?', cards: ['เซนทริโอล', 'นิวเคลียส', 'ไมโทคอนเดรีย', 'ไรโบโซม'], imgs: ['animal-centriole', 'animal-nucleus', 'animal-mitochondria', 'animal-ribosome'], answer: 0, why: 'เซนทริโอลเป็นท่อเล็ก ๆ เรียงตัวกัน พบในเซลล์สัตว์ ช่วยในการแบ่งเซลล์' },
    { id: 'pc-both', kind: 'choose', q: 'ภาพใดควบคุมการทำงานของเซลล์ และพบในทั้งสองเซลล์?', cards: ['นิวเคลียส', 'คลอโรพลาสต์', 'เซนทริโอล', 'ผนังเซลล์'], imgs: ['animal-nucleus', 'plant-chloroplast', 'animal-centriole', 'plant-cellwall'], answer: 0, why: 'นิวเคลียสเป็นศูนย์ควบคุมของเซลล์ พบในทั้งสองเซลล์' },
    { id: 'pc-wall', kind: 'choose', q: 'ภาพใดทำให้เซลล์พืชแข็งแรงและคงรูป แต่ไม่พบในเซลล์สัตว์?', cards: ['ผนังเซลล์', 'ร่างแหเอนโดพลาซึม', 'นิวเคลียส', 'กอลจิบอดี'], imgs: ['plant-cellwall', 'plant-er', 'plant-nucleus', 'plant-golgi'], answer: 0, why: 'ผนังเซลล์อยู่นอกสุดของเซลล์พืช แข็งแรงและช่วยคงรูปร่าง เซลล์สัตว์ไม่มี' }
  ];

  // ตารางสรุปความแตกต่าง (แสดงในหน้าผลสรุป)
  var TABLE = [
    ['รูปร่าง', 'ค่อนข้างเป็นเหลี่ยม คงรูป', 'ค่อนข้างกลม เปลี่ยนแปลงได้'],
    ['ผนังเซลล์', '✔ มี', '✘ ไม่มี'],
    ['คลอโรพลาสต์', '✔ มี (สร้างอาหารเองได้)', '✘ ไม่มี'],
    ['แวคิวโอล', 'ขนาดใหญ่', 'ขนาดเล็กหรือไม่มี'],
    ['เซนทริโอล', '✘ ไม่พบในพืชชั้นสูง', '✔ มี'],
    ['เยื่อหุ้มเซลล์ นิวเคลียส ไซโทพลาซึม ไมโทคอนเดรีย ไรโบโซม ร่างแหเอนโดพลาซึม กอลจิบอดี', '✔ มี', '✔ มี']
  ];

  var COUNTS = { sort: 8, tf: 6, pick: 4 };
  var ROUNDS = [
    { type: 'sort', title: 'แยกกลุ่มส่วนประกอบ', hint: 'ลากการ์ดแต่ละใบลงกลุ่มที่ถูกต้อง' },
    { type: 'tf', title: 'จริงหรือไม่จริง?', hint: 'ลากข้อความลงช่อง "จริง" หรือ "ไม่จริง" (ตอบได้ครั้งเดียว)' },
    { type: 'pick', title: 'ตอบคำถามความแตกต่าง', hint: 'ลากการ์ดคำตอบที่ถูกต้องลงช่อง' }
  ];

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
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function item(ref) { return { ref: ref, wrongs: 0, status: 'open', score: 0, entries: [] }; }

  /* ---------------- game ---------------- */
  function newCompare(opts) {
    opts = opts || {};
    var seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9), rng = mulberry32(seed);
    // แยกกลุ่ม: ชิ้นเฉพาะพืช/สัตว์ทุกชิ้น + ชิ้นที่มีทั้งสองสุ่มให้ครบจำนวน
    var only = ITEMS.filter(function (x) { return x.group !== 'both'; });
    var both = shuffle(ITEMS.filter(function (x) { return x.group === 'both'; }), rng).slice(0, COUNTS.sort - only.length);
    var sortRefs = shuffle(only.concat(both), rng).map(function (x) { return x.id; });
    // จริง/ไม่จริง: มีทั้งข้อจริงและไม่จริงอย่างน้อย 2 ข้อ
    var tfT = shuffle(TF.filter(function (x) { return x.answer; }), rng), tfF = shuffle(TF.filter(function (x) { return !x.answer; }), rng);
    var nF = Math.min(tfF.length, 2 + Math.floor(rng() * (COUNTS.tf - 3)));
    var tfRefs = shuffle(tfF.slice(0, nF).concat(tfT.slice(0, COUNTS.tf - nF)), rng).map(function (x) { return x.id; });
    // ถามตอบ: ดูภาพแล้วตอบ 1 ข้อ + เลือกคำตอบเป็นภาพ 1 ข้อ ที่เหลือเป็นข้อความ สุ่มลำดับการ์ด
    var kind = function (k) { return shuffle(PICK.filter(function (x) { return x.kind === k; }), rng); };
    var look = kind('look').slice(0, 1), choose = kind('choose').slice(0, 1), text = kind(undefined).slice(0, COUNTS.pick - 2);
    var pickRefs = shuffle(look.concat(choose, text), rng).map(function (x) {
      return { id: x.id, order: shuffle([0, 1, 2, 3], rng) };
    });
    return {
      kind: 'compare', id: 'cc-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7), seed: seed,
      startedAt: opts.now || Date.now(), endedAt: null, finished: false, round: 0,
      rounds: [
        { type: 'sort', items: sortRefs.map(item) },
        { type: 'tf', items: tfRefs.map(item) },
        { type: 'pick', items: pickRefs.map(function (p) { var it = item(p.id); it.order = p.order; return it; }) }
      ]
    };
  }

  function def(type, ref) { return byId(type === 'sort' ? ITEMS : type === 'tf' ? TF : PICK, ref); }

  function correctValue(type, d) {
    if (type === 'sort') return d.group;
    if (type === 'tf') return d.answer;
    return d.answer;
  }
  function valueText(type, d, v) {
    if (type === 'sort') return BINS[v] ? BINS[v].label : String(v);
    if (type === 'tf') return v ? 'จริง' : 'ไม่จริง';
    return d.cards[v];
  }

  // ส่งคำตอบของข้อ i ในด่าน r: sort -> 'plant'|'both'|'animal', tf -> true|false, pick -> ลำดับการ์ดเดิม (0-3)
  function answer(game, r, i, value, now) {
    var round = game.rounds[r], it = round && round.items[i];
    if (!it || it.status !== 'open') return null;
    var d = def(round.type, it.ref);
    var ok = value === correctValue(round.type, d);
    it.entries.push({ value: valueText(round.type, d, value), correct: ok });
    var out;
    if (ok) {
      it.status = 'correct'; it.score = 1;
      out = { result: 'correct', score: it.score };
    } else {
      it.wrongs++;
      if (it.wrongs >= TRIES[round.type]) {
        it.status = 'failed'; it.score = 0;
        out = { result: 'failed', answer: valueText(round.type, d, correctValue(round.type, d)) };
      } else {
        out = { result: 'wrong', triesLeft: TRIES[round.type] - it.wrongs };
      }
    }
    out.why = d.why;
    out.roundDone = round.items.every(function (x) { return x.status !== 'open'; });
    if (out.roundDone && r === game.rounds.length - 1) { game.finished = true; game.endedAt = now || Date.now(); }
    out.gameFinished = game.finished;
    return out;
  }

  function score(game) {
    var earned = 0, max = 0;
    game.rounds.forEach(function (rd) { rd.items.forEach(function (x) { earned += x.score; max += 1; }); });
    return { earned: earned, max: max, percent: max ? Math.round(earned / max * 1000) / 10 : 0 };
  }

  function result(game) {
    var sc = score(game), wrong = 0;
    var rounds = game.rounds.map(function (rd, ri) {
      var items = rd.items.map(function (x) {
        var d = def(rd.type, x.ref);
        wrong += x.wrongs;
        return {
          id: x.ref,
          prompt: rd.type === 'sort' ? d.name : rd.type === 'tf' ? d.text : d.q + (d.imgName && x.status !== 'open' ? ' (ภาพ' + d.imgName + ')' : ''),
          answer: valueText(rd.type, d, correctValue(rd.type, d)),
          status: x.status, score: x.score, wrongCount: x.wrongs,
          entries: x.entries.map(function (e) { return { value: e.value, correct: e.correct }; }),
          why: d.why
        };
      });
      var e = items.reduce(function (s, x) { return s + x.score; }, 0);
      return { type: rd.type, title: ROUNDS[ri].title, score: e, max: items.length, items: items };
    });
    return {
      schema: 'cell-mystery/compare-result@1',
      gameId: game.id, mode: 'compare', modeLabel: 'เปรียบเทียบเซลล์พืชกับเซลล์สัตว์',
      startedAt: new Date(game.startedAt).toISOString(),
      endedAt: game.endedAt ? new Date(game.endedAt).toISOString() : null,
      finished: game.finished, score: sc, totalWrong: wrong, stars: game.finished ? starsFor(wrong) : 0, rounds: rounds
    };
  }

  var api = {
    MAX_TRIES: MAX_TRIES, TRIES: TRIES, STAR_LIMITS: STAR_LIMITS, starsFor: starsFor, BINS: BINS, ITEMS: ITEMS, TF: TF, PICK: PICK, TABLE: TABLE, ROUNDS: ROUNDS, COUNTS: COUNTS,
    newCompare: newCompare, def: def, answer: answer, score: score, result: result
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CellCompare = api;
})(typeof window !== 'undefined' ? window : globalThis);
