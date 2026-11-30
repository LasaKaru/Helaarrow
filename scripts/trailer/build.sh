#!/bin/bash
# Build the HELARROW videos end to end. See README.md in this folder.
#   CUT=trailer|intro|demo bash scripts/trailer/build.sh   one cut, everything (the capture is the slow part)
#   STEP=capture|voice|audio|video|draft|first ...          one step
#   ONLY=hero,release PREVIEW=1 STEP=capture                a few shots, a handful of frames each, to check the staging
# CUT defaults to the trailer; CUT=edl is the first trailer's own edit (edl.json), made into the work folder only.
set -e
CUT=${CUT:-trailer}
[ "$CUT" = edl ] && CUT=
export CUT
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
# The first trailer, in the game too (Videos › The first trailer).
if [ "$STEP" = first ]; then bash $HERE/webm.sh desktop/steam/trailer/2026-11-12-first/helarrow-trailer-1080p.mp4 public/video/trailer-2026.webm public/video/trailer-2026.jpg 30; fi
if step video; then
  if [ -n "$CUT" ]; then
    # A cut: the Steam copy (H.264/AAC) and the game's own (VP9/Opus WebM, public/video) with its poster.
    case "$CUT" in
      trailer) NAME=helarrow-trailer-1080p; GAME=trailer; AT=30 ;;
      intro) NAME=helarrow-intro-1080p; GAME=intro; AT=22 ;;
      demo) NAME=helarrow-gameplay-1080p; GAME=gameplay; AT=12 ;;
      *) NAME=helarrow-$CUT-1080p; GAME=$CUT; AT=5 ;;
    esac
    python3 $HERE/video.py "$WORK" "$WORK/frames" "$WORK/master-$CUT.mp4"
    bash $HERE/encode.sh "$WORK/master-$CUT.mp4" "${MP4:-desktop/steam/trailer/$NAME.mp4}"
    bash $HERE/webm.sh "$WORK/master-$CUT.mp4" "public/video/$GAME.webm" "public/video/$GAME.jpg" "$AT"
  else
    python3 $HERE/video.py "$WORK" "$WORK/frames" "$WORK/master.mp4"
    bash $HERE/encode.sh "$WORK/master.mp4" "${MP4:-$WORK/first-trailer-1080p.mp4}"
  fi
fi
if [ "$STEP" = draft ]; then python3 $HERE/video.py "$WORK" "$WORK/${FRAMES:-frames}" "$WORK/draft${CUT:+-$CUT}.mp4" --draft; fi
