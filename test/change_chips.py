"""Change chips at a table: one swap at a time, Max beside each one, and never a cent gained or lost.   python3 test/change_chips.py [--shots]"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
fails = 0; SHOTS = '--shots' in sys.argv; ROOT = pathlib.Path(__file__).resolve().parents[1]
def ok(c, m):
    global fails; print(('PASS ' if c else 'FAIL ') + m, flush=True); fails += 0 if c else 1
RACK = "(() => { const r = {}; for (const [d, n] of Object.entries(__casino.game.rack)) if (n) r[d] = n; return r; })()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, W, H in (('phone', 390, 664), ('small phone', 360, 600), ('sideways', 844, 390), ('desktop', 1600, 900)):
            c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=W < 1000, is_mobile=W < 1000); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='5000';localStorage['altcasino.settings']='{\"sound\":false}'}")
            await pg.goto((ROOT / 'dist/index.html').as_uri()); await pg.wait_for_timeout(900); await pg.evaluate("__casino.sit('bj', 0)"); await pg.wait_for_timeout(1200)
            await pg.fill('#bc-amt', '3000'); await pg.click('#bc-go'); await pg.wait_for_timeout(900)
            tot = lambda r: round(sum(float(d) * n for d, n in r.items()), 2)
            await pg.evaluate("document.querySelector('.racktabs .rtab').click()"); await pg.wait_for_timeout(300); r0 = await pg.evaluate(RACK)
            if SHOTS: await pg.wait_for_timeout(500); await pg.screenshot(path=f'/tmp/cc-{name.replace(" ", "-")}.png')
            out = await pg.evaluate("(() => { const s = document.querySelector('#modal .sheet').getBoundingClientRect(); return [...document.querySelectorAll('.exp button')].filter(b => { const r = b.getBoundingClientRect(); return r.left < s.left || r.right > s.right; }).length; })()"); ok(out == 0, f'{name}: every swap fits in the window')
            big = max((float(d) for d in r0), default=0); bs = str(int(big)); await pg.click(f'[data-brk="{bs}"]:not([data-max])'); r1 = await pg.evaluate(RACK); ok(r1.get(bs, 0) == r0[bs] - 1 and tot(r1) == tot(r0), f'{name}: one ${bs} chip breaks, the total stays ${tot(r1):,.0f}')
            await pg.click('#ex-up'); await pg.wait_for_timeout(150); r2 = await pg.evaluate(RACK); d = str(int(max(float(x) for x in r2))); n = r2[d]
            await pg.click(f'[data-brk="{d}"][data-max]'); r3 = await pg.evaluate(RACK); ok(d not in r3 and tot(r3) == tot(r0), f'{name}: Max breaks all {n} × ${d} at once ({r3})')
            s = str(int(min(float(x) for x in r3))); up = await pg.query_selector(f'[data-up="{s}"][data-max]')
            if up:
                await up.click(); r4 = await pg.evaluate(RACK); ok(tot(r4) == tot(r0) and not await pg.query_selector(f'[data-up="{s}"]') , f'{name}: Max colors up as many ${s} as it can ({r3} → {r4})')
            else: ok(False, f'{name}: there is something to color up ({r3})')
            ok(await pg.evaluate("Math.abs(Object.entries(__casino.game.rack).reduce((t, [d, n]) => t + d * n, 0) - __casino.game.myChips()) < .01"), f'{name}: the rack still matches the table'); ok(not errs, f'{name}: no errors {errs[:2]}'); await c.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
