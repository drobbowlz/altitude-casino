"""Draws the parts of Barnaby, the bingo caller (art/ink/caller.js), and saves them for the game.

    python3 art/ink/caller.py          src/img/bc-<part>.webp and src/caller.json (each part's place on the sheet, and the joints)
    python3 art/ink/caller.py --look   only /tmp/ink/caller-parts.png
"""
import io, json, os, subprocess, sys
from PIL import Image
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); IMG = os.path.join(ROOT, 'src/img'); look = '--look' in sys.argv
o = json.loads(subprocess.run(['node', os.path.join(HERE, 'caller.js')], capture_output=True, text=True, check=True).stdout); W, H = o['joint']['w'], o['joint']['h']; K = 1.5  # saved at 1.5 times the sheet: sharp on a big screen
os.makedirs('/tmp/ink', exist_ok=True); parts, total, tiles = {}, 0, []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--force-color-profile=srgb']); pg = b.new_page(device_scale_factor=2, viewport={'width': W, 'height': H})
    for k, s in o['parts'].items():
        pg.set_content(f'<style>*{{margin:0}}svg{{display:block}}</style>{s}'); im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA').resize((round(W * K), round(H * K)), Image.LANCZOS); bx = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox()
        c = im.crop(bx); parts[k] = [round(v / K, 2) for v in (bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1])]; tiles.append((k, im))
        if not look: f = f'{IMG}/bc-{k}.webp'; c.save(f, 'WEBP', quality=90, method=6); total += os.path.getsize(f)
    b.close()
if look:
    n = len(tiles); s = Image.new('RGBA', (6 * 300, -(-n // 6) * 330), (74, 60, 50, 255))
    for i, (k, im) in enumerate(tiles): s.alpha_composite(im.resize((300, 330), Image.LANCZOS), (i % 6 * 300, i // 6 * 330))
    s.convert('RGB').save('/tmp/ink/caller-parts.png')
else: json.dump({'parts': parts, **o['joint']}, open(os.path.join(ROOT, 'src/caller.json'), 'w'), separators=(',', ':')); print(len(parts), 'parts,', total // 1024, 'KB')
