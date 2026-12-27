"""What happens to your chips when the casino server goes away mid-game (an update redeploys it, or it crashes):
  1. The server restarts while two players sit at a table: both are sent back to the lobby with every chip they had before
     the hand, and nothing is left in escrow.
  2. The server is down and a player presses Leave: they leave at once with their chips (no waiting on a dead server).
  3. A player closes the game at a table while the server is down, then opens it again: the chips are shown in the lobby
     and come back as soon as the server answers.
Also: online, a hand waits for every player's Ready, and a sit-out works.   python3 test/server_loss.py"""
import asyncio, pathlib, subprocess, time, sys, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; URL = ROOT.joinpath('dist/index.html').as_uri()
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)
def server(): return subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': '8798', 'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
G = "window.__casino.game"

async def worth(pg): m = await pg.evaluate("window.__casino.money()"); return round(m['cash'] + m['chips'], 2), m['escrow']

async def main():
    srv = server(); time.sleep(0.8); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pages = []
        for name in ('Danny', 'Maya'):
            ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
            await ctx.add_init_script(f"if (!localStorage.getItem('altcasino.saves')) {{ localStorage.setItem('altcasino.settings', JSON.stringify({{server:'ws://127.0.0.1:8798/ws', speed:0.5, mode:'join'}})); localStorage.setItem('altcasino.wallet', '5000'); localStorage.setItem('altcasino.profile', JSON.stringify({{pid:'p{name.lower()}000000000000', secret:'s{name.lower()}-secret-secret-secret', name:'{name}'}})); }}")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e, n=name: errs.append(f'{n}: {e}'))
            await pg.goto(URL); await pg.wait_for_timeout(1500); pages.append((name, ctx, pg))
        (_, _, d), (_, mctx, m) = pages
        start = {n: (await worth(pg))[0] for n, _, pg in pages}
        await d.click('[data-mode="multi"]'); await d.wait_for_timeout(300); await d.evaluate("i=>__casino.floor(i)", 'rou'); await d.click('[data-play="rou"]'); await d.wait_for_timeout(200)
        await d.click('#hs-go'); await d.wait_for_timeout(1300); await d.fill('#bc-amt', '1000'); await d.click('#bc-go'); await d.wait_for_timeout(1500)
        code = await d.evaluate(f'{G}.t.code')
        await m.fill('#jcode', code); await m.click('#jjoin'); await m.wait_for_timeout(1500); await m.fill('#bc-amt', '800'); await m.click('#bc-go'); await m.wait_for_timeout(1500)

        # --- everyone must be ready ---
        await d.evaluate(f"(() => {{ const g = {G}; g.sel = 25; g.place('red'); g.press('spin'); }})()"); await d.wait_for_timeout(1200)
        ok(not await d.evaluate(f'{G}.inRound()'), 'Danny is Ready but Maya isn’t: the wheel waits')
        lbl = await d.evaluate(f"{G}.btns.spin ? {G}.btns.spin.textContent : ''"); ok('Ready ✓' in lbl and 'Maya' in lbl, f'Danny’s button says who he’s waiting for ({lbl})')
        rd = await m.evaluate("[...document.querySelectorAll('.plate.rdy')].length"); ok(rd == 1, 'Maya sees Danny marked Ready')
        so = await m.evaluate(f"!!{G}.btns._sitout"); ok(so, 'Maya, with no bets, is offered Sit out')
        await m.evaluate(f"{G}.sitOut()")
        for _ in range(40):
            await d.wait_for_timeout(250)
            if await d.evaluate(f'{G}.inRound()'): break
        ok(await d.evaluate(f'{G}.inRound() || {G}.pumping'), 'Maya sits out: the wheel spins')
        for _ in range(80):
            await d.wait_for_timeout(250)
            if not await d.evaluate(f'{G}.inRound() || {G}.pumping'): break
        await d.wait_for_timeout(800)
        # both bet and are ready, then the server dies mid-spin
        held = {}
        for n, _, pg in pages:
            held[n] = await pg.evaluate(f'{G}.myChips()'); start[n] = round((await worth(pg))[0] + held[n], 2)  # what you own just before the spin
            await pg.evaluate(f"(() => {{ const g = {G}; g.sel = 25; g.place('black'); g.place('n:17'); g.press('spin'); }})()")
        for _ in range(30):
            await d.wait_for_timeout(200)
            if await d.evaluate(f'{G}.inRound()'): break
        if not await d.evaluate(f'{G}.inRound()'): print('   debug:', await d.evaluate(f"JSON.stringify({{ph: {G}.phase, rd: {G}.readySet, bets: {G}.srvBets}})"), await m.evaluate("document.querySelector('#toast').textContent"))
        ok(await d.evaluate(f'{G}.inRound()'), 'both Ready: the hand starts')
        srv.kill(); srv.wait(); time.sleep(0.5); srv = server(); time.sleep(1.2)   # the update redeploys the server
        for _ in range(60):
            await d.wait_for_timeout(500)
            if not await d.evaluate(f'!!{G}') and not await m.evaluate(f'!!{G}'): break
        for n, _, pg in pages:
            at, es = await worth(pg)
            ok(not await pg.evaluate(f'!!{G}'), f'{n}: back in the lobby after the server restarted')
            ok(abs(at - start[n]) < 0.01 and es is None, f'{n}: every chip came back ({at} of {start[n]}; the spin in progress was called off), nothing left in escrow')

        # --- server down: Leave works anyway ---
        await d.click('[data-mode="multi"]'); await d.wait_for_timeout(300); await d.evaluate("i=>__casino.floor(i)", 'pgp'); await d.click('[data-play="pgp"]'); await d.wait_for_timeout(200)
        await d.click('#hs-go'); await d.wait_for_timeout(1500)
        if await d.locator('#bc-amt').count(): await d.fill('#bc-amt', '500'); await d.click('#bc-go'); await d.wait_for_timeout(1500)
        w0 = (await worth(d))[0] + (await d.evaluate(f'{G}.myChips()'))
        srv.kill(); srv.wait(); await d.wait_for_timeout(1500)
        await d.click('[data-k="lobby"]'); await d.wait_for_timeout(1200)
        at, es = await worth(d)
        ok(not await d.evaluate(f'!!{G}') and abs(at - w0) < 0.01 and es is None, f'server down: Danny leaves at once with his chips ({at} of {w0})')

        # --- close the game at a table while the server is down, reopen later ---
        srv = server(); time.sleep(1.2)
        await m.wait_for_timeout(3000)
        await m.click('[data-mode="multi"]'); await m.wait_for_timeout(300); await m.evaluate("i=>__casino.floor(i)", 'tcp'); await m.click('[data-play="tcp"]'); await m.wait_for_timeout(200)
        await m.click('#hs-go'); await m.wait_for_timeout(1500)
        if await m.locator('#bc-amt').count(): await m.fill('#bc-amt', '400'); await m.click('#bc-go'); await m.wait_for_timeout(1500)
        mw = (await worth(m))[0] + (await m.evaluate(f'{G}.myChips()'))
        srv.kill(); srv.wait(); await m.wait_for_timeout(800)
        st = await m.evaluate("localStorage.getItem(Object.keys(localStorage).find(k => k.endsWith('.escrow')))")
        ok(st and json.loads(st)['amount'] > 0, f'the chips at the table are saved the moment you sit ({st})')
        await m.wait_for_timeout(5000); await m.close(); m = await mctx.new_page(); await m.goto(URL); await m.wait_for_timeout(3500)  # the browser writes a file page's storage a few seconds late
        txt = await m.inner_text('.sm-nav')  # 2.0: the main menu's top bar
        ok('at a table' in txt.lower(), 'reopened with the server down: the lobby shows the chips still at the table')
        srv = server(); time.sleep(1.0)
        for _ in range(40):
            await m.wait_for_timeout(500)
            if (await worth(m))[1] is None: break
        at, es = await worth(m)
        ok(es is None and abs(at - mw) < 0.01, f'the server answers: the chips are back ({at} of {mw})')
        ok(not errs, 'page errors: ' + ('none' if not errs else '; '.join(errs[:3])))
        await b.close()
    srv.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
