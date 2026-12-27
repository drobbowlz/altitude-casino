import asyncio
from playwright.async_api import async_playwright
import pathlib
URL=pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G="window.__casino.game"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1440,'height':900}); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
        await pg.goto(URL); await pg.evaluate("localStorage.clear(); localStorage.setItem('altcasino.wallet', '5000')"); await pg.reload(); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/m_lobby.png', full_page=True)
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1300); await pg.fill('#bc-amt', '2000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/m_bj0.png')
        await pg.evaluate(f"{G}.sel=25")
        sp=await pg.query_selector_all('.spot'); await sp[2].click(); await sp[2].click(); await pg.wait_for_timeout(300)
        hidden = await pg.evaluate("document.querySelectorAll('.spot.hid').length"); print('empty seats hidden:', hidden)
        await pg.evaluate(f"{G}.act('sit', {{seat: 1}})"); await pg.wait_for_timeout(400)  # play a second spot
        await sp[1].click(); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/m_bj1.png')
        await pg.evaluate(f"{G}.press('deal')")
        for i in range(80):
            await pg.wait_for_timeout(400)
            st=await pg.evaluate(f"({{ph:{G}.phase, pump:{G}.pumping, turn:{G}.turn && {G}.turn.pid===({G}.me)}})")
            if st['pump']: continue
            if st['ph']=='insurance': await pg.evaluate(f"{G}.press('noins')")
            elif st['ph']=='turn' and st['turn']:
                if i<10: await pg.screenshot(path='/tmp/m_bj2.png')
                await pg.evaluate(f"{G}.press({G}.advice())")
            elif st['ph'] in ('idle','betting'): break
        await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/m_bj3.png')
        print('bj chips', await pg.evaluate(f"{G}.myChips()"), 'wallet', await pg.evaluate("JSON.parse(JSON.stringify(window.__casino.money().cash))"), 'escrow', await pg.evaluate("JSON.stringify(window.__casino.money().escrow)"))
        await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(800)
        print('after leave wallet', await pg.evaluate("JSON.parse(JSON.stringify(window.__casino.money().cash))"), 'escrow', await pg.evaluate("JSON.stringify(window.__casino.money().escrow)"))
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'uth'); await pg.click('[data-play="uth"]'); await pg.wait_for_timeout(1300)
        print('chips carried from blackjack, so no buy-in asked:', await pg.query_selector('#bc-amt') is None)
        await pg.evaluate(f"{G}.sel=25"); await pg.click('.ub-ante >> nth=2'); await pg.click('.ub-trips >> nth=2'); await pg.wait_for_timeout(500)
        await pg.evaluate(f"{G}.press('deal')"); await pg.wait_for_timeout(3500)
        await pg.screenshot(path='/tmp/m_uth1.png')
        for i in range(10):
            await pg.wait_for_timeout(500)
            if await pg.evaluate(f"{G}.pumping"): continue
            if await pg.evaluate(f"{G}.phase")!='turn': 
                if await pg.evaluate(f"{G}.phase") in ('idle','betting'): break
                continue
            await pg.evaluate(f"{G}.press('check')" if i<2 else f"{G}.press({G}.advice().act)"); await pg.wait_for_timeout(1500)
        await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/m_uth2.png')
        await pg.wait_for_timeout(5000)
        print('uth chips', await pg.evaluate(f"{G}.myChips()"), 'phase', await pg.evaluate(f"{G}.phase"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
