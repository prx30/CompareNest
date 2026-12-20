import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStructuredProductFields, collectCatalogueProducts, compareCatalogueSpecs } from './detect-product-spec-changes.mjs';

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
  assert.deepEqual(result.differences, [{ field: 'Bluetooth', savedValue: '5.3', manufacturerValue: '5.4' }]);
  assert.deepEqual(result.unmatched, ['Battery']);
  assert.equal(result.matched, 2);
});
