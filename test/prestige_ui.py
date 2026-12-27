"""Prestige in the browser: the mountain screen (climb, perk tree, permanent unlocks, ranks), a whole prestige by clicking, money to the
cent, what the perks do in the game, and every page on nine screens. python3 test/prestige_ui.py [walk|layout] [--shots]"""
import asyncio, os, subprocess, sys, time
from playwright.async_api import async_playwright
fails = 0; SHOTS = '--shots' in sys.argv; ONLY = [a for a in sys.argv[1:] if not a.startswith('--')]
def ok(c, m):
    global fails; print(('PASS ' if c else 'FAIL ') + m, flush=True); fails += 0 if c else 1
SEED = "if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='5000000.5';localStorage['altcasino.settings']='{\"sound\":true}'}"
ALL = [b + str(i) for b in 'ABCD' for i in range(1, 7)]
async def page(b, w, h, touch=False, dpr=1):
    cx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, device_scale_factor=dpr); await cx.add_init_script(SEED); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:220]))
    await pg.goto('http://127.0.0.1:8821/index.html'); await pg.wait_for_function('window.__casino', timeout=60000); await pg.wait_for_timeout(700); await pg.evaluate("__casino.goMenu('home')"); await pg.wait_for_timeout(500); return cx, pg, errs
MONEY = "(() => { const m = __casino.money(), e = __casino.econ(); return { cash: m.cash, chips: m.chips, vault: e.savings || 0, debt: e.debt || 0, lv: __casino.Prog.level(), pr: __casino.Prog.pr(), coins: __casino.Prog.coins(), tokens: __casino.Prog.tokens(), bonus: e.bonusIn || 0 }; })()"
async def walk(b, name, w, h, touch):
    cx, pg, errs = await page(b, w, h, touch); js = pg.evaluate; press = (lambda s, **k: pg.tap(s, **k)) if touch else (lambda s, **k: pg.click(s, **k))
    async def settle(ms=900): await pg.wait_for_timeout(ms)
    # a first climb: everything can be looked at, nothing can be bought
    await js("__casino.Prog.set(__casino.xpAt(46) + 10); __casino.renderLobby()"); await settle(300); await pg.click('#llvl', position={'x': 20, 'y': 20}); await settle(500)
    ok(await pg.locator('#climb .cl-c').count() > 20 and await pg.locator('[data-mt]').count() == 4, f'{name}: the mountain opens the climb, with the perk tree, the unlocks and the ranks beside it')
    await press('[data-mt="tree"]'); await settle(700); ok(await pg.locator('.pk-n').count() == 24 and await pg.locator('.pk-n.lock').count() == 20 and await pg.locator('.pk-n.next').count() == 4 and await pg.is_disabled('#pk-go') and 'Prestige' in await pg.inner_text('#pk-go'), f'{name}: 24 perks to look at before the first prestige, none for sale')
    await press('[data-perk="C6"]'); ok('Master Key' in await pg.inner_text('.mt-p') and 'Sharp Mind first' in await pg.inner_text('#pk-go'), f'{name}: a higher perk says what comes before it')
    await press('[data-mt="keys"]'); await settle(300); ok(await pg.locator('.uk').count() == 21 and await pg.is_disabled('#uk-go'), f'{name}: every game stands on the unlocks page')
    await press('[data-mt="climb"]'); await settle(200); await press('#mt-go'); await settle(300); ok(await pg.locator('#ma-go').count() == 0 and 'Vault' in await pg.inner_text('.ma'), f'{name}: how it works, without a way to do it early'); await press('#ma-no')
    # level 100, with money everywhere it can be
    await js("""(() => { const c = __casino, e = c.econ(); c.Prog.set(c.xpAt(100)); e.savings = 123456.5; e.debt = 9999; e.card = e.card || {}; e.card.open = [{ at: Date.now(), owed: 9999 }]; e.card.boost = .2; c.save(); })()""")
    await js("__casino.openCashier(0)"); await settle(300); await js("(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /Buy/.test(x.textContent) && !x.disabled); if (b) b.click(); })()"); await settle(300); await js("document.querySelector('#modal').classList.add('hidden')")
    m = await js(MONEY); ok(m['lv'] == 100 and m['vault'] > 1e5 and m['debt'] == 9999, f'{name}: level 100 with cash, a Vault and a card balance ({m})')
    await js("document.querySelector('#climb') && document.querySelector('#climb').close(true); __casino.renderLobby()"); await settle(300); await pg.click('#llvl', position={'x': 20, 'y': 20}); await settle(400); await press('#mt-go'); await settle(300)
    if SHOTS: await pg.screenshot(path=f'/tmp/bs/pr-{name}-ask.png')
    await press('#ma-go'); await settle(3600)
    if SHOTS: await pg.screenshot(path=f'/tmp/bs/pr-{name}-show.png')
    m = await js(MONEY); ok(m == {**m, 'cash': 1000, 'chips': 0, 'vault': 0, 'debt': 0, 'lv': 1, 'pr': 1, 'coins': 1, 'tokens': 1}, f'{name}: level, cash, chips, Vault and card all start over; one coin and one token ({m})')
    ok(await js("__casino.econ().card.boost") == .2 and await js("__casino.Stage.sel()") == 0 and await js("!!__casino.Prog.lock('uth', '')"), f'{name}: the on-time boost stays, the stage is 1, and games are locked again')
    # the coin: a perk
    await press('#pr-key'); await settle(1300); ok(await pg.locator('.pk-n.can').count() == 4, f'{name}: the ceremony leads to the tree, with four perks to choose from'); b0 = m['bonus']
    await press('[data-perk="A1"]'); await press('#pk-go'); await settle(2600); m = await js(MONEY); ok(m['coins'] == 0 and m['cash'] == 50000 and abs(m['bonus'] - b0 - 49000) < .01 and await pg.locator('.pk-n.own').count() == 1, f'{name}: Head Start is bought and pays the difference at once ({m["cash"]})')
    if SHOTS: await pg.screenshot(path=f'/tmp/bs/pr-{name}-bought.png')
    lit = await js("(() => { const c = document.querySelector('.tr-on'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 40) if (d[i] > 120) n++; return n; })()"); ok(lit > 200, f'{name}: and the light has climbed the bough ({lit})')
    # the token: a game for good
    await press('[data-mt="keys"]'); await settle(300); await press('[data-uk="uth"]'); await press('#uk-go'); await settle(2200); ok(await js("__casino.Prog.tokens()") == 0 and 'own' in await pg.get_attribute('[data-uk="uth"]', 'class') and await js("!__casino.Prog.lock('uth', '')"), f'{name}: Ultimate Hold’em is open for good at level 1')
    ok(await pg.is_disabled('.uk') is False and 'Open for good' in await pg.inner_text('.mt-p'), f'{name}: and the page says so')
    await pg.keyboard.press('Escape'); await settle(500); ok(await pg.locator('#climb').count() == 0, f'{name}: Escape closes the mountain')
    await js("__casino.sit('uth', 0)"); await settle(1200); ok(await js("!!__casino.game && __casino.game.game === 'uth'"), f'{name}: and it can be played at level 1'); await js("document.querySelector('[data-k=\"lobby\"]').click()"); await settle(1200)
    await pg.reload(); await pg.wait_for_function('window.__casino', timeout=60000); await settle(900); r = await js("[__casino.Prog.pr(), __casino.Prog.perks().join(), __casino.Prog.keys().join()]"); ok(r == [1, 'A1', 'uth'], f'{name}: all of it is still there after a reload ({r})')
    ok(not errs, f'{name}: no errors {errs[:3]}'); await cx.close()
async def rules(b): # what the perks do in the page, without clicking through it all
    cx, pg, errs = await page(b, 1440, 900); js = pg.evaluate; give = lambda pr, perks, keys=(): js("([pr, perks, keys]) => { const e = __casino.econ(); e.pr = pr; e.perks = perks; e.keys = keys; __casino.save(); }", [pr, list(perks), list(keys)])
    await give(24, ALL); await js("(() => { const c = __casino, e = c.econ(); c.Prog.set(c.xpAt(100)); e.savings = 5e9; c.save(); })()"); r = await js("(() => { const r = __casino.Prestige.go(); return [r, __casino.money().cash, __casino.Prog.level(), __casino.econ().savings, __casino.econ().msPaid.slice().sort((a, b) => a - b).join()]; })()")
    ok(r[0]['n'] == 25 and r[1] == 5e6 and r[2] == 20 and r[3] == 0 and r[4] == '5,10,15', f'with the whole tree a climb starts at level 20 with $5 million, and skipped milestones are not paid ({r[1:]})')
    ok(await js("__casino.Prestige.go()") is None, 'and nobody can prestige below level 100')
    await js("__casino.goMenu('home')"); await pg.wait_for_timeout(700); ok('’s lodge' in await js("document.querySelector('.ct').innerText"), 'Majority Owner: your name is on the lodge')
    await js("__casino.openMountain('tree')"); await pg.wait_for_timeout(700); ok('gold' in (await pg.inner_text('#pk-go')).lower(), 'the 25th coin turns the tree to gold'); await pg.click('#pk-go'); await pg.wait_for_timeout(4200); ok(await js("__casino.Prog.perks().includes('gold') && __casino.Prog.coins() === 0"), 'and it does'); await js("document.querySelector('#climb').close(true)")
    # XP: Sharp Mind's 40%, doubled for the first 20 wins of the day
    r = await js("(() => { const P = __casino.Prog, e = __casino.econ(); e.warm = null; const out = []; for (let i = 0; i < 22; i++) { const a = e.xp; P.add(100, { game: 'bj', id: 'x' + i, profit: 5, tier: 0 }); out.push(e.xp - a); } return out; })()"); ok(r[:20] == [280] * 20 and r[20:] == [140, 140], f'Sharp Mind and Warm-up: 280 XP for the first 20 wins, then 140 ({r[18:]})')
    # your share: ten minutes at a table, and hours away
    r = await js("""(() => { const c = __casino, S = c.Share, e = c.econ(), T = Date.now(); const a0 = c.money().cash; e.share = { t: 6e5 - 3000, seen: T, d: 0, h: 0, sum: 0 }; S.last = 0; S.at = T - 5000; c.S.game = c.S.game || null; S.tick(); const idle = c.money().cash - a0;
        const g = c.S.game; c.S.game = { x: 1 }; S.last = T; S.at = T - 5000; S.tick(); c.S.game = g; const paid = c.money().cash - a0, left = e.share.t; return [idle, paid, S.rate() / 6, left]; })()"""); ok(r[0] == 0 and r[1] > 0 and abs(r[1] - r[2]) <= max(5, r[2] * .05) and r[3] < 6000, f'the share pays a sixth of an hour every ten minutes of play, and nothing in the menu ({r})')
    r = await js("""(() => { const S = __casino.Share, e = __casino.econ(), H = 36e5, day = new Date(); day.setHours(12, 0, 0, 0); const real = Date.now; let out = []; try { for (const [h, used] of [[.1, 0], [2, 0], [10, 0], [2, 5]]) { const now = +day + 10 * H; Date.now = () => now; const d = Math.round(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 864e5); e.share = { t: 0, seen: now - h * H, d, h: used, sum: 0 }; out.push(S.back() / S.rate()); } } finally { Date.now = real; } return out; })()"""); ok(r[0] == 0 and abs(r[1] - 2) < .06 and abs(r[2] - 6) < .1 and abs(r[3] - 1) < .06, f'away: 2 hours pay 2, 10 hours pay 6, and never more than 6 a day ({[round(x, 2) for x in r]})')
    # High Limit at a real table and a real machine
    await js("(() => { const e = __casino.econ(); e.keys = []; __casino.Prog.set(__casino.xpAt(100)); })()"); await js("__casino.sit('bj', 0)"); await pg.wait_for_timeout(1500); r = await js("[__casino.game.t.rules.max, __casino.game.r.max]"); ok(r == [500, 1000], f'High Limit: a $500 table takes $1,000 from you ({r})'); await js("document.querySelector('[data-k=\"lobby\"]').click()"); await pg.wait_for_timeout(1200)
    await js("__casino.sit('slot:dragon', 0)"); await pg.wait_for_timeout(1500); r = await js("__casino.game.bets.slice(-2)"); ok(r == [50, 100], f'and a machine that stopped at $50 goes to $100 ({r})')
    ok(not errs, f'rules: no errors {errs[:3]}'); await cx.close()
FIT = """(page) => { const out = [], W = innerWidth, H = innerHeight, vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none'; }, box = e => e.getBoundingClientRect(), nm = e => (e.dataset.perk || e.dataset.uk || e.dataset.rank || e.className || e.id || e.textContent).toString().trim().slice(0, 30);
  const E = document.querySelector('#climb'); for (const e of E.querySelectorAll('.mtn-h button, .mt-cur, .mt-t h2, .mt-p, .mt-p button, .pk-n, .pk-r, .pk-s, .uk, .rnk, .mt-pr, .mt-pr button, .ma')) { if (!vis(e)) continue; const r = box(e); if (r.left < -1.5 || r.top < -1.5 || r.right > W + 1.5 || r.bottom > H + 1.5) out.push('off screen: ' + nm(e)); }
  for (const s of ['.mt-p', '.uk>b', '.uk>small', '.rnk>b', '.mt-tabs button', '.mt-t h2', '.mp-h h3', '.mt-p .btn-g', '.mt-pr .btn-g']) for (const e of E.querySelectorAll(s)) if (vis(e) && (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 3)) out.push('cut off: ' + s + ' ' + nm(e) + ' ' + [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]);
  const hit = (a, b, k = 3) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > k && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > k;
  const N = [...E.querySelectorAll('.pk-n')].map(e => [nm(e), box(e)]), P = E.querySelector('.mt-p') && box(E.querySelector('.mt-p')); for (let i = 0; i < N.length; i++) { for (let j = i + 1; j < N.length; j++) if (hit(N[i][1], N[j][1])) out.push('perks touch: ' + N[i][0] + ' ' + N[j][0]); if (P && hit(N[i][1], P, 1)) out.push('under the panel: ' + N[i][0]); if (Math.min(N[i][1].width, N[i][1].height) < 30) out.push('too small to tap: ' + N[i][0]); }
  for (const e of E.querySelectorAll('.pk-n>b')) if (vis(e)) for (const [n, r] of N) if (n !== nm(e.parentElement) && hit(box(e), r, 10 * box(E.querySelector('.tr-st')).width / E.querySelector('.tr-st').offsetWidth)) out.push('name under a perk: ' + e.textContent + ' ' + n);
  const L = [...E.querySelectorAll('.pk-n>b')].filter(vis); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (hit(box(L[i]), box(L[j]), 1)) out.push('names touch: ' + L[i].textContent + ' / ' + L[j].textContent);
  if (E.querySelector('.mt-b').scrollHeight > E.querySelector('.mt-b').clientHeight + 2) out.push('the page scrolls'); return out.slice(0, 6); }"""
SCREENS = [('computer', 1600, 900, 0), ('laptop', 1366, 768, 0), ('small laptop', 1280, 720, 0), ('4K', 2560, 1440, 0), ('phone', 390, 844, 1), ('small phone', 360, 640, 1), ('big phone', 430, 932, 1), ('phone sideways', 844, 390, 1), ('small sideways', 667, 375, 1), ('tablet', 820, 1180, 1), ('tablet sideways', 1180, 820, 1), ('old tablet', 1024, 768, 1)]
async def layout(b):
    for name, w, h, t in SCREENS:
        cx, pg, errs = await page(b, w, h, bool(t)); js = pg.evaluate; bad = []
        for pr, perks, keys, lv in [(0, [], [], 46), (9, ['A1', 'A2', 'B1', 'B2', 'B3', 'D1'], ['uth', 'slot:peak'], 71), (30, ALL + ['gold', 'g:A1'], [], 100)]:
            await js("([pr, perks, keys, lv]) => { const e = __casino.econ(); e.pr = pr; e.perks = perks; e.keys = keys; __casino.Prog.set(__casino.xpAt(lv)); }", [pr, perks, keys, lv])
            for p in ('climb', 'tree', 'keys', 'ranks'):
                await js("p => __casino.openMountain(p)", p); await pg.wait_for_timeout(500); r = await js(FIT, p); bad += [f'{p} at prestige {pr}: {x}' for x in r]
                if SHOTS and pr == 9: await pg.screenshot(path=f'/tmp/bs/pl-{name.replace(" ", "")}-{p}.png')
                ids = {'tree': '[data-perk]', 'keys': '[data-uk]', 'ranks': '[data-rank]'}.get(p)
                if ids and pr != 0: # every single thing you can pick has to fit in the panel
                    bad += [f'{p}: {x}' for x in await js("""([s]) => { const out = []; const n = document.querySelectorAll(s).length; for (let i = 0; i < n; i++) { const b = document.querySelectorAll(s)[i], k = b.dataset.perk || b.dataset.uk || b.dataset.rank; b.click(); const P = document.querySelector('.mt-p'), last = [...P.children].filter(x => x.offsetHeight).pop(); if (P.scrollHeight > P.clientHeight + 2) out.push(k + ' runs over its panel by ' + (P.scrollHeight - P.clientHeight)); for (const e of P.querySelectorAll('.btn-g,.mp-h h3')) if (e.scrollWidth > e.clientWidth + 2) out.push(k + ' is cut off: ' + e.textContent); } return out.slice(0, 5); }""", [ids])]
            await js("p => __casino.openMountain('climb')"); await pg.wait_for_timeout(250); await js("document.querySelector('#mt-go').click()"); await pg.wait_for_timeout(250); r = await js("(() => { const m = document.querySelector('.ma'), r = m.getBoundingClientRect(); return [m.scrollHeight - m.clientHeight, r.top, innerHeight - r.bottom, r.left].map(Math.round); })()"); bad += [f'prestige window at {pr}: {r}'] if r[0] > 2 or min(r[1:]) < 0 else []
            if SHOTS and pr == 30: await pg.screenshot(path=f'/tmp/bs/pl-{name.replace(" ", "")}-ask.png')
        ok(not bad, f'{name} ({w}×{h}): every page and every choice fits ({"; ".join(bad[:7])})'); ok(not errs, f'{name}: no errors {errs[:2]}'); await cx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        if not ONLY or 'walk' in ONLY:
            for name, w, h, t in [('computer', 1600, 900, False), ('phone', 390, 844, True)]: await walk(b, name, w, h, t)
            await rules(b)
        if not ONLY or 'layout' in ONLY: await layout(b)
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8821', '--bind', '127.0.0.1'], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)  # a page opened from a file forgets its save on a reload
try: asyncio.run(main())
finally: srv.kill()
