"""Bonuses with the sound on: they are played in full, and every spin in them waits for the player (Danny, Dec 26).
Each bonus is forced on its machine. It must stand still until SPIN (or ROLL) is pressed, take one press per spin, finish without an error,
and pay exactly what the engine decided; leaving halfway keeps the money.   python3 test/bonus_turns.py [machine ...] [--shots]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
fails = 0; SHOTS = '--shots' in sys.argv; ONLY = [a for a in sys.argv[1:] if not a.startswith('-')]
def ok(c, m):
    global fails; print(('PASS ' if c else 'FAIL ') + m, flush=True); fails += 0 if c else 1
# machine, bonus, which results count, how many presses it takes
J = [('dragon', 'Hold & Spin', 'r.hs && !r.fg', 'r.hs.steps.length'), ('dragon', 'free games', 'r.fg && !r.hs && !r.fg.spins.some(s => s.hs)', 'r.fg.spins.length'),
     ('fire', 'Hold & Spin', 'r.hs && !r.fg && r.hs.rows === 4 && !r.hs.cells.some(o => o && o.burst)', 'r.hs.steps.length'), ('fire', 'Fortune Burst', 'r.hs && !r.fg && r.hs.cells.filter(o => o && o.burst).length === 1', "r.hs.steps.length + r.hs.cells.find(o => o && o.burst).burst.steps.length"),
     ('fire', 'free games', 'r.fg && !r.hs && !r.fg.spins.some(s => s.hs)', 'r.fg.spins.length'),
     ('blow', 'building spins', 'r.build.length === 1 && !r.wheel', 'r.build[0].spins.length'), ('blow', 'wheel', 'r.wheel && r.build.length <= 1', 'r.wheel.spins.length + r.build.reduce((a, b) => a + b.spins.length, 0)'),
     ('plains', 'Thunder Spins', 'r.thunder && !r.herd', 'r.thunder.spins.length'), ('peak', 'mountain trip', 'r.trail', 'r.trail.steps.length'),
     ('oil', 'Big Strike', 'r.field && !r.check', '0'), ('goal', 'match', 'r.match', '0')]
WAITING = "(() => { const g = __casino.game, t = g && g.tripUI; return !!(g && (g.go || (t && t.go && t.el.classList.contains('turn')))); })()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        for i, (m, name, want, count) in enumerate(J):
            if ONLY and m not in ONLY: continue
            W, H = ((390, 664), (1600, 900), (844, 390))[i % 3]; touch = W < 1000; lab = f'{m} {name} ({W}×{H})'
            c = await b.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda x: errs.append(x.text[:300]) if x.type in ('error', 'warning') and 'GL' not in x.text and 'GPU' not in x.text else None)
            await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='60000';localStorage['altcasino.settings']=JSON.stringify({sound:true,slotSpeed:'fast'})}" + ("window.__S3D_OFF=true;" if m == 'goal' else ''))
            await pg.goto('file:///home/claude/altitude-casino/dist/index.html'); await pg.wait_for_timeout(1000); await pg.evaluate(f"__casino.sit('slot:{m}', 0)"); await pg.wait_for_timeout(1200)
            info = await pg.evaluate("""([want, count]) => { const o = Engine.slotSpin, W = new Function('r', 'return !!(' + want + ')'), C = new Function('r', 'return ' + count); let r; window.__o = o; const c0 = __casino.money().cash, b0 = __casino.econ().bonusIn || 0;
              Engine.slotSpin = (m, b, st, mt) => { for (let i = 0; i < 400000; i++) { r = o(m, b, st, mt); if (W(r)) return r; } }; const g = __casino.game; window.__done = false; g.spin().then(() => { window.__done = true; }); Engine.slotSpin = o; return { n: C(r), win: r.win, bet: g.bet, c0, b0 }; }""", [want, count])
            n = info['n']; pressed = 0; shot = False; idle = True
            for _ in range(2400):
                if await pg.evaluate('window.__done'): break
                if await pg.evaluate(WAITING):
                    if pressed in (0, 2): # nobody touches it: nothing may happen
                        await pg.wait_for_timeout(1600); idle = idle and await pg.evaluate(WAITING)
                        if SHOTS and not shot: shot = True; await pg.screenshot(path=f'/tmp/bt-{m}-{name.replace(" ", "")[:6]}.png')
                    v = await pg.evaluate("""() => { const e = ['.t-roll', '.bbwh .bonusgo', '.sbtn.spin'].map(q => document.querySelector(q)).filter(Boolean).find(x => getComputedStyle(x).visibility === 'visible' && x.getBoundingClientRect().width); if (!e) return 'no button'; const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 3) return 'off screen ' + r.bottom; if (!(h && (h === e || e.contains(h)))) return 'covered by ' + (h && h.className); e.click(); return 'ok'; }""")
                    if v != 'ok': ok(False, f'{lab}: the button is there to press ({v})'); await pg.evaluate("(() => { const g = __casino.game; g.go ? g.go() : g.tripUI.tap(); })()")
                    pressed += 1
                await pg.wait_for_timeout(60)
            done = await pg.evaluate('window.__done'); m1 = await pg.evaluate("[__casino.money().cash, __casino.econ().bonusIn || 0]")
            ok(done and idle, f'{lab}: plays to the end, and stands still until you press'); ok(pressed == n, f'{lab}: one press for each spin ({pressed} of {n})')
            ok(abs(m1[0] - info['c0'] + info['bet'] - info['win'] - (m1[1] - info['b0'])) < .01, f"{lab}: pays exactly what was won (${info['win']:,.2f})"); ok(not errs, f'{lab}: no errors with the sound on {errs[:2]}')
            await c.close()
        # leaving in the middle, STOP on the first spin, and auto play
        c = await b.new_context(viewport={'width': 1600, 'height': 900}); pg = await c.new_page(); await c.add_init_script("if(!localStorage['altcasino.saves']){localStorage['altcasino.wallet']='60000';localStorage['altcasino.settings']=JSON.stringify({sound:true})}")
        await pg.goto('file:///home/claude/altitude-casino/dist/index.html'); await pg.wait_for_timeout(1000); await pg.evaluate("__casino.sit('slot:dragon', 0)"); await pg.wait_for_timeout(1200)
        win = await pg.evaluate("(() => { const o = Engine.slotSpin; let r; Engine.slotSpin = (m, b, st, mt) => { for (;;) { r = o(m, b, st, mt); if (r.hs && !r.fg) return r; } }; const g = __casino.game; g.auto = true; g.spin(); Engine.slotSpin = o; return r.win - r.bet; })()"); await pg.wait_for_timeout(500); await pg.evaluate("__casino.game.press('spin')")
        t = 0
        while not await pg.evaluate(WAITING) and t < 300: await pg.wait_for_timeout(100); t += 1
        ok(t > 25 and t < 300, f'STOP on the spin that wins the bonus doesn’t rush the bonus ({t / 10:.1f} s until your first respin), and auto play waits for you too')
        await pg.evaluate("document.querySelector('.sbar [data-k=\"lobby\"]').click()"); await pg.wait_for_timeout(9000); ok(await pg.evaluate("!__casino.game") and abs(await pg.evaluate("__casino.money().cash - (__casino.econ().bonusIn || 0)") - 60000 - win) < .01, f'leaving in the middle of a bonus keeps all of it ({win:+,.2f})')
        await b.close()
    print('ALL PASSED' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
asyncio.run(main())
