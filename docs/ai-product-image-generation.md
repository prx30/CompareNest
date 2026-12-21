# Automatic AI product illustrations

CompareNest can generate two illustrative images for a newly added or materially changed catalogue product using Cloudflare Workers AI:

- a clean studio-style product illustration;
- a lifestyle illustration showing an adult model using a generic product in the relevant category.

These are explicitly **illustrations, not exact product photographs**. Prompts prohibit logos, readable brand marks and claims that the image depicts the precise model. Existing catalogue photography is left unchanged.

## One-time setup

1. In Cloudflare, open **Workers & Pages → Workers AI → Use REST API**.
2. Create a Workers AI API token using Cloudflare's Workers AI API token template. If creating a custom token, follow Cloudflare's current guide and grant only the Workers AI permissions required to run models (Workers AI Read and Workers AI Edit/Write, as presented by the dashboard).
3. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
4. Create a secret named `CLOUDFLARE_API_TOKEN` and paste the token value. Never put the token in a source file or commit it.
5. Run the **Generate product images** workflow once from the Actions tab to test it.

Cloudflare account ID is already configured in the workflow. The API token is not stored in the repository.

## Cost and usage safeguards

- Uses `@cf/black-forest-labs/flux-1-schnell`.
- Makes no calls when the secret is missing or no product needs images.
- Generates at most two products per workflow run, with two image requests per product. The gallery combines the catalogue image with these two generated views for up to three swipeable images.
- Runs on a new/changed catalogue push and once daily to process any remaining queue.
- Uses Cloudflare Workers AI account limits; this workflow does not enable a paid plan or add billing.
- If Cloudflare rejects a request because the account's free allocation is unavailable or exhausted, the workflow fails and does not publish a partial gallery.
- No OpenWeb Ninja calls and no R2 bucket are used.

Generated JPEG files are committed under `assets/generated-products/<product-id>/`; metadata is stored in `data/generated-image-manifest.json`. The website gallery reads this manifest and presents the catalogue image plus up to two generated images as a swipeable gallery. The manifest retains the illustrative-image disclaimer and provenance.
