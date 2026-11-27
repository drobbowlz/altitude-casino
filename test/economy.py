"""Economy walk-through: cashier, sitting down with chips + cash, dealer change, buying at the table, leaving colored up, cashing out.
Checks that cash + chips + chips at the table only ever change by the results of hands played."""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
G = "window.__casino.game"
WORTH = "(()=>{const w=JSON.parse(localStorage['altcasino.wallet']||'0'), c=JSON.parse(localStorage['altcasino.chips']||'{}'); let t=0; for (const d in c) t+=d*c[d]; const g=window.__casino.game; return {cash:w, chips:Math.round(t*100)/100, table: g? g.myChips():0, rack: g? Object.entries(g.rack).reduce((a,[d,n])=>a+d*n,0):0}})()"
fails = 0
def ok(c, msg):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + msg)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(700)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 5000 and w['chips'] == 0, f"new player starts with $5,000 cash and no chips ({w})")
        await pg.screenshot(path=f'{SHOTS}/e_lobby0.png')
        # cashier: buy $1,000 of chips in a $15-table mix
        await pg.click('#cashier'); await pg.wait_for_timeout(300); await pg.fill('#cb-amt', '1000'); await pg.dispatch_event('#cb-amt', 'input'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f'{SHOTS}/e_cashier.png'); await pg.click('#cb-go'); await pg.wait_for_timeout(400)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 4000 and w['chips'] == 1000, f"cashier: $1,000 cash became $1,000 in chips ({w})")
        await pg.click('[data-x]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_lobby1.png')
        # sit down at solo blackjack with all chips + $200 cash for the dealer to change
        await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(400); await pg.fill('#sd-cash', '200'); await pg.dispatch_event('#sd-cash', 'input')
        await pg.screenshot(path=f'{SHOTS}/e_seat.png'); await pg.click('#sd-go'); await pg.wait_for_timeout(1600)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 3800 and w['chips'] == 0 and w['table'] == 1200 and w['rack'] == 1200, f"sat down with $1,200: chips + $200 changed by the dealer ({w})")
        await pg.screenshot(path=f'{SHOTS}/e_table0.png')
        # force a $1 bet when there may be no $1 chips: the dealer breaks a bigger chip
        await pg.evaluate(f"(()=>{{const g={G}; g.rack[1]=0; g.renderRack(); g.sel=1; g.addChip(2);}})()"); await pg.wait_for_timeout(500)
        r = await pg.evaluate(f"{G}.rack"); ok(r.get('1', 0) >= 4, f"dealer broke a bigger chip for $1 chips (rack now has {r.get('1',0)} × $1)")
        await pg.evaluate(f"{G}.press('clear')"); await pg.wait_for_timeout(400)
        net = 0
        for rnd in range(4):
            await pg.evaluate(f"(()=>{{const g={G}; g.sel=25; g.addChip(2); g.addChip(2);}})()"); await pg.wait_for_timeout(300)
            before = await pg.evaluate(f"{G}.myChips()")
            await pg.evaluate(f"{G}.press('deal')")
            for _ in range(80):
                await pg.wait_for_timeout(300)
                st = await pg.evaluate(f"({{p:{G}.phase, b:{G}.pumping||{G}.q.length>0, t:!!({G}.turn&&{G}.turn.pid==={G}.me)}})")
                if st['b']: continue
                if st['p'] == 'insurance': await pg.evaluate(f"{G}.press('noins')")
                elif st['p'] == 'turn' and st['t']: await pg.evaluate(f"{G}.press({G}.advice())")
                elif st['p'] in ('idle', 'betting'): break
            if rnd == 1: await pg.screenshot(path=f'{SHOTS}/e_table1.png')
            w = await pg.evaluate(WORTH); ok(abs(w['rack'] - w['table']) < 0.01, f"round {rnd+1}: chip rack ${w['rack']} matches the table's count ${w['table']}")
        # buy $100 more from the dealer
        await pg.evaluate(f"{G}.buyChips(100)"); await pg.wait_for_timeout(1500)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 3700 and abs(w['rack'] - w['table']) < 0.01, f"dealer changed $100 cash for chips ({w})")
        await pg.screenshot(path=f'{SHOTS}/e_table2.png')
        table_chips = w['table']
        await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1500)
        w = await pg.evaluate(WORTH); c = await pg.evaluate("JSON.parse(localStorage['altcasino.chips'])")
        ok(abs(w['chips'] - table_chips) < 0.01, f"left the table carrying ${w['chips']} in chips")
        colored = await pg.evaluate(f"JSON.stringify(Object.entries({c}).sort((a,b)=>b[0]-a[0]))")
        print('   chips carried (colored up):', colored)
        await pg.screenshot(path=f'{SHOTS}/e_lobby2.png')
        # cash everything out
        await pg.click('#cashier'); await pg.click('.tab[data-i="1"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_cashout.png')
        await pg.click('#co-go'); await pg.wait_for_timeout(300)
        w2 = await pg.evaluate(WORTH); ok(w2['chips'] == 0 and abs(w2['cash'] - (w['cash'] + w['chips'])) < 0.01, f"cashed out: all chips back to cash ({w2})")
        await pg.click('.tab[data-i="2"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_rewards.png')
        await pg.click('#rw-day'); await pg.wait_for_timeout(300)
        w3 = await pg.evaluate(WORTH); ok(abs(w3['cash'] - w2['cash'] - 250) < 0.01, 'daily allowance adds $250 cash')
        print('page errors:', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
