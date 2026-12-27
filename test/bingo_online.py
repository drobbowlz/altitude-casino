"""The bingo hall's two pots online: two players on the phone version through a local server. A strip bought by one makes
the pot grow on both screens, a pot won starts it again for everyone and is announced, and a restarted server takes the
pots back from the players.   python3 test/bingo_online.py"""
import asyncio, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8817; URL = f'http://localhost:{PORT}/'
fails = 0
def ok(c, msg):
    global fails
    print(('PASS ' if c else 'FAIL ') + msg, flush=True)
    if not c: fails += 1
def server(): return subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
async def player(b, name):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    pg = await ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.add_init_script("if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('altcasino.wallet', '20000'); localStorage.setItem('altcasino.settings', JSON.stringify({ sound: false })); localStorage.setItem('altcasino.profile', JSON.stringify({ name: '%s', avatar: 1 })); }" % name)
    await pg.goto(URL); await pg.wait_for_function("window.__casino.Net.status === 'online'", timeout=15000)
    await pg.evaluate("__casino.sit('bingo', 0)"); await pg.wait_for_selector('.bgdesk'); return pg
POT = "k => JSON.parse(localStorage['altcasino.bgp'] || '{}')[k] || { v: k === 'dn' ? 120 : 300, n: 0 }"
async def buy(pg, x): await pg.evaluate("x => { const g = __casino.game; g.pick.sess = 'regular'; g.pick.packs = { blue: 1 }; g.pick.x = x; g.renderDesk(); document.querySelector('[data-k=\"buy\"]').click(); }", x)
async def shown(pg, k): return await pg.evaluate("k => { const e = document.querySelector('.bxc.x-' + k + ' em'); return e ? parseInt(e.firstChild.textContent.replace(/[^0-9]/g, '')) : null; }", k)
async def main():
    srv = server(); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); a = await player(b, 'Danny'); c = await player(b, 'Maya')
            d0, m0 = await a.evaluate(POT, 'dn'), await c.evaluate(POT, 'dn'); ok(d0 == m0 and d0['v'] == 120, f"both start with the same pot ({d0['v'] * 5:.0f} dollars at Stage 1)")
            cash = await a.evaluate("__casino.money().cash"); await buy(a, {'dn': 4, 'sp': 2}); await a.wait_for_timeout(2600); await c.wait_for_timeout(2600)
            ok(abs(cash - await a.evaluate("__casino.money().cash") - 80) < .005, "Danny pays $80 for a Blue pack and six strips")
            d1, s1 = await c.evaluate(POT, 'dn'), await c.evaluate(POT, 'sp'); ok(abs(d1['v'] - 120.88) < 1e-6 and abs(s1['v'] - 300.44) < 1e-6, f"both pots grow on Maya's phone ({d1['v']:.2f}, {s1['v']:.2f})")
            await c.click('[data-k="dtab"] >> nth=1'); await c.wait_for_timeout(300); v = await shown(c, 'dn'); ok(v == int(d1['v'] * 5), f"and her paper window shows it (${v})")
            await c.evaluate("__casino.pots.buy({ dn: 3 })"); await c.wait_for_timeout(2600); d2 = await a.evaluate(POT, 'dn'); ok(abs(d2['v'] - d1['v'] - .66) < 1e-6, "Maya's strips count on Danny's phone too")
            await a.evaluate("v => __casino.pots.hit('dn', v)", round(d2['v'] * 5, 2)); await a.wait_for_timeout(1500); d3 = await c.evaluate(POT, 'dn'); toast = await c.evaluate("document.querySelector('#toast').textContent")
            ok(d3['v'] == 120 and d3['n'] == 1, 'a pot that is won starts again for everyone'); ok('Danny' in toast and 'Double Numbers' in toast, f'Maya is told: {toast}')
            await c.evaluate("__casino.pots.buy({ sp: 4 })"); await c.wait_for_timeout(2600); s2 = await a.evaluate(POT, 'sp')
            srv.kill(); srv.wait(); srv = server(); time.sleep(1.5); await a.wait_for_function("__casino.Net.status === 'online'", timeout=30000); await c.wait_for_function("__casino.Net.status === 'online'", timeout=30000); await a.wait_for_timeout(2500)
            e = await player(b, 'Nina'); await e.wait_for_timeout(1500); d4, s4 = await e.evaluate(POT, 'dn'), await e.evaluate(POT, 'sp')
            ok(abs(s4['v'] - s2['v']) < 1e-6 and d4['n'] == 1, f"after a server restart a new player sees the same pots ({s4['v']:.2f}, won {d4['n']} time)")
            ok(await a.evaluate("!!__casino.game.playing"), "Danny's session went on through the restart"); ok(not a.errs and not c.errs and not e.errs, f'no page errors {a.errs[:2]} {c.errs[:2]}')
            await b.close()
    finally: srv.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
