/**
 * Build a single Google-compatible sitemap for kakobuyqcs.com.
 * One urlset avoids sitemap-index child fetch failures in Search Console.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ORIGIN = "https://kakobuyqcs.com";
const TODAY = new Date().toISOString().slice(0, 10);

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-")
    .slice(0, 60);
}

function itemSlug(p) {
  const id = String(p.id || "").replace(/^p-/, "");
  const titleSlug = slugify(p.title);
  const brandSlug = slugify(p.brand || p.collection);
  let base = titleSlug;
  if (brandSlug && titleSlug) {
    const compactTitle = titleSlug.replace(/-/g, "");
    const compactBrand = brandSlug.replace(/-/g, "");
    const weak = /^(find|other|na|n-a|unknown|none|louis-vuitton)$/.test(brandSlug) && compactTitle.includes("lv");
    // Prefix brand when title doesn't already carry it (LV titles already cover Louis Vuitton).
    if (compactBrand && !compactTitle.includes(compactBrand) && !weak && !/^(find|other|na|n-a|unknown|none)$/.test(brandSlug)) {
      base = brandSlug + "-" + titleSlug;
    }
  } else if (brandSlug && !/^(find|other|na|n-a|unknown|none)$/.test(brandSlug) && !titleSlug) {
    base = brandSlug;
  }
  return (base ? base + "-" : "") + id;
}

function brandSlug(name) {
  return slugify(name);
}

function esc(url) {
  return String(url)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlEntry(loc, { lastmod = TODAY, changefreq = "weekly", priority } = {}) {
  const pri = priority != null ? `<priority>${priority}</priority>` : "";
  return `  <url><loc>${esc(loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>${changefreq}</changefreq>${pri}</url>`;
}

const catalogSrc = fs.readFileSync(path.join(ROOT, "js/catalog.js"), "utf8");
const products = [];
const re = /\{\s*"id":\s*"(p-\d+)"\s*,\s*"title":\s*"((?:\\.|[^"\\])*)"[\s\S]*?"category":\s*"([^"]*)"[\s\S]*?"collection":\s*"((?:\\.|[^"\\])*)"/g;
let m;
while ((m = re.exec(catalogSrc))) {
  products.push({
    id: m[1],
    title: m[2].replace(/\\"/g, '"').replace(/\\\\/g, "\\"),
    category: m[3],
    collection: m[4].replace(/\\"/g, '"'),
  });
}

const dataSrc = fs.readFileSync(path.join(ROOT, "js/data.js"), "utf8");
const catMatches = [...dataSrc.matchAll(/\{\s*slug:\s*"([^"]+)"\s*,\s*label:\s*"([^"]+)"\s*\}/g)];
const categories = catMatches.map((x) => x[1]);
for (const extra of ["shorts", "bags", "jersey", "watches", "glasses", "underwear", "bricks", "perfume"]) {
  if (!categories.includes(extra)) categories.push(extra);
}

const brandCounts = new Map();
for (const p of products) {
  const col = String(p.collection || "").trim();
  if (!col || /^(find|other|n\/?a|unknown|none)$/i.test(col)) continue;
  const key = /^lv$/i.test(col) ? "Louis Vuitton" : col;
  brandCounts.set(key, (brandCounts.get(key) || 0) + 1);
}
const brands = [...brandCounts.entries()]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([name]) => name);

const entries = [];
entries.push(urlEntry(`${ORIGIN}/`, { changefreq: "daily", priority: "1.0" }));
entries.push(urlEntry(`${ORIGIN}/finds/`, { changefreq: "daily", priority: "0.9" }));
entries.push(urlEntry(`${ORIGIN}/brands/`, { changefreq: "weekly", priority: "0.8" }));
for (const page of ["how-to-buy.html", "faq.html", "about.html", "contact.html"]) {
  entries.push(urlEntry(`${ORIGIN}/${page}`, { changefreq: "monthly", priority: "0.5" }));
}
for (const slug of categories) {
  entries.push(urlEntry(`${ORIGIN}/${encodeURIComponent(slug)}/`, { changefreq: "daily", priority: "0.8" }));
}
for (const name of brands) {
  entries.push(urlEntry(`${ORIGIN}/brands/${brandSlug(name)}/`, { changefreq: "weekly", priority: "0.7" }));
}
for (const p of products) {
  entries.push(urlEntry(`${ORIGIN}/item/${itemSlug(p)}/`, { changefreq: "weekly", priority: "0.6" }));
}

const body =
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  entries.join("\n") +
  `\n</urlset>\n`;

fs.writeFileSync(path.join(ROOT, "sitemap.xml"), body, "utf8");

// Remove legacy split sitemaps so Search Console stops fetching them.
for (const legacy of ["sitemap-pages.xml", "sitemap-items.xml"]) {
  const legacyPath = path.join(ROOT, legacy);
  if (fs.existsSync(legacyPath)) fs.unlinkSync(legacyPath);
}

console.log(JSON.stringify({
  origin: ORIGIN,
  lastmod: TODAY,
  total: entries.length,
  bytes: Buffer.byteLength(body),
}, null, 2));
