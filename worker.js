const CATEGORIES = new Set([
  "shoes",
  "jackets",
  "hoodies",
  "t-shirts",
  "sets",
  "pants",
  "shorts",
  "headwear",
  "bags",
  "accessories",
  "other",
  "watches",
  "jersey",
  "underwear",
  "perfume",
  "glasses",
  "bricks",
]);

function assetRequest(request, url, assetPath) {
  const target = new URL(assetPath, url.origin);
  return new Request(target, request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // /item?id=p-xxx and /item/ → item shell (JS redirects to /item/{slug}/)
    if (path === "/item" || path === "/item/") {
      return env.ASSETS.fetch(assetRequest(request, url, "/item.html"));
    }

    if (/^\/item\/[^/]+\/?$/.test(path)) {
      return env.ASSETS.fetch(assetRequest(request, url, "/item.html"));
    }

    if (path === "/finds" || path === "/finds/") {
      return env.ASSETS.fetch(assetRequest(request, url, "/shop.html"));
    }

    if (path === "/brands" || path === "/brands/") {
      return env.ASSETS.fetch(assetRequest(request, url, "/brands.html"));
    }

    if (/^\/brands\/[^/]+\/?$/.test(path)) {
      return env.ASSETS.fetch(assetRequest(request, url, "/shop.html"));
    }

    const seg = path.replace(/^\/|\/$/g, "");
    if (seg && !seg.includes("/") && CATEGORIES.has(seg)) {
      return env.ASSETS.fetch(assetRequest(request, url, "/shop.html"));
    }

    // Legacy split sitemaps removed — only /sitemap.xml is canonical.
    if (/^\/sitemap-(pages|items)(-[a-z0-9]+)?\.xml$/i.test(path)) {
      return new Response("Gone", { status: 410, headers: { "content-type": "text/plain; charset=utf-8" } });
    }

    // Ensure sitemap XML is served with explicit headers for Googlebot.
    if (/^\/sitemap\.xml$/i.test(path)) {
      const res = await env.ASSETS.fetch(request);
      if (res.status === 404) return res;
      const headers = new Headers(res.headers);
      headers.set("content-type", "application/xml; charset=utf-8");
      headers.set("cache-control", "public, max-age=3600");
      headers.set("x-content-type-options", "nosniff");
      return new Response(res.body, { status: 200, headers });
    }

    // Product photos: serve from assets, else fall back to GitHub raw.
    if (/^\/img\/products\/[^/]+\.webp$/i.test(path)) {
      const local = await env.ASSETS.fetch(request);
      if (local.status !== 404) return local;
      const gh = await fetch(
        "https://raw.githubusercontent.com/QQQ99906/kakobuyqcs/main" + path,
        { cf: { cacheTtl: 86400, cacheEverything: true } }
      );
      if (!gh.ok) return local;
      return new Response(gh.body, {
        status: 200,
        headers: {
          "content-type": "image/webp",
          "cache-control": "public, max-age=86400",
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
