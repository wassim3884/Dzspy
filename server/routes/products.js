const express = require("express");
const router = express.Router();
const { readDb, writeDb, nextId } = require("../db");

// حساب "درجة الترند" للمنتج بناءً على معطيات يدخلها المستخدم
function computeScore(p) {
  const ads = Number(p.adsCount) || 0;         // عدد الإعلانات المرصودة له
  const demand = Number(p.demandScore) || 0;   // تقييم الطلب من 1 إلى 10
  const margin = Number(p.profitMargin) || 0;  // هامش الربح بالنسبة المئوية
  const competition = Number(p.competitionLevel) || 5; // مستوى المنافسة من 1(ضعيف) إلى 10(قوي)

  // صيغة بسيطة قابلة للتعديل: كثرة الإعلانات + الطلب + الربح، وتُخصم منها المنافسة الشديدة
  const score =
    Math.min(ads, 50) * 1.2 +
    demand * 6 +
    margin * 1.5 -
    competition * 2;

  return Math.max(0, Math.round(score));
}

// GET /api/products — قائمة كل المنتجات مرتبة حسب درجة الترند
router.get("/", (req, res) => {
  const db = readDb();
  const list = db.products
    .map((p) => ({ ...p, score: computeScore(p) }))
    .sort((a, b) => b.score - a.score);
  res.json(list);
});

// POST /api/products — إضافة منتج جديد يدوياً أو من نتيجة تحليل متجر
router.post("/", (req, res) => {
  const db = readDb();
  const body = req.body || {};
  if (!body.name) return res.status(400).json({ error: "اسم المنتج مطلوب" });

  const product = {
    id: nextId(db.products),
    name: body.name,
    image: body.image || "",
    sourceUrl: body.sourceUrl || "",
    costPrice: Number(body.costPrice) || 0,
    sellPrice: Number(body.sellPrice) || 0,
    adsCount: Number(body.adsCount) || 0,
    demandScore: Number(body.demandScore) || 5,
    competitionLevel: Number(body.competitionLevel) || 5,
    profitMargin: body.sellPrice && body.costPrice
      ? Math.round(((body.sellPrice - body.costPrice) / body.sellPrice) * 100)
      : Number(body.profitMargin) || 0,
    notes: body.notes || "",
    createdAt: new Date().toISOString()
  };
  db.products.push(product);
  writeDb(db);
  res.json({ ...product, score: computeScore(product) });
});

// PUT /api/products/:id — تعديل منتج
router.put("/:id", (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) return res.status(404).json({ error: "غير موجود" });

  db.products[idx] = { ...db.products[idx], ...req.body, id };
  writeDb(db);
  res.json({ ...db.products[idx], score: computeScore(db.products[idx]) });
});

// DELETE /api/products/:id
router.delete("/:id", (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  db.products = db.products.filter((p) => p.id !== id);
  writeDb(db);
  res.json({ ok: true });
});

module.exports = router;
