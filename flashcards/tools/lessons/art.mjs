/* Vol.13 · 旧图优先，固定参考图，透明底。所有输出仅供审核。 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGame } from './scan.mjs';
import { refsFor } from './prepare.mjs';

const sharp=createRequire(import.meta.url)('sharp');
const style=JSON.parse(readFileSync(new URL('style.json',import.meta.url)));
const sheets=new URL('../../assets/island/',import.meta.url);
const size=224;
const grid=(i,width=size)=>({left:i%4*width,top:Math.floor(i/4)*width});
export async function tile(word,game) {
  const i=game.art.indexOf(word);
  if(i===-1)throw Error('词卡不存在');
  const n=Math.floor(i/12)+1;
  const sheet=readFileSync(new URL('words'+n+'.webp',sheets));
  if(style.samples[word]){
    const [expected,index]=style.samples[word];
    if(n!==expected||i%12!==index||createHash('sha256').update(sheet).digest('hex')!==style.sheets[n])
      throw Error('参考图集改变，请重新确认风格样本');
  }
  const {width,height}=await sharp(sheet).metadata();
  const bounds=grid(i%12);
  const w=Math.floor(width/4),h=Math.floor(height/3);
  return sharp(sheet).extract({left:bounds.left/size*w,top:bounds.top/size*h,width:w,height:h})
    .resize(size,size).ensureAlpha().png().toBuffer();
}
export async function samples() {
  const images={},game=loadGame();
  for(const w of Object.keys(style.samples))images[w]=(await tile(w,game)).toString('base64');
  return images;
}

// Flood from the perimeter only. White areas enclosed by the toy (eyes, trim) stay opaque.
export async function normalize(bytes) {
  const src=sharp(bytes,{limitInputPixels:4096*4096,failOn:'warning'});
  const {width,height,format,pages}=await src.metadata();
  if(!['png','jpeg','webp'].includes(format)||pages>1||width!==height||width<384)throw Error('请检查方图尺寸');
  const n=512,raw={width:n,height:n,channels:4};
  const pixels=await src.resize(n,n).toColourspace('srgb').ensureAlpha().raw().toBuffer();
  const todo=[];
  function visit(i) {
    const a=4*i;
    if(pixels[a+3]<32||Math.min(pixels[a],pixels[a+1],pixels[a+2])>=243){
      pixels.fill(0,a,a+4);
      pixels[a]=1;
      todo.push(i);
    }
  }
  for(let i=0;i<n;i++)for(const k of [i,n*(n-1)+i,n*i,n*i+n-1])visit(k);
  while(todo.length) {
    const p=todo.pop();
    for(const i of [p-1,p+1,p-n,p+n]) {
      if(i<0||i>=n*n||(!pixels[i*4+3]&&pixels[i*4]===1))continue;
      visit(i);
    }
  }
  let l=n,r=-1,t=n,b=-1,area=0;
  for(let i=0;i<n*n;i++) {
    if(pixels[i*4+3]<=64)continue;
    const x=i%n,y=Math.floor(i/n);
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    area++;
  }
  if(area<n*n*.065||Math.min(l,t,n-1-r,n-1-b)<5||Math.max(r-l,b-t)<n*.52)
    throw Error('背景不净、主体过小或贴边，请检查画稿');
  const image=await sharp(pixels,{raw}).extract({left:l,top:t,width:r-l+1,height:b-t+1})
    .resize(202,202,{fit:'contain',background:'#00000000'})
    .extend({top:11,bottom:11,left:11,right:11,background:'#00000000'}).png().toBuffer();
  const quality=await inspect(image);
  if(quality.border||quality.coverage<.12||quality.coverage>.85||quality.colour<.08||quality.contrast<15)
    throw Error('请检查词卡的留白、颜色和明暗');
  return image;
}
export async function inspect(bytes) {
  const p=await sharp(bytes).resize(48,48).ensureAlpha().raw().toBuffer();
  let count=0,sum=0,squares=0,colour=0,border=0;
  const thumb=[];
  for(let a=0;a<p.length;a+=4) {
    const [r,g,b,alpha]=p.subarray(a,a+4);
    for(const c of [r,g,b])thumb.push(255-(255-c)*alpha/255);
    if(alpha<120)continue;
    const i=a/4;
    if(i<48||i>=47*48||i%48===0||i%48===47)border++;
    const light=(r+g+b)/3;
    sum+=light;squares+=light*light;count++;
    colour+=(Math.max(r,g,b)-Math.min(r,g,b))/255;
  }
  return {thumb,border,coverage:count/2304,colour:colour/count,contrast:Math.sqrt(squares/count-(sum/count)**2)};
}
export const similarity=(a,b)=>1-a.thumb.reduce((sum,v,i)=>sum+Math.abs(v-b.thumb[i]),0)/(255*a.thumb.length);

export async function assemble(dir) {
  const game=loadGame(),job=JSON.parse(readFileSync(join(dir,'plan.json')));
  if(job.artIndex!==game.art.length/12+1||!Number.isInteger(job.artIndex)||job.art.length>6)
    throw Error('图集编号改变');
  const refs=await samples(),added=[],show=[],existing=[],review=[];
  for(const word of Object.keys(refs))existing.push(await inspect(Buffer.from(refs[word],'base64')));
  for(const [row,c] of job.cards.entries()) {
    const i=job.art.indexOf(c.word),reused=i<0;
    if(!/^[a-z]{3,10}$/.test(c.word))throw Error('词条无效');
    const icon=reused?await tile(c.word,game):await normalize(readFileSync(join(dir,c.word+'.img')));
    if(!reused) {
      const metrics=await inspect(icon);
      if(existing.some(v=>similarity(v,metrics)>.965))throw Error('画稿与参考图或本批其他画稿过于相似');
      existing.push(metrics);
      added.push({input:icon,...grid(i)});
    }
    // One inspectable proof row per word. Three old references, new art, actual small size.
    const originals=refsFor(c.type).map(w=>Buffer.from(refs[w],'base64'));
    for(const [col,pic] of [...originals,icon,icon].entries()) {
      const width=col===4?48:94;
      show.push({input:await sharp(pic).resize(width).png().toBuffer(),
        left:[7,109,211,337,447][col],top:row*112+(112-width)/2});
    }
    review.push({word:c.word,zh:c.zh,reused,icon:icon.toString('base64')});
  }
  if(added.length!==job.art.length)throw Error('缺少图片');
  if(added.length){
    const target=new URL('words'+job.artIndex+'.webp',sheets);
    if(existsSync(target))throw Error('禁止覆盖已有图集');
    await sharp({create:{width:4*size,height:3*size,channels:4,background:'#00000000'}})
      .composite(added).webp({quality:84,alphaQuality:84,effort:6}).toFile(fileURLToPath(target));
  }
  const height=job.cards.length*112;
  show.unshift({input:{create:{width:186,height,channels:3,background:'#fff1cb'}},left:322,top:0});
  await sharp({create:{width:508,height,channels:3,background:'#ecf4ff'}})
    .composite(show).webp({quality:91}).toFile(join(dir,'comparison.webp'));
  writeFileSync(join(dir,'review.json'),JSON.stringify(review));
}
if(import.meta.main){
  const dir=process.argv[3];
  if(process.argv[2]==='references')writeFileSync(join(dir,'references.json'),JSON.stringify(await samples()));
  else if(process.argv[2]==='assemble')await assemble(dir);
  else throw Error('选择 references 或 assemble');
}
