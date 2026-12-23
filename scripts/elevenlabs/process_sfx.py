# Trim, normalise and encode the ElevenLabs effects and ambience for the game.
#   short effects: silence trimmed, 10 ms fade-in / 40 ms fade-out, peak -1 dBFS, mono unless long, Vorbis q5
#   ambience loops: end crossfaded into the start (1.5 s) so the loop is seamless, -20 LUFS, stereo, Vorbis q4
import json, subprocess, sys, numpy as np, os
raw, out, cat = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
os.makedirs(out, exist_ok=True)
SR = 44100
def decode(p, ch):
    b = subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac',str(ch),'-ar',str(SR),'-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, ch).copy()
def encode(x, p, q):
    ch = x.shape[1]
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac',str(ch),'-i','-','-c:a','libvorbis','-q:a',str(q),p], input=x.astype(np.float32).tobytes(), check=True)
def lufs(p):
    r = subprocess.run(['ffmpeg','-hide_banner','-i',p,'-af','ebur128','-f','null','-'], capture_output=True, text=True).stderr
    return float(r.rsplit('I:',1)[1].split('LUFS')[0])
meta = {}
for name, prompt, dur, *rest in cat['sfx']:
    x = decode(f'{raw}/{name}.mp3', 2)
    loop = bool(rest and rest[0])
    env = np.abs(x).max(1)
    thr = env.max() * 0.004
    idx = np.where(env > thr)[0]
    a, b = (0, len(x)) if loop or not len(idx) else (max(0, idx[0] - int(0.005*SR)), min(len(x), idx[-1] + int(0.25*SR)))
    x = x[a:b]
    if not loop:
        fi, fo = int(0.01*SR), min(int(0.04*SR), len(x)//4)
        x[:fi] *= np.linspace(0,1,fi)[:,None]; x[-fo:] *= np.linspace(1,0,fo)[:,None]
    stereo = loop or len(x) > 2.0*SR
    if not stereo: x = x.mean(1, keepdims=True)
    x *= 10**(-1/20) / max(1e-6, np.abs(x).max())
    encode(x, f'{out}/{name}.ogg', 5)
    meta[name] = round(len(x)/SR, 3)
for name, prompt, dur in cat['ambience']:
    x = decode(f'{raw}/{name}.mp3', 2)
    n = int(1.5*SR)
    w = np.linspace(0,1,n)[:,None]
    head = x[:n]*w + x[-n:]*(1-w)          # end fades into the start
    x = np.concatenate([head, x[n:-n]])
    tmp = f'{out}/{name}.tmp.wav'
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',tmp], input=x.astype(np.float32).tobytes(), check=True)
    g = 10**((-20 - lufs(tmp))/20); os.remove(tmp)
    x = np.clip(x*g, -0.98, 0.98)
    encode(x, f'{out}/{name}.ogg', 4)
    meta[name] = round(len(x)/SR, 3)
json.dump(meta, open(f'{out}/../el-durations.json','w'), indent=1)
print(len(meta), 'files')
