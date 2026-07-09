// زاحف عام لأي متجر إلكتروني عبر sitemap.xml — قانوني ومصمم أصلاً للقراءة الآلية
// (نفس الملف الذي تقرأه Google لفهرسة المواقع). مفيد لمنصات لا تملك نقطة وصول
// JSON عمومية مثل WooCommerce وYouCan.

const fetch = require("node-fetch");

const PRODUCT_URL_PATTERNS = [
  "/product/", "/products/", "/produit/", "/shop/", "/item/", "/p/"
];

function looksLikeProductUrl(url) {
  const lower = url.toLowerCase();
  return PRODUCT_URL_PATTERNS.some((p) => lower.includes(p));
}

async function fetchXml(url) {
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (DZSpy Sitemap Reader)" },
    timeout: 15000
  });
  if (!r.ok) throw new Error(`تعذّر جلب ${url}`);
  return r.text();
}

function extractLocs(xml) {
  const matches = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)];
  return matches.map((m) => m[1].trim());
}

// يجلب كل روابط المنتجات من sitemap.xml (يدعم sitemap index متعدد المستويات)
async function discoverProductUrls(base, maxUrls = 40) {
  const candidates = [
    `${base}/sitemap.xml`,
    `${base}/sitemap_index.xml`
  ];

  let rootXml = null;
  for (const url of candidates) {
    try {
      // eslint-disable-next-line no-await-in-loop
      rootXml = await fetchXml(url);
      if (rootXml) break;
    } catch (e) { /* جرّب الرابط التالي */ }
  }
  if (!rootXml) throw new Error("لم يتم العثور على sitemap.xml لهذا المتجر");

  let locs = extractLocs(rootXml);

  // إذا كان sitemap index (يحتوي روابط لملفات sitemap فرعية أخرى)
  const isIndex = /<sitemapindex/i.test(rootXml);
  if (isIndex) {
    const productSitemaps = locs.filter((l) =>
      /product|shop|catalog/i.test(l)
    ).slice(0, 5);
    const toFetch = productSitemaps.length ? productSitemaps : locs.slice(0, 5);

    let allLocs = [];
    for (const sm of toFetch) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const subXml = await fetchXml(sm);
        allLocs = allLocs.concat(extractLocs(subXml));
      } catch (e) { /* تجاهل الملفات الفرعية الفاشلة */ }
    }
    locs = allLocs;
  }

  const productUrls = locs.filter(looksLikeProductUrl);
  return productUrls.slice(0, maxUrls);
}

// يستخرج معلومات أساسية من صفحة منتج عبر وسوم Open Graph العمومية
// (og:title, og:image, product:price:amount) — نفس الوسوم التي تقرأها فيسبوك/جوجل
// لعرض معاينة الرابط، متاحة لأي زائر عادي.
function parseMeta(html, url) {
  const get = (prop) => {
    const re = new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']*)["']`, "i");
    const m = html.match(re) || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${prop}["']`, "i"));
    return m ? m[1] : "";
  };
  const title = get("og:title");
  const image = get("og:image");
  const priceAmount = get("product:price:amount") || get("og:price:amount");

  return {
    name: title || "",
    image: image || "",
    sellPrice: priceAmount ? Number(priceAmount) : 0,
    sourceUrl: url
  };
}

async function fetchProductPage(url) {
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (DZSpy Sitemap Reader)" },
    timeout: 15000
  });
  if (!r.ok) throw new Error("تعذّر فتح صفحة المنتج");
  const html = await r.text();
  return parseMeta(html, url);
}

module.exports = { discoverProductUrls, fetchProductPage };
