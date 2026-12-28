import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('./index.html');

function lesson() {
  const nodes = {};
  const document = {
    getElementById(id) {
      return nodes[id] ??= { getContext() {}, innerHTML: '' };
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
  assert.match(panel, /中文释义开关/);
  assert.match(panel, /收藏博物馆/);
  assert.match(panel, /data-pref="enMode" data-val="story">故事填空/);
  assert.doesNotMatch(panel, /data-pref="zhMode"|Question Format|Active Profile|Difficulty/);
  assert.equal(run("getQModeLabel('en')"), '故事填空');
  assert.equal(run('GAME_DATA.en.words.every(w => !!GAME_DATA.en.themeNames[w.themeKey])'), true);
});

test('every English format has Chinese directions and English answers and speech', () => {
  const {run, nodes} = lesson();
  for (const mode of ['listen','story','letter','phonics','pair','order']) {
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
