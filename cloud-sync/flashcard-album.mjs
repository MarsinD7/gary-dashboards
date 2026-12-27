// Only server-defined names and known catalog IDs go into the private Notion album.
const wings = {builds:"积木工坊", monsters:"怪兽图鉴", cars:"冠军车库", gems:"矿洞珍宝"};
const names = {
  "rocket": "🚀 小火箭",
  "dino": "🦖 小恐龙",
  "castle": "🏰 小城堡",
  "steam-train": "🚂 蒸汽火车",
  "robot": "🤖 机械战甲",
  "fire-truck": "🚒 消防车",
  "ufo": "🛸 外星飞碟",
  "submarine": "🤿 深海潜艇",
  "volcano": "🌋 岩浆火山",
  "pirate-ship": "⛵ 海盗帆船",
  "treehouse": "🌳 森林树屋",
  "cake": "🎂 彩虹蛋糕",
  "penguin": "🐧 极地企鹅",
  "shark": "🦈 深海鲨鱼",
  "panda": "🐼 小熊猫",
  "minecart": "⛏️ 钻石矿车",
  "helicopter": "🚁 直升机",
  "lighthouse": "🗼 大灯塔",
  "snowman": "⛄ 小雪人",
  "whale": "🐳 大蓝鲸",
  "balloon": "🎈 热气球",
  "creeper": "🟩 河豚小炸弹",
  "slime": "🟢 弹跳史莱姆",
  "dragon": "🐉 岩浆小火龙",
  "enderman": "🟣 星夜小法师",
  "skeleton": "💀 咔哒小骷髅",
  "octopus": "🐙 深海大章鱼",
  "mech": "🤖 捣蛋大铁甲",
  "spider": "🕷️ 洞穴大蜘蛛",
  "yeti": "❄️ 冰霜大雪怪",
  "ghost": "👻 调皮小幽灵",
  "golem": "🪨 岩石大傀儡",
  "croc": "🐊 沼泽大鳄鱼",
  "bat": "🦇 夜空大蝙蝠",
  "boss": "👑 暗影大魔王",
  "f1-red": "🏎️ 烈焰赛车",
  "monster-truck": "🚙 巨轮越野兽",
  "police-interceptor": "🚓 闪电警车",
  "thunder-bolt": "⚡ 雷霆闪电号",
  "cyber-drift": "🟣 幻影漂移王",
  "golden-gt": "🏆 黄金超跑",
  "dino-buggy": "🦖 恐龙冲锋车",
  "space-rover": "🚀 星际探月车",
  "shark-jet": "🦈 深海鲨鱼号",
  "phoenix": "🔥 赤焰凤凰",
  "bullet-express": "🚄 磁悬浮快车",
  "night-panther": "🐾 暗夜黑豹",
  "excavator": "🚜 巨铲工程车",
  "ice-rally": "❄️ 破冰先锋",
  "jade-dragon": "🐉 金角青龙",
  "diamond-crystal": "💎 闪耀大钻石",
  "emerald-block": "💚 翡翠绿宝石",
  "ruby-heart": "❤️ 烈焰红宝石",
  "gold-crown": "👑 黄金矿王冠",
  "amethyst-cluster": "🔮 紫水晶晶簇",
  "amber-fossil": "🦴 琥珀恐龙蛋",
  "treasure-chest": "🧰 黄金大宝箱",
  "nether-star": "🌟 矿洞星辰核",
  "sea-pearl": "🦪 深海珍珠",
  "moon-sapphire": "🌙 月牙蓝宝石",
  "phoenix-plume": "🪶 凤凰金羽",
  "dragon-egg": "🐲 翡翠龙蛋",
  "compass": "🧭 航海金罗盘",
  "ice-hourglass": "⌛ 冰晶沙漏",
  "star-wand": "🪄 紫晶星杖"
};

const text = content => content ? [{type: "text", text: {content}}] : [];

export function cardProperties(wing, id, date, at) {
  const [base, style] = id.split("__");
  const title = names[base];
  if (!title || !wings[wing]) throw Error("Unknown album entry");
  return {
    "藏品": {title: text(title)},
    "展馆": {select: {name: wings[wing]}},
    ...(style && {"款式": {select: {name: style === "mc" ? "像素方块" : "凸点拼装"}}}),
    "获得月日": {rich_text: text(date)},
    "批准时间": {date: {start: at}},
    "藏品编号": {rich_text: text(id)},
  };
}

// Serialize approvals for the same owner, without running external side effects
// inside a retried Firestore transaction. A crashed worker's lease expires.
export async function recordApprovedCards(uid, selected, {db, query, create, albumSource}, commit) {
  if (!albumSource) throw Object.assign(Error("Album data source is not configured"), {status: 503});
  const ref = db.collection("flashcardReviewLocks").doc(uid);
  const token = crypto.randomUUID();
  const expires = Date.now() + 300000;
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).data()?.expires > Date.now()) {
      throw Object.assign(Error("An album approval is already running"), {status: 409});
    }
    tx.set(ref, {token, expires});
  });
  try {
    const source = {dataSourceId: albumSource};
    const pages = await query(source);
    // Reread before every retry, including after an ambiguous create timeout.
    const seen = new Set(pages.map(p => p.properties?.["藏品编号"]?.rich_text?.[0]?.plain_text));
    const at = new Date().toISOString();
    for (const [wing, cards] of Object.entries(selected)) {
      for (const [id, date] of Object.entries(cards)) {
        if (seen.has(id)) continue;
        if (Date.now() + 25000 >= expires) throw Object.assign(Error("Retry remaining items"), {status: 503});
        await create(source, cardProperties(wing, id, date, at));
      }
    }
    return await commit();
  } finally {
    await db.runTransaction(async tx => {
      if ((await tx.get(ref)).data()?.token === token) tx.delete(ref);
    });
  }
}
