# The voice cast (ElevenLabs)

Make each voice **once** with **Voice Design** (Voices › Add a new voice › Voice Design: describe the
voice, generate three previews, keep the best and save it under the name below). Then every script
just names the voice. Do **not** clone a real person's voice without their written consent; Voice
Design voices are invented, so they are yours to use commercially on a paid plan.

## Which model

| Use | Model | Why |
| --- | --- | --- |
| Trailers, lore, anything acted | **Eleven v3** | Most expressive; understands audio tags like `[whispers]`, `[slowly]`, `[sighs]`, `[excited]`, `[laughs softly]` |
| Long reads (devlogs, podcasts), many takes that must match | **Multilingual v2** | Steadiest from take to take; ignores audio tags (remove them) |
| Quick drafts and timing checks | **Flash v2.5** | Fast and cheap; not for the final mix |

Tags are written in square brackets inside the text, exactly as in the scripts. If a tag is read out
loud, the model you picked does not support it: switch to v3 or delete the tag.

## Settings, as a starting point

| Voice | Stability | Similarity | Style | Speed | Speaker boost |
| --- | --- | --- | --- | --- | --- |
| The Scribe | 0.55 | 0.80 | 0.25 | 0.92 | on |
| Kumara | 0.45 | 0.80 | 0.35 | 1.00 | on |
| Mei | 0.40 | 0.75 | 0.45 | 1.03 | on |
| Elowen | 0.60 | 0.80 | 0.25 | 0.95 | on |
| Arun | 0.45 | 0.80 | 0.40 | 1.00 | on |
| The Red Quill | 0.50 | 0.85 | 0.40 | 0.88 | on |
| Warden | 0.70 | 0.85 | 0.20 | 0.85 | on |
| Announcer | 0.40 | 0.75 | 0.55 | 1.05 | on |
| Developer (devlogs) | your own voice, or "Developer" below at 0.65 / 0.80 / 0.10 / 1.0 | | | | |

On v3 the Stability slider has three steps: **Creative** (more emotion, less steady), **Natural**
(start here) and **Robust** (steadiest). Lower stability = more emotion and more variation between
takes; raise it if a voice drifts. Generate 2–3 takes of any line that matters and pick by ear.

## The voices (Voice Design prompts)

Copy the prompt into Voice Design. The "sample text" is what to type as the preview line.

### The Scribe (narrator, the game's storyteller)
> An old South Asian storyteller, male, in his sixties. Deep, warm, slightly husky baritone with a
> gentle Sri Lankan English accent. Speaks slowly and deliberately, like reading from an ancient scroll
> by lamplight. Calm authority, quiet wonder, never theatrical. Close, intimate microphone, dry room.

Sample text: *"Long ago, the scribes of Hela drew the world in ink... and the world was whole."*

The in-game narrator is a deep, slow storyteller too (the Scribe in `shared/casting.ts`). Keep this
voice for **all** narration so the marketing and the game feel like one world.

### Kumara (the Forest Ranger)
> A Sri Lankan man in his late twenties. Grounded, quiet confidence, a hunter who listens more than he
> talks. Mid-low voice, soft Sri Lankan English accent, a little breath in it, as if outdoors at dawn.

Sample: *"My grandfather tracked leopards by the bent grass. I track Yakshas."*

### Mei (the Girl from the Margin)
> A young East Asian woman, around twenty. Bright, curious, quick-witted, a little dry humour.
> Clear light voice with a neutral international English accent. Sounds like she is discovering
> everything for the first time.

Sample: *"I woke up on a blank page. Nobody here has ever seen clothes like mine."*

### Elowen (Elf of the Silver Wood)
> An ageless woman's voice, calm and melodic, unhurried. Soft British English accent. Ancient
> patience, a hint of sorrow, gentle but unbreakable. Slight airy shimmer, like speaking in a forest.

Sample: *"I watched the silver wood longer than your oldest temple has stood."*

### Arun (the Red Wanderer)
> A South Indian or Sri Lankan man in his thirties. Rough-edged, warm, a traveller's voice with a
> wry smile. Mid-range, slight gravel, South Asian English accent. Determined, carries a grief he
> does not show.

Sample: *"They burned my village. So I traded the blade for a longbow."*

### The Red Quill (the villain)
> A cold, elegant villain. Male, fifties. Smooth, precise, quietly menacing; never shouts. Lower
> register, slow, every word placed like a pen stroke. Neutral British accent, a dry, close voice.

Sample: *"Colour is a mistake. I am only... correcting the page."*

### Warden (boss voice, for growls and one-liners)
> A huge monstrous creature. Very deep, rumbling, guttural male voice, slow, with a stone-like
> resonance. Speaks in short, heavy phrases.

Sample: *"This land... is ink. And ink... is mine."*
Tip: for pure roars use the Sound Effects generator instead (`sound-effects.md`).

### Announcer (Steam sales, launch, events)
> An energetic trailer announcer, male or female, thirties. Punchy, clear, upbeat, a smile in the
> voice. Neutral American English. Short bursts, big emphasis on key words.

Sample: *"One hundred levels. Twenty-five lands. Wishlist Helarrow now."*

### Developer (optional, for devlogs if you don't record yourself)
> A friendly young Sri Lankan game developer, relaxed and honest, explaining things to friends.
> Natural pace, light accent, conversational, a little excited about details.

Better still: record the devlogs in your own voice (or make an **Instant/Professional Voice Clone
of yourself** from 1–30 minutes of clean recordings) so the devlogs sound like you.

## Other languages

Make the Sinhala, Tamil, Hindi or Japanese version of a video with **Dubbing** (upload the
finished English video, pick the language, keep "voice cloning" on so the Scribe keeps his voice),
or generate the translated lines directly with v3 / Multilingual v2 using the same voice. Check that
the language is in the model's list before you plan a post in it, and have a native speaker
listen once before posting.
