// Only the story chooses a theme. The original bank owns words, pictures,
// voices, question variants and grading. The last task is always a room beat.
const sign=(letter,word,line='点一下，找到这个字。')=>['sign',letter,word,line];
const join=(letter,word,line='按顺序，把两个字拼起来。')=>['join',letter,word,line];
const hear=(word,line='听一听，找一找。')=>['hear',word,line];
const pair=(word,line='听单词，把图片送回去。')=>['pair',word,line];
const shape=(sides,name,line='沿着图形的边数一数。')=>['shape','shape',sides,0,line,name];
const apples=(n,line='把红苹果收到果篮里。')=>['count','count',n,0,line,'苹果'];
const lamps=(n,lit,line)=>['code','split',n,lit,line,'灯'];
const drops=['pack','add',1,3,'要四滴水，这里有一滴。','水滴'];
const fiveLights=lamps(5,4,'五盏灯亮了四盏，还有几盏没亮？');
const sixLights=lamps(6,4,'六个灯泡，已经亮了四个，点亮剩下的。');
const bridgeLights=lamps(5,3,'桥边有五盏灯，亮了三盏，还差几盏？');
const stageLights=lamps(6,2,'舞台有六盏灯，亮了两盏，还有几盏没亮？');
const spareGears=['code','split',7,5,'一共七个齿轮，已经有五个，还差几个？','齿轮'];
const boxes=['pack','sub',5,1,'五个箱子，收走一个，还剩几个？','箱子'];
const collectWater=['pack','sub',5,2,'五滴水，用掉两滴，还剩几滴？','水滴'];

// The middle chapters work in either order. The first one visited supplies
// the tool used to help the friend at the end of the trip.
const dino={
 id:'dino',title:'恐龙失落岛',icon:'fossil',prize:'螺纹化石',token:'dino',clues:['fern','fossil'],
 objects:{灯:'star',苹果:'apple',水滴:'drop',石头:'stone'},
 opening:'恐龙宝宝想回窝。跟着小脚印走，还是请青蛙带路？',
 closing:'龙妈妈低下头，轻轻碰了碰宝宝的鼻尖。',
 fact:'有些恐龙留下的脚印，过了很久很久，变成了化石。',
 choice:['先去露珠泉','先去化石洞','大蕨叶','螺纹化石','先去泉边找大叶子，还是去洞里找化石？'],
 results:['大叶子一摇，龙妈妈看见我们啦！','化石上的花纹，跟龙妈妈窝前的一模一样！'],
 chapters:[
  ['脚印湾',18,53,'沙滩上有一行脚印，正朝着高山走。',[
   hear('dino','听一听，哪位朋友来了？'),sign('山','高山','找一找，高山的山。'),shape(3,'路标')]],
  ['溪上石桥',40,64,'水滴从桥上落下来，小脚印过桥了。',[
   join('桥','石桥','拼好桥上的路牌。'),pair('bridge','听声音，找到通往对岸的路。'),bridgeLights]],
  ['露珠泉',32,27,'大蕨叶卷起了边，里面藏着一口水。',[
   sign('水','喝水','找到喝水的标记。'),hear('fern'),drops]],
  ['化石洞',75,31,'石头上有个小圈圈，越绕越大。',[
   hear('fossil'),join('石','石头'),['pack','sub',4,1,'四块石头，搬走一块，还剩几块？','石头']]],
  ['苹果园',76,71,'秋天的苹果熟了，摘些带回窝吧。',[
   sign('秋','秋天'),pair('basket','把装水果的东西找出来。'),apples(4)]],
  ['暖暖窝',47,80,'木头围成的窝里还有一颗蛋，给它点亮小夜灯吧。',[
   pair('egg'),join('木','木头'),sixLights]]
 ],
 ways:[['dino','跟着小龙','点点脚印，陪恐龙宝宝往前走。'],['frog','跟着青蛙','点点荷叶，跟小青蛙一起跳。']],
 use:[['fern','摇摇大叶子','点一点大叶子，摇给龙妈妈看。'],['fossil','对对花纹','碰一碰化石，找找一样的花纹。']],
 trail:['dino','drop','fern','fossil','apple','egg'],
 search:['','接住水滴','摸摸大蕨叶','找找螺纹化石','摘个小苹果',''],
 move:['踩脚印','跳荷叶','带上大蕨叶','带上螺纹化石','把苹果送回窝'],final:['龙妈妈看见你啦！','找到暖暖窝啦！'],
 friend:['fern','fossil'],goal:'dino',treasure:'dino',
 points:[[48,46],[39,56],[60,47],[38,55],[64,52],[50,45]],focus:[26,50,53,48,50,62]
};
const city={
 id:'city',title:'未来机械城',icon:'clock',prize:'小花钟',token:'robot',clues:['gear','switch'],
 objects:{灯:'star',箱子:'box',齿轮:'gear',螺丝:'screw'},
 opening:'大花钟停了！请机器人帮忙，还是开小卡车去修？',
 closing:'花钟又走起来了。滴答，滴答，早上好！',
 fact:'两个齿轮的齿咬在一起，一个往这边转，另一个就往那边转。',
 choice:['先找齿轮','先找开关','铜齿轮','蓝开关','先去工坊找齿轮，还是去找蓝开关？'],
 results:['铜齿轮一转，花钟的花瓣就打开了！','蓝开关一亮，花钟上的小灯排成了一圈！'],
 chapters:[
  ['机械城门',19,66,'机器人指指方屏幕，里面有一朵没开的花。',[
   sign('门','开门','找到入口的标记。'),hear('robot','请这位朋友来帮忙。'),shape(4,'屏幕','数数方形屏幕有几条边。')]],
  ['分拣台',38,49,'箱子滑过来啦。把积木和工具分开吧。',[
   pair('box'),join('木','积木'),boxes]],
  ['齿轮工坊',25,22,'汽车里的大齿轮，带着小齿轮一起转。',[
   hear('gear','找到会转动的零件。'),sign('车','汽车'),spareGears]],
  ['开关室',70,25,'小手轻轻一按，蓝色的开关亮了。',[
   join('手','小手','伸出小手来帮忙。'),pair('switch'),fiveLights]],
  ['空中停机坪',83,58,'无人机飞过天桥，把螺丝送上钟楼。',[
   sign('桥','大桥'),hear('drone'),['pack','add',2,3,'两颗螺丝，再放三颗，一共几颗？','螺丝',0]]],
  ['花钟广场',53,79,'花钟在舞台上，挂好彩灯，等它报时吧。',[
   hear('clock'),join('花','开花'),stageLights]]
 ],
 ways:[['robot','叫机器人','请机器人沿着蓝色按钮走。'],['truck','开小卡车','开动小卡车，沿路收好螺丝。']],
 use:[['gear','转动齿轮','点一点铜齿轮，带动花钟的指针。'],['switch','按下开关','按一下蓝开关，给花钟送去亮光。']],
 trail:['robot','box','gear','switch','drone','clock'],
 search:['','接住工具箱','转一转铜齿轮','按蓝开关','请无人机起飞',''],
 move:['按亮按钮','收好螺丝','装好铜齿轮','带上蓝开关','送工具上钟楼'],final:['花瓣打开啦！','彩灯亮起来啦！'],
 friend:['gear','switch'],goal:'clock',treasure:'clock',
 points:[[50,49],[33,59],[60,50],[37,47],[64,42],[51,52]],focus:[50,50,61,54,42,48]
};
const train={
 id:'train',title:'星空列车',icon:'ticket',prize:'月亮车票',token:'train',clues:['star','crystal'],
 objects:{灯:'star',苹果:'apple',车票:'ticket',晶石:'crystal'},
 opening:'小星星要回月亮站。开火车去，还是跟猫头鹰飞？',
 closing:'车门打开了。小星星钻进了月亮的怀里。',
 fact:'月亮自己不会发光，我们看到的是它反射的太阳光。',
 choice:['先去观星','先过隧道','星光','紫水晶','先去车厢看星光，还是去隧道找水晶？'],
 results:['星光连成一条路，列车开到了月亮站。','水晶映出弯弯的月亮，列车到站啦！'],
 chapters:[
  ['星光站台',16,59,'呜，火车进站了！小星星坐在窗边。',[
   join('火','火车'),hear('train'),shape(4,'车窗')]],
  ['检票口',32,32,'有张车票从门口飘过来，接住它吧。',[
   pair('ticket'),sign('门','门口'),['pack','sub',5,2,'五张车票，收走两张，还剩几张？','车票']]],
  ['观星车厢',53,18,'抬头看，一闪一闪的光落在车顶上。',[
   join('星','星空','点亮窗外的星空。'),hear('star'),lamps(5,2,'五盏星星灯，亮了两盏，还差几盏？')]],
  ['星光隧道',82,41,'隧道里的紫水晶，把石壁照亮了。',[
   hear('tunnel'),sign('石','宝石','点亮宝石的石。'),['pack','add',2,3,'两颗晶石，再添三颗，装进盒子。','晶石',0]]],
  ['苹果餐车',69,72,'面包师要烤苹果派，快把水果送过去。',[
   sign('水','水果','找到水果的水。'),pair('baker'),apples(3,'把红苹果收起来。')]],
  ['月亮车站',34,77,'窗外的白云散开啦，月亮在向我们招手。',[
   pair('moon'),join('云','白云'),sixLights]]
 ],
 ways:[['train','开火车','点亮信号灯，让火车开进星空。'],['owl','跟着猫头鹰','跟着猫头鹰，飞过金色的小星星。']],
 use:[['star','连起星光','点一点星光，给列车带路。'],['crystal','照出月亮','碰一碰紫水晶，看看月亮在哪里。']],
 trail:['train','ticket','star','crystal','apple','moon'],
 search:['','接住车票','接住星光','摸摸紫水晶','摘下小苹果',''],
 move:['点亮信号灯','掠过星星','带上星光','送出紫水晶','给面包师送苹果'],final:['星光铺好路啦！','月亮来接你啦！'],
 friend:['star','crystal'],goal:'moon',treasure:'moon',
 points:[[50,48],[62,48],[36,43],[59,52],[38,62],[56,45]],focus:[62,50,51,50,49,48]
};
const sky={
 id:'sky',title:'天空浮岛',icon:'kite',prize:'彩虹风筝',token:'feather',clues:['island','bubble'],
 objects:{灯:'star',水滴:'drop',羽毛:'feather'},
 opening:'一根羽毛飘下来了。乘风筝，还是跟猫头鹰去找鸟巢？',
 closing:'小鸟把羽毛铺在窝里，软绵绵的。',
 fact:'有些鸟会把羽毛铺在巢里，给小鸟保暖。',
 choice:['先上风车山','先去彩虹花园','小风车','雨泡泡','先去山上转风车，还是去花园接泡泡？'],
 results:['小风车送来一阵风，羽毛飞回了鸟巢。','雨泡泡托着羽毛，轻轻落在鸟巢里。'],
 chapters:[
  ['风筝岛',19,65,'风筝飞过三角旗，岛上的风好舒服。',[
   hear('kite'),sign('风','微风'),shape(3,'小旗')]],
  ['白云吊桥',42,49,'一朵白云停在桥上，碰一碰它吧。',[
   join('云','云朵'),hear('cloud'),bridgeLights]],
  ['风车山',32,20,'小岛上的风车转起来，把叶子上的水滴吹跑了。',[
   pair('island'),join('车','风车'),collectWater]],
  ['彩虹花园',76,32,'春雨落到花瓣上，冒出透明的小泡泡。',[
   sign('春','春雨'),hear('rain'),['pack','add',3,2,'一共要五滴水，已经有三滴了。','水滴']]],
  ['梯子树屋',81,70,'爬上梯子，树屋的木板上还有几根羽毛。',[
   pair('ladder'),sign('木','木板'),['pack','sub',6,2,'六根羽毛，飞走两根，还剩几根？','羽毛']]],
  ['云顶鸟巢',48,76,'小鸟探出脑袋，窝边的灯一闪一闪。',[
   join('鸟','小鸟'),pair('nest'),fiveLights]]
 ],
 ways:[['kite','乘风筝','拉一拉风筝，穿过白云。'],['owl','跟着猫头鹰','拍拍翅膀，跟着羽毛飞。']],
 use:[['pinwheel','转小风车','转动小风车，给羽毛送一阵风。'],['bubble','托起羽毛','点一点泡泡，让它托起羽毛。']],
 trail:['kite','cloud','pinwheel','bubble','ladder','nest'],
 search:['','碰一碰白云','转一转风车','接住小泡泡','拉一下梯子',''],
 move:['穿过白云','追着羽毛飞','带上小风车','托起泡泡','把梯子送上去'],final:['风把羽毛送到啦！','泡泡轻轻落下啦！'],
 friend:['pinwheel','bubble'],goal:'feather',treasure:'nest',
 points:[[53,46],[38,46],[62,45],[33,54],[59,59],[52,49]],focus:[46,50,56,50,50,50]
};
const ice={
 id:'ice',title:'极地研究站',icon:'scarf',prize:'红围巾',token:'penguin',clues:['ice','sled'],
 objects:{灯:'star',箱子:'box',水滴:'drop',冰块:'ice'},
 opening:'小企鹅的围巾飞走了！坐雪橇去追，还是跟着企鹅走？',
 closing:'围巾围好啦！小企鹅摇摇摆摆，和大家一起看极光。',
 fact:'企鹅有密密的羽毛，真的企鹅不需要戴围巾。',
 choice:['先去蓝冰洞','先去滑道','蓝冰晶','小雪橇','先去冰洞找冰晶，还是去滑道找雪橇？'],
 results:['蓝冰晶照亮了路，小企鹅接到了红围巾。','雪橇稳稳停下，把红围巾送到了小企鹅身边。'],
 chapters:[
  ['雪地站',16,52,'冬天的雪落在屋顶上。看，那儿有一小截红色！',[
   sign('冬','冬雪'),hear('snow'),shape(3,'屋顶','数数门顶的三角形，有几条边？')]],
  ['装备间',37,70,'原来围巾挂在手套旁，把它装进箱子吧。',[
   pair('scarf'),join('手','手套','找到这双手套的名字。'),boxes]],
  ['蓝冰洞',27,29,'蓝冰洞里，一块冰上有朵小雪花。',[
   hear('ice'),sign('花','雪花'),['pack','add',2,2,'盒里有两块冰，再装两块，一共有几块？','冰块',0]]],
  ['雪橇滑道',72,21,'小雪橇从雪山滑下来，到站了。',[
   join('山','雪山'),pair('sled'),fiveLights]],
  ['观鲸窗',80,54,'大鲸浮上海面，喷起高高的水花。',[
   sign('水','海水','找出海水的水。'),hear('whale','听名字，找一找窗外的大朋友。'),collectWater]],
  ['极光湾',49,81,'天上飘着彩色的光，小企鹅就在下面。',[
   pair('penguin'),join('星','星空','点亮窗外的星空。'),sixLights]]
 ],
 ways:[['sled','坐雪橇','点点雪花，坐着雪橇滑过去。'],['penguin','跟着企鹅','左右摇一摇，跟着小脚印走。']],
 use:[['ice','照亮小路','点点蓝冰晶，照亮送围巾的路。'],['sled','送红围巾','推一推雪橇，送围巾给小企鹅。']],
 trail:['penguin','scarf','ice','sled','whale','penguin'],
 search:['','取下红围巾','碰一碰蓝冰晶','推推小雪橇','看看大鲸',''],
 move:['沿雪花滑行','跟着脚印走','送出蓝冰晶','带上小雪橇','跟大鲸打招呼'],final:['冰晶照亮了路！','围巾送到啦！'],
 friend:['ice','sled'],goal:'warmPenguin',treasure:'warmPenguin',
 points:[[48,45],[63,56],[37,58],[62,56],[38,46],[51,43]],focus:[48,52,51,50,58,25]
};
const valley={
 id:'valley',title:'巨兽沉睡谷',icon:'music',prize:'晚安小曲',token:'owl',clues:['drum','guitar'],
 objects:{灯:'star',水滴:'drop',苹果:'apple',小鼓:'drum'},
 opening:'长耳巨兽想听摇篮曲。跟小狐狸走，还是跟萤火虫飞？',
 closing:'长耳朵轻轻动了一下。晚安，毛茸茸的大朋友。',
 fact:'萤火虫能自己发光，有的萤火虫会用闪光互相打招呼。',
 choice:['先去鼓林','先去琴弦瀑布','蘑菇鼓','小吉他','先去敲蘑菇鼓，还是去弹小吉他？'],
 results:['咚，咚，轻轻的鼓声陪着巨兽做了个好梦。','吉他的声音像小溪，巨兽在梦里笑了。'],
 chapters:[
  ['长耳谷',18,58,'夏天的树林里，露出两只像山峰一样的长耳朵。',[
   hear('forest'),sign('夏','夏天'),shape(3,'山峰')]],
  ['萤火木桥',38,36,'萤火虫一闪一闪，给木桥点上了灯。',[
   join('桥','木桥','拼好桥上的路牌。'),hear('bug'),bridgeLights]],
  ['蘑菇鼓林',28,75,'小兔子把鼓藏在蘑菇下面。你听！',[
   hear('drum','谁能发出咚咚声？'),join('手','拍手','拼好这两个字，一起拍手。'),['pack','sub',5,2,'五面小鼓，搬走两面，还剩几面？','小鼓']]],
  ['琴弦瀑布',72,22,'水滴跳过琴弦，落进水桶。叮咚，叮咚。',[
   sign('水','水桶'),pair('guitar'),drops]],
  ['猫头鹰树洞',81,59,'猫头鹰要唱歌啦，先给它送点水果。',[
   hear('owl','请这位小伙伴帮忙。'),sign('鸟','飞鸟'),apples(5,'把所有红苹果收起来。')]],
  ['星夜花床',48,81,'花朵围成了小舞台。点亮最后几盏灯吧。',[
   join('花','花朵'),pair('music'),stageLights]]
 ],
 ways:[['fox','跟着狐狸','跟着小狐狸，轻轻跳过小蘑菇。'],['bug','跟萤火虫','点一点小灯，陪萤火虫飞。']],
 use:[['drum','轻轻敲鼓','轻轻点一下鼓，给巨兽送个好梦。'],['guitar','轻轻弹琴','轻轻拨一下琴弦，给巨兽送个好梦。']],
 trail:['fox','bug','drum','guitar','owl','sleepy'],
 search:['','碰碰萤火虫','轻轻敲鼓','轻轻拨弦','和猫头鹰招手',''],
 move:['跳过小蘑菇','点亮小灯','带上蘑菇鼓','带上小吉他','陪猫头鹰出发'],final:['鼓声送来了好梦！','巨兽做了个甜梦！'],
 friend:['drum','guitar'],goal:'sleepy',treasure:'sleepy',
 points:[[47,44],[38,47],[59,60],[36,57],[63,47],[48,53]],focus:[55,50,54,49,52,50]
};

// Keep presentation fields out of the lesson and transport objects.
export const frontierWorlds=[];
export const frontierFilms={},frontierDemos={},frontierScripts={};
for(const entry of [dino,city,train,sky,ice,valley]){
 const {ways,use,trail,search,move,final,friend,goal,treasure,points,focus,...world}=entry;
 const {id,opening,chapters,results,choice}=world;
 frontierWorlds.push(world);
 frontierFilms[id]={ask:opening,ways,trail,peek:chapters.map(c=>c[3]),use,resolve:results};
 frontierDemos[id]=['点一点发光的地方。','你找到了！'];
 frontierScripts[id]={
  search,move,final,friend,goal,treasure,points,focus,discover:trail,
  left:[friend[0],choice[0]],right:[friend[1],choice[1]]
 };
}
