// قاعدة بيانات بسيطة تعتمد على ملف JSON — خفيفة وبدون تصريف أصلي (native build)
// مناسبة للانطلاق السريع، ويمكن لاحقاً استبدالها بـ PostgreSQL/MySQL عند التوسع

const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const DEFAULT_DATA = {
  products: [],      // المنتجات المحفوظة (يدوياً أو من تحليل متجر)
  competitorAds: [],  // إعلانات المنافسين المحفوظة من Facebook Ads Library
  stores: [],          // المتاجر التي تم تحليلها
  settings: {
    checkIntervalHours: 6, // كل قداش يفحص السيرفر المتاجر المتابَعة تلقائياً
    deliveryRates: {
      // تعرفة تقريبية لكل ولاية بالدينار الجزائري (يمكن تعديلها من الواجهة)
      // القيم الافتراضية تقريبية ويجب على المستخدم تحديثها حسب شركة التوصيل
      default: { home: 600, office: 400 }
    }
  }
};

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DATA, null, 2), "utf-8");
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_FILE, "utf-8");
  try {
    return JSON.parse(raw);
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_DATA));
  }
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function nextId(list) {
  return list.length ? Math.max(...list.map((x) => x.id)) + 1 : 1;
}

module.exports = { readDb, writeDb, nextId, DB_FILE };
