// A strict allowlist protects both the repository and the built Pages site.
import {readFile, readdir} from 'node:fs/promises';
import {Script} from 'node:vm';
const dir = new URL('./', import.meta.url);
const expected = ['build-data.mjs','index.html','journal.js','style.css'];
const names = await readdir(dir,{withFileTypes:true});
if (names.length !== expected.length || names.some(e => !expected.includes(e.name) || !e.isFile()))
  throw Error('Keep private journal files outside the repository');
for (const name of expected.slice(1)) {
  const text = await readFile(new URL(name, dir),'utf8');
  if (/chatgpt\.site|https?:\/\/(?:www\.)?notion\.|data:image\/(?:webp|png|jpeg)|\b[0-9a-f]{32}\b|\/img\/|data\.json|maoku\/vault/i.test(text))
    throw Error('Check private content or external links in ' + name);
  if (name === 'journal.js') new Script(text,{filename:name});
}
console.log('Journal UI only. No private archive in public directory.');
