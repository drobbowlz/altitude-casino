"""Baccarat, Three Card Poker and Craps in the browser: pick each game and variant from the table menu, play real rounds
with side bets through the UI, and check the money: the rack always equals the table balance, nothing is left in escrow
after leaving, and cash + chips moves by exactly the hands' results (plus any promotions).   python3 test/newgames_ui.py [--shots]"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G = "window.__casino.game"
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

async def wait_idle(pg, play=None, limit=160):
    for _ in range(limit):
        await pg.wait_for_timeout(200)
        st = await pg.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() && !g.pumping && !g.q.length }} }})()")
        if st['idle']: return True
        if play and st['ph'] == 'turn' and st['mine']: await play()
    return False

async def rack_ok(pg, label):
    r = await pg.evaluate(f"(() => {{ const g = {G}; return [g.myChips() - (g.inRound() ? 0 : g.myPending()), Object.entries(g.rack).reduce((a, [d, n]) => a + d * n, 0)] }})()")
    ok(abs(r[0] - r[1]) < 0.01, f'{label}: the rack matches the table balance ({r[0]:.2f} vs {r[1]:.2f})')

async def sit(pg, game, v, li, shots):
    await pg.click(f'[data-play="{game + (":" + v if v in ("ez", "crapless") else "")}"]'); await pg.wait_for_timeout(300)  # every variant is its own game on the floor
    await pg.click(f'.stake[data-li="{li}"]'); await pg.wait_for_timeout(150)
    if shots: await pg.screenshot(path=f'/tmp/ng-setup-{game}.png')
    line = await pg.inner_text('.stake.on em'); ok(len(line) > 10, f'{game}/{v}: the table lists its rules ({line})')
    await pg.click('#su-sit'); await pg.wait_for_timeout(900)
    if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '3000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1300)
    r = await pg.evaluate(f"{G}.r"); ok(r.get('variant') == v, f'{game}/{v}: the table runs the chosen game ({r.get("min")}-{r.get("max")})')

async def leave(pg, game, v, m0, net0):
    await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1200)
    m = await pg.evaluate("window.__casino.money()"); net = (await pg.evaluate("window.__casino.stats()"))[game]['net']
    ok(m['escrow'] is None, f'{game}/{v}: nothing left in escrow after leaving')
    w0, w1 = m0['cash'] + m0['chips'] - m0['promo'], m['cash'] + m['chips'] - m['promo']
    ok(abs((w1 - w0) - (net - net0)) < 0.01, f'{game}/{v}: money moved exactly by the results ({w1 - w0:+.2f} vs stats {net - net0:+.2f})')

async def baccarat(pg, v, shots):
    m0 = await pg.evaluate("window.__casino.money()"); n0 = (await pg.evaluate("window.__casino.stats()"))['bac']['net']  # before sitting: the buy-in is still cash
    await sit(pg, 'bac', v, 0, False)
    sides = ['pp', 'bp', 'dp', 'db'] if v == 'pb' else ['d7', 'p8']
    for n in range(10):
        main = 'banker' if n % 3 else 'player'
        await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 25; g.place('{main}'); g.place('{main}'); g.sel = 5; for (const k of {sides!r}) g.place(k); if ({n} % 4 === 0) g.place('tie'); }})()")
        await pg.wait_for_timeout(300); await pg.evaluate(f"{G}.press('deal')")
        ok(await wait_idle(pg), f'bac/{v}: hand {n + 1} finishes') if n in (0, 9) else await wait_idle(pg)
        if shots and n == 1: await pg.wait_for_timeout(100); await pg.screenshot(path=f'/tmp/ng-bac-{v}.png')
    await pg.wait_for_timeout(600); await rack_ok(pg, f'bac/{v}')
    hist = await pg.evaluate(f"{G}.history.length"); ok(hist >= 10, f'bac/{v}: the scoreboards recorded {hist} hands')
    await leave(pg, 'bac', v, m0, n0)

async def threecard(pg, v, shots):
    m0 = await pg.evaluate("window.__casino.money()"); n0 = (await pg.evaluate("window.__casino.stats()"))['tcp']['net']  # before sitting: the buy-in is still cash
    await sit(pg, 'tcp', v, 0, False)
    played = folded = 0
    async def decide():
        nonlocal played, folded
        a = await pg.evaluate(f"{G}.advice().act"); played += a == 'play'; folded += a == 'fold'; await pg.evaluate(f"{G}.press('{a}')")
    for n in range(10):
        await pg.evaluate(f"(() => {{ const g = {G}, i = g.seats.indexOf(g.me); g.sel = 25; g.clickBet(i, 'ante'); g.sel = 5; g.clickBet(i, 'pp'); {'g.clickBet(i, \"six\");' if v == 'six' else ''} }})()")
        await pg.wait_for_timeout(300); await pg.evaluate(f"{G}.press('deal')")
        done = await wait_idle(pg, decide)
        if n == 0: ok(done, f'tcp/{v}: a hand plays through Play/Fold to the showdown')
        if shots and n == 2: await pg.screenshot(path=f'/tmp/ng-tcp-{v}.png')
    ok(played + folded == 10, f'tcp/{v}: the coach decided all 10 hands (played {played}, folded {folded})')
    await pg.wait_for_timeout(600); await rack_ok(pg, f'tcp/{v}')
    await leave(pg, 'tcp', v, m0, n0)

async def craps(pg, v, shots):
    m0 = await pg.evaluate("window.__casino.money()"); n0 = (await pg.evaluate("window.__casino.stats()"))['craps']['net']  # before sitting: the buy-in is still cash
    await sit(pg, 'craps', v, 0, False)
    errs0 = await pg.evaluate("window.__toasts = []; 0")
    std = v == 'std'
    for n in range(24):
        await pg.evaluate(f"""(() => {{ const g = {G}, L = g.myLay(), P = g.cs.point; g.sel = 25;
          if (P == null) {{ if (!L.pass) g.place('pass'); if ({str(std).lower()} && g.cs.fireOpen && !L.fire) {{ g.sel = 5; g.place('fire'); }} if (g.cs.bonusFresh && !L.small) {{ g.sel = 5; g.place('small'); }} }}
          else {{ g.maxOdds(); if (!L.p6) g.place('p6', 12); if (!L.p8) g.place('p8', 12); g.sel = 25; if ({n} % 3 === 0) g.place('come'); if ({n} % 5 === 0) {{ g.sel = 5; g.place('h8'); }} }}
          g.sel = 25; if ({n} % 4 === 1) g.place('field'); }})()""")
        await pg.wait_for_timeout(250); await pg.evaluate(f"{G}.press('roll')")
        await wait_idle(pg)
        if shots and n == 6: await pg.screenshot(path=f'/tmp/ng-craps-{v}.png')
        if n % 8 == 7: await pg.wait_for_timeout(500); await rack_ok(pg, f'craps/{v} after roll {n + 1}')
    # stop betting and roll until no contract bets are left, so leaving forfeits nothing
    for n in range(80):
        lay = await pg.evaluate(f"Object.keys({G}.myLay()).filter(k => /^(pass|come|dcome|fire|small|tall|all|c\\d+|cx\\d+)$/.test(k))")
        if not lay: break
        await pg.evaluate(f"{G}.press('roll')"); await wait_idle(pg)
    ok(not lay, f'craps/{v}: every contract bet was settled before leaving ({lay})')
    await pg.wait_for_timeout(600); await rack_ok(pg, f'craps/{v}')
    rolls = await pg.evaluate(f"{G}.history.length"); ok(rolls >= 24, f'craps/{v}: {rolls} rolls recorded')
    await leave(pg, 'craps', v, m0, n0)

async def main(shots):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear(); localStorage['altcasino.wallet'] = '40000'; localStorage['altcasino.settings'] = JSON.stringify({speed: 0.25})")
        await pg.reload(); await pg.wait_for_timeout(1200)
        n = await pg.locator('.tile [data-play]').count(); ok(n == 20, f'the floor shows {n} games')
        if shots: await pg.screenshot(path='/tmp/ng-lobby.png', full_page=True)
        closed = await pg.evaluate('Engine.PROG.closed')
        if 'bac' not in closed:
            for v in ('pb', 'ez'): await baccarat(pg, v, shots)
        for v in ('six',): await threecard(pg, v, shots)
        if 'craps' not in closed:
            for v in ('std', 'crapless'): await craps(pg, v, shots)
        ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
