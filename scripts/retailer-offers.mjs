const allowedAvailability = new Set(['in-stock', 'out-of-stock', 'preorder', 'backorder', 'unknown']);
const allowedConditions = new Set(['new', 'used', 'refurbished', 'open-box', 'unknown']);
const allowedMatchMethods = new Set(['gtin', 'upc', 'ean', 'mpn', 'asin', 'merchant-sku', 'human-reviewed']);
const allowedStatuses = new Set(['pending-review', 'approved', 'rejected', 'expired']);
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function normalizeOffer(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Offer must be an object');
  const price = Number(input.price?.amount);
  const currency = String(input.price?.currency || '').toUpperCase();
  const url = String(input.productUrl || '');
  const fetchedAt = input.fetchedAt ? new Date(input.fetchedAt) : null;
  const matchConfidence = Number(input.match?.confidence);
  const errors = [];
  const required = ['id', 'productId', 'provider', 'retailer', 'market', 'condition', 'availability', 'productUrl', 'fetchedAt', 'status'];
  for (const key of required) if (!input[key]) errors.push('missing ' + key);
  if (!Number.isFinite(price) || price < 0) errors.push('price.amount must be a non-negative number');
  if (!/^[A-Z]{3}$/.test(currency)) errors.push('price.currency must be an ISO 4217 code');
  if (!/^https:\/\//i.test(url)) errors.push('productUrl must use HTTPS');
  if (!fetchedAt || Number.isNaN(fetchedAt.valueOf())) errors.push('fetchedAt must be a valid timestamp');
  if (!allowedAvailability.has(input.availability)) errors.push('invalid availability');
  if (!allowedConditions.has(input.condition)) errors.push('invalid condition');
  if (!allowedMatchMethods.has(input.match?.method)) errors.push('invalid match method');
  if (!Number.isFinite(matchConfidence) || matchConfidence < 0 || matchConfidence > 1) errors.push('match.confidence must be between 0 and 1');
  if (!allowedStatuses.has(input.status)) errors.push('invalid status');
  if (input.affiliateUrl && !/^https:\/\//i.test(input.affiliateUrl)) errors.push('affiliateUrl must use HTTPS');
  if (input.expiresAt && Number.isNaN(new Date(input.expiresAt).valueOf())) errors.push('expiresAt must be a valid timestamp');
  if (errors.length) return { valid: false, errors };
  return { valid: true, offer: {
    id: String(input.id), productId: String(input.productId), provider: String(input.provider),
    retailer: String(input.retailer), market: String(input.market).toUpperCase(), condition: input.condition,
    price: { amount: price, currency }, availability: input.availability, productUrl: url,
    affiliateUrl: input.affiliateUrl || null, fetchedAt: fetchedAt.toISOString(),
    expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
    match: { method: input.match.method, confidence: matchConfidence, evidence: input.match.evidence || null },
    status: input.status, providerDisplayRights: input.providerDisplayRights === true, attribution: input.attribution || null
  }};
}

export function isOfferFresh(offer, now = new Date()) {
  if (!offer?.fetchedAt) return false;
  const fetched = new Date(offer.fetchedAt).valueOf();
  const expiry = offer.expiresAt ? new Date(offer.expiresAt).valueOf() : fetched + MAX_AGE_MS;
  return Number.isFinite(fetched) && Number.isFinite(expiry) && now.valueOf() <= expiry;
}

export function canPublishOffer(offer, now = new Date()) {
  const result = normalizeOffer(offer);
  if (!result.valid) return false;
  const matchApproved = offer.match.method === 'human-reviewed' || offer.match.confidence >= 0.98;
  return offer.status === 'approved' && matchApproved && isOfferFresh(offer, now) && offer.providerDisplayRights === true;
}

export function getOfferDisplayStatus(offer, now = new Date()) {
  const fetched = new Date(offer?.fetchedAt).valueOf();
  if (!Number.isFinite(fetched)) return { label: 'Check date unavailable', current: false };
  const current = isOfferFresh(offer, now) && now.valueOf() - fetched <= MAX_AGE_MS;
  return { label: current ? 'Price check current' : 'Update overdue', current };
}
