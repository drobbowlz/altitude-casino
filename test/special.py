import asyncio
from playwright.async_api import async_playwright
URL=__import__('pathlib').Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G="window.__casino.game"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1440,'height':900}); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.evaluate("settings=null")  # noop
        await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1200)
        await pg.evaluate(f"{G}.sel=100")
        async def idle():
            for _ in range(80):
                if not await pg.evaluate(f"{G}.busy"): return
                await pg.wait_for_timeout(250)
        async def round_with(cards, actions, shot=None, spot=1):
            # bet 100 on middle
            await idle()
            sp=await pg.query_selector_all('.spot'); await sp[spot].click(); await pg.wait_for_timeout(350)
            await pg.evaluate(f"(()=>{{const g={G}.g; if(g.shoe.needsShuffle||g.freshShoe){{g.shoe.needsShuffle=false;g.freshShoe=false;g.needBurn=false;}} g.shoe.cards.splice(g.shoe.pos,0,...{cards}); g.shoe.cut=1e9;}})()")
            b0=await pg.evaluate(f"{G}.g.bank")
            await pg.evaluate(f"{G}.press('deal')")
            for a in actions:
                await pg.wait_for_timeout(300); await idle()
                if a=='SHOT': await pg.screenshot(path=shot); continue
                await pg.evaluate(f"{G}.press('{a}')")
            await idle(); await pg.wait_for_timeout(500)
            r=await pg.evaluate(f"({{bank:{G}.g.bank, disp:{G}.dispBank, mode:{G}.mode, dealer:{G}.g.dealer.map(c=>window.Engine.cardStr(c)), hands:{G}.g.spots[{spot}].hands.map(h=>({{cards:h.cards.map(c=>window.Engine.cardStr(c)).join(' '),bet:h.bet,res:h.result}})), ins:{G}.g.spots[{spot}].ins}})")
            print(r, 'net', r['bank']-b0)
        # first plain round to get past fresh shoe
        await round_with("[]", ['stand'])
        # A) split 8s vs 6, double first hand, stand second; dealer 16 hits 7 -> bust
        await round_with("[6,30,19,47,40,33,11,44]", ['split','SHOT','double','stand'], '/tmp/sp_split.png')
        # B) insurance, dealer BJ
        await round_with("[8,25,7,37]", ['SHOT','ins'], '/tmp/sp_ins.png')
        # C) even money
        await round_with("[12,38,50,5]", ['ins'])
        # D) surrender 16 vs 9
        await round_with("[8,33,43,21]", ['surrender'])
        # E) player BJ vs dealer 10 up no BJ -> 3:2
        await round_with("[12,8,11,7,0]", [])
        # F) split aces: one card each
        await round_with("[12,30,25,47,11,8,3]", ['split'])
        await pg.screenshot(path='/tmp/sp_end.png')
        print('stats', await pg.evaluate("JSON.stringify(window.__casino.stats().bj)"))
        print('errors', errs)
        await b.close()
asyncio.run(main())
