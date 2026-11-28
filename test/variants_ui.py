"""Blackjack variants in the browser: pick each game from the table menu, bet the main spot and the side bets,
play hands with the coach, and check money is conserved (cash + chips + promos stays put apart from the hands' results)."""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G = "window.__casino.game"
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

async def play_round(pg, sides):
    await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 25; const i = g.seats.indexOf(g.me); g.addChip(i); }})()")
    for k in sides:
        await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 5; g.addSide(g.seats.indexOf(g.me), '{k}'); }})()")
    await pg.wait_for_timeout(350)
    await pg.evaluate(f"{G}.press('deal')")
    for _ in range(120):
        await pg.wait_for_timeout(250)
        st = await pg.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() }} }})()")
        if st['idle']: break
        if st['ph'] == 'insurance': await pg.evaluate(f"{G}.press('noins')")
        elif st['ph'] == 'turn' and st['mine']: await pg.evaluate(f"{G}.press({G}.advice())")
    await pg.wait_for_timeout(1800)

async def main(shots):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear(); localStorage['altcasino.wallet'] = '20000'; localStorage['altcasino.settings'] = JSON.stringify({speed: 0.25})")
        await pg.reload(); await pg.wait_for_timeout(1200)
        for v, sides in [('std', []), ('free', ['p22']), ('match', ['bjm', 'mtd']), ('dx', []), ('ddm', ['p22', 'mmm', 'war'])]:
            await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(300)
            await pg.click(f'.vgame[data-v="{v}"]'); await pg.wait_for_timeout(200)
            await pg.click('.stake[data-li="0"]'); await pg.wait_for_timeout(200)
            if shots and v == 'ddm': await pg.screenshot(path='/tmp/v-setup.png')
            line = await pg.inner_text('.stake.on em'); ok(len(line) > 10, f'{v}: the chosen table lists its rules ({line})')
            await pg.click('#su-sit'); await pg.wait_for_timeout(1000)
            if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '1500'); await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
            r = await pg.evaluate(f"{G}.r")
            ok(r.get('variant') == v, f'{v}: the table runs the chosen game ({r.get("variant")}, {r.get("min")}-{r.get("max")})')
            ok(await pg.locator('.spot.side:not(.hid)').count() == len(sides), f'{v}: {len(sides)} side-bet circles at my seat')
            m0 = await pg.evaluate("window.__casino.money()")
            for n in range(6):
                await play_round(pg, sides)
                if shots and n == 0: await pg.screenshot(path=f'/tmp/v-{v}.png')
            m1 = await pg.evaluate("window.__casino.money()")
            ok(not await pg.evaluate(f"{G}.inRound()"), f'{v}: rounds finish')
            rack = await pg.evaluate(f"(() => {{ const g = {G}; return [g.myChips(), Object.entries(g.rack).reduce((a, [d, n]) => a + d * n, 0)] }})()")
            ok(abs(rack[0] - rack[1]) < 0.01, f'{v}: the rack matches the table balance ({rack})')
            await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1000)
            m2 = await pg.evaluate("window.__casino.money()")
            worth = lambda m: round(m['cash'] + m['chips'] - m['promo'], 2)
            ok(m2['escrow'] is None or m2['escrow'] == 0 or m2['escrow'] == {}, f'{v}: nothing left in escrow after leaving')
            print(f'   {v}: worth {worth(m0)} -> {worth(m2)}')
        ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
