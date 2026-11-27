import asyncio, sys
from playwright.async_api import async_playwright
URL=__import__('pathlib').Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        errs=[]
        async def page(w,hh,name):
            pg=await b.new_page(viewport={'width':w,'height':hh})
            pg.on('console', lambda m: errs.append(f'{name} console {m.type}: {m.text}') if m.type in ('error','warning') else None)
            pg.on('pageerror', lambda e: errs.append(f'{name} PAGEERROR {e}'))
            await pg.goto(URL); await pg.wait_for_timeout(500)
            return pg
        pg=await page(1440,900,'desk')
        await pg.screenshot(path='/tmp/lobby.png', full_page=False)
        await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/tmp/bj_bet.png')
        # place bets on two spots
        await pg.evaluate("window.__casino.game.sel=25")
        sp=await pg.query_selector_all('.spot')
        await sp[0].click(); await sp[0].click(); await sp[1].click()
        await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/bj_bets.png')
        await pg.evaluate("window.__casino.game.press('deal')")
        await pg.wait_for_timeout(5000)
        await pg.screenshot(path='/tmp/bj_play.png')
        print('mode', await pg.evaluate("window.__casino.game.mode"), await pg.evaluate("window.__casino.game.g.state"))
        # play out with advice for a few rounds
        for rnd in range(6):
            for i in range(30):
                m=await pg.evaluate("window.__casino.game.mode")
                busy=await pg.evaluate("window.__casino.game.busy")
                if busy: await pg.wait_for_timeout(300); continue
                if m=='insurance': await pg.evaluate("window.__casino.game.press('noins')")
                elif m=='play':
                    a=await pg.evaluate("window.__casino.game.g.advice()")
                    if rnd==2 and i==0: await pg.screenshot(path='/tmp/bj_mid.png')
                    await pg.evaluate(f"window.__casino.game.press('{a}')")
                elif m=='betting': break
                await pg.wait_for_timeout(400)
            if rnd==0: await pg.screenshot(path='/tmp/bj_after.png')
            await pg.wait_for_timeout(3500)
            await pg.evaluate("window.__casino.game.press('deal')")
            await pg.wait_for_timeout(3000)
        await pg.screenshot(path='/tmp/bj_r6.png')
        g=await pg.evaluate("({bank:window.__casino.game.g.bank, disp:window.__casino.game.dispBank, mode:window.__casino.game.mode})")
        print('bj state', g)
        await pg.click('[data-k="odds"]'); await pg.wait_for_timeout(300)
        await pg.click('.tab[data-i="2"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/bj_strategy.png')
        await pg.click('.tab[data-i="1"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/bj_odds.png')
        await pg.click('[data-x]')
        # UTH
        pg2=await page(1440,900,'uth')
        await pg2.click('[data-play="uth"]'); await pg2.wait_for_timeout(1500)
        await pg2.evaluate("window.__casino.game.sel=25")
        await pg2.click('.spot >> text=ANTE'); await pg2.click('.spot >> text=TRIPS'); await pg2.wait_for_timeout(500)
        await pg2.screenshot(path='/tmp/uth_bet.png')
        await pg2.evaluate("window.__casino.game.press('deal')"); await pg2.wait_for_timeout(3000)
        await pg2.screenshot(path='/tmp/uth_pre.png')
        for rnd in range(5):
            for i in range(10):
                if await pg2.evaluate("window.__casino.game.busy"): await pg2.wait_for_timeout(400); continue
                m=await pg2.evaluate("window.__casino.game.mode")
                if m!='play': break
                a=await pg2.evaluate("window.__casino.game.g.advice().act")
                if rnd==0 and a!='bet4': a='check'
                await pg2.evaluate(f"window.__casino.game.press('{a}')"); await pg2.wait_for_timeout(1200)
                if rnd==0: await pg2.screenshot(path=f'/tmp/uth_s{i}.png')
            await pg2.wait_for_timeout(5000)
            if rnd==0: await pg2.screenshot(path='/tmp/uth_end.png')
            await pg2.evaluate("window.__casino.game.press('deal')"); await pg2.wait_for_timeout(3000)
        print('uth', await pg2.evaluate("({bank:window.__casino.game.g.bank, disp:window.__casino.game.dispBank, mode:window.__casino.game.mode, st:window.__casino.game.g.state})"))
        # phone
        pg3=await page(390,780,'phone')
        await pg3.screenshot(path='/tmp/phone_lobby.png')
        await pg3.click('[data-play="bj"]'); await pg3.wait_for_timeout(1500)
        await pg3.evaluate("window.__casino.game.sel=25")
        sp=await pg3.query_selector_all('.spot'); await sp[1].click(); await pg3.wait_for_timeout(400)
        await pg3.evaluate("window.__casino.game.press('deal')"); await pg3.wait_for_timeout(5000)
        await pg3.screenshot(path='/tmp/phone_bj.png')
        pg4=await page(390,780,'phone2')
        await pg4.click('[data-play="uth"]'); await pg4.wait_for_timeout(1500)
        await pg4.evaluate("window.__casino.game.sel=25")
        await pg4.click('.spot >> text=ANTE'); await pg4.wait_for_timeout(300)
        await pg4.evaluate("window.__casino.game.press('deal')"); await pg4.wait_for_timeout(3000)
        await pg4.evaluate("window.__casino.game.press('check')"); await pg4.wait_for_timeout(2500)
        await pg4.evaluate("window.__casino.game.press('check')"); await pg4.wait_for_timeout(2500)
        await pg4.screenshot(path='/tmp/phone_uth.png')
        print('\n'.join(errs) or 'no console errors')
        await b.close()
asyncio.run(main())
