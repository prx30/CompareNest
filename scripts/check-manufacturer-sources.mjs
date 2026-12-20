import fs from 'node:fs';
import path from 'node:path';

const roots = ['data', 'content/queue'];
const files = roots.flatMap(root => fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).filter(x => String(x).endsWith('.json')).map(x => path.join(root, String(x))) : []);
const sources = [];
function collect(value, file, trail = 'root') {
  if (Array.isArray(value)) return value.forEach((item, i) => collect(item, file, trail + '[' + i + ']'));
  if (!value || typeof value !== 'object') return;
  const candidates = [];
  if (value.source?.url) candidates.push({url:value.source.url,label:value.name || value.id || trail});
  if (value.manufacturerUrl) candidates.push({url:value.manufacturerUrl,label:value.name || value.id || trail});
  if (value.sourceUrl) candidates.push({url:value.sourceUrl,label:value.name || value.id || trail});
  for (const source of value.sources || []) if (source.url) candidates.push({url:source.url,label:source.publisher || value.title || trail});
  for (const url of value.source_urls || []) candidates.push({url,label:value.name || value.title || trail});
  for (const item of candidates) if (/^https:\/\//.test(item.url)) sources.push({...item,file});
  for (const [key, child] of Object.entries(value)) collect(child, file, trail + '.' + key);
}
for (const file of files) {
  try { collect(JSON.parse(fs.readFileSync(file, 'utf8')), file); }
  catch (error) { console.error('Could not parse ' + file + ': ' + error.message); process.exitCode = 1; }
}
const unique = [...new Map(sources.map(item => [item.url, item])).values()];
const results = await Promise.all(unique.map(async item => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    let response = await fetch(item.url, {method:'HEAD',redirect:'follow',signal:controller.signal});
    if ([403,405,501].includes(response.status)) response = await fetch(item.url,{method:'GET',redirect:'follow',signal:controller.signal,headers:{Range:'bytes=0-1023'}});
    return {...item,status:response.ok?'REACHABLE':'CHECK REQUIRED',detail:'HTTP '+response.status};
  } catch (error) { return {...item,status:'UNREACHABLE',detail:error.name==='AbortError'?'Timed out':error.message}; }
  finally { clearTimeout(timeout); }
}));
console.log('Site-wide source check. Availability only; no factual verification.');
for (const item of results) console.log(item.status+' | '+item.label+' | '+item.detail+' | '+item.url);
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines=['# Site-wide source link check','','> Checks source-page reachability only. It does not verify factual accuracy, prices, ratings or whether source content changed.','','| Record | Status | Detail | Source |','|---|---|---|---|',...results.map(item=>'| '+item.label+' | '+item.status+' | '+item.detail+' | '+item.url+' |')];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
}