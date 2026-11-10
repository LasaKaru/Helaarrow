# Players worldwide (Phase 6)

HELARROW is played everywhere: on Steam the biggest groups of players are in
the United States, China, Russia, Brazil, Germany, the United Kingdom,
France, Canada, Poland and Turkey, with Japan and Korea close behind. This
phase makes the game feel at home in all of them.

| | What | Where |
|---|---|---|
| W1 | Cutscenes voiced in eight more languages, and a Voice language setting | `shared/casting.ts`, `scripts/voice.mjs`, `scripts/voice-gen.py`, `public/voice/<lang>/` |
| W2 | Latin American Spanish, its own language with its own voice accent | `src/i18n/es-419.ts`, `BASE_LANG` in `src/i18n/index.ts` |
| W3 | Ten festivals of the wider world on their real dates, every event translated | `shared/liveEvents.ts`, `src/ui/EventsPanel.ts` |
| W4 | Online play by region, regional servers, couch co-op and Remote Play Together | `shared/regions.ts`, `src/net/Servers.ts`, `server/rooms.ts`, `src/game/Allies.ts` |
| W5 | A Very low preset for older PCs, and voice packs as Steam language depots | `src/game/Settings.ts`, `shared/gpuTier.ts`, `shared/lagguard.ts`, `scripts/steampipe.mjs` |
| W6 | Steam game recording markers, the store page in 17 languages, a trading card set, a Next Fest demo plan | `shared/timeline.ts`, `desktop/timeline.cjs`, `desktop/steam/store-text/`, `shared/tradingcards.ts` |
| W7 | Age ratings and regional pricing, prepared | docs/RATINGS-AND-PRICING.md |

## W1 · Voices in more languages

Every cutscene line (intro, story, briefings, recaps, Warden and villain
lines, the endings) was voiced only in English. The same open speech model
(Kokoro-82M, Apache-2.0) now voices the translations in the nine game
languages it speaks (counting Latin American Spanish):

| Language | Voices |
|---|---|
| Chinese (Simplified and Traditional) | 4 men, 4 women (Mandarin) |
| Japanese | 1 man, 4 women |
| Spanish | 2 men, 1 woman |
| Spanish (Latin America, W2) | the same voices with the Latin American accent |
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

## W2 · Latin American Spanish

Most Spanish-speaking players are in Latin America, and Spain's Spanish
reads foreign to them in a few telling places. **Español (Latinoamérica)**
is now its own language in Settings, picked automatically for every
Spanish browser or system outside Spain (`es-MX`, `es-AR`, `es-419`…);
Spain keeps **Español (España)**.

- **The text** is Spain's Spanish with what differs in Latin America:
  *presiona* for *pulsa*, *control* for *mando*, *mouse* for *ratón*,
  *manejar* for *conducir*, and *ustedes* for *vosotros* (the villain's
  "Desvaneceos… Pudríos…" becomes "Desvanézcanse… Púdranse…"). The variant's
  files hold only those changes (41 strings); everything else comes from
  the Spanish files (`BASE_LANG` in `src/i18n/index.ts`), so a fix to the
  Spanish text reaches both.
- **The voices** use the same Spanish voices read with espeak-ng's Latin
  American accent: *gracias* and *cielo* with an *s* (seseo), not the
  Castilian *θ*. Until its own takes are made, Latin American players hear
  the Spanish takes, then English (`clipLangs` in `src/audio/Voice.ts`).
  It ships as its own Steam language depot (`voiceDepots` › `es-419`).
- **The store page** has its own text for Steam's *Spanish – Latin
  America* (`desktop/steam/store-text/es-419.json`).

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
every land ("All of Hela"); the new lands of Phase 8 give them a home (the Spring and Mid-Autumn festivals now live in the Middle Kingdom, Maslenitsa and Kupala Night in the Birch Kingdom, the Festa Junina in the Green Sea, the Winter Markets in the Rhineland, Hıdrellez in Anatolia; Carnaval stays in every land).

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

## W6 · More of Steam

### Game recording markers

Steam records games in the background (Shift+Tab › **Recordings**, Steam
client 2024 and later). HELARROW marks its big moments on that timeline, so a
player can jump straight to them and clip them:

| Moment | Marker | Clip suggestion |
|---|---|---|
| A Warden or the colossus falls | crown | featured (20 s) |
| An ending | trophy | featured (30 s) |
| A chapter finished | trophy | standard |
| An achievement | achievement | standard |
| A banner reclaimed | flag | standard |
| Downed | death | standard |
| A mission finished, a siege wave | marker / combat | marker only |

The timeline's colour bar shows playing, cutscenes, menus and loading, and
its description shows the mode and land ("Campaign · Kandy"). A burst of the
same moment (a run of banners) becomes one marker, and at most twelve
markers a minute are sent, but a Warden or an ending is never dropped
(`shared/timeline.ts`).

steamworks.js has no timeline calls, so the desktop shell calls Steam's own
library through koffi (`desktop/timeline.cjs`, ISteamTimeline v001, the same
way photo mode adds screenshots). Without Steam, or with a Steam library
older than SDK 1.60, nothing happens. Nothing to set up in Steamworks.

### The store page in 17 languages

`desktop/steam/store-text/<lang>.json` holds the short description, the
*About this game* text and the feature list in every Steam store language
the game supports (English, German, French, Italian, Spanish of Spain and of Latin America, Brazilian
Portuguese, Polish, Russian, Ukrainian, Turkish, Japanese, Korean,
Simplified and Traditional Chinese, Thai, Vietnamese).

```bash
node scripts/store-text.mjs            # checks every language (Steam's 300-character limit, nothing missing)
node scripts/store-text.mjs ja         # prints the Japanese text in Steam's markup, ready to paste
node scripts/store-text.mjs --out build/store-text   # one .txt per language
```

Paste each into Steamworks › **Edit Store Page** › Description, in that
language's tab. The store also shows screenshots per language: the
in-game shots are language-free, so the same set works everywhere. A
localized trailer only needs translated subtitles (the trailer capture mode
plays the game in any language, `?lang=ja`).

### Trading cards

Steam decides when a game may have trading cards (from its sales and
players, not a form), and then asks for the art. The set is ready:

| Piece | How many | Size | What |
|---|---|---|---|
| Cards | 8 | 1920×1080 and 206×184 | A hero at full draw before a landmark of their land, name and title on a paper strip |
| Profile backgrounds | 4 | 1920×1080 | Sigiriya, Kyōhana, the Bayon, the Great Chorten |
| Emoticons | 6 | 54×54 and 18×18 | :helabow: :helabanner: :helalotus: :helabrush: :helaelephant: :helamask: |
| Badges | 5 levels and a foil | 80×80 | The Blue Banner seal gaining a ring per level; the foil in gold |

```bash
npm run steam:cards                     # renders all of it into desktop/steam/cards/ (a few minutes)
```

When Steamworks shows **Community › Trading Cards** for the app, upload the
pictures there; the names come from `shared/tradingcards.ts`.

### Steam Next Fest and the demo

The demo build already exists (F50: the first two lands, the story to the
end of Act II, then an end card): `npm run build:demo`, then
`npm run desktop:prepare:demo`. For a Next Fest:

1. Steamworks › your app › **Demo** › create the demo app (its own App ID),
   with its own depots. Put them under `"demo"` in
   `desktop/steam/steampipe.json` and upload with **Actions › Steam upload**,
   *app* = `demo` (it builds the demo itself), or
   `node scripts/steampipe.mjs --app demo …` (docs/STEAM-PUBLISHING.md).
2. Register for the next Next Fest on the Steamworks events page (sign-up
   closes about six weeks before; the demo must pass review before the
   festival). The store page must be Coming Soon.
3. During the festival: the store text above, a livestream (the trailer
   capture mode or a play session), and the live event calendar shows
   whatever festival falls in that week.
4. Saves carry over: the demo and the full game share the save format, and
   Steam Cloud for the demo can use the same file names if you want progress
   to carry over (Steamworks › Demo › Cloud).

## Phase 8 · New lands for players around the world

The campaign so far lives mostly in Sri Lanka, Japan, Korea and the British
Isles. Phase 8 adds a land for each of the biggest Steam audiences that does
not have one yet, one at a time, each as a full act: terrain (CPU and GLSL,
checked for parity in the browser suite), a secret city, three villages,
ten missions, a Warden, a champion, bounties, camps, lore pages, codex
entries, a gear set, music, a festival home and every string translated
into all 18 languages.

| Land | Act | Status |
|---|---|---|
| **The Middle Kingdom** (ancient China) | XIII · four chapters, levels 58–61 | ✅ |
| **The Birch Kingdom** (the Slavic forest, old Rus’) | XIV · four chapters, levels 62–65 | ✅ |
| **The Green Sea** (the Amazon) | XV · four chapters, levels 66–69 | ✅ |
| **The Rhineland** (the Rhine and the Black Forest) | XVI · four chapters, levels 70–73 | ✅ |
| **Anatolia** (Cappadocia, Lake Van and Istanbul) | XVII · four chapters, levels 74–77 | ✅ |
| **Poland** (Kraków, the Tatras and Wieliczka) | XVIII · four chapters, levels 78–81 (Phase 10, X9) | ✅ |
| **France** (Paris, Mont-Saint-Michel and Provence) | XIX · four chapters, levels 82–85 (Phase 10, X9) | ✅ |
| **The Valley of Mexico** (Tenochtitlan, Teotihuacan and Lake Texcoco) | XX · four chapters, levels 86–89 (Phase 10, X9) | ✅ |
| **Ayutthaya and Hạ Long Bay** (Ayutthaya, the floating market and the bay of stone islands) | XXI · four chapters, levels 90–93 (Phase 10, X9) | ✅ |
| **The Nile** (Thebes, the Valley of the Kings and Giza) | XXII · four chapters, levels 94–97 (Phase 10, X9) | ✅ |

### The Middle Kingdom (ZoneId.China)

- **Terrain:** the Li River winds down the west (`chinaRiverX`) between ten
  karst towers; the Giant Buddha's red sandstone cliff stands on its east
  bank; the Terracotta Army's pit is sunk into a levelled court below the
  stepped Lishan mound; the Dragon's Backbone is stepped into 3 m rice
  terraces (`terraceSteps`, a floor plus a smoothstep riser, the same in the
  CPU terrain and the shader); the granite Yellow Mountain rises to a flat
  summit for the pavilion above the cloud sea; Nian's arena is the
  Firecracker Court in the north.
- **Chang’an** uses a new city style, `tang`: the walled-ward plan of the
  hanok cities with Tang materials (grey tile, red columns, rammed earth),
  the Great Wild Goose Pagoda as its landmark, Tang house names, civilians,
  regulars and a city theme.
- **Villages:** Yangshuo on the river (the dragon boat), Hongcun by its
  half-moon pond, Longji on the terraces; eight roads join them.
- **Missions:** photos on the Li River, the clay army's pit, the welcoming
  pine's cones, incense up the Buddha's cliff, a dragon-boat regatta on the
  river, defending the Longji terraces, tea ridden from Hongcun to Chang’an,
  Li Bai's and Du Fu's scattered poems, a swallow kite over the roofs, and
  red lanterns for the west gate.
- **Act XIII · The Middle Kingdom:** the Li River, the Silent Army (a hero
  level 31 gate), the Sea of Cloud (the level-60 milestone, *Keeper of the
  Middle Kingdom*, with the Composite Bow of Chang’an) and Nian, the New
  Year Beast, who stole every red lantern so the year would never turn.
  Saves that had finished the story (story v9) continue into the new act.
- **Festivals:** the Spring Festival and the Mid-Autumn Festival now name
  the Middle Kingdom as their home in the events panel (their challenges
  still count in every land).
- **Tests:** `tests/china.test.ts` (river, cliff, pit, mound, mountain,
  stepped terraces, city and villages on dry ground, the ten missions and
  the act), terrain parity for zone 15 in `tests/browser/run.mjs`, and the
  story and content translation checks.

### The Birch Kingdom (ZoneId.Rus)

- **Terrain:** Lake Svetloyar in the west, round and deep (flat-bedded out
  to 70% of its radius), with the low island of Kizhi in it and the drowned
  city of Kitezh on its bed; low rolling woods of pine and birch; Baba
  Yaga's clearing levelled in the east; the hill of Buyan under its oak in
  the north-west; Koschei's crag, flat on top for the tower, in the
  north-east; Koschei's court (the Warden's arena) in the north.
- **Kizhi:** the Church of the Transfiguration in three log tiers ringed
  with silver onion domes and a crowning dome, the tent-roofed bell tower,
  a log fence and a landing stage; the ferry jetty on the east shore.
  Kitezh's white walls and gold domes stand just under the water, with a
  bell on the bed beside the great church.
- **Novgorod** uses a new city style, `terem`: the walled plan of Dunmarrow
  in log and red brick, with St Sophia (a white church with a golden onion
  dome and four smaller ones) as its climbable keep, the Kvass Cellar for
  its tavern, and Novgorod's house names, wardrobe and regulars.
- **Villages:** a new village style, `izba` — round-log houses with
  notched corners, white carved window frames and steep shingled gables:
  Suzdal, Mstyora (icon painters and beekeepers) and Vladimirskoye on the
  lake shore.
- **Missions:** photos of the island church; Baba Yaga's fence of bones;
  diving for the bells of Kitezh; lamp oil for the stone at the crossroads;
  the Sea King's boat race round Kizhi; defending Suzdal; lime-blossom
  honey ridden to Novgorod; Novgorod's birch-bark letters; the Firebird's
  feather over the roofs; blini for the gate in Butter Week.
- **Act XIV · The Deathless:** the Birch Woods, Baba Yaga (a hero level 33
  gate), the Bells of Kitezh (diving, then the climb to the oak of Buyan)
  and Koschei the Deathless, whose death is a needle in an egg in a duck
  in a hare in a chest up the oak. Level 65 is the milestone, *Keeper of
  the Birch Kingdom*, with the Bow of the Bogatyr; the Novgorod gear set
  is the bow, the birch-bark quiver and the Firebird feather; the champion
  is the Leshy. Saves that had finished the story (story v10) continue
  into the new act.
- **Festivals:** Maslenitsa and Kupala Night name the Birch Kingdom as
  their home.
- **Tests:** `tests/rus.test.ts` (lake, island, drowned city, jetty, crag,
  hill, clearing, court, city, villages, missions, act and festivals),
  terrain parity for zone 16, and the story and content translation checks.

### The Green Sea (ZoneId.Amazon)

- **Terrain:** the Amazon winding east–west across the whole land
  (`amazonRiverZ`), wide and deep with dry banks on both sides; a shallow
  lily lagoon off the north bank in the east; the tepui in the north-east,
  sheer-walled and flat on top; the low Marajoara mound in the north-west;
  the kapok's clearing south of the river; Boiúna's sandbar beach (the
  Warden's arena) on the north bank.
- **Landmarks:** the dark Rio Negro band beside the brown at the Meeting
  of the Waters; a plank bridge on stilts across the river; giant water
  lilies, a landing and a canoe in the lagoon; the kapok with plank
  buttresses, a spiral stair (with colliders) up to a platform 30 m up in
  the canopy, and hanging lianas; the tepui's fluted sandstone walls, its
  waterfall and plunge pool, and a rock garden and cairn on top; painted
  urns on the mound; the serpent's track across the beach.
- **Manaus** uses a new city style, `belle`: the Victorian plan of
  Kingsbridge in rose, cream and ochre stucco with white cornices and red
  tile, the Teatro Amazonas (rose walls, white columns, a dome of green,
  gold and blue tiles) as its climbable tower, the Rubber Barons’ Café for
  its tavern, and Manaus's house names, wardrobe, choro music and regulars.
- **Villages:** Parintins and Novo Airão in the stilt style, Tefé of the
  potters on the north bank.
- **Missions:** photos of the river; Yakshas in the kapok's canopy; the
  orchids on the tepui; Marajoara paint run to the mound; the Boi-Bumbá
  canoe race down the river; the drums of Parintins; açaí ridden to
  Manaus; the opera's lost score; an escaped macaw over the roofs; cold
  guaraná for the band.
- **Act XV · The Great Serpent:** Two Rivers, the Kapok Tree (a hero level
  35 gate), the Lost World (climb to the cairn on the tepui) and Boiúna,
  whose last chapter gives the Palm-Wood Bow of the Rio Negro. The Manaus
  gear set is that bow, the woven tucum quiver and the Muiraquitã; the
  champion is the Mapinguari. The level-70 milestone came with the next act
  (the Rhineland), once there were seventy levels. Saves that had
  finished the story (story v11) continue into the new act.
- **Festivals:** the Festa Junina names the Green Sea as its home;
  Carnaval ("the whole of Hela dances") stays in every land.
- **Tests:** `tests/amazon.test.ts` (river and banks, lagoon, tepui, mound,
  beach, city, villages, missions, act and festival), terrain parity for
  zone 17, and the story and content translation checks.

### The Rhineland (ZoneId.Rhine)

- **Terrain:** the Rhine winding north–south down the west of the land
  (`rhineRiverX`), wide and deep with dry banks; the Pfalz island just
  above the water in mid-river; the Lorelei's slate cliff rising sheer from
  the east bank to 32 m; vineyards stepped up the hill on the east bank
  with the same smooth `terraceSteps` the Dragon's Backbone uses (2 m a
  step); the ridged hills of the Black Forest in the north-east and the
  castle hill, a steep cone flat on top at 54 m; the gingerbread house's
  clearing and the Lorelei's meadow (the Warden's arena) levelled.
- **Landmarks:** the Pfalz (a white ship-shaped curtain wall with red
  coping, the pentagonal keep under its baroque slate cap, corner turrets,
  a landing stage); the Lorelei (slate columns round the face, a stair of
  sixty steps up the landward side, her bronze statue with golden hair, a
  flag and a bench at the lookout); the vineyard rows and press house; the
  Black Forest castle (curtain wall with a gate, four round towers, a hall
  and a tall keep); the gingerbread house (icing, sweets, sugar-glass
  windows, a candy-cane fence, the oven and the iron cage); Triberg's
  house-sized cuckoo clock; willows and the Rhinegold in the meadow.
- **Cologne** uses a new city style, `rhenish`: the Tudor plan of
  Ravensmoor in white and ochre plaster under red tile and slate, with the
  cathedral (a dark sandstone nave and two openwork spires with a walkway
  between them) as its climbable tower, the Golden Barrel for its tavern,
  and Cologne's house names, wardrobe, barrel-organ music and regulars.
- **Villages:** a new village style, `fachwerk` — two-storey half-timbered
  houses with a jettied upper floor, dark oak posts and braces, geraniums
  in window boxes and steep red tile roofs: Bacharach and Rüdesheim on the
  wine road, Triberg in the Black Forest.
- **Missions:** photos of the Rhine; the Yakshas at the gingerbread house;
  the cuckoo clock's cogs on the castle hill; new wine run to Bacharach;
  the boat race past the Lorelei; the dance at Triberg; Black Forest cake
  ridden to Cologne; the cathedral's lost plans; the chimney sweep's round
  over the roofs; Eau de Cologne for the west gate.
- **Act XVI · The Siren:** the Toll Castle (reach the Pfalz), the
  Gingerbread House (a hero level 37 gate), the Clock Without a Heart
  (climb to the castle) and the Lorelei. Level 70 is the milestone,
  *Keeper of the Rhine*, with the Yew Bow of the Black Forest; the Cologne
  gear set is that bow, the cuckoo-carved quiver and a thread of
  Rhinegold; the champion is the Erlking. Saves that had finished the
  story (story v12) continue into the new act.
- **Festivals:** the Winter Markets name the Rhineland as their home.
- **Tests:** `tests/rhine.test.ts` (river and banks, island, cliff,
  castle hill, terraces, clearing, meadow, city, villages, missions, act,
  milestone and festival), terrain parity for zone 18, and the story and
  content translation checks.

### Anatolia (ZoneId.Anatolia)

- **Terrain:** Lake Van fills the west, a round bowl 100 m across with a
  dry rim, and the island of Akdamar rises 3.5 m out of it; the valley of
  the fairy chimneys is levelled for Göreme; Pamukkale is a dome of white
  travertine stepped in 2.5 m terraces with the same smooth `terraceSteps`
  the Dragon's Backbone uses; Mount Nemrut is a steep cone flat on top at
  70 m for its terrace of heads; Göbekli Tepe sits on a low hill; the
  stony plain (the Warden's arena) is levelled in the south.
- **Landmarks:** the fairy chimneys (tuff cones with dark basalt caps, the
  bigger ones carved with doors and windows) and balloons drifting above
  them; the Pamukkale pools (turquoise water on every step, fallen columns
  in the old spa pool on top); the heads of Nemrut (five seated giants with
  their heads fallen at their feet, the guardian eagle and lion, the
  rubble tumulus behind); Göbekli Tepe (rings of T-pillars round two great
  ones, carved with foxes, boars and birds); the Akdamar church (red
  sandstone, a conical dome, a frieze of vines, a jetty and almond trees);
  the giant's plain (tumbled boulders, the bones of his flocks, the ring
  of standing stones and his cave in the hill); steppe ridges and
  snow-capped Ararat on the horizon.
- **Istanbul** uses a new city style, `ottoman`: the oasis plan in
  whitewash and ochre with timber upper floors, red tile and lead-grey
  domes, with the Great Dome (a square hall under a dome and half-domes,
  four pencil minarets) as its climbable tower, the Copper Kettle
  Coffeehouse for its tavern, and Istanbul's house names, wardrobe,
  oud-and-kanun music and regulars.
- **Villages:** a new village style, `konak` — a white stone ground floor,
  a timber-framed upper floor jettied out on brackets and a shallow hipped
  roof of red tile: Göreme among the chimneys, Şirince in the olive groves and Tatvan
  on the lake shore.
- **Missions:** photos of Cappadocia; the Yakshas on Nemrut's terrace; the
  carved stones of Göbekli Tepe; the wedding kilim run to Göreme; the boat
  race round Akdamar (the course keeps clear of the island); defending the
  caves of Göreme; apricots ridden to the bazaar; the İznik tiles; the
  Sultan of Cats over the roofs; tea for the west gate.
- **Act XVII · The One-Eyed Giant:** Balloons at Dawn (reach Göreme), the
  Gods of the Mountain (a hero level 39 gate), the Oldest Temple (stand
  in the great circle) and Tepegöz. Level 75 is the milestone, *Keeper of
  Anatolia*, with the Horn Bow of the Steppe; the Istanbul gear set is
  that bow, the embroidered tirkeş and the Nazar; the champion is
  Şahmaran, Queen of Serpents. Saves that had finished the story (story
  v13) continue into the new act.
- **Festivals:** Hıdrellez names Anatolia as its home.
- **Tests:** `tests/anatolia.test.ts` (lake and island, Nemrut, Pamukkale,
  Göbekli Tepe, the plain, city, villages, missions, act, milestone and
  festival), terrain parity for zone 19, and the story and content
  translation checks.

### Poland (ZoneId.Poland, Phase 10, X9)

- **Terrain:** the Tatras rise along the north (`POLAND.ridge0`–`ridge1`)
  into a jagged granite ridge with Giewont, the Sleeping Knight, and Rysy
  standing above it; Morskie Oko lies flat-bedded in its cirque beneath
  them; Malbork's mound is flat on top at 13 m; the salt mine's yard at
  Wieliczka is levelled; the old forest of Białowieża is a little raised
  and uneven in the west; Wawel's limestone crag rises over the meadow
  before the Dragon's Den, which is levelled for the Warden's arena.
- **Landmarks:** granite crags on the ridge, snow on Rysy and Giewont and
  the iron cross on the knight's brow; boulders round Morskie Oko and the
  old stone-and-timber mountain hut on its south shore; the shaft house of
  Wieliczka with its winding wheel, heaps of rock salt, carts on their
  rails and the salt chapel's glowing door into the hill; Malbork's
  red-brick curtain wall with corner towers, the High Castle under its
  steep tile roof and the great tower; Białowieża's fallen giants, mossy
  stumps and a little herd of wisent grazing in a glade; the Dragon's Den
  in the crag's foot with the dragon's statue on its rock and sheep bones
  round the meadow; the snowy Tatras on the northern horizon.
- **Kraków** uses a new city style, `polish`: the Tudor plan in pastel
  townhouses (ochre, rose and sage), red brick, red tile and green copper,
  with St Mary's Basilica (a brick nave and two unequal towers, the taller
  crowned by an open belfry under its helm, where you stand like the
  trumpeter) as its climbable tower, the Pierogi Cellar for its tavern,
  and Kraków's shops, wardrobe, fiddle-and-cimbalom music and regulars.
- **Villages:** a new village style, `chata` — squared-log walls (or
  whitewashed and painted with flowers, as at Zalipie) under a very steep
  shingle roof: Zakopane under the Tatras, Zalipie in the fields and
  Kazimierz Dolny on the road west.
- **Missions:** the rooftops to St Mary's before the hour; photos of the
  Tatras; the Yakshas in Wieliczka's mine yard; the keys of Malbork; paint
  run from Zalipie to Kazimierz; the boat race round Morskie Oko;
  defending Zakopane; oscypek ridden to Kraków; the amber beads; bagels
  for the west gate; and Janosik's masked Yaksha in Białowieża (he joins
  as a companion, with his own side story).
- **People and foes:** the strzyga family (`twinsoul`: when one falls its
  second soul rises as a smaller Yaksha); the Black Cross Brethren
  company and Komtur Ulrich in his fort; hay makers, shingle splitters and
  sheep herders at their trades; Południca, the Lady of Midday, as the
  champion; four camps (the Teutonic Toll House, the Amber Smugglers’
  Barn, the Old Salt Road, the Limestone Quarry).
- **Act XVIII · The Wawel Dragon:** the Broken Note (stand in the market
  square), the Salt Cathedral (a hero level 41 gate), the Sleeping Knight
  (stand on Morskie Oko's shore) and Smok Wawelski. Level 80 is the
  milestone, *Keeper of Poland*, with the Hussar’s Bow; the Kraków gear
  set is that bow, the highlander’s quiver and the amber of the Baltic.
  Saves that had finished the story (story v14) continue into the new act.
- **Tests:** `tests/poland.test.ts` (lake, Tatras, Malbork, mine, crag,
  arena, city, villages, missions, family, warlord, act and milestone),
  terrain parity and a siege for zone 20, and the story and content
  translation checks.

### France (ZoneId.France, Phase 10, X9)

- **Terrain:** a wide shallow bay fills the west (`FRANCE.bay`) with the
  Mount rising steep out of it, flat on top for the abbey; Chambord's
  terrace is levelled by the Loire; the lavender plateau of Provence is
  raised and levelled into rows; Carnac sits on a low rise; the wooded
  hills of the Gévaudan rise along the north, with the Beast's clearing
  levelled among them for the Warden's arena.
- **Landmarks:** Mont-Saint-Michel (ramparts and round towers round the
  island's foot with the gate facing the shore, houses stacked up the
  slope, the abbey church and its spire with the gilded archangel);
  Chambord (a white keep and wings, round corner towers under slate
  cones, the lantern over the double staircase and a skyline of
  chimneys); purple lavender rows and the distillery hut; seven rows of
  Carnac's standing stones, tallest in the west; the Beast's clearing
  (dark boulders, gnawed bones, a fallen pine and the hollow under its
  roots); the Alps and Mont Blanc's snow on the eastern horizon.
- **Paris** uses a new city style, `parisian`: the Victorian plan in
  cream limestone under blue-grey slate mansards, with Notre-Dame (a
  pale nave and slender spire, two square towers, the rose window, and
  the Gallery of the Chimeras between the towers, where you stand among
  the gargoyles) as its climbable tower, Le Chat Noir for its tavern,
  and Paris's shops, wardrobe, accordion-and-guitar music and regulars.
- **Villages:** a new village style, `mas` — thick honey-stone walls, a
  low Roman-tile roof, blue shutters and a vine over the door: Gordes,
  Giverny and Roussillon.
- **Missions:** the rooftops to ring Notre-Dame's great bell; the Yakshas
  on Mont-Saint-Michel; photos of France for the lavender grower;
  Chambord's hunting horns; water lilies run from Giverny to Gordes; the
  boat race round the Mount (clear of the rock); defending Gordes; goat
  cheeses ridden to Paris; the lost pages of a fairy tale; bread for the
  west gate; and Aurore's masked Yaksha in Chambord's forest (she joins
  as a companion, with her own side story).
- **People and foes:** the loup-garou family (`pack`: much faster with two
  of its kind close by); the Free Company of the Black Hound and Sire
  Gaston in his fort; lavender cutters, barge haulers and goatherds at
  their trades; the Tarasque as the champion; four camps (the Burnt
  Windmill, the Ruined Abbey, the Smugglers’ Cove, the Chalk Quarry).
- **Act XIX · The Beast of the Gévaudan:** the Silent Bells (stand before
  Notre-Dame), the Tide of the Mount (a hero level 43 gate), the Purple
  Plateau (reach Gordes) and the Beast. Level 85 is the milestone,
  *Keeper of France*, with the Longbow of the Loire; the Paris gear set
  is that bow, the musketeer's baldric quiver and a sprig of lavender.
  Saves that had finished the story (story v15) continue into the new act.
- **Tests:** `tests/france.test.ts` (bay and Mount, Chambord, lavender,
  arena, Gévaudan hills, city, villages, missions, family, warlord, act
  and milestone), terrain parity and a siege for zone 21, and the story
  and content translation checks.

### The Valley of Mexico (ZoneId.Mexico, Phase 10, X9)

- **Terrain:** Lake Texcoco fills the valley floor in a ring round the
  island city (`MEXICO.lakeIn` to `lakeOut`, the bed at `lakeBed` under
  `waterLevel`), crossed by two raised causeways to the north and west
  shores; Teotihuacan sits on a raised plain in the north-west, with
  the Pyramids of the Sun and the Moon stepped into the terrain itself
  (`stepPyramid` in TypeScript, `tPyramid` in the shader) along the
  Avenue of the Dead; hills ring the valley, with the Great Ball Court's
  field levelled among the northern ones for the Warden's arena.
- **Landmarks:** stone faces over each pyramid terrace, a stair up the
  face onto the avenue and a little shrine on each summit (red on the
  Sun, turquoise on the Moon); low stepped platforms down both sides of
  the Avenue of the Dead; the Great Ball Court (sloping benches, high
  walls with a red band, a stone ring set in each wall, and end walls);
  the chinampas, long garden plots of mud, maize and marigolds in the
  shallows off Xochimilco, with reeds; low walls along the causeways
  with an opening in the middle for the canoes; mountains round the
  valley, with Popocatépetl smoking and Iztaccíhuatl asleep to the
  south-east.
- **Tenochtitlan** uses a new city style, `aztec`: white stucco houses
  with flat roofs and red-ochre bands on the oasis plan, the Templo
  Mayor (four stepped tiers, a double stair, and the twin shrines of
  Tlaloc and Huitzilopochtli on its summit) as its climbable
  tower, the House of Chocolate for its tavern, and the city's shops,
  wardrobe, clay-flute and slit-drum music and regulars.
- **Villages:** the `adobe` style of flat-roofed mud-brick houses:
  Xochimilco, Coyoacán and Tepoztlán.
- **Missions:** the rooftop rings for the sky-watcher; the Yakshas on the
  Pyramid of the Sun; photos of the valley for the flower seller; the
  canoe race between the causeways; the jade masks at the Pyramid of the
  Moon; flowers run from Xochimilco to Coyoacán; defending Coyoacán;
  cacao ridden from Tepoztlán; quetzal feathers over the rooftops;
  chocolate for the west gate; and Citlali's masked Yaksha on the north
  road (she joins as a companion, with her own side story and her
  Maguey Net).
- **People and foes:** the nahual family (`pounce`: it covers the last
  few metres to you in one leap, so keep your distance); the Obsidian
  Company and Ocelotl the tribute taker in his stockade; chinampa
  farmers, canoe porters and featherworkers at their trades; the
  ahuizotl as the champion; four camps (the Raided Salt Works, the
  Obsidian Mine, the Smugglers’ Canoe Landing, the Basalt Quarry).
- **Act XX · The Fifth Sun:** the Fading Sun (stand before the Templo
  Mayor), the City of the Gods (a hero level 45 gate), the Floating
  Gardens (reach Xochimilco) and Cipactli. There is no milestone at
  level 89, since milestones fall on every fifth level; the Tenochtitlan
  gear set is the Bow of the Chichimeca, the Feathered Quiver and a jade
  bead. Saves that had finished the story (story v16) continue into the
  new act.
- **Tests:** `tests/mexico.test.ts` (lake and causeways, pyramids and
  avenue, ball court, chinampas, city, villages, missions, family,
  warlord and act), terrain parity and a siege for zone 22, and the
  story and content translation checks.

### Ayutthaya and Hạ Long Bay (ZoneId.Ayutthaya, Phase 10, X9)

- **Terrain:** a low, level rice plain; a ring of river round the island
  city (`AYUTTHAYA.riverIn` to `riverOut`), with the Chao Phraya coming in
  from the north and leaving to the south-west (`channels`), the canal of
  the floating market out to the south-east (`canal`), and a dry crossing
  kept for the east bridge (`bridges`); Wat Phra Si Sanphet's platform
  raised on the plain; in the east the shore (`ayutthayaShore`) falls to
  the sea bed of Hạ Long Bay, with fifteen limestone towers (`karsts`,
  `karst` in TypeScript and `tKarst` in the shader) standing out of it;
  and the hidden cove, a beach at `fieldH` reached along a sand spit, for
  the Warden's arena.
- **Landmarks:** the three bell chedis of Wat Phra Si Sanphet on their
  laterite platform, broken brick walls behind them and rows of Buddha
  bases in front; the stone Buddha's head held in the roots of a banyan,
  with its aerial roots dropping all round; boats heaped with fruit along
  the canal at Damnoen Saduak; plank railings along the east bridge; four
  junks with battened ribbon sails at anchor in the bay; the floating
  houses of Cửa Vạn on their rafts; beached boats, driftwood and the
  dragon's pearl in the cove; blue hills to the west and rank on rank of
  stone islands on the eastern horizon.
- **Ayutthaya** uses a new city style, `siamese`: the Khmer plan in
  whitewash and old red brick under tiered orange and green tile roofs
  with gilded eaves, with Wat Chaiwatthanaram's central prang (three
  laterite terraces with a little prang at each corner, a shaft and the
  tall corncob prang, the balcony round its foot to stand on) as its
  climbable tower, the Boat Noodle House for its tavern, and the city's
  shops, wardrobe, piphat music and regulars.
- **Villages:** the `stilt` style of houses raised on posts: Bang Pa-In,
  Damnoen Saduak and Cửa Vạn.
- **Missions:** the rooftop rings to ring the flood bells; the Yakshas on
  the chedis of Wat Phra Si Sanphet; photos of the river and the bay for
  the lantern maker; the boat race among the stone islands; the votive
  tablets round the Buddha in the banyan; mangoes run from Damnoen Saduak
  to Bang Pa-In; defending Cửa Vạn; silk ridden to the city; gold leaf
  over the rooftops; boat noodles for the east gate; and Mai's masked
  Yaksha on the shore road (she joins as a companion, with her own side
  story and her Squall of Arrows).
- **People and foes:** the phi pop family (`veil`: struck once, it thins
  to mist and the next arrow within `veilFor` seconds does only `veil` of
  its damage); the Red Sail Junks and Hắc Long, the pirate of the black
  junk, in his stockade; rice planters, boat vendors and silk weavers at
  their trades; the krahang as the champion; four camps (the Burnt Rice
  Barn, the Pirates’ Cave, the Sunken Wat, the Laterite Quarry).
- **Act XXI · The Dragon’s Pearl:** the Rising River (stand before the
  prang), the Three Chedis (a hero level 47 gate), the Bay of Descending
  Dragons (reach Cửa Vạn) and Thuồng Luồng. Level 90 is the milestone,
  *Keeper of the Dragon Bay*, with the Bow of the Golden Turtle; the
  Ayutthaya gear set is that bow, the Lacquered Quiver and the Gold-Leaf
  Amulet. Saves that had finished the story (story v17) continue into
  the new act.
- **Tests:** `tests/ayutthaya.test.ts` (rivers, bridge, channels and canal,
  the platform, the sea and its towers, the cove and spit, city,
  villages, missions, boats, family, warlord, act and milestone), terrain
  parity and a siege for zone 23, and the story and content translation
  checks.

### The Nile (ZoneId.Nile, Phase 10, X9)

- **Terrain:** the river winds north through the zone (`nileRiverX`), with
  a green floodplain at `plainH` either side rising to the desert at
  `desertH` (from `desert0` to `desert1` metres out, with low dunes);
  two sandbar fords cross it dry (`fords`); the Theban cliffs raise a
  plateau west of `cliffX`, fading out north of `cliffEnd`, with the
  Valley of the Kings cut into them as a wadi (`valleyZ`, `valleyHalf`);
  the three pyramids of Giza stand on the northern desert as smooth
  terrain pyramids (`smoothPyramid` / `tSmoothPyramid`); and the valley
  floor is levelled for the Warden's arena.
- **Landmarks:** gilded capstones on the pyramids, with mortuary temples
  and causeways at their east faces; the Sphinx in its striped headcloth
  facing east; the two seated Colossi of Memnon; painted tomb doorways
  down both walls of the Valley of the Kings and the broken scales of the
  weighing on its floor; reeds along both banks and shadufs at the
  water's edge; red desert ridges on the horizon.
- **Thebes** uses a new city style, `egyptian`: the flat-roofed oasis plan
  in white-plastered mud brick with painted blue bands and linen
  awnings, with the pylon of Karnak (two great sloping towers with
  flagpoles, a tall gate between them and a granite obelisk with a
  gilded tip in front; the top of the western tower is the place to
  stand) as its climbable tower, the House of Beer for its tavern, and
  the city's shops, wardrobe, temple music and regulars.
- **Villages:** the `adobe` style: Deir el-Medina, Edfu and Kom Ombo.
- **Missions:** the rooftop rings to light the lamps for the dead; the
  Yakshas on the Great Pyramid; photos of the Nile for the painter; the
  felucca race up the river; the ushabti scattered across the Valley of
  the Kings; bread run over the ford from Kom Ombo to Deir el-Medina;
  defending Edfu; papyrus ridden from Edfu to Thebes; faience amulets
  over the rooftops; beer for the river gate; and Kiya's masked Yaksha on
  the west road (she joins as a companion, with her own side story and
  her Eye of the Falcon).
- **People and foes:** the restless ka family (`gilded`: arrows from the
  front do only `gilded` of their damage, unless a heavy shot cracks the
  mask); the Medjay Deserters and Sennefer the tomb-breaker in his
  stockade; flax farmers, felucca boatmen and tomb diggers at their
  trades; the Sha as the champion; four camps (the Granite Quarry, the
  Robbed Tomb, the Raided Oasis, the Smugglers’ Landing).
- **Act XXII · The Weighing of the Heart:** the Erased Names (stand before
  the pylon of Karnak), the Pyramids at Dawn (a hero level 49 gate; level
  95 is the milestone, *Keeper of the Two Lands*, with the Bow of
  Ta-Seti), the River of Life (reach Edfu) and Ammit. The Thebes gear set
  is that bow, the Quiver of the Two Lands and the Heart Scarab. Saves
  that had finished the story (story v18) continue into the new act.
- **Act XXIII · The Gathering of Inks (the finale):** the Blank Page (at
  your keep, Rhea finds every Warden served one master, the Erasure; a hero
  level 52 gate), the Gathering of Inks (the final battle on the blank page in
  the Margin, with every recruited ally and townsfolk from every city beside
  you) and the Last Line (the Erasure, in three phases).
- **Tests:** `tests/nile.test.ts` (the river and its fords, floodplain and
  desert, the cliffs and the Valley of the Kings, the pyramids, city,
  villages, missions, boats, family, warlord, act and milestone), terrain
  parity and a siege for zone 24, and the story and content translation
  checks.
