import {test} from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { normalize, samples, tile, similarity, inspect } from './art.mjs';
import {loadGame} from './scan.mjs';
const sharp=createRequire(import.meta.url)('sharp');
test('original samples remain fixed, legible at 48px and reusable across subjects',async()=>{
  const refs=await samples();
  assert.equal(Object.keys(refs).length,6);
  for(const [key,s] of Object.entries(refs)) {
    const image=Buffer.from(s,'base64');
    assert.deepEqual(image,await tile(key,loadGame()));
    const white=await sharp(image).flatten({background:'white'}).resize(512).png().toBuffer();
    const small=await normalize(white);
    const metrics=await inspect(small);
    assert.ok(metrics.coverage>.15&&metrics.coverage<.85,key);
    assert.equal(metrics.border,0);
    assert.ok(similarity(metrics,metrics)>.999);
  }
});
test('reject empty, truncated, opaque background, malformed and non-square images',async()=>{
  const solid=(background,width=512)=>sharp({create:{width,height:512,channels:3,background}}).png().toBuffer();
  for(const image of [await solid('white'),await solid('green'),await solid('white',276),Buffer.from('oops')])
    await assert.rejects(normalize(image));
});
