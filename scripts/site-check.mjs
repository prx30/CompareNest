import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();const html=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(e.name===' .git')continue;const p=path.join(dir,e.name);if(e.isDirectory()){if(!['.git','.github'].includes(e.name))walk(p)}else if(p.endsWith('.html'))html.push(p)}}
walk(root);const errors=[];
for(const file of html){const s=fs.readFileSync(file,'utf8');if(!/<title>[^<]+<\/title>/i.test(s))errors.push(file+': missing title');if(!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']+/i.test(s))errors.push(file+': missing description');for(const m of s.matchAll(/(?:href|src)=["'](\/(?!\/)[^"'#?]*)["']/g)){const target=path.join(root,decodeURIComponent(m[1]).replace(/^\//,''));const candidate=fs.existsSync(target)?target:fs.existsSync(target+'.html')?target+'.html':path.join(target,'index.html');if(!fs.existsSync(candidate))errors.push(file+': broken local path '+m[1])}}
if(errors.length){console.error(errors.join('\n'));process.exit(1)}console.log('Checked '+html.length+' HTML pages: titles, descriptions and local paths OK.');
