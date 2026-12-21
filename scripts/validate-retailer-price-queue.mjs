import fs from 'node:fs';

const path = new URL('../data/retailer-price-review-queue.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(path, 'utf8'));
const errors = [];
const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value));
const https = value => { try { return new URL(value).protocol === 'https:'; } catch { return false; } };

if (data.schemaVersion !== 1 || data.market !== 'US' || data.currency !== 'USD') errors.push('Queue must use schema v1, US market and USD.');
if (!Array.isArray(data.observations)) errors.push('observations must be an array.');
for (const [index, row] of (data.observations || []).entries()) {
  const at = `observations[${index}]`;
  for (const key of ['id','productId','retailer','checkedBy','notes']) if (typeof row[key] !== 'string' || !row[key].trim()) errors.push(`${at}: ${key} is required.`);
  if (!row.price || !Number.isFinite(Number(row.price.amount)) || Number(row.price.amount) < 0 || row.price.currency !== 'USD') errors.push(`${at}: price must be a non-negative USD amount.`);
  if (!https(row.productUrl)) errors.push(`${at}: productUrl must be HTTPS.`);
  if (!https(row.evidenceUrl)) errors.push(`${at}: evidenceUrl must be HTTPS.`);
  if (!iso(row.checkedAt)) errors.push(`${at}: checkedAt must be an ISO-8601 UTC timestamp.`);
  if (!['new','used','refurbished','unknown'].includes(row.condition)) errors.push(`${at}: condition must be explicit.`);
  if (!['in-stock','out-of-stock','unknown'].includes(row.availability)) errors.push(`${at}: availability must be explicit.`);
  if (row.status !== 'pending-review') errors.push(`${at}: manual observations must remain pending-review.`);
  if (row.providerDisplayRights !== false) errors.push(`${at}: observations cannot claim display rights.`);
  if (row.reviewDecision !== undefined && !['not-reviewed','details-checked','needs-correction'].includes(row.reviewDecision)) errors.push(`${at}: reviewDecision is not supported.`);
  if (row.reviewedAt !== undefined && !iso(row.reviewedAt)) errors.push(`${at}: reviewedAt must be an ISO-8601 UTC timestamp.`);
  if (row.approved === true || row.published === true) errors.push(`${at}: review-queue records cannot be approved or published.`);
}
if (errors.length) {
  console.error(errors.map(e => `- ${e}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Validated ${data.observations.length} manual retailer price observation(s); all remain unpublished pending review.`);
}
