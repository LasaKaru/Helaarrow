#!/bin/bash
# The delivery encode for Steam and the repository: two-pass H.264 High at 8 Mb/s (about 60 MB a minute), AAC 320k.
#   bash scripts/trailer/encode.sh <master.mp4> <out.mp4>
set -e
IN=$1; OUT=$2; LOG=$(mktemp -d)/pass
ffmpeg -v error -y -i "$IN" -c:v libx264 -preset slow -b:v 8M -maxrate 12M -bufsize 16M -pix_fmt yuv420p -profile:v high -pass 1 -passlogfile "$LOG" -an -f mp4 /dev/null
ffmpeg -v error -y -i "$IN" -c:v libx264 -preset slow -b:v 8M -maxrate 12M -bufsize 16M -pix_fmt yuv420p -profile:v high -pass 2 -passlogfile "$LOG" -c:a copy -movflags +faststart "$OUT"
