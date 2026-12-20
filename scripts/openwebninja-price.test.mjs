import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOpenWebNinjaPrice } from './openwebninja-price.mjs';

test('reads OpenWeb Ninja product_price formatted as USD string', () => {
  assert.deepEqual(normalizeOpenWebNinjaPrice({ product_price: '$1,299.99', currency: 'USD' }), { amount: 1299.99, currency: 'USD' });
});

test('reads numeric product_price and legacy product_price_value', () => {
  assert.deepEqual(normalizeOpenWebNinjaPrice({ product_price: 249.5 }), { amount: 249.5, currency: 'USD' });
  assert.deepEqual(normalizeOpenWebNinjaPrice({ product_price_value: '89.00', currency: 'USD' }), { amount: 89, currency: 'USD' });
});

test('reads structured product_price values', () => {
  assert.deepEqual(normalizeOpenWebNinjaPrice({ product_price: { value: '£79.99', currency: 'GBP' } }), { amount: 79.99, currency: 'GBP' });
  assert.deepEqual(normalizeOpenWebNinjaPrice({ product_price: { amount: 59, currency: 'USD' } }), { amount: 59, currency: 'USD' });
});

test('does not substitute original price when current price is missing', () => {
  assert.equal(normalizeOpenWebNinjaPrice({ product_original_price: '$100.00' }), null);
  assert.equal(normalizeOpenWebNinjaPrice({ product_price: 'Price unavailable' }), null);
  assert.equal(normalizeOpenWebNinjaPrice({ product_price: '-$5.00' }), null);
});
