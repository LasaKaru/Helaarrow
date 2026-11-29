"""Composite a cut described by scripts/trailer/cuts/<cut>.json (CUT=<cut>): the second trailer, the in-game
intro and the gameplay video. Run from video.py, which has loaded the fonts, art and helpers (`ns`).

A segment is {name, frames, kind, ...}:
  kind 'shot' (default)  footage: shot (default name), from (first frame), speed, ink (ink grade), ui (the page
                         with its HUD: no letterbox, a lighter grade), in: cut | fade | wipe | blot | flash, inLen,
                         out: paper (fade to paper over outLen)
  kind 'studio'          the HelaO2 mark bleeding in on paper, "presents"; out: next (dissolves into the next shot)
  kind 'card'            a word card on dark paper with a red brush band (text)
  kind 'wash'            ink to colour, brushed left to right (ink, color: the two takes of a shot)
  kind 'title'           the logo slamming onto paper (back: a shot to show faintly behind, tagline, end: black)
  kind 'endcard'         key art, logo, a red button (button), lines below (sub, small)
Over the picture: overlay [text, seg, from, to (a frame, [seg, frame] or null), size], captions [text, seg], shakes [seg, frame, px, s],
flashes [seg, frame, strength].
"""
import math
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def run(ns):
    g = ns
    EDL, FPS, W, H, BAR = g['EDL'], g['FPS'], g['W'], g['H'], g['BAR']
    segs = EDL['segments']
    START, LEN = {}, {}
    t = 0
    for s in segs:
        START[s['name']], LEN[s['name']] = t, s['frames']
        t += s['frames']
    TOTAL = t
    BY = {s['name']: s for s in segs}
    IDX = {s['name']: k for k, s in enumerate(segs)}
    grade, shot_frame, letterbox, shake, put = g['grade'], g['shot_frame'], g['letterbox'], g['shake'], g['put']
    big, caption, envelope, ease_out, text_layer = g['big'], g['caption'], g['envelope'], g['ease_out'], g['text_layer']
    PAPER, DARK, WIPE, BLOT = g['PAPER'], g['DARK'], g['WIPE'], g['BLOT']
    INK, RED, CREAM = g['INK'], g['RED'], g['CREAM']

    def sec(name, frame=0):
        return (START[name] + frame) / FPS

    def at(ref):
        """[seg, frame] or seconds → seconds."""
        return sec(ref[0], ref[1] if len(ref) > 1 else 0) if isinstance(ref, list) else float(ref)

    def until(x):
        e = x[3]
        if e is None:
            return sec(x[1]) + LEN[x[1]] / FPS - 0.05
        return sec(e[0], e[1]) if isinstance(e, list) else sec(x[1], e)

    LINES = [(x[0], sec(x[1], x[2]), until(x), x[4] if len(x) > 4 else 92) for x in EDL.get('overlay', [])]
    CAPS = [(x[0], x[1]) for x in EDL.get('captions', [])]
    SHAKES = [(sec(x[0], x[1]), x[2], x[3]) for x in EDL.get('shakes', [])]
    FLASH = [(sec(x[0], x[1]), x[2]) for x in EDL.get('flashes', [])]

    def shake_at(tt):
        m = 0.0
        for t0, s, d in SHAKES:
            if t0 <= tt < t0 + d:
                m = max(m, s * (1 - (tt - t0) / d) ** 2)
        return m

    def flash_at(tt):
        v = 0.0
        for t0, s in FLASH:
            if t0 <= tt < t0 + 0.35:
                v = max(v, s * (1 - (tt - t0) / 0.35) ** 2)
        return v

    def footage(s, i):
        k = int(round(s.get('from', 0) + i * s.get('speed', 1)))
        a = shot_frame(s.get('shot', s['name']), k)
        if s.get('ui'):
            # The page as played: only a touch of the grade, so the HUD's colours stay true.
            return np.clip(a * 0.96 + 0.02, 0, 1)
        return grade(a, s.get('ink', False))

    def endcard(i, s):
        n = s['frames']
        HERO, LOGO, STUDIO_LIGHT, XN = g['HERO'], g['LOGO'], g['STUDIO_LIGHT'], g['XN']
        z = 1.0 + 0.04 * i / n
        hw, hh = int(1920 / z), int(1080 / z)
        x0 = (HERO.width - hw) // 2 + 90
        y0 = (HERO.height - hh) // 2
        back = HERO.crop((x0, y0, x0 + hw, y0 + hh)).resize((W, H), Image.BICUBIC)
        a = np.asarray(back, np.float32) / 255
        shade = np.clip(1 - XN * 1.5, 0, 1)[..., None] * 0.72 + 0.18
        a = grade(a * (1 - shade), ink=True)
        cx = 620
        put(a, LOGO, cx, 250, scale=0.86 * (1 + 0.02 * (1 - ease_out(i / 20))), alpha=min(1, i / 8))
        btn_t = text_layer(s.get('button', 'WISHLIST NOW ON STEAM'), 'bangers', 86, fill=CREAM, shadow=None, track=4)
        bw, bh = btn_t.width + 90, btn_t.height + 50
        btn = Image.new('RGBA', (bw + 16, bh + 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(btn)
        d.rounded_rectangle([8, 8, bw + 8, bh + 8], radius=18, fill=INK + (255,))
        d.rounded_rectangle([0, 0, bw, bh], radius=18, fill=RED + (255,), outline=INK + (255,), width=6)
        btn.alpha_composite(btn_t, ((bw - btn_t.width) // 2, (bh - btn_t.height) // 2))
        pulse = 1 + 0.025 * math.sin(i / FPS * 2 * math.pi * 0.9) * min(1, i / 30)
        k = ease_out((i - 10) / 12)
        put(a, btn, cx, 560, scale=pulse * (0.8 + 0.2 * k), alpha=k)
        put(a, text_layer(s.get('sub', 'Coming soon to PC'), 'marker', 50, fill=CREAM, shadow=None, stroke_w=3), cx, 700, alpha=envelope(i, 24, n + 99, 12, 1))
        put(a, text_layer(s.get('small', 'Solo  ·  Online co-op for up to four  ·  Couch co-op'), 'notob', 30, fill=CREAM, shadow=None, stroke_w=2, track=2), cx, 775, alpha=envelope(i, 34, n + 99, 12, 1))
        put(a, STUDIO_LIGHT, W - 250, H - 110, scale=300 / STUDIO_LIGHT.width, alpha=envelope(i, 30, n + 99, 15, 1))
        put(a, text_layer('© 2026 HelaO2. All rights reserved. Footage captured in game; work in progress.', 'noto', 20, fill=(200, 196, 186), shadow=None, stroke_w=0, track=1), 560, H - 46, alpha=envelope(i, 40, n + 99, 15, 1))
        if i >= n - 24:
            a = a * (1 - (i - (n - 24)) / 24)
        return np.clip(a, 0, 1)

    last_cache = {}

    def last_of(k):
        """The final composed frame of segment k (a transition's 'from')."""
        if k not in last_cache:
            last_cache[k] = raw(segs[k], segs[k]['frames'] - 1)
        return last_cache[k]

    def first_of(k):
        return raw(segs[k], 0) if k < len(segs) else np.zeros((H, W, 3), np.float32)

    def raw(s, i):
        """A segment's own picture at local frame i, before overlays and transitions in."""
        kind = s.get('kind', 'shot')
        n = s['frames']
        if kind == 'studio':
            STUDIO, PRESENTS = g['STUDIO'], g['PRESENTS']
            a = PAPER.copy()
            k = ease_out((i - 2) / 18)
            if k > 0:
                logo = STUDIO.resize((860, int(STUDIO.height * 860 / STUDIO.width)), Image.LANCZOS)
                m = np.asarray(logo, np.float32) / 255
                hh, ww = m.shape[:2]
                y0, x0 = H // 2 - hh // 2 - 40, W // 2 - ww // 2
                local = BLOT[y0:y0 + hh, x0:x0 + ww]
                reveal = np.clip((k * 1.05 - local) / 0.08, 0, 1)[..., None]
                al = m[..., 3:4] * reveal
                a[y0:y0 + hh, x0:x0 + ww] = a[y0:y0 + hh, x0:x0 + ww] * (1 - al) + m[..., :3] * al
            put(a, PRESENTS, W / 2, H / 2 + 130, alpha=envelope(i, 14, n, 8, 1))
            return a
        if kind == 'card':
            a = DARK.copy()
            RED_BAND = g['RED_BAND']
            grow = ease_out(i / 5)
            band = RED_BAND.crop((0, 0, max(1, int(RED_BAND.width * grow)), RED_BAND.height))
            put(a, band, W / 2 - (RED_BAND.width - band.width) / 2, H / 2 + 6, rot=-2.5)
            sc = 1.0 + 0.6 * (1 - ease_out(i / 4))
            put(a, big(s['text'], 170), W / 2, H / 2, scale=sc, alpha=min(1, i / 2 + 0.3))
            return a
        if kind == 'wash':
            ink = grade(shot_frame(s['ink'], i), True)
            col = grade(shot_frame(s['color'], i))
            k = np.clip((i - 18) / 46, 0, 1)
            k = k * k * (3 - 2 * k)
            edge = WIPE - (k * 1.25 - 0.12)
            m = np.clip(-edge / 0.05, 0, 1)[..., None]
            band = np.exp(-(edge / 0.018) ** 2)[..., None] * (0 < k < 1)
            return (ink * (1 - m) + col * m) * (1 - band * 0.85)
        if kind == 'title':
            LOGO, SPLAT = g['LOGO'], g['SPLAT']
            backname = s.get('back')
            if backname:
                b = Image.fromarray((grade(shot_frame(backname, s.get('backFrame', 104))) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))
                a = PAPER * 0.78 + np.asarray(b, np.float32) / 255 * 0.22
            else:
                a = PAPER.copy()
            sp = ease_out(i / 7)
            put(a, SPLAT, W / 2, H / 2 - 30, scale=0.35 + 0.75 * sp, alpha=0.92)
            sc = 1.0 + 0.35 * (1 - ease_out(i / 6))
            put(a, LOGO, W / 2, H / 2 - 50, scale=1.12 * sc, alpha=min(1, i / 3 + 0.2))
            if s.get('tagline'):
                put(a, text_layer(s['tagline'], 'marker', 58, fill=CREAM, shadow=None, stroke_w=4), W / 2, H / 2 + 165, alpha=envelope(i, 22, n + 30, 12, 1))
            return a
        if kind == 'endcard':
            return endcard(i, s)
        if kind == 'black':
            return np.zeros((H, W, 3), np.float32)
        return footage(s, i)

    def compose(f):
        tt = f / FPS
        k = next(j for j in range(len(segs) - 1, -1, -1) if START[segs[j]['name']] <= f)
        s = segs[k]
        i = f - START[s['name']]
        n = s['frames']
        kind = s.get('kind', 'shot')
        a = raw(s, i)
        # In.
        tin, L = s.get('in', 'cut'), s.get('inLen', 10)
        if k > 0 and i < L and tin != 'cut':
            prev = last_of(k - 1)
            q = i / L
            if tin == 'fade':
                a = prev * (1 - q) + a * q
            elif tin == 'wipe':
                edge = WIPE - (q * 1.25 - 0.12)
                m = np.clip(-edge / 0.05, 0, 1)[..., None]
                band = np.exp(-(edge / 0.02) ** 2)[..., None]
                a = (prev * (1 - m) + a * m) * (1 - band * 0.9)
            elif tin == 'blot':
                cover = np.clip((BLOT - (1 - abs(1 - 2 * q)) * 1.1) / -0.04, 0, 1)[..., None]
                base = prev if q < 0.5 else a
                a = base * (1 - cover) + np.array(INK, np.float32) / 255 * cover
            elif tin == 'flash':
                a = a + (1 - q) ** 2 * 0.6
        # Out.
        out, OL = s.get('out'), s.get('outLen', 12)
        if out and i >= n - OL:
            q = (i - (n - OL)) / OL
            if out == 'paper':
                a = a * (1 - q) + PAPER * q
            elif out == 'next':
                a = a * (1 - q) + first_of(k + 1) * q
            elif out == 'black':
                a = a * (1 - q)
        a = shake(a, shake_at(tt), f)
        a = a + flash_at(tt)
        if kind == 'shot':
            for text, t0, t1, size in LINES:
                e = envelope(tt, t0, t1, 0.18, 0.15)
                if e > 0:
                    sc = 1.0 + 0.12 * (1 - ease_out((tt - t0) / 0.3))
                    put(a, big(text, size), W / 2, H - (BAR if not s.get('ui') else 40) - 140, scale=sc, alpha=e)
            for text, sn in CAPS:
                t0, t1 = sec(sn, 3), sec(sn) + LEN[sn] / FPS - 0.08
                e = envelope(tt, t0, t1, 0.15, 0.1)
                if e > 0:
                    C = caption(text)
                    put(a, C, 120 + C.width / 2 - 40 * (1 - ease_out((tt - t0) / 0.3)), H - BAR - 70, alpha=e)
        a = np.clip(a, 0, 1)
        lb = s.get('lb', kind in ('shot', 'wash') and not s.get('ui'))
        if kind == 'studio' and out == 'next' and i >= n - OL:
            return letterbox(a, ease_out((i - (n - OL)) / OL))
        return letterbox(a) if lb else a

    S, OUT, DRAFT, GRAIN = g['S'], g['OUT'], g['DRAFT'], g['GRAIN']
    frames = range(0, TOTAL, 6 if DRAFT else 1)
    fps_out = FPS / 6 if DRAFT else FPS
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps_out), '-i', '-',
           '-i', f'{S}/mix-{g["CUT"]}.wav', '-map', '0:v', '-map', '1:a',
           '-c:v', 'libx264', '-preset', 'ultrafast' if DRAFT else 'slow', '-crf', '28' if DRAFT else '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
           '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', OUT]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    stills = {int(x) for x in g['os'].environ.get('STILLS', '').split(',') if x}
    for f in frames:
        a = compose(f) + GRAIN[f % len(GRAIN)] * 0.008
        img = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
        proc.stdin.write(img.tobytes())
        if f % 150 == 0:
            print('frame', f, '/', TOTAL, flush=True)
        if f in stills:
            Image.fromarray(img).save(f'{S}/still-{g["CUT"]}-{f:04d}.jpg', quality=90)
    proc.stdin.close()
    proc.wait()
    print('done', OUT, TOTAL, 'frames')
