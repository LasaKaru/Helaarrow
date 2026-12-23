# The recorded audio (ElevenLabs)

Every sound effect, ambience bed and music track in the game, and the main
cast's voices, were generated with ElevenLabs. Each prompt is kept here, so
any sound can be made again or changed.

| What | Where | Count | Model |
| --- | --- | --- | --- |
| Sound effects | `public/sfx/el/*.ogg` | 81 files (62 sounds, some with 2–3 variants) | `eleven_text_to_sound_v3` |
| Ambience loops | `public/sfx/el/amb_*.ogg` | 15 beds, 20 s seamless loops | `eleven_text_to_sound_v3` |
| Music | `public/music/*.ogg` | 25 lands, 25 cities, 8 cues, 8 stingers | `eleven_music_v2_5` |
| Voices | `public/voice/en/*.ogg` | 369 lines, 26 speakers | `eleven_v4` |

- `catalogue.json` holds every prompt: `sfx` and `ambience` are
  `[name, prompt, seconds(, loop)]`, and `music` is `[id, prompt, seconds]`.
- `voices.json` gives each speaker's library voice, how many lines they
  have, and the delivery tag the lines were read with.

## How the game plays them

`shared/elaudio.ts` decides which file plays: the effect names, each land's
ambience bed, the mix for night, rain, towns and open water, and the track
for each music cue. `src/audio` plays them:

- **Effects** (`ElBank`, about 1.6 MB): these load in the background once
  sound starts. Every `GameAudio` sound plays its recording, with a little
  pitch variety and a random variant. Until a recording has loaded, the old
  synthesised sound plays instead.
- **Ambience:** each land has its own bed (meadow, jungle, tea hills,
  desert, high pass, snow, coast, river, forest, temple, or the blank
  Margin). It crossfades to the night bed after dark, to rain in a storm,
  and to a cobbled square or a bazaar inside a town. River or surf fades in
  near water. Beds load the first time they are needed, and a bed left
  silent for 45 s is released.
- **Music** (`MusicTracks`): one looping track per land, per city and per
  cue. The cues are title, night, combat, siege and war, boss, story,
  festival and stealth. A track streams in and crossfades over about 2 s;
  at most three stay decoded. While a track plays, the procedural score
  fades out, and it comes back wherever there is no track. With
  *Adaptive soundtrack* off, the old drums-only bed plays.
- **Stingers** (victory, defeat, banner, wave, level up, achievement,
  discovery, phase) load ahead of time and duck the track under them.
- **Voices:** the takes are ordinary files in `public/voice/en`, played
  like any other take. `npm run voice:check` measures them.

## Making them again

The generations ran through the ElevenLabs MCP connector. The raw MP3s were
then processed with the scripts here (Python 3 with numpy, plus ffmpeg):

```sh
python scripts/elevenlabs/process_sfx.py raw/ out/ scripts/elevenlabs/catalogue.json
python scripts/elevenlabs/process_music.py music-raw/ public/music scripts/elevenlabs/catalogue.json
python scripts/elevenlabs/split_voice.py take.mp3 chunks.json <index> public/voice/en
npm run voice:check
```

- **`process_sfx.py`** handles effects and ambience:
  - Effects: trims silence, adds a 10 ms fade-in and a 40 ms fade-out,
    peaks at −1 dBFS, keeps short effects mono, and encodes Vorbis q5.
  - Ambience: crossfades the tail into the head over 1.5 s so the loop has
    no seam, normalises to −20 LUFS in stereo, and encodes Vorbis q4.
- **`process_music.py`** handles music:
  - Loops get a 3 s equal-power crossfade of the tail into the head and
    are normalised to −19 LUFS.
  - Stingers get a short fade and are normalised to −17 LUFS.
  - Both are encoded as Opus 64 kbps.
- **`split_voice.py`** handles voices. Each speaker's lines were read in one
  take, with a pause between lines. The script cuts the take at its longest
  pauses into one clip per line, named by the line's id. It refuses a take
  whose cuts are ambiguous or whose speaking rate looks wrong. Clips are
  encoded as Opus 56 kbps at 48 kHz.

To change a sound, edit its prompt in `catalogue.json`, generate it again,
and run it through the same script under the same name: the game picks it
up as it is.
