"""Frame cost of every kind of animation (2.0): records a Chrome performance trace while the table animates and reports
the main-thread work per frame. A 240 Hz screen gives each frame 4.17 ms; animations that only move GPU layers
(transform/opacity) need no layout or painting, so their per-frame cost stays far under that.

  python3 test/perf.py [dist/test.html]           (frames are uncapped: --disable-frame-rate-limit)
"""
import asyncio, json, sys, subprocess, time, collections, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = next((a for a in sys.argv[1:] if not a.startswith('--')), 'dist/test.html')
PORT = 8931
MAIN_EVENTS = {'Layout': 'layout', 'UpdateLayoutTree': 'style', 'Paint': 'paint', 'PrePaint': 'paint', 'Layerize': 'paint', 'UpdateLayer': 'paint',
               'FunctionCall': 'script', 'FireAnimationFrame': 'script', 'TimerFire': 'script', 'EventDispatch': 'script', 'RunMicrotasks': 'script', 'EvaluateScript': 'script'}
async def trace(pg, cdp, run, secs):
    chunks = []; done = asyncio.Event()
    cdp.on('Tracing.dataCollected', lambda e: chunks.extend(e['value'])); cdp.on('Tracing.tracingComplete', lambda e: done.set())
    await cdp.send('Tracing.start', {'categories': 'toplevel,devtools.timeline', 'transferMode': 'ReportEvents'})
    await pg.evaluate("window.__fr=0; window.__dt=[]; window.__run=(window.__run||0)+1; (function(run){ let last=0; (function f(t){ if (window.__run!==run) return; if(last) window.__dt.push(t-last); last=t; window.__fr++; requestAnimationFrame(f) })() })(window.__run)")
    t0 = time.time(); await run(); rest = secs - (time.time() - t0)
    if rest > 0: await pg.wait_for_timeout(int(rest * 1000))
    frames = await pg.evaluate("window.__fr"); el = time.time() - t0
    dts = sorted(await pg.evaluate("window.__dt")); await pg.evaluate("window.__run++")
    q = lambda f: dts[min(len(dts) - 1, int(len(dts) * f))] if dts else 0
    await cdp.send('Tracing.end'); await done.wait()
    mains = {(e['pid'], e['tid']) for e in chunks if e.get('ph') == 'M' and e.get('name') == 'thread_name' and e.get('args', {}).get('name') == 'CrRendererMain'}
    tasks = sorted(e['dur'] / 1000 for e in chunks if (e.get('pid'), e.get('tid')) in mains and e.get('ph') == 'X' and e.get('name') in ('RunTask', 'ThreadControllerImpl::RunTask'))
    long = sum(1 for d in tasks if d > 4.17); tp99 = tasks[int(len(tasks) * .99)] if tasks else 0
    why = collections.Counter()  # what the long tasks spent their time on
    for t in (e for e in chunks if (e.get('pid'), e.get('tid')) in mains and e.get('ph') == 'X' and e.get('name') in ('RunTask', 'ThreadControllerImpl::RunTask') and e.get('dur', 0) > 4170):
        for k in chunks:
            if k.get('ph') == 'X' and k.get('tid') == t['tid'] and k.get('pid') == t['pid'] and t['ts'] <= k['ts'] < t['ts'] + t['dur'] and k.get('name') not in ('RunTask', 'ThreadControllerImpl::RunTask'): why[k['name']] += k.get('dur', 0) / 1000
    main = [e for e in chunks if e.get('ph') == 'X' and e.get('name') in MAIN_EVENTS and e.get('dur')]
    # keep only outermost events per thread so nested work isn't counted twice
    by = collections.defaultdict(float); cnt = collections.Counter(); tids = collections.Counter(e['tid'] for e in main); mt = tids.most_common(1)[0][0] if tids else None
    ev = sorted([e for e in main if e['tid'] == mt], key=lambda e: e['ts']); end = -1
    for e in ev:
        k = MAIN_EVENTS[e['name']]; cnt[e['name']] += 1
        if e['ts'] >= end: by[k] += e['dur'] / 1000; end = e['ts'] + e['dur']
        elif k in ('layout', 'paint', 'style'): pass
    tot = sum(by.values())
    return {'why': dict((k, round(v, 1)) for k, v in why.most_common(6)), 'long': long, 'tp99': tp99, 'fps': frames / el, 'frames': frames, 'p50': q(.5), 'p95': q(.95), 'p99': q(.99), 'max': dts[-1] if dts else 0, 'ms_per_frame': tot / max(1, frames), 'layouts': cnt['Layout'], 'paints': cnt['Paint'], 'by': {k: round(v, 1) for k, v in by.items()}}

async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=str(ROOT / pathlib.Path(PAGE).parent), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    out = {}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--disable-frame-rate-limit', '--disable-gpu-vsync', '--autoplay-policy=no-user-gesture-required'])
            pg = await b.new_page(viewport={'width': 1600, 'height': 900}); cdp = await pg.context.new_cdp_session(pg)
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://127.0.0.1:{PORT}/{pathlib.Path(PAGE).name}'); await pg.wait_for_timeout(1500)
            await pg.fill('#sv-name', 'Perf'); await pg.click('#sv-go'); await pg.wait_for_timeout(900)
            if await pg.query_selector('#wl-go'): await pg.click('#wl-go'); await pg.wait_for_timeout(300)
            if await pg.query_selector('#testbtn'):
                await pg.click('#testbtn'); await pg.wait_for_timeout(300); await pg.fill('#tt-lv', '100'); await pg.click('#tt-set'); await pg.wait_for_timeout(500)
                for i in range(30):
                    if await pg.evaluate("!!document.querySelector('#lvok')"): await pg.click('#lvok'); await pg.wait_for_timeout(120)
            await pg.evaluate("document.querySelectorAll('.lvup').forEach(x=>x.remove())")
            G = "__casino.Net.view"
            async def sit(game):
                await pg.evaluate(f"openSetup({{game:'{game}',mode:'solo'}})"); await pg.wait_for_timeout(600); await pg.click('#su-sit'); await pg.wait_for_timeout(1500)
                if await pg.query_selector('#bc-go'): await pg.click('#bc-go'); await pg.wait_for_timeout(1200)
            async def leave():
                await pg.evaluate(f"(()=>{{ const v={G}; if (v) {{ __casino.Net.leaveLocal ? 0 : 0; }} }})()"); await pg.goto(f'http://127.0.0.1:{PORT}/{pathlib.Path(PAGE).name}'); await pg.wait_for_timeout(1500)
                if await pg.query_selector('#wl-go'): await pg.click('#wl-go')
                await pg.evaluate("document.querySelectorAll('.lvup').forEach(x=>x.remove())")
            # idle main menu (nothing should be working)
            out['menu idle'] = await trace(pg, cdp, lambda: asyncio.sleep(0), 2.0)
            # blackjack: bet, deal, stand, settle
            await sit('bj')
            async def bj():
                await pg.evaluate(f"{G}.addMain({G}.seats.indexOf({G}.me), 25)"); await pg.wait_for_timeout(100); await pg.evaluate(f"{G}.act('deal')"); await pg.wait_for_timeout(2400)
                for k in range(4):
                    await pg.evaluate(f"(()=>{{const v={G}; if((v.phase||'').includes('ins')) v.act('ins',{{take:false}}); v.act('play',{{act:'stand'}})}})()"); await pg.wait_for_timeout(350)
            out['blackjack hand'] = await trace(pg, cdp, bj, 6.0)
            await leave()
            # roulette: a full spin
            await sit('rou')
            async def rou():
                await pg.evaluate(f"(()=>{{const v={G}; const el=document.querySelector('#stage [data-k=\"n:17\"]'); el && el.dispatchEvent(new MouseEvent('click',{{bubbles:true}})); }})()"); await pg.wait_for_timeout(200)
                await pg.evaluate(f"{G}.act('deal')")
            out['roulette spin'] = await trace(pg, cdp, rou, 7.5)
            out['roulette idle'] = await trace(pg, cdp, lambda: asyncio.sleep(0), 2.0)
            await leave()
            # craps: a roll
            await sit('craps')
            async def craps():
                await pg.evaluate("(()=>{const el=document.querySelector('#stage [data-k=\"field\"]'); el && el.dispatchEvent(new MouseEvent('click',{bubbles:true}));})()"); await pg.wait_for_timeout(200)
                await pg.evaluate(f"{G}.act('deal')")
            out['craps roll'] = await trace(pg, cdp, craps, 4.0)
            await leave()
            print('errors', errs[:4])
    finally: srv.terminate()
    print(f"{'':16s} {'fps':>6s} {'frame p50':>9s} {'p99':>6s} {'main task p99':>13s} {'tasks >4.17ms':>13s} {'layouts':>8s} {'paints':>7s}   (ms; 240 Hz = 4.17 ms a frame)")
    for k, r in out.items(): print(f"{k:16s} {r['fps']:6.0f} {r['p50']:9.2f} {r['p99']:6.2f} {r['tp99']:13.2f} {r['long']:13d} {r['layouts']:8d} {r['paints']:7d}")
    if '--why' in sys.argv:
        for k, r in out.items(): print(k, r['why'])
    json.dump(out, open('/tmp/perf.json', 'w'), indent=1)
asyncio.run(main())
