import fs from 'node:fs';
import path from 'node:path';

export const MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const MAX_PRODUCTS_PER_RUN = 1;
export const IMAGES_PER_PRODUCT = 2;
const root = process.cwd();
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || 'fe3a9d53d3054f9971d1b2814c94a5c7';
const token = process.env.CLOUDFLARE_API_TOKEN;
const manifestPath = path.join(root, 'data/generated-image-manifest.json');
const catalogues = [
  'data/headphones.json',
  'data/beauty.json',
  'data/fitness.json',
  'data/home-kitchen.json'
];

export function productFingerprint(product, category) {
  return [category, product.id, product.brand, product.name, product.subcategory, product.productType]
    .map(value => String(value || '').trim().toLowerCase()).join('|');
}

export function buildPrompts(product, category) {
  const type = product.subcategory || product.productType || category || 'consumer product';
  const safeType = String(type).replace(/[\r\n]/g, ' ').slice(0, 100);
  return [
    `Create a premium studio product illustration for a consumer shopping comparison website. Show one generic, unbranded ${safeType}, isolated on a clean soft neutral background, three-quarter view, polished commercial lighting, realistic materials, crisp details, balanced composition. This is a conceptual illustration, NOT an exact photograph of any named model. No logos, no brand marks, no readable text, no labels, no watermark, no extra products.`,
    `Create a premium lifestyle illustration for a consumer shopping comparison website. Show an adult model naturally using a generic, unbranded ${safeType} in a believable everyday setting. The product must be clearly visible, the human subject should look natural and diverse, editorial commercial photography style, soft natural lighting, realistic proportions, uncluttered composition. This is illustrative and NOT an exact photograph of any named model. No logos, brand marks, readable text, labels, watermark, or misleading product-specific claims.`
  ];
}

export async function requestImage(prompt, fetchImpl = fetch) {
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, steps: 4 })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const detail = (payload.errors || []).map(error => error.message).filter(Boolean).join('; ');
    throw new Error(`Workers AI request failed (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
  }
  const encoded = payload.result?.image;
  if (typeof encoded !== 'string' || !encoded.length) throw new Error('Workers AI returned no image data.');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length < 8 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('Workers AI response was not a valid PNG image.');
  }
  return bytes;
}

async function main() {
  if (!token) {
    console.log('AI image generation is configured but paused: add CLOUDFLARE_API_TOKEN to GitHub Actions secrets. No API calls were made.');
    return;
  }
  const manifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : { schemaVersion: 1, updatedAt: null, products: {} };
  let candidates = [];
  for (const file of catalogues) {
    if (!fs.existsSync(path.join(root, file))) continue;
    const data = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    for (const product of data.products || []) {
      const fingerprint = productFingerprint(product, data.category || file);
      if (manifest.products[product.id]?.fingerprint === fingerprint) continue;
      candidates.push({ product, category: data.category || file, fingerprint });
    }
  }
  candidates = candidates.slice(0, MAX_PRODUCTS_PER_RUN);
  if (!candidates.length) {
    console.log('No new or changed products need AI images. No API calls were made.');
    return;
  }

  for (const { product, category, fingerprint } of candidates) {
    const prompts = buildPrompts(product, category);
    const folder = path.join(root, 'assets/generated-products', product.id.replace(/[^a-z0-9_-]/gi, '-'));
    fs.mkdirSync(folder, { recursive: true });
    const images = [];
    for (let index = 0; index < IMAGES_PER_PRODUCT; index++) {
      console.log(`Generating image ${index + 1}/${IMAGES_PER_PRODUCT} for ${product.id}.`);
      const bytes = await requestImage(prompts[index]);
      const filename = `image-${index + 1}.png`;
      fs.writeFileSync(path.join(folder, filename), bytes);
      images.push({
        src: `/assets/generated-products/${product.id.replace(/[^a-z0-9_-]/gi, '-')}/${filename}`,
        kind: index === 0 ? 'studio-illustration' : 'lifestyle-illustration',
        alt: index === 0
          ? `AI-generated illustrative studio view for ${product.brand || ''} ${product.name}`.trim()
          : `AI-generated illustrative lifestyle scene showing an adult using a ${product.subcategory || category} product`
      });
    }
    manifest.products[product.id] = {
      productName: product.name,
      brand: product.brand || '',
      category,
      fingerprint,
      generatedAt: new Date().toISOString(),
      provider: 'Cloudflare Workers AI',
      model: MODEL,
      disclaimer: 'AI-generated illustrative images. They are not exact product photographs and may not represent the actual product design.',
      images
    };
    console.log(`Generated ${images.length} images for ${product.id}.`);
  }
  manifest.updatedAt = new Date().toISOString();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log('Image manifest updated. Generated images are ready for automatic publication.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
