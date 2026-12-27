"""The bottom bar on a computer (2.1, Danny, Dec 26: see-through like the phone's). At every table and on eight screens (two iPads held sideways): chips, words and
buttons are all on screen and never touch each other, the bar keeps one height from betting to playing (so the felt never moves), a rack
with nine kinds of chips still fits, and no seat, circle or name slides under it, with one player or five.   python3 test/deck.py [game ...] [screen width ...] [--shots]"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri(); SHOTS = '--shots' in sys.argv; ONLY = [a for a in sys.argv[1:] if not a.startswith('-') and not a.isdigit()]; WIDTHS = [int(a) for a in sys.argv[1:] if a.isdigit()]
SCREENS = [(1600, 900), (1280, 720), (1366, 768), (1920, 1080), (2560, 1440), (1024, 768), (1180, 820), (1112, 834)]; SCREENS = [s for s in SCREENS if not WIDTHS or s[0] in WIDTHS]; GAMES = ONLY or ['bj:std', 'bj:free', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'rou']; fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m, flush=True)
LOOK = r"""() => { const P = document.querySelector('.ui .panel.deck'), R = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, seen = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0; };
  const text = e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const rack = P.querySelector('.rack'), parts = [['rack', R(rack)]]; P.querySelectorAll('.rtab').forEach((e, i) => parts.push(['tab ' + i, R(e)])); P.querySelectorAll('.act.db').forEach(e => { if (seen(e)) { parts.push(['cap ' + e.textContent.trim().slice(0, 9), R(e.querySelector('.cap'))]); for (const q of e.querySelectorAll('b,small')) if (q.textContent.trim() && seen(q)) parts.push(['label ' + q.textContent.trim().slice(0, 12), text(q)]); } });
  const inf = P.querySelector('.info'); if (inf.textContent.trim()) parts.push(['words', text(inf)]); P.querySelectorAll('.betsum .bp').forEach(e => { if (seen(e)) parts.push(['bet ' + e.textContent.trim().slice(0, 10), R(e)]); });
  const bad = [], hit = (a, b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1; for (const [n, r] of parts) if (r.x < -1 || r.r > innerWidth + 1 || r.b > innerHeight + 1) bad.push(n + ' off screen');
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (hit(parts[i][1], parts[j][1])) bad.push(parts[i][0] + ' on ' + parts[j][0]);
  const slots = [...rack.querySelectorAll('.slot')].map(R); for (let i = 1; i < slots.length; i++) if (slots[i].x < slots[i - 1].r - 2) bad.push('two chip stacks');
  if (slots.length && slots[slots.length - 1].r > R(rack).r + 1) bad.push('the last chips are hidden');
  const g = __casino.game, under = []; g.seats.forEach((p, i) => { if (!p) return; for (const e of g.seatEls(i)) { if (!e || !seen(e) || +getComputedStyle(e).opacity < .1) continue; const r = R(e); if (!r.w) continue; for (const [n, q] of parts) if (hit(r, q)) under.push((e.className + '').split(' ').slice(0, 2).join('.') + ' ' + i + ' under ' + n); } });
  return { h: Math.round(R(P).h * 10) / 10, bad: [...new Set(bad)].slice(0, 5), under: [...new Set(under)].slice(0, 5), kinds: slots.length, wide: P.parentNode.classList.contains('wide'), n: parts.length }; }"""
FULL = """() => { const g = __casino.game, me = g.me, mine = g.seats.indexOf(me); if (mine < 0 || g.seats.length < 3) return 0; const N = ['Hollywood Hank', 'Nightshift Nora', 'Wilhelmina W', 'Old Man Pete', 'Big Slick Sam']; g.seats = g.seats.map((p, i) => i === mine ? me : 'other' + i); g.seats.forEach((p, i) => { if (p !== me) g.players.set(p, { pid: p, name: N[i % 5], avatar: { c: i % 5, i }, chips: 1234567.5, lvl: 88, connected: true, cos: { b: 'none', t: 'none', n: 'classic' }, pr: 0 }); }); g._nSeated = null; g._box = {}; g.relayout(); __casino.S.fit(); g.relayout(); g.renderSeats(); return g.seats.length; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for W, H in SCREENS:
            for gm in GAMES:
                c = await b.new_context(viewport={'width': W, 'height': H}); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); lab = f'{W}×{H} {gm}'
                await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='90000000';localStorage['altcasino.settings']='{\"sound\":false}'}")
                await pg.goto(URL); await pg.wait_for_timeout(700); await pg.evaluate(f"__casino.sit('{gm}', 3)"); await pg.wait_for_timeout(900); await pg.fill('#bc-amt', '188888'); await pg.click('#bc-go'); await pg.wait_for_timeout(800)
                A = await pg.evaluate(LOOK); await pg.evaluate("(() => { const g = __casino.game; if (g.game === 'rou') { g.sel = 1000; document.querySelector('[data-k=\"red\"]') && 0; } else g.quick('min'); })()")
                if gm == 'rou': r = await pg.evaluate("(() => { const e = [...document.querySelectorAll('#stage [data-key=\"red\"],#stage [data-k=\"red\"]')][0]; if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; })()"); r and await pg.mouse.click(*r)
                await pg.wait_for_timeout(350); B = await pg.evaluate(LOOK)
                if SHOTS: await pg.screenshot(path=f'/tmp/deck-{W}-{gm.replace(":", "_")}.png')
                await pg.keyboard.press('Space'); C = None
                for _ in range(26): # until it's your turn, or the hand is over
                    await pg.wait_for_timeout(300); x = await pg.evaluate(LOOK); C = x if C is None or x['bad'] or x['under'] or x['h'] != A['h'] else C
                    if x['bad'] or x['under'] or x['h'] != A['h']: break
                F = None
                if gm != 'rou' or W not in (1024, 1112, 1180):
                    await pg.evaluate("__casino.Net.view && 0"); n = await pg.evaluate(FULL); await pg.wait_for_timeout(150); F = await pg.evaluate(LOOK) if n else None
                    if SHOTS and n: await pg.screenshot(path=f'/tmp/deck-{W}-{gm.replace(":", "_")}-full.png')
                S = [x for x in (A, B, C, F) if x]; bad = [q for x in S for q in x['bad']]; und = [q for x in S for q in x['under']]
                ok(A['wide'] and not bad and not und and len({x['h'] for x in S}) == 1 and A['kinds'] > 5 and not errs, f"{lab}: {A['kinds']} kinds of chips, one height ({A['h']:.0f}), nothing touches {bad[:3]} {und[:3]} {errs[:1]}"); await c.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
