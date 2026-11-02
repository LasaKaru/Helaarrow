# Sound (A1)

All of the game's sound is synthesised with the Web Audio API, apart from the recorded voice lines (see [VOICES.md](VOICES.md)). The game ships no sound-effect or music files. Because each sound is built as it plays, it is a little different every time, and it can follow what the game is doing.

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

## Code

- `shared/soundscape.ts` holds the pure rules: lands, ground surfaces, footstep recipes, the ambience mix and the muffle. They are tested in `tests/soundscape.test.ts`.
- `src/audio/Soundscape.ts` plays them: ambient beds and calls, flight wind, swimming and splashes.
- `src/audio/Audio.ts` holds the muffle filter, the hall reverb, footsteps and landings, and the moment sounds.
- `Game.updateSoundscape()` feeds the audio four times a second with the ground underfoot, nearby water, night, season and caves. Every frame it also passes your motion, pause, going down and getting back up.
