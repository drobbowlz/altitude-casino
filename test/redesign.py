"""1.14: the main menu (single player / multiplayer, game library), the session results, and High Roller and Mega
Millionaire tables online through a local server.   python3 test/redesign.py [--shots]   (server on port 8814)"""
import asyncio, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8814; G = "window.__casino.game"
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

async def play_bj(pg, sides=()):
    await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 100; g.addChip(g.seats.indexOf(g.me)); g.addChip(g.seats.indexOf(g.me)); }})()")
    for k in sides: await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 5; g.addSide(g.seats.indexOf(g.me), '{k}'); }})()")
    await pg.wait_for_timeout(250); await pg.evaluate(f"{G}.press('deal')")
    for _ in range(80):
        await pg.wait_for_timeout(200)
        s = await pg.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() && !g.pumping && !g.q.length }} }})()")
        if s['idle']: break
        if s['ph'] == 'insurance': await pg.evaluate(f"{G}.press('noins')")
        elif s['ph'] == 'turn' and s['mine']: await pg.evaluate(f"{G}.press({G}.advice())")
    await pg.wait_for_timeout(800)

async def main(shots):
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
            await ctx.add_init_script("if(!localStorage.getItem('altcasino.saves')) { localStorage.setItem('altcasino.wallet','2000000'); localStorage.setItem('altcasino.settings', JSON.stringify({speed:0.25})); }")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_timeout(2000)
            # the menu
            ok(await pg.locator('.ps-mode[data-mode="solo"].on').count() == 1, 'single player is the starting mode')
            D = await pg.evaluate('__casino.doors()'); ok([d[0] for d in D] == ['bj', 'poker', 'carn', 'slots'] and sum(len(d[1]) for d in D) == 20, f'four doors (bingo is still being tested) with twenty games behind them ({[(d[0], len(d[1])) for d in D]})')
            ok(await pg.locator('[data-stage]').count() == 10, 'ten stages on the side')
            await pg.click('[data-door="carn"]'); await pg.wait_for_timeout(300)
            ok(await pg.locator('.ps-tile [data-play]').count() == 7, 'Carnival has Ultimate Hold’em, Deuces, High Card Flush, Pai Gow, Summit Stud, Three Card Poker and roulette'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200); ok(await pg.locator('.ps-door').count() == 4, 'Escape goes back to the doors')
            await pg.click('[data-mode="multi"]'); await pg.wait_for_timeout(500)
            n2 = await pg.locator('.ps-door').count(); await pg.click('[data-mode="join"]'); await pg.wait_for_timeout(300); n1 = await pg.locator('section.online').count(); await pg.click('[data-mode="multi"]'); await pg.wait_for_timeout(300)
            ok(n1 == 1 and n2 == 4, f'multiplayer shows live tables and games to host ({n1}, {n2})')
            if shots: await pg.screenshot(path='/tmp/rd-multi.png')
            # host a High Roller blackjack table: public by default
            await pg.click('[data-stage="2"]'); await pg.wait_for_timeout(200); await pg.click('[data-door="bj"]'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(400)
            ok(await pg.locator('[data-pub="1"].on').count() == 1, 'a hosted table is public unless you change it')
            await pg.click('#hs-go'); await pg.wait_for_timeout(1500)
            if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '20000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
            info = await pg.evaluate(f"(() => {{ const g = {G}; return {{ solo: g.solo, min: g.r.min, max: g.r.max, chips: g.myChips() }} }})()")
            ok(not info['solo'] and info['min'] == 200 and info['max'] == 20000, f'an online High Roller table opens ({info})')
            w0 = await pg.evaluate(f"{G}.myChips()")
            for _ in range(3): await play_bj(pg)
            st = await pg.evaluate(f"(() => {{ const g = {G}; return {{ rounds: window.__casino.stats().bj.rounds, idle: !g.inRound(), sess: g.sess, chips: g.myChips() }} }})()")
            ok(st['rounds'] >= 3 and st['idle'], f'three $200 hands play out online (rounds {st["rounds"]})')
            ok(st['sess']['hands'] == 3 and abs(st['sess']['total'] - (st['chips'] - w0)) < 0.01, f"the session panel tracks the result: {st['sess']['total']} over {st['sess']['hands']} hands")
            await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(2500)
            # Mega Millionaire online
            await pg.click('[data-stage="5"]'); await pg.wait_for_timeout(120); await pg.evaluate("__casino.floor('rou')"); await pg.click('[data-play="rou"]'); await pg.wait_for_timeout(300); await pg.click('#hs-go'); await pg.wait_for_timeout(1500)
            if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '100000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
            r = await pg.evaluate(f"(() => {{ const g = {G}; return {{ solo: g.solo, min: g.r.min }} }})()")
            await pg.evaluate(f"{G}.buyChips(100000)"); await pg.wait_for_timeout(800)
            await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 25000; g.place('red'); }})()"); await pg.wait_for_timeout(300); await pg.evaluate(f"{G}.press('spin')")
            print('   roulette bets:', await pg.evaluate(f"JSON.stringify([{G}.bets, {G}.phase, Object.keys({G}.rack)])"))
            for _ in range(100):
                await pg.wait_for_timeout(300)
                if await pg.evaluate(f"!{G}.inRound() && !{G}.pumping && window.__casino.stats().rou.spins > 0"): break
            ok(not r['solo'] and r['min'] == 25000 and await pg.evaluate("window.__casino.stats().rou.spins") == 1, f'a Mega Millionaire roulette table online takes a $25,000 bet and spins ({r})')
            await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(2500)
            # single player: side bets are counted apart
            await pg.click('[data-mode="solo"]'); await pg.wait_for_timeout(300)
            await pg.click('[data-stage="2"]'); await pg.wait_for_timeout(120); await pg.evaluate("__casino.floor('bj:ddm')"); await pg.click('[data-play="bj:ddm"]'); await pg.wait_for_timeout(1500)
            w0 = await pg.evaluate(f"{G}.myChips()")
            for _ in range(4): await play_bj(pg, ('p22', 'mmm', 'war'))
            s2 = await pg.evaluate(f"(() => {{ const g = {G}; return Object.assign({{ chips: g.myChips(), pills: document.querySelector('.hb.sessb').textContent }}, g.sess) }})()")
            ok(abs(s2['total'] - (s2['chips'] - w0)) < 0.01 and abs(s2['main'] + s2['side'] - s2['total']) < 0.01 and s2['side'] != 0, f"main {s2['main']} + side bets {s2['side']} = total {s2['total']} ({s2['pills']})")
            await pg.evaluate("document.querySelector('.hb.sessb').click()"); await pg.wait_for_timeout(300)
            ok(await pg.locator('.sess:not(.hidden)').count() == 1, 'the Session button opens the results card')
            if shots: await pg.screenshot(path='/tmp/rd-session.png')
            ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
            await b.close()
    finally:
        srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
