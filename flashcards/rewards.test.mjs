import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const game = readFileSync(new URL('./assets/island.js', import.meta.url), 'utf8');

function start(raw, day='2026-12-01') {
  const saved=JSON.parse(JSON.stringify(raw||{}));
  const store={prefs:{}};
  const app={
    store,session:{budgets:{}},getTodayKey:()=>day,isTestProfile:()=>false,
    isHardMode:()=>store.prefs.difficulty==='hard',
    getGameType:()=>store.prefs.lang==='math'?'guard':'build',isBattleGame:()=>false,
    finishMasteryRound(){},saveStore(){},
    window:{islandFiles:{'island.mp3':'test'}},
    fetch:async()=>({ok:false})
  };
  const modules=['awake','math','voyage','story'].map(name=>readFileSync(new URL('./assets/'+name+'.js',import.meta.url),'utf8'));
  runInNewContext([...modules,game].join('\n'),app);
  store.story=app.storyState(saved.story);
  store.awake=app.awakeState(saved.awake);
  store.voyage=app.voyageState(saved.voyage);
  store.math=app.mathState(saved.math);
  store.stamps=app.stampState(saved.stamps,saved.voyage,saved.math);
  return {
    store,stamps:store.stamps,session:app.session,progress:app.dailyProgress,note:app.stampNote,
    date(value){day=value},
    win(lang,difficulty='normal'){
      store.prefs={lang,difficulty};
      app.stampWin();
    }
  };
}

test('only the last subject seals the day, in any order, even across reloads',()=>{
  for(const order of ['zem','zme','ezm','emz','mze','mez']){
    let g=start();
    for(const [i,key] of [...order].entries()){
      const id={z:'zh',e:'en',m:'math'}[key];
      g.win(id);
      assert.equal(g.session.newStamp,i===2);
      g.win(id);
      assert.equal(g.session.newStamp,false);
      g=start(g.store);
      assert.equal(g.progress().left.length,2-i);
      assert.equal(g.progress().count,i===2?1:0);
      assert.equal(g.store.voyage.cleared,g.progress().count);
      assert.equal(g.stamps.pending,0);
    }
    assert.match(g.note(),/三科通关/);
  }
});

test('incomplete subjects never combine across days, completed stamps survive gaps',()=>{
  let g=start();
  g.win('en');g.win('zh');
  assert.match(g.note(),/还差数学/);
  g.date('2026-12-02');
  assert.deepEqual([...g.progress().left],['zh','en','math']);
  g.win('math');
  assert.equal(g.progress().count,0);
  assert.equal(g.store.voyage.cleared,0);
  g.win('en');g.win('zh');
  g=start(g.store,'2026-12-06');
  g.win('math');g.win('zh');g.win('en');
  assert.equal(g.progress().count,2);
  assert.equal(g.stamps.pending,0);
  g.date('2026-12-07');
  g.win('zh');g.win('en');
  assert.equal(g.progress().count,2);
  assert.equal(g.stamps.pending,0);
  g.win('math');
  assert.equal(g.progress().count,3);
  assert.equal(g.stamps.pending,1);
  assert.equal(g.store.voyage.cleared,3);
  g.date('2026-12-08');
  assert.equal(g.progress().count,0);
  assert.equal(g.stamps.pending,1);
});

test('all three Pro wins unlock one coin, with no repeats after redemption',()=>{
  let g=start();
  g.win('en','hard');g.win('zh','hard');
  assert.equal(g.stamps.pending,0);
  assert.equal(g.progress().count,0);
  g.win('math','hard');
  assert.equal(g.stamps.pending,1);
  assert.equal(g.session.newCoin,true);
  g.stamps.pending--;
  g=start(g.store);
  g.win('en','hard');g.win('zh','hard');g.win('math','hard');
  assert.equal(g.stamps.pending,0);
  assert.equal(g.session.newCoin,false);
  assert.equal(g.store.voyage.cleared,1);
  g.date('2026-12-02');
  g.win('math','hard');g.win('en','hard');g.win('zh','hard');
  assert.equal(g.stamps.pending,1);
  assert.equal(g.store.voyage.cleared,2);
});

test('the first win locks difficulty and repeats cannot upgrade a mixed day even after reload',()=>{
  const g=start();
  g.win('zh','hard');g.win('zh');g.win('math');g.win('en','hard');
  assert.equal(g.progress().count,1);
  assert.equal(g.stamps.pending,0);
  assert.equal(g.stamps.subjects.zh,'hard');
  g.win('math','hard');
  assert.equal(g.stamps.subjects.math,'normal');
  assert.equal(g.stamps.pending,0);
  assert.equal(g.session.newCoin,false);
  assert.equal(g.session.newStamp,false);
  assert.equal(g.store.voyage.cleared,1);
  const fresh=start(g.store);
  fresh.win('math','hard');
  assert.equal(fresh.stamps.pending,0);
  assert.equal(fresh.progress().count,1);
});

test('previous releases retain complete days and pending coins without turning yesterday into today',()=>{
  const old='2026-11-30',day='2026-12-01';
  let g=start({stamps:{zh:[old,old],en:[old],pending:2}});
  assert.equal(g.progress().count,1);
  assert.equal(g.progress().left.length,3);
  assert.equal(g.stamps.pending,2);
  g=start({stamps:{goal:3,zh:[old,day],en:[old]},math:{played:day},voyage:{date:day,zh:true,en:false,cleared:4}});
  assert.deepEqual([...g.progress().left],['en']);
  assert.equal(g.progress().count,1);
  g.win('en');
  assert.equal(g.progress().count,2);
  assert.equal(g.store.voyage.cleared,5);
  g=start(g.store,day);
  assert.equal(g.progress().count,2);
  assert.equal(g.stamps.pending,0);
});

test('a gate or coin already awarded by the two-subject version cannot be awarded twice',()=>{
  const old='2026-11-30',day='2026-12-01';
  const voyage={date:day,zh:true,en:true,cleared:4};
  const stamps={goal:3,zh:[old,day],en:[old,day]};
  let g=start({stamps,voyage});
  assert.equal(g.progress().count,1);
  assert.match(g.note(),/还差数学/);
  g.win('math');
  assert.equal(g.progress().count,2);
  assert.equal(g.store.voyage.cleared,4);
  g=start({stamps,voyage,math:{played:day}});
  assert.equal(g.progress().count,2);
  assert.equal(g.progress().complete,true);
  g=start({stamps:{goal:3,finished:day,pending:1},voyage});
  assert.match(g.note(),/还差数学/);
  g.win('math','hard');
  assert.equal(g.stamps.pending,1);
  assert.equal(g.store.voyage.cleared,4);
});
