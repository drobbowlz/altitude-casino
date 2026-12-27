"""Economy walk-through: cashier, sitting down with chips + cash, dealer change, buying at the table, leaving colored up, cashing out.
Checks that cash + chips + chips at the table only ever change by the results of hands played."""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
G = "window.__casino.game"
WORTH = "(()=>{const m=window.__casino.money(), g=window.__casino.game; return {cash:Math.round((m.cash-m.promo)*100)/100, promo:m.promo, chips:m.chips, table: g? g.myChips():0, rack: g? Math.round(Object.entries(g.rack).reduce((a,[d,n])=>a+d*n,0)*100)/100:0}})()"
fails = 0
def ok(c, msg):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + msg)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        # a brand-new player makes a save and starts with $25
        await pg.goto(URL); await pg.wait_for_timeout(700)
        ok(await pg.query_selector('#sv-go') is not None, 'first visit asks for a table name and picture')
        await pg.fill('#sv-name', 'Tester'); await pg.click('.avpick[data-av="12"]'); await pg.click('#sv-go'); await pg.wait_for_timeout(900)
        if await pg.query_selector('#wl-go'): await pg.click('#wl-go'); await pg.wait_for_timeout(300)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 1000 and w['chips'] == 0, f"new save starts with $1,000 cash ({w})")
        await pg.click('#cashier'); await pg.click('.tab[data-i="2"]'); await pg.click('#rw-day'); await pg.wait_for_timeout(300); await pg.click('[data-x]')
        w = await pg.evaluate(WORTH); ok(w['cash'] == 1250, f"the allowance at level 1 adds $250 ({w})")
        # sit with no chips: the dealer asks for a buy-in at the table
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1500)
        ok(await pg.query_selector('#bc-amt') is not None, 'sitting down with no chips asks how much to buy in for')
        await pg.screenshot(path=f'{SHOTS}/e_buyin.png'); await pg.fill('#bc-amt', '50'); await pg.dispatch_event('#bc-amt', 'input'); await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 1200 and w['rack'] == 50 and w['table'] == 50, f"bought in for $50 at the table ({w})")
        r = await pg.evaluate(f"{G}.rack"); print('   $50 buy-in at a $5 table:', r)
        await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1500)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 1200 and w['chips'] == 50, f"left carrying $50 in chips ({w})")
        # an older save: $5,000 in the pre-1.4 format moves into a named save
        await pg.evaluate("localStorage.clear(); localStorage.setItem('altcasino.wallet','5000'); localStorage.setItem('altcasino.econ', JSON.stringify({v:2}))"); await pg.reload(); await pg.wait_for_timeout(700)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 5000 and w['chips'] == 0, f"older progress carried into a save ({w})")
        await pg.screenshot(path=f'{SHOTS}/e_lobby0.png')
        # cashier: buy $1,000 of chips in a $15-table mix
        await pg.click('#cashier'); await pg.wait_for_timeout(300); await pg.fill('#cb-amt', '1000'); await pg.dispatch_event('#cb-amt', 'input'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f'{SHOTS}/e_cashier.png'); await pg.click('#cb-go'); await pg.wait_for_timeout(400)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 4000 and w['chips'] == 1000, f"cashier: $1,000 cash became $1,000 in chips ({w})")
        await pg.click('[data-x]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_lobby1.png')
        # sit down at solo blackjack with all chips + $200 cash for the dealer to change
        await pg.click('[data-stage="1"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1600)
        ok(await pg.query_selector('#bc-amt') is None, 'sitting down with chips skips the buy-in')
        await pg.evaluate(f"{G}.buyChips(200)"); await pg.wait_for_timeout(1200)
        w = await pg.evaluate(WORTH); ok(w['cash'] == 3800 and w['chips'] == 0 and w['table'] == 1200 and w['rack'] == 1200, f"sat down with $1,200: chips + $200 changed by the dealer ({w})")
        await pg.screenshot(path=f'{SHOTS}/e_table0.png')
        # force a $1 bet when there may be no $1 chips: the dealer breaks a bigger chip
        await pg.evaluate(f"(()=>{{const g={G}; g.rack[1]=0; g.renderRack(); g.sel=1; g.addChip(2);}})()"); await pg.wait_for_timeout(500)
        r = await pg.evaluate(f"{G}.rack"); ok(r.get('1', 0) >= 4, f"dealer broke a bigger chip for $1 chips (rack now has {r.get('1',0)} × $1)")
        await pg.evaluate(f"{G}.press('clear')"); await pg.wait_for_timeout(400)
        before = await pg.evaluate(WORTH)
        await pg.click('.rtab'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_exchange.png')
        await pg.click('[data-brk="25"]'); await pg.wait_for_timeout(150); await pg.click('#ex-up'); await pg.wait_for_timeout(150); await pg.click('#ex-mix'); await pg.wait_for_timeout(150); await pg.click('[data-x]')
        after = await pg.evaluate(WORTH); ok(after['rack'] == before['rack'] == after['table'], f"changing chips keeps the total (${before['rack']} -> ${after['rack']})")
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
        w = await pg.evaluate(WORTH); c = await pg.evaluate("window.__casino.money().tray")
        ok(abs(w['chips'] - table_chips) < 0.01, f"left the table carrying ${w['chips']} in chips")
        colored = await pg.evaluate(f"JSON.stringify(Object.entries({c}).sort((a,b)=>b[0]-a[0]))")
        print('   chips carried (colored up):', colored)
        await pg.screenshot(path=f'{SHOTS}/e_lobby2.png')
        # cash everything out
        await pg.click('#cashier'); await pg.click('.tab[data-i="1"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_cashout.png')
        await pg.click('#co-go'); await pg.wait_for_timeout(300)
        w2 = await pg.evaluate(WORTH); ok(w2['chips'] == 0 and abs(w2['cash'] - (w['cash'] + w['chips'])) < 0.01, f"cashed out: all chips back to cash ({w2})")
        await pg.click('.tab[data-i="2"]'); await pg.wait_for_timeout(300); await pg.screenshot(path=f'{SHOTS}/e_rewards.png')
        allow = await pg.evaluate("Engine.allowance(__casino.Prog.level())")
        await pg.click('#rw-day'); await pg.wait_for_timeout(300)
        w3 = await pg.evaluate(WORTH); ok(abs(w3['cash'] - w2['cash'] - allow) < 0.01 and await pg.is_disabled('#rw-day'), f'allowance: {allow} for their level, then a wait of an hour (per save)')
        # the Altitude Card: a draw adds the 10% fee to what you owe; paying it back clears it
        await pg.click('[data-x]'); await pg.evaluate("__casino.Prog.set(0)"); await pg.click('#lmenu'); await pg.click('#atm'); await pg.wait_for_timeout(300)  # level 1: the Silver card
        await pg.click('[data-draw]'); await pg.wait_for_timeout(300)
        c = await pg.evaluate("({cash: __casino.money().cash, owed: __casino.econ().debt})"); drawn = round(c['cash'] - w3['cash'], 2)
        ok(drawn >= 1 and abs(c['owed'] - drawn * 1.1) < 0.01, f"a card draw gives cash and adds a 10% fee ({c}, drew {drawn})")
        ok(await pg.evaluate("!!__casino.Card.why()"), 'a second draw has to wait five minutes')
        await pg.click('[data-pay]'); await pg.wait_for_timeout(300)
        c2 = await pg.evaluate("({cash: __casino.money().cash, owed: __casino.econ().debt, streak: __casino.econ().card.streak})")
        ok(c2['owed'] == 0 and abs(c2['cash'] - (c['cash'] - c['owed'])) < 0.01 and c2['streak'] == 1, f"paid back in full, on time ({c2})")
        print('page errors:', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
