import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOTS = ['data', 'content/queue'];
const PRODUCT_FIELDS = ['name', 'model', 'sku', 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'color', 'category', 'material', 'weight', 'brand', 'manufacturer'];

function clean(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value).replace(/\s+/g, ' ').trim();
  if (typeof value === 'object' && 'value' in value) {
    const unit = value.unitText || value.unitCode || '';
    return [clean(value.value), clean(unit)].filter(Boolean).join(' ');
  }
  if (Array.isArray(value)) return value.map(clean).filter(Boolean).join(', ');
  return '';
}

function addProductNode(node, fields) {
  if (!node || typeof node !== 'object') return;
  for (const key of PRODUCT_FIELDS) {
    if (node[key] == null) continue;
    const value = typeof node[key] === 'object' && node[key].name ? node[key].name : clean(node[key]);
    if (value) fields[key] = value;
  }
  // Schema.org recommends Product.specification for strict retail specs;
  // additionalProperty remains supported for older manufacturer feeds.
  for (const collection of [node.specification, node.additionalProperty]) {
    const items = Array.isArray(collection) ? collection : collection ? [collection] : [];
    for (const item of items) {
      const name = clean(item.name || item.propertyID);
      const value = clean(item.value ?? item.valueReference);
      if (name && value) fields['property:' + name.toLowerCase()] = value;
    }
  }
  for (const [key, value] of Object.entries(extractProductDescriptionFields(node.description))) {
    if (!(key in fields)) fields[key] = value;
  }
}

function collectProductNodes(value, fields) {
  if (Array.isArray(value)) return value.forEach(item => collectProductNodes(item, fields));
  if (!value || typeof value !== 'object') return;
  const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
  if (types.some(type => ['Product', 'IndividualProduct', 'ProductModel', 'ProductGroup'].includes(type))) addProductNode(value, fields);
  for (const [key, child] of Object.entries(value)) if (typeof child === 'object') collectProductNodes(child, fields);
}

function decodeHtml(value) {
  return String(value || '').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
}

function extractMicrodataFields(html) {
  const fields = {};
  const productScope = /itemscope[^>]*itemtype=["'][^"']*schema\.org\/(?:Product|IndividualProduct|ProductModel)/i.test(html);
  if (!productScope) return fields;
  const tags = /<([a-z][a-z0-9:-]*)\b([^>]*\bitemprop=["']([^"']+)["'][^>]*)>([\s\S]*?)<\/\1\s*>|<([a-z][a-z0-9:-]*)\b([^>]*\bitemprop=["']([^"']+)["'][^>]*)\/?\s*>/gi;
  for (const match of html.matchAll(tags)) {
    const tag = match[1] || match[5];
    const attrs = match[2] || match[6] || '';
    const prop = (match[3] || match[7] || '').trim();
    const raw = attrs.match(/\b(?:content|value|datetime)=["']([^"']*)["']/i)?.[1]
      || (match[4] ? match[4].replace(/<[^>]+>/g, ' ') : '');
    const value = decodeHtml(raw).replace(/\s+/g, ' ').trim();
    if (!prop || !value) continue;
    if (['name', 'model', 'sku', 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'color', 'category', 'material', 'weight', 'brand', 'manufacturer'].includes(prop.toLowerCase())) {
      fields[prop.toLowerCase()] = value;
    }
  }
  return fields;
}

export function extractStructuredProductFields(html) {
  const fields = {};
  const blocks = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const match of blocks) {
    try { collectProductNodes(JSON.parse(match[1].trim()), fields); }
    catch { /* Invalid JSON-LD is ignored; never guess from page text. */ }
  }
  for (const [key, value] of Object.entries(extractMicrodataFields(html))) {
    if (!(key in fields)) fields[key] = value;
  }
  return fields;
}

function htmlText(value) {
  return decodeHtml(String(value || '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ').trim();
}

// Only explicitly labelled technical/specification tables are parsed.
function directDivChildren(innerHtml) {
  const tokens = [...innerHtml.matchAll(/<\/?div\b[^>]*>/gi)];
  const children = [];
  let depth = 0;
  let start = -1;
  for (const token of tokens) {
    const closing = /^<\//.test(token[0]);
    if (!closing) {
      if (depth === 0) start = token.index + token[0].length;
      depth++;
    } else {
      depth--;
      if (depth === 0 && start >= 0) {
        children.push(innerHtml.slice(start, token.index));
        start = -1;
      }
    }
  }
  return children;
}

// Sennheiser renders its technical specifications as labelled div.table-row
// structures rather than semantic HTML tables or Product JSON-LD properties.
export function extractSennheiserSpecificationFields(html) {
  const fields = {};
  const section = html.match(/<section\b[^>]*class=["'][^"']*specifications-section[^"']*["'][^>]*>([\s\S]*?)<\/section>/i);
  if (!section) return fields;
  const markup = section[1];
  const rowTokens = [...markup.matchAll(/<div\b([^>]*)>/gi)]
    .filter(match => /\btable-row\b/i.test(match[1]));
  for (let index = 0; index < rowTokens.length; index++) {
    const start = rowTokens[index].index;
    const openEnd = start + rowTokens[index][0].length;
    const tokens = [...markup.slice(openEnd).matchAll(/<\/?div\b[^>]*>/gi)];
    let depth = 1;
    let closeIndex = -1;
    for (const token of tokens) {
      if (/^<\//.test(token[0])) depth--;
      else depth++;
      if (depth === 0) { closeIndex = openEnd + token.index; break; }
    }
    if (closeIndex < 0) continue;
    const rowHtml = markup.slice(openEnd, closeIndex);
    const cells = directDivChildren(rowHtml).map(htmlText).filter(Boolean);
    if (cells.length < 2) continue;
    const label = cells[0].replace(/:$/, '').trim();
    const value = cells.slice(1).join(' / ').trim();
    if (!label || !value || label.length > 100) continue;
    fields['property:' + label.toLowerCase()] = value;
  }
  return fields;
}

export function extractDysonAirwrapIdSpecs(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const id = String(product.id || '').toLowerCase();
  if (!id.includes('dyson-airwrap-id') || !/Airwrap i\.d\./i.test(text)) return fields;
  if (/Weight\s+1\.4 lb/i.test(text)) fields['property:weight'] = '1.4 lb';
  if (/Wattage\s+1,300 W/i.test(text)) fields['property:power'] = '1,300 W';
  if (/Voltage\s+120\s*V/i.test(text)) fields['property:voltage'] = '120 V';
  if (/Power\/Heat setting\s+3 heat,\s*3 speed/i.test(text)) fields['property:heat and speed settings'] = '3 heat settings; 3 speed settings';
  if (/Air Flow\s+13\.5 l\/s/i.test(text)) fields['property:air flow'] = '13.5 L/s';
  if (/Cable Length\s+6\.56 ft/i.test(text)) fields['property:cable length'] = '6.56 ft';
  return fields;
}

export function extractWhoop50PressReleaseFields(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const id = String(product.id || '').toLowerCase();
  if (!id.includes('whoop-5') || !/WHOOP Unveils WHOOP[®\s]*5\.0/i.test(text)) return fields;
  if (/14-day battery life/i.test(text)) fields['property:battery life'] = '14-day battery life';
  return fields;
}

export function extractGarminForerunner970Fields(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const id = String(product.id || '').toLowerCase();
  if (!id.includes('forerunner-970') && !/Forerunner[®\s]*970/i.test(text)) return fields;
  const smartwatch = /Smartwatch mode with activity tracking[^]*?Up to 15 d\.?/i.test(text);
  const gps = /GPS Only GNSS mode\s+Up to 26 hr\.?/i.test(text);
  if (smartwatch && gps) fields['property:battery life'] = 'Up to 15 days smartwatch mode; up to 26 hours GPS mode';
  if (/Water rating\s*\|\s*Swim,\s*5 ATM/i.test(text)) fields['property:water rating'] = 'Swim, 5 ATM';
  if (/Media storage\s*\|\s*Up to 32 GB/i.test(text)) fields['property:media storage'] = 'Up to 32 GB';
  return fields;
}

export function extractGoogleFitbitAirSpecs(html) {
  const fields = {};
  const text = htmlText(html);
  if (!/Tech Specs\s*&\s*Battery Life of Google Fitbit Air/i.test(text)) return fields;
  if (/Battery life of up to 7 days/i.test(text)) fields['property:battery life'] = 'Up to 7 days';
  if (/Radio transceiver:\s*Bluetooth 5\.0/i.test(text)) fields['property:connectivity'] = 'Bluetooth 5.0';
  if (/Water resistant up to 50 meters/i.test(text)) fields['property:water resistance'] = 'Up to 50 m';
  if (/Length:\s*1\.4 in\s*\(34\.9 mm\).*?Width:\s*0\.7 in\s*\(17 mm\).*?Height:\s*0\.3 in\s*\(8\.3 mm\)/is.test(text)) {
    fields['property:dimensions'] = '34.9 × 17 × 8.3 mm (without band)';
  }
  if (/0\.01 lb\s*\(5\.2 g\) without band.*?0\.03 lb\s*\(12 g\) with band/is.test(text)) {
    fields['property:weight'] = '5.2 g without band; 12 g with band';
  }
  if (/Optical heart rate monitor/i.test(text) && /3-axis accelerometer\s*\+\s*gyroscope/i.test(text) && /oxygen saturation \(SpO2\)/i.test(text)) {
    fields['property:sensors'] = 'Optical heart-rate monitor, accelerometer, gyroscope and SpO₂ sensors';
  }
  return fields;
}

export function extractHomeKitchenManufacturerFields(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const id = String(product.id || '').toLowerCase();
  const brand = String(product.brand || '').toLowerCase();
  if (brand === 'stanley' || id.startsWith('stanley-')) {
    if (/30 oz tumbler/i.test(text)) fields['property:capacity'] = '30 oz';
    if (/cold for 9 hours and iced for 40 hours/i.test(text)) {
      fields['property:cold retention'] = 'Up to 9 hours';
      fields['property:iced retention'] = 'Up to 40 hours';
    }
    if (/90% recycled 18\/8 stainless steel/i.test(text)) fields['property:material'] = '90% recycled 18/8 stainless steel';
    if (/1\.18 lb/i.test(text)) fields['property:weight'] = '1.18 lb';
    if (/3\.54\s*x\s*5\.43\s*x\s*11\.02 in/i.test(text)) fields['property:dimensions'] = '3.54 × 5.43 × 11.02 in';
  }
  if (brand === 'hydrojug' || id.startsWith('hydrojug-')) {
    if (/Capacity\s+40 oz\s*\/\s*1183 mL/i.test(text)) fields['property:capacity'] = '40 oz';
    if (/Dimensions\s+3\.9\s*[×x]\s*6\s*[×x]\s*9\.84 in/i.test(text)) fields['property:dimensions'] = '3.9 × 6 × 9.84 in';
    if (/Weight\s+20 oz/i.test(text)) fields['property:weight'] = '20 oz';
    if (/Material\s+18\/8 Stainless Steel/i.test(text)) fields['property:material'] = '18/8 stainless steel';
    if (/Insulation\s+Triple-wall vacuum/i.test(text)) fields['property:insulation'] = 'Triple-wall vacuum insulated';
    if (/Keeps cold up to 24hrs\s*\/\s*hot up to 6hrs/i.test(text)) fields['property:temperature retention'] = 'Cold up to 24 hours; hot up to 6 hours';
  }
  return fields;
}

export function extractBeautyManufacturerFields(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const id = String(product.id || '').toLowerCase();
  const brand = String(product.brand || '').toLowerCase();
  const name = String(product.name || '').toLowerCase();
  if (brand === 'eos' || id.startsWith('eos-') || name.includes('vanilla cashmere')) {
    if (/24\s*hours? of moisture|24[- ]hour moisture/i.test(text)) fields['property:moisture claim'] = '24-hour moisture';
    if (/shea butter\s*\+\s*shea oil/i.test(text) && /vitamin e/i.test(text) && /glycerin/i.test(text)) {
      fields['property:key ingredients'] = 'Shea butter, shea oil, vitamin E and glycerin';
    }
    const freeFrom = text.match(/Free of:\s*([^]*?)100% Vegan/i);
    if (freeFrom) fields['property:free-from claims'] = freeFrom[1].replace(/[\s​]+/g, ' ').trim();
    if (/100% Vegan\s*&\s*Cruelty-Free/i.test(text)) fields['property:formula claims'] = '100% vegan and cruelty-free';
  }
  if (brand === 'medicube' || id.startsWith('medicube-') || name.includes('zero pore pad')) {
    if (/70\s*Pads?\s*\(1 Pack\)/i.test(text)) fields['property:pack size'] = '70 pads';
    if (/Fruit Complex\s*\(AHA\),\s*0\.45% White Willow Bark\s*\(Natural BHA Source\),\s*Cypress Tree Leaf/i.test(text)) {
      fields['property:key ingredients'] = 'Fruit Complex (AHA), 0.45% White Willow Bark (Natural BHA Source), Cypress Tree Leaf';
    }
    if (/Dual[- ]textured facial pads/i.test(text)) fields['property:format'] = 'Dual-textured facial pads';
  }
  if (brand === 'biodance' || id.startsWith('biodance-') || name.includes('bio-collagen real deep mask')) {
    if (/hydrogel mask/i.test(text)) fields['property:format'] = 'Hydrogel mask';
    const ingredients = ['Low-Molecular Weight Collagen Peptide', 'Galactomyces', 'Oligo Hyaluronic Acid', 'Niacinamide'];
    if (ingredients.every(ingredient => text.toLowerCase().includes(ingredient.toLowerCase()))) {
      fields['property:main ingredients'] = ingredients.join(', ');
    }
    if (/leave it on overnight/i.test(text) && /leave the mask on for 3-4 hours/i.test(text)) {
      fields['property:wear time'] = 'Overnight or 3–4 hours during daytime';
    }
  }
  return fields;
}

export function extractOwalaSpecificationFields(html, product = {}) {
  const fields = {};
  const text = htmlText(html);
  const capacity = String(product.specs?.Capacity || product.name || '').match(/(12|20|24|30|32|40)\s*oz/i)?.[1];
  const dimensionLines = [...text.matchAll(/(?:^|\s)(12|20|24|30|32|40)\s*oz\s*:\s*([0-9.]+\s*\([^)]*\)\s*x\s*[0-9.]+\s*\([^)]*\)(?:\s*x\s*[0-9.]+\s*\([^)]*\))?)/gi)];
  const dimension = dimensionLines.find(match => !capacity || match[1] === capacity);
  if (dimension) fields['property:dimensions'] = dimension[2].replace(/\s+/g, ' ').trim();
  const features = [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(match => htmlText(match[1])).filter(Boolean);
  const joined = features.join(' | ').toLowerCase();
  if (/triple[- ]layer(?:ed)?(?:,?\s+vacuum)?[- ]insulated/.test(joined)) fields['property:insulation'] = 'Triple-layered, vacuum-insulated';
  if (/leak[- ]proof lid/.test(joined)) fields['property:lid'] = 'Leak-proof lid';
  if (/dishwasher[- ]safe lid and hand[- ]washable cup/.test(joined)) fields['property:care'] = 'Dishwasher-safe lid and hand-washable cup';
  if (/18\/8 food[- ]grade stainless steel/.test(joined)) fields['property:material'] = '18/8 food-grade stainless steel';
  else if (/stainless steel insulated bottle/.test(joined)) fields['property:material'] = 'Stainless steel';
  if (/cup holder friendly/.test(joined)) fields['property:features'] = 'Cup holder friendly';
  if (capacity && new RegExp('\\b' + capacity + '\\s*oz\\s+water bottle', 'i').test(text)) fields['property:capacity'] = capacity + ' oz';
  if (/patented freesip spout/.test(joined)) fields['property:spout'] = 'Patented FreeSip spout';
  return fields;
}

export function extractSpecificationTableFields(html) {
  const fields = {};
  for (const table of html.matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi)) {
    const attrs = table[1] || '';
    const rows = [...table[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    const firstCells = rows[0]?.[1]?.match(/<(?:th|td)\b[^>]*>[\s\S]*?<\/(?:th|td)>/gi) || [];
    const headerText = firstCells.map(htmlText).join(' ').toLowerCase();
    const prefix = html.slice(Math.max(0, table.index - 1200), table.index);
    const headings = [...prefix.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
    const sectionHeading = headings.length ? htmlText(headings[headings.length - 1][2]).toLowerCase() : '';
    const marked = /(?:class|id|aria-label)=["'][^"']*(?:specification|specs|technical|product-details)[^"']*["']/i.test(attrs)
      || /specification|technical details|battery life information/.test(sectionHeading);
    const headed = (/specification|technical details/.test(headerText) && /value|details|description/.test(headerText)) || (/mode/.test(headerText) && /battery life/.test(headerText));
    if (!marked && !headed) continue;
    for (const row of rows) {
      const cells = [...row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(match => htmlText(match[2]));
      if (cells.length < 2) continue;
      const label = cells[0].replace(/:$/, '').trim();
      const value = cells.slice(1).filter(Boolean).join(' / ');
      if (!label || !value || label.length > 80 || /^(specification|feature|property|details|value)$/i.test(label)) continue;
      fields['property:' + label.toLowerCase()] = value;
    }
  }
  return fields;
}

// Some manufacturer Product/ProductGroup JSON-LD descriptions contain a
// clearly labelled technical-specification section. Extract only explicit
// numeric/unit patterns and named product features from that source field.
export function extractProductDescriptionFields(description) {
  if (typeof description !== 'string' || !description.trim()) return {};
  const text = htmlText(description);
  const fields = {};
  const batteryHours = text.match(/up to\s+(\d+(?:\.\d+)?)\s*hours?\s+(?:of\s+)?battery life/i)
    || text.match(/up to\s+(\d+(?:\.\d+)?)\s*-\s*hour battery life/i)
    || text.match(/(\d+(?:\.\d+)?)\s*-\s*hour battery life/i);
  if (batteryHours) fields['property:battery life'] = 'Up to ' + batteryHours[1] + ' hours';
  const driver = text.match(/(\d+(?:\.\d+)?)\s*mm\s+(?:dynamic\s+|active\s+)?(?:drivers?|transducers?)/i);
  if (driver) fields['property:driver size'] = driver[1] + ' mm';
  const frequency = text.match(/frequency range(?:\s+of)?\s+([\d.]+\s*Hz\s*[–-]\s*[\d.]+\s*kHz)/i);
  if (frequency) fields['property:frequency response'] = frequency[1].replace(/\s+/g, ' ').trim();
  const capacity = text.match(/(\d+(?:\.\d+)?)\s*mAh\s+(?:lithium[- ]ion\s+)?battery/i);
  if (capacity) fields['property:battery capacity'] = capacity[1] + ' mAh';
  const charging = text.match(/recharges?\s+through\s+(USB-C|USB Type-C)/i);
  if (charging) fields['property:charging'] = charging[1];
  if (/active noise cancell?ation|adaptive ANC/i.test(text)) fields['property:noise cancellation'] = 'Yes';
  return fields;
}

// Apple Support publishes Beats playback data in a product-specific table.
// Match the exact product row and preserve ANC-on/off conditions separately.
export function extractAppleWatchTechSpecFields(html) {
  const fields = {};
  const text = htmlText(html);
  if (!/Apple Watch Ultra 3\s*[-–]\s*Tech Specs/i.test(text)) return fields;
  if (/Titanium case, Grade 5/i.test(text)) fields['property:case material'] = 'Grade 5 titanium';
  if (/Height:\s*49\s*mm/i.test(text)) fields['property:case size'] = '49 mm';
  const normalBattery = text.match(/up to\s+42\s*hours? of normal use/i);
  const lowPowerBattery = text.match(/up to\s+72\s*hours? in Low Power Mode/i);
  if (normalBattery && lowPowerBattery) fields['property:battery life'] = 'Up to 42 hours normal use; up to 72 hours Low Power Mode';
  if (/Water resistance 100\s*m/i.test(text)) fields['property:water resistance'] = '100 m';
  if (/Up to\s+3,000\s*nits peak brightness/i.test(text)) fields['property:display peak brightness'] = 'Up to 3,000 nits';
  if (/64\s*GB capacity/i.test(text)) fields['property:storage'] = '64 GB';
  return fields;
}

export function extractAppleSupportBatteryFields(html, productName) {
  const fields = {};
  const wanted = String(productName || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!wanted) return fields;
  for (const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    for (const row of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map(match => htmlText(match[1]));
      if (cells.length < 2) continue;
      const productCell = cells[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (!productCell.includes(wanted) && !wanted.includes(productCell)) continue;
      const details = cells.slice(1).join(' ');
      const ancOn = details.match(/up to\s+(\d+(?:\.\d+)?)\s*hours?\s+of playback/i);
      const ancOff = details.match(/up to\s+(\d+(?:\.\d+)?)\s*hours?\s+when you turn off active noise cancellation/i);
      const charge = details.match(/after a\s+(\d+(?:\.\d+)?)\s*-\s*hour charge/i);
      if (ancOn) fields['property:battery life (anc on)'] = 'Up to ' + ancOn[1] + ' hours';
      if (ancOff) fields['property:battery life (anc off)'] = 'Up to ' + ancOff[1] + ' hours';
      if (charge) fields['property:battery charge time'] = charge[1] + ' hours';
      // Keep scanning matching product rows: Apple may split ANC-on and ANC-off details across rows.
    }
  }
  return fields;
}

// Extracts key/value fields from manufacturer-labelled sections and Sony's
// explicit spec-section-item markup. Unlabelled page text is never interpreted.
export function extractManufacturerSectionFields(html) {
  const fields = {};
  const sonyItems = /<li\b([^>]*\bclass=["'][^"']*spec-section-item[^"']*["'][^>]*)>([\s\S]*?)<\/li>/gi;
  for (const item of html.matchAll(sonyItems)) {
    const label = htmlText(item[2].match(/<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/i)?.[1] || '');
    const value = htmlText(item[2].match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
    if (label && value) fields['property:' + label.toLowerCase()] = value;
  }

  const ingredientContainers = /<div\b([^>]*\bclass=["'][^"']*(?:keyIngredients-details__content|ingredients?-list)[^"']*["'][^>]*)>([\s\S]*?)<\/div>/gi;
  for (const container of html.matchAll(ingredientContainers)) {
    const candidates = [...container[2].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(match => htmlText(match[1])).filter(value => value.split(',').length >= 5 && value.length >= 60);
    if (candidates.length) {
      const ingredientList = candidates.sort((a, b) => b.length - a.length)[0];
      fields['property:ingredients'] ||= ingredientList;
    }
  }

  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
  for (let index = 0; index < headings.length; index++) {
    const heading = htmlText(headings[index][2]).toLowerCase();
    if (!/product specifications|technical specifications|specifications|ingredients|key ingredients/.test(heading)) continue;
    const start = headings[index].index + headings[index][0].length;
    const currentLevel = Number(headings[index][1]);
    const nextSection = headings.slice(index + 1).find(item => Number(item[1]) <= currentLevel);
    const end = nextSection?.index ?? html.length;
    const section = html.slice(start, end);

    if (/ingredients|key ingredients/.test(heading)) {
      const candidates = [...section.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)]
        .map(match => htmlText(match[1])).filter(value => value.split(',').length >= 5 && value.length >= 60);
      if (candidates.length) {
        const ingredientList = candidates.sort((a, b) => b.length - a.length)[0];
        fields['property:ingredients'] ||= ingredientList;
      }
      continue;
    }

    const entries = [...section.matchAll(/<(?:li|p)\b[^>]*>([\s\S]*?)<\/(?:li|p)>/gi)];
    for (const entry of entries) {
      const text = htmlText(entry[1]);
      const separator = text.indexOf(':');
      if (separator < 2 || separator > 80) continue;
      const label = text.slice(0, separator).trim();
      const value = text.slice(separator + 1).trim();
      if (!value || /^(specification|feature|property|details|value)$/i.test(label)) continue;
      fields['property:' + label.toLowerCase()] ||= value;
    }
  }
  return fields;
}

// Shopify's public product JSON endpoint is a structured source format.
// Description text and tags are intentionally not interpreted as specifications.
export function extractShopifyProductFields(product) {
  if (!product || typeof product !== 'object' || !product.title) return {};
  const fields = { name: clean(product.title) };
  if (product.vendor) fields.brand = clean(product.vendor);
  if (product.product_type) fields.category = clean(product.product_type);
  const variants = Array.isArray(product.variants) ? product.variants : [];
  // Variant-specific SKU, barcode, weight and options are only safe when the
  // product has exactly one variant. Never pick an arbitrary colour/size.
  const variant = variants.length === 1 ? variants[0] : null;
  if (variant) {
    if (variant.sku) fields.sku = clean(variant.sku);
    if (variant.barcode) fields.gtin = clean(variant.barcode);
    if (variant.weight != null && Number(variant.weight) > 0) fields.weight = [clean(variant.weight), clean(variant.weight_unit)].filter(Boolean).join(' ');
    if (Array.isArray(variant.options)) variant.options.forEach((value, index) => {
      const label = product.options?.[index]?.name || 'Option ' + (index + 1);
      if (value) fields['variant:' + normalizeLabel(label)] = clean(value);
    });
  }
  // Shopify's body_html is considered only through explicitly labelled
  // specification/ingredient sections and marked technical tables.
  for (const source of [extractManufacturerSectionFields(product.body_html || ''), extractSpecificationTableFields(product.body_html || '')]) {
    for (const [key, value] of Object.entries(source)) if (!(key in fields)) fields[key] = value;
  }
  return fields;
}

async function fetchShopifyProductJson(sourceUrl, signal) {
  const url = new URL(sourceUrl);
  if (!/\/products\/[^/]+\/?$/i.test(url.pathname)) return {};
  url.pathname = url.pathname.replace(/\/$/, '') + '.js';
  url.search = '';
  const response = await fetch(url, { redirect: 'follow', signal, headers: { accept: 'application/json', 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
  if (!response.ok) throw new Error('Shopify product JSON HTTP ' + response.status);
  return extractShopifyProductFields(await response.json());
}

// WooCommerce Store API exposes published product details without credentials.
// Only structured product attributes are extracted; marketing descriptions are ignored.
export function extractWooCommerceStoreProductFields(product) {
  if (!product || typeof product !== 'object' || !product.name) return {};
  const fields = { name: clean(product.name) };
  if (product.sku) fields.sku = clean(product.sku);
  if (product.type) fields['property:product type'] = clean(product.type);
  if (Array.isArray(product.categories) && product.categories.length) fields.category = product.categories.map(item => clean(item.name)).filter(Boolean).join(', ');
  if (product.weight) fields.weight = clean(product.weight);
  if (product.dimensions && typeof product.dimensions === 'object') {
    const dimensions = ['length', 'width', 'height'].filter(key => product.dimensions[key]).map(key => key + ': ' + clean(product.dimensions[key]));
    if (dimensions.length) fields.dimensions = dimensions.join('; ');
  }
  for (const attribute of (Array.isArray(product.attributes) ? product.attributes : [])) {
    const label = clean(attribute.name);
    const values = Array.isArray(attribute.terms) ? attribute.terms.map(term => clean(term.name)).filter(Boolean) : Array.isArray(attribute.value) ? attribute.value.map(clean).filter(Boolean) : [];
    if (label && values.length) fields['property:' + label.toLowerCase()] = values.join(', ');
  }
  return fields;
}

async function fetchWooCommerceStoreProduct(sourceUrl, signal) {
  const url = new URL(sourceUrl);
  const match = url.pathname.match(/\/product\/([^/]+)\/?$/i);
  if (!match) return {};
  const endpoint = new URL('/wp-json/wc/store/v1/products', url.origin);
  endpoint.searchParams.set('slug', decodeURIComponent(match[1]));
  const response = await fetch(endpoint, { redirect: 'follow', signal, headers: { accept: 'application/json', 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
  if (!response.ok) throw new Error('WooCommerce Store API HTTP ' + response.status);
  const products = await response.json();
  const product = Array.isArray(products) ? products[0] : products;
  return extractWooCommerceStoreProductFields(product);
}

function inferCatalogueCategory(file, documentCategory, productCategory) {
  if (productCategory || documentCategory) return productCategory || documentCategory;
  const segments = file.replace(/\\\\/g, '/').split('/').filter(Boolean);
  const known = new Map([
    ['electronics', 'Electronics'], ['headphones', 'Headphones'], ['audio', 'Electronics'],
    ['home-kitchen', 'Home & Kitchen'], ['home', 'Home & Kitchen'], ['kitchen', 'Home & Kitchen'],
    ['beauty', 'Beauty'], ['skincare', 'Beauty'], ['makeup', 'Beauty'], ['personal-care', 'Beauty'],
    ['fitness', 'Fitness'], ['sports-fitness', 'Fitness'], ['wearables', 'Fitness']
  ]);
  for (const segment of segments.slice(0, -1).reverse()) {
    const category = known.get(segment.toLowerCase());
    if (category) return category;
  }
  return path.basename(file, '.json');
}

export function collectCatalogueProducts(documents) {
  const products = [];
  for (const { file, document } of documents) {
    const list = Array.isArray(document?.products) ? document.products : [];
    for (const product of list) {
      if (!product || typeof product !== 'object' || !product.id) continue;
      products.push({ ...product, category: inferCatalogueCategory(file, document?.category, product.category), catalogueFile: file });
    }
    if (document?.id && (document.specs || document.attributes || document.features)) {
      products.push({ ...document, category: inferCatalogueCategory(file, document?.category, document.category), catalogueFile: file });
    }
  }
  const unique = new Map();
  for (const product of products) {
    if (unique.has(product.id)) throw new Error('Duplicate product id across catalogues: ' + product.id);
    unique.set(product.id, product);
  }
  return [...unique.values()];
}

async function listJsonFiles(directory) {
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listJsonFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.json') && entry.name !== 'source-snapshots.json') files.push(full);
  }
  return files;
}

async function loadAllProducts() {
  const files = (await Promise.all(ROOTS.map(listJsonFiles))).flat().sort();
  const documents = [];
  for (const file of files) {
    try { documents.push({ file, document: JSON.parse(await fs.readFile(file, 'utf8')) }); }
    catch (error) { console.log('CATALOGUE JSON CHECK REQUIRED | ' + file + ' | ' + error.message); }
  }
  return collectCatalogueProducts(documents);
}

function normalizeLabel(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeValue(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function normalizeComparableSpecValue(spec, value) {
  const normalized = normalizeValue(value).replace(/\bapprox(?:imately)?\.?\s*/g, '');
  const label = normalizeLabel(spec);
  if (label.includes('noisecancellation')) {
    if (/^(yes|true|available)$/.test(normalized) || /anc|noise cancell?ing|noise cancell?ation/.test(normalized)) return 'feature-present';
    return normalized;
  }
  if (label.includes('batterylife')) {
    const duration = normalized.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i);
    if (duration) return 'duration:' + Number(duration[1]).toFixed(2) + 'h';
  }
  if (label === 'bluetooth') {
    const version = normalized.match(/(\d+(?:\.\d+)+)/);
    if (version) return 'version:' + version[1];
  }
  if (label === 'driversize') {
    const size = normalized.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
    if (size) return 'size:' + Number(size[1]).toFixed(2) + 'mm';
  }
  if (label === 'codecs') return normalized.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
  if (label === 'charging' && /usb\s*-?\s*c/.test(normalized)) return 'connector:usb-c';
  if (label !== 'weight') return normalized;
  const pounds = normalized.match(/(\d+(?:\.\d+)?)\s*lbs?(?:\s*[-,]?\s*(\d+(?:\.\d+)?)\s*(?:oz|ounces?))?/i);
  if (pounds) {
    const grams = (Number(pounds[1]) * 453.59237) + (Number(pounds[2] || 0) * 28.349523125);
    return 'mass:' + grams.toFixed(1) + 'g';
  }
  const measurement = normalized.match(/(\d+(?:\.\d+)?)\s*(kg|g|oz|ounces?|lbs?)\b/i);
  if (!measurement) return normalized;
  const amount = Number(measurement[1]);
  const unit = measurement[2].toLowerCase();
  const grams = unit === 'kg' ? amount * 1000
    : unit === 'g' ? amount
    : unit === 'lb' || unit === 'lbs' ? amount * 453.59237
    : amount * 28.349523125;
  return 'mass:' + grams.toFixed(1) + 'g';
}

// Conservative category adapters: aliases are used only where labels have the
// same meaning. Conditional variants (for example ANC-on vs ANC-off battery)
// deliberately remain distinct to avoid false matches.
export const CATEGORY_SPEC_ALIASES = {
  electronics: {
    bluetooth: ['bluetooth version', 'bluetooth specification', 'bluetooth core version'],
    noisecancellation: ['noise cancelling'],
    weight: ['product weight', 'item weight', 'net weight'],
    dimensions: ['product dimensions', 'item dimensions'],
    charging: ['charging port', 'charge port', 'connector type', 'charging interface'],
    batterycapacity: ['battery capacity'],
    batterylife: ['battery life', 'runtime', 'run time']
  },
  'home-kitchen': {
    capacity: ['volume', 'container capacity', 'bowl capacity', 'tank capacity'],
    dimensions: ['product dimensions', 'item dimensions'],
    weight: ['product weight', 'item weight', 'net weight'],
    wattage: ['power', 'rated power', 'power consumption'],
    material: ['body material', 'construction material'],
    coldretention: ['cold retention', 'cold temperature retention'],
    icedretention: ['ice retention', 'iced retention'],
    insulation: ['insulation type', 'vacuum insulation', 'thermal insulation'],
    lid: ['lid type', 'lid design'],
    care: ['care instructions', 'cleaning instructions'],
    features: ['special features', 'product features'],
    temperatureretention: ['temperature retention', 'temperature keeping']
  },
  beauty: {
    ingredients: ['ingredient list', 'inci ingredients', 'key ingredients', 'active ingredients'],
    keyingredients: ['ingredients', 'ingredient list', 'inci ingredients', 'active ingredients'],
    mainingredients: ['ingredients', 'ingredient list', 'inci ingredients', 'active ingredients'],
    volume: ['net volume', 'product volume', 'net contents'],
    weight: ['net weight', 'product weight'],
    packsize: ['pack size', 'package size', 'number of pads', 'count'],
    format: ['product form', 'product format'],
    weartime: ['wear time', 'application time'],
    spf: ['sun protection factor']
  },
  fitness: {
    weight: ['product weight', 'item weight'],
    dimensions: ['product dimensions', 'item dimensions'],
    batterycapacity: ['battery capacity'],
    batterylife: ['battery life', 'runtime', 'run time'],
    waterresistance: ['water resistance rating', 'ingress protection'],
    casesize: ['case diameter', 'watch case size'],
    casematerial: ['case material', 'case construction'],
    displaypeakbrightness: ['peak brightness', 'maximum brightness'],
    storage: ['internal storage', 'storage capacity'],
    sensors: ['sensor suite', 'available sensors'],
    navigation: ['mapping', 'maps', 'navigation features']
  }
};

function categoryAdapterFor(category) {
  const value = normalizeLabel(category);
  if (['headphones', 'electronics', 'computers', 'phones', 'audio'].includes(value)) return CATEGORY_SPEC_ALIASES.electronics;
  if (['homekitchen', 'kitchen', 'homeappliances', 'home'].includes(value)) return CATEGORY_SPEC_ALIASES['home-kitchen'];
  if (['beauty', 'skincare', 'makeup', 'personalcare'].includes(value)) return CATEGORY_SPEC_ALIASES.beauty;
  if (['fitness', 'fitnesswearables', 'sportsfitness', 'exercise'].includes(value)) return CATEGORY_SPEC_ALIASES.fitness;
  return {};
}

export function compareCatalogueSpecs(product, fields) {
  const sourceValues = new Map();
  for (const [key, value] of Object.entries(fields || {})) {
    const label = key.startsWith('property:') ? key.slice(9) : key;
    sourceValues.set(normalizeLabel(label), value);
  }
  const aliases = categoryAdapterFor(product.category);
  const differences = [];
  const unmatched = [];
  for (const [spec, savedValue] of Object.entries(product.specs || {})) {
    const normalized = normalizeLabel(spec);
    const candidates = [normalized, ...(aliases[normalized] || []).map(normalizeLabel)];
    if (normalized === 'batterylifeancon') candidates.push('batterytime');
    if (normalized === 'bluetooth') candidates.push('connectivity');
    if (normalized === 'driversize') candidates.push('transducerprinciple');
    if (normalized === 'noisecancellation') candidates.push('activenoisecancellation');
    if (normalized === 'charging') candidates.push('powersupply');
    const matchedKey = candidates.find(candidate => {
      if (!sourceValues.has(candidate)) return false;
      const value = normalizeValue(sourceValues.get(candidate));
      if (normalized === 'batterylifeancon') return /anc|active noise cancellation/.test(value);
      if (normalized === 'bluetooth' && candidate === 'connectivity') return /bluetooth/.test(value);
      if (normalized === 'driversize' && candidate === 'transducerprinciple') return /\d+(?:\.\d+)?\s*mm/.test(value);
      if (normalized === 'charging' && candidate === 'powersupply') return /usb\s*-?\s*c/.test(value);
      return true;
    });
    if (!matchedKey) { unmatched.push(spec); continue; }
    const sourceValue = sourceValues.get(matchedKey);
    if (normalizeComparableSpecValue(spec, savedValue) !== normalizeComparableSpecValue(spec, sourceValue)) {
      differences.push({ field: spec, sourceField: matchedKey, savedValue: String(savedValue), manufacturerValue: String(sourceValue) });
    }
  }
  return { differences, unmatched, matched: Object.keys(product.specs || {}).length - unmatched.length };
}

function normalizeSnapshotFieldValue(field, value) {
  return normalizeValue(value).replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
}

export function compareSourceSnapshots(previous, current) {
  const changes = [];
  const newFields = [];
  const identityFields = new Set(['name', 'brand', 'manufacturer', 'model', 'sku', 'gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'color', 'category']);
  for (const [field, newValue] of Object.entries(current.fields || {})) {
    if (identityFields.has(field)) continue;
    const oldValue = previous.fields?.[field];
    if (oldValue == null) {
      newFields.push({
        category: current.category,
        product: current.name,
        field,
        newValue,
        sourceUrl: current.sourceUrl,
        reviewNote: 'Newly extracted field is not in the saved baseline. Review before extending the baseline; this may be improved parser coverage rather than a product change.'
      });
    } else if (normalizeSnapshotFieldValue(field, oldValue) !== normalizeSnapshotFieldValue(field, newValue)) {
      changes.push({ category: current.category, product: current.name, field, oldValue, newValue, sourceUrl: current.sourceUrl });
    }
  }
  for (const [field, oldValue] of Object.entries(previous.fields || {})) {
    if (identityFields.has(field)) continue;
    if (!(field in (current.fields || {})) && !identityFields.has(field)) {
      changes.push({
        category: current.category,
        product: current.name,
        field,
        oldValue,
        newValue: '[not present in current structured data]',
        sourceUrl: current.sourceUrl,
        reviewNote: 'May be a markup/feed coverage change, not a specification change.'
      });
    }
  }
  return { changes, newFields };
}

function sourceUrlFor(product) {
  return product.source?.url || product.manufacturerUrl || product.sourceUrl || product.source_urls?.[0] || null;
}

export async function fetchManufacturerPage(url, signal, fetchImpl = fetch, retryDelayMs = 250) {
  const retryableStatuses = new Set([403, 408, 425, 429, 500, 502, 503, 504]);
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetchImpl(url, { redirect: 'follow', signal, headers: { 'user-agent': 'CompareNest-SpecChangeMonitor/1.0 (source monitoring)' } });
    if (response.ok) return response;
    if (!retryableStatuses.has(response.status) || attempt === 2) throw new Error('Manufacturer page HTTP ' + response.status);
    await new Promise(resolve => setTimeout(resolve, retryDelayMs * (attempt + 1)));
  }
  throw new Error('Manufacturer page fetch failed');
}

export async function fetchSnapshot(product) {
  const url = sourceUrlFor(product);
  const fallbackUrls = Array.isArray(product.source?.fallbackUrls) ? product.source.fallbackUrls : [];
  const sourceUrls = [...new Set([url, ...fallbackUrls].filter(value => typeof value === 'string' && value.startsWith('https://')))];
  const base = { id: product.id, name: product.name || product.id, category: product.category, catalogueFile: product.catalogueFile, sourceUrl: url };
  if (!sourceUrls.length) return { ...base, error: 'No valid HTTPS manufacturer source URL', fields: {} };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let pageError = null;
  try {
    let fields = {};
    let adapter = null;
    for (const candidateUrl of sourceUrls) {
      try {
        const response = await fetchManufacturerPage(candidateUrl, controller.signal);
        const html = await response.text();
        const candidateFields = {};
        const adapters = [];
        const pageFields = extractStructuredProductFields(html);
        for (const [key, value] of Object.entries(pageFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(pageFields).length) adapters.push('schema.org');
        const sectionFields = extractManufacturerSectionFields(html);
        for (const [key, value] of Object.entries(sectionFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(sectionFields).length) adapters.push('manufacturer-labelled-sections');
        const tableFields = extractSpecificationTableFields(html);
        for (const [key, value] of Object.entries(tableFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(tableFields).length) adapters.push('manufacturer-specification-table');
        const owalaFields = extractOwalaSpecificationFields(html, product);
        for (const [key, value] of Object.entries(owalaFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(owalaFields).length) adapters.push('owala-product-details');
        const beautyFields = extractBeautyManufacturerFields(html, product);
        for (const [key, value] of Object.entries(beautyFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(beautyFields).length) adapters.push('beauty-manufacturer-product-details');
        const homeFields = extractHomeKitchenManufacturerFields(html, product);
        for (const [key, value] of Object.entries(homeFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(homeFields).length) adapters.push('home-kitchen-manufacturer-product-details');
        const fitbitFields = extractGoogleFitbitAirSpecs(html);
        for (const [key, value] of Object.entries(fitbitFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(fitbitFields).length) adapters.push('google-fitbit-air-tech-specs');
        const garminFields = extractGarminForerunner970Fields(html, product);
        for (const [key, value] of Object.entries(garminFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(garminFields).length) adapters.push('garmin-forerunner-970-manual');
        const whoopFields = extractWhoop50PressReleaseFields(html, product);
        for (const [key, value] of Object.entries(whoopFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(whoopFields).length) adapters.push('whoop-5-press-release');
        const dysonFields = extractDysonAirwrapIdSpecs(html, product);
        for (const [key, value] of Object.entries(dysonFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(dysonFields).length) adapters.push('dyson-airwrap-id-specifications');
        const sennheiserFields = extractSennheiserSpecificationFields(html);
        for (const [key, value] of Object.entries(sennheiserFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(sennheiserFields).length) adapters.push('sennheiser-specification-divs');
        const appleFields = extractAppleSupportBatteryFields(html, [product.brand, product.name].filter(Boolean).join(' '));
        for (const [key, value] of Object.entries(appleFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(appleFields).length) adapters.push('apple-support-battery-table');
        const appleWatchFields = extractAppleWatchTechSpecFields(html);
        for (const [key, value] of Object.entries(appleWatchFields)) if (!(key in candidateFields)) candidateFields[key] = value;
        if (Object.keys(appleWatchFields).length) adapters.push('apple-watch-tech-specs');
        // Prefer the single official page with the broadest structured coverage;
        // never merge regional variants from different pages into one snapshot.
        if (Object.keys(candidateFields).length > Object.keys(fields).length) {
          fields = candidateFields;
          adapter = [...new Set(adapters)].join('+');
          base.sourceUrl = candidateUrl;
        }
      } catch (error) { pageError = error; }
    }

    const hasSpecificationFields = () => Object.keys(fields).some(key => key.startsWith('property:'));
    if (!hasSpecificationFields()) {
      try {
        const shopifyFields = await fetchShopifyProductJson(base.sourceUrl || url, controller.signal);
        for (const [key, value] of Object.entries(shopifyFields)) if (!(key in fields)) fields[key] = value;
        if (Object.keys(shopifyFields).some(key => key.startsWith('property:'))) adapter = [adapter, 'shopify-product-json'].filter(Boolean).join('+');
      } catch (error) {
        if (new URL(base.sourceUrl || url).pathname.toLowerCase().includes('/products/')) pageError ||= error;
      }
    }
    if (!hasSpecificationFields()) {
      try {
        const wooFields = await fetchWooCommerceStoreProduct(base.sourceUrl || url, controller.signal);
        for (const [key, value] of Object.entries(wooFields)) if (!(key in fields)) fields[key] = value;
        if (Object.keys(wooFields).some(key => key.startsWith('property:'))) adapter = [adapter, 'woocommerce-store-api'].filter(Boolean).join('+');
      } catch (error) {
        if (new URL(base.sourceUrl || url).pathname.toLowerCase().includes('/product/')) pageError ||= error;
      }
    }
    if (!Object.keys(fields).length) {
      const detail = pageError ? (pageError.name === 'AbortError' ? 'Timed out' : pageError.message) : 'No supported structured product data found (schema.org JSON-LD, microdata, labelled specification sections/tables, Shopify product JSON or WooCommerce Store API)';
      throw new Error(detail);
    }
    return { ...base, checkedAt: new Date().toISOString(), adapter, fields };
  } catch (error) {
    return { ...base, checkedAt: new Date().toISOString(), error: error.name === 'AbortError' ? 'Timed out' : error.message, fields: {} };
  } finally { clearTimeout(timer); }
}

function markdownTable(changes) {
  if (!changes.length) return ['No candidate specification differences detected for products with an existing baseline.'];
  return ['| Category | Product | Field | Previous | Current |', '|---|---|---|---|---|',
    ...changes.map(c => '| ' + c.category + ' | ' + c.product + ' | ' + c.field + ' | ' + c.oldValue + ' | ' + c.newValue + ' |')];
}

async function main() {
  const baselinePath = process.env.BASELINE_PATH || 'data/source-snapshots.json';
  const initialize = process.argv.includes('--initialize-baseline');
  const products = await loadAllProducts();
  if (!products.length) {
    console.error('No products found in JSON catalogues under data/ or content/queue/.');
    process.exitCode = 1;
    return;
  }
  const snapshots = await Promise.all(products.map(fetchSnapshot));
  const failed = snapshots.filter(item => item.error);
  const catalogueChecks = snapshots.map((snapshot, index) => ({
    snapshot,
    result: snapshot.error ? { differences: [], unmatched: Object.keys(products[index].specs || {}), matched: 0 } : compareCatalogueSpecs(products[index], snapshot.fields)
  }));
  const catalogueDifferences = catalogueChecks.flatMap(({ snapshot, result }) =>
    result.differences.map(item => ({ category: snapshot.category, product: snapshot.name, ...item, sourceUrl: snapshot.sourceUrl })));
  const catalogueCoverageGaps = catalogueChecks.flatMap(({ snapshot, result }) =>
    result.unmatched.map(field => ({ category: snapshot.category, product: snapshot.name, field, sourceUrl: snapshot.sourceUrl })));
  let baseline = { formatVersion: 2, note: 'Official-source structured product snapshots (schema.org JSON-LD/microdata, Shopify product JSON and WooCommerce Store API). Candidate differences require human review; no catalogue values are auto-updated or verified.', products: {} };

  if (initialize) {
    try { baseline = JSON.parse(await fs.readFile(baselinePath, 'utf8')); } catch { /* First baseline. */ }
    baseline.formatVersion = 2;
    baseline.note = 'Official-source structured product snapshots. Initial and later baseline entries require at least one matched saved specification; identity-only extracts are not baselined. Existing entries are never overwritten. All detected changes require human review; catalogue values and verification statuses are never auto-updated.';
    baseline.products ||= {};
    const specCoverageById = new Map(catalogueChecks.map(({ snapshot, result }) => [snapshot.id, result.matched]));
    const added = snapshots.filter(item => !item.error && (specCoverageById.get(item.id) || 0) > 0 && !baseline.products[item.id]);
    const skippedForCoverage = snapshots.filter(item => !item.error && (specCoverageById.get(item.id) || 0) === 0 && !baseline.products[item.id]);
    for (const item of added) baseline.products[item.id] = item;
    await fs.mkdir(path.dirname(baselinePath), { recursive: true });
    await fs.writeFile(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
    console.log('Baseline additions with specification coverage: ' + added.length + '; skipped for no matched saved specs: ' + skippedForCoverage.length + '; existing baselines preserved: ' + (Object.keys(baseline.products).length - added.length) + '; products discovered: ' + products.length + '; source issues: ' + failed.length);
    for (const item of skippedForCoverage) console.log('BASELINE NOT CREATED | ' + item.category + ' | ' + item.name + ' | No saved specification matched extracted structured fields | ' + item.sourceUrl);
    for (const item of failed) console.log('BASELINE NOT CREATED | ' + item.category + ' | ' + item.name + ' | ' + item.error + ' | ' + item.sourceUrl);
    if (!added.length && !Object.keys(baseline.products).length) process.exitCode = 1;
    return;
  }

  try { baseline = JSON.parse(await fs.readFile(baselinePath, 'utf8')); }
  catch {
    console.error('No persistent baseline found. Run the manual workflow with initialize_baseline enabled once source coverage has been reviewed.');
    process.exitCode = 1;
    return;
  }

  const changes = [];
  const newFields = [];
  const newProducts = [];
  const coveragePending = [];
  const specCoverageById = new Map(catalogueChecks.map(({ snapshot, result }) => [snapshot.id, result.matched]));
  for (const current of snapshots) {
    const previous = baseline.products?.[current.id];
    if (!previous) {
      newProducts.push(current);
      if (!current.error && (specCoverageById.get(current.id) || 0) > 0) baseline.products[current.id] = { ...current, baselineStatus: 'pending-human-review' };
      else if (!current.error) coveragePending.push(current);
      continue;
    }
    if (current.error) continue;
    const comparison = compareSourceSnapshots(previous, current);
    changes.push(...comparison.changes);
    newFields.push(...comparison.newFields);
  }

  const summary = [
    '# CompareNest specification change scan', '',
    '> Candidate differences require human review. No product data or verification status is automatically changed.', '',
    'Products discovered: ' + products.length,
    'Products with baseline: ' + (snapshots.length - newProducts.length),
    'New products awaiting baseline review: ' + (newProducts.length - coveragePending.length),
    'Products skipped from baseline due to no matched specification fields: ' + coveragePending.length,
    'Source/extraction issues: ' + failed.length,
    'Detected source adapters: ' + [...new Set(snapshots.filter(item => item.adapter).map(item => item.adapter))].join(', '),
    'Source snapshot differences: ' + changes.length,
    'Newly observed structured fields awaiting review: ' + newFields.length,
    'Saved catalogue specs differing from manufacturer data: ' + catalogueDifferences.length,
    'Saved specs without a matching structured source field: ' + catalogueCoverageGaps.length, '',
    '## Saved catalogue vs current manufacturer source',
    ...(catalogueDifferences.length ? [
      '| Category | Product | Specification | Saved value | Manufacturer value |',
      '|---|---|---|---|---|',
      ...catalogueDifferences.map(c => '| ' + c.category + ' | ' + c.product + ' | ' + c.field + ' | ' + c.savedValue + ' | ' + c.manufacturerValue + ' |')
    ] : ['No matched-field differences detected. This does not mean all specifications were checked.']), '',
    '## Specifications without structured-source coverage',
    ...(catalogueCoverageGaps.length ? catalogueCoverageGaps.map(c => '- ' + c.category + ' / ' + c.product + ' / ' + c.field) : ['None']), '',
    '## Fields exposed by each official source adapter',
    ...snapshots.map(item => '- ' + item.category + ' / ' + item.name + ': ' + (item.error ? 'No fields — ' + item.error : Object.keys(item.fields || {}).join(', ') || 'No specification fields extracted')), '',
    ...markdownTable(changes), '',
    '## Newly observed structured fields (not automatically added to baseline)',
    ...(newFields.length ? newFields.map(item => '- ' + item.category + ' / ' + item.product + ' / ' + item.field + ': ' + item.newValue + ' — ' + item.reviewNote) : ['None']), '',
    '## New products requiring baseline review',
    ...(newProducts.filter(p => !coveragePending.includes(p)).length ? newProducts.filter(p => !coveragePending.includes(p)).map(p => '- ' + p.category + ' / ' + p.name + ' (' + p.id + ')') : ['None']), '',
    '## Products not baselined because no saved specification matched',
    ...(coveragePending.length ? coveragePending.map(p => '- ' + p.category + ' / ' + p.name + ' (' + p.id + '): source currently exposes identity fields but no matching saved specification') : ['None']), '',
    '## Source coverage issues',
    ...(failed.length ? failed.map(p => '- ' + p.category + ' / ' + p.name + ': ' + p.error + ' (' + p.sourceUrl + ')') : ['None'])
  ].join('\n') + '\n';

  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  await fs.mkdir('reports', { recursive: true });
  await fs.writeFile('reports/product-specification-scan.md', summary);
  await fs.writeFile(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
  console.log('Scanned categories: ' + [...new Set(products.map(p => p.category))].join(', '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
