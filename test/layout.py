"""Cards never cover bets: for blackjack (every variant), Hold'em and Three Card Poker, on a desktop screen and an upright
phone (full screen and with browser bars) and a sideways phone, with one player, two neighbours and a full table with long names, each player's cards (up to 6 in a hand, splits) must stay clear of every
betting circle, chip stack and name plate, and of the other players' cards.   python3 test/layout.py [screenshot folder]
Also: circles and name plates of different players never touch, in every table game."""
import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
fails = 0; ONLY = [a for a in sys.argv[1:] if a in ('bj', 'uth', 'tcp', 'djw', 'hcf', 'pgp', 'smt', 'rou')]; SHOTS = next((a for a in sys.argv[1:] if a not in ONLY), None)
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

CHECK = r"""([n, rk]) => {
  const g = window.__casino.game, real = g.seats.slice(), me = g.me, mine = real.indexOf(me), CW = window.__casino.CW, CH = window.__casino.CH;
  const near = mine < 4 ? mine + 1 : mine - 1, NAMES = ['Hollywood Hank', 'Nightshift Nora', 'Wilhelmina W', 'Old Man Pete', 'Big Slick Sam'];
  const seats = n === 2 ? [0, 1, 2, 3, 4].map(i => i === mine ? me : i === near ? 'other' + i : null) : n === 1 ? [0, 1, 2, 3, 4].map(i => i === mine ? me : null) : [0, 1, 2, 3, 4].map(i => i === mine ? me : 'other' + i);
  seats.forEach((p, i) => { if (p && p !== me) g.players.set(p, { pid: p, name: NAMES[i], avatar: { c: i, i }, chips: 1234567.5, lvl: 88, connected: true, cos: rk ? { b: 'x' + (rk + i), t: 'x23', n: 'x' + (rk + i), p: 'x' + (rk + i) } : { b: 'none', t: 'none', n: 'classic' }, pr: rk ? rk + i : 0 }); });
  const mp = g.players.get(me), was = mp && mp.name; if (mp) mp.name = 'Wilhelmina Q';
  g.seats = seats; g._nSeated = null; g._box = {}; g.relayout(); window.__casino.S.fit(); g.relayout(); g.renderSeats();
  const st = document.querySelector('#stage'), sr = st.getBoundingClientRect(), sc = window.__casino.S.scale;
  const R = el => { if (!el) return null; const was = el.className; el.classList.remove('hid', 'hidden'); const r = el.getBoundingClientRect(); el.className = was;
    if (!r.width || !r.height) return null; return { x: (r.left - sr.left) / sc, y: (r.top - sr.top) / sc, w: r.width / sc, h: r.height / sc }; };
  const used = [0, 1, 2, 3, 4].filter(i => seats[i]);
  const statics = {}; for (const i of used) statics[i] = g.seatEls(i).map(e => ({ r: R(e), what: (e.className || '').toString().split(' ').slice(0, 2).join('.') })).filter(o => o.r);
  if (rk) for (const i of used) for (const e of new Set(g.seatEls(i).flatMap(e => [...e.querySelectorAll('.rkr')]))) { const r = R(e); if (r) statics[i].push({ r: { x: r.x + r.w * .1, y: r.y + r.h * .1, w: r.w * .8, h: r.h * .8 }, what: 'prestige frame' }); } // the frames reach outside the picture
  const cards = {};
  const us0 = g.us; if (g.game === 'pgp') g.us = [0, 1, 2, 3, 4].map(i => (us0 && us0[i]) || { ord: [0, 1, 2, 3, 4, 5, 6], hole: [], vals: [] }); // the wider look of a hand that is already set
  for (const i of used) {
    cards[i] = [];
    if (g.game === 'bj') {
      for (const nh of [1, 2]) for (let j = 0; j < nh; j++) { const G = g.handGeom(i, j, nh), m = nh === 1 ? 6 : 3;
        for (let k = 0; k < m; k++) cards[i].push({ x: G.left + k * G.dx * G.sc, y: G.top - k * G.dy * G.sc, w: CW * G.sc, h: CH * G.sc, what: `hand ${j + 1}/${nh} card ${k + 1}` }); }
    } else if (g.game === 'uth' || g.game === 'tcp' || g.game === 'djw' || g.game === 'hcf' || g.game === 'pgp' || g.game === 'smt') {
      const m = g.game === 'hcf' || g.game === 'pgp' ? 7 : g.game === 'smt' ? 5 : g.game === 'djw' ? 5 : g.game === 'tcp' ? 3 : 2;
      for (let k = 0; k < m; k++) { const p = g.cardXY('seat', k, i); cards[i].push({ x: p.x - CW * p.sc / 2, y: p.y - CH * p.sc / 2, w: CW * p.sc, h: CH * p.sc, what: 'card ' + (k + 1) }); }
    }
  }
  if (g.game === 'pgp') g.us = us0;
  const hit = (a, b) => a.x + 2 < b.x + b.w && b.x + 2 < a.x + a.w && a.y + 2 < b.y + b.h && b.y + 2 < a.y + a.h;
  const bad = [];
  for (const i of used) for (const c of cards[i]) {
    for (const j of used) for (const s of statics[j]) if (hit(c, s.r)) bad.push(`seat ${i + 1} ${c.what} covers seat ${j + 1} ${s.what}`);
    for (const j of used) if (j !== i) for (const d of cards[j]) if (hit(c, d)) { bad.push(`seat ${i + 1} ${c.what} overlaps seat ${j + 1} ${d.what}`); break; }
  }
  for (const i of used) for (const j of used) if (i < j) for (const a of statics[i]) for (const c of statics[j]) if (hit(a.r, c.r)) bad.push(`seat ${i + 1} ${a.what} touches seat ${j + 1} ${c.what}`);
  for (const i of used) for (const a of statics[i].map(o => o.r).concat(cards[i])) if (a.x < -4 || a.x + a.w > g.L().W + 4) bad.push(`seat ${i + 1} runs off the table`);
  const mc = cards[mine][0], size = mc ? Math.round(mc.w * sc) : 0; window.__size = size; if (window.__keep) return [...new Set(bad)];
  if (mp) mp.name = was; seats.forEach(p => { if (p && p !== me) g.players.delete(p); });
  g.seats = real; g._box = {}; g.relayout(); if (g.renderAll) g.renderAll();
  return [...new Set(bad)];
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp in [('desktop', (1440, 900)), ('phone', (390, 844)), ('phone with browser bars', (390, 664)), ('sideways phone', (844, 390))]:
            for game, var in [('bj', 'std'), ('bj', 'free'), ('bj', 'match'), ('bj', 'dx'), ('bj', 'ddm'), ('uth', None), ('tcp', None), ('djw', None), ('hcf', None), ('pgp', None), ('smt', None), ('rou', None)]:
                if ONLY and game not in ONLY: continue
                pg = await b.new_page(viewport={'width': vp[0], 'height': vp[1]}, device_scale_factor=2 if SHOTS else 1); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(URL); await pg.evaluate("localStorage.clear(); localStorage['altcasino.wallet']='9000'"); await pg.reload(); await pg.wait_for_timeout(600)
                await pg.evaluate(f"openSetup({{game:'{game}', variant:'{var or ''}', mode:'solo'}})"); await pg.wait_for_timeout(300)
                await pg.evaluate("document.querySelector('#su-sit').click()"); await pg.wait_for_timeout(1200)
                if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '500'); await pg.click('#bc-go'); await pg.wait_for_timeout(900)
                for n, rk in ((1, 0), (2, 0), (5, 0), (5, 1), (5, 21)): # the last two: a full table wearing prestige sets
                    bad = await pg.evaluate(CHECK, [n, rk]); size = await pg.evaluate('window.__size')
                    ok(not bad, f"{name} {game}{'/' + var if var else ''}, {n} player{'s' if n > 1 else ''}{' in prestige sets' if rk else ''}: nothing touches{f', your cards {size} px wide' if size else ''}" + ('' if not bad else ': ' + '; '.join(bad[:6]) + (f' (+{len(bad) - 6})' if len(bad) > 6 else '')))
                if SHOTS and var in (None, 'std'): await pg.evaluate('window.__keep = 1'); await pg.evaluate(CHECK, [5, 21]); await pg.wait_for_timeout(300); await pg.screenshot(path=f"{SHOTS}/{name.replace(' ', '-')}-{game}.png")
                if errs: ok(False, 'page errors: ' + '; '.join(errs[:2]))
                await pg.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
