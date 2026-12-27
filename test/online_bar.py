"""The top bar of an online table (join code, chat, full screen on top of the usual buttons): on every table and screen nothing in it is cut
off, squeezed or on top of its neighbour, and it sits at the very top.   python3 test/online_bar.py [--shots]"""
import asyncio, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; SHOTS = '--shots' in sys.argv; PORT = 8825; fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
CHECK = """() => { const H = document.querySelector('.hud'), out = [], R = e => e.getBoundingClientRect(), L = [...H.children].filter(e => R(e).width > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).position !== 'absolute'), n = e => (e.dataset.k || e.className || e.tagName).toString().split(' ')[0];
  if (Math.abs(R(H).top) > 1) out.push('the bar starts at ' + Math.round(R(H).top)); L.forEach((e, i) => { const r = R(e); if (r.left < -1 || r.right > innerWidth + 1) out.push(n(e) + ' off the screen'); if (!e.matches('.ttl') && (e.scrollWidth > e.clientWidth + 3)) out.push(n(e) + ' cut off by ' + (e.scrollWidth - e.clientWidth)); for (const q of L.slice(i + 1)) { const s = R(q); if (r.left < s.right - 1 && s.left < r.right - 1 && r.top < s.bottom - 1 && s.top < r.bottom - 1) out.push(n(e) + ' on ' + n(q)); }
    e.querySelectorAll('b,span,em').forEach(t => { const s = R(t); if (s.width && getComputedStyle(t).display !== 'none' && !e.matches('.ttl') && !t.closest('.hmenu') && (s.right > r.right + 3 || s.left < r.left - 3)) out.push(n(e) + ': "' + t.textContent.slice(0, 14) + '" sticks out'); }); }); return [...new Set(out)].slice(0, 6); }"""
async def main():
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ONLY = [a for a in sys.argv[1:] if not a.startswith('-')]
        for name, W, H, t in [s for s in [('1920x1080', 1920, 1080, 0), ('1600x900', 1600, 900, 0), ('1440x900', 1440, 900, 0), ('1280x720', 1280, 720, 0), ('tablet', 1180, 820, 1), ('phone', 390, 750, 1), ('phone sideways', 844, 390, 1)] if not ONLY or s[0].split()[0] in ONLY]:
            for g in ['bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'rou']:
                c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=bool(t), is_mobile=bool(t)); pg = await c.new_page(); await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='9000000';localStorage['altcasino.settings']='{\"sound\":false,\"speed\":0.6}'}")
                await pg.goto(f'http://127.0.0.1:{PORT}/'); await pg.wait_for_function("window.__casino && __casino.Net.status === 'online'", timeout=20000); await pg.click('[data-mode="multi"]'); await pg.wait_for_timeout(250); await pg.evaluate("i=>__casino.floor(i)", g); await pg.click(f'[data-play="{g}"]'); await pg.wait_for_timeout(250); await pg.click('#hs-go'); await pg.wait_for_selector('.hud', timeout=8000); await pg.wait_for_timeout(700); await pg.evaluate("(() => { const q = document.querySelector('#bc-amt'); if (q) { q.value = '1234567'; document.querySelector('#bc-go').click(); } })()"); await pg.wait_for_timeout(1300)
                r = await pg.evaluate(CHECK); online = await pg.evaluate("document.querySelector('.hud').classList.contains('netplay')"); ok(online and not r, f'{name}, {g}: the bar fits {r}'); 
                if SHOTS: await pg.screenshot(path=f'/tmp/pl/bar-{name.replace(" ", "-")}-{g.split(":")[0]}.png')
                await c.close()
        await b.close()
    srv.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
