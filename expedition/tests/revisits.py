"""Exercise the built exploration PWA offline. All saves are disposable fixtures."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic
import argparse
import os

from playwright.sync_api import sync_playwright


SAVE = "expedition:save:v1"
WORLDS = "station castle mars ship ocean dino city train sky ice valley".split()


class LocalApp(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def wait(page, predicate, timeout=15):
    limit = monotonic() + timeout
    while not page.evaluate(predicate):
        if monotonic() >= limit:
            raise TimeoutError(predicate)
        page.wait_for_timeout(90)


def usable(page, label):
    """Buttons must own their centre, including after an orientation change."""
    errors = page.evaluate("""() => {
      const overlay = document.querySelector('.roam-bag[open]');
      const area = overlay || document.querySelector('.roam');
      const bad = [];
      for(const item of area.querySelectorAll('[data-roam]')) {
        if(!overlay && item.closest('dialog')) continue;
        const box = item.getBoundingClientRect();
        const x = box.x + box.width/2, y = box.y + box.height/2;
        const target = document.elementFromPoint(x, y)?.closest('button');
        if(box.left < -1 || box.right > innerWidth + 1 ||
           box.top < -1 || box.bottom > innerHeight + 1 ||
           box.width < 43.99 || box.height < 43.99 || item !== target)
          bad.push([item.dataset.roam,target?.dataset.roam,box.toJSON()]);
      }
      if(document.documentElement.scrollWidth > innerWidth) bad.push('horizontal overflow');
      if(area.innerText.includes('undefined')) bad.push('missing text');
      return bad;
    }""")
    assert not errors, (label, page.viewport_size, errors)


def exercise(browser, url, shots, layout_only=False):
    errors = []
    ctx = browser.new_context(has_touch=True, viewport={"width": 390, "height": 844},
                              reduced_motion="reduce")
    ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
    page = ctx.new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.add_init_script("""
        window.clipStarts = 0;
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function(...args){
          window.clipStarts++;
          return start.apply(this, args);
        };
    """)
    page.goto(url)
    wait(page, "!!navigator.serviceWorker.controller", timeout=120)
    page.locator("[data-act=packs]").first.tap()
    page.locator("[data-act=download-all]").tap()
    page.locator('[data-act=download-all][data-ready=yes]').wait_for(timeout=180000)
    ctx.set_offline(True)
    page.reload()
    assert not page.evaluate("navigator.onLine")

    def shot(name):
        if shots:
            page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
            page.screenshot(path=shots / (name + ".png"), animations="disabled")

    def touch(key):
        # Each scene cut is synchronous. Hit-test the real rendered location,
        # then send one pointer without waiting for decorative animations.
        centre = page.evaluate("""name => {
          const target = document.querySelector('[data-roam="' + name + '"]');
          if (!target) return null;
          const rect = target.getBoundingClientRect();
          const x = rect.left + rect.width/2, y = rect.top + rect.height/2;
          return document.elementFromPoint(x,y)?.closest('button') === target ? [x,y] : null;
        }""", key)
        assert centre, (key, page.viewport_size)
        if page.viewport_size["width"] >= 1200:
            page.mouse.click(*centre)
        else:
            page.touchscreen.tap(*centre)

    def grab():
        return page.evaluate("k=>JSON.parse(localStorage.getItem(k))", SAVE)

    def enter(world):
        page.evaluate("id=>history.replaceState({},'','#roam-'+id)", world)
        page.reload()
        page.locator('.roam[data-world="' + world + '"][data-stage=look]').wait_for()
        page.evaluate("document.querySelector('.roam-land img').decode()")
        usable(page, world + " entry")

    def size(width, height):
        page.set_viewport_size({"width": width, "height": height})

    original = page.evaluate("""async key=>{
      const {blank,journey}=await import('./engine.mjs');
      const {worlds}=await import('./worlds.mjs');
      const save=blank();
      for(const w of worlds) {
        save.runs[w.id]={...journey(),n:18,stage:'end',approach:0,branch:0};
        save.prizes[w.id]={branch:0};
      }
      localStorage.setItem(key, JSON.stringify(save));
      localStorage.setItem('voxel_flashcard_arcade_v1', 'island-fixture');
      return save;
    }""", SAVE)
    assert list(original["runs"]) == WORLDS

    if layout_only:
        page.evaluate("""key=>{
          const save=JSON.parse(localStorage.getItem(key));
          save.memories.dino={endings:0,seen:0,visits:2,room:1,finds:63,tasks:2048,pairs:0,tools:0};
          localStorage.setItem(key,JSON.stringify(save));
        }""", SAVE)
    for i, world in enumerate([] if layout_only else WORLDS):
        size(900, 640) if i % 2 else size(390, 844)
        enter(world)
        for room in range(6):
            assert grab()["memories"][world]["room"] == room
            page.evaluate("document.querySelector('.roam-land img').decode()")
            usable(page, (world, room))
            touch("find")
            touch("next")
        touch("team")
        usable(page, world + " team")
        touch("hand-1" if i % 2 else "hand-0")
        touch("hand-0" if i % 2 else "hand-1")
        touch("team")
        touch("bag")
        usable(page, world + " bag")
        other = (i+1) % len(WORLDS)
        touch("equip-" + WORLDS[other])
        touch("use")
        assert grab()["memories"][world]["tools"] & (1 << other)
        touch("friend")
        usable(page, world + " choose")
        ways = page.locator(".roam-ways button").evaluate_all("b=>b.map(n=>n.dataset.roam)")
        assert len(ways) == 5 and "way-" + world in ways
        if world == "station":
            page.evaluate("window.clipStarts = 0")
            touch("listen")
            wait(page, "window.clipStarts > 0")
        for k, way in enumerate(ways):
            if k:
                touch("change")
            touch(way)
            if k == 1:
                touch("team")
            for index in range(3):
                usable(page, (world, way, index))
                touch("point-" + str(index))
            usable(page, world + " solved")
            assert page.locator('.roam[data-stage=done]').count()
            if k == 1:
                touch("team")
        latest = grab()
        assert latest["runs"] == original["runs"] and latest["prizes"] == original["prizes"]
        before = latest["memories"][world]
        assert before["finds"] == 63 and before["pairs"] & 1
        assert before["tasks"].bit_count() == 5 and before["tools"] & (1 << i)
        enter(world)
        after = grab()["memories"][world]
        assert after == {**before, "visits": before["visits"] + 1}
        assert page.locator(".roam-target.set").count() == 3
        if world == "dino":
            shot("dino-return")
        # A visiting friend stays put while we walk through the six rooms.
        guests = 0
        for _ in range(6):
            if page.locator("[data-roam=guest]").count():
                usable(page, world + " visitor")
                if world == "dino":
                    shot("dino-guest")
                touch("guest")
                guests += 1
                assert not page.locator("[data-roam=guest]").count()
            touch("next")
        found = grab()["memories"][world]
        assert guests == 1 and found["finds"].bit_count() == 7
        assert found["tasks"] == before["tasks"] and found["tools"] == before["tools"]
        # Earn all four endings by revisiting real choices after the quest.
        touch("tree")
        def story_button(action):
            key = '[data-act="' + action + '"]'
            page.locator(key).first.tap()

        for ending, (fork, send) in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
            story_button('fork-' + str(fork))
            story_button('give-' + str(send))
            page.locator(f'[data-view=outcome][data-result="{ending}"]').wait_for()
            assert "undefined" not in page.locator('[data-view=outcome]').inner_text()
            if ending == 3 and world == "dino":
                shot("dino-hidden")
            story_button('tree')
        story_button('ending-3')
        page.locator('[data-view=outcome][data-result="3"]').wait_for()
        latest = grab()
        assert latest["memories"][world]["endings"] == 15
        assert latest["runs"] == original["runs"] and latest["prizes"] == original["prizes"]
        print(world, "offline, six locations, five routes, four endings and memory passed", flush=True)

    # Focused phone/tablet/desktop exercise. Use a normal mouse for wide layouts.
    enter("dino")
    page.emulate_media(reduced_motion="no-preference")
    for width, height in [(320, 568), (390, 844), (568, 320), (844, 390), (900, 640), (1366, 768)]:
        size(width, height)
        usable(page, "dino return")
        if width in (390, 900, 1366):
            shot("dino-" + str(width))
        touch("bag")
        if height >= 390:
            usable(page, "full bag")
        if width in (390, 900):
            shot("bag-" + str(width))
        touch("close")
        touch("team")
        usable(page, "co-op")
        if width in (390, 900):
            shot("pair-" + str(width))
        touch("team")
        touch("friend")
        usable(page, "dino paths")
        if width in (390, 900):
            shot("paths-" + str(width))
        touch("way-ice")
        usable(page, "dino ice")
        if width == 1366:
            # Drag must produce only one step even if Chromium synthesises a click.
            src = page.locator("[data-roam=use]").bounding_box()
            dst = page.locator("[data-roam=point-0]").bounding_box()
            page.mouse.move(src["x"] + src["width"]/2, src["y"] + src["height"]/2)
            page.mouse.down()
            page.mouse.move(dst["x"] + dst["width"]/2, dst["y"] + dst["height"]/2, steps=8)
            page.mouse.up()
            assert page.locator("[data-roam=point-1]").count() == 1
        else:
            touch("point-0")
        if width in (390, 900):
            shot("ice-" + str(width))
        touch("point-1")
        touch("point-2")
        usable(page, "dino success")
        touch("walk")
    touch("tree")
    page.locator('[data-view=tree]').wait_for()
    page.locator("[data-act=roam]").tap()
    page.locator(".roam").wait_for()
    touch("leave")
    page.locator("[data-act=packs]").first.wait_for()
    assert page.evaluate("localStorage.getItem('voxel_flashcard_arcade_v1')") == "island-fixture"
    assert not errors, errors
    print("Touch targets, mouse drag, recorded voice, tree and map passed offline", flush=True)
    ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", type=Path, default=Path("site"), help="Build output directory")
    parser.add_argument("--layout-only", action="store_true", help="Only the six-size dinosaur return path")
    parser.add_argument("--screenshots", type=Path, help="Optional empty output directory for UI checks")
    args = parser.parse_args()
    app = (args.site / "play" / "explore").resolve()
    if not (app / "roam.mjs").is_file():
        parser.error("Build the exploration app before running this check")
    if args.screenshots:
        output = args.screenshots.resolve()
        if output.is_relative_to(app) or output.is_relative_to(Path(__file__).resolve().parents[1]):
            parser.error("Keep test captures outside the application")
        output.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(LocalApp, directory=app)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"), args=[
                    "--disable-gpu", "--disable-background-networking",
                    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
                exercise(browser, "http://127.0.0.1:" + str(server.server_port) + "/", args.screenshots, args.layout_only)
                browser.close()
        finally:
            server.shutdown()
