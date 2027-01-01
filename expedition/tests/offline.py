"""Audit the actual installed PWA using an empty browser, offline, with synthetic saves."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os
from time import monotonic


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


SAVE = 'expedition:save:v1'
ISLAND = {'voxel_flashcard_arcade_v1': 'fixture-A', 'sample_island_v1': 'fixture-B'}


def wait(p, predicate, timeout=15):
    limit = monotonic() + timeout
    while not p.evaluate(predicate):
        if monotonic() > limit:
            raise TimeoutError(predicate)
        p.wait_for_timeout(90)


def setup(page, errors):
    """Only called in the private blank test profile, before first navigation."""
    page.on('response', lambda res: errors.append(res.status) if res.status >= 400 else None)
    page.add_init_script("""
      window.cues = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        window.cues.push(args.slice(1));
        return start.apply(this, args);
      };
      window.tts = 0;
      if (window.speechSynthesis) speechSynthesis.speak = () => { window.tts++; };
    """)


def intact(page):
    assert page.evaluate("""data => Object.entries(data).every(([k,v]) => localStorage.getItem(k)===v)
       && Object.keys(localStorage).every(k=>k in data || [
         'expedition:save:v1','expedition:save:v1.bak'
       ].includes(k))""", ISLAND)


def inspect(browser, url):
    ctx = browser.new_context(viewport={'width': 940, 'height': 705}, has_touch=True)
    ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    p = ctx.new_page()
    errors = []
    setup(p, errors)
    p.on('pageerror', lambda e: errors.append(e.name))
    p.set_default_timeout(15000)
    p.goto(url)
    wait(p, '!!navigator.serviceWorker.controller', 180)
    assert p.locator('.cover').count() == 11
    assert not p.evaluate('!!window.islandDemo || !!localStorage.length')
    p.locator('[data-act=world-0]').tap()
    p.locator('.cinema[data-stage=opening]').wait_for()
    saved = p.evaluate('key=>localStorage.getItem(key)', SAVE)
    assert saved
    # A second device cannot see or modify the first browser's local expedition.
    guest = browser.new_context(service_workers='block')
    guest.route('**/*', lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    second = guest.new_page()
    second.goto(url)
    assert second.locator('.cover').count() == 11 and not second.evaluate('localStorage.length')
    second.locator('[data-act=world-2]').click()
    second.locator('.cinema[data-stage=opening]').wait_for()
    assert second.evaluate('key=>Object.keys(JSON.parse(localStorage.getItem(key)).runs)', SAVE) == ['mars']
    assert p.evaluate('key=>localStorage.getItem(key)', SAVE) == saved
    guest.close()
    print('Two independent browser saves passed', flush=True)
    p.go_back()
    p.locator('.shelf').wait_for()
    p.locator('[data-act=packs]').tap()
    p.locator('[data-act=download-all]:enabled').wait_for(timeout=120000)
    p.locator('[data-act=download-all]').tap()
    p.locator('[data-act=download-all][data-ready=yes]').wait_for(timeout=240000)
    p.locator('dialog [data-act=close]').tap()
    ctx.set_offline(True)
    p.reload()
    p.evaluate('store=>Object.entries(store).forEach(([k,v])=>localStorage.setItem(k,v))', ISLAND)
    results = p.evaluate("""async () => {
      const {worlds} = await import('./worlds.mjs'), {spoken}=await import('./cues.mjs');
      const lines=spoken(worlds), names=new Set(), clips=new Set();
      const audio=new AudioContext(), refs=Object.values(bank.audio);
      for (const line of lines) {
        const [f]=bank.audio[line];
        if(!/^[a-f0-9]{18}\\.mp3$/.test(f))throw Error('Unexpected narration pack');
        clips.add(f);
      }
      for(const [file,...times] of refs){
        const hit=await caches.match('./media/'+file);
        if(!hit)throw Error('Missing media');
        names.add(file);
      }
      // Check both audio windows on the actual browser decoder, one file at a time.
      for (const file of names){
        const data=await (await fetch('./media/'+file)).arrayBuffer();
        const decoded=await audio.decodeAudioData(data);
        for(const [f,a,b,c,d] of refs.filter(([f])=>f===file)){
          if(a+b>c||c+d>decoded.duration+.02)throw Error('Cut off at pack edge '+file);
        }
      }
      await audio.close();
      const media=[...document.images].map(i=>i.decode());
      await Promise.all(media);
      return [clips.size, names.size, refs.length, !!bank.worlds, navigator.onLine];
    }""")
    assert results[0] == 440 and results[2:] == [657, True, False], results
    print('Offline browser decode, all speech windows and gallery art passed', results[:3], flush=True)
    for turn, pace in [(1, 'normal'), (2, 'slow')]:
        expected = p.evaluate("""async ([key,round,pace])=>{
          const {blank,journey,create,taskLines}=await import('./engine.mjs');
          const {worlds}=await import('./worlds.mjs'), w=worlds[0];
          const save=blank(),r=save.runs.station={...journey(round),n:2,stage:'task',approach:0};
          save.prizes.station={branch:0};
          save.prefs.readingPace=pace;
          r.q=create(w,r,bank,save.prefs);
          localStorage.setItem(key,JSON.stringify(save));
          history.replaceState({},'','#station');
          const keys=taskLines(w,r);
          if(keys.length!==2)throw Error('Expected a new replay prompt');
          return {text:keys.join(''),times:keys.map(k=>bank.audio[k].slice(pace==='slow'?3:1,pace==='slow'?5:3))};
        }""", [SAVE,turn,pace])
        p.reload()
        p.locator('.st-cargo').wait_for()
        assert expected['text'] in p.locator('.subtitle').inner_text()
        p.evaluate('window.cues=[]')
        p.locator('main [data-act=sound]').tap()
        wait(p,'window.cues.length>=2')
        assert p.evaluate('window.cues.slice(0,2)') == expected['times']
        p.locator('main [data-act=add]').tap()
        p.reload()
        p.locator('.st-cargo').wait_for()
        assert expected['text'] in p.locator('.subtitle').inner_text()
        assert p.evaluate('k=>JSON.parse(localStorage.getItem(k)).runs.station.q.progress',SAVE) == 1
        intact(p)
    print('Replay narration, both speeds and unfinished packing passed offline', flush=True)
    for world in ['castle', 'mars', 'ship', 'ocean']:
        # Legacy in-flight state should resume without creating a scored attempt.
        p.evaluate("""async ([world,key])=>{
          const {blank,journey}=await import('./engine.mjs');
          const save=blank();
          save.runs[world]={...journey(),motion:{at:0,count:2}};
          localStorage.setItem(key,JSON.stringify(save));
          history.replaceState({},'','#'+world);
        }""",[world,SAVE])
        p.reload()
        p.locator('.voyage[data-step="2"]').wait_for()
        p.locator('[data-act=target-2]').tap()
        p.locator('.cinema[data-stage=task]').wait_for()
        assert not p.evaluate('window.islandDemo')
        if world=='ship':
            assert not p.locator('.guide-friend').count()
        else:
            p.evaluate('window.cues=[]')
            p.locator('[data-act=companion]').tap()
            wait(p, 'window.cues.length>0')
            assert not p.evaluate('window.islandDemo')
        for branch in [0,1]:
            p.evaluate("""([world,key,branch])=>{
              const save=JSON.parse(localStorage.getItem(key));
              Object.assign(save.runs[world],{stage:'end',n:18,branch,q:null});
              save.prizes[world]={branch};
              localStorage.setItem(key,JSON.stringify(save));
            }""",[world,SAVE,branch])
            p.reload()
            p.locator('.credits').wait_for()
            assert 'undefined' not in p.locator('.credits').inner_text()
            p.evaluate('Promise.all([...document.images].map(i=>i.decode()))')
            p.evaluate('window.cues=[]')
            p.locator('[data-act=science]').tap()
            wait(p, 'window.cues.length>0')
            p.locator('dialog [data-act=close]').tap()
            assert not p.evaluate('window.islandDemo || window.tts')
        intact(p)
    assert not errors, errors
    print('Four old journeys, companion replay, eight endings and science narration passed offline', flush=True)
    ctx.close()


def check_hub(browser, root):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    requests = []
    ctx.on('request', lambda req: requests.append(req.url))
    p = ctx.new_page()
    p.goto(root)
    assert p.locator('a[target="_blank"][rel=noopener]').count() == 2
    assert all(url == root or url.startswith(root+'covers/') for url in requests)
    for width, height in [(320,568), (844,390), (940,705), (1366,768)]:
        p.set_viewport_size({'width':width, 'height':height})
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not p.evaluate('localStorage.length')
    ctx.close()
    print('Hub loads only the four cover assets, no storage access needed', flush=True)


if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Local,directory=Path('site/play').resolve())) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=[
                    '--no-sandbox','--disable-gpu','--disable-background-networking',
                    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                check_hub(browser, 'http://127.0.0.1:'+str(server.server_port)+'/')
                inspect(browser,'http://127.0.0.1:'+str(server.server_port)+'/explore/')
                browser.close()
        finally:
            server.shutdown()
