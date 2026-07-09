const express = require("express");
const router = express.Router();
const { readDb, writeDb, nextId } = require("../db");

// GET /api/ads
router.get("/", (req, res) => {
  const db = readDb();
  res.json(db.competitorAds.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

// POST /api/ads — حفظ إعلان منافس (يُلصق يدوياً من Facebook Ads Library)
router.post("/", (req, res) => {
  const db = readDb();
  const body = req.body || {};
  if (!body.adLibraryUrl && !body.productName) {
    return res.status(400).json({ error: "أدخل رابط الإعلان أو اسم المنتج على الأقل" });
  }
  const ad = {
    id: nextId(db.competitorAds),
    platform: body.platform || "facebook",
    productName: body.productName || "",
    pageName: body.pageName || "",
    adLibraryUrl: body.adLibraryUrl || "",
    estimatedReach: body.estimatedReach || "",
    startDate: body.startDate || "",
    notes: body.notes || "",
    createdAt: new Date().toISOString()
  };
  db.competitorAds.push(ad);
  writeDb(db);
  res.json(ad);
});

// DELETE /api/ads/:id
router.delete("/:id", (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  db.competitorAds = db.competitorAds.filter((a) => a.id !== id);
  writeDb(db);
  res.json({ ok: true });
});

// GET /api/ads/search-link?q=...&platform=facebook|tiktok|trends
// يبني رابط بحث جاهز للمنصة المطلوبة، مفلتر على الجزائر قدر الإمكان
router.get("/search-link", (req, res) => {
  const q = encodeURIComponent(req.query.q || "");
  const platform = req.query.platform || "facebook";

  const links = {
    facebook: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=DZ&q=${q}&media_type=all`,
    tiktok: `https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en?region=DZ&period=7&q=${q}`,
    trends: `https://trends.google.com/trends/explore?geo=DZ&q=${q}`
  };

  res.json({ link: links[platform] || links.facebook });
});

module.exports = router;
