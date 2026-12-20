# OpenWeb Ninja integration

## Architecture

CompareNest calls a separate Cloudflare Worker at `https://comparenest-api.pickbetter.workers.dev`. The Worker calls OpenWeb Ninja from the server using the `OPENWEBNINJA_API_KEY` secret. The key is never sent to the browser, committed to Git, or included in API responses.

Initial scope is Amazon US product search only:
- `GET /health` reports whether the secret is configured, never its value.
- `GET /api/search?query=...` searches Amazon US, page 1–3 only.
- A short per-IP rate limit helps protect the free quota. It is a best-effort edge cache limit, not durable global accounting.

## Required Cloudflare setup

1. Create a separate Worker named `comparenest-api`; do not replace the existing static `comparenest` site Worker.
2. Deploy `scripts/openwebninja-worker.mjs` as the Worker entry point.
3. In Cloudflare Dashboard → Workers & Pages → `comparenest-api` → Settings → Variables and Secrets, add a secret:
   - Name: `OPENWEBNINJA_API_KEY`
   - Value: paste the newly rotated OpenWeb Ninja key directly into Cloudflare.
4. Save and redeploy if Cloudflare requests it.
5. Check `https://comparenest-api.pickbetter.workers.dev/health`; it should return `{"ok":true,"provider":"OpenWeb Ninja","configured":true}`.

Never put the key in GitHub, HTML, browser JavaScript, screenshots, or chat. If a key is exposed, rotate it.

## Safety and current limits

- This first adapter uses only the documented Amazon US `/amazon/search` endpoint.
- It does not yet write offers into the public catalogue or display prices. Search results must first be matched to CompareNest's exact product model and reviewed for permitted public display.
- It does not create price history; that requires durable storage and scheduled snapshots.
- The rate limiter uses the Worker edge Cache API and is best-effort, not a hard account-wide quota guarantee.
- Do not upgrade the OpenWeb Ninja plan without explicit approval.
