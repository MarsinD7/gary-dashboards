/* Vol.13 · 成年编辑制卡。模型只给结构化草稿，不能提供代码、网址或文件路径。 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, pageKey } from './scan.mjs';

const style=JSON.parse(readFileSync(new URL('style.json',import.meta.url)));
export const refsFor = type => style.families[type];
const zh = {type:'string',pattern:'^[一-龥]{1,8}$'};
export function textRequest({options,count,known}) {
  const item={type:'object',properties:{
    word:{type:'string',enum:options},zh,type:{type:'string',enum:Object.keys(style.families)},
    stories:{type:'array',minItems:3,maxItems:3,items:{type:'string'}}
  },required:['word','zh','type','stories'],additionalProperties:false};
  const schema={type:'object',properties:{title:zh,cards:{type:'array',minItems:count,maxItems:count,items:item}},
    required:['title','cards'],additionalProperties:false};
  const text=[
    'Act as a professional English teaching-materials editor. Return a draft for adult review.',
    'Select exactly '+count+' DIFFERENT beginner English headwords from the allowed list. Keep spelling unchanged.',
    'Prefer concrete, visually distinct, easy words. Include at least one of 3–5 letters. Avoid proper names, brands, sensitive topics, synonyms of existing words and tricky initial sounds.',
    'Provide a short simplified Chinese topic title, a precise Chinese gloss per word, and an illustration family.',
    'Write three distinct natural American English clues per word. Each is a very short complete sentence for a beginning reader, 4–8 words total. Use capitals at the start, letters, spaces, and a final exclamation mark only.',
    'Replace exactly one whole word with ____. Never start with the blank. No answer in the rest of the sentence. Inserting the unmodified headword must make a grammatical sentence. Use concrete cues with only one plausible answer.',
    'Example for kite: My ____ flies on a string!',
    'Existing vocabulary: '+known.join(', ')+'. Allowed list: '+options.join(', ')+'.'
  ].join('\n');
  return {contents:[{role:'user',parts:[{text}]}],generationConfig:{
    responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:4096,candidateCount:1}};
}
export function imageRequest({word,zh,type},images) {
  const parts=refsFor(type).map(w=>({inlineData:{mimeType:'image/png',data:images[w]}}));
  if(parts.length!==3||parts.some(p=>!p.inlineData.data))throw Error('缺少画风样本');
  parts.push({text:style.prompt+'\nSubject: '+word+' ('+zh+'). Category: '+type+'.'});
  return {contents:[{role:'user',parts}],generationConfig:{
    responseModalities:['IMAGE'],imageConfig:{aspectRatio:'1:1',imageSize:'1K'},candidateCount:1}};
}

export async function request(model,key,body,send=fetch) {
  if(!/^gemini-[a-z0-9.-]{2,64}$/.test(model)||!key||/\s/.test(key))throw Error('模型或密钥错误');
  const url='https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent';
  const res=await send(url,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(150000)});
  if(!res.ok)throw Error('Gemini HTTP '+res.status);
  const data=await res.json(),c=data.candidates?.[0];
  if(c?.finishReason!=='STOP'||!Array.isArray(c?.content?.parts))throw Error('模型没有完成草稿');
  return c.content.parts.filter(p=>!p.thought);
}

export function validate(raw,set,game) {
  const label=s=>typeof s==='string'&&/^[一-龥]{1,8}$/.test(s);
  if(!Number.isInteger(set.count)||set.count<1||set.count>6||set.known.length+set.count<5||
     set.known.length+set.count>6||!label(raw?.title)||!Array.isArray(raw.cards)||raw.cards.length!==set.count)
    throw Error('套数或标题有误');
  const seen=new Set([...game.en.words,...game.en.glueWords].map(w=>w.word.toLowerCase()));
  const cues=new Set(Object.keys(game.cues).map(w=>w.toLowerCase()));
  const cards=raw.cards.map(({word,zh,type,stories})=>{
    if(typeof word!=='string'||!/^[a-z]{3,10}$/.test(word)||!set.options.includes(word)||seen.has(word)||cues.has(word)||
      !label(zh)||!Object.hasOwn(style.families,type)||typeof type!=='string'||!Array.isArray(stories)||stories.length!==3)
      throw Error('请复核词条');
    seen.add(word);
    for(const s of stories) {
      if(typeof s!=='string'||s.length>70||!/^([A-Z][a-z]*)( (?:[a-zA-Z]+|____)){3,7}!$/.test(s)||
         s.split('____').length!==2||s.toLowerCase().match(/[a-z]+/g).includes(word))throw Error('请复核例句');
      const cue=s.replace('____','…').toLowerCase();
      if(cues.has(cue))throw Error('重复的例句');
      cues.add(cue);
    }
    return {word,zh,type,stories};
  });
  if(![...set.known,...cards.map(c=>c.word)].some(w=>w.length<=5))throw Error('缺少拼词用短词');
  return {title:raw.title,cards};
}

export function compile(raw,set,game) {
  const {title,cards}=validate(raw,set,game);
  const takes={en:{},stories:{}},art=[];
  for(const c of cards) {
    if(!game.art.includes(c.word))art.push(c.word);
    takes.en[c.word]=['word',''];
    for(const s of c.stories)takes.stories[s.replace('____','…')]=['blank',''];
  }
  return {title,cards,takes,art,artIndex:game.art.length/12+1};
}

export async function prepare(dir,cache,env=process.env,send=fetch) {
  const game=loadGame(),set=JSON.parse(readFileSync(join(dir,'batch.json')));
  const key=env.GEMINI_API_KEY;
  const images=JSON.parse(readFileSync(join(dir,'references.json')));
  if(!key||!set.options.every(w=>/^[a-z]{3,10}$/.test(w))||set.options.length>64||
      set.count<1||set.count>6||!Number.isInteger(set.count))throw Error('无效的准备请求');
  async function cached(model,body,decode) {
    const path=join(cache,pageKey(JSON.stringify({model,body}))+'.bin');
    if(existsSync(path))return readFileSync(path);
    const result=decode(await request(model,key,body,send));
    writeFileSync(path,result,{mode:0o600});
    return result;
  }
  const raw=await cached(env.GEMINI_TEXT_MODEL||'gemini-3.8-flash',textRequest(set),parts=>{
    const obj=JSON.parse(parts.map(p=>p.text).join(''));
    return Buffer.from(JSON.stringify(validate(obj,set,game)));
  });
  const plan=compile(JSON.parse(raw),set,game);
  writeFileSync(join(dir,'plan.json'),JSON.stringify(plan));
  writeFileSync(join(dir,'takes.json'),JSON.stringify(plan.takes));
  for(const c of plan.cards) {
    if(!plan.art.includes(c.word))continue;
    const bytes=await cached(env.GEMINI_IMAGE_MODEL||'gemini-3.1-flash-image',imageRequest(c,images),parts=>{
      const image=parts.find(p=>p.inlineData)?.inlineData;
      if(!['image/png','image/jpeg','image/webp'].includes(image?.mimeType)||!image?.data||image.data.length>16000000)
        throw Error('没有收到有效图片');
      return Buffer.from(image.data,'base64');
    });
    writeFileSync(join(dir,c.word+'.img'),bytes);
  }
  return plan;
}
if(import.meta.main)prepare(process.argv[2],process.argv[3]).catch(e=>{
  console.error(/^Gemini HTTP \d+$/.test(e.message)?e.message:'制卡草稿未通过。未下单录音或提交修改。');
  process.exitCode=1;
});
