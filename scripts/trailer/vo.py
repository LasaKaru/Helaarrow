"""Narrator lines for the trailer, in the game's narrator voice (The Scribe: am_michael 0.55 + am_onyx 0.45, a touch slower and lower)."""
import os, subprocess, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
S = sys.argv[1]  # the work directory: holds the Kokoro model files; lines go to vo/ (vo-<cut>/ for CUT=<cut>)
CUT = os.environ.get('CUT')
OUTD = S + ('/vo-' + CUT if CUT else '/vo')
os.makedirs(OUTD, exist_ok=True)
k = Kokoro(S + '/kokoro-v1.0.onnx', S + '/voices-v1.0.bin')
style = (k.get_voice_style('am_michael') * 0.55 + k.get_voice_style('am_onyx') * 0.45).astype(np.float32)
LINES_V1 = {
    'vo1': ('The scribes of Hela drew the world in ink.', 0.86),
    'vo2': ('And the Yakshas... bled the colour out of it.', 0.86),
    'vo3': ('You are the last archer.', 0.84),
    'vo4': ('Draw the line.', 0.84),
    'vo5': ('Loose the arrow.', 0.84),
    'vo6': ('Across a world of wonders...', 0.88),
    'vo7': ('Alone... or together.', 0.86),
    'vo8': ('Write the world back in.', 0.84),
    'vo9': ('One banner at a time.', 0.84),
    'vo10': ('Helarrow. Wishlist now, on Steam.', 0.86),
}
# A cut's own lines (scripts/trailer/cuts/<cut>.json, "lines": {key: [text, speed]}); the first trailer's otherwise.
import json
HERE = os.path.dirname(os.path.abspath(__file__))
LINES = {k: tuple(v) for k, v in json.load(open(f'{HERE}/cuts/{CUT}.json'))['lines'].items()} if CUT else LINES_V1
for key, (text, speed) in LINES.items():
    samples, sr = k.create(text, voice=style, speed=speed, lang='en-us')
    sf.write(f'{OUTD}/{key}-raw.wav', samples, sr)
    # Down a semitone with the formants kept, then a little warmth: low shelf, a gentle compressor.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUTD}/{key}-raw.wav', '-af',
                    'rubberband=pitch=0.94387:formant=preserved,highpass=f=70,lowshelf=g=3:f=180,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,loudnorm=I=-16:TP=-1.5',
                    '-ar', '48000', '-ac', '1', f'{OUTD}/{key}.wav'], check=True)
    d = sf.info(f'{OUTD}/{key}.wav').duration
    print(key, round(d, 2), text)

# Trim the silence round each take (the edit places them by their first syllable).
for key in LINES:
    x, sr = sf.read(f'{OUTD}/{key}.wav')
    env = np.abs(x)
    idx = np.where(env > 0.02 * env.max())[0]
    a, b = max(0, idx[0] - int(0.03 * sr)), min(len(x), idx[-1] + int(0.12 * sr))
    y = x[a:b].copy()
    fade = int(0.01 * sr)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    sf.write(f'{OUTD}/{key}-trim.wav', y, sr)
