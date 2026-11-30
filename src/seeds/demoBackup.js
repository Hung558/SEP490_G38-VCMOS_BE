require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { EJSON } = require('bson');

const SNAPSHOT_PATH = path.join(__dirname, 'demo-snapshot.ejson');

// Chụp toàn bộ dữ liệu hiện tại của DB (giữ nguyên ObjectId, Date...) vào file snapshot
const saveSnapshot = async () => {
  const db = mongoose.connection.db;
  const collections = (await db.listCollections().toArray()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const payload = {
    database: db.databaseName,
    savedAt: new Date().toISOString(),
    collections: {},
  };

  for (const col of collections) {
    const docs = await db.collection(col.name).find({}).toArray();
    payload.collections[col.name] = docs;
  }

  const serialized = EJSON.stringify(payload, { relaxed: false }, 2);
  fs.writeFileSync(SNAPSHOT_PATH, serialized, 'utf8');

  // Đọc kiểm tra lại ngay để chắc chắn file snapshot không bị lỗi định dạng
  const verified = EJSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
  const names = Object.keys(verified.collections || {});

  console.log(`\n[DEMO BACKUP] Đã sao lưu DB "${db.databaseName}" -> ${SNAPSHOT_PATH}`);
  console.log(`Tổng số bảng: ${names.length} | Dung lượng: ${(Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1)} KB\n`);
  for (const name of names) {
    console.log(`  - ${name.padEnd(24)}: ${verified.collections[name].length} bản ghi`);
  }
};

// Xóa toàn bộ dữ liệu rác phát sinh lúc demo và khôi phục nguyên trạng từ file snapshot
const restoreSnapshot = async () => {
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    throw new Error(`Không tìm thấy file backup tại: ${SNAPSHOT_PATH}`);
  }

  // Đọc & parse xong toàn bộ file backup TRƯỚC khi xóa bất kỳ dữ liệu nào trên DB
  const snapshot = EJSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
  if (!snapshot || !snapshot.collections || typeof snapshot.collections !== 'object') {
    throw new Error('File backup không đúng định dạng snapshot');
  }

  const db = mongoose.connection.db;
  const existingCols = await db.listCollections().toArray();
  const snapshotColNames = Object.keys(snapshot.collections);
  const allColNames = [...new Set([...existingCols.map((c) => c.name), ...snapshotColNames])].sort();

  console.log(
    `\n[DEMO RESTORE] Bắt đầu khôi phục DB "${db.databaseName}" về mốc ${snapshot.savedAt}...\n`
  );

  for (const name of allColNames) {
    const targetDocs = snapshot.collections[name] || [];
    const col = db.collection(name);
    const beforeCount = await col.countDocuments();

    await col.deleteMany({});
    if (targetDocs.length > 0) {
      await col.insertMany(targetDocs, { ordered: true });
    }

    console.log(
      `  - ${name.padEnd(24)}: ${String(beforeCount).padStart(3)} -> ${String(targetDocs.length).padStart(3)} bản ghi`
    );
  }

  console.log('\n[DEMO RESTORE] Khôi phục dữ liệu sạch thành công!');
};

const run = async () => {
  const mode = process.argv[2];
  if (!['save', 'restore'].includes(mode)) {
    console.error('Cách dùng: node src/seeds/demoBackup.js <save|restore>');
    process.exit(1);
  }

  if (!process.env.MONGO_URI) {
    console.error('Thiếu biến môi trường MONGO_URI trong file .env');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  try {
    if (mode === 'save') {
      await saveSnapshot();
    } else {
      await restoreSnapshot();
    }
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('[DEMO BACKUP ERROR]', err.message);
  process.exit(1);
});
