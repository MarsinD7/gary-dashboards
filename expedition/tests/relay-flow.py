"""Playwright on a simulated origin with in-memory family services. Run from repository root."""
from contextlib import closing
from pathlib import Path
from subprocess import Popen, PIPE
from time import monotonic
from urllib.parse import urlsplit
import json
import mimetypes
import os

from playwright.sync_api import sync_playwright

ROOT = 'https://marsind7.github.io/gary-dashboards/'
ALIAS = next(d['url'].removeprefix('./') for d in json.loads(Path('dashboards.json').read_text())['dashboards'] if d['id']=='flashcards')
ISLAND = ROOT+'flashcards/#family'
GAME = ROOT+'play/explore/'
STORE = 'expedition:save:v1'
CORS = {'Access-Control-Allow-Origin': 'https://marsind7.github.io',
        'Access-Control-Allow-Methods': 'POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization,Content-Type'}


def wait(page, expr):
    end = monotonic()+8
    while not page.evaluate(expr):
        if monotonic() > end:
            raise AssertionError('Unmet browser condition '+expr)
        page.wait_for_timeout(70)


def act(p, name):
    p.locator('[data-act="'+name+'"]:visible').first.tap()


def admin(p, name):
    p.locator('[data-cloud="'+name+'"]').tap()


def check(browser, pipe):
    errors = []
    sent = []

    def rpc(path, body, auth=''):
        pipe.stdin.write(json.dumps(dict(path=path, body=body, auth=auth))+'\n')
        pipe.stdin.flush()
        status, result = json.loads(pipe.stdout.readline())
        sent.append((path, body.get('op'), status))
        return status, result

    def stub(route):
        req = route.request
        url = urlsplit(req.url)
        if url.hostname == 'garykoo-sync.cloud.run' and url.path in [
                '/api/island/'+part for part in ('play', 'join', 'expedition')]:
            if req.method == 'OPTIONS':
                return route.fulfill(status=204, headers=CORS)
            status, result = rpc(url.path.split('/')[-1], req.post_data_json,
                                 req.all_headers().get('authorization', ''))
            return route.fulfill(status=status, headers=CORS, json=result)
        if url.path.endswith('notion-sync.js'):
            return route.fulfill(content_type='text/javascript',body='')
        if req.resource_type in ('image','media','font') or url.path.endswith(('.mp3','.webp')):
            return route.abort()
        if req.url.startswith(ROOT):
            key = url.path.removeprefix('/gary-dashboards/')
            if key.startswith(ALIAS):
                key = 'flashcards/'+key[len(ALIAS):]
            if key.endswith('/'):
                key += 'index.html'
            if '..' not in key and key.startswith(('play/', 'flashcards/', 'shared/')):
                f = Path('site' if key.startswith('play/') else '.', key)
                if f.is_file():
                    mime = mimetypes.guess_type(f)[0] or 'application/octet-stream'
                    return route.fulfill(path=f, content_type=mime)
        route.abort()

    def profile(width, height):
        ctx = browser.new_context(service_workers='block', has_touch=True, is_mobile=True,
                                  viewport={'width': width, 'height': height})
        ctx.set_default_timeout(30000)
        ctx.route('**/*', stub)
        return ctx

    def view(ctx, url):
        p = ctx.new_page()
        p.on('pageerror', lambda err: errors.append(err.name))
        p.on('dialog', lambda d: d.accept())
        p.goto(url, wait_until='domcontentloaded')
        return p

    def start(p, world, route):
        act(p, 'world-'+str(world))
        act(p, 'approach-'+str(route))
        act(p, 'shelf')

    def solo(p):
        return p.evaluate('k=>JSON.parse(localStorage.getItem(k))?.runs', STORE)

    def relay(p):
        return p.evaluate("""k=>JSON.parse(localStorage.getItem(
            k+'.family.'+localStorage.getItem(k+'.follow')))?.runs""", STORE)

    def done(p):
        p.locator('[data-relay-badge]').filter(has_text='已同步').wait_for()

    def refresh(p):
        act(p, 'family')
        act(p, 'familySync')
        p.locator('#familySettings button[data-act="familySync"]:enabled').wait_for()
        done(p)
        act(p, 'close')

    dad = profile(390, 844)
    family = profile(875, 628)
    a = view(dad, GAME)
    b = view(family, GAME)
    start(a, 0, 1)
    start(b, 1, 0)
    before_a, before_b = solo(a), solo(b)
    assert set(before_a) == {'station'} and set(before_b) == {'castle'}
    assert not sent and not relay(b)
    print('Two separate local saves, no network authorization')

    parent = view(dad, ISLAND)
    parent.wait_for_url(ROOT+ALIAS+'#family', wait_until='domcontentloaded')
    parent.locator('#islandCode').wait_for()
    parent.wait_for_load_state('load')
    parent.expose_function('fixtureParent', lambda body: rpc('parent', body)[1])
    parent.evaluate("""cloudGame.auth({islandParent:window.fixtureParent},
                         {ready:true,authorized:true},true)""")
    admin(parent, 'parent')
    admin(parent, 'bind')
    parent.locator('[data-cloud=storyOpen]').wait_for()
    act(a, 'family')
    act(a, 'familyJoin')
    a.locator('#familySettings').filter(has_text='尚未开启').wait_for()
    assert not relay(a)
    act(a, 'close')
    admin(parent, 'storyOpen')
    parent.locator('[data-cloud=storyPause]').wait_for()
    act(a, 'family')
    act(a, 'familyJoin')
    done(a)
    assert relay(a)['station']['approach'] == 1 and before_a == solo(a)
    print('Owner consent required, seeded without replacing the original')

    admin(parent, 'invite')
    code = parent.locator('strong.invite-text').text_content()
    guest = view(family, ISLAND)
    guest.locator('#islandCode').fill(code)
    admin(guest, 'join')
    wait(guest, '!!store.cloudLink && !store.cloudLink.own')
    assert not relay(b)
    act(b, 'family')
    act(b, 'familyJoin')
    done(b)
    assert relay(b).keys() == {'station'} and before_b == solo(b)
    assert relay(b)['station']['approach'] == 1
    print('Invitation, explicit handoff and isolated guest original')

    # This synthetic origin has no worker. Lose connectivity inside the
    # opened chapter. packs.py separately checks a saved world's cold start.
    act(b, 'world-2')
    b.locator('[data-act=approach-1]').wait_for()
    family.set_offline(True)
    act(b, 'approach-1')
    act(b, 'shelf')
    b.locator('[data-relay-badge]').filter(has_text='待同步').wait_for()
    assert not relay(a).get('mars')
    family.set_offline(False)
    done(b)
    refresh(a)
    assert relay(a)['mars']['approach'] == 1
    b.reload(wait_until='domcontentloaded')
    done(b)
    assert relay(b).keys() == {'station', 'mars'}
    assert before_a == solo(a) and before_b == solo(b)
    for pg in (parent, guest):
        assert pg.evaluate('!store.stars && !store.coins && !store.voyage.cleared && !store.stamps.days.length')
    print('Offline retry, cross-device handoff and reload without reward writes')

    start(b, 5, 1)
    done(b)
    refresh(a)
    assert relay(a)['dino']['approach'] == 1 and before_b == solo(b)
    print('An authorized device can resume a new destination')

    # Make incompatible first choices in the same world, then recover explicitly.
    # This synthetic origin has no worker. Lose connectivity inside the
    # opened chapter. packs.py separately checks a saved world's cold start.
    act(b, 'world-3')
    b.locator('[data-act=approach-1]').wait_for()
    family.set_offline(True)
    act(b, 'approach-1')
    act(b, 'shelf')
    start(a, 3, 0)
    done(a)
    family.set_offline(False)
    b.locator('[data-relay-badge]').filter(has_text='核对进度').wait_for()
    assert relay(b)['ship']['approach'] == 1
    refresh(b)
    assert relay(b)['ship']['approach'] == 0
    assert b.evaluate("""k=>JSON.parse(localStorage.getItem(
        k+'.family.'+localStorage.getItem(k+'.follow')+'.before')).runs.ship.approach===1""", STORE)
    print('Diverged routes preserve both copies')

    parent.evaluate("cloudGame.show('parent')")
    parent.locator('button[data-cloud^=revoke-]').first.tap()
    parent.locator('button[data-cloud^=revoke-]').first.wait_for(state='detached')
    # A periodic sync may have already observed the 401 and removed the
    # controls. A reload triggers the same read without racing a hidden button.
    if b.evaluate("!!localStorage.getItem('expedition:save:v1.follow')"):
        b.reload(wait_until='domcontentloaded')
    wait(b, "!localStorage.getItem('expedition:save:v1.follow')")
    assert not relay(b) and before_b == solo(b)
    assert ('expedition', 'sync', 200) in sent and ('expedition', 'read', 401) in sent
    assert not errors, errors
    print('Revoked device returns to original local save, no page errors')
    dad.close()
    family.close()


if __name__ == '__main__':
    with sync_playwright() as pw, Popen(
            ['node', 'expedition/tests/family-memory.mjs'], text=True, stdin=PIPE, stdout=PIPE) as proc:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'), args=[
            '--no-sandbox', '--disable-gpu', '--disable-background-networking',
            '--host-resolver-rules=MAP * ~NOTFOUND'])
        with closing(proc.stdin):
            check(browser, proc)
        browser.close()
