(function () {
  const DATA_URL = '/data/manufacturer-price-sources.json';
  const MAX_AGE_MS = 24 * 60 * 60 * 1000;
  let dataPromise;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const formatDate = value => {
    const date = new Date(value);
    if (!Number.isFinite(date.valueOf())) return 'Date unavailable';
    return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date) + ' UTC';
  };
  function eligible(item, now) {
    const fetched = new Date(item.fetchedAt).valueOf();
    const expires = item.expiresAt ? new Date(item.expiresAt).valueOf() : fetched + MAX_AGE_MS;
    return item.status === 'approved' && item.displayRights === true &&
      item.rightsReview === 'approved' && item.price !== null && item.price !== undefined && item.price !== '' && Number.isFinite(Number(item.price)) &&
      Number(item.price) >= 0 && /^[A-Z]{3}$/.test(String(item.currency || '').toUpperCase()) &&
      Number.isFinite(fetched) && Number.isFinite(expires) && now <= expires &&
      /^https:\/\//i.test(String(item.productUrl || ''));
  }
  async function loadData() {
    if (!dataPromise) dataPromise = fetch(DATA_URL, { cache: 'no-store' })
      .then(response => { if (!response.ok) throw new Error('Price source data unavailable'); return response.json(); })
      .catch(() => ({ products: [] }));
    return dataPromise;
  }
  async function renderCards() {
    const cards = [...document.querySelectorAll('.cn-card, .headphone-card')];
    if (!cards.length) return;
    const data = await loadData();
    const now = Date.now();
    for (const card of cards) {
      if (card.querySelector('.cn-manufacturer-price')) continue;
      const picker = card.querySelector('[data-compare-id], input[type="checkbox"][value]');
      const productId = picker?.dataset.compareId || picker?.value;
      if (!productId) continue;
      const item = (Array.isArray(data.products) ? data.products : []).find(row => row.productId === productId);
      if (!item) continue;
      const section = document.createElement('section');
      section.className = 'cn-manufacturer-price';
      section.setAttribute('aria-label', 'Manufacturer price information');
      const title = document.createElement('strong');
      title.textContent = 'Manufacturer price';
      section.append(title);
      if (eligible(item, now)) {
        const price = document.createElement('b');
        price.className = 'cn-manufacturer-price-value';
        price.textContent = new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency }).format(Number(item.price));
        const detail = document.createElement('small');
        detail.textContent = (item.priceType === 'msrp' ? 'Manufacturer suggested retail price' : 'Manufacturer direct-store price') + ' · Last checked: ' + formatDate(item.fetchedAt);
        section.append(price, detail);
      } else {
        const note = document.createElement('p');
        note.textContent = 'No manufacturer price is currently cleared for display. Check the manufacturer’s official store for its current price.';
        const detail = document.createElement('small');
        detail.textContent = 'We will only publish a price after its source, exact product variant, check date and display permission have been reviewed.';
        section.append(note, detail);
      }
      if (/^https:\/\//i.test(String(item.productUrl || ''))) {
        const link = document.createElement('a');
        link.href = item.productUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Check ' + item.manufacturer + ' price ↗';
        section.append(link);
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
  style.textContent = '.cn-manufacturer-price{margin-top:10px;padding:12px;border:1px solid #dfe7ed;border-radius:8px;background:#fff;color:#30485d;font-size:.74rem;line-height:1.5}.cn-manufacturer-price>strong{display:block;color:#173b55;margin-bottom:5px}.cn-manufacturer-price>p{margin:0 0 5px;color:#607487}.cn-manufacturer-price>small{display:block;color:#71808e;font-size:.66rem}.cn-manufacturer-price-value{display:block;font-size:1.05rem;color:#173b55}.cn-manufacturer-price>a{display:inline-block;margin-top:7px;color:#1769aa;font-weight:750;text-decoration:none}';
  document.head.append(style);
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
