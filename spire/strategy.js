export const roles={defect:{name:'机堡',en:'THE DEFECT',symbol:'◉',paths:['球组集中','状态转化','零费回收'],intro:'用冰霜守住启动回合，再决定靠充能球持续输出、状态转化爆发，还是零费牌反复回收。'},necrobinder:{name:'亡灵契约师',en:'THE NECROBINDER',symbol:'✦',paths:['奥斯提','灾厄','灵魂循环','虚无'],intro:'用召唤、虚弱或即时伤害稳定前期，再按手里的兑现牌选择奥斯提、灾厄、灵魂或虚无。'}};
export const kinds=['核心卡','共用卡','条件卡','稀缺卡','基础牌'];
export const types={attack:'攻击',skill:'技能',power:'能力'};
export const rarities={basic:'基础',common:'普通',uncommon:'罕见',rare:'稀有',ancient:'古代'};
export const main='v0.107.1';
export const sources={steam:'https://steamcommunity.com/app/2868840/allnews',wiki:'https://spire2.wanwiki.com/zh-CN/cards',data:'https://www.spirebuilds.com/database'};
export const patches=[
 ['2026-11-12','官方预告','主线计划同步 v0.111.0 的内容与平衡。下一批实验内容先进入测试分支，实际发布时间以公告为准。'],
 ['2026-08-14','测试 v0.111.0','超能光束改为 24（30）点群伤、仅本回合失去 3 集中；雷霆伤害升至 8（11），空值虚弱降至 1（2），同步每种球的集中降至 1（2）。厄运之衣格挡升至 3（4），大限已至移除消耗。'],
 ['2026-06-19','主线 v0.107.1','第二次大型更新。加入图鉴与 Steam 创意工坊，第三幕首领名单调整。本站卡牌资料与默认构筑均采用这一主线口径。']
];
// 流派编号从 1 开始。分组、优先级、时机、搭配、替代、跳过条件独立维护。
const raw=`
defend-defect|1|4|—|基础格挡，等优质防御到位再删。|glacier|leap|防御薄时不要急着删第二张。
dualcast|1|4|—|优先用来兑现黑暗或等离子，别只看即时闪电伤害。|darkness|multi-cast|栏位为空时无收益。
strike-defect|3|4|—|过渡输出，有优质攻击后优先删。|beam-cell|ball-lightning|第一幕缺伤害时留到补足。
zap|1|4|—|球组缺低费生成时可考虑先升级。|dualcast|ball-lightning|零费回收牌够用时可把升级留给关键能力。
ball-lightning|1|1|A|第一幕单体输出与铺球兼顾。|dualcast|focused-strike|闪电生成已过量、缺格挡时。
barrage|1|2|B|稳定维持多栏有球时是便宜的单体输出。|capacitor|ball-lightning|空栏多或需要一轮启动时。
beam-cell|3|1|A|低成本易伤，适合有即时攻击的牌组。|sunder|go-for-the-eyes|主要靠球伤害且没有回收收益时。
boost-away|2|1|A|零费急救格挡，同时产状态。|smokestack|boot-sequence|长战抽牌紧张、没有消化晕眩的办法时。
charge-battery|1|1|A|用格挡把能量挪到下回合，给慢能力腾费用。|echo-form|leap|下回合常缺牌而非能量时可减优先。
claw|3|0|B|已有回收与多次出牌手段，再开始抓第一张。|feral|beam-cell|只有一张爪且抽牌回收弱时。
cold-snap|1|1|A|第一幕把攻击和防御压进同一卡位。|defragment|coolheaded|现有冰霜够用、缺爆发时。
compile-driver|13|2|A|能常驻两种以上球时补出牌速度。|rainbow|skim|多数回合只有同一种球时。
coolheaded|1|0|S|冰霜底座与抽牌，升级后更适合长战。|defragment|cold-snap|牌组主打即时伤害且急缺第一轮输出时可后抓。
focused-strike|1|1|A|早期单体补伤，球组成熟后用在要激发的回合。|dualcast|ball-lightning|已有充分启动和前置伤害时。
go-for-the-eyes|3|1|A|预判攻击意图压伤，适合零费回收。|all-for-one|boot-sequence|敌人强化回合抽到时收益小。
gunk-up|2|1|A|第一幕补即时伤害，顺手点火状态体系。|smokestack|ball-lightning|连打长战又无法处理黏液时。
hologram|13|1|S|把关键格挡、过牌或能量牌移到同一回合。|turbo|reboot|弃牌堆经常没目标时先抓实卡。
hotfix|1|2|B|在集中生成或激发的爆发回合使用。|shatter|focused-strike|球量少或打完不能利用集中时。
leap|1|1|A|最直接补当回合格挡。|charge-battery|boost-away|冰霜启动已稳，抽到只是重复防御时。
lightning-rod|1|2|B|低损耗地安排后续闪电，长战价值更高。|thunder|cold-snap|眼下需要清小怪或高额格挡时。
momentum-strike|3|1|A|第一轮够打击杀线，之后加入零费池。|all-for-one|beam-cell|短战第一轮打不出或攻击已经溢出时。
sweeping-beam|12|1|A|第一幕处理多怪，后期至少还能换牌。|beam-cell|hyperbeam|群伤已经充足又缺单体斩杀时。
turbo|23|1|A|启动回响或给陨石凑费用。|hologram|supercritical|无抽牌且常抽到虚空卡手时。
uproar|3|2|B|攻击池中有高费用强攻击，且能承受随机目标。|meteor-strike|sunder|牌库攻击多数是打击或必须定向击杀时。
boot-sequence|123|1|A|开局先挡伤害，为能力部署争取回合。|echo-form|boost-away|首手已拥挤或首轮常无攻击压力时。
bulk-up|3|2|C|非球组有高频攻击和基础格挡时考虑转向。|claw|defragment|冰霜与集中是防御底座时。
capacitor|1|0|A|球源足、想保存冰霜与集中长线收益。|glacier|modded|急需频繁激发，或填不满现有栏位时。
chaos|1|2|B|升级后能提高混合球数量，支持多球种。|coolant|rainbow|需要精确安排下一颗球时。
chill|1|1|A|多敌战首轮快速建立冰霜。|defragment|coolheaded|主要瓶颈是单体短战时。
compact|2|0|A|手里经常同时有状态牌，能把废抽转成燃料。|gunk-up|iteration|状态稀少或状态先离手时。
darkness|1|0|A|缺少长战单体爆发时养黑暗再激发。|dualcast|shadow-shield|目标分散且经常把黑暗提前挤出时。
double-energy|13|2|B|高能量回合先处理费用顺序，再翻倍。|turbo|supercritical|三费打出后无过牌或没高价值终端时。
feral|3|0|A|回收值得重复的零费攻击，而非只凑爪击数量。|claw|all-for-one|没有强零费攻击，或攻击型零费太少。
fight-through|2|1|B|第一幕高额格挡，状态流可把伤口转收益。|compact|leap|长战伤口挤压抽牌且没有转化时。
ftl|3|1|A|开回合优先打，低费推进牌序。|all-for-one|beam-cell|首手必须先打多张启动牌时价值下降。
fusion|1|2|B|提前布局等离子，用激发解决爆发费用。|dualcast|turbo|槽位拥挤且急缺防御或输出时。
glacier|1|0|S|补即时格挡并一次铺两冰霜，球组防守枢纽。|defragment|cold-snap|两费挤掉必要斩杀且已有充足冰霜时。
glasswork|1|1|A|需要边挡边打群怪，尤其多敌战。|spinner|sweeping-beam|要稳定冰霜或黑暗位置时慎加。
hailstorm|1|0|A|有冰霜时用低成本持续补群伤。|coolheaded|sweeping-beam|无法稳定留住冰霜时。
iteration|2|0|A|稳定产状态的牌组减轻废抽。|gunk-up|skim|只有偶发状态，先别拿第二张。
loop|1|0|A|留住要触发的黑暗、冰霜或等离子。|darkness|coolant|球位失控、常触发无用球时。
null|1|1|A|单体压伤并建立黑暗收尾。|dualcast|shadow-shield|两费卡过多或已经有稳定虚弱时。
overclock|23|1|A|零费抢节奏，尽量在灼伤抽回来前结束战斗。|compact|skim|Boss 长战没有状态处理手段时不宜叠。
refract|1|2|B|有额外能量、需要玻璃群伤与即时单体伤害。|turbo|glasswork|能量紧、格挡跟不上时。
rocket-punch|2|0|S|能稳定产状态时变成免费攻击兼过牌。|boost-away|gunk-up|不能持续降费、两费曲线拥挤时。
scavenge|2|2|B|有状态、诅咒或低价值牌可清理，并能利用下回合能量。|echo-form|charge-battery|眼下伤害压力大、手上没合适消耗目标。
scrape|3|0|A|零费密度高且能接受把高费牌推迟一轮。|all-for-one|skim|容易丢掉未部署的关键能力时。
shadow-shield|1|1|A|守住爆发回合并埋下黑暗输出。|dualcast|glacier|两费卡太多或急需群伤。
skim|123|1|A|费用充足时最直接找关键牌。|turbo|coolheaded|手里牌本来就打不完时。
smokestack|2|0|S|多张产状态牌时，把副作用变成即时群伤。|gunk-up|sweeping-beam|还没产状态，或现阶段缺即时防御。
storm|1|2|B|能力密度高才有持续闪电产量。|subroutine|ball-lightning|能力少或先要保住冰霜时。
subroutine|13|0|A|多能力局把部署变成能源引擎。|storm|turbo|能力太少，抽到后没有后续回报。
sunder|3|1|A|第一幕强即时输出，瞄准能击杀的目标回费。|beam-cell|ball-lightning|难进斩杀线且无额外能量时。
synchronize|1|2|B|在多个球种与大规模激发同回合兑现。|rainbow|hotfix|球种单一、当前回合不能有效激发时。
synthesis|13|2|A|费用高的能力值得用它过桥。|echo-form|turbo|缺目标或常出现出牌顺序错位时。
tempest|1|2|B|闪电激发流在富余能量回合兑现。|thunder|ball-lightning|必须保存冰霜、无足够余费时。
tesla-coil|13|0|A|多闪电在场时做定向补刀。|capacitor|beam-cell|常驻冰霜或黑暗为主时。
thunder|1|0|A|需要持续生成与激发闪电，减少慢能力堆叠。|tempest|hailstorm|仅把闪电留作被动输出时。
white-noise|13|2|B|可容许随机性，或能触发能力联动。|subroutine|synthesis|下一战需要可预期格挡时。
adaptive-strike|3|3|A|两费即时伤害，回合循环后给零费回收高质量目标。|all-for-one|momentum-strike|牌组太厚，战斗常在第一轮结束。
all-for-one|3|3|S|已有多张有价值的零费，注意看弃牌堆。|adaptive-strike|hologram|零费主要是一次性消耗牌时。
buffer|123|3|A|对抗单次大击，先用格挡挡小伤害。|echo-form|boot-sequence|连续小伤害频繁且缺其他防御。
consuming-shadow|1|3|A|持续养黑暗并自动释放，适合球序可控的长战。|darkness|loop|自动激发会把要保留的冰霜挤掉时。
coolant|1|3|A|有两到三种常驻球再用它提供起手防御。|rainbow|glacier|主要满栏同种球时。
creative-ai|1|3|C|稳住三费启动后，为特别长的战斗补能力资源。|subroutine|machine-learning|已经有成长终端或启动太慢。
defragment|1|3|S|冰霜加闪电的长期效率核心，通常值得先升。|glacier|loop|没有能利用集中的球，或下一战会被即时伤害压垮。
echo-form|123|3|S|能支付三费并守住首轮时，复制关键牌提高上限。|turbo|signal-boost|三费虚无启动会造成致命掉血时。
flak-cannon|2|3|A|大量状态存量时清垃圾并爆发。|gunk-up|smokestack|敌人多而必须定点，或状态牌数量太少。
genetic-algorithm|123|3|A|第一幕拿更容易养大，安全回合尽量打出。|echo-form|leap|第三幕已缺即时防御，来不及成长。
helix-drill|3|3|A|有能量爆发或频繁回收时吃满多段伤害。|turbo|momentum-strike|低费用回合且没有额外能量时。
hyperbeam|23|3|A|主线适合非球组清场，也可作球组终结。|sunder|sweeping-beam|依赖集中打长战且无法收尾时。
ice-lance|1|3|A|费用允许时一次补足单体伤害和冰霜。|turbo|glacier|三费挤掉必须打的其他牌时。
machine-learning|123|3|A|长期手牌跟不上能量时增加每回合选择。|turbo|skim|第一回合已经缺战斗牌，升级固有要谨慎。
meteor-strike|1|3|B|确认有可复现的五费方案，再吃等离子连锁。|double-energy|fusion|只有孤立一张加能牌且无法同时到手。
modded|1|3|A|低启动成本扩栏并过牌，适合长期留球。|glacier|capacitor|频繁循环同一张且越来越难支付时。
multi-cast|1|3|A|保留黑暗或等离子后集中兑现。|darkness|dualcast|球序不稳或经常没有剩余能量。
rainbow|1|3|A|快速铺三种球，打开同步与冷却剂。|synchronize|chaos|必须维持特定球序，或只有一个费用窗口。
reboot|123|3|A|零费重找关键牌，先花掉手上可用资源。|turbo|skim|高价值牌已在手上且洗回反而拖延时。
shatter|1|3|S|满球时把全部球转成同回合收益。|glacier|multi-cast|激发后无法重建防御，且本回合不能击杀时。
signal-boost|13|3|A|复制关键集中或引擎能力。|defragment|echo-form|缺少值得复制的能力或总凑不到同轮。
spinner|1|3|A|持续玻璃能补群伤，注意球序被挤。|glasswork|hailstorm|必须守住冰霜和黑暗位置时。
supercritical|123|3|S|一次免费抬高能量上限，留给高价值启动或斩杀。|echo-form|turbo|抽牌少、常有能量花不完时优先修抽牌。
trash-to-treasure|2|3|S|状态转球桥梁，可和冰霜防守混搭。|boost-away|smokestack|几乎不产状态或球序要求极严格时。
voltaic|1|3|A|闪电已大量生成时爆发；升级与能量决定出手窗口。|thunder|tempest|很少产闪电或要保护冰霜。
biased-cognition|1|3|A|古代来源；短战用集中爆发，长战考虑负面抵消。|glacier|defragment|Boss 早期会拖到集中转负时。
quadcast|1|3|A|古代来源；准备好黑暗或等离子再打。|darkness|dualcast|球位经常不可控时。
bodyguard|1|4|—|召唤能续奥斯提的命，也能安排出击伤害。|unleash|afterlife|召唤密度很高后再考虑删。
defend-necrobinder|1|4|—|奥斯提体系成形前保留基本格挡。|bodyguard|grave-warden|已有足够直接格挡与减伤后可删。
strike-necrobinder|1|4|—|前期补刀，攻击齐全后优先移除。|fear|defile|首幕输出未达标前先留。
unleash|1|4|—|先抬奥斯提生命再出击，争取第一幕击杀线。|afterlife|poke|奥斯提死亡且本回合叫不回来时。
afterlife|1|0|A|首幕可作为防御和出击增伤，安全回合先召唤。|unleash|spur|单场需要反复召唤时，注意它会消耗。
blight-strike|2|0|S|一张牌兼顾即时伤害与灾厄阈值。|deaths-door|scourge|敌人格挡很厚、实际伤害很低时。
defile|4|1|A|第一幕高伤过渡，也给虚无体系计数。|veilpiercer|fear|长战缺可循环伤害，或容易没费用打出。
defy|24|1|A|用一张牌同时给格挡与虚弱。|sleight-of-flesh|enfeebling-touch|遇到关键攻击回合无法支付时慎叠。
drain-power|34|1|A|首幕要打伤害时过渡，适合经常洗牌的长战。|capture-spirit|reave|战斗通常在第一次洗牌前结束时。
fear|24|1|A|把易伤和前置伤害压在一费，先打再接高伤。|reap|defile|几乎只靠灾厄或失去生命类效果输出时。
flatten|1|0|A|同轮稳定打奥斯提攻击时省费。|poke|unleash|奥斯提常倒地，或没有便宜先手攻击。
graveblast|34|1|S|一费找回当轮最需要的牌，短牌组更好预测。|invoke|dredge|弃牌堆还没目标或回收后没费用。
grave-warden|3|1|A|补当轮格挡，再给之后的回合埋灵魂。|death-march|defy|缺前置伤害，或者已堆太多同职能格挡。
invoke|13|1|S|当前轮能安全支付时，把费用送到爆发轮。|bury|wisp|眼下必须把每点能量用于活命时。
negative-pulse|2|0|A|多人敌战铺灾厄，兼顾过渡格挡。|deaths-door|sow|目标需要立刻打死、无法等回合末时。
poke|1|1|A|零费触发奥斯提联动并补刀。|rattle|fetch|召唤来源太少且奥斯提不稳定存活。
pull-aggro|1|1|A|需要同时补奥斯提血量和即时格挡。|unleash|afterlife|两费曲线拥挤，或低费防御已足够时。
reap|34|2|B|留到有费用、易伤或可击杀的回合。|invoke|defile|常需三费全防，或牌组已有多个高费攻击。
reave|3|0|A|用首幕直接伤害铺中期过牌。|haunt|grave-warden|已有很多灵魂生产但无能量兑现时。
scourge|2|0|A|单体灾厄兼抽牌，容易配死亡之门。|deaths-door|blight-strike|急需即时打断某个敌人的行动时。
sculpting-strike|4|2|B|把低质手牌变虚无，也可把强牌变成可减费目标。|veilpiercer|defile|长战仍需循环该目标，或当回合打不出目标。
snap|1|2|B|保留关键防牌或爆发牌，改善时点。|flatten|poke|手牌全是低价值卡，或没有奥斯提。
sow|23|1|A|第一幕缺群伤可先抓，保留到合适回合再出手。|fear|negative-pulse|单体 Boss 缺持续伤害而群伤已足时。
wisp|34|1|A|免费提供启动能量，升级后可保留到关键轮。|demesne|invoke|常出现能量溢出又缺抽牌时。
bone-shards|1|0|A|奥斯提血量低时换群伤和格挡，留好复召。|afterlife|sow|奥斯提血量很高且之后仍依赖它时。
borrowed-time|3|2|B|要支付一到两张大牌的回合，用它跨费用线。|bury|invoke|主要靠多张低费牌连打时。
bury|34|2|A|有确定加能时对第一幕精英或厚血敌人打爆发。|invoke|reap|四费无法稳定获得，或只缺群伤时。
calcify|1|0|S|低费奥斯提攻击足时，每回合把增伤转成多段。|rattle|sic-em|奥斯提攻击数量太少，首幕需要即时伤害。
capture-spirit|3|0|A|Boss 长战大量埋灵魂，启动需要时间。|haunt|reave|战斗急需击杀，或灵魂已过多。
cleanse|14|1|A|召唤同时清除牌库杂质，越早越利于循环。|unleash|seance|抽牌堆都是关键牌且没有合适消耗目标。
countdown|2|0|B|长战让灾厄每回合滚动，单敌更可靠。|no-escape|scourge|多目标必须定向优先击杀时。
danse-macabre|13|2|B|稳定打高费牌时把输出回合变成防守回合。|delay|deaths-door|主要使用零一费牌时。
deathbringer|2|0|S|群体灾厄与虚弱同时处理多敌压力。|shroud|negative-pulse|高费卡过密，或必须即时斩杀时。
deaths-door|2|0|S|先施加灾厄，再把一费变高格挡。|negative-pulse|defy|灾厄来源不足、常在同一轮抽不到。
death-march|3|0|S|打出灵魂后再出死亡行军，单体爆发很集中。|capture-spirit|reave|过牌只靠回合初抽牌，或无余费出手。
debilitate|24|2|A|多虚弱易伤的牌组可把它作为攻防放大器。|putrefy|fear|几乎没有持续易伤或虚弱时。
delay|3|1|B|用当前格挡换下回合启动预算。|bury|invoke|两费格挡不够顶过当轮时。
dirge|13|0|S|把空余能量转成奥斯提血量和后续抽牌。|invoke|capture-spirit|本轮必须即时清场，不能留资源到下轮。
dredge|34|0|A|从弃牌堆拉出多个关键部件，升级保留好等窗口。|invoke|graveblast|大部分目标仍在抽牌堆或拉回没费用。
enfeebling-touch|4|1|A|压多段攻击，尤其关键爆发轮。|spirit-of-ash|defy|敌人当轮不攻击、虚无会让它白白消耗时。
fetch|13|0|A|零费触发奥斯提又推进牌序。|rattle|poke|奥斯提无法维持，或已塞太多低影响攻击。
friendship|23|0|S|长期加能，灾厄或奥斯提体系更容易承受力量代价。|deathbringer|invoke|依赖本体多段攻击且战斗太短时。
haunt|3|0|A|灵魂生成和抽到的速度都够时，抽牌变群战输出资源。|capture-spirit|soul-storm|灵魂生成少或需要定向即时击杀时。
high-five|1|0|A|群伤和群体易伤并用，后接其他攻击。|bone-shards|sow|没奥斯提或大部分伤害不吃易伤。
lethality|4|2|A|先打高伤攻击吃倍率，虚无还能服务后续计数。|reap|fear|首攻经常是低伤功能牌或主要靠非攻击。
melancholy|1|2|B|小怪频繁死亡或奥斯提能反复复召时降费。|bone-shards|grave-warden|单体 Boss 缺稳定触发。
no-escape|2|0|S|先把灾厄叠高，再放大单体阈值。|scourge|countdown|灾厄来源少，或主要缺群伤时。
pagestorm|4|0|S|虚无密度已高才把单次虚无变成长期抽牌。|parse|grave-warden|虚无牌少，或费用根本花不完时。
parse|34|0|A|付费换手牌，和刺破帷幕搭配更顺。|veilpiercer|dredge|经常抽到但没费用把抽出的牌打掉。
pull-from-below|4|0|S|虚无打过几张后变成高效单体多段。|veilpiercer|defile|虚无密度低或第一轮必须打足伤害。
putrefy|24|1|A|对高伤敌人先削弱，顺带给攻击开易伤。|sleight-of-flesh|defy|短小战斗第一轮就能击杀，或负面被抵消。
rattle|1|0|S|先打零费奥斯提攻击，再打猛晃。|fetch|flatten|没有稳定的同轮奥斯提攻击。
right-hand-hand|1|2|A|高费牌能反复捞回，适合配钙化。|calcify|poke|牌组几乎全零一费，难反复触发。
severance|3|0|A|需要即时过牌与长战灵魂储备时兼顾。|haunt|reave|两费后没有能源出后续牌或只缺格挡。
shroud|2|0|A|高频施加灾厄才有持续格挡；正式版每次 2（3）。|deathbringer|deaths-door|灾厄牌少，或牌组需要即时防守。
sic-em|1|0|A|同轮连打奥斯提攻击，边打边叠血量。|poke|afterlife|每轮只能打一次奥斯提攻击或目标快死。
sleight-of-flesh|24|0|A|高频施加不同负面状态时持续兑现。|putrefy|blight-strike|两费启动难、负面密度低或要立即斩杀。
spur|1|0|A|保留到低血或准备爆发，再召唤并治疗。|unleash|afterlife|总靠牺牲换格挡、用不上治疗部分。
veilpiercer|4|0|S|先打它再用高费虚无；尤其适合给领域减费。|demesne|parse|虚无大多已很低费或同轮难碰到目标。
banshees-cry|4|3|A|虚无密度高可把它用作中期群战终端。|pagestorm|sow|需要首轮清场，虚无打不够次数。
call-of-the-void|4|3|A|长期补虚无供给，给下游计数与抽牌。|pagestorm|parse|启动拥挤、随机牌打不完时慎升固有。
demesne|34|3|S|稳定长战牌权与费用，用刺破帷幕或加能安全部署。|veilpiercer|friendship|三费虚无使第一轮无法安全过渡。
devour-life|13|3|A|灵魂多、奥斯提能活，把过牌同时变召唤。|capture-spirit|afterlife|没有灵魂生产，或只缺即时格挡。
eidolon|34|3|C|可用极大的手牌换无实体，先确认余下牌库能战斗。|parse|enfeebling-touch|很难达到九张手牌或会消耗关键牌。
end-of-days|2|3|A|用末日降临把达标灾厄立即转成击杀。|negative-pulse|deathbringer|三费后仍到不了阈值或缺准备回合。
eradicate|3|3|A|保留作高能量单体终结，等对手易伤后兑现。|invoke|reap|常有费用紧张或缺群体处理。
hang|34|3|B|可以多次回收或复制时，单体长战增伤。|graveblast|death-march|短战或抽牌堆太厚，难重打。
misery|2|3|S|把主目标的灾厄与减益扩散给其他敌人。|no-escape|deathbringer|单敌战没有传播价值。
necro-mastery|1|3|A|能频繁召唤并让奥斯提承担伤害时形成群伤。|spur|bone-shards|奥斯提难保活、没余裕支付两费能力。
neurosurge|34|3|S|用于快速收尾或首轮关键启动，追踪自己灾厄与血线。|demesne|wisp|预计超长战且不能稳定保住生命阈值。
oblivion|23|3|S|先挂湮灭再打一串牌，最大化同轮灾厄。|capture-spirit|no-escape|通常每回合只能打两三张时。
reanimate|1|3|A|用大召唤一次把奥斯提变成伤害和血量缓冲。|unleash|spur|三费卡手或现有低费召唤已够。
reaper-form|2|3|A|持续打高质量攻击时，把伤害叠成灾厄。|blight-strike|countdown|偏纯技能灾厄或无法支付三费。
sacrifice|1|3|S|奥斯提低现血但高最大血时，换关键轮大量格挡。|reanimate|bone-shards|之后没有复召，或当轮奥斯提输出更重要。
seance|34|3|A|把牌库低质牌变灵魂，帮助长战收紧循环。|haunt|cleanse|怕丢关键牌，或本轮必须拿即时格挡。
sentry-mode|23|3|B|预计能打较久的多敌战，持续补群体输出。|invoke|sow|当前战斗需要当回合解场。
shared-fate|12|3|A|用本体力量换敌人永久降力量，多段 Boss 优先。|defy|enfeebling-touch|本体多段攻击是主输出，敌人又没多段。
soul-storm|3|3|A|灵魂已进消耗堆才兑现，适合长战单体终结。|capture-spirit|death-march|生成少、战斗节奏短时。
spirit-of-ash|4|3|S|虚无密度够时以出牌转格挡，和刺破帷幕连用。|veilpiercer|defy|虚无牌少或能量不支持连打时。
squeeze|1|3|B|奥斯提攻击密度高并有加能时用作大单体。|invoke|rattle|奥斯提不稳定、三费攻击已够多。
the-scythe|34|3|A|早拿早养，避免为了成长而承受额外伤害。|invoke|reap|已经进第三幕，或两费节奏不允许养。
times-up|2|3|A|主线会消耗。单体灾厄已高时把层数变成即时伤害。|no-escape|end-of-days|灾厄很低或已能靠回合末直接处决。
transfigure|34|3|A|复制高收益效果，事先算好加费后的出牌顺序。|invoke|dredge|费用紧或没有适合重放的牌。
undeath|34|3|A|短战零费挡伤，长战小心复制牌挤占手牌。|death-march|defy|输出慢又缺抽牌时容易污染循环。
forbidden-grimoire|34|3|A|特殊来源；安全支付时换永久删牌。|invoke|cleanse|眼前会因两费部署掉过多生命。
protector|1|3|A|特殊来源；按奥斯提最大生命值建立单体终端。|reanimate|unleash|召唤来源不足，奥斯提常无法行动。
`;
export const evaluations=Object.fromEntries(raw.trim().split('\n').map(line=>{
 const [id,path,kind,rank,when,pair,alt,skip]=line.split('|');
 return [id,{paths:[...path].map(x=>Number(x)-1),kind:Number(kind),rank,when,pair,alt,skip}];
}));
