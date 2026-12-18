'use strict';

const games = window.GAMES;
const byId = new Map(games.map(game => [game.id, game]));
const pageSize = 30;
const stateKey = 'apex388.steam-library.records.v1';
const known = {};
const loads = {L:'低功耗倾向',M:'中等负载',H:'较高负载',X:'附属条目'};
const labels = {played:'已玩',done:'已通关',liked:'喜欢'};
const by = id => document.getElementById(id);
const state = {view:'library',recordGroup:'played',status:'all',count:pageSize,pick:'short',aaaGenre:'all'};
let records = readRecords();
let activeGame = null;
let activeDevice = null;

const picks = {
  short:[
    ['balatro','balatro','十分钟也能试一套小丑牌'],
    ['katanaZERO','kzero','高速过房，失败立刻重试'],
    ['slaythespire2','spire2','打几场战斗，随时继续']
  ],
  action:[
    ['devilmaycry5','dmc5','任务制，练连段和华丽评级'],
    ['hifirush','hifi','踩着节拍打连段'],
    ['katanaZERO','kzero','反弹子弹，房间式快刀']
  ],
  story:[
    ['whatremainsofedithfinch','edith','进入一座宅邸，读完一个家族'],
    ['katanaZERO','kzero','用几晚完成一部动作短篇'],
    ['inside','','短流程，检查点密集']
  ]
};

const largeGames = [
  {id:'stellarblade',art:'stellar',genre:'action',fit:'最贴你的动作口味',reason:'轻重连段、弹反和爆发技能都够爽。先打到第一个营地，试一轮精确格挡和反击。',settings:'1080p 高画质起步，先把帧时间跑稳。1440p 屏幕可先试 DLSS 质量档。',source:'https://blog.playstation.com/2025/05/15/stellar-blade-launches-june-11-on-pc-specs-and-features-revealed/'},
  {id:'blackmythwukong',art:'wukong',genre:'action',fit:'看大场面与打首领',reason:'大型首领、国风场景和特效更适合留给大屏。切出一次完整的首领练习，体验棍势和法术搭配。',settings:'1080p 中高混合，DLSS 质量档，关闭全景光追。先用官方性能测试工具跑一遍。',source:'https://store.steampowered.com/app/2358720/Black_Myth_Wukong/'},
  {id:'cyberpunk2077',art:'cyberpunk',genre:'world',fit:'最适合慢慢逛的大世界',reason:'开车、黑客和委托路线分歧都值得在大屏上慢玩。第一晚做一件委托，顺路在夜之城开一圈。',settings:'1080p 高画质、光追关闭起步。1440p 先试 DLSS 质量档，进繁忙街区复查帧率。',source:'https://support.cdprojektred.com/en/cyberpunk%20/pc/sp-technical/issue/1556/cyberpunk-2077-system-requirements'},
  {id:'clairobscurexpedition33',art:'expedition',genre:'story',fit:'剧情首选',reason:'演出和配乐值得给它一整段时间，回合战仍要实时招架和闪避。第一晚建议玩完序章。',settings:'1080p 中高混合，优先帧率稳定。战斗画面波动明显时再试 DLSS 质量档。',source:'https://store.steampowered.com/app/1903340/Clair_Obscur_Expedition_33/'},
  {id:'armoredcorevifiresofrubicon',art:'armored',genre:'action',fit:'高速动作与任务制',reason:'高速突进、换装与失衡爆发有明显的动作爽感。选一个短任务试机体，再改一轮配装。',settings:'1080p 高画质、先关光追。稳定后再试原生分辨率或更高帧率上限。',source:'https://store.steampowered.com/app/1888160/ARMORED_CORE_VI_FIRES_OF_RUBICON/'},
  {id:'residentevil4',art:'resident4',genre:'action',fit:'线性战役，推进扎实',reason:'刀反、射击和资源管理节奏紧，弹药与路线选择始终有意义。村庄开场适合留一段连续时间。',settings:'1080p 中高画质，光追先关。用游戏内显存指示调纹理，先在村庄战斗确认稳定性。',source:'https://store.steampowered.com/app/2050650/Resident_Evil_4/'},
  {id:'pragmata',art:'pragmata',genre:'story',fit:'节奏紧凑的科幻战役',reason:'骇入解题和射击同步进行，主线相对短。想集中玩一部科幻大作，优先选它。',settings:'1080p 中高画质起步，先验证交火时帧率。稳定后再提高分辨率。',source:'https://store.steampowered.com/app/3357650/'},
  {id:'eldenring',art:'eldenring',genre:'world',fit:'周末长线探索',reason:'大屏更方便认地形和读敌人动作。每晚选一个洞穴或地标清掉，进度会比漫无目标跑图更清楚。',settings:'1080p 高画质、光追关闭起步。在开放场景稳定后，再试屏幕原生分辨率。',source:'https://store.steampowered.com/app/1245620/ELDEN_RING/'},
  {id:'liesofp',art:'liesofp',genre:'action',fit:'集中练招架',reason:'精确格挡与武器拼装是核心。适合专门留一晚练首领，想要一路连段清场时优先选《剑星》。',settings:'1080p 高画质起步；先确认招架时的帧时间，再提高分辨率。',source:'https://store.steampowered.com/app/1627720/Lies_of_P/'},
  {id:'forzahorizon5',art:'forza5',genre:'race',fit:'短时也能享受大屏',reason:'随手挑一条公路或越野赛事就能玩。想看墨西哥景色，又只有二十分钟时，优先选它。',settings:'1080p 高画质，从游戏内基准测试起步。画面稳定后优先试 1440p。',source:'https://support.forza.net/hc/en-us/articles/4409262786579-Forza-Horizon-5-PC-Specs'}
];
const largeById = new Map(largeGames.map(game => [game.id, game]));

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[character]);
}
let notionSync = {syncedAt:'',records:{}};

function cleanRecords(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const [id, mark] of Object.entries(raw)) {
    if (!byId.has(id) || !mark || typeof mark !== 'object') continue;
    const item = {played: mark.played === true || mark.done === true,done:mark.done === true,liked:mark.liked === true};
    if (typeof mark.updated === 'string' && mark.updated) item.updated = mark.updated;
    result[id] = item;
  }
  return result;
}
function formatSyncTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
  }).format(d).replace('T',' ');
}
function hasExplicitMark(mark) {
  return Boolean(mark && (mark.played || mark.done || mark.liked));
}
function recordFor(id) {
  const local = records[id];
  const remote = notionSync.records[id];
  if (!local && !remote) return null;
  if (!local) return remote;
  if (!remote) return local;
  if (!local.updated) return hasExplicitMark(remote) ? remote : local;
  if (remote.updated && remote.updated > local.updated) return remote;
  return local;
}
function updateSyncFooter(customMessage) {
  const stamp = formatSyncTime(notionSync.syncedAt);
  const clearBtn = by('clear-local');
  if (clearBtn) {
    const count = Object.keys(records).length;
    clearBtn.hidden = !(stamp && count > 0);
    if (count > 0) clearBtn.textContent = `以 Notion 为准清除本机覆盖（${count}）`;
  }
  if (customMessage) {
    by('data-message').textContent = customMessage;
    return;
  }
  by('data-message').textContent = stamp
    ? `已同步 Notion（${stamp}）· 本机修改保存在当前浏览器`
    : '标记保存在当前浏览器';
}
function readRecords() {
  try {
    const value = localStorage.getItem(stateKey);
    return value ? cleanRecords(JSON.parse(value)) : structuredClone(known);
  } catch {
    return structuredClone(known);
  }
}
function saveRecords(next, msg) {
  records = next;
  try {
    localStorage.setItem(stateKey, JSON.stringify(next));
    updateSyncFooter(msg || (notionSync.syncedAt ? '' : '标记已保存在当前浏览器'));
  } catch {
    updateSyncFooter('浏览器无法保存标记，可导出本次记录');
  }
}
function resetFilters() {
  for (const key of ['search','genre','session']) by(key).value = '';
  for (const key of ['low','story','extras']) by(key).checked = false;
  by('sort').value = 'score';
  state.status = state.view === 'records' ? state.recordGroup : 'all';
  state.count = pageSize;
}
function runFilter(update, scroll = false) {
  update();
  state.count = pageSize;
  renderLibrary();
  if (scroll) by('library').scrollIntoView({block:'start',behavior:'instant'});
}
function renderPicks() {
  for (const button of by('pick-tabs').querySelectorAll('[data-pick]')) {
    button.setAttribute('aria-pressed', button.dataset.pick === state.pick);
  }
  by('pick-grid').innerHTML = picks[state.pick].map(([id,art,note]) => {
    const game = byId.get(id.toLowerCase());
    if (!game) return '';
    const backdrop = art ? 'art/' + art + '.jpg' : game.art;
    return `<button type="button" class="pick" data-detail="${game.id}"${backdrop ? ` style="background-image:url('${escapeHtml(backdrop)}')"` : ''}>
      <span class="pill-score" aria-label="掌机推荐 ${game.score} 分">${game.score}</span>
      <div><strong>${escapeHtml(game.name)}</strong><span>${escapeHtml(note)}</span></div>
    </button>`;
  }).join('');
}
function updateStats() {
  const scoredGames = games.filter(game => game.score != null);
  const statuses = scoredGames.map(game => recordFor(game.id)).filter(Boolean);
  const total = scoredGames.length;
  const played = statuses.filter(mark => mark.played).length;
  by('total-games').textContent = total;
  by('total-played').textContent = played;
  by('total-done').textContent = statuses.filter(mark => mark.done).length;
  by('total-liked').textContent = statuses.filter(mark => mark.liked).length;
  by('records-played').textContent = played;
  by('records-unplayed').textContent = total - played;
}
function matchStatus(game) {
  const mark = recordFor(game.id);
  if (state.status === 'all') return true;
  if (state.status === 'new') return !mark?.played;
  return mark?.[state.status] === true;
}
function selectedGames() {
  const normalize = value => value.toLowerCase().normalize('NFKC');
  const words = normalize(by('search').value).trim().split(/\s+/).filter(Boolean);
  const genre = by('genre').value;
  const session = Number(by('session').value);
  const wantStory = by('story').checked;
  const low = by('low').checked;
  const extras = state.view === 'library' && (by('extras').checked || genre === '启动器与附属内容');
  const matches = games.filter(game => {
    if ((!extras && !game.score) || (genre && game.genre !== genre) || !matchStatus(game)) return false;
    if (low && game.load !== 'L') return false;
    if (session && (!game.minutes || game.minutes > session)) return false;
    if (wantStory && (!game.story || game.story[0] > 6)) return false;
    if (!words.length) return true;
    const searchable = normalize([game.name,game.en,game.appName,game.genre,game.play,game.advice].join(' '));
    return words.every(word => searchable.includes(word));
  });
  switch (by('sort').value) {
    case 'time': return matches.sort((a,b) => (a.story?.[0] ?? Infinity) - (b.story?.[0] ?? Infinity) || (b.score ?? 0) - (a.score ?? 0));
    case 'name': return matches.sort((a,b) => a.name.localeCompare(b.name,'zh-CN'));
    case 'media': return matches.sort((a,b) => (b.review?.[0] ?? -1) - (a.review?.[0] ?? -1) || (b.score ?? 0) - (a.score ?? 0));
    case 'library': return matches;
    default: return matches.sort((a,b) => (b.score ?? 0) - (a.score ?? 0));
  }
}
function markButtons(game) {
  if (!game.score) return '';
  const mark = recordFor(game.id);
  return Object.entries(labels).map(([key,label]) =>
    `<button type="button" class="mark" data-id="${game.id}" data-mark="${key}" aria-pressed="${!!mark?.[key]}" aria-label="${escapeHtml(game.name + ' ' + label)}">${label}</button>`
  ).join('');
}
function gameCard(game) {
  const secondaryScore = game.review ? game.review[0] : game.player ? game.player[0] + '%' : '—';
  const secondaryLabel = game.review ? '媒体' : game.player ? 'Steam 好评' : '暂无评分';
  return `<article class="game">
    <div class="card-top">
      <div>
        <div class="card-meta"><span class="genre">${escapeHtml(game.genre)}</span>${game.minutes ? `<span>${game.minutes} 分钟起 · ${loads[game.load]}</span>` : ''}</div>
        <h3><button type="button" class="card-title" data-detail="${game.id}">${escapeHtml(game.name)}</button></h3>
        ${game.name === game.en ? '' : `<span class="card-alias">${escapeHtml(game.en)}</span>`}
      </div>
      ${game.score ? `<div class="scores" aria-label="两个评分">
        <div class="score-box"><strong>${game.score}</strong><small>掌机</small></div>
        <div class="score-box media ${game.review || game.player ? '' : 'missing'}"><strong>${secondaryScore}</strong><small>${secondaryLabel}</small></div>
      </div>` : ''}
    </div>
    <p>${escapeHtml(game.play)}</p>
    <div class="bottom"><span class="story-hours">${game.story ? `主线约 ${game.story[0]} 小时` : ''}</span>${markButtons(game)}</div>
    <button class="gj-write" type="button" data-note="${escapeHtml(game.id)}">✎ 随手记${notionSync.records[game.id]?.reason ? ' · 已记录' : ''}</button>
  </article>`;
}
function renderLibrary(focus) {
  updateStats();
  const selected = selectedGames();
  by('result-count').textContent = `${selected.length} 个结果`;
  by('cards').innerHTML = selected.slice(0,state.count).map(gameCard).join('');
  by('empty').hidden = selected.length !== 0;
  by('empty').textContent = state.view === 'records' && state.status === 'played' && Number(by('total-played').textContent) === 0
    ? '还没有标记为已玩的游戏。可以到「未玩」里勾选。'
    : '没有符合条件的条目。';
  by('more').hidden = state.count >= selected.length;
  by('more').textContent = `显示更多 · 还有 ${Math.max(0,selected.length - state.count)} 项`;
  for (const button of by('status').querySelectorAll('[data-status]')) {
    button.setAttribute('aria-pressed', button.dataset.status === state.status);
  }
  if (focus) {
    const matching = [...by('cards').querySelectorAll('[data-mark]')].find(b => b.dataset.id === focus.id && b.dataset.mark === focus.key);
    if (matching) matching.focus({preventScroll:true});
    else if (state.view === 'records') by('records-panel').querySelector('[aria-current="page"]')?.focus({preventScroll:true});
    else by('status').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
}
function renderLarge(focus) {
  const unplayed = by('aaa-unplayed').checked;
  const items = largeGames.filter(item => (state.aaaGenre === 'all' || state.aaaGenre === item.genre) && (!unplayed || !recordFor(item.id)?.played));
  by('aaa-count').textContent = items.length + ' 款';
  by('aaa-empty').hidden = items.length > 0;
  for (const control of by('aaa-genres').querySelectorAll('[data-aaagenre]')) {
    control.setAttribute('aria-pressed', control.dataset.aaagenre === state.aaaGenre);
  }
  by('aaa-cards').innerHTML = items.map(item => {
    const game = byId.get(item.id);
    const rating = game.review ? game.review[0] + ' / 100 媒体' : game.player ? game.player[0] + '% Steam 好评' : '';
    const duration = game.story ? '主线约 ' + game.story[0] + ' 小时' : '';
    return `<article class="aaa-card">
      <button type="button" class="aaa-art" data-detail="${game.id}" data-devicedetail="aaa" aria-label="${escapeHtml('查看 ' + game.name + ' 详情')}">
        <img src="art/${item.art}.webp" alt="" loading="lazy">
        <span>${escapeHtml(item.fit)}</span>
      </button>
      <div class="aaa-card-body">
        <div class="aaa-card-meta"><span>${escapeHtml(game.genre)}</span><span>${escapeHtml(rating)}</span>${duration ? `<span>${duration}</span>` : ''}</div>
        <h3><button type="button" class="card-title" data-detail="${game.id}" data-devicedetail="aaa">${escapeHtml(game.name)}</button></h3>
        <p>${escapeHtml(item.reason)}</p>
        <p class="aaa-setting"><strong>建议起步</strong>${escapeHtml(item.settings)}</p>
        <div class="bottom">${markButtons(game)}</div>
    <button class="gj-write" type="button" data-note="${escapeHtml(game.id)}">✎ 随手记${notionSync.records[game.id]?.reason ? ' · 已记录' : ''}</button>
      </div>
    </article>`;
  }).join('');
  if (focus) {
    const matching = [...by('aaa-cards').querySelectorAll('[data-mark]')].find(b => b.dataset.id === focus.id && b.dataset.mark === focus.key);
    (matching || by('aaa-unplayed')).focus({preventScroll:true});
  }
}
function applyRoute({scroll = true} = {}) {
  const route = window.location.hash;
  const view = route === '#aaa' ? 'aaa' : ['#played','#unplayed','#records'].includes(route) ? 'records' : 'library';
  const group = route === '#unplayed' ? 'new' : 'played';
  const changed = state.view !== view || (view === 'records' && state.recordGroup !== group);
  state.view = view;
  state.recordGroup = group;
  if (changed) resetFilters();
  for (const panelId of ['handheld-hero','handheld-stats','handheld-picks']) by(panelId).hidden = view !== 'library';
  by('records-panel').hidden = view !== 'records';
  by('library').hidden = view === 'aaa';
  by('aaa').hidden = view !== 'aaa';
  by('status').hidden = view === 'records';
  by('extras').closest('label').hidden = view === 'records';
  by('library-title').textContent = view === 'records' ? (group === 'played' ? '已玩游戏' : '未玩游戏') : '我的游戏库';
  for (const tab of document.querySelectorAll('[data-view]')) {
    if (tab.dataset.view === view) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  by(group === 'played' ? 'pick-unplayed' : 'pick-played').removeAttribute('aria-current');
  by(group === 'played' ? 'pick-played' : 'pick-unplayed').setAttribute('aria-current','page');
  renderLibrary();
  if (view === 'aaa') renderLarge();
  if (scroll) {
    if (route === '#library') by('library').scrollIntoView({block:'start',behavior:'instant'});
    else window.scrollTo({top:0,behavior:'instant'});
  }
}
function link(url,label) {
  if (!url || !/^https:\/\//.test(url)) return '';
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}
function metric(label,value) {
  return `<span class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></span>`;
}
function openGame(id, device) {
  const game = byId.get(id);
  if (!game) return;
  activeGame = id;
  activeDevice = device;
  const large = device === 'aaa' ? largeById.get(id) : null;
  const story = game.story;
  const review = game.review;
  const player = game.player;
  const reviewStatus = game.reviewStatus;
  const store = game.app ? `https://store.steampowered.com/app/${game.app}/` : '';
  const steamLabel = game.appUnavailable ? 'Steam 条目（商店状态待核实）' : 'Steam 商店';
  const method = review ? review[2] : reviewStatus ? reviewStatus[1] : game.score ? '暂无可核验的媒体评分' : '';
  const playerNote = player ? player[3] + ' · ' + player[1].toLocaleString('zh-CN') + ' 份评测' : '';
  const storyLabel = story?.[1] ?? (game.storyUnavailable ? '主线时长暂无可靠估计' : '');
  const sample = story?.[3] ? ` · ${story[3]} 份记录` : '';
  const controller = { 'Full controller support':'Steam 标记完整手柄支持','Partial Controller Support':'Steam 标记部分手柄支持' }[game.controller];
  const notes = [method,playerNote,storyLabel ? storyLabel + sample : '',controller,game.versionNote,game.photo ? `截图 IMG_${game.photo}` : ''].filter(Boolean);
  const notionMeta = notionSync.records[id];
  const notionParts = [];
  if (notionMeta?.status && notionMeta.status !== '未确认') notionParts.push('状态：' + notionMeta.status);
  if (notionMeta?.preference) notionParts.push('喜好：' + notionMeta.preference);
  if (typeof notionMeta?.rating === 'number') notionParts.push('个人评分：' + notionMeta.rating + ' / 10');
  const notionDetailHtml = notionParts.length || notionMeta?.progress || notionMeta?.reason
    ? `<h3>Notion 记录</h3>${notionParts.length ? `<p>${escapeHtml(notionParts.join(' · '))}</p>` : ''}${notionMeta?.progress ? `<p>${escapeHtml(notionMeta.progress)}</p>` : ''}${notionMeta?.reason ? `<p>${escapeHtml(notionMeta.reason)}</p>` : ''}`
    : '';
  by('detail-body').innerHTML = `
    ${game.art ? `<img class="detail-art" src="${escapeHtml(game.art)}" alt="" referrerpolicy="no-referrer">` : ''}
    <div class="detail-content">
      <div class="card-meta"><span class="genre">${escapeHtml(game.genre)}</span>${game.minutes ? `<span>${loads[game.load]}</span>` : ''}</div>
      <h2 id="detail-title">${escapeHtml(game.name)}</h2>
      ${game.name === game.en ? '' : `<span class="card-alias">${escapeHtml(game.en)}</span>`}
      <p>${escapeHtml(game.play)}</p>
      <div class="detail-metrics">
        ${game.score != null ? metric('掌机推荐',game.score + ' / 100') + (review ? metric('媒体评分',review[0] + ' / 100') : player ? metric('Steam 好评',player[0] + '%') : metric('媒体评分','暂无')) : ''}
        ${game.minutes ? metric('一次能玩',game.minutes + ' 分钟起') : ''}
        ${story ? metric('单人主线','约 ' + story[0] + ' 小时') : ''}
      </div>
      ${large ? `<h3>Alienware 怎么玩</h3><p>${escapeHtml(large.reason)}</p><p class="aaa-detail-setting">${escapeHtml(large.settings)}</p>` : ''}
      <h3>${game.score ? 'APEX 388 怎么玩' : '条目说明'}</h3>
      <p>${escapeHtml(game.advice)}</p>
      ${notionDetailHtml}
      <div class="bottom">${markButtons(game)}</div>
      <div class="sources">${link(store,steamLabel)}${link(large?.source,'官方 PC 配置')}${link(review?.[1],review?.[2] || '媒体来源')}${link(player?.[2],player?.[3])}${link(reviewStatus?.[0],'媒体评测页')}${link(story?.[2],storyLabel || '时长来源')}</div>
      <p class="detail-note">${notes.map(escapeHtml).join('　·　')}</p>
    </div>`;
  by('detail-body').querySelector('.detail-art')?.addEventListener('error', event => event.target.remove());
  if (!by('detail').open) by('detail').showModal();
}
function setMark(id,key,inDialog) {
  if (!byId.get(id)?.score || !Object.hasOwn(labels,key)) return;
  const current = recordFor(id) || {};
  const mark = {played: !!current.played, done: !!current.done, liked: !!current.liked, updated: new Date().toISOString()};
  mark[key] = !mark[key];
  if (key === 'done' && mark.done) mark.played = true;
  if (key === 'played' && !mark.played) mark.done = false;
  saveRecords({...records,[id]:mark});
  const game = byId.get(id);
  window.GaryNotionSync?.push('steam', {
    id,
    pageId: notionSync.records[id]?.pageId || '',
    name: game?.name || '',
    en: game?.en || '',
    createIfMissing: Boolean(game),
    item: game ? { id: game.id, app: game.app, name: game.name, en: game.en } : undefined,
    patch: { played: mark.played, done: mark.done, liked: mark.liked, changedKey: key },
  });
  const focus = inDialog ? null : {id,key};
  renderLibrary(state.view === 'aaa' ? null : focus);
  if (state.view === 'aaa') renderLarge(focus);
  if (inDialog && activeGame === id) {
    for (const button of by('detail-body').querySelectorAll('[data-mark]')) {
      button.setAttribute('aria-pressed',!!mark[button.dataset.mark]);
    }
  }
}
function downloadRecords() {
  const merged = {};
  for (const game of games) {
    const m = recordFor(game.id);
    if (m && (m.played || m.done || m.liked)) {
      merged[game.id] = {played: !!m.played, done: !!m.done, liked: !!m.liked};
    }
  }
  const data = JSON.stringify({version:1,marks:merged},null,2);
  const url = URL.createObjectURL(new Blob([data],{type:'application/json'}));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'apex-steam-records.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url),1000);
  by('data-message').textContent = '已导出标记';
}
async function restoreRecords(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw new Error('file too large');
    const parsed = JSON.parse(await file.text());
    if (parsed.version !== 1 || !parsed.marks || typeof parsed.marks !== 'object' || Array.isArray(parsed.marks)) throw new Error('invalid backup');
    const valid = cleanRecords(parsed.marks);
    saveRecords({...records,...valid}, `已导入 ${Object.keys(valid).length} 个条目的标记`);
    renderLibrary();
    if (state.view === 'aaa') renderLarge();
  } catch {
    by('data-message').textContent = '无法导入，请选择本看板导出的 JSON 文件';
  } finally {
    event.target.value = '';
  }
}
function useShortcut(type) {
  runFilter(() => {
    resetFilters();
    if (type === 'short') by('session').value = '30';
    if (type === 'story') {
      by('story').checked = true;
      by('sort').value = 'time';
    }
  },true);
}

for (const genre of [...new Set(games.map(game => game.genre))].sort((a,b) => a.localeCompare(b,'zh-CN'))) {
  by('genre').add(new Option(genre,genre));
}
for (const id of ['genre','session','sort','low','story','extras']) {
  by(id).addEventListener('change',() => runFilter(() => {}));
}
by('search').addEventListener('input',() => runFilter(() => {}));
by('more').addEventListener('click',() => {
  state.count += pageSize;
  renderLibrary();
});
by('reset').addEventListener('click',() => runFilter(resetFilters));
by('hero-short').addEventListener('click',() => useShortcut('short'));
by('hero-story').addEventListener('click',() => useShortcut('story'));
by('aaa-unplayed').addEventListener('change',() => renderLarge());
by('help').addEventListener('click',() => by('method').showModal());
by('backup').addEventListener('click',downloadRecords);
by('restore').addEventListener('click',() => by('upload').click());
by('clear-local')?.addEventListener('click',() => {
  saveRecords({}, '已清除本机覆盖，按 Notion 记录显示');
  renderLibrary();
  if (state.view === 'aaa') renderLarge();
  if (by('detail').open && activeGame) openGame(activeGame,activeDevice);
});
by('upload').addEventListener('change',restoreRecords);
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').addEventListener('click',() => dialog.close());
  dialog.addEventListener('click',event => {
    if (event.target === dialog) dialog.close();
  });
}
document.addEventListener('click',event => {
  const hit = event.target.closest('button');
  if (!hit) return;
  if (hit.dataset.mark) setMark(hit.dataset.id,hit.dataset.mark,!!hit.closest('dialog'));
  if (hit.dataset.detail) openGame(hit.dataset.detail,hit.dataset.devicedetail);
  if (hit.dataset.pick) {
    state.pick = hit.dataset.pick;
    renderPicks();
  }
  if (hit.dataset.status) runFilter(() => {state.status = hit.dataset.status;});
  if (hit.dataset.aaagenre) {
    state.aaaGenre = hit.dataset.aaagenre;
    renderLarge();
  }
  if (hit.dataset.stat === 'played') window.location.hash = 'played';
  else if (hit.dataset.stat) runFilter(() => {
    resetFilters();
    state.status = hit.dataset.stat;
  },true);
});

function applyNotionPayload(data) {
  if (!data || typeof data.records !== 'object' || Array.isArray(data.records)) return;
  const parsed = {};
  for (const [id, rec] of Object.entries(data.records)) {
    if (!byId.has(id) || !rec || typeof rec !== 'object') continue;
    parsed[id] = {
      pageId: typeof rec.pageId === 'string' ? rec.pageId : '',
      played: rec.played === true || rec.done === true,
      done: rec.done === true,
      liked: rec.liked === true,
      status: typeof rec.status === 'string' ? rec.status : '',
      preference: typeof rec.preference === 'string' ? rec.preference : '',
      rating: typeof rec.rating === 'number' && Number.isFinite(rec.rating) ? rec.rating : null,
      progress: typeof rec.progress === 'string' ? rec.progress : '',
      reason: typeof rec.reason === 'string' ? rec.reason : '',
      updated: typeof rec.updated === 'string' ? rec.updated : (data.syncedAt || ''),
    };
  }
  notionSync = {syncedAt: typeof data.syncedAt === 'string' ? data.syncedAt : '', records: parsed};
  updateSyncFooter();
  renderLibrary();
  if (state.view === 'aaa') renderLarge();
  if (by('detail').open && activeGame) openGame(activeGame,activeDevice);
}

async function loadNotionSync() {
  try {
    const res = await fetch('./notion-state.json', {cache:'no-store'});
    if (!res.ok) return;
    const data = await res.json();
    if (!window.GaryNotionSync.journalReady()) applyNotionPayload(data);
  } catch {
    // Offline or Notion snapshot not yet generated
  }
}

window.addEventListener('hashchange',() => applyRoute());
window.addEventListener('storage',event => {
  if (event.key !== stateKey && event.key !== null) return;
  records = readRecords();
  updateSyncFooter();
  renderLibrary();
  if (state.view === 'aaa') renderLarge();
  if (by('detail').open && activeGame) openGame(activeGame,activeDevice);
});
updateSyncFooter();
renderPicks();
applyRoute({scroll:!!window.location.hash});
loadNotionSync();
window.GaryJournal.mount('steam', () => games.map(g=>({
  id:g.id,title:g.name,done:!!recordFor(g.id)?.done,rec:notionSync.records[g.id] || {}
})));
window.GaryNotionSync?.register('steam', { onLiveState: applyNotionPayload });
