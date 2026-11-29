"""HELARROW trailer: composite the captured game shots, titles and transitions, and encode with the soundtrack.

    python3 video.py <work dir> <frames dir> <out.mp4> [--draft]

The edit comes from edl.json. Shots missing frames (previews) use the nearest frame they have.
"""
import glob, json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

S, FR, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
DRAFT = '--draft' in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(HERE + '/../..')
W, H = 1920, 1080
# CUT=<cut>: a cut described in cuts/<cut>.json (cutvideo.py); otherwise the first trailer (edl.json, below).
CUT = os.environ.get('CUT')
EDL = json.load(open(f'{HERE}/cuts/{CUT}.json' if CUT else f'{HERE}/edl.json'))
FPS = EDL['fps']
rng = np.random.default_rng(3)

START, LEN = {}, {}
_t = 0
for name, f in [(s['name'], s['frames']) if isinstance(s, dict) else s for s in EDL['segments']]:
    START[name], LEN[name] = _t, f
    _t += f
TOTAL = _t
BAR = 96  # letterbox

CREAM = (243, 239, 228)
INK = (17, 17, 20)
RED = (224, 16, 47)


FONTS = {'bangers': 'bangers/files/bangers-latin-400-normal', 'marker': 'permanent-marker/files/permanent-marker-latin-400-normal',
         'noto': 'noto-sans/files/noto-sans-latin-400-normal', 'notob': 'noto-sans/files/noto-sans-latin-700-normal'}


def font(name, size):
    """The game's own fonts (from node_modules), converted to TTF once into the work directory."""
    path = f'{S}/fonts/{name}.ttf'
    if not os.path.exists(path):
        from fontTools.ttLib import TTFont
        os.makedirs(f'{S}/fonts', exist_ok=True)
        f = TTFont(f'{REPO}/node_modules/@fontsource/{FONTS[name]}.woff2')
        f.flavor = None
        f.save(path)
    return ImageFont.truetype(path, size)


# ---------------------------------------------------------------- textures
def fbm(w, h, scales=(8, 16, 32, 64, 128), seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for s in scales:
        g = r.random((max(2, h // s), max(2, w // s))).astype(np.float32)
        out += np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC)) * amp
        tot += amp
        amp *= 0.55
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


NOISE = fbm(W, H, seed=1)
NOISE_FINE = fbm(W, H, scales=(2, 4, 8), seed=2)
STREAK = np.asarray(Image.fromarray((rng.random((H // 3, 4)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
XN, YN = xx / W, yy / H
R = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
VIGNETTE = (1 - 0.32 * np.clip(R - 0.35, 0, None) ** 1.6)[..., None].astype(np.float32)
GRAIN = [(rng.standard_normal((H // 2, W // 2)).astype(np.float32)) for _ in range(6)]
GRAIN = [np.asarray(Image.fromarray(g).resize((W, H), Image.BILINEAR))[..., None] for g in GRAIN]
# A brush-stroke wipe, left to right: ragged along y, with bristle streaks.
WIPE = (XN * 0.78 + NOISE * 0.16 + STREAK * 0.06).astype(np.float32)
WIPE = (WIPE - WIPE.min()) / (WIPE.max() - WIPE.min())
# An ink blot growing from the middle.
BLOT = (R / R.max() * 0.8 + NOISE * 0.2 + NOISE_FINE * 0.06).astype(np.float32)
BLOT = (BLOT - BLOT.min()) / (BLOT.max() - BLOT.min())


def paper(base=CREAM, dark=False):
    g = (NOISE_FINE - 0.5) * (10 if not dark else 6) + (NOISE - 0.5) * (14 if not dark else 8)
    a = np.array(base, np.float32)[None, None, :] + g[..., None]
    a *= (1 - 0.25 * np.clip(R - 0.45, 0, None) ** 1.4)[..., None]
    return np.clip(a, 0, 255).astype(np.float32) / 255


PAPER = paper()
DARK = paper(INK, dark=True)


# ---------------------------------------------------------------- frames
_cache = {}


def shot_frame(shot, i):
    files = _cache.get(shot)
    if files is None:
        files = {int(os.path.basename(f)[:5]): f for f in glob.glob(f'{FR}/{shot}/*.jpg')}
        _cache[shot] = files
    if not files:
        return np.zeros((H, W, 3), np.float32)
    k = i if i in files else min(files, key=lambda j: abs(j - i))
    im = Image.open(files[k]).convert('RGB')
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255


def grade(a, ink=False):
    """A filmic grade: a gentle S-curve, warmer highlights and cooler shadows, a little more colour, vignette."""
    s = a * a * (3 - 2 * a)
    a = a + (s - a) * (0.18 if ink else 0.32)
    if not ink:
        l = a.mean(axis=2, keepdims=True)
        a = l + (a - l) * 1.12
        a = a + (np.clip(l - 0.55, 0, 1) * np.array([0.05, 0.02, -0.03]) + np.clip(0.4 - l, 0, 1) * np.array([-0.02, 0.0, 0.035]))
    return np.clip(a * VIGNETTE, 0, 1)


def letterbox(a, amount=1.0):
    b = int(BAR * amount)
    if b > 0:
        a[:b] = 0
        a[H - b:] = 0
    return a


def shake(a, mag, i):
    if mag <= 0.2:
        return a
    dx, dy = int(round(math.sin(i * 2.7) * mag)), int(round(math.cos(i * 3.3) * mag * 0.7))
    return np.roll(np.roll(a, dy, axis=0), dx, axis=1)


# ---------------------------------------------------------------- type
def text_layer(text, fnt, size, fill=CREAM, stroke=None, shadow=RED, track=0, stroke_w=None):
    f = font(fnt, size)
    sw = stroke_w if stroke_w is not None else max(2, int(size * 0.07))
    # Measure with tracking.
    widths = [f.getbbox(ch)[2] - f.getbbox(ch)[0] if ch != ' ' else size * 0.28 for ch in text]
    adv = [f.getlength(ch) for ch in text]
    tw = int(sum(adv) + track * (len(text) - 1)) + sw * 4 + int(size * 0.12)
    th = int(size * 1.35) + sw * 4
    im = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    off = int(size * 0.06)

    def run(ox, oy, colour, s_w, s_col):
        x = sw * 2 + ox
        for ch, a in zip(text, adv):
            d.text((x, sw * 2 + oy), ch, font=f, fill=colour, stroke_width=s_w, stroke_fill=s_col)
            x += a + track
    if shadow:
        run(off, off, shadow + (255,), sw, shadow + (255,))
    run(0, 0, fill + (255,), sw, (stroke or INK) + (255,))
    return im.crop(im.getbbox())


def put(canvas, layer, cx, cy, scale=1.0, alpha=1.0, rot=0.0):
    """Paste an RGBA layer centred at (cx, cy) onto a float RGB canvas."""
    if alpha <= 0.003:
        return canvas
    L = layer
    if abs(scale - 1) > 1e-3 or rot:
        w, h = max(1, int(L.width * scale)), max(1, int(L.height * scale))
        L = L.resize((w, h), Image.BICUBIC)
        if rot:
            L = L.rotate(rot, Image.BICUBIC, expand=True)
    x0, y0 = int(cx - L.width / 2), int(cy - L.height / 2)
    x1, y1 = max(0, x0), max(0, y0)
    x2, y2 = min(W, x0 + L.width), min(H, y0 + L.height)
    if x2 <= x1 or y2 <= y1:
        return canvas
    arr = np.asarray(L, np.float32)[y1 - y0:y2 - y0, x1 - x0:x2 - x0] / 255
    a = arr[..., 3:4] * alpha
    canvas[y1:y2, x1:x2] = canvas[y1:y2, x1:x2] * (1 - a) + arr[..., :3] * a
    return canvas


def envelope(t, t0, t1, fin=0.2, fout=0.2):
    if t < t0 or t > t1:
        return 0.0
    return min(1.0, (t - t0) / fin if fin else 1, (t1 - t) / fout if fout else 1)


def ease_out(x):
    x = min(1, max(0, x))
    return 1 - (1 - x) ** 3


def brush_band(w, h, colour, seed=4):
    """A ragged dry-brush stroke (RGBA) to sit behind a title."""
    n = fbm(w, h, scales=(4, 8, 16, 32), seed=seed)
    yy_, xx_ = np.mgrid[0:h, 0:w].astype(np.float32)
    edge = np.abs(yy_ / h - 0.5) * 2
    taper = np.clip(np.minimum(xx_ / (w * 0.08), (w - xx_) / (w * 0.14)), 0, 1)
    bristle = np.asarray(Image.fromarray((np.random.default_rng(seed).random((h // 2, 3)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    a = np.clip((0.86 - edge - (1 - taper) * 0.9 + (n - 0.5) * 0.35 - (bristle - 0.5) * 0.25 * (xx_ / w)) * 9, 0, 1)
    rgba = np.zeros((h, w, 4), np.uint8)
    rgba[..., :3] = colour
    rgba[..., 3] = (a * 255).astype(np.uint8)
    return Image.fromarray(rgba)


def ink_splat(size, seed=5):
    """A black ink splash: a ragged blob with flung droplets."""
    r = np.random.default_rng(seed)
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    c = size / 2
    for _ in range(24):
        a, rad = r.uniform(0, 2 * math.pi), r.uniform(0.05, 0.22) * size
        d.ellipse([c + math.cos(a) * rad * 0.6 - rad, c + math.sin(a) * rad * 0.6 - rad * 0.7, c + math.cos(a) * rad * 0.6 + rad, c + math.sin(a) * rad * 0.6 + rad * 0.7], fill=255)
    for _ in range(60):
        a, dist = r.uniform(0, 2 * math.pi), r.uniform(0.25, 0.48) * size
        rad = r.uniform(0.004, 0.02) * size
        x, y = c + math.cos(a) * dist, c + math.sin(a) * dist * 0.6
        d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=255)
        d.line([c + math.cos(a) * dist * 0.5, c + math.sin(a) * dist * 0.3, x, y], fill=255, width=max(1, int(rad)))
    im = im.filter(ImageFilter.GaussianBlur(size * 0.004))
    alpha = np.asarray(im, np.float32)
    alpha = np.clip((alpha - 110) * 3, 0, 255).astype(np.uint8)
    rgba = np.zeros((size, size, 4), np.uint8)
    rgba[..., :3] = INK
    rgba[..., 3] = alpha
    return Image.fromarray(rgba)


# Pre-built layers.
LOGO = Image.open(f'{REPO}/desktop/steam/store/library_logo.png').convert('RGBA')
LOGO = LOGO.crop(LOGO.getbbox())
STUDIO = Image.open(f'{REPO}/public/brand/helao2.png').convert('RGBA')
STUDIO = STUDIO.crop(STUDIO.getbbox())
STUDIO_LIGHT = Image.open(f'{REPO}/public/brand/helao2-light.png').convert('RGBA')
STUDIO_LIGHT = STUDIO_LIGHT.crop(STUDIO_LIGHT.getbbox())
HERO = Image.open(f'{REPO}/desktop/steam/store/library_hero.jpg').convert('RGB')
HERO = HERO.resize((int(HERO.width * 1180 / HERO.height), 1180), Image.LANCZOS)
HERO = HERO.crop((HERO.width - 2100, 0, HERO.width, 1180))
SPLAT = ink_splat(1500)
RED_BAND = brush_band(1500, 230, RED, seed=8)
PRESENTS = text_layer('p r e s e n t s', 'marker', 40, fill=(1, 24, 64), shadow=None, stroke_w=0)
TAGLINE_INK = text_layer('Draw the line. Loose the arrow.', 'marker', 58, fill=CREAM, shadow=None, stroke_w=4)

BIG = {}


def big(text, size=96):
    k = (text, size)
    if k not in BIG:
        BIG[k] = text_layer(text, 'bangers', size, track=size * 0.04)
    return BIG[k]


CAP = {}


def caption(text):
    if text not in CAP:
        t = text_layer(text, 'notob', 40, fill=CREAM, shadow=None, track=8, stroke_w=3)
        im = Image.new('RGBA', (t.width + 34, t.height + 10), (0, 0, 0, 0))
        ImageDraw.Draw(im).rectangle([0, 4, 8, t.height + 6], fill=RED + (255,))
        im.alpha_composite(t, (26, 5))
        CAP[text] = im
    return CAP[text]


def sec(name, frame=0):
    return (START[name] + frame) / FPS


if CUT:
    sys.path.insert(0, HERE)
    import cutvideo
    cutvideo.run(globals())
    sys.exit(0)

# Big lines over the footage: (text, start s, end s, size, y).
LINES = [
    ('THE YAKSHAS HAVE COME', sec('horde', 12), sec('hero') - 0.1, 104, H - BAR - 150),
    ('TAME. TRAIN. RIDE.', sec('ride', 6), sec('city') - 0.05, 92, H - BAR - 140),
    ('FROM SIGIRIYA TO PARIS', sec('city', 6), sec('angkor') - 0.05, 92, H - BAR - 140),
    ('A WORLD THAT LIVES AND BREATHES', sec('village', 8), sec('musket') - 0.05, 84, H - BAR - 140),
    ('BOW. BLADE. BRUSH. MUSKET.', sec('musket', 18), sec('coop') - 0.05, 92, H - BAR - 140),
    ('PLAY SOLO OR WITH UP TO FOUR FRIENDS', sec('coop', 14), sec('warden') - 0.05, 80, H - BAR - 140),
]
CAPTIONS = [
    ('INK STEP', 'step'), ('WINTER BRUSH', 'frost'), ('INK VORTEX  ·  THUNDER SIGIL', 'vortex'),
    ('ANGKOR', 'angkor'), ('YAMATO', 'castle'), ('HẠ LONG BAY', 'halong'), ('MONT-SAINT-MICHEL', 'mont'),
]
# Shake: (time s, strength px, seconds).
SHAKES = [(sec('cold', 18), 10, 0.4), (sec('release', 26), 9, 0.4), (sec('frost', 40), 7, 0.35), (sec('vortex', 35), 8, 0.4), (sec('vortex', 43.5), 14, 0.6),
          (sec('musket', 16), 8, 0.3), (sec('warden', 65.5), 16, 0.7), (sec('title'), 18, 0.5)]
FLASH = [(sec('cold', 18), 0.25), (sec('vortex', 43.5), 0.3), (sec('warden', 65.5), 0.45), (sec('release'), 0.35), (sec('ride'), 0.3), (sec('village'), 0.25), (sec('coop'), 0.3), (sec('finale'), 0.9)]


def shake_at(t):
    m = 0.0
    for t0, s, d in SHAKES:
        if t0 <= t < t0 + d:
            m = max(m, s * (1 - (t - t0) / d) ** 2)
    return m


def flash_at(t):
    v = 0.0
    for t0, s in FLASH:
        if t0 <= t < t0 + 0.35:
            v = max(v, s * (1 - (t - t0) / 0.35) ** 2)
    return v


# ---------------------------------------------------------------- segments
def game(name, i, shot=None, ink=False):
    a = grade(shot_frame(shot or name, i), ink)
    return a


def compose(f):
    t = f / FPS
    seg = next(n for n, _ in EDL['segments'][::-1] if START[n] <= f)
    i = f - START[seg]
    n = LEN[seg]
    lb = True

    if seg == 'cold':
        # Cold open: the arrow's last metres to a Yaksha's mask, then a cut to paper.
        a = game('release', min(LEN['release'] - 1, 8 + i))
        a = shake(a, shake_at(t), f)
        a = a + flash_at(t)
        if i >= n - 8:
            a = a * (1 - (i - (n - 8)) / 8) + PAPER * ((i - (n - 8)) / 8)
        return letterbox(np.clip(a, 0, 1))

    if seg == 'intro':
        # The studio card on paper: the HelaO2 mark bleeds in like ink, "presents" beneath.
        a = PAPER.copy()
        k = ease_out((i - 2) / 18)
        if k > 0:
            mask_t = k * 1.05
            logo = STUDIO.resize((860, int(STUDIO.height * 860 / STUDIO.width)), Image.LANCZOS)
            m = np.asarray(logo, np.float32) / 255
            hh, ww = m.shape[:2]
            y0, x0 = H // 2 - hh // 2 - 40, W // 2 - ww // 2
            local = BLOT[y0:y0 + hh, x0:x0 + ww]
            reveal = np.clip((mask_t - local) / 0.08, 0, 1)[..., None]
            al = m[..., 3:4] * reveal
            a[y0:y0 + hh, x0:x0 + ww] = a[y0:y0 + hh, x0:x0 + ww] * (1 - al) + m[..., :3] * al
        put(a, PRESENTS, W / 2, H / 2 + 130, alpha=envelope(i, 14, n, 8, 1))
        # Out: into the ink-drawn Lion Rock through the paper.
        if i >= n - 12:
            b = game('sigiriya', 0, ink=True)
            k = (i - (n - 12)) / 12
            a = a * (1 - k) + b * k
        return letterbox(a, ease_out((i - (n - 12)) / 12) if i >= n - 12 else 0)

    if seg in ('card1', 'card2'):
        a = DARK.copy()
        text = 'DRAW THE LINE.' if seg == 'card1' else 'LOOSE THE ARROW.'
        grow = ease_out(i / 5)
        band = RED_BAND.crop((0, 0, max(1, int(RED_BAND.width * grow)), RED_BAND.height))
        put(a, band, W / 2 - (RED_BAND.width - band.width) / 2, H / 2 + 6, rot=-2.5)
        s = 1.0 + 0.6 * (1 - ease_out(i / 4))
        put(a, big(text, 170), W / 2, H / 2, scale=s, alpha=min(1, i / 2 + 0.3))
        a = shake(a, 10 * max(0, 1 - i / 8), f)
        return a

    if seg == 'title':
        # The last of the finale, dark and soft, the ink splash, and the logo slamming home.
        back = Image.fromarray((game('finale', LEN['finale'] - 1, 'finale-realistic') * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))
        # On paper, as the store art is: the colour of the finale showing faintly through.
        a = PAPER * 0.78 + np.asarray(back, np.float32) / 255 * 0.22
        sp = ease_out(i / 7)
        put(a, SPLAT, W / 2, H / 2 - 30, scale=0.35 + 0.75 * sp, alpha=0.92)
        s = 1.0 + 0.35 * (1 - ease_out(i / 6))
        put(a, LOGO, W / 2, H / 2 - 50, scale=1.12 * s, alpha=min(1, i / 3 + 0.2))
        put(a, TAGLINE_INK, W / 2, H / 2 + 165, alpha=envelope(i, 22, n + 30, 12, 1))
        a = shake(a, shake_at(t), f)
        a = a + flash_at(t)
        if i >= n - 12:
            k = (i - (n - 12)) / 12
            a = a * (1 - k) + endcard(0) * k
        return np.clip(a, 0, 1)

    if seg == 'endcard':
        return endcard(i)

    # ---- the game shots
    if seg == 'finale':
        # Ink, then the colour written back in with a brush, left to right.
        ink = game('finale', i, 'finale-ink', ink=True)
        col = game('finale', i, 'finale-realistic')
        k = np.clip((i - 18) / 46, 0, 1)
        k = k * k * (3 - 2 * k)
        edge = WIPE - (k * 1.25 - 0.12)
        m = np.clip(-edge / 0.05, 0, 1)[..., None]
        band = np.exp(-(edge / 0.018) ** 2)[..., None] * (0 < k < 1)
        a = ink * (1 - m) + col * m
        a = a * (1 - band * 0.85)
    else:
        a = game(seg, i, ink=seg in ('sigiriya', 'inkcity'))

    # Transitions in: an ink-brush wipe into the city, a blot into the horde, a dissolve into the hero.
    if seg == 'inkcity' and i < 14:
        prev = game('sigiriya', LEN['sigiriya'] - 1, ink=True)
        k = i / 14
        edge = WIPE - (k * 1.25 - 0.12)
        m = np.clip(-edge / 0.05, 0, 1)[..., None]
        band = np.exp(-(edge / 0.02) ** 2)[..., None]
        a = (prev * (1 - m) + a * m) * (1 - band * 0.9)
    if seg == 'horde' and i < 10:
        prev = game('inkcity', LEN['inkcity'] - 1, ink=True)
        k = i / 10
        cover = np.clip((BLOT - (1 - abs(1 - 2 * k)) * 1.1) / -0.04, 0, 1)[..., None]
        base = prev if k < 0.5 else a
        a = base * (1 - cover) + np.array(INK, np.float32) / 255 * cover
    if seg == 'hero' and i < 10:
        prev = game('horde', LEN['horde'] - 1)
        k = i / 10
        a = prev * (1 - k) + a * k
    if seg == 'sigiriya' and i == 0:
        pass

    a = shake(a, shake_at(t), f)
    a = a + flash_at(t)
    # Words over the footage.
    for text, t0, t1, size, y in LINES:
        e = envelope(t, t0, t1, 0.18, 0.15)
        if e > 0:
            s = 1.0 + 0.12 * (1 - ease_out((t - t0) / 0.3))
            put(a, big(text, size), W / 2, y, scale=s, alpha=e)
    for text, s_name in CAPTIONS:
        t0, t1 = sec(s_name, 3), sec(s_name) + LEN[s_name] / FPS - 0.08
        e = envelope(t, t0, t1, 0.15, 0.1)
        if e > 0:
            L = caption(text)
            put(a, L, 120 + L.width / 2 - 40 * (1 - ease_out((t - t0) / 0.3)), H - BAR - 70, alpha=e)
    a = np.clip(a, 0, 1)
    return letterbox(a) if lb else a


def endcard(i):
    """The wishlist card: the key art, the logo, the call to action, the studio."""
    n = LEN['endcard']
    z = 1.0 + 0.04 * i / n
    hw, hh = int(1920 / z * 1.0), int(1080 / z)
    x0 = (HERO.width - hw) // 2 + 90
    y0 = (HERO.height - hh) // 2
    back = HERO.crop((x0, y0, x0 + hw, y0 + hh)).resize((W, H), Image.BICUBIC)
    a = np.asarray(back, np.float32) / 255
    # Shade the left for the words.
    shade = np.clip(1 - XN * 1.5, 0, 1)[..., None] * 0.72 + 0.18
    a = a * (1 - shade)
    a = grade(a, ink=True)
    cx = 620
    put(a, LOGO, cx, 250, scale=0.86 * (1 + 0.02 * (1 - ease_out(i / 20))), alpha=min(1, i / 8))
    # Wishlist now on Steam: a red seal-like button that pulses.
    btn_t = text_layer('WISHLIST NOW ON STEAM', 'bangers', 86, fill=CREAM, shadow=None, track=4)
    bw, bh = btn_t.width + 90, btn_t.height + 50
    btn = Image.new('RGBA', (bw + 16, bh + 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(btn)
    d.rounded_rectangle([8, 8, bw + 8, bh + 8], radius=18, fill=INK + (255,))
    d.rounded_rectangle([0, 0, bw, bh], radius=18, fill=RED + (255,), outline=INK + (255,), width=6)
    btn.alpha_composite(btn_t, ((bw - btn_t.width) // 2, (bh - btn_t.height) // 2))
    pulse = 1 + 0.025 * math.sin(i / FPS * 2 * math.pi * 0.9) * min(1, i / 30)
    k = ease_out((i - 10) / 12)
    put(a, btn, cx, 560, scale=pulse * (0.8 + 0.2 * k), alpha=k)
    put(a, text_layer('Coming soon to PC', 'marker', 50, fill=CREAM, shadow=None, stroke_w=3), cx, 700, alpha=envelope(i, 24, n + 99, 12, 1))
    put(a, text_layer('Solo  ·  Online co-op for up to four  ·  Couch co-op', 'notob', 30, fill=CREAM, shadow=None, stroke_w=2, track=2), cx, 775, alpha=envelope(i, 34, n + 99, 12, 1))
    put(a, STUDIO_LIGHT, W - 250, H - 110, scale=300 / STUDIO_LIGHT.width, alpha=envelope(i, 30, n + 99, 15, 1))
    put(a, text_layer('© 2026 HelaO2. All rights reserved. Footage captured in game; work in progress.', 'noto', 20, fill=(200, 196, 186), shadow=None, stroke_w=0, track=1), 560, H - 46, alpha=envelope(i, 40, n + 99, 15, 1))
    # Fade to black at the very end.
    if i >= n - 24:
        a = a * (1 - (i - (n - 24)) / 24)
    return np.clip(a, 0, 1)


# ---------------------------------------------------------------- encode
frames = range(0, TOTAL, 6 if DRAFT else 1)
fps_out = FPS / 6 if DRAFT else FPS
cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps_out), '-i', '-',
       '-i', f'{S}/mix.wav', '-map', '0:v', '-map', '1:a',
       '-c:v', 'libx264', '-preset', 'ultrafast' if DRAFT else 'slow', '-crf', '28' if DRAFT else '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
       '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', OUT]
proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for k, f in enumerate(frames):
    a = compose(f)
    if not DRAFT or True:
        a = a + GRAIN[f % len(GRAIN)] * 0.008  # (a light film grain over everything)
    proc.stdin.write((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
    if f % 150 == 0:
        print('frame', f, flush=True)
    if os.environ.get('STILLS') and f in {int(x) for x in os.environ['STILLS'].split(',')}:
        Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{S}/still-{f:04d}.jpg', quality=90)
proc.stdin.close()
proc.wait()
print('done', OUT)
