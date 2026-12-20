# Manufacturer and retailer price publishing

## Purpose

CompareNest keeps manufacturer direct-store prices separate from retailer offers. A manufacturer direct-store price is not an MSRP unless the manufacturer explicitly labels it as a suggested/list price. Each displayed amount must identify its price type, currency, exact product/variant, source URL and its own successful check timestamp.

## Manufacturer price registry

The public source registry is `data/manufacturer-price-sources.json`. It currently contains official US store links for the four headphone products in the catalogue. Its entries intentionally have `price: null`, `displayRights: false`, `rightsReview: "pending"` and `status: "source-only"`. The site therefore displays a link to the manufacturer's store, not a copied price.

To publish a manufacturer price, an editor must:
1. Confirm the exact product, color/variant and US market.
2. Confirm the price is shown on the official manufacturer store page and classify it as `direct-store` or `msrp` (never infer MSRP from a crossed-out price).
3. Review the applicable website terms or obtain written permission that covers public display on a commercial comparison website.
4. Record the numeric amount, ISO currency, exact source URL, UTC `fetchedAt`, and an `expiresAt` no more than 24 hours later.
5. Set `displayRights: true`, `rightsReview: "approved"`, and `status: "approved"` only after that review is documented.
6. Recheck the source before refreshing the timestamp. A failed check must not advance it.

The browser renderer independently enforces the approval, rights, timestamp, expiry, currency and HTTPS URL gates. The Node test suite checks that the registry defaults remain unpublished unless rights are explicitly approved.

## Retailer prices

Retailer offers remain separate in `data/retailer-offers.json` and are subject to the stricter rules in [per-retailer price-check dates](retailer-price-check-dates.md). Do not move retailer prices into the manufacturer registry or use a manufacturer price as a proxy for Amazon, Walmart, eBay, Best Buy or another seller.

- **Amazon US:** current Associates policy says price/availability may be displayed only in Amazon-served links or through the permitted Creators API/PA API under its licence. It also restricts price tracking/alerts unless Amazon agrees, and has special comparison-display requirements. The current mobile-use restrictions also need review before any API content is used on CompareNest. See [Amazon Associates policies](https://affiliate-program.amazon.com/help/operating/policies) and [Creators API offer documentation](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/api-reference/resources/offersV2).
- **eBay:** eBay identifies shopping and price-comparison sites as a Data Feed use case, but Data Feed access is for eligible EPN/EDP partners and is subject to business-case review. Some production Buy API access is also approval-restricted. See [EPN Data Feeds](https://partnernetwork.ebay.com/solutions/scale-listings-on-your-site-with-data-feeds) and [Buy API requirements](https://developer.ebay.com/develop/get-started/get-started-on-a-buying-application).
- **Walmart and other retailers:** do not scrape or republish prices by assumption. Use an official partner feed/API or written permission that covers the intended display and comparison use. Until then, provide a plain link only where linking is permitted.

## What the current site does

- Headphone cards show a distinct Manufacturer price panel and an official store link.
- No manufacturer amount is currently published because public display permission has not been confirmed for these entries.
- Retailer offers are still governed by the existing approval gate; an empty retailer feed correctly produces no price.
- The panel supports cards rendered asynchronously through a MutationObserver, so it can attach after catalogue data loads.
- No price is fetched in the background and no API key or paid service is required for this source-link phase.

## Important limits

A price visible to a browser is not automatically licensed for republication. A source link is not a price feed. A successful workflow run does not mean that a price was checked. Do not claim live pricing, local ZIP-specific pricing, stock, taxes or shipping without a separate, current source record.
