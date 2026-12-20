import fs from 'node:fs/promises';

export function mergeSourceSnapshotDocuments(existing, incoming) {
  const merged = {
    ...existing,
    formatVersion: Math.max(Number(existing.formatVersion || 1), Number(incoming.formatVersion || 1)),
    note: existing.note || incoming.note || 'Official manufacturer source snapshots; all differences require human review.',
    products: { ...(existing.products || {}) }
  };
  const added = [];
  for (const [id, candidate] of Object.entries(incoming.products || {})) {
    if (merged.products[id]) continue;
    if (candidate.error || candidate.baselineStatus !== 'pending-human-review') continue;
    if (!candidate.fields || !Object.keys(candidate.fields).some(key => key.startsWith('property:'))) continue;
    merged.products[id] = candidate;
    added.push(id);
  }
  return { document: merged, added };
}

async function main() {
  const [incomingPath, targetPath] = process.argv.slice(2);
  if (!incomingPath || !targetPath) throw new Error('Usage: node scripts/merge-source-snapshots.mjs <generated-file> <current-file>');
  const incoming = JSON.parse(await fs.readFile(incomingPath, 'utf8'));
  let existing = { formatVersion: 2, products: {} };
  try { existing = JSON.parse(await fs.readFile(targetPath, 'utf8')); } catch { /* New baseline file. */ }
  const result = mergeSourceSnapshotDocuments(existing, incoming);
  await fs.writeFile(targetPath, JSON.stringify(result.document, null, 2) + '\n');
  console.log('Merged ' + result.added.length + ' new pending-review baseline entries; preserved ' + (Object.keys(result.document.products).length - result.added.length) + ' existing entries.');
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) await main();
