/* Parsing stays entirely on the device. No routes or screenshots leave this file. */
const Imports=(()=>{
  const n=s=>Number(String(s??'').trim().replace(',','.').match(/\d+(?:\.\d+)?/)?.[0])||0;
  const clock=s=>{
    const a=String(s||'').match(/\d{1,3}[:：]\d\d(?:[:：]\d\d)?/);
    if(!a)return Math.round(n(s));
    return a[0].split(/[:：]/).reduce((t,v)=>t*60+Number(v),0);
  };
  function text(s){
    s=s.replace(/(\d)\s*\.\s*(\d)/g,'$1.$2').replace(/([0-9])\s*[:：]\s*(\d)/g,'$1:$2');
    const pace=s.match(/(\d{1,2})\s*['′’]\s*(\d\d)/);
    const match=s.match(/(\d{1,3}[.,]\d{1,3}|\d{1,3})\s*(?:km|公里|千米)/i)||s.match(/(?:距离|里程|distance)\s*[:：]?\s*(\d{1,3}(?:[.,]\d+)?)/i)||s.match(/(\d{1,3}\.\d\d)\b/);
    const km=n(match?.[1]);
    const t=s.match(/(?:用时|时长|时间|duration|time)\s*[:：]?\s*(\d{1,3}:\d\d(?::\d\d)?)/i)||s.match(/(\d{1,3}:\d\d:\d\d)/)||s.match(/(\d{1,3}:\d\d)/);
    const d=s.match(/(20\d\d)[年.\/-](\d{1,2})[月.\/-](\d{1,2})/);
    return {km,seconds:t?clock(t[1]):pace?Math.round(km*(60*+pace[1]+ +pace[2])):0,date:d?[d[1],d[2].padStart(2,'0'),d[3].padStart(2,'0')].join('-'):''}
  }
  function csv(s){
    const [head,...lines]=s.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const split=x=>x.split(/[,;\t](?=(?:[^"]*"[^"]*")*[^"]*$)/).map(k=>k.replace(/^"|"$/g,'').trim());
    const cols=split(head);
    const distance=cols.findIndex(k=>/^km$|distance|距离|公里|里程/i.test(k));
    const time=cols.findIndex(k=>/^time$|时长|用时|耗时|duration|elapsed|^seconds$|moving.time/i.test(k));
    const date=cols.findIndex(k=>/日期|date|start|开始时间/i.test(k));
    if(distance<0||time<0)throw Error('CSV 需有日期、距离（km）与用时（秒或时分秒）列。');
    const scale=/\(m\)|\[m\]|（米）|meters|metres|_m$/i.test(cols[distance])?.001:/mile/i.test(cols[distance])?1.609344:1;
    return lines.slice(0,1001).map(line=>{
      const a=split(line);return {date:text(a[date]||'').date,km:+(n(a[distance])*scale).toFixed(3),seconds:Math.round(clock(a[time])*(/分钟|minutes/i.test(cols[time])?60:1))}
    }).filter(x=>x.km>0&&x.seconds>0);
  }
  function xml(s) {
    // Health exports include an inline schema. Ignore it without resolving any entities.
    if(/<!ENTITY\b|<!DOCTYPE[^>]*\b(?:SYSTEM|PUBLIC)\b/i.test(s))throw Error('不支持外部定义。');
    s=s.replace(/<!DOCTYPE\s+HealthData\s*\[[^\]]*\]\s*>/i,'');
    if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('不支持包含外部定义的文件。');
    const doc=new DOMParser().parseFromString(s,'application/xml');
    const find=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag));
    const val=(node,tag)=>find(node,tag)[0]?.textContent;
    if(find(doc,'parsererror').length)throw Error('无法解析 XML');
    const apple=find(doc,'Workout');
    if(apple.length)return apple.filter(w=>/running/i.test(w.getAttribute('workoutActivityType'))).map(w=>{
      const attr=a=>w.getAttribute(a);const dm=find(w,'WorkoutStatistics').find(t=>/DistanceWalkingRunning/.test(t.getAttribute('type')));
      const u=attr('totalDistanceUnit')||dm?.getAttribute('unit');
      const dt=Date.parse(attr('startDate'));
      return {date:Number.isFinite(dt)?today(new Date(dt)):text(attr('startDate')).date,km:+(n(attr('totalDistance')||dm?.getAttribute('sum'))*(u==='mi'?1.609344:u==='m'?.001:1)).toFixed(3),seconds:Math.round(n(attr('duration'))*(attr('durationUnit')==='s'?1:60))}
    });
    const tcx=find(doc,'Activity');
    if(tcx.length)return tcx.filter(x=>!x.getAttribute('Sport')||/run/i.test(x.getAttribute('Sport'))).map(x=>{
      const laps=find(x,'Lap'),sum=tag=>laps.reduce((t,l)=>t+n(val(l,tag)),0);
      return {km:+(sum('DistanceMeters')/1000).toFixed(3),seconds:Math.round(sum('TotalTimeSeconds')),date:text(val(x,'Id')||'').date}
    });
    return find(doc,'trk').map(tr=>{
      let km=0,seconds=0,date='';
      for(const segment of find(tr,'trkseg')){
        let last;
        for(const point of find(segment,'trkpt')){
          const a=+point.getAttribute('lat')*Math.PI/180,b=+point.getAttribute('lon')*Math.PI/180,t=Date.parse(val(point,'time'));
          if(!date&&Number.isFinite(t))date=today(new Date(t));
          if(last){
            const h=Math.sin((a-last.a)/2)**2+Math.cos(last.a)*Math.cos(a)*Math.sin((b-last.b)/2)**2;
            km+=12742*Math.asin(Math.min(1,Math.sqrt(h)));
            if(Number.isFinite(t-last.t))seconds+=Math.max(t-last.t,0)/1000;
          }
          last={a,b,t};
        }
      }
      return {date,km:+km.toFixed(3),seconds:Math.round(seconds)}
    })
  }
  async function screenshot(file,progress) {
    if(!window.Tesseract)await new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='./ocr/tesseract.min.js';s.onload=resolve;
      s.onerror=()=>reject(Error('识别组件还未缓存，请联网后重试'));document.head.append(s)
    });
    const path=v=>new URL('./ocr/'+v,location.href).href;
    const worker=await Tesseract.createWorker(['eng','chi_sim'],1,{workerPath:path('worker.min.js'),corePath:path('tesseract-core-lstm.wasm.js'),langPath:path('').replace(/\/$/,''),workerBlobURL:false,logger:p=>{
      if(p.status==='recognizing text')progress(Math.round(100*p.progress)+'%');
    }});
    try{
      await worker.setParameters({tessedit_pageseg_mode:'11'});
      const {data}=await worker.recognize(file);
      const out=text(data.text);
      return {...out,raw:data.text.slice(0,720)}
    }finally{await worker.terminate()}
  }
  async function read(file,progress) {
    if(file.size>24*1024*1024)throw Error('文件大于 24 MB，请导出单次运动或缩小截图。');
    if(file.type.startsWith('image/'))return [await screenshot(file,progress)];
    const data=await file.text();
    const rows=/\.csv$/i.test(file.name)?csv(data):xml(data);
    if(rows.length>1000)throw Error('一次最多核对 1000 条跑步记录。');
    if(!rows.length)throw Error('文件中没有可识别的跑步记录。');
    return rows;
  }
  return {read,text,clock,csv,xml};
})();
