import asyncio, json, os, pathlib, shutil, subprocess, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import release
from playwright.async_api import async_playwright
T = pathlib.Path('/tmp/ut'); shutil.rmtree(T, ignore_errors=True)
APP, SRV, DATA = T/'app', T/'srv', T/'data'
for d in (APP, SRV, DATA): d.mkdir(parents=True)
(DATA / 'save.json').write_text(json.dumps({'wallet': 5000}))  # an older one-save file: becomes a named save
BASE = 'http://127.0.0.1:8900'
def make(ver, lver, minl, notes):
    release.build({'version': ver, 'launcher_version': lver, 'min_launcher': minl, 'notes': notes}, BASE, ('linux',))
def publish_local():
    for f in SRV.iterdir(): f.unlink()
    for f in release.OUT.iterdir(): shutil.copy(f, SRV / f.name)
def ok(c, msg): print(('PASS ' if c else 'FAIL ') + msg); globals().setdefault('fails', 0); globals()['fails'] += (not c)
exe = APP / 'AltitudeCasino'
def launch():
    p = subprocess.Popen([str(exe), '--no-window', '--data', str(DATA), '--port', '47400', '--allow-local-updates', '--swap-exe', '--update-url', BASE + '/manifest.json'])
    time.sleep(0.8); return p
def version_of(path): return subprocess.run([str(path), '--version'], capture_output=True, text=True).stdout.strip()

async def wait_state(pg, want, t=40):
    for _ in range(t * 2):
        s = await pg.evaluate("fetch('/api/update').then(r=>r.json())")
        if s['state'] in want: return s
        await pg.wait_for_timeout(500)
    return s

async def main():
    subprocess.run(['pkill', '-f', str(APP / 'AltitudeCasino')]); time.sleep(0.5)  # leftovers from an earlier run
    # installed copy: 1.0.5
    make('1.0.5', '1.0.5', '', 'old'); shutil.copy(release.OUT / 'AltitudeCasino-linux', exe); os.chmod(exe, 0o755)
    # release on "GitHub": 1.1.0 with a new launcher
    make('1.1.0', '1.1.0', '1.1.0', 'Automatic updates arrive.'); publish_local()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8900', '--bind', '127.0.0.1'], cwd=SRV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok(version_of(exe).startswith('Altitude Casino 1.0.5'), 'installed copy starts at ' + version_of(exe))
    p = launch()
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        await pg.goto('http://127.0.0.1:47400/'); await pg.wait_for_timeout(1200)  # played 1.0.5 once
        # the launcher opens first and notices 1.1.0 without downloading it
        await pg.goto('http://127.0.0.1:47400/launcher')
        s = await wait_state(pg, ('available', 'current', 'error'))
        ok(s['state'] == 'available' and s.get('need_launcher') and s['size'] > 0 and not s['launcher_ready'], f"launcher sees 1.1.0 and waits ({s['state']}, {s['size']} bytes)")
        await pg.wait_for_timeout(600)
        ok(await pg.evaluate("document.querySelector('#mainl').textContent") == 'Update', 'big button says Update: ' + await pg.evaluate("document.querySelector('#mainl').textContent"))
        ok(version_of(exe).startswith('Altitude Casino 1.0.5'), 'nothing downloaded before clicking Update')
        await pg.screenshot(path='/tmp/u_launcher1.png')
        # save some chips so we can check they survive
        await pg.evaluate("fetch('/api/save').then(r=>r.json()).then(sv=>{sv.saves={active:'x1',list:[{id:'x1',name:'Danny',avatar:{c:0,i:5},created:1}]};sv['s.x1.wallet']=7777;sv['s.x1.chips']={'100':30};sv['s.x1.econ']={v:2,debt:250,comps:12,jackpot:4000};sv['s.x1.stats']={bj:{rounds:40,net:900}};return fetch('/api/save',{method:'POST',body:JSON.stringify(sv)})})"); await pg.wait_for_timeout(300)
        await pg.click('#main')
        seen = []
        for _ in range(80):
            st = await pg.evaluate("fetch('/api/update').then(r=>r.json())"); seen.append(st['state'])
            if st['state'] in ('ready', 'error'): break
            await pg.wait_for_timeout(150)
        ok(st['state'] == 'ready' and st['launcher_ready'] and not st['content_ready'], f"Update clicked: new launcher swapped in, restart needed ({st['state']})")
        await pg.wait_for_timeout(600)
        ok(await pg.evaluate("document.querySelector('#mainl').textContent") == 'Restart to finish', 'button now says ' + await pg.evaluate("document.querySelector('#mainl').textContent"))
        await pg.screenshot(path='/tmp/u_launcher2.png')
        ok(version_of(exe).startswith('Altitude Casino 1.1.0'), 'exe on disk is now ' + version_of(exe))
        ok((APP / 'AltitudeCasino.old').exists(), 'previous exe kept as .old until next launch')
        hist = await pg.evaluate("fetch('/api/history').then(r=>r.json())")
        ok([h['kind'] for h in hist][:2] == ['game', 'launcher'] and hist[0]['version'] == '1.1.0', 'update history records the launcher and the game')
        # Restart: the launcher starts its new self on the same port
        await pg.click('#main'); await pg.wait_for_timeout(2500)
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        await pg.goto('http://127.0.0.1:47400/launcher'); await pg.wait_for_timeout(1500)
        app = await pg.evaluate('window.__APP')
        ok(app['launcher'] == '1.1.0' and app['version'] == '1.1.0', f'after restart: launcher {app["launcher"]}, game {app["version"]}')
        s = await wait_state(pg, ('available', 'current', 'error'))
        ok(s['state'] == 'current', 'up to date after restart: ' + s['state'])
        ok(await pg.evaluate("document.querySelector('#mainl').textContent") == 'Launch', 'button says Launch')
        ok('$7,777' in await pg.inner_text('#career'), 'launcher shows the save: ' + (await pg.inner_text('#career')).replace('\n', ' '))
        await pg.screenshot(path='/tmp/u_launcher3.png')
        await pg.click('#main'); await pg.wait_for_timeout(2500)
        ok(pg.url.endswith(':47400/'), 'Launch opens the game: ' + pg.url)
        ok(await pg.evaluate('window.__APP.version') == '1.1.0', 'game running 1.1.0')
        ok(await pg.inner_text('#toast') == 'Updated to version 1.1.0.', 'toast: ' + await pg.inner_text('#toast'))
        m = await pg.evaluate("(() => { const m = __casino.money(), e = __casino.econ(), s = JSON.stringify(window.__casino.saves ? __casino.saves() : ''); return [m.cash, m.chips || 0, __casino.Prog.level(), e.debt, (__casino.stats().bj || {}).rounds, __casino.profile().name, (document.querySelector('#modal') || {}).textContent.slice(0, 60)]; })()")
        ok(m[0] == 1000 and m[2] == 1 and not m[3] and m[4] == 0 and m[5] == 'Danny', f'a save from the old casino starts 2.0 fresh once: {m}')
        await pg.wait_for_timeout(3500)
        ok(not (APP / 'AltitudeCasino.old').exists(), 'old exe cleaned up')
        await pg.click('#wl-go'); await pg.evaluate("__casino.goMenu('home')"); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/u_home.png')
        pics = await pg.evaluate("(async () => { const u = Object.values(ART_URLS()), bad = []; await Promise.all(u.map(async x => { const r = await fetch(x); if (!r.ok) bad.push(x); })); return [u.length, u.filter(x => x.includes('/pack/')).length, bad.length]; })()".replace('ART_URLS()', "Object.fromEntries([...document.documentElement.style].filter(k => k.startsWith('--art-')).map(k => [k, document.documentElement.style.getPropertyValue(k).slice(4, -1).replace(/[\"']/g, '')]))"))
        ok(pics[0] > 400 and pics[2] == 0, f'every picture loads from the launcher ({pics[1]} of {pics[0]} from the picture pack, {pics[2]} missing)')

        # content-only update 1.1.1: the lobby points to the launcher, which installs it without a restart
        make('1.1.1', '1.1.0', '1.1.0', 'New felt colours.'); publish_local()
        await pg.evaluate("__casino.goMenu('home')"); await pg.wait_for_timeout(300); await pg.evaluate("document.querySelector('#lcheck').click()")
        s = await wait_state(pg, ('available', 'current', 'error'))
        ok(s['state'] == 'available' and not s.get('need_launcher'), f'lobby check finds 1.1.1 ({s["state"]})')
        await pg.wait_for_timeout(1200)
        ok('Update in the launcher' in await pg.inner_text('#upd'), 'lobby banner: ' + (await pg.inner_text('#upd')).replace('\n', ' '))
        await pg.screenshot(path='/tmp/u_banner2.png')
        await pg.click('#updlaunch'); await pg.wait_for_timeout(1200)
        ok(pg.url.endswith('/launcher'), 'banner opens the launcher')
        await pg.click('#main'); s = await wait_state(pg, ('ready', 'error', 'current'))
        ok(s['content_ready'] and not s['launcher_ready'] and s['installed'] == '1.1.1', f'content-only update installed ({s["state"]})')
        await pg.wait_for_timeout(800)
        await pg.click('[data-go="roulette"]'); await pg.wait_for_timeout(2500)
        title = await pg.evaluate('__casino.doors().reduce((a, d) => a + d[1].length, 0)')
        ok(await pg.evaluate('window.__APP.version') == '1.1.1' and title >= 20, f"quick launch opens the Play screen on 1.1.1 ({title} games)")
        ok('1.1.0' in version_of(exe), 'exe untouched for content-only update')

        # automatic updates: on, and 1.1.2 installs by itself
        await pg.goto('http://127.0.0.1:47400/launcher'); await pg.wait_for_timeout(800)
        await pg.click('nav [data-v="set"]'); await pg.click('#auto'); await pg.wait_for_timeout(600)
        make('1.1.2', '1.1.0', '1.1.0', 'Automatic.'); publish_local()
        await pg.evaluate("fetch('/api/update/check',{method:'POST'})"); await pg.wait_for_timeout(500)
        s = await wait_state(pg, ('ready', 'available', 'current', 'error'))
        ok(s['state'] == 'ready' and s['installed'] == '1.1.2' and s['auto'], f'automatic updates install 1.1.2 by themselves ({s["state"]})')
        await pg.click('#auto'); await pg.wait_for_timeout(400)

        # tampered download is rejected
        make('1.1.3', '1.1.0', '1.1.0', 'tampered'); publish_local()
        (SRV / 'casino.html').write_text((SRV / 'casino.html').read_text().replace('Altitude Casino', 'Evil Casino'))
        await pg.evaluate("fetch('/api/update/install',{method:'POST'})"); await pg.wait_for_timeout(700)
        s = await wait_state(pg, ('ready', 'current', 'error', 'available'))
        ok('integrity' in s.get('error', '') and s['installed'] == '1.1.2', 'tampered file rejected: ' + s.get('error', ''))
        await pg.goto('http://127.0.0.1:47400/'); await pg.wait_for_timeout(800)
        ok(await pg.evaluate('window.__APP.version') == '1.1.2', 'still running 1.1.2 after rejected update')
        await pg.goto('http://127.0.0.1:47400/launcher'); await pg.click('nav [data-v="dl"]'); await pg.wait_for_timeout(500); await pg.screenshot(path='/tmp/u_launcher_dl.png')

        # offline
        srv.kill(); srv.wait()
        await pg.goto('http://127.0.0.1:47400/'); await pg.wait_for_timeout(700); await pg.evaluate("__casino.goMenu('home')"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#lcheck').click()")
        for _ in range(40):  # the check's answer replaces the 'Checking…' notice; give a heavier page time to show it
            await pg.wait_for_timeout(250); t = await pg.inner_text('#toast')
            if 'Checking' not in t: break
        ok('try again later' in t or 'available' in t, 'offline check handled: ' + t)
        await pg.evaluate("__casino.sit('bj', 0)"); await pg.wait_for_timeout(1300)
        if await pg.query_selector('#bc-amt'): await pg.fill('#bc-amt', '2000'); await pg.click('#bc-go')
        await pg.wait_for_timeout(800)
        ok(await pg.evaluate('!!window.__casino.game'), 'game still playable offline')
        await b.close()
    subprocess.run(['pkill', '-f', str(exe)])
    p.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
asyncio.run(main())
