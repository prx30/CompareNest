# Per-retailer price-check dates

CompareNest stores retailer offers separately from manufacturer product records. Each offer is one retailer's price observation for one product. Its `fetchedAt` timestamp is the time that specific retailer price was successfully retrieved; the public UI labels it **Last checked**. A timestamp must never be copied from another retailer or advanced merely because a scheduled workflow ran.

## Public display rules

- Show the retailer name, price, currency, source product URL and that offer's own `fetchedAt` timestamp.
- Display only offers that are approved, have an exact/high-confidence or human-reviewed product match, and have explicit provider display rights. If an approved offer is past its expiry or 24-hour freshness window, keep its original timestamp visible and label it **Outdated — check retailer for current price**; never style it as current.
- A failed check must not refresh `fetchedAt`. The last successful price may remain visible after expiry only with an unmistakable outdated warning and its original timestamp.
- Do not show a retailer price, date, availability or buy link when there is no approved source record.
- Store timestamps as ISO 8601 UTC; render the timezone explicitly.
- Keep each retailer's offer independent. A successful Amazon check cannot make an eBay or Walmart observation appear fresh.

## Daily refresh design

The site is prepared to consume normalized offers from `data/retailer-offers.json`. A daily scheduled fetcher can update each retailer/product pair only after an approved API/feed adapter, credentials, usage limits and public display rights are available. The schedule itself is not a price source. Until then, the offer file remains empty and the UI explicitly says no approved feed is connected.

## Current limitations

No retailer API/feed is connected. No current Amazon, eBay, Walmart or other retailer prices are available. The daily automatic price-fetch job is therefore not enabled; enabling a schedule without an authorized provider would create false confidence rather than fresh prices. Cloudflare currently has no durable offer database binding, so this phase uses the existing checked-in JSON offer store as the static-site data source.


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
