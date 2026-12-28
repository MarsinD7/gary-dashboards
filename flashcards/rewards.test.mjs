import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const game = readFileSync(new URL('./assets/island.js', import.meta.url), 'utf8');

function start(saved) {
  let day = '2026-12-01';
  const store = { prefs: {} };
  const app = {
    store, session: {}, getTodayKey: () => day,
    isHardMode: () => store.prefs.difficulty === 'hard',
    finishMasteryRound() {}, saveStore() {},
    window: { islandFiles: { 'island.mp3': 'test' } },
    fetch: async () => ({ ok: false })
  };
  runInNewContext(readFileSync(new URL('./assets/math.js',import.meta.url),'utf8')+'\n'+readFileSync(new URL('./assets/voyage.js',import.meta.url),'utf8') + '\n' + game, app);
  store.voyage = app.voyageState();
  app.isBattleGame = app.getGameType = () => false;
  store.stamps = app.stampState(saved);
  return {
    stamps: store.stamps,
    date(value) { day = value; },
    win(lang, difficulty = 'normal') {
      store.prefs = { lang, difficulty };
      app.stampWin();
    },
    counts: () => [...app.counts()]
  };
}

test('ordinary wins require three days per language, gaps and reloads are safe', () => {
  let g = start();
  g.win('en'); g.win('zh'); g.win('zh');
  assert.deepEqual(g.counts(), [1, 1]);
  g.date('2026-12-04');
  g.win('zh'); g.win('en');
  g = start(JSON.parse(JSON.stringify(g.stamps)));
  g.date('2026-12-04');
  g.win('en');
  assert.deepEqual(g.counts(), [2, 2]);
  assert.equal(g.stamps.pending, 0);
  g.date('2026-12-05');
  g.win('en');
  assert.equal(g.stamps.pending, 0);
  g.win('zh');
  assert.equal(g.stamps.pending, 1);
  assert.deepEqual(g.counts(), [3, 3]);
  g.date('2026-12-06');
  assert.deepEqual(g.counts(), [0, 0]);
  assert.equal(g.stamps.pending, 1);
});

test('two Pro wins bank one coin, with no same-day repeats even after redemption', () => {
  const g = start();
  g.win('zh', 'hard');
  assert.deepEqual(g.counts(), [3, 0]);
  g.win('en', 'hard');
  assert.equal(g.stamps.pending, 1);
  g.stamps.pending--;
  g.win('en', 'hard'); g.win('zh', 'hard');
  assert.equal(g.stamps.pending, 0);
  g.date('2026-12-02');
  g.win('en', 'hard'); g.win('zh', 'hard');
  assert.equal(g.stamps.pending, 1);
});

test('switching difficulty only fills the missing stamps in that language', () => {
  const g = start();
  g.win('zh'); g.win('zh', 'hard'); g.win('zh'); g.win('en');
  assert.deepEqual(g.counts(), [3, 1]);
  assert.equal(g.stamps.pending, 0);
  g.date('2026-12-02');
  g.win('en');
  assert.deepEqual(g.counts(), [3, 2]);
  g.win('en', 'hard');
  assert.equal(g.stamps.pending, 1);
});

test('existing two-slot saves keep completed languages and pending coins', () => {
  const old = '2026-11-30';
  const g = start({ zh: [old, old], en: [old], pending: 2 });
  assert.deepEqual(g.counts(), [3, 1]);
  assert.equal(g.stamps.pending, 2);
  g.win('en', 'hard');
  assert.equal(g.stamps.pending, 3);
});
