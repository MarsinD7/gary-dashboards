"""Cold cache, single destination, interruption and retry. Local synthetic profile only."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import os

class Site(SimpleHTTPRequestHandler):
    fail = True
    hits = []
    def log_message(self,*args):
        pass
    def do_GET(self):
        self.hits.append(self.path)
        if self.path.endswith('dino-3.webp') and self.fail:
            self.send_error(503)
            return
        super().do_GET()

def wait(page,predicate):
    for _ in range(400):
        if page.evaluate(predicate):return
        page.wait_for_timeout(100)
    raise TimeoutError(predicate)

def verify(browser,url):
    context = browser.new_context(viewport={'width':360,'height':740},has_touch=True)
    page = context.new_page()
    page.set_default_timeout(30000)
    errors=[]
    page.on('pageerror',lambda err: errors.append(err.name))
    page.goto(url)
    wait(page,'!!navigator.serviceWorker.controller')
    wait(page,'document.querySelector("#cache").textContent==="离线地图"')
    assert not any(p.endswith('.mp3') or p.endswith('-5.webp') for p in Site.hits)
    def hit(action):
        page.locator('[data-act="'+action+'"]').first.tap()
    hit('packs')
    hit('download-dino')
    page.locator('[data-act=download-dino]:enabled').wait_for()
    assert '续传' in page.locator('#packNotice').inner_text()
    assert '/media/dino-3.webp' in Site.hits
    Site.fail=False
    hit('download-dino')
    page.locator('[data-act=download-dino][data-ready=yes]').wait_for(timeout=90000)
    assert Site.hits.count('/media/dino-1.webp') == 1
    assert not any(p.endswith('city-2.webp') for p in Site.hits)
    hit('close')
    context.set_offline(True)
    page.reload()
    page.locator('[data-offline=dino]:visible').wait_for()
    assert page.locator('[data-offline]:visible').count()==1
    hit('world-6')
    page.locator('dialog[open]').wait_for()
    assert not page.evaluate('localStorage.length')
    hit('close')
    hit('world-5')
    page.locator('.cinema[data-world=dino][data-stage=opening]').wait_for()
    page.evaluate("""async ()=>{
      const {worlds}=await import('./worlds.mjs');
      const {spoken}=await import('./cues.mjs');
      const w=worlds.find(x=>x.id==='dino'),required=spoken([w]);
      for(const [,,,,tasks] of w.chapters)for(const [act,ref,word] of tasks){
        if(['join','sign'].includes(act))required.push(ref,word);
        if(['hear','pair'].includes(act))required.push(ref);
      }
      const files=new Set(required.map(k=>bank.audio[k][0]));
      for(const f of files)if(!(await caches.match('media/'+f)))throw Error('Missing voice');
      for(let i=0;i<6;i++)if(!(await caches.match('media/dino-'+i+'.webp')))throw Error('Missing art');
    }""")
    hit('approach-0')
    page.reload()
    page.locator('.cinema[data-stage=steer]').wait_for()
    # A returning explorer on a new phone might only have saved one map.
    # The reunion must not attempt to fetch another destination's scenery.
    page.evaluate("""async ()=>{
      const {worlds}=await import('./worlds.mjs');
      const {journey,blank,write,read}=await import('./engine.mjs');
      const s=blank();
      s.revision=read(localStorage,worlds).revision;
      for(const w of worlds){
        s.runs[w.id]={...journey(),n:18,stage:'end',approach:0,branch:0};
        s.prizes[w.id]={branch:0};
      }
      write(localStorage,s,worlds);
    }""")
    # A second launch while offline can stall a fresh register() even though
    # the controller is active and can already inventory the saved files.
    page.add_init_script("""if (!navigator.onLine && navigator.serviceWorker.controller) {
      navigator.serviceWorker.register = () => new Promise(() => {});
      window.registrationStalled = true;
    }""")
    page.goto(url)
    assert page.evaluate('window.registrationStalled && !!navigator.serviceWorker.controller')
    wait(page,'document.querySelector("[data-offline=dino]")?.hidden===false')
    missing=[]
    page.on('requestfailed',lambda req:missing.append(req.url.split('/')[-1]))
    hit('sky')
    hit('connect')
    page.locator('.joined').wait_for()
    page.evaluate("""async ()=>{
      const land=document.querySelector('.pa-sky').style.getPropertyValue('--land');
      const image=new Image();image.src=land.split('(')[1].split(')')[0].replaceAll('"','');
      await image.decode();
    }""")
    assert not missing,missing
    assert not errors,errors
    context.close()
    print('Cold shell, interruption, retry, single map, blocked unsaved map, restart and offline reunion passed')

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Site,directory=Path('site/play/explore').resolve())) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=[
                    '--no-sandbox','--disable-gpu','--disable-background-networking',
                    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                verify(browser,'http://127.0.0.1:'+str(server.server_port)+'/')
                browser.close()
        finally:
            server.shutdown()
