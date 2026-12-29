(async()=>{
  const demoShoes=['Daily Glide 02','Tempo Aero','Cloud Ease'].map((title,i)=>({title,id:'eg'+i,km:[61,36,20][i],kind:'跑步',state:i===2?'待复测':'主力',purpose:['日常 · 慢跑','提速 · 节奏','恢复 · 轻松跑'][i]}));
  const sample=[8,4.5,10,7.2,5,9,6,8,5.5].map((km,i)=>({id:uid(),km,seconds:Math.round(km*[340,352,330,341,316,346,310,342,345][i]),shoe:'eg'+(i%2),date:today(new Date(Date.now()-86400000*(i*3+1))),feel:[4,5,4,5,3,4,4,3,5][i],note:'',sample:true}));
  const state={...await Studio.open('running',{items:demoShoes,shoes:[],runs:sample,preferences:{}})};
  const getShoes=()=>[...new Map([...state.items,...state.shoes].map(s=>[s.id,s])).values()];
  const shoe=id=>getShoes().find(x=>x.id===id);
  const num=n=>Math.round(n*100)/100;
  const pad=t=>String(t).padStart(2,'0');
  function time(v){return [Math.floor(v/3600),Math.floor(v%3600/60),v%60].map(pad).join(':')}
  function pace(seconds,km){if(!km||!seconds)return '—';let p=Math.round(seconds/km);return Math.floor(p/60)+'′'+pad(p%60)+'″'}
  const distance=arr=>arr.reduce((t,r)=>t+r.km,0);
  const all=()=>state.runs.slice().sort((a,b)=>b.date.localeCompare(a.date));
  const total=id=>num((shoe(id)?.km||0)+distance(state.runs.filter(x=>x.shoe===id)));
  const inDays=days=>all().filter(x=>x.date>=today(new Date(Date.now()-(days-1)*864e5))&&x.date<=today());
  let view=0,aim='日常',range=30,filter='',queue=[],at=0;
  const isDemo=()=>state.runs.some(r=>r.sample);
  function recommendation(){
    const eligible=getShoes().filter(s=>s.kind!=='力量训练'&&!/停用|退役|待复测|待对比/.test(s.state));
    const score=s=>{
      const recent=all().filter(r=>r.shoe===s.id);
      const match=(aim==='提速'?/提速|节奏|竞速|速度|tempo|pro \d/i:aim==='恢复'?/缓震|慢跑|恢复|轻松/:/日常|EVO SL|慢跑/i);
      if(recent[0]?.feel<=2)return -999;
      return (match.test(s.title+' '+(s.purpose||''))?40:0)+(s.state==='主力'?10:0)+(recent[0]?.feel||3)*1.5-(s.id===all()[0]?.shoe?4:0)-Math.min(total(s.id)/100,6);
    };
    return eligible.filter(s=>score(s)>-900).sort((a,b)=>score(b)-score(a))[0];
  }
  function history(rows){
    return rows.map(r=>'<article class="entry"><div><small>'+esc(r.date)+(r.sample?' · 示例':'')+'</small><strong>'+esc(shoe(r.shoe)?.title||'未指定跑鞋')+'</strong>'+(r.note?'<div class="note">'+esc(r.note)+'</div>':'')+'</div><div><b>'+num(r.km)+'</b> km<small>'+time(r.seconds)+'</small></div><div><b>'+pace(r.seconds,r.km)+'</b><small>脚感 '+(r.feel||'—')+' / 5</small></div><button data-edit="'+esc(r.id)+'">'+(r.sample?'查看':'编辑')+'</button></article>').join('')||'<p class="empty">还没有跑步记录。可手动记录，也能在「导入」里选择运动文件或截图。</p>';
  }
  function trend(rows){
    const points=rows.slice(0,25).reverse();
    if(!points.length)return '<p class="empty">所选时间内没有跑步记录。</p>';
    const ps=points.map(x=>x.seconds/x.km),min=Math.min(...ps)-10,max=Math.max(...ps)+10;
    const coord=ps.map((p,i)=>[points.length===1?360:67+594*i/(points.length-1),22+136*(p-min)/(max-min)]);
    const line=coord.map(pair=>pair.join(',')).join(' ');
    return '<svg id="trend" role="img" aria-label="最近跑步平均配速，位置越高配速越快" viewBox="0 0 694 200"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#a1e85d" stop-opacity=".6"/><stop offset="1" stop-color="#bdf573" stop-opacity=".04"/></linearGradient></defs>'+
      [0,.5,1].map(t=>'<line x1="67" x2="661" y1="'+(22+136*t)+'" y2="'+(22+136*t)+'" stroke="#dde2de" stroke-dasharray="4 4"/><text x="0" y="'+(27+136*t)+'">'+pace(min+(max-min)*t,1)+'</text>').join('')+
      '<polygon points="'+coord[0][0]+',158 '+line+' '+coord.at(-1)[0]+',158" fill="url(#shade)"/><polyline points="'+line+'" fill="none" stroke="#17251f" stroke-width="3.6" stroke-linejoin="round"/>'+
      coord.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="5" stroke="#17251f" stroke-width="2" fill="#c4ff67"><title>'+esc(points[i].date)+'　'+pace(ps[i],1)+'</title></circle>'+((i===0||i===coord.length-1||i%Math.max(2,Math.ceil(coord.length/5))===0&&i<coord.length-2)?'<text x="'+x+'" y="186" text-anchor="middle">'+esc(points[i].date.slice(5))+'</text>':'')).join('')+'</svg>';
  }
  let refreshPending=false;
  function render(i=view){
    refreshPending=false;
    view=i;selectTab(i);
    if(i===0){
      const rec=recommendation(),rows=inDays(range),km=distance(rows),secs=rows.reduce((s,r)=>s+r.seconds,0);
      frame.innerHTML='<section class="hero"><img class="art" src="runner.svg" alt=""><div><div class="over">SHOE ROTATION　/　今日选鞋'+(isDemo()?'　·　示例':'')+'</div><h2>'+esc(rec?.title||'从第一双跑鞋开始')+'</h2><p>'+esc(rec?.purpose|| (rec?'根据训练目标、轮换和脚感推荐。':'添加常用跑鞋后，按训练目标、脚感与轮换情况推荐。'))+'</p><div class="buttons"><select aria-label="跑步目标" id="aim">'+options(['日常','提速','恢复'],aim)+'</select>'+(rec?'<button class="primary" data-wear="'+esc(rec.id)+'">穿这双记录 ↗</button>':'<button class="primary" data-add>添加装备</button>')+'</div></div></section>'+
      '<div class="metrics">'+[['最近 '+range+' 天',num(km),'km'],['平均配速',pace(secs,km),'/km'],['出跑次数',rows.length,'次']].map(([k,v,u])=>'<div class="panel"><small>'+k+'</small><div class="value">'+v+' <small>'+u+'</small></div></div>').join('')+'</div>'+
      '<section class="panel gap"><div class="line"><h2>配速趋势</h2><div class="buttons">'+[7,30,90].map(n=>'<button data-range="'+n+'" class="pill '+(range===n?'active':'')+'">'+n+' 天</button>').join('')+'</div></div><small>每次平均配速，最多显示最近 25 次</small>'+trend(rows)+'</section>'+
      '<section class="panel"><div class="line"><h2>最近记录</h2><button class="bare" data-view="2">查看全部 ↗</button></div>'+history(all().slice(0,3))+'</section>';
      $('#aim').onchange=e=>{aim=e.target.value;render()}
    }else if(i===1){
      frame.innerHTML='<div class="line"><div><h2>装备轮换</h2><p class="soft">累计里程包含初始里程和已记录跑量。鞋型插图仅作示意。</p></div><button data-add>＋ 添加鞋款</button></div><div class="grid">'+getShoes().map((s,n)=>{
        const prev=all().filter(r=>r.shoe===s.id);
        const last=prev[0];
        return '<div class="panel shoeCard"><div><img class="shoe" alt="" style="filter:hue-rotate('+n*73+'deg)" src="runner.svg"><span class="tag">'+esc(s.state)+'</span><div class="value gap">'+total(s.id)+' <small>km</small></div></div><h3>'+esc(s.title)+'</h3><small>'+esc(s.kind)+' · '+prev.length+' 次记录 '+link(s)+'</small><p>'+esc(s.purpose)+'</p><p>'+esc(s.todo||s.feedback)+'</p>'+(last?'<p class="note">上次脚感 '+(last.feel||'—')+'/5　'+esc(last.note)+'</p>':'')+'<div class="buttons">'+(s.kind==='力量训练'?'<a class="control" href="'+Studio.site+'training/">力量训练 ↗</a>':'<button data-wear="'+esc(s.id)+'">记录</button>')+'<button class="bare" data-log="'+esc(s.id)+'">历史</button>'+(s.url?'':'<button class="bare" data-shoe="'+esc(s.id)+'">调整</button>')+'</div></div>'
      }).join('')+'</div>';
    }else if(i===2){
      frame.innerHTML='<div class="line"><h2>跑步日志</h2><button id="export">导出 CSV ↓</button></div><section class="panel gap"><select aria-label="按鞋款查看" id="byShoe">'+opts([{id:'',title:'全部跑鞋'},...getShoes()],filter)+'</select>'+history(all().filter(x=>!filter||x.shoe===filter))+'</section>';
      $('#byShoe').onchange=e=>{filter=e.target.value;render()};
      $('#export').onclick=()=>exportData('\uFEFF日期,距离(km),用时,脚感,鞋款,备注\r\n'+all().filter(r=>!r.sample&&(!filter||r.shoe===filter)).map(r=>[r.date,r.km,time(r.seconds),r.feel,shoe(r.shoe)?.title||'',r.note].map(v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'),'run-'+today()+'.csv','text/csv;charset=utf-8')
    }else{
      frame.innerHTML='<section class="panel" id="imports"><h2>导入运动记录</h2><p class="soft">全程在设备内处理。图片、地理坐标和原始文件均不上传。核对后只记录选中的摘要。</p><div class="duo"><div class="panel"><div class="num">01　/　OCR</div><h2 class="gap">运动截图</h2><p class="soft">支持手表和运动 App 截图。首次运行会下载识别组件。</p><button class="primary gap" id="photo">选择截图</button></div><div class="panel"><div class="num">02　/　FILE</div><h2 class="gap">运动文件</h2><p class="soft">GPX、TCX、Apple 健康 XML 或 CSV，单文件不超过 24 MB。</p><button class="primary gap" id="sportFile">选择文件</button></div></div><p id="importMsg" class="gap" role="status"></p><button class="bare" id="template">下载 CSV 模板 ↓</button></section>';
      $('#photo').onclick=()=>pick('image/*');$('#sportFile').onclick=()=>pick('.gpx,.csv,.tcx,.xml');
      $('#template').onclick=()=>exportData('\uFEFF日期,距离(km),用时\r\n'+today()+',5.00,00:30:00','sample.csv','text/csv;charset=utf-8')
    }
  }
  function pick(accept){
    const input=document.createElement('input');input.type='file';input.accept=accept;
    input.onchange=async()=>{
      if(!input.files?.length)return;
      const msg=$('#importMsg');
      const update=t=>msg.textContent=t;
      update('正在本机读取…');
      $('#photo').disabled=$('#sportFile').disabled=true;
      try{
        queue=await Imports.read(input.files[0],p=>update('本机识别中 '+p));at=0;
        update('已读取 '+queue.length+' 条，请逐条核对。');
        review()
      }catch(e){update('无法读取。'+e.message+' 也可点击右上角手动记录。')}
      finally{if($('#photo'))$('#photo').disabled=$('#sportFile').disabled=false}
    };input.click()
  }
  function review(){
    if(at>=queue.length){filter='';render(2);toast('核对完毕');return}
    edit({...queue[at],imported:true})
  }
  // A form can remain open across a sync. Keep changes to untouched fields from the other device.
  function edited(list,original,values){
    const latest=original.id&&list.find(item=>item.id===original.id);
    if(!latest||original===latest)return values;
    const next={...latest};
    for(const [key,value] of Object.entries(values)){
      if(value!==(original[key]??(typeof value==='number'?0:'')))next[key]=value;
    }
    return next;
  }
  function edit(row={}){
    const shoes=getShoes().filter(s=>s.kind!=='力量训练');
    const take=row.imported;
    const sample=row.sample;
    const title=take?'核对记录　'+(at+1)+' / '+queue.length:sample?'示例记录':row.id?'编辑跑步':'记一次跑步';
    form(title,(sample?'<small>首次保存自己的跑步时将自动收起示例记录。</small>':'')+
      (take?'<p class="soft">请核对日期、距离与用时。'+(row.raw?'截图识别可能有误。':'部分文件提供的是总时长。')+'</p>':'')+
      field('date','日期',row.date||today(),'type="date" required max="'+today()+'"')+
      '<div class="pair">'+field('km','距离 · km',row.km||'','required type="number" step="0.001" min="0.001" max="999" inputmode="decimal" placeholder="10.00"')+
      field('duration','用时 · 时:分:秒',row.seconds?time(row.seconds):'','required placeholder="00:59:10"')+'</div><span id="pace" class="num"></span>'+
      choose('shoe','跑鞋',opts([{id:'',title:'未指定'},...shoes],row.shoe||''))+
      choose('feel','脚感',opts(['未记录','1 · 很不适','2 · 需要调整','3 · 一般','4 · 舒适','5 · 很舒适'].map((title,n)=>({title,id:String(n)})),String(row.feel||0)))+
      memo('脚感变化、复测部位与下次调整',row.note||'')+
      (row.raw?'<details><summary>查看本机识别文字</summary><p class="soft">'+esc(row.raw)+'</p></details>':'')+
      (take?'<button type="button" id="skip">跳过此条</button>':''),
      sample?null:d=>{
        if(!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(d.duration))throw Error('请填写分:秒或时:分:秒，例如 28:45 或 01:06:23');
        const seconds=Imports.clock(d.duration),km=Number(d.km);
        if(seconds<=0)throw Error('请检查用时');
        const entry=edited(state.runs,row,{date:d.date,shoe:d.shoe,feel:Number(d.feel),note:d.note,seconds,km,id:row.id||uid()});
        if(state.runs.some(x=>x.id!==row.id&&!x.sample&&x.date===entry.date&&x.km===entry.km&&x.seconds===entry.seconds))throw Error('已有相同日期、距离和用时的记录，请勿重复导入。');
        const runs=[entry,...state.runs.filter(x=>!x.sample&&x.id!==row.id)];
        commit('runs',runs);state.runs=runs;
        if(take){at++;setTimeout(review,30)}else{filter='';render(view);toast('本次跑步已记录')}
      },take?'确认并保存':'保存跑步');
    if(take)$('#skip').onclick=()=>{modal.close();at++;review()};
    const showPace=()=>$('#pace').textContent='平均配速　'+pace(Imports.clock($('[name=duration]').value),+$('[name=km]').value)+' / km';
    modal.querySelector('form').oninput=showPace;showPace()
  }
  function equip(s={}){
    form(s.id?'调整装备':'新鞋入库',field('title','鞋款',s.title,'maxlength="100" required')+
      '<div class="pair">'+choose('kind','场景',options(['跑步','力量训练'],s.kind))+choose('state','状态',options(['主力','在库','待对比','待复测','停用'],s.state))+'</div>'+
      field('km','已有里程 · km',s.km||0,'type="number" step=".01" min="0" required')+field('purpose','适用场景',s.purpose||'','placeholder="日常慢跑 / 提速 / 恢复" maxlength="140"')+memo('下次复测重点',s.todo||''),d=>{
        if(!d.title.trim())throw Error('请输入鞋款');
        const entry=edited(state.shoes,s,{...d,id:s.id||uid(),km:+d.km,todo:d.note});
        const shoes=[entry,...state.shoes.filter(x=>x.id!==s.id)];
        commit('shoes',shoes);state.shoes=shoes;render(1)
      })
  }
  tabs(['今天穿什么','装备轮换','跑步日志','导入'],i=>{filter='';render(i)});
  $('#new').onclick=()=>edit();
  frame.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;const d=b.dataset;
    if(d.range){range=+d.range;render()}
    if(d.view)render(+d.view);
    if(d.edit)edit(state.runs.find(x=>x.id===d.edit));
    if(d.wear)edit({shoe:d.wear});
    if(d.log){filter=d.log;render(2)}
    if(Object.hasOwn(d,'add'))equip();
    if(d.shoe)equip(shoe(d.shoe));
  });
  function update({detail}){
    if(detail?.room!=='running'||!detail.data)return;
    let changed=false;
    for(const key of ['items','shoes','runs','preferences']){
      const next=detail.data[key];
      if(next==null||JSON.stringify(next)===JSON.stringify(state[key]))continue;
      if(key!=='preferences'){
        if(!Array.isArray(next))continue;
        changed=true;
      }
      state[key]=next;
    }
    // The import pane owns the live OCR progress and review queue.
    if(!changed||view===3)return;
    if(filter&&!shoe(filter))filter='';
    if(modal.open)refreshPending=true;
    else render();
  }
  modal.addEventListener('close',()=>{if(refreshPending&&!modal.open)render()});
  window.addEventListener('studio-update',update);
  window.addEventListener('studio-lock',()=>{refreshPending=false;window.removeEventListener('studio-update',update)});
  render()
})();
