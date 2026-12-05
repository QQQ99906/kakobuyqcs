(function () {
 const params = new URLSearchParams(location.search);
 const $ = (sel) => document.querySelector(sel);
 function fill(id, html) {
 const el = document.getElementById(id);
 if (el) el.innerHTML = html;
 }

 KF.applyExtraCategories();
 KF.ui.bind();

 function trending() {
 const featured = KF.products.filter((p) => p.featured);
 return (featured.length ? featured : KF.products).slice(0, 20);
 }

 function renderHome() {
 fill("cat-grid", KF.categories.map(KF.categoryCard).join(""));
 const trendBox = document.getElementById("trending-grid");
    if (!trendBox || !trendBox.children.length) {
      fill("trending-grid", trending().map(KF.ui.productCard).join(""));
    }
    const faqBox = document.getElementById("faq-list");
    if (faqBox && !faqBox.children.length) {
      fill("faq-list", KF.activeFaqs().map((f) => `<article class="faq-item"><h3>${f.q}</h3><p>${f.a}</p></article>`).join(""));
    }
 }

 function pagerHtml(page, pages, extras) {
 if (pages <= 1) return "";
 function href(n) {
 const next = new URL(location.pathname, location.href);
 Object.entries(extras).forEach(([k, v]) => { if (v) next.searchParams.set(k, v); });
 if (n > 1) next.searchParams.set("page", String(n));
 return next.pathname + next.search;
 }
 const nums = [];
 const from = Math.max(1, page - 2);
 const to = Math.min(pages, page + 2);
 if (page > 1) nums.push(`<a href="${href(page - 1)}">Prev</a>`);
 if (from > 1) nums.push(`<a href="${href(1)}">1</a>`);
 if (from > 2) nums.push("<span>…</span>");
 for (let n = from; n <= to; n++) {
 nums.push(n === page ? `<span class="is-on">${n}</span>` : `<a href="${href(n)}">${n}</a>`);
 }
 if (to < pages - 1) nums.push("<span>…</span>");
 if (to < pages) nums.push(`<a href="${href(pages)}">${pages}</a>`);
 if (page < pages) nums.push(`<a href="${href(page + 1)}">Next</a>`);
 return nums.join("");
 }

 function renderShop() {
 const pathBrand = (location.pathname.match(/^\/brands\/([^/]+)\/?$/) || [])[1];
 const pathSeg = (location.pathname.match(/^\/([^/]+)\/?$/) || [])[1] || "";
 const pathCat = pathSeg && knownCats().has(pathSeg) ? pathSeg : "";
 const cat = document.body.dataset.cat || params.get("cat") || pathCat || "";
 const brandSlug = document.body.dataset.brand || params.get("brand") || (pathBrand ? decodeURIComponent(pathBrand) : "") || "";
 const q = (params.get("q") || "").toLowerCase();
 const sort = params.get("sort") || "latest";
 const pageSize = 48;
 const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
 let list = KF.products.slice();
 if (cat) list = list.filter((p) => KF.inCategory(p, cat));
 if (brandSlug) list = list.filter((p) => KF.matchesBrand(p, brandSlug));
 if (q) list = list.filter((p) => `${p.title} ${p.collection} ${KF.productCats(p).join(" ")}`.toLowerCase().includes(q));
 if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
 if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
 if (sort === "popular") list.sort((a, b) => b.rating - a.rating);

 const title = (
 KF.categories.find((c) => c.slug === cat) ||
 { label: brandSlug ? KF.brandLabel(brandSlug) : (q ? `Search: ${params.get("q")}` : "All finds") }
 ).label;
 const h1 = $("#shop-title");
 if (h1) h1.textContent = title;
 document.title = `${title} — Kakobuyqcs`;

 const total = list.length;
 const pages = Math.max(1, Math.ceil(total / pageSize));
 const safePage = Math.min(page, pages);
 const start = (safePage - 1) * pageSize;
 const slice = list.slice(start, start + pageSize);
 fill("shop-count", total ? `Showing ${start + 1}–${start + slice.length} of ${total}` : "No products found");
 fill("product-grid", slice.map(KF.ui.productCard).join("") || "<p>No finds in this filter.</p>");
 const extras = { q: params.get("q"), sort: sort === "latest" ? "" : sort };
 if (!document.body.dataset.cat && cat) extras.cat = cat;
 if (!document.body.dataset.brand && brandSlug) extras.brand = brandSlug;
 fill("pager", pagerHtml(safePage, pages, extras));

 const sortBox = $("#sort");
 if (sortBox) {
 sortBox.value = sort;
 sortBox.addEventListener("change", () => {
 const next = new URL(location.pathname, location.href);
 if (!document.body.dataset.cat && cat) next.searchParams.set("cat", cat);
 if (!document.body.dataset.brand && brandSlug) next.searchParams.set("brand", brandSlug);
 if (q) next.searchParams.set("q", params.get("q"));
 if (sortBox.value !== "latest") next.searchParams.set("sort", sortBox.value);
 location.href = next.pathname + next.search;
 });
 }
 }

 function resolveItem() {
 const byAttr = document.body.dataset.itemId;
 if (byAttr) return KF.products.find((p) => p.id === byAttr);
 const byQuery = params.get("id");
 if (byQuery) return KF.products.find((p) => p.id === byQuery);
 const m = location.pathname.match(/\/item\/([^/]+)\/?$/);
 if (!m) return null;
 const slug = decodeURIComponent(m[1]);
 const map = window.KF_SLUGS || {};
 const id = Object.keys(map).find((k) => map[k] === slug);
 if (id) return KF.products.find((p) => p.id === id);
 return KF.products.find((p) => KF.itemSlug(p) === slug);
 }

 function upsertMeta(sel, attrs) {
  const head = document.head;
  if (!head) return;
  let el = head.querySelector(sel);
  if (!el) {
   const tag = sel.startsWith("link") ? "link" : "meta";
   el = document.createElement(tag);
   head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
 }

 function applyItemSeo(item, brand) {
  const titleBits = [item.title];
  if (brand && !new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(item.title)) {
   titleBits.push(brand);
  }
  titleBits.push("Kakobuyqcs Spreadsheet");
  const pageTitle = titleBits.join(" — ");
  const cat = KF.catLabel(item.category);
  const price = KF.money(item.price);
  const desc = brand
   ? `${item.title} by ${brand} — ${price} on Kakobuyqcs. Browse ${brand} ${cat.toLowerCase()} finds with QC photos and a working Kakobuy buy link.`
   : `${item.title} — ${price} on Kakobuyqcs. QC photos, USD price, and a working Kakobuy checkout link.`;
  const path = KF.itemPath(item);
  const url = KF.site.origin + path;
  const imagePath = item.image || ((item.gallery && item.gallery[0]) || "");
  const image = imagePath
   ? ( /^https?:\/\//i.test(imagePath) ? imagePath : KF.site.origin + KF.asset(imagePath) )
   : KF.site.origin + "/img/og.png";
  const keywords = [item.title, brand, cat, "Kakobuyqcs", "Kakobuy Spreadsheet", "QC photos", brand && `${brand} Kakobuy`]
   .filter(Boolean)
   .join(", ");

  document.title = pageTitle;
  upsertMeta('meta[name="description"]', { name: "description", content: desc });
  upsertMeta('meta[name="keywords"]', { name: "keywords", content: keywords });
  upsertMeta('meta[name="robots"]', { name: "robots", content: "index, follow, max-image-preview:large" });
  upsertMeta('link[rel="canonical"]', { rel: "canonical", href: url });
  upsertMeta('meta[property="og:type"]', { property: "og:type", content: "product" });
  upsertMeta('meta[property="og:title"]', { property: "og:title", content: pageTitle });
  upsertMeta('meta[property="og:description"]', { property: "og:description", content: desc });
  upsertMeta('meta[property="og:url"]', { property: "og:url", content: url });
  upsertMeta('meta[property="og:image"]', { property: "og:image", content: image });
  upsertMeta('meta[property="og:site_name"]', { property: "og:site_name", content: KF.site.name });
  upsertMeta('meta[name="twitter:card"]', { name: "twitter:card", content: "summary_large_image" });
  upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: pageTitle });
  upsertMeta('meta[name="twitter:description"]', { name: "twitter:description", content: desc });
  upsertMeta('meta[name="twitter:image"]', { name: "twitter:image", content: image });

  let ld = document.getElementById("item-jsonld");
  if (!ld) {
   ld = document.createElement("script");
   ld.type = "application/ld+json";
   ld.id = "item-jsonld";
   document.head.appendChild(ld);
  }
  const product = {
   "@context": "https://schema.org",
   "@type": "Product",
   name: item.title,
   description: desc,
   image: [image],
   sku: String(item.id || ""),
   category: cat,
   offers: {
    "@type": "Offer",
    url,
    priceCurrency: "USD",
    price: String(Number(item.price) || 0),
    availability: "https://schema.org/InStock",
   },
  };
  if (brand) product.brand = { "@type": "Brand", name: brand };
  ld.textContent = JSON.stringify(product);
 }

 function renderItem() {
 const item = resolveItem();
 if (!item) {
 location.replace(KF.findsPath());
 return;
 }
 // Always prefer SEO URL with brand/product name in the path.
 const pretty = KF.itemPath(item);
 const onPretty = /^\/item\/[^/]+\/?$/i.test(location.pathname);
 if (!onPretty || params.get("id")) {
  location.replace(pretty);
  return;
 }
 const brand = KF.productBrand(item);
 applyItemSeo(item, brand);
 $("#item-title").textContent = item.title;
 $("#item-price").textContent = KF.money(item.price);

 const brandRow = $("#item-brand-row");
 const brandLink = $("#item-brand");
 const catChip = $("#item-cat");
 if (brandRow && brandLink) {
  if (brand) {
   brandRow.hidden = false;
   brandLink.textContent = brand;
   brandLink.href = KF.brandPath(brand);
   brandLink.setAttribute("aria-label", `${brand} finds`);
  } else {
   brandRow.hidden = true;
  }
 }
 if (catChip) {
  catChip.textContent = KF.catLabel(item.category);
  catChip.href = KF.catPath(item.category);
 }

 const imagePath = item.image || ((item.gallery && item.gallery[0]) || "");
 const local = KF.asset(imagePath);
 const fallback = KF.productImgFallback(imagePath);
 const gallery = [local];
 let photo = 0;
 const main = $("#item-main");
 main.src = local;
 main.alt = brand ? `${brand} ${item.title}` : item.title;
 main.addEventListener("error", () => {
 if (fallback && !main.dataset.fb) {
 main.dataset.fb = "1";
 main.src = fallback;
 }
 });

 function itemIdFrom(p) {
 const fromId = String(p.id || "").replace(/^p-/, "");
 if (/^\d+$/.test(fromId)) return fromId;
 const m = String(p.sourceUrl || "").match(/itemID=(\d+)/i);
 return m ? m[1] : "";
 }
 function photoExists(src) {
 return new Promise((resolve) => {
 const img = new Image();
 img.onload = () => resolve(true);
 img.onerror = () => resolve(false);
 img.src = src;
 });
 }
 function renderThumbs() {
 fill("thumbs", gallery.map((src, i) => `
 <button type="button" data-i="${i}" class="${i === photo ? "is-on" : ""}" aria-label="Photo ${i + 1}">
 <img src="${src}" alt="" loading="lazy" decoding="async" />
 </button>
 `).join(""));
 }
 function show(i) {
 if (!gallery.length) return;
 photo = (i + gallery.length) % gallery.length;
 main.src = gallery[photo];
 document.querySelectorAll("#thumbs button").forEach((btn, n) => btn.classList.toggle("is-on", n === photo));
 }
 renderThumbs();
 const thumbsEl = $("#thumbs");
 if (thumbsEl) {
 thumbsEl.addEventListener("click", (e) => {
 const btn = e.target.closest("button");
 if (btn) show(Number(btn.dataset.i));
 });
 }
 const pid = itemIdFrom(item);
 if (pid) {
 Promise.all([2, 3].map((n) => {
 const src = KF.asset(`img/products/${pid}-${n}.webp`);
 return photoExists(src).then((ok) => (ok ? src : ""));
 })).then((found) => {
 found.filter(Boolean).forEach((src) => gallery.push(src));
 if (found.some(Boolean)) renderThumbs();
 });
 }

 $("#buy-link").href = KF.kakobuyUrl(item.sourceUrl);
 ensureItemPromo();
 const brandCrumb = brand
  ? `<a href="${KF.brandPath(brand)}">${KF.ui.escapeHtml(brand)}</a><span>/</span>`
  : "";
 fill("crumbs", `
 <a href="/">Home</a><span>/</span>
 <a href="${KF.findsPath()}">All finds</a><span>/</span>
 <a href="${KF.catPath(item.category)}">${KF.catLabel(item.category)}</a><span>/</span>
 ${brandCrumb}
 <span>${KF.ui.escapeHtml(item.title)}</span>
 `);

 // Prefer same-brand finds for internal SEO links; fall back to category.
 let related = [];
 if (brand) {
  const slug = KF.brandSlug(brand);
  related = KF.products.filter((p) => p.id !== item.id && KF.matchesBrand(p, slug)).slice(0, 16);
 }
 if (related.length < 8) {
  const more = KF.products
   .filter((p) => p.category === item.category && p.id !== item.id && !related.some((x) => x.id === p.id))
   .slice(0, 16 - related.length);
  related = related.concat(more);
 }
 fill("related-grid", related.map(KF.ui.productCard).join(""));
 const seeAll = $("#related-see-all");
 if (seeAll) {
 seeAll.href = brand ? KF.brandPath(brand) : KF.catPath(item.category);
 seeAll.hidden = related.length === 0;
 }
 const relatedHead = $("#related-heading");
 if (relatedHead) {
  relatedHead.textContent = brand
   ? `More ${brand} finds`
   : `More in ${KF.catLabel(item.category)}`;
 }

 const used = new Set([item.id, ...related.map((p) => p.id)]);
 const price = Number(item.price) || 0;
 const pool = KF.products.filter((p) => !used.has(p.id));
 pool.sort((a, b) => {
 const af = a.featured ? 0 : 1;
 const bf = b.featured ? 0 : 1;
 if (af !== bf) return af - bf;
 const ad = Math.abs((Number(a.price) || 0) - price);
 const bd = Math.abs((Number(b.price) || 0) - price);
 return ad - bd;
 });
 let interest = pool.slice(0, 5);
 if (interest.length < 5) {
 const extra = KF.products.filter((p) => p.id !== item.id && !interest.some((x) => x.id === p.id));
 interest = interest.concat(extra.slice(0, 5 - interest.length));
 }
 fill("interest-grid", interest.map(KF.ui.productCard).join(""));
 const interestHead = $("#interest-head");
 if (interestHead) interestHead.hidden = interest.length === 0;
 KF.track("view_item", {
 item_id: String(item.id),
 item_name: KF.itemName(item),
 currency: "USD",
 value: Number(item.price) || 0,
 items: KF.gaItem(item),
 });
 }

 function ensureItemPromo() {
  if (document.querySelector(".item-promo")) return;
  const note = document.querySelector(".item-copy .note");
  const actions = document.querySelector(".item-actions");
  if (!note && !actions) return;
  const signup = KF.site.signup;
  const html = `
 <aside class="promo item-promo">
 <div class="promo-copy">
 <div class="promo-kicker">For New Kakobuy Users</div>
 <h3>20% off shipping</h3>
 <a class="btn btn-white" href="${signup}" target="_blank" rel="noopener">Claim now →</a>
 </div>
 <div class="coupon-stack">
 <div class="coupon mini">¥100 OFF</div>
 <div class="coupon main">
 <b>20% OFF</b>
 <p>20% off shipping using code “FANDS20”</p>
 <div class="coupon-row">
 <span>Valid 1 year</span>
 <a class="btn btn-solid" href="${signup}" target="_blank" rel="noopener">Use Now</a>
 </div>
 </div>
 </div>
 </aside>`;
  if (note) note.insertAdjacentHTML("beforebegin", html);
  else actions.insertAdjacentHTML("afterend", html);
 }

 function renderFaq() {
    const faqBox = document.getElementById("faq-list");
    if (faqBox && !faqBox.children.length) {
      fill("faq-list", KF.activeFaqs().map((f) => `<article class="faq-item"><h3>${f.q}</h3><p>${f.a}</p></article>`).join(""));
    }
 }

 function renderBrands() {
 const cloud = document.getElementById("brand-cloud");
 if (cloud && cloud.children.length) return;
 const names = {};
 KF.products.forEach((p) => {
 const n = String(p.collection || "").trim();
 if (n && !/^find$/i.test(n)) names[n] = (names[n] || 0) + 1;
 });
 const list = Object.entries(names)
  .filter(([, n]) => n >= 5)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
 fill("brand-cloud", list.map(([n, c]) => `<a class="brand-vault-card" href="${KF.brandPath(n)}"><strong>${KF.ui.escapeHtml(n)}</strong><span>${c} finds</span></a>`).join(""));
 }

 function knownCats() {
  const s = new Set(KF.categories.map((c) => c.slug));
  KF.products.forEach((p) => {
    if (p.category) s.add(p.category);
    (p.categories || []).forEach((c) => s.add(c));
  });
  return s;
 }

 function redirectLegacy() {
  const path = location.pathname;
  const cats = knownCats();
  // /item?id= and /item.html?id= → /item/{brand-product-slug}/
  if (/\/item\.html$/i.test(path) || /^\/item\/?$/i.test(path)) {
   const id = params.get("id");
   if (!id) return false;
   const item = KF.products.find((p) => p.id === id);
   location.replace(item ? KF.itemPath(item) : KF.findsPath());
   return true;
  }
  if (/\/shop\.html$/i.test(path)) {
   const cat = params.get("cat");
   const brand = params.get("brand");
   const next = new URLSearchParams(params);
   next.delete("cat");
   next.delete("brand");
   let dest = KF.findsPath();
   if (cat) dest = KF.catPath(cat);
   else if (brand) dest = KF.brandPath(brand);
   const qs = next.toString();
   location.replace(dest + (qs ? "?" + qs : ""));
   return true;
  }
  if (/\/brands\.html$/i.test(path)) {
   location.replace("/brands/");
   return true;
  }
  if ((path === "/finds/" || path === "/finds") && params.get("cat")) {
   const cat = params.get("cat");
   if (!cats.has(cat)) return false;
   const next = new URLSearchParams(params);
   next.delete("cat");
   const qs = next.toString();
   location.replace(KF.catPath(cat) + (qs ? "?" + qs : ""));
   return true;
  }
  return false;
 }

 if (redirectLegacy()) return;
 const page = document.body.dataset.page;
 if (page === "home") renderHome();
 if (page === "shop") renderShop();
 if (page === "item") renderItem();
 if (page === "faq") renderFaq();
 if (page === "brands") renderBrands();
})();
