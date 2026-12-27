"""Special blackjack plays through the real solo UI with a stacked shoe: split + double, insurance, even money, surrender, 3:2, split aces."""
import asyncio, pathlib
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G = "window.__casino.game"
T = "[...window.__casino.game.conn.lobby.tables.values()][0]"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("if (!localStorage.getItem('altcasino.saves')) localStorage.setItem('altcasino.wallet', '5000')"); await pg.goto(URL); await pg.wait_for_timeout(500)
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1300); await pg.fill('#bc-amt', '2000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
        async def idle():
            for _ in range(120):
                if not await pg.evaluate(f"{G}.pumping || {G}.q.length>0"): return
                await pg.wait_for_timeout(250)
        fails = 0
        async def round_with(cards, actions, expect_net, label):
            nonlocal fails
            await idle()
            await pg.evaluate(f"{G}.sel=100; {G}.addChip(2)"); await pg.wait_for_timeout(400)
            await pg.evaluate(f"(()=>{{const g={T}.g; if(g.shoe.needsShuffle||g.freshShoe){{g.shoe.needsShuffle=false;g.freshShoe=false;g.needBurn=false;}} g.shoe.cards.splice(g.shoe.pos,0,...{cards}); g.shoe.cut=1e9;}})()")
            b0 = await pg.evaluate(f"{G}.myChips()")
            await pg.evaluate(f"{G}.press('deal')")
            for a in actions:
                for _ in range(80):
                    await pg.wait_for_timeout(250)
                    ready = await pg.evaluate(f"!{G}.pumping && ({G}.phase==='insurance' || ({G}.phase==='turn' && {G}.turn && {G}.turn.pid==={G}.me))")
                    if ready: break
                await pg.evaluate(f"{G}.press('{a}')")
            for _ in range(80):
                await pg.wait_for_timeout(250)
                if await pg.evaluate(f"!{G}.pumping && !{G}.q.length && !{G}.inRound()"): break
            net = await pg.evaluate(f"{G}.myChips()") - b0
            ok = abs(net - expect_net) < 1e-6; fails += not ok
            print(('PASS' if ok else 'FAIL'), label, 'net', net)
        await round_with("[]", ['stand'], None if False else 0, 'warm-up (any result)') if False else None
        await pg.evaluate(f"{G}.sel=100; {G}.addChip(2)"); await pg.wait_for_timeout(300); await pg.evaluate(f"{G}.press('deal')")
        for _ in range(60):
            await pg.wait_for_timeout(300)
            st = await pg.evaluate(f"({{p:{G}.phase, pump:{G}.pumping}})")
            if st['pump']: continue
            if st['p'] == 'insurance': await pg.evaluate(f"{G}.press('noins')")
            elif st['p'] == 'turn': await pg.evaluate(f"{G}.press('stand')")
            elif st['p'] in ('idle', 'betting'): break
        await round_with("[6,30,19,47,40,33,11,44]", ['split', 'double', 'stand'], 300, 'split 8s, double after split, dealer busts')
        await round_with("[8,25,7,37]", ['ins'], 0, 'insurance pays when dealer has blackjack')
        await round_with("[12,38,50,5]", ['ins'], 100, 'even money on blackjack')
        await round_with("[8,33,43,21]", ['surrender'], -50, 'late surrender 16 vs 9')
        await round_with("[12,8,11,7,0]", [], 150, 'blackjack pays 3 to 2')
        await round_with("[12,30,25,47,11,8,3]", ['split'], 0, 'split aces make 21: pushes dealer 21, not blackjack')
        print('errors', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
