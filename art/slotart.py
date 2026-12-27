"""Builds art/slotart.json for the slot machine art: letter outlines from the casino's own fonts and symbol shapes from
game-icons.net (Lorc, Delapouite and contributors, CC BY 3.0). Usage: python3 art/slotart.py path/to/@iconify-json/game-icons/icons.json"""
import json, re, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
ROOT = pathlib.Path(__file__).resolve().parents[1]
icons = json.load(open(sys.argv[1]))['icons']
NAMES = ['falling-star', 'sun', 'spartan-helmet', 'camping-tent', 'snowflake-2', 'big-wave', 'eclipse', 'comet-spark', 'star-swirl', 'polar-star', 'sun-radiations', 'golem-head', 'angel-wings', 'flag-objective', 'key', 'flame', 'feathered-wing', 'falling-rocks', 'firework-rocket', 'snowflake-1', 'wood-cabin', 'steam', 'round-star', 'hot-spices', 'panda', 'third-eye', 'infinity', 'spiked-dragon-head', 'tiger-head', 'turtle', 'pagoda', 'asian-lantern', 'gong', 'dragon-spiral', 'fluffy-flame', 'gold-bar', 'drum', 'lotus-flower', 'handheld-fan', 'crown-coin', 'lantern', 'dynamite', 'laurels-trophy', 'soccer-field', 'city-car', 'soccer-ball', 'speedometer', 'fire', 'lightning-helix', 'sparkles', 'coins-pile', 'checkered-flag', 'card-ace-spades', 'rolling-dices', 'open-treasure-chest', 'crown', 'lion', 'wolf-howl', 'shark-jaws', 'eagle-head', 'rocket-flight', 'double-dragon', 'cut-diamond', 'sperm-whale', 'crowned-skull', 'pegasus', 'galaxy', 'unicorn', 'griffin-symbol', 'jewel-crown', 'imperial-crown', 'slot-machine', 'calendar', 'laurel-crown', 'aztec-calendar-sun', 'mountains', 'mountain-climbing', 'peaks', 'mountaintop', 'hourglass', 'laurels', 'champions', 'money-stack', 'star-medal', 'diamond-trophy', 'compass', 'thumb-up', 'star-struck', 'clover', 'broken-heart', 'imp-laugh', 'take-my-money', 'rocket', 'dragon-head', 'heavy-lightning', 'trophy-cup', 'briefcase', 'piggy-bank', 'receive-money', 'swap-bag', 'gold-stack', 'shaking-hands', 'wax-seal', 'open-gate', 'poker-hand', 'open-book', 'star-key', 'campfire', 'brain', 'skeleton-key', 'pie-slice', 'night-sleep', 'pie-chart', 'sands-of-time', 'fruit-tree', 'padlock-open', 'keyring', 'key-card']
out = {'icons': {}, 'fonts': {}, 'credit': 'Symbol shapes: game-icons.net (Lorc, Delapouite and contributors), CC BY 3.0'}
for n in NAMES:
    ic = icons[n]; ds = re.findall(r'\sd="([^"]+)"', ic['body'])
    out['icons'][n] = {'w': ic.get('width', 512), 'h': ic.get('height', 512), 'd': ds}
for key, fam, w in [('serif', 'cinzel', 900), ('cond', 'barlow-condensed', 800)]:
    f = next((ROOT / 'desktop/fontpkgs').glob(f'*/package/files/{fam}-latin-{w}-normal.woff'))
    font = TTFont(str(f)); gs = font.getGlyphSet(); cmap = font.getBestCmap(); upm = font['head'].unitsPerEm
    chars = {}
    for ch in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$!?+':
        g = cmap.get(ord(ch));
        if not g: continue
        pen = SVGPathPen(gs); gs[g].draw(pen); chars[ch] = {'d': pen.getCommands(), 'adv': gs[g].width}
    out['fonts'][key] = {'upm': upm, 'asc': font['hhea'].ascent, 'cap': getattr(font['OS/2'], 'sCapHeight', 700), 'chars': chars}
(ROOT / 'art/slotart.json').write_text(json.dumps(out, separators=(',', ':')))
print('ok', len(out['icons']), {k: len(v['chars']) for k, v in out['fonts'].items()}, (ROOT / 'art/slotart.json').stat().st_size)
