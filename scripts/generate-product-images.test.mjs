import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompts, productFingerprint, roundRobinCandidates, MAX_PRODUCTS_PER_RUN, IMAGES_PER_PRODUCT, MODEL } from './generate-product-images.mjs';

test('image generation processes a safe batch across all category catalogues', () => {
  assert.equal(MAX_PRODUCTS_PER_RUN, 2);
  assert.equal(IMAGES_PER_PRODUCT, 2);
  assert.equal(MODEL, '@cf/black-forest-labs/flux-1-schnell');
});

test('prompts create a generic studio image and an adult lifestyle image without claiming exact product photography', () => {
  const prompts = buildPrompts({ brand: 'Example', name: 'Model X', subcategory: 'Wireless Headphones' }, 'Electronics');
  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /studio product illustration/i);
  assert.match(prompts[1], /adult model/i);
  for (const prompt of prompts) {
    assert.match(prompt, /generic, unbranded/i);
    assert.match(prompt, /NOT an exact photograph/i);
    assert.match(prompt, /No logos/i);
  }
});

test('product fingerprint changes when category or product identity changes', () => {
  const p = { id: 'sample', brand: 'Brand', name: 'Model', subcategory: 'Headphones' };
  assert.equal(productFingerprint(p, 'Electronics'), productFingerprint({ ...p, brand: 'BRAND' }, 'electronics'));
  assert.notEqual(productFingerprint(p, 'Electronics'), productFingerprint(p, 'Beauty'));
});

test('image queue alternates categories so no category waits behind a full catalogue', () => {
  const groups = [
    [{ category: 'Headphones', id: 'h1' }],
    [{ category: 'Beauty', id: 'b1' }, { category: 'Beauty', id: 'b2' }],
    [{ category: 'Fitness', id: 'f1' }],
    [{ category: 'Home & Kitchen', id: 'k1' }]
  ];
  const selected = roundRobinCandidates(groups, 4);
  assert.deepEqual(selected.map(item => item.category), ['Headphones', 'Beauty', 'Fitness', 'Home & Kitchen']);
});
