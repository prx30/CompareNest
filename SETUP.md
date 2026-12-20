# CompareNest setup

## Hosting and deployment
CompareNest is deployed as a Cloudflare Worker connected to this GitHub repository. The production hostname is https://comparenest.pickbetter.workers.dev/. Changes pushed to the main branch are deployed through the connected Cloudflare Git integration. The account-level workers.dev subdomain is shared by Workers in this Cloudflare account; changing it affects all Workers on the account.

## Optional settings
Add GitHub Actions variables only when a workflow actually consumes them. Keep API keys and other credentials in repository secrets, never in committed files. Confirm provider pricing and limits independently; this project does not assume an AI API is free.

## Affiliate accounts
Apply directly to Amazon Associates and other legitimate affiliate networks. Add affiliate URLs only after approval and only when verified in the partner dashboard. Product facts, availability, prices, review counts and ratings must be sourced from permitted official feeds or verified merchant pages. Do not scrape prohibited sources or fabricate data.

## Publishing
The scheduled workflow runs twice weekly as a validation/editorial gate, not an unconditional AI publisher. Put a source-backed brief in `content/queue/*.json`, with two or more source records, product models, facts, and comparison criteria. Checks reject incomplete briefs. Editorial review remains mandatory before any article or paired Web Story goes live. This avoids thin, repetitive AI content and fabricated claims.

## Search and analytics
The production sitemap is https://comparenest.pickbetter.workers.dev/sitemap.xml. Verify the new URL in Google Search Console and submit this sitemap. The GA4 measurement ID is configured in the HTML pages; after a hostname change, update the GA4 web data stream URL while keeping the same measurement ID. No Google credentials are stored in this repository.

## Editorial standards
Use manufacturer/retailer primary sources, log checked dates, disclose affiliate relationships near monetized links, distinguish desk research from hands-on testing, review originality and usefulness, and remove unsupported claims. Privacy and disclosure pages are starter copy; add operator contact details and review legal compliance before launch.
