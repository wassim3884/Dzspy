// نظام الفحص التلقائي: يمرّ دورياً على المتاجر المتابَعة، يقارن منتجاتها الحالية
// بآخر قائمة معروفة، وأي منتج جديد يضيفه المنافس يُحفظ تلقائياً في قائمة المنتجات
// بعلامة "جديد 🆕" — كل هذا عبر نقطة وصول Shopify العمومية والشرعية فقط.

const { readDb, writeDb, nextId } = require("./db");
const { fetchShopifyProducts, simplify } = require("./routes/stores");

async function checkStore(store, db) {
  let raw;
  try {
    raw = await fetchShopifyProducts(store.url);
  } catch (e) {
    console.log(`⚠️  فشل فحص ${store.url}:`, e.message);
    return { newCount: 0 };
  }
  if (!raw.length) return { newCount: 0 };

  const simplified = raw.map((p) => simplify(store.url, p));
  const known = new Set(store.knownHandles || []);
  const newOnes = simplified.filter((p) => !known.has(p.handle));

  newOnes.forEach((p) => {
    db.products.push({
      id: nextId(db.products),
      name: p.name,
      image: p.image,
      sourceUrl: p.sourceUrl,
      costPrice: 0,
      sellPrice: p.sellPrice,
      adsCount: 0,
      demandScore: 5,
      competitionLevel: 5,
      profitMargin: 0,
      notes: "",
      isNew: true,
      autoDiscovered: true,
      sourceStoreUrl: store.url,
      createdAt: new Date().toISOString()
    });
  });

  store.knownHandles = simplified.map((p) => p.handle);
  store.productsCount = simplified.length;
  store.lastCheckedAt = new Date().toISOString();

  return { newCount: newOnes.length };
}

async function runCheckCycle() {
  const db = readDb();
  const tracked = db.stores.filter((s) => s.tracked);
  if (!tracked.length) return;

  console.log(`🔎 فحص دوري لـ ${tracked.length} متجر متابَع...`);
  for (const store of tracked) {
    // eslint-disable-next-line no-await-in-loop
    const { newCount } = await checkStore(store, db);
    if (newCount > 0) {
      console.log(`✅ ${store.url}: تم اكتشاف ${newCount} منتج جديد`);
    }
  }
  writeDb(db);
}

function startScheduler() {
  const db = readDb();
  const hours = Number(db.settings.checkIntervalHours) || 6;
  const intervalMs = hours * 60 * 60 * 1000;

  console.log(`⏱️  الفحص التلقائي للمتاجر المتابَعة مفعّل كل ${hours} ساعة/ساعات`);

  // فحص أولي بعد دقيقة من الإقلاع (تجنب إبطاء بدء السيرفر)
  setTimeout(() => runCheckCycle().catch((e) => console.error("خطأ في الفحص الدوري:", e)), 60 * 1000);

  setInterval(() => {
    runCheckCycle().catch((e) => console.error("خطأ في الفحص الدوري:", e));
  }, intervalMs);
}

module.exports = { startScheduler, runCheckCycle };
