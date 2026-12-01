"""The developer console (src/dev.html) against a local casino server: sign in with the key, see players, their money,
solo and online tables and their hands; change money, luck and send messages, and check a player's game obeys.
   python3 test/devtool.py [--shots]   (starts its own server on port 8813 with a test key)"""
import asyncio, hashlib, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8813; KEY = 'test-developer-key-0001'
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

async def main(shots):
    env = {'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin', 'ADMIN_KEY_HASH': hashlib.sha256(KEY.encode()).hexdigest()}
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            errs = []
            pc = await b.new_context(viewport={'width': 1280, 'height': 800})
            await pc.add_init_script("if(!localStorage.getItem('altcasino.saves')) { localStorage.setItem('altcasino.wallet','5000'); localStorage.setItem('altcasino.settings', JSON.stringify({speed:0.3})); localStorage.setItem('altcasino.profile', JSON.stringify({pid:'pdannytest0001', secret:'danny-secret-secret-secret', name:'Danny', avatar:{c:1,i:0}})); }")
            pl = await pc.new_page(); pl.on('pageerror', lambda e: errs.append('player: ' + str(e)))
            await pl.goto(f'http://localhost:{PORT}/'); await pl.wait_for_timeout(2000)
            # Danny sits at a solo blackjack table
            await pl.evaluate("openSetup({ game: 'bj', mode: 'solo' })"); await pl.wait_for_timeout(400); await pl.click('#su-sit'); await pl.wait_for_timeout(1200)
            if await pl.locator('#bc-amt').count(): await pl.fill('#bc-amt', '500'); await pl.click('#bc-go'); await pl.wait_for_timeout(1200)
            G = "window.__casino.game"
            async def hand():
                await pl.evaluate(f"(() => {{ const g = {G}; g.sel = 25; g.addChip(g.seats.indexOf(g.me)); }})()"); await pl.wait_for_timeout(250); await pl.evaluate(f"{G}.press('deal')")
                for _ in range(60):
                    await pl.wait_for_timeout(200)
                    s = await pl.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() }} }})()")
                    if s['idle']: break
                    if s['ph'] == 'insurance': await pl.evaluate(f"{G}.press('noins')")
                    elif s['ph'] == 'turn' and s['mine']: await pl.evaluate(f"{G}.press({G}.advice())")
                await pl.wait_for_timeout(900)
            await hand(); await hand()
            # someone else opens an online roulette table
            await pl.evaluate(f"""new Promise(r => {{ const w = new WebSocket('ws://localhost:{PORT}/ws'); window.__maya = w; w.onopen = () => {{ w.send(JSON.stringify({{ t: 'hello', v: 3, lvl: 100, pid: 'pmayatest00001', secret: 'm'.repeat(20), name: 'Maya' }})); w.send(JSON.stringify({{ t: 'create', game: 'rou', name: 'Maya’s Roulette', isPublic: true, buyIn: 300 }})); setTimeout(() => r(1), 400); }}; }})""")
            await pl.wait_for_timeout(5500)  # games report every 5 seconds
            # the console
            dc = await b.new_context(viewport={'width': 1440, 'height': 900}); dv = await dc.new_page(); dv.on('pageerror', lambda e: errs.append('dev: ' + str(e)))
            await dv.goto((ROOT / 'src/dev.html').as_uri()); await dv.fill('#srv', f'ws://localhost:{PORT}/ws')
            await dv.fill('#key', 'wrong-key'); await dv.click('#go'); await dv.wait_for_timeout(1200)
            ok('not right' in await dv.inner_text('#lmsg'), 'a wrong key is turned away')
            await dv.fill('#key', KEY); await dv.click('#go'); await dv.wait_for_timeout(2500)
            ok(await dv.locator('#app').is_visible(), 'the right key opens the console')
            names = await dv.inner_text('#tlist'); ok('Danny (solo)' in names and 'Maya’s Roulette' in names, 'it lists Danny’s solo table and Maya’s online table')
            await dv.click('.tbl:has-text("Danny (solo)")'); await dv.wait_for_timeout(800)
            body = await dv.inner_text('main'); ok('Dealer' in body and 'Danny:' in body, 'Danny’s blackjack hands show in the log, card by card')
            if shots: await dv.screenshot(path='/tmp/dev-table.png')
            # secret luck on the solo table goes into Danny's own game
            await dv.evaluate("(() => { const e = document.querySelector('#tl'); e.value = 60; e.dispatchEvent(new Event('change')); })()"); await dv.wait_for_timeout(800)
            luck = await pl.evaluate("(() => { const v = window.__casino.game; return v.conn.lobby.tables.values().next().value.luck; })()")
            ok(luck == 60, f'table luck reaches the solo table inside Danny’s game ({luck})')
            # chips at the solo table
            c0 = await pl.evaluate(f"{G}.myChips()")
            await dv.fill('[data-amt="pdannytest0001"]', '250'); await dv.click('[data-add="pdannytest0001"]'); await dv.wait_for_timeout(1200)
            c1 = await pl.evaluate(f"{G}.myChips()"); rack = await pl.evaluate(f"(() => Object.entries({G}.rack).reduce((a, [d, n]) => a + d * n, 0))()")
            ok(abs(c1 - c0 - 250) < 0.01 and abs(rack - c1) < 0.01, f'adding $250 in chips shows up in Danny’s rack ({c0} -> {c1}, rack {rack})')
            # cash, from the Players tab
            w0 = await pl.evaluate("window.__casino.money().cash")
            await dv.click('.tab button[data-v="players"]'); await dv.wait_for_timeout(800)
            if shots: await dv.screenshot(path='/tmp/dev-players.png')
            ptxt = await dv.inner_text('main'); ok('Danny' in ptxt and '$' in ptxt, 'the Players tab shows Danny’s money')
            await dv.fill('[data-amt="pdannytest0001"]', '1000'); await dv.click('[data-padd="pdannytest0001"]'); await dv.wait_for_timeout(1200)
            w1 = await pl.evaluate("window.__casino.money().cash"); ok(abs(w1 - w0 - 1000) < 0.01, f'adding $1,000 cash lands in Danny’s game ({w0} -> {w1})')
            # message to everyone
            await dv.fill('#bcast', 'Free drinks at the bar'); await dv.click('#bsend'); await dv.wait_for_timeout(700)
            ok(await pl.locator('.promo:has-text("Free drinks at the bar")').count() == 1, 'a message pops up in the player’s game')
            # jackpot
            await dv.fill('#jpv', '3,000,000'); await dv.click('#jpset'); await dv.wait_for_timeout(2500)
            ok(await pl.evaluate("window.__casino.money().jackpot") == 3000000, 'setting the jackpot reaches every player')
            await dv.click('.tab button[data-v="hands"]'); await dv.wait_for_timeout(500); ok('Dealer' in await dv.inner_text('main'), 'All hands lists hands from every table')
            ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
            await b.close()
    finally:
        srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
