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
        j0 = await jp(); ok(j0 == 2500000, f'the Altitude Jackpot starts at $2,500,000 ({j0})')
        await pg.evaluate(f"{P}.feed(10000)"); j = await jp(); ok(j == 2500010, f'the shared jackpot grows 0.1% of every bet ($10,000 bet -> {j})')
        c1 = await cash(); await pg.evaluate(f"{P}.bj(null, [{{ vals: [{C('7',3)}, {C('7',3)}, {C('7',3)}], bet: 5 }}])")
        ok(abs(await cash() - c1 - 500) < 0.01 and await jp() == j, f'suited 7-7-7 on $5: Grand Bonus 100× = $500; the jackpot is untouched')
        await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/promo_banner.png')
        c2 = await cash(); await pg.evaluate(f"{P}.uth(null, 9, 25)")
        ok(abs(await cash() - c2 - 2500) < 0.01, 'royal flush with a $25 Ante: Grand Bonus 100× = $2,500')
        c2 = await cash(); await pg.evaluate(f"{P}.uth(null, 9, 1000)")
        ok(abs(await cash() - c2 - 25000) < 0.01, 'Grand Bonuses are capped at $25,000')
        # Jackpot hands: five cards; royal in spades wins the meter, other royals 10%, fixed prizes below
        JH = "window.__casino.jp"; jv = "({ game: 'bj', updBank(){} })"
        c2 = await cash(); await pg.evaluate(f"{JH}.show({jv}, [{C('5',0)}, {C('5',1)}, {C('5',2)}, {C('9',0)}, {C('K',1)}])"); ok(await cash() == c2 + 30, 'Jackpot hand: three of a kind pays $30')
        c2 = await cash(); await pg.evaluate(f"{JH}.show({jv}, [{C('5',0)}, {C('5',1)}, {C('5',2)}, {C('9',0)}, {C('9',1)}])"); ok(await cash() == c2 + 250, 'Jackpot hand: full house pays $250')
        c2 = await cash(); await pg.evaluate(f"{JH}.show({jv}, [{C('5',0)}, {C('5',1)}, {C('8',2)}, {C('9',0)}, {C('K',1)}])"); ok(await cash() == c2, 'Jackpot hand: a pair pays nothing')
        c2 = await cash(); jm = await jp(); await pg.evaluate(f"{JH}.show({jv}, [{C('A',1)}, {C('K',1)}, {C('Q',1)}, {C('J',1)}, {C('T',1)}])")
        ok(abs(await cash() - c2 - round(jm * 0.1, 2)) < 0.01 and abs(await jp() - max(2500000, round(jm * 0.9, 2))) < 0.02, 'Jackpot hand: a royal in hearts wins the Major, 10% of the meter (the meter never drops below the seed)')
        await pg.evaluate(f"{P}.feed(500000000)"); jm = await jp()
        c2 = await cash(); await pg.evaluate(f"{JH}.show({jv}, [{C('A',0)}, {C('K',0)}, {C('Q',0)}, {C('J',0)}, {C('T',0)}])")
        ok(abs(await cash() - c2 - jm) < 0.01 and await jp() == 2500000, f'Jackpot hand: a royal in spades wins the whole Altitude Jackpot ({jm}) and it resets to $2.5M')
        o = await pg.evaluate(f"{JH}.odds(2500000)"); ok(0.6 < o['now'] < 0.7 and 0.8 < o['longRun'] < 0.95, f"Jackpot bet returns {o['now']*100:.1f}% at the seed, {o['longRun']*100:.1f}% over the long run: the house keeps an edge")
        c3 = await cash(); await pg.evaluate(f"{P}.uth(null, 7, 10)"); await pg.evaluate(f"{P}.uth(null, 8, 10)"); await pg.evaluate(f"{P}.uth(null, 6, 10)")
        ok(await cash() == c3 + 30 + 150, 'four of a kind 3× and straight flush 15× the Ante; a full house pays no promo')
        hot = await pg.evaluate(f"{P}.hotNumber()"); ok(0 <= hot <= 37, f'hot number of the day is {hot}')
        view = "({ history: [], updBank(){} })"
        c4 = await cash()
        await pg.evaluate(f"(() => {{ const v = {view}; v.history = [5, {hot}]; {P}.rou(v, {{ pocket: {hot} }}, {{ 'n:{hot}': 10 }}); v.history.push({hot}); {P}.rou(v, {{ pocket: {hot} }}, {{ 'n:{hot}': 10 }}); }})()")
        ok(await cash() == c4 + 100 + 50, 'hot number pays 10× once a day; a repeat hit pays back-to-back 5×, not the hot number again')
        c5 = await cash()
        await pg.evaluate(f"(() => {{ const v = {view}; v.history = [37, 0]; {P}.rou(v, {{ pocket: 0 }}, {{ 'n:0': 25 }}); }})()")
        ok(abs(await cash() - c5 - 625) < 0.01, '00 then 0 with 0 straight up for $25: Grand Bonus 25× = $625')
        # baccarat: the first four cards; three card poker: your hand when you Play; craps: points made with a Pass Line bet
        c6 = await cash(); await pg.evaluate(f"{P}.bac(null, [{C('K',0)}, {C('K',1)}, {C('K',2)}, {C('K',3)}], 20)")
        ok(await cash() == c6 + 100, 'baccarat: four kings in the first four cards pay 5× the $20 bet')
        c6 = await cash(); await pg.evaluate(f"{P}.bac(null, [{C('K',0)}, {C('K',1)}, {C('K',2)}, {C('Q',3)}], 20)"); ok(await cash() == c6, 'baccarat: three of a kind pays nothing')
        c6 = await cash(); await pg.evaluate(f"{P}.bac(null, [{C('9',0)}, {C('9',1)}, {C('9',2)}, {C('9',0)}], 25)")
        ok(abs(await cash() - c6 - 2500) < 0.01, 'baccarat: four nines with $25 on the table: Grand Bonus 100×')
        tcp = lambda cs: f"{P}.tcp(null, window.Engine.tcpEval([{','.join(str(x) for x in cs)}]), 10)"
        c7 = await cash(); await pg.evaluate(tcp([C('5',0), C('5',1), C('5',2)])); ok(await cash() == c7 + 10, 'three card poker: trips pay 1× the Ante')
        c7 = await cash(); await pg.evaluate(tcp([C('5',0), C('6',0), C('7',0)])); ok(await cash() == c7 + 20, 'three card poker: a straight flush pays 2× the Ante')
        c7 = await cash(); await pg.evaluate(tcp([C('A',2), C('K',2), C('Q',2)])); ok(abs(await cash() - c7 - 250) < 0.01, 'three card poker: a mini royal on a $10 Ante: Grand Bonus 25×')
        c8 = await cash(); await pg.evaluate(f"{P}.craps(null, 5, 10)"); ok(await cash() == c8 + 50, 'craps: a fifth point made pays 5× the $10 Pass Line')
        c8 = await cash(); await pg.evaluate(f"{P}.craps(null, 4, 10)"); ok(await cash() == c8, 'craps: four points pay nothing')
        c8 = await cash(); await pg.evaluate(f"{P}.craps(null, 6, 25)"); ok(abs(await cash() - c8 - 1250) < 0.01, 'craps: all six points with $25 on the Pass Line: Grand Bonus 50×')
        await pg.wait_for_timeout(1500)  # let the browser finish writing storage before reloading
        await pg.goto(URL); await pg.wait_for_timeout(600)
        ok(await pg.evaluate("document.querySelector('.sm-jp .jpv').textContent") == '$2,500,000', 'lobby shows the shared jackpot meter')
        await pg.click('#lmenu'); await pg.click('[data-dd="promos"]'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/promo_list.png')
        n = await pg.evaluate("document.querySelectorAll('.pri').length"); ok(n == 16, f'promotions list shows all {n} promos')
        print('page errors:', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
