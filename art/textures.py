"""Seamless material tiles for the tables (grey, so the game can tint them per stakes level).
felt: woven nap of short fibres · leather: pebble grain · wood: long grain.   python3 art/textures.py"""
import numpy as np, pathlib
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parents[1] / 'src' / 'img'; OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(7); N = 512
def blur(a, s):  # periodic gaussian blur via FFT, so the tile wraps
    fy = np.fft.fftfreq(a.shape[0])[:, None]; fx = np.fft.fftfreq(a.shape[1])[None, :]
    sy, sx = (s, s) if np.isscalar(s) else s
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi**2 * ((fy * sy)**2 + (fx * sx)**2))))
def norm(a): a = a - a.mean(); return a / (np.abs(a).max() + 1e-9)
def save(name, a, mid=128, amp=60):
    Image.fromarray(np.clip(mid + a * amp, 0, 255).astype(np.uint8), 'L').save(OUT / f'{name}.webp', 'WEBP', quality=82, method=6)
# felt: many short fibres in random directions, plus a fine weave
f = np.zeros((N, N))
for ang in np.linspace(0, np.pi, 8, endpoint=False):
    n = rng.standard_normal((N, N)); fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]
    u = fx * np.cos(ang) + fy * np.sin(ang); v = -fx * np.sin(ang) + fy * np.cos(ang)
    f += np.real(np.fft.ifft2(np.fft.fft2(n) * np.exp(-2 * np.pi**2 * ((u * 3.2)**2 + (v * .55)**2))))
f = norm(f) * .8 + norm(blur(rng.standard_normal((N, N)), 18)) * .35 + norm(rng.standard_normal((N, N))) * .12
y, x = np.mgrid[0:N, 0:N]; f += .06 * np.sin(x * 2 * np.pi / 4) * np.sin(y * 2 * np.pi / 4)
save('felt', norm(f), 128, 70)
# leather: pebbles (cellular noise on a torus) with soft creases
pts = rng.random((2600, 2)) * N; d1 = np.full((N, N), 1e9); d2 = np.full((N, N), 1e9)
for px, py in pts:
    dx = np.abs(x - px); dx = np.minimum(dx, N - dx); dy = np.abs(y - py); dy = np.minimum(dy, N - dy)
    d = np.hypot(dx, dy); m = d < d1; d2 = np.where(m, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
cell = blur(np.clip((d2 - d1) / 4, 0, 1) ** .5, 1.1)
l = norm(cell) * .8 + norm(blur(rng.standard_normal((N, N)), 30)) * .3 + norm(rng.standard_normal((N, N))) * .1
save('leather', norm(l), 128, 55)
# wood: long grain along x, gently wandering
w = np.zeros((N, N)); 
for k in range(1, 7): w += np.sin((y + 9 * np.sin(x * 2 * np.pi * k / N + rng.random() * 6) + 14 * np.sin(x * 2 * np.pi / N)) * 2 * np.pi * (6 + k * 5) / N + rng.random() * 6) / k
w = norm(w) + norm(blur(rng.standard_normal((N, N)), (1.2, 40))) * .9 + norm(rng.standard_normal((N, N))) * .1
save('wood', norm(w), 128, 60)
print('textures written')
