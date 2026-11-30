# The HELARROW videos

Three videos, all built from the game itself, plus the first trailer kept as it was:

| Cut | File (Steam, H.264 + AAC) | In the game (VP9 + Opus) | Length |
| --- | --- | --- | --- |
| `trailer` | `desktop/steam/trailer/helarrow-trailer-1080p.mp4` | `public/video/trailer.webm` | 62 s |
| `intro` | `desktop/steam/trailer/helarrow-intro-1080p.mp4` | `public/video/intro.webm` (plays on the first visit) | 37 s |
| `demo` | `desktop/steam/trailer/helarrow-gameplay-1080p.mp4` | `public/video/gameplay.webm` | 63 s |
| the first trailer (12 Nov 2026) | `desktop/steam/trailer/2026-11-12-first/` | `public/video/trailer-2026.webm` | 60 s |

The MP4s are what Steam asks for: 1920×1080, 30 fps, H.264 High at 8 Mb/s, AAC
320 kb/s stereo, about −14 LUFS (the intro −16). The WebMs, each with a poster
JPEG beside it, are what the game plays (Title › Videos, and the intro on the first
visit): VP9 and Opus play with sound in every Chromium, so in the desktop build
too, which starts them with sound without waiting for a click
(`desktop/main.cjs`, `autoplay-policy`). In a browser that holds sound back until
the first click, the player shows "Play with sound" rather than playing silently.

Everything here makes them again from scratch, so the videos can be re-cut
whenever the game changes.

## What is in them

**Trailer** (`cuts/trailer.json`): the cold-open arrow, the studio mark, the Lion
Rock and Kyōhana in ink (*"The scribes of Hela drew the world in ink. And the
Yakshas... bled the colour out of it."*), the horde (**THE YAKSHAS HAVE COME**),
the hero drawing (*"Rise, archer of Hela."*), the cards **DRAW THE LINE.** /
**LOOSE THE ARROW.**, the slow arrow and the drop, then the four heroes in 3D, the
raiders, samurai and sellswords, Ink Step, Winter Brush, Ink Vortex and the Thunder
Sigil, the demon lion fighting beside the hero, the ride, Galle's market, Angkor,
Yamato, Hạ Long Bay, Mont-Saint-Michel, the autumn forest, co-op, a Warden, the
colour coming back, the logo, and the end card (*"Helarrow. Wishlist now, on Steam."*).
The first five seconds show an arrow hit and the ink look, as the Steam checklist asks.

**Intro** (`cuts/intro.json`): the story, told by the Scribe over the same world:
the scribes and the ink, the Red Quill and the Yakshas, the archer below the
Knuckles taking up his grandfather's bow, the heroes and the lion who go with him,
a Warden, and the colour coming back. It ends on the title and fades to black
(no end card), so the game can start straight after it.

**Gameplay** (`cuts/demo.json`): the game as it is played, with the HUD showing
in the first shot (mission progress filling to 100%, the next mission starting by
itself), then each feature with a big line over it: heroes, the Yakshas, the human
warbands, powers, companions, riding, living towns and villages, the four weapons,
the seasons, twenty-five lands, co-op and the Wardens. Narration only at the start
and the end; the rest is music and the game's sound.

## Where the parts come from

- **Footage:** captured from the running game (`capture.mjs` drives it frame
  by frame through Playwright; `shots.mjs` stages each shot, `lib.js` holds the
  helpers). Every shot waits for its models to load before frame 0. World-space UI
  (quest markers, health bars) is hidden and the HUD is not in the canvas, except
  in a shot marked `ui: true` (the gameplay cut's first shot), which is a
  screenshot of the whole page. Shots pin the season in their settings (the
  game's seasons follow the wall clock, so a long capture can drift into winter).
- **Narrator:** Kokoro-82M (Apache-2.0) in the game's own narrator voice
  (The Scribe, `shared/casting.ts`), made by `vo.py`.
- **Music and sound:** synthesised by `audio.py` and `cutscore.py` (no samples),
  apart from two CC0 recordings already in the game (`public/sfx/birds.ogg`, `impact.ogg`).
- **Type and art:** the game's fonts (Bangers, Permanent Marker, Noto Sans,
  all OFL), the HELARROW logo and key art from `desktop/steam/store/`, and the
  HelaO2 marks from `public/brand/`.
- There is no Steam logo in the videos, only the words "Wishlist now on
  Steam". If you add Valve's logo, follow Steamworks' branding rules.

## Building them

Needs Node with the repository's packages installed, Python 3 with
`pip install kokoro-onnx soundfile numpy pillow fonttools brotli`, and ffmpeg
(with libx264, libvpx-vp9, libopus and rubberband). Work files go to
`build/trailer/` (`TRAILER_WORK` to change it), which git ignores. `CUT` picks the
cut (`trailer`, `intro` or `demo`); the footage is shared, so capture once.

```sh
STEP=capture bash scripts/trailer/build.sh            # all the footage (the slow part: 10–20 s a frame in software rendering)
CUT=trailer STEP=voice bash scripts/trailer/build.sh  # that cut's narrator (downloads the Kokoro model once, ~350 MB)
CUT=trailer STEP=audio bash scripts/trailer/build.sh  # its score, sound and narrator, mixed to the cut
CUT=trailer STEP=video bash scripts/trailer/build.sh  # composite, the 8 Mb/s MP4 (encode.sh), and the game's WebM (webm.sh)
STEP=first bash scripts/trailer/build.sh              # the first trailer's WebM for the game
```

`CUT` defaults to `trailer`. `CUT=edl` builds the first trailer's own edit (`edl.json`)
into the work folder only; the archived first trailer is never overwritten.

To check the staging before a long capture, preview a few shots (only four
frames of each are drawn), then make a quick draft of the cut:

```sh
ONLY=hero,release PREVIEW=1 STEP=capture bash scripts/trailer/build.sh
CUT=trailer FRAMES=preview STEP=draft bash scripts/trailer/build.sh
```

A capture resumes: a shot that has finished (it has a `log.json`) is skipped
unless `REDO=1`. In a sandbox with its own Chromium, set `CHROMIUM_PATH`. Two
captures can run side by side on different ports (`PORT=5198`) with different
`ONLY` lists. Don't edit `src/` while a capture runs: the dev server reloads the page.

## Changing them

- **A cut:** `cuts/<cut>.json`. `segments` lists each one (a shot, a card, the
  studio mark, the ink wash, the title or the end card) with its length in frames
  and how it comes in and goes out; `lines` holds the narrator's words;
  `overlay` the big lines over the footage and `captions` the small ones; `score`
  is the cue list for the music and sound (the kinds are listed at the top of
  `cutscore.py`), each cue placed at a `[segment, frame]` so it follows the edit.
- **A shot:** each entry in `shots.mjs` has `setup()` (load a land, place the
  hero, enemies and sun) and `frame(i, n)` (advance the game and place the
  camera). Forward for a facing `yaw` is `(sin yaw, cos yaw)`.
