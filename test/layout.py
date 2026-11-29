"""Cards never cover bets: for blackjack (every variant), Hold'em and Three Card Poker, on a desktop screen and an upright
phone, with one player and with a full table, each player's cards (up to 6 in a hand, splits) must stay clear of every
betting circle, chip stack and name plate, and of the other players' cards.   python3 test/layout.py"""
import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
URL = pathlib.Path(__file__).resolve().parents[1].joinpath('dist/index.html').as_uri()
fails = 0
def ok(c, m):
    global fails; fails += (not c); print(('PASS ' if c else 'FAIL ') + m)

CHECK = r"""(n) => {
  const g = window.__casino.game, real = g.seats.slice(), me = g.me, mine = real.indexOf(me), CW = window.__casino.CW, CH = window.__casino.CH;
  const seats = n === 1 ? [0, 1, 2, 3, 4].map(i => i === mine ? me : null) : [0, 1, 2, 3, 4].map(i => i === mine ? me : 'other' + i);
  g.seats = seats; g.relayout();
  const st = document.querySelector('#stage'), sr = st.getBoundingClientRect(), sc = window.__casino.S.scale;
  const R = el => { if (!el) return null; const was = el.className; el.classList.remove('hid', 'hidden'); const r = el.getBoundingClientRect(); el.className = was;
    if (!r.width || !r.height) return null; return { x: (r.left - sr.left) / sc, y: (r.top - sr.top) / sc, w: r.width / sc, h: r.height / sc }; };
  const used = [0, 1, 2, 3, 4].filter(i => seats[i]);
  const statics = {}; for (const i of used) statics[i] = g.seatEls(i).map(e => ({ r: R(e), what: (e.className || '').toString().split(' ').slice(0, 2).join('.') })).filter(o => o.r);
  const cards = {};
  for (const i of used) {
    cards[i] = [];
    if (g.game === 'bj') {
      for (const nh of [1, 2]) for (let j = 0; j < nh; j++) { const G = g.handGeom(i, j, nh), m = nh === 1 ? 6 : 3;
        for (let k = 0; k < m; k++) cards[i].push({ x: G.left + k * G.dx * G.sc, y: G.top - k * G.dy * G.sc, w: CW * G.sc, h: CH * G.sc, what: `hand ${j + 1}/${nh} card ${k + 1}` }); }
    } else {
      const m = g.game === 'tcp' ? 3 : 2;
      for (let k = 0; k < m; k++) { const p = g.cardXY('seat', k, i); cards[i].push({ x: p.x - CW * p.sc / 2, y: p.y - CH * p.sc / 2, w: CW * p.sc, h: CH * p.sc, what: 'card ' + (k + 1) }); }
    }
  }
  const hit = (a, b) => a.x + 2 < b.x + b.w && b.x + 2 < a.x + a.w && a.y + 2 < b.y + b.h && b.y + 2 < a.y + a.h;
  const bad = [];
  for (const i of used) for (const c of cards[i]) {
    for (const j of used) for (const s of statics[j]) if (hit(c, s.r)) bad.push(`seat ${i + 1} ${c.what} covers seat ${j + 1} ${s.what}`);
    for (const j of used) if (j !== i) for (const d of cards[j]) if (hit(c, d)) { bad.push(`seat ${i + 1} ${c.what} overlaps seat ${j + 1} ${d.what}`); break; }
  }
  g.seats = real; g.relayout(); if (g.renderAll) g.renderAll();
  return [...new Set(bad)];
}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for name, vp in [('desktop', (1440, 900)), ('phone', (390, 844))]:
            for game, var in [('bj', 'std'), ('bj', 'free'), ('bj', 'match'), ('bj', 'dx'), ('bj', 'ddm'), ('uth', None), ('tcp', None)]:
                pg = await b.new_page(viewport={'width': vp[0], 'height': vp[1]}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto(URL); await pg.evaluate("localStorage.clear(); localStorage['altcasino.wallet']='9000'"); await pg.reload(); await pg.wait_for_timeout(600)
                await pg.evaluate(f"openSetup({{game:'{game}', mode:'solo'}})"); await pg.wait_for_timeout(300)
                if var: await pg.click(f'.vgame[data-v="{var}"]')
                await pg.evaluate("document.querySelector('#su-sit').click()"); await pg.wait_for_timeout(1200)
                if await pg.locator('#bc-amt').count(): await pg.fill('#bc-amt', '500'); await pg.click('#bc-go'); await pg.wait_for_timeout(900)
                for n in (1, 5):
                    bad = await pg.evaluate(CHECK, n)
                    ok(not bad, f"{name} {game}{'/' + var if var else ''}, {n} player{'s' if n > 1 else ''}: cards clear of bets and other players" + ('' if not bad else ': ' + '; '.join(bad[:6]) + (f' (+{len(bad) - 6})' if len(bad) > 6 else '')))
                if errs: ok(False, 'page errors: ' + '; '.join(errs[:2]))
                await pg.close()
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
