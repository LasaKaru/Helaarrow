"""Score and mix a cut from its cue list (scripts/trailer/cuts/<cut>.json, "score"), with the instruments and sound
effects audio.py defines (`ns`). Writes mix-<cut>.wav (48 kHz stereo, loudness from "lufs", default -14).

A cue is [kind, at, {params}]; `at` is [segment, frame] or seconds. Spans take "to". Kinds:
  music: pad (notes, dur), pads (chords [[notes, dur], ...]), drone (note, dur), heartbeat (to), groove (to),
         calm (to), flute (notes [[note, start, length], ...]), boom, braam, crash, taiko (big), shimmer (dur),
         choir (notes, dur), reverse (dur, ends at `at`), riser (dur, ends at `at`)
  sound: twang, whoosh (dur, f0, f1), creak, splat, ice, shatter, thunder, growl (dur, f), gallop (to), gunshot,
         clink (count), cluck (count), murmur (dur), wind (dur), birds (dur), impact, bells (count), roar
  voice: vo (key: a line from vo-<cut>/)
Every cue takes gain and pan. "drop": [segment, frame] breathes the music out just before it.
"""
import subprocess
import numpy as np
import soundfile as sf


def run(ns):
    g = ns
    EDL, SR, FPS, START, DUR, N, S, CUT, REPO = g['EDL'], g['SR'], g['FPS'], g['START'], g['DUR'], g['N'], g['S'], g['CUT'], g['REPO']
    place, rng = g['place'], g['rng']
    music = np.zeros((N, 2))
    sfx = np.zeros((N, 2))
    vo = np.zeros((N, 2))

    def at(ref):
        return START[ref[0]] + (ref[1] if len(ref) > 1 else 0) / FPS if isinstance(ref, list) else float(ref)

    birds = g['load'](f'{REPO}/public/sfx/birds.ogg')
    impact = g['load'](f'{REPO}/public/sfx/impact.ogg')
    hz, t_ = g['hz'], g['t_']

    def groove(t0, t1, gain):
        beat = 0.5
        for k, tt in enumerate(np.arange(t0, t1, beat)):
            bar = k % 8
            place(music, g['taiko'](bar in (0, 4)), tt, 0.85 * gain, pan=-0.1)
            if bar in (2, 6):
                place(music, g['taiko'](False), tt + 0.25, 0.55 * gain, pan=0.25)
            if bar == 7:
                place(music, g['taiko'](False), tt + 0.125, 0.45 * gain, pan=-0.3)
                place(music, g['taiko'](False), tt + 0.375, 0.5 * gain, pan=0.3)
        g['ostinato'](t0, t1, music, 0.14 * gain)
        chords = [['D2', 'A2', 'D3', 'F3'], ['Bb1', 'F2', 'Bb2', 'D3'], ['F2', 'C3', 'F3', 'A3'], ['C2', 'G2', 'C3', 'E3']]
        tt, ci = t0, 0
        while tt < t1 - 0.1:
            ln = min(4.0, t1 - tt)
            place(music, g['pad_chord'](chords[ci % 4], ln + 0.6, a=0.3, r=0.6, bright=2200), tt, 0.5 * gain)
            tt += 4.0
            ci += 1

    def calm(t0, t1, gain):
        """Slow chords and the flute's motif now and then: towns, villages, the seasons."""
        chords = [['D3', 'A3', 'F4'], ['Bb2', 'F3', 'D4'], ['F2', 'C4', 'A4'], ['C3', 'G3', 'E4']]
        tt, ci = t0, 0
        while tt < t1 - 0.1:
            ln = min(4.5, t1 - tt)
            place(music, g['pad_chord'](chords[ci % 4], ln + 1.0, a=0.9, r=1.2, bright=1500), tt, 0.6 * gain)
            if ci % 2 == 0 and ln > 3:
                g['flute']([('A4', 0.4, 0.6), ('C5', 1.0, 0.45), ('D5', 1.5, 1.2)], tt, music, 0.22 * gain)
            tt += 4.5
            ci += 1

    def gallop(t0, t1, gain):
        tt = t0
        while tt < t1:
            for off in (0.0, 0.09, 0.2):
                place(sfx, g['hoof'](), tt + off, 0.6 * gain, pan=0.2)
            tt += 0.42

    def bells(count):
        return sum(np.sin(2 * np.pi * f * t_(2.0)) for f in (523, 1046, 1310)) * np.exp(-t_(2.0) * 2) * 0.05

    for cue in EDL.get('score', []):
        kind, ref = cue[0], cue[1]
        p = cue[2] if len(cue) > 2 else {}
        t0 = at(ref)
        gain, pan = p.get('gain', 1.0), p.get('pan', 0.0)
        to = at(p['to']) if 'to' in p else None
        M, X = music, sfx
        if kind == 'pad':
            place(M, g['pad_chord'](p['notes'], p.get('dur', 4.0), a=p.get('a', 1.2), r=p.get('r', 1.5), bright=p.get('bright', 1600)), t0, 0.75 * gain, pan)
        elif kind == 'pads':
            tt = t0
            for notes, dur in p['chords']:
                place(M, g['pad_chord'](notes, dur + 1.2), tt, 0.75 * gain, pan)
                tt += dur
        elif kind == 'drone':
            place(M, g['drone'](hz(p.get('note', 'D1')), p.get('dur', 8.0)), t0, 0.35 * gain, pan)
        elif kind == 'heartbeat':
            for k, tt in enumerate(np.arange(t0, to, 0.5)):
                place(M, g['taiko'](k % 4 == 0), tt, (0.55 + 0.1 * (k % 2)) * gain)
        elif kind == 'groove':
            groove(t0, to, gain)
        elif kind == 'calm':
            calm(t0, to, gain)
        elif kind == 'flute':
            g['flute']([tuple(x) for x in p['notes']], t0, M, 0.3 * gain)
        elif kind == 'boom':
            place(M, g['boom'](p.get('dur', 3.0)), t0, gain, pan)
        elif kind == 'braam':
            place(M, g['braam'](p.get('root', 'D1'), p.get('dur', 2.6)), t0, 0.6 * gain, pan)
        elif kind == 'crash':
            place(M, g['crash'](p.get('dur', 2.4)), t0, 0.6 * gain, pan)
        elif kind == 'taiko':
            place(M, g['taiko'](p.get('big', True)), t0, 0.9 * gain, pan)
        elif kind == 'shimmer':
            place(M, g['shimmer'](p.get('dur', 3.0)), t0, gain, pan)
        elif kind == 'choir':
            place(M, g['choir'](p['notes'], p.get('dur', 4.0)), t0, 0.8 * gain, pan)
        elif kind == 'reverse':
            d = p.get('dur', 1.0)
            place(M, g['reverse_cymbal'](d), t0 - d, 0.7 * gain, pan)
        elif kind == 'riser':
            d = p.get('dur', 1.6)
            place(M, g['riser'](d, p.get('f0', 200), p.get('f1', 3500)), t0 - d, 0.5 * gain, pan)
        elif kind == 'twang':
            place(X, g['twang'](), t0, gain, pan)
        elif kind == 'whoosh':
            place(X, g['whoosh'](p.get('dur', 0.45), p.get('f0', 500), p.get('f1', 5000)), t0 - p.get('dur', 0.45) / 2, 0.4 * gain, pan if 'pan' in p else rng.uniform(-0.4, 0.4))
        elif kind == 'creak':
            place(X, g['creak'](p.get('dur', 1.1)), t0, 0.85 * gain, pan)
        elif kind == 'splat':
            place(X, g['splat'](), t0, 0.7 * gain, pan)
        elif kind == 'ice':
            place(X, g['ice_crackle'](p.get('dur', 1.2)), t0, 0.9 * gain, pan)
        elif kind == 'shatter':
            place(X, g['shatter'](), t0, gain, pan)
        elif kind == 'thunder':
            place(X, g['thunder'](), t0, gain, pan)
        elif kind == 'growl':
            place(X, g['growl'](p.get('dur', 1.2), p.get('f', 58)), t0, 0.4 * gain, pan)
        elif kind == 'roar':
            # The demon lion: a low growl swelling into a roar.
            place(X, g['growl'](1.8, 46) + g['growl'](1.8, 92) * 0.5, t0, 0.8 * gain, pan)
        elif kind == 'gallop':
            gallop(t0, to, gain)
        elif kind == 'gunshot':
            place(X, g['gunshot'](), t0, gain, pan)
        elif kind == 'clink':
            for k in range(p.get('count', 5)):
                place(X, g['clink'](), t0 + k * 0.28, 0.8 * gain, pan)
        elif kind == 'cluck':
            for k in range(p.get('count', 4)):
                place(X, g['cluck'](), t0 + k * 0.55, 0.7 * gain, rng.uniform(-0.5, 0.5))
        elif kind == 'murmur':
            place(X, g['murmur'](p.get('dur', 2.6)), t0, gain, pan)
        elif kind == 'wind':
            place(X, g['wind'](p.get('dur', 3.5)), t0, 0.6 * gain, pan)
        elif kind == 'birds':
            d = p.get('dur', 4.0)
            b = np.tile(birds, 4)[: int(d * SR)]
            e = np.minimum(1, np.minimum(np.arange(len(b)) / SR, (len(b) - np.arange(len(b))) / SR))
            place(X, b * e, t0, 0.5 * gain, pan)
        elif kind == 'impact':
            place(X, impact, t0, gain, pan)
        elif kind == 'bells':
            for k in range(p.get('count', 3)):
                place(X, bells(1), t0 + 0.3 + k * 0.7, 0.8 * gain, 0.5)
        elif kind == 'vo':
            x, _sr = sf.read(f'{S}/vo-{CUT}/{p["key"]}-trim.wav')
            place(vo, x, t0, gain)
        else:
            raise SystemExit(f'unknown cue {kind}')

    fft_filter, reverb_ir, convolve = g['fft_filter'], g['reverb_ir'], g['convolve']
    ir_big, ir_small = reverb_ir(2.8, 3500), reverb_ir(0.6, 5000)
    music = np.stack([fft_filter(music[:, c], lo=38, order=3) for c in range(2)], axis=1)
    if 'drop' in EDL:
        gate = np.ones(len(music))
        d = at(EDL['drop'])
        g0, g1 = int((d - 0.42) * SR), int((d - 0.02) * SR)
        gate[g0:g1] = np.linspace(0.25, 0.05, g1 - g0)
        music *= gate[:, None]
    music_w = music + convolve(music, ir_big) * 0.32
    sfx_w = sfx + convolve(sfx, ir_big) * 0.18
    vo_w = vo + convolve(vo, ir_small) * 0.08
    venv = np.abs(vo[:, 0]) + np.abs(vo[:, 1])
    k = int(0.25 * SR)
    # A moving average by running sums (a direct convolution over the whole mix takes hours).
    c = np.concatenate([[0.0], np.cumsum(venv)])
    lo_i = np.clip(np.arange(len(venv)) - k // 2, 0, len(venv))
    hi_i = np.clip(np.arange(len(venv)) + k - k // 2, 0, len(venv))
    venv = (c[hi_i] - c[lo_i]) / k
    duck = 1 - 0.5 * np.clip(venv / (venv.max() * 0.15 + 1e-9), 0, 1) if venv.max() > 0 else np.ones(len(venv))
    mix = music_w * 0.55 * duck[:, None] + sfx_w * 0.6 + vo_w * 1.0
    end = int(DUR * SR)
    fade = int(1.5 * SR)
    mix[end - fade:end] *= np.linspace(1, 0, fade)[:, None]
    mix = mix[:end]
    ref = np.percentile(np.abs(mix), 99.7)
    mix = np.tanh(mix / (ref * 1.15)) * 0.85
    sf.write(f'{S}/mix-{CUT}-raw.wav', mix, SR, subtype='PCM_24')
    lufs = EDL.get('lufs', -14)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{S}/mix-{CUT}-raw.wav', '-af', f'loudnorm=I={lufs}:TP=-1.0:LRA=11', '-ar', str(SR), f'{S}/mix-{CUT}.wav'], check=True)
    print('mix', CUT, round(DUR, 2), 's')
