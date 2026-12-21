# Per-retailer price-check dates

CompareNest stores retailer offers separately from manufacturer product records. Each offer is one retailer's price observation for one product. Its `fetchedAt` timestamp is the time that specific retailer price was successfully retrieved; the public UI labels it **Last checked**. A timestamp must never be copied from another retailer or advanced merely because a scheduled workflow ran.

## Public display rules

- Show the retailer name, price, currency, source product URL and that offer's own `fetchedAt` timestamp.
- Display only offers that are approved, have an exact/high-confidence or human-reviewed product match, and have explicit provider display rights. If an approved offer is past its expiry or 24-hour freshness window, keep its original timestamp visible and label it **Outdated — check retailer for current price**; never style it as current.
- A failed check must not refresh `fetchedAt`. The last successful price may remain visible after expiry only with an unmistakable outdated warning and its original timestamp.
- Do not show a retailer price, date, availability or buy link when there is no approved source record.
- Store timestamps as ISO 8601 UTC; render the timezone explicitly.
- Keep each retailer's offer independent. A successful Amazon check cannot make an eBay or Walmart observation appear fresh.

## Manual-first price listing (current direction)

CompareNest is not a visitor-facing retailer search engine. Do not call OpenWeb Ninja or any other paid/quota-based product-search API when a shopper searches the site. The OpenWeb Ninja integration is dormant and must not be loaded by public pages. Preserve the API key and remaining quota; do not spend requests during normal browsing.

The public product-detail pages render retailer offers from `data/retailer-offers.json`. The renderer requires `status: "approved"`, `providerDisplayRights: true`, an exact/high-confidence or human-reviewed match, a valid price/currency, a direct HTTPS product URL and a valid check timestamp. An expired approved record is labelled outdated and retains its original timestamp. Empty or unapproved records produce a clear no-offers message; they never produce placeholder prices.

The intended workflow is editorial/manual: the site owner checks a retailer's product page, records the exact product/variant, observed price, currency, direct product URL, retailer, check time and (when relevant) the ZIP code used, then submits the record for review. The approved record is stored in `data/retailer-offers.json`; the public UI displays each retailer's own check date. A failed recheck never advances the timestamp. Once expired, the last successful observation may remain visible only with an outdated warning.

Manual entry is not automatic permission to republish a retailer's price or content. Before an offer is published, confirm that the retailer's terms or an applicable affiliate/data program permit the intended price display and comparison use. Keep `providerDisplayRights` false unless that permission has been established and documented. If permission is unclear, show a direct retailer link without copying its price.

## Current limitations

There is no visitor-facing live search. The former Amazon/OpenWeb Ninja scheduled collector is disabled by default. It will make no provider requests unless `ENABLE_AMAZON_PRICE_REFRESH=true` is explicitly configured; do not enable it for public price comparison without confirming source-specific rights. The public `/api/offers` endpoint intentionally returns no offers until a separate explicit rights and editorial approval record exists. It does not mark provider matches as approved or claim display rights. There is no approved automated public price feed. `data/retailer-offers.json` remains the editorial source of truth. The current JSON file is checked into GitHub and served as a static data source; Cloudflare has no durable offer database binding. No current retailer price should be invented or entered from memory.


## Shopper ZIP-code context

CompareNest also offers an optional shopper ZIP preference. The ZIP is stored in the visitor's browser. It is not automatically attached to a retailer offer and does not cause a price lookup.

- To claim an offer was checked for a ZIP, the individual offer must include `location.zipCode` (or legacy `zipCode`) matching the visitor's saved ZIP.
- If the ZIP does not match or is absent, the UI explicitly says the price is not verified for the visitor's ZIP.
- A ZIP preference must never be treated as proof of local availability, shipping cost, taxes, or a location-specific price.
- See [shopper location preferences](shopper-location.md) for consent, privacy, and implementation details.

## Retailer permission gate (reviewed 20 December 2026)

Manual observation of a public retail page is not, by itself, permission to republish its prices or related content on CompareNest. Do not set `providerDisplayRights: true` based only on a browser visit or search result.

- **Best Buy:** its [Terms and Conditions](https://www.bestbuy.com/site/help-topics/terms-and-conditions/pcmcat204400050067.c?id=pcmcat204400050067) state that site content may not be copied, published, transmitted or otherwise exploited without authorization. Do not publish manually copied Best Buy offer data without written permission or a clearly applicable licensed program.
- **Sony:** its [Website Terms of Use](https://electronics.sony.com/terms-of-use) restrict distribution or transmission of website content for business, commercial or public purposes. Do not republish Sony store prices without written permission or an applicable license.
- **Amazon US:** its [Associates policies](https://affiliate-program.amazon.com/help/operating/policies) limit price/availability displays to Amazon-served links or permitted API data, require timestamps in relevant cases, and restrict price-tracking/price-alert functionality unless otherwise agreed. CompareNest must not assume ordinary manual copying is permitted; any price-comparison use must be checked against the current US program terms and any required written approval.
- **eBay:** [EPN Data Feeds](https://partnernetwork.ebay.com/solutions/scale-listings-on-your-site-with-data-feeds) are intended for shopping and price-comparison sites, but access is limited to eligible partners and requires a business-case review. Do not treat a public listing page as a licensed feed.
- **Walmart:** its [affiliate terms](https://affiliates.walmart.com/terms) restrict scraping and price-tracking/alerting functionality. Its [Walmart Creator terms](https://creator.walmart.com/terms) allow current price information only when provided by Walmart under that program's conditions; this is not blanket permission for a comparison engine to republish prices.

Until a retailer grants applicable rights or an approved program supplies licensed data, keep that retailer's offer out of `data/retailer-offers.json`. A search snippet or third-party shopping result may help research but is not evidence of permission, a durable retailer URL, or a direct check of the exact variant and ZIP. The safe fallback is a plain link to the retailer's own product page without copying its price, subject to the retailer's linking rules.
