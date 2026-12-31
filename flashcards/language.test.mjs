import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('./index.html');

function lesson() {
  const nodes = {};
  const document = {
    createElement: () => ({}),
    getElementById(id) {
      return nodes[id] ??= { getContext() {}, innerHTML: '', children: [], append(child) { this.children.push(child) } };
    }
  };
  const context = createContext({
    document, URL, atob, family: { panel: () => '', paint() {} },
    window: { addEventListener() {} },
    fetch: async () => ({ ok: false })
  });
  const run = code => runInContext(code, context);
  run(read('./assets/island/narration.js'));
  run(read('./assets/learning.js'));
  run(read('./assets/practice.js'));
  run(read('./assets/math.js'));
  run(read('./assets/awake.js'));
  run(read('./assets/voyage.js'));
  run(read('./assets/story.js'));
  run(read('./assets/island.js'));
  // Exercise the same renderers without booting audio, networking or event handlers.
  run(html.split('<script>')[1].split('/* Initial Boot */')[0]);
  run("store.prefs.lang = 'en'");
  return { run, nodes };
}

test('English settings use Chinese labels and keep the English lesson controls', () => {
  const {run, nodes} = lesson();
  run("store.prefs.enMode = 'story'; renderParentSettings()");
  const panel = nodes.settingsBody.innerHTML;
  assert.match(panel, /使用档案/);
  assert.match(panel, /data-pref="enMode" data-val="glue">胶水词/);
  assert.match(panel, /中文释义开关/);
  assert.match(panel, /收藏博物馆/);
  assert.match(panel, /data-pref="enMode" data-val="story">故事填空/);
  assert.doesNotMatch(panel, /data-pref="zhMode"|Question Format|Active Profile|Difficulty/);
  assert.equal(run("getQModeLabel('en')"), '故事填空');
  assert.equal(run('GAME_DATA.en.words.every(w => !!GAME_DATA.en.themeNames[w.themeKey])'), true);
});

test('every English format has Chinese directions and English answers and speech', () => {
  const {run, nodes} = lesson();
  for (const mode of ['listen','story','letter','phonics','glue','pair','order']) {
    const generate = ['pair','order'].includes(mode) ? 'bonusQuestion' : 'generateEnQuestion';
    run(`session.currentQ = ${generate}('${mode}'); renderQuestion()`);
    assert.equal(nodes.boardStage.lang, 'en-US');
    assert.match(run("session.currentQ.speakText"), /[a-z]/i);
    const text = s => s.replace(/<[^>]+>/g, '');
    assert.match(text(nodes.boardStage.innerHTML), /[a-z]/i);
    assert.doesNotMatch(text(nodes.boardStage.innerHTML), /[一-龥]/);
    assert.match(text(nodes.promptContent.innerHTML), /[一-龥]/);
    assert.doesNotMatch(text(nodes.promptContent.innerHTML), /[a-z]/i);
  }
  run("store.prefs.lang = 'zh'; session.currentQ = generateZhQuestion('find'); renderQuestion()");
  assert.equal(nodes.boardStage.lang, 'zh-CN');
  assert.match(run('session.currentQ.speakText'), /[一-龥]/);
});

test('all 36 glue sentences have a single audible answer and use only sight words', () => {
  const {run, nodes} = lesson();
  const words = run('GAME_DATA.en.glueWords');
  const names = 'so my this is the I you it and feel can look'.split(' ');
  assert.deepEqual(Array.from(words, w => w.word), names);
  assert.ok(run("GAME_DATA.en.words.every(w => !w.id.startsWith('glue_'))"));
  run('store.prefs.enShowZh = true');
  for (const [i, item] of words.entries()) {
    assert.equal(item.id, 'glue_' + item.word.toLowerCase());
    assert.equal(item.sentences.length, 3);
    for (const [j, sentence] of item.sentences.entries()) {
      const tokens = sentence.toLowerCase().match(/[a-z]+/g);
      assert.ok(tokens.length <= 6);
      // Limit the random draw to this exact sentence, keeping the real distractor pool.
      run(`pickWeightedItem = pool => ({...pool[${i}],sentences:[pool[${i}].sentences[${j}]]})`);
      const q = run("session.currentQ = generateEnQuestion('glue')");
      assert.equal(q.lang, 'en');
      assert.equal(q.kind, 'en_glue');
      assert.equal(q.itemId, item.id);
      assert.equal(q.answerWord, item.word);
      assert.equal(q.speakText, sentence);
      assert.equal(q.sentence, sentence);
      assert.equal(q.choices.length, 3);
      assert.equal(new Set(q.choices.map(c => c.word)).size, 3);
      assert.equal(q.choices.filter(c => c.isAnswer).length, 1);
      for (const c of q.choices) {
        assert.ok(names.includes(c.word));
        assert.equal(c.isAnswer, c.word === item.word);
        assert.equal(c.isAnswer, tokens.includes(c.word.toLowerCase()));
      }
      run("el('glueSentence').children = []; renderQuestion()");
      const line = nodes.glueSentence.children;
      assert.equal(line.map(t => t.textContent ?? t).join(''), sentence);
      assert.equal(line.filter(t => t.id === 'glueTarget').length, 1);
      assert.equal(line.find(t => t.id === 'glueTarget').textContent.toLowerCase(), item.word.toLowerCase());
      assert.doesNotMatch(nodes.boardStage.innerHTML, /card-gloss|emoji|tile-img|<img/);
    }
  }
});

test('each six-question English mix includes glue once and rotates the sixth format', () => {
  const {run} = lesson();
  for (const extra of ['pair','order','pair']) {
    run('session.budgets = {}');
    const modes = Array.from(run('Array.from({length:6}, (_,i) => englishMixMode(i))'));
    assert.deepEqual(modes, ['listen','glue','story','letter','phonics',extra]);
    assert.equal(run('englishMixMode(5)'), extra);
  }
  assert.equal(new Set(run("Array.from({length:6}, () => generateEnQuestion('glue').itemId)")).size, 6);
});

test('glue uses the same weak-item history and five independent advanced rounds', () => {
  const {run} = lesson();
  run(`
    const q = {lang:'en',kind:'en_glue',itemId:'glue_so'};
    const pass = () => { recordMasteryResult(q,false); recordMasteryResult(q,false); finishMasteryRound(); };
    recordMistake(q.itemId);
    recordWeakCleanHit(q.itemId,true);
    store.prefs.difficulty='normal'; pass();
  `);
  assert.equal(run('getWeeklyWeakTop3("en")[0].label'), 'so');
  assert.equal(run('store.weakItems.glue_so.cleanStreak'), 0);
  assert.equal(run('store.masteryStats.glue_so'), undefined);
  run('recordWeakCleanHit(q.itemId,false); recordWeakCleanHit(q.itemId,false)');
  assert.equal(run('store.weakItems.glue_so'), undefined);
  run("store.prefs.difficulty='hard'; pass(); recordMasteryResult({...q,hinted:true},false); pass()");
  assert.equal(run("getMasteryRadar('en').near[0].streak"), 1);
  run('recordMasteryResult(q,true); pass()');
  assert.equal(run('store.masteryStats.glue_so'), undefined);
  run('for(let i=0;i<4;i++) pass()');
  assert.equal(run("getMasteryRadar('en').confirmed.length"), 0);
  run('pass()');
  assert.equal(run("getMasteryRadar('en').confirmed[0].label"), 'so');
  assert.equal(run('session.newMasters.join()'), 'so');
  assert.equal(run("getMasteryRadar('en').themes.length"), 0);
});

test('the full sentence replays once with its word lit before the game advances', () => {
  const {run, nodes} = lesson();
  run(`
    const q = session.currentQ = generateEnQuestion('glue');
    const btn = {classList:{add() {}, remove() {}}};
    const timers = [], speech = [];
    let scored = 0, endSpeech;
    const setTimeout = fn => { timers.push(fn); return timers.length; };
    const clearTimeout = () => {};
    SpeechFX.stop = SoundFX.brickSnap = () => {};
    SpeechFX.speak = (text,lang,done) => {
      speech.push([text,lang,el('glueTarget').className]);
      endSpeech = done;
    };
    completeCurrentRound = () => scored++;
    handleGlueChoice(q,btn,q.choices.findIndex(c => c.isAnswer));
  `);
  assert.ok(run('session.locked'));
  assert.equal(run('speech.length'), 0);
  run('timers.shift()()');
  assert.equal(nodes.glueTarget.className, 'glue-lit');
  assert.deepEqual(Array.from(run('speech[0]')), [run('q.sentence'), 'en','glue-lit']);
  assert.equal(run('scored'), 0);
  run('endSpeech(); endSpeech(); timers.shift()()');
  assert.equal(run('scored'), 1);
  assert.equal(run('speech.length'), 1);
});

test('the offline cache includes the guide and the exact scripts used by the game', () => {
  const sw = read('./sw.js');
  const core = sw.split('const CORE_ASSETS = [')[1].split('];')[0];
  for (const [,path] of html.matchAll(/<script src="(\.\/assets\/[^"]+)"/g)) {
    assert.ok(core.includes('"' + path + '"'), path);
  }
  const {run}=lesson();
  assert.ok(run("NARRATION[guideLines.glueGuide]"));
  const index=html.match(/<script src="([^"]+narration\.js[^"]*)"/)[1];
  assert.ok(sw.includes("importScripts('"+index+"')"));
  const island=read('./assets/island.js');
  assert.ok(island.includes(sw.match(/const MEDIA_CACHE = '([^']+)'/)[1]));
  assert.ok(!island.includes(sw.match(/const CACHE_NAME = CACHE_PREFIX \+ '([^']+)'/)[1]));
});

test('both settings panels offer Chinese and English previews and pace', () => {
  const {run,nodes} = lesson();
  for (const lang of ['zh','en']) {
    run(`store.prefs.lang='${lang}';renderParentSettings()`);
    const panel=nodes.settingsBody.innerHTML;
    assert.ok(panel.includes('id="voiceOffline"'));
    assert.ok(panel.includes('普通话 · 男声 A'));
    assert.ok(panel.includes('美式英语 · 女声 2'));
    for (const choice of ['zh','en']) {
      assert.ok(panel.includes(`data-preview="${choice}"`));
    }
    assert.match(panel,/data-pace="slow">慢一点/);
  }
});

test('every lesson, prompt, reward and album entry has both recorded speeds', () => {
  const {run}=lesson();
  const expected=run(`(()=>{
    const {zh,en}=DEFAULT_GAME_DATA;
    const question=(kind,data)=>{
      session.currentQ={...data,kind,speakText:'question'};
      return speechLine('question',kind.startsWith('en_')?'en':'zh');
    };
    const lines=[...Object.values(mathLines),...Object.values(guideLines),...Object.values(albumNotes).flat(),...clues.map(w=>'fx-'+w)];
    for (const [items] of Object.values(albums())) {
      for(const item of items){
        const style=item.style?(item.style==='lego'?'拼装版，':'像素版，'):'';
        lines.push(style+item.zhName.replace(/^[^一-龥]+/,''));
      }
    }
    for (const target of zh.chars) {
      lines.push(target.char,question('zh_find',{targetChar:target.char}),...target.words.map(w=>w.text));
      for (const p of target.fill) lines.push(p.before+p.answer+p.after,question('zh_build',p));
    }
    for (const p of zh.phrases3) lines.push(p.parts.join(''),question('zh_phrase3',p));
    for (const w of en.words) {
      lines.push(w.word,question('en_phonics',w));
      for (const storyTemplate of [w.story,...w.moreStories]) lines.push(question('en_story',{storyTemplate}));
    }
    for (const w of en.glueWords) lines.push(...w.sentences);
    return lines;
  })()`);
  for(const [,line] of html.matchAll(/SpeechFX\.speak\('([^']+)', 'zh'/g)) expected.push(line);
  const files=run('NARRATION_FILES');
  const cues=run('NARRATION');
  const recipe=JSON.parse(read('./tools/pronunciations.json'));
  // The recording branch includes all queued lines before the cards go live.
  const batch=JSON.parse(read('./tools/english-next.json'));
  const queued=Object.values(batch).flatMap(group=>Object.keys(group));
  if(queued.some(key=>key in cues)){
    assert.ok(queued.every(key=>key in cues));
    expected.push(...queued);
    Object.assign(recipe,{nextWords:batch.en,nextStories:batch.stories});
  }
  assert.deepEqual(Object.keys(cues).sort(),[...new Set(expected)].sort());
  const lines=Object.values(recipe).flatMap(group=>Object.keys(group)).sort();
  assert.deepEqual(lines,Object.keys(cues).filter(key=>!key.startsWith('fx-')).sort());
  const ends=Array(files.length).fill(0);
  for(const [text,[i,start,length,slow,slower]] of Object.entries(cues)) {
    assert.ok(start>ends[i] && length>0 && slow>start+length && slower>=length,text);
    if(!text.startsWith('fx-')) assert.ok(slower>length,text);
    ends[i]=slow+slower;
  }
  files.forEach((file,i)=>{
    const mp3=readFileSync(new URL('./assets/island/'+file,import.meta.url));
    assert.match(file,/^voice-[a-z]+-[0-9a-f]{10}\.mp3$/);
    const hash=createHash('sha256').update(mp3).digest('hex').slice(0,10);
    assert.ok(file.endsWith('-'+hash+'.mp3'),file);
    assert.ok(ends[i]>0 && Math.abs(ends[i]-mp3.length*8/56000)<0.5,file);
  });
  assert.doesNotMatch(html+read('./assets/island.js'),/speechSynthesis|SpeechSynthesisUtterance/);
});

test('speech uses a pause at the blank and keeps glue sentences intact', () => {
  const {run}=lesson();
  const say = type => run(`session.currentQ=generateEnQuestion('${type}'); speechLine(session.currentQ.speakText,'en')`);
  assert.match(say('story'),/…/);
  assert.doesNotMatch(say('story'),/hmm|____/);
  assert.equal(say('glue'),run('session.currentQ.sentence'));
  assert.equal(say('phonics'),run('session.currentQ.word'));
  run("store.prefs.lang='zh'; session.currentQ=generateZhQuestion('phrase3')");
  assert.match(run("speechLine(session.currentQ.speakText,'zh')"), /少了哪个字呢？$/);
  assert.equal(run("speechLine('请拍一拍，石头','zh')"),'石头');
});

function recordedLesson() {
  const game=lesson();
  game.run(`
    const timers=new Map(), played=[], fetched=[];
    let handle=0, advances=0, fetchOK=true;
    const setTimeout=(fn,ms)=>{fn.at=ms;timers.set(++handle,fn);return handle};
    const tick=ms=>{
      for(const [id,fn] of [...timers]) if(fn.at<=ms&&timers.delete(id))fn();
    };
    const clearTimeout=id=>timers.delete(id);
    el('btnSpeak').classList={toggle(){}};
    window.islandFiles=new Proxy({},{get:(_,file)=>file});
    fetch=async file=>{fetched.push(file);return {ok:fetchOK,arrayBuffer:async()=>file}};
    SoundFX.ensureCtx=()=>({
      state:'running',decodeAudioData:(file,success)=>success(file),
      createBufferSource:()=>({
        connect(){},disconnect(){},stop(){this.stopped=true},
        start(when,start,length){played.push({source:this,start,length,file:this.buffer})}
      })
    });
  `);
  return game;
}

test('A and 2 preview the audition lines at both playback speeds', async () => {
  const {run}=recordedLesson();
  run(`
    let preview;
    el('settingsBody').addEventListener = (name, fn) => { if (name === 'click') preview = fn; };
    SoundFX.unlock = () => {};
    bindVoicePanel();
    function tapVoice(lang) {
      preview({target:{closest:()=>({dataset:{preview:lang}})}});
    }
  `);
  for (const [pace,pos] of [['normal',1], ['slow',3]]) {
    for (const [lang,text] of [['zh','毛裤，今天你来带路！'], ['en','I feel so happy!']]) {
      run(`store.prefs.readingPace='${pace}'; tapVoice('${lang}')`);
      await new Promise(resolve=>setImmediate(resolve));
      const [i,...cue] = run(`NARRATION['${text}']`);
      const last = run('played.at(-1)');
      assert.equal(last.file,run(`NARRATION_FILES[${i}]`));
      assert.equal(last.start,cue[pos-1]);
      assert.equal(last.length,cue[pos]);
      last.source.onended();
      assert.equal(run("el('voiceNotice').textContent"),'');
    }
  }
  assert.equal(run('played.length'),4);
});

test('replay cancels late loads and completes the current spoken answer only once', async () => {
  const {run}=recordedLesson();
  await run("Promise.all([SpeechFX.speak('snow','en'),SpeechFX.speak('rocket','en')])");
  assert.equal(run('played.length'),1);
  assert.equal(run("played[0].start===NARRATION.rocket[1]"),true);
  assert.equal(run('fetched.length'),1);
  run(`
    const stale=played[0].source.onended;
    session.currentQ=generateEnQuestion('listen');
    store.prefs.readingPace='slow';
    afterAnswer({text:'clock',lang:'en'},1300,()=>advances++);
    stale();
  `);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(run("played[0].source.stopped && played[1].start===NARRATION.clock[3] && played[1].length===NARRATION.clock[4]"));
  assert.equal(run('advances'),0);
  run('const end=played[1].source.onended;end();end()');
  assert.equal(run('timers.size'),1);
  run('timers.get(session.nextTimer)()');
  assert.equal(run('advances'),1);
});

test('a missing recording offers a written hint, retries, and never blocks the next turn', async () => {
  const {run}=recordedLesson();
  await run(`
    const q=session.currentQ=generateEnQuestion('listen');
    let hint=0;
    audibleHint=()=>{hint++};
    fetchOK=false;
    SpeechFX.speak(q.speakText,'en',()=>advances++)
  `);
  assert.equal(run('hint'),1);
  assert.equal(run('advances'),1);
  await run("fetchOK=true;SpeechFX.speak(q.speakText,'en')");
  assert.equal(run('played.length'),1);
  await run("store.prefs.muted=true;SpeechFX.speak(q.speakText,'en',()=>advances++)");
  assert.equal(run('played.length'),1);
  assert.equal(run('advances'),2);
  assert.equal(run('timers.size'),0);
});

test('both sides of every card have a local illustration even when the sheet never loads', () => {
  const {run}=lesson();
  run(`
    window.islandFiles=new Proxy({}, {get:(_,file)=>file});
    const faces=[{},{}], images=[];
    el('foil').querySelectorAll=()=>faces;
    const Image=class {constructor(){this.style={};images.push(this)}};
    const failed=[];
    let count=0;
    for(const [wing,[items]] of Object.entries(albums())){
      for(const {id} of items){
        faces.forEach(f=>f.innerHTML='');
        images.length=0;
        cardPicture(wing,id);
        if(!faces.every(f=>f.innerHTML.includes('<svg')) || images.length!==2 || !images.every(i=>i.src.endsWith('.webp'))) failed.push(id);
        count++;
      }
    }
  `);
  assert.equal(run('count'),100);
  assert.deepEqual(Array.from(run('failed')),[]);
  assert.equal(run("artForSprite('build_robot__lego',(sheet,i)=>sheet+'/'+i)"),'build0/4');
});

test('all expanded lessons keep their source item and rotate through distinct, answerable contexts', () => {
  const {run}=lesson();
  const zh=run('DEFAULT_GAME_DATA.zh');
  assert.equal(zh.chars.length,19);
  for (const c of zh.chars) {
    const fill=c.fill.map(p=>p.before+p.answer+p.after);
    assert.equal(new Set(fill).size,4,c.char);
    assert.ok(c.fill.every(p=>p.answer===c.char && p.before+p.after));
    const three=zh.phrases3.filter(p=>p.id===c.id);
    assert.equal(new Set(three.map(p=>p.parts.join(''))).size,3,c.char);
    for(const p of three) {
      assert.equal(p.parts.length,3);
      assert.equal(p.parts[p.blankIdx],c.char);
      assert.equal(p.answer,c.char);
      assert.equal(p.choices.length,3);
      assert.equal(p.choices.filter(x=>x===c.char).length,1);
    }
  }
  const en=run('DEFAULT_GAME_DATA.en.words');
  assert.ok(en.length>=127);
  const original=en.slice(0,127).map(w=>[w.id,w.word,w.themeKey]);
  assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
    '191a033bafddfd71f0db661b1d701647d978f7e3bfcf10c2e7940d4fd47d55fe');
  for(const w of en){
    const stories=[w.story,...w.moreStories];
    assert.equal(new Set(stories).size,3);
    assert.ok(stories.every(t=>t.split('____').length===2));
  }
});

test('the test profile rotates across launches and avoids consuming unseen preview draws', () => {
  const {run}=lesson();
  run(`window.localStorage={rows:{},getItem(k){return this.rows[k]},setItem(k,v){this.rows[k]=v}};
    activeProfile='test';Object.assign(store,loadStore('test'));store.prefs.lang='zh';store.prefs.zhGroup='all';
    saveStore();drawQuestion('zh','build');drawQuestion('zh','build')`);
  assert.equal(run('store.recentDraws.length+session.usedIds.size'),0);
  run('session.started=true');
  const first=[];
  for(let j=0;j<19;j++){
    run("Object.assign(store,loadStore('test')); session.usedIds.clear()");
    first.push(run("drawQuestion('zh','build')"));
  }
  assert.equal(new Set(first.map(q=>q.itemId)).size,19);
  assert.equal(run("loadStore('kid').recentDraws.length"),0);
  assert.equal(run("loadStore('test').recentDraws.length"),19);
  const next=run("session.usedIds.clear();drawQuestion('zh','build')");
  assert.equal(next.itemId,first[0].itemId);
  assert.notEqual(next.fullWord,first[0].fullWord);
  run("store.recentDraws[0].date='2026-11-02';store.recentDraws[1].date='2026-11-01';getTodayKey=()=> '2026-12-01'");
  assert.equal(run('recentDraws(store.recentDraws.slice(0,2)).length'),1);
});

test('single target drills exhaust every story, glue sentence, phrase and fill before repeating', () => {
  const {run}=lesson();
  run(`session.started=true;
    getActiveZhPool=()=>GAME_DATA.zh.chars.filter(w=>w.char==='火');
    getActiveEnPool=()=>GAME_DATA.en.words.filter(w=>w.word==='train');
    const pick=pickWeightedItem;
    pickWeightedItem=pool=>pick(pool.filter(w=>!w.id.startsWith('glue_')||w.word==='so'));`);
  for(const [lang,modes] of [['zh',['build','order','build','order']],['zh',Array(3).fill('phrase3')],
                            ['en',Array(3).fill('story')],['en',Array(3).fill('glue')]]){
    run(`store.prefs.lang='${lang}';session.usedIds.clear()`);
    const draws=modes.map(mode=>run(`questionContext(drawQuestion('${lang}','${mode}'))`));
    assert.equal(new Set(draws).size,modes.length,draws.join(' '));
  }
});

test('rematches respect the learned filter, avoid the missed context and retain gate guardians', () => {
  const {run}=lesson();
  run(`Object.assign(store.prefs,{lang:'zh',gameType:'battle',zhGroup:'learned'});
    applyNotionProgressOverlay({learnedZhChars:['火','石','车','水']},'test');
    session.started=true;
    session.battle.monsterId='dragon__mc';
    session.currentQ={itemId:'zh_04',fullWord:'火车'};
    getTodayKey=()=> '2026-12-01'; recordMistake('zh_04');
    recordMistake('zh_19');recordMistake('zh_19');
    getTodayKey=()=> '2026-12-02';session.battle.monsterId='slime__lego'`);
  const q=run("drawQuestion('zh','build')");
  assert.equal(q.itemId,'zh_04');
  assert.equal(q.rematch,true);
  assert.notEqual(q.fullWord,'火车');
  assert.equal(run('opponentId()'),'dragon__mc');
  const boss=run("session.usedIds.clear();resetBattleWithNewMonster();store.voyage.cleared=4;drawQuestion('zh','build')");
  assert.equal(run('opponent().speciesId'),'golem');
  assert.equal(boss.visitor,'dragon__mc');
  run("recordWeakCleanHit('zh_04',false);recordWeakCleanHit('zh_04',true)");
  assert.equal(run('store.weakItems.zh_04.cleanStreak'),1);
  run("recordWeakCleanHit('zh_04',false)");
  assert.equal(run('store.weakItems.zh_04'),undefined);
  run("session.usedIds.clear();session.battle.qCount=3;recordMistake('zh_04');getTodayKey=()=> '2026-12-03'");
  assert.equal(run("!!drawQuestion('zh','build').rematch"),false);
});

test('one three-subject day lights one gate, preview and companions stay local', () => {
  const {run}=lesson();
  run(`let day='2026-11-01';getTodayKey=()=>day;
    function win(lang){store.prefs.lang=lang;stampWin()}
    win('zh');day='2026-11-03';win('en')`);
  assert.equal(run("store.voyage.cleared"),0);
  run(`win('zh');win('zh');win('en');win('math');store.voyage=voyageState(JSON.parse(JSON.stringify(store.voyage)))`);
  assert.equal(run("store.voyage.cleared"),1);
  assert.equal(run("todaysQuest().stage"),1);
  assert.ok(!run('canVisit(25)'));
  run("day='2026-11-05';win('zh');day='2026-11-06';win('math');win('zh');win('en')");
  assert.equal(run("store.voyage.cleared"),2);
  assert.equal(run('store.stamps.pending'),0);
  run(`for(let n=7;n<=46;n++){
    day=getTodayKeyReal(n);
    win('en');win('zh');win('math');win('en');
  }
  function getTodayKeyReal(n){return new Date(2026,10,n,12).toISOString().slice(0,10)}`);
  assert.equal(run("store.voyage.cleared"),40);
  assert.equal(run('todaysQuest().stage'),40);
  assert.ok(run('canVisit(40)&&!canVisit(41)'));
  run(`day='2027-01-01';store.prefs.gameType='battle';session.started=true;
    const finale=drawQuestion('zh','find');session.battle.qCount=6;win('zh');acceptStorm()`);
  assert.equal(run('opponentId()'),'tempest');
  assert.equal(run('currentBuddy()'),'tempest');
  assert.equal(run('store.defeatedMonsters.length'),0);
  assert.equal(run('getTotalMuseumItems()'),100);
  run("store.prefs.gameType='rescue';session.rescue.buddy=1;win('en');win('en')");
  assert.deepEqual([...run('store.voyage.pets')],[1]);
  run("activeProfile='test';store.voyage=voyageState()");
  assert.ok(run('canVisit(40)&&!canVisit(41)'));
});

test('math generates unique, solvable choices and offline prompts at both levels', () => {
  const {run}=lesson();
  run(`let seed=17621;
    Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)`);
  const tasks=new Set();
  const questions=run(`MATH_TOPICS.flatMap(k=>[false,true].flatMap(hard=>
    sequence(120,()=>mathProblem(k,hard))))`);
  assert.equal(questions.length,2640);
  const cues=run('NARRATION'),lines=run('mathLines');
  for(const q of questions){
    tasks.add(q.task);
    const {d,choices,answer,task}=q;
    assert.ok(cues[q.speakText]&&cues[lines[q.tip]],task);
    assert.equal(choices.length,task==='heavy'?2:3,task);
    assert.equal(choices.filter(c=>c.isAnswer).length,1,task);
    assert.equal(choices.find(c=>c.isAnswer).value,answer,task);
    assert.equal(new Set(choices.map(c=>c.value)).size,choices.length,task);
    if(typeof answer==='number')assert.ok(answer>=0&&answer<=(q.hard?20:10),task);
    if(q.topic==='add'||q.topic==='sub'){
      assert.equal(answer,task==='sub'?d.a-d.b:d.a+d.b);
      assert.ok(Math.max(d.a,d.b,answer)<=(q.hard?20:10));
    }
    if(q.topic==='grid'){
      assert.ok([d.u,d.v,d.x,d.y].every(n=>n>=1&&n<=d.size));
      assert.equal(answer,'('+d.u+', '+d.v+')');
      assert.equal(d.size,q.hard?5:3);
    }
    if(task==='compare'){
      const calc=t=>{const [a,op,b]=t.split(' ');return !op?+a:op==='+'?+a + +b:a-b};
      assert.equal(calc(d.left),d.a);assert.equal(calc(d.right),d.b);
      assert.equal(answer,d.a===d.b?'=':d.a<d.b?'<':'>');
    }
    if(task==='stats')assert.equal(answer,Math.abs(d.a-d.b));
    if(task==='count')assert.equal(answer,d.fruits.filter(x=>x==='apple').length);
    if(task==='mirror')assert.equal([...d.form].map(i=>Math.floor(i/3)*3+2-i%3).sort().join(''),answer);
    if(task==='sides'||task==='corners')assert.equal(d.n,answer);
    if(task==='estimate')assert.ok(choices.every(c=>c.isAnswer||Math.abs(c.value-d.n)>Math.abs(answer-d.n)));
    if(['measure','ruler'].includes(task))assert.equal(d.end-d.start,answer);
    if(q.topic==='space')assert.equal(d.heights.reduce((a,b)=>a+b),answer);
    if(q.topic==='split')assert.equal(d.a+answer,d.total);
    if(task==='pattern')assert.equal(answer,d.row[d.row.length%d.period]);
    if(task==='series')assert.equal(answer,d.row.at(-1)*2-d.row.at(-2));
    if(task==='odd')assert.equal(d.faces.filter(n=>n===d.faces[answer]).length,1);
    if(task==='wings'||task==='horns')assert.deepEqual(Array.from(d.faces,n=>!!(n&(task==='wings'?2:1))),[0,1,2].map(i=>i===answer));
    if(q.topic==='logic'&&q.hard)assert.equal(task,['neither','noWing','noHorn','both'][answer]);
  }
  assert.equal(tasks.size,29);
  assert.ok(run(`MATH_TOPICS.every(k=>sequence(30,i=>{
    const q=mathProblem(k,i%2===0);
    q.angle=i/5;q.hinted=i%3===0;q.solved=i%4===0;
    const s=mathDiagram(q);
    return s&&!/NaN|undefined|Infinity/.test(s);
  }).every(Boolean))`));
});

test('math remembers the current problem and covers all eleven topics over two full mixes', () => {
  const {run}=lesson();
  run(`Object.assign(store.prefs,{lang:'math',mathDifficulty:'hard',mathGame:'guard'});
    session.started=true;
    const untouched=JSON.stringify([store.stamps.days,store.stamps.pending,store.voyage,store.weakItems,store.masteryStats,store.recentDraws]);
    const topics=[];
    for(let i=0;i<2;i++){
      session.budgets={};
      for(let j=0;j<6;j++){
        const q=drawQuestion('math','mix');
        if(drawQuestion('math','mix')!==q)throw Error('hidden redraw');
        if(!j)q.hinted=true;
        topics.push(q.topic);
        mathHit(q);
        challenge().step=j+1;
      }
      stampWin();
    }`);
  assert.equal(run('new Set(topics).size'),11);
  assert.equal(run('new Set(topics.slice(0,6)).size'),6);
  assert.equal(run('new Set(topics.slice(-6)).size'),6);
  // The second mix still rotates topics but is now practice.
  assert.equal(run('Object.values(store.math.skills).reduce((n,s)=>n+s.clean,0)'),5);
  assert.equal(run('session.practiceWin'),true);
  assert.equal(run('store.math.badges.length'),1);
  assert.ok(run('store.math.worn===store.math.badges[0]'));
  assert.equal(run("dailyProgress().subjects.math"),'hard');
  assert.equal(run("dailyProgress().left.join()"),'zh,en');
  assert.ok(run('untouched===JSON.stringify([store.stamps.days,store.stamps.pending,store.voyage,store.weakItems,store.masteryStats,store.recentDraws])'));
  assert.equal(run("drawQuestion('math','space').topic"),'space');
});

test('an unbound new browser starts at zero on every reopening, then earns each seal only once',()=>{
  const {run}=recoveryLesson();
  run("day='2031-04-01';reopen()");
  for(const scenario of ["reopen()", "seed({})", "saveStore();reopen()"]){
    run(scenario);
    assert.equal(run('store.stamps.days.length + store.stamps.pending + store.coins + store.stars + store.voyage.cleared'),0);
    assert.equal(run('restoreFirstGate()'),false);
    assert.equal(run('!!store.cloudLink'),false);
  }
  for(let i=1;i<=3;i++){
    run("day='2031-04-0"+i+"';for(const lang of ['en','math','zh','zh']){store.prefs.lang=lang;stampWin()}saveStore();reopen()");
    assert.equal(run('store.voyage.cleared'),i);
    assert.equal(run('store.stamps.pending'),i===3?1:0);
    assert.equal(run('store.stamps.days.length'),i%3);
  }
});

test('initial stamp remains a single day after migration, never in test, reset or paid-out profiles', () => {
  const {run}=lesson();
  run(`const mem={};window.localStorage={getItem:key=>mem[key],setItem:(k,v)=>mem[k]=v};
    function loadKid(raw){mem[STORAGE_KEY]=raw&&JSON.stringify(raw);return loadStore('kid')}
    const fresh=loadKid({stamps:{zh:["2026-12-28"]}});`);
  assert.equal(run("fresh.stamps.days.join()"),'2026-12-28');
  assert.equal(run("fresh.stamps.pending+fresh.coins"),0);
  assert.equal(run("loadStore('test').stamps.days.length"),0);
  assert.equal(run("loadKid(fresh).stamps.days.length"),1);
  assert.equal(run("loadKid(DEFAULT_STORE).stamps.days.length"),0);
  assert.equal(run("loadKid({coins:3,stamps:{}}).stamps.days.length"),0);
  assert.equal(run("loadKid({stamps:{pending:1}}).stamps.days.length"),0);
  run(`let day='2026-12-29';getTodayKey=()=>day;`);
  assert.equal(run("loadKid({stamps:{zh:['2026-12-28']}}).stamps.days.length"),1);
  assert.equal(run("loadKid({dayOneApplied:true,stamps:{zh:['2026-12-28'],en:['2026-12-28']}}).stamps.days.length"),1);
  run(`Object.assign(store,fresh);
    function complete(){for(const id of SUBJECTS){store.prefs.lang=id;stampWin()}}
    complete();complete()`);
  assert.equal(run("dailyProgress().count"),2);
  assert.equal(run("store.stamps.pending"),0);
  run("day='2026-12-30';complete();complete()");
  assert.equal(run("store.stamps.pending"),1);
  assert.equal(run("loadKid(store).stamps.days.length"),0);
});

function recoveryLesson() {
  const {run,nodes}=lesson();
  run(`
    let day='2026-12-30';
    getTodayKey=()=>day;
    const mem={};
    window.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>mem[k]=v};
    function reopen(){Object.assign(store,loadStore(activeProfile))}
    function seed(raw){mem[STORAGE_KEY]=JSON.stringify(raw);reopen()}
    reopen();
  `);
  return {run,nodes};
}

test('first gate recovery requires a real Dec 29 seal or a parent, never the initial stamp alone',()=>{
  const {run}=recoveryLesson();
  run("seed({dayOneApplied:true,stamps:{days:['2026-12-28']}})");
  assert.equal(run('store.voyage.cleared'),0);
  assert.equal(run('store.stamps.days.join()'),'2026-12-28');
  run(`store.stars=42;store.unlockedCars=['phoenix'];store.awake.eggs=1;
    store.stamps.date=day;store.stamps.subjects={en:'hard'};
    store.masteryStats.glue_so={streak:3};store.weakItems.robot={count:2};
    const expected=structuredCloneFallback(store);
    expected.voyage.cleared=1;expected.voyage.clearedOn='2026-12-29';
    expected.stamps.days.push('2026-12-29');`);
  assert.equal(run('restoreFirstGate()'),true);
  assert.equal(run('JSON.stringify(store)===JSON.stringify(expected)'),true);
  assert.equal(run('reopen();restoreFirstGate()'),false);
  assert.equal(run("dailyProgress().left.join()"),'zh,math');
  assert.equal(run('todaysQuest().stage'),2);
  assert.equal(run('dailyProgress().count'),2);
  assert.equal(run('store.coins+store.stamps.pending'),0);
  run("for(const lang of ['math','zh','zh']){store.prefs.lang=lang;stampWin()}reopen()");
  assert.equal(run('store.stamps.pending'),1);
  assert.equal(run('store.voyage.cleared'),2);
  assert.equal(run('restoreFirstGate()'),false);
  assert.equal(run("day='2026-12-31';todaysQuest().stage"),3);
});

test('repair uses the dated receipt, preserves paid rewards, and skips test and advanced saves',()=>{
  const {run}=recoveryLesson();
  for(const stamps of [{days:['2026-12-28','2026-12-29']},{days:[],pending:1,finished:'2026-12-29'}]){
    run('seed({stamps:'+JSON.stringify(stamps)+'})');
    assert.equal(run('store.voyage.cleared'),1);
    assert.equal(run('store.voyage.clearedOn'),'2026-12-29');
    assert.equal(run('restoreFirstGate()'),false);
    assert.deepEqual(Array.from(run('store.stamps.days')),stamps.days);
    assert.equal(run('store.stamps.pending'),stamps.pending||0);
  }
  run("seed({coins:1,stamps:{days:[]}})");
  assert.equal(run('restoreFirstGate()'),true);
  assert.equal(run('store.stamps.days.length+store.stamps.pending'),0);
  assert.equal(run('store.coins'),1);
  run("seed({voyage:{cleared:33,clearedOn:day}})");
  assert.equal(run('restoreFirstGate()'),false);
  assert.equal(run('store.voyage.cleared'),33);
  run("day='2026-12-29';seed(DEFAULT_STORE)");
  assert.equal(run('restoreFirstGate()'),false);
  run(`day='2026-12-30';activeProfile='test';
    mem[STORAGE_KEY_TEST]=JSON.stringify({stamps:{days:['2026-12-29']}});reopen()`);
  assert.equal(run('restoreFirstGate()'),false);
  assert.equal(run('store.voyage.cleared'),0);
});

test('a stale tab, broken save or failed write cannot replace progress or report recovery',()=>{
  const {run}=recoveryLesson();
  run("seed({stamps:{days:['2026-12-28']}})");
  run(`const newer=JSON.stringify({voyage:{cleared:3},stars:57});mem[STORAGE_KEY]=newer;`);
  assert.equal(run('restoreFirstGate()'),false);
  assert.equal(run('saveStore()'),false);
  assert.equal(run('mem[STORAGE_KEY]===newer'),true);
  run("mem[STORAGE_KEY]='{';reopen()");
  assert.equal(run('saveStore()'),false);
  assert.equal(run('mem[STORAGE_KEY]'),'{');
  run("seed({stamps:{days:['2026-12-28']}});window.localStorage.setItem=()=>{throw Error('quota')}");
  assert.equal(run('restoreFirstGate()'),false);
  assert.equal(run('store.voyage.cleared'),0);
  assert.equal(run('store.stamps.days.length'),1);
  assert.equal(run('window.localStorage.setItem=()=>{};restoreFirstGate()'),false);
  assert.equal(run('store.voyage.cleared'),0);
});

test('the daily rule is visible in all three settings panels and offline assets',()=>{
  const {run,nodes}=lesson();
  for(const lang of ['zh','en','math']){
    run("store.prefs.lang='"+lang+"';renderParentSettings()");
    assert.match(nodes.settingsBody.innerHTML,/中文、英语、数学各通关一局/);
    assert.doesNotMatch(nodes.settingsBody.innerHTML,/数学选玩|中英各通关/);
  }
  for(const [,path] of html.matchAll(/<link rel="stylesheet" href="(\.\/assets\/[^"]+)"/g))assert.ok(read('./sw.js').includes(path));
  assert.match(run('guideLines.guide9'),/三科/);
});

test('the learned move alone controls both casts and the finishing label for every hero', () => {
  const {run}=lesson();
  run(`store.prefs.gameType='battle';
    const effects=[],spoken=[];
    SoundFX.atkUlt=x=>effects.push(x);Confetti.launch=()=>{};
    triggerBattleFx=(t,k,x)=>effects.push(x);
    renderBattleArena=renderShellChrome=playMove=stampWin=animateStarToChest=()=>{};
    afterAnswer=line=>spoken.push(line.text);
    buildUltSvgMarkup=()=>{throw Error('second hero overlay')};
    for(let h=0;h<HEROES.length;h++){
      store.prefs.hero=h;
      for(const id of Object.keys(MOVES)){
        for(const n of [2,5]){
          Object.assign(session.battle,{qCount:n,monsterHp:12,skill:id});
          resolveBattleAttack(null,null,id);
          if(effects.pop()!==MOVES[id].effect||effects.pop()!==MOVES[id].effect||spoken.pop()!==guideLines[id+'Move'])throw Error(id);
        }
        showQuestWin();
        if(el('winMove').hidden||!el('winMove').innerHTML.includes(MOVES[id].name))throw Error(id);
      }
    }
    store.prefs.gameType='build';showQuestWin();`);
  assert.ok(run("el('winMove').hidden"));
});

test('online bookmarks move to the new game URL, while standalone and offline launches stay local',()=>{
  const code=html.split('<script type="text/javascript">')[1].split('</script>')[0];
  const root='https://marsind7.github.io/gary-dashboards/';
  const path=JSON.parse(read('../dashboards.json')).dashboards.find(d=>d.id==='flashcards');
  assert.ok(path.hidden);
  const game=new URL(path.url,root).href;
  assert.equal(game,root+'game-for-sheeran-koo/');
  const manifest=JSON.parse(read('./manifest.json'));
  assert.equal(new URL(manifest.id,game).href,root+'flashcards/');
  for(const route of [root+'flashcards/',game]){
    assert.equal(new URL(manifest.start_url,route).href,route);
    assert.equal(new URL(manifest.scope,route).href,route);
  }
  function open(name,onLine=true,standalone=false,mode='browser'){
    let target;
    const location=new URL(name,root);
    location.replace=href=>{target=href};
    runInContext(code,createContext({URL,location,navigator:{onLine,standalone},
      matchMedia:query=>({matches:query==='(display-mode: '+mode+')'})}));
    return target;
  }
  assert.equal(open('flashcards/'),game);
  assert.equal(open('flashcards/index.html?v=daily-11#today'),game+'?v=daily-11#today');
  assert.equal(open(game),undefined);
  assert.equal(open('flashcards/',false),undefined);
  assert.equal(open('flashcards/',true,true),undefined);
  assert.equal(open('flashcards/',true,false,'standalone'),undefined);
  assert.equal(open('flashcards/',true,false,'fullscreen'),undefined);
});

test('a five-second first question still plays once, without giving away the answer', async () => {
  const {run}=recordedLesson();
  run(`
    let release, hints=0;
    const savedFetch=fetch;
    fetch=(...args)=>new Promise(ok=>{release=()=>ok(savedFetch(...args))});
    audibleHint=()=>hints++;
    const q=session.currentQ=generateEnQuestion('listen');
    const pending=SpeechFX.speak(q.speakText,'en');
  `);
  await new Promise(resolve=>setImmediate(resolve));
  run('tick(5300);release()');
  await run('pending');
  assert.equal(run('played.length'),1);
  assert.equal(run('hints'),0);
  assert.equal(run('played[0].start===NARRATION[q.speakText][1]'),true);
  run('played[0].source.onended()');
  assert.equal(run('timers.size'),0);
});

test('a pending voice must not start after a silent question change',async()=>{
  const {run}=recordedLesson();
  await run(`
    const q=session.currentQ=generateEnQuestion('listen');
    const old=SpeechFX.speak(q.speakText,'en');
    session.currentQ=generateEnQuestion('letter');
    old
  `);
  assert.equal(run('played.length'),0);
  assert.equal(run('timers.size'),0);
});

test('a fresh tab can read a saved pack before a service worker controls it',async()=>{
  const {run}=recordedLesson();
  run(`
    const file=NARRATION_FILES[NARRATION.clock[0]];
    const cache=new Map([['https://island.test/game-for-sheeran-koo/assets/island/'+file,{ok:true,arrayBuffer:async()=>file}]]);
    document.baseURI='https://island.test/flashcards/';
    window.islandFiles=null;
    const navigator={serviceWorker:{controller:null}};
    const caches=window.caches={match:async url=>cache.get(String(url)),open:async()=>({match:async url=>cache.get(String(url))})};
    fetchOK=false;
  `);
  await run("SpeechFX.speak('clock','en')");
  assert.equal(run('played.length'),1);
  assert.equal(run('fetched.length'),0);
});

test('a transient voice server error is retried with foreground priority',async()=>{
  const {run}=recordedLesson();
  run(`
    const tries=[];
    const onlineFetch=fetch;
    fetch=async (file,options)=>{tries.push(options?.priority);return tries.length===1?{ok:false,status:503}:onlineFetch(file)};
    const pending=SpeechFX.speak('clock','en');
  `);
  await new Promise(resolve=>setImmediate(resolve));
  run('tick(1500)');
  await run('pending');
  assert.equal(run('played.length'),1);
  assert.deepEqual([...run('tries')],['high','high']);
});

test('recording progress uses the actual byte sizes, including a reused effect pack',()=>{
  const {run}=lesson();
  const names=run('NARRATION_FILES');
  const sizes=Array.from(names,n=>readFileSync(new URL('./assets/island/'+n,import.meta.url)).length);
  assert.deepEqual(run("typeof NARRATION_BYTES==='undefined'?[]:NARRATION_BYTES").slice().join(','),sizes.join(','));
});


test('the saved progress counts current voice bytes only and distinguishes activation from full playback',async()=>{
  const {run}=recordedLesson();
  run(`
    document.baseURI='https://island.test/game-for-sheeran-koo/';
    window.islandFiles=null;
    el('settingsOverlay').classList={contains:()=>true};
    el('voiceOffline').isConnected=true;
    const reg={installing:{},active:null};
    const navigator=window.navigator={onLine:true,serviceWorker:{getRegistration:async()=>reg}};
    const stored=new Set(['old-pack.mp3','art.webp',...NARRATION_FILES.slice(0,3)]);
    const caches=window.caches={has:async()=>true,open:async()=>({keys:async()=>[...stored].map(f=>({url:islandUrl(f)}))})};
  `);
  await run('showVoiceStatus()');
  const progress=run("el('voiceOffline').textContent");
  const sizes=run('NARRATION_BYTES');
  const total=sizes.reduce((a,b)=>a+b,0);
  const rest=sizes.slice(3).reduce((a,b)=>a+b,0);
  assert.ok(progress.includes(Math.floor(100*(total-rest)/total)+'% · 剩余 '+(rest/1e6).toFixed(1)+' MB'));
  await run('NARRATION_FILES.forEach(f=>stored.add(f));showVoiceStatus()');
  assert.doesNotMatch(run("el('voiceOffline').textContent"),/可以离线/);
  await run("reg.installing=null;reg.active={state:'activated'};showVoiceStatus()");
  assert.match(run("el('voiceOffline').textContent"),/可以离线/);
});

test('recovery after a dropped network replays the same unsolved question at most once',async()=>{
  const {run}=recordedLesson();
  await run(`
    const q=session.currentQ=generateEnQuestion('listen');
    session.started=true;
    audibleHint=()=>{q.audioFallback=true};
    fetchOK=false;
    SpeechFX.speak(q.speakText,'en')
  `);
  run('fetchOK=true;SpeechFX.reconnect();SpeechFX.reconnect()');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(run('played.length'),1);
  assert.equal(run('q.audioFallback'),true);
  assert.equal(run('session.currentQ===q'),true);
});

test('fresh visitors can preview both voices even if every MP3 URL is blocked',async()=>{
  const {run}=recordedLesson();
  run(`
    let tap;
    window.islandFiles=null;
    window.navigator={serviceWorker:{controller:null}};
    document.baseURI='https://island.test/game-for-sheeran-koo/';
    el('settingsBody').addEventListener = (name, fn) => { tap=fn; };
    SoundFX.unlock=()=>{};
    fetchOK=false;
    bindVoicePanel();
  `);
  for(const pace of ['normal','slow']){
    for(const lang of ['zh','en']){
      run(`store.prefs.readingPace='${pace}';tap({target:{closest:()=>({dataset:{preview:'${lang}'}})}})`);
      await new Promise(resolve=>setImmediate(resolve));
      const last=run('played.at(-1)');
      assert.ok(last && last.length>1);
      assert.ok(last.file.byteLength>10000);
      last.source.onended();
    }
  }
  assert.equal(run('fetched.length'),0);
  assert.equal(run('played.length'),4);
  assert.equal(run('new Set(played.map(p=>p.start)).size'),4);
});

test('stopping speech while a retry is waiting releases the network for the new question', async()=>{
  const {run}=recordedLesson();
  run(`
    fetch=async file=>{fetched.push(file);return {ok:false,status:503}};
    const pending=SpeechFX.speak('clock','en');
  `);
  await new Promise(resolve=>setImmediate(resolve));
  run('SpeechFX.stop();tick(1500)');
  await run('pending');
  assert.equal(run('fetched.length'),1);
  assert.equal(run('played.length'),0);
});

test('neutral generic bank covers every theme, image, letter puzzle, and mode without personal progress', () => {
  const {run}=lesson();
  assert.equal(run('GAME_DATA.zh.chars.filter(c=>c.learned||c.mastered).length'),0);
  assert.equal(run('GAME_DATA.en.words.filter(w=>w.learned||w.mastered).length'),0);
  assert.equal(run('getActiveZhPool().length'),19);
  const all=run('GAME_DATA.en.words');
  assert.equal(run('getActiveEnPool().length'),all.length);
  assert.equal(new Set(all.map(w=>w.id)).size,all.length);
  assert.equal(new Set(all.map(w=>w.word.toLowerCase())).size,all.length);
  assert.equal(all.slice(0,34).map(w=>w.word).join(' '),
    'snow train cloud island mango bridge knock door rocket star shark dino robot gear clock music lava pirate gold penguin forest cake candy magic apple cart spoon cow duck fire truck rain boot splash');
  assert.ok(all.every((w,i)=>w.id==='en_'+String(i+1).padStart(2,'0')));
  const images=new Set();
  for(const w of all) {
    const art=run(`picture('${w.word}')`);
    assert.match(art,/class="tile-img/,w.word);
    assert.ok(!images.has(art),w.word);
    images.add(art);
    for(const [,sheet] of art.matchAll(/var\(--(words\d+)\)/g)){
      assert.ok(read('./sw.js').includes('/'+sheet+'.webp'),sheet);
    }
    if(w.letter) {
      assert.equal(w.letter.mask.replace('_',w.letter.missing),w.word);
      assert.equal(new Set(w.letter.choices).size,3);
      assert.ok(w.letter.choices.includes(w.letter.missing));
    }
  }
  const allThemes=[...new Set(all.map(w=>w.themeKey))];
  assert.ok(allThemes.length>=15);
  // Neutral guest mode (no personal progress) can draw questions across every English mode
  for(const mode of ['listen','pair','order','story','letter','phonics']) {
    const q=run(`drawQuestion('en','${mode}')`);
    assert.ok(all.some(w=>w.id===q.itemId),'guest '+mode);
  }
  // Generically enable every theme in the full bank to validate per-theme pools and question generators
  assert.equal(run(`applyNotionProgressOverlay(${JSON.stringify({version:2,learnedEnThemes:allThemes})},'generic-all-themes')`),true);
  assert.equal(run('getActiveEnPool().length'),all.length);
  for (const key of allThemes) {
    const group=all.filter(w=>w.themeKey===key);
    assert.ok(group.length>=1 && group.length<=8,key);
    run(`store.prefs.enGroup="theme:${key}"`);
    assert.deepEqual(Array.from(run('getActiveEnPool()'),w=>w.id),Array.from(group,w=>w.id));
    const hasLetter=group.some(w=>Boolean(w.letter));
    const modes=group.length>=5?['listen','pair','order','story','letter','phonics']:['listen','pair','story','phonics'];
    for(const mode of modes) {
      const rounds=run(`Array.from({length:6},()=>drawQuestion('en','${mode}'))`);
      for(const q of rounds){
        if(mode!=='letter'||hasLetter) assert.ok(group.some(w=>w.id===q.itemId),key+' '+mode);
        if(mode==='order')assert.ok(q.parts.length<=5,key);
        else assert.equal(q.choices.filter(c=>c.isAnswer).length,1);
        if(['story','listen','pair'].includes(mode)){
          assert.equal(new Set(q.choices.map(c=>c.word)).size,q.choices.length);
        }
        if(mode==='story') {
          const spoken=q.storyTemplate.toLowerCase().match(/[a-z]+/g);
          assert.ok(!q.choices.some(c=>spoken.includes(c.word.toLowerCase())),q.storyTemplate);
        }
      }
    }
  }
  assert.equal(run('GAME_DATA.en.glueWords.length'),12);
});

test('protected progress overlay filters Chinese and English pools cleanly with synthetic fixtures', () => {
  const {run,nodes}=lesson();
  const all=run('GAME_DATA.en.words');
  const syntheticProgress={
    version:2,
    updatedAt:'2026-01-01 09:00',
    syncedAt:'2026-01-01T01:00:00.000Z',
    learnedZhChars:['山','云'],
    masteredZhChars:['山'],
    learnedEnThemes:['concert-night','water-lab'],
    masteredEnThemes:['concert-night'],
  };
  assert.equal(run(`applyNotionProgressOverlay(${JSON.stringify(syntheticProgress)},'synthetic-test')`),true);
  assert.deepEqual(Array.from(run('getActiveZhPool()'),c=>c.char),['山','云']);
  assert.equal(run("GAME_DATA.zh.chars.find(c=>c.char==='山').mastered"),true);
  assert.equal(run("GAME_DATA.zh.chars.find(c=>c.char==='云').mastered"),false);
  const expectedEn=all.filter(w=>syntheticProgress.learnedEnThemes.includes(w.themeKey));
  assert.equal(run('getActiveEnPool().length'),expectedEn.length);
  assert.ok(expectedEn.every(w=>w.learned && !!w.mastered===syntheticProgress.masteredEnThemes.includes(w.themeKey)));
  run('renderParentSettings()');
  assert.ok(nodes.settingsBody.innerHTML.includes('按闪卡练习'));
  for (const key of syntheticProgress.learnedEnThemes) {
    const group=all.filter(w=>w.themeKey===key);
    assert.ok(nodes.settingsBody.innerHTML.includes('value="theme:'+key+'"'));
    run(`store.prefs.enGroup="theme:${key}"`);
    assert.deepEqual(Array.from(run('getActiveEnPool()'),w=>w.id),Array.from(group,w=>w.id));
    for(const mode of ['listen','pair','story']) {
      const rounds=run(`Array.from({length:8},()=>drawQuestion('en','${mode}'))`);
      for(const q of rounds){
        assert.ok(group.some(w=>w.id===q.itemId),key+' '+mode);
        assert.ok(q.choices.every(c=>c.learned));
      }
    }
  }
  assert.equal(run("applyNotionProgressOverlay({learnedEnThemes:['concert-night']},'synthetic-narrow')"),true);
  assert.equal(run('store.prefs.enGroup'),'learned');
  assert.equal(run("getActiveEnPool().map(w=>w.word).join(' ')"),'music guitar drum ball band toy');
  assert.equal(run("applyNotionProgressOverlay({learnedZhChars:[],learnedEnThemes:[]},'empty')"),false);
  assert.equal(run("getActiveEnPool().map(w=>w.word).join(' ')"),'music guitar drum ball band toy');
});

test('a pre-expansion cache or empty payload cannot wipe valid cached progress during an offline upgrade',async()=>{
  const {run}=lesson();
  run(`window.location={protocol:'file:'};renderShellChrome=()=>{};
    store.cachedNotionProgress={version:1,learnedEnThemes:['concert-night']};
    store.prefs.enGroup='theme:water-lab'`);
  await run('tryLoadExternalData()');
  assert.equal(run('learnedEnSets().size'),0);
  assert.equal(run('getActiveEnPool().length'),run('GAME_DATA.en.words.length'));
  assert.equal(run('store.prefs.enGroup'),'theme:water-lab');
  run("store.cachedNotionProgress={version:2,learnedZhChars:['山','云'],learnedEnThemes:['concert-night']}");
  await run('tryLoadExternalData()');
  assert.equal(run('learnedEnSets().size'),1);
  assert.equal(run('store.prefs.enGroup'),'learned');
  assert.equal(run("applyProtectedNotionProgress({version:2,learnedZhChars:[],learnedEnThemes:[]},'empty')"),false);
  assert.equal(run('learnedEnSets().size'),1);
  assert.equal(run('store.cachedNotionProgress.learnedEnThemes.length'),1);
});

test('all story choices avoid other audible words and ambiguous animal answers', () => {
  const {run}=lesson();
  const problems=run(`(()=>{
    const all=GAME_DATA.en.words, failures=[];
    for(const w of all) {
      const words=all.filter(x=>x.themeKey===w.themeKey);
      for(const sentence of [w.story,...w.moreStories]) {
        const heard=new Set(sentence.toLowerCase().match(/[a-z]+/g));
        const others=storyOthers(words,all,w,sentence);
        if (others.length!==2 || new Set([w,...others].map(x=>x.id)).size!==3 ||
            others.some(x=>heard.has(x.word.toLowerCase()))) failures.push(sentence);
        if (['shark','whale'].includes(w.word) &&
            others.some(x=>['shark','whale','turtle','dolphin','fish'].includes(x.word))) failures.push(sentence);
      }
    }
    return failures;
  })()`);
  assert.deepEqual(Array.from(problems),[]);
});

test('a new card uses the original weak-item and five-round theme review policy',()=>{
  const {run}=lesson();
  run(`
    store.prefs.difficulty='hard';
    const cards=GAME_DATA.en.words.filter(w=>w.themeKey==='building-workshop');
    const word=cards.find(w=>w.word==='torch');
    const pass=w=>{recordMasteryResult({itemId:w.id},false);finishMasteryRound()};
    recordMistake(word.id);
    for(const c of cards) for(let i=0;i<(c===word?4:5);i++)pass(c);
  `);
  assert.equal(run('getWeeklyWeakTop3("en")[0].label'),'torch');
  assert.equal(run('getMasteryRadar("en").themes.length'),0);
  run('pass(word)');
  assert.match(run('getMasteryRadar("en").themes[0]'),/建造工坊.*torch/);
});

test('only gate 40 has the Storm King, including in a previous 25-gate save',()=>{
  const {run}=lesson();
  run(`store.voyage=voyageState({cleared:25,storm:true,buddy:'tempest'});
    store.prefs.gameType='battle';session.started=true`);
  assert.equal(run('currentBuddy()'),'tempest');
  assert.equal(run('todaysQuest().stage'),26);
  assert.equal(run('WORLDS.map(w=>w.name).join()'),'迷雾森林,熔岩火山,深海王国,冰雪大陆,天空城,机械都市,海底遗迹,星空之城');
  for(let n=1;n<=40;n++){
    run(`resetBattleWithNewMonster();session.visit=${n};prepareDuel({})`);
    assert.equal(run('opponentId()==="tempest"'),n===40);
    if(n%5===0)assert.equal(run('opponent().speciesId||opponent().id'),run(`WORLDS[worldFor(${n})].guard`));
  }
  assert.equal(run('getTotalMuseumItems()'),100);
  assert.deepEqual([0,1,2,3,4,5,6].map(i=>run(`duelPhase({...session.battle,qCount:${i}})`)),
    ['armor','armor','armor','summon','summon','awaken','']);
});

test('skill and buddy progress share first subject wins, while eggs wait for three subjects',()=>{
  const {run}=lesson();
  run(`getTodayKey=()=> '2027-01-01';store.prefs.gameType='battle';
    store.prefs.mathGame='battle';store.defeatedMonsters=['dragon__mc'];store.voyage.buddy='dragon__mc';
    Object.assign(session.battle,{stage:25,elite:'griffin',skill:'spark'});
    function win(k){store.prefs.lang=k;stampWin()}win('zh');win('zh')`);
  assert.equal(run('store.awake.moves.spark'),1);
  assert.equal(run('store.awake.pals.dragon__mc'),1);
  assert.equal(run('store.awake.found.griffin'),'2027-01-01');
  assert.equal(run('store.awake.eggs'),0);
  run("win('math');win('en');win('math');store.awake=awakeState(JSON.parse(JSON.stringify(store.awake)))");
  assert.equal(run('moveName("spark")'),'连锁闪电');
  assert.equal(run('palRank("dragon__mc")'),2);
  assert.equal(run('store.awake.eggs'),1);
  assert.ok(run('hatchOne()'));
  assert.equal(run('hatchOne()'),null);
  run("getTodayKey=()=> '2027-01-02';win('zh');win('math')");
  assert.equal(run('moveName("spark")'),'雷霆审判');
  assert.equal(run('getTotalMuseumItems()'),100);
});

test('spaced practice runs on days 1/3/7/14, one step per day, hints restart it, weak words first',()=>{
  const {run}=lesson();
  run(`let day=1;getTodayKey=()=> '2027-01-'+String(day).padStart(2,'0');
    session.started=true;const q={itemId:'en_01',lang:'en'}, p=[{id:'en_01'},{id:'en_02'}];
    noteReview(q,false);`);
  for(let i=1;i<=16;i++){
    const due=[2,4,8,15].includes(i);
    assert.equal(run(`day=${i};!!dueReview(p)`),due);
    if(due)run('noteReview(q,false);noteReview(q,false)');
  }
  run("noteReview(q,true);day=17;store.weakItems.en_02={lastWrongDay:'2027-01-15'}");
  assert.equal(run('pickWeightedItem(p).id'),'en_02');
  assert.equal(run('pickWeightedItem(p).id'),'en_01');
  assert.equal(run('session.reviewId'),'en_02');
  run("activeProfile='test'");
  assert.ok(!run('dueReview(p)'));
});

test('choosing a map battle keeps all three languages on the same gate and leaves the default games intact',()=>{
  const {run}=lesson();
  run(`activeProfile='test';Object.assign(store.prefs,{gameType:'race',mathGame:'guard'});
    SoundFX.unlock=SpeechFX.stop=paintStamps=renderShellChrome=nextQuestion=()=>{};
    el('voyageOverlay').classList={remove(){}};
    el('startOverlay').classList={add(){},remove(){}};
    embark(40,'zh')`);
  for(const lang of ['zh','en','math']){
    run(`begin('${lang}');prepareDuel({})`);
    assert.ok(run("getGameType()==='battle'&&opponentId()==='tempest'"));
  }
  run("embark(30,'zh');begin('math');prepareDuel({})");
  assert.equal(run("opponentId()"),'rhino');
  run("goHome()");
  assert.equal(run('getGameType()'),'guard');
  assert.equal(run('store.prefs.gameType'),'race');
});

test('every partner has a story, unique combo and safe anniversary, every car has fitted parts',()=>{
  const {run}=lesson();
  run(`document.baseURI='https://example.org/';store.defeatedMonsters=VOXEL_MONSTERS.map(m=>m.id);store.voyage.storm=true;
    NEW_PALS.forEach(m=>store.awake.found[m.id]=getTodayKey());
    const team=shelfItems('monsters');`);
  assert.equal(run('team.length'),36);
  assert.equal(run('new Set(team.map(m=>palTale(m.id)[2])).size'),22);
  assert.ok(run(`team.every(m=>palDate(m.id)&&palTale(m.id)[0]&&palTale(m.id)[1]&&m.art)`));
  assert.ok(run(`VOXEL_CARS.length===15&&VOXEL_CARS.every(c=>{
    store.awake.garage[c.id]=[2,1,2,2];
    return tunedCar(c.id).includes('jet-2')&&tunedCar(c.id).includes('<circle')&&carFigure(c.id).includes('tuned-car');
  })`));
  assert.ok(run('materials().every(p=>p.art)&&!materials().some(p=>p.key.startsWith("gems-"))'));
  assert.equal(run("store.defeatedDates.dragon__mc='<script>';palDate('dragon__mc')"),'老朋友');
});

test('one egg per completed day even when saved up, never more than four unique hatchlings',()=>{
  const {run}=lesson();
  run(`let day=0;getTodayKey=()=> '2027-03-0'+day;
    for(day=1;day<=6;day++)for(const lang of ['math','zh','en','en']){store.prefs.lang=lang;stampWin()}
    store.awake=awakeState(JSON.parse(JSON.stringify(store.awake)));`);
  assert.equal(run('store.awake.eggs'),4);
  assert.equal(run('new Set(Array.from({length:4},hatchOne)).size'),4);
  assert.equal(run('hatchOne()'),null);
  assert.equal(run("store.stamps.pending"),2);
  assert.equal(run("store.voyage.cleared"),6);
});

test('an old Storm King mistake cannot put the final boss in an earlier battle',()=>{
  const {run}=lesson();
  run(`store.weakItems.zh_04={opponent:'tempest',lastWrongDay:'2026-12-01'};
    session.reviewId='zh_04';
    for(let n=1;n<FINAL_GATE;n++){
      resetBattleWithNewMonster();session.visit=n;
      const q={itemId:'zh_04'};prepareDuel(q);
      if(!q.rematch||opponentId()==='tempest'||q.visitor==='tempest')throw Error('gate '+n);
    }`);
});

test('review limits survive across redraws and a late return shifts the next interval',()=>{
  const {run}=lesson();
  run(`session.started=true;store.prefs.gameType='battle';let day='2027-01-01';getTodayKey=()=>day;
    const targets=['en_01','en_02','en_03','en_04'].map(id=>({id}));
    targets.forEach(x=>noteReview({itemId:x.id},false));
    noteReview({topic:'add'},false);day='2027-01-06';
    pickWeightedItem(targets);pickWeightedItem(targets)`);
  assert.ok(run('challenge().spaced===2&&!dueReview(targets)'));
  run(`session.budgets={};noteReview({topic:'add'},false);day='2027-01-07'`);
  assert.ok(run('!dueReview([{id:"math_add"}])'));
  assert.ok(run('day="2027-01-08";!!dueReview([{id:"math_add"}])'));
});

test('adaptive practice separates subjects and levels, counts each question once and can be paused',()=>{
  const {run}=lesson();
  run(`session.started=true;activeProfile='kid';store.prefs.difficulty='normal';
    for(let i=0;i<6;i++)notePractice({itemId:'en_15'},'clean')`);
  assert.equal(run('pace()'),1);
  assert.equal(run("store.prefs.lang='zh';pace()"),0);
  assert.equal(run("store.prefs.lang='en';store.prefs.difficulty='hard';pace()"),0);
  run(`let q={};notePractice(q,'hint');notePractice(q,'miss');notePractice(q,'clean');
    notePractice({},'miss');notePractice({},'hint');notePractice({},'clean')`);
  assert.equal(run("store.story.trends.en_hard.length"),4);
  assert.equal(run('pace()'),-1);
  assert.equal(run('isHardMode()'),true);
  assert.equal(run('store.story.adapt=false;pace()'),0);
  assert.equal(run("notePractice({},'miss');store.story.trends.en_hard.length"),4);
  assert.equal(run("activeProfile='test';store.story.adapt=true;pace()"),0);
  assert.equal(run("Object.keys(store.masteryStats).length"),0);
});

test('storybook passwords come from recent lessons, include glue and have recorded audio',()=>{
  const {run}=lesson();
  run(`store.recentDraws=[{id:'zh_04',text:'火山'},{id:'en_15',text:'clock'},{id:'glue_so',text:'I feel so happy!'}];
    const keys=bookKeys()`);
  assert.deepEqual(Array.from(run('keys'),k=>k.text),['火山','clock','so']);
  assert.ok(run("keys.every(k=>Object.hasOwn(NARRATION,k.audio))"));
  assert.equal(run("keys[2].audio"),'I feel so happy!');
  assert.ok(run("store.recentDraws=[];bookKeys().every(k=>!!NARRATION[k.audio])"));
});

test('cup checkpoints only advance once on a real finish, three subject wins dig three bones per day',()=>{
  const {run}=lesson();
  run(`let date='2026-12-15';getTodayKey=()=>date;store.prefs.gameType='race';
    session.race.qCount=6;session.race.heroPos=6;stampWin();stampWin()`);
  assert.equal(run('store.story.cups+store.story.track'),0);
  assert.equal(run('store.story.digs'),1);
  run(`session.cup={index:0};stampWin()`);
  assert.equal(run('store.story.track'),0);
  run(`date='2026-12-16';for(let i=0;i<3;i++){
    session.cup={index:i};
    store.prefs.lang=['en','zh','math'][i];
    stampWin();stampWin()
  }`);
  assert.equal(run('store.story.cups'),1);
  assert.equal(run('store.story.track'),0);
  assert.equal(run('store.story.digs'),4);
  assert.equal(run('store.stamps.days.length'),1);
  run("stampWin();store.story=storyState(JSON.parse(JSON.stringify(store.story)))");
  assert.equal(run('store.story.digs'),4);
  assert.equal(run("unearth(4)&&!unearth(4)&&!fitFossil(4,0)&&fitFossil(4,4)&&!fitFossil(4,4)"),true);
  assert.equal(run('store.story.digs'),3);
});

test('movie waits for the final hit, preserves the real finishing move and makes friendship optional',()=>{
  const {run}=lesson();
  run(`store.prefs.gameType='battle';session.started=true;
    Object.assign(session.battle,{stage:35,skill:'spark',rank:1,qCount:6});stampWin()`);
  assert.equal(run('hasMovie()'),false);
  run(`Object.assign(session.battle,{stage:40,storm:true,qCount:6});stampWin()`);
  assert.equal(run('hasMovie()'),false);
  run(`store.prefs.lang='zh';stampWin();
    store.story=storyState(JSON.parse(JSON.stringify(store.story)))`);
  assert.equal(run('hasMovie()&&awaitingFriend()'),true);
  assert.equal(run('store.story.reel.move'),'spark');
  assert.equal(run('store.story.reel.rank'),1);
  assert.equal(run('currentBuddy()'),null);
  assert.equal(run('store.voyage.storm'),false);
  assert.equal(run("acceptStorm();currentBuddy()"),'tempest');
  assert.equal(run("palRank('tempest')"),2);
  assert.equal(run("store.voyage.buddy=null;acceptStorm();currentBuddy()"),null);
  assert.equal(run('store.coins+store.stars'),0);
  assert.equal(run('store.story=storyState();hasMovie()'),true);
});

test('all story pages, including both branches and all 36 spoken glue sentences, render with the right cue',()=>{
  const {run}=lesson();
  run(`let output,spoken;storySheet=(title,scene,body)=>{output=body};SpeechFX.speak=(t,lang)=>{spoken=t};
    for(const g of GAME_DATA.en.glueWords)for(const text of g.sentences){
      store.recentDraws=[{id:g.id,text}];startBook();
      for(const path of [0,1]){
        reading.path=path;
        for(let i=0;i<6;i++){
          turnPage(i);
          if(!output||output.includes('undefined'))throw Error('page '+i);
          if(i===3&&!output.includes(path?'冰湖':'森林'))throw Error('branch');
          if(i===4&&(spoken!==text||!output.toLowerCase().includes('<mark>'+g.word.toLowerCase()+'</mark>')))throw Error(text);
        }
      }
    }
    for(const w of [...GAME_DATA.zh.chars,...GAME_DATA.en.words]){
      store.recentDraws=[{id:w.id}];
      const key=bookKeys()[w.char?0:1];
      if(!key.art||!NARRATION[key.audio])throw Error(w.id);
    }`);
  assert.equal(run("readingPicture({text:'大火',emoji:'🔥'})===picture('fire')"),true);
  assert.equal(run('store.stars+store.coins+Object.keys(store.masteryStats).length'),0);
});

test('support and stretch work within the selected curriculum, including all math generators',()=>{
  const {run}=lesson();
  run(`activeProfile='kid';session.started=true;
    for(const hard of [false,true])for(const mode of ['clean','hint']){
      store.prefs.mathDifficulty=store.prefs.difficulty=hard?'hard':'normal';
      store.prefs.lang='en';
      store.story.trends[paceKey()]=Array(12).fill(mode);
      const t={word:'cat'},items=[{word:'cap'},{word:'fish'}];
      if(gradedOthers(items,t)[0].word!==(mode==='clean'?'cap':'fish'))throw Error('distractors');
      for(let n=0;n<10;n++){
        const q=generateEnQuestion('glue');
        if(q.choices.filter(x=>x.isAnswer).length!==1||q.choices.length!==3)throw Error('glue');
      }
      store.prefs.lang='math';store.story.trends[paceKey()]=Array(12).fill(mode);
      for(const topic of MATH_TOPICS)for(let n=0;n<10;n++){
        session.budgets={};
        const q=drawMath(topic);
        if(q.hard!==hard||q.topic!==topic||!Number.isFinite(mathLoad(q))||drawMath(topic)!==q)throw Error(topic);
      }
    }`);
  assert.equal(run("store.stamps.pending+store.stars+store.coins"),0);
});

test('a day of three completed subjects allows three digs, even across reloads and a second skeleton',()=>{
  const {run}=lesson();
  run(`activeProfile='kid';store.prefs.gameType='build';
    for(let i=0;i<12;i++){
      getTodayKey=()=> '2026-12-1'+Math.floor(i/3);
      store.prefs.lang=SUBJECTS[i%3];
      stampWin();stampWin();
      if(store.story.digs!==1||!unearth(i%6)||unearth((i+1)%6))throw Error('dig '+i);
      store.story=storyState(JSON.parse(JSON.stringify(store.story)));
      if(!fitFossil(i%6,i%6))throw Error('fit '+i);
    }`);
  assert.equal(run('store.story.museum'),2);
  assert.equal(run("getTodayKey=()=> '2026-12-18';stampWin();remainingDigs()"),0);
  assert.equal(run('store.stamps.pending'),1);
  assert.equal(run('getTotalMuseumItems()'),100);
});

test('cup exits restore a suspended ordinary race with its own three-hint budget',()=>{
  const {run}=lesson();
  run(`Object.assign(store.prefs,{lang:'zh',gameType:'race',difficulty:'hard'});
    const regular=session.race;regular.qCount=2;regular.heroPos=2;challenge().hints=1;
    closeStory=renderShellChrome=SoundFX.unlock=SpeechFX.stop=nextQuestion=()=>{};
    el('startOverlay').classList={add(){},remove(){}};
    startCup('zh')`);
  assert.equal(run("session.race.qCount===0&&challenge().hints===3&&session.race!==regular"),true);
  assert.equal(run("leaveCup();session.race===regular&&session.race.qCount===2&&challenge().hints===1"),true);
  assert.equal(run("store.story.cups+store.story.track"),0);
});

test('every game pays only the first subject win, including offline reloads and ability changes',()=>{
  for(const game of ['build','battle','race','mine','rescue','guard']){
    const {run}=recoveryLesson();
    run(`store.prefs.lang='${game==='guard'?'math':'zh'}';store.prefs.gameType=store.prefs.mathGame='${game}';
      session.started=true;session.rescue.buddy=1;session.battle.skill='spark';
      session.race.rewardCarId='phoenix';session.battle.qCount=6;challenge().topics=['add'];
      stampWin(6);reopen()`);
    assert.equal(run('store.stars'),6);
    assert.equal(run('getTotalMuseumUnlocked()'),['rescue','guard'].includes(game)?0:1);
    run(`const snapshot=JSON.stringify(store);
      session.race.rewardCarId='jade-dragon';session.rescue.buddy=0;session.battle.skill='fire';
      session.battle.monsterId='dragon__lego';session.buildId='cake__mc';session.mine.gemId='moon-sapphire';
      stampWin(8);reopen()`);
    assert.equal(run('JSON.stringify(store)===snapshot && session.practiceWin'),true);
    run("day='2026-12-31';stampWin(6)");
    assert.equal(run('store.stars'),12);
  }
});

test('old gates and replay answers are practice, including hints, mistakes, mastery, badges and trophies',()=>{
  const {run}=recoveryLesson();
  run(`store.voyage.cleared=1;
    session.started=true;session.visit=1;store.prefs.lang='zh';
    store.prefs.difficulty='hard';store.masteryStats.zh_01={policy:2,streak:4};
    const before=JSON.stringify(store), q={lang:'zh',itemId:'zh_01'};
    recordMistake('zh_01');recordMasteryResult(q,true);noteReview(q,true);notePractice(q,'miss');rememberDraw(q);
    stampWin(8)`);
  assert.ok(run('JSON.stringify(store)===before && session.practiceWin'));
  run(`session.visit=2;stampWin(8);store.prefs.gameType='race';session.visit=null;
    session.cup={index:0};session.race.heroPos=6;session.race.qCount=6;stampWin(8)`);
  assert.equal(run('store.story.track'),0);
  assert.equal(run('store.stars'),8);
  assert.equal(run('store.stamps.subjects.zh'),'hard');
  assert.equal(run('store.voyage.cleared'),1);
  assert.ok(run("activeProfile='test';!practiceOnly()"));
});
test('English uses a shared four-date window before weak and scheduled choices, including old draws',()=>{
  const {run}=recoveryLesson();
  run(`session.started=true;store.prefs.lang='en';
    const dino=GAME_DATA.en.words.find(x=>x.word==='dino');
    store.awake.reviews[dino.id]={date:day,step:0,mode:'en:letter'};
    store.weakItems[dino.id]={count:4,lastWrongDay:day,cleanStreak:0};
    store.recentDraws=[{id:dino.id,mode:'en:letter',text:'dino',date:day}];saveStore();reopen();
    const oldWeak=JSON.stringify(store.weakItems);
    const days=['2026-12-30','2026-12-31','2027-01-01','2027-01-02'];
    Math.random=()=>0`);
  for(const [i,mode] of ['listen','story','letter','phonics','pair','order','glue'].entries()){
    const q=run(`day=days[${Math.floor(i/2)}];session.budgets={};session.usedIds.clear();drawQuestion('en','${mode}')`);
    assert.notEqual(q.itemId,run('dino.id'));
    assert.doesNotMatch((q.storyTemplate||q.speakText).toLowerCase(),/\bdino/);
    assert.ok(!q.choices.some(c=>c.word==='dino'));
    assert.equal(run('challenge().spaced||0'),0);
  }
  assert.ok(run('JSON.stringify(store.weakItems)===oldWeak'));
  assert.ok(run(`day='2027-01-03';session.usedIds.clear();session.budgets={};
    drawQuestion('en','listen').itemId===dino.id && session.reviewId===dino.id`));
});

test('English context rotation covers audible nouns in both directions and matches whole words',()=>{
  const {run}=recoveryLesson();
  run(`session.started=true;store.prefs.lang='en';Math.random=()=>.97;
    const dino=GAME_DATA.en.words.find(w=>w.word==='dino');
    const and=GAME_DATA.en.glueWords.find(w=>w.word==='and');
    const egg=GAME_DATA.en.words.find(w=>w.word==='egg');
    const context=(mode,text)=>({mode:'en:'+mode,id:mode==='glue'?and.id:egg.id,text,date:day});
    const spoken=and.sentences.find(s=>s.includes('dino'));`);
  for(const [mode,text] of [['glue','The shark and dino roar!'],['story','The spotted dino ____ cracks open!'],['story','I can ____ for dinosaur bones!']]){
    run(`store.recentDraws=[context('${mode}','${text}')]`);
    assert.ok(run(`!englishDeck().eligible([dino, GAME_DATA.en.words[0]]).includes(dino)`));
  }
  run(`store.recentDraws=[{id:dino.id,text:'dino',mode:'en:listen',date:day},
    context('glue',and.sentences[0]),context('glue',and.sentences[2]),
    context('story',egg.story),context('story',egg.moreStories[1])];
    session.enDeck=englishDeck();session.drawMode='en:glue'`);
  assert.notEqual(run('freshContext(and.id,and.sentences)'),run('spoken'));
  assert.doesNotMatch(run(`session.drawMode='en:story';freshContext(egg.id,[egg.story,...egg.moreStories])`),/dino/);
  assert.ok(run(`session.enDeck.overlaps('A dinosaur!')&&!session.enDeck.overlaps('dinomite')`));
});

test('English mixing reuses learned words across modes only after a break and covers all sight words',()=>{
  const {run}=lesson();
  const report=run(`(()=>{
    let seed=39,day,duplicates=0;Math.random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
    getTodayKey=()=>day;session.started=true;store.prefs.gameType='build';
    const themes=[...new Set(GAME_DATA.en.words.map(t=>t.themeKey))].slice(0,18);
    applyNotionProgressOverlay({learnedEnThemes:themes},'fixture');
    const pool=new Set(getActiveEnPool().map(w=>w.id)),seen=new Map,glue=new Set,core=new Set;
    for(let d=0;d<30;d++){
      day=new Date(Date.UTC(2027,0,1+d)).toISOString().slice(0,10);
      session.budgets={};session.usedIds.clear();
      for(let i=0;i<6;i++){
        session.roundIndex=i;
        const q=drawQuestion('en',englishMixMode(i));
        if(d-seen.get(q.itemId)<=3)duplicates++;
        seen.set(q.itemId,d);
        if(q.kind==='en_glue')glue.add(q.itemId);
        else if(pool.has(q.itemId))core.add(q.itemId);
        else throw Error('outside selected pool');
        noteReview(q,false);
      }
    }
    return [duplicates,glue.size,core.size,pool.size];
  })()`);
  assert.equal(report[0],0);
  assert.equal(report[1],12);
  assert.equal(report[2],report[3]);
});

test('cloud review dates count without local draws and free practice rotates without persisting',()=>{
  const {run}=recoveryLesson();
  run(`session.started=true;store.prefs.lang='en';store.stamps.date=day;store.stamps.subjects={en:'normal'};
    const pool=GAME_DATA.en.words.slice(0,12);getActiveEnPool=()=>pool;
    store.awake.reviews[pool[0].id]={date:'2026-12-29',step:0,mode:'en:story'};
    const before=JSON.stringify(store);Math.random=()=>0;
    const answers=Array.from({length:11},(_,i)=>{
      session.usedIds.clear();const q=drawQuestion('en','listen');noteReview(q,false);return q.itemId;
    });`);
  assert.ok(run('new Set(answers).size===11&&!answers.includes(pool[0].id)'));
  assert.ok(run('before===JSON.stringify(store)'));
  assert.ok(run('resetLanguageRounds();session.practiceDraws.length===0'));
});

test('small English pools fall back to the oldest eligible item and keep other formats in play',()=>{
  const {run}=recoveryLesson();
  run(`session.started=true;store.prefs.lang='en';
    const tiny=GAME_DATA.en.words.slice(0,3);getActiveEnPool=()=>tiny;
    store.recentDraws=tiny.map((w,i)=>({id:w.id,mode:'en:listen',text:w.word,date:['2026-12-29','2026-12-28',day][i]}));`);
  assert.equal(run("drawQuestion('en','phonics').itemId"),run('tiny[1].id'));
  run("session.usedIds.add('glue_and')");
  for(let i=0;i<15;i++){
    run("session.currentQ=drawQuestion('en','letter')");
    assert.ok(run("tiny.some(x=>x.id===session.currentQ.itemId)"));
    assert.ok(run("session.usedIds.has('glue_and') && session.currentQ.choices.filter(c=>c.isAnswer).length===1"));
  }
  run("getActiveEnPool=()=>[tiny[0]]");
  assert.ok(run("Array.from({length:6},()=>drawQuestion('en','letter')).every(q=>q.itemId===tiny[0].id)"));
});

test('letter blanks alternate, reuse existing recordings and always reconstruct the original word',()=>{
  const {run}=lesson();
  run("session.started=true; const variants=GAME_DATA.en.words.filter(w=>w.letter);");
  assert.equal(run('Object.keys(otherBlanks).length'),90);
  const known=new Set(run('GAME_DATA.en.words.map(t=>t.word)'));
  for (const name of run('Object.keys(otherBlanks)')){
    const pair=run(`getActiveEnPool=()=>variants.filter(w=>w.word==='${name}');
      [drawQuestion('en','letter'),drawQuestion('en','letter')]`);
    assert.notEqual(pair[0].mask,pair[1].mask,name);
    for(const q of pair){
      assert.equal(q.mask.replace('_',q.missing),name);
      assert.equal(q.speakText,name);
      assert.equal(q.choices.filter(c=>c.isAnswer).length,1);
      assert.equal(new Set(q.choices.map(c=>c.letter)).size,3);
      if(q.mask===run(`otherBlanks['${name}']`)){
        assert.equal(q.choices.filter(c=>known.has(q.mask.replace('_',c.letter))).length,1,name);
      }
    }
  }
});

test('phonics keeps the clue out of advanced play until a hint and uses the same three choices',()=>{
  const {run,nodes}=lesson();
  run(`getActiveEnPool=()=>GAME_DATA.en.words.filter(x=>x.word==='door');
    session.currentQ=generateEnQuestion('phonics');store.prefs.difficulty='hard';renderQuestion()`);
  const board=()=>nodes.boardStage.innerHTML;
  assert.doesNotMatch(board(),/tile-img/);
  run('session.currentQ.hinted=true;renderQuestion()');
  assert.match(board(),/phonics-scene/);
  assert.match(board(),/tile-img/);
  assert.equal(board().match(/class="brick-choice"/g).length,3);
  assert.equal(run('session.currentQ.missing'),'d');
  assert.equal(run("speechLine(session.currentQ.speakText,'en')"),'door');
});

test('shared identifiers and answers cover every format including both difficulty levels',()=>{
 const {run}=lesson();
 const failures=run(`(()=>{
  let failed=[];
  for(const difficulty of ['normal','hard'])for(const lang of ['zh','en','math']){
   Object.assign(store.prefs,{difficulty,mathDifficulty:difficulty,lang});
   for(const mode of (lang==='math'?MATH_TOPICS:Object.keys(formats[lang]).slice(1))){
    session.usedIds.clear();
    for(let i=0;i<12;i++){
     const q=drawQuestion(lang,mode),meta=Learning.describe(q);
     if(!Learning.valid(q)||!q.title||!q.question_id||!meta.prompt||!meta.answer||
        !q.knowledge_id||meta.subject!==lang){failed.push([q.kind||mode,mode,meta.form]);break}
     q.choices?.reverse();
     if(Learning.describe(q).question_id!==meta.question_id){failed.push(['unstable',mode]);break}
    }
   }
  }
  return failed;
 })()`);
 assert.equal(JSON.stringify(failures),'[]');
});
test('one encounter, independent first try, assisted completion and transfer have separate evidence',()=>{
 const {run}=lesson();
 const result=run(`(()=>{
   const rows=[],q={lang:'zh',kind:'zh_build',itemId:'zh_10',fullWord:'高山',answer:'山',speakText:'高山'};
   function attempt(action,day,word,source='island'){
    if(word){delete q.observation;q.fullWord=word}
    rows.push(Learning.record(q,source,day,false,action,'出',Date.parse(day)+rows.length));
   }
   attempt('miss','2025-04-01','高山');attempt('hint','2025-04-01');attempt('done','2025-04-01');
   const first=Learning.summary(rows,'2025-04-01').report.zh;
   attempt('done','2025-04-02','雪山','explore');
   const second=Learning.summary(rows,'2025-04-02').report.zh;
   attempt('done','2025-04-03','高山');attempt('done','2025-04-04','雪山');
   rows.push(rows.at(-1));
   const all=Learning.summary(rows,'2025-04-04').report.zh;
   return [first.done,first.first,first.helped,second.topics[0].state,second.topics[0].errors[0].transfer.prompt,
    all.done,all.first,all.topics[0].state,Learning.summary(rows,'2025-04-04','explore').report.zh.done,
    Learning.summary(rows,'2025-05-20').report.zh.topics.length];
 })()`);
 assert.deepEqual([...result],[1,0,1,'正在巩固','雪山',4,3,'较稳定掌握',1,0]);
});
test('one copy of an old local save, no credentials and no backup of a blank device',()=>{
 const {run}=lesson();
 assert.equal(run(`(()=>{
  const disk=new Map();
  window.localStorage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
  Study.backup('demo',null);
  if(disk.size)return false;
  Study.backup('demo',JSON.stringify({stars:8,stamps:{subjects:{zh:'hard'}},cloudLink:{packet:{}}}));
  Study.backup('demo',JSON.stringify({stars:0}));
  const back=JSON.parse([...disk.values()][0]);
  return disk.size===1&&back.stars===8&&back.stamps.subjects.zh==='hard'&&!back.cloudLink;
 })()`),true);
});
test('same day and snapshot reproduce selections without seeding unrelated gameplay',()=>{
 const plan=()=>{
  const {run}=lesson();
  return run(`(()=>{
   Object.assign(store.prefs,{lang:'zh',zhMode:'mix',zhGroup:'all'});
   getTodayKey=()=> '2025-06-03';
   session.started=true;
   return Object.keys(formats.zh).slice(1).map((m,i)=>{
    session.roundIndex=i;
    const q=drawQuestion('zh',m);
    return [q.question_id,q.choices?.map(c=>c.char||c.text),session.lessonRandom];
   });
  })()`);
 };
 assert.equal(JSON.stringify(plan()),JSON.stringify(plan()));
});
test('a repeat error returns later with a different word and without an extra task',()=>{
 const {run}=lesson();
 assert.equal(run(`(()=>{
   Object.assign(store.prefs,{lang:'zh',zhGroup:'all'});
   session.started=true;session.roundIndex=0;
   const first=session.currentQ=drawQuestion('zh','build');
   Study.record('miss');Study.record('miss');recordMistake(first.itemId);
   session.roundIndex++;const next=drawQuestion('zh','listen');
   session.roundIndex++;const later=drawQuestion('zh','order');
   return next.itemId!==first.itemId && later.itemId===first.itemId&&later.speakText!==first.fullWord;
 })()`),true);
});
