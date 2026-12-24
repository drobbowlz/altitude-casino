"""Takes the grain out of path-traced pictures: python3 art/clean.py <name ...>  (render.py does it by itself for new ones).
The path tracer leaves a fine stipple (few samples, two processor cores). A guided filter averages it away: each pixel becomes the average of
its neighbours that look alike in a blurred copy, weighted by how solid they are, so edges, bricks and lettering stay sharp."""
import sys, pathlib
import cv2, numpy as np
from PIL import Image
IMG = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'img'
def _pass(prem, a, guide, R, ss, sr):
    H, W = a.shape; k = cv2.BORDER_REFLECT; pp, pa, pg = (cv2.copyMakeBorder(x, R, R, R, R, k) for x in (prem, a, guide)); acc = np.zeros_like(prem); ws = np.full((H, W), 1e-6, np.float32)
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            s = (slice(R + dy, R + dy + H), slice(R + dx, R + dx + W)); d = pg[s] - guide; w = np.exp(-(d * d).sum(2) / (2 * sr * sr) - (dx * dx + dy * dy) / (2 * ss * ss)).astype(np.float32); acc += w[..., None] * pp[s]; ws += w * pa[s]
    return acc / ws[..., None]
def clean(im, ss=1.8, sr=26, sharp=.65):  # im: PIL RGBA or RGB, straight alpha
    q = np.asarray(im.convert('RGBA')).astype(np.float32); a = q[..., 3] / 255; prem = q[..., :3] * a[..., None]
    b = lambda x, s: cv2.GaussianBlur(x, (0, 0), s); flat = lambda s: np.where(a[..., None] > .02, b(prem, s) / np.maximum(b(a, s), 1e-3)[..., None], b(prem, s * 3) / np.maximum(b(a, s * 3), 1e-3)[..., None])
    ga = a[..., None] * 160; o = _pass(prem, a, np.dstack([flat(1.2), ga]).astype(np.float32), 4, ss, sr); o = np.where(a[..., None] > .02, o, q[..., :3]).astype(np.float32); o = _pass(prem, a, np.dstack([o, ga]).astype(np.float32), 4, ss, sr * .8)
    s = b(o * a[..., None], 1.1) / np.maximum(b(a, 1.1), 1e-3)[..., None]; o = np.clip(o + (o - s) * sharp, 0, 255); al = np.clip(b(q[..., 3], .5), 0, 255); al[q[..., 3] > 252] = np.maximum(al, q[..., 3])[q[..., 3] > 252]
    out = Image.fromarray(np.dstack([o, al]).round().astype(np.uint8), 'RGBA'); return out if im.mode == 'RGBA' else out.convert('RGB')
def strip(im):  # the dragon's body: two identical lengths side by side, averaged into one that joins up with itself
    q = np.asarray(im.convert('RGBA')).astype(np.float32); w = im.width // 2; a = q[..., 3:] / 255; p = np.concatenate([q[..., :3] * a, a * 255], 2); m = (p[:, :w] + p[:, w:w * 2]) / 2; al = np.maximum(m[..., 3:] / 255, 1e-4); m = np.concatenate([np.clip(m[..., :3] / al, 0, 255), m[..., 3:]], 2); t = Image.fromarray(np.concatenate([m, m, m], 1).round().astype(np.uint8), 'RGBA'); return clean(t).crop((w, 0, w * 2, im.height))
if __name__ == '__main__':
    for n in sys.argv[1:]:
        p = IMG / f'{n}.webp'; im = Image.open(p); k = p.stat().st_size; clean(im if im.mode == 'RGBA' else im.convert('RGB')).save(p, quality=92, method=6); print(n, k // 1024, '->', p.stat().st_size // 1024, 'KB', flush=True)
