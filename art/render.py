"""Render the game's images with the 3D studio (art/studio.js) and save them as WebP in src/img/.
Needs: art/node_modules (npm i in art/), Google Chrome, Playwright, Pillow.   python3 art/render.py [scene ...]
Studio 2.0 (path traced): jobs whose scene ends in 2 (pfp2, trophy2) path-trace with real studio light; `--pt` path-traces
the older scenes that end in finish(); a job with frames (see ANIM) renders a loop and saves an animated WebP."""
import asyncio, base64, io, pathlib, subprocess, sys, time
from PIL import Image
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT / 'src' / 'img'; OUT.mkdir(exist_ok=True)
JOBS = {  # name: (scene, width, height, arg, webp quality)
    'hero': ('hero', 2400, 1000, None, 80), 'hero-wide': ('hero', 2800, 880, 'wide', 78), 'cover-bj': ('bj', 1600, 900, None, 80), 'cover-uth': ('uth', 1600, 900, None, 80), 'cover-rou': ('rou', 1600, 900, None, 80),
    'tray': ('tray', 1200, 216, None, 82), 'wheel-bowl': ('wheelBowl', 1024, 1024, None, 84), 'wheel-rotor': ('wheelRotor', 1024, 1024, None, 86), **{f'room-{t}': ('room', 1920, 1080, t, 72) for t in ('low', 'main', 'high', 'salon', 'pres')},
    **{f'chipv-{v}': ('chipview', 256, 236, v, 88) for v in (1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000)}, 'shuffler': ('shuffler', 440, 330, None, 86),
    **{f'chip-{v}': ('chiptop', 256, 256, v, 88) for v in (1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000)},
    'cover-craps': ('craps', 1600, 900, None, 80), 'cover-bac': ('bac', 1600, 900, None, 80), 'cover-tcp': ('tcp', 1600, 900, None, 80),
    **{f'die-{v}': ('dieface', 160, 160, v, 90) for v in range(1, 7)},
    **{f'sl-{m}-{y}': ('slsym', 220, 220, f'{m}:{y}', 86) for m in ('dragon', 'fire', 'goal') for y in ('W', 'S', 'P1', 'P2', 'P3', 'P4')},
    **{f'sl-{m}-{y}': ('slsym', 220, 220, f'{m}:{y}', 86) for m in ('dragon', 'goal') for y in ('A', 'K', 'Q', 'J', 'T', 'N', 'O')},
    **{f'sl-fire-{y}': ('slsym', 220, 220, f'fire:{y}', 86) for y in ('Or', 'Og', 'Ob', 'Oy')},
    **{f'sl-pot-{c}': ('slpot', 260, 260, c, 86) for c in 'rgb'}, **{f'sl-bg-{m}': ('slbg', 1600, 1000, m, 72) for m in ('dragon', 'fire', 'goal')}, 'cover-slots': ('slcover', 1600, 900, None, 80),
    'cover-poker': ('pkcover', 1600, 900, None, 80),
    'menu-alpine': ('alpine', 2400, 1350, 'L', 80), 'menu-alpine-p': ('alpine', 1170, 2532, 'P', 80),
    **{f'pk-{t}-{o}': ('pktable', 1500 if o == 'L' else 940, 940 if o == 'L' else 1500, f'{t}:{o}', 74) for t in ('low', 'main', 'high', 'salon', 'pres') for o in 'LP'},
    **{f'card-{k}': ('ccard', 1200, 800, k, 88) for k in ('silver', 'gold', 'platinum', 'black')}, **{f'medal-{b}': ('medal', 192, 192, b, 90) for b in ('normal', 'high', 'mega', 'pres')}, **{f'ach-{b}': ('medal', 160, 160, b, 90) for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')}, **{f'ach-{c}-{b}': ('medal', 160, 160, f'{b}:{c}', 90) for c in ('bj', 'uth', 'tcp', 'rou', 'bac', 'craps') for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')},
    **{f'pfp-{k}': ('pfp', 256, 256, k, 88) for k in ('ace', 'dice', 'chest', 'bandit', 'crown', 'lion', 'wolf', 'shark', 'eagle', 'rocket', 'royal', 'dragon', 'diamond', 'whale', 'skull', 'pegasus', 'galaxy', 'unicorn', 'griffin', 'jewels')},
    **{f'tr-{k}': ('trophy', 240, 300, a, 88) for k, a in {'s7': 'cup:bronze:calendar', 's30': 'cup:silver:calendar', 's100': 'cup:gold:laurel-crown', 's365': 'cup:crystal:aztec-calendar-sun',
        'l25': 'obelisk:bronze:mountains', 'l50': 'obelisk:silver:mountain-climbing', 'l75': 'obelisk:gold:peaks', 'l100': 'obelisk:obsidian:mountaintop',
        'd10': 'star:bronze:hourglass', 'd100': 'star:gold:hourglass', 'w10': 'cup:silver:laurels', 'w52': 'cup:crystal:champions',
        'm1': 'cup:gold:money-stack', 'm100': 'obelisk:obsidian:crown-coin', 'p1500': 'star:gold:star-medal', 'p4000': 'star:crystal:diamond-trophy', 'all': 'star:silver:compass'}.items()},
    **{f'emo-{k}': ('emote', 160, 160, k, 88) for k in ('gg', 'nice', 'fire', 'wow', 'luck', 'ouch', 'lol', 'money', 'rain', 'dice', 'crown', 'rocket', 'dragon', 'whale', 'shock', 'jackpot', 'ice', 'champ', 'ggm')},
    **{f'btn-{c}': ('button', 256, 256, c, 90) for c in ('green', 'red', 'gold', 'blue', 'slate', 'teal', 'ivory', 'violet')}, 'mode-solo': ('modesolo', 1400, 820, None, 80), 'mode-multi': ('modemulti', 1400, 820, None, 80), 'puck-on': ('puck', 128, 128, 'on', 90), 'puck-off': ('puck', 128, 128, 'off', 90),
}
# Studio 2.0 jobs: name: (scene, w, h, arg, quality, samples, frames). frames > 0 makes an animated WebP loop.
JOBS2 = {}
def fonts_css():
    import re
    fp = ROOT / 'desktop/fontpkgs'; css = ''
    for fam, slug, w in [('Cinzel', 'cinzel', 700), ('Cinzel', 'cinzel', 600), ('Barlow Condensed', 'barlow-condensed', 700)]:
        f = next(fp.glob(f'*/package/files/{slug}-latin-{w}-normal.woff2'))
        css += "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/woff2;base64,%s)}\n" % (fam, w, base64.b64encode(f.read_bytes()).decode())
    (ROOT / 'art/fonts.css').write_text(css)
async def main(names):
    fonts_css()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8812', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://127.0.0.1:8812/art/studio.html'); await pg.wait_for_function('window.studioReady', timeout=30000)
            pt = '--pt' in sys.argv
            for name in names:
                if name in JOBS2:  # path traced, maybe animated
                    scene, w, h, arg, q, samples, frames = JOBS2[name]; t = time.time(); ims = []
                    for f in range(max(1, frames)):
                        await pg.evaluate('n => { window.PT_MODE.samples = n; }', samples)
                        url = await pg.evaluate('([s, w, h, a]) => renderScene(s, w, h, a)', [scene, w, h, f'{arg}@{f}/{frames}' if frames else arg])
                        ims.append(Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1]))).convert('RGBA'))
                        await pg.reload(); await pg.wait_for_function('window.studioReady', timeout=30000)
                    if frames: ims[0].save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6, save_all=True, append_images=ims[1:], duration=int(2400 / frames), loop=0)
                    else: ims[0].save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6)
                    print(f'{name}: {w}x{h}{f" x{frames} frames" if frames else ""}, {(OUT / f"{name}.webp").stat().st_size // 1024} KB, {time.time() - t:.0f}s'); continue
                scene, w, h, arg, q = JOBS[name]; t = time.time()
                if pt: await pg.evaluate('() => { window.PT_MODE.on = true; window.PT_MODE.samples = 256; }')
                url = await pg.evaluate('([s, w, h, a]) => renderScene(s, w, h, a)', [scene, w, h, arg])
                im = Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1])))
                if name.startswith('card-'):  # the credit card: cropped to the card itself (plus its shadow), so the page can print on its face
                    a = im.convert('RGBA').split()[3].point(lambda v: 255 if v > 200 else 0); bb = a.getbbox(); pad = 14
                    im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
                im.save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6)
                print(f'{name}: {w}x{h}, {(OUT / f"{name}.webp").stat().st_size // 1024} KB, {time.time() - t:.0f}s', errs[-1:] if errs else '')
                await pg.reload(); await pg.wait_for_function('window.studioReady', timeout=30000)
            await b.close()
    finally: srv.kill()
asyncio.run(main([a for a in sys.argv[1:] if not a.startswith('--')] or list(JOBS)))
