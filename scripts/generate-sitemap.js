/**
 * Build Google-compatible sitemaps for kakobuyqcs.com
 * - sitemap.xml          (index)
 * - sitemap-pages.xml    (home, categories, brands, static pages)
 * - sitemap-items.xml    (all product detail URLs)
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
  const base = slugify(p.title);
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

function writeUrlset(file, entries) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries.join("\n") +
    `\n</urlset>\n`;
  fs.writeFileSync(path.join(ROOT, file), body, "utf8");
}

function writeIndex(file, maps) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    maps.map((m) => `  <sitemap><loc>${esc(ORIGIN + "/" + m)}</loc><lastmod>${TODAY}</lastmod></sitemap>`).join("\n") +
    `\n</sitemapindex>\n`;
  fs.writeFileSync(path.join(ROOT, file), body, "utf8");
}

// Load catalog products without executing browser globals.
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
// Extra category folders present on disk / worker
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

const pageEntries = [];
pageEntries.push(urlEntry(`${ORIGIN}/`, { changefreq: "daily", priority: "1.0" }));
pageEntries.push(urlEntry(`${ORIGIN}/finds/`, { changefreq: "daily", priority: "0.9" }));
pageEntries.push(urlEntry(`${ORIGIN}/brands/`, { changefreq: "weekly", priority: "0.8" }));
for (const page of ["how-to-buy.html", "faq.html", "about.html", "contact.html"]) {
  pageEntries.push(urlEntry(`${ORIGIN}/${page}`, { changefreq: "monthly", priority: "0.5" }));
}
for (const slug of categories) {
  pageEntries.push(urlEntry(`${ORIGIN}/${encodeURIComponent(slug)}/`, { changefreq: "daily", priority: "0.8" }));
}
for (const name of brands) {
  pageEntries.push(urlEntry(`${ORIGIN}/brands/${brandSlug(name)}/`, { changefreq: "weekly", priority: "0.7" }));
}

const itemEntries = products.map((p) =>
  urlEntry(`${ORIGIN}/item/${itemSlug(p)}/`, { changefreq: "weekly", priority: "0.6" })
);

writeUrlset("sitemap-pages.xml", pageEntries);
writeUrlset("sitemap-items.xml", itemEntries);
writeIndex("sitemap.xml", ["sitemap-pages.xml", "sitemap-items.xml"]);

console.log(JSON.stringify({
  origin: ORIGIN,
  lastmod: TODAY,
  pages: pageEntries.length,
  items: itemEntries.length,
  brands: brands.length,
  categories: categories.length,
}, null, 2));
