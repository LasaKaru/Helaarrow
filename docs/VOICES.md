# Voices (V1)

The title intro and every cinematic line are spoken by natural-sounding neural voices.

- **The intro:** the Scribe reads each caption in a deep, slow storyteller's voice. When the title slams in, he says the tagline ("Draw the line. Loose the arrow. Become the crow.").
- **Story cutscenes:** each character has their own voice, the same in every scene. The 269 lines across 77 chapters are all voiced.
- **Mission briefings and thanks:** about 514 lines, each in the voice of the quest-giver who says it.
- **"Previously…" recaps:** the Scribe again.
- **Duels:** Lord Ashgrave, Morwen and Minister Gwak speak their opening taunt and each phase line.
- **Barks:** Yaksha shouts, townsfolk and allies. These play the take when there is one, and the speech synthesiser otherwise.

## How it plays

- A line plays its take for the player's language when one exists. Otherwise it plays the English take under translated subtitles.
- Only when a line has no take at all does the old speech synthesiser speak it. The intro never falls back to the synthesiser: it shows captions only.
- A shot waits for its voice. If a take is longer than its slot in the cutscene, the shot slows down (to no less than a third of normal speed) so the line finishes with a breath to spare. Intro shots hold the camera on its last pose until the Scribe has finished.
- The music dips under every spoken line and comes back afterwards.
- Takes are fetched as soon as a cutscene or the intro starts, so a line never starts late.
- Subtitles, the speaker's ink name plate and lip movement work as before. The mouth follows the take's real loudness.

## How the takes are made

### The main cast (ElevenLabs)

The story's core cast was voiced with ElevenLabs (`eleven_v4`): 369 lines from 26 speakers, 146 of which had no take before. The speakers are the Scribe, Archivist Rhea, Lord Ashgrave, Morwen and Minister Gwak, the Warden barks, Akane, and every hero (Tomoe, Seo-yeon, Isla, Edmund, Leela, Ada, Chenda, Aigerim, Karma, Lan Ying, Vasilisa, Jaci, Ulrich, Kaya, Janosik, Aurore, Citlali, Mai and Kiya).

Each voice was matched to the character's land and sex. This also fixed eight heroines who had been given a man's voice. The voices and delivery tags are in `scripts/elevenlabs/voices.json`, and the pipeline is in `scripts/elevenlabs/README.md`.

`voice:jobs` lists only lines without a take, so regenerating with Kokoro never replaces these takes unless you pass `--all`.

### Everyone else (Kokoro)


The takes are made offline with **[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)**, an open text-to-speech model under the Apache-2.0 licence, together with its voice pack (also Apache-2.0). The game never runs a voice model; it only plays the Ogg Opus files in `public/voice/en/`.

| Who | Voice |
| --- | --- |
| The Scribe (narrator) | `am_michael` blended with `am_onyx` (the deepest Kokoro voice), at 0.9 speed, pitched down 1 semitone |
| Old Scribe Piyal | `bm_george` + `am_onyx`, slow |
| Archivist Rhea | `bf_emma` |
| Lord Ashgrave | `am_onyx` + `bm_george`, pitched down 2 semitones |
| Wardens and demons (Maha Kola, Mahasona…) | `am_onyx`, slowed, pitched down 3.5 semitones |
| Morwen, Lady Hester Vane, the Salt Witch | British and whispery women's voices, pitched down slightly |
| Everyone else | a man's or woman's voice from a pool of the best-sounding Kokoro voices, picked by name; elders speak slower and lower |

Pitch shifts keep the formants (ffmpeg's `rubberband` filter), so deep voices still sound human rather than slowed down.

The casting is in `shared/casting.ts`. The sex of each speaker comes from `speakerGender` in `shared/voices.ts`, which reads names, titles and roles ("Grandmother", "Shrine Maiden", "Daw", "the Fisherwoman"…).

### Regenerating

You need Python 3.10+, `pip install kokoro-onnx soundfile numpy`, and ffmpeg with libopus and rubberband. Use the Kokoro model and voices: `kokoro-v1.0.onnx` (or the int8 `model_quantized.onnx`) and `voices-v1.0.bin`, from the kokoro-onnx releases.

```sh
npm run voice:jobs > jobs.json          # lines without a take, each with its cast voice
python scripts/voice-gen.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin \
    --jobs jobs.json --out public/voice/en            # add --shard 0/2 and 1/2 to run two at once
npm run voice:check                     # measures the takes, writes manifest.json, reports coverage
```

- `voice:jobs` lists only the lines without a take. Add `--all` to list every line.
- An edited line gets a new id. Generate its take, then delete the stale file that `voice:check` reports.
- The whole script takes about an hour on a 4-core CPU. It comes to about 17 MB of Opus at 24 kbps.

### Human actors (Phase 9)

The neural voices are a placeholder for actors, and the pipeline is built so
actors can replace them line by line:

```bash
npx tsx scripts/casting-call.mjs     # voice/casting/casting-call.md and voice/casting/roles/<role>.md
```

- **The casting call** (`voice/casting/casting-call.md`, committed): every
  role with its line count, running time and direction in plain words
  (from its neural casting: "elder, unhurried, a little low"), the bark sets,
  audition sides (each main role's three longest lines) and the delivery
  specification. 287 speaking roles and 8 bark sets, about 124 minutes of
  audio; the Scribe alone is about 20 minutes. One actor can voice several
  small roles.
- **A booklet per role** (`voice/casting/roles/`, regenerated, not
  committed): the direction, then every line in story order with its file
  name, where it is heard and its time limit.
- **Delivery:** one WAV per line named by its id (`v1a2b3c4d.wav`), 48 kHz,
  24-bit, mono, dry, peaks under −3 dBFS. Convert to Ogg Opus and drop it
  into `public/voice/<lang>/`; `npm run voice:check` measures it and updates
  the manifest, and the game plays it instead of the generated take.
- Translations: the same ids work in every language, so a Japanese actor's
  take goes into `public/voice/ja/`. `npm run voice:script` writes the
  translated script sheets per language (`voice/script/<lang>.csv`).

## Steam

Steam asks about AI-generated content in the Content Survey (Steamworks › your app › Edit Store Page › Content Survey › AI Generated Content).

- Declare **pre-generated** content: "voice-over for dialogue and narration, generated during development with an open text-to-speech model (Kokoro-82M) and reviewed by the developer".
- Nothing is generated while the game runs, so there is no live-generated AI content to declare.
