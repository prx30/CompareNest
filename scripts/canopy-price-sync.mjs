import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const API_KEY = process.env.CANOPY_API_KEY;
const API_URL = 'https://rest.canopyapi.co/api/amazon/product';
const MAX_REQUESTS_PER_RUN = Math.max(1, Math.min(3, Number(process.env.MAX_PRICE_REQUESTS || 3)));
const CATALOGUES = ['beauty.json', 'fitness.json', 'headphones.json', 'home-kitchen.json'];

const readJson = async file => JSON.parse(await fs.readFile(path.join(ROOT, file), 'utf8'));
const writeJson = async (file, value) => fs.writeFile(path.join(ROOT, file), JSON.stringify(value, null, 2) + '\n');

function validAsin(value) { return /^[A-Z0-9]{10}$/.test(String(value || '')); }
export function normalizeCanopyProduct(product, mapping, fetchedAt) {
  const amount = Number(product?.price?.value);
  const currency = String(product?.price?.currency || 'USD').toUpperCase();
  const asin = String(product?.asin || '');
  const url = String(product?.link || (asin ? 'https://www.amazon.com/dp/' + asin : ''));
  if (!validAsin(asin) || asin !== mapping.asin) throw new Error('Provider returned a different or invalid ASIN');
  if (!Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(currency)) throw new Error('Provider returned no valid current price');
  if (!/^https:\/\/www\.amazon\.com\//i.test(url)) throw new Error('Provider returned an unexpected Amazon URL');
  const status = String(product?.availability?.status || '').toUpperCase();
  const displayRightsConfirmed = mapping.displayRightsConfirmed === true;
  return {
    id: 'amazon-' + mapping.productId,
    productId: mapping.productId,
    provider: 'canopy-api',
    retailer: 'Amazon',
    market: 'US',
    condition: 'new',
    price: { amount, currency },
    availability: status === 'IN_STOCK' ? 'in-stock' : status === 'OUT_OF_STOCK' ? 'out-of-stock' : 'unknown',
    productUrl: url,
    affiliateUrl: null,
    fetchedAt: fetchedAt.toISOString(),
    expiresAt: new Date(fetchedAt.valueOf() + 24 * 60 * 60 * 1000).toISOString(),
    match: { method: 'human-reviewed', confidence: 1, evidence: 'ASIN mapping reviewed in data/amazon-product-matches.json' },
    status: displayRightsConfirmed ? 'approved' : 'pending-review',
    providerDisplayRights: displayRightsConfirmed,
    attribution: 'Price data supplied by Canopy API; Amazon US listing'
  };
}

export async function runCanopyPriceSync({ apiKey = API_KEY, fetchImpl = fetch, now = new Date() } = {}) {
  if (!apiKey) {
    console.log('CANOPY_API_KEY is not configured; no provider requests were made.');
    return { checked: 0, skipped: 'missing-api-key' };
  }
  const mappings = await readJson('data/amazon-product-matches.json');
  const state = await readJson('data/retailer-price-sync-state.json');
  const eligible = Object.entries(mappings.products || {}).filter(([productId, mapping]) =>
    productId && mapping?.approved === true && validAsin(mapping.asin)
  );
  if (!eligible.length) {
    console.log('No human-approved ASIN mappings. No provider requests were made.');
    return { checked: 0, skipped: 'no-approved-matches' };
  }
  const cursor = Number.isInteger(state.cursor) && state.cursor >= 0 ? state.cursor % eligible.length : 0;
  const selected = Array.from({ length: Math.min(MAX_REQUESTS_PER_RUN, eligible.length) }, (_, i) => eligible[(cursor + i) % eligible.length]);
  const store = await readJson('data/retailer-offers.json');
  const offers = Array.isArray(store.offers) ? store.offers : [];
  let checked = 0;
  for (const [productId, mapping] of selected) {
    const response = await fetchImpl(API_URL + '?asin=' + encodeURIComponent(mapping.asin) + '&domain=US', {
      method: 'GET',
      headers: { 'API-KEY': apiKey, 'Content-Type': 'application/json' }
    });
    if (!response.ok) {
      console.error('Amazon price check failed for ' + productId + ': HTTP ' + response.status + '. Existing timestamp is unchanged.');
      continue;
    }
    const payload = await response.json();
    const offer = normalizeCanopyProduct(payload, { ...mapping, productId }, now);
    const index = offers.findIndex(existing => existing.productId === productId && existing.retailer === 'Amazon');
    if (index >= 0) offers[index] = offer;
    else offers.push(offer);
    checked++;
    console.log('Updated Amazon price observation for ' + productId + ' (' + (offer.status === 'approved' ? 'display-rights confirmed' : 'pending display-rights review') + ').');
  }
  store.offers = offers;
  store.updatedAt = checked ? now.toISOString() : store.updatedAt;
  await writeJson('data/retailer-offers.json', store);
  state.cursor = (cursor + selected.length) % eligible.length;
  state.lastRunAt = now.toISOString();
  state.lastCheckedCount = checked;
  await writeJson('data/retailer-price-sync-state.json', state);
  return { checked, selected: selected.map(([id]) => id), nextCursor: state.cursor };
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  runCanopyPriceSync().catch(error => {
    console.error('Canopy price sync failed:', error.message);
    process.exitCode = 1;
  });
}
