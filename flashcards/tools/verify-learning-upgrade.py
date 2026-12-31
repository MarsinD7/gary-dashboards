from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import http.server,threading,json,re,sys
folder=Path(__file__).resolve().parent
src=Path('flashcards') if len(sys.argv)==1 else folder/sys.argv[1]
import subprocess
before={s:subprocess.check_output(['git','show','db0b79ef:flashcards/'+s]) for s in ['sw.js','index.html','assets/island.css','assets/family.js','assets/math.js','assets/cloud.js','assets/story.js','assets/awake.js','assets/island.js','assets/voyage.js','assets/island/narration.js']}
files=lambda src:json.loads(src.decode().split('NARRATION_FILES = ')[1].split(';')[0])
original=files(before['assets/island/narration.js'])
current=files((src/'assets/island/narration.js').read_bytes())
newFiles=set(current)-set(original)
retired=set(original)-set(current)
tag=re.search("CACHE_NAME = CACHE_PREFIX \\+ '([^']+)'",(src/'sw.js').read_text())[1]
print('tag',tag,'new',len(newFiles),'removed',len(retired))
assert tag=='family-v6' and len(newFiles)==0 and len(retired)==0
addedMedia=set()
print('new media',len(addedMedia))
log=[];phase=0
root='/gary-dashboards/'; old='flashcards/'; new=next(x['url'] for x in json.loads(Path('dashboards.json').read_text())['dashboards'] if x['id']=='flashcards').removeprefix('./')
class Handler(http.server.BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  path=urlsplit(self.path).path
  scope=next((p for p in [new,old] if path.startswith(root+p)),None)
  if not scope:return self.send_error(404)
  key=path[len(root+scope):] or 'index.html'
  if not (src/key).is_file():return self.send_error(404)
  content=before[key] if not phase and key in before else (src/key).read_bytes()
  if key.endswith(('.mp3','.webp')):log.append((key.split('/')[-1],len(content)))
  self.send_response(200)
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Type',{'js':'application/javascript','html':'text/html','mp3':'audio/mpeg','png':'image/png','webp':'image/webp','css':'text/css','json':'application/json','svg':'image/svg+xml'}.get(key.split('.')[-1],'application/octet-stream'))
  self.send_header('Content-Length',str(len(content)));self.end_headers();self.wfile.write(content)
class Server(http.server.ThreadingHTTPServer):request_queue_size=35
srv=Server(('127.0.0.1',0),Handler);base='http://127.0.0.1:%d'%srv.server_port+root
threading.Thread(target=srv.serve_forever,daemon=True).start()
def upgrade(pg):
 log.clear()
 result=pg.evaluate("""async ()=>{
   const reg=await navigator.serviceWorker.getRegistration();
   const changed=new Promise(resolve=>reg.addEventListener('updatefound',()=>{
    const sw=reg.installing;
    sw.addEventListener('statechange',()=>{if(['activated','redundant'].includes(sw.state))resolve(sw.state)})
   },{once:true}));
   await reg.update();
   return Promise.race([changed,new Promise(resolve=>setTimeout(()=>resolve('timeout'),50000))]);
 }""")
 print('transition',result,len(log),sum(z for k,z in log),'bytes')
 assert result=='activated'
def check(pg,keys):
 r=pg.evaluate("""async(keys)=>{const failures=[];
  for (const key of keys)try{const r=await fetch(islandUrl(key));if(!r.ok||(await r.arrayBuffer()).byteLength<1000)failures.push(key)}catch{failures.push(key)}return failures}""",keys)
 print('check',len(keys),'failed',len(r),r[:2])
 return not r
def start(path):
 pg=ctx.new_page()
 pg.on('pageerror',lambda ex:errs.append(str(ex)))
 pg.goto(base+path,timeout=60000)
 pg.wait_for_function("!!navigator.serviceWorker.controller",timeout=70000)
 assert pg.evaluate('NARRATION_FILES')==original
 pg.click('[data-begin=math]')
 pg.wait_for_function('session.currentQ?.task')
 return pg
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-gpu','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
 for route in [new,old]:
  phase=0;errs=[]
  ctx=b.new_context(viewport={'width':849 if route==old else 390,'height':508 if route==old else 763},timezone_id='Asia/Singapore',has_touch=True,is_mobile=True)
  ctx.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})")
  pg=start(route);pg.set_default_timeout(12000)
  pg.evaluate("""()=>{
    store.stars=137; store.prefs.muted=true;store.voyage.cleared=1;store.voyage.clearedOn='2026-12-29';store.stamps.days=['2026-12-28','2026-12-29'];store.stamps.date=getTodayKey();
    store.stamps.subjects={en:'hard'};store.unlockedCars=['phoenix'];store.awake.eggs=1;
    store.recentDraws=[{date:getTodayKey(),mode:'en:listen',text:'dino',id:'en_12'}];store.weakItems.glue_you={count:2,wrongDates:['2026-12-28'],lastWrongDay:'2026-12-28',cleanStreak:1};saveStore();
  }""")
  pg.wait_for_timeout(480)
  assert pg.evaluate("typeof Study==='undefined'")
  phase=1
  upgrade(pg)
  assert not log
  ctx.set_offline(True)
  pg.close()
  pg=ctx.new_page()
  pg.on('pageerror',lambda ex:errs.append(str(ex)))
  pg.goto(base+route)
  assert pg.evaluate("typeof Study==='object' && typeof cloudGame==='object' && store.voyage.cleared===1 && !canRestoreFirstGate(store,activeProfile) && !restoreFirstGate() && !navigator.onLine")
  pg.click('#homeStamps')
  assert not pg.is_visible('#recoverGate')
  pg.click('#btnCloseChest')
  pg.click('#homeCloud')
  pg.wait_for_selector('#islandCode')
  pg.click('#cloudClose')
  pg.click('#homeMap')
  assert pg.is_visible('[data-gate="1"].done')
  pg.wait_for_selector('[data-gate="2"][aria-pressed=true]')
  pg.close()
  pg=ctx.new_page()
  pg.on('pageerror',lambda ex:errs.append(str(ex)))
  pg.goto(base+route)
  assert pg.evaluate("""store.stars===137 && store.coins===0 && !store.stamps.pending && store.stamps.days.join()==='2026-12-28,2026-12-29' &&
    store.stamps.subjects.en==='hard' && store.awake.eggs===1 && store.unlockedCars.includes('phoenix') &&
    store.weakItems.glue_you.cleanStreak===1 && !navigator.onLine && el('saveWarning').hidden && todaysQuest().stage===2""")
  pg.click('#homeStamps')
  assert not pg.is_visible('#recoverGate')
  pg.click('#btnCloseChest')
  pg.click('#homeCloud')
  pg.wait_for_selector('#islandCode')
  pg.click('#cloudClose')
  pg.click('#homeMap')
  pg.wait_for_selector('[data-gate="2"][aria-pressed=true]')
  assert pg.evaluate("canVisit(2) && !canVisit(3)")
  pg.evaluate("""()=>{
    session.started=true;store.prefs.lang='en';store.prefs.gameType='race';store.prefs.difficulty='normal';
    for (let i=0;i<6;i++){
     session.currentQ=drawQuestion('en',englishMixMode(i));renderQuestion();
     if(session.currentQ.itemId==='en_12')throw Error('dino repeated after upgrade');
    }
    if(store.recentDraws.length!==1)throw Error('practice saved');
    getActiveEnPool=()=>GAME_DATA.en.words.filter(t=>t.word==='door');
    session.currentQ=drawQuestion('en','phonics');renderQuestion();
    if(!document.querySelector('.phonics-scene .tile-img')) throw Error('new offline renderer missing');
  }""")
  assert pg.evaluate("typeof englishDeck==='function' && session.currentQ.missing==='d' && NARRATION.door.length===5")
  print('offline close & reopen OK','legacy' if route==old else 'canonical','migration with offline media',flush=True)
  assert not errs,errs
  ctx.close()
 b.close()
srv.shutdown()
