# CompareNest setup

## Deploy free on Cloudflare Pages
Connect this public GitHub repository to Cloudflare Pages. Choose **None** as framework preset, leave build command blank, and set build output directory to `/`. Use the free `*.pages.dev` hostname. Replace the placeholder canonical host in `index.html`, `robots.txt` and `sitemap.xml` with your assigned Pages URL. GitHub pushes to main trigger deployments.

## Optional settings
Add GitHub Actions variables: `SITE_URL` (your Pages URL), `GA_MEASUREMENT_ID` (GA4 ID). Add `AI_API_KEY` only as a repository secret if you choose an AI provider with a free tier; set `AI_MODEL` as a variable. Never commit credentials. Confirm provider pricing/limits independently; the workflow does not assume an API is free.

## Affiliate accounts
Apply directly to Amazon Associates and other legitimate affiliate networks. Add affiliate URLs only after approval and only when verified in the partner dashboard. Product facts, availability, prices, review counts and ratings must be sourced from permitted official feeds or verified merchant pages. Do not scrape prohibited sources or fabricate data.

## Publishing
The scheduled workflow runs twice weekly as a validation/editorial gate, not an unconditional AI publisher. Put a source-backed brief in `content/queue/*.json`, with two or more source records, product models, facts, and comparison criteria. Checks reject incomplete briefs. Editorial review remains mandatory before any article or paired Web Story goes live. This avoids thin, repetitive AI content and fabricated claims.

## Search and analytics
Verify the Pages URL in Google Search Console and submit `/sitemap.xml`. Add GA4 measurement ID only after creating the property. No Google credentials are stored in this repository.

## Editorial standards
Use manufacturer/retailer primary sources, log checked dates, disclose affiliate relationships near monetized links, distinguish desk research from hands-on testing, review originality and usefulness, and remove unsupported claims. Privacy and disclosure pages are starter copy; add operator contact details and review legal compliance before launch.
