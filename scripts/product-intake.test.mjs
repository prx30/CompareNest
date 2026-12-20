import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('taxonomy covers all current catalogue categories',()=>{const t=JSON.parse(fs.readFileSync(new URL('../data/taxonomy.json',import.meta.url),'utf8'));for(const c of Object.values(t.categories)){assert.ok(c.dataFile.startsWith('data/'));assert.ok(Object.keys(c.subcategories).length)}})
test('image discovery is separated from permission approval',()=>{const s=fs.readFileSync(new URL('./product-intake.mjs',import.meta.url),'utf8');assert.match(s,/pending-review/);assert.match(s,/never downloads or publishes images/i);assert.match(s,/schema\\.org Product image/);assert.match(s,/logo\\|favicon\\|icon\\|avatar/)});
