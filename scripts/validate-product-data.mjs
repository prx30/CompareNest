import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync('data/headphones.json', 'utf8'));
const errors = [];
if (!Array.isArray(data.products) || data.products.length === 0) errors.push('Product catalogue must contain products.');
for (const product of data.products || []) {
  if (!product.id || !product.brand || !product.name) errors.push('Product is missing an id, brand or name.');
  if (!product.manufacturerUrl || !/^https:\/\//.test(product.manufacturerUrl)) errors.push((product.name || 'Product') + ': invalid manufacturer URL.');
  if (!product.source || product.source.url !== product.manufacturerUrl || !product.source.publisher || !product.source.verificationStatus || !product.source.lastEditorialReview) errors.push((product.name || 'Product') + ': incomplete source provenance.');
  if (product.price !== null || product.customerRating !== null) errors.push((product.name || 'Product') + ': do not publish unsourced price or customer rating values.');
  if (!product.specs || !Object.keys(product.specs).length) errors.push((product.name || 'Product') + ': no specifications supplied.');
}
if (!data.verificationPolicy?.sourceCheck || !data.verificationPolicy?.displayRule) errors.push('Missing verification policy.');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Validated source metadata for ' + data.products.length + ' products. This validates catalogue structure, not factual accuracy.');
