"""Walk both story routes offline in a disposable Chromium profile.

Build site/play first. Every move and answer goes through a visible control.
Only the app writes the expedition save. No production site or account is used.
"""
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic
import os

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2] / 'site/play'
WORLDS = ('station', 'castle', 'mars', 'ship', 'ocean', 'dino', 'city', 'train', 'sky', 'ice', 'valley')
SAVE = 'expedition:save:v1'
SIZES = [(390, 844), (940, 705), (320, 568), (844, 390), (768, 1024), (1366, 768)]
SUBJECTS = {'zh', 'en', 'math'}
ACTIONS = {'sign', 'join', 'hear', 'pair', 'shape', 'count', 'pack', 'code'}


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def wait_until(page, expression, arg=None, timeout=12):
    # Poll the page directly. wait_for_function injects eval under the PWA's CSP.
    deadline = monotonic() + timeout
    while not page.evaluate(expression, arg):
        if monotonic() >= deadline:
            raise TimeoutError(expression)
        page.wait_for_timeout(40)


def install(browser, url, errors):
    context = browser.new_context(has_touch=True, reduced_motion='reduce',
                                  viewport={'width': 390, 'height': 844})

    def local_only(route):
        if route.request.url.startswith(url):
            route.continue_()
        else:
            errors.append('nonlocal request')
            route.abort()

    context.route('**/*', local_only)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on('response', lambda res: errors.append(res.status) if res.status >= 400 else None)
    page.on('pageerror', lambda exc: errors.append(exc.name))
    # Observe scheduled audio segments while leaving decoding and playback intact.
    page.add_init_script("""
        window.played = [];
        const original = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function(...args) {
            const result = original.apply(this, args);
            window.played.push(args.slice(1));
            return result;
        };
    """)
    page.goto(url)
    wait_until(page, '!!navigator.serviceWorker.controller', timeout=120)
    page.locator('[data-act=packs]').tap()
    print('Saving 11 maps in the temporary browser', flush=True)
    page.locator('[data-act=download-all]').tap(timeout=90000)
    page.locator('[data-act=download-all][data-ready=yes]').wait_for(timeout=180000)
    assert not page.evaluate('key => localStorage.getItem(key)', SAVE)
    page.evaluate("""localStorage.setItem('voxel_flashcard_arcade_v1','{"fixture":true}')""")
    context.set_offline(True)
    page.reload()
    page.locator('[data-act=world-0]').wait_for()
    page.locator('[data-offline=station]:visible').wait_for()
    assert not page.evaluate('navigator.onLine')
    assert page.locator('[data-act^="world-"]').count() == len(WORLDS)
    assert page.locator('[data-offline]:visible').count() == len(WORLDS)
    assert not errors, errors[:3]
    print('11 offline maps ready', flush=True)
    return page


class Journey:
    def __init__(self, page, index):
        self.page = page
        self.index = index
        self.world = WORLDS[index]
        self.events = set()
        self.modes = set()
        self.endings = []
        self.dragged = False

    def save(self):
        return self.page.evaluate('key=>JSON.parse(localStorage.getItem(key))', SAVE)

    def run(self):
        return self.save()['runs'][self.world]

    def phase(self, stage):
        self.page.locator(f'.cinema[data-world="{self.world}"][data-stage="{stage}"]').wait_for()
        assert self.page.url.endswith('#' + self.world)

    def control(self, action):
        return self.page.locator(f'main [data-act="{action}"]:visible').first

    def tap(self, action):
        self.control(action).tap()

    def resume(self, stage):
        before = self.run()
        self.page.reload()
        self.phase(stage)
        assert self.run() == before

    def configure(self, branch):
        self.phase('opening')
        page = self.page
        level = 'hard' if branch else 'normal'
        pace = 'slow' if branch else 'normal'
        self.tap('prefs')
        for key, value in [('difficulty', level), ('mathDifficulty', level), ('readingPace', pace)]:
            page.locator(f'dialog [data-pref="{key}"][data-val="{value}"]').tap()
        page.locator('dialog [data-act=close]').tap()
        # Check the selected take against the offline manifest on both visits.
        expected = page.evaluate("""async ([id,skip])=>{
            const {worlds}=await import('./worlds.mjs');
            const {cinemaPrompt}=await import('./cinema.mjs');
            const w=worlds.find(w=>w.id===id);
            const first=cinemaPrompt(w,{stage:'look',n:0}).find(Boolean);
            window.played.length=0;
            return bank.audio[first].slice(skip,skip+2);
        }""", [self.world, 3 if branch else 1])
        self.tap('sound')
        wait_until(page, "([a,b])=>window.played.some(([x,y])=>x===a&&y===b)", expected)

    def explore(self, n, branch):
        if n == 0:
            self.tap(f'approach-{branch}')
            self.phase('steer')
            assert self.run()['approach'] == branch
            if not branch:
                rect = self.control('steer').bounding_box()
                x, y = rect['x'] + rect['width']/2, rect['y'] + rect['height']/2
                self.page.mouse.move(x, y)
                self.page.mouse.down()
                self.page.mouse.move(x+56, y-32, steps=5)
                self.page.mouse.up()
                assert self.run()['flight']['step'] == 1
                self.resume('steer')
                assert self.page.locator('.flight').get_attribute('data-step') == '1'
                for i in (1, 2):
                    self.tap('steer' if self.world == 'station' else f'target-{i}')
            else:
                self.tap('help')
        elif n == 15:
            self.phase('rescue')
            self.endings.append(self.control('use').get_attribute('aria-label'))
            self.tap('use')
        else:
            if n == 6:
                self.phase('choice')
                if not branch:
                    self.resume('choice')
                self.tap(f'route-{branch}')
                assert self.run()['branch'] == branch
            if n == (9 if branch else 12):
                self.phase('steer')
                for _ in range(3):
                    self.tap('steer')
            else:
                self.phase('find')
                self.tap('discover')
        self.phase('task')
        self.page.locator('.plate').evaluate('img=>img.decode()')

    def retry(self, q):
        wrong = next(i for i, c in enumerate(q['choices'])
                     if not c.get('isAnswer') and (not q.get('parts') or c['char'] != q['parts'][0]))
        for missed in (1, 2):
            self.tap(f'pick-{wrong}')
            assert self.run()['q']['observation']['errors'] == missed
        before = self.run()
        assert before['q']['hinted']
        self.tap('pause')
        self.page.locator('dialog [data-act=shelf]').tap()
        self.tap(f'world-{self.index}')
        self.phase('task')
        assert self.run() == before
        return before['q']['observation']['event_id']

    def solve(self, q):
        mode = q['action']
        self.modes.add(mode)
        if mode == 'pack':
            wells = self.page.locator('.st-well')
            slots = 7 if q['hard'] else 6
            assert wells.count() == slots > q['total']
            assert self.page.locator('.st-well.st-fixed').count() == q['given']
            assert not self.page.locator('.st-cargo output:visible, .st-pack .st-help').count()
            if not self.dragged:
                self.control('add').drag_to(self.page.locator('.st-tasks .st-dock'))
                assert self.run()['q']['progress'] == 1
                self.resume('task')
                self.tap('remove')
                assert self.run()['q']['progress'] == 0
                self.dragged = True
            if self.world == 'station' and q['object'] == '氧气瓶':
                assert '装满' not in self.page.locator('.subtitle').inner_text()
                # Filling every space must fail. Both hints and undo leave the rack intact.
                for _ in range(slots-q['given']):
                    self.tap('add')
                assert self.control('add').is_disabled()
                self.tap('submit')
                self.phase('task')
                assert self.run()['q']['observation']['errors'] == 1
                assert not self.page.locator('.st-cargo output:visible').count()
                self.tap('submit')
                self.phase('task')
                assert self.run()['q']['hinted'] and wells.count() == slots
                assert self.control('remove').evaluate('el=>el.classList.contains("st-help")')
                assert self.page.locator('.st-cargo output').inner_text() == str(slots)
                self.resume('task')
                for _ in range(slots-q['given']):
                    self.tap('remove')
                assert self.control('remove').is_disabled()
            elif q['object'] == '水滴' and q['topic'] == 'sub':
                self.tap('hint')
                assert self.page.locator('.st-cargo output').inner_text() == '0'
                assert wells.count() == slots
            for _ in range(q['answer']):
                self.tap('add')
            assert self.page.locator('.st-well:not(:empty)').count() == q['total']
            assert self.page.locator('.st-well:empty').count() == slots-q['total']
            assert self.control('add').is_enabled()
            self.tap('submit')
        elif mode == 'count':
            fruits = q['d']['fruits']
            pear = f'fruit-{fruits.index("pear")}'
            self.tap(pear)
            self.tap(pear)
            assert not self.run()['q']['selected']
            for i, fruit in enumerate(fruits):
                if fruit == 'apple':
                    self.tap(f'fruit-{i}')
            self.tap('submit')
        elif mode == 'join':
            for part in q['parts']:
                index = next(i for i, c in enumerate(q['choices']) if c['char'] == part)
                self.tap(f'pick-{index}')
        else:
            if mode == 'shape':
                for _ in range(q['d']['n']):
                    self.tap('trace')
                assert self.page.locator('[data-edge].st-lit').count() == q['answer']
            if mode == 'code':
                for i in range(q['d']['a'], q['d']['total']):
                    self.tap(f'light-{i}')
                assert self.page.locator('.st-bulb[aria-pressed=true]').count() == q['d']['total']
            index = next(i for i, c in enumerate(q['choices']) if c['isAnswer'])
            if mode == 'pair' and not q['hard']:
                self.control(f'pick-{index}').drag_to(self.page.locator('.st-tasks .st-dock'))
            else:
                self.tap(f'pick-{index}')
        self.phase('won')
        row = self.run()['q']['observation']
        assert row['done'] and row['source'] == 'explore'
        assert row['hard'] == q['hard'] and row['subject'] == q['lang']
        assert all(row[k] and row[k] == q[k] for k in ('knowledge_id', 'question_id'))
        assert row['event_id'] not in self.events
        self.events.add(row['event_id'])
        self.tap('next')
        return row

    def route(self, branch):
        width, height = SIZES[(self.index + 3*branch) % len(SIZES)]
        self.page.set_viewport_size({'width': width, 'height': height})
        if branch:
            self.tap('again')
        self.configure(branch)
        rooms, subjects = [], []
        for n in range(18):
            if n % 3 == 0:
                self.explore(n, branch)
            run = self.run()
            assert run['stage'] == 'task' and run['n'] == n
            q = run['q']
            assert q['hard'] == bool(branch)
            if n % 3 == 0:
                rooms.append(q['scene'])
            assert q['scene'] == rooms[-1]
            if n == 0 and not branch:
                event = self.retry(q)
            if n == 1 and not branch:
                self.tap('hint')
                assert self.run()['q']['hinted']
            row = self.solve(q)
            if n == 0 and not branch:
                assert row['event_id'] == event and row['first'] == 'wrong' and row['errors'] == 2
            elif n == 1 and not branch:
                assert row['first'] == 'assisted'
            subjects.append(row['subject'])
            if n % 3 == 2:
                assert set(subjects[-3:]) == SUBJECTS
        self.phase('end')
        assert len(set(rooms)) == 6 and Counter(subjects) == {k: 6 for k in SUBJECTS}
        assert self.run()['n'] == 18 and self.run()['branch'] == branch
        assert self.save()['prizes'][self.world]['branch'] == 0
        self.tap('science')
        assert self.page.locator('dialog[open] p').first.inner_text().strip()
        self.page.locator('dialog [data-act=close]').tap()
        self.resume('end')
        return rooms

    def keepsake(self, branch):
        before = self.run()
        self.tap('gift')
        self.tap('give-0')
        self.page.locator(f'[data-view=outcome][data-result="{branch}"]').wait_for()
        self.tap('tree')
        self.page.locator(f'[data-view=tree] [data-act=ending-{branch}]').wait_for()
        # The tree can revisit a different fork without redoing scored tasks.
        if branch:
            self.tap('fork-1')
            self.tap('give-1')
            self.page.locator('[data-view=outcome][data-result="2"]').wait_for()
            self.tap('tree')
        self.tap('shelf')
        self.page.locator('[data-act=world-0]').wait_for()
        assert self.run() == before
        assert self.save()['memories'][self.world]['endings'] == (7 if branch else 1)


def check(browser, url):
    errors = []
    page = install(browser, url, errors)
    modes, done = set(), {}
    for index, world in enumerate(WORLDS):
        game = Journey(page, index)
        game.tap(f'world-{index}')
        first = game.route(0)
        game.keepsake(0)
        game.tap(f'world-{index}')
        second = game.route(1)
        game.keepsake(1)
        assert second == [first[i] for i in (0, 1, 3, 2, 4, 5)]
        assert all(game.endings) and len(set(game.endings)) == 2
        assert len(game.events) == 36
        modes.update(game.modes)
        save = game.save()
        assert all(save['runs'][key] == value for key, value in done.items())
        done[world] = save['runs'][world]
        assert set(save['prizes']) == set(done)
        assert bool(game.control('sky').count()) == (len(done) == len(WORLDS))
        assert page.evaluate("JSON.parse(localStorage.getItem('voxel_flashcard_arcade_v1')).fixture")
        assert not errors, errors[:3]
        print(world, 'passed both offline routes', flush=True)
    assert modes == ACTIONS
    game.tap('sky')
    game.tap('connect')
    page.locator('[data-view=sky] .joined').wait_for()
    wait_until(page, """() => {
        const friends = document.querySelectorAll('.pa-circle.joined > span');
        return friends.length === 11 &&
          [...friends].every(el => !getComputedStyle(el).filter.includes('brightness(0)'));
    }""")
    game.tap('shelf')
    page.context.set_offline(False)
    page.reload()
    page.locator('[data-act=world-0]').wait_for()
    assert game.save()['runs'] == done
    assert not errors, errors[:3]
    page.context.close()
    print('11 worlds, 22 routes, 396 completed tasks, 11 keepsakes, offline replay and resume passed')


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Local, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                    args=['--no-sandbox', '--disable-gpu', '--disable-background-networking',
                          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'])
                try:
                    check(browser, f'http://127.0.0.1:{server.server_port}/explore/')
                finally:
                    browser.close()
        finally:
            server.shutdown()
