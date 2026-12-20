import fs from 'node:fs/promises';
import path from 'node:path';
import { fetchSnapshot, compareCatalogueSpecs } from './detect-product-spec-changes.mjs';

const catalogue = JSON.parse(await fs.readFile('data/headphones.json', 'utf8'));
const catalogueSources = catalogue.products.map(product => ({
  id: product.id,
  category: catalogue.category,
  name: [product.brand, product.name].filter(Boolean).join(' '),
  url: product.source?.url || product.manufacturerUrl || product.sourceUrl,
  specs: product.specs,
  catalogueProduct: true
}));

const additionalSources = [
  {
    id: 'smoke-sennheiser-us-momentum-4',
    category: 'Electronics',
    name: 'Sennheiser US MOMENTUM 4 specifications',
    url: 'https://us.sennheiser-hearing.com/products/momentum-4-wireless',
    catalogueProduct: true,
    specs: { 'Battery life (ANC on)': 'Up to 60 hours', Bluetooth: '5.2', 'Driver size': '42 mm', 'Noise cancellation': 'Hybrid Adaptive ANC', Codecs: 'SBC, AAC, aptX, aptX Adaptive', Charging: 'USB-C' }
  },
  {
    id: 'smoke-fitness-garmin-265-battery-manual',
    category: 'Fitness',
    name: 'Garmin Forerunner 265 battery life manual (US)',
    url: 'https://www8.garmin.com/manuals/webhelp/GUID-F41EAFB3-6CC9-42DE-9C6C-9E358DBB0671/EN-US/GUID-1BE364B2-ADAB-4A92-A444-5C13277B4A44.html'
  },
  {
    id: 'smoke-fitness-garmin-265-product-compare',
    category: 'Fitness',
    name: 'Garmin Forerunner 265 official product comparison',
    url: 'https://www.garmin.com/en-US/compare/?compareProduct=866230&compareProduct=886785'
  },

  {
    id: 'smoke-beats-studio-pro-apple-support',
    category: 'Electronics',
    name: 'Beats Studio Pro Apple Support battery table',
    url: 'https://support.apple.com/guide/beats/devc8a939c17/26/web/26'
  },
  {
    id: 'smoke-sony-us-support-alt',
    category: 'Electronics',
    name: 'Sony WH-1000XM6 US support page alternate path',
    url: 'https://www.sony.com/electronics/support/wireless-bluetooth-headphones/wh-1000xm6/specifications'
  },
  {
    id: 'smoke-sony-us-store',
    category: 'Electronics',
    name: 'Sony WH-1000XM6 US store product page',
    url: 'https://electronics.sony.com/audio/headphones/headband/p/wh1000xm6-b'
  },
  {
    id: 'smoke-home-vitamix-5200',
    category: 'Home & Kitchen',
    name: 'Vitamix 5200',
    url: 'https://www.vitamix.com/us/en_us/products/5200-standard-getting-started'
  },
  {
    id: 'smoke-beauty-cerave-hydrating-cleanser',
    category: 'Beauty',
    name: 'CeraVe Hydrating Facial Cleanser',
    url: 'https://www.cerave.com/en-us/skincare/cleansers/hydrating-facial-cleanser'
  },
  {
    id: 'smoke-fitness-garmin-forerunner-265',
    category: 'Fitness',
    name: 'Garmin Forerunner 265 battery specifications',
    url: 'https://support.garmin.com/en-US/?faq=daNp4hnaAZ9Fg1XdFcZez5&productID=886785&tab=topics'
  },
  {
    id: 'smoke-fitness-garmin-forerunner-265-manual',
    category: 'Fitness',
    name: 'Garmin Forerunner 265 official manual specifications',
    url: 'https://www8.garmin.com/manuals/webhelp/GUID-F41EAFB3-6CC9-42DE-9C6C-9E358DBB0671/EN-GB/GUID-4DC43516-617D-462D-A436-D840D5A9D5A6.html'
  }
];
const sources = [...catalogueSources, ...additionalSources];
const results = await Promise.all(sources.map(source => fetchSnapshot({
  id: source.id,
  category: source.category,
  name: source.name,
  source: { url: source.url },
  specs: source.specs
})));

const lines = [
  '# Manufacturer source adapter smoke test',
  '',
  'Live, read-only checks of official manufacturer pages. This checks source accessibility and structured extraction only; it does not verify catalogue claims, change product data, or create a baseline.',
  '',
  '| Category | Source | Result / saved-spec coverage | Adapter | Fields extracted |',
  '|---|---|---|---|---|'
];
for (let i = 0; i < sources.length; i++) {
  const source = sources[i];
  const result = results[i];
  const identityFields = new Set(['name', 'brand', 'model', 'sku', 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'color', 'category', 'manufacturer']);
  const specificationFields = Object.keys(result.fields || {}).filter(key => !identityFields.has(key));
  const coverage = source.specs ? compareCatalogueSpecs({ category: source.category, specs: source.specs }, result.fields) : null;
  const status = result.error ? 'NEEDS ADAPTER / SOURCE CHECK' : specificationFields.length ? 'SPEC FIELDS EXTRACTED' : 'IDENTITY ONLY / NEEDS SPEC ADAPTER';
  const coverageLabel = coverage ? `; saved-spec matches ${coverage.matched}/${Object.keys(source.specs).length}` : '';
  const adapter = result.adapter || '—';
  const fields = Object.keys(result.fields || {});
  lines.push(`| ${source.category} | [${source.name}](${source.url}) | ${status}${coverageLabel} | ${adapter} | ${fields.length ? fields.join(', ') : 'none'} |`);
  if (!result.error && specificationFields.length === 0 && source.catalogueProduct) {
    try {
      const response = await fetch(source.url, { headers: { 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
      const html = await response.text();
      const terms = ['application/ld+json', 'Specifications', 'Technical Specifications', 'Battery life', 'Bluetooth', 'Weight', 'Driver', 'Codecs', 'Product details'];
      const excerpts = [];
      for (const term of terms) {
        const index = html.toLowerCase().indexOf(term.toLowerCase());
        if (index >= 0) excerpts.push(term + ': ' + html.slice(Math.max(0, index - 100), Math.min(html.length, index + 420)).replace(/\s+/g, ' '));
        if (excerpts.length >= 5) break;
      }
      lines.push(`- Identity-only diagnostics: HTTP ${response.status}; HTML bytes ${html.length}.`, ...excerpts.map(value => '  - `' + value.slice(0, 520) + '`'));
    } catch (diagnosticError) {
      lines.push('- Identity-only diagnostics unavailable: ' + diagnosticError.message);
    }
  }
  if (source.category === 'Beauty') {
    try {
      const response = await fetch(source.url, { headers: { 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
      const html = await response.text();
      const terms = ['Key Ingredients', 'Ingredients', 'Aqua / Water', 'Glycerin', 'Ceramide NP'];
      const excerpts = terms.map(term => {
        const index = html.toLowerCase().indexOf(term.toLowerCase());
        return index < 0 ? null : term + ': ' + html.slice(Math.max(0, index - 120), Math.min(html.length, index + 520)).replace(/\s+/g, ' ');
      }).filter(Boolean);
      lines.push(`- Beauty HTML diagnostics: HTTP ${response.status}; bytes ${html.length}.`, ...excerpts.map(value => '  - `' + value.slice(0, 600) + '`'));
    } catch (diagnosticError) {
      lines.push('- Beauty diagnostics unavailable: ' + diagnosticError.message);
    }
  }
  if (result.error) {
    lines.push('', `**${source.category} detail:** ${result.error}`);
    try {
      const response = await fetch(source.url, { headers: { 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
      const html = await response.text();
      const terms = ['application/ld+json', 'Bluetooth', 'Battery life', 'Specifications', 'Product Specifications', 'Ingredients', 'Key Ingredients', 'Weight'];
      const excerpts = [];
      for (const term of terms) {
        const index = html.toLowerCase().indexOf(term.toLowerCase());
        if (index >= 0) excerpts.push(term + ': ' + html.slice(Math.max(0, index - 140), Math.min(html.length, index + 440)).replace(/\s+/g, ' ').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        if (excerpts.length >= 5) break;
      }
      lines.push(`- Source diagnostics: HTTP ${response.status}; content type ${response.headers.get('content-type') || 'unknown'}; HTML bytes ${html.length}.`);
      if (excerpts.length) lines.push('- Keyword excerpts:', ...excerpts.map(value => '  - `' + value.slice(0, 560) + '`'));
    } catch (diagnosticError) {
      lines.push('- Source diagnostics unavailable: ' + diagnosticError.message);
    }
  }
}
lines.push('', '## Safety', '', '- No catalogue data was modified.', '- No verification status was changed.', '- No price, rating, review, or stock data was collected.', '- Unsupported sources remain flagged for adapter work; no values are guessed.', '');
const report = lines.join('\n');
await fs.mkdir('reports', { recursive: true });
await fs.writeFile('reports/manufacturer-source-smoke-test.md', report + '\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) {
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, report + '\n');
}
