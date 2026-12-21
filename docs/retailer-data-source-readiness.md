# Retailer data source readiness

## Current decision

CompareNest targets the US market and needs retailer offers that can be displayed on a commercial price-comparison website. No provider is currently cleared for public price display.

### OpenWeb Ninja / Amazon

OpenWeb Ninja's current Terms of Service (last updated 15 December 2026) grant commercial-use rights to API output only to the extent OpenWeb Ninja itself has rights in the underlying third-party data. The terms place responsibility for original-source terms and required permissions on the customer. Amazon's US Associates policy separately limits price/availability display to Amazon-served links or data from its licensed Creators API / PA API, and has restrictions for price-comparison displays and price tracking. Therefore the existing OpenWeb Ninja Amazon feed is not treated as a cleared source for CompareNest.

The scheduled Amazon collector is now disabled by default. It only runs if `ENABLE_AMAZON_PRICE_REFRESH=true` is deliberately configured. Do not enable it as a public price source based solely on the OpenWeb Ninja API licence.

References:
- https://www.openwebninja.com/terms
- https://affiliate-program.amazon.com/help/operating/policies

### eBay official Browse API — candidate source

eBay's Browse API supports keyword/product search and returns item summaries including prices and item URLs. Its client-credentials OAuth flow uses the application access token scope `https://api.ebay.com/oauth/api_scope`. However, eBay's Buy API production policy says production use is intended for eBay partners and requires a production access application; some endpoints and feed products have additional eligibility requirements. eBay's API licence also imposes display freshness limits and restrictions on certain price-derived tools. Before enabling CompareNest price comparisons, obtain the appropriate production approval and written confirmation that the proposed comparison display is allowed for this application.

Official references:
- https://developer.ebay.com/api-docs/buy/buy-requirements.html
- https://developer.ebay.com/develop/api/buy
- https://developer.ebay.com/join/api-license-agreement
- https://partnernetwork.ebay.com/page/developer-questionnaire
- https://partnernetwork.ebay.com/solutions/scale-listings-on-your-site-with-data-feeds

### Application information prepared for eBay

- Product: CompareNest (https://comparenest.pickbetter.workers.dev/)
- Business model: US product discovery and price comparison; editorial product guides and transparent product specifications.
- Intended integration: eBay Browse API for current fixed-price, new-condition US listings that exactly match products in the CompareNest catalogue.
- Display: eBay offers will be identified as eBay listings, include the eBay item link, price/currency, condition and check time, and be refreshed within eBay's required freshness window.
- Matching: exact brand + model/variant; reject used, refurbished, accessories, bundles and ambiguous results.
- No bulk resale of eBay API data, seller analytics, inferred market prices, or AI training.
- Revenue: affiliate tracking only if/when enrolled and approved in eBay Partner Network; otherwise do not claim affiliate earnings.
- Scope requested: US marketplace, Browse API production access; ask eBay to confirm whether comparison display and scheduled caching are permitted for this use case.

## What is still required from the account owner

1. Create/sign in to an eBay Developer Program account and an eBay member account.
2. Create a production application keyset and keep the Client ID and Client Secret private. Do not paste the Client Secret into chat or GitHub.
3. Apply for any production access/partner approval eBay requires and explicitly describe CompareNest as a price-comparison site. Ask eBay to confirm comparison display, storage/cache duration and refresh cadence in writing.
4. If affiliate links are desired, separately join eBay Partner Network and obtain the campaign/tracking identifier.
5. Only after approval, add the credentials as Cloudflare Worker secrets and enable the eBay adapter. Keep public publishing disabled until the approved terms are documented.

No paid service or provider call is required for this preparation. Approval is not guaranteed by eBay.
