const ALLOWED_ORIGIN = "https://comparenest.pickbetter.workers.dev";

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

export default {
  async fetch(request) {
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
      return json({ ok: true, provider: "OpenWeb Ninja", enabled: false, mode: "manual-price-listing" }, 200, corsOrigin);
    }
    if (url.pathname === "/api/search") {
      return json({ error: "Visitor-facing product search is disabled. CompareNest uses manually reviewed price listings." }, 410, corsOrigin);
    }
    return json({ error: "Not found" }, 404, corsOrigin);
  }
};
