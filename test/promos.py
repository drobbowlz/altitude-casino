"""Promotions and the jackpot: each lucky hand pays the right cash, the jackpot share rule, once-a-day hot number."""
import asyncio, pathlib
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)
C = lambda r, s: '23456789TJQKA'.index(r) + 13 * s  # card number: rank + 13 × suit
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 860}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("if(!localStorage.getItem('altcasino.saves')) localStorage.setItem('altcasino.wallet','1000')")
        await pg.goto(URL); await pg.wait_for_timeout(700)
        M = "window.__casino.money()"; P = "window.__casino.Promos"
        async def cash(): return (await pg.evaluate(M))['cash']
        async def jp(): return (await pg.evaluate(M))['jackpot']
        c0 = await cash()
        await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('A',0)}, {C('K',0)}], bet: 10 }}])"); await pg.wait_for_timeout(100)
        ok(await cash() == c0 + 1, 'suited blackjack on $10 pays $1 cash')
        await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('A',0)}, {C('K',1)}], bet: 10 }}])")
        ok(await cash() == c0 + 1, 'unsuited blackjack pays no promo')
        await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('7',0)}, {C('7',1)}, {C('7',2)}], bet: 10 }}])")
        ok(await cash() == c0 + 51, '7-7-7 on $10 pays $50')
        await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('7',0)}, {C('7',1)}, {C('7',2)}], bet: 10, split: true }}])")
        ok(await cash() == c0 + 51, '7-7-7 after a split does not count')
        await pg.evaluate(f"{P}.feed(10000)"); j = await jp(); ok(j == 1015, f'jackpot grows 0.15% of bets ($10,000 bet -> {j})')
        c1 = await cash(); await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('7',3)}, {C('7',3)}, {C('7',3)}], bet: 5 }}])")
        ok(abs(await cash() - c1 - 203) < 0.01 and abs(await jp() - 1000) < 0.01, f'suited 7-7-7 on $5 wins a 20% share ($203), jackpot stays at least $1,000 ({await jp()})')
        await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/promo_banner.png')
        c2 = await cash(); await pg.evaluate(f"{P}.uth(null, 9, 25)")
        ok(abs(await cash() - c2 - 1000) < 0.01 and await jp() == 1000, 'royal flush with a $25 Ante wins the full jackpot and it resets')
        c3 = await cash(); await pg.evaluate(f"{P}.uth(null, 7, 10)"); await pg.evaluate(f"{P}.uth(null, 8, 10)"); await pg.evaluate(f"{P}.uth(null, 6, 10)")
        ok(await cash() == c3 + 30 + 150, 'four of a kind 3× and straight flush 15× the Ante; a full house pays no promo')
        hot = await pg.evaluate(f"{P}.hotNumber()"); ok(0 <= hot <= 37, f'hot number of the day is {hot}')
        view = "({ history: [], updBank(){} })"
        c4 = await cash()
        await pg.evaluate(f"(() => {{ const v = {view}; v.history = [5, {hot}]; {P}.rou(v, {{ pocket: {hot} }}, {{ 'n:{hot}': 10 }}); v.history.push({hot}); {P}.rou(v, {{ pocket: {hot} }}, {{ 'n:{hot}': 10 }}); }})()")
        ok(await cash() == c4 + 100 + 50, 'hot number pays 10× once a day; a repeat hit pays back-to-back 5×, not the hot number again')
        c5 = await cash()
        await pg.evaluate(f"(() => {{ const v = {view}; v.history = [37, 0]; {P}.rou(v, {{ pocket: 0 }}, {{ 'n:0': 25 }}); }})()")
        ok(abs(await cash() - c5 - 1000) < 0.01, '00 then 0 with 0 straight up for $25: the full jackpot')
        await pg.wait_for_timeout(1500)  # let the browser finish writing storage before reloading
        await pg.goto(URL); await pg.wait_for_timeout(600)
        ok(await pg.evaluate("document.querySelector('.promos-l .jpv').textContent") == '$1,000', 'lobby shows the jackpot meter')
        await pg.click('#lpromos'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/promo_list.png')
        n = await pg.evaluate("document.querySelectorAll('.pri').length"); ok(n == 9, f'promotions list shows all {n} promos')
        print('page errors:', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
