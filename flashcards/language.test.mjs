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
    document, family: { panel: () => '', paint() {} },
    window: { addEventListener() {} },
    fetch: async () => ({ ok: false })
  });
  const run = code => runInContext(code, context);
  run(read('./assets/island/narration.js'));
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
  assert.ok(sw.includes("NARRATION_FILES.map("));
  assert.ok(sw.includes("cache.addAll(audio.slice("));
  assert.ok(read('./assets/island.js').includes(sw.match(/const CACHE_NAME = '([^']+)'/)[1]));
});

test('both settings panels offer Chinese and English previews and pace', () => {
  const {run,nodes} = lesson();
  for (const lang of ['zh','en']) {
    run(`store.prefs.lang='${lang}';renderParentSettings()`);
    const panel=nodes.settingsBody.innerHTML;
    assert.ok(panel.includes('id="voiceOffline"'));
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
    const lines=[...Object.values(guideLines),...Object.values(albumNotes).flat(),...clues.map(w=>'fx-'+w)];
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
    for (const w of en.words) lines.push(w.word,question('en_story',{storyTemplate:w.story}),question('en_phonics',w));
    for (const w of en.glueWords) lines.push(...w.sentences);
    return lines;
  })()`);
  for(const [,line] of html.matchAll(/SpeechFX\.speak\('([^']+)', 'zh'/g)) expected.push(line);
  const files=run('NARRATION_FILES');
  const cues=run('NARRATION');
  assert.deepEqual(Object.keys(cues).sort(),[...new Set(expected)].sort());
  const recipe=JSON.parse(read('./tools/pronunciations.json'));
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
    const setTimeout=fn=>{timers.set(++handle,fn);return handle};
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
