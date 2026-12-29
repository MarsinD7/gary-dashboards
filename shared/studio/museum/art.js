/* All of these illustrations are original and fictional. The catalogue may be
   empty when first opened, so keep the example exhibit separate from the archive. */
(() => {
  let seed;
  const rnd = n => (seed = seed * 16807 % 2147483647) / 2147483647 * n;
  const many = (n,draw) => Array.from({length:n},(_,i)=>draw(i)).join('');
  const path = (d,fill,attr='') => '<path d="'+d+'" fill="'+fill+'" '+attr+'/>';
  const line = (d,color,w=1,attr='') => path(d,'none','stroke="'+color+'" stroke-width="'+w+'" '+attr);
  const dot = (x,y,r,fill,alpha=1) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" opacity="'+alpha+'"/>';
  const rect = (x,y,w,h,c,rx=0) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+c+'"/>';
  const group = (transform,content) => '<g transform="'+transform+'">'+content+'</g>';
  const grad = (id,colors,rad=false) => {
    const name=rad?'radialGradient':'linearGradient';
    return '<'+name+' id="'+id+'" '+(rad?'':'x1="0" y1="0" x2="0" y2="1"')+'>'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c.slice(0,7)+'" stop-opacity="'+(c.length>7?parseInt(c.slice(7),16)/255:1)+'"/>').join('')+'</'+name+'>';
  };
  const wrap = (defs,body) => '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="660" viewBox="0 0 1080 660"><defs>'+defs+grad('glow',['#ffdfa2ed','#ffcf6626','#ffcf6600'],true)+'</defs>'+body+'</svg>';
  function specks(n,height,tint='#ffefcc') {
    return many(n,()=>dot(rnd(1080),rnd(height),0.5+rnd(1.8),tint,0.2+rnd(.7)))+
      many(Math.ceil(n/35),()=>group('translate('+rnd(1080)+' '+rnd(height)+') scale('+(.5+rnd(.8))+')',
        path('M0 -15 Q.7 -1 10 0 Q.7 .6 0 15 Q-.7 .6 -10 0 Q-.7 -1 0 -15',tint)+dot(0,0,18,'url(#glow)')));
  }
  function peaks(y,color,amplitude=95,width=100){
    let d='M-10 700L-10 '+y;
    for(let x=0;x<1120;x+=width) {
      const a=y-rnd(amplitude);
      d+=' L'+x+' '+a;
      for(let k=0;k<4;k++)d+=' l'+width/9+' '+(rnd(39)-19);
    }
    return path(d+' L1120 700Z',color);
  }
  function halo(x,y,r,tint='#ffe089',size=2.2) {
    return dot(x,y,r*size,'url(#glow)')+dot(x,y,r,tint);
  }
  function trees(y,c,zoom=1) {
    return many(65, i=>{
      const h=20+rnd(106),x=i*17;
      let t='M0 '+(-h)+' ';
      for(let j=1;j<=7;j++) t+='L'+(h*j/32)+' '+(h*(j/7-1))+'h-'+h*j/64+' ';
      const branch=path(t+'H0Z',c);
      return group('translate('+x+' '+(y+rnd(30))+') scale('+zoom+')',branch+group('scale(-1 1)',branch)+rect(-2,-22,4,42,c));
    });
  }
  function whale(x,y,scale,back,belly) {
    return group('translate('+x+' '+y+') scale('+scale+')',
      path('M-235 -7C-234 -80 -97 -108 -5 -67S146 2 192 -75Q212 -118 277 -112Q243 -96 221 -70Q249 -42 250 -13Q233 -33 206 -48C154 45 76 60 2 66Q-75 99 -160 74Q-233 51 -235 -7Z',back)+
      path('M-234 -3C-184 15 -148 -16 -84 -2S58 61 180 -15Q52 106 -150 77Q-221 60 -234 -3',belly)+
      many(7,i=>line('M-227 '+(2+i*3)+' Q-148 '+(1+i*12)+' -82 '+(i*12+11),back,2,'opacity=".34"'))+
      path('M-70 11C-70 68 3 107 40 123Q14 96 14 40',back)+
      dot(-142,-15,10,'#04183a')+dot(-145,-18,3.5,'white')+
      many(25,()=>dot(rnd(230)-169,-26-rnd(24),rnd(3.3),belly,.72)));
  }
  function tower(){
    const wall='#162543', trim='#345379', gold='#ebac6f';
    return group('translate(690 440)',
      // The roof slit, copper panels and long brass telescope.
      line('M-131 -32V-126M-136 -95H-124M-142 -91H-119',wall,4)+halo(-131,-128,3)+
      path('M-123 0A123 123 0 0 1 123 0','url(#dome)')+
      many(7,i=>line('M0 -123Q'+(37*(i-3))+' -101 '+(39*(i-3))+' 0','#b6afd2',1.7,'opacity=".44"'))+
      line('M-118 -30Q0 -16 118 -30M-104 -62Q0 -49 104 -62',wall,2)+
      path('M9 -119Q22 -123 38 -117Q92 -95 112 -21L62 -14Q56 -87 9 -119',wall)+
      group('translate(56 -60) rotate(-37)',
        rect(0,-25,109,50,wall)+rect(28,-30,166,60,'url(#tube)',6)+
        many(4,i=>rect(36+i*9,-31,5,62,wall))+rect(173,-34,19,68,gold)+rect(184,-34,22,68,wall,6)+
        rect(199,-24,8,48,'#a1ddfd',4)+rect(77,1,68,10,trim)+line('M139 -25V24',wall,6))+
      rect(-145,-8,290,16,wall,4)+rect(-120,8,240,114,'url(#house)')+
      many(18,i=>rect(-111+i*12.8,19,7,26,i%6<2?trim:'#ffd58a',1))+
      rect(-147,50,294,12,wall)+rect(-139,62,278,67,wall)+
      many(17,i=>rect(-127+i*15,76,9,35,i%3?trim:gold))+
      line('M-170 61H159V38H-170Z',wall,4)+many(19,i=>line('M'+(i*18-169)+' 38v20',wall,3))+
      dot(-52,26,78,'url(#glow)',.74)+dot(84,20,56,'url(#glow)',.66));
  }
  function observatory() {
    return wrap(
      grad('sky',['#050c24','#182958','#5e70ac','#faa583','#ffd493'])+
      grad('sun',['#fff2c4','#ffbb77','#ed836a'])+
      grad('dome',['#eda271','#817698','#1d3657'])+
      grad('tube',['#ffe8b5','#946850','#412d3f','#9a6757'])+
      grad('house',['#192341','#59436b']),
      rect(0,0,1080,660,'url(#sky)')+specks(355,465)+
      '<g transform="rotate(-24 695 303)">'+
      '<ellipse cx="695" cy="303" rx="399" ry="74" fill="none" stroke="#feedc7" opacity=".4" stroke-width="1.3"/>'+
      '<ellipse cx="695" cy="303" rx="365" ry="61" fill="none" stroke="#efc48d" opacity=".66" stroke-width="6"/>'+
      halo(695,303,171,'url(#sun)')+
      line('M330 303a365 61 0 0 0 730 0','#ffe4aa',7,'opacity=".8"')+
      line('M296 303a399 74 0 0 0 798 0','#ffe5ae',1.5)+dot(1035,260,7,'#ffe5ae')+'</g>'+
      halo(361,180,19,'#99a8d9',2)+path('M355 162Q380 168 372 196A19 19 0 0 0 355 162','#ffe5b4')+
      many(5,i=>group('translate('+(135+rnd(850))+' '+(95+rnd(188))+') rotate(-24)',line('M0 0h89','#ffe395',1,'opacity=".54"')+halo(0,0,1.6)))+
      peaks(475,'#a3798e',60,85)+peaks(532,'#544d88',82)+peaks(571,'#34416f',136,132)+
      path('M100 654L337 603 492 536 740 512 867 529 984 597 1100 645V686H0Z','#25365f')+
      tower()+
      group('translate(486 535)',path('M-79 28V-21L-9 -68L62 -22V28Z','#132544')+line('M-86 -19L-9 -72 67 -19','#f5ac6d',6)+
        rect(-52,-14,30,40,'#e69b5f')+rect(-12,-17,58,19,'#ffd889')+rect(16,-17,4,22,'#0a2039')+dot(1,3,59,'url(#glow)'))+
      many(13,i=>group('translate('+(365+i*33)+' '+(602-Math.sin(i/6)*62)+')',line('M0 0v-19','#0a1e33',2)+halo(0,-19,2)))+
      path('M0 558L212 607L369 583L454 552L573 538L627 554L772 530L890 515L1098 590V690H0Z','#132841')+
      path('M0 643L375 620L514 572L609 570L732 553L816 557L941 513L1094 545V684H0Z','#0a172e')+
      trees(625,'#0a172e',.68)+trees(697,'#060f21',1.1));
  }
  function submarine(){
    return wrap(grad('o',['#7cdbce','#1f98ad','#154773','#040d2b']),
      rect(0,0,1080,660,'url(#o)')+
      many(17,i=>path('M'+(i*71)+' 0l-225 535 287 -535Z','#cfffff','opacity=".09"'))+specks(120,630,'#9ff7ee')+
      peaks(694,'#0e4764',294,142)+whale(561,233,1.48,'#124063','#79c4c1')+
      many(32,()=>group('translate('+(rnd(725)+200)+' '+(320+rnd(165))+') scale('+(.4+rnd(.62))+')',path('M-20 0Q-12 -9 8 -3L17 -9V9L8 3Q-12 9 -20 0','#072b48')))+
      group('translate(412 451) rotate(-8)',
        path('M104 3L490 -79V124Z','#f7e2a1','opacity=".26"')+
        rect(-27,-71,13,45,'#112740')+rect(-30,-72,43,12,'#fac358',6)+rect(-55,-48,82,25,'#fc7439',10)+
        path('M-76 -5L-138 -36V36L-76 5','#ffa346')+rect(-100,-39,198,80,'#ed7436',40)+rect(-92,-38,185,61,'#ffc353',32)+
        many(3,i=>dot(-46+i*43,-4,19,'#17354c')+dot(-46+i*43,-4,13,'#63bcc3')+dot(-49+i*43,-8,4,'#c2ffff'))+halo(94,0,9))+
      peaks(711,'#071e34',117,144)+many(60,i=>group('translate('+(i<30?rnd(315):rnd(307)+773)+' 668) scale('+(rnd(.7)+.38)+')',line('M0 0Q30 -44 2 -96T-5 -192',i%3?'#032037':'#ff886b',9,'stroke-linecap="round"')+dot(-5,-192,7,'#fbac86'))));
  }
  function train() {
    return wrap(grad('a',['#3d72a0','#92c7c6','#ffdf9b','#e08563']),rect(0,0,1080,660,'url(#a)')+
      halo(749,204,109,'#ffe1a7')+
      many(90,()=>rect(rnd(1080),130+rnd(163),48+rnd(211),1+rnd(7),'#ffebce',4))+
      path('M-50 371L158 132L271 226L462 64L717 326L930 157L1117 308V545H-50Z','#507092')+
      path('M132 163L158 132L185 160L155 155L116 195 M349 160L462 64L598 204L507 162L481 116L458 147L419 123 M876 202L930 157L980 198L914 175Z','#ffe9dc')+
      peaks(489,'#30516a',147,105)+peaks(578,'#1e4454',117,147)+trees(548,'#1e4454',.8)+
      many(7,i=>group('translate('+(i*188-128)+' 438)',path('M-10 250V0H195V250H175V106A78 78 0 0 0 19 106V250Z','#132b42')))+
      rect(0,429,1080,14,'#15334b')+rect(0,429,1080,3,'#f3a568')+
      many(4,i=>group('translate('+(112+i*200)+' 365)',rect(-3,26,210,31,'#2a263a')+
        rect(0,0,195,54,'#be3b32',i===3?23:5)+rect(2,2,190,6,'#ffcf78',3)+
        many(7,j=>rect(j*24+10,13,17,21,j%5?'#ffd381':'#1d4256',3))+
        rect(0,44,187,4,'#ffb562')+dot(22,54,10,'#1a2638')+dot(167,54,10,'#1a2638')))+
      rect(845,337,22,44,'#282c3a')+halo(909,394,7)+
      many(19,i=>dot(859-i*13,332-Math.sin(i*.117)*53,7+i*1.5,'#f8efdd',1-i/20))+
      peaks(729,'#101e31',109,169)+trees(723,'#0c1b2b',1.32));
  }
  function arch(){
    return wrap(grad('sunset',['#4f4668','#cb736e','#ffbc70','#ffe496']),
      rect(0,0,1080,660,'url(#sunset)')+specks(119,191)+
      halo(540,261,101,'#fff2b4')+
      peaks(481,'#ca6550',69,129)+
      path('M0 402Q219 321 449 466Q659 548 1090 362V663H0Z','#a64944')+
      path('M0 623Q432 331 899 452L1100 540V675H0Z','#f3a259')+
      path('M546 464Q627 520 419 674H1031Q740 540 610 464','#b34a41')+
      line('M340 481V262A200 200 0 0 1 740 262V481','#4b2946',102)+
      line('M340 481V262A200 200 0 0 1 740 262V481','#f4b957',5)+
      line('M382 485V262A158 158 0 0 1 698 262V485','#ffdf8b',6)+
      line('M309 481V262A231 231 0 0 1 771 262V481','#d96057',3,'stroke-dasharray="3 13"')+
      many(9,i=>group('rotate('+(i*20-80)+' 540 262)',rect(534,38,12,46,'#fdb763',2)+halo(540,58,5)))+
      many(11,i=>rect(322,255+20*i,36,1,'#ba7165')+rect(722,255+20*i,36,1,'#ba7165'))+
      path('M0 550Q282 390 693 577T1150 340V690H0Z','#6c3445')+
      path('M0 602Q197 588 373 638Q541 695 1100 485V670H0Z','#341f38')+
      group('translate(541 527)',rect(-14,-51,29,49,'#272337',11)+rect(-13,-11,9,23,'#272337')+rect(3,-11,9,23,'#272337')+
        dot(2,-55,19,'#272337')+dot(6,-59,11,'#fac078')+line('M31 8L21 -84','#382436',4)+path('M21 -82Q74 -101 101 -65Q62 -83 25 -60','#ffca66')));
  }
  function midnight(){
    return wrap(grad('night',['#100f3b','#4e4288','#b199d6','#fa8ca6'])+grad('planet',['#ffe599','#f57a95']),
      rect(0,0,1080,660,'url(#night)')+specks(403,548)+
      group('rotate(-28 346 239)',halo(346,239,152,'url(#planet)')+
        line('M346 82A312 107 0 0 0 648 267Q512 343 301 333Q-132 295 227 158','#ffe294',3)+
        line('M43 220Q167 403 701 243','#ff9a9a',8))+
      group('translate(670 242) rotate(-7)',
        path('M-150 0C-150 -207 150 -207 150 0C150 59 82 138 42 170H-42Q-150 80 -150 0','#e96464')+
        many(4,i=>{const w=118-i*32;return path('M-'+w+' 0C-'+w+' -202 '+w+' -202 '+w+' 0Q'+w+' 65 '+w/4+' 170H-'+w/4+'Q-'+w+' 65 -'+w+' 0',i%2?'#903558':'#ffd797')})+
        path('M-150 -10C-129 28 -103 28 -66 -3Q-29 41 5 -2Q39 41 76 -3C105 29 134 29 150 -10L145 30Q109 59 74 28Q34 63 0 30Q-32 63 -65 30Q-115 57 -145 27','#481e4b')+
        many(8,i=>dot(-126+i*36,18+Math.cos(i*3)*8,5,'#fee4a4'))+
        rect(-44,164,88,18,'#40224a',6)+line('M-33 178L-21 228H20L33 178','#312044',5)+
        halo(0,195,7,'#ffdf7d',7)+rect(-38,223,77,37,'#291839',6)+
        rect(-40,223,80,8,'#da824e',3)+line('M-165 13l6 45m323 -44 -9 45','#39174e',3))+
      many(29,i=>dot(83+rnd(344),212+rnd(144),rnd(2.7),'#fbe4ac'))+
      many(48,i=>dot(i*24,572+rnd(88),54+rnd(61),'#d684ac'))+
      many(59,i=>dot(i*22,597+rnd(79),48+rnd(59),'#8c699c'))+
      many(55,i=>dot(i*23,657+rnd(92),38+rnd(65),'#4c447d')));
  }
  function forest(){
    return wrap(grad('mist',['#094c4f','#3d9174','#ffdf93','#0a5251']),
      rect(0,0,1080,660,'url(#mist)')+halo(496,273,141,'#ffe395')+
      many(22,()=>rect(rnd(1080),0,rnd(12),540,'#125b51'))+
      many(52,()=>dot(rnd(1080),rnd(66),40+rnd(128),'#063c42'))+
      peaks(611,'#073841',135)+trees(520,'#073841',.94)+
      many(9,i=>group('translate('+(i<5?rnd(212):821+rnd(211))+' 0)',path('M0 -20Q84 339 0 620H114Q77 375 52 -20Z','#042834')+dot(12,144,86,'#042834')))+
      group('translate(552 379)',
        path('M-46 255Q-1 124 -41 32H63Q22 125 80 255','#102d36')+
        path('M-137 42V-113L12 -213L158 -113V42Z','#452b34')+
        path('M-162 -82L6 -182L185 -98L12 -250Z','#b94532')+
        line('M-165 -79L6 -185L185 -96','#e57540',7)+
        many(12,i=>rect(-117+i*21,-82,14,61,i%4?'#ffd373':'#f17b43'))+
        rect(-163,13,352,31,'#102731')+line('M-162 0h346M-162 20v-51M184 20v-51','#102731',5)+
        halo(26,-47,3,'#fff0ab',31)+
        line('M-136 24L-176 221M-103 24L-142 221','#ddb061',4)+many(12,i=>line('M'+(-137-i*3.35)+' '+(39+i*16)+'h33','#ddb061',4)))+
      many(83,()=>halo(rnd(1080),92+rnd(559),1+rnd(3),'#edfb98',5))+
      peaks(694,'#061e2a',82,98));
  }
  const cache = new Map();
  window.ExhibitArt = {
    get(key) {
      if (!cache.has(key)) {
        seed=317;
        const fn=({observatory,train,submarine,arch,midnight,forest})[key];
        const svg=(fn||observatory)().replace(/\d+\.\d+/g,c=>String(Math.round(Number(c)*100)/100));
        cache.set(key,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
      }
      return cache.get(key);
    },
    examples:[
      ['星际热气球','midnight','2026-11-29','星空','独创','带上一个空瓶，把最亮的星光装回家。','先用最暖的红色画一只热气球，再给它系上结实的绳索。天黑前出发，去看月亮升起。'],
      ['穿过山谷的列车','train','2026-10-18','远行','双人共创','车到最高的山顶，会不会把云撞出一个洞？','两个人轮流画车窗。一个设计去山顶的车票，另一个负责画窗外不停变换的风景。'],
      ['珊瑚海来信','submarine','2026-09-03','深海','全家共创','潜水艇的小灯，是给大鲸鱼看的信号。','从一条小鱼开始，画下不同深度的海水，再把潜水艇放进海底的光束里。'],
      ['夜晚的天文台','observatory','2026-08-14','星空','双人共创','我想给每一颗星星都写一个名字。','先为望远镜找一处看得最远的山坡，再给值夜的人设计一间小屋。'],
      ['穿过夕阳的门','arch','2025-12-05','远行','独创','把太阳穿在圆圈里，门就打开了。','画一扇比人高很多的门，试试只用四种颜色能把影子拉多长。'],
      ['林间灯塔','forest','2025-08-27','森林','全家共创','天黑以后，小虫子会一起照亮回家的路。','树屋的窗是暖黄色的。沿着梯子向上找，会发现树叶之间还有许多小小的灯。']
    ].map(([title,art,date,theme,author,quote,story],index)=>({id:'demo-work-'+index,title,art,date,theme,author,quote,story,images:0}))
  };
})();
