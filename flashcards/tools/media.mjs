// 图片沿用原有 URL，在服务工作线程里记录内容版本。
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = new URL('sw.js', root);
const hashes = {};
for (const dir of ['island', 'sprites']) {
  const folder = './assets/' + dir + '/';
  for (const name of readdirSync(new URL(folder, root)).sort()) {
    if (!name.endsWith('.webp')) continue;
    const path = folder + name;
    const bytes = readFileSync(new URL(path, root));
    hashes[path] = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  }
}
const source = readFileSync(sw, 'utf8');
const block = /const ART_HASHES = \{[^}]*\};/;
if (!block.test(source)) throw Error('sw.js 缺少图片清单');
const next = source.replace(block, 'const ART_HASHES = ' + JSON.stringify(hashes, null, 2) + ';');
if (next !== source) writeFileSync(sw, next);
