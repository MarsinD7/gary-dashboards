// Generate the Pages entry documents from a fixed, reviewed guest allowlist.
// Only static UI templates go in the layout files. The authenticated APIs remain
// the security boundary for all owner records, files and writes.
import { readFile, writeFile, realpath, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { previews } from './preview-items.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const privateOrigin = 'https://studio-living-xm7k4.swiftshore3.chatgpt.site';
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const hash = text => createHash('sha256').update(text).digest('base64');
const reading = {id:'studio-reading',title:'亲子共读室',category:'family',url:'./shared/studio/reading/',desc:'中英文读物、共读进度与阅读标记'};

export function entries(manifest) {
  // The standalone children's game uses a separate in-memory parent login.
  // It must never inherit the dashboard owner's persistent Firebase session.
  return [...manifest.dashboards.filter(d => d.id !== 'flashcards'), reading].map(item => {
    const {id,title,url,desc} = item;
    if (!/^\.\/(?:shared\/studio\/)?[a-z-]+\/$/.test(url)) throw Error('Unexpected entry ' + url);
    const sample = previews[id];
    if (sample?.rows.length !== 5 || !sample.rows.every(row => row.length === 3 && row.every(s =>
        typeof s === 'string' && s.trim() && !/https?:|[0-9a-f]{32}/i.test(s)))) throw Error('Missing five safe examples for ' + id);
    const room = id.startsWith('studio-') ? id.slice(7) : '';
    const journal = id === 'maoku';
    const category = manifest.categories.find(c => c.id === item.category)?.label || '';
    return {url,config:{
      id,title,category,description:desc,home:room?'../../../':'../',
      ...(room ? {privateUrl:privateOrigin+'/'+room+'/'} : {}),
      ...(journal ? {privateUrl:privateOrigin+'/maoku/'} : {}), ...sample
    }};
  });
}

export function entryHTML(config, integrity) {
  const shared = config.home + 'shared/';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow, noarchive, noimageindex">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(config.title)}</title>
<link rel="stylesheet" href="${shared}preview.css?v=1">
</head>
<body>
<main id="preview"><noscript>请启用 JavaScript 浏览看板。<a href="${config.home}">返回导航</a></noscript></main>
<script id="preview-config" type="application/json">${json({...config,integrity})}</script>
<script src="${shared}preview.js?v=1"></script>
<script src="${shared}notion-sync.js?v=access1"></script>
<script src="${shared}access.js?v=1"></script>
</body>
</html>
`;
}

export async function buildPreviews(target) {
  const root = await realpath(target);
  if (root === await realpath(repo)) throw Error('Use a separate Pages staging directory');
  const manifest = JSON.parse(await readFile(path.join(root,'dashboards.json'),'utf8'));
  const list = entries(manifest);
  for (const {url,config} of list) {
    const page = path.join(root,url,'index.html');
    if (config.id === 'maoku') {
      // The real pages, text and thumbnails are hosted behind owner sign-in.
      const names = await readdir(path.join(root,url));
      if (names.some(name => name !== 'index.html')) throw Error('Private journal in public build');
      await writeFile(page,entryHTML(config));
      continue;
    }
    const source = await readFile(page,'utf8');
    if (!/<html\b/i.test(source) || source.includes('id="preview-config"')) throw Error('Unexpected input ' + page);
    const body = JSON.stringify({id:config.id,html:source});
    await writeFile(path.join(root,url,'layout.json'),body);
    await writeFile(page,entryHTML(config,'sha256-'+hash(body)));
  }
  console.log('Read-only preview entries prepared:',list.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await buildPreviews(process.argv[2] || path.join(repo,'site'));
}
