"""Prestige is closed until its new rules are built (PRESTIGE.open in engine.js): nothing in the game may offer it, and nobody can do it.
The full walk through the old version of the screens is in git (commit 4148192). python3 test/prestige_ui.py"""
import asyncio, sys
from playwright.async_api import async_playwright
fails = 0
def ok(c, m):
    global fails; print(('PASS ' if c else 'FAIL ') + m, flush=True); fails += 0 if c else 1
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp in [('computer', (1600, 900)), ('phone', (390, 844))]:
            cx = await b.new_context(viewport={'width': vp[0], 'height': vp[1]}, has_touch=vp[0] < 800); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); js = pg.evaluate
            await pg.goto('file:///home/claude/altitude-casino/dist/index.html'); await js("localStorage.clear(); localStorage['altcasino.wallet'] = '1000000.5'"); await pg.reload(); await pg.wait_for_timeout(900)
            await js("(() => { const c = __casino; c.Prog.set(c.xpAt(99) + 100); c.goMenu('home'); c.Prog.add(1e6, { game: 'bj', profit: 10, tier: 0 }); })()"); await pg.wait_for_timeout(800)
            seen = await js("document.body.innerText"); await js("document.querySelector('#msok') && document.querySelector('#msok').click()"); await pg.wait_for_timeout(700); seen += await js("document.body.innerText"); await js("document.querySelector('#lvok') && document.querySelector('#lvok').click()"); await pg.wait_for_timeout(400)
            for step in ["__casino.renderLobby()", "document.querySelector('#lmenu').click()", "__casino.openProfile(0)", "__casino.openProfile(1)", "__casino.openUnlocks()"]:
                await js(step); await pg.wait_for_timeout(500); seen += await js("document.body.innerText")
            ok(await js("__casino.Prog.level()") == 100 and 'prestige' not in seen.lower(), f'{name}: at level 100 nothing mentions prestige')
            m0 = await js("JSON.stringify(__casino.money())"); ok(await js("!__casino.Prestige.can() && __casino.Prestige.go() === null") and await js("JSON.stringify(__casino.money())") == m0 and await js("__casino.Prog.level()") == 100, f'{name}: and it can’t be done')
            ok(not errs, f'{name}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
