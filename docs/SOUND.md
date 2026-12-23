# Sound (A1)

The game's music, sound effects and ambience are recordings made for it with ElevenLabs (see [Recorded score, effects and ambience](#recorded-score-effects-and-ambience)). Under them, every sound is also synthesised with the Web Audio API. The synthesis plays until a recording has loaded, fills in wherever there is no recording, and keeps the layers that follow the game moment to moment: wind, footsteps, crowds, birdsong calls and the draw of the bow. Voice lines are recorded takes (see [VOICES.md](VOICES.md)).

## Recorded score, effects and ambience

- **Effects:** 62 sounds in 81 files (`public/sfx/el/`). The bow, arrow hits, the musket, cannon, war drums and horns, every power (Ink Step, Winter Brush, Ink Vortex, Thunder Sigil, the crow swarm, the ink tether, the bloom), Yaksha growls, swings and deaths, the crow's wings and transformation, the pets, the animals, stealth tools, temple gongs and bells, wind chimes, the market calls, the jeep's engine (pitched with the revs), the title slam, the menus, pause, down, reborn and checkpoints. A sound picks a random variant and gets a little pitch variety each time it plays.
- **Ambience:** 15 seamless beds. Each land has its own bed (`ZONE_BED` in `shared/elaudio.ts`). It crossfades to the night bed after dark (the Margin, the snows and the high passes stay as they are), to snow in winter, and to rain in a storm. Inside a town it fades to a cobbled square or a bazaar. Near water, river or surf fades in. In caves the beds drop to a quarter, and under water they fall silent.
- **Music:** one track for each of the 25 lands and 25 cities, and one for each cue: the title, night, combat, siege and war, the boss, story, festival and stealth. A new track crossfades in over about 2 s. Eight stingers duck the track under them. The ending has its own 170 s theme (`cue_ending`). It plays once over the epilogue and the credits, whatever the cue (`GameAudio.setTheme`).
- **Fallback:** the procedural score below fades out while a track plays and comes back wherever there is none, or before a track has loaded. With *Adaptive soundtrack* off, the drums-only bed plays.

How it was made and how to make it again is in [scripts/elevenlabs/README.md](../scripts/elevenlabs/README.md).

## Each land's ambience

Each land has its own soundscape, defined in `LANDS` in `shared/soundscape.ts`:

| Land | By day | By night | Also |
| --- | --- | --- | --- |
| Bone Meadows | crows, larks, songbirds | owl, crickets | a thin wind |
| Lanka Highlands | koels, bulbuls, parakeets, doves, cicadas | nightjar, owl, crickets | frogs in the paddies |
| Atlas of Wonders | songbirds, doves, larks | owl, crickets | |
| Northern Highlands | curlews, crows, larks | owl | a hard moor wind |
| Yamato Province | the uguisu warbler, crows, cicadas | owl, bell crickets | frogs |
| Joseon Valley | magpies, doves, cicadas | owl, crickets | frogs in the rice |
| Anuradhapura | koels, parakeets, doves, cicadas | nightjar, owl, crickets | frogs by the tanks |
| The Silk Road | larks, doves | crickets | dry wind, sand underfoot |
| Angkor Jungle | hornbills, parakeets, koels, a wall of insects | nightjar, owl, jungle insects | frogs, leaves underfoot |
| The High Himalaya | choughs, crows | silence | a howling high wind, gravel underfoot |
| The Margin | nothing alive | silence | paper rustling in the wind |
| Bagan | doves, parakeets, cicadas | nightjar, crickets | warm dry wind |
| Ravana's Kingdom | peacocks, koels, hornbills | nightjar, owl, crickets | frogs |
| The Hill Country | koels, bulbuls, doves, cicadas | owl, nightjar, crickets | frogs by the lake |
| The Southern Shore | gulls, peacocks, koels, cicadas | nightjar, crickets | waves breaking on the shore, sand underfoot |

The ambience also responds to conditions:

- **Rain** quietens the birds and insects and brings the frogs out.
- **Winter** silences the insects.
- **Cities** muffle the countryside, and the crowd murmur takes over.
- **Lakes and rivers** lap quietly when you're near them.
- **Caves** shut out the sky, leaving only dripping water.
- **Wind** strength and brightness are set per land, and grow with gusts and storms.

## Your body

- **Footsteps** change with the ground: grass, dirt, stone, sand, snow, wood, gravel, leaves, paper or shallow water. Sprinting is louder and crouching is softer. Snow, gravel, sand and leaves crunch.
- **Landings** thump as hard as the drop, or splash when you land in water.
- **Flight:** wind rushes past your ears when you glide, fly as the crow or fall fast. It gets louder and brighter with speed.
- **Swimming:** strokes splash at the surface, and falling in makes a splash as big as the fall. Underwater, the world goes muffled under a low rumble with bubbles, and you gasp when you surface (harder if your breath ran low).

## Moments

- **Pause:** a soft paper sound and two quiet notes. The world stays audible but muffled behind the menu. Resuming plays the notes rising and lifts the muffle.
- **Going down ("wasted"):** a heavy toll, a falling chord like ink bleeding away, and a slow heartbeat, all heavily muffled.
- **Getting back up ("reborn"), by respawn or revive:** a rising shimmer and a bright chord, and the world comes back into focus.
- **Checkpoint:** a stamp of ink, then two temple-bell notes.

Going down and getting back up also show sound captions when the captions setting is on.

## Music

The adaptive score (`shared/music.ts`, `src/audio/Music.ts`) plays each land's own scale and moves between cues as the game changes. Exploring is now calmer: 74 bpm, sparser, with a warmer pad, and nights are quieter still. The score and distant birdsong ring in a soft generated hall (`hallImpulse` in `src/audio/Audio.ts`), so music and birdsong sound open rather than dry.

## Recorded layer (0.12)

Real recordings now sit under the synthesised sounds (`shared/samples.ts`, `src/audio/Samples.ts`). Synthesis keeps the variety and the character of each surface. The recordings add weight.

| Slot | Recording | Used for |
| --- | --- | --- |
| `step` | 8 footsteps cut from a walking recording | Every footstep, shaped to the ground: loud on stone and wood, low and muffled under grass, sand and snow, none in water |
| `land` | A landing thud | Landings, heavier and lower the further you fall |
| `impact` | A heavy impact, low-passed | The body of arrow hits, slams and hard landings |
| `wood` | A wooden crack | Arrows striking the world |
| `birds` | Birdsong (high-passed out of an outdoor bed) | A looping daytime bed in the open, under the synthesised calls; it fades at night, in rain, in cities and caves |
| `bow`, `arrowHit`, `whoosh`, `bodyFall` | Empty | Drop-in slots |

All shipped files are CC0 (Kenney's starter kits). `public/sfx/CREDITS.txt` lists where each came from. They are mono Opus files, about 300 KB together.

**Adding recordings:** put CC0 files in `public/sfx/` and list them in `public/sfx/extra.json`:

```json
{ "bow": ["bow-1.ogg", "bow-2.ogg"], "arrowHit": ["thunk-1.ogg"], "whoosh": ["swish-1.ogg"] }
```

They play as soon as they are listed, and the game never plays the same variant twice running. Only plain file names (`.ogg`, `.mp3` or `.wav`) in known slots are accepted.

## Code

- `shared/soundscape.ts` holds the pure rules: lands, ground surfaces, footstep recipes, the ambience mix and the muffle. They are tested in `tests/soundscape.test.ts`.
- `src/audio/Soundscape.ts` plays them: ambient beds and calls, flight wind, swimming and splashes.
- `src/audio/Audio.ts` holds the muffle filter, the hall reverb, footsteps and landings, and the moment sounds.
- `Game.updateSoundscape()` feeds the audio four times a second with the ground underfoot, nearby water, night, season and caves. Every frame it also passes your motion, pause, going down and getting back up.
