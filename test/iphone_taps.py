"""Roulette on a phone the way an iPhone behaves: it throws the click away when the page changes under the finger, so bets
must arrive from the touch itself. Every press here is a real touch with its click swallowed.   python3 test/iphone_taps.py"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; fails = 0; G = 'window.__casino.game'
def ok(c, m):
    global fails; fails += not c; print(('PASS ' if c else 'FAIL ') + m, flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, W, H in (('upright', 390, 664), ('sideways', 844, 390)):
            c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True, device_scale_factor=2); g = await c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e)))
            await g.add_init_script("for (const k of ['altcasino', 'altcasino-test']) { localStorage[k + '.wallet'] = '5000'; localStorage[k + '.settings'] = JSON.stringify({ sound: false }); } addEventListener('click', e => { if (e.isTrusted && e.target.closest && e.target.closest('.rlay')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);")
            await g.goto((ROOT / 'dist/test.html').as_uri()); await g.wait_for_timeout(1000); await g.evaluate("document.querySelector('[data-play=\"rou\"]').click()"); await g.wait_for_timeout(600); await g.evaluate("document.querySelector('#su-sit').click()"); await g.wait_for_timeout(1500); await g.evaluate("(document.querySelector('#bc-go') || { click() {} }).click()"); await g.wait_for_timeout(1500)
            cdp = await c.new_cdp_session(g)
            async def press(key, ms=70, dx=0):
                x, y = await g.evaluate("k => { const r = document.querySelector(`.rlay [data-k='${k}']`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", key)
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]}); await g.wait_for_timeout(ms)
                if dx: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx, 'y': y}]})
                await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await g.wait_for_timeout(600)
            bet = lambda k: g.evaluate("k => { const b = window.__casino.game.myBets(); return b ? b[k] || 0 : 0; }", k)
            for k in ('n:17', 'red', 'doz:2', 'n:00', 's:17-20'):
                has = await g.evaluate("k => !!document.querySelector(`.rlay [data-k='${k}']`)", k)
                if not has: continue
                a = await bet(k); await press(k); z = await bet(k); ok(z > a, f'{name}: one touch on {k} puts one chip down ({a} → {z})')
                await press(k); y = await bet(k); ok(abs(y - 2 * z) < .001, f'{name}: a second touch adds exactly one more ({y})')
            tot = await g.evaluate(f'{G}.betCost({G}.myBets())'); await press('n:17', 800); ok(await bet('n:17') == 0, f'{name}: holding a finger on a bet takes it back'); await press('black', 70, 60); ok(await bet('black') == 0, f'{name}: a swipe across the layout bets nothing')
            await g.evaluate(G + ".press('spin')"); await g.wait_for_timeout(1200); ok(await g.evaluate(f'!!({G}.inRound() || {G}.spinA)'), f'{name}: the wheel spins with those bets'); ok(not er, f'{name}: no page errors {er[:2]}'); await c.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
