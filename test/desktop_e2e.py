import asyncio, subprocess, time, json, os, shutil, urllib.request
from playwright.async_api import async_playwright
D='/tmp/altsave'; shutil.rmtree(D, ignore_errors=True); os.makedirs(D); open(D+'/save.json','w').write(json.dumps({'wallet': 5000}))
def start(): 
    p=subprocess.Popen(['../release/AltitudeCasino-linux','--no-window','--data',D,'--port','47321']); time.sleep(0.6); return p
URL='http://127.0.0.1:47321/'
async def main():
    srv=start()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':1600,'height':900}); pg=await ctx.new_page()
        ext=[]; errs=[]
        pg.on('request', lambda r: ext.append(r.url) if not r.url.startswith(('http://127.0.0.1','data:','blob:')) else None)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(800)
        fonts=await pg.evaluate("Promise.all(['700 20px Cinzel','600 16px Barlow','700 20px \"Barlow Condensed\"'].map(f=>document.fonts.load(f))).then(()=>['700 20px Cinzel','600 16px Barlow','700 20px \"Barlow Condensed\"'].map(f=>document.fonts.check(f)))")
        print('fonts loaded offline:', fonts)
        print('desktop flag:', await pg.evaluate("document.documentElement.classList.contains('desktop')"), '| quit button:', await pg.query_selector('#lquit') is not None)
        await pg.screenshot(path='/tmp/d_lobby.png')
        # buy chips, then play one solo blackjack round
        await pg.click('[data-stage="0"]'); await pg.wait_for_timeout(120); await pg.evaluate("i=>__casino.floor(i)", 'bj'); await pg.click('[data-play="bj"]'); await pg.wait_for_timeout(1300); await pg.fill('#bc-amt', '2000'); await pg.click('#bc-go'); await pg.wait_for_timeout(1500)
        await pg.evaluate("window.__casino.game.sel=100; window.__casino.game.addChip(2)"); await pg.wait_for_timeout(400)
        await pg.evaluate("window.__casino.game.press('deal')")
        for _ in range(60):
            await pg.wait_for_timeout(400)
            g=await pg.evaluate("({m:window.__casino.game.phase,b:window.__casino.game.pumping,t:!!(window.__casino.game.turn&&window.__casino.game.turn.pid===window.__casino.game.me)})")
            if g['b']: continue
            if g['m']=='insurance': await pg.evaluate("window.__casino.game.press('noins')")
            elif g['m']=='turn' and g['t']: await pg.evaluate("window.__casino.game.press(window.__casino.game.advice())")
            elif g['m'] in ('idle','betting'): break
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/d_table.png')
        bank=await pg.evaluate("window.__casino.game.myChips()")
        await pg.click('[data-k="lobby"]'); await pg.wait_for_timeout(1500)
        sv=json.load(open(D+'/save.json')); k='s.'+sv['saves']['active']+'.'; print('chips at table', bank, '| cash in save file after leaving', sv.get(k+'wallet'), '| chips', sv.get(k+'chips'), '| rounds saved', sv[k+'stats']['bj']['rounds'])
        # restart the launcher: progress must survive
        srv.kill(); srv.wait(); srv=start()
        pg2=await ctx.new_page(); await pg2.goto(URL); await pg2.wait_for_timeout(600)
        print('after restart lobby shows', await pg2.inner_text('.cage .money'))
        # bye -> exit
        await pg2.close(); await pg.close()
        t=time.time()
        for _ in range(30):
            if srv.poll() is not None: break
            time.sleep(0.5)
        print('launcher exited after window closed:', srv.poll() is not None, f'({time.time()-t:.1f}s)')
        print('external requests:', ext or 'none'); print('errors:', errs or 'none')
        await b.close()
    if srv.poll() is None: srv.kill()
asyncio.run(main())
