# Shopper ZIP-code preferences

CompareNest provides an optional shopping-location preference on its public pages.

## User experience

- A visitor can enter a five-digit US ZIP code (or ZIP+4) and save it.
- A visitor can instead choose **Use my location**. Only after the visitor clicks and grants the browser's geolocation permission does the browser request the current coordinates.
- The browser sends those coordinates directly to BigDataCloud's free client-side reverse-geocoding endpoint. The endpoint is used only in the browser and requires no API key or account. CompareNest accepts a detected ZIP only when the response identifies the United States and includes a valid US ZIP format.
- If location permission is declined, the lookup fails, or no reliable US ZIP is returned, the visitor can enter a ZIP manually. The site remains usable without a location.
- The visitor can clear the saved preference at any time.

## Data handling

- Only the resulting ZIP code, and optional city/state labels, are stored in browser local storage.
- Raw latitude/longitude coordinates are not saved by CompareNest or sent to CompareNest's server.
- A device-location lookup sends the current coordinates to BigDataCloud directly from the browser. BigDataCloud's published explanation says it observes the request IP alongside coordinates and aggregates those pairings to improve its location data. Review its [free client-side reverse-geocoding documentation](https://www.bigdatacloud.com/docs/article/why-is-reverse-geocoding-api-free) and [fair-use policy](https://www.bigdatacloud.com/docs/article/fair-use-policy-for-free-client-side-reverse-geocoding-api).
- Manually entered ZIP codes stay in local storage and are not sent to CompareNest's server by this feature.
- The location preference is not sent to Google Analytics by this feature.

## Price display safeguards

- A saved ZIP is a shopper preference, not proof that an offer was checked for that ZIP.
- An offer may be labelled **Checked for ZIP 12345** only when its own approved record contains that exact ZIP in `location.zipCode` (or the supported legacy `zipCode` field).
- When a shopper has a saved ZIP and an offer has no matching ZIP, the offer is labelled **Not verified for your ZIP**. The offer is not presented as location-matched.
- Without a saved ZIP, offers with no ZIP are labelled **Location not specified**.
- Retailer price checks, permissions, shipping, taxes, and availability remain independent. This feature does not fetch retailer prices or guarantee that a retailer will honour a displayed price in that ZIP.
- Existing provider display-rights, exact product-match, freshness, and timestamp checks remain mandatory.

## Operational limitations

This is a front-end preference only. It does not change retailer prices, perform daily price checks, or create a per-user retailer feed. A future price-check workflow must explicitly check the retailer using the shopper ZIP and save that ZIP on the individual offer before CompareNest can call the price ZIP-specific.
