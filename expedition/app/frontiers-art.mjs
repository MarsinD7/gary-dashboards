// Small, articulated foreground pieces. The vocabulary cards always keep the
// island's own illustrations. No controls, audio or answers live in this file.
const path=(d,fill,stroke='none',width=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const line=(d,color,width=2)=>path(d,'none',color,width);
const oval=(x,y,rx,ry,fill,stroke='none',width=2)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const dot=(x,y,r,...paint)=>oval(x,y,r,r,...paint);
const round=(x,y,w,h,r,fill,stroke='none',width=2)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const spin=(n,body,x=50,y=50)=>Array.from({length:n},(_,i)=>'<g transform="rotate('+(360*i/n)+' '+x+' '+y+')">'+body(i)+'</g>').join('');
const part=(name,body)=>'<g class="fr-'+name+'">'+body+'</g>';
const svg=body=>'<svg aria-hidden="true" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>';
const glint=(x,y,r=7)=>path('M'+x+' '+(y-r)+'q0 '+r+' '+r+' '+r+'q-'+r+' 0 -'+r+' '+r+'q0 -'+r+' -'+r+' -'+r+'q'+r+' 0 '+r+' -'+r,'#fffedf');
const print=path('M24 73Q14 60 38 46Q51 38 64 47Q87 63 75 76Q62 91 47 84Q30 85 24 73','#ffe28c','#955038',4)+
 [24,50,76].map(x=>oval(x,x===50?23:33,10,14,'#fff4be','#955038',4)).join('');
const cloud=path('M22 76C-4 75 2 45 22 44C25 18 62 13 68 39Q88 30 88 51C104 63 90 78 77 77Z','#fff','#7bc4df',3)+line('M18 66Q36 74 61 67','#bef0fb',6);
const snow=spin(6,()=>line('M50 50V8M37 13 50 27 63 13','#bdf8ff',6))+dot(50,50,11,'#fff','#8bd2ff',4);
const tracks=path('M31 10H69L91 90H75L59 10H41L25 90H9Z','#efb957')+line('M28 36H72M22 60H78M15 87H85','#fff3c5',10);
const blossom=spin(6,()=>oval(50,27,12,22,'#ffbee2','#a44881',2))+dot(50,50,16,'#ffda6c','#ff914a',3)+glint(45,46,6);

// Neutral seals on the word and sound receivers. Do not copy the answer icon.
export const frontierSeals={
 dino:svg(print),
 city:svg(path('M53 6 86 25 86 75 50 94 14 75 14 25Z','#057888','#9efbff',6)+path('M57 16 29 54H47L42 85 73 43H54Z','#ffdc64','#fffcc4',3)),
 train:svg(tracks),
 sky:svg(['#ff7373','#ffce61','#9beb74','#4fcff7'].map((col,i)=>line('M'+(6+i*9)+' 73a'+(44-i*9)+' '+(44-i*9)+' 0 0 1 '+(88-i*18)+' 0',col,10)).join('')),
 ice:svg(snow),valley:svg(blossom)
};

// Illustrations fit inside the existing triangle or square edge hit paths.
export const frontierWindows={
 dino:path('M20 78 41 51 57 77 68 60 80 79Z','#56c49a')+dot(51,40,7,'#fdd579')+line('M60 79Q28 66 55 62','#ffe590',3),
 city:part('clock-petals',spin(6,()=>oval(50,34,9,15,'#ffad4b','#ffda82',1)))+dot(50,50,11,'#ffd976','#ffeeb0',2),
 train:line('M20 25H79M20 32H79','#8798c3',2)+path('M23 81 46 63 55 72 78 50V81Z','#6a61be')+glint(48,50)+glint(66,38,4)+glint(25,68,4),
 sky:path('M27 73 50 32 73 73Z','#ff9b39')+path('M27 73 50 32V73Z','#f55161')+line('M26 75H74','#fff5ae',3),
 ice:path('M23 79Q24 55 50 53Q76 54 77 79Z','#85ddff')+path('M38 79V71Q50 51 62 71V79Z','#1e5fa7')+glint(50,38),
 valley:path('M19 79 50 29 81 79Z','#75dc88')+path('M19 79 50 29 42 79Z','#39aa79')+path('M36 51 50 29 64 51 52 48 45 55Z','#fff1ec')
};

const palette={
 honey:['#fff9be','#ffcd51','#eb7e1b'],jade:['#ceffc2','#65ddae','#168789'],
 mint:['#edff9f','#90dc61','#399156'],sky:['#dfffff','#5feaff','#1b87e4'],
 night:['#445583','#163065','#131d42'],lilac:['#ffc6f6','#b086f8','#6247c2'],
 white:['#fff','#fff7df','#dfb98e'],red:['#ffab85','#fa554b','#ae283c'],
 pearl:['#fff','#e1faff','#76bce4'],orange:['#ffe38f','#ff962f','#d34c1e']
};
const eyes=(x,y,r=4)=>part('blink',dot(x,y,r+1,'#fff')+dot(x+.4,y+.3,r,'#17243e')+dot(x+r*.33,y-r*.4,r*.37,'#fff'));
const cheeks=(x,y)=>oval(x,y,4.7,2.6,'#ff8b7cbd');
const toes=(x,y)=>line('M'+x+' '+y+'v-2m4 2v-2','#ffefb4',2);
const wing=path('M22 46Q8 45 4 71Q8 79 24 65L33 53Z','@night','#172646');
const flippers=part('wing',wing)+'<g transform="translate(100 0)scale(-1 1)">'+part('wing',wing)+'</g>';
const wheel=x=>'<g transform="translate('+x+' 73)">'+part('wheel',
 dot(0,0,12,'@night','#0e1941')+dot(0,0,8,'@red','#ffdf9a',1.2)+
 line('M0 -7V7M-7 0H7','#ffdc89',1.4)+dot(0,0,3,'@honey'))+'</g>';
const scarf=part('scarf',path('M29 47Q51 54 78 46L81 56 31 60Z','@red','#9f2a41')+
 path('M39 57Q30 73 22 71L29 81Q45 80 51 58Z','@red','#a72f40')+line('M29 73 35 79M28 82 24 86M33 82 30 87M39 79 37 84','#ffd366',2)+dot(43,54,7,'@red'));
const penguin=oval(35,87,14,6,'@orange','#904022')+oval(67,87,14,6,'@orange','#904022')+
 flippers+path('M19 43Q18 9 49 9Q82 9 81 44C96 91 63 89 50 89Q4 89 19 43Z','@night','#172646')+
 path('M30 49C18 32 39 15 51 32C70 10 86 37 71 49Q91 84 52 86Q14 84 30 49Z','@pearl')+
 line('M28 24Q34 15 44 15','#8b9cc5',3)+eyes(38,38)+eyes(65,38)+cheeks(30,46)+cheeks(73,46)+
 path('M45 43Q52 38 59 43L52 49Z','@orange','#dd7e24',1.3);
const star=path('M49 7Q52 5 55 11L66 32 89 36Q96 37 91 44L74 61 77 84Q78 92 70 88L50 77 28 88Q22 90 23 83L26 61 8 43Q4 36 12 36L35 32Z','@honey','#fff2b8',3)+
 line('M20 42 40 38 48 22','#fff7cd',3)+eyes(38,50,3.5)+eyes(62,50,3.5)+cheeks(32,58)+cheeks(68,58)+line('M45 57Q50 63 55 57','#924d32',2);
const clock=part('clock-petals',spin(12,i=>oval(50,19,8,16,i%2?'@honey':'@red','#a54326',1.3)))+
 dot(50,50,30,'@honey','#944324',1.8)+dot(50,50,24,'@white','#9b4827',1.5)+spin(12,()=>dot(50,30,1.45,'#8f423d'))+
 line('M50 50 39 43','#5b3150',4)+part('clock-hand',line('M50 50V34','#4d3256',3))+dot(50,50,4,'@red','#802a3b',1);
const pinwheel=line('M48 93 51 42','#8d4f2a',7)+line('M47 91 50 42','#f7cf69',3)+part('mill',
 spin(4,i=>path('M51 44Q70 27 47 5L15 23Q40 16 51 44Z',['@red','@honey','@jade','@lilac'][i],'#fff4c3',1.5)+
 path('M51 44Q40 16 15 23Q24 42 51 44Z','#10255147'),51,44)+dot(51,44,7,'@honey','#a34132',1.4));
const crystal=path('M18 28 51 5 81 30 79 72 47 94 17 71Z','@lilac','#fff1fd',2.8)+
 path('M18 28 41 42 51 5 81 30 59 43 47 94 41 42Z','#fff5')+path('M81 30 59 43 47 94 79 72Z','#290f7b56')+
 line('M21 31 41 42 59 43 79 30M41 42 47 89 59 43','#fff8',2)+glint(35,30,11)+glint(69,62);
const actors={
 dino:part('tail',path('M40 61Q14 71 5 50Q5 86 42 80Z','@jade','#116267'))+
  path('M31 69V84Q39 93 44 84L47 69M53 68V84Q61 92 66 84L67 69Z','#258684','#135a64')+
  path('M28 59Q22 48 32 48L39 54Q37 40 47 45L52 51 54 25 68 29 63 60Z','@honey','#955a31',1.6)+
  path('M23 72Q21 48 46 51Q54 53 55 37Q48 13 68 11Q85 8 88 25C103 28 94 48 77 44C70 61 80 83 52 84Q26 85 23 72Z','@jade','#12666c')+
  path('M77 43Q60 40 73 30Q83 22 92 30Q101 45 77 44Q71 81 57 82L43 81Q65 75 66 49Z','@white')+
  line('M75 38Q84 43 91 38','#91453a',1.7)+dot(87,31,1.5,'#59423f')+eyes(68,24,5)+cheeks(61,33)+
  line('M58 20Q63 13 72 14','#c1ffe9',2.3)+dot(36,59,4,'#208f8b')+dot(45,62,2.4,'#208f8b')+dot(51,57,3,'#208f8b')+
  part('stride',path('M26 70 25 86Q32 93 40 87V74M53 72 54 87Q64 93 70 86L67 70','@jade','#1f7372')+toes(31,87)+toes(61,87)),
 frog:oval(49,82,38,6,'#155b7860')+oval(26,69,17,13,'@mint','#12655b')+oval(74,69,17,13,'@mint','#12655b')+
  oval(50,64,27,21,'@mint','#28654c')+oval(50,67,20,17,'@white')+
  path('M14 48Q11 44 18 34Q14 15 33 14Q47 14 47 26L53 26Q56 12 69 14Q85 15 82 35Q95 50 78 57Q46 68 24 58Q16 56 14 48Z','@mint','#235a4e')+
  eyes(33,29,8)+eyes(69,29,8)+line('M30 45Q51 60 73 44','#386044',2.4)+cheeks(24,44)+cheeks(78,44)+
  path('M30 62 29 78 21 81 27 85 32 83 36 86 41 82 36 77 38 62M71 62 72 78 80 81 74 85 69 83 65 86 60 82 65 77 63 62','@mint','#235a4e'),
 robot:line('M49 23V12M22 63 11 76M78 65 89 47','#1f4067',6)+dot(49,9,5,'@red','#82394d')+
  dot(11,76,8,'@honey','#954229')+part('wave',dot(89,44,8,'@honey','#954229')+line('M83 37 81 33M89 36V31M95 37 97 33','#ffe3aa',4))+
  round(24,79,22,12,6,'@night')+round(54,79,22,12,6,'@night')+round(22,49,56,34,11,'@pearl','#144768')+
  round(14,23,72,24,9,'@honey','#87432c')+round(19,16,62,41,17,'@pearl','#144768')+round(25,22,50,28,13,'@night')+
  part('blink',line('M40 33V37M62 33V37','#70ffec',5))+line('M46 41Q51 45 56 41','#a4fffd')+
  round(32,64,35,11,5,'#273657')+line('M38 69H49','#5fffe9',4)+dot(61,69,3,'@red'),
 truck:round(6,32,48,36,6,'@honey','#964f24')+round(9,35,42,25,4,'@orange')+line('M16 39V55M26 39V55M36 39V55M46 39V55','#ffd484',4)+
  path('M55 67V28Q56 20 73 23L89 46Q96 47 95 67Z','@red','#8b3642')+path('M61 31H72L82 46H61Z','@sky','#3f4c75')+
  round(6,62,90,12,4,'@night')+round(84,54,11,7,3,'@white')+wheel(26)+wheel(72),
 clock,switch:round(19,13,62,74,16,'@pearl','#26456d',3)+round(26,20,48,58,12,'@night')+
  part('switch',path('M35 27H65L69 62Q50 77 31 62Z','@sky','#79e8ff',2)+line('M49 33V45','#fff',4)+dot(49,56,4,'none','#fff',3))+
  [28,72].map(x=>[21,78].map(y=>dot(x,y,3,'@night')+line('M'+(x-1)+' '+(y+1)+'l2 -2','#e5feff',1)).join('')).join(''),
 train:part('steam',dot(70,18,5,'#e0ffffcd')+dot(60,13,6,'#fcffffdc')+dot(48,12,4,'#e5f9ffad'))+
  round(63,26,13,23,4,'@red','#6d3030')+round(59,23,21,8,3,'@honey','#934021')+
  round(9,26,38,40,5,'@red','#6f3041')+round(6,21,45,9,4,'@honey','#7f3530')+round(16,33,23,22,5,'@night','#ffba3e')+
  path('M18 52V41Q17 34 26 36L35 36Z','#6adde8')+round(40,39,44,25,9,'@night','#152942')+line('M49 41V62M72 41V62','#ffe396',3)+
  dot(81,51,12,'@honey','#894030',2)+dot(83,51,7,'@white')+round(7,61,84,9,3,'@red','#7b2d3d')+
  path('M82 69 97 80H80Z','@honey','#794632')+wheel(23)+wheel(49)+wheel(74)+line('M20 77H69','#fff5b1',3)+glint(84,49,6),
 owl:flippers+oval(38,86,10,6,'@orange','#8e4527')+oval(64,86,10,6,'@orange','#8e4527')+
  path('M19 39Q20 32 13 13L38 21Q50 18 62 21L86 13Q82 30 81 40Q94 87 51 87Q6 88 19 39Z','@lilac','#493968')+
  oval(51,68,23,17,'@white')+line('M38 71 42 75 46 71M55 71 59 75 63 71','#cc936b',3)+
  dot(35,44,18,'@white','#69427e')+dot(66,44,18,'@white','#69427e')+eyes(36,44,11)+eyes(65,44,11)+
  path('M44 54Q50 48 57 54L50 64Z','@honey','#a75a28')+cheeks(24,57)+cheeks(78,57),
 star,crystal,pinwheel,
 kite:part('ribbon',line('M53 52Q78 87 31 84L14 92','#ffdb7e',3)+path('M65 68 74 66 70 78 52 62 60 57Z M32 83 43 92 44 78 22 89 25 78Z','@red','#9a4353',1.5))+
  path('M54 6 91 34 53 71 12 34Z','@honey','#7f3454',2)+path('M54 6 91 34 53 34 53 71 12 34Z','@red')+
  path('M12 34 54 6 53 34Z','@jade')+line('M54 6 53 71M12 34H91','#fff4ac',2.5)+glint(54,34,9),
 penguin,warmPenguin:penguin+scarf,
 ice:path('M14 34 54 12 87 28 80 73 49 91 10 73Z','@sky','#e7fdff',3)+path('M14 34 54 12 87 28 49 50Z','#efffffa0')+
  path('M49 50 87 28 80 73 49 91Z','#2060cc85')+line('M14 34 49 50 87 28M49 50V90','#cbffff',2.5)+
  '<g transform="translate(13 38)scale(.36)">'+snow+'</g>'+glint(52,22,13),
 sled:line('M11 80H78Q97 80 94 61M26 77V61M71 77V61','#683832',8)+line('M11 79H78Q97 79 94 61M26 77V61M71 77V61','#ffc252',4)+
  path('M10 36 26 58H75L85 39 79 63H20L7 41Z','@orange','#83402f')+round(14,53,72,14,5,'@red','#873646')+
  line('M21 58H79','#ffbb69',3)+round(5,30,30,8,4,'@red','#70334c')+
  path('M32 52Q23 28 48 27Q72 23 68 50Z','@red','#883046')+line('M35 37 62 35M36 43 65 41','#fff0b3',3),
 fox:part('tail',path('M31 80Q-9 75 9 26Q12 43 26 44Q48 48 45 75Z','@orange','#97412f')+
  path('M9 26Q-1 48 8 60L13 52 19 53 19 45 26 44Q12 39 9 26Z','@white'))+
  oval(49,68,24,20,'@orange','#873842')+oval(54,68,12,16,'@white')+
  path('M24 42Q22 23 29 9L48 24 68 23 86 10 89 36Q99 55 62 67Q28 62 24 42Z','@orange','#8b3737')+
  path('M31 18 40 28 30 33Z M77 29 84 19 84 32Z','#cc4941')+path('M31 53Q37 36 62 56Q78 40 89 45Q89 57 62 66Q41 63 31 53Z','@white')+
  eyes(45,41,4)+eyes(76,40,4)+oval(63,53,5,4,'@night')+line('M55 56Q63 64 71 56','#843c3d')+
  part('stride',oval(39,84,10,6,'@night')+oval(66,84,10,6,'@night')),
 bug:part('glow',dot(32,63,27,'#f6fb9166')+dot(32,63,20,'@honey','#fffaba')+glint(27,55,8))+
  part('wing',path('M46 47Q-1 45 12 20Q37 2 51 45Z M52 44Q33 4 55 6Q74 7 57 44Z','@pearl','#588ca5'))+
  oval(50,53,17,19,'@night')+line('M56 30Q56 15 65 13M76 30Q81 14 89 17','#263955',3)+
  dot(65,12,4,'@honey')+dot(89,17,4,'@honey')+dot(68,43,21,'@night','#1c2d4e')+
  eyes(61,41,4)+eyes(79,41,4)+cheeks(55,49)+cheeks(84,49)+line('M67 49Q71 53 75 49','#ffdf86'),
 sleepy:part('ears',path('M19 44Q-2 6 21 9Q39 11 36 44M65 42Q68 2 85 9Q102 13 81 46','@jade','#135d5e')+
  path('M25 36Q8 14 21 16Q29 16 32 36M71 37Q78 9 86 18Q90 22 78 39','@red'))+
  path('M10 60Q5 43 21 42Q20 30 34 31Q36 21 46 26L52 17 58 26Q74 22 77 34Q94 31 89 50Q105 62 89 71Q86 88 70 86Q48 96 32 86Q9 88 10 72Q1 67 10 60Z','@jade','#2a6b60')+
  oval(51,70,26,15,'@white')+line('M20 53Q29 64 38 53M64 53Q73 64 82 53','#174554',3.2)+cheeks(20,64)+cheeks(80,64)+
  oval(51,62,8,5,'@night')+line('M51 66Q47 78 41 71M51 66Q56 78 62 71','#72504a',1.8)+
  '<g transform="translate(12 25) scale(.24)">'+blossom+'</g>'
};

// Each visible instance owns its gradients (an item can also be its own prize).
const covers={city:'robot',sky:'kite',ice:'penguin',valley:'sleepy'};
export function frontierArt(key,instance='cover'){
 const drawing=actors[instance==='cover'&&covers[key]||key];
 if(!drawing)return '';
 let defs='';
 const colors=new Set();
 const body=drawing.replace(/@([a-z]+)/g,(_,name)=>{
  const id='fr-'+key+'-'+instance+'-'+name;
  if(!colors.has(name)){
   const [light,mid,shade]=palette[name];
   defs+='<radialGradient id="'+id+'" cx="32%" cy="20%" r="84%"><stop stop-color="'+light+'"/><stop offset=".5" stop-color="'+mid+'"/><stop offset="1" stop-color="'+shade+'"/></radialGradient>';
   colors.add(name);
  }
  return 'url(#'+id+')';
 });
 return '<span aria-hidden="true" class="fr-art fr-'+key+'">'+svg('<defs>'+defs+'</defs>'+body)+'</span>';
}

// Three large, tappable stops use the same director as the legacy flight.
// Approach A and B have different objects, paths and movement.
const marks={
 print,
 lily:path('M44 53 91 43Q105 74 57 82Q3 84 4 55Q7 22 48 23Q75 23 86 34Z','#9eef76','#326d56',4)+line('M44 52 25 41M44 52 37 71M44 52 17 55','#41894d',4),
 button:dot(50,50,39,'#2c4782','#fff6cf',5)+dot(50,48,31,'#38c7ff','#9cffff',4)+line('M28 42Q31 27 48 27','#fff',6),
 bolt:path('M38 30H62L60 74 50 88 40 74Z','#e3fbff','#2c4b6a',4)+line('M43 51 58 44M43 64 58 57M44 75 58 68','#598ab4',5)+round(22,16,56,22,8,'#ffcb61','#8f472d',4)+line('M34 26H66','#fff5c3',5),
 signal:round(41,54,18,37,8,'#fcb453','#9e4d21',4)+dot(50,39,29,'#3a355e','#fff2ad',5)+dot(50,38,20,'#68ffd1','#13aaa3',3)+glint(44,32,9),
 spark:path('M45 5 60 33 95 36 71 61 78 94 50 78 21 91 28 60 6 34 35 32Z','#ffd052','#fffbd4',5)+glint(41,38,9),
 cloud,
 feather:path('M18 82Q6 19 91 8L80 41 61 46 77 50Q61 91 18 82Z','#fab7db','#fff1da',4)+line('M8 91 68 32','#fffef5',6),
 snow,
 light:dot(50,50,44,'#f7e97638')+dot(50,50,30,'#ffc23e','#fff9b1',4)+dot(50,50,16,'#fff')+glint(33,29,9),
 mushroom:round(37,43,26,44,9,'#fff2c8','#9c6332',4)+path('M10 48Q50 -26 90 48Q98 68 51 64Q-1 67 10 48Z','#fb594d','#fff2d0',4)+dot(40,34,9,'#fff')+dot(66,43,7,'#fff')
};
const routes={
 dino:[['walk','print','踩脚印'],['leap','lily','跳上荷叶']],
 city:[['walk','button','按亮按钮'],['drive','bolt','收好螺丝']],
 train:[['drive','signal','点亮信号灯'],['fly','spark','碰一碰星星']],
 sky:[['fly','cloud','穿过白云'],['glide','feather','接住羽毛']],
 ice:[['slope','snow','滑向雪花'],['walk','print','跟着脚印']],
 valley:[['leap','mushroom','跳过蘑菇'],['glide','light','点亮小灯']]
};
export function frontierRoute(id,r){
 if(!routes[id])return;
 const [path,mark,label]=routes[id][r.approach||0];
 return {type:'fr-'+path,marker:svg(marks[mark]),label};
}
