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

    return env.ASSETS.fetch(request);
  },
};
