"""Feedback checks in a disposable browser, using only the local packaged game."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

class Local(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

SAVE="expedition:save:v1"
def check(browser,url):
    failures=[]
    context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,service_workers="block")
    context.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
    p=context.new_page()
    p.on('pageerror',lambda e: failures.append(str(e)))
    p.set_default_timeout(15000)
    p.add_init_script("""window.playedFX=[];window.spoken=[];
      const orig=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(!args.length)window.playedFX.push(this);
        else window.spoken.push(args.slice(1));
        return orig.apply(this,args)
      };""")
    p.goto(url)
    def load(world,n,stage='task',hard=False):
        p.evaluate("""async ([id,n,stage,hard])=>{
         const {blank,journey,create,storageKey}=await import('./engine.mjs');
         const {worlds}=await import('./worlds.mjs'),w=worlds.find(w=>w.id===id);
         const s=blank(), r=s.runs[id]={...journey(),n,branch:n>=6?0:null,approach:0,stage};
         if(hard)s.prefs.difficulty=s.prefs.mathDifficulty='hard';
         if(stage==='end')s.prizes[id]={branch:0};
         else r.q=create(w,r,bank,s.prefs);
         localStorage.setItem(storageKey,JSON.stringify(s));history.replaceState({},'','#'+(stage==='end'?'roam-':'')+id);
        }""",[world,n,stage,hard])
        p.reload()
        p.locator(".roam" if stage=='end' else ".st-tasks").wait_for()
    def tap(name,kind="act"):
        target=p.locator('[data-'+kind+'="'+name+'"]:visible').first
        if name.startswith('pick-') or name.startswith('point-'):
            # Tap the item as it floats. Check the actual hit, including any overlay.
            pos=target.evaluate("""el=>{
              const r=el.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
              if(document.elementFromPoint(x,y)?.closest('button')!==el)throw Error('Covered '+el.getAttribute('aria-label'));
              return [x,y]
            }""")
            p.touchscreen.tap(*pos)
        else:
            target.tap()
    def shot(name,live=False):
        dest=os.getenv('EXPEDITION_SHOTS')
        if not dest:return
        path=Path(dest).resolve()
        if path.is_relative_to(Path(__file__).resolve().parents[1]) or path.is_relative_to(Path('site').resolve()):
            raise ValueError('Keep captures outside the app')
        p.evaluate('Promise.all([...document.images].map(i=>i.decode()))')
        p.screenshot(path=path/(name+'.jpg'),quality=86,animations='allow' if live else 'disabled')
    def size(w,h):
        p.set_viewport_size({'width':w,'height':h})
    def run(id):
        return p.evaluate('([key,id])=>JSON.parse(localStorage.getItem(key)).runs[id]',[SAVE,id])
    def usable():
        return p.evaluate("""()=>{
         const miss=[];
         const label=document.querySelector(".subtitle");
         const s=label?.getBoundingClientRect();
         for(const el of document.querySelectorAll('.trim button,.st-tasks button,.roam-ui button,.hatch-duck,.guide-friend')){
          const r=el.getBoundingClientRect();if(!r.width||!r.height||el.disabled)continue;
          if(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)?.closest("button")!==el||
             r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
             (el.closest('.st-tasks')&&s?.height&&s.top<r.bottom-3&&s.right>r.left&&s.left<r.right))
            miss.push([el.dataset.act||el.dataset.roam,...[r.x,r.y,r.width,r.height,s?.top||0].map(Math.round)])
         }
         return miss
        }""")
    p.emulate_media(reduced_motion="reduce")
    for id,n,hard in [('station',2,False),('station',1,True),('mars',0,False),('train',0,True),('castle',10,False),('ocean',2,False),('station',5,False)]:
        load(id,n,hard=hard)
        q=run(id)['q']
        if q['lang']=='en':
            assert not p.locator('.guide-portrait .ra-art, .guide-friend').count()
        for w,h in [(390,844),(940,705),(320,568),(568,320),(844,390),(768,1024),(1366,768)]:
            size(w,h)
            bad=usable()
            if bad: failures.append((w,h,id,n,bad))
            if w in (390,940,568):shot(id+str(n)+'-'+str(w))
    print('layouts',failures[:20],flush=True)
    size(390,844)
    p.emulate_media(reduced_motion="no-preference")
    load('station',2)
    tap('add')
    p.wait_for_timeout(85)
    tap('add')
    assert run('station')['q']['progress']==2
    assert p.locator('.st-well.locked-in').count()==1
    assert p.evaluate('playedFX.length>=1')
    tap('submit')
    p.locator('.cut .completion-seal').wait_for()
    tap('pause')
    assert p.locator('dialog[open]').count()
    tap('close')
    load('dino',18,'end')
    for key in ['friend','way-local','point-0','point-1']:tap(key,'roam')
    assert p.locator('.new-plank').count()==4
    for width,height in [(390,844),(940,705),(320,568),(568,320)]:
        size(width,height)
        bad=usable()
        if bad:failures.append(('dino',width,bad))
        shot('bridge-'+str(width))
    size(390,844)
    tap('pause','roam');tap('close')
    tap('prefs','roam')
    p.locator('[data-pref=muted][data-val=true]').tap()
    tap('close')
    assert p.locator('[data-roam=point-2]').count()==1
    times=p.evaluate('[playedFX.length,spoken.length]')
    tap('point-2','roam')
    assert p.locator('.roam-caption .completion-seal').count()==1
    assert times==p.evaluate('[playedFX.length,spoken.length]')
    load('castle',10)
    q=run('castle')['q']
    tap('pick-'+str(next(i for i,c in enumerate(q['choices']) if c['isAnswer'])))
    p.locator('.mine-ready').wait_for()
    shot('mine-win')
    p.locator('.mine-ready').evaluate("b=>{b.click();b.click()}")
    p.locator('[data-step="11"] .st-pack').wait_for()
    assert run('castle')['n']==11
    size(940,705)
    ids=p.evaluate("import('./worlds.mjs').then(m=>m.worlds.map(w=>w.id))")
    themes=set()
    for world in ids:
        load(world,18,'end')
        for key in ['friend','way-local','point-0','point-1','point-2']:tap(key,'roam')
        assert p.locator('.roam[data-stage=done] .completion-seal').count()==1,world
        state=p.evaluate("""()=>{
         const parts=[...document.querySelectorAll('.flourish i')];
         for(const el of parts) for(const a of el.getAnimations()){
           a.pause();a.currentTime=Number(a.effect.getTiming().delay)+a.effect.getTiming().duration*.45;
         }
         const seal=document.querySelector('.completion-seal').getBoundingClientRect();
         const caption=document.querySelector('.roam-caption').getBoundingClientRect();
         const visible=parts.filter(e=>e.offsetWidth&&Number(getComputedStyle(e).opacity)>.1);
         return [visible.length, getComputedStyle(visible.at(-1)).animationName,
                 seal.top>=caption.top && seal.bottom<=caption.bottom, playedFX.map(f=>f.buffer.length)]
        }""")
        assert state[0]>=5 and state[1]!='none' and state[2],(world,state)
        expected=p.evaluate("id=>import('./foley.mjs').then(m=>m.printEffect(id,'land').length)",world)
        assert expected in state[3],(world,state,expected)
        themes.add(state[1])
        shot('scene-'+world,True)
        print(world,'motion and audio passed',flush=True)
    assert len(themes)>=10 # The ice spray and ore share a ballistic arc.
    print('11 companion finishes, active motion, local effect lengths and completion marker bounds passed')
    assert not failures,failures
    print('Seven layouts, speaker, material sound, mute, bridge, pause, cart double tap passed')
    context.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Local,directory=Path('site/play/explore'))) as srv:
        Thread(target=srv.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                if os.getenv('EXPEDITION_BROWSER')=='webkit':
                    browser=pw.webkit.launch()
                else:
                    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                        args=['--no-sandbox','--disable-background-networking','--disable-gpu','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                check(browser,'http://127.0.0.1:%s/'%srv.server_port)
                browser.close()
        finally:
            srv.shutdown()
