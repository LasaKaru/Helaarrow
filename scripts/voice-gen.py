"""Neural voice takes (V1) with Kokoro-82M, an open (Apache-2.0) speech model.

    pip install kokoro-onnx soundfile numpy "misaki[ja,zh]"   (and ffmpeg with libopus + rubberband)
    npx tsx scripts/voice.mjs jobs [--lang ja] > jobs.json
    python scripts/voice-gen.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin \
        --jobs jobs.json --out public/voice/<lang> [--shard 0/2]
    npx tsx scripts/voice.mjs check

Each job is one line with its cast voice (shared/casting.ts): a Kokoro voice
or a blend of voices, a speaking rate, and a pitch shift in semitones that
keeps the formants, so deep voices stay human. Takes are levelled to the same
loudness and written as Ogg Opus (which every browser and Electron plays).
"""
import argparse, json, os, re, subprocess, sys, tempfile

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

# Spoken loudness (RMS, dBFS) and the peak ceiling.
TARGET_RMS_DB = -20.0
PEAK = 0.89


CJK = {'cmn', 'ja'}


def speakable(text: str, lang: str = 'en-us') -> str:
    """Typography the phonemiser reads badly: dashes, ellipses, curly quotes."""
    if lang in CJK:
        # Chinese and Japanese: long dashes and ellipses become a pause; brackets and quotes go.
        t = re.sub(r'[—–]+', '、' if lang == 'ja' else '，', text).replace('……', '…').replace('...', '…')
        t = re.sub(r'[「」『』“”"《》〈〉（）()]', '', t)
        t = re.sub(r'^[\s、，。…]+', '', t)
        return re.sub(r'\s+', '', t).strip()
    t = text.replace('—', ', ').replace('–', ', ').replace('…', '... ').replace('’', "'").replace('‘', "'")
    t = t.replace('“', '"').replace('”', '"').replace('«', '"').replace('»', '"').replace('„', '"')
    t = re.sub(r'^[\s.,]+', '', t)
    return re.sub(r'\s+', ' ', t).strip()


_g2p = {}


def phonemes(text: str, lang: str) -> str:
    """Chinese and Japanese go through misaki (what Kokoro was trained with); espeak reads them poorly."""
    if lang not in _g2p:
        if lang == 'cmn':
            from misaki import zh
            _g2p[lang] = zh.ZHG2P()
        else:
            from misaki import ja
            _g2p[lang] = ja.JAG2P()
    out = _g2p[lang](text)
    return out[0] if isinstance(out, tuple) else out


def style(k: Kokoro, spec: str):
    """'am_michael:0.55+am_onyx:0.45' → a blended voice style (or a single voice's name)."""
    if '+' not in spec and ':' not in spec:
        return spec
    total, mix = 0.0, None
    for part in spec.split('+'):
        name, _, w = part.partition(':')
        w = float(w or 1)
        v = k.get_voice_style(name) * w
        mix = v if mix is None else mix + v
        total += w
    return (mix / total).astype(np.float32)


def level(x: np.ndarray) -> np.ndarray:
    rms = float(np.sqrt(np.mean(x ** 2))) or 1e-9
    x = x * (10 ** (TARGET_RMS_DB / 20) / rms)
    peak = float(np.max(np.abs(x))) or 1e-9
    return x * min(1.0, PEAK / peak)


def encode(wav: str, out: str, pitch: float) -> None:
    filters = [f'rubberband=pitch={2 ** (pitch / 12):.5f}:formant=preserved'] if abs(pitch) > 0.01 else []
    filters.append('apad=pad_dur=0.12')
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', ','.join(filters), '-ac', '1', '-c:a', 'libopus', '-b:a', '24k', '-application', 'audio', '-f', 'ogg', out]
    subprocess.run(cmd, check=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--voices', required=True)
    ap.add_argument('--jobs', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--shard', default='0/1', help='i/n: this process makes every n-th job, starting at i')
    ap.add_argument('--threads', type=int, default=0, help='CPU threads for the model (0 = all; use 1 per shard when running shards side by side)')
    a = ap.parse_args()
    i, n = (int(v) for v in a.shard.split('/'))
    jobs = json.load(open(a.jobs, encoding='utf-8'))[i::n]
    os.makedirs(a.out, exist_ok=True)
    if a.threads:
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = a.threads
        opts.inter_op_num_threads = 1
        k = Kokoro.from_session(ort.InferenceSession(a.model, opts, providers=['CPUExecutionProvider']), a.voices)
    else:
        k = Kokoro(a.model, a.voices)
    styles = {}
    with tempfile.TemporaryDirectory() as tmp:
        for j, job in enumerate(jobs):
            dest = os.path.join(a.out, job['id'] + '.ogg')
            if os.path.exists(dest):
                continue
            spec = job['voice']
            if spec not in styles:
                styles[spec] = style(k, spec)
            lang = job['lang']
            text = speakable(job['text'], lang)
            if lang in CJK:
                samples, sr = k.create(phonemes(text, lang), voice=styles[spec], speed=job['speed'], is_phonemes=True)
            else:
                samples, sr = k.create(text, voice=styles[spec], speed=job['speed'], lang=lang)
            wav = os.path.join(tmp, job['id'] + '.wav')
            sf.write(wav, level(samples), sr)
            encode(wav, dest + '.part', job['pitch'])
            os.replace(dest + '.part', dest)
            print(f'[{i}/{n}] {j + 1}/{len(jobs)} {job["id"]} {job["speaker"]}: {job["text"][:50]}', flush=True)


if __name__ == '__main__':
    sys.exit(main())
