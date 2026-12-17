"""HELARROW gallery key art: one composite still built only from real in-game renders.
Layers: Hạ Long Bay split into ink and colour (the same shot), the Warden in the ink, Rakta mauling a Yaksha,
Kumara drawing on the colour side with Elowen, Mei and Arun behind him, his arrow crossing into the ink."""
import random, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops, ImageEnhance

R = '/home/user/Helaarrow'
K = '/tmp/claude-0/s/101877525243/scratchpad/chroma/keyart'
FONTS = '/tmp/claude-0/s/101877525243/scratchpad/chroma/fonts'
W, H = 3840, 2160
CREAM, INK, RED = (244, 239, 227), (17, 17, 20), (224, 16, 47)
random.seed(7)
rng = np.random.default_rng(7)


def frame(t):
    p = f'{K}/bg-{t}.png'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', f'{R}/desktop/steam/trailer/helarrow-trailer-1080p.mp4', '-frames:v', '1', p], check=True)
    im = Image.open(p).convert('RGB').crop((170, 96, 170 + 1579, 96 + 888))
    return im.resize((W, H), Image.LANCZOS)


def cut(name, f, box=None, drop_blue=True):
    c = Image.open(f'{K}/frames/{name}/{f:05d}.jpg').convert('RGB')
    m = Image.open(f'{K}/frames/{name}/mask.png').convert('L')
    if drop_blue:  # stray UI discs (blue) never belong to a figure
        a = np.asarray(c).astype(int)
        blue = (a[..., 2] > a[..., 0] + 60) & (a[..., 2] > a[..., 1] + 30)
        mm = np.asarray(m).copy(); mm[blue] = 0; m = Image.fromarray(mm)
    m = m.point(lambda v: 0 if v < 90 else min(255, int((v - 90) * 255 / 120)))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    rgba = c.convert('RGBA'); rgba.putalpha(m)
    if box:
        rgba = rgba.crop(box)
    return rgba.crop(rgba.getbbox())


def place(canvas, layer, x, y, scale=1.0, flip=False, shadow=0.55):
    """Paste a cutout with its bottom-centre at (x, y), with a soft contact shadow and an ink edge."""
    if flip:
        layer = layer.transpose(Image.FLIP_LEFT_RIGHT)
    if scale != 1.0:
        layer = layer.resize((round(layer.width * scale), round(layer.height * scale)), Image.LANCZOS)
    # A transparent margin so the blurred shadow and the ink edge are never clipped into a box.
    M = 110
    padded = Image.new('RGBA', (layer.width + 2 * M, layer.height + 2 * M), (0, 0, 0, 0))
    padded.paste(layer, (M, M))
    layer = padded
    px, py = int(x - layer.width / 2), int(y - layer.height + M)
    a = layer.getchannel('A')
    if shadow:
        sh = Image.new('RGBA', layer.size, (8, 8, 12, 0)); sh.putalpha(a.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * shadow)))
        canvas.alpha_composite(sh, (px + 18, py + 22))
    edge = Image.new('RGBA', layer.size, INK + (0,)); edge.putalpha(a.filter(ImageFilter.MaxFilter(5)).point(lambda v: int(v * 0.85)))
    canvas.alpha_composite(edge, (px, py))
    canvas.alpha_composite(layer, (px, py))
    return px, py, layer


def split_mask():
    """Colour on the right of a ragged brush line, with ink blots and drips along it."""
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    pts = []
    for y in range(-40, H + 80, 40):
        t = y / H
        x = 1660 + 520 * t + 70 * np.sin(y / 170) + rng.normal(0, 26)
        pts.append((x, y))
    d.polygon(pts + [(W + 10, H + 80), (W + 10, -40)], fill=255)
    for (x, y) in pts[::2]:
        for _ in range(3):
            r = abs(rng.normal(40, 22))
            ox = rng.normal(-30, 60)
            d.ellipse((x + ox - r, y - r, x + ox + r, y + r), fill=255 if ox > -20 else 0)
    return m.filter(ImageFilter.GaussianBlur(5))


def ink_tone(layer, k=0.6):
    """Pull a figure toward the ink world: desaturate, darken, paper-tint."""
    rgb = layer.convert('RGB')
    g = ImageEnhance.Color(rgb).enhance(0.25)
    g = ImageEnhance.Brightness(g).enhance(0.62)
    out = Image.blend(rgb, g, k).convert('RGBA'); out.putalpha(layer.getchannel('A'))
    return out


def glow_line(canvas, a, b, core=(255, 244, 214), outer=(255, 120, 40), width=16):
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for w, col, al in [(width * 7, outer, 50), (width * 4, outer, 90), (width * 2, (255, 190, 90), 150), (width, core, 255)]:
        d.line([a, b], fill=col + (al,), width=w)
    lay = lay.filter(ImageFilter.GaussianBlur(4))
    canvas.alpha_composite(lay)


def burst(canvas, cx, cy, n=150):
    """The colour bursting out of a hit, the game's own paper-square burst."""
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cols = [(230, 30, 50), (250, 205, 20), (35, 70, 230), (240, 40, 170), (20, 20, 24), (255, 255, 255)]
    for _ in range(n):
        ang = rng.uniform(0, 2 * np.pi); r = abs(rng.normal(0, 210)) + 30
        x, y = cx + np.cos(ang) * r * 1.3, cy + np.sin(ang) * r
        s = rng.uniform(14, 46)
        rot = rng.uniform(0, 90)
        sq = Image.new('RGBA', (int(s * 1.6), int(s * 1.6)), (0, 0, 0, 0))
        ImageDraw.Draw(sq).rectangle((s * 0.3, s * 0.3, s * 1.3, s * 1.3), fill=random.choice(cols) + (255,))
        sq = sq.rotate(rot, expand=True)
        lay.alpha_composite(sq, (int(x - sq.width / 2), int(y - sq.height / 2)))
    # The black ink star behind it.
    star = []
    for i in range(28):
        ang = i / 28 * 2 * np.pi; r = 260 if i % 2 == 0 else 90
        star.append((cx + np.cos(ang) * r * rng.uniform(0.7, 1.2), cy + np.sin(ang) * r * rng.uniform(0.7, 1.2)))
    st = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(st).polygon(star, fill=(14, 14, 18, 235))
    canvas.alpha_composite(st)
    canvas.alpha_composite(lay)


def splatter(canvas, cx, cy, n=60, spread=380, col=(14, 14, 18), big=1.0):
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for _ in range(n):
        r = abs(rng.normal(0, spread)); ang = rng.uniform(0, 2 * np.pi)
        x, y = cx + np.cos(ang) * r, cy + np.sin(ang) * r * 0.7
        s = max(2, rng.gamma(1.2, 7) * big * (1.2 - r / (spread * 3)))
        d.ellipse((x - s, y - s, x + s, y + s), fill=col + (int(rng.uniform(180, 255)),))
    canvas.alpha_composite(lay)


def text(canvas, s, x, y, size, anchor='la', fill=CREAM):
    d = ImageDraw.Draw(canvas)
    f = ImageFont.truetype(f'{FONTS}/bangers.ttf', size)
    sw = max(6, size // 13)
    d.text((x + sw * 1.1, y + sw * 1.1), s, font=f, fill=RED, stroke_width=sw, stroke_fill=RED, anchor=anchor)
    d.text((x, y), s, font=f, fill=fill, stroke_width=sw, stroke_fill=INK, anchor=anchor)


def main():
    ink = frame(50.6).filter(ImageFilter.GaussianBlur(2.2))
    col = frame(52.9).filter(ImageFilter.GaussianBlur(2.2))
    col = ImageEnhance.Color(col).enhance(1.25)
    col = ImageEnhance.Contrast(col).enhance(1.08)
    # A warm dawn glow on the colour side.
    y, x = np.mgrid[0:H, 0:W]
    glow = np.exp(-(((x - 3300) / 1400) ** 2 + ((y - 500) / 900) ** 2))[..., None]
    c = np.asarray(col).astype(np.float32)
    c = c + glow * np.array([70, 38, 6], np.float32)
    col = Image.fromarray(c.clip(0, 255).astype(np.uint8))
    mask = split_mask()
    bg = Image.composite(col, ink, mask).convert('RGBA')

    # The Warden in the ink, looming (ink-toned, big, cut by the frame's bottom).
    warden = ink_tone(cut('k-warden', 40), 0.55)
    place(bg, warden, 700, H + 520, scale=1.3, shadow=0)
    # Kumara's arrow, crossing from the colour into the ink to the Warden's chest, and the colour bursting there.
    kum = cut('k-kumara', 60)
    ks = 0.96
    kx, ky = 2560, H - 30
    tip = (kx - kum.width * ks / 2 + 8, ky - kum.height * ks + 671 * ks)
    hit = (640, 1290)
    glow_line(bg, (tip[0] - 20, tip[1] + 6), hit)
    burst(bg, hit[0], hit[1])
    splatter(bg, hit[0] + 120, hit[1] + 100, n=55, spread=260, big=0.6)
    # Rakta mauling a Yaksha, on the ink side by the brush line; another Yaksha charging in.
    lion = cut('k-lion', 75, box=(2200, 700, 3400, 1650))
    place(bg, lion, 1420, H - 40, scale=1.02)
    gob = cut('k-lion', 75, box=(200, 700, 760, 1650))
    place(bg, ink_tone(gob, 0.3), 300, H - 120, scale=0.95)
    # Elowen, Mei and Arun behind Kumara on the colour side, turned to loose with him into the ink.
    trio = cut('k-heroes', 110, box=(1650, 150, 3840, 2160))
    place(bg, trio, 3440, H - 380, scale=0.5, flip=True, shadow=0.4)
    # Kumara, front and centre of the colour.
    place(bg, kum, kx, ky, scale=ks, shadow=0.6)
    splatter(bg, 2020, 1450, n=45, spread=260, big=0.45)
    splatter(bg, 1880, 600, n=30, spread=220, big=0.45)

    # Title: the logo across the ink sky, the line under it.
    logo = Image.open(f'{R}/desktop/steam/store/library_logo.png').convert('RGBA').crop((320, 188, 1070, 381))
    lw = 1650
    logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    sh = Image.new('RGBA', logo.size, (0, 0, 0, 0)); sh.putalpha(logo.getchannel('A').filter(ImageFilter.GaussianBlur(22)).point(lambda v: int(v * 0.55)))
    bg.alpha_composite(sh, (130 + 16, 90 + 22))
    bg.alpha_composite(logo, (130, 90))
    text(bg, 'DRAW THE LINE. LOOSE THE ARROW.', 180, 90 + logo.height + 24, 104)

    mark = Image.open(f'{R}/public/brand/helao2-light.png').convert('RGBA')
    mark = mark.resize((440, round(mark.height * 440 / mark.width)), Image.LANCZOS)
    bg.alpha_composite(mark, (W - 440 - 110, H - mark.height - 100))
    # Finish: contrast, a vignette, a breath of paper grain.
    out = bg.convert('RGB')
    a = np.asarray(out).astype(np.float32)
    v = 1 - 0.38 * np.clip(np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2) - 0.55, 0, 1) ** 1.3
    a = a * v[..., None] + rng.normal(0, 3.2, a.shape[:2])[..., None]
    out = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    out = ImageEnhance.Contrast(out).enhance(1.05)
    out = out.filter(ImageFilter.UnsharpMask(radius=2, percent=50, threshold=2))
    out.save(f'{K}/helarrow-keyart-4k.jpg', quality=94, subsampling=0)
    out.resize((1920, 1080), Image.LANCZOS).save(f'{K}/helarrow-keyart-1080p.jpg', quality=94, subsampling=0)
    out.resize((1280, 720), Image.LANCZOS).save(f'{K}/preview.jpg', quality=88)
    print('ok')


main()
