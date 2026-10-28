# Graphics: sharpness, graphics cards and pooling (K1–K5)

## Why it looked blurry

A player's laptop showed the whole game soft, "like a blur". The game was
drawing far fewer pixels than the screen has, then stretching them:

- **Dynamic resolution** dropped the render scale to 0.6 whenever the frame
  rate dipped.
- The **lag guard** then lowered the *Render scale* setting to 0.6 as well,
  so the scene drew at 0.6 × 0.6 = 36 % of the screen's width and height:
  about 13 % of the pixels. In a 1366×607 window the scene was 491×218.
- Lower quality presets also shrank the **canvas itself** (a pixel-ratio cap
  of 1 on a laptop at 125–150 % Windows scaling), and the browser stretched it.
- The ink pass's line "boil" jittered **every** sample of the picture by up to
  half a pixel, which blurred it a little more even at full resolution.

The game also started every machine on *High*, so a modest laptop was slow
from the first second and fell straight into the above.

## What changed

| | Before | Now |
|---|---|---|
| Canvas | Shrunk with the quality cap and the render scale | Always the screen's size (up to 2× on high-DPI screens) |
| 3D scene | Same as the canvas | Its own scale; upscaled by the ink pass with contrast-adaptive sharpening |
| Dynamic resolution floor | 0.6 | 0.75 |
| Render scale × dynamic resolution | Down to 0.36 | Never below 0.6 (unless the player picks less) |
| Lag guard order | Quality → **render scale** → crowds → shadows → weather → render scale 0.6 | Quality → crowds → shadows → weather → render scale, not below 0.75 |
| Line boil | Moved the whole picture | Moves the ink lines only |
| First launch | *High* for everyone | A profile for the graphics card |

**Settings › Graphics › Sharpness** (0–1, default 0.6) sets how hard the
picture is sharpened; it sharpens more on its own when the scene is upscaled.

## Graphics card detection

On first launch, and whenever the game finds itself on a different card (a new
PC, or a laptop that has switched to its fast GPU), it reads the card's name
(`WEBGL_debug_renderer_info`, or WebGPU adapter info where the name is hidden)
and starts from that card's profile. On the same card, the player's own
settings always win. The Steam Deck keeps its own profile.

| Tier | Starts at | Examples |
|---|---|---|
| 0 | Low | Intel UHD / HD Graphics, Iris Plus, Radeon Vega 3–11 and unnamed Ryzen graphics, GT 7xx/10xx, MX1xx–3xx, phones, software rendering |
| 1 | Medium | Intel Iris Xe and Arc (integrated), Arc A3xx, Radeon 680M/780M, Steam Deck, GTX 1050/1650, MX450+, RX 470–590, RX 5500/6500 |
| 2 | High | GTX 1060–1080, 1660, RTX 2060, RTX 3050/4050, RX 5600–5700, RX 6600/7600, Arc A5xx–A7xx, Apple M1–M4 |
| 3 | Ultra | RTX 2070+, RTX 3060+ (desktop and laptop), RX 6700+, RX 7700+, RX 9070, Apple M-series Pro/Max/Ultra |

An unknown card starts on High; if it is slower than that, the lag guard
steps it down. On a big screen (over about 5 megapixels after the quality's
pixel-ratio cap) a tier 0–2 card renders the scene at 0.85 and lets the
sharpening upscale do the rest, instead of starting at a lower quality.
Software rendering (no GPU) gets Low, no shadows, 0.75 scale and a 30 FPS cap.

Settings › Graphics shows the card, its vendor and tier, with a button to apply
its profile again. Troubleshooting › Reset graphics returns to the card's
profile. Copy diagnostics includes the tier and the scene and screen scales.

The desktop build already asks Windows for the high-performance GPU on laptops
with two (`force_high_performance_gpu`).

The rules live in `shared/gpuTier.ts` and are tested against real renderer
strings from Windows (ANGLE/Direct3D), macOS (Metal), Linux (Mesa) and
Firefox in `tests/graphics.test.ts`.

## Nicer characters

Heroes, townsfolk and Yakshas share one toon shader with a crisp rim of light
along the silhouette (`characterToon` in `src/render/Materials.ts`), the way
an inker leaves a white edge so a figure stands off the page. Medium quality's
shadow map is now 2048 (was 1024), so shadows under characters are no longer
blocky.

## Pooling

Each of these used to be built when needed and thrown away a moment later.
Freeing the last material of a kind made the driver drop its shader, and the
next hit compiled it again: a stall mid-fight. They are now kept and reused:

| What | Before | Now |
|---|---|---|
| Impact stars, rings, ground splats, spawn beams, weapon swings, Dream-ink flowers | New mesh and material per effect; swing shapes rebuilt per swing | `MeshPool` per kind; swing shapes cached by reach and arc |
| Arrows | New mesh and trail buffer per arrow | Spent arrows and trails reused |
| Damage numbers | New element per hit | Elements reused |
| Yaksha bodies | Dozens of new meshes and materials per spawn | Spent bodies kept by look (up to 12 each) and reused; freed when you leave a land |
| Enemy AI and animation | New vectors per Yaksha per frame | Scratch vectors |

In a test with two waves of eight Yakshas, the second wave built no new
bodies and reused all eight; thirty rounds of every effect built ten of each.
