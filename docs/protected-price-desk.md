# Protected Price Desk

The public CompareNest site remains public. The manual Price Desk is served by a separate Worker at `https://comparenest-price-desk.pickbetter.workers.dev/`.

## Authentication

- The Worker requires HTTP Basic Authentication (username: `editor`).
- The password is stored only as the Cloudflare Worker secret `PRICEDESK_PASSWORD`; it must never be committed to Git.
- The Worker fails closed with HTTP 503 until the secret is configured, and returns HTTP 401 without valid credentials.
- Use a unique, high-entropy password of at least 16 characters. Do not reuse a personal or account password.
- All page, CSS and catalogue requests are authenticated by the Worker.
- The app continues to keep review entries in browser memory and only downloads JSON; it does not write entries to the server or publish prices.

## Cloudflare setup

In Workers & Pages, open `comparenest-price-desk` → Settings → Variables and Secrets. Add a **Secret** named `PRICEDESK_PASSWORD`, enter a unique password (at least 16 characters), and save/deploy the new version. Never put the password in GitHub or chat.

## Security boundary

This is password protection for a single editor, not a multi-user identity system. Anyone who obtains the password can access the tool. Keep the password private and rotate it if exposed. Do not enable preview URLs. The original public route must remain a neutral redirect/instruction page and must not serve the editor source.
