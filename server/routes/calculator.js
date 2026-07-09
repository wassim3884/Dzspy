const express = require("express");
const router = express.Router();
const { readDb, writeDb } = require("../db");
const wilayas = require("../wilayas");

// GET /api/calculator/wilayas — قائمة الولايات + التعرفة المسجلة لكل واحدة
router.get("/wilayas", (req, res) => {
  const db = readDb();
  const rates = db.settings.deliveryRates || {};
  const list = wilayas.map((name) => ({
    name,
    home: rates[name]?.home ?? rates.default.home,
    office: rates[name]?.office ?? rates.default.office
  }));
  res.json(list);
});

// PUT /api/calculator/wilayas/:name — تحديث تعرفة ولاية معينة (المستخدم يعدلها حسب شركة التوصيل الفعلية)
router.put("/wilayas/:name", (req, res) => {
  const db = readDb();
  const { name } = req.params;
  const { home, office } = req.body || {};
  db.settings.deliveryRates[name] = {
    home: Number(home) || 0,
    office: Number(office) || 0
  };
  writeDb(db);
  res.json({ ok: true });
});

// POST /api/calculator/profit
// يحسب الربح الصافي بعد خصم تكلفة المنتج + التوصيل + نسبة الإرجاع المتوقعة
router.post("/profit", (req, res) => {
  const db = readDb();
  const {
    costPrice = 0,
    sellPrice = 0,
    wilaya,
    deliveryType = "home", // home | office
    returnRatePercent = 0, // نسبة الطلبات المرتجعة (شائعة في البيع بالدفع عند الاستلام بالجزائر)
    otherCosts = 0
  } = req.body || {};

  const rates = db.settings.deliveryRates || {};
  const wRate = (wilaya && rates[wilaya]) || rates.default;
  const deliveryCost = deliveryType === "office" ? wRate.office : wRate.home;

  const revenue = Number(sellPrice);
  const cost = Number(costPrice) + Number(deliveryCost) + Number(otherCosts);
  const grossProfitPerOrder = revenue - cost;

  // تأثير نسبة الإرجاع: الطلبات المرتجعة تُفقد فيها تكلفة التوصيل ذهاباً (تقريب مبسّط)
  const returnRate = Math.min(Math.max(Number(returnRatePercent), 0), 100) / 100;
  const lossPerReturn = Number(deliveryCost) * 0.6; // تقدير: نسبة من تكلفة التوصيل تُفقد عند الإرجاع
  const expectedProfitPerOrder =
    grossProfitPerOrder * (1 - returnRate) - lossPerReturn * returnRate;

  res.json({
    revenue,
    costPrice: Number(costPrice),
    deliveryCost,
    otherCosts: Number(otherCosts),
    grossProfitPerOrder: Math.round(grossProfitPerOrder),
    returnRatePercent: Number(returnRatePercent),
    expectedProfitPerOrder: Math.round(expectedProfitPerOrder),
    marginPercent: revenue ? Math.round((grossProfitPerOrder / revenue) * 100) : 0
  });
});

module.exports = router;
