"""Poker in the browser (1.17): Danny opens a $1/$2 table on a desktop with three of the casino's regulars, Maya joins
from a phone. Both play real hands by clicking the buttons. Checks: nobody's screen ever receives another player's hole
cards (until they're shown), the buttons are on screen and uncovered on a phone, chips added at the table arrive,
leaving mid-hand folds and brings the stack back to the lobby, and every dollar is accounted for.
   python3 test/poker_ui.py [seconds of play, default 150]"""
import asyncio, pathlib, subprocess, sys, time, random
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; PORT = 8818; URL = f'http://localhost:{PORT}/'
PLAY = int(sys.argv[1]) if len(sys.argv) > 1 else 150
fails = 0
def ok(c, msg):
    global fails
    print(('PASS ' if c else 'FAIL ') + msg)
    if not c: fails += 1
HOOK = """(() => { const N = window.__casino.Net, o = N.onMsg.bind(N); window.__leaks = []; window.__left = [];
  N.onMsg = (m, c) => { try { if (m.t === 'ev') for (const e of m.evs) { if (e.t === 'hole' && e.cards) { const v = window.__casino.game; const me = v && v.mySeat ? v.mySeat() : -1; if (e.seat !== me) window.__leaks.push(e); } } if (m.t === 'left') window.__left.push(m.chips); } catch (x) {} return o(m, c); }; })()"""
async def player(b, w, h, name, cash):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 900, is_mobile=w < h)
    pg = await ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.add_init_script("if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', 1); localStorage.setItem('altcasino.wallet', '%s'); localStorage.setItem('altcasino.settings', JSON.stringify({ sound: false })); localStorage.setItem('altcasino.profile', JSON.stringify({ name: '%s', avatar: { c: 2, i: 5 } })); }" % (cash, name))
    await pg.goto(URL); await pg.wait_for_function("window.__casino.Net.status === 'online'", timeout=20000)
    if await pg.locator('#modal:not(.hidden)').count(): await pg.keyboard.press('Escape')
    await pg.evaluate(HOOK); return pg
money = "(() => { const m = window.__casino.money(); return Math.round((m.cash + m.chips + (m.escrow ? m.escrow.amount : 0)) * 100) / 100; })()"
async def autoplay(pg, rnd):
    if await pg.evaluate("!!window.__casino.game && !(window.__casino.game.myChips() > 0) && !window.__casino.game.inHand()"): # busted: buy back in
        if not await pg.locator('#pkbuy').count(): await pg.evaluate("window.__casino.game.addChips(true)"); await pg.wait_for_timeout(300)
        if await pg.locator('#pkbuy').count(): await pg.locator('#pkbuy').fill('100'); await pg.locator('#pkbuygo').click(); await pg.wait_for_timeout(300)
        return False
    if not await pg.evaluate("!!window.__casino.game && window.__casino.game.myTurn && window.__casino.game.myTurn()"): return False
    r = rnd.random()
    sel = '.pkb.fold' if r < .15 else '.pkb.raise' if r > .85 else '.pkb.call'
    if not await pg.locator(sel).count(): sel = '.pkb.call'
    if sel == '.pkb.fold' and await pg.evaluate("document.querySelector('.pkb.call') && /Check/i.test(document.querySelector('.pkb.call').textContent)"): sel = '.pkb.call'
    if sel == '.pkb.raise': await pg.evaluate("document.querySelector('[data-k=\"s-.5\"]') && document.querySelector('[data-k=\"s-.5\"]').click()")
    await pg.locator(sel).first.click(); return True
async def main():
    subprocess.run(['pkill', '-f', f'PORT={PORT}']); srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/bin:/bin:/usr/local/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    rnd = random.Random(5)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            d = await player(b, 1440, 900, 'Danny', 5000); m = await player(b, 390, 844, 'Maya', 3000)
            d0, m0 = await d.evaluate(money), await m.evaluate(money)
            # Danny opens a table
            await d.click('[data-stage="0"]'); await d.wait_for_timeout(200); await d.evaluate("i=>__casino.floor(i)", 'poker'); await d.evaluate("document.querySelector('[data-play=\"poker\"]').click()"); await d.wait_for_timeout(500)
            await d.evaluate("document.querySelector('.sheet details.adv').open = true"); await d.locator('#pbots').fill('3'); await d.locator('#pbuy').fill('200'); await d.locator('#pgo').click()
            await d.wait_for_function("window.__casino.game && window.__casino.game.game === 'poker'", timeout=15000)
            ok(await d.evaluate("window.__casino.game.myChips()") == 200, 'Danny sits down with a $200 buy-in')
            ok(abs(await d.evaluate(money) - d0) < .005, "his buy-in is held for him (cash + chips + at the table = before)")
            # Maya finds it in the list and joins
            await m.tap('[data-mode="join"]'); await m.wait_for_timeout(1500)
            ok(await m.locator('[data-join]').count() >= 1, 'Maya sees the table in the list of live tables')
            await m.locator('[data-join]').first.tap(); await m.wait_for_timeout(300); await m.locator('#pjb').fill('150'); await m.locator('#pjgo').tap()
            await m.wait_for_function("window.__casino.game && window.__casino.game.game === 'poker'", timeout=15000)
            ok(await m.evaluate("window.__casino.game.myChips()") == 150, 'Maya joins with $150')
            for _ in range(40):
                if await d.evaluate("window.__casino.game.seats.filter(s => s && s.bot).length >= 3"): break
                await d.wait_for_timeout(500)
            bots = await d.evaluate("window.__casino.game.seats.filter(s => s && s.bot).length")
            ok(bots == 3, f'three of the casino\'s regulars sit down ({bots})')
            # play
            t0 = time.time(); turns = {'d': 0, 'm': 0}; checked = False; added = False
            while time.time() - t0 < PLAY:
                for k, pg in (('d', d), ('m', m)):
                    if await pg.evaluate("!!window.__casino.game && window.__casino.game.myTurn()") and k == 'm' and not checked:
                        checked = True
                        for sel in ('.pkb.fold', '.pkb.call'):
                            v = await pg.evaluate("""s => { const e = document.querySelector(s); if (!e) return 'missing'; const r = e.getBoundingClientRect(); if (r.bottom > innerHeight || r.right > innerWidth || r.left < 0) return 'off screen';
                              const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (h === e || e.contains(h)) ? 'ok' : 'covered by ' + (h && h.className); }""", sel)
                            ok(v == 'ok', f'on the phone, {sel} is on screen and uncovered ({v})')
                        sz = await pg.evaluate("(() => { const r = document.querySelector('.pkb.call').getBoundingClientRect(); return [r.width, r.height]; })()"); ok(sz[0] >= 90 and sz[1] >= 48, f'phone buttons are big enough to tap ({sz})')
                    if await autoplay(pg, rnd): turns[k] += 1
                if not added and time.time() - t0 > PLAY / 3 and await m.evaluate("window.__casino.game.myChips() < 290 && !window.__casino.game.inRound()"):
                    s0 = await m.evaluate("window.__casino.game.myChips()"); c0 = await m.evaluate(money)
                    await m.evaluate("window.__casino.game.addChips(false)"); await m.wait_for_timeout(300)
                    await m.locator('#pkbuy').fill('10'); await m.locator('#pkbuygo').tap(); await m.wait_for_timeout(700)
                    c1 = await m.evaluate(money); s1 = await m.evaluate("(() => { const g = window.__casino.game, s = g.seats[g.mySeat()]; return s.stack + (s.rebuy || 0); })()")
                    ok(abs(c1 - c0) < .005, f'adding $10 at the table moves it from the tray to the table, nothing more ({c0} → {c1})')
                    ok(abs(s1 - s0 - 10) < .005 or await m.evaluate("window.__casino.game.inRound()"), f'the $10 reaches the stack ({s0} → {s1})'); added = True
                await d.wait_for_timeout(400)
            hands = await d.evaluate("window.__casino.game.hist.length")
            ok(hands >= 3, f'{hands} hands played; Danny acted {turns["d"]} times, Maya {turns["m"]}')
            ok(await d.evaluate("window.__leaks.length") == 0 and await m.evaluate("window.__leaks.length") == 0, 'neither screen ever received anyone else\'s hole cards')
            nd = await d.evaluate("window.__casino.game.hist[0].n"); nm = await m.evaluate("window.__casino.game.hist[0].n")
            ok(abs(nd - nm) <= 1, f'both see the same hands (#{nd} / #{nm})')
            ok(await d.evaluate("(window.__casino.stats().poker || {}).hands > 0"), 'hands are counted in your stats')
            # Danny leaves in the middle of a hand
            for _ in range(80):
                if await d.evaluate("window.__casino.game.inHand() && window.__casino.game.hand.street >= 1"): break
                await autoplay(m, rnd); await d.wait_for_timeout(500)
            before = await d.evaluate("(() => { const x = window.__casino.money(); return Math.round((x.cash + x.chips) * 100) / 100; })()"); hs = await d.evaluate("window.__casino.game.startStack != null ? window.__casino.game.startStack : window.__casino.game.myChips()")
            inhand = await d.evaluate("window.__casino.game.inHand()")
            await d.locator('.pkbar [data-k="leave"]').click(); await d.wait_for_timeout(250)
            if inhand: ok(await d.evaluate("!!window.__casino.game && /Leave again/.test(document.querySelector('#toast').textContent)"), 'in a hand, Leave asks once more before folding')
            won = inhand and not await d.evaluate("!!window.__casino.game && window.__casino.game.inHand()")  # everyone else folded in between: he takes the pot with him
            await d.evaluate("const b = document.querySelector('.pkbar [data-k=\"leave\"]'); b && b.click()")
            await d.wait_for_function("!window.__casino.game", timeout=15000); await d.wait_for_timeout(600)
            left = await d.evaluate("window.__left[0]"); after = await d.evaluate(money)
            ok(left is not None and abs(after - (before + left)) < .005 and (left <= hs + .005 or won or left > hs and await d.evaluate("(window.__casino.stats().poker || {}).won > 0")), f'Danny {"folds, " if inhand else ""}leaves and brings ${left} back to the lobby (cash + chips {before} → {after}; ${hs} before the hand)')
            ok(await d.evaluate("!window.__casino.money().escrow"), 'nothing is left held at the table')
            # Maya leaves between hands
            for _ in range(80):
                if not await m.evaluate("window.__casino.game.inHand()"): break
                await autoplay(m, rnd); await m.wait_for_timeout(500)
            mb = await m.evaluate("window.__casino.game.myChips()"); mc = await m.evaluate("(() => { const x = window.__casino.money(); return Math.round((x.cash + x.chips) * 100) / 100; })()")
            if await m.locator('#modal:not(.hidden)').count(): print('   a window was open for Maya:', (await m.locator('#modal').inner_text())[:80].replace('\n', ' | ')); await m.evaluate("document.querySelector('#modal [data-x]').click()")  # she ran out of chips: the table offers to add some
            await m.locator('.pkbar [data-k="leave"]').tap(); await m.wait_for_function("!window.__casino.game", timeout=15000); await m.wait_for_timeout(600)
            ma = await m.evaluate(money)
            ok(abs(ma - (mc + mb)) < .005, f'Maya leaves between hands with her ${mb} stack: cash + chips {mc} → {ma}')
            ok(not d.errs and not m.errs, f'no page errors {d.errs[:2]} {m.errs[:2]}')
            await b.close()
    finally: srv.kill()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
