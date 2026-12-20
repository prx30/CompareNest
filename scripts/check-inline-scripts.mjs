import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const roots = ['.'];
const ignored = new Set(['.git', 'node_modules', '.github']);
const htmlFiles = [];
async function walk(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) await walk(path.join(directory, entry.name));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      htmlFiles.push(path.join(directory, entry.name));
    }
  }
}
for (const root of roots) await walk(root);
let checked = 0;
for (const file of htmlFiles) {
  const html = await fs.readFile(file, 'utf8');
  for (const match of html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)) {
    const attrs = match[1] || '';
    if (/\\bsrc\\s*=/.test(attrs) || /application\\/(?:ld\\+json|json)/i.test(attrs)) continue;
    const type = attrs.match(/\\btype\\s*=\\s*["']([^"']+)["']/i)?.[1] || '';
    if (type && !/(?:text|application)\\/(?:java|ecma)script|module/i.test(type)) continue;
    try {
      new vm.Script(match[2], { filename: file + ' inline script ' + (checked + 1) });
      checked++;
    } catch (error) {
      console.error('Inline JavaScript syntax error in ' + file + ': ' + error.message);
      process.exitCode = 1;
    }
  }
}
if (process.exitCode) process.exit(process.exitCode);
console.log('Checked ' + checked + ' inline JavaScript blocks across ' + htmlFiles.length + ' HTML files.');
