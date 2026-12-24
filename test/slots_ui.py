"""Slot machines in the browser (1.16): every machine on a phone (upright and sideways) and a desktop, every feature
forced once, money checked to the cent against what the engine paid, the layout checked for anything off screen or
covered, auto play, running out of cash, a reload, and leaving.   python3 test/slots_ui.py [machine ...]"""
import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8817 + (len(sys.argv) > 1 and sum(map(ord, sys.argv[1])) % 50); URL = f'http://localhost:{PORT}/index.html'
# dist/index.html over http, not file://: headless Chrome sometimes loses a file:// page's saved data on reload (it
# has no real origin), which looked like the game forgetting the save
MACHINES = [a for a in sys.argv[1:] if a in ('dragon', 'fire', 'goal', 'peak', 'blow', 'plains', 'oil')] or ['dragon', 'fire', 'goal', 'peak', 'blow', 'plains', 'oil']
fails = 0
def ok(c, msg):
    global fails
    print(('PASS ' if c else 'FAIL ') + msg)
    if not c: fails += 1
FORCE = """f => { const o = Engine.__spin || (Engine.__spin = Engine.slotSpin); window.__paid = window.__paid || [];
  Engine.slotSpin = (...a) => { let r, n = 0; do r = o(...a); while (f && !(f === 'hs' ? r.hs && !r.burst : f === 'fg' ? r.fg : f === 'burst' ? (r.burst && r.hs) : f === 'gold' ? (r.hs && r.hs.cells.some(c => c && c.burst)) : f === 'big' ? r.mult >= 15 : f === 'line' ? r.lineMult > 0 && !r.hs && !r.fg && !r.trail && !r.match && !r.smash && !r.wheel && !r.herd && !r.thunder && !r.check && !r.field && !(r.build && r.build.length) : f === 'herd' ? r.herd && !r.herd.strike && !r.thunder : f === 'strike' ? r.herd && r.herd.strike && !r.thunder : f === 'thunder' ? r.thunder && !r.herd && r.thunder.spins.length < 12 && !r.thunder.spins.some(s => s.herd) : f === 'storm' ? r.thunder && !r.herd && r.thunder.spins.length < 14 && r.thunder.spins.some(s => s.herd) && r.thunder.spins.some(s => s.strike) : f === 'check' ? r.check && !r.field : f === 'field' ? r.field && !r.check && !r.field.wells.some(w => w.j) : f === 'goldwell' ? r.field && r.field.wells.some(w => w.j) && r.field.wells.some(w => w.x > 1) : f === 'free6' ? r.build.length && r.build[0].kind === 'free' && !r.wheel : ['twister', 'hammer', 'mansion'].includes(f) ? r.build.length === 1 && r.build[0].kind === f && !r.build[0].gold : f === 'gold6' ? r.build.length && r.build[0].gold : f === 'wheeljp' ? r.wheel && r.wheel.amt : f === 'smash' ? r.smash && r.smash.length > 1 && !r.match : f === 'orb' ? r.match && r.match.how === 'orb' && !r.match.ot : f === 'kick' ? r.match && r.match.how === 'kick' && !r.match.win : f === 'ot' ? r.match && r.match.trophy : f === 'bp' ? r.orbs.filter(Boolean).length > 1 && !r.trail : f === 'plow' ? r.plow && r.plow.length > 1 && !r.trail : f === 'trip' ? r.trail && !r.trail.peak : f === 'summit' ? r.trail && r.trail.peak : f === 'golden' ? r.trail && r.trail.gold : f === 'rush' ? r.match && r.match.rush : true) && n++ < 400000); window.__paid.push([a[1], r.win]); return r; }; }"""
async def until_idle(pg, ms=120000):
    t = 0
    while t < ms:
        busy = await pg.evaluate("!!(window.__casino.game && window.__casino.game.busy)")
        if not busy: return True
        await pg.evaluate("window.__casino.game && (window.__casino.game.hurry = true)")  # what STOP does: hurries the show
        await pg.wait_for_timeout(250); t += 250
    return False
async def visible(pg, sel):  # inside the window and not covered at its centre
    return await pg.evaluate("""s => { const e = document.querySelector(s); if (!e) return 'missing'; const r = e.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return 'off screen ' + JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round));
      const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (e === h || e.contains(h)) ? 'ok' : 'covered by ' + (h ? h.className : '?'); }""", sel)
async def run(p, name, W, H, touch):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch and W < H)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.add_init_script("if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('altcasino.wallet', '5000'); localStorage.setItem('altcasino.settings', JSON.stringify({ sound: false, slotSpeed: 'fast' })); }")
    await pg.goto(URL); await pg.wait_for_timeout(900)
    for m in MACHINES:
        label = f'{name} {m}'
        if await pg.locator('#modal:not(.hidden)').count(): await pg.keyboard.press('Escape')
        tile = pg.locator(f'[data-play="slot:{m}"]'); await tile.scroll_into_view_if_needed()
        await (tile.tap() if touch else tile.click()); await pg.wait_for_timeout(350)
        room = pg.locator('[data-band="0"]'); await (room.tap() if touch else room.click()); await pg.wait_for_timeout(200); go = pg.locator('#sr-go'); await (go.tap() if touch else go.click()); await pg.wait_for_timeout(700)  # 1.18: pick the Normal room
        ok(await pg.evaluate(f"!!(window.__casino.game && window.__casino.game.m === '{m}')"), f'{label}: the machine opens from the lobby')
        for sel in ('.screen', '.sbtn.spin', '.jpl.j-grand', '.betbox [data-k="up"]', '#slcash') + (('.pots',) if m == 'fire' else ('.bld.b-l', '.bld.b-h', '.bld.b-c') if m == 'peak' else ('.tsm',) if m == 'goal' else ('.bbs',) if m in ('blow', 'plains', 'oil') and H >= 500 else ()):
            v = await visible(pg, sel); ok(v == 'ok', f'{label}: {sel} on screen and uncovered ({v})')
        sz = await pg.evaluate("(() => { const c = document.querySelector('.cell'), s = document.querySelector('.sbtn.spin').getBoundingClientRect(); const r = c.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(s.width)]; })()")
        ok(sz[0] >= 60 and sz[2] >= (64 if H < 500 else 80), f'{label}: symbols {sz[0]}×{sz[1]} px, spin button {sz[2]} px')
        deck = await pg.evaluate("(() => { const s = document.querySelector('.screen').getBoundingClientRect(), m = document.querySelector('.smsg').getBoundingClientRect(), d = [...document.querySelectorAll('.sdeck > *')].map(e => e.getBoundingClientRect()); return d.every(r => r.bottom <= s.top || r.top >= m.bottom || r.right <= s.left || r.left >= s.right); })()")
        ok(deck, f'{label}: the controls stay clear of the reels and the win line')
        # bet up and down
        vis0 = await pg.evaluate("(window.__casino.game.vis || []).slice()"); b0 = await pg.evaluate("window.__casino.game.bet"); up = pg.locator('.betbox [data-k="up"]'); await (up.tap() if touch else up.click())
        b1 = await pg.evaluate("window.__casino.game.bet"); ok(b1 > b0, f'{label}: + raises the bet ({b0} → {b1})')
        if m not in ('dragon', 'blow', 'plains', 'oil'): # meters towards a bonus are for show: part-full at random when you sit down, and a new bet leaves them alone
            vis = await pg.evaluate("window.__casino.game.vis.slice()"); ok(vis == vis0 and all(.1 < v < .85 for v in vis), f'{label}: the meters start part-full and stay put when the bet changes ({[round(v, 2) for v in vis]})')
        dn = pg.locator('.betbox [data-k="down"]'); await (dn.tap() if touch else dn.click())
        # the speed switch: Normal → Fast → Slow → Normal, remembered
        sp0 = await pg.evaluate("window.__casino.game.speed"); spd = pg.locator('[data-k="speed"]'); seen = []
        for _ in range(3): await (spd.tap() if touch else spd.click()); seen.append(await pg.evaluate("window.__casino.game.speed"))
        ok(sorted(seen) == ['fast', 'normal', 'slow'] and seen[-1] == sp0, f'{label}: the speed switch cycles through Slow, Normal and Fast ({sp0} → {seen})')
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('altcasino.settings')).slotSpeed") == sp0, f'{label}: the speed is remembered')
        feats = ['line', 'bp', 'plow', 'trip', 'summit', 'golden'] if m == 'peak' else ['line', 'smash', 'orb', 'kick', 'ot', 'rush'] if m == 'goal' else ['line', 'free6', 'twister', 'hammer', 'mansion', 'wheeljp', 'gold6'] if m == 'blow' else ['line', 'herd', 'strike', 'thunder', 'storm'] if m == 'plains' else ['line', 'check', 'field', 'goldwell'] if m == 'oil' else ['line', 'hs', 'fg'] + (['burst', 'gold'] if m == 'fire' else [])
        for f in feats:
            cash0 = await pg.evaluate("window.__casino.money().cash"); spins0 = await pg.evaluate("(window.__casino.stats().slots || {spins: 0}).spins")
            await pg.evaluate("window.__paid = []"); bonus0 = await pg.evaluate("window.__casino.econ().bonusIn || 0"); await pg.evaluate(FORCE, f)  # rewards paid meanwhile (a challenge this spin finishes) are counted apart
            sp = pg.locator('.sbtn.spin'); await (sp.tap() if touch else sp.click()); await pg.wait_for_timeout(200)
            done = await until_idle(pg)
            paid = await pg.evaluate("window.__paid"); cash1 = await pg.evaluate("window.__casino.money().cash"); shown = await pg.evaluate("document.querySelector('#slcash').textContent")
            exp = round(cash0 - sum(p[0] for p in paid) + sum(p[1] for p in paid) + (await pg.evaluate('window.__casino.econ().bonusIn || 0')) - bonus0, 2)
            ok(done and len(paid) == 1 and abs(cash1 - exp) < 0.005, f'{label} {f}: cash {cash0} → {cash1} (bet {paid[0][0] if paid else "?"}, won {paid[0][1] if paid else "?"})')
            ok(await pg.evaluate("window.__casino.game.shownCash") == cash1, f'{label} {f}: the cash meter shows the result ({shown})')
            ok(await pg.evaluate("window.__casino.stats().slots.spins") == spins0 + 1, f'{label} {f}: counted in your stats')
            if f == 'line': ok(await pg.evaluate("document.querySelector('.reels').classList.contains('show') && document.querySelectorAll('.cell.hit').length > 0 && /Win/.test(document.querySelector('.smsg').textContent)"), f'{label}: a win stays lit on the reels after the spin ends')
            ok(await pg.evaluate("document.querySelector('.hsg').classList.contains('hidden') && !document.querySelector('.slotroom').classList.contains('infg') && !document.querySelector('.fburst') && !document.querySelector('.trip') && !document.querySelector('.smatch:not(.out)') && !document.querySelector('.bbwolf.on') && !document.querySelector('.bbwh:not(.out)') && !document.querySelector('.bbf') && !document.querySelector('.oifd:not(.out)') && !document.querySelector('.oick:not(.out)') && !document.querySelector('.slotroom').classList.contains('instorm') && window.__casino.game.cells().length === 5 * (window.__casino.game.M.rows || 3)"), f'{label} {f}: back to the reels afterwards')
        await pg.evaluate(FORCE, '')
        # auto play: a few spins, then off
        cash0 = await pg.evaluate("window.__casino.money().cash"); await pg.evaluate("window.__paid = []")
        au = pg.locator('[data-k="auto"]'); await (au.tap() if touch else au.click()); await pg.wait_for_timeout(5000)
        await (au.tap() if touch else au.click()); await until_idle(pg)
        paid = await pg.evaluate("window.__paid"); cash1 = await pg.evaluate("window.__casino.money().cash")
        ok(len(paid) >= 2 and abs(cash1 - round(cash0 - sum(p[0] for p in paid) + sum(p[1] for p in paid), 2)) < 0.005, f'{label}: auto play ran {len(paid)} spins and stopped, money exact')
        bk = pg.locator('[data-k="lobby"]'); await (bk.tap() if touch else bk.click()); await pg.wait_for_timeout(500)
        ok(await pg.evaluate("!window.__casino.game && !document.querySelector('#lobby').classList.contains('hidden')"), f'{label}: back to the lobby')
    # a reload keeps the cash; then run out of cash at a machine
    cash = await pg.evaluate("window.__casino.money().cash"); await pg.reload(); await pg.wait_for_timeout(900)
    after = await pg.evaluate("window.__casino.money().cash"); ok(abs(after - cash) < 0.005, f'{name}: cash survives a reload ({cash} → {after})')
    sv = await pg.evaluate("window.__casino.money().save"); await pg.evaluate(f"localStorage.setItem('altcasino.s.{sv}.wallet', '0.3'); Storage.prototype.setItem = () => {{}}"); await pg.reload(); await pg.wait_for_timeout(900)
    await pg.evaluate("document.querySelector('[data-play=\"slot:dragon\"]').click()"); await pg.wait_for_timeout(300); await pg.evaluate("document.querySelector('[data-band=\"0\"]').click(), document.querySelector('#sr-go').click()"); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelector('.sbtn.spin').click()"); await pg.wait_for_timeout(300)
    if await pg.evaluate("window.__casino.game.bet") > 0.3: await pg.evaluate("document.querySelector('.sbtn.spin').click()"); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!window.__casino.game.busy && window.__casino.money().cash === 0.3 && /cash/i.test(document.querySelector('#toast').textContent)"), f'{name}: with 30¢ the machine won\'t spin and says why: ' + await pg.evaluate("document.querySelector('#toast').textContent"))
    ok(not errs, f'{name}: no page errors {errs[:3]}')
    await b.close()
async def main():
    import subprocess, time
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--directory', str(ROOT / 'dist')], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(.8)
    try:
      async with async_playwright() as p:
        await run(p, 'phone upright', 390, 844, True)
        await run(p, 'phone sideways', 844, 390, True)
        await run(p, 'desktop', 1440, 900, False)
    finally: srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
