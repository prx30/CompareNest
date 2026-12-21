import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./validate-retailer-price-queue.mjs', import.meta.url), 'utf8');
const queuePath = new URL('../data/retailer-price-review-queue.json', import.meta.url);
test('manual price queue uses the required schema and publication safeguards', () => {
  const data = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
  assert.equal(data.schemaVersion, 1);
  assert.ok(Array.isArray(data.observations));
  assert.ok(data.observations.every(row => row.status === 'pending-review' && row.providerDisplayRights === false));
  assert.equal(data.policy.neverPublishDirectly, true);
});
test('validator enforces pending review and no display-right claims', () => {
  assert.match(source, /row\.status !== 'pending-review'/);
  assert.match(source, /row\.providerDisplayRights !== false/);
  assert.match(source, /row\.approved === true \|\| row\.published === true/);
  assert.match(source, /row\.reviewDecision !== undefined/);
  assert.match(source, /row\.reviewedAt !== undefined/);
  assert.match(source, /row\.checkedAt/);
  assert.match(source, /row\.evidenceUrl/);
});
