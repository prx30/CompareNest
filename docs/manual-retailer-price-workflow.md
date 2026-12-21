# Manual retailer price review queue

CompareNest's next shopping-commerce step is a manual-first retailer price workflow. This queue records observations made by an editor when checking a retailer's own product page. It is **not** the public offers file and it does not publish prices.

## Add an observation

Add a record to `data/retailer-price-review-queue.json` with:
- `id`: unique observation ID.
- `productId`: exact CompareNest catalogue product ID and exact variant.
- `retailer`: retailer's displayed name.
- `price`: observed amount and USD currency; include shipping separately in notes if known.
- `condition`: new, used, refurbished or unknown.
- `availability`: in-stock, out-of-stock or unknown.
- `productUrl`: direct HTTPS product page, not a search-results page.
- `evidenceUrl`: direct HTTPS page used to verify the observation.
- `checkedAt`: actual check time in ISO 8601 UTC, e.g. `2026-12-21T17:30:00Z`.
- `checkedBy`: editor identifier.
- `notes`: variant, bundle, ZIP/region context, coupon, shipping or other qualifications.

Example (illustrative only; do not use as a real offer):

```json
{
  "id": "manual-example-001",
  "productId": "sony-wh1000xm6",
  "retailer": "Example Retailer",
  "price": { "amount": 299.99, "currency": "USD" },
  "condition": "new",
  "availability": "unknown",
  "productUrl": "https://retailer.example/product",
  "evidenceUrl": "https://retailer.example/product",
  "checkedAt": "2026-12-21T17:30:00Z",
  "checkedBy": "editor",
  "notes": "Illustrative example only.",
  "status": "pending-review",
  "providerDisplayRights": false
}
```

## Review before publication

1. Confirm the exact model, generation, colour/size/bundle and condition.
2. Confirm the amount, currency, region/ZIP context, shipping and coupon conditions.
3. Check the retailer's current terms and affiliate/data programme. A manual visit, a timestamp, attribution or a disclaimer does not itself grant republication rights.
4. Record evidence of the applicable permission in the editorial review process.
5. Only after rights and editorial approval, create a separate approved record in `data/retailer-offers.json`. Never copy a pending observation directly to the public file.
6. Add an affiliate URL only when the relevant affiliate programme has approved CompareNest and the link is valid. Disclose affiliate relationships clearly near links.

The validator intentionally rejects records that claim approval, publication or display rights. Queue entries are private editorial work and must not be loaded by public pages.

## Validate

Run `node scripts/validate-retailer-price-queue.mjs` or the repository Quality workflow. Do not enter guessed prices, fabricated check times, copied search snippets, or unverified availability.
