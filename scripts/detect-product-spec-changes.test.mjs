import test from 'node:test';
import { mergeSourceSnapshotDocuments } from './merge-source-snapshots.mjs';
import assert from 'node:assert/strict';
import { extractStructuredProductFields, collectCatalogueProducts, compareCatalogueSpecs, extractShopifyProductFields, extractWooCommerceStoreProductFields, extractSpecificationTableFields, extractManufacturerSectionFields, fetchManufacturerPage, extractProductDescriptionFields, extractAppleSupportBatteryFields , fetchSnapshot, compareSourceSnapshots, extractSennheiserSpecificationFields, extractOwalaSpecificationFields, extractAppleWatchTechSpecFields, extractBeautyManufacturerFields, extractGoogleFitbitAirSpecs, extractHomeKitchenManufacturerFields, extractGarminForerunner970Fields, extractWhoop50PressReleaseFields, extractDysonAirwrapIdSpecs } from './detect-product-spec-changes.mjs';

test('extracts Product JSON-LD fields and additional properties', () => {
  const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Example Headphones","model":"X1","weight":{"@type":"QuantitativeValue","value":250,"unitCode":"GRM"},"additionalProperty":[{"@type":"PropertyValue","name":"Bluetooth","value":"5.4"}]}</script>';
  const fields = extractStructuredProductFields(html);
  assert.equal(fields.name, 'Example Headphones');
  assert.equal(fields.model, 'X1');
  assert.equal(fields.weight, '250 GRM');
  assert.equal(fields['property:bluetooth'], '5.4');
});

test('supports @graph and ignores malformed or non-product JSON-LD', () => {
  const html = '<script type="application/ld+json">{bad json</script><script type="application/ld+json">{"@graph":[{"@type":"Organization","name":"Maker"},{"@type":"Product","name":"Graph Product","sku":"ABC"}]}</script>';
  const fields = extractStructuredProductFields(html);
  assert.equal(fields.name, 'Graph Product');
  assert.equal(fields.sku, 'ABC');
  assert.equal(Object.keys(fields).length, 2);
});

test('does not guess from ordinary page text', () => {
  assert.deepEqual(extractStructuredProductFields('<h1>Product name</h1><p>Bluetooth 5.4</p>'), {});
});

test('discovers products from multiple category catalogues and editorial queue files', () => {
  const products = collectCatalogueProducts([
    { file: 'data/headphones.json', document: { category: 'Headphones', products: [{ id: 'h1', name: 'Headphone' }] } },
    { file: 'data/beauty/skin.json', document: { category: 'Beauty', products: [{ id: 'b1', name: 'Skin product' }] } },
    { file: 'content/queue/kitchen.json', document: { products: [{ id: 'k1', name: 'Kitchen product' }] } }
  ]);
  assert.deepEqual(products.map(p => p.id), ['h1', 'b1', 'k1']);
  assert.deepEqual(products.map(p => p.category), ['Headphones', 'Beauty', 'kitchen']);
});

test('infers category adapters from nested catalogue folders when records omit category', () => {
  const products = collectCatalogueProducts([
    { file: 'data/beauty/skincare/serums.json', document: { products: [{ id: 'serum-1', name: 'Serum' }] } },
    { file: 'data/home-kitchen/blenders.json', document: { products: [{ id: 'blender-1', name: 'Blender' }] } },
    { file: 'data/fitness/wearables/watch.json', document: { products: [{ id: 'watch-1', name: 'Watch' }] } }
  ]);
  assert.deepEqual(products.map(product => product.category), ['Beauty', 'Home & Kitchen', 'Fitness']);
});

test('rejects duplicate product ids across categories', () => {
  assert.throws(() => collectCatalogueProducts([
    { file: 'data/a.json', document: { products: [{ id: 'same' }] } },
    { file: 'data/b.json', document: { products: [{ id: 'same' }] } }
  ]), /Duplicate product id/);
});

test('compares saved catalogue specifications with matching manufacturer fields', () => {
  const result = compareCatalogueSpecs(
    { specs: { Weight: '250 g', Bluetooth: '5.3', Battery: '30 hours' } },
    { weight: '250 g', 'property:bluetooth': '5.4' }
  );
  assert.deepEqual(result.differences, [{ field: 'Bluetooth', sourceField: 'bluetooth', savedValue: '5.3', manufacturerValue: '5.4' }]);
  assert.deepEqual(result.unmatched, ['Battery']);
  assert.equal(result.matched, 2);
});

test('uses conservative aliases for electronics, home, beauty and fitness categories', () => {
  const cases = [
    { category: 'Headphones', specs: { Bluetooth: '5.3', Weight: '250 g' }, fields: { 'property:bluetooth version': '5.3', 'property:product weight': '250 g' } },
    { category: 'Home & Kitchen', specs: { Capacity: '1.5 L', Wattage: '1000 W' }, fields: { 'property:volume': '1.5 L', 'property:rated power': '1000 W' } },
    { category: 'Beauty', specs: { Ingredients: 'Water, Glycerin', Volume: '50 ml' }, fields: { 'property:inci ingredients': 'Water, Glycerin', 'property:net contents': '50 ml' } },
    { category: 'Fitness', specs: { 'Battery life': '7 days', 'Water resistance': '5 ATM' }, fields: { 'property:runtime': '7 days', 'property:water resistance rating': '5 ATM' } }
  ];
  for (const item of cases) {
    const result = compareCatalogueSpecs(item, item.fields);
    assert.equal(result.matched, Object.keys(item.specs).length, item.category);
    assert.deepEqual(result.differences, [], item.category);
    assert.deepEqual(result.unmatched, [], item.category);
  }
});

test('normalizes harmless manufacturer wording differences without merging conditional battery variants', () => {
  const bluetooth = compareCatalogueSpecs(
    { category: 'Headphones', specs: { Bluetooth: '5.3' } },
    { 'property:bluetooth': 'Bluetooth Specification Version 5.3 1' }
  );
  assert.deepEqual(bluetooth.differences, []);

  const battery = compareCatalogueSpecs(
    { category: 'Headphones', specs: { 'Battery life': 'Up to 30 hours' } },
    { 'property:battery life': '30 hours' }
  );
  assert.deepEqual(battery.differences, []);

  const anc = compareCatalogueSpecs(
    { category: 'Headphones', specs: { 'Noise cancellation': 'Hybrid Adaptive ANC' } },
    { 'property:noise cancellation': 'Yes' }
  );
  assert.deepEqual(anc.differences, []);

  const conflict = compareCatalogueSpecs(
    { category: 'Headphones', specs: { 'Noise cancellation': 'No' } },
    { 'property:noise cancellation': 'Yes' }
  );
  assert.equal(conflict.differences.length, 1);
});

test('matches Sennheiser specification labels and equivalent wording conservatively', () => {
  const result = compareCatalogueSpecs(
    { category: 'Headphones', specs: {
      'Battery life (ANC on)': 'Up to 60 hours',
      Bluetooth: '5.2',
      'Driver size': '42 mm',
      'Noise cancellation': 'Hybrid Adaptive ANC',
      Codecs: 'SBC, AAC, aptX, aptX Adaptive',
      Charging: 'USB-C'
    } },
    {
      'property:battery time': 'Up to 60 hrs music playtime via Bluetooth and with ANC',
      'property:connectivity': 'Bluetooth 5.2 compliant, class 1, 10 mW (max)',
      'property:transducer principle': '42mm diameter',
      'property:active noise cancellation': 'Hybrid Adaptive ANC',
      'property:codecs': 'SBC, AAC, aptX, aptX adaptive',
      'property:power supply': 'USB charging via USB-C socket'
    }
  );
  assert.equal(result.matched, 6);
  assert.deepEqual(result.unmatched, []);
  assert.deepEqual(result.differences, []);
});

test('normalizes equivalent weight units without hiding real differences', () => {
  const equivalent = compareCatalogueSpecs(
    { category: 'Headphones', specs: { Weight: 'Approx. 254 g' } },
    { 'property:weight': 'Approx. 8.96 oz' }
  );
  assert.deepEqual(equivalent.differences, []);
  assert.deepEqual(equivalent.unmatched, []);

  const different = compareCatalogueSpecs(
    { category: 'Headphones', specs: { Weight: '254 g' } },
    { 'property:weight': '300 g' }
  );
  assert.equal(different.differences.length, 1);
});

test('matches equivalent manufacturer labels for Bluetooth, noise cancellation and charging', () => {
  const result = compareCatalogueSpecs(
    { category: 'Headphones', specs: { Bluetooth: '5.3', 'Noise cancellation': 'Yes', Charging: 'USB-C' } },
    { 'property:bluetooth core version': '5.3', 'property:noise cancelling': 'Yes', 'property:charging interface': 'USB-C' }
  );
  assert.equal(result.matched, 3);
  assert.deepEqual(result.differences, []);
  assert.deepEqual(result.unmatched, []);
});

test('does not conflate conditional battery-life specifications', () => {
  const result = compareCatalogueSpecs(
    { category: 'Headphones', specs: { 'Battery life (ANC on)': '30 hours' } },
    { 'property:battery life': '40 hours' }
  );
  assert.deepEqual(result.unmatched, ['Battery life (ANC on)']);
  assert.deepEqual(result.differences, []);
});

test('extracts two-column tables inside a Specifications section', () => {
  const html = '<h2>Specifications</h2><table id="e1"><tr><td>Water rating</td><td>Swim, 5 ATM</td></tr><tr><td>Media storage</td><td>Up to 8 GB</td></tr></table>';
  const fields = extractSpecificationTableFields(html);
  assert.equal(fields['property:water rating'], 'Swim, 5 ATM');
  assert.equal(fields['property:media storage'], 'Up to 8 GB');
});

test('extracts tables headed by battery-life specification labels', () => {
  const html = '<h2>Battery Life Information</h2><table id="e1"><tr><th>Mode</th><th>Battery Life</th></tr><tr><td>Smartwatch mode</td><td>Up to 13 days</td></tr></table>';
  const fields = extractSpecificationTableFields(html);
  assert.equal(fields['property:smartwatch mode'], 'Up to 13 days');
});

test('extracts ingredients from an explicitly labelled manufacturer ingredient container', () => {
  const html = '<div class="richtext keyIngredients-details__content"><p style="text-transform: uppercase;">Aqua / Water / Eau, Glycerin, Cetearyl Alcohol, Ceramide NP, Ceramide AP, Sodium Hyaluronate, Cholesterol, Tocopherol</p></div>';
  const fields = extractManufacturerSectionFields(html);
  assert.match(fields['property:ingredients'], /Ceramide NP/);
  assert.equal(fields['property:ingredients'].split(',').length, 8);
});

test('keeps nested ingredient subsections within their labelled parent section', () => {
  const html = '<h2>Key Ingredients</h2><h3>Ceramides</h3><p>Helps restore the skin barrier.</p><h3>Ingredients</h3><p>Aqua / Water, Glycerin, Cetearyl Alcohol, Ceramide NP, Ceramide AP, Sodium Hyaluronate, Cholesterol, Tocopherol</p><h2>How to Use</h2><p>Massage gently.</p>';
  const fields = extractManufacturerSectionFields(html);
  assert.match(fields['property:ingredients'], /Sodium Hyaluronate/);
  assert.equal(fields['property:ingredients'].split(',').length, 8);
});

test('extracts Sony-labelled specification list items and manufacturer section facts', () => {
  const sony = '<ul><li class="spec-section-item"><h3 class="spec-section-item-header">BATTERY LIFE</h3><p class="spec-section-item-body">Max. 30 hrs (NC ON), Max. 40 hrs (NC OFF)</p></li><li class="spec-section-item"><h3>WEIGHT</h3><p>Approx. 254 g</p></li></ul>';
  const sonyFields = extractManufacturerSectionFields(sony);
  assert.equal(sonyFields['property:battery life'], 'Max. 30 hrs (NC ON), Max. 40 hrs (NC OFF)');
  assert.equal(sonyFields['property:weight'], 'Approx. 254 g');

  const beauty = '<h2>Key Ingredients</h2><p>Aqua / Water, Glycerin, Cetearyl Alcohol, Ceramide NP, Ceramide AP, Sodium Hyaluronate, Cholesterol, Tocopherol</p><h2>How to Use</h2><p>Massage gently.</p>';
  const beautyFields = extractManufacturerSectionFields(beauty);
  assert.match(beautyFields['property:ingredients'], /Ceramide NP/);
  assert.equal(beautyFields['property:ingredients'].split(',').length, 8);
});

test('extracts labelled specification list entries from a Product Specifications section', () => {
  const html = '<h2>Product Specifications</h2><ul><li>Capacity: 64 ounces</li><li>Product Weight: 10 lb 9-ounce</li><li>Material: BPA-free copolyester</li></ul><h2>Warranty</h2><p>Seven years.</p>';
  const fields = extractManufacturerSectionFields(html);
  assert.equal(fields['property:capacity'], '64 ounces');
  assert.equal(fields['property:product weight'], '10 lb 9-ounce');
  assert.equal(fields['property:material'], 'BPA-free copolyester');
});

test('does not report SKU, GTIN, colour or display-name variants as specification changes', () => {
  const result = compareSourceSnapshots(
    { fields: { name: 'MOMENTUM 4 Wireless - Copper', brand: 'Sennheiser', sku: '800108', gtin13: '4260752332569', color: 'Copper', 'property:noise cancellation': 'Yes' } },
    { fields: { name: 'MOMENTUM 4 Wireless - Copper', brand: 'Sennheiser', sku: '800108', gtin12: '810091274316', color: 'Copper', 'property:active noise cancellation': 'Hybrid Adaptive ANC' } }
  );
  assert.equal(result.changes.length, 1);
  assert.equal(result.changes[0].field, 'property:noise cancellation');
  assert.match(result.changes[0].reviewNote, /markup\/feed coverage change/);
  assert.deepEqual(result.newFields, [{ category: undefined, product: undefined, field: 'property:active noise cancellation', newValue: 'Hybrid Adaptive ANC', sourceUrl: undefined, reviewNote: 'Newly extracted field is not in the saved baseline. Review before extending the baseline; this may be improved parser coverage rather than a product change.' }]);
});

test('ignores harmless case and trademark changes in source snapshots and codec labels', () => {
  const snapshots = compareSourceSnapshots(
    { fields: { name: 'Momentum 4 Wireless - Copper', 'property:codecs': 'SBC, AAC, aptX™, aptX adaptive™' } },
    { name: 'Momentum 4 Wireless', fields: { name: 'MOMENTUM 4 Wireless - Copper', 'property:codecs': 'SBC, AAC, aptX, aptX adaptive' } }
  );
  assert.deepEqual(snapshots.changes, []);
  assert.deepEqual(snapshots.newFields, []);
  const catalogue = compareCatalogueSpecs(
    { category: 'Headphones', specs: { Codecs: 'SBC, AAC, aptX, aptX Adaptive' } },
    { 'property:codecs': 'SBC, AAC, aptX™, aptX adaptive™' }
  );
  assert.deepEqual(catalogue.differences, []);
});

test('reports newly observed source fields separately without treating them as changes', () => {
  const result = compareSourceSnapshots(
    { fields: { name: 'Example', weight: '254 g', bluetooth: '5.3', color: 'Black' } },
    { id: 'example', name: 'Example', category: 'Electronics', sourceUrl: 'https://manufacturer.example/product', fields: { name: 'Example', weight: '255 g', bluetooth: '5.3', driver: '40 mm' } }
  );
  assert.equal(result.changes.length, 1);
  assert.equal(result.changes[0].field, 'weight');
  assert.equal(result.newFields.length, 1);
  assert.equal(result.newFields[0].field, 'driver');
  assert.match(result.newFields[0].reviewNote, /Review before extending the baseline/);
});

test('falls back to a second official source URL when the primary source is blocked', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (String(url).includes('primary.example')) return new Response('', { status: 403 });
    return new Response('<table class="technical-specifications"><tr><td>Weight</td><td>254 g</td></tr></table>', { status: 200 });
  };
  try {
    const result = await fetchSnapshot({
      id: 'fallback-test',
      name: 'Fallback test product',
      brand: 'Example',
      category: 'Headphones',
      source: { url: 'https://primary.example/product', fallbackUrls: ['https://fallback.example/specifications'] },
      specs: { Weight: '254 g' }
    });
    assert.equal(result.error, undefined);
    assert.equal(result.sourceUrl, 'https://fallback.example/specifications');
    assert.equal(result.fields['property:weight'], '254 g');
    assert.equal(calls.filter(url => url.includes('primary.example')).length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retries a transient manufacturer HTTP 403 before accepting a successful response', async () => {
  let calls = 0;
  const response = await fetchManufacturerPage(
    'https://manufacturer.example/product',
    new AbortController().signal,
    async () => {
      calls++;
      return calls === 1 ? new Response('', { status: 403 }) : new Response('ok', { status: 200 });
    },
    0
  );
  assert.equal(response.status, 200);
  assert.equal(calls, 2);
});

test('does not retry a permanent manufacturer HTTP 404', async () => {
  let calls = 0;
  await assert.rejects(
    fetchManufacturerPage('https://manufacturer.example/missing', new AbortController().signal, async () => {
      calls++;
      return new Response('', { status: 404 });
    }, 0),
    /Manufacturer page HTTP 404/
  );
  assert.equal(calls, 1);
});

test('extracts values only from explicitly labelled manufacturer specification tables', () => {
  const html = '<table class="technical-specifications"><tr><th>Specification</th><th>Value</th></tr><tr><td>Bluetooth</td><td>5.4</td></tr><tr><td>Battery life</td><td>Up to 30 hours</td></tr></table><table><tr><td>Marketing headline</td><td>Best ever</td></tr></table>';
  const fields = extractSpecificationTableFields(html);
  assert.equal(fields['property:bluetooth'], '5.4');
  assert.equal(fields['property:battery life'], 'Up to 30 hours');
  assert.equal(fields['property:marketing headline'], undefined);
  assert.deepEqual(extractSpecificationTableFields('<table><tr><td>Weight</td><td>200 g</td></tr></table>'), {});
});

test('extracts labelled Sennheiser specification div rows', () => {
  const html = '<section class="section-wrapper specifications-section"><div class="specifications-content-wrap"><div class="table-row"><div class="table-cell">Battery time</div><div class="table-cell">Up to 60 hrs music playtime via Bluetooth and with ANC</div></div><div class="table-row"><div class="table-cell">Transducer principle</div><div class="table-cell">42mm diameter</div></div><div class="table-row"><div class="table-cell">Bluetooth Version</div><div class="table-cell">Bluetooth 5.2</div></div></div></section>';
  const fields = extractSennheiserSpecificationFields(html);
  assert.equal(fields['property:battery time'], 'Up to 60 hrs music playtime via Bluetooth and with ANC');
  assert.equal(fields['property:transducer principle'], '42mm diameter');
  assert.equal(fields['property:bluetooth version'], 'Bluetooth 5.2');
});

test('extracts Beats ANC-on and ANC-off playback values from the matching Apple Support row', () => {
  const html = '<table><tr><th>Beats device</th><th>Charging and playback time</th></tr><tr><td>Beats Studio Pro headphones</td><td>provide up to 24 hours of playback after a 2-hour charge, and up to 40 hours when you turn off Active Noise Cancellation (ANC) and Transparency mode.</td></tr><tr><td>Beats Solo 4</td><td>provide up to 50 hours of playback.</td></tr></table>';
  const fields = extractAppleSupportBatteryFields(html, 'Beats Studio Pro');
  assert.equal(fields['property:battery life (anc on)'], 'Up to 24 hours');
  assert.equal(fields['property:battery life (anc off)'], 'Up to 40 hours');
  assert.equal(fields['property:battery charge time'], '2 hours');
  assert.deepEqual(extractAppleSupportBatteryFields(html, 'Unknown Headphones'), {});
});

test('extracts explicit specifications from ProductGroup JSON-LD descriptions', () => {
  const fields = extractProductDescriptionFields('<h2>3. Technical Specifications</h2><p>42 mm dynamic transducers with a specified frequency range of 6 Hz–22 kHz. A built-in 700 mAh lithium-ion battery recharges through USB-C.</p><p>Up to 60-hour battery life and Adaptive ANC.</p>');
  assert.equal(fields['property:driver size'], '42 mm');
  assert.equal(fields['property:frequency response'], '6 Hz–22 kHz');
  assert.equal(fields['property:battery capacity'], '700 mAh');
  assert.equal(fields['property:charging'], 'USB-C');
  assert.equal(fields['property:battery life'], 'Up to 60 hours');
  assert.equal(fields['property:noise cancellation'], 'Yes');

  const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"ProductGroup","name":"MOMENTUM 4","description":"<h2>3. Technical Specifications</h2><p>42 mm dynamic transducers and 700 mAh lithium-ion battery.</p><p>Up to 60-hour battery life.</p>"}</script>';
  const structured = extractStructuredProductFields(html);
  assert.equal(structured['property:driver size'], '42 mm');
  assert.equal(structured['property:battery capacity'], '700 mAh');
});

test('extracts only explicit Shopify product and variant fields', () => {
  const fields = extractShopifyProductFields({
    title: 'Kitchen Blender', vendor: 'Example Home', product_type: 'Blender',
    variants: [{ available: true, sku: 'BL-200', barcode: '1234567890123', weight: 1800, weight_unit: 'g', options: ['Black'] }],
    options: [{ name: 'Color' }], tags: ['1000 watts'], body_html: '<p>1000 watts</p>'
  });
  assert.equal(fields.name, 'Kitchen Blender');
  assert.equal(fields.brand, 'Example Home');
  assert.equal(fields.category, 'Blender');
  assert.equal(fields.sku, 'BL-200');
  assert.equal(fields.gtin, '1234567890123');
  assert.equal(fields.weight, '1800 g');
  assert.equal(fields['variant:color'], 'Black');
  assert.equal(Object.keys(fields).some(key => key.includes('watt')), false);
  assert.deepEqual(extractShopifyProductFields({ variants: [] }), {});
  const multi = extractShopifyProductFields({ title: 'Multi variant item', variants: [{ sku: 'RED' }, { sku: 'BLUE' }] });
  assert.deepEqual(multi, { name: 'Multi variant item' });
});

test('extracts structured WooCommerce Store API product fields only', () => {
  const fields = extractWooCommerceStoreProductFields({
    name: 'Smart Blender', sku: 'SB-500', type: 'simple', weight: '2.4',
    categories: [{ name: 'Kitchen Appliances' }],
    dimensions: { length: '20', width: '15', height: '35' },
    attributes: [{ name: 'Power', terms: [{ name: '500 W' }] }, { name: 'Capacity', terms: [{ name: '1.5 L' }] }],
    description: 'Marketing copy that must not be parsed as specifications'
  });
  assert.equal(fields.name, 'Smart Blender');
  assert.equal(fields.sku, 'SB-500');
  assert.equal(fields.weight, '2.4');
  assert.equal(fields.category, 'Kitchen Appliances');
  assert.equal(fields['property:power'], '500 W');
  assert.equal(fields['property:capacity'], '1.5 L');
  assert.match(fields.dimensions, /length: 20/);
  assert.equal(Object.keys(fields).some(key => key.includes('marketing')), false);
  assert.deepEqual(extractWooCommerceStoreProductFields({ description: 'no product name' }), {});
});

test('extracts schema.org Product microdata without guessing arbitrary page text', () => {
  const html = '<div itemscope itemtype="https://schema.org/Product"><span itemprop="name">Kitchen Blender</span><meta itemprop="model" content="BL-200"><span itemprop="weight">1.8 kg</span></div>';
  const fields = extractStructuredProductFields(html);
  assert.equal(fields.name, 'Kitchen Blender');
  assert.equal(fields.model, 'BL-200');
  assert.equal(fields.weight, '1.8 kg');
  assert.deepEqual(extractStructuredProductFields('<div><span itemprop="name">Not a product</span></div>'), {});
});

test('extracts the Schema.org Product.specification property as well as additionalProperty', () => {
  const html = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Example Tumbler","specification":[{"@type":"PropertyValue","name":"Capacity","value":"30 oz"},{"@type":"PropertyValue","propertyID":"Material","value":"Stainless steel"}]}</script>';
  const fields = extractStructuredProductFields(html);
  assert.equal(fields['property:capacity'], '30 oz');
  assert.equal(fields['property:material'], 'Stainless steel');
});

test('extracts Owala capacity-specific dimensions and labelled product features', () => {
  const html = '<h2>Product Features</h2><ul><li>Triple-layer insulated</li><li>Leak-proof lid</li><li>Dishwasher-safe lid and hand-washable cup</li><li>Cup holder friendly</li></ul><h2>Product Details</h2><h3>Dimensions</h3><ul><li>12oz: 5.91(H) x 3.4(D)</li><li>20oz: 8.13(H) x 3.4(D)</li></ul>';
  const fields = extractOwalaSpecificationFields(html, { specs: { Capacity: '20 oz' } });
  assert.equal(fields['property:dimensions'], '8.13(H) x 3.4(D)');
  assert.equal(fields['property:lid'], 'Leak-proof lid');
  assert.equal(fields['property:care'], 'Dishwasher-safe lid and hand-washable cup');
  assert.equal(fields['property:features'], 'Cup holder friendly');
});

test('merges only new pending-review source baselines and preserves existing snapshots', () => {
  const existing = { formatVersion: 2, products: { old: { fields: { 'property:weight': '10 g' } } } };
  const incoming = { formatVersion: 2, products: {
    old: { fields: { 'property:weight': '11 g' } },
    fresh: { baselineStatus: 'pending-human-review', fields: { 'property:capacity': '24 oz' } },
    unsupported: { baselineStatus: 'pending-human-review', fields: { name: 'No spec fields' } },
    failed: { baselineStatus: 'pending-human-review', error: 'HTTP 403', fields: {} }
  } };
  const result = mergeSourceSnapshotDocuments(existing, incoming);
  assert.deepEqual(result.added, ['fresh']);
  assert.equal(result.document.products.old.fields['property:weight'], '10 g');
  assert.equal(result.document.products.fresh.fields['property:capacity'], '24 oz');
  assert.equal(result.document.products.unsupported, undefined);
  assert.equal(result.document.products.failed, undefined);
});

test('extracts only labelled specifications and ingredients from Shopify product body HTML', () => {
  const product = {
    title: 'Example skincare',
    vendor: 'Example Brand',
    body_html: '<h2>Key Ingredients</h2><ul><li>Water, Glycerin, Niacinamide, Panthenol, Ceramide NP, Sodium Hyaluronate</li></ul><h2>Product Specifications</h2><ul><li>Net contents: 50 ml</li></ul><p>Marketing copy says this is the best product ever.</p>'
  };
  const fields = extractShopifyProductFields(product);
  assert.equal(fields.brand, 'Example Brand');
  assert.equal(fields['property:ingredients'], 'Water, Glycerin, Niacinamide, Panthenol, Ceramide NP, Sodium Hyaluronate');
  assert.equal(fields['property:net contents'], '50 ml');
  assert.equal(fields['property:marketing copy'], undefined);
});

test('extracts Apple Watch Ultra 3 specifications only from its official tech-spec page', () => {
  const html = '<h1>Apple Watch Ultra 3 - Tech Specs</h1><h3>Material and Finish</h3><p>Titanium case, Grade 5</p><h3>Size and Weight</h3><ul><li>Height: 49mm</li></ul><h3>Chip</h3><p>64GB capacity</p><h3>Display</h3><p>Up to 3,000 nits peak brightness</p><h3>Power and Battery Life</h3><p>Up to 42 hours of normal use</p><p>Up to 72 hours in Low Power Mode</p><h3>Durability</h3><p>Water resistance 100m</p>';
  const fields = extractAppleWatchTechSpecFields(html);
  assert.equal(fields['property:case material'], 'Grade 5 titanium');
  assert.equal(fields['property:case size'], '49 mm');
  assert.equal(fields['property:battery life'], 'Up to 42 hours normal use; up to 72 hours Low Power Mode');
  assert.equal(fields['property:water resistance'], '100 m');
  assert.equal(fields['property:display peak brightness'], 'Up to 3,000 nits');
  assert.equal(fields['property:storage'], '64 GB');
  assert.deepEqual(extractAppleWatchTechSpecFields('<h1>Other product</h1><p>Water resistance 100m</p>'), {});
});

test('extracts EOS Beauty facts only when explicit manufacturer wording is present', () => {
  const html = '<h1>Vanilla Cashmere Body Lotion</h1><p>A silky lotion delivers 24 hours of moisture.</p><h2>KEY INGREDIENTS</h2><p>Shea Butter + Shea Oil</p><p>Vitamin E</p><p>Glycerin</p><p>Free of: Parabens, Phthalates, Gluten, Drying Alcohols, Synthetic Dyes</p><p>100% Vegan & Cruelty-Free</p>';
  const fields = extractBeautyManufacturerFields(html, { id: 'eos-vanilla', brand: 'eos', name: 'Vanilla Cashmere' });
  assert.equal(fields['property:moisture claim'], '24-hour moisture');
  assert.equal(fields['property:key ingredients'], 'Shea butter, shea oil, vitamin E and glycerin');
  assert.equal(fields['property:free-from claims'], 'Parabens, Phthalates, Gluten, Drying Alcohols, Synthetic Dyes');
  assert.equal(fields['property:formula claims'], '100% vegan and cruelty-free');
});

test('extracts Medicube pack, ingredients and pad format from explicit product details', () => {
  const html = '<h1>Zero Pore Pads</h1><p>Zero Pore Pad for Exfoliation and Pore Care with AHA & BHA, 70 Pads (1 Pack)</p><p>Key ingredients Fruit Complex (AHA), 0.45% White Willow Bark (Natural BHA Source), Cypress Tree Leaf</p><p>Dual textured facial pads</p>';
  const fields = extractBeautyManufacturerFields(html, { id: 'medicube-zero-pore-pad-2', brand: 'medicube', name: 'Zero Pore Pad 2.0' });
  assert.equal(fields['property:pack size'], '70 pads');
  assert.equal(fields['property:key ingredients'], 'Fruit Complex (AHA), 0.45% White Willow Bark (Natural BHA Source), Cypress Tree Leaf');
  assert.equal(fields['property:format'], 'Dual-textured facial pads');
});

test('extracts Biodance format, main ingredients and wear time from explicit directions', () => {
  const html = '<h1>Bio Collagen-Real Deep Mask</h1><p>Our hydrogel mask contains probiotics.</p><h2>Main ingredients</h2><ul><li>Low-Molecular Weight Collagen Peptide</li><li>Galactomyces</li><li>Oligo Hyaluronic Acid</li><li>Niacinamide</li></ul><h2>How to use</h2><p>Apply the mask at the end of your skincare routine and leave it on overnight.</p><p>Apply the mask and leave the mask on for 3-4 hours or until it becomes transparent.</p>';
  const fields = extractBeautyManufacturerFields(html, { id: 'biodance-mask', brand: 'Biodance', name: 'Bio-Collagen Real Deep Mask' });
  assert.equal(fields['property:format'], 'Hydrogel mask');
  assert.equal(fields['property:main ingredients'], 'Low-Molecular Weight Collagen Peptide, Galactomyces, Oligo Hyaluronic Acid, Niacinamide');
  assert.equal(fields['property:wear time'], 'Overnight or 3–4 hours during daytime');
});

test('extracts Google Fitbit Air specifications from the official technical-specs page', () => {
  const html = '<h1>Tech Specs & Battery Life of Google Fitbit Air</h1><p>Battery life of up to 7 days.</p><p>Radio transceiver: Bluetooth 5.0</p><p>Water resistant up to 50 meters.</p><p>Dimensions (without band) Length: 1.4 in (34.9 mm) Width: 0.7 in (17 mm) Height: 0.3 in (8.3 mm)</p><p>0.01 lb (5.2 g) without band 0.03 lb (12 g) with band</p><p>Optical heart rate monitor</p><p>3-axis accelerometer + gyroscope</p><p>Red and infrared sensors for oxygen saturation (SpO2) monitoring</p>';
  const fields = extractGoogleFitbitAirSpecs(html);
  assert.equal(fields['property:battery life'], 'Up to 7 days');
  assert.equal(fields['property:connectivity'], 'Bluetooth 5.0');
  assert.equal(fields['property:water resistance'], 'Up to 50 m');
  assert.equal(fields['property:dimensions'], '34.9 × 17 × 8.3 mm (without band)');
  assert.equal(fields['property:weight'], '5.2 g without band; 12 g with band');
  assert.equal(fields['property:sensors'], 'Optical heart-rate monitor, accelerometer, gyroscope and SpO₂ sensors');
});

test('extracts Stanley Quencher official specifications', () => {
  const html = '<p>Our durable 30 oz tumbler is made with recycled stainless steel. The double-wall vacuum insulation will keep your water cold for 9 hours and iced for 40 hours.</p><p>90% recycled 18/8 stainless steel, BPA-free</p><p>Weight: 1.18 lb.</p><p>Dimensions: 3.54 x 5.43 x 11.02 in.</p>';
  const fields = extractHomeKitchenManufacturerFields(html, { id: 'stanley-quencher-h2o-30oz', brand: 'Stanley' });
  assert.equal(fields['property:capacity'], '30 oz');
  assert.equal(fields['property:cold retention'], 'Up to 9 hours');
  assert.equal(fields['property:iced retention'], 'Up to 40 hours');
  assert.equal(fields['property:material'], '90% recycled 18/8 stainless steel');
  assert.equal(fields['property:weight'], '1.18 lb');
  assert.equal(fields['property:dimensions'], '3.54 × 5.43 × 11.02 in');
});

test('extracts HydroJug Traveler official specification fields', () => {
  const html = '<h2>Specifications</h2><p>Capacity 40 oz / 1183 mL</p><p>Dimensions 3.9 × 6 × 9.84 in</p><p>Weight 20 oz</p><p>Material 18/8 Stainless Steel</p><p>Insulation Triple-wall vacuum</p><p>Keeps cold up to 24hrs / hot up to 6hrs</p>';
  const fields = extractHomeKitchenManufacturerFields(html, { id: 'hydrojug-traveler-40oz', brand: 'HydroJug' });
  assert.equal(fields['property:capacity'], '40 oz');
  assert.equal(fields['property:dimensions'], '3.9 × 6 × 9.84 in');
  assert.equal(fields['property:weight'], '20 oz');
  assert.equal(fields['property:material'], '18/8 stainless steel');
  assert.equal(fields['property:insulation'], 'Triple-wall vacuum insulated');
  assert.equal(fields['property:temperature retention'], 'Cold up to 24 hours; hot up to 6 hours');
});

test('extracts Garmin Forerunner 970 battery life from its official owner manual', () => {
  const html = '<h1>Forerunner 970 Watch</h1><h2>Battery Life Information</h2><p>GPS Only GNSS mode Up to 26 hr.</p><p>Smartwatch mode with activity tracking, phone notifications, and wrist-based heart rate Up to 15 d.</p>';
  const fields = extractGarminForerunner970Fields(html, { id: 'garmin-forerunner-970' });
  assert.equal(fields['property:battery life'], 'Up to 15 days smartwatch mode; up to 26 hours GPS mode');
});

test('extracts WHOOP 5.0 battery claim from its official press release', () => {
  const html = '<h1>WHOOP Unveils WHOOP® 5.0 and WHOOP® MG</h1><p>These devices offer 14-day battery life in a sleeker form.</p>';
  const fields = extractWhoop50PressReleaseFields(html, { id: 'whoop-5' });
  assert.equal(fields['property:battery life'], '14-day battery life');
  assert.deepEqual(extractWhoop50PressReleaseFields('<h1>Other device</h1><p>14-day battery life</p>', { id: 'whoop-5' }), {});
});

test('extracts Dyson Airwrap i.d. technical specifications from official product details', () => {
  const html = '<h1>Dyson Airwrap i.d. multi-styler and dryer Straight+Wavy</h1><h2>Specifications</h2><p>Weight 1.4 lb</p><p>Power/Heat setting 3 heat, 3 speed</p><p>Cable Length 6.56 ft</p><p>Air Flow 13.5 l/s</p><p>Voltage 120V</p><p>Wattage 1,300 W</p>';
  const fields = extractDysonAirwrapIdSpecs(html, { id: 'dyson-airwrap-id-straight-wavy' });
  assert.equal(fields['property:weight'], '1.4 lb');
  assert.equal(fields['property:power'], '1,300 W');
  assert.equal(fields['property:voltage'], '120 V');
  assert.equal(fields['property:heat and speed settings'], '3 heat settings; 3 speed settings');
  assert.equal(fields['property:air flow'], '13.5 L/s');
  assert.equal(fields['property:cable length'], '6.56 ft');
});
