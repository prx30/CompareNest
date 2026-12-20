(function () {
  'use strict';

  const STORAGE_KEY = 'comparenest.shopping-location.v1';
  const GEO_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
  const ZIP_PATTERN = /^\d{5}(?:-\d{4})?$/;
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

  function readLocation() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return value && ZIP_PATTERN.test(value.zipCode || '') ? value : null;
    } catch (_) { return null; }
  }

  function saveLocation(zipCode, details) {
    const value = {
      zipCode,
      city: details?.city || '',
      state: details?.state || '',
      source: details?.source || 'user-entered',
      updatedAt: new Date().toISOString()
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); }
    catch (_) { return false; }
    window.dispatchEvent(new CustomEvent('comparenest:locationchange', { detail: value }));
    return true;
  }

  function clearLocation() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    window.dispatchEvent(new CustomEvent('comparenest:locationchange', { detail: null }));
  }

  function render() {
    if (document.querySelector('.cn-location-panel')) return;
    const header = document.querySelector('.site-header');
    if (!header) return;

    const panel = document.createElement('section');
    panel.className = 'cn-location-panel';
    panel.setAttribute('aria-label', 'Shopping location');
    panel.innerHTML = `
      <div class="cn-location-inner">
        <div class="cn-location-copy">
          <strong>Shopping location</strong>
          <span class="cn-location-summary" aria-live="polite">Set a US ZIP code for location-aware shopping information.</span>
        </div>
        <form class="cn-location-form">
          <label class="sr-only" for="cn-shopping-zip">US ZIP code</label>
          <input id="cn-shopping-zip" name="zip" inputmode="numeric" autocomplete="postal-code" maxlength="10" placeholder="US ZIP code" pattern="\\d{5}(-\\d{4})?" aria-describedby="cn-location-status">
          <button type="submit">Save ZIP</button>
        </form>
        <div class="cn-location-actions">
          <button class="cn-location-detect" type="button">Use my location</button>
          <button class="cn-location-clear" type="button" hidden>Clear</button>
        </div>
        <small class="cn-location-status" id="cn-location-status" role="status">Optional. Your saved ZIP stays in this browser.</small>
      </div>`;
    header.insertAdjacentElement('afterend', panel);

    const input = panel.querySelector('input');
    const summary = panel.querySelector('.cn-location-summary');
    const status = panel.querySelector('.cn-location-status');
    const clear = panel.querySelector('.cn-location-clear');
    const detect = panel.querySelector('.cn-location-detect');

    function paint() {
      const saved = readLocation();
      if (saved) {
        input.value = saved.zipCode;
        summary.textContent = 'Shopping ZIP: ' + saved.zipCode + (saved.city ? ' · ' + saved.city + (saved.state ? ', ' + saved.state : '') : '');
        clear.hidden = false;
        status.textContent = saved.source === 'device-location'
          ? 'ZIP estimated from your device location. Check it is correct before relying on local availability.'
          : 'ZIP saved on this device only. Retailer prices may still vary by location.';
      } else {
        input.value = '';
        summary.textContent = 'Set a US ZIP code for location-aware shopping information.';
        clear.hidden = true;
        status.textContent = 'Optional. Your saved ZIP stays in this browser.';
      }
    }

    panel.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const zipCode = input.value.trim();
      if (!ZIP_PATTERN.test(zipCode)) {
        status.textContent = 'Enter a valid 5-digit US ZIP code (or ZIP+4).';
        input.focus();
        return;
      }
      if (!saveLocation(zipCode, { source: 'user-entered' })) {
        status.textContent = 'This browser could not save your ZIP. Check its storage settings.';
        return;
      }
      paint();
    });

    detect.addEventListener('click', () => {
      if (!navigator.geolocation) {
        status.textContent = 'Location detection is not available in this browser. Enter your ZIP code instead.';
        return;
      }
      detect.disabled = true;
      status.textContent = 'Requesting your permission to detect your approximate location…';
      navigator.geolocation.getCurrentPosition(async position => {
        try {
          const url = new URL(GEO_URL);
          url.searchParams.set('latitude', String(position.coords.latitude));
          url.searchParams.set('longitude', String(position.coords.longitude));
          url.searchParams.set('localityLanguage', 'en');
          const response = await fetch(url.toString(), { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' });
          if (!response.ok) throw new Error('Location lookup unavailable');
          const result = await response.json();
          const zipCode = String(result.postcode || '').trim();
          if (String(result.countryCode || '').toUpperCase() !== 'US' || !ZIP_PATTERN.test(zipCode)) {
            status.textContent = 'We could not identify a reliable US ZIP code from this location. Please enter your US ZIP code manually.';
            return;
          }
          if (!saveLocation(zipCode, {
            city: result.city || result.locality || '',
            state: result.principalSubdivision || '',
            source: 'device-location'
          })) {
            status.textContent = 'Location found, but this browser could not save it. Enter your ZIP code manually.';
            return;
          }
          paint();
        } catch (_) {
          status.textContent = 'We could not convert your location into a ZIP code. You can enter it manually.';
        } finally {
          detect.disabled = false;
        }
      }, error => {
        detect.disabled = false;
        const message = error.code === 1
          ? 'Location permission was not granted. You can enter your ZIP code manually.'
          : 'We could not detect your location. You can enter your ZIP code manually.';
        status.textContent = message;
      }, { enableHighAccuracy: false, maximumAge: 0, timeout: 12000 });
    });

    clear.addEventListener('click', () => {
      clearLocation();
      paint();
      status.textContent = 'Saved shopping ZIP cleared from this browser.';
    });

    paint();
  }

  const style = document.createElement('style');
  style.textContent = `
    .cn-location-panel{background:#f1f6fa;border-bottom:1px solid #dce6ed;color:#243c50}
    .cn-location-inner{max-width:1440px;margin:0 auto;padding:11px 6.5vw;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    .cn-location-copy{display:grid;gap:1px;margin-right:auto;min-width:180px}
    .cn-location-copy strong{font-size:.76rem;color:#173b55}
    .cn-location-summary{font-size:.68rem;color:#63788a}
    .cn-location-form{display:flex;gap:6px}
    .cn-location-form input{width:118px;min-width:0;border:1px solid #cbd9e4;border-radius:6px;padding:8px 9px;background:#fff;color:#243c50;font:inherit;font-size:.72rem}
    .cn-location-form button,.cn-location-actions button{border:1px solid #cbd9e4;border-radius:6px;padding:8px 10px;background:#fff;color:#285675;font:inherit;font-size:.68rem;font-weight:750;cursor:pointer}
    .cn-location-form button{background:#1769aa;border-color:#1769aa;color:#fff}
    .cn-location-actions{display:flex;gap:6px}
    .cn-location-status{flex-basis:100%;font-size:.63rem;color:#748697}
    .cn-location-panel button:disabled{opacity:.6;cursor:wait}
    .cn-location-panel button:focus-visible,.cn-location-panel input:focus-visible{outline:3px solid #e9a94d;outline-offset:2px}
    @media(max-width:650px){.cn-location-inner{padding:10px 6vw;gap:8px}.cn-location-copy{flex-basis:100%}.cn-location-form{flex:1}.cn-location-form input{flex:1;width:70px}.cn-location-actions button,.cn-location-form button{padding:8px 9px;font-size:.65rem}}
  `;
  document.head.append(style);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, { once: true });
  else render();

  window.CompareNestLocation = {
    get: readLocation,
    set: saveLocation,
    clear: clearLocation
  };
})();