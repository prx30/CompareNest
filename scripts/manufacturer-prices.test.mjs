import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync(new URL('../data/manufacturer-price-sources.json', import.meta.url), 'utf8'));
const script = fs.readFileSync(new URL('../assets/manufacturer-prices.js', import.meta.url), 'utf8');

test('manufacturer price registry includes the four headphone products with source-only defaults', () => {
  assert.deepEqual(data.products.map(item => item.productId).sort(), [
    'beats-studio-pro', 'bose-qc-ultra-2', 'sennheiser-momentum-4', 'sony-wh1000xm6'
  ]);
  for (const item of data.products) {
    assert.equal(item.price, null);
    assert.equal(item.displayRights, false);
    assert.equal(item.status, 'source-only');
    assert.equal(item.rightsReview, 'pending');
    assert.match(item.productUrl, /^https:\/\//);
  }
});

test('registry policy blocks publishing without explicit display rights', () => {
  assert.equal(data.policy.publishOnlyWithExplicitDisplayRights, true);
  assert.match(script, /item\.displayRights === true/);
  assert.match(script, /item\.rightsReview === 'approved'/);
  assert.match(script, /item\.status === 'approved'/);
  assert.match(script, /item\.price !== null/);
});

test('renderer requires a dated, unexpired price and exact product record', () => {
  assert.match(script, /item\.fetchedAt/);
  assert.match(script, /item\.expiresAt/);
  assert.match(script, /row\.productId === productId/);
});
