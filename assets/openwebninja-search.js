(function () {
  'use strict';
  const API = 'https://comparenest-api.pickbetter.workers.dev/api/search';
  const escapeText = value => String(value ?? '');
  const safeHttps = value => {
    try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; }
    catch (_) { return ''; }
  };
  const money = product => {
    const value = Number(product.product_price_value);
    const currency = String(product.currency || 'USD').toUpperCase();
    if (currency !== 'USD' || !Number.isFinite(value) || value < 0) return '';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  };
  function mount() {
    const homeForm = document.querySelector('form.search-box');
    const catalogueTools = document.querySelector('.catalogue-tools');
    if (!homeForm && !catalogueTools) return;
    const panel = document.createElement('section');
    panel.className = 'cn-live-search';
    panel.setAttribute('aria-label', 'Live Amazon US product search');
    panel.innerHTML = '<div class="cn-live-search-head"><div><p class="eyebrow">LIVE RETAILER SEARCH</p><h2>Search Amazon US</h2><p>Find current listings and compare what is available. Results are fetched when you search.</p></div><span class="cn-live-search-source">AMAZON US</span></div><form class="cn-live-search-form"><label class="sr-only" for="cn-live-query">Search Amazon US products</label><input id="cn-live-query" type="search" minlength="3" maxlength="120" placeholder="Try Sony WH-1000XM6, air fryer, smartwatch…" required><button type="submit">Search Amazon ↗</button></form><p class="cn-live-search-status" role="status" aria-live="polite">Search results are not loaded until you submit a query.</p><div class="cn-live-search-results"></div><p class="cn-live-search-foot">Amazon US listing data supplied by OpenWeb Ninja. Prices and availability can change; confirm on Amazon before purchasing. Results are live search snapshots, not independently verified CompareNest offers. No price history is stored.</p>';
    const style = document.createElement('style');
    style.textContent = '.cn-live-search{max-width:1200px;margin:24px auto;padding:22px;background:#fff;border:1px solid #dce6ed;border-radius:12px;box-shadow:0 10px 28px #10283f0a}.cn-live-search-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.cn-live-search .eyebrow{margin:0 0 6px;color:#1769aa;font-size:.65rem;font-weight:850;letter-spacing:.13em}.cn-live-search h2{margin:0;color:#10283f;font-size:1.35rem;letter-spacing:-.04em}.cn-live-search-head p:not(.eyebrow){margin:7px 0;color:#687989;font-size:.8rem;line-height:1.6}.cn-live-search-source{font-size:.65rem;font-weight:850;letter-spacing:.08em;color:#526b7d;background:#eef4f8;border-radius:5px;padding:7px 9px;white-space:nowrap}.cn-live-search-form{display:flex;gap:9px;margin:14px 0}.cn-live-search-form input{flex:1;min-width:0;border:1px solid #cfdae3;border-radius:7px;padding:12px;font:inherit}.cn-live-search-form button{border:0;border-radius:7px;background:#1769aa;color:white;padding:0 16px;font:inherit;font-size:.78rem;font-weight:800;cursor:pointer}.cn-live-search-status{font-size:.75rem;color:#687989}.cn-live-search-results{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.cn-live-result{min-width:0;border:1px solid #e0e8ee;border-radius:9px;padding:12px;display:flex;flex-direction:column;gap:8px}.cn-live-result img{width:100%;height:145px;object-fit:contain;background:#f7f9fb;border-radius:6px}.cn-live-result h3{font-size:.82rem;line-height:1.4;color:#183b55;margin:0}.cn-live-result-price{font-size:1.1rem;font-weight:850;color:#10283f}.cn-live-result-meta{font-size:.68rem;color:#687989}.cn-live-result a{margin-top:auto;color:#1769aa;font-size:.75rem;font-weight:800;text-decoration:none}.cn-live-search-foot{font-size:.66rem;color:#71808e;line-height:1.6;margin:13px 0 0}.cn-live-search[aria-busy=true] .cn-live-search-form button{opacity:.65;pointer-events:none}@media(max-width:760px){.cn-live-search-results{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.cn-live-search{padding:16px}.cn-live-search-results{grid-template-columns:1fr}.cn-live-result{display:grid;grid-template-columns:92px 1fr;align-items:start}.cn-live-result img{height:92px;grid-row:span 4}.cn-live-result a{margin-top:0}.cn-live-search-form{flex-direction:column}.cn-live-search-form button{min-height:42px}}';
    document.head.append(style);
    if (homeForm) homeForm.insertAdjacentElement('afterend', panel);
    else catalogueTools.insertAdjacentElement('afterend', panel);
    const form = panel.querySelector('form');
    const input = panel.querySelector('input');
    const status = panel.querySelector('.cn-live-search-status');
    const results = panel.querySelector('.cn-live-search-results');
    const params = new URLSearchParams(location.search);
    const initialQuery = params.get('q');
    if (initialQuery) input.value = initialQuery;
    function renderProducts(payload, checkedAt) {
      const products = Array.isArray(payload?.data?.data?.products) ? payload.data.data.products :
        Array.isArray(payload?.data?.products) ? payload.data.products :
        Array.isArray(payload?.products) ? payload.products : [];
      results.replaceChildren();
      if (!products.length) { status.textContent = 'No products were returned for this search. Try a more specific model or different wording.'; return; }
      const fragment = document.createDocumentFragment();
      products.slice(0, 12).forEach(product => {
        const title = escapeText(product.product_title || 'Amazon product listing');
        const url = safeHttps(product.product_url);
        const imageUrl = safeHttps(product.product_photo);
        const card = document.createElement('article'); card.className = 'cn-live-result';
        if (imageUrl) { const img = document.createElement('img'); img.src = imageUrl; img.alt = title; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; card.append(img); }
        const heading = document.createElement('h3'); heading.textContent = title; card.append(heading);
        const price = money(product);
        const priceNode = document.createElement('div'); priceNode.className = 'cn-live-result-price'; priceNode.textContent = price || 'Price unavailable'; card.append(priceNode);
        const rating = Number(product.product_star_rating);
        const count = Number(product.product_num_ratings);
        const meta = document.createElement('p'); meta.className = 'cn-live-result-meta';
        meta.textContent = (Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) + ' / 5 Amazon rating' : 'Amazon rating unavailable') + (Number.isFinite(count) && count > 0 ? ' · ' + count.toLocaleString('en-US') + ' ratings' : '') + (product.is_prime ? ' · Prime' : '');
        card.append(meta);
        if (url && new URL(url).hostname === 'www.amazon.com') { const link = document.createElement('a'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'View on Amazon ↗'; card.append(link); }
        fragment.append(card);
      });
      results.append(fragment);
      status.textContent = products.length + ' Amazon US listings returned · checked ' + new Intl.DateTimeFormat('en-US', {dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(checkedAt)) + ' UTC. Showing up to 12.';
    }
    async function search(query) {
      const clean = String(query || '').trim();
      if (clean.length < 3 || clean.length > 120) { status.textContent = 'Enter at least 3 characters (maximum 120).'; return; }
      panel.setAttribute('aria-busy', 'true'); status.textContent = 'Searching Amazon US…'; results.replaceChildren();
      try {
        const response = await fetch(API + '?query=' + encodeURIComponent(clean) + '&page=1', { headers: { accept: 'application/json' }, cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Search failed (' + response.status + ').');
        renderProducts(payload, payload.checkedAt || new Date().toISOString());
        if (typeof window.gtag === 'function') window.gtag('event', 'amazon_search', { search_term: clean, result_count: payload.data?.data?.products?.length || payload.data?.products?.length || 0 });
      } catch (error) {
        status.textContent = error.message || 'Search is temporarily unavailable. Please try again later.';
      } finally { panel.removeAttribute('aria-busy'); }
    }
    form.addEventListener('submit', event => { event.preventDefault(); search(input.value); });
    if (initialQuery) search(initialQuery);
    window.CompareNestAmazonSearch = { search };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
})();