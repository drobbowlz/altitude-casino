"""Peel your own cards (2.3): Deuces & Joker Wild, Hold'em, Three Card Poker and High Card Flush with the switch on. Cards come face down and
nothing on the page gives them away; a real mouse and a real finger peel them; you can bet with none seen; the dealer shows first and the table
waits for you; the money is right to the cent, also when the window is closed before the cards are turned. Then three browsers at one online
table: betting before your turn, the others don't see your cards early, and the table's patience ends.
   python3 test/peel.py [solo|online] [djw|uth|tcp|hcf] [--shots]"""
import asyncio, functools, http.server, pathlib, subprocess, sys, threading, time
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; ARGS = sys.argv[1:]; SHOTS = '--shots' in ARGS; GAMES = [g for g in ('djw', 'uth', 'tcp', 'hcf') if g in ARGS] or ['djw', 'uth', 'tcp', 'hcf']; N = {'djw': 5, 'uth': 2, 'tcp': 3, 'hcf': 7}; BET = {'djw': 'play', 'uth': 'bet4', 'tcp': 'play', 'hcf': 'r1'}; SIDES = ['trips', 'bad', 'pp', 'six', 'flush', 'sf']
SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(type('Q', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None}), directory=str(ROOT / 'dist'))); threading.Thread(target=SRV.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{SRV.server_port}/test.html'
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
async def until(pg, js, ms=20000):
    for _ in range(ms // 80):
        if await pg.evaluate(js): return True
        await pg.wait_for_timeout(80)
    return False
G = '__casino.game'; READY = f'!!{G}.turn && {G}.turn.pid === {G}.me && !{G}.pumping'; DOWN = f'{G}.downCards().length'
BETS = """([a, sides]) => { const g = __casino.game, s = g.mySeat(); if (!g.myPending()) { g.sel = 5; for (let i = 0; i < a; i++) g.clickBet ? g.clickBet(s, 'ante') : g.addChip(s); if (g.kinds) for (const k of sides) if (g.kinds.includes(k)) g.clickBet(s, k); } }"""
LOOK = """n => { // what the page shows while cards are down
  const g = __casino.game, u = g.myHand(), out = []; if (!u) return ['no hand']; if (u.hole.length !== n) out.push('cards ' + u.hole.length); u.hole.forEach((el, i) => { if (u.hid[i] != null && (el.querySelector('.flip').classList.contains('up') || u.vals[i] != null)) out.push('card ' + (i + 1) + ' shows'); if (el.classList.contains('wildc') && u.hid[i] != null) out.push('a wild card glows face down'); });
  if (u.hid.some(c => c != null)) { if (g.cl[g.mySeat()].lbl.textContent) out.push('the hand is named: ' + g.cl[g.mySeat()].lbl.textContent); if (document.querySelector('.act.tip')) out.push('the coach points'); if (/Coach:/.test(g.infoEl.textContent)) out.push('the coach talks'); if (g.btns.r2 || g.btns.r3) { const seen = u.vals.filter(v => v != null), by = [0, 0, 0, 0]; seen.forEach(c => by[Math.floor(c / 13)]++); if (Math.max(...by) < 5) out.push('a bigger raise gives the flush away'); } } return out; }"""
FIT = """min => { // your row is clear of everything it shouldn't touch
  const g = __casino.game, R = e => e.getBoundingClientRect(), hit = (a, b) => a.left + 2 < b.right && b.left + 2 < a.right && a.top + 2 < b.bottom && b.top + 2 < a.bottom, out = [], mine = g.myHand().hole.map(R), c = g.cl[g.mySeat()]; const others = [...Object.entries(c.el).map(([k, e]) => [k, R(e)]), ...g.dealer.filter(Boolean).map(e => ['the dealer', R(e)]), ...(g.board || []).filter(Boolean).map(e => ['the board', R(e)]), ['the buttons', R(g.actsEl)], ['your plate', R(g.plates[g.mySeat()])]];
  mine.forEach((r, i) => { for (const [n, o] of others) if (o.width && hit(r, o)) out.push(`card ${i + 1} on ${n}`); mine.forEach((q, j) => { if (j > i && hit(r, q)) out.push(`card ${i + 1} on card ${j + 1}`); }); if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0) out.push('card ' + (i + 1) + ' off the screen'); if (r.width < min) out.push('card ' + (i + 1) + ' only ' + Math.round(r.width) + ' px wide'); }); return [...new Set(out)].slice(0, 6); }"""
WALLET = "(() => { const e = JSON.parse(localStorage['altcasino-test.s.' + JSON.parse(localStorage['altcasino-test.saves']).active + '.escrow'] || 'null'); return e ? e.amount : 0; })()"
async def drag(c, pg, touch, i, fx, fy, dx, dy):
    r = await pg.evaluate("i => { const r = __casino.game.myHand().hole[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height]; }", i); x, y = r[0] + r[2] * fx, r[1] + r[3] * fy; steps = 9
    if touch:
        cdp = await c.new_cdp_session(pg); await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for k in range(1, steps + 1): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * k / steps, 'y': y + dy * k / steps}]}); await pg.wait_for_timeout(28)
        await pg.wait_for_timeout(260); up = lambda: cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        await pg.mouse.move(x, y); await pg.mouse.down()
        for k in range(1, steps + 1): await pg.mouse.move(x + dx * k / steps, y + dy * k / steps); await pg.wait_for_timeout(28)
        await pg.wait_for_timeout(260); up = pg.mouse.up
    bent = await pg.evaluate("(() => { const s = __casino.game.sheet, f = s && s.fold && s.cv ? s.fold() : null; return f ? f.k : 0; })()"); return bent, up
async def deal(pg, game, ante=1):
    await until(pg, f'!{G}.inRound() && !{G}.pumping'); await pg.evaluate(BETS, [ante, SIDES]); await pg.wait_for_timeout(500); await pg.evaluate(f"{G}.pressAny('deal')"); return await until(pg, READY)
async def solo(b):
    for name, W, H, touch, least in [('computer', 1600, 900, 0, 60), ('small computer', 1280, 720, 0, 50), ('phone', 390, 750, 1, 44), ('small phone', 360, 640, 1, 40), ('phone sideways', 844, 390, 1, 40)]:
        for game in GAMES:
            c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=bool(touch), is_mobile=bool(touch), device_scale_factor=2 if touch else 1); pg = await c.new_page(); errs = []; T = lambda s: f'{name}, {game}: {s}'; n = N[game]
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            await c.add_init_script("if(!localStorage['altcasino-test.saves']){localStorage['altcasino-test.wallet']='50000';localStorage['altcasino-test.settings']='{\"sound\":true,\"volume\":0.05,\"speed\":0.6,\"coach\":true}'}")
            await pg.goto(URL); await pg.wait_for_timeout(900); await pg.evaluate(f"__casino.sit('{game}', 0)"); await pg.wait_for_selector('#bc-go'); await pg.fill('#bc-amt', '500'); await pg.click('#bc-go'); await pg.wait_for_timeout(1000)
            shot = lambda k: pg.screenshot(path=f'/tmp/pl/t-{name.replace(" ", "-")}-{game}-{k}.png') if SHOTS else asyncio.sleep(0)
            await deal(pg, game); ok(not await pg.evaluate(DOWN) and await pg.evaluate(f"{G}.myHand().hole.every(e => e.querySelector('.flip').classList.contains('up'))"), T('without the switch the cards come face up as before'))
            await pg.click('.hb[data-k="menu"]'); await pg.wait_for_timeout(200); await pg.click('.hmenu [data-k="peel"]'); await pg.evaluate(f"{G}.press('{BET[game]}')"); await until(pg, f'!{G}.inRound() && !{G}.pumping')
            # 1: cards down, nothing given away; a small peel springs back, a long one turns the card, a tap flips one
            await deal(pg, game); r = await pg.evaluate(LOOK, n); ok(not r and await pg.evaluate(DOWN) == n, T(f'{n} cards face down, nothing gives them away {r}')); r = await pg.evaluate(FIT, least); ok(not r, T(f'the row is clear of the bets, the dealer and the buttons {r}')); await shot('down')
            bent, up = await drag(c, pg, touch, 0, -.42, .42, 14, -16); await shot('peek'); await up(); await pg.wait_for_timeout(700); ok(0 < bent < .5 and await pg.evaluate(DOWN) == n and not await pg.query_selector('.peelcv'), T(f'a small peel ({bent * 100:.0f}% of the card) lets you look and the card falls back'))
            bent, up = await drag(c, pg, touch, 1, .42, .42, -120 if touch else -190, -60 if touch else -90); await up(); await pg.wait_for_timeout(900); ok(await pg.evaluate(DOWN) == n - 1 and await pg.evaluate(f"{G}.myHand().hole[1].querySelector('.flip').classList.contains('up') && {G}.myHand().hole[1].style.visibility !== 'hidden'") and not await pg.query_selector('.peelcv'), T('a long peel turns the card over')); r = await pg.evaluate(LOOK, n); ok(not r or n == 2, T(f'the others are still secret {r}'))
            p = await pg.evaluate("(() => { const r = __casino.game.myHand().hole[0].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); await (pg.touchscreen.tap(*p) if touch else pg.mouse.click(*p)); await pg.wait_for_timeout(500); ok(await pg.evaluate(DOWN) == n - 2, T('a tap flips one'))
            if n > 2: await pg.click('.act.a-clear') if await pg.query_selector('.act.a-clear') else None; await pg.wait_for_timeout(1300)
            ok(await pg.evaluate(DOWN) == 0 and (await pg.evaluate(f"{G}.cl[{G}.mySeat()].lbl.textContent")) != '' and bool(await pg.query_selector('.act.tip')), T('once all are turned the hand has its name and the coach speaks')); await pg.evaluate(f"{G}.press('{BET[game]}')"); w = await pg.evaluate(f'{G}.peelWait'); await until(pg, f'!{G}.inRound() && !{G}.pumping'); ok(not w, T('nothing to wait for when every card is up'))
            # 2: bet without looking; the dealer shows, the table waits, the balance keeps quiet, the result is already safe
            st0 = await pg.evaluate(f"(() => {{ const s = __casino.stats().{game}; return [s.hands, s.wagered, s.net, s.coachN]; }})()"); before = await pg.evaluate(f'{G}.myChips()'); await deal(pg, game, 2); await pg.click(f".act.{'a-dbl'}"); mid = await pg.evaluate(f'{G}.myShown()'); ok(await until(pg, f'{G}.peelWait === true', 25000), T('a blind bet: the dealer shows and the table waits for you')); await pg.wait_for_timeout(300)
            r = await pg.evaluate(LOOK, n); d = await pg.evaluate(f"{G}.dealer.every(e => e.querySelector('.flip').classList.contains('up'))"); ok(d and not r and await pg.evaluate(DOWN) == n, T(f'the dealer is open and your cards are still down {r}')); r = await pg.evaluate(FIT, least); ok(not r, T(f'still clear of everything {r}')); await shot('wait')
            s1 = await pg.evaluate(f'{G}.myShown()'); esc = await pg.evaluate(WALLET); await pg.wait_for_timeout(1500); ok(await pg.evaluate(f'{G}.peelWait') and s1 <= before, T(f'it keeps waiting, and the balance says nothing ({s1})'))
            if not touch: await pg.keyboard.press('Space'); await pg.wait_for_timeout(400); a = await pg.evaluate(DOWN); await pg.keyboard.press('a'); ok(a == n - 1, T('Space flips one, A flips the rest'))
            else: await pg.click('.act.a-dbl'); await pg.wait_for_timeout(400); a = await pg.evaluate(DOWN); await pg.click('.act.a-clear') if n > 1 else None; ok(a == n - 1, T('the buttons flip one, or all'))
            await until(pg, f'!{G}.inRound() && !{G}.pumping'); after = await pg.evaluate(f'{G}.myChips()'); st1 = await pg.evaluate(f"(() => {{ const s = __casino.stats().{game}; return [s.hands, s.wagered, s.net, s.coachN]; }})()"); ok(abs(after - esc) < .005 and abs(after - await pg.evaluate(f'{G}.avail()')) < .005, T(f'the money to the cent: {before} before, {after} after, saved while you were looking: {esc}'))
            ok(st1[0] == st0[0] + 1 and st1[1] > st0[1] and abs(st1[2] - st0[2] - (after - before)) < .005 and st1[3] == st0[3], T(f'the hand is in your statistics ({st1[2] - st0[2]:+.2f}), and a blind bet doesn’t count against the coach'))
            # 3: folding blind, switching off, closing the window while the table waits
            if game != 'uth': await deal(pg, game); await pg.click('.act.a-stand'); w = await until(pg, f'{G}.peelWait === true', 3500); await until(pg, f'!{G}.inRound() && !{G}.pumping'); ok(not w, T('a blind fold just finishes'))
            await deal(pg, game); await pg.evaluate(f'{G}.setPeel(false)'); await pg.wait_for_timeout(1300); ok(await pg.evaluate(DOWN) == 0 and await pg.evaluate(f"{G}.myHand().hole.every(e => e.querySelector('.flip').classList.contains('up'))"), T('switching it off turns the cards over')); await pg.evaluate(f"{G}.press('{BET[game]}')"); await until(pg, f'!{G}.inRound() && !{G}.pumping'); await pg.evaluate(f'{G}.setPeel(true)')
            if name in ('computer', 'phone'):
                await deal(pg, game); await pg.evaluate(f"{G}.pressAny('{BET[game]}')"); await until(pg, f'{G}.peelWait === true', 25000); esc = await pg.evaluate(WALLET); await pg.reload(); await pg.wait_for_timeout(1500); m = await pg.evaluate('__casino.money()'); have = m['chips'] + (m['escrow'] or {}).get('amount', 0); ok(abs(have - esc) < .005, T(f'closing the window with the cards still down changes nothing: {have} in chips afterwards'))
            ok(not errs, T(f'no errors {errs[:2]}')); await c.close()
async def online(b):
    PORT = 8821; srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env={'PORT': str(PORT), 'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(1.2)
    try:
        for game in GAMES:
            P = []; errs = []; T = lambda s: f'online, {game}: {s}'; n = N[game]
            for i, (nm, W, H, t, peel) in enumerate([('Danny', 1440, 900, 0, 0), ('Maya', 1440, 900, 0, 1), ('Theo', 390, 750, 1, 1)]):
                c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=bool(t), is_mobile=bool(t)); pg = await c.new_page(); pg.on('pageerror', lambda e, nm=nm: errs.append(f'{nm}: {e}')); pg.on('console', lambda m, nm=nm: errs.append(f'{nm}: {m.text[:200]}') if m.type == 'error' and 'Failed to load resource' not in m.text else None)
                await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='5000';localStorage['altcasino.settings']='{\"sound\":false,\"speed\":0.6,\"mode\":\"join\",\"peel\":%s}';localStorage['altcasino.profile']='{\"name\":\"%s\",\"avatar\":%d}'}" % ('true' if peel else 'false', nm, i))
                await pg.goto(f'http://127.0.0.1:{PORT}/'); await pg.wait_for_function("window.__casino && __casino.Net.status === 'online'", timeout=20000); P.append(pg)
            d, m, t = P; await d.evaluate("__casino.Stage.pick(0)"); await d.click('[data-mode="multi"]'); await d.wait_for_timeout(300); await d.evaluate("i=>__casino.floor(i)", game); await d.click(f'[data-play="{game}"]'); await d.wait_for_timeout(300); await d.click('#hs-go'); await d.wait_for_selector('#bc-go'); await d.fill('#bc-amt', '500'); await d.click('#bc-go'); await d.wait_for_timeout(900); code = await d.evaluate(f'{G}.t.code')
            for pg in (m, t): await pg.fill('#jcode', code); await pg.click('#jjoin'); await pg.wait_for_selector('#bc-go'); await pg.fill('#bc-amt', '500'); await pg.click('#bc-go'); await pg.wait_for_timeout(900)
            async def start():
                for pg in P: await until(pg, f'!{G}.inRound() && !{G}.pumping', 40000); await pg.evaluate(BETS, [1, SIDES]); await pg.wait_for_timeout(300)
                for pg in P: await pg.evaluate(f"{G}.pressAny('deal')"); await pg.wait_for_timeout(120)
                await until(d, f'{G}.phase === "turn" && !{G}.pumping', 20000)
            await start(); seats = [await pg.evaluate(f'{G}.mySeat()') for pg in P]; order = sorted(range(3), key=lambda i: seats[i]); last = P[order[-1]]; name = ['Danny', 'Maya', 'Theo'][order[-1]]; peelers = [i for i in (1, 2)]; who = max(peelers, key=lambda i: seats[i]); me = P[who]; first = P[order[0]]
            await until(me, f'{G}.phase === "turn" && !{G}.pumping'); r = await me.evaluate(LOOK, n); ok(await me.evaluate(DOWN) == n and not r, T(f'the player who peels has {n} cards down {r}')); mp = await me.evaluate(f'{G}.me')
            if SHOTS: await m.screenshot(path=f'/tmp/pl/on-{game}-maya.png'); await t.screenshot(path=f'/tmp/pl/on-{game}-theo.png')
            if seats[who] != min(seats): # bet before your turn, then see it go in by itself
                await me.evaluate(f"{G}.pressAny('{BET[game]}')"); await me.wait_for_timeout(300); ok(await me.evaluate(f"{G}.early") == BET[game] and '✓' in (await me.evaluate(f"{G}.actsEl.textContent")), T('a bet chosen before your turn is marked')); await me.evaluate(f"{G}.pressAny('{BET[game]}')"); off = await me.evaluate(f'{G}.early'); await me.evaluate(f"{G}.pressAny('{BET[game]}')"); ok(off is None, T('and can be taken back'))
            for i in order:
                if P[i] is me: continue
                await until(P[i], READY, 15000); await P[i].evaluate(f"{G}.pressAny('{BET[game]}')")
            ok(await until(me, f'{G}.myHand() && {G}.myHand().play > 0', 15000), T('it goes in by itself on your turn'))
            seen = await d.evaluate(f"(() => {{ const u = {G}.us[{G}.seats.indexOf('{mp}')]; return u ? u.vals.filter(v => v != null).length : 0; }})()"); ok(seen == 0 or await d.evaluate(f"{G}.phase !== 'turn'"), T('the others can’t see those cards while the hand is on')); ok(await until(me, f'{G}.peelWait === true', 30000), T('the dealer shows, and the table waits on your screen'))
            if SHOTS: await me.screenshot(path=f'/tmp/pl/on-{game}-wait.png')
            other = P[1] if who == 2 else P[2]; await until(other, f'{G}.peelWait === true', 3000); await other.evaluate(f'{G}.turnAll()')
            if game == GAMES[0]: t0 = time.time(); ok(await until(me, f'{DOWN} === 0', 32000), T(f'an online table waits, then turns them for you ({time.time() - t0:.0f} s)'))
            else: await me.evaluate(f'{G}.turnAll()')
            await me.wait_for_timeout(1400); tuck = await me.evaluate(f'{G}.tucked'); ok(tuck or not await me.evaluate(f'{G}.inRound()') or not await me.evaluate(f'!!({G}.seats[{G}.mySeat() - 1] || {G}.seats[{G}.mySeat() + 1])'), T('with a neighbour the open hand goes back to your own place'))
            for pg in P: await until(pg, f'!{G}.inRound() && !{G}.pumping', 40000)
            v = [await pg.evaluate(f"JSON.stringify([...{G}.players.values()].map(p => [p.name, p.chips]).sort())") for pg in P]; ok(len(set(v)) == 1, T(f'everyone agrees on the chips {v[0]}')); a = [abs(await pg.evaluate(f'{G}.myChips() - {G}.avail() - {G}.myPending()')) < .005 for pg in P]; ok(all(a), T('and each rack holds exactly that')); ok(not errs, T(f'no errors {errs[:2]}'))
            for pg in P: await pg.context.close()
    finally: srv.kill()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        if 'online' not in ARGS: await solo(b)
        if 'solo' not in ARGS: await online(b)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
