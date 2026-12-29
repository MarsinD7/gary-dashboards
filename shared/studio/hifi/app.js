(async()=>{
  const demo={
    items:[['便携播放器','前端'],['平衡动铁','耳塞'],['开放式头戴','头戴式耳机'],['单晶铜线','线材']].map(([title,kind],i)=>({id:'demo'+i,title,kind,state:'示例'})),
    pairs:[{id:'a',name:'随身 · 平衡动铁',ear:'平衡动铁',source:'便携播放器',cable:'单晶铜线'},{id:'b',name:'桌面 · 开放式',ear:'开放式头戴',source:'桌面解码器'}],
    tracks:[],gear:[],chains:[],sessions:[]
  };
  const initial=await Studio.open('hifi',demo);
  const state=Object.fromEntries(Object.keys(demo).map(k=>[k,[...(initial[k]||[])]]));
  const axis=['氛围感','人声','低频','分离度','空间感'];
  const guide=[{id:'scene',title:'乐队合奏',note:'听每件乐器的位置，再听合奏时整体的推进感。'},{id:'voice',title:'独唱人声',note:'比较人声的距离、细节和高频的舒适度。'},{id:'strings',title:'原声吉他',note:'对比拨弦的起音、共鸣和自然衰减。'}];
  const {gear,chains,sessions,tracks}=state;
  let view=0,focus=sessions[0],selectedTrack='',search='';
  const sets=()=>[...(chains||[]),...(state.pairs||[])].map(x=>({...x,title:x.name}));
  const devices=()=>[...gear,...state.items];
  const collection=()=>[...tracks,...guide];
  const unit=(i,r)=>[170+Math.sin(2*Math.PI*i/5)*r,135-Math.cos(2*Math.PI*i/5)*r];
  const poly=(rs)=>rs.map((r,i)=>unit(i,r*9.9).join(',')).join(' ');
  function radar(d){
    let s='<svg class="radar" viewBox="0 0 340 265" role="img" aria-label="试听主观评分，满分十分">';
    for(let j=2;j<=10;j+=2)s+='<polygon points="'+poly(axis.map(()=>j))+'" fill="none" stroke="#41454b"/>';
    axis.forEach((a,i)=>{const [x,y]=unit(i,99),[tx,ty]=unit(i,132);s+='<path d="M170 135L'+x+' '+y+'" stroke="#3a4148"/><text x="'+tx+'" y="'+(ty+11)+'" fill="#c5cad3" font-size="12" text-anchor="middle">'+a+'</text>'});
    [d.x,d.y].forEach((v,j)=>{
      let c=j?'#8faaff':'#ffad64';
      s+='<polygon points="'+poly(v)+'" fill="'+c+'" fill-opacity=".16" stroke="'+c+'" stroke-width="2.5"/>';
      v.forEach((n,i)=>{const [x,y]=unit(i,9.9*n);s+='<circle cx="'+x+'" cy="'+y+'" r="3.4" fill="'+c+'"><title>'+axis[i]+': '+Number(n)+'</title></circle>'})
    });
    return s+'</svg>';
  }
  function chart(d){
    if(!d)return '<div class="panel"><h2>我的试听室</h2><p>'+devices().length+' 件器材 · '+sets().length+' 套搭配</p><p class="soft">完成第一次 A/B 对比后，这里会显示你的听感雷达图。</p></div>';
    return '<div class="panel"><div class="line"><h2>听感轮廓</h2><small>'+(d.id?esc(d.date):'示例')+' · 10 分制</small></div>'+radar(d)+'<div class="legend"><b style="color:var(--hi)">A　'+esc(d.a)+'</b><b style="color:var(--hi2)">B　'+esc(d.b)+'</b></div></div>';
  }
  const deck=new Audio();deck.className='audio';deck.controls=true;deck.preload='metadata';deck.volume=.45;
  const files=[null,null];let side=0;
  function switchSide(n){
    if(!files[n])return;
    const t=deck.currentTime,playing=!deck.paused;
    side=n;deck.src=files[n].url;deck.currentTime=t;
    if(playing)deck.play().catch(()=>toast('请点击播放继续'));
    highlight();
  }
  function highlight(){
    document.querySelectorAll('[data-side]').forEach(b=>{b.classList.toggle('active',+b.dataset.side===side);b.disabled=!files[+b.dataset.side]});
    document.querySelectorAll('.audioPick').forEach((b,i)=>{b.classList.toggle('active',i===side&&!!files[i]);b.querySelector('small').textContent=files[i]?.name||'从设备选择试听文件'});
  }
  function mixer(){
    return '<div class="panel"><div class="line"><h2>本机 A/B 试听</h2><span class="fine">A ⇄ B</span></div><p class="soft">选两份录音，切换时沿用播放位置。文件只在本页打开，离开后释放。</p>'+[0,1].map(i=>'<div class="audioPick"><div><h3>'+('AB'[i])+' 通道</h3><small></small></div><label class="control" tabindex="0">选择文件<input type="file" hidden accept="audio/*" data-audio="'+i+'"></label></div>').join('')+'<div id="player"></div><div class="buttons gap" id="transport"><button data-side="0">切换 A</button><button data-side="1">切换 B</button><button class="bare" id="loop">循环 · 关</button></div></div>';
  }
  function bootDeck(){
    $('#player').append(deck);highlight();
    document.querySelectorAll('[data-audio]').forEach(input=>{
      input.parentElement.onkeydown=e=>{if(e.key==='Enter')input.click()};
      input.onchange=()=>{
        const i=+input.dataset.audio,f=input.files[0];if(!f)return;
        if(files[i])URL.revokeObjectURL(files[i].url);
        files[i]={url:URL.createObjectURL(f),name:f.name};switchSide(i);
      }
    });
    $('#loop').textContent='循环 · '+(deck.loop?'开':'关');
    $('#loop').onclick=()=>{$('#loop').textContent='循环 · '+((deck.loop=!deck.loop)?'开':'关')};
    document.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>switchSide(+b.dataset.side));
  }
  deck.onerror=()=>{if(deck.src)toast('此格式无法在浏览器播放，请更换文件')};
  function headline(){
    $('.hero .over').textContent='LISTENING SESSION　 /　'+String(sessions.length+1).padStart(2,'0');
    $('.hero h2').textContent=sessions.length?'再听一次 · '+focus.track:'从熟悉的声音开始';
    $('.hero p').textContent=sessions.length?(focus.note||'同一首曲目，换一副耳机。'):'选两套搭配，用同一段声音比较人声、低频和空间感。';
  }
  function render(index=view){
    if(view===0&&index!==0)deck.pause();
    view=index;selectTab(view);
    if(view===0){
      frame.innerHTML='<section class="hero"><img class="art" alt="" src="./monitor.svg"><div><div class="over"></div><h2></h2><p></p><div class="buttons"><button data-act="listen" class="primary">记录 A/B 对比 ↗</button><button data-act="set">搭配管理</button></div></div></section><div class="duo">'+mixer()+chart(focus)+'</div>';
      headline();bootDeck()
    }else if(view===1){
      frame.innerHTML='<div class="line"><h2>我的搭配</h2><button data-act="chain">＋ 新搭配</button></div><div class="grid">'+sets().map(x=>'<article class="panel"><div class="line"><span class="fine">SIGNAL CHAIN</span>'+link(x)+'</div><h2>'+esc(x.name)+'</h2><p class="soft">'+[x.source,x.cable,x.ear].filter(Boolean).map(esc).join('　→　')+'</p><p>'+esc(x.note)+'</p><button data-use="'+esc(x.id)+'">用它试听</button></article>').join('')+'</div><div class="panel gap"><div class="line"><h2>器材档案</h2><button data-act="gear">＋ 添加器材</button></div>'+devices().map(x=>'<div class="list"><div class="line"><h3>'+esc(x.title)+' '+link(x)+'</h3><span class="tag">'+esc(x.kind)+' · '+esc(x.state)+'</span></div><p class="soft">'+esc(x.note)+'</p></div>').join('')+'</div>'
    }else if(view===2){
      frame.innerHTML='<div class="line"><h2>试音清单</h2><button data-act="track">＋ 曲目</button></div><div class="grid">'+collection().map((x,i)=>'<div class="panel"><div class="over">TRACK / '+String(1+i).padStart(2,'0')+'</div><h2>'+esc(x.title)+'</h2><p class="soft">'+esc(x.note)+'</p><div class="buttons"><button data-track="'+esc(x.id)+'">选这首</button><a class="control" href="'+Studio.site+'music/">音乐看板 ↗</a></div></div>').join('')+'</div>';
    }else{
      frame.innerHTML='<div class="line"><h2>试听记录 · '+sessions.length+'</h2><input id="trackSearch" type="search" placeholder="查找搭配、曲目、结论" aria-label="查找试听记录"></div><div id="past"></div>';
      $('#trackSearch').oninput=e=>{search=e.target.value.toLowerCase();historyCards()};search='';historyCards()
    }
  }
  function historyCards(){
    $('#past').innerHTML=sessions.filter(s=>[s.a,s.b,s.track,s.note].join(' ').toLowerCase().includes(search)).map(s=>'<article class="duo">'+chart(s)+'<div class="panel"><div class="line"><h2>'+esc(s.track)+'</h2><span class="tag">'+esc(s.pick)+'</span></div>'+axis.map((a,i)=>'<div class="list line"><span>'+a+'</span><b class="fine">'+Number(s.x[i])+'　<span style="color:#8faaff">'+Number(s.y[i])+'</span></b></div>').join('')+'<p class="notes">'+esc(s.note)+'</p><button data-review="'+esc(s.id)+'">再次对比</button></div></article>').join('')||'<p class="empty">还没有匹配的试听记录。</p>';
  }
  function create(kind){
    const props={gear:['添加器材','器材名称','gear',gear,choose('kind','类别',options(['耳塞','头戴式耳机','前端','线材','其他']))+choose('state','状态',options(['在用','备用','试听','曾拥有']))],
      chain:['新搭配','搭配名称','chains',chains,['source','cable','ear'].map((k,i)=>field(k,['前端','线材','耳机'][i],'','list="gearList" maxlength="90"')).join('')+'<datalist id="gearList">'+opts(devices().map(x=>({id:x.title,title:x.kind})))+'</datalist>'],
      track:['添加试音曲目','曲名与版本','tracks',tracks,'']}[kind];
    form(props[0],field('title',props[1],'','required maxlength="110"')+props[4]+memo(kind==='track'?'重点听什么':'备注'),data=>{
      if(!data.title.trim())throw Error('请填写名称');
      const v={...data,name:data.title,id:uid()};commit(props[2],[v,...props[3]]);props[3].unshift(v);render(kind==='track'?2:1)
    })
  }
  function test(a='',b='',track=''){
    const defaults=sets();
    const scores={x:axis.map(()=>5),y:axis.map(()=>5)};
    form('记录 A/B 对比','<div class="pair">'+field('a','A 搭配',a||defaults[0]?.title,'required list="combs" maxlength="90"')+field('b','B 搭配',b||defaults.find(x=>x.title!==(a||defaults[0]?.title))?.title,'required list="combs" maxlength="90"')+'</div><datalist id="combs">'+opts(defaults.map(x=>({id:x.title,title:x.title})))+'</datalist>'+field('track','曲目与版本',track||selectedTrack,'required list="tunes" maxlength="90" placeholder="选择或填写"')+'<datalist id="tunes">'+opts(collection().map(x=>({id:x.title,title:x.title})))+'</datalist><div id="radarBox">'+radar(scores)+'</div><div>'+axis.map((s,i)=>'<div class="scale">'+['x','y'].map((k,n)=>'<label><span>'+('AB'[n])+' · '+s+'　<output>5</output></span><input type="range" min="0" max="10" value="5" data-k="'+k+'" data-i="'+i+'"></label>').join('')+'</div>').join('')+'</div>'+choose('pick','偏好与决定',options(['倾向 A','倾向 B','各有特点','保留手头搭配','等待复听']))+memo('这次听出了什么？'),data=>{
        if(!data.a.trim()||!data.b.trim()||!data.track.trim()||data.a.trim()===data.b.trim())throw Error('请区分 A、B 两套搭配');
        let s={...data,...scores,date:today(),id:uid()};commit('sessions',[s,...sessions]);sessions.unshift(s);focus=s;render(3);toast('已记录试听对比')
      });
    modal.querySelectorAll('input[type=range]').forEach(r=>r.oninput=()=>{r.parentNode.querySelector('output').value=r.value;scores[r.dataset.k][+r.dataset.i]=+r.value;$('#radarBox').innerHTML=radar(scores)});
  }
  tabs(['试听台','器材搭配','试音清单','历史记录'],render);
  $('#new').onclick=()=>test();
  frame.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const d=b.dataset;
    if(d.act==='listen')test();else if(d.act==='set')render(1);else if(d.act)create(d.act);
    if(d.use)test(sets().find(s=>s.id===d.use)?.title);
    if(d.track){selectedTrack=collection().find(s=>s.id===d.track)?.title;test()}
    if(d.review){const s=sessions.find(s=>s.id===d.review);test(s.a,s.b,s.track)}
  });
  function update({detail}){
    if(detail?.room!=='hifi'||!detail.data)return;
    const changed=new Set();
    for(const key of Object.keys(demo)){
      const incoming=detail.data[key];
      if(!Array.isArray(incoming)||JSON.stringify(incoming)===JSON.stringify(state[key]))continue;
      // Open forms keep references to these lists. A later save must include new records.
      state[key].splice(0,state[key].length,...incoming);
      changed.add(key);
    }
    if(changed.has('sessions')){
      focus=sessions[0];
      if(view===0){
        headline();
        // Replacing the mixer would detach the playing audio element and reset file pickers.
        $('#content .duo > .panel:last-child').outerHTML=chart(focus);
      }else if(view===3){
        $('#content .line h2').textContent='试听记录 · '+sessions.length;
        historyCards();
      }
    }
    if((view===1&&['items','gear','chains','pairs'].some(k=>changed.has(k)))||
       (view===2&&changed.has('tracks')))render();
  }
  window.addEventListener('studio-update',update);
  addEventListener('studio-lock',()=>{window.removeEventListener('studio-update',update);deck.pause();for(const f of files)if(f)URL.revokeObjectURL(f.url)});
  render()
})();
