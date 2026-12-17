"""HELARROW thumbnails for the Chroma Awards gallery: 1920x1080 stills from real gameplay frames, graded, with the
logo and one big line. Usage: python3 thumbs.py <out dir> [ids...]"""
import subprocess, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

REPO = '/home/user/Helaarrow'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
VID = f'{REPO}/desktop/steam/trailer/helarrow-%s-1080p.mp4'
FR = f'{REPO}/build/trailer/frames'
W, H = 1920, 1080
CREAM, INK, RED = (244, 239, 227), (17, 17, 20), (224, 16, 47)

# id, source (video name + seconds, or a captured frame), focus x (0..1) for the 16:9 crop, line, layout
THUMBS = [
    ('01-rise-archer', ('intro', 19.2), 0.40, 'RISE, ARCHER OF HELA', 'left'),
    ('02-loose-the-arrow', ('trailer', 21.1), 0.5, 'DRAW THE LINE.\nLOOSE THE ARROW.', 'left'),
    ('03-ink-to-colour', ('trailer', 51.6), 0.5, 'WRITE THE WORLD\nBACK IN', 'left'),
    ('04-drawn-in-ink', ('intro', 7.5), 0.5, 'A WORLD DRAWN IN INK', 'bottom'),
    ('05-demon-lion', ('intro', 26.0), 0.68, 'A DEMON LION\nAT YOUR SIDE', 'left'),
    ('06-four-heroes', ('intro', 20.6), 0.45, 'ALONE,\nOR TOGETHER', 'right'),
    ('07-yakshas-have-come', ('intro', 12.5), 0.5, 'THE YAKSHAS\nHAVE COME', 'left'),
    ('08-sigiriya', ('intro', 2.5), 0.5, 'FROM SIGIRIYA\nTO THE NILE', 'bottom'),
    ('09-ink-powers', ('frame', 'vortex/00053.jpg'), 0.5, 'INK IS\nA WEAPON', 'left'),
    ('10-tame-train-ride', ('frame', 'ride/00045.jpg'), 0.5, 'TAME. TRAIN.\nRIDE.', 'left'),
]


def grab(src):
    if src[0] == 'frame':
        return Image.open(f'{FR}/{src[1]}').convert('RGB')
    tmp = f'{OUT}/.grab.png'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(src[1]), '-i', VID % src[0], '-frames:v', '1', tmp], check=True)
    return Image.open(tmp).convert('RGB')


def unbar(im):
    """Trim letterbox bars, then crop to 16:9 around the focus and scale back to 1920x1080."""
    a = np.asarray(im).astype(np.float32).mean(axis=(1, 2))
    rows = np.where(a > 10)[0]
    top, bot = (rows[0], rows[-1] + 1) if len(rows) else (0, im.height)
    return im.crop((0, top, im.width, bot))


def fit(im, fx):
    h = im.height
    w = min(im.width, round(h * 16 / 9))
    x = int(max(0, min(im.width - w, fx * im.width - w / 2)))
    im = im.crop((x, 0, x + w, h))
    return im.resize((W, H), Image.LANCZOS)


def grade(im):
    im = ImageEnhance.Contrast(im).enhance(1.08)
    im = ImageEnhance.Color(im).enhance(1.12)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
    # Vignette.
    y, x = np.mgrid[0:H, 0:W]
    d = np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2)
    v = np.clip(1 - 0.32 * np.clip(d - 0.55, 0, 1) ** 1.4, 0, 1)
    a = np.asarray(im).astype(np.float32) * v[..., None]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def shade(im, layout):
    """A soft dark gradient under the text so it reads at gallery size."""
    g = np.zeros((H, W), np.float32)
    y, x = np.mgrid[0:H, 0:W]
    if layout == 'left':
        g = np.clip(1 - x / (W * 0.62), 0, 1) ** 1.6 * 0.62
    elif layout == 'right':
        g = np.clip((x - W * 0.38) / (W * 0.62), 0, 1) ** 1.6 * 0.62
    else:
        g = np.clip((y - H * 0.45) / (H * 0.55), 0, 1) ** 1.5 * 0.7
    g = np.maximum(g, np.clip(1 - y / (H * 0.32), 0, 1) ** 2 * 0.45)  # the logo's corner
    a = np.asarray(im).astype(np.float32) * (1 - g[..., None])
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def logo(im, layout):
    lg = Image.open(f'{REPO}/desktop/steam/store/library_logo.png').convert('RGBA').crop((320, 188, 1070, 381))
    lw = 640
    lg = lg.resize((lw, round(lg.height * lw / lg.width)), Image.LANCZOS)
    x = W - lw - 70 if layout == 'right' else 70
    im.paste(lg, (x, 56), lg)


def line(im, text, layout):
    d = ImageDraw.Draw(im)
    lines = text.split('\n')
    size = 150 if max(len(s) for s in lines) <= 14 else 118
    f = ImageFont.truetype(f'{HERE}/fonts/bangers.ttf', size)
    lh = int(size * 1.0)
    total = lh * len(lines)
    if layout == 'bottom':
        y0 = H - total - 80
    else:
        y0 = H - total - 110
    for i, s in enumerate(lines):
        tw = d.textlength(s, font=f)
        x = (W - tw - 80) if layout == 'right' else 80 if layout == 'left' else 80
        y = y0 + i * lh
        sh = max(6, size // 18)
        d.text((x + sh, y + sh), s, font=f, fill=RED, stroke_width=size // 14, stroke_fill=RED)
        d.text((x, y), s, font=f, fill=CREAM, stroke_width=size // 14, stroke_fill=INK)


def main():
    os.makedirs(OUT, exist_ok=True)
    want = set(sys.argv[2:])
    for tid, src, fx, text, layout in THUMBS:
        if want and tid not in want and tid[:2] not in want:
            continue
        im = fit(unbar(grab(src)), fx)
        im = shade(grade(im), layout)
        logo(im, layout)
        line(im, text, layout)
        im.save(f'{OUT}/helarrow-thumb-{tid}.jpg', quality=93, subsampling=0)
        print('saved', tid)


main()
