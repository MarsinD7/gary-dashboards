import { $, esc, icon, device, id, notify, clock, clamp } from './helpers.js';

const audioContext=()=>new (window.AudioContext||window.webkitAudioContext)();
const bases=[[40,'E₂'],[45,'A₂'],[50,'D₃'],[55,'G₃'],[59,'B₃'],[64,'E₄']];
const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const freq=n=>440*2**((n-69)/12);

// Normalized autocorrelation, choose the earliest strong peak, then interpolate.
export function detectPitch(buffer,rate) {
  let power=0;
  for(const sample of buffer)power+=sample*sample;
  if(Math.sqrt(power/buffer.length)<.012)return 0;
  const min=Math.floor(rate/470),max=Math.min(Math.ceil(rate/64),buffer.length>>1),len=buffer.length-max;
  if(max<=min)return 0;
  const corr=new Float32Array(max+1);
  let peak=.72;
  for(let lag=min;lag<=max;lag++){
    let ab=0,aa=0,bb=0;
    for(let j=0;j<len;j+=2){
      const a=buffer[j],b=buffer[j+lag];
      aa+=a*a;bb+=b*b;ab+=a*b;
    }
    corr[lag]=2*ab/(aa+bb||1);
    if(lag>=min+2&&corr[lag-1]>peak&&corr[lag-1]>corr[lag])peak=corr[lag-1];
  }
  for(let lag=min+1;lag<max;lag++){
    const left=corr[lag-1],mid=corr[lag],right=corr[lag+1];
    if(mid<Math.max(.72,.91*peak)||mid<left||mid<=right)continue;
    const delta=.5*(left-right)/(left-2*mid+right||1);
    return rate/(lag+delta);
  }
  return 0;
}
export function newTools({show,closeSheet}){
  let context=null,bpm=72,beats=4,meterInterval,metroOn=false,pulse=0,nextAt=0,mic,
      analyser,analysisJob,recorder,recJob,urlList=[],tool='',song,version=0,pendingTaps=[],onScore=false;
  function stopMetro(){
    metroOn=false;clearInterval(meterInterval);
    if(context&&!analyser){context.close().catch(()=>{});context=null;}
    const mark=$('#metro-badge');
    if(mark)mark.remove();
    document.querySelectorAll('.beat').forEach(n=>n.classList.remove('active'));
    const button=$('#metro-play');
    if(button)button.innerHTML=icon('play')+' 开始节拍';
  }
  function stopMic(){
    clearInterval(analysisJob);clearInterval(recJob);
    onScore=false;$('#record-badge')?.remove();
    if(recorder?.state==='recording')recorder.stop();
    recorder=null;
    mic?.getTracks().forEach(t=>t.stop());mic=null;
    analyser?.disconnect();analyser=null;
    if(context&&!metroOn){context.close().catch(()=>{});context=null;}
  }
  function closePanel(){
    version++;
    if(tool!=='metro'&&!onScore)stopMic();
    urlList.forEach(u=>URL.revokeObjectURL(u));urlList=[];
    tool='';
  }
  function stop(){
    version++;stopMic();stopMetro();
  }
  function strip() {
    if($('#metro-badge'))return;
    const b=document.createElement('button');
    b.type='button';b.id='metro-badge';b.title='停止节拍器';
    b.innerHTML=icon('stop',15)+'<span>'+bpm+' BPM</span>';b.onclick=stopMetro;
    ($('#reader[open]')||document.body).append(b);
  }
  function clickPulse(at,accent){
    const c=context,o=c.createOscillator(),gain=c.createGain();
    o.frequency.value=accent?1340:880;
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(accent?.27:.18,at+.003);
    gain.gain.exponentialRampToValueAtTime(.0001,at+.048);
    o.connect(gain);gain.connect(c.destination);
    o.start(at);o.stop(at+.05);
  }
  function schedule(){
    const c=context;
    if(!c||!metroOn)return;
    if(nextAt<c.currentTime-.1)nextAt=c.currentTime+.025;
    while(nextAt<c.currentTime+.105){
      const b=pulse++%beats;
      clickPulse(nextAt,b===0);
      setTimeout(()=>{
        if(!metroOn)return;
        document.querySelectorAll('.beat').forEach((n,i)=>n.classList.toggle('active',i===b));
        $('#metro-badge')?.classList.toggle('pulse',b===0);
      },Math.max(0,(nextAt-c.currentTime)*1000));
      nextAt+=60/bpm;
    }
  }
  async function startMetro(){
    if(metroOn){stopMetro();return;}
    try{
      const code=version;
      const newContext=context=audioContext();
      await newContext.resume();
      if(code!==version||context!==newContext){
        if(context===newContext)stopMetro();
        return;
      }
      pulse=0;metroOn=true;nextAt=context.currentTime+.04;
      $('#metro-play').innerHTML=icon('stop')+' 停止节拍';
      strip();schedule();meterInterval=setInterval(schedule,32);
    }catch{stopMetro();notify('当前浏览器无法播放节拍，请检查声音权限。');}
  }
  function metro(){
    $('#tool').innerHTML=`
      <div id="beats"></div>
      <div class="tempo"><button class="icon" id="slower" aria-label="减一分钟拍数">${icon('minus',22)}</button>
        <strong id="speed">${bpm}</strong>
        <button class="icon" id="faster" aria-label="加一分钟拍数">${icon('plus',22)}</button></div>
      <div class="unit">BPM</div>
      <input id="speed-range" aria-label="每分钟拍数" type="range" min="30" max="240" value="${bpm}">
      <div class="button-line"><button type="button" class="quiet" id="tap">点按测速</button>
      <select aria-label="每小节拍数" id="time-sig">${[2,3,4,6].map(n=>'<option value="'+n+'" '+(n===beats?'selected':'')+'>'+n+' 拍 / 小节</option>').join('')}</select></div>
      <button class="solid full" id="metro-play">${metroOn?icon('stop')+' 停止节拍':icon('play')+' 开始节拍'}</button>
      <p class="muted">关闭工具后可以继续跟拍。点画面边缘的 BPM 按钮停止。</p>`;
    const dots=()=>$('#beats').innerHTML='<b class="beat"></b>'.repeat(beats);
    dots();
    $('#time-sig').onchange=e=>{beats=Number(e.target.value);pulse=0;dots();};
    const update=v=>{
      bpm=clamp(v,30,240);$('#speed-range').value=bpm;$('#speed').textContent=bpm;
      if($('#metro-badge span'))$('#metro-badge span').textContent=bpm+' BPM';
    };
    $('#speed-range').oninput=e=>update(Number(e.target.value));
    $('#slower').onclick=()=>update(bpm-1);$('#faster').onclick=()=>update(bpm+1);
    $('#tap').onclick=()=>{
      const now=performance.now();
      if(now-pendingTaps.at(-1)>2150)pendingTaps=[];
      pendingTaps.push(now);pendingTaps=pendingTaps.slice(-5);
      if(pendingTaps.length>1)update(Math.round(60000*(pendingTaps.length-1)/(now-pendingTaps[0])));
      $('#tap').textContent=pendingTaps.length===1?'再点一下':'点按测速';
    };
    $('#metro-play').onclick=startMetro;
  }
  async function listen(code,button,fn) {
    if(!navigator.mediaDevices?.getUserMedia){notify('麦克风需要 HTTPS 和浏览器授权，可在系统浏览器打开。');return;}
    button.disabled=true;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(code!==version||!button.isConnected){stream.getTracks().forEach(t=>t.stop());return;}
      mic=stream;await fn(stream);
    }catch(error){
      if(code!==version)return;
      stopMic();
      const err=$('#mic-error');
      if(err)err.textContent=error.name==='NotAllowedError'?'麦克风未授权。请允许浏览器使用麦克风后重试。':'麦克风或录制功能不可用。请检查设备或更换系统浏览器。';
    }finally{button.disabled=false;}
  }
  function tune(){
    $('#tool').innerHTML=`
      <div class="dial"><div class="needle"></div></div>
      <div class="scale"><span>偏低</span><span>准</span><span>偏高</span></div>
      <div class="pitch"><strong id="pitch">—</strong><span id="hz">轻拨一根空弦</span></div>
      <label>标准调弦 · A₄ = 440 Hz<select id="target"><option value="0">自动识别音名</option>${bases.map(([n,s],i)=>'<option value="'+n+'">'+(6-i)+' 弦　'+s+' · '+freq(n).toFixed(1)+' Hz</option>').join('')}</select></label>
      <button class="solid full" id="listen">${icon('mic')} 启用麦克风</button>
      <p class="danger" id="mic-error" role="alert"></p><p class="muted">声音只在本机分析，关闭工具即停止收音。</p>`;
    const btn=$('#listen');
    btn.onclick=()=>{
      if(analyser){stopMic();tune();return;}
      $('#mic-error').textContent='';
      listen(version,btn,async(stream)=>{
        context=audioContext();const ctx=context;
        await ctx.resume();if(ctx!==context)return;
        analyser=ctx.createAnalyser();analyser.fftSize=4096;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data=new Float32Array(analyser.fftSize);
        btn.innerHTML=icon('stop')+' 停止调音';
        let stale=0;
        analysisJob=setInterval(()=>{
          analyser.getFloatTimeDomainData(data);
          const f=detectPitch(data,ctx.sampleRate);
          if(!f){
            if(stale++>8){$('#hz').textContent='轻拨一根空弦';$('#pitch').textContent='—';$('.needle').style.transform='';$('.dial').classList.remove('good');}
            return;
          }
          stale=0;
          const midi=69+12*Math.log2(f/440),target=Number($('#target').value)||Math.round(midi);
          const delta=Math.round(100*(midi-target));
          $('#pitch').textContent=notes[target%12]+(Math.floor(target/12)-1);
          $('#hz').textContent=f.toFixed(1)+' Hz　'+(delta>0?'+':'')+delta+' 音分';
          $('.needle').style.transform='rotate('+clamp(delta,-53,53)+'deg)';
          $('.dial').classList.toggle('good',Math.abs(delta)<=5);
        },90);
      });
    };
  }
  async function clips(){
    const panel=$('#clips');if(!panel)return;
    const list=await device('clips').catch(()=>[]);
    if(!panel.isConnected)return;
    urlList.forEach(u=>URL.revokeObjectURL(u));urlList=[];
    panel.innerHTML=list.sort((a,b)=>b.at-a.at).map(clip=>{
      const url=URL.createObjectURL(clip.blob);urlList.push(url);
      return `<article class="entry"><strong>${esc(clip.title)}</strong>
      <small>${new Date(clip.at).toLocaleString('zh-CN')}</small><audio controls preload="none" src="${url}"></audio>
      <div class="flex"><a href="${url}" download="guitar-${clip.at}.${clip.blob.type.includes('mp4')?'m4a':clip.blob.type.includes('ogg')?'ogg':'webm'}">保存副本</a>
      <button class="danger" data-clip="${esc(clip.id)}">删除录音</button></div></article>`;
    }).join('')||'<p class="muted">录好后可以在这里回放和下载。</p>';
    panel.querySelectorAll('[data-clip]').forEach(b=>b.onclick=async()=>{
      if(b.textContent!=='确认删除'){b.textContent='确认删除';return;}
      await device('clips','delete',b.dataset.clip);clips();
    });
  }
  function record(){
    const supported=!!window.MediaRecorder;
    $('#tool').innerHTML=`
      <div class="pitch"><strong id="record-timer">00:00</strong><span>${esc(song?.title||'自由练习')}</span></div>
      <button class="record full" id="record-toggle" ${supported?'':'disabled'}>${icon('mic')} ${supported?'开始录音':'浏览器暂不支持录音'}</button>
      <button id="continue-recording" class="full quiet" hidden>返回谱面，继续录音</button>
      <p class="danger" id="mic-error" role="alert"></p>
      <p class="tip">仅保存在当前浏览器，单次最长 30 分钟。关闭工具即结束并保存录音。清理站点数据前请下载副本。</p>
      <div id="clips"></div>`;
    const b=$('#record-toggle');clips();
    b.onclick=()=>{
      if(recorder){stopMic();$('#continue-recording').hidden=true;b.innerHTML=icon('mic')+' 开始录音';return;}
      $('#mic-error').textContent='';
      const title=song?.title||'自由练习';
      listen(version,b,async(stream)=>{
        const capture=recorder=new MediaRecorder(stream),chunks=[],at=Date.now();
        capture.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        capture.onstop=async()=>{
          if(!chunks.length)return;
          try{
            await device('clips','put',{id:id(),title,at,blob:new Blob(chunks,{type:capture.mimeType||chunks[0].type})});
            if(tool==='record')clips();else notify('录音已保存在本机');
          }catch{notify('录音保存失败，请检查本机空间。');}
        };
        capture.start(1000);
        b.innerHTML=icon('stop')+' 停止并保存';
        $('#record-timer').textContent='00:00';
        if($('#reader[open]')){
          const back=$('#continue-recording');back.hidden=false;
          back.onclick=()=>{
            onScore=true;closeSheet();
            const badge=document.createElement('button');badge.type='button';badge.id='record-badge';
            badge.innerHTML=icon('stop',15)+' 停止录音 · <span>'+clock(Math.floor((Date.now()-at)/1000))+'</span>';
            $('#reader').append(badge);badge.onclick=stopMic;
          };
        }
        recJob=setInterval(()=>{
          const d=Math.floor((Date.now()-at)/1000);
          const display=$('#record-timer')||$('#record-badge span');
          if(display)display.textContent=clock(d);
          if(d>=1800){if(onScore)stopMic();else b.click();}
        },400);
      });
    };
  }
  function open(selected='metro',s){
    if(onScore){notify('请先结束录音，再使用其他工具。');return;}
    if(selected!=='metro')stopMetro();
    song=s;
    const entries=[['metro','节拍器'],['tune','调音器'],['record','录音机']];
    show('练习工具','<div class="tabs">'+entries.map(([key,label])=>'<button type="button" data-section="'+key+'" aria-pressed="'+(key===selected)+'">'+label+'</button>').join('')+'</div><div id="tool"></div>',closePanel);
    tool=selected;
    document.querySelectorAll('#sheet [data-section]').forEach(n=>n.onclick=()=>{if(n.dataset.section!==tool)open(n.dataset.section,s);});
    ({metro,tune,record})[tool]();
  }
  window.addEventListener('pagehide',stop);
  return {open,stop,setSong(s){song=s;if(!metroOn)bpm=clamp(s.bpm||72,30,240);if(metroOn)setTimeout(()=>{if(metroOn&&$('#reader[open]')&&$('#metro-badge'))$('#reader').append($('#metro-badge'));},0);},get bpm(){return bpm;}};
}
