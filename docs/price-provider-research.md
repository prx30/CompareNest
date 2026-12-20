# CompareNest retailer price-data provider research

Research date: 2026-12-20. Target market: United States. Budget: trial first; no paid commitment until an end-to-end proof of value passes.

## Executive recommendation

Build a provider-neutral retailer-offer layer. Do not couple the catalogue or comparison UI to one vendor. For the first multi-retailer trial enquiry, evaluate **Affiliate.com** because its official product API documents multi-merchant product search, price/sale-price fields, merchant/network filtering, URL/ASIN/barcode matching, and a qualifying-customer trial. Its API pricing is quote-based, and access to individual endpoints can be account-restricted. Treat the trial as conditional, not guaranteed.

In parallel, prepare the Amazon path, but do not block the project on it: Amazon's current Creators API requires an accepted Associates account and at least 10 qualifying sales in the preceding 30 days before API access. PA-API 5 is deprecated; new work should target Creators API.

## Provider assessment

| Provider | Useful capability | Access / limitation | CompareNest decision |
|---|---|---|---|
| Affiliate.com Product API | Multi-merchant catalogue search; documented product/price/sale-price fields; search by URL, ASIN, barcode and other attributes; daily refreshed product database | Trial only for qualifying API customers; pricing requires enquiry; endpoint access may be restricted per account; confirm exact US retailer coverage, affiliate network, refresh SLA, permitted display/cache and commercial rights in writing | **First trial enquiry** |
| Amazon Creators API | Amazon catalogue search and item details; natural fit for Amazon affiliate offers | Accepted Associates account and 10 qualifying sales in prior 30 days required for API access; PA-API 5 is deprecated | Build adapter after eligibility |
| eBay Browse API | Search/browse current listings; can return affiliate URLs when EPN campaign ID is supplied | Production Buy API access is intended for approved eBay partners; apply through eBay Partner Network; sandbox is available to developers | Second-stage application; do not rely on production access before approval |
| Best Buy Developer API | Product catalogue, product data and reviews; historical docs describe price-related product fields | User previously reported Gmail registration was rejected. Terms require attribution, limit caching to 72 hours, and contain restrictions on using Best Buy data to analyse/review its pricing/products for third parties. Must obtain written clarity that CompareNest's multi-retailer comparison use is allowed before integrating | Hold; do not build until eligibility and use rights are confirmed |
| Walmart Marketplace APIs | Marketplace seller item, inventory and pricing operations | Intended for sellers and approved solution providers managing their own marketplace listings, not a general public affiliate shopping-price feed | Not a general price source for CompareNest |

## Official sources

- Amazon Creators API overview: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction
- Amazon Creators API registration: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/onboarding/register-for-creators-api
- Amazon PA-API 5 deprecation notice: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/paapiv5-deprecation
- Affiliate.com Product API: https://docs.affiliate.com/api/products
- Affiliate.com API pricing and trial statement: https://affiliate.com/api-pricing
- eBay Buy API production access requirements: https://www.developer.ebay.com/api-docs/buy/buy-requirements.html
- eBay Browse API and affiliate campaign header: https://www.developer.ebay.com/api-docs/buy/static/api-browse.html
- Best Buy API portal: https://developer.bestbuy.com/
- Best Buy API terms: https://developer.bestbuy.com/legal
- Walmart Marketplace API introduction: https://developer.walmart.com/us-marketplace/docs/introduction-to-marketplace-apis

## Trial evaluation checklist

Do not enter a paid plan until a trial proves all of the following:

1. Can return US offers for our existing test catalogue, including exact model/variant matching.
2. Returns retailer name, current price, currency, availability, canonical product URL and timestamp/refresh information.
3. Documents affiliate-link handling and whether CompareNest can use its own approved network IDs.
4. Permits public display on a product-comparison/affiliate website.
5. States update cadence, cache/retention rules, rate limits and attribution requirements.
6. Provides stable identifiers (GTIN/UPC/EAN/MPN/ASIN or merchant SKU) and explains match confidence.
7. Allows us to suppress mismatched, used/refurbished, bundle, marketplace and out-of-stock offers as appropriate.
8. Provides a test quota large enough to validate 10-20 products across at least two retailers.

A provider returning a price does not automatically grant permission to publish it. Contract and API terms must be checked before display.

## Technical decision

- Canonical product catalogue remains the source of product identity and manufacturer specifications.
- Retailer offers live in a separate offer store; never overwrite a product's manufacturer specification or base product record with retailer data.
- Every offer carries provider, retailer, market, currency, fetchedAt, source URL, match method/confidence, availability and permitted affiliate URL.
- API credentials stay in Cloudflare secrets, never in GitHub files or browser JavaScript.
- Fetch offers server-side. The browser reads only normalized, permitted offer records.
- Expire stale offers; never label an old cached value as live.
- Do not scrape retailer pages or bypass access controls. Use provider APIs/feeds with explicit display rights.
- Do not infer a product match from a fuzzy title alone. Require exact identifiers or human review.
- Price comparison must state whether shipping/tax are excluded and whether the offer is new, used, refurbished or marketplace-sold.

## Product Addition Dashboard design

The dashboard should be a protected admin-only application, not a public page hidden behind an obscure URL. The current site is deployed as a static-first Cloudflare Worker and has no authenticated admin backend yet. Before enabling product writes or API secrets, add authentication/authorization (Cloudflare Access or a server-side identity layer), server-side validation, audit logging and durable storage (Cloudflare D1 is a suitable candidate after schema review).

### Add-product flow

1. Enter product name, brand, exact model/variant, category, manufacturer URL, GTIN/UPC/EAN, MPN and optional ASIN.
2. Fetch manufacturer metadata and propose category/subcategory, specifications and image candidates.
3. Show evidence and confidence; ambiguous classifications and image permissions stay pending review.
4. Search connected retailer providers using exact identifiers first.
5. Present possible retailer matches with model/variant, retailer, condition, price, availability and source.
6. Require human confirmation of product identity and provider permissions before offers go public.
7. Save canonical product and separate retailer-offer records.
8. Queue refreshes according to each provider's permitted cadence.

### Dashboard sections

- Overview: product count, pending reviews, offers by retailer, stale/failed feed counts.
- Add product: identity form and manufacturer source.
- Product review: proposed taxonomy, specifications, source evidence and image rights.
- Retailer matching: exact identifier, match confidence and human approval.
- Offers: current offer, retailer, availability, last fetched, expiry and affiliate-link status.
- Provider settings: connection health, quota, last sync and secret presence (never reveal secret values).
- Audit log: who approved/changed a product or offer and when.

### Security and quality requirements

- No API key in HTML, JSON catalogue, Git history, or client-side bundle.
- Admin routes require authentication and server-side authorization on every write.
- Validate all external URLs and reject non-HTTPS sources, private-network targets and unsupported schemes.
- Rate-limit provider calls; use scheduled refreshes and request coalescing.
- Keep provider raw responses only if contract permits; store minimal normalized fields otherwise.
- Log failures without logging credentials or personal data.
- Approval is required for product matching, image reuse, and any data that would change public catalogue claims.

## Rollout sequence

1. Commit provider research, offer schema and provider-neutral validation (no credentials required).
2. Build protected product-addition dashboard and storage/authentication layer.
3. Request Affiliate.com qualifying trial and test coverage; keep Amazon/eBay as future adapters.
4. Implement one provider adapter only after trial credentials and display rights are confirmed.
5. Test exact-match quality, stale-offer handling and price display on 10-20 products.
6. Add a second provider after first provider passes; then enable value recommendations using verified price data.

## OpenWeb Ninja trial integration (2026-12-20)

CompareNest has a server-side Amazon US search proxy under `scripts/openwebninja-worker.mjs`, intended for the separate `comparenest-api` Worker. It reads the Cloudflare secret binding `OPENWEBNINJA_API_KEY_NEW`; credentials are never placed in the browser bundle or repository. The endpoint is `/api/search?query=...&page=1`, with US market, relevance sorting, pages 1–3, a 6-request-per-minute per-IP limit, and a health endpoint that reveals only whether a secret is configured. The website origin is restricted to `https://comparenest.pickbetter.workers.dev`.

This is a trial search proxy, not yet a complete price integration: it does not persist normalized offers, write `data/retailer-offers.json`, create price history, or publish retailer prices. Exact product/model matching and public display rights must be reviewed before any offer is displayed. Search responses must not be represented as verified offers until human-reviewed.

The initial test query for Sony WH-1000XM6 returned products that were not clearly exact matches, so this provider's matching quality remains unproven. The trial quota was reported by the user as 97 requests remaining after the initial test. No paid plan is authorized.

The provider API key is stored as a Cloudflare secret named `OPENWEBNINJA_API_KEY_NEW` on `comparenest-api`; never add its value to GitHub, logs, or frontend code.

No retailer prices are currently published from this integration.


## Live search interface

The homepage search form and headphone catalogue now call the separate `comparenest-api` Worker through `assets/openwebninja-search.js`. The UI renders up to 12 Amazon US search listings on demand, including the provider's returned USD price, Amazon rating/count where present, product image, and a link to the Amazon listing. Each result set is labelled as a live search snapshot with its fetch timestamp; shoppers are told to confirm current price and availability on Amazon. Search responses remain in browser memory only and are not written to the catalogue or price-history store.

The UI only accepts HTTPS image URLs and Amazon.com product links. It does not treat search results as CompareNest-reviewed products, does not automatically match them to catalogue products, and does not publish them into the approved retailer-offers feed. The existing human-review and display-rights gates for persistent retailer offers remain unchanged.

OpenWeb Ninja's current Terms of Service (last updated 15 December 2026) state that API Data may be commercially used in a broader product offering, but only to the extent of OpenWeb Ninja's own rights. The terms place responsibility on CompareNest to ensure that use, storage, and redistribution also comply with source-site terms and third-party rights. This is therefore a provider-licensed technical integration, not a blanket clearance of Amazon's underlying content or a legal opinion. Reassess before expanding storage, republication, affiliate use, or use of product images. Source: https://www.openwebninja.com/terms.
\n\n# Weekly Amazon US price refresh

The comparenest-api Worker checks the four headphone catalogue models once weekly, Monday at 09:00 UTC. It makes one OpenWeb Ninja request per product per run (about 16–20 requests per month). Visitor-facing /api/search remains disabled (HTTP 410); page views only read cached results from /api/offers and never call the provider.

The provider key remains in the Cloudflare secret OPENWEBNINJA_API_KEY_NEW. Current offers and append-only price history are stored in the Cloudflare D1 database comparenest-prices.

Only new-condition results with an exact brand/model title, a valid current USD price, a 10-character ASIN, and a canonical Amazon US product URL are saved. Failed checks, ambiguous results, invalid prices, and non-exact matches do not overwrite the last successful price or its timestamp. Product images, ratings, reviews, and availability claims are not copied into the price feed.

The public response includes each offer's last successful check timestamp. The site marks it outdated after eight days. This feed is Amazon US only; it does not provide ZIP-specific delivery prices, taxes, shipping calculations, or other retailers. The first run is the next Monday at 09:00 UTC; deployment does not make an immediate quota-consuming test call.
