import test from 'node:test';
import assert from 'node:assert/strict';
import { extractStructuredProductFields } from './detect-product-spec-changes.mjs';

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
