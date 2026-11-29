"""HELARROW trailer soundtrack: an original score, sound effects and the narrator, mixed to the edit (edl.json).

Everything is synthesised here except two CC0 recordings from the game (birdsong and an impact, Kenney) and the
narrator lines (Kokoro, Apache-2.0). Writes mix.wav (48 kHz stereo).
"""
import json, sys, subprocess
import numpy as np
import soundfile as sf

S = sys.argv[1]  # the work directory (vo/, mix.wav)
HERE = __import__('os').path.dirname(__import__('os').path.abspath(__file__))
REPO = __import__('os').path.abspath(HERE + '/../..')
SR = 48000
# CUT=<cut>: a cut described in cuts/<cut>.json, scored from its cue list (cutscore.py); otherwise the first trailer.
CUT = __import__('os').environ.get('CUT')
EDL = json.load(open(f'{HERE}/cuts/{CUT}.json' if CUT else f'{HERE}/edl.json'))
SEGS = [(s['name'], s['frames']) if isinstance(s, dict) else tuple(s) for s in EDL['segments']]
FPS = EDL['fps']
DUR = sum(f for _, f in SEGS) / FPS
N = int(DUR * SR) + SR * 2
rng = np.random.default_rng(7)

# Where each segment starts (s).
START = {}
_t = 0
for name, f in SEGS:
    START[name] = _t / FPS
    _t += f


def at(seg, frame=0):
    return START[seg] + frame / FPS


# ---------------------------------------------------------------- building blocks
def t_(dur):
    return np.arange(int(dur * SR)) / SR


def env_adsr(n, a, d, s, r, sustain_len=None):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    sl = max(0, n - a - d - r) if sustain_len is None else int(sustain_len * SR)
    e = np.concatenate([np.linspace(0, 1, max(1, a)), np.linspace(1, s, max(1, d)), np.full(sl, s), np.linspace(s, 0, max(1, r))])
    if len(e) < n:
        e = np.concatenate([e, np.zeros(n - len(e))])
    return e[:n]


def saw(freq, dur, detune=0.0, phase=None):
    """A band-limited sawtooth (additive, harmonics under 12 kHz)."""
    t = t_(dur)
    f = freq * 2 ** (detune / 1200)
    out = np.zeros_like(t)
    ph = rng.random() * 2 * np.pi if phase is None else phase
    k = 1
    while k * f < 12000 and k <= 40:
        out += np.sin(2 * np.pi * k * f * t + ph * k) / k
        k += 1
    return out * 0.55


def sine(freq, dur, phase=0.0):
    return np.sin(2 * np.pi * freq * t_(dur) + phase)


def noise(dur):
    return rng.standard_normal(int(dur * SR))


def fft_filter(x, lo=None, hi=None, order=2):
    """Zero-phase band filter in the frequency domain (smooth Butterworth-like slopes)."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if hi:
        g *= 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order))
    return np.fft.irfft(X * g, n)


def peak_filter(x, centres, q=6.0, gains=None):
    """Formant-like resonances (a sum of bands) for the choir."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.zeros_like(f)
    for i, c in enumerate(centres):
        w = c / q
        g += (gains[i] if gains else 1) * np.exp(-0.5 * ((f - c) / w) ** 2)
    return np.fft.irfft(X * g, n)


def sweep_filter(x, f0, f1, block=2048, kind='low'):
    """A filter whose cutoff glides from f0 to f1 (overlap-add blocks)."""
    n = len(x)
    out = np.zeros(n + 3 * block)
    win = np.hanning(block * 2)
    hop = block
    nb = max(1, (n + hop - 1) // hop)
    for b in range(nb):
        s = b * hop
        seg = x[s:s + 2 * block]
        if len(seg) < 2 * block:
            seg = np.pad(seg, (0, 2 * block - len(seg)))
        k = b / max(1, nb - 1)
        fc = f0 * (f1 / f0) ** k
        y = fft_filter(seg * win, hi=fc if kind == 'low' else None, lo=fc if kind == 'high' else None)
        out[s:s + 2 * block] += y
    return out[:n] / 1.0


def place(buf, x, t, gain=1.0, pan=0.0):
    """Add a mono or stereo clip into the stereo buffer at time t, panned (-1 left … 1 right)."""
    i = int(t * SR)
    if i >= len(buf):
        return
    if x.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        x = np.stack([x * l * 1.414, x * r * 1.414], axis=1)
    n = min(len(x), len(buf) - i)
    if i < 0:
        x = x[-i:]
        n = min(len(x), len(buf))
        i = 0
    buf[i:i + n] += x[:n] * gain


def reverb_ir(seconds=2.6, damp=3000):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.stack([rng.standard_normal(n), rng.standard_normal(n)], axis=1)
    ir *= np.exp(-t * 6.9 / seconds)[:, None]
    ir[:, 0] = fft_filter(ir[:, 0], hi=damp)
    ir[:, 1] = fft_filter(ir[:, 1], hi=damp)
    ir[: int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))[:, None]
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def convolve(x, ir):
    n = len(x) + len(ir) - 1
    nf = 1 << (n - 1).bit_length()
    out = np.zeros((len(x), 2))
    for c in range(2):
        y = np.fft.irfft(np.fft.rfft(x[:, c], nf) * np.fft.rfft(ir[:, c], nf), nf)[:len(x)]
        out[:, c] = y
    return out


def load(path, mono=True):
    x, sr = sf.read(path, always_2d=True)
    if sr != SR:
        tmp = f'{S}/_rs.wav'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-ar', str(SR), tmp], check=True)
        x, sr = sf.read(tmp, always_2d=True)
    return x.mean(axis=1) if mono else x


NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def hz(name):
    n, o = name[:-1], int(name[-1])
    return 440 * 2 ** ((NOTE[n] + (o + 1) * 12 - 69) / 12)


# ---------------------------------------------------------------- instruments
def pad_chord(notes, dur, a=1.2, r=1.5, bright=1600):
    out = np.zeros(int(dur * SR))
    for nm in notes:
        for d in (-8, 0, 7):
            out += saw(hz(nm), dur, d)
    out = fft_filter(out, hi=bright, lo=60)
    return out * env_adsr(len(out), a, 0.5, 0.85, r) / (len(notes) * 3) * 2.2


def drone(freq, dur):
    x = sine(freq, dur) + 0.5 * sine(freq * 2, dur) + 0.25 * np.tanh(3 * sine(freq, dur))
    return x * env_adsr(len(x), 2.0, 0.5, 0.9, 2.0) * 0.5


def taiko(big=False):
    dur = 1.6 if big else 0.7
    t = t_(dur)
    f0, f1 = (95, 38) if big else (140, 58)
    f = f1 + (f0 - f1) * np.exp(-t * (14 if big else 22))
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * (2.8 if big else 6.5))
    skin = fft_filter(noise(dur), hi=900, lo=80) * np.exp(-t * 40) * 0.35
    x = np.tanh((body + skin) * (2.4 if big else 1.6))
    return x * (1.0 if big else 0.8)


def boom(dur=3.0):
    t = t_(dur)
    f = 30 + 55 * np.exp(-t * 6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 1.3)
    x += fft_filter(noise(dur), hi=200) * np.exp(-t * 3) * 0.6
    return np.tanh(x * 2.2) * 0.9


def braam(root='D1', dur=3.0):
    """A brassy low blast: stacked saws, the filter flung open then closing, driven hard."""
    out = np.zeros(int(dur * SR))
    for nm in (root, root[:-1] + str(int(root[-1]) + 1), 'A' + str(int(root[-1]) + 1)):
        for d in (-12, -4, 5, 11):
            out += saw(hz(nm), dur, d)
    t = t_(dur)
    out = sweep_filter(out, 2600, 260)
    out = np.tanh(out * 1.6) * env_adsr(len(out), 0.02, 0.6, 0.6, 1.6)
    return out * 0.55


def crash(dur=2.4):
    t = t_(dur)
    return fft_filter(noise(dur), lo=3500) * np.exp(-t * 2.2) * 0.25


def reverse_cymbal(dur=2.0):
    return crash(dur)[::-1] * 1.2


def riser(dur=2.0, f0=200, f1=3500):
    x = noise(dur)
    x = sweep_filter(x, f0, f1, kind='low') - sweep_filter(x, f0 * 0.4, f1 * 0.4, kind='low') * 0.6
    t = t_(dur)
    tone = np.sin(2 * np.pi * np.cumsum(110 * (2 ** (t / dur * 2))) / SR) * 0.15
    e = (t / dur) ** 2
    return (x * 0.35 + tone) * e


def flute(notes, base_t, buf, gain=0.35, rev=None):
    """A breathy bamboo flute: sine plus a little second harmonic, vibrato, and breath."""
    for nm, st, ln in notes:
        f = hz(nm)
        t = t_(ln)
        vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.4, 0, 1)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        x = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.05 * np.sin(3 * ph)
        x += fft_filter(noise(ln), lo=f * 0.9, hi=f * 3) * 0.08
        x *= env_adsr(len(x), 0.09, 0.2, 0.8, min(0.35, ln * 0.4))
        place(buf, x, base_t + st, gain, pan=0.15)


def ostinato(start, end, buf, gain=0.16):
    """Driving sixteenth-note strings for the action."""
    pattern = ['D3', 'D3', 'F3', 'D3', 'A3', 'D3', 'G3', 'F3', 'D3', 'D3', 'F3', 'D3', 'C4', 'A3', 'G3', 'F3']
    step = 0.125
    t = start
    k = 0
    while t < end - 0.01:
        nm = pattern[k % 16]
        x = saw(hz(nm), 0.14, 0) + saw(hz(nm), 0.14, 9) * 0.6
        x = fft_filter(x, hi=2400, lo=120) * env_adsr(int(0.14 * SR), 0.004, 0.05, 0.4, 0.05)
        acc = 1.25 if k % 4 == 0 else 0.85
        place(buf, x, t, gain * acc, pan=-0.35 if k % 2 else 0.35)
        t += step
        k += 1


def choir(notes, dur):
    out = np.zeros(int(dur * SR))
    for nm in notes:
        for d in (-10, -3, 4, 12):
            out += saw(hz(nm), dur, d)
    out = peak_filter(out, [700, 1150, 2650], q=5, gains=[1.0, 0.6, 0.25])
    return out * env_adsr(len(out), 1.0, 0.5, 0.9, 1.6) * 0.5 / len(notes)


# ---------------------------------------------------------------- sound effects
def whoosh(dur=0.6, f0=300, f1=4000):
    x = sweep_filter(noise(dur), f0, f1)
    t = t_(dur)
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    return fft_filter(x, lo=150) * e * 0.5


def creak(dur=0.8):
    t = t_(dur)
    x = fft_filter(noise(dur), lo=500, hi=1800) * (0.5 + 0.5 * np.sin(2 * np.pi * 38 * t) ** 8)
    return x * np.clip(t / dur * 2, 0, 1) * 0.25


def twang():
    """A bowstring: a short Karplus-Strong pluck and the thump of the limbs."""
    n = int(0.45 * SR)
    p = int(SR / 98)
    buf = rng.uniform(-1, 1, p)
    out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.5 * (buf[i % p] + buf[(i + 1) % p]) * 0.994
    t = t_(0.45)
    thump = np.sin(2 * np.pi * 70 * t) * np.exp(-t * 30)
    return (out * 0.6 + thump * 0.6) * np.exp(-t * 7)


def splat():
    t = t_(0.5)
    x = fft_filter(noise(0.5), hi=1400, lo=90) * np.exp(-t * 11)
    return x * 0.9


def ice_crackle(dur=1.0):
    n = int(dur * SR)
    x = np.zeros(n)
    for _ in range(int(dur * 140)):
        i = rng.integers(0, n - 400)
        x[i:i + 400] += rng.standard_normal(400) * np.exp(-np.arange(400) / 60) * rng.uniform(0.2, 1)
    x = fft_filter(x, lo=2500)
    t = t_(dur)
    tone = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 4) for f in (2900, 4100, 5300)) * 0.05
    return (x * 0.5 + tone) * np.exp(-t * 1.5)


def shatter():
    dur = 1.2
    t = t_(dur)
    x = fft_filter(noise(dur), lo=2000) * np.exp(-t * 7) * 0.7
    for _ in range(26):
        f = rng.uniform(2200, 7500)
        st = rng.uniform(0, 0.35)
        sh = np.sin(2 * np.pi * f * t) * np.exp(-np.maximum(0, t - st) * rng.uniform(8, 20)) * (t >= st)
        x += sh * 0.09
    return x + boom(1.2)[:len(x)] * 0.3


def thunder():
    dur = 3.5
    t = t_(dur)
    crack = fft_filter(noise(dur), lo=400) * np.exp(-t * 18) * 1.2
    rumble = fft_filter(noise(dur), hi=180) * (np.exp(-t * 1.1) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t) ** 2)) * 2.4
    return np.tanh(crack + rumble) * 0.9


def growl(dur=2.0, f=58):
    t = t_(dur)
    x = saw(f, dur) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * t)) + fft_filter(noise(dur), hi=600) * 0.4
    return fft_filter(np.tanh(x * 2), hi=900) * env_adsr(len(x), 0.2, 0.3, 0.8, 0.6) * 0.5


def hoof():
    t = t_(0.18)
    return (np.sin(2 * np.pi * 85 * t) * np.exp(-t * 35) + fft_filter(noise(0.18), lo=600, hi=3000) * np.exp(-t * 60) * 0.3) * 0.7


def gunshot():
    dur = 1.6
    t = t_(dur)
    x = noise(dur) * np.exp(-t * 30) * 1.5 + boom(dur) * 0.7
    tail = fft_filter(noise(dur), hi=700) * np.exp(-t * 3) * 0.4
    return np.tanh((x + tail) * 1.4) * 0.8


def clink():
    t = t_(0.25)
    return sum(np.sin(2 * np.pi * f * t) for f in (2350, 3770, 5110)) * np.exp(-t * 25) * 0.08


def cluck():
    out = np.zeros(int(0.5 * SR))
    for i in range(4):
        f = 760 + rng.uniform(0, 220) - i * 40
        t = t_(0.07)
        x = np.sign(np.sin(2 * np.pi * np.cumsum(np.linspace(f, f * 0.62, len(t))) / SR)) * np.exp(-t * 30) * 0.12
        s = int(i * 0.085 * SR)
        out[s:s + len(x)] += x
    return fft_filter(out, hi=3500)


def murmur(dur):
    t = t_(dur)
    x = fft_filter(noise(dur), lo=250, hi=1600)
    am = np.interp(t, np.linspace(0, dur, int(dur * 6)), rng.uniform(0.5, 1, int(dur * 6)))
    return x * am * 0.18


def wind(dur):
    t = t_(dur)
    x = fft_filter(noise(dur), lo=120, hi=900)
    am = 0.6 + 0.4 * np.sin(2 * np.pi * 0.23 * t + 1) * np.sin(2 * np.pi * 0.07 * t)
    return x * am * 0.2


def shimmer(dur=3.0):
    t = t_(dur)
    x = sum(np.sin(2 * np.pi * f * t + rng.random() * 6) * (0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(0.3, 1.2) * t)) for f in (hz('D6'), hz('A6'), hz('F6'), hz('D7')))
    return x * env_adsr(len(t), 0.8, 0.4, 0.7, 1.4) * 0.05


# ---------------------------------------------------------------- the score
if CUT:
    sys.path.insert(0, HERE)
    import cutscore
    cutscore.run(globals())
    sys.exit(0)
music = np.zeros((N, 2))
sfx = np.zeros((N, 2))
vo = np.zeros((N, 2))

# Cold open: the bowstring, the arrow's rush, and the hit in slow motion; then a sudden quiet for the studio card.
place(sfx, twang(), 0.0, 0.9)
place(sfx, whoosh(0.8, 200, 2400), 0.0, 0.8)
place(music, reverse_cymbal(0.6), at('cold', 18) - 0.6, 0.6)
place(music, boom(2.0), at('cold', 18), 0.8)
place(music, braam('D1', 1.6), at('cold', 18), 0.5)
# Intro: the studio mark lands with a deep boom and a shimmer.
I0 = START['intro'] / FPS
place(music, boom(3.5), I0 + 0.3, 0.5)
place(music, shimmer(3.2), I0 + 0.2, 1.0)
place(music, drone(hz('D1'), 13.5), I0, 0.35)

# The world in ink: a slow pad, D minor → Bb → F → C, swelling under the narrator.
for nm, st, ln in [(['D3', 'A3', 'F4'], 3.4, 4.8), (['Bb2', 'F3', 'D4'], 7.9, 3.8), (['F2', 'C4', 'A4'], 11.4, 3.3), (['C3', 'G3', 'E4'], 14.4, 3.8)]:
    place(music, pad_chord(nm, ln + 1.2), st, 0.75, pan=0.0)
# The horde: a heartbeat of taiko under it.
for k, tt in enumerate(np.arange(START['horde'], START['hero'], 0.5)):
    place(music, taiko(k % 4 == 0), tt, 0.55 + 0.1 * (k % 2), pan=0.0)
# The hero's theme on the flute.
flute([('A4', 0.2, 0.7), ('C5', 0.9, 0.45), ('D5', 1.35, 1.1), ('F5', 2.5, 0.5), ('E5', 3.0, 0.5)], START['hero'], music, 0.3)
place(music, riser(1.5), START['card1'] - 1.5, 0.6)

# The two cards: a boom and a braam on each; a breath of silence, then the drop.
for seg in ('card1', 'card2'):
    place(music, boom(2.5), START[seg], 1.0)
    place(music, braam('D1', 1.6), START[seg], 0.8)
    place(sfx, whoosh(0.5, 400, 6000), START[seg] - 0.25, 0.6)
place(music, reverse_cymbal(0.7), START['release'] - 0.7, 0.6)

# Action (release → the end of the co-op shot): taiko groove at 120 bpm, sixteenth-note strings, braams on the big cuts.
act0, act1 = START['release'], START['warden']
beat = 0.5
for k, tt in enumerate(np.arange(act0, act1, beat)):
    bar = k % 8
    place(music, taiko(bar in (0, 4)), tt, 0.85, pan=-0.1)
    if bar in (2, 6):
        place(music, taiko(False), tt + 0.25, 0.55, pan=0.25)
    if bar == 7:
        place(music, taiko(False), tt + 0.125, 0.45, pan=-0.3)
        place(music, taiko(False), tt + 0.375, 0.5, pan=0.3)
ostinato(act0, act1, music, 0.14)
chords = [['D2', 'A2', 'D3', 'F3'], ['Bb1', 'F2', 'Bb2', 'D3'], ['F2', 'C3', 'F3', 'A3'], ['C2', 'G2', 'C3', 'E3']]
tt, ci = act0, 0
while tt < act1 - 0.1:
    ln = min(4.0, act1 - tt)
    place(music, pad_chord(chords[ci % 4], ln + 0.6, a=0.3, r=0.6, bright=2200), tt, 0.5)
    tt += 4.0
    ci += 1
for seg in ('release', 'ride', 'village', 'coop'):
    place(music, braam('D1', 2.6), START[seg], 0.55)
    place(music, crash(), START[seg], 0.6)
# Cuts in the action whoosh.
for seg in ('step', 'frost', 'vortex', 'city', 'angkor', 'castle', 'halong', 'mont', 'musket'):
    place(sfx, whoosh(0.45, 500, 5000), START[seg] - 0.22, 0.35, pan=rng.uniform(-0.4, 0.4))

# The Warden: the groove drops out; a low brass swell and a riser to the thunder.
place(music, braam('D1', 3.2), START['warden'], 0.75)
place(music, drone(hz('D1') / 2 * 2, 3.2), START['warden'], 0.6)
place(music, riser(2.2, 120, 2500), START['warden'] + 0.0, 0.5)

# Finale: the colour returns; choir and flute over a warm chord; a riser to the title.
place(music, choir(['D3', 'A3', 'F4'], 4.0), START['finale'] - 0.3, 0.9)
place(music, pad_chord(['Bb2', 'F3', 'D4', 'A4'], 4.2, a=0.8), START['finale'], 0.55)
flute([('D5', 0.3, 0.6), ('F5', 0.9, 0.6), ('A5', 1.5, 1.4), ('G5', 2.9, 0.5)], START['finale'], music, 0.32)
place(music, reverse_cymbal(1.6), START['title'] - 1.6, 0.9)
place(music, riser(1.6, 300, 6000), START['title'] - 1.6, 0.4)

# Title slam.
place(music, boom(4.0), START['title'], 1.15)
place(music, braam('D1', 3.5), START['title'], 0.95)
place(music, crash(3.5), START['title'], 0.8)
place(music, taiko(True), START['title'], 0.9)
place(music, choir(['D3', 'A3', 'D4', 'F4'], 3.0), START['title'], 0.7)

# End card: the hero's theme resolved, a soft final chord fading out.
place(music, pad_chord(['D3', 'A3', 'F4', 'A4'], 6.2, a=0.6, r=2.4, bright=1300), START['endcard'], 0.6)
flute([('A4', 0.4, 0.5), ('C5', 0.9, 0.5), ('D5', 1.4, 0.9), ('A4', 2.4, 0.5), ('F5', 2.9, 0.6), ('E5', 3.5, 0.5), ('D5', 4.0, 1.8)], START['endcard'], music, 0.26)
place(music, shimmer(5.5), START['endcard'], 0.8)
place(music, boom(3.0), START['endcard'], 0.45)

# ---------------------------------------------------------------- sound design on the picture
birds = load(f'{REPO}/public/sfx/birds.ogg')
impact = load(f'{REPO}/public/sfx/impact.ogg')
place(sfx, np.tile(birds, 3)[: int(4.5 * SR)] * np.concatenate([np.linspace(0, 1, SR), np.ones(int(2.5 * SR)), np.linspace(1, 0, SR)]), START['sigiriya'], 0.5)
place(sfx, wind(8.0), START['sigiriya'], 0.8)
# Horde: growls and running feet, the hero's bow creaking as she draws.
for k in range(6):
    place(sfx, growl(1.2, rng.uniform(48, 75)), START['horde'] + 0.3 + k * 0.45, 0.35, pan=rng.uniform(-0.6, 0.6))
for k in range(20):
    place(sfx, hoof() * 0.6, START['horde'] + k * 0.14 + rng.uniform(0, 0.05), 0.3, pan=rng.uniform(-0.5, 0.5))
place(sfx, creak(1.1), START['horde'] + 0.1, 0.8)
place(sfx, creak(1.2), at('hero', 18), 0.9)
# The release: twang and whoosh, then the impact in slow motion, deep and wet.
place(sfx, twang(), at('release', 10), 1.0)
place(sfx, whoosh(1.6, 200, 1600), at('release', 10), 0.7)
HIT = at('release', 26)
place(sfx, impact, HIT, 1.0)
# The same hit in the cold open.
place(sfx, impact, at('cold', 18), 1.0)
place(sfx, splat(), at('cold', 18), 0.8)
place(sfx, splat(), HIT, 0.8)
place(sfx, boom(1.5), HIT, 0.5)
# Ink Step: a slash of air and ink, cuts on the way.
place(sfx, whoosh(0.5, 800, 9000), at('step', 14), 0.9)
for k in range(4):
    place(sfx, splat(), at('step', 15 + k * 3), 0.5, pan=-0.3 + k * 0.2)
# Winter Brush: the freeze crackling out, then a shatter.
place(sfx, whoosh(0.5, 2000, 9000), at('frost', 8), 0.6)
place(sfx, ice_crackle(1.2), at('frost', 8), 0.9)
place(sfx, shatter(), at('frost', 40), 1.0)
# Ink Vortex: a swirling roar, its burst, then the Thunder Sigil.
place(sfx, sweep_filter(noise(1.2), 200, 1600) * np.sin(np.pi * np.linspace(0, 1, int(1.2 * SR))) * 0.4, START['vortex'], 0.9)
place(sfx, boom(2.0), at('vortex', 35), 0.9)
place(sfx, splat(), at('vortex', 35), 0.8)
place(sfx, thunder(), at('vortex', 43.5), 1.0)
# The ride: hooves at the gallop.
tt = START['ride']
while tt < START['city']:
    for off in (0.0, 0.09, 0.2):
        place(sfx, hoof(), tt + off, 0.6, pan=0.2)
    tt += 0.42
place(sfx, wind(2.5), START['ride'], 0.6)
# The city: a crowd and a bell.
place(sfx, murmur(2.6), START['city'], 1.0)
for k in range(3):
    place(sfx, sum(np.sin(2 * np.pi * f * t_(2.0)) for f in (523, 1046, 1310)) * np.exp(-t_(2.0) * 2) * 0.05, START['city'] + 0.3 + k * 0.7, 0.8, pan=0.5)
# Landmarks: wind.
place(sfx, wind(3.5), START['angkor'], 0.6)
# The village: birds, hens.
place(sfx, birds[: int(2.5 * SR)], START['village'], 0.5)
for k in range(4):
    place(sfx, cluck(), START['village'] + 0.3 + k * 0.55, 0.7, pan=rng.uniform(-0.5, 0.5))
# The musket: shouldered, the shot, the ramrod.
place(sfx, gunshot(), at('musket', 16), 1.0)
place(sfx, crash(1.5) * 0.6, at('musket', 16), 0.6)
for k in range(5):
    place(sfx, clink(), at('musket', 32) + 0.25 + k * 0.28, 0.8)
# Co-op: four bows loosing.
for f in (20, 44, 68):
    place(sfx, twang(), at('coop', f), 0.7, pan=0.0)
for j, base in enumerate((18, 11, 4)):
    f = base
    while f < 90:
        place(sfx, twang(), at('coop', f), 0.5, pan=[-0.5, 0.4, 0.7][j])
        place(sfx, whoosh(0.4, 600, 3500), at('coop', f), 0.25, pan=[-0.5, 0.4, 0.7][j])
        f += 24
# The Warden: a growl and heavy steps; the sky splits.
place(sfx, growl(2.4, 42), START['warden'] + 0.2, 0.8)
for k in range(4):
    place(sfx, boom(1.0) * 0.5, START['warden'] + 0.4 + k * 0.6, 0.6)
place(sfx, thunder(), at('warden', 65.5), 1.1)
place(sfx, impact, at('warden', 65.5), 0.8)
# Finale: wind at sunset.
place(sfx, wind(3.5), START['finale'], 0.5)

# ---------------------------------------------------------------- the narrator
for key, tt in EDL['vo']:
    x, sr = sf.read(f'{S}/vo/{key}-trim.wav')
    place(vo, x, tt, 1.0)

# A hall for everything but the narrator's dry voice (a short room on him).
ir_big, ir_small = reverb_ir(2.8, 3500), reverb_ir(0.6, 5000)
music = np.stack([fft_filter(music[:, c], lo=38, order=3) for c in range(2)], axis=1)
# A breath of silence before the drop into the action.
gate = np.ones(len(music))
g0, g1 = int((START['release'] - 0.42) * SR), int((START['release'] - 0.02) * SR)
gate[g0:g1] = np.linspace(0.25, 0.05, g1 - g0)
music *= gate[:, None]
music_w = music + convolve(music, ir_big) * 0.32
sfx_w = sfx + convolve(sfx, ir_big) * 0.18
vo_w = vo + convolve(vo, ir_small) * 0.08

# The music ducks under the narrator.
venv = np.abs(vo[:, 0]) + np.abs(vo[:, 1])
k = int(0.25 * SR)
# A moving average by running sums (a direct convolution over the whole mix takes hours).
c = np.concatenate([[0.0], np.cumsum(venv)])
lo_i = np.clip(np.arange(len(venv)) - k // 2, 0, len(venv))
hi_i = np.clip(np.arange(len(venv)) + k - k // 2, 0, len(venv))
venv = (c[hi_i] - c[lo_i]) / k
duck = 1 - 0.5 * np.clip(venv / (venv.max() * 0.15 + 1e-9), 0, 1)
mix = music_w * 0.55 * duck[:, None] + sfx_w * 0.6 + vo_w * 1.0

# The last seconds fade.
end = int(DUR * SR)
fade = int(1.5 * SR)
mix[end - fade:end] *= np.linspace(1, 0, fade)[:, None]
mix = mix[:end]
# A soft limiter set from the loud passages rather than the single loudest peak.
ref = np.percentile(np.abs(mix), 99.7)
mix = np.tanh(mix / (ref * 1.15)) * 0.85
sf.write(f'{S}/mix-raw.wav', mix, SR, subtype='PCM_24')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{S}/mix-raw.wav', '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', str(SR), f'{S}/mix.wav'], check=True)
print('mix', round(DUR, 2), 's')
