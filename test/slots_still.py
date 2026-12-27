"""Slot pictures: the regular ones (P1-P4) sit still until they're part of a win; wilds, bonus symbols and prize balls always move.
Runs through a local server, where every picture has a readable address."""
import asyncio, os, re, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8831; bad = 0
def ok(c, m):
    global bad; print('PASS' if c else 'FAIL', m, flush=True); bad += not c
SHOT = """()=>[...document.querySelectorAll('.reels .cell')].map(c=>{const i=c.querySelector('img'),r=c.getBoundingClientRect(),q=document.querySelector('.reels').getBoundingClientRect();if(!i||r.top+r.height/2<q.top||r.top+r.height/2>q.bottom)return null;const m=/art\\/(s[law])-[a-z]+-(\\w+)\\./.exec(i.src);return m&&{pre:m[1],sym:m[2],hit:c.classList.contains('hit')}}).filter(Boolean)"""
FORCE = """([m,k])=>{const E=window.Engine,o=E.slotSpin;E.slotSpin=function(...a){for(let i=0;i<4e5;i++){const r=o.apply(this,a);if([r.hs,r.fg,r.burst,r.match,r.build,r.wheel,r.herd,r.thunder,r.check,r.field,r.smash].some(v=>Array.isArray(v)?v.length:v))continue;const w=(r.wins||[]).map(x=>x.s||x.sym);if(k==='win'?w.some(s=>/^P/.test(s)):!w.length)return r}throw Error('no spin')};window.__put=()=>{E.slotSpin=o}}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for m in (sys.argv[1:] or ['dragon', 'fire', 'goal', 'blow', 'plains', 'oil']):
            c = await b.new_context(viewport={'width': 1280, 'height': 760}); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); got = []; pg.on('request', lambda r: got.append(r.url))
            await pg.add_init_script("localStorage['altcasino.wallet']='50000';localStorage['altcasino.settings']=JSON.stringify({sound:false,slotSpeed:'fast'})")
            await pg.goto(f'http://localhost:{PORT}/'); await pg.wait_for_function('window.__casino', timeout=60000); await pg.evaluate('m=>__casino.floor("slot:"+m)', m); await pg.wait_for_selector(f'[data-play="slot:{m}"]', state='attached', timeout=60000); early = [u for u in got if re.search(r'/s[aw]-', u)]
            await pg.evaluate("m=>document.querySelector('[data-play=\"slot:'+m+'\"]').click()", m); await pg.wait_for_timeout(5000)
            reg = lambda s: re.match(r'P\d$', s['sym'])
            def still(S, when): ok(S and all(s['pre'] == 'sl' for s in S if reg(s)), f'{m}: {when}, the {sum(1 for s in S if reg(s))} regular pictures are still'); mv = [s for s in S if re.match(r'(W|S|O)', s['sym'])]; ok(all(s['pre'] != 'sl' for s in mv), f'{m}: {when}, {len(mv)} wild, bonus or prize symbols move')
            ok(not early, f'{m}: the menu downloads no moving pictures'); still(await pg.evaluate(SHOT), 'when you sit down')
            await pg.evaluate(FORCE, [m, 'win']); await pg.evaluate("document.querySelector('.sdeck .spin').click()"); await pg.wait_for_selector('.reels.show .cell.hit', timeout=60000); await pg.wait_for_timeout(500); S = await pg.evaluate(SHOT); H = [s for s in S if s['hit'] and reg(s)]
            ok(H and all(s['pre'] != 'sl' for s in H), f"{m}: on a win, the {len(H)} winning pictures move ({', '.join(sorted({s['pre'] + '-' + s['sym'] for s in H}))})"); R = [s for s in S if not s['hit'] and reg(s)]; ok(all(s['pre'] == 'sl' for s in R), f'{m}: on a win, the other {len(R)} stay still')
            await pg.evaluate("window.__put()"); await pg.evaluate(FORCE, [m, 'lose']); await pg.wait_for_timeout(4000); await pg.evaluate("document.querySelector('.sdeck .spin').click()"); await pg.wait_for_timeout(9000); still(await pg.evaluate(SHOT), 'after the next spin'); ok(not errs, f'{m}: no errors {errs}'); await c.close()
        await b.close()
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PORT)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
try: asyncio.run(main())
finally: srv.terminate()
print('ALL PASSED' if not bad else f'{bad} FAILED'); sys.exit(bool(bad))
