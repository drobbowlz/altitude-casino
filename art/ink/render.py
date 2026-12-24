"""Draws the 2D slot art (art/ink/*.js) and saves it for the game.

    python3 art/ink/render.py dragon              every picture of a machine
    python3 art/ink/render.py dragon-O dragon-P1  just these
    --look            don't save: put a contact sheet in /tmp/ink/<name>.png (first frame, big) and the frames beside it

Each picture is a function in art/ink/<machine>.js. It returns an SVG for every frame of its loop. A picture with one frame is a still;
with more it is saved twice (a prop with `file` keeps that name; `size` is its picture's size): `sl-<name>.webp` (its first frame: paytables, spinning reels) and `sa-<name>.webp` (the moving picture).
`win: true` pictures also get `sw-<name>.webp`, played when the symbol is part of a win.
"""
import io, json, os, subprocess, sys
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); IMG = os.path.join(ROOT, 'src/img')
look = '--look' in sys.argv; names = [a for a in sys.argv[1:] if not a.startswith('--')]
PX = 300  # size of a saved still
os.makedirs('/tmp/ink', exist_ok=True)

def frames(pg, svgs, W, H):
    """photograph a list of SVG frames in one go and cut them apart"""
    n = len(svgs); cols = min(n, 6 if W <= 320 else 3); rows = -(-n // cols)
    body = ''.join(f'<div style="position:absolute;left:{i % cols * W}px;top:{i // cols * H}px;width:{W}px;height:{H}px;overflow:hidden">{s}</div>' for i, s in enumerate(svgs))
    pg.set_viewport_size({'width': cols * W, 'height': rows * H}); pg.set_content(f'<style>*{{margin:0;padding:0}}svg{{display:block;width:100%;height:100%}}</style>{body}')
    im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA'); k = im.width / (cols * W)
    return [im.crop((int(i % cols * W * k), int(i // cols * H * k), int((i % cols + 1) * W * k), int((i // cols + 1) * H * k))).resize((W, H), Image.LANCZOS) for i in range(n)]

AP = 226  # size of a moving picture: a slot cell on a phone at 3x, or on a big PC screen
def save_anim(fr, path, fps, q=56):
    fr[0].save(path, 'WEBP', save_all=True, append_images=fr[1:], duration=round(1000 / fps), loop=0, quality=q, alpha_quality=64, method=6)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--force-color-profile=srgb']); pg = b.new_page(device_scale_factor=2)
    listing = subprocess.run(['node', os.path.join(HERE, 'draw.js'), '--list'] + names, capture_output=True, text=True, check=True).stdout.split()
    total = 0
    for nm in listing:
        r = subprocess.run(['node', os.path.join(HERE, 'draw.js'), nm] + (['--look'] if look else []), capture_output=True, text=True)
        if r.returncode: print(nm, 'ERROR', r.stderr[-900:]); continue
        o = json.loads(r.stdout); W, H = o.get('size') or (PX, PX); out = o.get('file', 'sl-' + nm)
        if look:
            big = frames(pg, o['frames'][:1], W * 2 if W <= 300 else W, H * 2 if W <= 300 else H)[0]; big.save(f'/tmp/ink/{nm}.png'); print(nm, 'look', big.size); continue
        fr = frames(pg, o['frames'], W, H); fr[0].save(f'{IMG}/{out}.webp', 'WEBP', quality=88, method=6); sz = [os.path.getsize(f'{IMG}/{out}.webp') // 1024]
        reg = nm[-2:-1] == 'P' and len(o.get('win') or []) > 1  # a regular picture rests until it wins, so its win move is all it needs
        for key, pre in (('frames', 'sa-'), ('win', 'sw-')):
            if reg and key == 'frames': continue
            if len(o.get(key) or []) > 1:
                g = fr if key == 'frames' else frames(pg, o['win'], W, H); f = f'{IMG}/{out.replace("sl-", pre, 1)}.webp'; save_anim([x.resize((round(x.width * AP / PX), round(x.height * AP / PX)), Image.LANCZOS) for x in g], f, o.get('fps', 12)); sz.append(os.path.getsize(f) // 1024)
        total += sum(sz); print(nm, sz, 'KB', flush=True)
    b.close(); print('total', total, 'KB')
