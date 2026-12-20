import fs from 'node:fs';
import path from 'node:path';

const roots = ['data', 'content/queue'];
const files = roots.flatMap(root => fs.existsSync(root)
  ? fs.readdirSync(root, { recursive: true }).filter(x => String(x).endsWith('.json')).map(x => path.join(root, String(x)))
  : []);
const errors = [];
let productCount = 0;
let editorialCount = 0;
let verifiedSpecCount = 0;
let unverifiedSpecCount = 0;
const validSpecStatuses = new Set(['verified', 'not-verified', 'verification-overdue', 'source-unavailable']);

function inspect(value, file, trail = 'root') {
  if (Array.isArray(value)) return value.forEach((item, i) => inspect(item, file, trail + '[' + i + ']'));
  if (!value || typeof value !== 'object') return;

  const looksLikeProduct = Boolean(value.id && (value.brand || value.manufacturer || value.name) &&
    (value.specs || value.attributes || value.features));
  if (looksLikeProduct) {
    productCount++;
    if (!value.specs || typeof value.specs !== 'object' || Array.isArray(value.specs)) {
      errors.push(file + ' ' + trail + ': product must use a specs object so every claim can be tracked (' + (value.name || value.id) + ').');
    } else {
    const label = value.name || value.id;
    const sourceUrl = value.source?.url || value.manufacturerUrl || value.sourceUrl;
    if (!sourceUrl || !/^https:\/\//.test(sourceUrl)) errors.push(file + ' ' + trail + ': missing valid primary source URL (' + label + ').');
    if (!value.source?.lastEditorialReview && !value.lastVerified && !value.lastChecked) errors.push(file + ' ' + trail + ': missing editorial review date (' + label + ').');
    if (!value.source?.publisher && !value.brand && !value.manufacturer) errors.push(file + ' ' + trail + ': missing source publisher/manufacturer (' + label + ').');

    const evidence = value.specVerification;
    if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) {
      errors.push(file + ' ' + trail + ': missing per-specification evidence map (' + label + ').');
    } else {
      for (const key of Object.keys(value.specs)) {
        const item = evidence[key];
        if (!item || typeof item !== 'object') {
          errors.push(file + ' ' + trail + ': specification "' + key + '" has no verification status (' + label + ').');
          continue;
        }
        if (!validSpecStatuses.has(item.status)) {
          errors.push(file + ' ' + trail + ': specification "' + key + '" has invalid/missing status (' + label + ').');
          continue;
        }
        if (!item.checkedAt || !/^\d{4}-\d{2}-\d{2}$/.test(item.checkedAt)) {
          errors.push(file + ' ' + trail + ': specification "' + key + '" needs checkedAt YYYY-MM-DD (' + label + ').');
        }
        if (!item.note || typeof item.note !== 'string') {
          errors.push(file + ' ' + trail + ': specification "' + key + '" needs an evidence note (' + label + ').');
        }
        if (item.status === 'verified') {
          if (!item.sourceUrl || !/^https:\/\//.test(item.sourceUrl)) {
            errors.push(file + ' ' + trail + ': verified specification "' + key + '" needs an HTTPS evidence URL (' + label + ').');
          }
          verifiedSpecCount++;
        } else {
          unverifiedSpecCount++;
        }
      }
      for (const key of Object.keys(evidence)) {
        if (!Object.hasOwn(value.specs, key)) errors.push(file + ' ' + trail + ': evidence exists for unknown specification "' + key + '" (' + label + ').');
      }
    }

    if (value.subcategory || value.subcategorySlug) {
      if (!value.subcategory || !value.subcategorySlug) errors.push(file + ' ' + trail + ': subcategory and subcategorySlug must be supplied together (' + label + ').');
    }
    if (value.imagePermission) {
      const allowedImageStatuses = new Set(['approved', 'pending-review', 'not-permitted']);
      if (!allowedImageStatuses.has(value.imagePermission.status)) errors.push(file + ' ' + trail + ': invalid image permission status (' + label + ').');
      if (value.imagePermission.status === 'approved' && (!value.imagePermission.evidenceUrl || !/^https:\/\//.test(value.imagePermission.evidenceUrl) || !value.imagePermission.license || !value.imagePermission.checkedAt)) {
        errors.push(file + ' ' + trail + ': approved image reuse requires HTTPS evidenceUrl, exact license terms, and checkedAt (' + label + ').');
      }
    }
    if (value.price != null && !value.priceSource && !value.retailerOffer?.source) errors.push(file + ' ' + trail + ': price has no source metadata (' + label + ').');
    if (value.customerRating != null && !value.ratingSource && !value.customerRatingSource) errors.push(file + ' ' + trail + ': rating has no source metadata (' + label + ').');
    if (evidence && value.source?.verificationStatus) {
      const allVerified = Object.keys(value.specs).length > 0 && Object.keys(value.specs).every(key => evidence[key]?.status === 'verified');
      const expected = allVerified ? 'verified' : 'partially-verified';
      if (value.source.verificationStatus !== expected) errors.push(file + ' ' + trail + ': product verificationStatus must be ' + expected + ' (' + label + ').');
    }
    }
  }

  if (value.title && value.slug && value.category && Array.isArray(value.sources)) {
    editorialCount++;
    if (!value.updated) errors.push(file + ' ' + trail + ': editorial content missing updated date.');
    if (value.sources.length < 2) errors.push(file + ' ' + trail + ': editorial content needs at least two distinct sources.');
    for (const source of value.sources) {
      if (!source.url || !/^https:\/\//.test(source.url) || !source.publisher || !source.checked_at || !source.supports) {
        errors.push(file + ' ' + trail + ': incomplete editorial source record.');
      }
    }
    for (const product of value.products || []) {
      if (!product.name || !product.model || !Array.isArray(product.source_urls) || !product.source_urls.length || !product.verified_facts) {
        errors.push(file + ' ' + trail + ': product in editorial content is missing source-linked facts.');
      }
    }
    if (value.affiliate_urls?.some(url => !/^https:\/\//.test(url))) errors.push(file + ' ' + trail + ': invalid affiliate URL.');
  }

  for (const [key, child] of Object.entries(value)) inspect(child, file, trail + '.' + key);
}

for (const file of files) {
  try { inspect(JSON.parse(fs.readFileSync(file, 'utf8')), file); }
  catch (error) { errors.push(file + ': invalid JSON (' + error.message + ').'); }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('Site-wide evidence validation passed. Product records: ' + productCount +
  '; verified specifications: ' + verifiedSpecCount + '; explicitly unverified specifications: ' +
  unverifiedSpecCount + '; editorial records: ' + editorialCount +
  '. Structure and attribution only; no factual accuracy guarantee.');
