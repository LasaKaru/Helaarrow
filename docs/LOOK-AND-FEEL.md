# Look and feel (0.12.0)

Five upgrades to how the game looks, moves, hits and sounds.

## P1 · Recorded motion on our own rig (`src/characters/Clips.ts`, `src/characters/Humanoid.ts`)

Heroes and Yakshas now move on authored animation clips instead of purely code-driven poses.

**The clips:**
- They come from Quaternius's CC0 animated characters (`adventurer.glb` for people, `demon.glb` for Yakshas).
- `scripts/anim-bake.mjs` bakes them into `public/anim/clips.json` (146 KB). It loads each model in a headless browser and samples 30 frames a second. Each frame records:
  - where the hips sit, and how the hips, chest and head are turned;
  - where the feet, knees, hands and elbows are.
- To rebake: `node scripts/anim-bake.mjs <folder with adventurer.glb and demon.glb>`.

**The two sets:**

| Set | Used by | Clips |
| --- | --- | --- |
| `human` | Heroes, townsfolk, allies, NPCs | idle, walk, run, run back, run left, run right, hit ×2, death, roll, punch, kick, slash, wave, interact |
| `ogre` | Yakshas | idle, walk, run, hit, death, punch, weapon, land |

**How they drive the rig.** Clips are applied as changes from each set's rest pose, through the rig's own IK:
- Every customised body keeps its height, proportions and stance.
- Feet still land on the real ground.
- The stride is scaled to the speed you move at, so feet don't slide.
- The hips never rise higher than the legs can reach.

**What plays:**
- **Moving:** walk and run blend by speed. Strafing and backing off blend in the sideways and backward runs.
- **Hit reactions:** a hit clip overlays the upper body. It twists away from the side the blow came from.
- **Deaths:** an authored death clip, turned so the body falls away from the killing blow. See P2 for the other kinds.
- **Still procedural:** aiming, climbing, gliding, rolling, emotes and sitting keep their code-driven poses.

**Heads and feet:**
- **Heads turn** toward what matters, within what a neck can do:
  - the player looks at the nearest Yaksha within 16 m;
  - Yakshas watch whoever they are after;
  - villagers and regulars glance at the player passing close.
- **Feet** tilt to lie along the slope they stand on (close up only).

Bodies animate procedurally until the clips have loaded, so nothing waits on them.

**First person.** The authored motion moves the head a lot, so the first-person view handles it separately:
- The eye follows the head smoothed, relative to the body. Crouching, climbing and rolling still move the view, but the walk's bob and sway are filtered out (about 3.5 cm of bob remains, plus the camera's own optional head bob).
- Your own head never turns toward enemies or flinches the view.
- The bow comes into view only while you aim. It is held out to the left, lower and canted, so it frames the shot instead of blocking the reticle. The drawing hand, which sits at your cheek, is hidden while you draw.
- Grass blades within about 2 m of a low camera fade out, so nothing sweeps across the lens.

### Mocap import (Phase 9)

Recorded motion (a mocap session, Mixamo, a motion library) bakes onto the
same rig the same way, replacing or adding clips by name:

```bash
node scripts/anim-bake.mjs --manifest mocap/mocap.json
```

```json
{ "sets": { "human": { "file": "session-01.glb", "source": "Studio X, 2027", "clips": { "walk": "Walk_Loop", "death": "Take 012", "bowDraw": "Take 019" } } } }
```

- **Skeletons:** the baker finds the joints it needs by name in Quaternius,
  Mixamo (`mixamorig:LeftForeArm`), Unreal / Rokoko / MetaHuman
  (`lowerarm_l`), Blender Rigify (`DEF-forearm.L`) and generic BVH
  skeletons (`LeftElbow`), ignoring case, separators and namespaces
  (`shared/rignames.ts`). A skeleton it can't read is reported with the
  joints it is missing.
- **Files:** glTF (`.glb`/`.gltf`). Convert FBX and BVH in Blender (*File ›
  Import*, then *Export › glTF 2.0*, animations on).
- **Limb ends** come from the wrist and ankle joints when the skeleton has
  them, so proportions don't matter.
- **Root motion** (a walk that travels forward) is taken out, since the game
  moves characters itself.
- **Merging:** the clips the manifest names replace those of the same name
  (or are added); every other clip stays as baked before. The sources are
  listed under `mocap` in `public/anim/clips.json`.
- A new clip name is baked and loaded with the others; making the game play
  it (a bow draw, a new emote) is a line in `src/characters/Clips.ts`.

## P2 · Combat feel (`shared/feel.ts`)

**Each weapon lands in its own way.** Each has its own hit freeze, camera kick, shake and rumble pattern:

| Weapon | Feel |
| --- | --- |
| Bow | Sharp and light: a crisp tick |
| Kastane | Quick cuts, a bright double tap |
| Katana | A clean, slightly longer bite |
| Vel | A thrust that drives in, felt deep |
| Woldo | A heavy sweep |
| Gada | The heaviest thud in the game |
| Chakram | A spinning buzz (four quick pulses) |
| Shuriken | Tiny, rapid ticks |

**Kicks and freezes:**
- Heavy hits, kills and headshots hold the freeze a beat longer, up to 0.2 s at most.
- The camera follows slashes sideways and dips on overheads and slams.
- When you are hit, the camera is knocked away from the blow.

**Varied deaths.** The killing blow decides how a Yaksha dies:

| Death | When |
| --- | --- |
| Snap | A headshot: the head whips back as it topples |
| Launch | An overkill or a blast: thrown up and back |
| Authored clip | Half of other deaths |
| Crumple | Sinks to its knees, then pitches forward |
| Topple | The classic fall |

A Yaksha pinned to a wall (D3) stays pinned.

**Arrows quiver** about their buried tips when they stick in a body, a wall or the ground. Stronger shots quiver harder.

## P3 · Lighting (`shared/grade.ts`, `src/render/InkPost.ts`)

All of this runs inside the existing ink post pass, so it costs no extra scene renders.

**A colour grade for each land.** Each grade sets a lift (shadow tint), gain (light tint), contrast and saturation:
- the Himalaya reads cold and pale;
- the Silk Road hot and hard;
- Angkor humid and teal;
- Ravana's Kingdom crimson and deep;
- the Margin almost colourless, like the paper itself.

The grade eases in when you change land and softens at night.

**Valley fog:**
- It lies in the low ground around you. Every 2 seconds the game surveys the terrain around the player and fills the lowest quarter plus a few metres, so it finds the valleys of any land. On a hilltop you look down on it.
- It is thickest at dawn and dusk and is cleared by dust storms. There is none in caves.
- Kandy, Bagan and the Northern Highlands are mistiest; the Silk Road barely has any.

**Water:**
- Sun glitter on the ripples.
- Reflections are rippled and fade out at the screen's edge instead of cutting off.

**Soft shadowing (SSAO)** now runs from Medium quality up (it was High and Ultra only). Sun shafts were already in (I9).

Settings › Graphics › Light effects turns the grade and fog off along with the other light effects.

## P4 · Close-up detail (`shared/ground.ts`, `src/render/Grass.ts`, `src/render/Materials.ts`)

**Ground decals:**
- Moss patches, cracks in dry earth and ink stains lie on the terrain around you. Medium, High and Ultra draw 220, 380 and 560; Low draws none.
- Each land has its own mix: Angkor and Kandy are mossy, the Silk Road and Anuradhapura cracked, and the Margin spattered with ink.
- Cracks only appear on bare ground.

**Weathering on buildings and props:**
- Moss grows on what faces the sky. In the Himalaya it is snow instead.
- Grime streaks down walls, with small chips of wear.
- It is worked out in world space, so it never slides.
- Things that move (vehicles, animals, pets, parades, loot, arrows, capes and characters) stay clean.
- It is off on Low quality.

**Denser grass near you.** An extra layer of short grass grows around the player and thins out by about 13 m (5,000 / 9,000 / 14,000 blades on Medium / High / Ultra).

## P5 · Recorded sounds (`shared/samples.ts`, `src/audio/Samples.ts`)

CC0 recordings of footsteps, landings, impacts, a wooden knock and birdsong now play under the synthesised sounds. Empty drop-in slots take more recordings, such as bows, arrow hits and swishes. See [SOUND.md](SOUND.md#recorded-layer-012) and `public/sfx/CREDITS.txt`.

The Credits screen now lists Quaternius (character motion), Kenney (recorded sounds) and Kokoro-82M (voices).

## Tests

- **Unit tests:**
  - `tests/clips.test.ts`: clip sampling, blending and a body driven through a walk, a hit and a death.
  - `tests/combatfeel.test.ts`: weapon feel, kicks, deaths, the quiver and rumble patterns.
  - `tests/grade.test.ts`: grades and valley fog.
  - `tests/detail.test.ts`: decal mixes and weathering.
  - `tests/samples.test.ts`: the shipped files, drop-ins, variants and step shaping.
- **Browser suite (`npm run test:browser`):**
  - heroes and Yakshas move on clips, the hero's head turns toward them, and deaths vary (clip, crumple, snap, topple);
  - the recordings decode and play, and the birdsong loops.
