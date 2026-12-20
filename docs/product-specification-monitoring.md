# Product specification monitoring

CompareNest runs a read-only specification scan against official manufacturer sources. The monitor is designed for all product categories; the saved baseline currently contains the four headphone products in `data/headphones.json`.

## What the monitor does

1. Discovers product records recursively in JSON files under `data/` and `content/queue/`.
2. Fetches the product's official source URL (and any explicitly configured official fallback URLs).
3. Extracts only structured or clearly labelled fields.
4. Compares current source fields with the saved source snapshot and with the product's saved catalogue specifications.
5. Produces a Markdown report with old/new values, coverage gaps, newly observed fields, and source failures.
6. Keeps all candidate differences for human review.

The monitor never edits catalogue specifications, changes verification statuses, or invents prices, ratings, reviews, stock, or product claims.

## Supported extraction formats

- schema.org Product JSON-LD and microdata.
- Clearly labelled manufacturer specification sections and HTML specification tables.
- Sennheiser's labelled specification `div.table-row` layout.
- Apple Support's product-specific Beats playback table, keeping ANC-on and ANC-off values separate.
- Public Shopify product JSON (`.js`) where the product endpoint is available.
- Public WooCommerce Store API product attributes where the endpoint is available.
- Explicit technical facts embedded in Product/ProductGroup JSON-LD descriptions.

Adapters are conditional. A source may be reachable but expose identity-only data, block automated requests, or use a format that is not supported yet. The monitor does not bypass access controls or guess values from marketing copy.

## Current live smoke-test coverage

The weekly smoke test probes official pages without changing the catalogue or baseline.

| Category | Source | Current result |
|---|---|---|
| Electronics | Sony WH-1000XM6 US support | Labelled specification fields extracted; 2/7 saved fields matched |
| Electronics | Bose QuietComfort Ultra 2nd Gen | Specification table extracted; 3/5 saved fields matched |
| Electronics | Sennheiser MOMENTUM 4 US | Div-row adapter extracted; 6/6 saved fields matched |
| Electronics | Beats Studio Pro / Apple Support | Product-specific battery table extracted; 2/6 saved fields matched |
| Home & Kitchen | Vitamix 5200 | Product data and labelled specification fields extracted |
| Beauty | CeraVe Hydrating Facial Cleanser | Product data and ingredient field extracted |
| Fitness | Garmin Forerunner 265 manual | Official manual table fields extracted; battery-life table is a separate source |
| Fitness | Garmin support FAQ | HTTP 403; remains unsupported by the automated fetcher |
| Fitness | Garmin product comparison page | Page reachable, but current parser does not yet extract its embedded comparison data |

Smoke-test extraction means the parser found fields; it is not a factual approval of every catalogue value. The non-headphone sources above are adapter tests only, not catalogue products or saved baselines.

## Schedule and manual run

- Specification scan: every Monday at 09:15 UTC.
- Manufacturer URL reachability check: every Monday at 08:30 UTC.
- Adapter smoke test: every Monday at 09:45 UTC.
- All three workflows can also be run manually from the GitHub Actions tab.

When adding products, add them to a category catalogue under `data/` or an editorial queue under `content/queue/`. The specification workflow listens for JSON catalogue changes across both locations.

## Baseline review

The current persistent source baseline is `data/source-snapshots.json`. It currently contains four headphone products. New products are only added to the baseline when at least one saved specification matches an extracted source field. Existing snapshots are not overwritten by baseline initialization.

To initialize missing products after reviewing source coverage:

1. Open the repository's **Actions** tab.
2. Select **Product specification change monitor**.
3. Choose **Run workflow**.
4. Set `initialize_baseline` to `true`.
5. Run the workflow and review its report/artifact.

Newly extracted fields are listed separately and are not automatically added to the baseline. A missing field may indicate changed markup or parser coverage rather than a product change. Review evidence before accepting a baseline change.
