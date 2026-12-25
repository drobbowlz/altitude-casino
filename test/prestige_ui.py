"""Prestige by clicking through it, on a computer and a phone: what resets, what stays (money to the cent), the ceremony, level rewards,
keys, going past the 25th, and that a reload keeps it all. python3 test/prestige_ui.py"""
import asyncio, json, sys
from playwright.async_api import async_playwright
fails = 0
def ok(c, m):
    global fails; print(('PASS ' if c else 'FAIL ') + m, flush=True); fails += 0 if c else 1
ST = "(() => { const c = window.__casino, e = c.econ(), g = k => JSON.parse(localStorage['altcasino.s.' + JSON.parse(localStorage['altcasino.saves']).active + '.' + k] || 'null'); return { lv: c.Prog.level(), pr: c.Prog.pr(), cash: g('wallet'), chips: g('chips'), vault: e.savings || 0, bonus: e.bonusIn || 0, keys: c.Prog.keys(), ms: (e.msPaid || []).length, life: e.xpLife || 0, xp: e.xp || 0 }; })()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp in [('computer', (1600, 900)), ('phone', (390, 844))]:
            cx = await b.new_context(viewport={'width': vp[0], 'height': vp[1]}, has_touch=vp[0] < 800); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('file:///home/claude/altitude-casino/dist/index.html'); await pg.evaluate("localStorage.clear(); localStorage['altcasino.wallet'] = '1000000.5'; localStorage['altcasino.chips'] = '{\"25\":4,\"100\":3}'"); await pg.reload(); await pg.wait_for_timeout(900)
            js = pg.evaluate; click = lambda s: js(f"document.querySelector({json.dumps(s)}).click()")
            await js("(() => { const c = window.__casino; c.econ().savings = 777.25; c.Prog.set(c.xpAt(99) + 100); c.goMenu('home'); })()"); await pg.wait_for_timeout(500)
            s0 = await js(ST); await js("window.__casino.openPrestige()"); await pg.wait_for_timeout(200); ok(await js("document.querySelector('#pr-ask').disabled") and s0['lv'] == 99, f'{name}: at level 99 the Prestige button waits'); await click('[data-x]')
            # reaching 100 by winning: the level pays, the milestone pays, and the banner leads to the Prestige screen
            await js("(() => { const c = window.__casino; c.Prog.add(4e6, { game: 'bj', profit: 10, tier: 0 }); })()"); await pg.wait_for_timeout(700); s1 = await js(ST)
            await click('#msok'); await pg.wait_for_timeout(600); t = await js("document.querySelector('.lvup').innerText"); s2 = await js(ST); pay = await js("[Engine.levelCash(100, 0), Engine.milestoneCash(100, 0)]")
            ok(s2['lv'] == 100 and abs(s2['cash'] - s0['cash'] - (s2['bonus'] - s0['bonus'])) < .01 and s2['bonus'] - s0['bonus'] >= sum(pay) and f"{pay[0]:,}" in t, f'{name}: level 100 pays its level reward and its milestone')
            await click('#lvok'); await pg.wait_for_timeout(500); ok(await js("!!document.querySelector('.prh') && !document.querySelector('#pr-ask').disabled"), f'{name}: its button opens the Prestige screen, ready')
            await click('#pr-ask'); await pg.wait_for_timeout(200); await click('#pa-no'); await pg.wait_for_timeout(200); ok((await js(ST))['pr'] == 0, f'{name}: "Not yet" changes nothing')
            claim = await js("(() => { const c = window.__casino; return c.Prestige.can(); })()"); await click('#pr-ask'); await pg.wait_for_timeout(200); s3 = await js(ST); await click('#pa-go'); await pg.wait_for_timeout(5200); s4 = await js(ST)
            ok(s4['pr'] == 1 and s4['lv'] == 1 and s4['ms'] == 0 and s4['life'] == s3['xp'], f'{name}: Prestige 1, level 1, milestones open again')
            ok(abs(s4['cash'] - s3['cash'] - (s4['bonus'] - s3['bonus'])) < .01 and s4['bonus'] - s3['bonus'] >= 25e6 and s4['chips'] == s3['chips'] and s4['vault'] == s3['vault'], f'{name}: every dollar, chip and the Vault stayed, plus the $25M prize')
            ok(await js("getComputedStyle(document.querySelector('.prc-in')).opacity === '1' && document.querySelector('.prc-in h2').textContent === 'Bronze' && document.querySelector('.prc-em img').naturalWidth > 0"), f'{name}: the ceremony shows the Bronze badge')
            fit = await js("(() => { const b = document.querySelector('#pr-go').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1 && document.querySelector('.prcel').scrollWidth <= innerWidth + 1; })()"); ok(fit, f'{name}: and fits the screen')
            await click('#pr-key'); await pg.wait_for_timeout(900); ok(await js("document.querySelector('.prky b').textContent.startsWith('1 key ')"), f'{name}: "Use your key" opens the keys')
            await click('[data-key="tier:1"]'); await pg.wait_for_timeout(100); ok((await js(ST))['keys'] == [], f'{name}: High Roller needs two keys'); await click('[data-key="rou"]'); await pg.wait_for_timeout(150); ok((await js(ST))['keys'] == [], f'{name}: a key asks before it is used')
            await click('[data-key="rou"]'); await pg.wait_for_timeout(500); await click('[data-key="uth"]'); await pg.wait_for_timeout(100); s5 = await js(ST); ok(s5['keys'] == ['rou'], f'{name}: one key opens one game'); await click('[data-x]')
            await js("window.__casino.goMenu('play')"); await pg.wait_for_timeout(500); lk = await js("[...document.querySelectorAll('.tile [data-locked]')].length"); ok(await js("!!document.querySelector('[data-play=\"rou\"]') && !document.querySelector('[data-play=\"uth\"]')") and lk == 18, f'{name}: roulette is open at level 1 and the other {lk} games are locked again')
            await js("openSetup({ game: 'rou', variant: '', mode: 'solo' })"); await pg.wait_for_timeout(300); await click('#su-sit'); await pg.wait_for_timeout(1200); ok(await js("!!document.querySelector('#tableWrap') && !!window.__casino.S.game"), f'{name}: and you can sit down at it')
            await js("window.__casino.closeModal && window.__casino.closeModal()"); r = await js("window.__casino.Prestige.go()"); ok(r is None, f'{name}: no prestige in the middle of a table'); await pg.reload(); await pg.wait_for_timeout(1000); s6 = await js(ST); ok(s6['pr'] == 1 and s6['keys'] == ['rou'], f'{name}: a reload keeps the prestige and the key')
            # the climb: XP counts for more, and the pieces of the set open on the way
            r = await js("(() => { const c = window.__casino, e = c.econ(), x = e.xp || 0; c.Prog.add(100, { game: 'bj', profit: 5, tier: 0 }); return e.xp - x; })()"); ok(r == 125, f'{name}: 100 XP is worth 125 after one prestige')
            await js("(() => { const c = window.__casino; c.Prog.set(c.xpAt(19) + 10); c.Prog.add(1300, { game: 'bj', profit: 5, tier: 0 }); })()"); await pg.wait_for_timeout(700)
            if await js("!!document.querySelector('#msok')"): await click('#msok'); await pg.wait_for_timeout(500)
            t = await js("(document.querySelector('.lvup') || {}).innerText || ''"); own = await js("(() => { const P = window.__casino.Prestige; P.wear(1); return JSON.parse(localStorage['altcasino.s.' + JSON.parse(localStorage['altcasino.saves']).active + '.profile']).cos; })()"); ok('First Ascent' in t and own.get('t') == 'x1' and own.get('p') == 'x1' and own.get('b') != 'x1', f'{name}: level 20 brings the Bronze title, the frame has to wait')
            # far past the last rank
            await js("(() => { const c = window.__casino; document.querySelectorAll('.lvup,.mscel').forEach(e => e.remove()); c.econ().pr = 29; c.Prog.set(c.xpAt(100)); })()"); s7 = await js(ST); r = await js("window.__casino.Prestige.go()"); s8 = await js(ST); ok(r and r['n'] == 30 and r['prize'] == 750e6 and s8['pr'] == 30 and abs(s8['cash'] - s7['cash'] - (s8['bonus'] - s7['bonus'])) < .01, f'{name}: Prestige 30 works like any other')
            await js("window.__casino.prestigeShow({ n: 30, prize: 750e6 })"); await pg.wait_for_timeout(3500); ok(await js("document.querySelector('.prc-in h2').textContent") == 'Immortal 30', f'{name}: and is called Immortal 30'); await click('#pr-go'); await pg.wait_for_timeout(600)
            for t in range(4): # every tab holds its contents
                await js(f"window.__casino.openPrestige({t})"); await pg.wait_for_timeout(350); w = await js("(() => { const T = document.querySelector('#modal .tb'), r = T.getBoundingClientRect(); return [...T.querySelectorAll('button,b,small,p')].filter(e => e.offsetParent && !e.closest('.plate') && !e.closest('.rkr')).filter(e => { const q = e.getBoundingClientRect(); return q.right > r.right + 2 || q.left < r.left - 2; }).map(e => e.textContent.trim().slice(0, 30)); })()"); ok(not w, f'{name}: Prestige tab {t + 1} stays inside its window' + (' ' + str(w[:4]) if w else ''))
            miss = await js("[...document.querySelectorAll('#modal img')].filter(i => i.complete && !i.naturalWidth).length"); ok(not errs and not miss, f'{name}: no errors ' + '; '.join(errs[:3])); await cx.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
