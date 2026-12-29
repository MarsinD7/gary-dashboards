// The owner-private Site hosts the complete journal, including all images.
// Keep the old Pages URL as a guest preview and a local backup export point.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { entries, entryHTML } from '../tools/build-previews.mjs';
const dir = new URL('./', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('../dashboards.json', dir), 'utf8'));
const { config } = entries(manifest).find(e => e.config.id === 'maoku');
const expected = entryHTML(config);
const index = new URL('index.html', dir);
if ((await readdir(dir)).some(name => !['index.html','build-data.mjs'].includes(name))) {
  throw Error('Unexpected file in the public family journal directory');
}
if (process.argv.includes('--check')) {
  if (await readFile(index,'utf8') !== expected) throw Error('Regenerate the public preview with node maoku/build-data.mjs');
} else await writeFile(index, expected);
