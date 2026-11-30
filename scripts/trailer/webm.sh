#!/bin/bash
# The in-game copy of a video: VP9 + Opus in WebM (royalty-free; every Chromium, so the desktop build, plays it
# with sound), 1080p in constrained quality capped near 3.5 Mb/s (about 27 MB a minute: small enough to ship and
# to commit, well under GitHub's 100 MB a file), and a poster frame (JPEG) for the Videos screen.
#   bash webm.sh <in.mp4> <out.webm> <poster.jpg> [poster time s]
set -e
IN=$1; OUT=$2; POSTER=$3; AT=${4:-5}
mkdir -p "$(dirname "$OUT")"
ffmpeg -v error -y -i "$IN" -c:v libvpx-vp9 -crf 32 -b:v 3500k -maxrate 5000k -bufsize 7000k -deadline good -cpu-used 4 -row-mt 1 -tile-columns 2 \
  -pix_fmt yuv420p -c:a libopus -b:a 160k -ar 48000 "$OUT"
ffmpeg -v error -y -ss "$AT" -i "$IN" -frames:v 1 -vf scale=640:-2 -q:v 3 "$POSTER"
echo "$OUT $(du -h "$OUT" | cut -f1)"
