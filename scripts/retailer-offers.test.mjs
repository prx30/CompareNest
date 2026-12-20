import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOffer, isOfferFresh, canPublishOffer, getOfferDisplayStatus } from './retailer-offers.mjs';

const valid = {
  id: 'offer-1', productId: 'sony-wh1000xm6', provider: 'trial-provider',
  retailer: 'Example Retailer', market: 'US', condition: 'new',
  price: { amount: '299.99', currency: 'usd' }, availability: 'in-stock',
  productUrl: 'https://retailer.example/product', affiliateUrl: 'https://retailer.example/affiliate',
  fetchedAt: '2026-12-20T10:00:00.000Z', expiresAt: '2026-12-21T10:00:00.000Z',
  match: { method: 'gtin', confidence: 1, evidence: 'Exact GTIN match' },
  status: 'approved', providerDisplayRights: true, attribution: 'Retailer feed'
};

test('normalizes a well-formed retailer offer without losing provenance', () => {
  const result = normalizeOffer(valid);
  assert.equal(result.valid, true);
  assert.equal(result.offer.price.amount, 299.99);
  assert.equal(result.offer.price.currency, 'USD');
  assert.equal(result.offer.match.method, 'gtin');
  assert.equal(result.offer.fetchedAt, valid.fetchedAt);
});

test('rejects invalid price, non-HTTPS URLs and weak match metadata', () => {
  const result = normalizeOffer({ ...valid, price: { amount: -1, currency: 'USD' }, productUrl: 'http://bad.example', match: { method: 'title', confidence: 2 } });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length >= 3);
});

test('expires stale offers', () => {
  assert.equal(isOfferFresh(valid, new Date('2026-12-22T10:00:00.000Z')), false);
});

test('requires approved status, strong or human-reviewed match, freshness and display rights', () => {
  assert.equal(canPublishOffer(valid, new Date('2026-12-20T12:00:00.000Z')), true);
  assert.equal(canPublishOffer({ ...valid, providerDisplayRights: false }), false);
  assert.equal(canPublishOffer({ ...valid, match: { method: 'mpn', confidence: 0.7 } }), false);
  assert.equal(canPublishOffer({ ...valid, status: 'pending-review' }), false);
});

test('classifies an offer as current or overdue without changing its checked timestamp', () => {
  assert.equal(getOfferDisplayStatus(valid, new Date('2026-12-20T12:00:00.000Z')).label, 'Price check current');
  assert.equal(getOfferDisplayStatus(valid, new Date('2026-12-22T10:00:00.000Z')).label, 'Update overdue');
  assert.equal(valid.fetchedAt, '2026-12-20T10:00:00.000Z');
});
