# Canopy Amazon daily price connector

## Status

The connector and scheduled GitHub Actions workflow are implemented, but it will not make requests until the repository secret `CANOPY_API_KEY` is configured and at least one exact ASIN mapping is approved. No API key is stored in the repository.

Canopy currently documents:
- REST product lookup: `GET https://rest.canopyapi.co/api/amazon/product?asin=...&domain=US`
- Authentication: `API-KEY` header
- Product response includes ASIN, current price, currency, availability and Amazon product URL.
- Hobby plan: 100 requests/month, maximum 20 requests/minute.

Sources: https://docs.canopyapi.co/ and https://docs.canopyapi.co/examples/rest-fetch

## Free-tier request cap

The scheduled workflow runs daily but checks at most **3 mapped products per run** (roughly 90 requests in a 30-day month). It rotates through approved mappings. With 16 mapped products, each product would be checked approximately every 6 days, not daily. To check all products daily would require a larger request allowance or a different provider plan. The workflow deliberately does not exceed the advertised free allowance.

## Activation steps

1. Create a Canopy Hobby account and copy its API key.
2. In GitHub, open Settings → Secrets and variables → Actions → New repository secret. Name it `CANOPY_API_KEY`; paste the key as its value. Never commit the key or put it in a public file.
3. Add verified ASINs to `data/amazon-product-matches.json`. Each mapping uses the CompareNest product ID as the key and contains `asin`, `approved: true`, and `displayRightsConfirmed: false` by default.
4. Set `displayRightsConfirmed: true` only after current provider terms explicitly permit public price display on CompareNest. The public offer remains pending review until this is true.
5. Run the workflow manually once to validate the connection. It then runs daily at 10:20 UTC.

## Safety

- The workflow never scrapes Amazon pages; it calls the provider API.
- It checks no more than three product records per day.
- Only exact ASINs manually mapped to catalogue IDs are queried; it does not auto-match search results.
- A response must contain the same ASIN and a valid price/currency/URL.
- A failed request leaves the prior offer and timestamp unchanged.
- Offer timestamps are per product and retailer.
- Data without explicit display-rights confirmation remains pending review and is not shown by the public price widget.
- The workflow does not update manufacturer specifications or customer ratings.
- The Canopy API terms distinguish the free evaluation playground from API use. The API's exact permission for public display of returned data should be confirmed from the account's applicable plan/terms before enabling public display. Do not use the playground for production.
