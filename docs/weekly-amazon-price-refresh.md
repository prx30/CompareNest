# Weekly Amazon US price refresh

The comparenest-api Worker checks the four headphone catalogue models once weekly, Monday at 09:00 UTC. It makes one OpenWeb Ninja request per product per run (about 16–20 requests per month). Visitor-facing /api/search remains disabled (HTTP 410); page views only read cached results from /api/offers and never call the provider.

The provider key remains in the Cloudflare secret OPENWEBNINJA_API_KEY_NEW. Current offers and append-only price history are stored in the Cloudflare D1 database comparenest-prices.

Only new-condition results with an exact brand/model title, a valid current USD price, a 10-character ASIN, and a canonical Amazon US product URL are saved. Failed checks, ambiguous results, invalid prices, and non-exact matches do not overwrite the last successful price or its timestamp. Product images, ratings, reviews, and availability claims are not copied into the price feed.

The public response includes each offer's last successful check timestamp. The site marks it outdated after eight days. This feed is Amazon US only; it does not provide ZIP-specific delivery prices, taxes, shipping calculations, or other retailers. The first run is the next Monday at 09:00 UTC; deployment does not make an immediate quota-consuming test call.
