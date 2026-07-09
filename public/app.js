const API = "/api";

function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "حدث خطأ");
  return data;
}

// ===== Tabs =====
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.style.display = p.dataset.panel === tab ? "block" : "none";
    });
    document.getElementById("hero").style.display = tab === "dashboard" ? "flex" : "none";
  });
});

// ===== Helpers =====
function productRow(p, withDelete = false) {
  const margin = p.sellPrice ? Math.round(((p.sellPrice - p.costPrice) / p.sellPrice) * 100) : 0;
  return `
    <div class="product-row">
      <img class="product-thumb" src="${p.image || 'https://placehold.co/60x60/1e2a23/8fa097?text=DZ'}" onerror="this.src='https://placehold.co/60x60/1e2a23/8fa097?text=DZ'">
      <div class="product-info">
        <div class="name">${p.isNew ? '<span class="pill good" style="margin-left:6px;">🆕 جديد</span>' : ''}${escapeHtml(p.name)}</div>
        <div class="product-meta">
          <span>💰 ${p.sellPrice || 0} دج</span>
          ${p.autoDiscovered ? `<span>🔔 اكتُشف تلقائياً من ${escapeHtml(p.sourceStoreUrl || '')}</span>` : `<span>📢 ${p.adsCount || 0} إعلان</span>`}
          <span class="pill ${margin >= 30 ? 'good' : margin < 0 ? 'bad' : ''}">هامش ${margin}%</span>
        </div>
      </div>
      <div class="score-badge">${p.score ?? '-'}</div>
      ${withDelete ? `<button class="btn danger" onclick="deleteProduct(${p.id})">حذف</button>` : ""}
    </div>`;
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

// ===== Dashboard =====
async function loadDashboard() {
  try {
    const [products, ads, stores] = await Promise.all([
      api("/products"), api("/ads"), api("/stores")
    ]);
    document.getElementById("statProducts").textContent = products.length;
    document.getElementById("statAds").textContent = ads.length;
    document.getElementById("statStores").textContent = stores.length;

    const top = products.slice(0, 6);
    const el = document.getElementById("topProductsList");
    el.innerHTML = top.length ? top.map((p) => productRow(p)).join("") : `<div class="empty">لا توجد منتجات بعد — أضف أول منتج من تبويب "المنتجات"</div>`;
  } catch (e) { console.error(e); }
}

// ===== Products tab =====
async function loadAllProducts() {
  const products = await api("/products");
  const el = document.getElementById("allProductsList");
  el.innerHTML = products.length
    ? products.map((p) => productRow(p, true)).join("")
    : `<div class="empty">لا توجد منتجات بعد</div>`;
}

document.getElementById("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = {
    name: document.getElementById("p_name").value,
    image: document.getElementById("p_image").value,
    sourceUrl: document.getElementById("p_source").value,
    costPrice: document.getElementById("p_cost").value,
    sellPrice: document.getElementById("p_sell").value,
    adsCount: document.getElementById("p_ads").value,
    demandScore: document.getElementById("p_demand").value,
    competitionLevel: document.getElementById("p_comp").value,
    notes: document.getElementById("p_notes").value
  };
  try {
    await api("/products", { method: "POST", body: JSON.stringify(body) });
    toast("تمت إضافة المنتج ✅");
    e.target.reset();
    loadAllProducts();
    loadDashboard();
  } catch (err) { toast(err.message); }
});

window.deleteProduct = async (id) => {
  await api(`/products/${id}`, { method: "DELETE" });
  toast("تم الحذف");
  loadAllProducts();
  loadDashboard();
};

// ===== Store analyzer =====
async function runStoreAnalysis(endpoint, extraBody = {}) {
  const url = document.getElementById("storeUrl").value;
  if (!url) { toast("أدخل رابط المتجر أولاً"); return; }
  const buttons = [document.getElementById("btnAnalyzeAll"), document.getElementById("btnAnalyzeBestSellers"), document.getElementById("btnAnalyzeSitemap")];
  buttons.forEach((b) => { b.disabled = true; });
  try {
    const data = await api(endpoint, { method: "POST", body: JSON.stringify({ url, ...extraBody }) });
    document.getElementById("storeResultsCard").style.display = "block";
    const trackBtn = data.store
      ? `&nbsp;•&nbsp; <button class="btn ghost" style="padding:5px 12px;font-size:12px;" onclick="toggleTrack(${data.store.id}, true, this)">🔔 فعّل التتبع التلقائي لهذا المتجر</button>`
      : "";
    document.getElementById("storeResultsSub").innerHTML = `تم العثور على ${data.products.length} منتج${trackBtn}`;
    const hasRank = data.products[0] && data.products[0].rank;
    const table = document.getElementById("storeResultsTable");
    table.innerHTML = `
      <tr>${hasRank ? "<th>#</th>" : ""}<th>الصورة</th><th>اسم المنتج</th><th>السعر</th><th></th></tr>
      ${data.products.map((p) => `
        <tr>
          ${hasRank ? `<td><span class="pill good">${p.rank}</span></td>` : ""}
          <td><img src="${p.image || ''}" style="width:38px;height:38px;border-radius:6px;object-fit:cover;background:#222;" onerror="this.style.display='none'"></td>
          <td>${escapeHtml(p.name)}</td>
          <td>${p.sellPrice || 0} دج</td>
          <td><button class="btn ghost" style="padding:5px 12px;font-size:12px;" onclick='saveScrapedProduct(${JSON.stringify(p).replace(/'/g, "&#39;")})'>حفظ ➕</button></td>
        </tr>`).join("")}
    `;
    toast("تم التحليل بنجاح ✅");
    if (data.store) loadTrackedStores();
  } catch (err) {
    toast(err.message);
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

document.getElementById("btnAnalyzeAll").addEventListener("click", () => runStoreAnalysis("/stores/analyze"));
document.getElementById("btnAnalyzeBestSellers").addEventListener("click", () => runStoreAnalysis("/stores/best-sellers"));
document.getElementById("btnAnalyzeSitemap").addEventListener("click", () => runStoreAnalysis("/stores/analyze-sitemap"));

window.toggleTrack = async (id, tracked, btnEl) => {
  try {
    await api(`/stores/${id}/track`, { method: "PUT", body: JSON.stringify({ tracked }) });
    toast(tracked ? "تم تفعيل التتبع التلقائي ✅" : "تم إيقاف التتبع");
    if (btnEl) { btnEl.outerHTML = tracked ? '<span class="pill good">🔔 التتبع مفعّل</span>' : ""; }
    loadTrackedStores();
  } catch (err) { toast(err.message); }
};

async function loadTrackedStores() {
  const stores = await api("/stores");
  const tracked = stores.filter((s) => s.tracked);
  const el = document.getElementById("trackedStoresList");
  el.innerHTML = tracked.length ? tracked.map((s) => `
    <div class="product-row">
      <div class="product-info">
        <div class="name">${escapeHtml(s.url)}</div>
        <div class="product-meta">
          <span>📦 ${s.productsCount} منتج</span>
          <span>🕓 آخر فحص: ${new Date(s.lastCheckedAt).toLocaleString('ar-DZ')}</span>
        </div>
      </div>
      <button class="btn secondary" onclick="toggleTrack(${s.id}, false)">إيقاف التتبع</button>
    </div>
  `).join("") : `<div class="empty">لا توجد متاجر متابَعة بعد — حلّل متجراً فوق ثم فعّل تتبعه</div>`;
}

window.saveScrapedProduct = async (p) => {
  try {
    await api("/products", { method: "POST", body: JSON.stringify({
      name: p.name, image: p.image, sourceUrl: p.sourceUrl, sellPrice: p.sellPrice, costPrice: 0
    })});
    toast("تم حفظ المنتج في قائمتك ✅");
    loadDashboard();
  } catch (err) { toast(err.message); }
};

// ===== Ads tab =====
async function openPlatformSearch(platform) {
  const q = document.getElementById("adSearchQuery").value;
  const { link } = await api(`/ads/search-link?platform=${platform}&q=${encodeURIComponent(q)}`);
  window.open(link, "_blank");
}
document.getElementById("openFbAdsBtn").addEventListener("click", () => openPlatformSearch("facebook"));
document.getElementById("openTiktokBtn").addEventListener("click", () => openPlatformSearch("tiktok"));
document.getElementById("openTrendsBtn").addEventListener("click", () => openPlatformSearch("trends"));

document.getElementById("adForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = {
    platform: document.getElementById("a_platform").value,
    productName: document.getElementById("a_product").value,
    pageName: document.getElementById("a_page").value,
    adLibraryUrl: document.getElementById("a_url").value,
    estimatedReach: document.getElementById("a_reach").value,
    startDate: document.getElementById("a_date").value,
    notes: document.getElementById("a_notes").value
  };
  try {
    await api("/ads", { method: "POST", body: JSON.stringify(body) });
    toast("تم حفظ الإعلان ✅");
    e.target.reset();
    loadAds();
    loadDashboard();
  } catch (err) { toast(err.message); }
});

async function loadAds() {
  const ads = await api("/ads");
  const el = document.getElementById("adsList");
  el.innerHTML = ads.length ? ads.map((a) => `
    <div class="product-row">
      <div class="product-info">
        <div class="name">${a.platform === "tiktok" ? "🎵" : "📘"} ${escapeHtml(a.productName || "بدون اسم")} ${a.pageName ? `— <span class="tag">${escapeHtml(a.pageName)}</span>` : ""}</div>
        <div class="product-meta">
          ${a.estimatedReach ? `<span>📊 ${escapeHtml(a.estimatedReach)}</span>` : ""}
          ${a.startDate ? `<span>📅 ${escapeHtml(a.startDate)}</span>` : ""}
          ${a.adLibraryUrl ? `<a href="${a.adLibraryUrl}" target="_blank" class="pill good">فتح الإعلان ↗</a>` : ""}
        </div>
      </div>
      <button class="btn danger" onclick="deleteAd(${a.id})">حذف</button>
    </div>
  `).join("") : `<div class="empty">لا توجد إعلانات محفوظة بعد</div>`;
}

window.deleteAd = async (id) => {
  await api(`/ads/${id}`, { method: "DELETE" });
  toast("تم الحذف");
  loadAds();
  loadDashboard();
};

// ===== Calculator =====
async function loadWilayas() {
  const list = await api("/calculator/wilayas");
  const select = document.getElementById("c_wilaya");
  select.innerHTML = list.map((w) => `<option value="${w.name}">${w.name}</option>`).join("");

  const table = document.getElementById("wilayaTable");
  table.innerHTML = `
    <tr><th>الولاية</th><th>توصيل منزل (دج)</th><th>توصيل مكتب (دج)</th><th></th></tr>
    ${list.map((w) => `
      <tr>
        <td>${w.name}</td>
        <td><input type="number" style="width:90px;" id="home_${w.name}" value="${w.home}"></td>
        <td><input type="number" style="width:90px;" id="office_${w.name}" value="${w.office}"></td>
        <td><button class="btn ghost" style="padding:5px 12px;font-size:12px;" onclick="saveWilayaRate('${w.name}')">حفظ</button></td>
      </tr>`).join("")}
  `;
}

window.saveWilayaRate = async (name) => {
  const home = document.getElementById(`home_${name}`).value;
  const office = document.getElementById(`office_${name}`).value;
  await api(`/calculator/wilayas/${encodeURIComponent(name)}`, { method: "PUT", body: JSON.stringify({ home, office }) });
  toast(`تم تحديث تعرفة ${name} ✅`);
};

document.getElementById("calcBtn").addEventListener("click", async () => {
  const body = {
    costPrice: document.getElementById("c_cost").value,
    sellPrice: document.getElementById("c_sell").value,
    wilaya: document.getElementById("c_wilaya").value,
    deliveryType: document.getElementById("c_delivery").value,
    returnRatePercent: document.getElementById("c_return").value,
    otherCosts: document.getElementById("c_other").value
  };
  try {
    const r = await api("/calculator/profit", { method: "POST", body: JSON.stringify(body) });
    document.getElementById("calcResult").innerHTML = `
      <div class="calc-result">
        <div class="calc-row"><span>سعر البيع</span><b>${r.revenue} دج</b></div>
        <div class="calc-row"><span>سعر التكلفة</span><b>${r.costPrice} دج</b></div>
        <div class="calc-row"><span>تكلفة التوصيل</span><b>${r.deliveryCost} دج</b></div>
        <div class="calc-row"><span>الربح الإجمالي لكل طلبية (بدون احتساب الإرجاع)</span><b>${r.grossProfitPerOrder} دج</b></div>
        <div class="calc-row"><span>هامش الربح</span><b>${r.marginPercent}%</b></div>
        <div class="calc-highlight">
          <span>الربح الصافي المتوقع (بعد احتساب ${r.returnRatePercent}% إرجاع)</span>
          <b>${r.expectedProfitPerOrder} دج</b>
        </div>
      </div>`;
  } catch (err) { toast(err.message); }
});

// ===== Init =====
loadDashboard();
loadAllProducts();
loadAds();
loadWilayas();
loadTrackedStores();
