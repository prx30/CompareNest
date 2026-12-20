import fs from 'node:fs';

const catalogue = JSON.parse(fs.readFileSync('data/headphones.json', 'utf8'));
const results = [];

for (const product of catalogue.products || []) {
  const url = product.source?.url || product.manufacturerUrl;
  if (!url) {
    results.push({ product: product.name, url: 'missing', status: 'MISSING SOURCE URL' });
    continue;
  }
  let status = 'UNREACHABLE';
  let detail = '';
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let response = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    if (response.status === 403 || response.status === 405 || response.status === 501) {
      response = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-1023' } });
    }
    clearTimeout(timeout);
    status = response.ok ? 'REACHABLE' : 'CHECK REQUIRED';
    detail = 'HTTP ' + response.status;
  } catch (error) {
    detail = error.name === 'AbortError' ? 'Timed out' : error.message;
  }
  results.push({ product: product.name, url, status, detail });
}

console.log('Manufacturer source link check (availability only; not a fact check)');
for (const item of results) console.log(item.status + ' | ' + item.product + ' | ' + item.detail + ' | ' + item.url);

if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    '# Manufacturer source link check',
    '',
    '> This checks page reachability only. It does not verify product specifications, prices, ratings or whether page content has changed.',
    '',
    '| Product | Link status | Detail | Source |',
    '|---|---|---|---|',
    ...results.map(x => '| ' + x.product + ' | ' + x.status + ' | ' + x.detail + ' | ' + x.url + ' |')
  ];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
