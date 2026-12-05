# Mix: a synthesised score (music box, glockenspiel, clarinet) + crayon and brush foley + room tone + the Kokoro voices → mix.wav
# Usage (from the library root): .venv/bin/python <project>/mix.py   (LIB is found from LEMO_LIB or ~/lemo-opuscar)
import sys, os, json, numpy as np, soundfile as sf, soxr
from scipy.ndimage import uniform_filter1d
from scipy.signal import fftconvolve, sosfilt as _sosfilt
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LEMO_LIB', os.path.expanduser('~/lemo-opuscar'))
sys.path.insert(0, os.path.join(LIB, 'core/audio'))
from sfx import *

E = json.load(open(os.path.join(HERE, 'events.json'))); DUR = E['dur']; EV = E['ev']; N = int(DUR * SR)
tt = np.arange(N) / SR
rng = np.random.default_rng(7)
def nz(d): return rng.standard_normal(int(round(d * SR)))
def T(d): return np.arange(int(round(d * SR))) / SR
def fade(x, a=.01, b=.03):
    n = len(x); ia, ib = min(n, int(a * SR)), min(n, int(b * SR))
    if ia: x[:ia] *= np.linspace(0, 1, ia)
    if ib: x[-ib:] *= np.linspace(1, 0, ib)
    return x
def envelope(d, pts):
    k = np.array(pts, float); return np.interp(T(d), k[:, 0] * d, k[:, 1])

# ——— foley: crayon stick-slip, hatching, writing, wet brush ———
def crayon(d, speed=1.0, v=1.0):
    n = nz(d); rate = int(SR / (70 + 90 * speed))
    grain = uniform_filter1d((rng.random(len(n) // rate + 2) ** 3).repeat(rate)[:len(n)], rate // 3 + 1)
    x = bp(n, 1400 + 600 * speed, 6500, 2) * (0.35 + grain * 1.6) + bp(n, 300, 900, 1) * 0.15
    return fade(x * envelope(d, [(0, 0), (.08, 1), (.85, .9), (1, 0)]) * v * 0.22, .01, .04)
def scribble(d, rate=6.5, v=1.0):
    out = np.zeros(int(d * SR)); t = 0.0
    while t < d - 0.08:
        L = 1 / rate * (0.8 + 0.4 * rng.random()); s = crayon(min(L, d - t), 1.3, v * (0.7 + 0.3 * rng.random()))
        i = int(t * SR); out[i:i + len(s)] += s[:len(out) - i]; t += L
    return out
def write(d, v=1.0):
    out = np.zeros(int(d * SR)); t = 0.0
    while t < d - 0.1:
        L = 0.07 + 0.1 * rng.random(); s = crayon(L, 0.8, v); i = int(t * SR); out[i:i + len(s)] += s[:len(out) - i]; t += L + 0.03 * rng.random()
    return out
def brush(d, v=1.0):
    n = nz(d)
    wet = lp(n, 1800) * 0.5 + bp(n, 1800, 5000) * 0.18
    grain = uniform_filter1d(np.abs(rng.standard_normal(len(n))), 400) * 0.6 + 0.7
    return fade(wet * grain * envelope(d, [(0, 0), (.06, .9), (.3, 1), (.8, .85), (1, 0)]) * 0.22 * v, .03, .1)
def soft_tick(v=1.0):   # a party bulb blinking: a tiny filament tick
    t = T(0.05); return fade(bp(nz(0.05), 2500, 7000) * np.exp(-t / 0.006) * 0.08 * v, .0005, .01)
def felt_thump(v=1.0):   # a bag set down on wood
    t = T(0.25); return fade((np.sin(2 * np.pi * 95 * t) * np.exp(-t / 0.05) * 0.7 + lp(nz(0.25), 700) * np.exp(-t / 0.03) * 0.5) * v * 0.45)
def setdown(v=1.0):   # a crayon laid on the table
    t = T(0.16); return fade((bp(nz(0.16), 1200, 5000) * np.exp(-t / 0.01) * 0.5 + np.sin(2 * np.pi * 1700 * t) * np.exp(-t / 0.02) * 0.15) * v * 0.5)

buf = np.zeros((N, 2)); amb = np.zeros((N, 2))
def put(x, at, g=1.0, pan=0.0, b=None): add(buf if b is None else b, x.astype(np.float64), at, g, pan)
for e in EV:
    t, ty, pan = e['t'], e['type'], e.get('pan', 0.0)
    if ty == 'scratch': put(crayon(e['dur'], 1.1), t, 1.0, pan)
    elif ty == 'write': put(write(e['dur']), t, 0.9, pan)
    elif ty == 'scribble': put(scribble(e['dur']), t, 0.7, pan)
    elif ty == 'thump': put(felt_thump(0.6 if e.get('soft') else 1.0), t, 1.0, pan)
    elif ty == 'blink': put(soft_tick(), t, 1.0, pan)
    elif ty == 'setdown': put(setdown(), t, 1.0, 0.1)
    elif ty == 'brush':
        d = e['dur'] + 0.3; x = brush(d)
        p0, p1 = (-0.85, 0.85) if e['dir'] > 0 else (0.85, -0.85)
        L = len(x); s = int(t * SR); pn = np.linspace(p0, p1, L)
        l, r = np.cos((pn + 1) * np.pi / 4) * 1.414, np.sin((pn + 1) * np.pi / 4) * 1.414
        e2 = min(N, s + L); buf[s:e2, 0] += (x * l)[:e2 - s]; buf[s:e2, 1] += (x * r)[:e2 - s]
    elif ty == 'room':
        d = DUR - t; add(amb, lp(brown(d), 400) * 0.02 * envelope(d, [(0, 0), (.05, 1), (1, 1)]), t, 1.0, 0.0)
air = hp(nz(DUR), 3000) * 0.002
amb[:, 0] += air; amb[:, 1] += np.roll(air, 2000)
# a few birds outside, gone by the time people start dropping out
def chirp(v=1.0, f0=3200):
    t = T(0.11); f = f0 * (1 + 0.35 * np.sin(np.pi * t / 0.11)); return fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / 0.11) ** 2 * 0.03 * v)
for k, t0 in enumerate([0.9, 1.05, 2.6, 2.72, 4.8, 7.4, 7.55]): add(amb, chirp(1 - t0 / 9, 3000 + 400 * (k % 3)), t0, 1.0, -0.6 + 0.3 * (k % 4))

# ——— score: 76 bpm, F major. Music box and glockenspiel carry a two-bar figure; a note falls away each time someone drops out ———
BEAT = 60 / 76
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def musicbox(f, d=1.6, v=1.0):
    t = T(d); x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / (tau)) for k, a, tau in [(1, 1, .7), (2.0, .25, .35), (4.2, .12, .12), (6.9, .05, .05)])
    x += bp(nz(d), 3000, 9000) * np.exp(-t / .004) * 0.08
    return fade(x * 0.16 * v, .001, .05)
def glock(f, d=3.0, v=1.0):
    t = T(d); x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / tau) for k, a, tau in [(1, 1, 1.4), (2.76, .35, .4), (5.4, .15, .15)])
    return fade(x * 0.2 * v, .001, .2)
def clarinet(f, d, v=1.0):
    t = T(d); vib = 1 + 0.004 * np.sin(2 * np.pi * 5 * t) * np.clip(t / 0.6, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    x = sum(np.sin(k * ph) / k ** 1.2 for k in (1, 3, 5, 7, 9))
    return fade(lp(x, 2200) * 0.06 * v * envelope(d, [(0, 0), (.15, 1), (.8, .9), (1, 0)]), .05, .3)
mus = np.zeros((N, 2))
FIG = [81, 84, 77, 84, 79, 81, 77, 72, 81, 84, 77, 84, 82, 81, 79, None]   # eighths over two bars
BASS = [65, 60, 62, 58, 65, 60, 58, 60]                                   # one per beat
drops = [(5.8, {3, 11}), (9.4, {7, 13}), (13.2, {1, 9, 5}), (15.8, {2, 10}), (18.0, {0, 4, 8, 14})]
def dropped(t):
    s = set()
    for t0, ix in drops:
        if t >= t0: s |= ix
    return s
t0 = 0.0
while t0 < 19.0:
    for i, m in enumerate(FIG):
        tn = t0 + i * BEAT / 2
        if tn >= 19.0 or m is None or i in dropped(tn): continue
        add(mus, musicbox(hz(m), 1.6, 0.9 if i % 2 else 1.0), tn, 1.0, 0.25)
    for j, m in enumerate(BASS):
        tn = t0 + j * BEAT
        if tn < 19.0 and not (tn >= 13.2 and j % 2): add(mus, musicbox(hz(m), 1.8, 0.7), tn, 1.0, -0.25)
    t0 += 8 * BEAT
add(mus, clarinet(hz(69), 2.9, 1.0), 18.95, 1.0, 0.0)           # one held note, then silence at 21.8
# after the silence: the music box again, slower, winding down under the wash
SLOW = [81, 77, 84, 79, 81, 77, 72, 74, 77]
for i, m in enumerate(SLOW):
    tn = 22.7 + i * 0.72
    if tn > 28.4: break
    droop = 1 - 0.035 * max(0, tn - 25.5)
    add(mus, musicbox(hz(m) * droop, 1.8, 0.85), tn, 1.0, 0.2 - 0.05 * i)
add(mus, clarinet(hz(53), 5.4, 0.7), 22.8, 1.0, -0.2)
add(mus, glock(hz(89), 1.4, 1.0), 28.6, 1.0, 0.0)
mus[int(21.8 * SR):int(22.6 * SR)] = 0

# ——— voices: compress, then warm EQ, de-ess, level, a little near-field room ———
def biquad(x, kind, f0, gain_db, q=0.707):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / SR; cw, sw = np.cos(w), np.sin(w); al = sw / (2 * q)
    if kind == 'peak':
        b = [1 + al * A, -2 * cw, 1 - al * A]; a = [1 + al / A, -2 * cw, 1 - al / A]
    else:
        s2 = 2 * np.sqrt(A) * al; sg = 1 if kind == 'high' else -1
        b = [A * ((A + 1) + sg * (A - 1) * cw + s2), -2 * sg * A * ((A - 1) + sg * (A + 1) * cw), A * ((A + 1) + sg * (A - 1) * cw - s2)]
        a = [(A + 1) - sg * (A - 1) * cw + s2, 2 * sg * ((A - 1) - sg * (A + 1) * cw), (A + 1) - sg * (A - 1) * cw - s2]
    return _sosfilt(np.array([b + a]) / a[0], x)
def deess(x, lo=4800, hi=10000, thr_rel=0.5, ratio=4.0):
    band = bp(x, lo, hi, 2)
    eb = uniform_filter1d(np.abs(band), int(0.004 * SR)); ef = uniform_filter1d(np.abs(x), int(0.004 * SR))
    over = eb / (ef * thr_rel + 1e-9); g = np.where(over > 1, over ** (1 / ratio - 1), 1.0)
    return x - band + band * uniform_filter1d(g, int(0.003 * SR))
VO_RMS = 10 ** (-18.0 / 20)
vo = np.zeros((N, 2)); vmask = np.zeros(N)
PAN = {'l01_friend': 0.15, 'l02_grandchild': -0.1, 'l03_ahma': -0.2, 'l04_child': 0.15, 'l05_mei': -0.15, 'l06_friend': 0.15, 'l07_sara': 0.1, 'l08_friend': 0.15, 'l09_narrator': 0.0}
for e in [x for x in EV if x['type'] == 'voice']:
    a, sr = sf.read(os.path.join(HERE, 'voices', e['id'] + '.wav'))
    if a.ndim > 1: a = a.mean(1)
    a = hp(soxr.resample(a, sr, SR), 75)
    a = compress(a / (np.abs(a).max() + 1e-9) * 0.8, thr=.2, ratio=2.5, att=.008, rel=.14)
    a = biquad(a, 'low', 220, 1.5); a = biquad(a, 'peak', 3200, -2.0, 1.0); a = biquad(a, 'high', 6000, -4.0)
    a = deess(a)
    act = np.abs(a) > np.abs(a).max() * 0.05
    a = a * VO_RMS / (np.sqrt(np.mean(a[act] ** 2)) + 1e-9)
    add(vo, a, e['t'], 1.0, PAN.get(e['id'], 0.0))
    s = int(e['t'] * SR); vmask[s:s + len(a)] = 1
def warm_ir(seed):
    r = np.random.default_rng(seed); L = int(0.9 * SR); ir = np.zeros(L); pd = int(0.012 * SR)
    for ms, g in [(7, .5), (11, .38), (17, .3), (23, .22), (31, .16)]: ir[pd + int((ms + r.uniform(-1, 1)) * SR / 1000)] += g * r.choice([-1, 1])
    tt_ = np.arange(L - pd) / SR; ir[pd:] += lp(r.standard_normal(L - pd) * np.exp(-tt_ / 0.11) * np.clip(tt_ / 0.02, 0, 1) * 0.35, 3200)
    return lp(ir, 5000)
dry = vo.copy()
for c in range(2):
    wet = fftconvolve(dry[:, c], warm_ir(31 + c), 'full')[:N]
    vo[:, c] += wet * (10 ** (-18 / 20)) / (np.sqrt(np.mean(wet ** 2)) / (np.sqrt(np.mean(dry[:, c] ** 2)) + 1e-12) + 1e-12)

duck = np.clip(uniform_filter1d(vmask, int(0.25 * SR)) * 1.6, 0, 1)
mus *= (1 - duck * (1 - 10 ** (-13 / 20)))[:, None]
buf *= (1 - duck * (1 - 10 ** (-10 / 20)))[:, None]
mix = mus * 1.0 + buf * 1.0 + amb * 1.0 + vo * 1.0
for c in range(2): mix[:, c] = limit(mix[:, c], .95)
sf.write(os.path.join(HERE, 'mix.wav'), mix.astype(np.float32), SR)
def db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
for name, x in [('music', mus), ('foley', buf), ('amb', amb), ('voice', vo), ('mix', mix)]: print(f'{name:6s} RMS {db(x):6.1f} dB  peak {20*np.log10(np.abs(x).max()+1e-9):6.1f}')
