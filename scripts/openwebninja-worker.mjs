const ALLOWED_ORIGIN = "https://comparenest.pickbetter.workers.dev";
const UPSTREAM = "https://api.openwebninja.com/realtime-ecommerce-data/amazon/search";
const RATE_LIMIT = 6;
const WINDOW_SECONDS = 60;

function json(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "Origin"
    }
  });
}

async function allowRequest(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const bucket = Math.floor(Date.now() / (WINDOW_SECONDS * 1000));
  const key = new Request("https://rate-limit.local/" + encodeURIComponent(ip) + "/" + bucket);
  const cache = caches.default;
  const prior = await cache.match(key);
  const count = prior ? Number(await prior.text()) : 0;
  if (count >= RATE_LIMIT) return false;
  await cache.put(key, new Response(String(count + 1), {
    headers: { "cache-control": "max-age=" + WINDOW_SECONDS }
  }));
  return true;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403);
    const corsOrigin = origin || ALLOWED_ORIGIN;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": corsOrigin,
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
        "vary": "Origin"
      }});
    }
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, corsOrigin);

    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({ ok: true, provider: "OpenWeb Ninja", configured: Boolean(env.OPENWEBNINJA_API_KEY_NEW) }, 200, corsOrigin);
    }
    if (url.pathname !== "/api/search") return json({ error: "Not found" }, 404, corsOrigin);
    if (!env.OPENWEBNINJA_API_KEY_NEW) return json({ error: "Price search is not configured yet." }, 503, corsOrigin);
    const query = (url.searchParams.get("query") || "").trim();
    if (query.length < 3 || query.length > 120) {
      return json({ error: "Enter a product search between 3 and 120 characters." }, 400, corsOrigin);
    }
    const page = Number(url.searchParams.get("page") || "1");
    if (!Number.isInteger(page) || page < 1 || page > 3) {
      return json({ error: "Only pages 1–3 are available in this trial integration." }, 400, corsOrigin);
    }
    if (!(await allowRequest(request))) return json({ error: "Rate limit reached. Try again in one minute." }, 429, corsOrigin);

    const upstreamUrl = new URL(UPSTREAM);
    upstreamUrl.searchParams.set("query", query);
    upstreamUrl.searchParams.set("country", "US");
    upstreamUrl.searchParams.set("page", String(page));
    upstreamUrl.searchParams.set("sort_by", "RELEVANCE");

    try {
      const upstream = await fetch(upstreamUrl, {
        headers: { "x-api-key": env.OPENWEBNINJA_API_KEY_NEW, "accept": "application/json" },
        signal: AbortSignal.timeout(15000)
      });
      const body = await upstream.text();
      let data;
      try { data = JSON.parse(body); } catch { data = null; }
      if (!upstream.ok) {
        return json({ error: "The price provider returned an error.", providerStatus: upstream.status }, 502, corsOrigin);
      }
      if (!data || typeof data !== "object") return json({ error: "The provider returned an unreadable response." }, 502, corsOrigin);
      return json({ provider: "OpenWeb Ninja", retailer: "Amazon US", checkedAt: new Date().toISOString(), data }, 200, corsOrigin);
    } catch {
      return json({ error: "The price provider could not be reached. No price was updated." }, 502, corsOrigin);
    }
  }
};
