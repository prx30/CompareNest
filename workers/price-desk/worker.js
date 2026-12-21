const SITE = "https://comparenest.pickbetter.workers.dev";
const SOURCE = "https://raw.githubusercontent.com/prx30/CompareNest/main/tools/price-desk-app.html";
const DATA_PATHS = new Set(["/data/headphones.json", "/data/beauty.json", "/data/fitness.json", "/data/home-kitchen.json", "/data/retailer-price-review-queue.json"]);

async function sameSecret(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b))
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function unauthorized() {
  return new Response("Authentication required.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="CompareNest Price Desk", charset="UTF-8"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

async function authorized(request, env) {
  if (!env.PRICEDESK_PASSWORD || env.PRICEDESK_PASSWORD.length < 16) return null;
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Basic ")) return false;
  try {
    const decoded = atob(header.slice(6));
    const split = decoded.indexOf(":");
    if (split < 0 || decoded.slice(0, split) !== "editor") return false;
    return await sameSecret(decoded.slice(split + 1), env.PRICEDESK_PASSWORD);
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    const auth = await authorized(request, env);
    if (auth === null) return new Response("Price Desk setup is incomplete. Add a Worker secret named PRICEDESK_PASSWORD (at least 16 characters) in Cloudflare Settings → Variables and Secrets.", { status: 503, headers: { "Cache-Control": "no-store" } });
    if (!auth) return unauthorized();

    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const upstream = await fetch(SOURCE, { cf: { cacheTtl: 0 } });
      if (!upstream.ok) return new Response("Price Desk page source unavailable.", { status: 502 });
      let html = await upstream.text();
      html = html.replaceAll('href="/"', 'href="' + SITE + '/"')
                 .replaceAll('href="/category/"', 'href="' + SITE + '/category/"');
      return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" } });
    }
    if (DATA_PATHS.has(url.pathname) || url.pathname === "/assets/site.css") {
      const upstream = await fetch(SITE + url.pathname, { cf: { cacheTtl: 300 } });
      const headers = new Headers(upstream.headers);
      headers.set("Cache-Control", "private, no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    }
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
};