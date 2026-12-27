"""Render the game's images with the 3D studio (art/studio.js) and save them as WebP in src/img/.
Needs: art/node_modules (npm i in art/), Google Chrome, Playwright, Pillow.   python3 art/render.py [scene ...]
Studio 2.0 (path traced): jobs whose scene ends in 2 (pfp2, trophy2) path-trace with real studio light; `--pt` path-traces
the older scenes that end in finish(); a job with frames (see ANIM) renders a loop and saves an animated WebP."""
import json, asyncio, base64, io, pathlib, subprocess, sys, time
import os
from PIL import Image
PORT = os.environ.get('RENDER_PORT', '8812')  # a second render can run beside the first on another port
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from clean import clean, strip
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; OUT = ROOT / 'src' / 'img'; OUT.mkdir(exist_ok=True)
ST = [f's{i}' for i in range(1, 11)]  # the ten stages
JOBS = {**{f'room-{t}': ('room', 1920, 1080, t, 80) for t in ST}, **{f'pk-{t}-{o}': ('pktable', 1500 if o == 'L' else 940, 940 if o == 'L' else 1500, f'{t}:{o}', 76) for t in ST for o in 'LP'}, **{f'chip{q}-{v}': ('chip' + ('view' if q else 'top'), 320, 295 if q else 320, v, 88) for v in (50000000, 100000000, 500000000) for q in ('v', '')},  # name: (scene, width, height, arg, webp quality)
    'hero': ('hero', 2400, 1000, None, 80), 'hero-wide': ('hero', 2800, 880, 'wide', 78), 'cover-bj': ('bj', 1600, 900, None, 80), 'cover-uth': ('uth', 1600, 900, None, 80), 'cover-rou': ('rou', 1600, 900, None, 80),
    'bg-hall': ('bghall', 1920, 1080, None, 82),
    'tray': ('tray', 1200, 216, None, 82), 'wheel-bowl': ('wheelBowl', 1024, 1024, None, 84), 'wheel-rotor': ('wheelRotor', 1024, 1024, None, 86), **{f'room-{t}': ('room', 1920, 1080, t, 72) for t in ('low', 'main', 'high', 'salon', 'pres')},
    **{f'chipv-{v}': ('chipview', 320, 295, v, 88) for v in (1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000)}, 'shuffler': ('shuffler', 440, 330, None, 86),
    **{f'chip-{v}': ('chiptop', 320, 320, v, 88) for v in (1, 5, 25, 100, 500, 1000, 5000, 25000, 100000, 500000, 1000000, 5000000, 10000000)},
    'cover-craps': ('craps', 1600, 900, None, 80), 'cover-bac': ('bac', 1600, 900, None, 80), 'cover-tcp': ('tcp', 1600, 900, None, 80),
    **{f'die-{v}': ('dieface', 160, 160, v, 90) for v in range(1, 7)},
    **{f'sl-bg-{m}': ('eastbg', 1920, 1200, m, 78) for m in ('dragon', 'fire')}, **{f'sl-bg-{m}': ('wildbg', 1920, 1200, m, 78) for m in ('plains', 'oil')}, 'oi-field': ('wildbg', 1872, 1300, 'field', 82), 'cover-slots': ('slcover', 1600, 900, None, 80),
    **{f'pk-trail-{k}': ('pktrail', 2000, 3200, k, 78) for k in ('day', 'night')}, 'sl-bg-peak': ('pkbg', 1920, 1200, 'day', 76), 'sl-bg-peakn': ('pkbg', 1920, 1200, 'night', 76), 'sl-bg-blow': ('bbbg', 1920, 1200, '', 78),
    'cover-poker': ('pkcover', 1600, 900, None, 80),
    'menu-alpine': ('alpine', 2400, 1350, 'L', 80),
    **{f'card-{k}': ('ccard', 1200, 800, k, 88) for k in ('silver', 'gold', 'platinum', 'black')}, **{f'medal-{b}': ('medal', 192, 192, b, 90) for b in ('normal', 'high', 'mega', 'pres')}, **{f'ach-{b}': ('medal', 160, 160, b, 90) for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')}, **{f'ach-{c}-{b}': ('medal', 160, 160, f'{b}:{c}', 90) for c in ('bj', 'uth', 'tcp', 'rou', 'bac', 'craps') for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')},
    **{f'pfp-{k}': ('pfp', 256, 256, k, 88) for k in ('ace', 'dice', 'chest', 'bandit', 'crown', 'lion', 'wolf', 'shark', 'eagle', 'rocket', 'royal', 'dragon', 'diamond', 'whale', 'skull', 'pegasus', 'galaxy', 'unicorn', 'griffin', 'jewels')},
    **{f'tr-{k}': ('trophy', 240, 300, a, 88) for k, a in {'s7': 'cup:bronze:calendar', 's30': 'cup:silver:calendar', 's100': 'cup:gold:laurel-crown', 's365': 'cup:crystal:aztec-calendar-sun',
        'l25': 'obelisk:bronze:mountains', 'l50': 'obelisk:silver:mountain-climbing', 'l75': 'obelisk:gold:peaks', 'l100': 'obelisk:obsidian:mountaintop',
        'd10': 'star:bronze:hourglass', 'd100': 'star:gold:hourglass', 'w10': 'cup:silver:laurels', 'w52': 'cup:crystal:champions',
        'm1': 'cup:gold:money-stack', 'm100': 'obelisk:obsidian:crown-coin', 'p1500': 'star:gold:star-medal', 'p4000': 'star:crystal:diamond-trophy', 'all': 'star:silver:compass'}.items()},
    **{f'emo-{k}': ('emote', 160, 160, k, 88) for k in ('gg', 'nice', 'fire', 'wow', 'luck', 'ouch', 'lol', 'money', 'rain', 'dice', 'crown', 'rocket', 'dragon', 'whale', 'shock', 'jackpot', 'ice', 'champ', 'ggm')},
    **{f'btn-{c}': ('button', 256, 256, c, 90) for c in ('green', 'red', 'gold', 'blue', 'slate', 'teal', 'ivory', 'violet')}, 'mode-solo': ('modesolo', 1400, 820, None, 80), 'mode-multi': ('modemulti', 1400, 820, None, 80), 'puck-on': ('puck', 128, 128, 'on', 90), 'puck-off': ('puck', 128, 128, 'off', 90),
}
# 4K versions of the big pictures (--4k writes them to src/img4k; the pages pick them up, see build.py)
K4 = {'menu-alpine': (3840, 2160), 'bg-hall': (3200, 1800), 'hero': (3840, 1600), 'hero-wide': (3840, 1207), 
  **{f'sl-bg-{m}': (3840, 2400) for m in ('dragon', 'fire', 'blow', 'plains', 'oil')}, **{f'pk-{t}-L': (3000, 1880) for t in ST}, **{f'pk-{t}-P': (1880, 3000) for t in ST},
  **{f'cover-{g}': (2560, 1440) for g in ('bj', 'uth', 'rou', 'craps', 'bac', 'tcp', 'slots', 'poker')}, 'mode-solo': (2400, 1406), 'mode-multi': (2400, 1406),
  'tray': (2400, 432), 'shuffler': (880, 660),
  'wheel-bowl': (2048, 2048), 'wheel-rotor': (2048, 2048), **{f'card-{k}': (1800, 1200) for k in ('silver', 'gold', 'platinum', 'black')}}
# Studio 2.0 jobs: name: (scene, w, h, arg, quality, samples, frames, path-trace an older scene). frames > 0 makes an animated WebP loop.
PFP_IDS = ('ace', 'dice', 'chest', 'bandit', 'crown', 'lion', 'wolf', 'shark', 'eagle', 'rocket', 'royal', 'dragon', 'diamond', 'whale', 'skull', 'pegasus', 'galaxy', 'unicorn', 'griffin', 'jewels')
TROPHY = {'s7': 'cup:bronze:calendar:Week Warrior', 's30': 'cup:silver:calendar:Monthly Regular', 's100': 'cup:gold:laurel-crown:Centurion', 's365': 'cup:crystal:aztec-calendar-sun:A Year at the Summit',
  'l25': 'obelisk:bronze:mountains:Base Camp', 'l50': 'obelisk:silver:mountain-climbing:Halfway Up', 'l75': 'obelisk:gold:peaks:Above the Clouds', 'l100': 'obelisk:obsidian:mountaintop:The Summit',
  'd10': 'star:bronze:hourglass:Daily Grind', 'd100': 'star:gold:hourglass:Hundred Days', 'w10': 'cup:silver:laurels:Weekly Warrior', 'w52': 'cup:crystal:champions:Season Champion',
  'm1': 'cup:gold:money-stack:Millionaire', 'm100': 'obelisk:obsidian:crown-coin:Midas', 'p1500': 'star:gold:star-medal:Collector', 'p4000': 'star:crystal:diamond-trophy:Hall of Fame', 'all': 'star:silver:compass:Grand Tour'}
JOBS2 = {**{f'pfp-{k}': ('pfp2', 320, 320, k, 88, 128, 0, False) for k in PFP_IDS},
  **{f'pfpa-{k}': ('pfp2', 192, 192, k, 82, 64, 16, False) for k in ('galaxy', 'unicorn', 'griffin', 'jewels')},  # Mythic pictures move
  **{f'tr-{k}': ('trophy2', 300, 375, a, 88, 128, 0, False) for k, a in TROPHY.items()},
  **{f'gp-{k}': ('gpiece', 760, 700, k, 90, 44, 0, False) for k in ('bj', 'free', 'match', 'dx', 'ddm', 'uth', 'tcp', 'bac', 'ez', 'poker', 'rou', 'craps', 'crapless', 'dragon', 'fire', 'goal', 'peak', 'blow', 'djw', 'hcf', 'pgp', 'smt', 'plains', 'oil', 'bingo', 's0', 's1', 's2', 's3')},
  **{f'bg-ball-{l.lower()}': ('bgpiece', 240, 240, f'ball:{l}', 90, 64, 0, False) for l in 'BINGO'}, 'bg-daub-blue': ('bgpiece', 420, 520, 'daub:#1f63d8', 90, 64, 0, False), 'bg-daub-red': ('bgpiece', 420, 520, 'daub:#d6283c', 90, 64, 0, False),
  # Powder Peak Tycoon (2.1)
  **{f'pk-b-{k}': ('pkb', 560, 524, k, 88, 22, 0, False) for k in ('L1', 'L2', 'L3', 'H1', 'H2', 'H3', 'C1', 'C2', 'C3')}, 'pk-cat': ('pkcat', 560, 460, 'cat', 90, 56, 0, False), 'pk-car': ('pkcat', 360, 480, 'car', 90, 48, 0, False), 'pk-coin': ('pkcat', 200, 200, 'coin', 90, 64, 0, False), 'pk-gold': ('pkcat', 400, 300, 'gold', 90, 48, 0, False),
  **{f'sl-peak-{k}': ('pksym', 420, 420, k, 88, 36, 0, False) for k in ('W', 'S', 'Ol', 'Oh', 'Oc', 'P1', 'P2', 'P3', 'P4', 'A', 'K', 'Q', 'J', 'T', 'N')}, **{f'pk-pad-{k}': ('pkpad', 400, 300, k, 88, 18, 0, False) for k in ('cash', 'lift', 'spring', 'chalet', 'fest', 'slide', 'peak', 'start')},
  **{f'pk-lodge-{k}': ('pklodge', 900, 675, k, 88, 14, 0, False) for k in ('off', 'on')},
  **{f'mi-{k}': ('mico', 480, 480, k, 90, 56, 0, False) for k in ('chal', 'rew', 'ach', 'fr', 'cash', 'bank', 'opts', 'save', 'play')},
  'pog-pot': ('pog', 340, 340, 'pot', 90, 72, 0, False), 'pog-coin': ('pog', 120, 120, 'coin', 90, 96, 0, False),
  # Turbo Strikers (2.2)
  **{f'sl-goal-{k}': ('gssym', 420, 420, k, 88, 36, 0, False) for k in ('W', 'S', 'P1', 'P2', 'P3', 'P4', 'O', 'A', 'K', 'Q', 'J', 'T', 'N')}, 'gs-car': ('gssym', 420, 640, 'car', 88, 40, 0, False), 'gs-gold': ('gssym', 420, 420, 'G', 90, 48, 0, False), 'pk-catg': ('pkcat', 560, 460, 'catg', 90, 72, 0, False),
  # Big Bad Blowdown (2.4). The wolf: 0 at rest, 1-4 breathing in, 5-7 blowing, 8 out of breath, 9 laughing
  # Jade Dragon and Firecracker Festival (2.5): symbols, the living dragon's parts, the lion, the pots
  **{f'sl-dragon-{k}': ('jdsym', 440, 440, k, 88, 34, 0, False) for k in ('W', 'S', 'P1', 'P2', 'P3', 'P4', 'O', 'A', 'K', 'Q', 'J', 'T', 'N')}, **{f'sl-fire-{k}': ('ffsym', 440, 440, k, 88, 34, 0, False) for k in ('W', 'S', 'P1', 'P2', 'P3', 'P4', 'Or', 'Og', 'Ob', 'Oy', 'A', 'K', 'Q', 'J', 'T', 'N')},
  **{f'sl-pot-{c}': ('ffpot', 440, 440, c, 88, 34, 0, False) for c in 'rgb'}, 'ff-cr': ('ffsym', 260, 260, 'cr', 88, 34, 0, False), **{f'ff-lion-{i}': ('fflion', 620, 620, json.dumps(q), 88, 30, 0, False) for i, q in enumerate(({'open': .12}, {'open': .5}, {'open': .95}, {'open': .12, 'lid': .95}, {'open': .3, 'look': [.35, .1]}))},
  **{f'sl-plains-{k}': ('plsym', 440, 440, k, 88, 34, 0, False) for k in ('W', 'S', 'P1', 'P2', 'P3', 'P4', 'A', 'K', 'Q', 'J', 'T', 'N')}, **{f'sl-oil-{k}': ('oisym', 440, 440, k, 88, 34, 0, False) for k in ('W', 'S', 'P1', 'P2', 'P3', 'P4', 'O', 'A', 'K', 'Q', 'J', 'T', 'N', 'br')},
  **{f'pl-run-{i}': ('plrun', 480, 330, f'{i}/8', 86, 26, 0, False) for i in range(8)}, **{f'oi-pump-{i}': ('oipump', 380, 330, f'{i}/8', 86, 28, 0, False) for i in range(8)}, 'oi-stake': ('oipump', 300, 260, 'stake', 86, 28, 0, False), **{f'oi-dusty-{i}': ('oidusty', 460, 500, json.dumps(q), 88, 30, 0, False) for i, q in enumerate(({'open': .1}, {'open': .1, 'lid': .95}, {'open': .95, 'look': [0, .3], 'turn': .35, 'pitch': -.08}, {'open': .45, 'look': [.3, .1], 'turn': .6}))},
  'jd-body': ('jdpart', 720, 600, 'body', 90, 40, 0, False), 'jd-tail': ('jdpart', 400, 400, 'tail', 88, 34, 0, False), 'jd-leg': ('jdpart', 440, 370, 'leg', 88, 34, 0, False), 'jd-leg2': ('jdpart', 440, 370, 'leg2', 88, 34, 0, False), **{f'jd-head-{i}': ('jdpart', 791, 690, 'head:' + json.dumps(q), 88, 30, 0, False) for i, q in enumerate(({'open': .06, 'side': 1.0}, {'open': .06, 'side': 1.0, 'lid': .95}, {'open': .4, 'side': 1.0}, {'open': .85, 'side': 1.0, 'lid': .3}))},
  **{f'sl-blow-{k}': ('bbsym', 440, 440, k, 88, 34, 0, False) for k in ('W', 'S', 'Sg', 'P1', 'P2', 'P3', 'P4', 'O', 'A', 'K', 'Q', 'J', 'T', 'N')}, 'bb-ham': ('bbsym', 480, 480, 'ham', 88, 34, 0, False),
  **{f'bb-h{k}': ('bbhouse', 520, 520, str(k), 88, 36, 0, False) for k in (1, 2, 3)}, **{f'bb-f{k}': ('bbframe', 400, 400, str(k), 86, 30, 0, False) for k in (1, 2, 3)}, 'bb-wheel': ('bbwheel', 900, 900, '8', 86, 26, 0, False), 'bb-gwheel': ('bbwheel', 900, 900, '6g', 86, 26, 0, False), 'bb-hub': ('bbwheel', 360, 360, 'hub', 88, 34, 0, False),
  **{f'bb-wolf-{i}': ('bbwolf', 620, 680, json.dumps(dict(res=200, dist=10.9, cx=.05, cy=.25, **a)), 86, 30, 0, False) for i, a in enumerate([dict(lid=.24), dict(puff=.25, arms=.25, pitch=-.07, lid=.3), dict(puff=.5, arms=.5, pitch=-.14, lid=.34, brow=.7), dict(puff=.78, arms=.8, pitch=-.2, lid=.4, brow=.3), dict(puff=1, arms=1, pitch=-.26, lid=.5, brow=-.2),
     dict(blow=1, puff=.8, arms=1, pitch=.1, scarf=.8, lid=.55, ears=.8), dict(blow=.9, puff=.55, arms=.95, pitch=.13, scarf=1, lid=.6, ears=1), dict(blow=.75, puff=.3, arms=.85, pitch=.15, scarf=.85, lid=.62, ears=.9), dict(open=.6, tongue=1, lid=.72, brow=-1, arms=.12, pitch=.16, ears=.7), dict(open=1, tongue=.4, lid=.3, brow=.8, arms=0, pitch=-.12)])},
  'logo': ('logo', 640, 640, '', 90, 160, 0, False), 'logo-tile': ('logo', 512, 512, 'tile', 92, 128, 0, False), 'wordmark': ('wordmark', 1200, 174, 'ALTITUDE', 92, 128, 0, False),
  **{f'medal-{b}': ('medal', 192, 192, b, 90, 80, 0, True) for b in ('normal', 'high', 'mega', 'pres')},
  **{f'ach-{b}': ('medal', 160, 160, b, 90, 80, 0, True) for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')},
  **{f'ach-{c}-{b}': ('medal', 160, 160, f'{b}:{c}', 90, 80, 0, True) for c in ('bj', 'uth', 'tcp', 'rou', 'bac', 'craps', 'cards', 'slot', 'climb', 'bingo') for b in ('bronze', 'silver', 'gold', 'platinum', 'feat', 'locked')}}
JOBS2.update({f'tr-{k}': ('trophy2', 300, 375, a, 88, 128, 0, False) for k, a in {'x1': 'cup:bronze:mountains:First Ascent', 'x10': 'obelisk:crystal:cut-diamond:Ten Times Up', 'x25': 'cup:crystal:infinity:Immortal'}.items()})
# Prestige: pfp-x<n> the badge, rkb-x<n> the badge with a clear middle for the level, rkr-x<n> the picture frame (art/ranks.js; faces from art/ranks/tex.py)
JOBS2.update({**{f'pfp-x{n}': ('rank', 368, 368, str(n), 88, 48, 0, False) for n in range(1, 26)}, **{f'rkb-x{n}': ('rank', 168, 168, f'{n}:b', 86, 44, 0, False) for n in range(1, 26)}, **{f'rkr-x{n}': ('rkring', 288, 288, str(n), 86, 44, 0, False) for n in range(1, 26)}})
JOBS2.update({**{f'bg-x-{k}': ('bgextra', 480, 380, k, 90, 72, 0, False) for k in ('dn', 'sp', 'lb')}, **{f'bg-daub-{k}': ('bgpiece', 420, 520, f'daub:{c}', 90, 64, 0, False) for k, c in {'green': '#12824a', 'violet': '#7430c4', 'orange': '#ee7a10', 'teal': '#0a8fa0', 'gold': 'gold', 'glitter': 'glitter', 'prism': 'prism'}.items()}, 'tr-bg56': ('trophy2', 300, 375, 'cup:gold:round-star:Lights Out', 88, 128, 0, False), 'tr-bgpots': ('trophy2', 300, 375, 'cup:crystal:coins-pile:Both Pots', 88, 128, 0, False)})
JOBS2.update({'bg-counter': ('bgcounter', 804, 600, '', 90, 72, 0, False)})  # the bingo caller's counter, drum and cup (art/hall.js)
JOBS2.update({f'pt-{k}': ('perk', 330, 330, k, 88, 48, 0, False) for k in [b + str(i) for b in 'ABCD' for i in range(1, 7)] + ['coin', 'token']})  # the perk tree's medals (Prestige)
RKFACE = lambda name: {} if not name.startswith(('pfp-x', 'rkb-x')) else {name.split('-x')[1]: 'data:image/png;base64,' + base64.b64encode(open(f"/tmp/rk/f-{name.split('-x')[1]}.png", 'rb').read()).decode()}
def fonts_css():
    import re
    fp = ROOT / 'desktop/fontpkgs'; css = ''
    for fam, slug, w in [('Cinzel', 'cinzel', 700), ('Cinzel', 'cinzel', 600), ('Barlow Condensed', 'barlow-condensed', 700)]:
        f = next(fp.glob(f'*/package/files/{slug}-latin-{w}-normal.woff2'))
        css += "@font-face{font-family:'%s';font-weight:%d;src:url(data:font/woff2;base64,%s)}\n" % (fam, w, base64.b64encode(f.read_bytes()).decode())
    (ROOT / 'art/fonts.css').write_text(css)
async def main(names):
    fonts_css()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
            pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://127.0.0.1:' + PORT + '/art/studio.html'); await pg.wait_for_function('window.studioReady', timeout=30000)
            pt = '--pt' in sys.argv
            for name in names:
                if name in JOBS2:  # path traced, maybe animated
                    scene, w, h, arg, q, samples, frames, old = JOBS2[name]; t = time.time(); ims = []
                    if '--draft' in sys.argv: w, h, samples = w * 3 // 4, h * 3 // 4, 10  # a quick look
                    for f in range(max(1, frames)):
                        if name.startswith(('pfp-x', 'rkb-x')): await pg.evaluate('f => { window.RKFACE = f; }', RKFACE(name))
                        await pg.evaluate('([n, old]) => Object.assign(window.PT_MODE, { samples: n, denoise: {}, on: old, env: old ? .35 : .6, softbox: old ? 1.6 : 0, hdri: "studio" })', [samples, old])
                        url = await pg.evaluate('([s, w, h, a]) => renderScene(s, w, h, a)', [scene, w, h, f'{arg}@{f}/{frames}' if frames else arg])
                        ims.append(Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1]))).convert('RGBA'))
                        await pg.reload(); await pg.wait_for_function('window.studioReady', timeout=30000)
                    if not frames and name.startswith(('gp-', 'bg-', 'pk-', 'sl-', 'bb-', 'gs-', 'jd-', 'ff-', 'pl-', 'oi-', 'pfp-x', 'rkb-x', 'rkr-x', 'pt-')) and '--draft' not in sys.argv: ims = [strip(ims[0]) if name == 'jd-body' else clean(ims[0])]  # the path tracer's grain
                    if name.startswith(('sl-dragon-', 'sl-fire-', 'sl-pot-', 'sl-plains-', 'sl-oil-')) and '--draft' not in sys.argv: ims = [ims[0].resize((400, 400), Image.LANCZOS)]
                    if name.startswith('gp-') and '--draft' not in sys.argv: ims = [ims[0].resize((608, 560), Image.LANCZOS)]
                    sg = os.path.join(ROOT, 'art/ink/signs', name[3:] + '.webp')
                    if name.startswith('gp-') and os.path.exists(sg): # the machine's 2D star, standing on the cabinet (turned a little, like the cabinet)
                        _k = ims[0].width / 760; _s = Image.open(sg).convert('RGBA').resize((int(220 * _k), int(220 * _k)), Image.LANCZOS); _l = Image.new('RGBA', ims[0].size); _l.paste(_s, (int(270 * _k), int(191 * _k) - _s.getbbox()[3])); ims = [Image.alpha_composite(ims[0].convert('RGBA'), _l)]
                    if name.startswith(('sl-peak-', 'sl-goal-', 'sl-blow-', 'pk-')) and '--draft' not in sys.argv: ims = [ims[0].resize({'pk-b': (440, 412), 'pk-c': (w * 3 // 4, h * 3 // 4), 'pk-p': (300, 225), 'pk-g': (300, 225), 'pk-l': (900, 675), 'sl-p': (300, 300), 'sl-g': (300, 300), 'sl-b': (320, 320)}[name[:4]], Image.LANCZOS)]
                    if name.startswith(('pfp-x', 'rkb-x', 'rkr-x')) and '--draft' not in sys.argv: ims = [ims[0].resize({'p': (320, 320), 'rkb': (112, 112), 'rkr': (256, 256)}[name.split('-')[0] if name[0] == 'r' else 'p'], Image.LANCZOS)]
                    if name.startswith('pt-') and '--draft' not in sys.argv: ims = [ims[0].resize((256, 256), Image.LANCZOS)]
                    if name.startswith('mi-'): ims = [ims[0].resize((400, 400) if name == 'mi-play' else (208, 208), Image.LANCZOS)]  # rendered large, shrunk: crisp edges, no grain
                    if frames: ims[0].save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6, save_all=True, append_images=ims[1:], duration=int(2400 / frames), loop=0)
                    else: ims[0].save(OUT / f'{name}.webp', 'WEBP', quality=q, method=6)
                    print(f'{name}: {w}x{h}{f" x{frames} frames" if frames else ""}, {(OUT / f"{name}.webp").stat().st_size // 1024} KB, {time.time() - t:.0f}s'); continue
                scene, w, h, arg, q = JOBS[name]; t = time.time(); out = OUT
                if '--4k' in sys.argv and name in K4: w, h = K4[name]; out = OUT.parent / 'img4k'; out.mkdir(exist_ok=True)
                if pt: await pg.evaluate('() => { window.PT_MODE.on = true; window.PT_MODE.samples = 256; }')
                url = await pg.evaluate('([s, w, h, a]) => renderScene(s, w, h, a)', [scene, w, h, arg])
                im = Image.open(io.BytesIO(base64.b64decode(url.split(',', 1)[1])))
                if name.startswith('card-'):  # the credit card: cropped to the card itself (plus its shadow), so the page can print on its face
                    a = im.convert('RGBA').split()[3].point(lambda v: 255 if v > 200 else 0); bb = a.getbbox(); pad = round(14 * im.width / 1200)  # same shape at any size
                    im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
                im.save(out / f'{name}.webp', 'WEBP', quality=q, method=6)
                print(f'{name}: {w}x{h}, {(out / f"{name}.webp").stat().st_size // 1024} KB, {time.time() - t:.0f}s', errs[-1:] if errs else '', flush=True)
                await pg.reload(); await pg.wait_for_function('window.studioReady', timeout=30000)
            await b.close()
    finally: srv.kill()
asyncio.run(main([a for a in sys.argv[1:] if not a.startswith('--')] or list(JOBS)))
