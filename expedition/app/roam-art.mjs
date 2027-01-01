import {gear} from './roam-scenes.mjs';

// Each drawing carries its own paint so the same object can also appear on the
// map, in the bag and in a moving scene. Per-instance IDs keep gradients local.
let instance=0;
const paints={
 gold:['#fffed5','#ffcf48','#f58123','#ad4526'],
 ice:['#fff','#95fffc','#3bb3ff','#3158c4'],
 sea:['#ecfff2','#48e7ca','#059d9b','#0a5d83'],
 ruby:['#ffe49a','#ff885e','#f33d59','#941661'],
 leaf:['#fffdbc','#a0ed62','#29bd7e','#097374'],
 snow:['#ffffff','#fffbec','#c9eafd','#719cce'],
 night:['#5177af','#354577','#152853','#111739'],
 plum:['#ffeddc','#f5a4ff','#9654fb','#5132a8'],
 wheat:['#fff3b1','#ffb551','#ba6032','#67203b']
};
function drawing(name,body){
 const root='roam'+(++instance)+'-';
 const colors=new Set();
 const content=body.replace(/@([a-z]+)/g,(_,key)=>{
  colors.add(key);return 'url(#'+root+key+')';
 });
 const defs=Array.from(colors,key=>'<radialGradient id="'+root+key+'" cx=".32" cy=".12" r=".95">'+paints[key].map((color,n)=>
   '<stop offset="'+[0,.37,.8,1][n]+'" stop-color="'+color+'"/>').join('')+'</radialGradient>').join('');
 return '<svg class="ra-art ra-'+name+'" aria-hidden="true" viewBox="0 0 120 120" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" fill="none"><defs>'+defs+'</defs>'+content+'</svg>';
}
const path=(d,fill,stroke='none',more='')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" '+more+'/>';
const oval=(x,y,a,b,fill,stroke='none',more='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+fill+'" stroke="'+stroke+'" '+more+'/>';
const group=(tx,body)=>'<g transform="'+tx+'">'+body+'</g>';
const motion=(name,body)=>'<g class="ra-'+name+'">'+body+'</g>';
const spin=(n,body)=>Array.from({length:n},(_,i)=>group('rotate('+i*360/n+' 60 60)',body)).join('');
const shine=(x,y,d=1)=>group('translate('+x+' '+y+') scale('+d+')',path('M0-13Q1 0 10 0Q1 1 0 13Q-2 1-10 0Q-2 0 0-13Z','#fff'));
const stars=motion('shine',shine(94,23,1.06)+shine(106,39,.55)+shine(14,72,.66));
const star=path('M53 16Q60 4 67 16L77 36 101 39Q114 42 105 53L88 70 92 94Q93 107 81 101L60 90 39 101Q27 107 28 94L32 70 15 53Q6 42 19 39L43 36Z','@gold','#ffe499')+
 path('M22 46L47 42 59 19M37 89 40 71','none','#fff9d2','stroke-width="4"');
const gem=path('M60 7 92 33 102 66 60 113 18 66 28 33Z','@ice','#d1fcff')+
 path('M60 9 44 40 20 65 30 34Z','#e8ffff')+path('M92 34 74 40 60 9Z','#6dcbff')+
 path('M44 40 74 40 85 65 60 110 35 65Z','#8efffb','#fff')+path('M60 110 35 65 85 65Z','#4b9be9')+
 path('M60 110 59 65 85 65Z','#7386ff')+path('M35 65 74 40 44 40Z','#d2ffff')+shine(36,41,1.2);
const wing=path('M13 40Q55 30 102 11Q107 29 82 44L95 41Q89 61 65 67L76 68Q67 84 45 86Q33 100 18 93Z','@snow','#588ac4')+
 path('M16 74Q48 65 78 34M24 81Q51 75 63 59','none','#75bbdd','stroke-width="3"');
const cog=spin(8,path('M49 26 51 9 69 9 71 26Z','@gold','#ae452e'))+
 oval(60,60,41,41,'@gold','#a83c2b')+oval(60,60,33,33,'none','#ffed91','stroke-width="3"')+
 oval(60,60,24,24,'@wheat')+oval(60,60,17,17,'@ice','#ffebab')+shine(53,51,.68);
const leaf=path('M23 92Q-6 16 108 10Q110 112 23 92Z','@leaf','#137d66')+
 path('M10 110Q35 66 93 25M40 71L38 47M61 50L63 28M41 71L78 71M61 50L85 49','none','#fff8a1','stroke-width="4"');
const heart=path('M60 106Q22 85 12 57C-6 10 44 3 60 34C80 0 126 14 108 58Q98 83 60 106Z','@ruby','#ffdaba')+
 path('M21 47Q18 31 32 28','none','#fff8ed','stroke-width="7"');
const orb=oval(60,60,48,48,'#83deff55','#cefbff','stroke-width="4"')+
 path('M19 55A42 42 0 0 1 61 19M100 69Q91 96 66 99','none','#fff','stroke-width="5"')+
 path('M27 74Q76 115 104 45Q111 93 60 105Q32 102 27 74Z','#bbefff8c')+shine(41,40)+shine(76,80,.7);
const shell=path('M48 95Q2 77 10 47Q11 30 28 31Q32 15 47 20Q60 4 74 20Q90 15 94 32Q114 33 110 56Q109 79 71 95L78 105H42Z','@ruby','#ffe597')+
 path('M29 32 52 88 47 20M74 20 67 87 93 32M60 32 60 88','none','#ffe7b5','stroke-width="4"')+
 oval(60,81,14,14,'@snow','#feffea')+shine(55,73);
const egg=path('M60 7C32 7 5 69 24 96C39 120 84 119 98 93C114 61 87 7 60 7Z','@snow','#6a73a1')+
 path('M40 31Q54 7 77 23Q85 31 69 39Q53 47 40 31ZM20 77Q36 57 48 82Q51 99 34 103Q19 94 20 77ZM83 77Q71 60 92 48Q105 58 100 78Q91 84 83 77Z','@sea')+
 oval(40,51,6,7,'@leaf')+oval(73,92,9,8,'@leaf')+shine(42,34,.88);
const eye=(x,y,size=1)=>group('translate('+x+' '+y+') scale('+size+')',motion('wink',
 oval(0,0,5.8,8.5,'@night','#fffee5','stroke-width="1.3"')+oval(-1.4,-3.4,2.3,2.9,'#fff')+oval(2,3,1.2,1.3,'#90edff')));
const blush=(x,y)=>oval(x,y,7.5,3.7,'#ff876cb8');
const smile=(x,y)=>group('translate('+x+' '+y+')',path('M-7 0Q0 9 7 0','none','#542d48','stroke-width="2.7"'));
const face=(x,y,w=16)=>eye(x-w,y)+eye(x+w,y)+blush(x-w-7,y+10)+blush(x+w+7,y+10)+smile(x,y+10);
const wheel=(x,y)=>oval(x,y,15,15,'@night','#526b8c')+oval(x,y,9,9,'@gold','#ffe8a6')+oval(x,y,4,4,'@night');
const antenna=path('M59 31V15','none','#3b507e','stroke-width="5"')+oval(59,11,7,7,'@ruby','#ffdf9a');

// Characters have separate eyes, head and limbs. All animation pivots are local.
const robot=motion('wave',path('M88 78Q102 77 104 66','none','#4980b3','stroke-width="10"')+oval(104,58,10,11,'@gold','#4c5680'))+
 oval(19,88,9,12,'@ice','#426899')+path('M25 70Q58 56 93 70L88 96Q64 119 33 99Z','@snow','#496a9c')+
 path('M39 90 79 90 72 107 48 107Z','@ice','#356db1')+
 motion('nod',antenna+oval(18,49,10,14,'@gold','#4763a1')+oval(100,49,10,14,'@gold','#4763a1')+
 path('M18 47Q15 21 44 20H76Q102 20 101 46L100 56Q99 76 79 78L39 78Q18 76 18 55Z','@snow','#36558f')+
 path('M27 47Q28 31 43 31H77Q92 31 92 48V53Q90 68 76 68H43Q26 68 27 48','@night','#5999c7')+
 motion('wink',oval(43,48,5,8,'#8dfbff')+oval(76,48,5,8,'#8dfbff'))+
 path('M55 54Q60 60 65 54','none','#b8fdff','stroke-width="3"')+shine(31,30,.8))+
 group('translate(42 67) scale(.3)',heart);
function dragon(grown=false){
 const color=grown?'@sea':'@leaf',edge='#237363';
 return motion('wag',path('M37 74Q13 85 7 61Q0 97 35 99Z',color,edge))+
 path('M21 75 18 63 34 65Q21 50 48 52L53 35 66 41Z','@gold','#cb7250')+
 path('M38 96Q20 93 22 110H46L51 97M70 94Q60 100 64 110L89 109Q92 97 78 94',color,edge)+
 path('M75 34C68 60 107 80 83 98C62 113 16 104 21 79Q23 67 42 63L49 32Z',color,edge)+
 path('M71 47Q61 65 45 77Q34 101 65 102Q81 103 86 89Q82 74 76 66Z','@gold')+
 oval(31,76,4,4,'#13936b')+oval(40,69,2.8,2.8,'#13936b')+
 motion('wave',path('M60 77Q83 63 89 74Q96 82 70 88',color,edge))+
 motion('nod',path('M47 29Q34 26 40 14Q47 11 54 19Q56 5 65 8L73 17Q83 7 90 17L86 25Z','@gold','#bd6640')+
 path('M40 51Q27 17 62 15Q93 10 97 35Q117 38 112 54Q107 74 63 66Q44 64 40 51Z',color,edge)+
 path('M65 62Q59 43 88 38Q113 35 112 51Q112 71 75 66Z','#fcf4af')+
 oval(102,46,2.2,2.8,edge)+oval(95,45,2,2.4,edge)+eye(59,39,1.22)+eye(84,34,.85)+
 blush(51,50)+path('M76 54Q86 64 99 55','none','#704136','stroke-width="2.6"')+
 path('M46 28Q52 21 63 21','none','#ffffd6','stroke-width="4"'));
}
const duck=path('M27 69Q11 75 7 61Q0 109 62 108Q111 109 98 73L74 55Z','@gold','#c77830')+
 motion('nod',path('M37 54Q28 31 48 20Q43 11 34 13Q39 5 61 13Q63 5 76 8L73 14Q104 19 100 48Q102 77 61 73Q44 73 37 54Z','@gold','#c77830')+
 path('M72 50Q83 42 94 47Q116 49 112 55Q111 65 85 65Q70 63 72 50Z','@ruby','#bd5e2d')+
 path('M78 55Q94 58 108 54','none','#a54827')+eye(57,41,1.18)+eye(88,36,.89)+blush(53,53)+shine(43,27,.72))+
 motion('flap',path('M56 76Q33 71 17 87Q28 104 43 96Q65 99 63 82Z','@gold','#e58a25'));
const flame=motion('stretch',path('M30 103C-4 80 25 62 20 39Q38 48 37 57C61 33 49 21 57 6Q87 25 84 53Q93 50 94 37C137 104 68 123 30 103Z','@ruby','#ffbd50'))+
 path('M25 85Q20 68 45 51L46 63 67 37 74 55 91 53Q107 87 85 101Q42 121 25 85Z','@gold')+
 face(62,78,17)+shine(37,66,.72);
function fur(kind){
 const giant=kind==='valley',cat=kind==='city';
 const tone=giant?'@leaf':cat?'@ice':'@wheat',edge=giant?'#226b65':cat?'#235385':'#934436';
 const ears=giant?path('M41 48C0 19 29-12 43 15L52 38M72 40Q79 0 97 5Q116 13 84 46Z',tone,edge)+
 path('M41 35Q18 6 34 11L47 32M78 34Q90 3 99 13Q101 22 78 34Z','#ffcb9e'):
 cat?path('M16 62 15 12Q19 5 44 25L78 25Q100 8 104 14L103 55Z',tone,edge)+path('M23 44 20 20 42 33M82 32 100 21 96 44','@plum'):
 path('M25 27Q7 25 5 61Q13 80 26 67L33 40M95 27Q115 29 115 61Q105 80 94 67L87 42','@wheat',edge);
 return motion('wag',path('M31 94Q2 96 9 72Q15 92 26 79Z',tone,edge))+
 oval(61,86,33,26,tone,edge)+oval(61,91,21,19,'@snow')+
 oval(33,103,14,10,tone,edge)+oval(88,103,14,10,tone,edge)+
 motion('nod',ears+path('M17 58C17 19 96 3 105 51L104 61Q118 73 101 73Q100 91 64 88Q26 90 20 73Q2 71 17 58Z',tone,edge)+
 (giant?group('translate(46 16) rotate(-24) scale(.28)',leaf)+group('translate(65 16) scale(.24)',leaf):cat?group('translate(47 21) scale(.24)',cog):
 path('M38 34Q58 21 66 51L80 68H43Z','@snow'))+
 oval(62,69,23,15,'@snow')+eye(42,55)+eye(82,55)+blush(32,66)+blush(92,66)+
 path('M55 64Q61 61 68 64Q69 69 62 72Q55 70 55 64Z','@night')+smile(62,72))+
 motion('wave',oval(97,85,11,15,tone,edge)+oval(98,86,5,6,'#ffb380'));
}
const turtle=motion('flap',path('M33 67Q11 64 6 88Q19 98 40 82ZM57 78Q45 86 56 106Q79 103 81 77Z','@leaf','#247965'))+
 path('M13 71Q25 18 73 42Q96 55 92 74Q52 99 13 71Z','@sea','#0b7969')+
 path('M29 56 40 42 55 45 60 58 48 68 33 65ZM66 62 58 48 69 44 85 56 80 65ZM21 67Q42 82 73 72','@leaf','#b2ffbe')+
 motion('nod',oval(83,48,30,28,'@leaf','#247965')+face(84,48,14)+oval(82,28,4,3,'#49bf8b')+oval(90,32,2.5,2,'#49bf8b'));
function bird(penguin){
 const tone=penguin?'@night':'@ice';
 return oval(44,104,15,7,'@gold')+oval(78,104,15,7,'@gold')+
 motion('flap',path('M38 56Q4 56 8 91Q28 94 43 69M79 53Q110 42 115 50Q114 72 83 75Z',tone,'#44679d'))+
 path('M19 72Q21 23 50 18L41 7 60 14 73 6 71 18Q98 19 100 78Q98 108 60 107Q19 105 19 72Z',tone,'#35568c')+
 path('M29 66Q30 25 60 41Q90 25 92 66Q97 104 60 104Q23 103 29 66Z','@snow')+
 (penguin?path('M23 72Q51 81 98 68L97 80 79 84 89 105 72 110 66 86Q42 88 23 82Z','@ruby','#b23e4a'):'')+
 eye(44,52)+eye(77,52)+blush(35,63)+blush(87,63)+path('M50 59Q61 49 72 59L60 67Z','@gold','#d07720');
}
const companions={
 station:duck,castle:flame,mars:fur('mars'),ship:robot,ocean:turtle,dino:dragon(),city:fur('city'),
 train:star+face(60,56,14)+motion('wag',path('M40 83Q67 79 78 94L74 105Q68 95 40 96Z','@ruby','#b74041')),
 sky:bird(false),ice:bird(true),valley:fur('valley')
};
export const companion=id=>drawing('friend-'+id,companions[id]);

// Wearable tools. The polished faces, cuffs and clasps stay readable at 52px.
const boot=path('M21 15H67L64 56Q76 69 94 68Q112 69 110 98Q68 110 16 99L20 66Z','@ice','#275695')+
 path('M20 24 39 29 43 73 28 91 16 86Z','#e1ffff99')+
 path('M23 37 62 39 62 52 22 50ZM22 54 62 58 63 68 20 65Z','@snow','#4c9ac6')+
 path('M16 12 69 15 71 32 16 28Z','@gold','#bc5634')+
 path('M15 86Q69 93 110 84L111 101 93 107 53 107 44 102 17 104Z','@night','#779fc1')+
 path('M23 92 40 94M57 99H76M87 97 104 92','none','#7efbff','stroke-width="5"')+
 group('translate(7 31) scale(.45)',gem)+path('M77 76H94','none','#fff','stroke-width="6"');
const glove=group('rotate(14 60 60)',
 path('M33 93Q15 88 8 58Q8 43 20 48L29 57 23 24Q25 10 38 18L46 48 44 13Q48 2 59 10L62 45 65 11Q74 1 81 13L78 49 87 26Q100 17 102 33L92 71Q90 83 76 97Z','@plum','#503472')+
 path('M26 25 39 23 45 40 30 44ZM45 17 58 16 60 33 46 35ZM66 16 80 15 79 33 64 34ZM87 30 100 34 95 48 81 44Z','@gold','#fff0be')+
 path('M32 87 79 86 82 105 31 108Z','@gold','#a95728')+
 oval(59,66,22,22,'@gold','#ffc763')+group('translate(36 43) scale(.38)',gem)+
 ['#fe5864','#ff9827','#ffe14b','#68ff90','#53eeff','#5577e4','#a051ff'].map((fill,i)=>oval(36+7*i,97,3.7,4.7,fill,'#fffcc6','stroke-width="1"')).join(''));
const scanner=group('rotate(25 60 60)',
 path('M50 61 70 61 72 107Q60 117 48 107Z','@night','#5986b8')+
 path('M49 76H70M49 86H70M49 96H70','none','#ffcb56','stroke-width="5"')+
 oval(60,44,39,39,'@gold','#b36130')+oval(60,44,31,31,'@night','#fff7cf')+
 oval(60,44,23,23,'none','#64f8ee','stroke-dasharray="2 6"')+
 group('translate(38 22) scale(.37)',gem)+path('M58 43 61 15 83 25Z','#aefff477')+
 path('M38 33Q43 21 53 22','none','#fff','stroke-width="4"'));
const dolphin=path('M87 67Q100 85 116 78Q111 94 96 95Q95 111 77 110Q86 103 83 88Q69 51 30 64L14 63Q4 60 11 54L20 50Q35 25 54 31L75 13Q82 13 77 35Q99 47 87 67Z','@ice','#3576aa')+
 path('M12 58Q35 65 49 48Q82 54 86 88Q64 62 31 66Q12 66 12 58Z','@snow')+
 path('M51 60Q50 83 35 82L40 61Z','@ice','#3576aa')+eye(35,46,.72)+blush(27,54);
const whistle=group('rotate(-16 60 60)',
 oval(24,69,18,17,'none','#ffd76d','stroke-width="8"')+
 path('M37 41Q63 34 78 50H110V76L81 74Q68 96 37 85Q18 64 37 41Z','@ice','#276198')+
 path('M77 54H95V62H77Z','@night')+path('M99 48H111V78H99Z','@gold','#ac6e2a')+
 oval(53,63,25,25,'@gold','#eeb94d')+oval(53,63,20,20,'@night')+
 group('translate(31 37) scale(.39)',dolphin))+
 oval(65,100,8,8,'@ice','#b8fff9')+oval(82,93,5,5,'@ice','#d8feff');
const arm=path('M11 103 15 81 43 78 54 109 10 109Z','@night','#5595b8')+
 path('M13 81 24 39 45 45 39 85Z','@gold','#ba722d')+
 path('M30 29 68 13 83 36 34 57Z','@snow','#4d79a1')+
 path('M76 31 91 28 99 52 84 63Z','@gold','#b46033')+
 path('M69 63 56 78 63 93 72 85 70 78 83 71M98 57 114 69 108 87 99 82 101 74 90 68Z','@snow','#416489')+
 oval(35,43,17,17,'@night','#ffe894')+oval(35,43,10,10,'@ice')+
 oval(76,25,14,14,'@night','#ffe894')+oval(76,25,7,7,'@ice')+
 oval(87,59,14,14,'@night','#ffcd64')+oval(87,59,7,7,'@ice')+group('translate(69 73) scale(.31)',star);
const ticket=group('rotate(-25 60 60)',
 path('M10 28 110 28V49Q95 60 110 71V92H10V71Q25 60 10 49Z','@gold','#b96129')+
 path('M19 36H101V46Q86 60 101 74V84H19V74Q33 60 19 46Z','@plum','#fff9c8')+
 path('M80 32V88','none','#ffefb4','stroke-dasharray="4 5" stroke-width="3"')+
 oval(52,60,20,20,'@night','#ffda80','stroke-width="3"')+
 path('M52 47V60L61 64','none','#fff8aa','stroke-width="4"')+
 group('translate(78 50) scale(.18)',star)+shine(32,43,.8))+shine(89,27,.9);
const cape=path('M16 34Q54 12 71 26Q116 32 110 97Q89 81 73 102Q39 110 12 87Q32 68 16 34Z','@sea','#0b6096')+
 path('M23 42Q66 3 81 57Q91 83 110 97Q80 90 68 61Q40 40 23 88Q38 49 23 42Z','@ice')+
 path('M12 87Q30 102 53 89Q71 78 85 87','none','#ffe486','stroke-width="6"')+
 group('translate(27 40) scale(.54)',wing)+
 path('M15 35Q12 16 43 14L69 22 57 39 31 37Z','@night','#ffdc6c')+
 oval(33,37,12,12,'@gold','#ffe6a2')+oval(33,37,6,6,'@ice');
const frost=spin(6,path('M60 61V9M48 20 60 33 72 20','none','#efffff','stroke-width="7"'))+
 spin(6,path('M60 61V13M49 21 60 33 71 21','none','#46d8ff','stroke-width="3"'))+oval(60,60,12,12,'@ice','#fff');
const wand=group('rotate(33 60 60)',
 path('M50 50H70L68 106Q59 118 52 106Z','@plum','#24529b')+
 path('M49 68H71M51 78H69M52 99H68','none','#ffe99e','stroke-width="6"')+
 group('translate(13 0) scale(.79)',gem)+group('translate(17 -3) scale(.72)',frost)+
 path('M36 56 52 65 66 65 84 56 72 74H48Z','@gold','#c9894a'));
const guardian=group('translate(62 31) scale(.54)',wing)+group('translate(58 31) scale(-.54 .54)',wing)+
 path('M60 10 98 26Q101 87 60 112Q17 86 22 26Z','@gold','#cc6740')+
 path('M60 20 90 33Q90 77 60 101Q30 77 30 33Z','@plum','#fff7c2')+
 oval(60,53,29,29,'@night','#ffdc91')+group('translate(28 21) scale(.53)',star)+
 oval(60,54,7,7,'@ice','#fff')+shine(70,40,1.25);
const kit={
 station:group('translate(48 -2) rotate(18 28 55) scale(.67)',boot)+group('translate(-4 15) scale(.91)',boot),
 castle:glove,mars:scanner,ship:robot,ocean:whistle,
 dino:egg+group('translate(24 50) scale(.64)',path('M9 65Q2 100 62 102Q109 91 112 63L88 76 77 58 59 71 31 56Z','@leaf','#37876a')),
 city:arm,train:ticket,sky:cape,ice:wand,valley:guardian
};
export function equipment(id){
 return {title:gear[id][0],art:drawing('tool-'+id,kit[id]+stars)};
}

const cube=path('M13 30 62 11 108 30V85L60 108 13 85Z','@ice','#c3ffff','stroke-width="3"')+
 path('M13 30 60 50 108 30 63 12Z','#bffffd','#fff')+path('M60 50 60 107 13 85 13 30Z','#51b8ef77','#ccffff')+
 path('M22 48V77L42 87M71 56 99 43 99 55','none','#ffffffce','stroke-width="5"')+shine(31,38);
const fan=motion('turn',spin(4,path('M60 60 58 10Q92 12 82 36Z','@ruby','#ffe0b9')+path('M60 60 39 28 58 10Z','@gold'))+oval(60,60,11,11,'@ice','#fff'));
const bug=motion('flap',oval(36,52,25,14,'@ice','#c9fbff','transform="rotate(27 36 52)"')+
 oval(84,52,25,14,'@ice','#c9fbff','transform="rotate(-27 84 52)"'))+
 oval(60,76,20,29,'@gold','#fffca6')+path('M48 22 40 10M72 22 80 10','none','#53afbe','stroke-width="4"')+
 oval(60,39,26,23,'@sea','#91fce6')+eye(49,37,.78)+eye(71,37,.78)+smile(60,47)+shine(49,81);
const train=path('M9 85V70H21L19 36H12V24H65V36H60V51H86V38H80V26H105V38H99V54L111 62V87Z','@ruby','#90365a')+
 path('M27 35H51V58H27Z','@ice','#ffdf87','stroke-width="4"')+
 path('M65 53H94V78H65Z','@sea')+path('M12 80H108M78 58V73','none','#ffeb77','stroke-width="7"')+
 wheel(36,89)+wheel(85,89)+oval(104,62,7,8,'@gold');
const seal=path('M35 59Q64 27 91 68Q96 58 114 62L109 76 115 90Q102 98 90 85Q49 111 23 90Z','@snow','#7089c6')+
 oval(42,54,35,32,'@snow','#7089c6')+face(41,51)+oval(41,58,5,3,'@night')+
 path('M24 62 5 59M24 66 7 72M57 62 76 59M57 66 74 72','none','#687eaa')+
 motion('wave',path('M56 83Q74 65 83 78Q82 93 59 95Z','@snow','#7089c6'));
const water=path('M60 7Q70 27 91 52C139 120-19 140 28 52Z','@ice','#b2faff','stroke-width="3"')+
 path('M35 75Q34 61 49 50','none','#ecffff','stroke-width="8"')+shine(72,70,.8);
const grass=path('M60 113Q14 116 9 68Q30 63 42 82Q24 40 56 15Q75 29 70 70Q87 38 109 37Q112 91 60 113Z','@leaf','#187862')+
 path('M59 111 56 47M58 109 90 65M57 110 23 81','none','#dcff99','stroke-width="4"');
const palm=path('M24 82 9 62Q4 48 19 50L33 63 27 27Q29 13 39 22L47 51 45 13Q51 2 59 12L61 49 66 12Q77 6 79 18L76 51 88 24Q98 16 103 31L92 79Q86 94 78 94V107H40V98Q30 94 24 82Z','@gold','#fff3cd','stroke-width="4"');
const pieces={
 star,heart,gear:cog,leaf,crystal:gem,bubble:orb,egg,fan,bug,train,seal,drop:water,cube,shell,dolphin,grass,
 baby:dragon(),grown:dragon(true),snow:frost,feather:wing,hand:palm,
 ice:group('translate(7 27) scale(.68)',gem)+group('translate(32 -4) scale(.84)',gem)+group('translate(49 40) scale(.6)',gem),
 balloon:path('M60 78Q78 98 58 113','none','#fff9c3','stroke-width="4"')+oval(60,46,35,40,'@ruby','#ffdf8f')+
   path('M60 80 50 94H69Z','@gold')+group('translate(42 22) scale(.39)',star)+shine(38,32),
 rope:path('M11 56C20-1 110 8 99 57S26 99 30 55S88 26 76 55S41 62 52 49','none','#974725','stroke-width="17"')+
  path('M11 56C20-1 110 8 99 57S26 99 30 55S88 26 76 55S41 62 52 49','none','#ffda67','stroke-width="11"')+
  path('M11 52Q13 100 37 104','none','#ffda67','stroke-width="12"')+oval(37,104,8,8,'@ruby'),
 flower:spin(6,oval(60,32,17,25,'@ruby','#ffeab3'))+oval(60,60,23,23,'@gold','#fff5cd')+shine(53,49),
 sun:spin(9,path('M50 24 60 5 69 25Z','@gold','#fff8bd'))+oval(60,60,34,34,'@gold','#ffed92')+face(60,56,14),
 moon:path('M83 14C13-13-22 102 63 107Q98 107 111 67C72 95 24 42 83 14Z','@gold','#fffcbd')+
  group('translate(66 22) scale(.38)',star)+shine(40,31),
 planet:oval(59,60,39,39,'@plum','#d8eaff')+path('M24 48Q67 64 89 34M26 79Q72 90 97 56','none','#8eeaff','stroke-width="7"')+
  path('M23 60C-42 135 153 48 93 45','none','#ffda6d','stroke-width="7"')+shine(45,37),
 paw:oval(60,80,33,25,'@gold','#fff7cd')+[[19,53],[45,32],[76,32],[101,53]].map(([x,y])=>oval(x,y,11,15,'@gold','#fff8d6')).join(''),
 fish:path('M81 56Q113 11 110 48L106 60Q123 108 81 73Q63 113 28 86Q-12 55 26 37Q77 12 81 56Z','@gold','#ffde97')+
  motion('flap',path('M49 62Q76 34 74 67Q59 81 49 62Z','@ruby'))+eye(30,53)+blush(27,66)+shine(53,40),
 berry:path('M60 34C22 6-9 63 33 102Q43 110 60 104Q88 119 107 71Q118 11 60 34Z','@ruby','#ffd195')+
  path('M59 42 51 13','none','#8f471f','stroke-width="7"')+group('translate(55 2) scale(.35)',leaf)+shine(32,51),
 car:path('M9 43H32L45 23H84L98 49H107L112 85H9Z','@gold','#8d4a45')+
  path('M50 29H80L88 49H40Z','@ice','#60639f','stroke-width="3"')+path('M12 71H97M64 30V50','none','#f88b3c','stroke-width="5"')+
  oval(104,61,7,7,'@snow')+wheel(33,86)+wheel(88,86),
 wood:group('rotate(-14 60 60)',[0,28].map(d=>group('translate(0 '+d+')',
  path('M9 30H111V56H9Z','@wheat','#7c4637','stroke-width="3"')+
  path('M32 37Q54 35 68 42L88 42M39 49H57','none','#fff7ad','stroke-width="3"')+
  oval(20,43,4,4,'@snow')+oval(100,43,4,4,'@snow'))).join('')),
 nut:path('M36 17 82 17 110 60 83 102H37L10 60Z','@snow','#3968a1')+oval(60,60,26,26,'@night','#fdfdcc')+
  path('M20 61 41 25 79 25','none','#fff','stroke-width="4"')+shine(40,28),
 cloud:path('M30 96C-5 97-2 46 24 51C28 9 80 6 85 47C120 36 131 97 95 96Z','@snow','#b6f1ff','stroke-width="3"')+face(59,62,20),
 rainbow:['#ff5e81','#ffab32','#ffef5a','#57e993','#63b4ff','#ad8cfb'].map((color,i)=>
  path('M'+(8+i*6)+' 86A'+(52-i*6)+' '+(52-i*6)+' 0 0 1 '+(112-i*6)+' 86','none',color,'stroke-width="7"')).join('')+
  oval(22,86,20,12,'@snow')+oval(97,86,20,12,'@snow'),
 comet:path('M7 77Q47 50 66 21L94 52Q54 92 15 107L28 87Z','@ice','#e1ffff')+group('translate(34 1) scale(.72)',star),
 butterfly:motion('flap',path('M60 62Q19-16 7 42Q5 64 26 65Q0 104 39 104Q58 102 60 65Q99 140 104 76L94 65Q126 24 96 18Q72 13 60 62Z','@plum','#ffeab1')+
  oval(33,46,11,14,'@gold')+oval(86,46,11,14,'@gold'))+oval(60,69,7,27,'@night'),
 mushroom:path('M51 61Q19 112 57 110Q101 114 72 63Z','@snow','#ab6781')+
  path('M11 61C1 47 35 5 65 12Q110 17 111 59Q109 79 11 61Z','@ruby','#fcedb5')+
  oval(42,39,12,10,'@snow')+oval(82,50,9,8,'@snow')+shine(62,28),
 bag:path('M41 26V20Q58 2 79 20V31','none','#fbdb79','stroke-width="8"')+
  path('M21 43C19 14 100 12 99 43L103 92Q102 110 86 110H32Q15 108 16 88Z','@wheat','#753555')+
  path('M16 51Q16 16 63 20Q103 19 103 52L88 69H32Z','@gold','#a6562f')+
  path('M32 75H88V102H32Z','@ruby','#ffcd60')+group('translate(37 43) scale(.38)',star),
 duo:group('translate(30 -1) scale(.8)',palm)+group('translate(3 37) scale(.65)',palm)+group('translate(48 53) scale(.45)',heart),
 tree:path('M60 90 60 60 25 60 25 38M60 60 95 60 95 38M60 60V23','none','currentColor','stroke-width="8"')+
  [[25,27],[60,19],[95,27],[60,94]].map(([x,y])=>oval(x,y,12,12,'currentColor')).join('')
};
export const prop=name=>drawing('prop-'+name,pieces[name]);
