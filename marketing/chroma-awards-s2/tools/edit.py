"""HELARROW · Chroma Awards S2 · 30 s gameplay trailer.

Picture: real gameplay only (the game's own trailer/intro renders and fresh clean in-game captures).
Sound: ElevenLabs music (eleven_music_v2_5), narration (eleven_v4, voice "Huw") and sound effects
(eleven_text_to_sound_v3), mixed here.

  python3 edit.py main    letterboxed 2.16:1, narration, captions, title card
  python3 edit.py clean   full-frame 16:9, music + effects only, no captions (for montages), title card
"""
import os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

MODE = sys.argv[1]
REPO = '/home/user/Helaarrow'
HERE = os.path.dirname(os.path.abspath(__file__))
EL = f'{HERE}/el'
WORK = f'{HERE}/work-{MODE}'
os.makedirs(WORK, exist_ok=True)
VID = f'{REPO}/desktop/steam/trailer/helarrow-%s-1080p.mp4'
FR = f'{REPO}/build/trailer/frames'
FPS = 30
W, H, BAR = 1920, 1080, 96
CREAM, INK, RED = (244, 239, 227), (17, 17, 20), (224, 16, 47)

# (start s, source, in, length s, caption). Beat grid: 120 bpm, the drop at 8.0 s.
CUTS = [
    (0.0, ('intro', 2.0), 3.5, None),          # Sigiriya in ink
    (3.5, ('intro', 7.0), 2.0, None),          # Kyōhana from the air, in ink
    (5.5, ('intro', 10.5), 2.5, None),         # the horde over the hero's shoulder
    (8.0, ('intro', 17.4), 2.0, None),         # Kumara draws his grandfather's bow (the drop)
    (10.0, ('trailer', 19.0), 2.5, None),      # the slow arrow, the hit, the colour bursting out
    (12.5, ('step', 20), 1.0, 'INK STEP'),
    (13.5, ('frost', 18), 1.0, 'WINTER BRUSH'),
    (14.5, ('vortex', 14), 1.5, 'INK VORTEX'),
    (16.0, ('intro', 20.0), 1.5, 'FOUR HEROES'),
    (17.5, ('intro', 24.5), 1.5, 'A DEMON LION AT YOUR SIDE'),
    (19.0, ('ride', 20), 1.5, 'TAME. TRAIN. RIDE.'),
    (20.5, ('coop', 30), 1.5, 'CO-OP FOR UP TO FOUR'),
    (22.0, ('intro', 13.6), 1.0, None),        # samurai warband
    (23.0, ('trailer', 48.4), 1.33, 'BREAK THE WARDENS'),
    (24.33, ('trailer', 50.4), 2.67, None),    # dawn at Hạ Long: the ink brushed away, colour returns
]
TITLE_AT, END = 27.0, 30.0


def run(cmd):
    subprocess.run(cmd, check=True)


def vf_for(src_is_video):
    # Every finished-video clip is treated as its 1920x888 picture band (some carry letterbox bars).
    if MODE == 'main':
        if src_is_video:
            return f'crop=1920:888:0:{BAR},pad={W}:{H}:0:{BAR}:black'
        return f'crop=1920:888:0:{BAR},pad={W}:{H}:0:{BAR}:black'
    if src_is_video:
        return f'crop=1579:888:170:{BAR},scale={W}:{H}:flags=lanczos,unsharp=5:5:0.45'
    return 'null'


def segment(i, cut):
    t0, src, start, dur, _ = cut[0], cut[1], cut[1][1], cut[2], cut[3]
    out = f'{WORK}/seg{i:02d}.mp4'
    n = round(dur * FPS)
    if src[0] in ('intro', 'trailer'):
        inp = ['-ss', f'{start:.3f}', '-i', VID % src[0]]
        vf = vf_for(True)
    else:
        inp = ['-framerate', str(FPS), '-start_number', str(start), '-i', f'{FR}/{src[0]}/%05d.jpg']
        vf = vf_for(False)
    run(['ffmpeg', '-v', 'error', '-y', *inp, '-frames:v', str(n), '-vf', f'{vf},fps={FPS},format=yuv420p',
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-an', out])
    got = int(subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries',
                              'stream=nb_read_frames', '-of', 'csv=p=0', out], capture_output=True, text=True).stdout.strip())
    if got != n:
        raise SystemExit(f'segment {i} ({src}) has {got} frames, wants {n}: the source is too short')
    return out


def font(name, size):
    return ImageFont.truetype(f'{HERE}/fonts/{name}.ttf', size)


def text_png(path, text, size, y_frac=0.78, align='left'):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    f = font('bangers', size)
    tw = d.textlength(text, font=f)
    x = 110 if align == 'left' else (W - tw) / 2
    y = int(H * y_frac)
    sw = max(4, size // 14)
    d.text((x + sw, y + sw), text, font=f, fill=RED, stroke_width=sw, stroke_fill=RED)
    d.text((x, y), text, font=f, fill=CREAM, stroke_width=sw, stroke_fill=INK)
    im.save(path)


def title_frames():
    """3 s end card: the coloured bay, blurred and darkened, the logo landing, the line, the store."""
    bgp = f'{WORK}/title-bg.png'
    run(['ffmpeg', '-v', 'error', '-y', '-ss', '53.0', '-i', VID % 'trailer', '-frames:v', '1', bgp])
    bg = Image.open(bgp).convert('RGB').crop((0, BAR, 1920, BAR + 888))
    if MODE == 'clean':
        bg = bg.crop((170, 0, 170 + 1579, 888))
    bg = bg.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(14))
    a = np.asarray(bg).astype(np.float32) * 0.42
    y, x = np.mgrid[0:H, 0:W]
    v = 1 - 0.45 * np.clip(np.sqrt(((x - W / 2) / (W / 2)) ** 2 + ((y - H / 2) / (H / 2)) ** 2) - 0.4, 0, 1)
    bg = Image.fromarray((a * v[..., None]).clip(0, 255).astype(np.uint8))
    logo = Image.open(f'{REPO}/desktop/steam/store/library_logo.png').convert('RGBA').crop((320, 188, 1070, 381))
    mark = Image.open(f'{REPO}/public/brand/helao2-light.png').convert('RGBA')
    mark = mark.resize((220, round(mark.height * 220 / mark.width)), Image.LANCZOS)
    n = round((END - TITLE_AT) * FPS)
    os.makedirs(f'{WORK}/title', exist_ok=True)
    tag_f, sub_f, tiny_f = font('bangers', 64), font('notob', 30), font('notob', 20)
    for k in range(n):
        t = k / FPS
        im = bg.copy()
        d = ImageDraw.Draw(im)
        # The logo lands: from 118% to 100% over 0.35 s.
        e = min(1, t / 0.35)
        s = 1.18 - 0.18 * (1 - (1 - e) ** 3)
        lw = round(1100 * s)
        lg = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
        if e < 1:
            al = lg.getchannel('A').point(lambda p: int(p * e))
            lg.putalpha(al)
        im.paste(lg, ((W - lw) // 2, int(H * 0.40) - lg.height // 2), lg)
        if t > 0.45:
            al = min(1, (t - 0.45) / 0.3)
            line = 'DRAW THE LINE. LOOSE THE ARROW.'
            tw = d.textlength(line, font=tag_f)
            c = tuple(int(v * al) for v in CREAM)
            d.text(((W - tw) / 2, int(H * 0.58)), line, font=tag_f, fill=c, stroke_width=3, stroke_fill=INK)
        if t > 0.9:
            al = min(1, (t - 0.9) / 0.3)
            sub = 'COMING SOON ON STEAM  ·  SOLO OR CO-OP FOR 4'
            tw = d.textlength(sub, font=sub_f)
            d.text(((W - tw) / 2, int(H * 0.69)), sub, font=sub_f, fill=tuple(int(v * al) for v in (232, 226, 210)))
        if t > 0.9:
            mk = mark.copy()
            mk.putalpha(mk.getchannel('A').point(lambda p: int(p * min(1, (t - 0.9) / 0.3))))
            im.paste(mk, (W - 220 - 70, H - mk.height - 60), mk)
            d.text((70, H - 60 - 22), 'All footage captured in-game.  Music, voice and sound: ElevenLabs.', font=tiny_f, fill=(170, 165, 150))
        # Fade to black over the last 0.5 s.
        if t > END - TITLE_AT - 0.5:
            f = (END - TITLE_AT - t) / 0.5
            im = Image.fromarray((np.asarray(im).astype(np.float32) * f).astype(np.uint8))
        im.save(f'{WORK}/title/{k:05d}.png')
    out = f'{WORK}/seg99.mp4'
    run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{WORK}/title/%05d.png', '-vf', 'format=yuv420p',
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', out])
    return out


def picture():
    segs = [segment(i, c) for i, c in enumerate(CUTS)]
    segs.append(title_frames())
    with open(f'{WORK}/list.txt', 'w') as f:
        for s in segs:
            f.write(f"file '{s}'\n")
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{WORK}/list.txt', '-c', 'copy', f'{WORK}/cut.mp4'])
    if MODE != 'main':
        return f'{WORK}/cut.mp4'
    # Captions (game-style labels) on the gameplay shots, each in and out with a short fade.
    inputs, chains, last = ['-i', f'{WORK}/cut.mp4'], [], '0:v'
    k = 1
    for t0, _, dur, cap in [(c[0], c[1], c[2], c[3]) for c in CUTS]:
        if not cap:
            continue
        p = f'{WORK}/cap{k:02d}.png'
        text_png(p, cap, 78, y_frac=0.74)
        inputs += ['-loop', '1', '-t', f'{END:.2f}', '-i', p]
        a, b = t0 + 0.08, t0 + dur - 0.06
        chains.append(f'[{k}:v]format=rgba,fade=t=in:st={a:.2f}:d=0.12:alpha=1,fade=t=out:st={b - 0.12:.2f}:d=0.12:alpha=1[c{k}]')
        chains.append(f'[{last}][c{k}]overlay=0:0:enable=\'between(t,{a:.2f},{b:.2f})\'[v{k}]')
        last = f'v{k}'
        k += 1
    run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(chains), '-map', f'[{last}]', '-t', f'{END:.2f}',
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', f'{WORK}/captioned.mp4'])
    return f'{WORK}/captioned.mp4'


# Narration: take A of the ElevenLabs read, cut by its word timings (start, end in the take; where it goes).
VO = [(0.06, 4.25, 0.45), (4.46, 7.30, 4.75), (7.42, 9.50, 8.15), (9.58, 11.02, 10.10), (11.03, 12.45, 11.55),
      (12.62, 14.80, 24.90), (14.94, 15.88, 27.85)]
# Sound effects (file, where it starts, gain dB).
SFX = [('whoosh-1', 3.20, -8), ('whoosh-2', 5.30, -10), ('boom-1', 7.98, -13), ('whoosh-1', 7.70, -6),
       ('bow-4', 9.43, -6), ('whoosh-3', 12.35, -10), ('whoosh-2', 13.35, -10), ('whoosh-4', 14.40, -10),
       ('whoosh-1', 15.70, -8), ('whoosh-3', 18.85, -12), ('whoosh-2', 20.35, -12), ('boom-2', 24.20, -15),
       ('swell-3', 25.00, -10), ('boom-3', 26.85, -11)]


def sound(video):
    inputs = ['-i', f'{EL}/music-4.mp3']
    chains = [f'[0:a]atrim=0:{END},asetpts=PTS-STARTPTS,afade=t=out:st={END - 1.2}:d=1.2,volume=-6dB[mus]']
    k = 1
    vo_labels = []
    if MODE == 'main':
        for a, b, at in VO:
            inputs += ['-i', f'{EL}/vo-a.mp3']
            chains.append(f'[{k}:a]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={b - a - 0.08:.2f}:d=0.08,'
                          f'adelay={int(at * 1000)}|{int(at * 1000)},apad=whole_dur={END}[vo{k}]')
            vo_labels.append(f'[vo{k}]')
            k += 1
    fx = []
    for name, at, g in SFX:
        inputs += ['-i', f'{EL}/{name}.mp3']
        chains.append(f'[{k}:a]volume={g}dB,adelay={int(at * 1000)}|{int(at * 1000)},apad=whole_dur={END}[fx{k}]')
        fx.append(f'[fx{k}]')
        k += 1
    chains.append(f'{"".join(fx)}amix=inputs={len(fx)}:normalize=0,volume=-3dB[sfx]')
    if vo_labels:
        chains.append(f'{"".join(vo_labels)}amix=inputs={len(vo_labels)}:normalize=0,volume=13dB,'
                      f'aecho=0.8:0.5:60:0.12,asplit=2[vo][key]')
        chains.append('[mus][key]sidechaincompress=threshold=0.015:ratio=8:attack=15:release=300[duck]')
        chains.append('[duck][sfx][vo]amix=inputs=3:normalize=0[mix]')
    else:
        chains.append('[mus][sfx]amix=inputs=2:normalize=0[mix]')
    chains.append(f'[mix]atrim=0:{END},alimiter=limit=0.89,loudnorm=I=-15.2:TP=-1.5:LRA=11[out]')
    wav = f'{WORK}/mix.wav'
    if os.environ.get('STEMS') and vo_labels:
        # Stems for editors (and to check the balance): the narration, the music as ducked, the effects.
        st = [c.replace('asplit=2[vo][key]', 'asplit=3[vo][key][vos]').replace('[duck][sfx][vo]amix', '[duck]asplit=2[duck1][duckS];[sfx]asplit=2[sfx1][sfxS];[duck1][sfx1][vo]amix') for c in chains]
        os.makedirs(f'{HERE}/out/stems', exist_ok=True)
        run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(st),
             '-map', '[out]', '-ar', '48000', '-ac', '2', wav,
             '-map', '[vos]', '-ar', '48000', '-ac', '2', f'{HERE}/out/stems/helarrow-chroma-s2-stem-voice.wav',
             '-map', '[duckS]', '-ar', '48000', '-ac', '2', f'{HERE}/out/stems/helarrow-chroma-s2-stem-music.wav',
             '-map', '[sfxS]', '-ar', '48000', '-ac', '2', f'{HERE}/out/stems/helarrow-chroma-s2-stem-sfx.wav'])
        return wav
    run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(chains), '-map', '[out]', '-ar', '48000', '-ac', '2', wav])
    return wav


def master(video, wav):
    name = 'helarrow-chroma-s2-trailer-30s-1080p.mp4' if MODE == 'main' else 'helarrow-chroma-s2-montage-clean-30s-1080p.mp4'
    out = f'{HERE}/out/{name}'
    os.makedirs(f'{HERE}/out', exist_ok=True)
    run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', '-t', f'{END:.2f}',
         '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', str(FPS),
         '-maxrate', '30M', '-bufsize', '40M', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', out])
    print(out)


if os.environ.get('SOUND_ONLY'):
    sound(None)
else:
    v = picture()
    a = sound(v)
    master(v, a)
