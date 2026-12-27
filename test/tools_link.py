"""The playtest website hides its Test tools unless the secret #tools=<code> link turned them on in that browser.
The real code is read from /home/claude/toolscode.txt or TOOLS_CODE; without it that part is skipped."""
import asyncio, os, pathlib, shutil, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8070; URL = f'http://localhost:{PORT}/'; fails = 0
cf = pathlib.Path('/home/claude/toolscode.txt'); code = os.environ.get('TOOLS_CODE') or (cf.read_text().strip() if cf.exists() else '')
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)
async def main():
    srv = subprocess.Popen([shutil.which('node'), 'server/server.js'], cwd=ROOT, env=dict(os.environ, PORT=str(PORT), PLAYTEST='1'), stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.3)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 1280, 'height': 800}); await ctx.add_init_script("if (!localStorage.getItem('altcasino.saves')) localStorage.setItem('altcasino.wallet', '5000')"); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            n = lambda: pg.locator('#testbtn').count()
            await pg.goto(URL); await pg.wait_for_timeout(2000); ok(await n() == 0, 'players see no Test tools'); bg = lambda: pg.evaluate("(() => { __casino.goMenu('play'); return document.querySelectorAll('[data-play=\"bingo\"]').length; })()"); ok(await bg() == 1, 'and everyone sees Summit Bingo'); await pg.click('[data-play="bingo"]'); await pg.wait_for_timeout(900); ok(await pg.locator('.bgdesk').count() == 1 and 'Tools' not in await pg.evaluate("[...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.textContent.trim()).join('|')"), 'whose hall opens without a Tools button'); await pg.goto(URL); await pg.wait_for_timeout(1200)
            for _ in range(20):
                if await pg.evaluate("window.__casino.Net.status") == 'online': break
                await pg.wait_for_timeout(250)
            ok(await pg.evaluate("window.__casino.Net.status") == 'online', 'the page connects to its own server')
            await pg.goto(URL + '#tools=wrong'); await pg.wait_for_timeout(1000); ok(await n() == 0 and '#tools' not in pg.url, 'a wrong code does nothing')
            if code:
                await pg.goto(URL + '#tools=' + code); await pg.wait_for_timeout(1000); ok(await n() == 1 and '#tools' not in pg.url, 'the secret link turns them on'); ok(await bg() == 1, 'bingo is still there'); await pg.click('[data-play="bingo"]'); await pg.wait_for_timeout(700); ok(await pg.locator('.bgdesk').count() == 1, 'which opens the hall')
                await pg.reload(); await pg.wait_for_timeout(1500); ok(await n() == 1, 'and they stay on')
                await pg.goto(URL + '#tools=off'); await pg.wait_for_timeout(1000); await pg.reload(); await pg.wait_for_timeout(1500); ok(await n() == 0, '#tools=off turns them off')
            else: print('(no code: the real link was not checked)')
            ok(not errs, f'no page errors {errs[:3]}'); await b.close()
    finally: srv.terminate()
    print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
