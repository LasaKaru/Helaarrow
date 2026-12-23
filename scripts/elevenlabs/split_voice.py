# Split one batched take (lines separated by [long pause]) into one clip per line.
# Picks the N-1 longest silences, checks each piece's speaking rate, writes <id>.ogg.
import sys, json, subprocess, numpy as np
mp3, chunk_json, idx, outdir = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
c = json.load(open(chunk_json))[idx]
SR = 44100
x = np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',mp3,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout, np.float32)
hop = int(0.01*SR)
rms = np.sqrt(np.convolve(x**2, np.ones(hop)/hop, 'same')[::hop] + 1e-12)
db = 20*np.log10(rms)
thr = max(db.max() - 42, -58)
voiced = db > thr
# silent runs
runs = []; i = 0; n = len(voiced)
while i < n:
    if not voiced[i]:
        j = i
        while j < n and not voiced[j]: j += 1
        if i > 0 and j < n: runs.append((j - i, i, j))
        i = j
    else: i += 1
N = len(c['ids'])
if N > 1 and len(runs) < N - 1: print('FAIL', idx, 'too few gaps', len(runs), N); sys.exit(2)
gaps = sorted(sorted(runs, reverse=True)[:N-1], key=lambda r: r[1])
cuts = [0] + [ (g[1]+g[2])//2 for g in gaps ] + [n]
first = np.argmax(voiced); last = n - np.argmax(voiced[::-1])
rates = []; segs = []
for k in range(N):
    a, b = cuts[k], cuts[k+1]
    v = np.where(voiced[a:b])[0]
    s0 = a + v[0]; s1 = a + v[-1] + 1
    segs.append((max(0, s0 - 8)*hop, min(len(x), (s1 + 25)*hop)))
    rates.append(len(c['texts'][k]) / max(0.2, (s1 - s0)/100))
minsep = min(g[0] for g in gaps)/100 if gaps else 99
others = sorted(runs, reverse=True)[N-1:N]
nextgap = others[0][0]/100 if others else 0
ok = all(6 <= r <= 30 for r in rates) and minsep > nextgap * 1.15
print(('OK  ' if ok else 'WARN'), idx, c['speaker'], N, 'min-split-gap %.2fs next %.2fs' % (minsep, nextgap), 'rates', ' '.join('%.0f' % r for r in rates))
if not ok and '--force' not in sys.argv: sys.exit(3)
for k, (a, b) in enumerate(segs):
    y = x[a:b].copy()
    f = min(len(y)//4, int(0.012*SR)); y[:f] *= np.linspace(0,1,f); y[-f*3:] *= np.linspace(1,0,f*3)
    y *= 10**(-1.5/20) / max(1e-6, np.abs(y).max())
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-ar','48000','-c:a','libopus','-b:a','56k',f"{outdir}/{c['ids'][k]}.ogg"], input=y.astype(np.float32).tobytes(), check=True)
