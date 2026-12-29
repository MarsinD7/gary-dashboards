/* Original illustrated mini-books. Public examples contain no personal data. */
const stories = [
  {
    id: 'wind', title: '小狐狸追风记', subtitle: 'A Letter to the Wind', lang: 'en', art: 0,
    lines: [
      ['Fox has a red balloon.', '小狐狸有一个红气球。', 'balloon', '气球是什么颜色？用手指在空中画一个大气球。'],
      ['Up, up, over the trees!', '升高，再升高，飞过树梢！', 'trees', '从低处到高处，气球经过了什么？'],
      ['Where does the wind go?', '风要到哪里去呢？', 'wind', '看一看小旗子，猜猜风往哪边吹。'],
      ['The wind takes Fox home.', '风带小狐狸回家了。', 'home', '如果风能送你到任何地方，你想去哪儿？']
    ]
  },
  {
    id: 'reef', title: '鲸鱼的晚安灯', subtitle: 'Good Night, Whale', lang: 'en', art: 1,
    lines: [
      ['A little whale cannot sleep.', '小鲸鱼睡不着。', 'whale', '你觉得小鲸鱼还在等谁呢？'],
      ['One little fish swims by.', '一条小鱼游过来。', 'fish', '小鱼游到了鲸鱼的哪一边？'],
      ['The moon turns on a light.', '月亮打开了一盏灯。', 'moon', '水面上的月光像什么？'],
      ['Good night, little whale!', '晚安，小鲸鱼！', 'night', '一起轻轻地跟小鲸鱼说晚安吧。']
    ]
  },
  {
    id: 'rail', title: '开往春天的车', subtitle: '识字故事 · 车', word: '车', lang: 'zh', art: 2,
    lines: [
      ['呜——小火车，醒来啦。', '车', '火车', '模仿一下火车发动的声音。'],
      ['咔嗒咔嗒，车轮转起来。', '车', '车轮', '小火车有几个轮子？用胳膊画圆，转起来。'],
      ['车窗外，花儿排成队。', '车', '车窗', '如果你坐在车上，想从窗户里看到什么？'],
      ['到站啦！春风钻进车厢。', '车', '车厢', '说说今天遇见的三个带「车」的词。']
    ]
  },
  {
    id: 'trail', title: '山的那一边', subtitle: '识字故事 · 山', word: '山', lang: 'zh', art: 3,
    lines: [
      ['小小的山，戴着大大的帽子。', '山', '小山', '找找被白云遮住的山。'],
      ['太阳爬上山顶。', '山', '山顶', '用手指沿着山坡，慢慢爬到山顶。'],
      ['山脚下，住着一只小熊。', '山', '山脚', '山脚在哪儿？摸摸自己的脚。'],
      ['小熊想去看，山那边的山。', '山', '大山', '伸出三根手指，摆出「山」的样子。']
    ]
  },
  {
    id: 'garden', title: '一粒种子的信', subtitle: 'A Tiny Seed', lang: 'en', art: 4,
    lines: [
      ['I am a tiny seed.', '我是一粒小小的种子。', 'seed', '把手握成拳，变成一颗小种子。'],
      ['I drink the rain.', '我喝雨水。', 'rain', '用手指敲一敲桌面，学雨滴的声音。'],
      ['I grow two green leaves.', '我长出两片绿叶。', 'green', '找一找身边的绿色。'],
      ['Now I am a flower!', '现在，我变成了一朵花！', 'flower', '小种子需要什么才能长大呢？']
    ]
  },
  {
    id: 'orbit', title: '你好，小星星', subtitle: '识字故事 · 星', word: '星', lang: 'zh', art: 5,
    lines: [
      ['一颗小星星，独自在旅行。', '星', '星星', '白天，星星都躲到哪里去了？'],
      ['它经过了一颗大行星。', '星', '行星', '行星的腰上，系着什么样的丝带？'],
      ['它遇见一颗流星。', '星', '流星', '闭上眼，你想许一个什么愿望？'],
      ['满天的星光，给它带路。', '星', '星光', '数一数，能找到几颗四角星？']
    ]
  }
].map(s => ({...s, pages:s.lines.length, sample:true}));

const pigments = [
  ['#F7D270','#f8a548','#4c2f23','#ffe9a7','#f5864c'],
  ['#B6E9EC','#2da6c8','#113F66','#bef9f7','#55bccc'],
  ['#F9AEA1','#ec6257','#5A2327','#fbd3b4','#f77e64'],
  ['#A4DFC1','#43a884','#163D38','#cef4cc','#57bd93'],
  ['#F7C2D7','#c96b99','#56243d','#fbdde4','#e68ea3'],
  ['#253D76','#1e244b','#FFF4C8','#264484','#1e294f']
];

function scene(which, page = 0, hero = false) {
  const [tint, base, ink, light, dark] = pigments[which];
  const p = Math.max(0, (page-1) % 4);
  const repeat = (n, fn) => Array.from({length:n}, (_,i)=>fn(i)).join('');
  const circle = (x,y,r,f='#fff7da') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const cloud = (x,y,s) => `<path transform="translate(${x} ${y}) scale(${s})" fill="#fffdeb" d="M0 0q0-19 23-18c2-28 41-37 55-8 18-12 36 1 35 16 13-3 25 3 24 10Z"/>`;
  const bird = (x,y,s=1) => `<path d="M${x} ${y}q${s*9} ${-8*s} ${s*18} ${3*s}q${9*s} ${-11*s} ${s*19} ${-6*s}" stroke="${ink}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`;
  const star = (x,y,s,f='#fff4ac') => `<path transform="translate(${x} ${y}) scale(${s})" fill="${f}" d="M0-19Q1-2 13 0Q1 2 0 19Q-2 2-13 0Q-2-2 0-19Z"/>`;
  const tree = (x,y,s,a,b='#0b665d') => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-29-33Q-18-99 0-105Q18-100 29-32Q29-10 0-14Q-31-11-29-33Z" fill="${a}"/><path d="M0 0v-75M0-36l13-12M0-49l-11-13" fill="none" stroke="${b}" stroke-width="4" stroke-linecap="round"/></g>`;
  const cabin = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#ffefc8" d="M0 0V-40L32-69L67-40V0Z"/><path fill="#bd5234" d="M-8-37L32-77L75-37Z"/><path fill="#725039" d="M26 0v-21q8-10 15 0V0Z"/>${circle(15,-25,5,'#f0a82f')}${circle(55,-25,5,'#f0a82f')}</g>`;
  const flower = (x,y,s,f) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0Q0-26-4-36" fill="none" stroke="#124c44" stroke-width="3"/>${repeat(6,i=>`<ellipse transform="translate(-4 -36) rotate(${60*i})" cy="-8" rx="6.5" ry="8" fill="${f}"/>`)}${circle(-4,-36,6,'#ffb328')}</g>`;
  const rock = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#33495e" d="M-30-7Q-16-34 10-30L31-6Z"/><path fill="#4f7384" d="M-30-7L-14-25L10-30L-5-6Z"/></g>`;
  const eyes = (x,y,s=1) => `<g transform="translate(${x} ${y}) scale(${s})">${circle(-19,0,4.7,'#302a32')}${circle(19,0,4.7,'#302a32')}${circle(-30,7,6,'#ff9584')}${circle(30,7,6,'#ff9584')}<path d="M-6 5Q0 14 6 5" fill="none" stroke="#382736" stroke-width="3" stroke-linecap="round"/></g>`;
  const garden = `<path fill="#9ac881" d="M-390 448Q48 206 259 337Q466 456 830 315V580H-200Z"/><path fill="#66a882" d="M-380 487Q91 401 323 343T830 303V580H-200Z"/>`;
  const foreground = `<path fill="#2c8369" d="M-380 495Q104 363 381 423T830 388V580H-200Z"/><path fill="#115b53" d="M-390 521Q20 423 247 476Q423 487 605 406T830 474V580H-200Z"/>${[49,75,104,181,438,473,545,566].map((x,i)=>flower(x,489-(i*27)%45,.65+(i%4)*.15,['#ff9550','#fffde3','#ffce5d'][i%3])).join('')}`;
  const tinyStars = repeat(38,i=>{let x=35+(i*149)%536,y=25+(i*101)%400;return (i%4===0)?star(x,y,.5+(i%9)/13):circle(x,y,i%3+1);});
  const blueSky = `${circle(p===1?153:490,101,50,'#fff3b3')}${cloud(85+p*12,105,.7)}${cloud(355-p*9,165,1)}${bird(174,165,.72)}${bird(204,185,.45)}`;
  const fox = `<g transform="translate(0 24)"><path d="M-35 15Q-52-18-46-56Q-26-58-12-35Q0-40 15-35Q31-57 46-53Q50-21 42 3C35 34-21 37-35 15Z" fill="#e66825"/><path d="M-42-44L-26-31L-41-22ZM40-43L39-20L26-31Z" fill="#663025"/><path fill="#fff5cf" d="M-44 0Q-21-20 0 0Q17-20 45-3Q46 34 0 30Q-45 32-44 0Z"/>${eyes(0,-5)}<path d="M-7-2Q0-5 7-2Q0 8-7-2Z" fill="#2e2527"/></g>`;
  function balloon(x,y,s) {
    return `<g transform="translate(${x} ${y}) scale(${s}) rotate(${p===1?7:-6})">
    <path d="M-56 197L-43 257M51 197L43 257" stroke="#754534" stroke-width="5" stroke-linecap="round"/>
    <path d="M-46 196C-78 151-142 118-119 35C-97-45 63-66 111 20C157 103 73 157 48 196Z" fill="#d55333"/>
    <path d="M-31 196Q-135 7-22-25C-34 21-37 118-8 196ZM16 196Q89 11 26-26C104-7 122 71 42 196Z" fill="#fff2c5"/>
    <path d="M-46 196C-100 111-188 37-34-20Q-157 27-46 196ZM-8 196Q-54-59 26-26C54-8 76 38 16 196Z" fill="#ed7042"/>
    <path d="M111 22C138 69 121 137 48 196H-46L-69 168Q102 123 111 22Z" fill="#8f2a1c" opacity=".15"/>
    <path d="M-90 141Q-69 165-50 143Q-22 165 0 143Q22 165 50 143Q72 164 90 141" fill="none" stroke="#603e29" stroke-width="3.5"/>
    ${[-50,0,50].map((k,i)=>`<path d="M${k-6} 145l6 22 8-22" fill="${i===1?'#ffbc21':'#3b9e96'}"/>`).join('')}
    <path d="M-49 186H51L48 198H-46Z" fill="#9f3c2b"/>
    <path d="M-58 256L-94 244L-117 253L-148 240L-136 226Q-100 244-61 230Z" fill="#206a8b"/>
    <g transform="translate(-7 227) scale(.79)">${fox}</g>
    <path d="M-59 259H58L51 316Q0 329-51 314Z" fill="#b86528"/>
    <path d="M-50 266L-44 309M-33 266L-26 314M-11 266L-9 316M11 266L10 316M35 266L30 315M51 266L46 312" stroke="#743d26" opacity=".34" stroke-width="5"/>
    <rect x="-65" y="252" width="130" height="17" rx="7" fill="#8c492c"/>
    <path d="M-62 259H63" stroke="#ffd28b" stroke-width="6" stroke-dasharray="6 4"/>
    ${circle(25,254,8,'#ffefe0')}${circle(-24,254,8,'#ffefe0')}</g>`;
  }
  const layers = [
    () => `${blueSky}${cloud(44,190,1.2)}${garden}
      <path d="M-380 415Q10 254 171 335T790 253V550H-133Z" fill="#7fbda3"/><path d="M-380 458Q88 396 327 354T706 369V550H-80Z" fill="#87b95c"/>
      <path d="M160 560Q104 481 319 429Q388 416 240 377Q470 408 348 455Q271 474 310 560Z" fill="#ffe8a0"/>
      ${tree(82,365,1.48,'#24765d')}${tree(125,371,.84,'#6b9c3a')}${tree(554,374,1.7,'#387b43')}${tree(513,375,1.2,'#579444')}
      ${cabin(153,361,.86)}${cabin(438,383,1.08)}${tree(178,421,.77,'#316b5d')}${tree(481,400,.83,'#63a436')}
      ${balloon([278,235,350,323][p],[55,38,50,112][p],[1.03,.86,.9,.82][p])}
      ${foreground}${bird(105,230,.67)}${bird(61,251,.52)}`,
    () => `${circle(408,83,66,p===2?'#fff1a7':'#e2fdff')}${tinyStars}
      <path fill="#125d83" d="M-40 203Q56 155 144 192T334 190T532 195T720 200V580H-40Z"/>
      <path d="M-80 256Q-15 223 65 256T211 256T350 256T500 256T684 256V560H-80Z" fill="#3ba5ac"/>
      <g transform="translate(${[82,122,76,111][p]} 160) rotate(${p===1?-5:2} 200 135)">
        <path d="M98 205Q-11 189 7 94C22-4 148-19 237 73Q301 129 346 121Q295 34 322 24Q362 38 377 86Q408 34 453 47Q441 130 384 132Q322 250 98 205Z" fill="#163764"/>
        <path d="M29 168Q170 193 269 123C254 184 258 188 240 202Q87 231 29 168Z" fill="#ecf2d6"/>
        <path d="M178 138Q187 212 283 217Q256 137 210 129Z" fill="#365b8e"/>
        ${p===3?'<path d="M59 105q13 15 26 0" stroke="#f5efcf" stroke-width="5" fill="none"/>':circle(74,103,8,'#fff')+circle(74,105,5,'#202639')}${circle(79,131,11,'#fa9a88')}
        <path d="M41 134Q55 179 112 144" fill="none" stroke="#f2f3df" stroke-width="4" stroke-linecap="round"/>
        <path d="M132 18Q111-62 65-43Q122-98 147-11Q166-94 211-58Q170-65 156 18Z" fill="#f2faff"/>
      </g>${repeat(4,i=>`<g transform="translate(${94+i*117-p*9} ${390+(i*43)%75}) scale(${.67+i*.13})"><path d="M-29 0Q0-26 23 0L38-13V13L23 0Q-2 26-29 0Z" fill="${i%2?'#f98a72':'#ffd660'}"/>${circle(-13,-1,2.8,'#1b414d')}</g>`)}
      ${repeat(14,i=>`<circle fill="none" stroke="#fff" stroke-width="1.5" cx="${(i*367+35)%550}" cy="${(i*61+249)%170+248}" r="${3+i%6}"/>`)}`,
    () => `${blueSky}${garden}
      ${tree(501,366,1.48,'#548c4f')}${tree(559,375,.88,'#0e6c54')}${cabin(64,333,1.05)}
      <path d="M-70 410L701 395" stroke="#704819" stroke-width="18" stroke-linecap="round" stroke-dasharray="14 19"/>
      <path d="M-70 400L701 385" stroke="#4e3638" stroke-width="8"/>
      <g transform="translate(${[78,92,130,165][p]} 124) rotate(-1)">
        <path fill="#d34230" d="M-219 124H4V246H-219Z"/><path d="M-200 153h175v48h-175Z" fill="#ffdeb9"/>
        <rect x="16" y="75" width="160" height="165" rx="12" fill="#c63f2b"/><rect x="43" y="91" width="105" height="79" rx="23" fill="#ffeece"/>
        <g transform="translate(95 126) scale(.68)">${fox}</g>
        <path d="M-6 75V49Q95-2 196 49V75Z" fill="#115168"/>
        <rect x="172" y="128" width="174" height="108" rx="18" fill="#df5426"/>
        <path d="M232 129V87H212V64H294V87H276V129Z" fill="#165664"/>
        <path d="M310 120H336V247H310Z" fill="#ffc955"/>
        <path d="M1 235H364V253H1Z" fill="#2d3441"/>
        ${circle(352,163,14,'#fff2ae')}
        ${[-61,96,217,295].map((x,i)=>`${circle(x,246,i===1?46:34,'#173d50')}${circle(x,246,i===1?28:21,'#ffca63')}${circle(x,246,10,'#bf441c')}`).join('')}
        <path d="M99 245H293" stroke="#944633" stroke-width="8"/>
        ${repeat(5,i=>circle(249-31*i,40-12*i,14+5*i))}
      </g>${foreground}`,
    () => `${blueSky}
      <path d="M20 320L159 112L287 334Z" fill="#359485"/><path d="M123 165L159 112L186 162L168 147L154 166L138 154Z" fill="#fffce6"/>
      <path d="M165 355L353 33L566 353Z" fill="#246e67"/><path d="M353 33L376 353H566Z" fill="#115564"/>
      <path d="M289 143L353 33L423 139L386 118L369 150L348 136L324 163L311 133Z" fill="#fffcda"/>
      ${garden}${tree(496,378,1.2,'#155854')}${tree(84,355,1.7,'#20645d')}
      <g transform="translate(${[270,349,294,331][p]} 360)">${circle(0,39,115,'#824126')}
        ${circle(-92,-96,42,'#6f341b')}${circle(92,-96,42,'#6f341b')}${circle(0,-46,116,'#a95227')}${circle(0,-17,66,'#f7c483')}${eyes(0,-40,2)}${circle(0,-42,16,'#342a21')}
        <path d="M-96 26Q0 84 96 26" fill="none" stroke="#ffcc33" stroke-width="27" stroke-linecap="round"/>
       </g>${foreground}`,
    () => `${blueSky}${garden}
      ${[0,1,2,3,4].map((i)=>flower(92+i*106,401-(i*8)%32,i===2?4.75:1.55+i*.23,['#fff5d8','#ffa831','#fdf6d5','#f89394','#ffd153'][i])).join('')}
      ${p===0&&page?rock(311,410,2):''}
      ${eyes(285,191,1.3)}
      ${repeat(7,i=>`<path d="M${128+i*58} ${85+(i*32)%70}l-11 32" stroke="${p===1?'#78bde0':'#ffecb2'}" stroke-width="8" stroke-linecap="round"/>`)}
      ${foreground}
      <g transform="translate(${[116,494,167,440][p]} ${[122,92,168,140][p]}) rotate(-26)">
        ${circle(-17,-26,22,'#fff9ee')}${circle(17,-26,22,'#fff9ee')}<ellipse rx="55" ry="38" fill="#ffb228"/><path d="M-25-34v68M-3-38v76" stroke="#432b31" stroke-width="13"/>${circle(24,-2,5,'#382c33')}
      </g>`,
    () => `${tinyStars}
      <g transform="translate(298 268) rotate(-23)"><ellipse rx="274" ry="65" fill="none" stroke="#ffb77f" stroke-width="22"/>
      ${circle(0,0,155,'#ffd470')}<path d="M-155 0Q20 80 154-7A155 155 0 0 1-155 0" fill="#f69245"/>
      <path d="M-274 0A274 65 0 0 0 274 0" fill="none" stroke="#fde4bf" stroke-width="22"/>
      ${eyes(28,-48,2.2)}</g>
      <g transform="translate(${[113,435,254,342][p]} ${[121,104,79,108][p]}) rotate(14)"><path d="M0-62L20-23L61-17L30 12L39 56L0 35L-39 56L-30 12L-61-17L-20-23Z" fill="#fff5b6"/>${eyes(0,0)}</g>${star(411,418,1.8)}${star(92,308,1.4)}`
  ];
  return `<svg focusable="false" aria-hidden="true" class="scene" viewBox="${hero?"-340 0 940 500":"0 0 600 500"}" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg">${layers[which]()}</svg>`;
}
