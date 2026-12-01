"""Altitude Casino sound design (2.0).

Real recordings for everything a player touches (cards, chips, dice: Kenney's "Casino Audio", CC0, kenney.nl),
cleaned up here, plus sounds synthesised from physics and music theory for what the pack doesn't have
(the roulette ball, slot reels, win and level-up music, interface clicks).

  python3 -I audio/sfx.py <folder with Kenney's .ogg files>      -> src/sfx/*.mp3 (packed into the page by build.py)

Every sample is trimmed so its sound starts on the first millisecond (the engine schedules sounds to the frame),
denoised, equalised, faded and peak-normalised; the engine sets the final balance.
"""
import sys, os, glob, subprocess, tempfile, pathlib
import numpy as np, soundfile as sf
from scipy import signal

SR = 48000
OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'sfx'
rng = np.random.default_rng(7)

# ---------------- helpers ----------------
def db(x): return 10 ** (x / 20)
def env_of(x, ms=1.0):
    n = max(1, int(SR * ms / 1000)); return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same'))
def fade(x, a_ms=1.5, r_ms=25):
    x = x.copy(); a = int(SR * a_ms / 1000); r = int(SR * r_ms / 1000)
    if a: x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r and r < len(x): x[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return x
def biquad(kind, f, q=0.707, gain_db=0.0):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q)
    if kind == 'hp': b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'lp': b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'bp': b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]
    elif kind == 'peak': b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'hs':
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq)]
        a = [(A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq]
    elif kind == 'ls':
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq)]
        a = [(A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq]
    return np.array(b) / a[0], np.array(a) / a[0]
def filt(x, *spec): b, a = biquad(*spec); return signal.lfilter(b, a, x, axis=0)
def norm(x, peak_db=-1.0): p = np.abs(x).max(); return x * (db(peak_db) / p) if p > 0 else x
def resample(x, ratio):  # ratio > 1 raises the pitch (shorter)
    n = int(round(len(x) / ratio)); return signal.resample_poly(x, n, len(x)) if n > 8 else x
def pink(n):
    w = rng.standard_normal(n); b = [0.049922035, -0.095993537, 0.050612699, -0.004408786]; a = [1, -2.494956002, 2.017265875, -0.522189400]
    p = signal.lfilter(b, a, w); return p / np.abs(p).max()

# ---------------- recordings: clean-up chain ----------------
def denoise(x, strength=1.6, floor=0.10):
    f, t, X = signal.stft(x, SR, nperseg=1024, noverlap=768); M = np.abs(X)
    e = M.sum(0); q = e <= np.percentile(e, 12); N = np.median(M[:, q], axis=1, keepdims=True) if q.sum() > 2 else M.min(1, keepdims=True)
    g = np.clip(1 - strength * (N / (M + 1e-12)) ** 2, floor, 1)
    g = signal.convolve2d(g, np.ones((3, 5)) / 15, mode='same', boundary='symm')  # smooth: no musical noise
    _, y = signal.istft(X * g, SR, nperseg=1024, noverlap=768); return y[:len(x)]
def clean(x, pre_ms=2.5, tail_db=-58, hp=70, shelf=1.5, strength=1.6):
    x = x / max(1.0, np.abs(x).max())
    x = denoise(x, strength)
    x = filt(x, 'hp', hp, 0.707); x = filt(x, 'hs', 5500, 0.7, shelf)
    e = env_of(x, 0.7); pk = e.max()
    on = int(np.argmax(e > pk * 0.06)); st = max(0, on - int(SR * pre_ms / 1000))
    alive = np.where(e > pk * db(tail_db))[0]; en = min(len(x), alive[-1] + int(SR * 0.03)) if len(alive) else len(x)
    return fade(x[st:en], 1.0, min(30, (en - st) / SR * 1000 * .3))

# ---------------- synthesis ----------------
def reverb_ir(sec=1.1, pre=0.012, damp=6000, stereo=True, decay=None):
    n = int(SR * sec); t = np.arange(n) / SR; ch = []
    for k in range(2 if stereo else 1):
        r = np.random.default_rng(11 + k); w = r.standard_normal(n) * np.exp(-t * (6.9 / (decay or sec)))
        # brighter early, darker late: crossfade a low-passed copy in over time
        lo = filt(w, 'lp', damp * .35, 0.6); mix = np.clip(t / (sec * .5), 0, 1); w = w * (1 - mix) + lo * mix
        er = np.zeros(n)
        for d, g in [(0.007, .5), (0.013, .35), (0.019, .3), (0.029, .22), (0.041, .15)]:
            i = int((d + .003 * k) * SR); er[i] += g * (1 if r.random() > .5 else -1)
        w = filt(w, 'lp', damp, 0.6) + er
        w = np.concatenate([np.zeros(int(pre * SR)), w]); ch.append(w / np.sqrt((w ** 2).sum()))
    return np.stack(ch, 1)
def verb(x, mix=0.18, **kw):
    ir = reverb_ir(**kw); x2 = x if x.ndim == 2 else np.stack([x, x], 1)
    wet = np.stack([signal.fftconvolve(x2[:, i], ir[:, i]) for i in range(2)], 1)
    dry = np.zeros_like(wet); dry[:len(x2)] = x2
    return dry * (1 - mix * .5) + wet * mix * 3
def mallet(f, dur, partials, bright=1.0, attack=0.002, vel=1.0):
    """A struck bar or bell: inharmonic partials, each with its own decay, plus the mallet's knock."""
    n = int(SR * dur); t = np.arange(n) / SR; y = np.zeros(n)
    for ratio, amp, dec in partials:
        fr = f * ratio
        if fr > SR / 2.2: continue
        y += amp * (vel ** (1 + ratio * .15 * bright)) * np.sin(2 * np.pi * fr * t + rng.random() * 6) * np.exp(-t / dec)
    a = int(SR * attack); y[:a] *= np.linspace(0, 1, a)
    knock = filt(rng.standard_normal(int(SR * .012)) * np.exp(-np.arange(int(SR * .012)) / (SR * .002)), 'bp', min(f * 4, 9000), 1.2)
    y[:len(knock)] += knock * .25 * bright
    r = int(n * .3); y[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2  # never stop a ringing note dead
    return y
BELL = [(1, 1, .9), (2.0, .55, .6), (2.76, .4, .45), (5.4, .25, .25), (8.93, .12, .12), (0.5, .18, 1.2)]
MARIMBA = [(1, 1, .38), (3.93, .35, .09), (9.2, .12, .03)]
CELESTE = [(1, 1, .55), (2, .3, .3), (3.01, .14, .18), (4.02, .06, .1)]
def note(n): return 440 * 2 ** ((n - 69) / 12)
def seq(events, dur, stereo=True):
    """Lay timed sounds into a stereo bed: (time, sound, pan -1..1, gain)."""
    out = np.zeros((int(SR * dur), 2))
    for at, s, pan, g in events:
        i = int(at * SR); s = s[:len(out) - i]
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        out[i:i + len(s), 0] += s * g * l * 1.414; out[i:i + len(s), 1] += s * g * r * 1.414
    return out
def loopify(x, xf=0.15):
    n = int(SR * xf); a = x[:n]; b = x[-n:]; w = np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    y = x[n:-n].copy() if x.ndim == 1 else x[n:-n].copy()
    head = b * (1 - w) + a * w if x.ndim == 1 else b * (1 - w)[:, None] + a * w[:, None]
    return np.concatenate([head, y])

# ---------------- write ----------------
made = []
def write(name, x, br='112k'):
    OUT.mkdir(parents=True, exist_ok=True); x = np.asarray(x, dtype=np.float64)
    m = np.abs(x).max(1) if x.ndim == 2 else np.abs(x); alive = np.where(env_of(m, 2) > m.max() * db(-56))[0]  # drop the silent tail
    if len(alive) and alive[-1] + int(SR * .02) < len(x): x = x[:alive[-1] + int(SR * .02)]; r = min(len(x) // 3, int(SR * .06)); x[-r:] *= (np.cos(np.linspace(0, np.pi / 2, r)) ** 2)[:, None] if x.ndim == 2 else np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'a.wav'); sf.write(w, np.clip(x, -1, 1).astype(np.float32), SR, subtype='FLOAT')
        ch = '2' if x.ndim == 2 else '1'
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', w, '-ac', ch, '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', br if ch == '2' else '80k', str(OUT / f'{name}.mp3')], check=True)
    made.append((name, len(x) / SR))

def main(src):
    for f in OUT.glob('*.mp3'): f.unlink()
    L = lambda n: sf.read(os.path.join(src, n + '.wav'))[0] if os.path.exists(os.path.join(src, n + '.wav')) else None
    def load(n):
        p = os.path.join(src, n + '.ogg'); x, sr = sf.read(p) if p.endswith('.wav') else (None, None)
        with tempfile.TemporaryDirectory() as d:
            w = os.path.join(d, 'x.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', p, '-ac', '1', '-ar', str(SR), '-c:a', 'pcm_f32le', w], check=True)
            x, _ = sf.read(w)
        return x
    # cards
    for i in range(1, 9): write(f'card_deal_{i}', norm(clean(load(f'cardSlide{i}'), shelf=2.5), -2))
    for i in range(1, 5): write(f'card_place_{i}', norm(clean(load(f'cardPlace{i}')), -2))
    for i in range(1, 5):  # a flip: the snap of a card turning, the first 120 ms of a placement with the body taken out
        x = clean(load(f'cardPlace{i}'), hp=300, shelf=3); x = fade(x[:int(SR * .12)], .5, 40); write(f'card_flip_{i}', norm(x, -3))
    for i in range(1, 5): write(f'card_shove_{i}', norm(clean(load(f'cardShove{i}'), strength=2.2), -3))
    write('card_shuffle_1', norm(clean(load('cardShuffle'), strength=1.8), -2))
    for i in (1, 2): write(f'card_fan_{i}', norm(clean(load(f'cardFan{i}'), strength=2.0), -3))
    # chips
    for i in range(1, 4): write(f'chip_lay_{i}', norm(clean(load(f'chipLay{i}'), shelf=1), -2))
    for i in range(1, 7): write(f'chip_stack_{i}', norm(clean(load(f'chipsStack{i}'), shelf=1), -2))
    for i in range(1, 5): write(f'chip_collide_{i}', norm(clean(load(f'chipsCollide{i}'), shelf=1), -2))
    for i in range(1, 7): write(f'chip_handle_{i}', norm(clean(load(f'chipsHandle{i}'), strength=2.0), -2))
    # dice
    for i in range(1, 4): write(f'dice_shake_{i}', norm(clean(load(f'dieShuffle{i}')), -3))
    for i in range(1, 5): write(f'dice_throw_{i}', norm(clean(load(f'diceThrow{i}')), -2))
    for i in range(1, 4): write(f'die_throw_{i}', norm(clean(load(f'dieThrow{i}')), -2))

    # ---- the roulette ball: an ivory-like resin ball on a wooden track, frets and pockets ----
    clicks = []
    for i, n in enumerate(['dieThrow2', 'dieThrow1', 'diceThrow1', 'dieThrow3']):
        x = clean(load(n), hp=900, shelf=4); x = x[:int(SR * .045)]; x = resample(x, 1.7 + .12 * i)
        x = fade(x, .3, 18); x = filt(x, 'peak', 3800, 1.5, 4); clicks.append(norm(x, -2)); write(f'ball_click_{i + 1}', clicks[-1])
    # rolling: rumble of the track under the ball, a fast flutter from the ball's rotation, a little grit
    T = 3.0; n = int(SR * T); t = np.arange(n) / SR
    roll = filt(pink(n), 'bp', 1400, .7) * .55 + filt(pink(n), 'bp', 380, .9) * .35 + filt(rng.standard_normal(n), 'bp', 5200, 2.5) * .06
    flutter = 1 + .22 * np.sin(2 * np.pi * 27 * t + 2 * np.sin(2 * np.pi * 1.3 * t)) + .1 * filt(rng.standard_normal(n), 'lp', 40)
    grit = np.zeros(n); idx = rng.choice(n, 90, replace=False)
    for k in idx: c = clicks[rng.integers(4)][:300] * (.04 + .05 * rng.random()); grit[k:k + len(c)] += c[:n - k]
    write('ball_loop', norm(loopify(roll * flutter + grit, .25), -4))
    # dropping into the wheel: three or four bounces across the frets, a skitter, then rest
    for v in range(2):
        ev = []; at = 0; gap = .16 + .03 * v
        for k in range(6 + v):
            c = clicks[(k + v) % 4]; ev.append((at, c * (.95 ** k) * (.9 if k % 2 else 1), (rng.random() - .5) * .4, 1))
            at += gap; gap *= .62 + .08 * rng.random()
        tail = filt(rng.standard_normal(int(SR * .25)), 'bp', 2600, 1.8) * np.exp(-np.arange(int(SR * .25)) / (SR * .05)) * .2
        ev.append((at, tail, 0, 1))
        x = seq(ev, at + .45); write(f'ball_drop_{v + 1}', norm(verb(x, .08, sec=.5, damp=7000)[:int(SR * (at + .5))], -3))
    # the rotor: a heavy wooden wheel on its bearing
    n = int(SR * 2.4); t = np.arange(n) / SR
    rum = filt(pink(n), 'lp', 260, .7) * (1 + .3 * np.sin(2 * np.pi * 3.1 * t)) + filt(pink(n), 'bp', 900, 1.2) * .12
    write('wheel_loop', norm(loopify(rum, .3), -6))

    # ---- slot machines ----
    n = int(SR * 1.0); t = np.arange(n) / SR
    whir = filt(pink(n), 'bp', 700, .8) * .4 + .18 * np.sin(2 * np.pi * 96 * t) * (1 + .5 * np.sin(2 * np.pi * 18 * t))
    ticks = np.zeros(n)
    for k in range(18):
        i = int(k / 18 * n); c = filt(rng.standard_normal(240), 'bp', 3200, 3) * np.exp(-np.arange(240) / 40); ticks[i:i + 240] += c * .5
    write('reel_loop', norm(loopify(whir + ticks, .12), -6))
    for v in range(3):  # a reel stopping: a soft mechanical thunk and a click as the detent seats
        n = int(SR * .32); t = np.arange(n) / SR; f0 = 92 + 10 * v
        th = np.sin(2 * np.pi * f0 * t * (1 + .4 * np.exp(-t / .02))) * np.exp(-t / .07)
        ck = np.zeros(n); c = clicks[v][:int(SR * .03)] * .55; ck[int(SR * .004):int(SR * .004) + len(c)] += c
        body = filt(rng.standard_normal(n), 'bp', 450, 1) * np.exp(-t / .025) * .3
        write(f'reel_stop_{v + 1}', norm(fade(th * .9 + ck + body, .4, 60), -2))
    for v, nn in enumerate([84, 88, 91]):  # a prize orb landing: a bright glassy ping
        x = mallet(note(nn), 1.2, BELL, bright=.8); x = filt(x, 'hs', 6000, .7, -3)
        write(f'orb_{v + 1}', norm(verb(fade(x, .5, 200), .22, sec=1.2), -3))
    for v in range(2):  # the count-up tick
        x = mallet(note(96 + v * 3), .07, [(1, 1, .02), (2.4, .4, .012)], bright=.4); write(f'tick_{v + 1}', norm(fade(x, .2, 20), -6))

    # ---- music: short, warm and in key (C major), mallets and bells in a small hall ----
    def chord_bed(notes, at, dur, gain=.2, inst=CELESTE):
        return [(at + i * .012, mallet(note(n), dur, inst, bright=.6, vel=.8), (i / max(1, len(notes) - 1) - .5) * .5, gain) for i, n in enumerate(notes)]
    ev = [(0, mallet(note(72), .9, MARIMBA), -.2, .6), (.085, mallet(note(76), .9, MARIMBA), 0, .6), (.17, mallet(note(79), 1.2, MARIMBA), .2, .7)]
    write('win_1', norm(verb(seq(ev, 1.6), .2, sec=1.3), -3))
    ev = [(i * .075, mallet(note(n), 1.1, MARIMBA), (i - 1.5) * .25, .6) for i, n in enumerate([72, 76, 79, 84])] + chord_bed([72, 76, 79, 84], .3, 1.6, .18, BELL)
    write('win_2', norm(verb(seq(ev, 2.4), .24, sec=1.6), -2))
    run = [72, 74, 76, 79, 81, 84, 86, 88, 91]
    ev = [(i * .055, mallet(note(n), 1.0, MARIMBA, vel=.7 + i * .03), (i / 8 - .5) * .8, .55) for i, n in enumerate(run)]
    ev += chord_bed([60, 64, 67, 72, 76, 79, 84], .5, 2.6, .2, BELL) + [(.5 + k * .09, mallet(note(96 + (k % 3) * 2), .5, BELL, bright=.5), (rng.random() - .5) * 1.4, .12) for k in range(10)]
    write('win_3', norm(verb(seq(ev, 3.6), .28, sec=2.0), -1.5))
    ev = [(i * .07, mallet(note(n), 1.0, CELESTE, vel=.8), (i / 6 - .5) * .9, .5) for i, n in enumerate([67, 72, 74, 76, 79, 84, 88])] + chord_bed([60, 67, 72, 76, 79, 84, 91], .55, 2.8, .2, BELL)
    write('levelup', norm(verb(seq(ev, 3.6), .3, sec=2.2), -1.5))
    ev = [(0, mallet(note(79), 1.6, BELL), -.15, .6), (.11, mallet(note(86), 1.8, BELL), .15, .6), (.22, mallet(note(91), 1.4, CELESTE), 0, .3)]
    write('ach', norm(verb(seq(ev, 2.2), .28, sec=1.8), -2))
    ev = []
    for k in range(4): ev += [(k * .32 + i * .05, mallet(note(n + 12 * (k // 2)), 1.2, MARIMBA, vel=.85), (i - 1) * .35, .45) for i, n in enumerate([72, 76, 79])]
    ev += chord_bed([48, 60, 64, 67, 72, 76, 79, 84, 88], 1.35, 3.6, .22, BELL)
    ev += [(1.35 + k * .06, mallet(note(91 + (k * 5) % 12), .6, BELL, bright=.6), (rng.random() - .5) * 1.6, .1) for k in range(26)]
    write('jackpot', norm(verb(seq(ev, 5.5), .3, sec=2.6), -1))
    write('lose', norm(verb(mallet(note(55), .6, MARIMBA, vel=.6, bright=.3), .12, sec=.8), -9))
    # ---- interface ----
    for v in range(2):
        n = int(SR * .05); t = np.arange(n) / SR
        x = np.sin(2 * np.pi * (1900 + 500 * v) * t) * np.exp(-t / .006) * .6 + filt(rng.standard_normal(n), 'bp', 5000, 2) * np.exp(-t / .002) * .3
        write(f'ui_click_{v + 1}', norm(fade(x, .2, 15), -8))
    n = int(SR * .28); t = np.arange(n) / SR; sw = filt(pink(n), 'bp', 900, .6) * np.sin(np.pi * t / t[-1]) ** 2
    write('ui_open', norm(fade(sw, 2, 40), -14))
    x = seq([(0, mallet(note(57), .25, MARIMBA, vel=.5, bright=.2), 0, 1), (.1, mallet(note(53), .3, MARIMBA, vel=.5, bright=.2), 0, 1)], .5)
    write('ui_error', norm(x, -10))
    # the cashier: a handful of chips and a small register bell
    ch = clean(load('chipsHandle1'), strength=2.0); bell = mallet(note(88), 1.0, BELL, bright=.7) * .35
    x = seq([(0, ch, -.1, .9), (.06, bell, .2, 1), (.13, mallet(note(93), .8, BELL, bright=.6) * .25, .3, 1)], max(len(ch) / SR, 1.0) + .1)
    write('cash', norm(verb(x, .15, sec=1.0), -2))
    tot = sum(OUT.joinpath(f'{n}.mp3').stat().st_size for n, _ in made)
    print(f'{len(made)} sounds, {tot // 1024} KB in {OUT}')

if __name__ == '__main__':
    main(sys.argv[1])
