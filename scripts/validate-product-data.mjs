import fs from 'node:fs';
import path from 'node:path';

const roots = ['data', 'content/queue'];
const files = roots.flatMap(root => fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(x => String(x).endsWith('.json')).map(x => path.join(root, String(x))) : []);
const errors = [];
let productCount = 0;
let editorialCount = 0;

function inspect(value, file, trail = 'root') {
  if (Array.isArray(value)) return value.forEach((item, i) => inspect(item, file, trail + '[' + i + ']'));
  if (!value || typeof value !== 'object') return;
  const looksLikeProduct = Boolean(value.id && (value.brand || value.manufacturer || value.name) && (value.specs || value.attributes || value.features));
  if (looksLikeProduct) {
    productCount++;
    const label = value.name || value.id;
    const sourceUrl = value.source?.url || value.manufacturerUrl || value.sourceUrl;
    if (!sourceUrl || !/^https:\/\//.test(sourceUrl)) errors.push(file + ' ' + trail + ': missing valid primary source URL (' + label + ').');
    if (!value.source?.lastEditorialReview && !value.lastVerified && !value.lastChecked) errors.push(file + ' ' + trail + ': missing editorial review date (' + label + ').');
    if (!value.source?.publisher && !value.brand && !value.manufacturer) errors.push(file + ' ' + trail + ': missing source publisher/manufacturer (' + label + ').');
    if (value.price != null && !value.priceSource && !value.retailerOffer?.source) errors.push(file + ' ' + trail + ': price has no source metadata (' + label + ').');
    if (value.customerRating != null && !value.ratingSource && !value.customerRatingSource) errors.push(file + ' ' + trail + ': rating has no source metadata (' + label + ').');
  }
  if (value.title && value.slug && value.category && Array.isArray(value.sources)) {
    editorialCount++;
    if (!value.updated) errors.push(file + ' ' + trail + ': editorial content missing updated date.');
    if (value.sources.length < 2) errors.push(file + ' ' + trail + ': editorial content needs at least two distinct sources.');
    for (const source of value.sources) {
      if (!source.url || !/^https:\/\//.test(source.url) || !source.publisher || !source.checked_at || !source.supports) errors.push(file + ' ' + trail + ': incomplete editorial source record.');
    }
    for (const product of value.products || []) {
      if (!product.name || !product.model || !Array.isArray(product.source_urls) || !product.source_urls.length || !product.verified_facts) errors.push(file + ' ' + trail + ': product in editorial content is missing source-linked facts.');
    }
    if (value.affiliate_urls?.some(url => !/^https:\/\//.test(url))) errors.push(file + ' ' + trail + ': invalid affiliate URL.');
  }
  for (const [key, child] of Object.entries(value)) inspect(child, file, trail + '.' + key);
}

for (const file of files) {
  try { inspect(JSON.parse(fs.readFileSync(file, 'utf8')), file); }
  catch (error) { errors.push(file + ': invalid JSON (' + error.message + ').'); }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Site-wide evidence validation passed. Product records: ' + productCount + '; editorial records: ' + editorialCount + '. Structure and attribution only; no factual accuracy guarantee.');