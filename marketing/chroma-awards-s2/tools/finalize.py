"""Final masters: picture from the near-lossless intermediates at up to 20 Mb/s, sound normalised in two passes to -14 LUFS, -1 dBTP."""
import json, subprocess, sys
C = '/tmp/claude-0/s/101877525243/scratchpad/chroma'
for mode, vid, name in [('main', 'captioned.mp4', 'helarrow-chroma-s2-trailer-30s-1080p.mp4'),
                        ('clean', 'cut.mp4', 'helarrow-chroma-s2-montage-clean-30s-1080p.mp4')]:
    wav = f'{C}/work-{mode}/mix.wav'
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    m = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
    af = (f"loudnorm=I=-14:TP=-1.0:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{C}/work-{mode}/{vid}', '-i', wav, '-map', '0:v', '-map', '1:a', '-t', '30',
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-maxrate', '20M', '-bufsize', '30M', '-profile:v', 'high',
                    '-pix_fmt', 'yuv420p', '-r', '30', '-af', af, '-ar', '48000', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart',
                    f'{C}/out/{name}'], check=True)
    print(name)
