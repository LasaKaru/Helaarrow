# The Living World (Phase 7)

HELARROW was drawn as an ink-on-paper scroll, and that stays the default.
The Living World adds two more ways to see Hela, switched live in
**Settings › Graphics › Look**. In the story's terms, the ink has dried and
the world is real.

| Look | What changes |
|---|---|
| **Ink (the scroll)** | Nothing: lines, paper grain, three-band shading, the paper-white ground. |
| **Painted** | Full colour with soft light: thin lines, almost no grain, blended shading, the ground in its real colours, a gentle filmic curve, a hint of blue sky. |
| **Realistic (preview)** | No ink lines or grain; smooth light with a lifted shadow, sun highlights, surface detail and bump on every wall and rock, ground coloured by what it is made of, a real sky behind the painted clouds, aerial perspective and filmic tone mapping. |

| Ink | Painted | Realistic |
|---|---|---|
| ![Ink](screenshots/living-world-ink.jpg) | ![Painted](screenshots/living-world-painted.jpg) | ![Realistic](screenshots/living-world-realistic.jpg) |

*The Lanka Highlands in the rain, the same frame in each look (software
rendering, the procedural ground; `node scripts/look-shots.mjs`).*

## How it works (R1)

Every world material in the game goes through one shared toon shader
(`src/render/Materials.ts`), and the picture through one post pass
(`src/render/InkPost.ts`). The look only changes their inputs, so switching
is instant and costs nothing in the ink look.

- **Shading ramp.** One 64-texel ramp shared by every toon material: the
  scroll's three hard bands, a soft blend (Painted), or smooth light with a
  lifted shadow (Realistic). Refilled in place, never rebuilt.
- **Surface detail.** World-space noise varies the colour of stone, plaster,
  bark and earth, and bends the normal for a bump, so nothing is one flat
  colour up close. Roughness comes from the same noise.
- **Sun highlights.** A soft specular from the sun, sharper on smooth stone
  and broader on rough.
- **The ground.** The terrain blends grass, soil (where it is worn), rock on
  steep slopes, sand by the water and snow above the snowline, with a ground
  palette per land (`shared/look.ts`: Lanka's red laterite, the Silk Road's
  sand, the Himalaya's snow at 60 m…). Grass blades take the land's grass
  colour, darker at the root.
- **Sky and air.** A blue gradient with a sun glow replaces the paper sky,
  keeping the painted clouds, and follows the palette's day and night. The
  distance fades towards that horizon colour (aerial perspective). A filmic
  curve (ACES, applied in linear light) finishes the picture.
- **Very low** keeps a look's light and colour but skips the per-pixel
  surface detail.

`shared/look.ts` holds all the numbers (`LOOK_PARAMS`, `rampLevels`,
`GROUND`), shared by the renderer and the tests.

## The HD texture pack (R2)

The Realistic ground is procedural by default. The optional **HD texture
pack** replaces it with scanned CC0 textures from Poly Haven (grass, soil,
rock, sand), blended by the same weights and tinted towards each land's
colours; rock is mapped from three sides so cliffs don't stretch.

```bash
node scripts/hd-textures.mjs              # 1k pictures into public/hd/ (or --res 2k)
```

The script asks Poly Haven's public API for its textures, picks the most
downloaded one whose tags fit each slot (and skips walls, bricks, dry or
snowy variants), saves its colour map and writes `public/hd/manifest.json`
with each picture's source page. Run it on a machine that can reach
polyhaven.com; it could not be run from the environment this was built in,
so its first real run is yours. `public/hd/` is not committed: build it
before packaging, and on Steam ship it as its own optional depot. The game
uses the pack whenever `public/hd/manifest.json` is there, and the
procedural ground otherwise (a missing picture keeps its slot procedural).

## Characters (R3)

Every person and Yaksha shares one character shader per surface, and each
surface now answers the sun its own way as the world turns real (scaled by
the look: nothing in Ink, about half in Painted, fully in Realistic):

| Surface | In the Living World |
|---|---|
| **Skin** (and Yaksha hide) | Light scatters under it: the edge of the shadow glows warm red instead of cutting off, with a soft sheen. |
| **Hair** | A bright highlight band and a second one tinted by the hair's colour, the way strands catch the sun. |
| **Cloth** (tops, skirts, trousers, capes) | A soft fibre sheen at grazing angles and a faint weave. |
| **Metal** (gold trim, Yaksha armour) | A sharp highlight tinted by the metal, and a little sky in it. |

The inker's white rim around every figure (K4) fades out as the look goes
real. The shading ramp is the same shared one, so characters get Realistic's
smooth light too. Five shaders at most for every character in the game
(`characterToon(color, { surface })`, `charLook` in `src/render/Materials.ts`).

## Rules: Story, Classic, Immersive (R4)

The look changes how Hela looks; **Settings › Assists › Rules** changes how
it plays. The individual assists still apply on top.

| | Story | Classic | Immersive |
|---|---|---|---|
| Minimap | ✓ | ✓ | — (open the map) |
| Compass markers | ✓ | ✓ | — (the bearing stays) |
| Damage numbers | your setting | your setting | — |
| Reticle | while aiming | while aiming | only at full draw |
| Aim assist (pads, touch) | strong (0.8) | your setting | off |
| Damage taken | × 0.6 | × 1 | × 1.35 |
| Health back out of combat | × 1.6 | × 1 | none (rest, food, potions) |
| Fall damage | × 0.5 | × 1 | × 1.5 |
| Timers and the perfect-draw window | × 1.4 | × 1 | × 1 |
| Stealth (how slowly guards notice) | × 1.4 | × 1 | × 0.85 |
| Pop-up hints | ✓ | your setting | — |

Immersive with the Realistic look is the closest HELARROW comes to a
simulation: nothing on screen the archer couldn't know. The numbers live in
`shared/ruleset.ts`; none of them touch PvP.

## Keeping it smooth (R5)

- **The lag guard** (H3) gives up Realistic first: when the game keeps
  missing its frame budget at the lowest dynamic resolution, the first step
  is *Look set to Painted*, before quality, crowds, shadows or resolution.
- **Very low** keeps a look's light and colour but drops the per-pixel
  surface detail.
- **Photo mode** has its own *Look* switch: shoot a scene in Ink, Painted or
  Realistic; your own look comes back when you leave photo mode.
- **Cutscenes** play in whatever look you chose (they use the same shaders).
- **No leaks:** the memory-leak run (`npm run test:leak`) switches through all
  three looks every cycle; the shaders are built once and reused, so the
  program count stays flat.

## Not in the preview yet

- **Faces** keep their stylised shape; eyes are flat colour. Real faces
  (eye shading and catchlights, lashes, brows, mouths that shape words) are
  the next step for characters, with an artist.
- **Clouds** keep their ink outlines; water, foliage and props that move
  (vehicles, animals) take the new light but not the surface detail.
- **WebGPU renderer:** the look's light, colour and ink settings apply; the
  sky, aerial perspective and tone mapping are WebGL only for now.
- **Speed:** the surface detail costs a few noise lookups per pixel. On
  graphics cards below the Realistic target (roughly an RTX 2060 / RX 6600)
  use Painted; the lag guard switches to it by itself if Realistic can't
  hold the frame rate.

## Tests

- `tests/look.test.ts`: the ink look is exactly the old one, the looks
  progress in order, the ramp only gets lighter, every land has a ground,
  snow only where it belongs.
- `tests/hdtextures.test.ts`: the pack picker chooses fitting, popular
  textures and skips the wrong kinds.
- Browser check 16: switches Ink → Painted → Realistic → Ink on a live game;
  the shaders build without errors, Realistic drops the ink lines, tone-maps,
  shows the real sky and turns the ground green, and Ink comes back exactly.
- `tests/graphics.test.ts`: one character shader per surface, the rim fading
  with the look. `tests/ruleset.test.ts`: Classic changes nothing, Story is
  gentler and Immersive harder in every number.
- Browser check 18: the skin, hair and cloth shaders build in Realistic;
  Story, Classic and Immersive change the damage a hit does, Immersive hides
  the minimap and stops regeneration.
