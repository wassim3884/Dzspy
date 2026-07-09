const express = require("express");
const router = express.Router();
const fetch = require("node-fetch");
const { readDb, writeDb, nextId } = require("../db");
const { discoverProductUrls, fetchProductPage } = require("../sitemapCrawler");

function cleanUrl(u) {
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  return u.replace(/\/+$/, "");
}

// يجلب كل منتجات متجر Shopify عبر نقطة الوصول العمومية /products.json
async function fetchShopifyProducts(base) {
  let allProducts = [];
  let page = 1;
  while (page <= 10) {
    // eslint-disable-next-line no-await-in-loop
    const r = await fetch(`${base}/products.json?limit=250&page=${page}`, {
      headers: { "User-Agent": "Mozilla/5.0 (DZSpy Store Analyzer)" },
      timeout: 15000
    });
    if (!r.ok) break;
    // eslint-disable-next-line no-await-in-loop
    const data = await r.json();
    const products = data.products || [];
    if (!products.length) break;
    allProducts = allProducts.concat(products);
    if (products.length < 250) break;
    page += 1;
  }
  return allProducts;
}

function simplify(base, p) {
  return {
    name: p.title,
    image: (p.images && p.images[0] && p.images[0].src) || "",
    sellPrice: p.variants && p.variants[0] ? Number(p.variants[0].price) : 0,
    handle: p.handle,
    sourceUrl: `${base}/products/${p.handle}`,
    tags: p.tags,
    createdAt: p.created_at
  };
}

// POST /api/stores/analyze  { url }
router.post("/analyze", async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: "الرابط مطلوب" });

  const base = cleanUrl(url);
  let raw;
  try {
    raw = await fetchShopifyProducts(base);
  } catch (e) {
    return res.status(502).json({
      error: "تعذّر الوصول للمتجر أو أنه غير مبني على Shopify. جرّب رابط المتجر الرئيسي فقط.",
      details: String(e.message || e)
    });
  }

  if (!raw.length) {
    return res.status(404).json({
      error: "لم يتم العثور على منتجات عبر /products.json — قد يكون المتجر غير Shopify أو خاص."
    });
  }

  const simplified = raw.map((p) => simplify(base, p));

  const db = readDb();
  let storeRecord = db.stores.find((s) => s.url === base);
  if (!storeRecord) {
    storeRecord = {
      id: nextId(db.stores),
      url: base,
      platform: "shopify",
      tracked: false,
      productsCount: simplified.length,
      knownHandles: simplified.map((p) => p.handle),
      analyzedAt: new Date().toISOString(),
      lastCheckedAt: new Date().toISOString()
    };
    db.stores.push(storeRecord);
  } else {
    storeRecord.productsCount = simplified.length;
    storeRecord.knownHandles = simplified.map((p) => p.handle);
    storeRecord.analyzedAt = new Date().toISOString();
    storeRecord.lastCheckedAt = new Date().toISOString();
  }
  writeDb(db);

  res.json({ store: storeRecord, products: simplified });
});

// GET /api/stores — قائمة المتاجر التي تم تحليلها سابقاً
router.get("/", (req, res) => {
  const db = readDb();
  res.json(db.stores.sort((a, b) => new Date(b.analyzedAt) - new Date(a.analyzedAt)));
});

// PUT /api/stores/:id/track  { tracked: true|false }
// تفعيل/إيقاف التتبع التلقائي لمتجر — عند التفعيل سيفحصه السيرفر دورياً ويكتشف منتجاته الجديدة تلقائياً
router.put("/:id/track", (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  const store = db.stores.find((s) => s.id === id);
  if (!store) return res.status(404).json({ error: "المتجر غير موجود" });
  store.tracked = !!(req.body || {}).tracked;
  writeDb(db);
  res.json(store);
});

// POST /api/stores/check-now — يشغّل دورة فحص فورية لكل المتاجر المتابَعة (بدون انتظار الموعد الدوري)
router.post("/check-now", async (req, res) => {
  const { runCheckCycle } = require("../scheduler");
  try {
    await runCheckCycle();
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// DELETE /api/stores/:id
router.delete("/:id", (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  db.stores = db.stores.filter((s) => s.id !== id);
  writeDb(db);
  res.json({ ok: true });
});

// يجلب المنتجات "الأكثر مبيعاً" فعلياً باستخدام ميزة Shopify الرسمية والموثّقة:
// إضافة ?sort_by=best-selling لرابط أي مجموعة (collection) يرجع المنتجات مرتبة حسب
// خوارزمية المبيعات الداخلية لـ Shopify نفسها (موثّق في shopify.dev/docs/api/liquid/filters/sort_by)
async function fetchBestSellers(base, collectionHandle = "all") {
  const url = `${base}/collections/${collectionHandle}/products.json?sort_by=best-selling&limit=50`;
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (DZSpy Store Analyzer)" },
    timeout: 15000
  });
  if (!r.ok) throw new Error("تعذّر الوصول لمجموعة المنتجات في هذا المتجر");
  const data = await r.json();
  return data.products || [];
}

// POST /api/stores/best-sellers  { url, collection? }
router.post("/best-sellers", async (req, res) => {
  const { url, collection } = req.body || {};
  if (!url) return res.status(400).json({ error: "الرابط مطلوب" });
  const base = cleanUrl(url);
  try {
    const raw = await fetchBestSellers(base, collection || "all");
    if (!raw.length) {
      return res.status(404).json({ error: "لم يتم العثور على منتجات — تأكد من رابط المتجر أو اسم المجموعة." });
    }
    const simplified = raw.map((p, i) => ({ ...simplify(base, p), rank: i + 1 }));
    res.json({ products: simplified });
  } catch (e) {
    res.status(502).json({ error: "تعذّر جلب الأكثر مبيعاً من هذا المتجر.", details: String(e.message || e) });
  }
});

module.exports = router;
module.exports.fetchShopifyProducts = fetchShopifyProducts;
module.exports.fetchBestSellers = fetchBestSellers;
module.exports.simplify = simplify;
module.exports.cleanUrl = cleanUrl;

// POST /api/stores/analyze-sitemap  { url }
// يخدم مع أي منصة (WooCommerce, YouCan, إلخ) عبر قراءة sitemap.xml العمومي
// واستخراج بيانات كل منتج من وسوم Open Graph في صفحته — كله عمومي وقانوني.
router.post("/analyze-sitemap", async (req, res) => {
  const { url } = req.body || {};
  if (!url) return res.status(400).json({ error: "الرابط مطلوب" });
  const base = cleanUrl(url);

  let productUrls;
  try {
    productUrls = await discoverProductUrls(base, 30);
  } catch (e) {
    return res.status(502).json({ error: "لم يتم العثور على sitemap.xml أو تعذّر قراءته.", details: String(e.message || e) });
  }
  if (!productUrls.length) {
    return res.status(404).json({ error: "لم يتم العثور على روابط منتجات داخل sitemap هذا المتجر." });
  }

  const products = [];
  for (const purl of productUrls) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const p = await fetchProductPage(purl);
      if (p.name) products.push(p);
    } catch (e) { /* تجاهل صفحات فردية فاشلة */ }
  }

  if (!products.length) {
    return res.status(404).json({ error: "تعذّر استخراج بيانات المنتجات من صفحاتها." });
  }

  const db = readDb();
  let storeRecord = db.stores.find((s) => s.url === base);
  if (!storeRecord) {
    storeRecord = {
      id: nextId(db.stores),
      url: base,
      platform: "sitemap",
      tracked: false,
      productsCount: products.length,
      knownHandles: products.map((p) => p.sourceUrl),
      analyzedAt: new Date().toISOString(),
      lastCheckedAt: new Date().toISOString()
    };
    db.stores.push(storeRecord);
  } else {
    storeRecord.productsCount = products.length;
    storeRecord.knownHandles = products.map((p) => p.sourceUrl);
    storeRecord.analyzedAt = new Date().toISOString();
    storeRecord.lastCheckedAt = new Date().toISOString();
  }
  writeDb(db);

  res.json({ store: storeRecord, products });
});
