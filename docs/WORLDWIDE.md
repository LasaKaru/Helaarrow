# Players worldwide (Phase 6)

HELARROW is played everywhere: on Steam the biggest groups of players are in
the United States, China, Russia, Brazil, Germany, the United Kingdom,
France, Canada, Poland and Turkey, with Japan and Korea close behind. This
phase makes the game feel at home in all of them.

| | What | Where |
|---|---|---|
| W1 | Cutscenes voiced in eight more languages, and a Voice language setting | `shared/casting.ts`, `scripts/voice.mjs`, `scripts/voice-gen.py`, `public/voice/<lang>/` |
| W3 | Ten festivals of the wider world on their real dates, every event translated | `shared/liveEvents.ts`, `src/ui/EventsPanel.ts` |
| W4 | Online play by region, regional servers, couch co-op and Remote Play Together | `shared/regions.ts`, `src/net/Servers.ts`, `server/rooms.ts`, `src/game/Allies.ts` |
| W5 | A Very low preset for older PCs, and voice packs as Steam language depots | `src/game/Settings.ts`, `shared/gpuTier.ts`, `shared/lagguard.ts`, `scripts/steampipe.mjs` |

## W1 · Voices in more languages

Every cutscene line (intro, story, briefings, recaps, Warden and villain
lines, the endings) was voiced only in English. The same open speech model
(Kokoro-82M, Apache-2.0) now voices the translations in the eight game
languages it speaks:

| Language | Voices |
|---|---|
| Chinese (Simplified and Traditional) | 4 men, 4 women (Mandarin) |
| Japanese | 1 man, 4 women |
| Spanish | 2 men, 1 woman |
| French | 1 woman (men use the English men’s voices with French pronunciation) |
| Italian | 1 man, 1 woman |
| Brazilian Portuguese | 2 men, 1 woman |
| Hindi | 2 men, 2 women |

Each character keeps their English casting: sex, age, pace and pitch (the
narrator and the villains stay deep). Where a language has only a voice or
two, each speaker's native voice is blended with a little of their English
voice, so a cast of dozens still sounds like different people while the
native voice carries the accent. Chinese and Japanese are phonemised with
misaki (what Kokoro was trained with); the others with espeak-ng.

**Settings › Audio › Voice language:** *Your language* plays your language's
recordings where they exist and English where a line or language is not
voiced; *English* always plays English. Generic barks (Yaksha snarls,
townsfolk calls) stay English.

**Not voiced yet: Russian, German, Polish and Korean.** Kokoro does not speak
them, and the open voices available for them are a single speaker each (one
voice for a whole cast) at a lower quality, or with an unclear licence
(Russian), or missing (Korean). They keep English voices under translated
subtitles until they are cast with human actors (Phase 9) or a suitable
open voice appears. Turkish, Ukrainian, Vietnamese, Thai, Sinhala and Tamil
are in the same position.

The endings (D4) had never been translated: their titles, narration and
afterwords now are, in all 18 languages.

**Making the takes** (offline, once per change to the script):

```bash
pip install kokoro-onnx soundfile "misaki[ja,zh]"     # in a virtualenv
npx tsx scripts/voice.mjs jobs --lang ja > jobs-ja.json
python scripts/voice-gen.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin \
  --jobs jobs-ja.json --out public/voice/ja --shard 0/4 --threads 1   # run shards 0..3 side by side
npx tsx scripts/voice.mjs check                         # writes each language's manifest
```

Lines without a translation are left out (the game plays the English take).
A line whose English text changes gets a new id, so its old takes are
reported as out of date by `check`.

## W3 · Festivals of the wider world

Ten events join the twelve from L1, each with three limited-time
challenges, a community goal and a seal. Dates come from the real calendar:

| Event | When | Where it is celebrated |
|---|---|---|
| Chūn Jié — the Spring Festival | Chinese New Year's eve to the Lantern Festival (new moon, 17 days) | All of Hela |
| Zhōngqiū — the Mid-Autumn Festival | The harvest full moon (same night as Chuseok) | All of Hela |
| Maslenitsa — Butter Week | The week before Orthodox Lent (Orthodox Easter − 55 to − 49) | All of Hela |
| Kupala Night | 21–24 June | All of Hela |
| Carnaval | Friday before to Ash Wednesday (Western Easter − 51 to − 46) | All of Hela |
| Festa Junina | 22–29 June (São João and São Pedro) | All of Hela |
| The Winter Markets | 27 November – 19 December | All of Hela |
| All Hallows & Día de Muertos | 29 October – 2 November | All of Hela |
| Hıdrellez | 4–6 May | All of Hela |
| Bonfire Night | 4–6 November | Northern Highlands |

Western and Orthodox Easter are computed (`westernEaster`, `orthodoxEaster`),
like the moon for the lunar festivals, so the calendar never needs
updating. Festivals whose country has no land of its own yet are kept in
every land ("All of Hela"); the new lands of Phase 8 will give them a home.

Every event's name, story, challenges, community goal and seal is now
translated into all 18 languages (the numbered challenges through templates
such as "Banish {0} Yakshas in {1}"), and the events panel, toasts and banner
translate piece by piece. A test checks that every event string resolves in
every language.

## W4 · Online play for every region

### Regions and matchmaking

Twelve regions (North America east and west, South America, Western and
Eastern Europe, Russia & Central Asia, Middle East & Africa, South Asia,
Southeast Asia, China, East Asia, Oceania). The player's region is guessed
from the device's time zone (no location lookup, no network call) and can be
set in **Settings › Audio › Online region**.

Rooms carry the host's region and interface language. **Quick match** picks
a public room of the mode with space: the same region first, then a
neighbouring one, then anywhere; among those, one whose host shares your
language; then the fullest. The room list shows each room's region and
language.

### Regional servers

A build can list game servers in several regions:

```bash
VITE_GAME_SERVERS='[{"region":"eu-west","url":"https://eu.example.com"},{"region":"sa","url":"https://br.example.com"},{"region":"ea","url":"https://jp.example.com"}]' npm run build
```

Before a public game the client times `GET /api/ping` on each (2.5 s at most,
cached for ten minutes) and hosts, joins and lists rooms on the fastest,
falling back to the one nearest the player's region. Without a list
(self-hosting, the desktop build's built-in server) everything stays on the
page's own server, as before. Invite links name the server
(`?join=CODE&srv=…`); only servers in the build's list are trusted.

Each server says where it is with `REGION=eu-west` (see `/api/ping`).
`/api/ping`, `/api/rooms` and `/api/match` answer cross-origin, so a web build
hosted elsewhere can use them.

Steam friends need none of this: **Host and invite Steam friends** (L1)
carries the game over Steam's relay network, which works worldwide,
including in mainland China.

### Hosting reachable from China

- Steam relay co-op works without a server.
- For public rooms, a server in Hong Kong, Tokyo or Singapore gives mainland
  players a usable ping without a licence; list it with region `ea` or
  `sea`.
- A server inside mainland China (region `cn`) needs a Chinese cloud
  provider and an ICP filing for its domain. Leaderboards, photos,
  community goals and telemetry live on the same server, so mainland players
  reach all of them through it.
- The game itself loads no third-party scripts or fonts from outside its own
  server, so nothing is blocked at start-up.

### Couch co-op and Steam Remote Play Together

A second player can join on another controller: **Pause › Add Player 2
(second controller)**, then press A on that controller. Player 2 plays your
companion archer (a recruited ally, else the land's ally): left stick to
move (relative to the shared camera), right stick to turn, RT to draw and
loose on release (soft aim at the Yaksha in front), Y or LB for the ally's
ability, X held next to a fallen Player 1 to pull them up. Player 2 stays
within 26 m of Player 1 (they share one screen). Player 1's input never reads
Player 2's controller. Remove Player 2 from the pause menu, or unplug the
controller. Couch co-op works in solo play (not online, not in the map editor
or the tutorial).

**Steam Remote Play Together** streams the game to a friend whose controller
then counts as a second local one, so the same "Add Player 2" brings them in
from anywhere. To offer it, mark the game in Steamworks under **Store page ›
Basic info › Features** as supporting *Shared/Split Screen Co-op* and
*Remote Play Together*.

## W5 · Older PCs and a smaller download

Many players worldwide (internet cafés, older laptops, the most common
integrated graphics) can't hold Low. **Very low** sits under it: sparse
grass and no far grass, no pebbles, flowers or ground wear, no character
shadows, smaller shadow maps, shorter draw distances, simpler characters at
range, a quarter of the city crowd and traffic, no light shafts, AO or water
reflections, and fewer lamp lights.

- **Chosen automatically** for software rendering and for genuinely old
  graphics (Intel HD before the UHD/Iris generation, older Radeon APUs and
  Vega 3–8, GeForce GT 7xx and older, old Mali/PowerVR/Adreno 5xx phones),
  with a slightly smaller render scale and shadows off. Common laptop chips
  (Intel UHD 620, GTX 750 Ti, Adreno 650) stay on Low.
- **The lag guard** (H3) can now step down to Very low, after crowds,
  shadows and weather have gone and before resolution.
- Settings › Graphics lists it as *Very low*.

**Smaller download on Steam.** The voice packs are now unpacked beside the
app archive (`resources/app.asar.unpacked/web/voice/<lang>`), so each can
ship as a Steam **language depot**: players download only their language's
voices instead of all nine (see docs/STEAM-PUBLISHING.md, *Voice packs as
language depots*). A missing pack falls back to English voices.
