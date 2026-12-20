(function () {
  const DATA_URL = '/data/retailer-offers.json';
  const MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const formatDate = value => {
    const date = new Date(value);
    if (!Number.isFinite(date.valueOf())) return 'Date unavailable';
    return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date) + ' UTC';
  };
  const isDisplayEligible = offer => {
    const fetched = new Date(offer.fetchedAt).valueOf();
    const expires = offer.expiresAt ? new Date(offer.expiresAt).valueOf() : fetched + MAX_AGE_MS;
    return offer.status === 'approved' && offer.providerDisplayRights === true &&
      (offer.match?.method === 'human-reviewed' || Number(offer.match?.confidence) >= 0.98) &&
      Number.isFinite(fetched) && Number.isFinite(expires) &&
      Number.isFinite(Number(offer.price?.amount)) && Number(offer.price.amount) >= 0 &&
      /^[A-Z]{3}$/.test(String(offer.price.currency || '').toUpperCase()) &&
      /^https:\/\//i.test(String(offer.productUrl || ''));
  };
  async function renderCards() {
    const cards = [...document.querySelectorAll('.cn-card, .headphone-card')];
    if (!cards.length) return;
    let offers = [];
    try {
      const response = await fetch(DATA_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('Offer data unavailable');
      const data = await response.json();
      offers = Array.isArray(data.offers) ? data.offers : [];
    } catch (_) {
      offers = [];
    }
    const now = Date.now();
    const published = offers.filter(isDisplayEligible);
    const shoppingLocation = window.CompareNestLocation?.get?.() || null;
    for (const card of cards) {
      const picker = card.querySelector('[data-compare-id], input[type="checkbox"][value]');
      const productId = picker?.dataset.compareId || picker?.value;
      if (!productId || card.querySelector('.cn-retailer-prices')) continue;
      const matching = published.filter(offer => offer.productId === productId)
        .sort((a, b) => new Date(b.fetchedAt) - new Date(a.fetchedAt));
      const section = document.createElement('section');
      section.className = 'cn-retailer-prices';
      section.setAttribute('aria-label', 'Retailer price checks');
      if (!matching.length) {
        section.innerHTML = '<strong>Retailer prices</strong><p>No approved retailer price feed is connected for this product yet.</p><small>We will show a separate last-checked date for each retailer when verified offers become available.</small>';
      } else {
        section.innerHTML = '<strong>Retailer prices</strong>' + matching.map(offer => {
          const stale = now - new Date(offer.fetchedAt).valueOf() > MAX_AGE_MS || (offer.expiresAt && now > new Date(offer.expiresAt).valueOf());
          const offerZip = String(offer.location?.zipCode || offer.zipCode || '');
          const locationLabel = shoppingLocation
            ? (offerZip === shoppingLocation.zipCode ? 'Checked for ZIP ' + shoppingLocation.zipCode : 'Not verified for your ZIP ' + shoppingLocation.zipCode)
            : (offerZip ? 'Checked for ZIP ' + offerZip : 'Location not specified');
          return '<div class="cn-retailer-price-row"><span><b>' + escapeHtml(offer.retailer) + '</b><small>Last checked: ' + escapeHtml(formatDate(offer.fetchedAt)) + '</small><small>' + escapeHtml(locationLabel) + '</small></span><span><b>' + escapeHtml(new Intl.NumberFormat('en-US', { style: 'currency', currency: offer.price.currency }).format(Number(offer.price.amount))) + '</b><small>' + (stale ? 'Outdated — check retailer for current price' : 'Price check current') + '</small></span><a href="' + escapeHtml(offer.productUrl) + '" target="_blank" rel="noopener noreferrer">View retailer ↗</a></div>';
        }).join('');
      }
      card.append(section);
    }
  }
  let renderQueue = Promise.resolve();
  function render() {
    renderQueue = renderQueue.then(renderCards).catch(() => {});
    return renderQueue;
  }
  const style = document.createElement('style');
  style.textContent = '.cn-retailer-prices{margin-top:12px;padding:12px;border:1px solid #dfe7ed;border-radius:8px;background:#f8fafc;color:#30485d;font-size:.74rem;line-height:1.5}.cn-retailer-prices>strong{display:block;margin-bottom:7px;color:#173b55}.cn-retailer-prices>p{margin:0 0 4px;color:#607487}.cn-retailer-prices>small{color:#71808e}.cn-retailer-price-row{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding:9px 0;border-top:1px solid #e3eaf0}.cn-retailer-price-row span{display:grid;gap:2px}.cn-retailer-price-row span:nth-child(2){text-align:right}.cn-retailer-price-row small{font-size:.65rem;color:#71808e}.cn-retailer-price-row a{grid-column:1/-1;color:#1769aa;font-weight:750;text-decoration:none}';
  document.head.append(style);
  window.addEventListener('comparenest:locationchange', () => {
    document.querySelectorAll('.cn-retailer-prices').forEach(node => node.remove());
    render();
  });
  const start = () => {
    render();
    const target = document.querySelector('.catalogue-grid') || document.body;
    if (target && 'MutationObserver' in window) {
      const observer = new MutationObserver(() => render());
      observer.observe(target, { childList: true, subtree: true });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();