"""Smoke-test both browser entry points using two new profiles. No account access."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import json
import os

from playwright.sync_api import sync_playwright


class Site(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        key = urlsplit(path).path.removeprefix('/gary-dashboards/')
        for prefix in ['flashcards/', alias]:
            if key.startswith(prefix):
                key = 'flashcards/'+key[len(prefix):]
                break
        if key == 'play/' or key.startswith('play/'):
            key = 'site/'+key
        elif not key.startswith(('flashcards/', 'shared/')):
            key = 'unused-path'
        return super().translate_path('/'+key)


def check(browser, root):
    tests = []
    for device in range(2):
        device_ctx = browser.new_context(service_workers='block', has_touch=True,
                                         viewport={'width':390, 'height':844})
        # Check the entry flow without downloading the two full offline packages.
        device_ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
        hub = device_ctx.new_page()
        hub.goto(root+'play/')
        with hub.expect_popup() as popup:
            hub.locator('section a').first.tap()
        island = popup.value
        island.wait_for_url(root+alias)
        island.locator('#homeCloud').wait_for()
        assert island.evaluate("""!store.cloudLink && !store.coins && !store.stars &&
           !store.voyage.cleared && !store.stamps.days.length && !store.stamps.pending""")
        assert island.evaluate('!canRestoreFirstGate(store,activeProfile)')
        assert not island.evaluate('!!window.opener')
        for w,h in [(320,568),(390,844),(844,390),(435,912),(940,705),(1366,768)]:
            island.set_viewport_size({'width':w,'height':h})
            assert island.evaluate("""() => {
                const a = document.querySelector('.game-hub').getBoundingClientRect();
                const brand = document.querySelector('.brand').getBoundingClientRect();
                const strip = document.querySelector('.voyage-strip').getBoundingClientRect();
                return a.width>=44 && a.height>=44 && a.right<=brand.left && a.bottom<=strip.top;
            }"""), (w,h)
        with island.expect_popup() as popup:
            island.locator('.game-hub').tap()
        popup.value.wait_for_url(root+'play/')
        popup.value.close()
        island.locator('#homeCloud').tap()
        assert island.locator('#islandCode').is_visible()
        island.locator('#cloudClose').tap()
        with hub.expect_popup() as popup:
            hub.locator('section a').last.tap()
        story = popup.value
        story.locator('.cover').first.wait_for()
        assert not story.evaluate('!!window.opener || !!localStorage.getItem("expedition:save:v1")')
        # Distinct synthetic markers in both browsers and both applications.
        island.evaluate('v=>{store.stars=v;saveStore()}', 100+device)
        story.locator(f'[data-act=world-{device}]').tap()
        story.locator('.cinema[data-stage=opening]').wait_for()
        tests.append((device_ctx, island, story))
    for device, (ctx, island, story) in enumerate(tests):
        island.reload()
        island.locator('#homeCloud').wait_for()
        assert island.evaluate('store.stars') == 100+device
        assert island.evaluate('!store.cloudLink && !store.stamps.days.length && !store.voyage.cleared')
        story.reload()
        story.locator('.cinema[data-stage=opening]').wait_for()
        assert story.evaluate('Object.keys(JSON.parse(localStorage.getItem("expedition:save:v1")).runs)') == [['station'],['castle']][device]
        story.locator('[data-act=prefs]').first.tap()
        assert '只保存在本机浏览器' in story.locator('dialog').inner_text()
        assert not story.locator('[data-act=familyJoin]').count()
        assert not story.evaluate("!!localStorage.getItem('sample.observations.v1')")
        ctx.close()
    print('Two profiles, zero initial progress, isolated saves, six viewport sizes, hub routes passed')


if __name__=='__main__':
    manifest = json.loads(Path('dashboards.json').read_text())
    alias = next(d['url'][2:] for d in manifest['dashboards'] if d['id']=='flashcards')
    with ThreadingHTTPServer(('127.0.0.1',0), Site) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),args=[
                    '--no-sandbox','--disable-gpu','--disable-background-networking',
                    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                check(browser, 'http://127.0.0.1:'+str(server.server_port)+'/gary-dashboards/')
                browser.close()
        finally:
            server.shutdown()
