import fs from 'node:fs';
import path from 'node:path';

const root = 'data';
const files = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(x => String(x).endsWith('.json')).map(x => path.join(root, String(x))) : [];
const sources = [];
function collect(value, file, trail = 'root') {
  if (Array.isArray(value)) return value.forEach((item, i) => collect(item, file, trail + '[' + i + ']'));
  if (!value || typeof value !== 'object') return;
  const url = value.source?.url || value.manufacturerUrl || value.sourceUrl;
  if (url && /^https:\/\//.test(url)) sources.push({ label: value.name || value.id || trail, file, url });
  for (const [key, child] of Object.entries(value)) collect(child, file, trail + '.' + key);
}
for (const file of files) {
  try { collect(JSON.parse(fs.readFileSync(file, 'utf8')), file); }
  catch (error) { console.error('Could not parse ' + file + ': ' + error.message); process.exitCode = 1; }
}
const unique = [...new Map(sources.map(x => [x.url, x])).values()];
const results = await Promise.all(unique.map(async item => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    let response = await fetch(item.url, { method: 'HEAD', redirect: 'follow', signal: controller.signal });
    if ([403, 405, 501].includes(response.status)) response = await fetch(item.url, { method: 'GET', redirect: 'follow', signal: controller.signal, headers: { Range: 'bytes=0-1023' } });
    return { ...item, status: response.ok ? 'REACHABLE' : 'CHECK REQUIRED', detail: 'HTTP ' + response.status };
  } catch (error) {
    return { ...item, status: 'UNREACHABLE', detail: error.name === 'AbortError' ? 'Timed out' : error.message };
  } finally { clearTimeout(timeout); }
}));
console.log('Site-wide source link check. Availability only; no factual verification.');
for (const x of results) console.log(x.status + ' | ' + x.label + ' | ' + x.detail + ' | ' + x.url);
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = ['# Site-wide source link check', '', '> Checks source-page reachability only. It does not verify product specifications, editorial claims, prices, ratings or page content.', '', '| Record | Status | Detail | Source |', '|---|---|---|---|', ...results.map(x => '| ' + x.label + ' | ' + x.status + ' | ' + x.detail + ' | ' + x.url + ' |')];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
