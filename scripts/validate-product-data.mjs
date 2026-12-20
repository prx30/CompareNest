import fs from 'node:fs';
import path from 'node:path';

const root = 'data';
const files = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(x => String(x).endsWith('.json')).map(x => path.join(root, String(x))) : [];
const errors = [];
let productCount = 0;

function inspect(value, file, trail = 'root') {
  if (Array.isArray(value)) return value.forEach((item, i) => inspect(item, file, trail + '[' + i + ']'));
  if (!value || typeof value !== 'object') return;
  const looksLikeProduct = Boolean(value.id && (value.brand || value.manufacturer || value.name) && (value.specs || value.attributes || value.features));
  if (looksLikeProduct) {
    productCount++;
    const label = value.name || value.id;
    const sourceUrl = value.source?.url || value.manufacturerUrl || value.sourceUrl;
    if (!sourceUrl || !/^https:\/\//.test(sourceUrl)) errors.push(file + ' ' + trail + ': missing valid source URL (' + label + ').');
    if (!value.source?.lastEditorialReview && !value.lastVerified && !value.lastChecked) errors.push(file + ' ' + trail + ': missing last review/verification date (' + label + ').');
    if (!value.source?.publisher && !value.brand && !value.manufacturer) errors.push(file + ' ' + trail + ': missing source publisher/manufacturer (' + label + ').');
    if (value.price != null && !value.priceSource && !value.retailerOffer?.source) errors.push(file + ' ' + trail + ': price has no source metadata (' + label + ').');
    if (value.customerRating != null && !value.ratingSource && !value.customerRatingSource) errors.push(file + ' ' + trail + ': rating has no source metadata (' + label + ').');
  }
  for (const [key, child] of Object.entries(value)) inspect(child, file, trail + '.' + key);
}

for (const file of files) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    inspect(parsed, file);
  } catch (error) {
    errors.push(file + ': invalid JSON (' + error.message + ').');
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Site-wide product provenance validation passed. Product records inspected: ' + productCount + '. This checks structure and attribution fields, not factual accuracy.');
