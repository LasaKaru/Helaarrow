# The HELARROW trailer

A one-minute Steam trailer (60.5 s), built from the game itself. The finished
video is `desktop/steam/trailer/helarrow-trailer-1080p.mp4` (1920×1080, 30 fps,
H.264 High at 8 Mb/s, AAC 320 kb/s stereo, about −14 LUFS), which is what
Steam asks for; `helarrow-trailer-poster.jpg` beside it is the title frame.

Everything here makes it again from scratch, so the trailer can be re-cut
whenever the game changes.

## What is in it

| Time | Shot | Over it |
| --- | --- | --- |
| 0:00 | Cold open: the last metres of an arrow to a Yaksha's mask, in slow motion | the bowstring, the rush, the hit |
| 0:02 | "HelaO2 presents" on paper, the mark bleeding in like ink | a deep boom and a shimmer |
| 0:04 | The Lion Rock (Sigiriya), drawn in ink | *"The scribes of Hela drew the world in ink."* |
| 0:08 | Kyōhana from the air, in ink (brush wipe in) | *"And the Yakshas... bled the colour out of it."* |
| 0:12 | The horde across Bone Meadows, over the hero's shoulder | **THE YAKSHAS HAVE COME** · taiko heartbeat |
| 0:15 | The hero draws her bow | *"You are the last archer."* · the flute theme |
| 0:18 | Cards: **DRAW THE LINE.** / **LOOSE THE ARROW.** | spoken, each on a boom |
| 0:20 | Slow-motion arrow to a Yaksha's mask | the drop: 120 bpm taiko and strings |
| 0:23 | Ink Step, Winter Brush, Ink Vortex + Thunder Sigil | captions name each power |
| 0:29 | Galloping across the meadow | **TAME. TRAIN. RIDE.** |
| 0:31 | Crane down into Paris's market square | **FROM SIGIRIYA TO PARIS** |
| 0:34 | Angkor, Yamato's castle, Hạ Long Bay, Mont-Saint-Michel | *"Across a world of wonders..."* |
| 0:37 | A village: hens, a child after them, smoke from the roofs | **A WORLD THAT LIVES AND BREATHES** |
| 0:40 | The musket: shot, smoke, ramrod | **BOW. BLADE. BRUSH. MUSKET.** |
| 0:42 | Four heroes on a line, loosing together | **PLAY SOLO OR WITH UP TO FOUR FRIENDS** · *"Alone... or together."* |
| 0:45 | A Warden looms; the Thunder Sigil falls | brass swell, thunder |
| 0:48 | Dawn at Hạ Long Bay: the ink is brushed away and the colour comes back | *"Write the world back in. One banner at a time."* · choir |
| 0:52 | The HELARROW logo slams onto paper in a splash of ink | *Draw the line. Loose the arrow.* |
| 0:54 | End card on the key art: **WISHLIST NOW ON STEAM**, coming soon to PC, co-op, the HelaO2 mark | *"Helarrow. Wishlist now, on Steam."* |

The first five seconds show an arrow hit and the ink look, as the Steam checklist in the main README asks.

## Where the parts come from

- **Footage:** captured from the running game (`capture.mjs` drives it frame
  by frame through Playwright; `shots.mjs` stages each shot, `lib.js` holds the
  helpers). World-space UI (quest markers, health bars) is hidden; the HUD is
  never in the canvas. Shots that must match pin the season in their settings
  (the game's seasons follow the wall clock, so a long capture can drift into winter).
- **Narrator:** Kokoro-82M (Apache-2.0) in the game's own narrator voice
  (The Scribe, `shared/casting.ts`), made by `vo.py`.
- **Music and sound:** synthesised by `audio.py` (no samples), apart from two
  CC0 recordings already in the game (`public/sfx/birds.ogg`, `impact.ogg`).
- **Type and art:** the game's fonts (Bangers, Permanent Marker, Noto Sans,
  all OFL), the HELARROW logo and key art from `desktop/steam/store/`, and the
  HelaO2 marks from `public/brand/`.
- There is no Steam logo in the trailer, only the words "Wishlist now on
  Steam". If you add Valve's logo, follow Steamworks' branding rules.

## Building it

Needs Node with the repository's packages installed, Python 3 with
`pip install kokoro-onnx soundfile numpy pillow fonttools brotli`, and ffmpeg
(with libx264 and rubberband). Work files go to `build/trailer/`
(`TRAILER_WORK` to change it), which git ignores.

```sh
bash scripts/trailer/build.sh                 # everything, about two hours
STEP=voice   bash scripts/trailer/build.sh    # the narrator (downloads the Kokoro model once, ~350 MB)
STEP=capture bash scripts/trailer/build.sh    # the footage (the slow part: about 6 s a frame in software rendering)
STEP=audio   bash scripts/trailer/build.sh    # score, sound and narrator mixed to the edit
STEP=video   bash scripts/trailer/build.sh    # composite a near-lossless master, then the 8 Mb/s delivery encode (encode.sh)
```

To check the staging before a long capture, preview a few shots (only four
frames of each are drawn), then make a quick draft of the cut:

```sh
ONLY=hero,release PREVIEW=1 STEP=capture bash scripts/trailer/build.sh
FRAMES=preview STEP=draft bash scripts/trailer/build.sh
```

In a sandbox with its own Chromium, set `CHROMIUM_PATH`. Two captures can run
side by side on different ports (`PORT=5198`) with different `ONLY` lists.

## Changing it

- **The cut:** `edl.json` lists each segment and its length in frames, and
  when each narrator line starts. The score, sound effects, captions and
  transitions all follow it.
- **A shot:** each entry in `shots.mjs` has `setup()` (load a land, place the
  hero, enemies and sun) and `frame(i, n)` (advance the game and place the
  camera). Forward for a facing `yaw` is `(sin yaw, cos yaw)`.
- **Words:** `LINES` and `CAPTIONS` in `video.py`; the narrator's lines in
  `vo.py`.
