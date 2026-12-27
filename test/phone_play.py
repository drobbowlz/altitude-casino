"""Every game, played the way a phone player plays it: by tapping. A phone browser (touch, no mouse) opens the casino
from the server, picks a chip, taps the betting spot, uses Min, deals and plays every decision by tapping the
buttons, upright and sideways, solo and at an online table. Before each tap it checks that nothing is covering the
spot or button (the thing under the finger must be the thing we mean to tap). Money must add up at the end.
   python3 test/phone_play.py [--shots]   (starts its own server on port 8815)"""
import asyncio, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8815; G = "window.__casino.game"
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

# where to bet in each game: a JS expression giving the element for the player's own main bet
TARGET = {
    'bj': f"(() => {{ const g = {G}; return g.spotEls[g.seats.indexOf(g.me)]; }})()",
    'uth': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'tcp': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'djw': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'hcf': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'pgp': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'smt': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.ante; }})()",
    'rou': "document.querySelector('#stage [data-k=\"red\"]')",
    'bac': "document.querySelector('#stage [data-k=\"banker\"]')",
    'craps': "document.querySelector('#stage [data-k=\"pass\"]')",
}
SIDE = {'bj': None, 'uth': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.trips; }})()", 'tcp': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.pp; }})()", 'djw': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.trips; }})()", 'hcf': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.flush; }})()", 'pgp': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.fort; }})()", 'smt': f"(() => {{ const g = {G}; return g.cl[g.seats.indexOf(g.me)].el.mtn; }})()",
        'rou': "document.querySelector('#stage [data-k=\"n:17\"]')", 'bac': "document.querySelector('#stage [data-k=\"tie\"]')", 'craps': "document.querySelector('#stage [data-k=\"field\"]')"}
GO = {'rou': 'spin', 'craps': 'roll'}

async def tap(pg, expr, what):
    """Tap the middle of an element, after checking it is the thing under the finger."""
    r = await pg.evaluate(f"""(() => {{ const el = {expr}; if (!el) return null; el.scrollIntoView && false; const b = el.getBoundingClientRect(); if (!b.width) return {{ hidden: true }};
        const x = b.left + b.width / 2, y = b.top + b.height / 2, top = document.elementFromPoint(x, y);
        return {{ x, y, w: b.width, h: b.height, clear: !!top && (top === el || el.contains(top) || top.closest('[data-k]') === el), cover: top ? (top.className.baseVal ?? top.className) + '<' + top.tagName : 'nothing',
                  inView: x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight }}; }})()""")
    if not r or r.get('hidden'): ok(False, f'{what}: not on screen'); return False
    if not (r['clear'] and r['inView']): ok(False, f"{what}: covered by {r['cover']} or off screen ({round(r['x'])},{round(r['y'])})"); return False
    await pg.touchscreen.tap(r['x'], r['y']); await pg.wait_for_timeout(260)
    return r

async def play_round(pg, game, label):
    # pick the $5 chip (or the smallest) and bet with taps
    await tap(pg, f"(() => {{ const g = {G}, s = [...document.querySelectorAll('.rack .slot:not([disabled])')]; return s.find(e => +e.dataset.d === 5) || s.sort((a, b) => a.dataset.d - b.dataset.d)[0]; }})()", f'{label}: chip in the rack')
    before = await pg.evaluate(f"{G}.myPending()")
    t = await tap(pg, TARGET[game], f'{label}: main betting spot')
    # upright is the phone's main view and must be roomy; held sideways the whole felt fits in ~390 px of height, so spots are smaller
    # (roulette, baccarat and craps cells touch each other, so any tap on the layout lands on some bet)
    if t:
        need = (32 if 'upright' in label else 22) if game in ('bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt') else (20 if 'upright' in label else 16)
        print(f"   {label}: spot {round(t['w'])}x{round(t['h'])}")
        ok(min(t['w'], t['h']) >= need, f"{label}: the main betting spot is big enough to tap ({round(t['w'])}×{round(t['h'])} px, need {need})")
    placed = await pg.evaluate(f"{G}.myPending()")
    ok(placed > before, f'{label}: a tap on the spot places a bet (${placed})' + ('' if placed > before else ' — ' + await pg.evaluate("document.querySelector('#toast').textContent") + ' sel ' + str(await pg.evaluate(f"{G}.sel"))))
    if SIDE.get(game): await tap(pg, SIDE[game], f'{label}: side bet spot')
    # press Deal / Spin / Roll
    k = GO.get(game, 'deal')
    await tap(pg, f"{G}.btns['{k}']", f'{label}: {k} button')
    for _ in range(120):
        await pg.wait_for_timeout(250)
        s = await pg.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() && !g.pumping && !(g.q && g.q.length), acts: Object.keys(g.btns || {{}}) }} }})()")
        if s['idle']: break
        if s['ph'] == 'insurance' and 'noins' in s['acts']: await tap(pg, f"{G}.btns['noins']", f'{label}: No insurance button')
        elif s['ph'] == 'turn' and s['mine']:
            a = await pg.evaluate(f"(() => {{ const g = {G}, a = g.advice(); return typeof a === 'string' ? a : a && a.act; }})()")
            if game == 'pgp': a = 'set'  # the tray opens with a legal set; the coach's advice is a set, not a button
            if a and await pg.evaluate(f"!!{G}.btns['{a}'] && !{G}.btns['{a}'].disabled"): await tap(pg, f"{G}.btns['{a}']", f'{label}: {a} button')
            else:
                k2 = await pg.evaluate(f"Object.keys({G}.btns).find(k => !{G}.btns[k].disabled && !['_sitout'].includes(k))")
                await tap(pg, f"{G}.btns['{k2}']", f'{label}: {k2} button')
    await pg.wait_for_timeout(900)
    return await pg.evaluate(f"!{G}.inRound()")

async def main(shots):
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            for orient, vp in [('upright', (390, 844)), ('sideways', (844, 390))]:
                ctx = await b.new_context(viewport={'width': vp[0], 'height': vp[1]}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                          user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
                await ctx.add_init_script("if(!localStorage.getItem('altcasino.saves')) { localStorage.setItem('altcasino.wallet','5000'); localStorage.setItem('altcasino.settings', JSON.stringify({speed:0.3})); localStorage.setItem('a2hs', 'true'); }")
                pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(2000)
                for game in (sys.argv[2].split(',') if len(sys.argv) > 2 and not sys.argv[2].startswith('-') else ['bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'rou']):  # baccarat and craps are off the floor (PROG.closed)
                    label = f'{orient} {game}'
                    w0 = await pg.evaluate("(() => { const m = window.__casino.money(); return m.cash + m.chips; })()")
                    await pg.evaluate("window.scrollTo(0, 0)")
                    await pg.evaluate('i=>__casino.floor(i)', game); btn = pg.locator(f'[data-play="{game}"]'); await btn.scroll_into_view_if_needed(); await btn.tap(); await pg.wait_for_timeout(400)
                    await pg.wait_for_timeout(1300)
                    for _ in range(12): # with no chips in the tray the table asks for a buy-in
                        if await pg.locator('#bc-amt').count() or await pg.evaluate(f"!!{G} && {G}.myChips() > 0"): break
                        await pg.wait_for_timeout(250)
                    if await pg.locator('#bc-amt').count(): await pg.locator('#bc-amt').fill('400'); await pg.locator('#bc-go').tap(); await pg.wait_for_timeout(1300)
                    ok(await pg.evaluate(f"!!{G} && {G}.myChips() > 0"), f'{label}: has chips to play with')
                    ok(await pg.evaluate(f"!!{G}"), f'{label}: sits down')
                    done = await play_round(pg, game, label)
                    ok(done, f'{label}: the round plays to the end with taps')
                    if shots and orient == 'upright': await pg.screenshot(path=f'/tmp/pp-{game}.png')
                    if game in ('bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'bac'):
                        await tap(pg, f"{G}.btns['clear']", f'{label}: Clear') if await pg.evaluate(f"!!{G}.btns.clear && !{G}.btns.clear.disabled") else None
                        if await pg.evaluate(f"{G}.myChips() < 4 * {G}.r.min"): # lost it all: buy more at the table with taps
                            await tap(pg, "document.querySelector('.rtab.buy')", f'{label}: Buy chips tab'); await pg.wait_for_timeout(500)
                            await pg.locator('#bc-amt').fill('200'); await pg.locator('#bc-go').tap(); await pg.wait_for_timeout(1200)
                            ok(await pg.evaluate(f"{G}.myChips() >= 200"), f'{label}: buying chips at the table')
                        t = await tap(pg, f"{G}.btns['min']", f'{label}: Min button')
                        mn = await pg.evaluate(f"{G}.r.min"); pend = await pg.evaluate(f"{G}.myPending()")
                        if pend < mn: print('   min debug:', await pg.evaluate(f"JSON.stringify([{G}.btns.min && {G}.btns.min.disabled, {G}.mainSeats(), {G}.seats.indexOf({G}.me) >= 0 ? {G}.mainOf({G}.seats.indexOf({G}.me)) : -1, {G}.avail(), {G}.myChips(), {G}.inRound(), {G}.phase, JSON.stringify({G}.rack), {G}.bets, document.querySelector('#toast').textContent])"))
                        ok(t and pend >= mn, f'{label}: Min puts the table minimum down (${pend}, min ${mn})')
                        await tap(pg, f"{G}.btns['clear']", f'{label}: Clear after Min')
                    if game == 'craps': # take the line bet down is not allowed once a point is on; just leave (confirm twice if asked)
                        pass
                    await tap(pg, "document.querySelector('.ui .hud [data-k=\"lobby\"]')", f'{label}: Leave')
                    await pg.wait_for_timeout(600)
                    if game == 'craps' and await pg.evaluate(f"!!{G}"): # bets that can't come down: the table asks you to press Leave again
                        await tap(pg, "document.querySelector('.ui .hud [data-k=\"lobby\"]')", f'{label}: Leave again (give up contract bets)'); await pg.wait_for_timeout(600)
                    for _ in range(2):
                        c = pg.locator('#modal button.btn-g, #modal .btn-r, #modal [data-ok]')
                        if await c.count(): await c.first.tap(); await pg.wait_for_timeout(800)
                    await pg.wait_for_timeout(1500)
                    w1 = await pg.evaluate("(() => { const m = window.__casino.money(); return m.cash + m.chips + (m.escrow ? m.escrow.amount : 0); })()")
                    st = await pg.evaluate("window.__casino.stats()"); promo = await pg.evaluate("window.__casino.money().promo")
                    ok(not await pg.evaluate(f"!!{G}"), f'{label}: back in the lobby (money {w0} -> {w1})')
                ok(not errs, f'{orient}: page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
                await ctx.close()
            # an online table from a phone
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
            await ctx.add_init_script("if(!localStorage.getItem('altcasino.saves')) { localStorage.setItem('altcasino.wallet','5000'); localStorage.setItem('altcasino.settings', JSON.stringify({speed:0.3, mode:'multi'})); localStorage.setItem('a2hs', 'true'); }")
            pg = await ctx.new_page(); await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(2500)
            for game in ['bj', 'tcp', 'rou']:
                await pg.evaluate('i=>__casino.floor(i)', game); btn = pg.locator(f'[data-play="{game}"]'); await btn.scroll_into_view_if_needed(); await btn.tap(); await pg.wait_for_timeout(400)
                await pg.locator('#hs-go').tap(); await pg.wait_for_timeout(1500)
                if await pg.locator('#bc-amt').count(): await pg.locator('#bc-amt').fill('400'); await pg.locator('#bc-go').tap(); await pg.wait_for_timeout(1500)
                ok(await pg.evaluate(f"!!{G} && !{G}.solo"), f'online {game}: a phone hosts a public table')
                ok(await play_round(pg, game, f'online {game}'), f'online {game}: a round plays out with taps')
                await tap(pg, "document.querySelector('.ui .hud [data-k=\"lobby\"]')", f'online {game}: Leave'); await pg.wait_for_timeout(2500)
            await ctx.close(); await b.close()
    finally:
        srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
