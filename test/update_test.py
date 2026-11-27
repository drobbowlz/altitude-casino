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
    # installed copy: 1.0.5
    make('1.0.5', '1.0.5', '', 'old'); shutil.copy(release.OUT / 'AltitudeCasino-linux', exe); os.chmod(exe, 0o755)
    # release on "GitHub": 1.1.0 with a new launcher
    make('1.1.0', '1.1.0', '1.1.0', 'Automatic updates arrive.'); publish_local()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8900', '--bind', '127.0.0.1'], cwd=SRV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok(version_of(exe).startswith('Altitude Casino 1.0.5'), 'installed copy starts at ' + version_of(exe))
    p = launch()
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        await pg.goto('http://127.0.0.1:47400/')
        s = await wait_state(pg, ('ready', 'current', 'error'))
        ok(s['state'] == 'ready' and s['launcher_ready'] and not s['content_ready'], f"1.0.5 -> 1.1.0: launcher swapped, restart needed ({s})")
        await pg.wait_for_timeout(1500)
        banner = await pg.inner_text('#upd')
        ok('Close and reopen' in banner, 'lobby banner: ' + banner.replace('\n', ' '))
        await pg.screenshot(path='/tmp/u_banner1.png')
        ok(version_of(exe).startswith('Altitude Casino 1.1.0'), 'exe on disk is now ' + version_of(exe))
        ok((APP / 'AltitudeCasino.old').exists(), 'previous exe kept as .old until next launch')
        # player chips should survive everything
        await pg.evaluate("fetch('/api/save',{method:'POST',body:JSON.stringify(Object.assign({},window.__SAVE,{['s.'+window.__SAVE.saves.active+'.wallet']:7777}))})"); await pg.wait_for_timeout(300)
        p.kill(); p.wait(); p = launch()
        await pg.goto('http://127.0.0.1:47400/'); await pg.wait_for_timeout(1500)
        ok(await pg.evaluate('window.__APP.version') == '1.1.0', 'after reopening, running 1.1.0')
        ok(await pg.inner_text('#toast') == 'Updated to version 1.1.0.', 'toast: ' + await pg.inner_text('#toast'))
        ok('$7,777' in await pg.inner_text('.cage .money b'), 'chips kept through the update')
        await pg.wait_for_timeout(3500)
        ok(not (APP / 'AltitudeCasino.old').exists(), 'old exe cleaned up')

        # content-only update 1.1.1 (same launcher) -> applies with a click, no restart
        make('1.1.1', '1.1.0', '1.1.0', 'New felt colours.'); publish_local()
        await pg.evaluate("document.querySelector('#lcheck').click()")
        s = await wait_state(pg, ('ready', 'current', 'error'))
        ok(s['content_ready'] and not s['launcher_ready'] and s['available'] == '1.1.1', f'content-only update ready ({s["state"]})')
        await pg.wait_for_timeout(800); await pg.screenshot(path='/tmp/u_banner2.png')
        await pg.click('#updnow'); await pg.wait_for_timeout(1800)
        ok(await pg.evaluate('window.__APP.version') == '1.1.1', 'clicked Update now: running 1.1.1 without restarting')
        ok(version_of(exe).startswith('Altitude Casino 1.1.1') is False and '1.1.0' in version_of(exe), 'exe untouched for content-only update')

        # tampered download is rejected
        make('1.1.2', '1.1.0', '1.1.0', 'tampered'); publish_local()
        (SRV / 'casino.html').write_text((SRV / 'casino.html').read_text().replace('Altitude Casino', 'Evil Casino'))
        await pg.evaluate("fetch('/api/update/check',{method:'POST'})"); await pg.wait_for_timeout(700)
        s = await wait_state(pg, ('ready', 'current', 'error'))
        ok(s['state'] == 'error' and 'integrity' in s['error'], 'tampered file rejected: ' + s.get('error', ''))
        await pg.reload(); await pg.wait_for_timeout(800)
        ok(await pg.evaluate('window.__APP.version') == '1.1.1', 'still running 1.1.1 after rejected update')

        # offline
        srv.kill(); srv.wait()
        await pg.evaluate("document.querySelector('#lcheck').click()"); await pg.wait_for_timeout(2500)
        ok('try again later' in await pg.inner_text('#toast'), 'offline: ' + await pg.inner_text('#toast'))
        await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(300); await pg.click('#su-next'); await pg.wait_for_timeout(200); await pg.fill('#sd-cash', '2000'); await pg.click('#sd-go'); await pg.wait_for_timeout(800)
        ok(await pg.evaluate('!!window.__casino.game'), 'game still playable offline')
        await b.close()
    p.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED')
asyncio.run(main())
