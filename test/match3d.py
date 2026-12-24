"""Turbo Strikers' live 3D match in a real browser (software WebGL): whole matches on an upright phone and a computer, won and lost, with and
without overtime. The picture really draws, the score, clock and prizes on screen match the engine, nobody has to press anything after SPIN, a lost 3D context
falls back to the scoreboard, and nothing is left behind.   python3 test/match3d.py"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri(); fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
FORCE = """f => { const o = Engine.__spin || (Engine.__spin = Engine.slotSpin); Engine.slotSpin = (...a) => { let r; do r = o(...a); while (!(r.match && r.match.plays.length <= 5 && (f === 'gold' ? r.match.win && !r.match.ot && r.match.plays.some(c => c.gold) : f === 'ot' ? r.match.trophy : f === 'win' ? r.match.win && !r.match.ot : !r.match.win && !r.match.ot))); window.__r = r; return r; }; }"""
async def match(pg, label, kind, lose=False):
    await pg.evaluate(FORCE, kind); c0 = await pg.evaluate("window.__casino.money().cash"); await pg.evaluate("document.querySelector('.sdeck .spin').click()"); told = 0; drew = gl = done = False; nx = set(); seen = set()
    for t in range(6000):
        s = await pg.evaluate("""() => { const g = window.__casino.game, u = g.matchUI, m = document.querySelector('.smatch:not(.out)'); if (!u || !m) return { busy: g.busy }; const c = m.querySelector('.m-3d'); return { busy: true, gl: m.classList.contains('gl'), btns: m.querySelectorAll('button:not(.t-fast)').length, nx: m.querySelector('.m-nx b').textContent, tris: u.m ? u.m.r.info.render.triangles : 0, card: !!m.querySelector('.m-card.in'), sc: [...m.querySelectorAll('.m-sb .s b')].map(e => +e.textContent), ab: [u.a, u.b], msg: m.querySelector('.m-msg b').textContent, ck: m.querySelector('.ck b').textContent }; }""")
        if not s['busy']: break
        if 'gl' in s:
            gl = gl or s['gl']; drew = drew or s['tris'] > 20000; seen.add(s['msg'])
            if s['sc'] != s['ab']: ok(False, f'{label}: the scoreboard shows the score {s}')
            nx.add(s['nx']); told = max(told, s['btns'])
            if lose and gl and sum(s['ab']) >= 1: lose = False; await pg.evaluate("document.querySelector('.m-3d').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
            if s['card'] and not done:
                done = True
                T = await pg.evaluate("window.__r.match"); card = await pg.evaluate("document.querySelector('.m-card').innerText"); win = await pg.evaluate("window.__r.match.mult * window.__r.bet"); await pg.wait_for_timeout(1300); tot = await pg.evaluate("document.querySelector('.m-card .tt2 b').textContent")
                ok(s['sc'] == [T['you'], T['them']], f"{label}: final score {T['you']}–{T['them']} on the board"); ok(abs(float(tot.replace('$', '').replace(',', '')) - round(win, 2)) < .011, f'{label}: the card counts up to {tot}'); fit = await pg.evaluate("(() => { const r = document.querySelector('.m-card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })()"); ok(fit, f'{label}: the result card fits the screen')
        await pg.wait_for_timeout(60)
    r = await pg.evaluate("({ w: window.__r.win, b: window.__r.bet, g: window.__r.match.you })"); c1 = await pg.evaluate("window.__casino.money().cash"); bonus = await pg.evaluate("window.__casino.econ().bonusIn || 0")
    ok(drew and gl, f'{label}: the arena is drawn in 3D'); ok(not told, f'{label}: nothing to press, the match plays itself'); ok(f"×{r['g']}" in nx, f"{label}: the next goal is worth ×{r['g']} ({sorted(nx)})"); ok(abs(c1 - bonus - (c0 - match.b - r['b'] + r['w'])) < .006, f"{label}: cash is exact ({c0} → {c1})"); match.b = bonus; await pg.wait_for_timeout(700); ok(not await pg.evaluate("!!document.querySelector('.smatch')"), f'{label}: back at the reels, nothing left behind'); return seen
match.b = 0
async def main():
    async with async_playwright() as p:
        for name, W, H, t, kinds in [('phone', 390, 664, True, ['win', 'gold', 'ot', 'loss']), ('computer', 1000, 640, False, ['ot'])]:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=t, is_mobile=t); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); match.b = 0
            await pg.add_init_script("if (!sessionStorage.s) { sessionStorage.s = 1; localStorage['altcasino.wallet'] = '5000'; localStorage['altcasino.settings'] = JSON.stringify({ sound: false, slotSpeed: 'fast' }); }"); await pg.goto(URL); await pg.wait_for_timeout(900)
            await pg.evaluate("document.querySelector('[data-play=\"slot:goal\"]').click()"); await pg.wait_for_timeout(400); await pg.evaluate("document.querySelector('#sr-go').click()"); await pg.wait_for_timeout(1500)
            for k in kinds:
                seen = await match(pg, f'{name}, {k}', k); ok(('YOU WIN!' in seen) if k != 'loss' else ('RIVALS WIN' in seen), f'{name}, {k}: the result is announced'); 
                if k == 'gold': ok(any('GOLDEN BALL' in x for x in seen), 'a golden ball drops in')
                if k == 'ot': ok('OVERTIME' in seen and any('JACKPOT' in x for x in seen), f'{name}: overtime, then the jackpot trophy')
            if name == 'phone': await match(pg, 'phone, 3D lost halfway', 'win', True)
            ok(not errs, f'{name}: no page errors {errs[:3]}'); await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
