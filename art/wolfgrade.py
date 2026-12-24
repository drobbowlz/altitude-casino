"""The wolf's last step: python3 art/wolfgrade.py  (after art/render.py bb-wolf-0 ... bb-wolf-9). Clay under studio light comes out nearly white; this deepens the grey fur."""
import numpy as np, pathlib
from PIL import Image
IMG = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'img'
def grade(im, g=1.6, sat=1.2):
    q = np.asarray(im.convert('RGBA')).astype(np.float32); x = q[..., :3] / 255; l = (x * [.299, .587, .114]).sum(2, keepdims=True); k = np.power(np.clip(l, 1e-4, 1), g - 1) * .97; y = x * k; m = (y * [.299, .587, .114]).sum(2, keepdims=True); y = np.clip(m + (y - m) * sat, 0, 1); return Image.fromarray(np.dstack([y * 255, q[..., 3]]).round().astype(np.uint8), 'RGBA')
if __name__ == '__main__':
    for i in range(10): p = IMG / f'bb-wolf-{i}.webp'; grade(Image.open(p)).save(p, quality=90, method=6); print(p.name, p.stat().st_size // 1024, 'KB')
