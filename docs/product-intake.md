# CompareNest product intake

## Adding a product
Add a product record to the appropriate JSON catalogue in data/. Include a unique id, brand, name, description, official manufacturerUrl, specs object, and per-specification verification evidence. Existing catalogue quality checks still apply.

When the catalogue change reaches main, GitHub Actions:
1. Uses the catalogue file to assign the top-level category.
2. Assigns a subcategory only when exactly one keyword rule in data/taxonomy.json matches. Explicit existing assignments are preserved. Unknown or ambiguous product types are flagged for review.
3. Checks the official product page for schema.org Product image data, Open Graph image metadata, and Twitter image metadata.
4. Writes image candidates and fetch status to data/image-review-queue.json.
5. Commits the validated classification and image-discovery metadata to the catalogue. The image review queue remains available for human review.

## Image reuse permission
Finding an image is not permission to republish it. The system does not download, copy, hotlink, or publish discovered candidates automatically. It does not treat an official manufacturer URL, retailer image, or source credit as a licence.

An image can be approved only after a reviewer verifies permission for the intended commercial website use. Record it on the product:
{
  "imagePermission": {
    "status": "approved",
    "evidenceUrl": "https://example.com/media-terms-or-written-permission",
    "license": "Exact licence or written permission terms",
    "checkedAt": "YYYY-MM-DD",
    "note": "Why the evidence permits this specific reuse"
  }
}
Use approved only when evidence genuinely covers CompareNest's intended use. Otherwise keep pending-review or use not-permitted. This record is a human assertion, not an automated legal opinion.

## Taxonomy maintenance
Add a reviewed subcategory and narrow matching keywords to data/taxonomy.json. A product matching zero or multiple subcategories is deliberately flagged rather than guessed.

## Limitations
Manufacturer pages may block automated requests, require JavaScript, or omit image metadata. Such products may have no candidate and appear as unavailable/no candidate. This is a free GitHub Actions workflow, not a universal image API. Image candidates remain in the review queue until a person confirms reuse permission. No product facts are auto-verified and no newly discovered image is auto-published.
