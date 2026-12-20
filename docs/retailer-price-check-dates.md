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
