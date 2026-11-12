#!/bin/bash
# Build the HELARROW trailer end to end. See README.md in this folder.
#   bash scripts/trailer/build.sh            everything (about two hours: the capture is the slow part)
#   STEP=capture|voice|audio|video|draft ...  one step
#   ONLY=hero,release PREVIEW=1 STEP=capture  a few shots, a handful of frames each, to check the staging
set -e
cd "$(dirname "$0")/../.."
HERE=scripts/trailer
WORK=${TRAILER_WORK:-build/trailer}
mkdir -p "$WORK"
step() { [ -z "$STEP" ] || [ "$STEP" = "$1" ]; }

if step voice; then
  for f in kokoro-v1.0.onnx voices-v1.0.bin; do
    [ -f "$WORK/$f" ] || curl -sSL -o "$WORK/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"
  done
  python3 $HERE/vo.py "$WORK"
fi
if step capture; then
  npx tsx -e "import { HEROES } from './shared/heroes'; console.log(JSON.stringify(Object.fromEntries(HEROES.map((h) => [h.id, h.look]))))" > "$WORK/looks.json"
  OUT=${OUT:-$WORK/$([ -n "$PREVIEW" ] && echo preview || echo frames)} LOOKS="$WORK/looks.json" SHOTS=$HERE/shots.mjs node $HERE/capture.mjs
fi
if step audio; then python3 $HERE/audio.py "$WORK"; fi
if step video; then
  python3 $HERE/video.py "$WORK" "$WORK/frames" "$WORK/master.mp4"
  bash $HERE/encode.sh "$WORK/master.mp4" "${MP4:-desktop/steam/trailer/helarrow-trailer-1080p.mp4}"
fi
if [ "$STEP" = draft ]; then python3 $HERE/video.py "$WORK" "$WORK/${FRAMES:-frames}" "$WORK/draft.mp4" --draft; fi
