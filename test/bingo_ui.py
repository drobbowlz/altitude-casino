"""Summit Bingo in the browser, on a computer and a phone both ways: buying paper, stamping by hand with a mouse and with a finger, stamps landing
where you press, wrong squares left dry, the balls waiting for you, a win you have to stamp and shout, other people's bingos, thirty cards, two
numbers in a square, the strips with their pots and the Lucky Ball, a level 1 player's window, leaving halfway and closing the window (refunds), and the money to the cent. Nothing cut off or on top of anything else.
python3 test/bingo_ui.py [pc|ph|sd ...] [--shots]"""
import asyncio, functools, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
SRV = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(type('Q', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None}), directory=str(pathlib.Path(__file__).resolve().parents[1] / 'dist'))); threading.Thread(target=SRV.serve_forever, daemon=True).start() # a real address: a page opened as a file forgets its saves on a reload
URL = f'http://127.0.0.1:{SRV.server_port}/test.html'; SHOTS = '--shots' in sys.argv; ONLY = [a for a in sys.argv[1:] if not a.startswith('-')]; fails = 0
SCREENS = [('pc', 1600, 900, 0), ('pc2', 1280, 720, 0), ('pc3', 1920, 1080, 0), ('ph', 390, 750, 1), ('ph2', 360, 640, 1), ('sd', 844, 390, 1), ('sd2', 844, 340, 1), ('se', 667, 331, 1), ('tab', 820, 1180, 1), ('tab2', 1180, 820, 1)]; SCREENS = [s for s in SCREENS if not ONLY or s[0] in ONLY]
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
OWED = """(any) => { const g = __casino.game, o = []; for (const s of g.bigSheet ? [g.bigSheet] : g.visible()) s.cards.forEach((c, i) => { for (let q = 0; q < 25; q++) if (q !== 12 && (c.called >> q) & 1 && !((c.ink >> q) & 1) && (!g.bigSheet || (c.way >> q) & 1)) { const a = s.at(i), r = s.cv.getBoundingClientRect(), k = r.width / s.W, dx = (Math.random() - .5) * .3, dy = (Math.random() - .5) * .3; o.push({ x: r.left + (a.x + s.cw * (q % 5 + .5 + dx)) * k, y: r.top + (a.y + s.ch * (Math.floor(q / 5) + .5 + dy)) * k, dx, dy, q }); } }); return o; }"""
FIT = r"""() => { const R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, seen = e => { const s = getComputedStyle(e), r = R(e); return s.visibility !== 'hidden' && s.display !== 'none' && r.w > 1 && r.h > 1; }, bad = [], P = [];
  for (const q of ['.bgbar .hb', '.bgbar .xppill', '.bgbar .scash', '.bgbar .stc', '.bgnow .bgball', '.bglast .bgball', '.bgpat', '.bgstage>img', '.bgpots', '.bgsay', '.bxc', '.bdt button', '.bgm>.bgboard', '.bgtabs button', '.bgs', '.bgprog', '.bghall', '.bgdeck button', '.bdsl button', '.bpk', '.bdft']) document.querySelectorAll('.bgroom ' + q).forEach((e, i) => { if (seen(e) && !e.closest('.bgover .bgelse') && !e.closest('.bgwin')) P.push([q + ' ' + i, R(e), e]); });
  const scroll = e => e.closest('.bdsl') && getComputedStyle(e.closest('.bdsl')).overflowX === 'auto';
  for (const [n, r, e] of P) if (!scroll(e) && (r.x < -1 || r.y < -1 || r.r > innerWidth + 1 || r.b > innerHeight + 1)) bad.push(n + ' off the screen ' + [r.x, r.y, r.r, r.b].map(Math.round));
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i][1], b = P[j][1]; if (scroll(P[i][2]) || scroll(P[j][2])) continue; if (P[i][2].closest('.bgnow') && P[j][0].startsWith('.bgstage') || P[j][2].closest('.bgnow') && P[i][0].startsWith('.bgstage')) continue; /* the ball stands in its cup */  if (a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1) bad.push(P[i][0] + ' on ' + P[j][0]); }
  document.querySelectorAll('.bgroom .bgdeck button span,.bgroom .bgprog li span,.bgroom .bpk b,.bgroom .bgbar .hb').forEach(e => { if (seen(e) && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible') bad.push('cut words: ' + e.textContent.trim()); });
  const pr = document.querySelector('.bgprog'), hl = document.querySelector('.bghall'); if (seen(hl) && hl.scrollHeight > hl.clientHeight + 3) bad.push('the hall list is cut off by ' + (hl.scrollHeight - hl.clientHeight)); return [...new Set(bad)].slice(0, 7); }"""
POTS = "(() => { const s = JSON.parse(localStorage['altcasino-test.bgp'] || 'null'); return s ? [s.dn.v, s.sp.v] : [120, 300]; })()"
async def play(pg, touch, x, y):
    if touch: await pg.touchscreen.tap(x, y)
    else: await pg.mouse.move(x, y); await pg.mouse.down(); await pg.wait_for_timeout(15); await pg.mouse.up()
async def until(pg, js, ms=9000):
    for _ in range(ms // 60):
        if await pg.evaluate(js): return True
        await pg.wait_for_timeout(60)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, W, H, touch in SCREENS:
            c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=bool(touch), is_mobile=bool(touch), device_scale_factor=2 if touch else 1); pg = await c.new_page(); errs = []; T = lambda s: f'{name}: {s}'
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if (m.type == 'error' and 'Failed to load resource' not in m.text) or 'sound' in m.text else None)
            await c.add_init_script("if(!localStorage['altcasino-test.saves']){localStorage['altcasino-test.wallet']='50000';localStorage['altcasino-test.settings']='{\"sound\":true,\"volume\":0.1}'}")
            shot = lambda n: pg.screenshot(path=f'/tmp/bs/t-{name}-{n}.png') if SHOTS else asyncio.sleep(0)
            fit = lambda n: None
            async def look(n):
                r = await pg.evaluate(FIT); ok(not r, T(f'{n}: everything fits' + (': ' + '; '.join(r) if r else ''))); await shot(n.replace(' ', '-'))
            cash = lambda: pg.evaluate("Math.round(JSON.parse(localStorage['altcasino-test.s.' + JSON.parse(localStorage['altcasino-test.saves']).active + '.wallet']) * 100) / 100 - (__casino.econ().bonusIn || 0)")
            esc = lambda: pg.evaluate("(JSON.parse(localStorage['altcasino-test.s.' + JSON.parse(localStorage['altcasino-test.saves']).active + '.escrow'] || 'null') || {}).amount || 0")
            await pg.goto(URL); await pg.wait_for_timeout(900); await pg.evaluate("__casino.sit('bingo',0)"); await pg.wait_for_selector('.bgdesk'); await pg.wait_for_timeout(3000); await look('paper window')
            c0 = await cash(); await pg.evaluate("__casino.game.press('sess', document.querySelector('[data-s=\"regular\"]'))"); await pg.evaluate("(() => { const g = __casino.game; g.pick.packs = { blue: 1 }; g.pick.x = { dn: 1, sp: 1, lb: 1 }; g.dtab = 'special'; g.renderDesk(); })()"); await look('special games'); await pg.evaluate("(() => { const g = __casino.game; g.dtab = 'paper'; g.renderDesk(); })()"); pots0 = await pg.evaluate(POTS); await pg.click('[data-k="pm"][data-c="red"]'); await pg.click('[data-k="pl"][data-c="red"]'); await pg.click('[data-k="buy"]')
            await until(pg, "document.querySelector('.bgintro')"); ok(abs(await cash() - (c0 - 45)) < .005 and abs(await esc() - 45) < .005, T('a Blue pack, two strips and a ticket cost $45, kept safe until they are played')); await pg.wait_for_timeout(350); await shot('luckydraw')
            r = await pg.evaluate("(() => { const g = __casino.game, e = document.querySelector('.bgintro.lucky').getBoundingClientRect(); return [g.lucky >= 1 && g.lucky <= 75, e.top >= -1 && e.bottom <= innerHeight + 1 && e.left >= -1 && e.right <= innerWidth + 1]; })()"); ok(all(r), T('the Lucky Ball is drawn before the first game')); p1 = await pg.evaluate(POTS); ok(abs(p1[0] - pots0[0] - .22) < 1e-6 and abs(p1[1] - pots0[1] - .22) < 1e-6, T('every strip makes its pot grow')); await pg.click('.bgintro'); await until(pg, "document.querySelector('.bgintro:not(.lucky)')"); await pg.wait_for_timeout(300); await shot('intro'); r = await pg.evaluate("(() => { const e = document.querySelector('.bgintro').getBoundingClientRect(); return e.top >= -1 && e.bottom <= innerHeight + 1 && e.left >= -1 && e.right <= innerWidth + 1; })()"); ok(r, T('the announcement fits')); await pg.click('.bgintro')
            await until(pg, "__casino.game.balls.length > 0"); await pg.wait_for_timeout(500); await look('one pack')
            # stamping: every match, by hand
            good = near = 0; waited = True
            for k in range(6):
                n0 = await pg.evaluate("__casino.game.balls.length"); L = await pg.evaluate(OWED, 1)
                if L: await pg.wait_for_timeout(1500); waited = waited and await pg.evaluate("__casino.game.balls.length") == n0
                for q in L:
                    await play(pg, touch, q['x'], q['y']); s = await pg.evaluate("(() => { const g = __casino.game; let b = null; for (const s of g.sheets) for (const c of s.cards) for (const x of c.stamps) if (!b || x.t > b.t) b = x; return b; })()"); good += 1; near += bool(s and s['q'] == q['q'] and abs(s['dx'] - max(-.24, min(.24, q['dx']))) < .04)
                await until(pg, f"__casino.game.balls.length > {n0}", 5000)
            ok(good >= 4 and near == good, T(f'{good} stamps, {near} exactly where they were pressed')); ok(waited, T('the next ball waits until you have stamped'))
            w = await pg.evaluate("""(() => { const g = __casino.game, s = g.visible()[0]; for (let i = 0; i < s.cards.length; i++) for (let q = 0; q < 25; q++) { const c = s.cards[i], x = q % 5, y = Math.floor(q / 5), free = k => k >= 0 && k < 25 && k !== 12 && !((c.called >> k) & 1); if (x > 0 && x < 4 && y > 0 && y < 4 && [q, q - 1, q + 1, q - 5, q + 5, q - 6, q - 4, q + 4, q + 6].every(free)) { const a = s.at(i), r = s.cv.getBoundingClientRect(), k = r.width / s.W; return [r.left + (a.x + s.cw * (x + .5)) * k, r.top + (a.y + s.ch * (y + .5)) * k]; } } return null; })()""")
            n1 = await pg.evaluate("__casino.game.stampN")
            if w: await play(pg, touch, *w); ok(await pg.evaluate("__casino.game.stampN") == n1, T('a number that was not called takes no ink'))
            # hold and slide over a card: every called square it crosses
            await pg.evaluate("__casino.game.act('tool', { do: 'balls', n: 7 })"); await pg.wait_for_timeout(1500)
            if not touch:
                R = await pg.evaluate("(() => { const s = __casino.game.visible()[0], a = s.at(0), r = s.cv.getBoundingClientRect(), k = r.width / s.W; return [0, 1, 2, 3, 4].map(y => [r.left + (a.x + s.cw * .3) * k, r.left + (a.x + s.cw * 4.7) * k, r.top + (a.y + s.ch * (y + .5)) * k]); })()")
                for x0, x1, y in R: await pg.mouse.move(x0, y); await pg.mouse.down(); await pg.mouse.move(x1, y, steps=16); await pg.mouse.up()
                ok(await pg.evaluate("(() => { const c = __casino.game.visible()[0].cards[0]; return (c.called & ~c.ink) === 0; })()"), T('holding and sliding stamps a whole card'))
            # your own bingo, with numbers you missed
            await until(pg, "['ball','game'].includes(__casino.game.last) && !!__casino.game.openGate", 9000); c1 = await cash(); i = await pg.evaluate("__casino.game.i"); await pg.evaluate("__casino.game.act('tool', { do: 'win' })")
            won = await until(pg, "!!__casino.game.bigSheet", 9000)
            if won:
                await pg.wait_for_timeout(500); await shot('win'); L = await pg.evaluate(OWED, 1); dis = await pg.evaluate("document.querySelector('.bgshout.xl').disabled"); ok(dis == bool(L), T(f'BINGO waits for the {len(L)} numbers you missed'))
                for q in L: await play(pg, touch, q['x'], q['y']); await pg.wait_for_timeout(40)
                r = await pg.evaluate("(() => { const q = document.querySelector('.bgshout.xl').getBoundingClientRect(), t = document.querySelector('.bgwin h2').getBoundingClientRect(), v = document.querySelector('.bgwin .bgs').getBoundingClientRect(); return [q.bottom <= innerHeight + 1 && q.left >= -1 && q.right <= innerWidth + 1 && t.top >= -1 && t.left >= -1 && t.right <= innerWidth + 1 && v.left >= -1, q.top >= v.bottom - 1 || q.left >= v.right - 1]; })()"); ok(all(r), T('the winning card, the words and the button fit'))
                await pg.click('.bgshout.xl'); ok(await until(pg, "!!document.querySelector('.bgwin [data-k=\"skip\"]')", 9000), T('the hall checks the card and pays')); await pg.wait_for_timeout(1100); await shot('paid'); pay = await pg.evaluate("__casino.game.shownCash"); wal = await pg.evaluate("JSON.parse(localStorage['altcasino-test.s.' + JSON.parse(localStorage['altcasino-test.saves']).active + '.wallet'])"); ok(await cash() - c1 > 0 and min(abs(pay - wal), abs(pay - wal + await pg.evaluate('__casino.game.luckyPay()'))) < .005, T(f'the prize is in your cash (${await cash() - c1:.2f})')); await pg.click('.bgwin [data-k="skip"]')
            else: ok(await pg.evaluate("!!__casino.game.wins[0]"), T('somebody else was a ball ahead'))
            await until(pg, f"__casino.game.i > {i}", 15000); await pg.wait_for_timeout(300)
            # another player's bingo, then on through the whole book as fast as it goes
            other = False; seen = {}
            for k in range(620):
                s = await pg.evaluate("(() => { const g = __casino.game; return { night: !!document.querySelector('.bgnight'), big: !!g.bigSheet, els: !!document.querySelector('.bgelse'), gate: !!g.openGate, skip: !!g.skip, i: g.i, pot: !!document.querySelector('.bgpot'), strip: g.g && (g.g.strip || (g.g.page === 6 && g.x.sp && !g.wins.sp ? 'sp' : '')) || '' }; })()")
                if s['night']: break
                if s['pot'] and s['strip'] not in seen.get('pots', []): seen.setdefault('pots', []).append(s['strip']); await pg.wait_for_timeout(3000); await shot('pot-' + (s['strip'] or 'x')); r = await pg.evaluate("(() => { const e = document.querySelector('.bgpot .bpw').getBoundingClientRect(); return e.top >= -1 && e.bottom <= innerHeight + 1 && e.left >= -1 && e.right <= innerWidth + 1; })()"); ok(r, T('the pot fits the screen'))
                if s['gate'] and s['strip'] and s['strip'] not in seen: seen[s['strip']] = 1; await pg.wait_for_timeout(300); await look('strip ' + s['strip']); await pg.evaluate("__casino.game.act('tool', { do: 'pot' })"); await pg.wait_for_timeout(900); continue
                if s['els'] and not other: other = True; await pg.wait_for_timeout(420); await look('somebody else wins')
                if s['big']:
                    for q in await pg.evaluate(OWED, 1): await play(pg, touch, q['x'], q['y'])
                    await pg.keyboard.press('Space'); await pg.wait_for_timeout(200)
                elif s['skip']: await pg.keyboard.press('Space')
                elif s['gate']: await pg.evaluate("__casino.game.act('tool', { do: 'balls', n: 12 })")
                await pg.wait_for_timeout(160)
            ok(await until(pg, "!!document.querySelector('.bgnight')", 9000), T('thirteen games and the second chance, to the end')); await pg.wait_for_timeout(500); await shot('night'); st = await pg.evaluate("(() => { const g = __casino.game; return { paid: g.sessPaid, won: g.sessWon, esc: 0 }; })()"); ok(abs(await cash() - (c0 - st['paid'] + st['won'])) < .005 and await esc() == 0, T(f"money to the cent: paid ${st['paid']}, won ${st['won']}"))
            p2 = await pg.evaluate(POTS); ok(p2[0] == 120 and p2[1] == 300 and sorted(seen.get('pots', [])) != [], T(f'both pots won and started again (${(p1[0] + p1[1]) * 5:.2f})')); ok(st['won'] >= (p1[0] + p1[1]) * 5 + 900 - .02, T('the pots are in the winnings'))
            r = await pg.evaluate("(() => { const r = document.querySelector('.bgnight').getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; })()"); ok(r, T('the summary fits'))
            # thirty cards: the ones you can't see are stamped for you
            await pg.click('[data-k="desk"]'); await pg.wait_for_selector('.bgdesk'); await pg.evaluate("(() => { const g = __casino.game; g.pick.packs = { blue: 1, tan: 1, green: 1, rainbow: 1 }; g.pick.x = {}; g.renderDesk(); })()"); c2 = await cash(); await pg.click('[data-k="buy"]'); await until(pg, "document.querySelector('.bgintro')"); await pg.click('.bgintro'); await until(pg, "__casino.game.balls.length > 0"); await pg.evaluate("__casino.game.act('tool', { do: 'balls', n: 8 })"); await pg.wait_for_timeout(1500); await look('thirty cards')
            r = await pg.evaluate("(() => { const g = __casino.game, V = g.visible(); return [g.cards.length, V.length, g.sheets.filter(s => !V.includes(s)).every(s => s.cards.every(c => (c.called & ~c.ink) === 0)), Math.min(...V.map(s => s.ch * s.cv.getBoundingClientRect().width / s.W))]; })()"); ok(r[0] == 30 and r[2], T(f'30 cards, {r[1]} sheets in front, the rest stamped for you, squares {r[3]:.0f} high'))
            # leaving halfway: pages that haven't begun come back
            left = await pg.evaluate("Math.round((Bingo.valueFrom('regular', { blue: 1, tan: 1, green: 1, rainbow: 1 }, 1, 5)) * 100) / 100"); await pg.evaluate("__casino.game.leave()"); await pg.click('#bg-go'); await until(pg, "!__casino.game"); await pg.wait_for_timeout(400); gain = await cash() - (c2 - 195); ok(gain >= left - .005 and await esc() == 0, T(f'left on page 1: ${left} of $195 refunded, ${gain - left:.2f} won while leaving'))
            # closing the window in the middle: the unplayed paper is back when you return
            await pg.evaluate("__casino.sit('bingo',0)"); await pg.wait_for_selector('.bgdesk'); c3 = await cash(); await pg.evaluate("(() => { const g = __casino.game; g.pick.sess = 'last'; g.pick.packs = { green: 1 }; g.pick.x = { sp: 2, lb: 1 }; g.renderDesk(); })()"); await pg.click('[data-k="buy"]'); await until(pg, "__casino.game.playing"); await pg.wait_for_timeout(500); await pg.reload(); await pg.wait_for_timeout(1000); ok(abs(await cash() - c3) < .005 and await esc() == 0, T('closing the window gives the unplayed paper back'))
            # two numbers in every square
            await pg.evaluate("__casino.sit('bingo',0)"); await pg.wait_for_selector('.bgdesk'); await pg.evaluate("(() => { const g = __casino.game; g.allOpen = true; g.act('tool', { do: 'all' }); g.press('sess', document.querySelector('[data-s=\"shapes\"]')); g.pick.packs = { red: 1, rainbow: 1 }; g.renderDesk(); })()"); await look('shapes paper'); await pg.click('[data-k="buy"]'); await until(pg, "document.querySelector('.bgintro')"); await pg.click('.bgintro'); await until(pg, "__casino.game.balls.length > 0"); await pg.wait_for_timeout(300); await look('shapes'); ok(await pg.evaluate("__casino.game.cards[0].alt.filter(x => x).length === 24"), T('two numbers in every square'))
            # a player at level 1: what's still locked is readable and says when it opens
            c1b = await b.new_context(viewport={'width': W, 'height': H}, has_touch=bool(touch), is_mobile=bool(touch)); q1 = await c1b.new_page(); await c1b.add_init_script("if(!localStorage['altcasino-test.saves']){localStorage['altcasino-test.wallet']='500';localStorage['altcasino-test.xp']='1'}"); await q1.goto(URL); await q1.wait_for_timeout(900); await q1.evaluate("__casino.sit('bingo',0)"); await q1.wait_for_selector('.bgdesk'); await q1.evaluate("(() => { __casino.game.dtab = 'special'; __casino.game.renderDesk(); })()"); await q1.wait_for_timeout(300)
            r = await q1.evaluate("(() => { const L = [...document.querySelectorAll('.bdsl button')], X = [...document.querySelectorAll('.bxc')]; return [L.length, L.filter(e => e.disabled || e.classList.contains('shut')).length, Math.min(...L.map(e => e.offsetWidth)), X.length, Math.min(...X.map(e => e.offsetWidth)), X.map(e => (e.textContent.match(/Level \\d+/) || [''])[0]).join()]; })()"); ok(r[0] == 7 and r[1] == 5 and r[2] > 60 and r[3] == 3 and r[4] > 120 and r[5] == 'Level 18,Level 26,Level 8', T(f'level 1: five sessions and three special games wait for their level {r}')); r = await q1.evaluate(FIT); ok(not r, T('level 1: everything fits' + (': ' + '; '.join(r) if r else ''))); await c1b.close()
            ok(not errs, T('no errors' + (': ' + ' | '.join(errs[:3]) if errs else ''))); await c.close()
        await b.close(); print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
