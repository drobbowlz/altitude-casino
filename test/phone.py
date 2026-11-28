"""The phone and browser version, served by the casino server (server/public): loads on a phone-sized screen, connects
to its own server, shows the shared jackpot, keeps saves when the tab is closed, and offers a refresh when the server
has a newer version.   python3 test/phone.py   (starts its own server on port 8812)"""
import asyncio, json, pathlib, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8812; URL = f'http://localhost:{PORT}/'
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

async def main(shots):
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                      user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36')
            await ctx.add_init_script("if(!localStorage.getItem('altcasino.saves')) localStorage.setItem('altcasino.wallet','5000')")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(2500)
            ok(await pg.evaluate("!!window.__WEB && !window.__DESKTOP"), 'the server hands out the phone version')
            st = await pg.evaluate("window.__casino.Net.status"); ok(st == 'online', f'it connects to its own server by itself ({st})')
            ok(await pg.evaluate("window.__casino.Net.server()") == f'ws://localhost:{PORT}/ws', 'the game server address is the page’s own')
            # the shared jackpot: another player adds to it, this page sees it
            j0 = await pg.evaluate("window.__casino.money().jackpot"); ok(j0 >= 2500000, f'the shared jackpot is on the page ({j0})')
            ws = f"""new Promise(r => {{ const w = new WebSocket('ws://localhost:{PORT}/ws'); w.onopen = () => {{ w.send(JSON.stringify({{ t: 'hello', v: 3, pid: 'otherplayer01', secret: 'x'.repeat(20), name: 'Other' }})); setTimeout(() => {{ w.send(JSON.stringify({{ t: 'jp', add: 1234 }})); setTimeout(() => r(1), 300); }}, 300); }}; }})"""
            await pg.evaluate(ws); await pg.wait_for_timeout(3200)
            j1 = await pg.evaluate("window.__casino.money().jackpot"); ok(abs(j1 - j0 - 1234) < 0.01, f'another player’s bets grow the jackpot on this page ({j0} -> {j1})')
            # play a solo hand, then close the tab: the money stays
            await pg.evaluate("window.__casino.Promos.feed(0)")
            m0 = await pg.evaluate("window.__casino.money()")
            if shots: await pg.screenshot(path='/tmp/ph-lobby.png')
            await pg.evaluate("window.openSetup && openSetup({ game: 'bj', mode: 'solo' })"); await pg.wait_for_timeout(500)
            await pg.click('#su-sit'); await pg.wait_for_timeout(1200)
            if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '200'); await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
            G = "window.__casino.game"
            await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 25; g.addChip(g.seats.indexOf(g.me)); }})()"); await pg.wait_for_timeout(300)
            await pg.evaluate(f"{G}.press('deal')")
            for _ in range(80):
                await pg.wait_for_timeout(250)
                s = await pg.evaluate(f"(() => {{ const g = {G}; return {{ ph: g.phase, mine: !!(g.turn && g.turn.pid === g.me), idle: !g.inRound() }} }})()")
                if s['idle']: break
                if s['ph'] == 'insurance': await pg.evaluate(f"{G}.press('noins')")
                elif s['ph'] == 'turn' and s['mine']: await pg.evaluate(f"{G}.press({G}.advice())")
            await pg.wait_for_timeout(1500)
            if shots: await pg.screenshot(path='/tmp/ph-table.png')
            worth = lambda m: round(m['cash'] + m['chips'] + (m['escrow']['amount'] if m['escrow'] else 0), 2)
            m1 = await pg.evaluate("window.__casino.money()"); held = await pg.evaluate(f"{G}.myChips()")
            await pg.close()  # the player closes the tab while sitting at the table
            pg2 = await ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
            await pg2.goto(URL); await pg2.wait_for_timeout(2500)
            m2 = await pg2.evaluate("window.__casino.money()")
            ok(abs(worth(m2) - (m1['cash'] + m1['chips'] + held)) < 0.01, f"closing the tab at a table keeps every dollar (cash {m2['cash']}, chips {m2['chips']}; before: cash {m1['cash']}, tray {m1['chips']}, at the table {held})")
            ok(m2['save'] == m1['save'], 'the same save comes back')
            # a newer version on the server: the page offers a refresh
            await pg2.evaluate("window.__VERSION = '0.0.1'; window.__casino.Net.conn.close(); window.__casino.Net.conn = null; window.__casino.Net.online()"); await pg2.wait_for_timeout(1500)
            ok(await pg2.locator('.webupd').count() == 1, 'an older page shows “Update ready”')
            if shots: await pg2.screenshot(path='/tmp/ph-update.png')
            for f in ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']:
                r = await pg2.request.get(URL + f); ok(r.status == 200, f'{f} is served')
            r = await pg2.request.get(URL); ok(r.headers.get('cache-control') == 'no-cache', 'the page is never served stale (Cache-Control: no-cache)')
            ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
            await b.close()
    finally:
        srv.terminate()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
if __name__ == '__main__': asyncio.run(main('--shots' in sys.argv))
