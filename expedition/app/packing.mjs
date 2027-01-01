// [total, first group] or [starting quantity, removed group]. These cycles
// change both operands AND the difference, including the wrap back to index 0.
// All ten splits of 2…5 fit the six-place rack with room left over.
const add=[
 [[2,1],[4,2],[5,1],[3,2],[5,3],[4,1],[5,4],[3,1],[4,3],[5,2]],
 [[2,1],[4,2],[5,4],[3,1],[5,2],[4,3],[5,1],[3,2],[4,1],[5,3]]
];
const sub=[
 [[3,1],[5,2],[4,3],[5,1],[4,2],[6,3],[3,2],[4,1],[5,3],[6,2]],
 [[3,1],[5,2],[4,3],[6,2],[4,1],[5,3],[3,2],[5,1],[4,2],[6,3]]
];

// Each clause has one spoken quantity. Keep the two halves reusable across
// rounds and maps, and never construct a sentence from individual syllables in play.
const more={
 氧气瓶:['#瓶氧气，','已经有#瓶。'],
 水滴:['要#滴水，','这里有#滴。'],
 小碗:['#只猫，','#只狗，要放几个碗？'],
 晶石:['#颗晶石，','再添#颗，装进盒子。'],
 螺丝:['#颗螺丝，','再放#颗，一共几颗？'],
 冰块:['#块冰，','再装#块，一共有几块？']
};
const fewer={
 水滴:['#滴水，','用掉#滴，还剩几滴？'],
 矿车:['#辆矿车，','#辆回家了，还剩几辆？'],
 苹果:['#个苹果，','送出#个，篮子里还剩几个？'],
 箱子:['#个箱子，','收走#个，还剩几个？'],
 珍珠:['#颗珍珠，','滚走#颗，还剩几颗？'],
 石头:['#块石头，','搬走#块，还剩几块？'],
 车票:['#张车票，','收走#张，还剩几张？'],
 羽毛:['#根羽毛，','飞走#根，还剩几根？'],
 小鼓:['#面小鼓，','搬走#面，还剩几面？']
};
const spokenNumber='零一两三四五六';
const cards=new WeakMap();
function decks(task){
 if(cards.has(task))return cards.get(task);
 const [,op,a,b,,object,initial]=task;
 const minus=op==='sub',fill=!minus&&initial!==0;
 const pattern=(minus?fewer:more)[object];
 const deck=(minus?sub:add).map(cycle=>{
  const start=cycle.findIndex(([total,part])=>total===(minus?a:a+b)&&part===(minus?b:a));
  if(start<0||!pattern)throw Error('Unmapped packing scene');
  return [...cycle.slice(start),...cycle.slice(0,start)].map(([total,part],i)=>{
   if(!i)return {task};
   const x=minus?total:part,y=minus?part:total-part;
   const numbers=fill?[total,part]:[x,y];
   const clips=pattern.map((text,j)=>text.replace('#',spokenNumber[numbers[j]]));
   return {task:['pack',op,x,y,clips.join(''),object,fill?x:0],clips};
  });
 });
 cards.set(task,deck);
 return deck;
}

export function packingClips(task){
 return decks(task)[0].flatMap(card=>card.clips||[]);
}
export function savedClips(task,text){
 return decks(task)[0].find(card=>card.task[4]===text)?.clips;
}
export function packingCard(task,world,room,round){
 if(task[0]!=='pack'||!round)return {task};
 const cycles=decks(task),length=cycles[0].length;
 // Only checkpoint fields travel. Keep the same numbers across midnight,
 // difficulty changes, alternative routes and devices without uploading answers.
 const pick=Learning.seeded(['cargo-v1',world,room,Math.floor(round/length)].join(':'));
 const cycle=cycles[Math.floor(pick()*cycles.length)];
 const step=pick()<.5?1:-1;
 return cycle[(length+step*(round%length))%length];
}
