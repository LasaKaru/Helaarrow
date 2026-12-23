# Music: trim silence, make loops seamless (tail crossfaded into head), loudness-match, encode Opus .ogg.
import sys, os, re, json, subprocess, numpy as np
raw, out = sys.argv[1], sys.argv[2]
SR = 48000; XF = 3.0
def dec(p):
    b = subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).copy()
def lufs(x):
    r = subprocess.run(['ffmpeg','-nostats','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-af','ebur128','-f','null','-'],input=x.astype(np.float32).tobytes(),capture_output=True)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])
report = {}
os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(raw)):
    name = f[:-4]; x = dec(os.path.join(raw, f))
    m = np.abs(x).max(1); thr = m.max() * 10 ** (-50 / 20)
    nz = np.where(m > thr)[0]; x = x[nz[0]: nz[-1] + 1]
    sting = name.startswith('st_')
    if sting:
        f_in = int(0.005 * SR); x[:f_in] *= np.linspace(0, 1, f_in)[:, None]
        f_out = int(min(0.6, len(x) / SR * 0.15) * SR); x[-f_out:] *= np.linspace(1, 0, f_out)[:, None] ** 2
        target = -17.0
    else:
        n = int(XF * SR); t = np.linspace(0, np.pi / 2, n)[:, None]
        head = x[:n] * np.sin(t) + x[-n:] * np.cos(t)   # equal-power: the tail fades out as the head fades in
        x = np.concatenate([head, x[n:-n]])
        target = -19.0
    g = 10 ** ((target - lufs(x)) / 20); x = x * g
    pk = np.abs(x).max()
    if pk > 0.89: x = np.tanh(x / 0.89 * 1.0) * 0.89 if pk > 1.2 else x * (0.89 / pk)
    dst = os.path.join(out, name + '.ogg')
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libopus','-b:a','64k','-vbr','on',dst], input=x.astype(np.float32).tobytes(), check=True)
    report[name] = round(len(x) / SR, 3)
    print(name, report[name], 'gain %.1f dB' % (20 * np.log10(g)), 'peak %.2f' % pk, flush=True)
json.dump(report, open(os.path.join(out, '..', 'music-durations.json'), 'w'), indent=1)
