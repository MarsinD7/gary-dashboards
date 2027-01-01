import {frontierFilms} from './frontiers.mjs';
// A choice changes both the tool in the next scene and the way the story resolves.
export const film={
 station:{
  ask:'小黄鸭飘走了！你想怎么追？',
  ways:[['rope','抛安全绳','安全绳抓住栏杆了。顺着黄绳走！'],['boot','穿方块靴','靴子亮了！点亮脚印，跳到舱门。']],
  trail:['door','duck','garden','cat','star','slide'],
  peek:['舱门正在等你。','中央舱里有一根黄色的羽毛。','叶子下面有一束金色的麦穗。','小猫也听见了，跟它去看看。','外环转起来了，看看下面！','泳池就在脚下！'],
  use:[['garden','撒麦穗','点一点水面，撒下麦穗，引小黄鸭游过来。'],['cat','跟着脚印','点一点小猫的脚印，跟它去找小黄鸭。']],
  resolve:['小黄鸭追着麦穗游回来了。','小猫带我们找到了小黄鸭。']
 },
 castle:{
  ask:'桥上的光不见了。你想先找什么？',
  ways:[['crystal','找蓝水晶','用水晶照亮桥上的缺口。'],['cart','推小矿车','小矿车里有玻璃，把它送过去吧。']],
  trail:['fire','bridge','crystal','cart','garden','diamond'],
  peek:['听，门里面有声音。','桥上的灯有一盏亮了。','蓝色的光藏在角落里。','小矿车装满了。','花园里传来了水声。','喷泉顶上少了一颗宝石。'],
  use:[['crystal','放水晶','把水晶放到喷泉上，看看蓝色的光。'],['gold','镶金边','把金矿石放到桥边，点亮城堡。']],
  resolve:['水晶把喷泉变成了蓝色的花。','金色的光沿着桥跑到了城堡。']
 },
 mars:{
  ask:'沙堡后面有条小路。坐什么去看看？',
  ways:[['rover','开小车','坐上火星车，我们出发！'],['rocket','乘火箭','小火箭带我们飞到沙堡上空。']],
  trail:['Mars','rover','water','apple','dog','cave'],
  peek:['沙堡上有一面小旗。','车轮旁边有闪光的沙子。','罐子里有水声。','厨房里藏着红色的果子。','小狗发现了一串脚印。','台阶下面亮晶晶的。'],
  use:[['drop','滴水看路','点一点水滴，让藏起来的小河带路。'],['basket','请朋友来','放下果篮，请小狗在洞里带路。']],
  resolve:['水滴点亮了蓝色的宝石路。','小狗带我们找到了红宝石。']
 },
 ship:{
  ask:'飞船要出发了，谁来帮忙？',
  ways:[['robot','叫机器人','机器人来帮忙啦，它会找插头。'],['gear','转动齿轮','齿轮转起来了，线路藏在里面。']],
  trail:['Earth','drop','basket','drum','robot','gear'],
  peek:['驾驶舱在前面。','听，水管里有声音。','一粒种子落在篮子里。','一只小鼓滚出来了。','工坊里有一只小手在挥。','引擎在等我们的信号。'],
  use:[['garden','种下种子','点亮小苗，让种子跟我们出发。'],['drum','敲鼓出发','敲一敲小鼓，给大家出发的信号。']],
  resolve:['太空农场长出了第一片新叶。','听，整个飞船都听到了小鼓声。']
 },
 ocean:{
  ask:'海龟送来了一封信。你想跟着谁去找宝箱？',
  ways:[['turtle','陪海龟游','海龟吐了一串泡泡，快跟上。'],['fish','跟小鱼走','小鱼带来了发光的贝壳。']],
  trail:['whale','map','dolphin','turtle','fish','chest'],
  peek:['海面上喷起了一朵水花。','地图藏在手套旁。','海豚在水面等你。','海星带我们去看海龟。','大家都来野餐啦。','宝箱在海草后面！'],
  use:[['dolphin','呼唤海豚','碰一碰海豚，跟着歌声找宝箱。'],['pearl','摆好珍珠','把珍珠放到贝壳里，照亮宝箱。']],
  resolve:['海豚带我们游过了一条蓝色的隧道。','小海龟发现了珍珠照亮的路。']
 },
 ...frontierFilms
};
export function script(w){
 const m=film[w.id];
 return [m.ask,...m.peek,...m.ways.map(x=>x[2]),...m.use.map(x=>x[2]),...m.resolve];
}
// Read a partially completed approach from the older three-stop controller.
// Converting it must not infer a route, alter a learning event or touch any prize.
export function resumePath(w,r){
 if(!w||w.id==='station'||r?.stage!=='look'||r.motion?.at!==r.n||r.flight)return;
 const step=r.motion.count;
 if(!Number.isInteger(step)||step<1||step>3||r.n%3||r.n>=18)return;
 if(!r.n&&r.approach==null)r.approach=w.id==='castle'?1:0;
 r.flight={n:r.n,step};
}
export function shot(r){
 if(r.stage!=='look')return r.stage;
 if(r.flight?.n===r.n&&r.flight.step)return 'steer';
 if(r.n===0&&r.approach==null)return 'opening';
 if(r.n===15)return 'rescue';
 if(r.n===0||r.n===(r.approach?9:12))return 'steer';
 return 'find';
}
