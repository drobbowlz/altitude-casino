"""Friends through a real local server: two players add each other by code, see each other online and at a table,
invite and join, then remove. Also checks the top-right dropdown opens the Bank and Friends."""
import asyncio, subprocess, time, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = (ROOT / 'dist/index.html').as_uri()
fails = 0
def ok(c, m):
    global fails
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: fails += 1

async def main():
    srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': '8798', 'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    time.sleep(0.8); errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            pages = []
            for i, name in enumerate(['Danny', 'Maya']):
                ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
                await ctx.add_init_script(f"if (!localStorage.getItem('altcasino.saves')) {{ localStorage.setItem('altcasino.settings', JSON.stringify({{server:'ws://127.0.0.1:8798/ws', speed:0.6, mode:'join'}})); localStorage.setItem('altcasino.wallet', '5000'); localStorage.setItem('altcasino.profile', JSON.stringify({{pid:'p{name.lower()}0000000000', secret:'{name}-secret-secret-secret', name:'{name}', avatar:{{c:{i+1}, i:{i*2}}}}})); }}")
                pg = await ctx.new_page(); pg.on('pageerror', lambda e, n=name: errs.append(f'{n}: {e}'))
                await pg.goto(URL); await pg.wait_for_timeout(1500); pages.append(pg)
            d, m = pages
            # the dropdown
            await d.click('#lmenu'); await d.wait_for_timeout(300)
            ok(await d.query_selector('#ddmenu .dd-t[data-dd="friends"]') is not None and await d.query_selector('#atm') is not None, 'the top-right menu opens with Friends, Bank and the rest')
            await d.click('#atm'); await d.wait_for_timeout(300); ok(await d.query_selector('#modal:not(.hidden)') is not None, 'Bank opens from the menu')
            await d.click('[data-x]'); await d.wait_for_timeout(200)
            # Maya adds Danny by his code
            code = await d.evaluate("document.querySelector('#lmenu').click(), document.querySelector('#ddcode b').textContent"); await d.click('#lmenu')
            ok(len(code) == 9 and code[4] == '-', f'Danny’s friend code is shown ({code})')
            await m.click('#lfr'); await m.wait_for_timeout(400); await m.fill('#frcode', code.lower()); await m.click('#frsend'); await m.wait_for_timeout(700)
            ok(await d.query_selector('.frt:not(.lgcard) .btn-g') is not None, 'Danny gets the request as a card')
            ok(await d.inner_text('#lfr .frn') == '1', 'and a badge on Friends')
            await d.click('.frt:not(.lgcard) .btn-g'); await d.wait_for_timeout(800)
            await d.click('#lfr'); await d.wait_for_timeout(400)
            ok('Maya' in await d.inner_text('#frpanel') and await d.query_selector('#frpanel .frw.on') is not None, 'Danny sees Maya online')
            ok(await m.query_selector('#frpanel .frw.on') is not None, 'Maya sees Danny online')
            # Danny opens a private table; Maya sees it and joins from her list
            await d.click('.frclose'); await d.wait_for_timeout(300)
            await d.click('[data-mode="multi"]'); await d.wait_for_timeout(300); await d.evaluate("i=>__casino.floor(i)", 'bj'); await d.click('[data-play="bj"]'); await d.wait_for_timeout(200)
            pub = await d.query_selector('[data-seg="pub"] [data-v="0"]')
            if pub: await pub.click()
            await d.click('#hs-go'); await d.wait_for_timeout(1300); await d.fill('#bc-amt', '500'); await d.click('#bc-go'); await d.wait_for_timeout(1200)
            await m.wait_for_timeout(500); txt = await m.inner_text('#frpanel')
            ok('Blackjack' in txt and await m.query_selector('#frpanel [data-fj]') is not None, f'Maya sees Danny at his table with a Join button')
            # Danny invites from the table menu
            await d.evaluate("__casino.openFriends()"); await d.wait_for_timeout(500)
            await d.click('#frpanel [data-fi]'); await d.wait_for_timeout(700)
            ok(await m.query_selector('#frinv [data-j]') is not None, 'Maya gets Danny’s invite')
            await m.click('#frinv [data-j]'); await m.wait_for_timeout(1800)
            ok(await m.evaluate("!!window.__casino.game && window.__casino.game.t.id") == await d.evaluate("window.__casino.game.t.id"), 'Maya joins Danny’s table from the invite')
            await d.wait_for_timeout(500); ok('At your table' in await d.inner_text('#frpanel'), 'Danny’s list shows Maya at his table')
            # removing
            await d.click('#frpanel [data-fx]'); await d.click('#frpanel [data-fx]'); await d.wait_for_timeout(600)
            ok(await d.evaluate("__casino.Friends.data().list.length") == 0 and await m.evaluate("__casino.Friends.data().list.length") == 0, 'removing a friend removes both sides')
            await b.close()
    finally:
        srv.kill()
    ok(not errs, f'page errors: {errs or "none"}')
    print(f'{fails} FAILED' if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
asyncio.run(main())
