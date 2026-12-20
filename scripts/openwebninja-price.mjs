/**
 * Normalize the current price field returned by OpenWeb Ninja Amazon listings.
 * Accepts product_price (string, number, or structured object) and the legacy
 * product_price_value field. Never falls back to original/list price.
 */
function amountFrom(value) {
  if (value && typeof value === 'object') {
    return amountFrom(value.value ?? value.amount ?? value.displayString ?? value.display_string);
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().replace(/,/g, '').replace(/[^0-9.\-]/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '-' || cleaned === '-.') return null;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : null;
}

export function normalizeOpenWebNinjaPrice(product) {
  const raw = product?.product_price ?? product?.product_price_value;
  const amount = amountFrom(raw);
  const currency = String(
    product?.currency ?? product?.product_currency ??
    (raw && typeof raw === 'object' ? raw.currency : '') ?? 'USD'
  ).trim().toUpperCase() || 'USD';
  if (amount === null || amount < 0 || !/^[A-Z]{3}$/.test(currency)) return null;
  return { amount, currency };
}
