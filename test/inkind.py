"""Winnings come back "color for color" in the chips you bet, and your balance drops as you bet and winnings wait until the round settles."""
import asyncio, pathlib
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
G = "window.__casino.game"; T = "[...window.__casino.game.conn.lobby.tables.values()][0]"
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("if (!localStorage.getItem('altcasino.saves')) localStorage.setItem('altcasino.wallet', '5000')")
        await pg.goto(URL); await pg.wait_for_timeout(500)
        async def idle():
            for _ in range(160):
                if await pg.evaluate(f"!{G}.pumping && !{G}.q.length && !{G}.inRound()"): return
                await pg.wait_for_timeout(200)
        rack = lambda: pg.evaluate(f"Object.assign({{}}, {G}.rack)")
        plate = lambda: pg.evaluate("document.querySelector('.plate.me .pc').textContent")
        bank = lambda: pg.evaluate("document.querySelector('#bankv').textContent")
        # ---- blackjack, $5 table, a rack with $1, $5 and $25 chips
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1300)
        await pg.fill('#bc-amt', '500'); await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
        await pg.evaluate(f"(()=>{{const g={G}; g.rack={{1:50,5:40,25:10}}; g.renderRack();}})()")
        async def bj_round(chips, cards, label):
            await idle(); r0 = await rack(); b0 = await plate()
            for d, n in chips:
                for _ in range(n): await pg.evaluate(f"(()=>{{const g={G}; g.sel={d}; g.addChip(2);}})()"); await pg.wait_for_timeout(60)
            await pg.wait_for_timeout(300); cost = sum(d * n for d, n in chips); after = '${:,}'.format(int(b0.replace('$', '').replace(',', '')) - cost)
            ok(await plate() == after and await bank() == after, f'{label}: balance drops to {after} as the bet goes down (plate {await plate()}, top bar {await bank()})')
            await pg.evaluate(f"(()=>{{const g={T}.g; g.shoe.needsShuffle=false; g.freshShoe=false; g.needBurn=false; g.shoe.cards.splice(g.shoe.pos,0,...{cards}); g.shoe.cut=1e9;}})()")
            await pg.evaluate(f"{G}.press('deal')"); await pg.wait_for_timeout(1200)
            ok(await plate() == after and await bank() == after, f'{label}: balance still {after} mid-round, winnings wait (plate {await plate()}, top bar {await bank()})')
            for _ in range(60):
                await pg.wait_for_timeout(250)
                if await pg.evaluate(f"!{G}.pumping && {G}.phase==='turn' && {G}.turn && {G}.turn.pid==={G}.me"): await pg.evaluate(f"{G}.press('stand')"); break
                if await pg.evaluate(f"!{G}.inRound() && !{G}.pumping && !{G}.q.length"): break
            await idle(); r1 = await rack()
            return r0, r1, b0, await plate()
        r0, r1, b0, b1 = await bj_round([(1, 10)], '[12,8,11,7,0]', 'blackjack on $10 in $1 chips')
        ok(r1.get('1', 0) - r0.get('1', 0) == 15 and r1.get('5') == r0.get('5') and r1.get('25') == r0.get('25'), f"3 to 2 blackjack paid with fifteen $1 chips; $5s and $25s untouched ({r0} -> {r1})")
        ok(b1 == '$515', f'balance updates only after the round: {b0} -> {b1}')
        r0, r1, b0, b1 = await bj_round([(5, 2)], '[8,21,20,32]', 'win on two $5 chips')
        ok(r1.get('5', 0) - r0.get('5', 0) == 2 and r1.get('1') == r0.get('1'), f"1 to 1 win paid with two $5 chips ({r0} -> {r1})")
        await pg.screenshot(path='/tmp/inkind_bj.png')
        await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1500)
        # ---- roulette: $10 in $1 chips on red, ball forced to 1 (red)
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'rou'); await pg.click('[data-play="rou"]'); await pg.wait_for_timeout(1500)
        if await pg.query_selector('#bc-later'): await pg.click('#bc-later')
        await pg.evaluate(f"(()=>{{const g={G}; const t=Object.entries(g.rack).reduce((a,[d,n])=>a+d*n,0); g.rack={{1:50,5:Math.floor((t-50)/5)}}; addChipsRest: {{ const left=t-50-5*Math.floor((t-50)/5); if(left) g.rack[1]+=left; }} g.renderRack();}})()")
        r0 = await rack(); b0 = await plate()
        for _ in range(10): await pg.evaluate(f"(()=>{{const g={G}; g.sel=1; g.place('red');}})()"); await pg.wait_for_timeout(60)
        await pg.evaluate(f"{T}.forcePocket = 1"); await pg.evaluate(f"{G}.press('spin')"); await pg.wait_for_timeout(1500)
        after = '${:,}'.format(int(b0.replace('$', '').replace(',', '')) - 10)
        ok(await plate() == after, f'roulette: balance shows {after} (bet off, no winnings yet) while the ball spins ({await plate()})')
        await idle(); r1 = await rack()
        ok(r1.get('1', 0) - r0.get('1', 0) == 10 and r1.get('5') == r0.get('5'), f"red pays $10 in $1 chips, the stake comes back as $1s too ({r0} -> {r1})")
        await pg.screenshot(path='/tmp/inkind_rou.png')
        print('page errors:', errs or 'none'); print('ALL PASSED' if not fails and not errs else f'{fails} FAILED')
        await b.close()
asyncio.run(main())
