import test from 'node:test';
import assert from 'node:assert/strict';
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
    window: { islandFiles: { 'island.mp3': 'test' }, addEventListener() {} },
    fetch: async () => ({ ok: false })
  });
  const run = code => runInContext(code, context);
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
  assert.match(core, /"\.\/assets\/island\/glue-guide\.mp3"/);
  assert.ok(readFileSync(new URL('./assets/island/glue-guide.mp3', import.meta.url)).length > 0);
});
