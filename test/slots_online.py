"""Slot jackpots online (1.16): two players on the phone version through a local server. Spins grow the shared Major and
Grand on both screens, a Major hit resets it for everyone and shows on the other player's screen and in the feed of big
wins, and a restarted server takes the meters back from the players.   python3 test/slots_online.py"""
import asyncio, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8816; URL = f'http://localhost:{PORT}/'
fails = 0
def ok(c, msg):
    global fails
    print(('PASS ' if c else 'FAIL ') + msg)
    if not c: fails += 1
def server(): return subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
async def player(b, name):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    pg = await ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.add_init_script("if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('altcasino.wallet', '20000'); localStorage.setItem('altcasino.settings', JSON.stringify({ sound: false, slotSpeed: 'fast' })); localStorage.setItem('altcasino.profile', JSON.stringify({ name: '%s', avatar: 1 })); }" % name)
    await pg.goto(URL); await pg.wait_for_function("window.__casino.Net.status === 'online'", timeout=15000); return pg
async def open_machine(pg, m):
    if await pg.locator('#modal:not(.hidden)').count(): await pg.keyboard.press('Escape')
    await pg.evaluate("document.querySelector('[data-play=\"slots\"]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate(f"document.querySelector('[data-m=\"{m}\"]').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelector('[data-band=\"0\"]').click()"); await pg.wait_for_timeout(500)
async def spin(pg, force=''):
    await pg.evaluate("""f => { const o = Engine.__spin || (Engine.__spin = Engine.slotSpin); Engine.slotSpin = (...a) => { let r, n = 0; do r = o(...a); while (f === 'major' && !r.hits.some(h => h.j === 'major') && n++ < 3000000); return r; }; }""", force)
    await pg.evaluate("document.querySelector('.sbtn.spin').click()"); await pg.wait_for_timeout(200)
    for _ in range(600):
        if not await pg.evaluate("window.__casino.game.busy"): break
        await pg.evaluate("window.__casino.game.hurry = true"); await pg.wait_for_timeout(200)
async def main():
    subprocess.run(['pkill', '-f', f'PORT={PORT}'], check=False); srv = server(); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            a = await player(b, 'Danny'); c = await player(b, 'Maya')
            await open_machine(a, 'dragon'); await open_machine(c, 'dragon')
            g0 = await c.evaluate("window.__casino.slots.get('dragon').grand")
            for _ in range(5): await spin(a)
            await a.wait_for_timeout(2500); await c.wait_for_timeout(2500)
            g1 = await c.evaluate("window.__casino.slots.get('dragon').grand")
            ok(abs(g1 - g0 - 5 * 0.003) < 1e-6, f"Danny's five spins grow the Grand on Maya's screen ({g0} → {g1})")
            shown = await c.evaluate("document.querySelector('.jpl.j-grand b').textContent")
            ok(shown == await c.evaluate("window.__casino.fmt(window.__casino.slots.get('dragon').grand * window.__casino.game.bet)"), f"Maya's Grand plaque shows it ({shown})")
            # a Major for Danny
            cash0 = await a.evaluate("window.__casino.money().cash"); m0 = await a.evaluate("window.__casino.slots.get('dragon').major")
            await spin(a, 'major'); await a.wait_for_timeout(2500)
            mc = await c.evaluate("window.__casino.slots.get('dragon').major"); toast = await c.evaluate("document.querySelector('#toast').textContent")
            ok(mc < m0 and mc - 250 < 0.05, f"the Major starts again at 250× for everyone ({m0} → {mc})")
            ok('Danny' in toast and 'MAJOR' in toast, f"Maya is told: {toast}")
            feed = await c.evaluate("window.__casino.slots.wins.map(w => w.name + ' ' + w.what + ' ' + w.amount)")
            ok(any('Danny MAJOR' in f for f in feed), f"the big-win feed lists it: {feed[:2]}")
            ok(await a.evaluate("window.__casino.money().cash") > cash0, "Danny was paid")
            # the server restarts: the meters come back from the players
            g2 = await a.evaluate("window.__casino.slots.get('dragon').grand")
            srv.kill(); srv.wait(); srv = server(); time.sleep(1.5)
            await a.wait_for_function("window.__casino.Net.status === 'online'", timeout=30000)
            await spin(a); await a.wait_for_timeout(2500)
            got = await c.evaluate("window.__casino.slots.get('dragon').grand")
            ok(abs(got - g2 - 0.003) < 1e-6, f"after a server restart the Grand carries on from where the players saw it ({g2} → {got})")
            ok(not a.errs and not c.errs, f'no page errors {a.errs[:2]} {c.errs[:2]}')
            await b.close()
    finally: srv.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
