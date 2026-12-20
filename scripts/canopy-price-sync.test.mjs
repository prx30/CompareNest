import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCanopyProduct } from './canopy-price-sync.mjs';

const mapping = { productId: 'sony-wh1000xm6', asin: 'B0TEST1234', approved: true, displayRightsConfirmed: false };
const response = {
  asin: 'B0TEST1234',
  title: 'Sony WH-1000XM6',
  price: { value: 399.99, currency: 'USD', displayString: '$399.99' },
  availability: { status: 'IN_STOCK' },
  link: 'https://www.amazon.com/dp/B0TEST1234'
};

test('normalizes an Amazon price while preserving check time and pending rights status', () => {
  const fetchedAt = new Date('2026-12-20T12:00:00.000Z');
  const offer = normalizeCanopyProduct(response, mapping, fetchedAt);
  assert.equal(offer.price.amount, 399.99);
  assert.equal(offer.retailer, 'Amazon');
  assert.equal(offer.fetchedAt, fetchedAt.toISOString());
  assert.equal(offer.status, 'pending-review');
  assert.equal(offer.providerDisplayRights, false);
});

test('only explicitly confirmed display rights permit publication status', () => {
  const offer = normalizeCanopyProduct(response, { ...mapping, displayRightsConfirmed: true }, new Date());
  assert.equal(offer.status, 'approved');
  assert.equal(offer.providerDisplayRights, true);
});

test('rejects a provider response for a different ASIN or missing price', () => {
  assert.throws(() => normalizeCanopyProduct({ ...response, asin: 'B0WRONG1234' }, mapping, new Date()), /different or invalid ASIN/);
  assert.throws(() => normalizeCanopyProduct({ ...response, price: null }, mapping, new Date()), /valid current price/);
});
