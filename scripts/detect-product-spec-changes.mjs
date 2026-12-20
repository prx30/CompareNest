import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

function clean(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).replace(/\s+/g, ' ').trim();
  if (typeof value === 'object' && 'value' in value) {
    const unit = value.unitText || value.unitCode || '';
    return [clean(value.value), clean(unit)].filter(Boolean).join(' ');
  }
  if (Array.isArray(value)) return value.map(clean).filter(Boolean).join(', ');
  return '';
}

function addProductNode(node, fields) {
  if (!node || typeof node !== 'object') return;
  const keys = ['name', 'model', 'sku', 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'color', 'category', 'material', 'weight', 'brand', 'manufacturer'];
  for (const key of keys) {
    if (node[key] == null) continue;
    const value = typeof node[key] === 'object' && node[key].name ? node[key].name : clean(node[key]);
    if (value) fields[key] = value;
  }
  for (const item of (Array.isArray(node.additionalProperty) ? node.additionalProperty : node.additionalProperty ? [node.additionalProperty] : [])) {
    const name = clean(item.name || item.propertyID);
    const value = clean(item.value ?? item.valueReference);
    if (name && value) fields['property:' + name.toLowerCase()] = value;
  }
}

function collectProductNodes(value, fields) {
  if (Array.isArray(value)) return value.forEach(item => collectProductNodes(item, fields));
  if (!value || typeof value !== 'object') return;
  const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
  if (types.some(type => ['Product', 'IndividualProduct', 'ProductModel'].includes(type))) addProductNode(value, fields);
  if (value['@graph']) collectProductNodes(value['@graph'], fields);
  for (const [key, child] of Object.entries(value)) if (key !== '@graph' && typeof child === 'object') collectProductNodes(child, fields);
}

export function extractStructuredProductFields(html) {
  const fields = {};
  const blocks = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of blocks) {
    try { collectProductNodes(JSON.parse(match[1].trim()), fields); }
    catch { /* Invalid JSON-LD is ignored; no HTML text guessing. */ }
  }
  return fields;
}

async function fetchSnapshot(product) {
  const url = product.source?.url || product.manufacturerUrl || product.sourceUrl;
  if (!url || !/^https:\/\//.test(url)) return { id: product.id, name: product.name, sourceUrl: url || null, error: 'No valid HTTPS manufacturer source URL', fields: {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, { redirect: 'follow', signal: controller.signal, headers: { 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const html = await response.text();
    const fields = extractStructuredProductFields(html);
    if (!Object.keys(fields).length) throw new Error('No supported Product JSON-LD fields found; page may be dynamic or use an unsupported format');
    return { id: product.id, name: product.name, sourceUrl: url, checkedAt: new Date().toISOString(), fields };
  } catch (error) {
    return { id: product.id, name: product.name, sourceUrl: url, checkedAt: new Date().toISOString(), error: error.name === 'AbortError' ? 'Timed out' : error.message, fields: {} };
  } finally { clearTimeout(timer); }
}

async function main() {
  const cataloguePath = process.env.CATALOGUE_PATH || 'data/headphones.json';
  const baselinePath = process.env.BASELINE_PATH || 'data/source-snapshots.json';
  const initialize = process.argv.includes('--initialize-baseline');
  const catalogue = JSON.parse(await fs.readFile(cataloguePath, 'utf8'));
  const snapshots = await Promise.all(catalogue.products.map(fetchSnapshot));
  const failed = snapshots.filter(item => item.error);

  if (initialize) {
    const baseline = { formatVersion: 1, note: 'Machine-extracted manufacturer Product JSON-LD only. This is not a complete specification baseline; unsupported or absent fields are not inferred.', products: Object.fromEntries(snapshots.filter(item => !item.error).map(item => [item.id, item])) };
    if (!Object.keys(baseline.products).length) {
      console.error('Baseline not initialized: no manufacturer pages yielded supported structured Product data.');
      process.exitCode = 1;
      return;
    }
    await fs.writeFile(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
    console.log('Initialized structured-data baseline for ' + Object.keys(baseline.products).length + ' of ' + snapshots.length + ' products. Human review is still required.');
    return;
  }

  let baseline;
  try { baseline = JSON.parse(await fs.readFile(baselinePath, 'utf8')); }
  catch {
    console.error('No baseline found. Run the manual workflow with initialize_baseline enabled after reviewing the source coverage.');
    process.exitCode = 1;
    return;
  }

  const changes = [];
  for (const current of snapshots) {
    const previous = baseline.products?.[current.id];
    if (current.error || !previous) continue;
    for (const [field, newValue] of Object.entries(current.fields)) {
      const oldValue = previous.fields?.[field];
      if (oldValue != null && oldValue !== newValue) changes.push({ product: current.name, field, oldValue, newValue, sourceUrl: current.sourceUrl });
    }
    for (const [field, oldValue] of Object.entries(previous.fields || {})) {
      if (!(field in current.fields)) changes.push({ product: current.name, field, oldValue, newValue: '[not present in current structured data]', sourceUrl: current.sourceUrl, reviewNote: 'Could be markup/feed coverage change, not necessarily a specification change.' });
    }
  }

  console.log('CompareNest structured specification change scan');
  console.log('Supported Product JSON-LD fields only; arbitrary page text is not parsed and catalogue values are never edited.');
  console.log('Pages scanned: ' + snapshots.length + '; fetch/parse issues: ' + failed.length + '; candidate changes: ' + changes.length);
  for (const issue of failed) console.log('CHECK REQUIRED | ' + issue.name + ' | ' + issue.error + ' | ' + issue.sourceUrl);
  for (const change of changes) console.log('REVIEW REQUIRED | ' + change.product + ' | ' + change.field + ' | old: ' + change.oldValue + ' | new: ' + change.newValue + ' | ' + change.sourceUrl + (change.reviewNote ? ' | ' + change.reviewNote : ''));

  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['# Structured product data change scan', '', '> Candidate differences require human verification. Missing fields can reflect markup changes. The product catalogue is never auto-updated.', '', 'Pages scanned: ' + snapshots.length, 'Fetch/parse issues: ' + failed.length, 'Candidate changes: ' + changes.length, '', '| Product | Field | Previous | Current |', '|---|---|---|---|', ...changes.map(c => '| ' + c.product + ' | ' + c.field + ' | ' + c.oldValue + ' | ' + c.newValue + ' |'), '', '## Source coverage issues', ...failed.map(item => '- ' + item.name + ': ' + item.error + ' (' + item.sourceUrl + ')')];
    await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
