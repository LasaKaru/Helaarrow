<div align="center">

<img src="public/brand/helao2.png" width="220" alt="HelaO2" /><br/>
<sub>HelaO2 presents</sub>

# 🏹 HELARROW
### *Draw the line. Loose the arrow. Become the crow.*

**A stylised ink-and-paper action-archery game for the browser and Steam: open fields, fights against masked ogres, shapeshifting into a crow, and co-op and PvP multiplayer. Built on Three.js.**

`Genre: Third/First-Person Action-Archery · Open-Zone Adventure · Co-op & PvP`
`Platforms: Web (WebGPU / WebGL2) · Steam (Windows / macOS / Linux / Steam Deck)`
`Engine: Three.js + TypeScript (custom engine layer)`

</div>

---

> **What this document is:** the complete Game Design Document (GDD) and Technical Design Document (TDD) for building HELARROW. It contains **no source code**. It describes *what* to build, *why*, *how the systems connect*, *which technologies to use*, and *in what order*. A team that follows it should be able to go from an empty repository to a published Steam game.
>
> It is based on a frame-by-frame analysis of the reference gameplay video (52 s, 1276×720, 30 fps). Section 2 lists every observation. We **reproduce the patterns** (camera, art technique, game feel, structure) and **never the assets or characters** of the reference.

---

## 🎮 Play & Develop (v0.6)

This repository contains a playable build. It runs in any WebGL2 browser and as a desktop app. It has **eleven large zones** (480 m radius each, with Yaksha camps, ink shrines and fast travel), including **ancient Japan (Yamato Province)**, **ancient Korea (the Joseon Valley)** and **ancient Sri Lanka (the Kingdom of Anuradhapura)** **the Silk Road**, **the Khmer jungle of Angkor**, **the High Himalaya** and **the Margin** (paper islands floating above a blank page that fades to pencil at the edge of the world), with castles, palaces, pagodas, temples, fortresses, **villages with villagers** and roads between them. Each zone hides a **walled secret city** (English Tudor, colonial, Victorian, Scots baronial, an Edo castle town, a Joseon hanok capital, a Sinhala royal city, a Silk Road oasis city, a Khmer royal city on stilts, a Himalayan dzong city and a half-drawn paper town) with **townsfolk who keep daily routines**. A **eight-act, forty-two-chapter campaign** hunts the Red Quill into the Northern Highlands and down the eastern road to the Red Inkstone, then follows the Scribe’s own past to the Margin. The game also has **stealth with takedowns, distractions, disguises and city notoriety**, **ziplines, chases and city restoration**, **voiced cutscenes with lip movement**, **companion pets with commands and outfits**, **fifteen heroes** with skill trees, a **bow plus seven melee and thrown weapons**, **horses, carriages and elephants** alongside **five vehicles**, **eastern sampans, a river ferry and a lantern barge**, a harbour sloop and a rideable train, **parkour**, **dynamic weather with lamplit nights and rain puddles**, **four seasons (snow and frozen lakes, cherry blossom, red maples, the monsoon)**, **boss fights**, **festivals and wildlife**, **4-player co-op with co-op contracts**, **PvP Banner War, Wanted (hide and hunt), ranked archery duels and yabusame races**, a **map editor with a Workshop**, **daily challenges and leaderboards**, **achievements and a lore codex**, an **adaptive soundtrack with city themes**, **19 interface languages**, and **photo and trailer modes**.

<p align="center">
  <img src="docs/screenshots/intro-sigiriya.jpg" width="49%" alt="Intro shot: Sigiriya's Lion Rock with a colossus walking on the horizon" />
  <img src="docs/screenshots/nine-arch.jpg" width="49%" alt="The Nine Arch Bridge with the blue-and-red train crossing" />
  <img src="docs/screenshots/colosseum.jpg" width="49%" alt="The Colosseum in the Atlas of Wonders" />
  <img src="docs/screenshots/taj.jpg" width="49%" alt="The Taj Mahal gardens" />
  <img src="docs/screenshots/title-attract.jpg" width="49%" alt="Title screen with the live attract-mode battle behind it" />
  <img src="docs/screenshots/heroes.jpg" width="49%" alt="The six playable heroes" />
  <img src="docs/screenshots/jeep.jpg" width="49%" alt="Driving the jeep" />
  <img src="docs/screenshots/powers.jpg" width="49%" alt="Crow Swarm power stunning a Yaksha pack" />
  <img src="docs/screenshots/missions.jpg" width="49%" alt="Monk Ananda offering a mission" />
  <img src="docs/screenshots/coop-social.jpg" width="49%" alt="Co-op: chat bubble, map ping and mission broadcast" />
  <img src="docs/screenshots/inventory.jpg" width="49%" alt="Merchant and inventory screen" />
  <img src="docs/screenshots/battle.jpg" width="49%" alt="Archer loosing ink arrows at a Yaksha pack" />
  <img src="docs/screenshots/act5-ravensmoor.jpg" width="49%" alt="Act V cutscene over the walled secret city of Ravensmoor" />
  <img src="docs/screenshots/viewpoint-sync.jpg" width="49%" alt="Standing on the St. Corvin's Spire viewpoint above Ravensmoor" />
  <img src="docs/screenshots/rescue-raid.jpg" width="49%" alt="A rescue raid in Galle Fort: a caged townsperson and a Yaksha guard shouting" />
  <img src="docs/screenshots/hidden-in-hay.jpg" width="49%" alt="Hidden in a hay cart after a leap of faith" />
  <img src="docs/screenshots/townsfolk.jpg" width="49%" alt="Kingsbridge townsfolk sitting, chatting, cowering and leaning" />
  <img src="docs/screenshots/pets.jpg" width="49%" alt="Companion pets: dog, cat, mongoose, peacock and elephant calf" />
  <img src="docs/screenshots/highlands-castle.jpg" width="49%" alt="Eilean Mhor Castle on its loch island in the Northern Highlands" />
  <img src="docs/screenshots/dunmarrow.jpg" width="49%" alt="Dunmarrow, the Scots baronial secret city, with its mercat cross" />
  <img src="docs/screenshots/elephant-ride.jpg" width="49%" alt="Riding a caparisoned elephant through Lanka" />
  <img src="docs/screenshots/harbour-battle.jpg" width="49%" alt="The harbour sloop firing its bow cannon at Red Quill smuggler boats" />
  <img src="docs/screenshots/night-lamps.jpg" width="49%" alt="Lamplit streets and glowing windows in a secret city at night" />
  <img src="docs/screenshots/rain-puddles.jpg" width="49%" alt="Rain puddles with ripples on the cobbles" />
  <img src="docs/screenshots/pet-outfits.jpg" width="49%" alt="Companion pets wearing outfits: bandana, tartan scarf, bonnet and crown" />
  <img src="docs/screenshots/voiced-cutscene.jpg" width="49%" alt="A voiced cutscene with the speaker's ink name plate" />
  <img src="docs/screenshots/yamato-castle.jpg" width="49%" alt="White Heron Castle on its stone base in Yamato Province" />
  <img src="docs/screenshots/yamato-inari.jpg" width="49%" alt="The tunnel of red torii climbing Inari's hill" />
  <img src="docs/screenshots/joseon-palace.jpg" width="49%" alt="Gyeongbok Palace and its throne hall in the Joseon Valley" />
  <img src="docs/screenshots/joseon-temple.jpg" width="49%" alt="The Temple of the Buddha Land with its twin stone pagodas" />
  <img src="docs/screenshots/village-shirakawa.jpg" width="49%" alt="Thatched gasshō farmhouses and rice paddies in Shirakawa-gō" />
  <img src="docs/screenshots/village-hahoe.jpg" width="49%" alt="Hahoe Folk Village: thatched choga houses behind stone walls" />
  <img src="docs/screenshots/anuradhapura-ruwanweli.jpg" width="49%" alt="Ruwanweli Seya on its elephant-wall court in the Kingdom of Anuradhapura" />
  <img src="docs/screenshots/anuradhapura-bodhi.jpg" width="49%" alt="The Sri Maha Bodhi on its golden-railed terraces" />
  <img src="docs/screenshots/silkroad-caravanserai.jpg" width="49%" alt="The caravanserai court on the Silk Road, with its arcades, covered well and bales of silk" />
  <img src="docs/screenshots/silkroad-marakanda.jpg" width="49%" alt="Marakanda, the Silk Road oasis city, and its Blue Minaret" />
  <img src="docs/screenshots/angkor-temple.jpg" width="49%" alt="The Angkor temple-mountain inside its moat" />
  <img src="docs/screenshots/angkor-bayon.jpg" width="49%" alt="The smiling face towers of Bayon" />
  <img src="docs/screenshots/himalaya-chorten.jpg" width="49%" alt="The Great Chorten hung with prayer flags in the High Himalaya" />
  <img src="docs/screenshots/himalaya-dzongkhar.jpg" width="49%" alt="Dzongkhar and its golden-roofed Utse Tower" />
  <img src="docs/screenshots/cave-catacombs.jpg" width="49%" alt="The Catacombs of the Bone Saints, flooded with glowing red ink" />
  <img src="docs/screenshots/cave-dambulla.jpg" width="49%" alt="Inside the Dambulla Cave Temple, lit by the hero's lantern" />
  <img src="docs/screenshots/margin-islands.jpg" width="49%" alt="Paper islands floating above the blank page of the Margin, with paper updrafts beside them" />
  <img src="docs/screenshots/margin-marginalia.jpg" width="49%" alt="Marginalia, a town only half drawn in ink" />
  <img src="docs/screenshots/season-joseon-winter.jpg" width="49%" alt="Winter snowfall on the Joseon palace, snow on the roofs" />
  <img src="docs/screenshots/season-yamato-autumn.jpg" width="49%" alt="Autumn leaves blowing through Shirakawa-gō" />
  <img src="docs/screenshots/yamato-onsen.jpg" width="49%" alt="The Kumo-no-yu hot spring inn, its rock pools steaming" />
  <img src="docs/screenshots/yamato-stone-garden.jpg" width="49%" alt="The Temple of the Stone Garden" />
  <img src="docs/screenshots/joseon-hanok-guesthouse.jpg" width="49%" alt="A hanok guesthouse round its courtyard" />
  <img src="docs/screenshots/joseon-royal-tomb.jpg" width="49%" alt="A Joseon royal tomb, its shrine and red arrow gate" />
  <img src="docs/screenshots/joseon-han-ferry.jpg" width="49%" alt="The Han ferry raft between its two landing stages" />
  <img src="docs/screenshots/festival-obon.jpg" width="49%" alt="The Bon dance circling the yagura at Obon" />
  <img src="docs/screenshots/festival-lotus-lantern.jpg" width="49%" alt="The Lotus Lantern parade and its white elephant lantern" />
  <img src="docs/screenshots/defend-tanada.jpg" width="49%" alt="Palisades raised round Tanada Hamlet before the Yakshas come" />
  <img src="docs/screenshots/shrine-five-directions.jpg" width="49%" alt="The Shrine of the Five Directions with its ink pillars lit" />
</p>

### Quick start

```bash
npm install
npm run dev          # client with hot reload → http://localhost:5173
npm run dev:server   # (second terminal) game server on :8787 (rooms, leaderboards, Workshop, telemetry), proxied at /ws and /api
```

Production (one process serves the game, the multiplayer rooms and the APIs):

```bash
npm run build && npm start   # → http://localhost:8787
```

Desktop build (Electron, with optional Steamworks): `npm run desktop:prepare`, then follow [desktop/README.md](desktop/README.md).

Automatic builds and releases (GitHub Actions): every push runs the tests and builds a Windows installer on a Windows machine; a `v1.2.0` tag makes a draft release. See [docs/RELEASING.md](docs/RELEASING.md).

Quality gates: `npm run typecheck` · `npm test` (Vitest) · `npm run test:browser` (headless WebGL: CPU↔GPU terrain parity for every zone + zone smoke test) · `npm run test:story` (headless playthrough of Acts V–IX through the game's own systems) · `npm run test:campaign` (all 57 levels from a new game, I4) · `npm run test:soak` (an hour of play watching memory, GPU objects and frame time, I4) · `npm run test:desktop` (the real Electron app) · `npm run build`.

The intro plays on the first visit and can be skipped with any key. Replay it with **Watch intro** on the title screen.

| URL option | Effect |
|---|---|
| `?nointro` | Skip the intro |
| `?join=CODE` | Join a co-op room straight from an invite link |
| `?map=ID` | Play a Workshop map |

| Server environment variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | HTTP + WebSocket port |
| `DEDICATED` | on | Rooms may run their Yakshas on the server (`ServerSim`); `0` disables it |
| `LEADERBOARD_FILE` | `data/leaderboards.json` | Challenge leaderboards |
| `MAPS_FILE` | `data/maps.json` | Workshop maps |
| `TELEMETRY_DIR` | `data/telemetry/` | Opt-in crash reports and stats (daily JSON-lines files) |
| `TELEMETRY_KEY` | none | If set, `/api/telemetry/summary`, `/admin/crashes` and the dashboard JSON need `?key=` (without it they answer on localhost only) |
| `QA_DIR` | none | Nightly QA reports shown on the crash dashboard |
| `COMMUNITY_FILE` | `data/community.json` | Live-event community goals |
| `PHOTOS_FILE` | `data/photos.json` | Weekly featured photo submissions |
| `PHOTO_KEY` | `TELEMETRY_KEY` | Key for the `/admin/photos` moderation page |
| `PHOTO_AUTOAPPROVE` | off | `1` features photos without moderation |
| `REGION` | none | Which region this server stands in (`eu-west`, `sa`, `ea`…), reported by `/api/ping` for clients choosing between servers |

### The zones

| Zone | Landmarks | Warden |
|---|---|---|
| **Bone Meadows** | Mesa castle, cathedrals, gothic gates, the obelisk forest, fallen tablets | Maha Kola |
| **Lanka Highlands** | Sigiriya's Lion Rock (lion paws, stairway, water gardens), Ella tea terraces, the Nine Arch Bridge with a running train and tunnels, dagobas, a village, the Lotus Tower and Little Adam's Peak on the horizon | Mahasona, Lord of the Lion Gate |
| **Atlas of Wonders** | Colosseum (playable arena), Taj Mahal and gardens, El Castillo (Chichen Itza), the Great Wall, Petra's Treasury, Machu Picchu, an open-armed statue on a peak | The Ash Gladiator |
| **Northern Highlands** | A winding loch with Eilean Mhor Castle on its island and a causeway, the Stones of Callan, a glen viaduct, the Old Man of Storr, crofts, a broch and snow-capped bens | The Cailleach, the Winter Warden |
| **Yamato Province** (ancient Japan) | The Golden Pavilion on a still lake, a floating torii, White Heron Castle (stone ishigaki base, five storeys, chidori gables, golden shachihoko), the Mountain of a Thousand Torii with a fox shrine, a five-storey pagoda temple with its cloister, the Great Buddha Hall (enterable, with a seated Buddha), a keyhole tomb ringed with haniwa, the Field of Swords, roadside lanterns and Jizō statues, and a sacred snow-capped mountain on the horizon; and on stone plinths of their own: the Temple of the Stone Garden (raked gravel, fifteen stones), the Kumo-no-yu hot spring inn (wade in to heal; snow monkeys), the Bamboo Path to a black-wood shrine, the Hidden Village of Iga (a ninja dojo and a course of posts), the thatched Teahouse of the Moon and a sumo ring | Ō-Tengu, the Storm Warden |
| **Kingdom of Anuradhapura** (ancient Sri Lanka) | Ruwanweli Seya on its elephant-wall court (vahalkada frontispieces, moonstones, guardstones, prayer flags), the red-brick Jetavana mound, the pillared Thuparama vatadage, the Sri Maha Bodhi on golden-railed terraces, the stepped Twin Ponds with their naga stone, the rock temple of Isurumuniya with bathing elephants, the Samadhi Buddha, the 1,600 pillars of the Brazen Palace, the Field of the Elephant Kings, Tissa Wewa with its bund and sluice, ambalama rest houses, and Mihintale and Abhayagiri on the horizon | Riri Yaka, the Blood Warden |
| **The Silk Road** | A dune sea, a palm oasis with a turning noria, a caravanserai with a tiled iwan gate and arcaded court, a mud-brick citadel with a turquoise-domed keep, wind-carved yardangs, a Buried City that rises out of the sand during sandstorms, beacon towers, a camel caravan walking the road, the Singing Sands and the snow-capped Heavenly Mountains | Azhdaha, the Dune Warden |
| **Angkor Jungle** (ancient Cambodia) | A temple-mountain of five lotus-bud towers in its moat behind a naga-railed causeway, Bayon's forest of smiling four-faced towers, Ta Prohm in the roots of silk-cotton trees, the Terrace of the Elephants, Phnom Bakheng on its hill, the Gate of Faces, the Churning Field, and the Tonlé Sap with a floating village on stilts. Monsoon rain floods the lake and the moat | Kala Rahu, the Eclipse Warden |
| **The High Himalaya** | The Tiger's Nest clinging to its cliff, the White Dzong with its golden-roofed utse, the Great Chorten with painted eyes and prayer wheels, two walkable rope bridges over the gorge, a mani wall, a glacier with seracs, a recurring avalanche, the turquoise lake, the Windhorse Plateau and a wall of snow peaks; yak herds on the pastures | The Migoi, the Snow Warden |
| **The Margin** (the edge of the scroll) | Ten paper islands drifting in the sky above a blank page: the Last Inked Page (the last garden with colour), the Floating Library, the Open Book, the Isle of Lost Letters, the Quill Spire, the Candle Lighthouse, the Torn Corner, the Unwritten Tower (an outline you climb on floating steps), Inkstone Reef and the Paper Crane Roost. Spiralling paper updrafts lift you up to each one. Below are the Scribe's Desk (a giant inkwell, quill and ruler) and the Blank Page. Further from the middle, and higher up, the world fades to a bare pencil sketch | The Blot, the Margin Warden |
| **Bagan** (old Myanmar, Act IX) | A dry plain scattered with some two hundred small brick temples and stupas: white Ananda with its four porches and golden spire, golden Shwezigon on its terraces guarded by chinthe, Dhammayangyi's brick pyramid with its bricked-up doors, tall white Thatbyinnyu, gourd-shaped Bupaya above the Irrawaddy, the Taung Kalat monastery on top of Mount Popa's volcanic plug, the Ogress's sandy court ringed with ruined stupas, and hot-air balloons drifting over it all. The royal city of Arimaddana has brick walls, gilded bell stupas on its towers, pyatthat-roofed gates guarded by chinthe lions and a Golden Pagoda viewpoint; stilt villages among toddy palms | Bilu Ma, the Ogress Warden |
| **Ravana’s Kingdom** (Lankapura, Act X) | Green hill country of the Hela legends under a western escarpment: Ravana Falls pouring off the cliff into its plunge pool and a river south (rings for an oruwa race), Ravana Cave dug into the cliff foot (a dark cavern with the king’s stone seat, lamp niches and wall paintings), the golden palace on the levelled top of Mount Trikuta (a hall of lion-footed pillars, the empty throne under a golden parasol, a white-and-gold tower of ten tiers, peacock guardians and a stair down the mountain), the ashoka grove of Ashok Vatika, the seven steaming hot wells of Kanniya, the red earth of Ussangoda up on the highlands, Weragantota where the Dandu Monara lands, and the Court of Ten Faces. The royal city of Alakamandawa is white and gold with gilded peacocks on its gate pavilions and the Peacock Tower viewpoint; three Sri Lankan villages | The Ten-Faced Shadow |
| **The Hill Country** (Kandy and Sri Pada, Act XI) | Tea hills ringing a valley with Kandy Lake in its heart (the white cloud wall along the shore, landing steps, a little island with the queen’s pavilion, and two oruwas to row): on the north shore the Temple of the Tooth behind its moat and lamp-lit bridge, with the carved-wave front wall, the gatehouse and makara arch, the Octagon with its red roof, the drummers’ hall and the golden canopy over the relic chamber; the Royal Audience Hall of carved timber pillars and the palace behind it; Sri Pada rising alone in the north-west, its stone stairway spiralling to the summit past lantern posts and four rest halts, with pilgrims carrying lanterns up and down it all day and night, and on top the shrine of the footprint, a bell and strings of flags; the royal palm avenue, great fig, orchid house and bandstand of Peradeniya; tea terraces on the eastern hills; and the Lampless Glade. The city of Senkadagala is lime-white under steep brown tile roofs with the Octagon Tower; three villages (Nallathanniya at the foot of the mountain, Degaldoruwa, the Ambewela tea lines) | Andhakara, the Lamp-Eater |
| **The Southern Shore** (Yala and the reefs, Act XII) | The dry south of the island: a red-dust plain of thorn scrub and banyans with the granite dome of Sithulpawwa in the middle (a stair up the slabs to a white dagoba, a cave temple underneath), Elephant Rock and the Leopard Rocks where four leopards lie out in the afternoon, three waterholes where the herds drink at dusk, the Yala Safari Lodge with its viewing deck on stilts and two jeeps, and the salt pans in the south-west. Along the east the Indian Ocean: a palm beach with oruwas and stilt fishermen, the Hikkaduwa coral garden shallow enough to dive from the shore (branching and brain coral, sea fans, a bleached patch, clams, fish schools and turtles), the Trincomalee wreck on her side in deep water beyond the reef, and Swami Rock standing out of the surf with its gopuram and a stair up from the beach. The city of Mahagama is ochre and whitewash under terracotta with the Lighthouse Tower; three villages (Kirinda on the beach, Tissa on its tank bund, Katagamuwa at the park gate) | Lunu Yakinni, the Salt Witch |
| **The Middle Kingdom** (ancient China, Act XIII) | Green karst towers standing in the Li River down the west (bamboo rafts and sampans, a dragon boat at Yangshuo), the Giant Buddha carved into a red sandstone cliff above the water with a temple on top, the Terracotta Army in rows in its pit below the stepped Lishan mound and its spirit way, rice terraces climbing the Dragon’s Backbone with water shining on every step, the granite Yellow Mountain with a stone stair to the summit pavilion and the welcoming pine above the sea of cloud, and the Firecracker Court in the north hung with red lanterns. The city of Chang’an is laid out in walled wards under grey tile roofs with the Great Wild Goose Pagoda; three villages (Yangshuo on the river, Hongcun by its half-moon pond, Longji on the terraces) | Nian, the New Year Beast |
| **The Birch Kingdom** (the Slavic forest, Act XIV) | Pine and birch woods round Lake Svetloyar, where the many-domed wooden church of Kizhi stands on its island (twenty-two silver onion domes, a tent-roofed bell tower) over the drowned city of Kitezh, whose gold domes glint just under the water; Baba Yaga’s hut on its hen’s legs behind a fence of bones lit by skull lamps; the stone at the crossroads; the great oak on the hill of Buyan wound with a golden chain, Koschei’s chest in its arms; Koschei’s black tower on its crag and his court of iron cages. The city of Novgorod is log houses and wooden streets inside a red-brick kremlin with St Sophia’s golden domes; three villages of log izbas with carved white window frames (Suzdal, Mstyora, Vladimirskoye on the lake shore) | Koschei the Deathless |
| **The Green Sea** (the Amazon, Act XV) | The Amazon winding wide and slow across the whole land, the black Rio Negro running beside the brown at the Meeting of the Waters, a long plank bridge on stilts to the north bank, giant water lilies in a lagoon with a landing and a canoe, the giant kapok tree with a spiral stair round its trunk up to a platform in the canopy, a tepui rising sheer out of the trees with its waterfall and a rock garden and cairn on top, the painted urns of the Marajoara mound, and Boiúna’s sandbar beach in the north with the track of the serpent across it. The city of Manaus is pastel stucco and iron balconies with the tiled dome of the opera house for its tower; three villages (Parintins and Novo Airão on stilts, Tefé of the potters) | Boiúna, the Great Serpent |
| **The Rhineland** (the Rhine and the Black Forest, Act XVI) | The Rhine running north to south down the west of the land, the white toll castle of the Pfalz moored on its island in mid-river with its pentagonal keep and corner turrets, the Lorelei’s slate cliff rising sheer from the east bank with a stair up its back and her bronze statue with golden hair on top, vineyards in rows on terraces up the east bank with a press house, the dark firs of the Black Forest filling the north-east with a grey-stone castle of slate-capped towers on its highest hill, the witch’s gingerbread house in its clearing (icing on the eaves, sweets on the roof, a candy-cane fence, the oven and the cage), Triberg’s house-sized cuckoo clock, and the Lorelei’s meadow at the river bend with willows and a heap of Rhinegold. The city of Cologne is half-timbered plaster and red tile with the cathedral’s twin openwork spires for its tower; three half-timbered villages (Bacharach and Rüdesheim on the wine road, Triberg in the Black Forest) | Lorelei, the Siren of the Rhine |
| **Anatolia** (Act XVII) | Lake Van in the west with the little island of Akdamar and its red sandstone church, the fairy chimneys of Cappadocia standing in their valley with cave doors and windows, balloons rising over them at dawn, the white travertine terraces of Pamukkale stepping down the hill with turquoise pools on every step, Mount Nemrut with the great stone heads of the gods sitting on its summit terrace, the T-shaped pillars of Göbekli Tepe carved with foxes, boars and cranes, and the stony plain with the ring of standing stones where the shepherds once tried to wall out the giant, with Ararat on the horizon. The city of Istanbul is whitewash and ochre under red tile and lead domes, with the Great Dome and its four minarets for its tower; three konak villages (Göreme among the chimneys, Şirince in the olive groves, Tatvan on the lake shore) | Tepegöz, the One-Eyed Giant |
| **Poland** (Act XVIII) | The granite Tatras along the north with Giewont, the Sleeping Knight, lying on the skyline and snow on Rysy, and Morskie Oko, the Eye of the Sea, in its cirque beneath them with the old mountain hut on the shore; the shaft house, salt heaps and glowing chapel door of the salt mine at Wieliczka; Malbork's red-brick walls and towers on their mound; the fallen giants and grazing wisent of Białowieża; and Wawel's limestone crag with the Dragon's Den and the dragon's statue at its foot. The city of Kraków is pastel townhouses and red brick round the market square, with St Mary's two unequal towers for its tower; three chata villages (Zakopane under the Tatras, Zalipie of the painted cottages, Kazimierz Dolny on the road) | Smok Wawelski, the Wawel Dragon |
| **France** (Act XIX) | Mont-Saint-Michel rising out of its bay with its ramparts, stacked houses and the abbey spire under the gilded archangel; Chambord's white château with its skyline of chimneys and turrets; purple rows of lavender on the plateau of Provence; the long lines of Carnac's standing stones; and the dark pine hills of the Gévaudan with the Beast's clearing among them, with Mont Blanc on the horizon. The city of Paris is cream limestone under slate mansards, with Notre-Dame's towers and the Gallery of the Chimeras for its tower; three mas villages (Gordes on its hill, Giverny of the water lilies, Roussillon on its ochre cliffs) | The Beast of the Gévaudan |
| **The Valley of Mexico** (Act XX) | Lake Texcoco filling the valley floor with the island city in its middle and long causeways out to the shore; the Pyramids of the Sun and the Moon in stepped stone terraces on the Avenue of the Dead at Teotihuacan; the Great Ball Court among the northern hills with its sloping walls and stone rings; the chinampas of Xochimilco, green garden plots in the lake shallows; and Popocatépetl smoking beside Iztaccíhuatl on the horizon. The city of Tenochtitlan is white stucco on its island, with the Templo Mayor's twin shrines for its tower; three adobe villages (Xochimilco of the flower fields, Coyoacán of the healers, Tepoztlán under its red cliffs) | Cipactli, the Crocodile of the First Sea |
| **Ayutthaya and Hạ Long Bay** (Act XXI) | Ayutthaya on its island ringed by rivers, with the Chao Phraya coming down from the north, a plank bridge into the city and the canal of the floating market; the three bell chedis of Wat Phra Si Sanphet among broken brick walls on the rice plain; a stone Buddha's head held in the roots of a banyan; and to the east the green sea of Hạ Long Bay with its sheer limestone towers, junks with ribbon sails, the floating houses of the fishermen, and the hidden cove reached along a sand spit. The city of Ayutthaya is whitewash and old brick under tiered orange and green roofs, with the corncob prang of Wat Chaiwatthanaram for its tower; three stilt villages (Bang Pa-In of the lantern makers, Damnoen Saduak of the floating market, Cửa Vạn of the pearl divers) | Thuồng Luồng, the Serpent of the Floods |
| **The Nile** (Act XXII) | The river winding north between its green floodplain and the red desert, with two sandbar fords and reeds and shadufs along its banks; the Theban cliffs along the west bank with the Valley of the Kings cut into them, its painted tomb doorways and the broken scales of the weighing; the Colossi of Memnon on the west bank; and on the northern desert the three pyramids of Giza with their gilded capstones, and the Sphinx lying before them. The city of Thebes is white-plastered mud brick with flat roofs, with the pylon of Karnak and its obelisk for its tower; three adobe villages (Deir el-Medina of the tomb-builders, Edfu, Kom Ombo) | Ammit, the Devourer of the Dead |
| **Joseon Valley** (ancient Korea) | Gyeongbok Palace (the Gate of Light with three arches, haechi guardians, rank stones, the throne hall on its terraces, a pavilion on a lotus pond), the Temple of the Buddha Land (cloud stairs, a cloister and the twin pagodas Seokgatap and Dabotap), the Fortress of Hwaseong (ring wall, watch pavilions, gates with barbicans, a beacon tower), the Star-Gazing Tower, a dolmen field, the Han River with two stone bridges, village guardian posts and the Seorak peaks; and on plinths of their own: a hanok guesthouse round its courtyard, a kimjang yard of onggi jars and salting cabbages, the Royal Tomb of Geonwon with its stone guardians and red arrow gate, the Hahoe mask-dance yard and a ssireum sand ring | Bulgasari, the Iron Warden |

Each zone also hides a **secret city** behind its hills: **Ravensmoor** (Tudor half-timbering and St. Corvin's Spire, Bone Meadows), **Galle Fort** (colonial verandas, a clock tower and a lighthouse on the ramparts, Lanka Highlands) **Kingsbridge** (Victorian brick and the Great Clock, Atlas of Wonders) **Dunmarrow** (granite, crow-stepped gables and a mercat cross, Northern Highlands), **Kyōhana** (an Edo castle town with plaster walls, tiled gates, a lacquered five-storey pagoda, a temple hall, a plaza torii and the Plum Blossom Teahouse, Yamato) **Hanyang** (a walled hanok capital with curved tile roofs, the green Palsang Pagoda, a palace hall, the Bosingak bell pavilion and the Willow Jumak, Joseon) and **Vijithapura** (lime-washed houses with timber verandas and terracotta roofs inside red-brick ramparts, the four-storey Ratnaprasada viewpoint tower, an image house, a plaza dagoba, moonstones at every gate and the Jaggery Ambalama, Anuradhapura) and **Marakanda** (flat-roofed adobe with wind-catchers and little domes, pointed gates, the Blue Minaret viewpoint, a madrasa under a ribbed turquoise dome, a hauz pool and the Caravan Chaikhana, the Silk Road) and **Yasodharapura** (teak houses on stilts under palm thatch, laterite walls, gates of faces with naga rails, the Tower of Faces viewpoint, a royal sala with tiered roofs and the Lotus Sala, Angkor) and **Dzongkhar** (whitewashed stone houses with timber top floors and flag poles, white towers with gilded finials, the golden-roofed Utse Tower viewpoint, a lhakhang, a plaza chorten ringed with prayer wheels and the Butter Lamp Inn, Himalaya) and **Marginalia** (paper houses outlined in ink, a third of them never filled in, and the Inkwell Tower viewpoint, the Margin). They stay fogged on the map until you find them.

The eastern zones also have **villages** joined by **roads**: Shirakawa-gō (steep thatched gasshō farmhouses), Ōmi Lakeside (with a water wheel) and the Tanada terraced hamlet in Yamato, and Hahoe (thatched choga houses behind stone walls), the Andong yangban village (tiled giwa houses) and the Baekdam hermitage in Joseon, and Wewa Gama by the tank, the Mihintale Road village and the Ritigala forest hamlet in Anuradhapura (mud huts round a Bo-tree shrine, with well sweeps, paddies and stilt watch huts), and on the Silk Road the Tash Rabat yurt camp (felt yurts, a fire ring, a horse-hair standard and corrals), the Oasis Hamlet and Caravan Well (adobe houses, shaduf wells, tandir ovens, melon patches and grape trellises), and Khmer stilt villages in Angkor (Srah Srang, Banteay and the Kulen foothills) with spirit houses, rain jars and paddies, and in the Himalaya the stone villages of Shingkhar and Lingshi and the black tents of Drokpa Camp, with chortens, mani cairns, prayer flags, barley terraces and yak pens. Each village has rice paddies with drying racks or vegetable fields with pepper mats, and its villagers plant the fields, chat by the well and lean in their doorways. They greet you when you come near and cower when Yakshas walk in.

Giant colossi walk the horizon of every zone. Each zone has its own palette tint, foliage (ink trees, palms, banyan, silver oak, bamboo, olive, cypress), roads, vehicles, banner sites and four mission givers.

### Default controls

| Action | Keyboard & mouse | Gamepad |
|---|---|---|
| Move / look | WASD / mouse | Left / right stick |
| Draw → loose arrow | **Hold LMB**, release (release inside the white-ring window = **Perfect Shot**) | RT |
| Melee / thrown weapon: combo · heavy | Tap LMB · hold LMB and release | RT |
| Switch weapon (Bow, Kastane, Chakram, Vel, Gada) | N or ` | LB + RB |
| Aim zoom | RMB | LT |
| Inks: Bone / Crimson / Azure / Dream | 1 / 2 / 3 / 4, mouse wheel | D-pad |
| Sprint · Jump/Glide · Crouch/Slide · Dodge | Shift · Space (hold in air) · C · Alt/X | L3 · A · B (hold) · B |
| Climb, mantle, wall-run, wall-jump | Jump at a wall or ledge while moving | A |
| Crow form | Q | Y |
| Interact: talk, accept mission, enter/exit vehicle, plant banner, revive, shop, synchronise a viewpoint, break a cage (hold), pat your pet | E | X |
| Bow bash · silent takedown (behind or unseen) · air assassination (while dropping onto a Yaksha) | F | RB |
| Hide: crouch in a hay cart, or walk slowly with a crowd | C | B |
| Powers 1 / 2 / 3 · Ultimate (Thunder Sigil) | Z / R / T · G | LB + X / Y / B · LB + A |
| Brush Sigil (hold and draw a shape) | MMB or H | LB + L3 |
| Quick items: Kothala herb / Ink vial / Ceylon tea | 5 / 6 / 7 | LB + D-pad |
| Inventory · Journal · Hero skills · Achievements & codex · World map | I · J · K · L · M | Menu / View |
| Emote & ping wheel (hold, move mouse, release) | B | LB + D↓ |
| Photo mode (and trailer camera inside it) | F2 | — |
| Chat (co-op) | Enter | — |
| Driving: throttle/steer · handbrake · boost · horn | WASD · Space · Shift · F | Sticks · A · L3 · RB |
| First / third person · Shoulder swap | V · Tab | R3 · LB + R3 |
| Stealth tools: whistle · throw a stone · pet (tap = send, hold = stay) | Y · U · O | Hold View + X · Y · B (tap View alone = map) |
| Mounts: dismount · rein in · gallop/charge · whinny/trumpet · loose/strike | E · Space · Shift · F · LMB | X · A · L3 · RB · RT |
| Harbour sloop: sail · steer · bow cannon | W · A/D · LMB | Left stick · RT |
| Pause | Esc / P | Start |

**One-handed play and assists:** **Controls → Layout** offers three one-handed schemes besides Standard. *One hand: mouse* walks where you look while you hold the right button; the left button looses, the wheel picks ink, the middle button interacts, and the side buttons jump and dodge. *One hand: left* is keyboard only, with WASD to move, Q/E to turn, R/F to look up and down, Space to draw and loose, C to jump and G to interact. *One hand: right* uses the arrow keys and numpad, with numpad 4/6/8/2 to look, 0 to loose, Enter to jump and 5 to interact. Any layout can still be rebound key by key, and new look-key actions let any layout turn the camera without a mouse. **Settings → Assists** tunes each part of the challenge on its own: aim assist strength (gamepad and touch), stealth leniency (Yakshas notice you up to 2.5× slower), damage taken (25–150%), timer leniency (timed missions and world events run up to twice as long) and the width of the perfect-draw window (up to 3×). None of these apply in PvP.

**Phones and tablets:** on a touch screen the game shows on-screen controls (turn the device sideways). Touch and drag anywhere on the left half for a floating stick; push it to the rim to sprint. Drag anywhere else to look. The thumb cluster on the right has the red loose button (hold to draw, drag while holding to aim, lift to loose) plus jump, dodge, bow bash, aim, interact, crow, crouch, next ink and switch weapon. The four powers sit along the bottom and show their cooldowns, and the menu, map, bag, journal, herb and photo buttons run along the top left. **Settings → Touch controls** turns them on or off for any device and sets button size, opacity and look speed. It also has a left-handed layout that puts the buttons under the left thumb. While the touch controls are up, the HUD drops its own power and ink bars.

Every binding can be remapped in **Controls**, and gamepad prompts follow the connected controller (Xbox / Steam Deck letters, PlayStation shapes, Nintendo letters) or the **Button prompts** setting. **Settings** covers camera, audio (with the adaptive soundtrack toggle), graphics (quality presets, dynamic resolution, ink lines, grain, weather, day/night, kill-cam), interface and language, accessibility (colour-blind filters, UI scale, sound captions, readable fonts, toggle sprint/aim, reduced motion), streaming and privacy.

### What's in the game

**Story and world**
- **Campaign:** twenty-three acts and a hundred chapters, from the Trial of the Kastane in the meadow through the Last Page in the Colosseum and the Grey Lady in the Northern Highlands to the Red Inkstone in the East and the Scribe’s desk in the Margin, and on through Bagan, Ravana’s Kingdom, the Hill Country, the Southern Shore, the Middle Kingdom, the Birch Kingdom, the Green Sea, the Rhineland, Anatolia, Poland, France, the Valley of Mexico, Ayutthaya and Hạ Long Bay and the Nile to the Gathering of Inks back in the Margin, with in-engine cutscenes. Steps include arena trials (waves of Yakshas, sometimes timed), weapon trials, mission chains, headshot / reaction / mask goals and hero-level gates. Chapters can reward weapons early. Older saves carry over by chapter id. The tutorial covers the first ten minutes. Finished chapters filmed in your current zone can be replayed from the journal.
- **Act V · The Red Quill:** a red-iron quill leads to the secret cities. Edmund of the Ravensmoor watch, Leela the Galle harbour pilot and Inspector Ada Crane of Kingsbridge help you hunt three lieutenants of the Red Quill (Brother Malverne, Captain Varga and Lady Hester Vane) through rescue raids, viewpoints and stealth, before Lord Ashgrave waits for you in the finale. Stories finished before v0.4 continue into Act V.
- **Act VI · The Unwritten North:** five chapters in the Northern Highlands with Isla MacRae, ending with Morwen, the Grey Lady, who has her own boss phases. Thane Corrach rules Dunmarrow for the Quill. Finished stories continue into Act VI.
- **Act VII · The Eastern Road:** eight chapters across Yamato and Joseon. The red ink was ground from a red inkstone, split between two lords of the East. With Tomoe, the onna-musha who keeps Kyōhana's gates, you climb the Kyōhana Pagoda, stop a ronin and the nine-tailed fox of Inari, assassinate Lord Kurogane in White Heron Castle and defeat Ō-Tengu on the Field of Swords. In Joseon, Seo-yeon the royal archer helps you clear the eastern pass, banish the dokkaebi, relight the beacon fires and bring down Bulgasari, before Minister Gwak (with his own boss phases) waits behind the Gate of Light. Finished stories continue into Act VII.
- **Act VIII · The Scribe’s Past:** six chapters through the far provinces to the Margin. Under the red ink, Rhea finds the Scribe’s own early hand, and in the margin of his first page two names: yours, and Akane’s. In Anuradhapura you defeat Riri Yaka. On the Silk Road you walk the secret of paper to Marakanda’s east gate with Aigerim and face Azhdaha. In Angkor you fly with Chenda’s hornbill and face Kala Rahu. In the Himalaya Lama Karma breaks the Scribe’s seal and you face the Migoi. Then the Margin: the Scribe’s desk, the loose pages, the Blank Page held against the Blot’s Yakshas, and finally the Blot itself, the first spill of red ink, where the scroll began. Akane appears between chapters, and the Scribe’s confession explains her. Finished stories continue into Act VIII; translated into all 18 languages.
- **Act IX · The Thousand Temples:** three chapters in Bagan. Rhea writes that someone on the temple plain is copying the Scribe’s red ink, and ogres in red lacquer masks have come out of the ruins. Ashin Nanda sends you after the thing in Ananda’s corridors; Daw Thiri of Myinkaba traces the masks to a buyer who signs himself “the Copyist”; you walk Zaw the Nat Medium to Mount Popa, where the nats reveal the Copyist is a page the Scribe tore out and threw away; you hold Shwezigon against his ogres; and at the Ogress’s court you defeat Bilu Ma and write the Copyist’s last line. A new enemy family, the Bilu ogres (stonehide: body shots do 25% less, aim for the head), fifteen NPCs and fifteen missions (a boat race on the Irrawaddy, kites over the spires, a jaggery caravan of elephants, lacquer and parasols to recover, the Bricklayer’s Curse), a champion, bounties, camps, shrines, lore pages, codex entries, the Guardian of the Thousand Temples gear set, and Burmese music, wardrobe and monks in red robes. Finished stories continue into Act IX; mission, codex and story text are translated into all 18 languages.
- **Act X · Ravana’s Kingdom:** four chapters in Lankapura, the realm of the Hela king in the Sri Lankan legends — healer, musician, scholar and builder of the flying peacock chariot. Rhea writes that someone has stolen the king’s ten faces and is wearing them: a shadow of the Scribe’s red ink that wants the land to have only one telling. You banish the masked thing behind Ravana Falls and find the paintings in Ravana Cave scratched out; at Weragantota Vishva the Wright hands you the mended **Dandu Monara**, and you fly it up to the red plain of Ussangoda; you hold Ashok Vatika as the Shadow’s Yakshas come to burn the grove; and at the Court of Ten Faces you defeat the Ten-Faced Shadow, and every face goes back on the palace tower. Sixteen NPCs and sixteen missions (a sky race in the Dandu Monara, an oruwa race down the falls river, the lamps of Ravana Cave, water from the seven wells, a cinnamon caravan of elephants, the usurper on the empty throne), a champion, bounties, camps, shrines, lore pages, codex entries, the Guardian of the Hela King gear set, and Hela music and wardrobe. Finished stories continue into Act X; mission, codex and story text are translated into all 18 languages.
- **The Dandu Monara (I11):** King Ravana’s peacock chariot, a new flying vehicle parked at Weragantota and on the palace terrace. Forward builds speed, Jump climbs, and with speed it glides, losing height only slowly; slow down and it sinks, and it settles wherever it touches ground. It banks into turns in the air and turns on the spot on the ground. Its wings beat hard to climb and slowly to cruise, and fold back along its body on the ground; its fan of eyed tail feathers trails in flight and opens when it lands. Walls, towers and trees stop it at any height they reach. You can shoot or strike from the throne while it flies, and a new *skyrace* mission type hangs big rings in the sky that only count from the chariot.
- **Act XI · The Lantern Road:** four chapters in the Hill Country. Up in the hills the lamps are going out, and in the morning there is soot on the stones in the shape of teeth. You hunt the Lamp-Eater’s hound in the palace grounds for the Diyawadana Nilame; walk beside the Esala Perahera all the way round Kandy Lake while Yakshas go for the Maligawa tusker; climb Sri Pada by lantern light with Sudu Amma and watch the sun come up from the summit; and in the Lampless Glade you defeat Andhakara, the Lamp-Eater, and every lamp he swallowed comes back, all the way up the mountain. Fifteen NPCs and fifteen missions (the Perahera, an oruwa race round the lake, the fallen lanterns of the pilgrim path, a crow race up to the summit bell, tuskers walked down from the estates, the dancers’ silver, a photo book for the herbarium), a champion (the Mist Raksha), bounties, camps, lore pages, codex entries, the Senkadagala gear set, and Hevisi music and Kandyan wardrobe. Finished stories continue into Act XI; mission, codex and story text are translated into all 18 languages.
- **Act XII · The Salt Witch:** four chapters on the Southern Shore. In the dry south the waterholes are turning to brine and the reef is going white. You take a jeep out at dawn to photograph a leopard, an elephant and Sithulpawwa for Ranger Dissanayake and climb to the dagoba on the rock; track the salt-crusted Yaksha that soured the big waterhole with Kumari the Tracker; learn to dive with Ayesha, gather the pearls of the coral garden and go down to the wreck off Trincomalee; and on the salt pans you defeat Lunu Yakinni, the Salt Witch, and the reef starts going pink again at the edges. Fifteen NPCs and fifteen missions (the morning drive, an oruwa race round the reef, the ship's bell from the wreck, flowers up Swami Rock, the herd walked down from Tissa, the salt cart to Kirinda, the queen's story pages in Mahagama), a champion (the Surf Raksha), bounties, camps, lore pages, codex entries, the Mahagama gear set, and rabana-and-surf music and Ruhuna wardrobe. Finished stories continue into Act XII; mission, codex and story text are translated into all 18 languages.
- **Act XIII · The Middle Kingdom (Phase 8):** four chapters in ancient China, the first of the new lands for players around the world. Far to the north-east, where the Silk Road ends, the Li River is forgetting itself: its karst peaks blur a little more every night. You photograph the river, the Giant Buddha and a monkey for Boatman Huang and climb to the temple above the Buddha; clear the clay-cracked Yakshas out of the Terracotta Army’s pit for Keeper Wu; recover the welcoming pine’s cones on the Yellow Mountain with Abbot Huiming and climb above the sea of cloud; and in the Firecracker Court you bring back noise, fire and red to defeat Nian, the New Year Beast, who stole every red lantern so the year would never turn. Ten NPCs and ten missions (photos on the Li River, incense up the Buddha’s cliff, a dragon-boat race, defending the Longji terraces, cloud-and-mist tea ridden to Chang’an, Li Bai’s and Du Fu’s scattered poems, a swallow kite over the roofs, red lanterns for the west gate), a champion (the Stone Lion), bounties, four camps, lore pages, codex entries, the Chang’an gear set and a level-60 milestone, guqin-and-dizi music and Tang wardrobe. Finished stories continue into Act XIII; mission, codex and story text are translated into all 18 languages.
- **Act XIV · The Deathless (Phase 8):** four chapters in the Birch Kingdom, the Slavic forest of the fairy tales. North of the steppe the birch woods are losing their paths and the domes of the island church are fading into the mist. You photograph the church, its bell tower and a deer for Ferryman Grigory and row across to Kizhi; clear the Yakshas wearing skulls off Baba Yaga’s fence with Old Marfa; dive for the bells of drowned Kitezh with Fedot the Bell-Ringer and climb to the oak of Buyan; and in his court of iron cages you carry Koschei the Deathless his own death — the needle in the egg in the duck in the hare in the chest. Ten NPCs and ten missions (the Sea King’s boat race, lamp oil for the crossroads, defending Suzdal, lime-blossom honey for the prince, Novgorod’s birch-bark letters, the Firebird’s feather over the roofs, blini for the gate in Butter Week), a champion (the Leshy), bounties, four camps, lore pages, codex entries, the Novgorod gear set and a level-65 milestone, gusli-and-svirel music, and a new log-izba village style. Maslenitsa and Kupala Night now live here. Finished stories continue into Act XIV; mission, codex and story text are translated into all 18 languages.
- **Act XV · The Great Serpent (Phase 8):** four chapters in the Green Sea, the Amazon. Where the Rio Negro meets the Amazon the black water and the brown have never mixed — until now, and the forest’s colours are running into the river with them. You photograph the Meeting of the Waters, the giant lilies and a monkey for Captain Raimundo and cross the plank bridge; clear the Yakshas out of the kapok’s canopy for Dona Iracema; gather the orchids of the lost world on top of the tepui with Professor Bento; and on the sandbar where the river bends you face Boiúna, the Great Serpent, who has coiled every stolen colour of the forest round herself. Ten NPCs and ten missions (Marajoara paint run to the mound, the Boi-Bumbá canoe race, the drums of Parintins, açaí ridden to Manaus, the opera’s lost score, an escaped macaw over the roofs, cold guaraná for the band), a champion (the Mapinguari), bounties, four camps, lore pages, codex entries, the Manaus gear set (the last chapter gives the bow), flute-and-rain-stick and choro music, and a new belle-époque city style. The Festa Junina now lives here; Carnaval stays in every land. Finished stories continue into Act XV; mission, codex and story text are translated into all 18 languages.
- **Act XVI · The Siren (Phase 8):** four chapters in the Rhineland. Back across the sea the castles along the Rhine are fading like old prints and the boatmen have stopped singing: someone is collecting a toll from the whole land, and the toll is colour. You photograph the Pfalz, the Lorelei rock and a deer for Skipper Anneliese and reach the toll castle on its island; clear the Yakshas from the gingerbread house with Old Gretel (who pushed the witch into her own oven seventy years ago); gather the stolen cogs of Triberg’s great cuckoo clock for Matthias the Clockmaker and climb to the castle on the Black Forest’s highest hill; and in the meadow below her rock you face Lorelei, the Siren of the Rhine, who is singing the colour out of the land. Ten NPCs and ten missions (new wine run to Bacharach, a boat race past the Lorelei, the dance at Triberg, Black Forest cake ridden to Cologne, the cathedral’s lost plans, a chimney sweep’s lucky round, Eau de Cologne for the west gate), a champion (the Erlking), bounties, four camps, lore pages, codex entries, the Cologne gear set and the level-70 milestone, zither-and-horn and barrel-organ music, a new rhenish city style and a half-timbered village style. The Winter Markets now live here. Finished stories continue into Act XVI; mission, codex and story text are translated into all 18 languages.
- **Act XVII · The One-Eyed Giant (Phase 8):** four chapters in Anatolia. On the high plateau where Europe meets Asia the dawn has stopped coming: the balloons of Cappadocia rise into a grey sky, and the shepherds say a one-eyed giant has been drinking the colours of the morning. You photograph the fairy chimneys, the pools of Pamukkale and an eagle for Kerem the Balloon Pilot and reach Göreme; drive the Yakshas off the summit terrace of Mount Nemrut with Defne the Archaeologist, where the gods' heads face the sunrise; gather the five carved stones of Göbekli Tepe, the oldest temple in the world, for Old Halil; and on the stony plain you face Tepegöz, the One-Eyed Giant of the Dede Korkut tales, with the stolen dawn shining in his eye. Ten NPCs and ten missions (a wedding kilim run from Şirince to Göreme, a boat race round Akdamar, defending the caves of Göreme, apricots ridden to the bazaar, Istanbul's lost İznik tiles, a rooftop chase after the Sultan of Cats, tea for the west gate), a champion (Şahmaran, Queen of Serpents), bounties, four camps, lore pages, codex entries, the Istanbul gear set and the level-75 milestone, oud-and-kanun music, a new ottoman city style and a konak village style. Hıdrellez now lives here. Finished stories continue into Act XVII; mission, codex and story text are translated into all 18 languages.
- **Act XVIII · The Wawel Dragon (Phase 10, X9):** four chapters in Poland. For seven hundred years the trumpeter of St Mary's in Kraków has played the hejnał every hour and broken off in the middle of a note; this morning no note came at all, and smoke is curling out of the Dragon's Den. You race over the roofs to the tower for Bartek the Trumpeter and stand in the market square; clear the Yakshas from the salt mine at Wieliczka for Old Kinga, whose salt the dragon fears; photograph the Tatras for Łucja the guide and stand on the shore of Morskie Oko under the Sleeping Knight; and before Wawel Hill you face Smok Wawelski, whom a shoemaker once beat with a sheep full of sulphur. Eleven NPCs and missions (Malbork's lost keys, paint run from Zalipie to Kazimierz Dolny, a boat race round Morskie Oko, defending Zakopane, oscypek ridden to Kraków, amber beads, bagels for the west gate, and Janosik the highwayman, who joins you with his own side story), the strzyga family (when one falls, its second soul rises), Komtur Ulrich of the Black Cross in his fort, Południca the Lady of Midday as champion, bounties, four camps, lore, codex, the Kraków gear set and the level-80 milestone, highland and cimbalom music, a new polish city style and a chata village style. Finished stories continue into Act XVIII; mission, codex and story text are translated into all 18 languages.
- **Act XIX · The Beast of the Gévaudan (Phase 10, X9):** four chapters in France. The bells of Notre-Dame have woken Paris every morning for eight hundred years; this morning they did not ring, and from the pine hills of the Gévaudan comes a howl the old women remember. You race over the roofs to ring the great bell for Old Thibault and stand before Notre-Dame; cross the bay on the tide to drive the Yakshas off Mont-Saint-Michel for Sister Yvonne; photograph the lavender for Mireille and reach Gordes; and in a clearing among the pines you face the Beast of the Gévaudan, which the king's own hunters never caught. Eleven NPCs and missions (Chambord's hunting horns, water lilies run from Giverny to Gordes, a boat race round the Mount, defending Gordes, goat cheeses ridden to Paris, a fairy tale's lost pages, bread for the west gate, and Aurore the poacher, who joins you with her own side story), the loup-garou family (much faster in packs), Sire Gaston of the Black Hound in his fort, the Tarasque as champion, bounties, four camps, lore, codex, the Paris gear set and the level-85 milestone, hurdy-gurdy and accordion music, a new parisian city style and a mas village style. Finished stories continue into Act XIX; mission, codex and story text are translated into all 18 languages.
- **Act XX · The Fifth Sun (Phase 10, X9):** four chapters in the Valley of Mexico. The people of the valley say this is the fifth sun, and that the four before it were swallowed; this week it has risen later and paler every morning, and the sky-watchers on the Templo Mayor say something below the earth is drinking its light. You race over the roofs of Tenochtitlan for Mixtli the Sky-Watcher before the sun clears the volcanoes and stand before the Templo Mayor; drive the Yakshas off the Pyramid of the Sun at Teotihuacan for Nochtli the stonecutter; race a canoe across the lake for Yaretzi of the chinampas and reach Xochimilco; and in the Great Ball Court you face Cipactli, the crocodile the gods tore apart to make the world, who is swallowing the sun so that it can put itself back together. Eleven NPCs and missions (the jade masks of the Pyramid of the Moon, flowers run from Xochimilco to Coyoacán, defending Coyoacán, cacao ridden from Tepoztlán, quetzal feathers over the rooftops, chocolate for the west gate, and Citlali the Chichimec archer, who joins you with her own side story), the nahual family (it pounces from a few metres away), Ocelotl the tribute taker in his stockade, the ahuizotl as champion, bounties, four camps, lore, codex, the Tenochtitlan gear set, clay-flute and slit-drum music, a new aztec city style, and adobe villages. There is no milestone level at 89; the next one comes at 90. Finished stories continue into Act XX; mission, codex and story text are translated into all 18 languages.
- **Act XXI · The Dragon’s Pearl (Phase 10, X9):** four chapters in Ayutthaya and Hạ Long Bay. Every night for a week the river round Ayutthaya has risen past the oldest flood mark on the pillars, though no rain has fallen, and gone back out in the morning like something breathing. You race over the roofs to ring the flood bells for Grandmother Noi and stand before the prang of Wat Chaiwatthanaram; drive the Yakshas off the gilded chedis of Wat Phra Si Sanphet for Somsak the gilder; race a boat among the stone islands of the bay for Old Hùng the junk captain and reach Cửa Vạn; and in the hidden cove you face Thuồng Luồng, the serpent of the floods, who has been gathering back the pearls the dragons spat into the bay and wants to become a dragon itself. Eleven NPCs and missions (lanterns for Loy Krathong, the votive tablets round the Buddha in the banyan, mangoes run to Bang Pa-In, defending Cửa Vạn, silk ridden to the city, gold leaf over the rooftops, boat noodles for the east gate, and Mai the pearl diver's daughter, who joins you with her own side story), the phi pop family (it thins to mist for a moment after each hit, so space your shots), Hắc Long the pirate of the black junk in his stockade, the krahang as champion, bounties, four camps, lore, codex, the Ayutthaya gear set and the level-90 milestone *Keeper of the Dragon Bay*, piphat and đàn bầu music, and a new siamese city style. Finished stories continue into Act XXI; mission, codex and story text are translated into all 18 languages.
- **Act XXII · The Weighing of the Heart (Phase 10, X9):** four chapters on the Nile. In the Valley of the Kings the names of the dead are vanishing from the tomb walls, one sign at a time, and a soul whose name is forgotten is unmade. You run over the roofs of Thebes to light the lamps for the dead for Neferabu the scribe and stand before the pylon of Karnak; drive the Yakshas off the Great Pyramid at dawn for Inenet the mason; race a felucca up the river for Old Bata the boatman and reach Edfu; and on the floor of the Valley of the Kings you face Ammit, the Devourer of the Dead, who grew tired of waiting beside the scales and began eating the names instead. Eleven NPCs and missions (the river painted on the tomb walls, the ushabti scattered across the valley, bread run over the ford to Deir el-Medina, defending Edfu, papyrus ridden to Thebes, faience amulets over the rooftops, beer for the river gate, and Kiya the archer of Ta-Seti, who joins you with her own side story), the restless ka family (their gold death masks turn arrows from the front, so get round behind them), Sennefer the tomb-breaker in his stockade, the Sha as champion, bounties, four camps, lore, codex, the Thebes gear set and the level-95 milestone *Keeper of the Two Lands*, harp and sistrum music, and a new egyptian city style. Finished stories continue into Act XXII; mission, codex and story text are translated into all 18 languages.
- **Act XXIII · The Gathering of Inks (Phase 10, X10), the finale:** three chapters. Back at your keep in the Bone Meadows, Archivist Rhea lays the last words of every Warden side by side and finds they all served one master: the Erasure, the white that was there before the first line was drawn. Blow the war horn at your keep to call every land, then meet it on the blank page in the Margin. In *The Gathering of Inks* every ally you have recruited, from all the lands, fights beside you with townsfolk from every city to make up the host, holding the page against six waves of white shadows. *The Last Line* is the boss fight with the Erasure itself, a figure cut out of the page (three phases: the white shadows of old Wardens, then the page going blank around you). Finished saves from Act XXII continue into it.
- **Diving (I14):** in deep water, crouch to go under and jump to come back up. You have 40 seconds of breath (a blue bar on the HUD) that refills on the surface; at zero you rise and take damage every second until you reach air. Under the surface the world turns teal and the fog closes in, bubbles trail behind you, and you can't draw the bow or glide. Reaching the Trincomalee wreck counts for the story.
- **The Esala Perahera (I13):** in Kandy the Perahera is the whole procession — whip crackers clearing the way, flag bearers, fire dancers spinning wheels of flame, then five troupes of drummers, Kandyan ves dancers in silver headdresses and torch bearers, each led by a caparisoned tusker strung with lamps, and at the heart of it the great Maligawa tusker under its golden canopy with two escorts. About ninety people and eight elephants, every body part one InstancedMesh, so the whole procession is a few dozen draw calls. It walks once round the lake from the temple and back; protect the Maligawa tusker. On any other night, after dark, it walks its loop round the lake anyway.
- **Sri Pada by night (I12):** lantern posts and rest-halt lamps all the way up the stairway light up after dark, with soft halos so the lantern road reads as a necklace of lights from across the valley. While the pilgrimage chapter is open, the Hill Country stays dark. Up near the top a sea of cloud spreads out below; reach the summit in the dark and the sun comes up out of the clouds — the darkness lifts, the light comes in low and gold from the east, and the peak throws its long triangle of shadow across the clouds to the west. A minute later the sun goes back to its usual place.
- **Eastern missions:** twenty-two new missions, including the nine-tailed fox, the kappa of the lake, Obon and lotus lanterns, the Hahoe dance masks, the ink tiger above Andong, the silkworm baskets of Shirakawa-gō, rooftop runs over the kawara and the curved hanok eaves, crane and kite races, and pilgrim and scholar escorts along the village roads.
- **Caves:** walk into the Dambulla Cave Temple (Anuradhapura: a painted ceiling, a fourteen-metre reclining Buddha), the Catacombs of the Bone Saints (Bone Meadows: a vault dug under the meadow, ossuaries and a glowing flood of red ink) or the Crystal Caves (Himalaya: crystals that wake glowing blue when you load Azure ink). Inside, the light falls away and your lantern comes on; each cave has its own mission.
- **Seasons:** the year turns every twenty minutes of real time, the same for everyone in co-op. In the temperate valleys spring brings cherry blossom and drifting petals, autumn turns the maples red and the woods gold, and winter lays snow on the ground and the roofs, brings snowfall (Crimson fire dies fast, Yakshas lose sight of you beyond 40 m) and freezes the lakes hard enough to walk on. Lanka, Anuradhapura and Angkor swap a dry season of red dust for the monsoon; the Himalaya keeps snow most of the year; the Margin has no seasons. Pin a season in Settings → Graphics if you have a favourite.
- **Boats in the East:** scull a sampan across Yamato’s lake, down the Han or round the Tonlé Sap; stand on the ferry raft that poles itself across the Han between two landings, or step aboard the lantern-hung pleasure barge that drifts round Yamato’s lake. Three regattas race through rings on the water: the Obon lantern course, the Dano boat race under both Han bridges, and Bon Om Touk, the Khmer Water Festival race.
- **Eastern festivals:** each keeps to its season. **Obon** (summer, Ōmi Lakeside): defend the yagura drum tower from hungry ghosts while the Bon dance circles it under strings of lanterns. **Tanabata** (summer, over Yamato’s lake): fly the magpie bridge between the Weaver and Herdsman stars as the crow. **Chuseok** (autumn, Andong): bring in eight harvest baskets before the full moon rises, fend off the dokkaebi, then watch the ganggangsullae dance. **The Lotus Lantern parade** (spring): escort lantern bearers and a great white elephant lantern down the road into Hanyang. Out of season, the giver tells you when to come back (or pin the season in Settings).
- **Archery contests:** shoot for a personal best and the weekly leaderboards. **Yabusame** (Yamato): mount the white horse, gallop through the red gate and loose at three boards as you pass, with a bonus for time left. **Gungdo** (Joseon): ten arrows from the archers’ pavilion at a target 145 m away; mind the wind. **Dunu Shilpa** (Anuradhapura): hit whichever of eight targets has its red cloth raised before it drops. Talk to the judge for the rules and your best score.
- **Investigations:** four cases to solve — the Stopped Clock (Kingsbridge), the Offering Box (Kyōhana, for Magistrate Ōoka), the Burned Ledgers (Hanyang, for the King’s secret inspector) and the Empty Casket (Vijithapura). Walk up to the glowing clues to read them, then question the three suspects and accuse the one the clues point to. Accuse the wrong one and the culprit slips away until you reopen the case.
- **Defend the village:** four headmen (Tanada, Hahoe, Wewa Gama, Shingkhar) give you three kits and four gaps to fill — raise a palisade to block a road or light a brazier that burns whatever walks past — then four waves come down the roads for the village hearth, the last led by a brute.
- **Caravans:** four merchant runs along the trade roads — silk to Marakanda, salt down to Dzongkhar, pepper on the king’s elephants to Vijithapura, and mountain ginseng on the backs of Joseon’s bobusang peddlers to Hahoe. The caravan halts while bandits are on it and they spoil the cargo; you are paid for what arrives.
- **Photo commissions:** four painters want pictures — Old Hokusai (the Golden Pavilion by night, the Floating Torii, the Sacred Mountain, a deer), Kim Hong-do (the ssireum ring, the mask-dance yard, the jar terrace, the Star-Gazing Tower), Painter Kalu (the Ruwanweli Seya under the moon, the Samadhi Buddha, Isurumuniya, a wild elephant) and Pema the thangka painter (the Tiger’s Nest, the Great Chorten in snow, a yak). Open photo mode (P) and capture; a subject counts when it is near the middle of the frame, close enough and not hidden behind a building, in the right light or weather.
- **Puzzle shrines:** four shrines with a riddle on a stone tablet, solved with the bow. The Shrine of the Four Winds (Yamato) and the Shrine of the Singing Bowls (Himalaya): touch the stone to hear a melody, then strike the bells in the same order. The Shrine of the Five Directions (Joseon): feed each pillar the ink of its colour. The Shrine of the Sacred Fire (Anuradhapura): kindle all five lamps with Crimson before the first burns out. Each pays out once and stays lit.
- **Bounty champions:** a named elite roams the wilds of six zones — Shuten-dōji the sake-drinking oni (Yamato), Bulgae the fire-dog (Joseon), Kumbhakarna’s Heir (Anuradhapura), the Sand Khan (Silk Road), Rahu’s Shadow (Angkor) and the Old Yeti (Himalaya). Each wears a fixed Sanni mask (its trait), and either calls minions or heals between blows. Come near its lair and it appears with a WANTED banner and a boss bar; banish it for a big bounty, a Red Sun Seal and a codex page. Champions return every week.
- **Fishing, cooking and pottery:** face open water at any shore and cast a line; strike when the bobber dips. Each zone has its own catch (koi in Yamato, mandarin fish in Joseon, lula in the tanks of Anuradhapura, Mekong catfish in Angkor, snow trout in the Himalaya) and the silver moonfish rises only on moonlit nights. Cook at the fire in any village or city square: grilled fish skewers, Sri Lankan ambul thiyal, Korean maeuntang, or a Moon Feast. At the kilns of Kyōhana, Hanyang and Vijithapura, dig clay and throw a pot in three timed presses — a masterwork vase sells for a small fortune.
- **Level 40 and prestige:** heroes now level to 40, with a capstone tier in each tree from level 31 (Eagle’s Eye and Deadeye, Wellspring and Catalyst, Tempest and Stormrider). At 40 a hero can prestige: back to level 1 with a star, worth +2% damage and health for good (up to ten stars).
- **Weapon and ink mastery:** whatever lands the last blow on a Yaksha learns from it: the Ink Bow and the ink the arrow carried, or the Kastane, Chakram, Vel or Gada. Each of the nine tracks has five ranks (20, 60, 150, 300 and 550 banishes). A weapon rank adds 3% damage and 1% critical chance with that weapon; an ink rank adds 3% arrow damage with that ink and makes it 5% cheaper. Rank 5 earns a title (Bowmaster, Crimson Hand, Dreamwalker…). Mastery sits on the lifetime profile, so every hero shares it, and it shows under the skill trees; the Adept and Grandmaster achievements mark ranks 3 and 5.
- **New Game+:** a save slot whose story is finished offers New Game+ on the save screen: the story starts again from the Bone Meadows with your gear, shards and look. Each cycle (up to NG+9) gives Yakshas +50% health (Wardens +35%) and +25% damage, and pays +25% more shards. Since 0.13 New Game+ is **remixed**: a seeded share of Yakshas come as different kinds from new spots (with escorts from NG+2), and every Warden fights a fourth phase, **Ink Unbound** (both arena events at once, a moving weak point, two brute echoes). Starting New Game+ you can choose **the Scribe’s Test**: Yakshas +35% health and +40% damage, a tighter perfect draw, no healing out of combat and a shard penalty for falling alone, for ×1.5 shards and XP and a Scribe seal per Warden.
- **Challenge scrolls:** eight short arena levels on golden scrolls across Yamato, Joseon, Anuradhapura and the Himalaya, each with three waves and a twist (every Yaksha masked, no crow form, or lose no more than half your health). One star for finishing, two for beating the par time, three for a fast, clean run; 8, 16 and 24 total stars earn charms. Stars are listed under Challenges.
- **The Warden Gauntlet:** at an ink pot on the edge of the Margin’s Blank Page, dip an arrow in the red ink and the Scribe redraws every zone’s Warden in turn — ten boss fights back to back, each with its own moves and phases (at reduced health), with a short breather and some healing between them. Scored by Wardens beaten plus a time bonus, on a weekly leaderboard; clearing it pays a Warden Ember.
- **The Ink Tower:** a weekly roguelike climb in a ring brushed on the paper below the Unwritten Tower. Wet your brush at the ink stone and the Scribe draws floor after floor of Yakshas, more each time. Every other floor lays one of the Endless Siege curses on the climb, every cleared floor offers three boons, and every fifth floor ends in a Warden. The curse order, the boons on offer and the Wardens are all seeded by the week, so everyone climbs the same tower until it turns. Floors score more the higher and more cursed they are, plus a speed bonus; a fall, or stepping out of the ring, ends the climb and posts to the weekly board.
- **City life:** most townsfolk walk home after dark and come back at dawn; two lamplighters light the street lamps at dusk; umbrellas come out in the rain; every other day is market day. Distant townsfolk animate at a lower rate so busy cities stay smooth.
- **Notoriety:** being spotted, letting an alarm bell ring or killing a guard who saw you raises your notoriety in that city (Known, Noticed, Wanted). Wanted posters go up, human City Watch and Red Quill patrols walk the ring street, and sentries notice you faster. Tear posters down, bribe the herald, wear a city cloak as a disguise or hire a crowd to blend into.
- **City restoration:** a ledger in each plaza funds six projects (tavern, smithy, tailor, apothecary, honest watch, walls), each with a perk, a blue banner on the plaza and a coffer that pays out over time. Each city also sells its own gear set (Yeoman of the Watch, Harbour Pilot, Fog Detective, Ghillie of the Glen, Way of the Bow, Royal Archer of Joseon, Guard of the Moonstone, Caravan Guard, Temple Guardian, Archer of the High Passes) whose pieces unlock as the shops are restored.
- **City side missions:** courier runs on foot, rooftop ring runs and escorts with an ambush halfway, from three givers per city. Ziplines run from viewpoints and gatehouses, and pickpockets snatch shards and run.
- **Co-op contracts:** a contract board on each city square: *Twin Marks* (two lieutenants who must fall within 12 seconds of each other) and *Silent Hand* (no alarm allowed). The guard grows with the party and the reward is shared.
- **Galle harbour:** ring the harbour bell to start a smuggler raid, then sail the sloop and sink three waves of Red Quill boats with its bow cannon.
- **Secret cities and townsfolk:** twenty townsfolk per city in period dress walk the streets, browse stalls, sit on benches, chat, greet you and panic or cower when Yakshas come near; merchants call out their wares. Some buildings can be entered. A bell rings the hour.
- **Crowded streets:** beside those twenty, each secret city fills up with about 140 more people (Settings → Graphics → Crowd density, 0 to 2×, scaled by the quality preset). About a third stand chatting in groups round plazas, stalls, benches and doorways. The rest walk the streets in their own lanes, drift toward the busy centre, stop at corners, hurry in the rain and mostly go home at night. They scatter when Yakshas come, and they count when you blend into a crowd. The whole crowd is drawn in eight batched meshes: up close the nearest walkers borrow fully animated bodies, nearer people swing their arms and legs, and distant ones glide, so a packed city costs well under a millisecond a frame.
- **Market crowds:** on market days a line forms at every stall: the shopper at the counter haggles with a hand up, goes off with their goods after a few seconds, and a passer-by joins the back. Every third market day is a **grand market**: half as many people again come to town, the lines grow to five, and the city announces it as you arrive. Stall keepers now face their customers across the counter.
- **Road traffic:** the roads between villages and cities are busy too. Travellers walk them (some with a *pingo* — a shoulder pole with a basket at each end), pilgrims in white go by in bands of three, bullock carts with a humped ox and a thatched hood creak along, riders trot past, and merchants lead strings of pack horses with a drover at the back. Everyone keeps to the left, rests at a road's end and often takes another road on, carts and riders stop for you rather than run you down, walkers step aside, and all of them turn and run from Yakshas (the carters just stop and wait). Fewer people travel at night, rain hurries them, and the crowd density slider sets how many there are (about 40–90 per land).
- **Village life:** villages fill out beyond their handful of greeters. Farmers work the fields in rows, stooped over the paddies under wide straw hats and shuffling along as they plant; children play tag round the well (whoever is caught counts a moment, then gives chase); people wash clothes and fish at the nearest lake or river shore. Monks walk the roads to the temples in single file — saffron robes in Lanka and Angkor, maroon in the Himalaya, grey and black in Japan and Korea. Farmers and washers go home when the village gathers at dusk, the children play on until dark, the fishers stay out, and everyone runs indoors when Yakshas come near. The crowd density slider scales them too.
- **Crowd reactions:** people gather to watch. Start an archery round and onlookers walk up to line the range behind the shooting line (or stand behind the yabusame boards), cheering every hit and the final score. Fight Yakshas near a city or village and a ring of townsfolk forms at a safe distance and follows the fight: they cheer each kill, gasp when you take a heavy blow, scatter when a Yaksha comes at them (and creep back), and give one big cheer when the last one falls before going back to their day. Save a city from a raid and everyone nearby stops to cheer you — the full townsfolk too — while the nearest few walk up and thank you with a bow (the *āyubōwan*, palms together, up close).
- **Festival crowds:** a festival brings the region out — about 220 people at normal density (up to 360). They line both sides of the Perahera and Lotus Lantern routes three deep, turning to follow the procession and cheering as the tusker or the elephant lantern passes, with a troupe of whirling dancers out in front. At Vesak little crowds gather under every lantern while others stroll between them; at Obon and Chuseok an outer ring joins the dance with onlookers behind; at Tanabata the hillside fills with people looking up. Fireworks go up over the night festivals, a great volley bursts when one ends well, and then everyone heads home. Festival-goers scatter from Yakshas and drift back.
- **Crowd sound:** the background murmur now follows how many people are actually around you — near silence on a lonely road, a hum in a village, a roar in a packed square or at a festival — and a cheering bed swells whenever the people near you cheer. Over it, stall keepers call their wares on market days (synthesised voices through vowel formants), children laugh where they are playing, and temple gongs carry across the Buddhist lands. Every one of them shows up in the sound captions.
- **Militia:** once a land counts you as a **Friend** (regional reputation), raising a banner at one of its corrupted sites brings its townsfolk running from the nearest town to hold it with you — 3 volunteers for a Friend, 5 for an Ally, 7 for a Hero and 9 for a Legend. Spear-carriers (a *vel* in Lanka, a *woldo* in Joseon, a katana in Yamato) hold a two-deep ring round the banner and charge Yakshas that come near; every third volunteer is an archer shooting from the ring. They hit harder as you level, fall back wounded and limp home rather than die, and cheer with their weapons raised before going home when the site is won. They follow the Companions setting and only join solo campaign play.
- **Named regulars:** three people in every secret city have names, a daily round and a story — the baker who can't get flour while Yakshas hold the road, the old soldier who held the gate forty years ago, the young poet in love with the flower seller, the lamplighter, the worried mother whose boy ran off to see the giants, the street musician who wants a song about now. They walk the streets between their stall, their bench and the plaza by day and go home at night; a speech bubble floats over anyone with a new chapter. Each story moves on one chapter a day, some only after you've banished a few Yakshas or rescued townsfolk from a raid, and ends with a keepsake, shards and the city's good opinion.
- **Same crowds in co-op:** every player in a room now sees the same people in the same places. Guests follow the host's clock (so market days, the day cycle and festivals line up too), and city walkers and road travellers no longer wander at random: each follows a route that is a pure function of its seed and that clock, with every turn, stop and road taken decided by a hash, so a player who joins late computes exactly the same street scene. Market queues are drawn from the clock as well — the same faces in the same lines. Reactions to your own archer (stepping aside, carts stopping, fleeing or cowering from Yakshas, cheering) are local detours, after which everyone walks back onto their shared route. A player on a lower crowd density sees the same people, just fewer of them.
- **Hunting and tracking:** every in-game day three fresh trails start outside the villages: hoof or paw prints in pairs, with a rubbed sapling, a scrape or warm droppings now and then to tell you how close you are. Study the first prints and follow them; the next stretch shows ahead as you go, drawn over the grass so you can read it. Stags, wild boar, hares and ibex live in each land as you'd expect (ibex in the Himalaya and on the Silk Road, boar in the Khmer jungle). Crouch or it hears you; keep the wind in your face (the HUD tells you where it blows from) or it scents you from twice as far. A spooked animal bolts and lays a new run of prints to a fresh bed; scare it three times and it's gone for the day. Wounded animals leave a blood trail, and a wounded boar turns and charges. A clean kill — a headshot or one arrow — gives an antler or tusk on top of meat and hide: cook Hunter's Skewers and Venison Stew at the village fires, and craft a Hunter's Quiver, an Antler Talisman or a Tusk Amulet. Trails are the same for everyone in co-op, chosen from the zone and the shared day.
- **Taming mounts:** wild horse herds graze the open lands (bay, chestnut, black, grey, dun, palomino, and now and then a white) and wild elephants roam Lanka, Anuradhapura, Angkor and Bagan, where a white elephant is a rare sight. Creep up crouched — they hear and scent you like quarry — then hold Interact beside one to soothe it until it lowers its head. Climb on and it bucks: lean against it (left and right) to keep the balance bar off either end until it gives in, or get thrown and watch it gallop off. A tamed mount gets a name, joins your stable (up to four, kept on this device) and comes at your whistle in any land; whistle again with it beside you to call the next one. In co-op the others see your mount the moment you ride it.
- **Yaksha territory:** every land is split into four territories, one around each Yaksha camp (the city keeps its own peace). Crossing a border tells you whose land you're in. While a camp holds, its land is Yaksha land: warbands rise out of sight and come hunting you, bigger the more of the land they hold, and traders charge about 12% more. Free a camp and its land turns free: no warbands, and prices about 5% kinder. The Yakshas don't sit still: every four in-game days (twenty minutes) they may march on one of the camps you freed, more often while they still hold land nearby. The map marks the camp under attack and the HUD counts down; get there and beat two waves to hold it for shards and XP, or the camp falls back to them and you'll have to take it again.
- **Village rebuilding:** every village has four things the raids broke — its well, its granary, its watchtower and its shrine — marked by stakes, rope and a pile of planks. Bring shards and materials (clay, resin, hides, Yaksha horn, star petals) and the village rebuilds it, and people come back to work there: someone hauling the bucket at the well, porters carrying sacks from the granary, a lookout turning on the tower platform, villagers bowing at the shrine. The well restores your health and stamina, the granary has a meal waiting for you once a day, the watchtower's lookout marks Yakshas near the village on your map, and praying at the shrine once a day refills your ink and powers. Rebuild all four and the village holds a feast in your honour. Walking into a village tells you how far it has come back.
- **Ascension:** once a save's story is finished (or it is in New Game+), a black stele in every city plaza wakes up. Choose an ascension level from 0 up to the highest you've unlocked; each adds one rule on top of the ones before and adds 10% to every shard and XP reward (×2 at the top). The rules: Thicker Hides (Yakshas +20% health), Sharper Claws (+15% damage), Lean Harvest (herbs, vials and meals restore 25% less), Masked Hordes (far more Sanni masks), Wardens Unbound (+30% Warden health), Thin Ink (ink returns 20% slower), Restless Warbands (warbands twice as often), Swift Yakshas (+12% speed), No Quarter (every march window brings a counterattack) and No Second Draft (falling with no ally to revive you costs a tenth of your shards). Beat a Warden at your highest level to unlock the next; a gold notch lights on the stele for each one.
- **Daily Ink Vaults:** every day each land opens one vault: a stone ring around a turning disc of ink stands beside one of its landmarks (a different one each day). Step through and you're lifted into a sealed round chamber pinned high in the sky, where three waves and a masked champion come at you under the day's curse — Iron Skin, Quickened, the Horde, Masquerade, Brute Force, Regrowth or Volatile. Beat them and the reliquary opens: the first clear of the day pays 260 shards, an ember, masks and the day's relic (a rare or epic quiver, bow or charm); later clears pay a little. Fall off the edge or fall in battle and the vault casts you out, but it stays open all day. Vaults, curses and relics are seeded by the date, so everyone faces the same vault on the same day; they open in solo campaigns.
- **Raid rotation:** each week one land's Ascendant is the featured raid. It fights with two affixes drawn for the week — Enraged (35% faster below 30% health), Thralls (an extra wave of adds at 90% and bigger waves), Warded (it shrugs off every blow while its adds live), Swift Thralls, Regrowth (it heals 0.4% a second) or Masquerade (every add masked) — and pays half again as many shards plus an Ascendant's Sigil (two on the week's first clear). Six sigils and two embers forge the legendary Ascendant's Longbow. Walk up to any gong to see this week's featured raid and the next two; the rotation visits every land's Ascendant and is the same for everyone.
- **Trading and the guild hall:** in a co-op room, walk up to another archer and offer a trade; once they accept, both of you get the trade window. Put up items and shards, then lock: the swap happens only when both of you have locked against each other's latest offer, and any change unlocks both sides, so nobody can switch an offer at the last second. Starter and bound gear can't change hands. Every city plaza also has a clan hall: your clan's banner flies over a notice board listing the members and this week's points, and a shared stash chest holds anything tradable for your clanmates. The clan server confirms every deposit and withdrawal before anything leaves or enters your bag.
- **Live events:** twelve festivals on the real calendar — the Lunar New Year, Hanami, Aluth Avurudu, the Lotus Lantern Festival, Vesak, Poson, Tanabata, the Esala Perahera, Obon, Chuseok, Deepavali and the Long Night (lunar dates worked out from the moon). Each brings three limited-time challenges, a seal and shards, its in-game festival whatever the season, and a community goal everyone's play adds to. **Events** in the title and pause menus shows what is on, what is next and your seals.
- **Weekly photo contest:** every week has a theme — Face of the Warden, The Horde, Wild Hearts, Market Day, Lanterns at Night, Ink in the Rain, Side by Side, First Snow or Golden Hour — announced when you open photo mode. Every picture you capture is judged on the spot out of 1000: the subject has to be in frame and not hidden behind terrain or walls, then you score for how many, for placing the best one near a thirds point, for how much of the frame it fills, and for the right light or weather (a night or rain theme scores nothing without it). Your best of the week is kept with a small thumbnail and goes up on the new weekly photo board beside the other leaderboards.
- **Natural disasters:** every quarter hour or so of open-world play, the land itself turns on everyone, each disaster suited to where it strikes. A **wildfire** races through dry grass ahead of you, spreading every few seconds: Dream ink blooms smother the flames, but a Crimson blast only spreads them, and standing in the fire burns. An **earthquake** shakes the ground in bursts and sends boulders tumbling down the slopes, crushing whoever they hit, Yakshas included. A **sandstorm** swallows the desert lands in dust, wind tears at your arrows, and two waves of raiders ride in on it from upwind. In the Himalaya an **avalanche** breaks off the highest ground nearby and a wall of snow sweeps down: get out of its path, and watch it bury the Yakshas that don't. Each has a goal, a timer and a reward.
- **Rescue raids:** every few minutes inside a discovered city, Yakshas lock townsfolk in three iron cages around the ring street. Hold interact at each cage before the four-minute timer runs out. Freed townsfolk thank you and run indoors.
- **Checkpoints:** entering a city, synchronising a viewpoint, a rescue raid, a freed camp and each story step set a checkpoint; you respawn there when it is closer than the nearest banner.
- **A bigger world:** every zone now reaches 480 m (was 300 m). The old horizon ruins and great stupas are reachable landmarks. The outer ring holds 4 Yaksha camps per zone (clear the garrison to free it for good) and 10 ink shrines per zone (find them all for a reward). Fast travel from the world map to the zone start, reclaimed banners and freed camps.
- **Missions:** four givers per zone. Mission types are elite hunts, relic hunts, crow-form ring races and timed deliveries.
- **Weather:** clear, rain, mist, storm and dust follow a deterministic schedule shared by everyone in a room. Weather changes the ink: rain smears, mist narrows Yaksha sight, storms throw lightning, dust tints the paper. Rain also counts as a soak for ink reactions and puts out fires faster.
- **Day and night, festivals and wildlife:** Vesak lanterns and a Perahera procession with elephants, dancers and drummers. Elephants, peafowl, macaques, leopards, deer, egrets and other animals react to you, and each one is recorded in the codex.
- **The Colossus:** a giant from the horizon walks in to be fought. Each zone has a Zone Warden with telegraphed, multi-phase attacks.
- **Ink-painting the world:** Azure ink paints bridges across gaps and Dream ink grows vines you can climb.

**Combat and heroes**
- **Four inks:** each changes the arrow and the whole world palette.
- **Damage that lands:** a full-draw body arrow takes half a grunt; a headshot or perfect shot banishes it. Critical hits (10% base, ×1.8). In co-op the host no longer caps other players' hits.
- **Weapons:** the Kastane (Sri Lankan sword, fast combo, spin heavy), Chakram (thrown ring that cuts through a line and returns), Vel (long spear, javelin heavy) and Gada (war mace, ground slam that cracks masks). Unlocked by hero level or story rewards; damage grows with level; Arsenal tab in the inventory. Blades and throws work in co-op and Banner War.
- **Eastern weapons:** three more arms from the eastern provinces. **Shuriken** (level 4, from Iga): three iron stars leave the hand at once in a fan, flat and fast; the hand is free again at once, and the heavy throws a wider, harder fan. **Katana** (level 7, Yamato): quick two-handed cuts that crit often; the heavy is an iai draw-cut that dashes several metres through a line of Yakshas. **Woldo** (level 9, Joseon): the crescent-moon glaive, with the widest sweeps of any weapon and a whirling reap for its heavy. Each has its own mastery track and title.
- **Ink reactions:** combining inks on one Yaksha triggers steam, wildfire, overgrowth, shatter, pinned or thorns.
- **Powers and sigils:** five powers (choose three) plus the Thunder Sigil ultimate. Brush Sigils are shapes you draw to cast.
- **Sanni-mask Yakshas:** six masks (Naga, Gini Jala, Kora, Bihiri, Maru, Deva) with their own traits. Attacks are telegraphed.
- **Eastern enemy families:** out east the Blot draws each land’s own folk demons instead of masked Yakshas, each with its own colours, head and names for the grunt, brute and thrower, and one trait. **Oni** in Yamato (blue, red and yellow, two horns) enrage below 40% health and move 35% faster. **Dokkaebi** in Joseon (one horn) vanish and reappear six metres closer. **Ghuls** on the Silk Road (sand-wrapped) heal 20% whenever a blow lands. **Naga** in Angkor (cobra hood) shed their skin once when brought low, healing back to 60% and washing off ink marks. **Migoi** in the Himalaya (white fur, ram horns) can’t be rooted and shake off burns twice as fast. Since Phase 10 (X5) the five newest lands have their own too: **Jiangshi** in the Middle Kingdom (an official’s cap and a paper talisman) rise once more with 40% health unless finished by a headshot or fire; **Leshy** in the Birch Kingdom (antlers; their throwers are kikimoras) heal 3% a second once left alone for three seconds; **Curupira** in the Green Sea (flame-red crest) poison with their bite, four more hits over four seconds; **Kobolds** on the Rhine (pointed miner’s caps) burst when they fall; **Divs** in Anatolia (horned giants) have 40% more health and only stagger under a truly heavy blow. Each family fights with its own tactics. Wardens keep their own look; each family has a codex entry.
- **Stealth:** camp garrisons, raid guards and story targets are sentries. They patrol, see in a cone (blocked by buildings, shorter at night and in mist) and hear sprinting. A filling **?** over a sentry turns into a red **!** when you are spotted; it calls nearby guards and gives up if you hide or get away. Crouching, hay carts and crowds keep you hidden. Silent takedowns and air assassinations work on anyone who has not seen you.
- **Assassination contracts:** Act V targets are masked lieutenants with a sentry guard and a red marker. Killing one unseen pays a bonus.
- **Cinematic director (J1):** cutscenes cast stand-in actors — your hero in your own outfit and weapon, the quest-givers, Yakshas and Wardens — who walk, turn to each other, gesture, kneel, draw the bow, roar and move their mouths as they speak, while the live hero and NPCs step out of sight. Shots can be framed on the actors instead of fixed points: close-ups, over-the-shoulder dialogue that follows whoever is speaking, two-shots, wide establishing shots, low hero angles, reveals that rise past a shoulder, orbits and aerials, all scaled to the size of the subject. Shots cut in paper white, hard, with an ink wipe or from black; they can carry a title card, a sound cue (gong, drums, thunder, a roar, a horn), slow motion and a handheld camera, and the camera stays out of walls. Hold any key or button to skip.
- **Staged chapter scenes (J2):** every chapter's intro and outro is now acted out. When a quest-giver of that land speaks, the scene moves to their spot: your hero walks up, and the camera cuts over the shoulder and pushes in on whoever is talking. Red Quill villains and companion heroes appear in their own clothes; a Warden who speaks rises up with a roar, shot from below; the Scribe's narration and Rhea's letters play over shots of the hero. The authored landmark shots stay, and a Warden or villain speaking over one now stands where the camera looks. The first chapter of each act opens on the act's title card, and chapters that end with a Warden close on the hero, bow raised. All of it is worked out from the existing scenes (`shared/scenes.ts`), so lines, timings and translations are unchanged.
- **Checkpoint scenes (J3):** reaching a checkpoint plays a short scene (about six seconds, hold to skip) before its banner. First comes a beat that fits what you just did: whoever you spoke to points the way while your hero bows, arriving somewhere gets a slow orbit as the hero looks around, a fight or trial ends on a slow-motion low angle with the bow drawn, banners and Wardens get a cheer. Then the camera rises behind your hero's shoulder toward the next objective, under its title card. Scenes wait for a calm moment: never mid-siege, mid-boss, while flying, swimming, climbing, driving or down, in the tutorial, or within a few seconds of another scene. Every checkpoint of the 57 levels is covered.
- **Mission scenes (J4):** every mission in all fifteen lands has its own scenes. The first time a quest-giver offers one, they act out the briefing: a two-shot under the mission's title card and their role, then the pitch spoken over your shoulder, after which the usual dialogue opens with the reward and the accept prompt. Accepting sends the camera up behind your hero toward where the mission leads, under its title and objective. Finishing it plays the giver's thanks — face to face if they are close, otherwise over your hero cheering — under a "Mission complete" card. A finished mission waits for a calm moment (no Yakshas close by) and mission scenes stay off in co-op.
- **Boss scenes (J5):** when a land's Warden descends, world time all but stops for its entrance: the arena from above in thunder, the Warden roaring from below under its name card ("Lunu Yakinni — the Salt Witch"), then your hero drawing the bow past its shoulder; the real Warden waits, hidden, while its stand-in performs. Winning a land closes on your hero cheering as time slows and an aerial under a "Victory" card, before the end screen (unless the story's own outro takes the moment). Each of the ten bounty champions squares up as you close in, and claiming its bounty gets its own beat. The Red Quill's duels open with the villain stepping out — Ashgrave, Morwen, Minister Gwak — in their own looks, saying their first line. Their phase titles and taunts, and "Bounty claimed", are now translated into all 18 languages.
- **Land flyovers (J6):** the first time you arrive in each of the 20 lands, the camera sweeps in from the sky under the land's name card ("Kingdom of Anuradhapura — White dagobas above the ancient tanks"), glides past three of its landmarks with their names, then comes down to your hero shading their eyes and looking out. Each land plays once per profile; hold to skip. The story now waits for any scene to finish before it moves on, so a flyover and the chapter's opening never overlap.
- **Title intro and "Previously…" (J7):** the opening cinematic now crosses the newer lands too: the Golden Pavilion of Yamato, Angkor's temple-mountain swallowed by jungle, and Ravana's palace on its summit. Then comes a fight, where the heroine takes on a Yaksha pack on the spot with the camera circling her, before the title slam. Its captions are now translated into all 18 languages. Continuing a save opens on "Previously…": the Scribe retells the last two chapters under their title cards over shots of your hero, then names the chapter under way (hold to skip).
- **Cutscene options (J8):** Settings → Accessibility → **Cutscenes** offers *All scenes*, *Story scenes only* (chapter intros and outros plus the recap, without checkpoint, mission, boss or flyover scenes) or *Off*. With Off, the story carries straight on and every finished chapter can still be watched from the journal. The journal now says which land to visit to replay a chapter filmed elsewhere ("▶ Replay in Lanka Highlands"). **Subtitle size** (0.8–1.6×) and a **Subtitle backdrop** plate make dialogue easier to read. In co-op, scenes stay solo-only, so nobody is frozen in a cutscene while their friends fight on. All new text is translated into the 18 languages.
- **Voiced cutscenes:** the title intro is narrated by the Scribe in a deep, natural voice (he says the tagline as the title slams in), and every story cutscene, mission briefing, recap and villain taunt is spoken with neural voices, each character in their own voice, the same in every scene. Shots wait for a line to finish and the music dips under it. In other languages you hear the English voices under your subtitles. There is an ink name plate and typed-out subtitles, and mouths move with the voice. See [docs/VOICES.md](docs/VOICES.md).
- **Depth of play (0.11):**
  - **Squad tactics:** Yakshas fight as squads, each family in its own style.
  - **Wardens:** every Warden fight is a set piece, with weak points that move, an arena that turns against you and a finishing blow.
  - **Trick shots:** ricochets, pins, split shots, long shots, wind shots, skewers and a headshot Focus streak.
  - **Choices:** they change which cities thrive, who survives and which of five endings you get.
  - **Tales:** six hand-written stories in the secret cities.
  - See [docs/DEPTH.md](docs/DEPTH.md).
- **Look and feel (0.12):**
  - **Recorded motion:** heroes and Yakshas move on clips baked from CC0 hand-animated characters (walk, run, strafe, hit, death), retargeted onto the game's own rig so every custom body keeps its shape. Feet settle on slopes and heads turn toward threats and the player.
  - **Combat feel:** every weapon has its own hit freeze, camera kick and rumble pattern. Yakshas die in five ways, and stuck arrows quiver.
  - **Lighting:** a colour grade for each land, valley fog, sun glitter on water and soft shadowing from medium quality up.
  - **Close-up detail:** moss, cracks and ink stains on the ground, moss (or snow) and grime on buildings, and denser grass around the player.
  - **Recorded sounds:** CC0 footsteps, landings, impacts and birdsong under the synthesised sounds, with drop-in slots for more.
  - See [docs/LOOK-AND-FEEL.md](docs/LOOK-AND-FEEL.md).
- **Sounds of every land:** each land has its own ambience. Koels and cicadas in Lanka, bell crickets in Yamato, magpies in Joseon, surf and gulls on the Southern Shore, a howling wind in the Himalaya and paper rustling in the Margin, changing with night, rain, winter, caves and nearby water. Footsteps change with the ground. Swimming, diving, gliding and landings have their own sounds, and the world is muffled under water. Pausing, going down ("wasted"), getting back up ("reborn") and reaching checkpoints each have a sound, and the exploring music is calmer, with a soft hall reverb. See [docs/SOUND.md](docs/SOUND.md).
- **Voice:** Yakshas shout when they spot, lose, attack or hunt you ("Halt, you wretched worm!", "Hey, you!", "Stop right there!"), townsfolk greet, panic and thank you, and allies cheer. Lines are spoken with the browser's speech voices (British English when available), pitched per character, and always shown as speech bubbles. Volume and an on/off switch are in Settings › Audio.
- **Heroes:** twenty heroes with perks, deep wardrobe customisation, XP and levels, and skill trees with points to spend. The newest come from the secret cities: Edmund the Ravensmoor Longbowman, Leela the Galle Navigator, Ada the Kingsbridge Detective (sentries notice her 30% slower), Isla MacRae of Dunmarrow, Tomoe of Kyōhana and Seo-yeon of Hanyang. City allies you recruit fight beside you in solo play.
- **Eastern heroes:** three more from the far provinces. **Chenda, Apsara of the Temple Walls** (Angkor): +12% move speed and +10% stamina; her signature, Apsara’s Grace, makes sprinting cheaper and ink reactions hit harder. **Aigerim, Falconer of the Steppe** (Silk Road): +20% crow speed and +8% draw speed; Golden Eagle adds crow speed and critical chance. **Karma, Monk of the Great Chorten** (Himalaya): +12% health and +14% ink regeneration; Butter-Lamp Mantra adds ink regeneration and takes 10% less damage. Finish their side missions (the hornbill, the eagle and the Migoi) and they also join you as companions.
- **Heroes of the newest lands (Phase 10, X6):** five more, one from each of the five newest lands, each waiting in their land’s city with a mission that recruits them as a companion, an ability, a three-chapter side story that ends at their land’s Warden, and a signature skill. **Lan Ying, Crossbow of the River Watch** (the Middle Kingdom): +12% damage, draws 8% slower; Repeating Bolts looses a second bolt on a perfect release. **Vasilisa, Huntress of the Birch Woods**: noticed 20% slower, +5% move speed; the doll in her apron takes away fall damage. **Jaci, Blowgun Hunter of the Rio Negro**: +10% ink regeneration, noticed 15% slower; Curare makes marks last longer. **Ulrich, Crossbowman of the Black Forest**: +10% health, +8% damage; Woodsman’s Grit. **Kaya, Horse Archer of the Steppe** (Anatolia): +8% move speed, +6% draw speed; Parthian Shot widens the perfect draw. The wardrobe also has **face details** — a scar, war paint, a tattoo or freckles, in a colour you choose — that co-op partners see.
- **More people in each land (Phase 10, X7):** outside every village (or on the city's edge where a land has none) a few workers keep at the trade their land is known for, each with its own working pose and what lies by it — tea pickers among the bushes of the Hill Country and Lanka, rice planters bent double in the paddies of Yamato, Joseon and the Middle Kingdom, woodcutters over their logs in the Birch Kingdom, rubber and palm-sugar tappers at their trees, grape harvesters on the Rhine, carpet weavers at their looms in Anatolia and on the Silk Road, salt rakers on the Southern Shore, yak herders, porters, peat cutters and more. They go home at night and duck indoors when Yakshas come. Bring a city's named regulars a cup of tea — one a day — and the land thinks better of you each time; the fifth makes you a true friend and earns a present. Crowds have more faces: freckles on some, an old scar on a few, and a wider spread of builds. (Reputation is now kept for every land, not just the first eleven.)
- **Props that answer back (Phase 10, X8):** every land is set with things to shoot or smash, dressed in its own kit (paper lanterns in Yamato, Joseon and the Middle Kingdom, oil lamps in Lanka and the Hill Country, brass in Anatolia, stone in the Thunder Dragon kingdom, iron in the West). Oil jars by camp fires and in fort yards burst into burning ground; a lantern shot from its pole falls in a burst of flame; a beehive by the village fields lets out a swarm that stings and stuns whatever is under it; a bell rings and draws sentries over to look; stacks of logs on the slopes above the roads roll down when the rope is cut; crates and pots — in the open and inside the city's houses — break open for a few shards and sometimes a herb. Arrows and shield bashes both set them off, in co-op too, and spent props are put back after a while.
- **Companion upgrades:** companions grow a bond with you, from 1 to 5, as you banish Yakshas together. Each level makes their arrows hit harder and come faster. Bond 2 unlocks their own ability every 20 seconds in a fight: Edmund’s three-target volley, Leela’s and Karma’s healing, Ada’s Azure soak (set up a reaction), Isla’s snare, Tomoe’s triple-damage Petal Shot, Seo-yeon’s five darts, and Chenda’s and Aigerim’s bursts. At bond 4 they run to you and pull you up when you fall (every three minutes). They shoot at whatever you last hit. Under the skill trees, pick one to take along: they follow you into every zone, not just their own.
- **Companion side stories:** every ally has a three-chapter story of their own, unlocked at bonds 2, 3 and 4. Talk to them while they follow you to begin a chapter; progress counts only with them at your side. Edmund rings the Ravensmoor bell again; Leela climbs Sigiriya to watch the monsoon; Ada traces the first red ink to the Scribe’s desk; Isla plays the lament below the Grey Lady’s castle; Tomoe and Aigerim face their zone’s Warden again; Seo-yeon walks Hwaseong’s walls; Chenda dances at Ta Prohm and the Bayon; Karma climbs to the singing crystal. Each chapter pays shards. Finishing a story pays a keepsake and makes that ally’s ability come round a quarter faster.
- **Story choices:** three times the campaign stops and asks. After the White Heron: take Lord Kurogane’s blade (his katana is yours, whatever your level) or spare him (Tomoe’s bond grows and she gives you her charm). In the Margin: offer Akane a brush (she stops hunting you and leaves a gift) or challenge her (her final duel comes soon, at full strength). At the very end: keep the Scribe’s brush (ink flows 12% faster for good) or break it (arrows hit 6% harder for good). Choices are kept with each save slot.
- **Lore pages:** thirty-three loose pages of the Scribe’s notebooks, three in every zone, lie on dry ground near landmarks: a paper sheet over a blue ink ring, with a thin shimmer of light above it so you can spot it from a distance. Walk over one to read it; it joins the new Lore Pages section of the codex. Every page in a zone pays a bonus. Together they tell how the scroll was written: the meadow drawn first because grass forgives, the two apprentices under the Samadhi Buddha, the buried city that keeps surfacing, and the ink that never dried.
- **Player home:** a thatched, timber-framed cottage on clear ground south of where the story starts in the Bone Meadows. A red sign marks it for sale (1,500 ◆); buy it and the sign turns green. Inside, a trophy board lights a plaque for every zone’s Warden you have felled, a shelf shows up to five pots from your bag and a mounted fish once you have caught one, and a frame ticks off every lore page found. Sleep in the bed to wake at dawn, fully healed and rested (+10% XP for ten minutes).
- **Living economy:** merchants no longer pay a flat half price. Every land wants different goods: fish fetch half again as much on the Silk Road and in the Himalaya but little on the Lankan coast; Yamato and Joseon pay well for pottery; the Margin wants crafting materials. On top of that, a daily market swing (up to ±25%, the same for every player that day) moves each kind of goods in each zone, and selling a pile of the same goods in one place floods the market — the price sags with every sale and recovers over the next few minutes. The merchant shows what is selling well here today, and the Sell button marks a good price ▲ or a poor one ▼. Shop prices drift with the market too.
- **Dynamic world events:** every four to seven minutes of open-world play in the campaign, something happens 45–70 m away, marked by a golden beam. A falling star lands — reach it before it cools for a Warden Ember. A Yaksha hunting party roams with a masked chieftain — banish the chieftain. A merchant’s cart has lost a wheel — stay within 25 m while two waves come at it, and the merchant gives you a charm. A masked Sanni procession marches past — banish all four before it passes. Each has a timer and pays shards; walking away lets the moment pass. Events never start during missions, contests, city visits, the rival’s ambushes or rides, and never twice in a row.
- **Villager routines:** with the day cycle on, village life follows the clock. By day everyone works their own spot (stooped in the paddies, at the well, leaning in a doorway). At dusk they walk to the well and talk. At night they go home and indoors, leaving the village empty except for one watchman at the well with a lantern. At dawn they come back out and walk to work again.
- **Regional reputation:** every land keeps its own opinion of you, from 0 to 100. Missions there (+8), banners reclaimed (+4), townsfolk rescued (+1 each), world events (+5), story chapters (+6) and its Warden (+20) all raise it, through Stranger, Friend (15), Ally (40), Hero (70) and Legend (100). Each tier makes that land’s merchants kinder (up to 20% off and 20% more for what you sell), and reaching Hero earns a gift of shards and a Warden Ember. Your standing in all eleven lands shows under the skill trees.
- **Co-op boss raids:** a bronze gong stands near every zone’s starting point. Strike it to call that zone’s Warden back as an Ascendant raid boss — with all its own moves and phases, far more health (scaled to the number of archers in the party), and waves of Yakshas (grunts, throwers and masked brutes, more for bigger parties) at 75%, 50% and 25% health. Fell it within six minutes: every player gets 600 ◆ and a Warden Ember, plus 900 ◆ for the first clear of the week in that zone. In co-op the host runs the fight; any teammate can strike the gong, and the start and end reach everyone over the network.
- **Clans:** found a clan with a 2–4 letter tag, a name and one of eight colours, or join one by its tag (up to 30 archers). Every member’s banishes (1 point), missions (10), Wardens (25) and raid clears (60) earn the clan weekly points, reported in batches; the Challenges screen shows your clan card (members and what each has earned this week) and the top clans this week. Clans live on the game server (`/api/clan`, `/api/clans`, saved to `data/clans.json`); offline the clan card simply waits.
- **Seasonal pass:** a free, cosmetic-only pass that runs for 56 days and rotates through four themes (Monsoon, Lanterns, Snow, Blossom). Hero XP and finished challenges earn season XP; every 1,200 unlocks the next of 30 tiers: a cape dye on odd tiers, a bow tint on even ones and a title every fifth tier. Unlocks are yours for good; wear them from the Challenges screen, and your title shows on the Skills screen.
- **The rival archer:** once your hero reaches level 4, Akane of the Red Quill, the Vermilion Arrow and the Scribe’s other apprentice, hunts you. Every 12 to 18 minutes of open-world play (not in cities, missions, contests or the saddle) she ambushes you from thirty metres out and fights at range with fast red arrows. She remembers each fight. Bring her low and she falls back, returning a rank stronger, with escorts from rank 3 and adapted to how you beat her: arrows teach her an Ink Ward (30% less arrow damage), blades make her wary (she leaps clear when you close in). Down you, and she grows prouder (more health). Rank 5 is the final duel, to the end. Two achievements and a codex entry follow her story.
- **Companion pets:** a dog and a cat from the start, and a mongoose, a peacock and an elephant calf to unlock. Pets follow you, sit when you stop, can be patted, cheer after fights and sniff out Yakshas, marking them on the minimap. Tap O to send your pet where you look (it sniffs out Yakshas and barks to draw sentries), hold O to make it stay. Six outfits (bandana, bell collar, tartan scarf, marigold garland, Highland bonnet, gold crown). Co-op partners see each other's pets and outfits.
- **Distractions and alarms:** whistle or throw a stone to lure sentries into a takedown; banished sentries leave ink stains that make guards search; alarm bells call reinforcements unless you cut the rope first.
- **Villains:** the Red Quill lieutenants have human bodies and run for the gates when they spot you; Lord Ashgrave, Morwen and Minister Gwak fight in phases with summons and red rain.
- **Faces and deaths:** expressions follow what a character is doing (calm, happy, hurt, scared, focused, fierce) with blinking; deaths topple away from the killing blow and go limp; climbing feet find holds.
- **Animation:** new rig poses for sitting, chatting, cowering, looking out, crossed arms and the leap-of-faith swan dive (most are on the emote wheel).
- **Gear and crafting:** rarity loot and a merchant. A Forge upgrades gear with materials from fallen Yakshas, and gear can be salvaged and recipes crafted.

**Traversal**
- **Parkour:** mantle, climb, wall-run, wall-jump and roll landings, plus fall damage.
- **Viewpoints and leaps of faith:** each city's tallest landmarks have a summit beam. Synchronise for XP, an eagle cry and a camera sweep (it also reveals the zone's shrines on the map), then jump: the dive steers you into the hay cart below with no fall damage.
- **Crow-form flight**, a rideable **Nine Arch train**, and **vehicles**: tuk-tuk, jeep, motorbike, oruwa outrigger boat, hot-air balloon and the harbour sloop.
- **Mounts:** horses that walk, trot and gallop, two-horse carriages and caparisoned elephants with a howdah that trample Yakshas, each with hoofbeats or footfalls.
- **Mounted combat:** from a horse or an elephant the rider can fight. With the bow, hold to draw (a little slower than on foot) and aim with the camera while the mount keeps running; arrows loosed at a gallop hit 20% harder, and the chase camera stops swinging behind you while you draw. With the Kastane, Vel or Gada, press to strike a wide sweep on the side the camera faces, up to 60% harder at full gallop; the Chakram can be thrown from the saddle. Trampling still works, and yabusame is now ridden and shot for real. The crosshair ray now stops at Yakshas, so arrows converge on what you aim at even from the mount’s far camera.
- **Ziplines and ledges:** slide down city ropes; hang from ledges and shimmy along them.
- **Swimming** in rivers and lakes.
- **Maps:** minimap, compass and a full world map with waypoints.

**Modes and online**
- **Campaign** with three save slots and autosave.
- **Endless Siege:** every few waves an Omen (curse) stacks on the run and you pick a boon to balance it.
- **Co-op (up to 4):** host migration, reconnect after a drop (20 s grace), and quick match, a public room browser and invite links. Chat, emotes and pings are included.
- **Dedicated server:** a room can run its Yakshas on the server instead of a player's machine.
- **PvP Banner War:** two teams capture banner sites. Respawns and score are tracked.
- **PvP Wanted (hide and hunt):** played in a secret city. Every archer is dressed as a townsperson and has lookalikes walking in the crowd. Each player gets one rival to hunt and is hunted by someone else (one ring of contracts, redrawn after every kill). The only clues are a proximity compass (far, near, close, close enough to touch), a warning when your own hunter is close, and how people move. Contract blows are fatal and nobody else can be hurt: a blade scores 500, a thrown weapon 350 and an arrow 250, plus 300 if the target never saw you. Turning on your own hunter scores 200. The match lasts five minutes.
- **Ranked archery duels and yabusame races:** two more room modes. An *Archery Duel* is a 1v1 in any zone: both archers start on marks 28 m apart, a round goes to whoever downs the other (or, after 60 seconds, to whoever dealt more damage), and the first to three rounds wins (seven at most). A *Yabusame Race* always runs on the Yamato track: both riders are put in the saddle behind the red gate, the gate opens on the signal, and the higher heat score (boards plus time left) takes the heat, best of three. Anyone past the first two archers watches. Each archer keeps an Elo rating on their device (start 1000, K 32) with ranks from Clay to Ink Master; the result card shows the change and your record, and your best rating goes on the *Duel rating* leaderboard.
- **Co-op contracts:** a contract board on each city square offers Red Quill marks built for a party. *Twin Marks*: two lieutenants at opposite ends of the ring street must fall within 12 seconds of each other, or the survivor runs for a gate; together pays a bonus. *Silent Hand*: a mark whose guard must not raise the alarm. The guard grows with the party, the host runs the contract and everyone shares the reward. Both work solo too.
- **Spectating and kill-cam:** watch a room as a spectator. In solo play, a kill-cam replays the moment you went down.
- **Challenges:** daily and weekly challenges with leaderboards.
- **Achievements and codex:** 45 achievements and a codex of 105 lore entries.

**Creation and sharing**
- **Map editor:** place props, banner sites and a Warden arena on any zone. Maps can be shared as `HLM1.` codes or published to the Workshop.
- **Photo mode:** free camera with ink, look, weather, time and pose controls, saved as a PNG. In the desktop build a capture goes to `Pictures/HELARROW` and, with Steam running, straight into your Steam screenshot library tagged with the land. **🏆 Submit my best** sends your best photo of the week to the featured board, and **🖼 Featured photos** shows this week's six best approved photos and last week's winners (moderated; see [docs/LONG-LIFE.md](docs/LONG-LIFE.md)).
- **Trailer camera:** keyframe camera moves or load a preset (hero orbit, banner flyover, Warden crane, landmark tour, secret city sweep). Recordings are WebM with game audio, letterbox bars and an end title card. Camera paths can be shared as `HLC1.` codes.
- **Stream mode:** connect a Twitch channel (read anonymously) and let chat vote on what happens next: Yaksha packs, storms, mist, heals, treasure, freezes. Room codes can be hidden on screen.

**Presentation and platform**
- **Adaptive soundtrack:** a procedural band (drone, pad, bansuri-style flute, plucked strings, Geta Bera drums, thalam cymbals) plays in each zone's scale. It follows the action through explore, night, combat, siege, boss, story, festival and war cues. Each secret city has its own theme (a Tudor lute dance, a harbour baila, a clockwork waltz, a pipe reel, a koto melody in the in scale, a gayageum sanjo), and suspicious sentries bring a held-breath stealth heartbeat instead of combat drums. Stingers mark waves, banners, level ups and discoveries.
- **Languages (19):** English, Simplified and Traditional Chinese, Russian, Spanish, Brazilian Portuguese, German, Japanese, French, Polish, Korean, Turkish, Italian, Ukrainian, Thai, Vietnamese, Sinhala, Tamil and Hindi, with Noto fonts for every script. The first launch follows the browser language. The story and all the game's content are translated too: missions, quest-givers, investigation clues and alibis, achievements and every lore codex entry (1,387 strings per language). The newest systems are translated as well: hunting, taming, Yaksha territory, village rebuilding, ascension, the Ink Vault, raid rotation, trading, the clan hall, the photo contest and disasters, along with every item name and description, the curses, Warden and camp names, and the regulars’ stories (about 570 more strings per language). HUD lines built from parts are translated piece by piece: nested names (“wild bay horse”), icons, “ · ” and “ + ” lists, and “name: effect” pairs. Each language downloads on demand.
- **Performance:** LOD, impostors, dynamic resolution, quality presets and a loading screen with tips. Full gamepad support and a Steam Deck layout.
- **Steam Deck pass:** the desktop build spots a Deck on first launch (Steam's SteamDeck flag, or a 1280×800 Linux touch screen) and starts with the **Steam Deck profile**: medium detail at 800p, a **40 FPS cap** to match the Deck's 40 Hz battery mode, and dynamic resolution that holds the cap. The profile is also a button in Settings → Graphics, beside a frame-rate cap (uncapped, 30, 40 or 60). Under the hood, a busy city frame costs about half what it did. The game's update is ~8 ms instead of ~18 ms: capes sample the ground three times instead of ~700, the skeleton refreshes only its bones mid-animation, far capes and banners step less often, and hot paths use a fast length instead of `Math.hypot`. Draw calls drop by about half on Low (2,400 → 1,160 in a city, 1,830 → 780 in the field). Small props past a size-based distance stop drawing, and so do far carts, animals and vehicles. Far characters drop their shadows and small details, and townsfolk past the quality's distance aren't drawn or posed. Each sky cloud is one draw instead of nine. Each quality preset now sets the shadow area too.
- **Faster loading, steadier memory:** shaders compile in parallel behind the boot and loading screens (`compileAsync`), and production builds skip the per-shader error check that made the driver finish each compile one at a time, so the first land loads in about a tenth of the time and later lands in about half. The Chinese, Japanese and Korean fonts load only for those languages (or when the language picker opens): the boot stylesheet went from 502 KB to 62 KB. Changing lands no longer leaves GPU geometry behind: camps, shrines, raid gongs, vault portals, lore pages, scroll stands, tower and gauntlet props, mission props and every character's bowstring are now freed. Each road cart's static parts merge into a few meshes.
- **Balance pass (G26):** activities you can repeat on demand no longer outpay new content. A bounty, a Warden Gauntlet run or a raid pays in full the first time each day, then 60% of the previous payout for each repeat, never less than a quarter. Wardens and Yakshas re-fought in the Gauntlet and the Ink Tower are worth 35% of a first meeting in shards and XP, and drop materials and loot 35% as often. The first Gauntlet clear of the day still gives its ember. Featured raids give their Ascendant's Sigils with the first clear of each day, so the Ascendant's Longbow takes a few days instead of an evening. Before, one bounty farmed for an hour paid about 3,000 ◆, and a Gauntlet run paid ten Warden kills at full value.
- **Voice acting pipeline (G27):** every spoken line has a stable id made from its speaker and English text, so a take stays matched to its line and an edited line shows up as needing a new one. That's 156 cutscene lines and 219 bark takes (each bark in each voice that says it), across 42 speakers. `npm run voice:script` writes the recording scripts to `voice/script/`: one CSV per language (id, speaker, voice type, scene context, the longest the line may run, the text and the English) and one sheet per actor. Recorded takes go in `public/voice/<lang>/<id>.ogg` (Vorbis or Opus) or `.wav`. `npm run voice:check` measures each take, writes the language's `manifest.json` and reports coverage, out-of-date takes and takes too long for their shot. In the game, a line with a take plays the recording through Web Audio, and the subtitles and the speaker's mouth follow its real length and loudness. A line without one falls back to the speech synthesiser, so a partly recorded language works. Barks are recorded in English for every language, as they aren't translated yet.
- **A better first hour (G28):** the open-world systems arrive with the story instead of all at once:
  - world events once the prologue is done
  - Yaksha warband patrols and hunting after the Trial of the Kastane
  - wild herds to tame after the Meadow Warden
  - natural disasters from Act II

  Until a system opens, its patrols, prints and herds stay out of the world. Each one introduces itself with a field-guide card when it opens during play. Players already past that point, those with a finished story, New Game+ or 90 minutes on the save don't see cards for things they already have. In a simulated first ten minutes of the prologue, a new player now keeps the story objective with no banners. Before, a Yaksha warband hunted them and a caravan event they didn't know about came and failed.
- **Save conflict screen (G29):** each slot remembers the copy it last agreed on with Steam Cloud. If only this device or only the cloud has changed since, that copy wins quietly, as before. If both have (played offline on two machines), nothing is overwritten. A screen shows the two copies side by side: land, hero, story chapter, completion, play time, when each was saved, and which is newer or played longer. The player keeps this device's copy, uses the Steam Cloud copy, or keeps both, with the cloud copy moving to an empty slot. Before, the most recently saved copy always won, so a longer offline session could be lost to a short one.
- **HelaO2 studio brand (H1):** every launch opens on "HelaO2 presents" while the game loads, and the cinematic intro starts with a HelaO2 studio card on paper before the first shot. The HelaO2 logo also appears above the HELARROW title on the title screen, in the corner of the title, pause and loading screens, and on a new **Credits** screen (developed and published by HelaO2). The desktop build and Windows installer list HelaO2 as the author and copyright holder. The logo files are `public/brand/helao2.webp` (navy) and `helao2-light.webp` (cream, for dark backgrounds).
- **Crash guard and recovery (H2):** a crash no longer ends the session.
  - **Background systems** (crowds, traffic, wildlife, world events and about thirty others that no mission depends on) are run in a guard. One that keeps throwing is paused for the session with a toast, and the rest of the game carries on.
  - **A frame loop that keeps failing** stops and shows a recovery screen instead of freezing: *Keep playing*, *Save and restart* (back into the same slot after the reload), *Restart in Safe Mode*, *Return to title* or *Copy error report*.
  - **A land that fails to build** is retried once from scratch, and the loading screen never hangs forever.
  - **A lost graphics device** (a driver reset, the GPU process restarting) pauses the game under "Restoring graphics…" and carries on when it returns; after 8 s it offers a restart.
  - **Unclean exits:** if the game did not close cleanly last time, the next launch says where it was (for example "loading Lanka Highlands") and offers Safe Mode. Twice in a row during start-up or loading, it starts in Safe Mode by itself.
  - **Safe Mode** uses light graphics for one session (Low quality, 75 % render scale, no shadows or weather, a 60 FPS cap, thinner crowds, WebGL). The player's own settings are never overwritten unless they choose to keep Safe Mode's.
  - **Save backups:** each slot keeps the previous good save. A slot damaged by a crash mid-write loads its backup, with a toast saying so.
- **Lag guard and Troubleshooting (H3):** dynamic resolution keeps the frame rate first. If the game still runs at least 20 % over its frame budget for 12 seconds with resolution already at its floor, it steps the graphics down one notch, with a toast saying what changed. The order is quality preset, then city crowds, shadows and weather, and only then render scale, never below 0.75 (K1: a softer picture costs more than the frames it buys). It waits 8 seconds between steps. The new **Settings › Troubleshooting** section has:
  - *Lower graphics automatically* (on by default)
  - *Fix lag now*, which sizes the change from the measured frame time, about 30 % per notch
  - *Reset graphics*
  - *Restart in Safe Mode*, or *Leave Safe Mode* and *Keep these settings*
  - *Check saves*, which says for each slot whether it is fine, damaged with a backup, damaged or empty
  - *Copy diagnostics*: GPU, screen, graphics settings, frame time and stalls, draw calls, memory, Safe Mode, paused systems, the last session and the error log, ready for a bug report
- **Stuck guard (H4):** the game remembers the last dozen spots where the hero stood on dry, open ground.
  - **Automatic recovery:** a position that has gone invalid (NaN), falling more than 3 m under the ground (outside caves), leaving the land, or a nine-second fall into a gap all put the hero back on the newest safe spot. If no safe spot works, it uses the nearest free ground found by a spiral search, then the land's start. It never heals, so it cannot be used as a free potion.
  - **Wedged:** pushing into the scenery for five seconds without moving shows a hint.
  - **Get unstuck:** in the pause menu and in Settings › Troubleshooting, with an 8-second cooldown. It also leaves any vehicle or crow form.
  - **Restart current mission:** drops a side mission that has jammed (an escort that got lost, a target that never spawned) so its giver offers it fresh.
  - **Cutscenes** that somehow never finish end by themselves after three minutes.
- **Reasons to come back (H10):**
  - **A hidden ink seal in every level:** a glowing red seal sits on one of the land's countryside features (some on top of rock outcrops, so you climb for them). Coming within 45 m says one is near; touching it pays 60 ◆, and the level map counts seals found out of 45.
  - **Daily streak:** the first campaign session of each day pays the next step of a seven-day ladder, from 50 ◆ to 250 ◆ plus a raid sigil on day 7. Missing a day starts it again, and the title screen shows the streak.
  - **The next goal always in sight:** Continue names the level ("Continue · Level 7 · Lanka Highlands"). The level map and the Level Complete card show stars, seals, star chests (every 15 ★) and the next milestone reward.
- **Translated (H11):** all the new text from H1–H10 is in all 18 languages. That covers the studio card and Credits, the recovery and Safe Mode screens, the Troubleshooting options and their toasts, Get unstuck, the level strip, checkpoints and Level Complete card, the level map, milestone titles, ink seals and the daily streak.
- **A full countryside (H7):** the open land between landmarks, cities and villages is no longer bare grass and earth.
  - **How it works:** a seeded planner lays a jittered 46 m grid over each land and gives every free cell one feature in the land's style: forest groves, orchards, flower meadows, fenced farm fields (with tea in Lanka, rice in the east, wheat in the west), farmsteads with a cottage and haystacks, ruins, rock outcrops you can climb, traveller camps with tents and a fire, standing stones (cairns and prayer flags in the Himalaya), wayside shrines (dagobas, stupas, torii and lanterns, a prang, a mud dome, ink obelisks), wells and fallen logs.
  - **What it keeps clear of:** water, roads, steep ground, landmarks, cities and villages, banner sites, camps, shrines, mission givers and spots, lore pages, story goals, bounties, archery ranges, the scroll challenges, the harbour and the player's home.
  - **Result:** each land gains about 180–270 features and 900–3,000 trees and bushes. The share of open ground with nothing within 30 m fell from 56–86 % to 0–6 % (Bagan from 14 % to 0 %).
  - **Cost:** the geometry is merged per 160 m cell, so it costs about 50–100 draw calls per view on Low.
- **Bigger cities (H6):** every secret city grew as far as its land allows:
  - **Sizes:** Ravensmoor's radius went from 62 m to 100 m (2.6× the area); Dunmarrow, Yasodharapura and Arimaddana reach 84 m; Hanyang, Vijithapura, Marakanda and Dzongkhar 76 m; Kyōhana and Marginalia 70 m.
  - **Limits:** a city stops short of the world's rim, so its floor stays flat, and of anything already built nearby. Galle Fort keeps its size so the harbour river and jetty stay water.
  - **Outer ring:** cities from 72 m up gain an outer ring street with two more rows of houses, lamps, benches and market stalls along it, joined into the street graph so crowds use it.
  - **Outer town:** every city spills past its walls: houses on stone plinths, stalls and hay carts line the road out of the gate that faces the middle of the land, and walkers stroll out to it.
  - **Crowds:** they grow with the city's area, up to 420 walkers.
- **Levels with a clear flow (H9):** the campaign plays as **45 numbered levels** plus Training (see [`docs/LEVELS.md`](docs/LEVELS.md)).
  - **Level start:** after a chapter's intro, a title card shows *LEVEL 7 · Fire on the Nine Arches*, the number of checkpoints, the par time and Step 1.
  - **HUD strip:** a strip in the HUD always shows *LEVEL 7 · STEP 2/3* with one dot per checkpoint and the clock against par.
  - **Checkpoints:** each finished step shows *CHECKPOINT 1/3 COMPLETE ✓* and *Next: …*, saves the game, and makes the spot the respawn point.
  - **Level Complete card:** a finished level pauses under this card. It inks in the stars (finish · beat the par · never banished) and shows time against par, banishes and rewards, the milestone reward on every fifth level, and how far the next reward and star chest are. Then: **Next level ▸** (travelling to the next land when needed), **Level map** or **Keep exploring**.
  - **Level map:** from the title and pause menus, it shows every level by act, with stars, best times, boss levels, the one being played, and locks. Records only ever improve, so New Game+ replays levels for missing stars.
- **Windows desktop hardening and QA (H5):** the desktop shell gained several protections:
  - one instance only (a second launch focuses the first)
  - a log file
  - the window put back where it was, never off-screen
  - Alt+Enter fullscreen
  - the fast GPU on dual-GPU laptops
  - no display sleep while playing on a controller
  - recovery from a crashed or frozen page and from GPU crashes, plus `--safe-mode`

  **A critical bug is fixed:** saves and settings were lost on every restart, because the built-in server took a new port each launch. It now keeps its port, and every save is mirrored to a file in the app's data folder and restored if needed. The server no longer crashes on a busy port or a malformed URL, writes its files atomically, and serves `.webp` and audio with proper types. `npm run qa:windows` checks every file for Windows path problems, and `npm run test:desktop` drives the real Electron app (launch, play, save, Alt+Enter, second instance, crash recovery, restart, port change). All 12 lands and the main modes were swept with zero errors. The full report and the hands-on Windows checklist are in [`docs/QA-WINDOWS.md`](docs/QA-WINDOWS.md).
- **Version 0.8.0 (I15):** the release with Acts X–XII, diving, and the new light, water and grass.
  - **What's new** has an entry for 0.8.0, and anyone updating from an older version sees every entry since the version they last played, newest first.
- **Version 0.9.0 (J8):** the cinematics release: staged story scenes, checkpoint, mission and boss scenes, land flyovers, the new title intro and "Previously…", and the cutscene and subtitle settings. **What's new** has a translated entry for it.
- **Security update:** the desktop shell moves to Electron 45, electron-builder 26 and electron-updater 6.8, which clears every open dependency alert (`npm audit` reports 0 in both the game and `desktop/`). The shell reads console messages in Electron's newer event form, and the desktop smoke test and a Linux package build pass on the new versions.
- **Playtest fixes:** ten simulated players (first-timer, Steam Deck, Japanese, Sinhala, action fan, story lover, explorer, accessibility settings, low-end laptop, phone) played the first hour with real input. The fixes: no Yaksha packs during the tutorial, scenes or the first 40 s of a visit; respawning clears nearby Yakshas instead of dropping you back into them; an empty save slot starts the story straight away; a title menu that fits 720p and phone screens; menus that stay on screen at large UI scales; the intro skips with a controller; the tutorial is translated and speaks to your device (keys, controller or touch); the objective marker leads to the banner under siege; and a siege wave no longer stalls in mist. See [docs/PLAYTEST.md](docs/PLAYTEST.md).
- **Sharp picture, graphics-card detection and pooling (K1–K5):** a player's laptop showed the game blurred: dynamic resolution had fallen to 60 % and the lag guard had set render scale to 0.6 on top, so the scene drew a third of the pixels and the browser stretched it. Now the canvas always matches the screen (up to 2× on high-DPI), the 3D scene renders at its own scale, and the ink pass upscales it with contrast-adaptive sharpening (**Settings › Graphics › Sharpness**). The ink lines' "boil" no longer resamples the whole picture off-centre. Dynamic resolution stops at 75 %, the two scales together never go below 60 %, and the lag guard lowers resolution last. On first launch, and whenever the game finds itself on a different card, it reads the graphics card's name and starts from a profile for it: Low for older Intel UHD/HD and Radeon Vega graphics, phones and software rendering; Medium for Iris Xe, Arc and Radeon 680M/780M, GTX 1050/1650 and MX450; High for GTX 1060/1660, RTX 2060/3050, RX 6600 and Apple M1–M3; Ultra for RTX 3060 and up, RX 6700 and up and M-series Pro/Max. Big screens on mid cards render a little smaller instead of dropping quality. Settings › Graphics shows the card and has a button to apply its profile again; Troubleshooting › Reset graphics goes back to it. Characters get a painted rim light along the silhouette. Spent effects (impact stars, rings, splats, beams, swings, Dream-ink flowers), arrows with their trails, damage numbers and Yaksha bodies are kept and reused instead of being rebuilt every time, so a wave or a volley no longer stalls on new meshes and shaders. See [docs/GRAPHICS.md](docs/GRAPHICS.md).
- **Steam co-op, gyro aim and the arrow cam (L1–L3):** in the Steam build, **Host and invite Steam friends** opens your room to friends through a friends-only Steam lobby; they join from the invite, from Join Game in their friends list, or from a cold start. Their messages travel over Steam P2P and Valve's relay network to the room server already running on your PC, so co-op needs no game server or port forwarding. DualSense, DualShock 4 and Switch Pro controllers aim with their gyro while you draw the bow (read over WebHID, drift calibrated automatically, left to Steam Input when Steam already translates the controller), and every controller that can rumble feels the bow: a quickening heartbeat as it draws, a buzz in the perfect window, a kick on release and a jolt when you're hit. The **arrow cam** rides long headshots and wave-ending shots in slow motion and holds on the kill as the Yaksha bursts into ink. See [docs/STEAM-COOP-GYRO-ARROWCAM.md](docs/STEAM-COOP-GYRO-ARROWCAM.md).
- **Steam publishing pipeline (S1):** a **Steam upload** workflow builds the Windows game folder (tested and signed like every release) and, optionally, the Linux / Steam Deck folder, writes the SteamPipe app and depot scripts from `desktop/steam/steampipe.json` or repository variables, and uploads with steamcmd using a builder account's saved Steam Guard login (GitHub secrets, never a password). Builds go live on `beta`; `default` stays a manual decision. Steam builds take the App ID Steam passes at launch and relaunch through Steam when started directly; the Spacewar test id never ships. Step-by-step: [docs/STEAM-PUBLISHING.md](docs/STEAM-PUBLISHING.md).
  - **Translated into all 18 languages:** the updater (Settings › Updates, status lines, the restart banner), the What's new notes themselves, the *Light effects* setting, the Dandu Monara prompts and controls, the Perahera escort, and the mounted *loose*/*strike* prompt. Mission, codex and story text for Acts X–XII was translated with each act. As in earlier acts, proper names, bounty and champion text and zone subtitles stay in English.
  - **Checked for the release:** type check, 491 unit tests, CPU↔GPU terrain parity and a siege in all fifteen lands, all 57 levels by the campaign bot, the production build, the hour-long soak test (heap +0.12 MB/min, no GPU objects left behind, no errors) and a 30-minute soak over the three new lands.
  - **Soak test fix:** returns to Bone Meadows were compared on the visit with the most geometries, and any texture over +10 % failed. With only about ten textures alive, the one texture Ravana's Kingdom makes once and keeps for its revisits (the falls' water) read as a leak. Textures are now compared on their own, and up to two kept-once textures are allowed; real leaks still grow visit after visit.
- **The Living World (R1–R2, preview):** Settings › Graphics › Look switches the world live between the ink scroll, **Painted** (full colour, soft light, thin lines) and **Realistic** (no ink lines, sun highlights, surface detail, ground coloured by what it is made of, a real sky, aerial perspective and filmic tone mapping). An optional HD texture pack of scanned CC0 ground textures (`node scripts/hd-textures.mjs`) replaces the procedural ground. Characters follow (R3): skin with warm scattered light, sheen on hair, weave on cloth, shine on metal. **Rules** (R4, Settings › Assists): Story, Classic or Immersive (no minimap or markers, reticle only at full draw, no aim help, harder hits, no regeneration). See [docs/LIVING-WORLD.md](docs/LIVING-WORLD.md).
- **Players worldwide (W1–W7):** Latin American Spanish as its own language with its own voice accent; cutscenes voiced in Chinese, Japanese, Spanish, French, Italian, Brazilian Portuguese and Hindi (with a Voice language setting); ten festivals of the wider world (Spring Festival, Mid-Autumn, Maslenitsa, Kupala, Carnaval, Festa Junina, the Winter Markets, All Hallows & Día de Muertos, Hıdrellez, Bonfire Night) and every event translated; quick match by region and language with optional regional servers (`VITE_GAME_SERVERS`); couch co-op on a second controller, which also makes Steam Remote Play Together work; a Very low preset for older PCs; Steam game recording markers, the store page in 17 languages, a trading card set and demo/Playtest uploads; and an age-rating and regional-pricing guide. See [docs/WORLDWIDE.md](docs/WORLDWIDE.md) and [docs/RATINGS-AND-PRICING.md](docs/RATINGS-AND-PRICING.md).
- **AAA production groundwork (Phase 9):** a casting call and per-role booklets for human voice actors (`scripts/casting-call.mjs`, [docs/VOICES.md](docs/VOICES.md)), Steam Playtest uploads, and a Steam Deck Verified pass with Steam's on-screen keyboard opening over text fields and a legibility check that measures the text on twelve screens at 1280×800 against Valve's 9 px (`npm run test:deck`, [docs/STEAM-DECK.md](docs/STEAM-DECK.md)). The neural voices cover the five Phase 8 lands in English and nine more languages, and the casting call for actors is regenerated with their roles.
- **Human enemies (Phase 10, X1):** five factions camp beside the roads between the villages — Highwaymen, the Red Quill's army, a company of Sellswords in every land (the Iron Crossbow Corps in the Middle Kingdom, the Landsknechts of the Red Banner on the Rhine…), Poachers in the wild lands and the Black Fletchers, a guild of archers for hire. Each band is drawn from nine fighter roles (swordsmen, archers who shoot flat arrows back, shield-bearers, spearmen, riders, crossbowmen, scouts, fire-throwers and a captain) and dressed in its land's clothes or its company's colours. Come near a camp and the band comes out — some round the fire, some walking the road; scatter them for shards and XP and the camp goes cold until someone new moves in. Each role fights its own way (X2): shield-bearers turn arrows from the front until the shield splinters or burns, spearmen brace against a charge, riders strike in passing on horseback and come down from the saddle when badly hurt, crossbowmen reload behind a pavise, archers sidestep when you draw on them, scouts bring hounds, fire-throwers lob pots that set the ground alight and captains steady everyone near them; each faction has its own tactics. People behave like people (X3): their nerve breaks when friends and their captain fall, and they kneel or run; question a kneeling prisoner for its purse, the next camp and an outlaw's cloak that lets you walk among its kind; a war horn sounds when a band is alerted, sentries carry torches after dark, and a near miss makes them search. Every land also has a fort under a named warlord (X4) — Black Rowan of the Grey Company in the meadows, Zhao Tie of the Iron Crossbows in the Middle Kingdom, Götz Red-Banner on the Rhine… — with a palisade you can climb, a gate that fire ink burns open, watchtower archers, an alarm bell that brings reinforcements and a three-phase warlord who calls the guard and then rages; take it and it flies your colours for good as a fast-travel point. Camps show on the map, open after the first trials, and co-op partners see the same people and gear ([docs/HUMAN-ENEMIES.md](docs/HUMAN-ENEMIES.md)).
- **Leading a siege (Phase 10, X10):** in a land that counts you a Friend, a war horn stands on the road outside every fort still held against you. Blow it and the land's militia muster at the rally point, with the town captain's two men on top of the usual volunteers. Then command them with one key (`8`, or View+A on a pad): tap to switch between **Hold** (a ring at the rally point) and **Charge** (the spear-carriers storm the fort, and the first three batter a standing gate until it gives way, in about 16 s with a full crew), and hold to call a **Volley**: every archer looses at once where you aim, the arrows land together, hurt everyone near the mark and shake the garrison's nerve (10 s to nock again). Walk away or take the fort and they go home. Rules in `shared/command.ts`, tested in `tests/command.test.ts` and in the browser suite.
- **Co-op fort raids (Phase 10, X10):** beside the war horn outside every fort still held stands a planning table with the fort drawn on its map. Everyone in the party (up to four) taps it to vote **Silent** or **Loud**; once all have voted it counts down five seconds and the raid begins with the majority's plan (a tie goes silent). **Silent:** you go in at the change of the watch, so the garrison is slower to notice you, and a fort taken before anyone rings the bell pays double; if the bell rings, the plan is blown and you fight it out. **Loud:** a powder charge blows the gate at the signal and rouses the garrison, but the road behind is cut (no reinforcements) and the party fights with its blood up (+15% damage); take the fort within three minutes for half again. The host counts the votes and pays every player the bonus. Rules in `shared/raidplan.ts`, tested in `tests/raidplan.test.ts` (a four-player party passing its votes) and in the browser suite.
- **Your own fort (Phase 10, X10):** a ruined keep stands on the rise between the Bone Meadows camp and Pennant Ridge. Rebuild it work by work with shards and materials: the **curtain walls** (solid, with a gap for the gate), the **gate**, a **watchtower** (its lookout tells you when the next raid comes, and warns you the day before), a **barracks**, a **forge**, a **kennel** and the **stables**. Once the walls stand, townsfolk you have freed from the cages come to live there as recruits, one for every three saved (up to three, or eight with the barracks). The forge makes them fight harder and gives you two ink vials a day; the kennel's hounds bring in game. A fort draws raiders: once the walls are up, a bandit band comes every three in-game days, a little bigger after every raid held. Be there and they march on the keep while your recruits muster to hold it beside you (a live win pays half again). Stay away a day longer and the keep holds or falls on its own strength (works standing plus recruits against the size of the band). A fallen raid wrecks the newest work, which gives nothing until you repair it for half its shards. Rules in `shared/stronghold.ts`, tested in `tests/stronghold.test.ts` and in the browser suite.
- **Horses and hunting dogs (Phase 10, X10):** every mount in your stable and every hound in your keep's kennel has three traits from 1 to 10. A mount's **speed** sets its top pace, its **stamina** how much the gallop adds, and its **nerve** how hard your arrows and strikes land from the saddle. A hound's **nose** sets how far off it smells Yakshas, its **bite** what it does to the Yaksha you send it at (it bites the nearest one at the spot and pins it), and its **pace** how fast and far it runs. Wild animals start with middling traits. Posts in front of the stables and kennel let you **train** an animal once a day (its weakest trait goes up by one, dearer the higher it goes), **fit gear** (a riding saddle, war saddle or barding for mounts; a spiked collar, scent pouch or running harness for hounds; each bought once, then swapped freely), and **breed** two of a kind for 100 ◆: the foal or pup arrives two in-game days later with its parents' traits averaged and a little luck (sometimes a rare coat). Foals can fill your stable to six, beyond the four you can tame. The kennel gives you your first pup, and choosing a hound there makes it your companion dog. Rules in `shared/breeding.ts`, tested in `tests/breeding.test.ts` and in the browser suite.
- **The tournament circuit (Phase 10, X10):** nine archery contests from Kyōhana in the east to Cologne on the Rhine, each on a field outside the city walls with a judge's table and a famous rival waiting beside it: Tomoe Asagiri at Kyōhana, Yi Seo-yeon at Hanyang, Gao Lian at Chang’an, Dunuvila Mahinda at Vijithapura, Bahram Tir at Marakanda, Mehmed Tozkoparan at Istanbul's Okmeydanı, Jan Kurek of Kraków's Fowler Brotherhood, Mathilde Archambault at the Paris papegai and Gottfried Adler, King of the Marksmen, at the Cologne Schützenfest. Talk to the judge for the rules and the score to beat, then shoot from the line in one of three contests: **butts** (six arrows at three boards; the middle scores double, the far one triple), the **running target** (a board sliding on a rail that comes back faster after every hit) or the **popinjay** (a wooden bird on a tall pole: knock off the wings, tail and head, then the body for the big score and the seconds left as a bonus). Beat the rival to win the stop and its prize. Cologne, the final, opens once every other stop is won; winning it makes you Champion of the Circuit (1500 ◆ and the Red Sun Seal). Rules in `shared/tournament.ts`, tested in `tests/tournament.test.ts` and in the browser suite.
- **Sky, water, characters and air (the Painted and Realistic looks):** the sky is a three-band gradient with warm haze round the sun, a sun disc with a halo, drifting clouds lit from the sun's side (thicker and greyer in rain or snow), thin cirrus and stars at night; the ink line clouds and flat red sun fade out as the look turns realistic, and the far ridges stay, hazed into the distance. Water takes its colour from its depth (turquoise shallows with the bed showing through, deep blue further out), with foam washing along the shore, a third octave of waves and the new sky in its reflections. Characters gain form shading (shaded undersides, edges that turn from the light, a cool sky rim on the shadow side) and limbs with a muscle's curve instead of straight tapers. Tree crowns are lighter than their shaded bases, each tree a little different from its neighbour, with leaf dapple. Distance haze is thicker low down and warm toward the sun. The Ink look is unchanged. All of it lives in `src/render/InkPost.ts`, `src/render/Materials.ts`, `src/characters/parts.ts` and `src/world/Foliage.ts`.
- **Chunky characters and musketeers (V6):** a new **Character style** setting (Settings → Graphics, beside Look), on by default. *Chunky* draws every person in the world (you, your allies, townsfolk and human enemies) with a big head, a broad stocky trunk, short thick legs, sturdy arms, large hands and feet, and a nose and ears; *Classic* keeps the slender scroll figures. Chunky figures are drawn a little larger, so they stand as tall as before; their walk, foot planting and reach follow the new limb lengths. A new enemy role, the **Musketeer**, carries a long gun in place of a bow: he backs off to range, shoulders it and fires one fast, heavy ball (30 damage at 78 m/s) with a bang and a puff of powder smoke, then takes nearly four seconds to reload. Highwaymen bring one, the Red Quill one, the Sellswords two. Fast shots are now tested along their whole flight each frame, so a ball (or a quick arrow) can no longer skip past you between frames.
- **Chunky Yakshas (V6 follow-up):** with *Character style: Chunky* (the default) the Yakshas are drawn the way the heroes are: short sturdy legs, a head half as big again, big hands and feet, broad shoulders and thick limbs, while keeping a demon's long arms and standing a little taller (`YAKSHA_CHUNKY` in `src/characters/YakshaModel.ts`). Every family and the Wardens change with them; *Classic* brings back the old tall, slender bodies. The head's hit area grows less than the head itself, so headshots stay a skill. Bodies are reused by style, so switching takes effect for every Yaksha that spawns after it.
- **Ambient detail and the musket reload (V7, V8):** every land now has the clutter between the landmarks: fallen logs with moss along the top and pale cut ends, stumps with their rings, roots and a shelf fungus, rings of red and brown mushrooms, fern clumps and groups of mossy boulders (solid, so you walk round them); the dry lands (the Silk Road, the Nile) get bleached rocks and tangled scrub instead. Shores grow clumps of reeds with cattails, and lily pads (some with a pink flower) float on the still shallows, riding the water as it rises and hiding when it freezes. All of it keeps off roads, towns, banner sites and anything built, one draw call per kind. The small life of a place is drawn round you: butterflies looping over the grass by day, dragonflies darting over the water, and fireflies pulsing after dusk (none in the rain, none in the desert). Musketeers now reload where you can see it: the gun stands upright in front of them, the ramrod is drawn, rammed down the barrel twice and stowed, and only then is the gun shouldered again. Code in `src/world/Ambient.ts` and `src/characters/HeroModel.ts`; tests in `tests/ambient.test.ts` and the browser suite.
- **New enemy types (W4):** the **Grenadier** carries a bomb in his hand and three more across his chest, and lobs fused powder bombs that burst where they land (a marked circle shows where; 34 damage at the heart of a 3.4 m blast, less toward the edge). The **War-drummer** keeps to the back with a red war drum at his hip and beats it every few seconds: everyone of his band within 16 m moves faster and hits a third harder for six seconds, so he is the one to drop first. The **Armoured Brute** is huge and slow, in an iron helmet, with a tower shield far tougher than a shield-bearer's and a heavy mace that hits 70% harder; his plate turns 40% of every body shot, so aim for the head. The **Cannoneer** never leaves his wheeled cannon: from up to 80 m he lays it on you, it booms and kicks back, and a shell arcs in to a wide marked circle (46 damage, 4.4 m blast). Highwaymen bring a grenadier; the Red Quill a grenadier, a drummer and a brute; the Sellswords a drummer, a brute and a cannon. Bombs and shells reach co-op partners as their own projectile kinds.
- **A gun for the hero (W3):** Settings → Graphics → *Ranged weapon* lets you carry a **musket** or a **pistol** in the ink bow's place. Hold fire to bring it to the shoulder (a third of a second for the musket, quicker for the pistol) and release to shoot: a ball that flies fast and nearly flat, carries your chosen ink like an arrow, kicks the camera, and leaves a flash and powder smoke. The crack carries, so sentries within earshot come to look. The musket holds one round and hits for 1.9 times a full-drawn arrow; the pistol holds two at 1.25 times, with a shorter reach to the shoulder and a quicker reload. An empty gun must be reloaded: press `9` (or the mouse's side button), or pull the trigger on the empty barrel, and the hero stands the gun up and works the ramrod (2.6 s for the musket, 1.7 s for the pistol) before it will fire again. The weapon bar shows the rounds left, or that you are reloading. There is no perfect-release window, split shot or twin volley with a gun; those stay the bow's. In co-op your partners see it too: the gun in your hands instead of the bow, the ramrod as you reload, and your shots as balls with their crack, flash and smoke (fainter the further away you are). Rules in `shared/firearms.ts`, tested in `tests/firearms.test.ts` and the browser suite.
- **Living towns (W2):** the small things that make a place look lived in. **Market stalls** hang pots and bolts of cloth under their awnings by day; when night falls (or a downpour comes) each stallholder, in their own time, draws a canvas cover over the counter and lets a shutter down the front, and takes it all off again in the morning. **Smoke** rises from every village roof and every countryside cottage chimney, a thread at midday and thick at breakfast and supper, drifting with the wind (houses that should have one now have a chimney stack; thatch roofs smoke from the ridge, yurts from the smoke ring). **Washing lines** stand beside every other village house where there is room, the cloths swaying harder as the wind rises; the washing is taken in piece by piece for rain and for dark. And round the middle of every village **hens** peck and wander, scatter squawking from your feet, and are chased in bursts by a **child or two** who never catches one; hens and children go indoors at night, in rain, and the moment Yakshas come near. Counts scale with the quality setting. Rules in `shared/townlife.ts` (`src/game/TownLife.ts` draws it), tested in `tests/townlife.test.ts` and the browser suite.
- **New powers and skills (W1):** four more powers to put in your three slots (Wardrobe → Powers, which now says what each equipped power does, its ink cost and cooldown) or to cast by drawing their brush sigil. **Ink Step** (💨, sigil `>`, 10 ink, 9 s): vanish into a brush-stroke and reappear up to 14 m ahead; it stops short of walls, cliff faces and deep water, cuts and staggers any foe on the path, and nothing can hurt you for a moment as you land. **Winter Brush** (❄️, sigil `W`, 18 ink, 17 s): a fan of freezing ink; foes within 16 m in front are frozen for 4 seconds (Wardens half as long, the unshakable not at all), and the next blow on a frozen foe shatters the ice for half as much damage again. **Mending Circle** (🌿, sigil `∩`, 22 ink, 24 s): a ring of flowers at your feet that heals 9 health a second for 8 seconds while you stand in it; in co-op it heals your friends too. **Ink Vortex** (🌀, a spiral, 20 ink, 18 s): a whirlpool at the aimed spot drags foes within 10 m to its middle over 3 seconds (brutes and Wardens more slowly), then bursts; it sets up Rain of Quills and the Thunder Sigil. Three new skills, one per tree at level 20: **Hunter’s Mark** (Bow: +10% damage per rank to stunned or frozen foes), **Long Brush** (Ink: the four new powers reach 12% further and last 12% longer per rank) and **Slipstream** (Wing: 12% faster per rank for 4 seconds after any cast). Rules in `shared/abilities.ts` and `shared/skills.ts`, tested in `tests/abilities.test.ts` and the browser suite. Power and skill names are shown in English in every language, as the earlier ones are.
- **Field battles (W5):** in every land but the Margin, the land's warlord (Black Rowan in Bone Meadows, Kuroda in Yamato, Götz Red-Banner on the Rhine…) keeps a host in the field. A blue war standard stands at the near end of a wide open battlefield outside the town (on the map as ⚔ and the warlord's name); his red one stands at the far end. Raise yours and **you are the commander**: your army forms two ranks behind you, spears in front and bows behind (eight of them, more as the land comes to count you a Friend, up to sixteen), while across the field his host forms up in theirs — shields, blades and spears in front; archers, crossbows, muskets and grenadiers behind; a war-drummer, a brute, a cannon crew in a big host; the warlord himself behind them all (twelve, more as you level, up to eighteen). The **enemy commander gives his orders**: after eight seconds to form up his shooters loose, then the whole line advances, and when the day turns against him (or drags on) he rides in himself. **You give yours** with the siege keys: tap to hold the line or charge, hold to call a volley wherever you aim. The two armies really fight each other, not just you. A battle bar across the top shows each side's **morale** (how many still stand, and how its commander fares), how many are left and what he is doing. Bring the warlord down, or break his host's morale, and **his host routs** — a purse of 300 ◆ and 25 more a man, 600 XP and the land's goodwill, and the standard on the map turns blue. If your line breaks, or you fall, or you leave the field, the day is his and the army needs a minute before it will march again. His mail turns most of the militia's blows, so bringing him down is the hero's work; left alone, your army holds the line for about forty seconds. Rules in `shared/fieldbattle.ts` (`src/game/FieldBattle.ts` runs it), tested in `tests/fieldbattle.test.ts` and the browser suite.
- **Quality, stability and long life (Q1–Q2, L1–L3, 0.13):** a crash dashboard (`/admin/crashes`, `npm run dashboard`) built from opt-in error reports, including crashes the game recovered from; nightly runs of all 45 levels, the story, an hour-long soak and a memory-leak run (`npm run test:leak`) that end in a QA dashboard; twelve live events on the real calendar with limited-time challenges and community goals; a remixed New Game+ with a fourth Warden phase and the Scribe’s Test; and photo mode pictures sent to Steam screenshots, with weekly featured photos. See [docs/LONG-LIFE.md](docs/LONG-LIFE.md).
- **Grass and ground detail (I10):**
  - **Trampled grass:** footsteps press it flat in a random lean, and it springs back over about 20 s. Your steps, other players', Yakshas', and wider, heavier tracks from horses and vehicles all count.
  - **Worn paths:** wherever people keep walking, the grass thins and shortens into a bare path. About 25 passes make a clear one, and it grows back over about 6 minutes. A wear map of 2 m cells covers the whole land and is read by every grass, flower and pebble layer; a new land starts fresh.
  - **Pebbles:** squat stones scattered around you, mostly where grass is thin or worn: 500 on Low up to 3,200 on Ultra.
  - **Wildflowers:** clumps of about eight flowers on stems, in the land's petal colours and white (poppies, buttercups, daisies). There are 1,400 on Medium up to 4,000 on Ultra, swaying in the wind and leaning away from feet. Flowers and petals never grow on paths.
- **Better lighting and water (I9):** four effects in the existing ink post pass, at no extra scene render. Settings › Graphics › *Light effects* turns them off, and Safe Mode does too.
  - **Reflective water:** lakes, rivers, moats and the sea mirror the sky, hills, trees and landmarks, as a wash rather than a mirror. Each pixel's view ray is met with the water plane, reflected off a rippled surface and marched across the screen. Reflections are stronger at grazing angles (Fresnel), the sun leaves a glint, and pale ink ripple strokes drift on the near water. Frozen lakes do not reflect.
  - **Sun shafts:** golden rays from the sun through gaps between trees, towers and hills. They are strongest for a low sun, fade as the sun leaves the screen, and disappear at night, in rain, mist or dust, and in caves. The painted red sun keeps its colour.
  - **Soft ambient shadows:** a light ink wash where surfaces meet, from the depth buffer.
  - **Depth of field in cutscenes:** what the shot looks at stays sharp, and the ink lines soften with the blur.
  - **By quality:** Low only tints water with the sky. Medium adds reflections (10 steps), shafts and cutscene focus. High adds ambient shadows (8 samples); Ultra uses 12 samples, 20 reflection steps and 24 shaft samples. The optional WebGPU renderer does not have these effects yet.
  - **Fixes on the way:** the post pass now reads the camera's final pose each frame. Cutscenes, photo mode and the debug camera set it late, so anything placed on screen from it was one pose behind.
- **GPU memory leak fixed (I4 soak test):** the hour-long soak found every return to a land holding about 10 % more GPU geometry than the last visit. Wanted posters, restoration banners, alarm bells, bounty boards, the guild hall, zipline posts, the ascension monument, harbour props and disaster effects were removed from the scene on a change of land without freeing their GPU buffers. They are freed now (`disposeTree`, or `disposeGeometries` where materials stay shared), and a leak finder that records where each leaked geometry was created confirmed it.
- **Campaign bot and soak test (I4):**
  - **`npm run test:campaign`:** starts a new game in save slot 1 and plays all 57 levels through the game's own systems. It talks to NPCs, travels, banishes, reclaims banners, defeats wardens, survives trials, finishes missions, syncs viewpoints, fells the colossus and carries out assassinations. It goes on with the Level Complete card's own **Next level** button. Every level must announce its start, announce each checkpoint, show its card and save its stars. It writes `test-results/campaign.md` (time, travel, memory and stars per level). The current result is 57/57 levels, 171 ★, 11 star chests and 11 milestones in about 6½ minutes, with no errors.
  - **`npm run test:soak`:** plays for an hour (`SOAK_MINUTES`) in real time with rendering on. It travels between lands (back to Bone Meadows every third trip), fights waves, roams, opens the menus, uses photo mode and crow flight, and saves and reloads. Every 15 s it samples the heap (after a garbage collection), GPU geometries, textures and shader programs, draw calls and frame times. It fails on more than 3 MB/min of heap growth after warm-up, on a return to Bone Meadows holding over 10 % more GPU objects than the first visit, on frame time creeping up, or on any error, paused system or recovery screen. It writes `test-results/soak.md`. `SOAK_LANDS=12,13,14` limits the trips to those lands (still returning to Bone Meadows), to soak new lands without waiting for the full rotation.
  - **Story test fixed:** `npm run test:story` had been stuck since the Level Complete card arrived (H9), because it never closed the card. It now presses *Keep exploring* and passes again.
  - **Nightly on GitHub:** the *Nightly QA* workflow runs both (and the story test), and their reports appear on the run's summary page. Scheduled runs start once the workflow is on the default branch; until then, use *Run workflow*.
  - **A bug the bot found and fixed:** a level's reward and stars were only granted after its closing cutscene. If the game closed, crashed or changed land during that cutscene, the reward and the Level Complete card were lost for good, and the story could stay blocked. A finished chapter is now saved as "unpaid" before its outro and paid as soon as the game is back, exactly once. A cutscene that is cut short no longer blocks the story.
- **Automatic Windows builds (I1):** GitHub Actions now builds and tests the game on every push, so a Windows PC is no longer needed to make the installer.
  - **Every push:** type check, unit tests and Windows path checks on Linux; the browser suite in real Chromium; then, on a Windows machine, the desktop build, `qa:windows`, the Electron smoke test and the NSIS installer, kept as a download for 3 days (a full artifact quota only warns).
  - **Releases:** pushing a tag such as `v1.2.0` stamps that version into the build and uploads the installer to a draft GitHub Release. Publishing the draft rolls it out. See [`docs/RELEASING.md`](docs/RELEASING.md).
  - **Windows bugs found on the way:** `qa:windows` never ran on Windows, because it compared a hand-built `file://` URL with `import.meta.url`. The desktop build script and the store-art script turned `import.meta.url` into a path with `URL.pathname`, which gives `/C:/…` on Windows and breaks on folders with spaces. All of these use `fileURLToPath` and `pathToFileURL` now, and `qa:windows` flags both patterns in the scripts and the desktop tests.
- **Auto-updates and What's new (I2):** the installed Windows game keeps itself up to date from GitHub Releases.
  - **How it works:** about 20 seconds after launch, and every 4 hours after that, it checks for a newer published release and downloads it in the background. The title screen then shows "Version x is ready: restart to update" with a **Restart to update** button. Otherwise the update installs by itself when you quit.
  - **Settings › Updates:** the current status, *Download updates automatically*, *Check for updates* and *What's new*.
  - **When it stays off:** under Steam (Steam updates its own copy), in portable or unpacked builds, and in development. A failed check, such as when offline, is only logged. Beta versions (`1.3.0-beta.1`) receive betas; release versions receive only releases. Once signed builds ship with `HELARROW_PUBLISHER`, updates are only installed if they carry that signature (I3).
  - **What's new:** after an update, the notes for the new version open over the title once, in the desktop and browser builds alike. The notes live in `shared/changelog.ts`. A test fails if the version being built has no entry, so every release gets notes.
  - **The desktop test does not hang anymore:** the smoke test gives every step a time limit, prints each step as it starts, and has a 15-minute watchdog. Under the test (`HELARROW_TEST=1`) the shell logs instead of opening dialogs nobody can click.
- **Code signing (I3):** one signing hook covers every way HelaO2 can sign, so the installer says "HelaO2" instead of "Unknown publisher".
  - **On your PC:** double-click **`build-windows.bat`**. It builds the game, signs the game, uninstaller and installer, checks the signatures, and opens `desktop\dist`. Settings live in `desktop\signing.env`, which is git-ignored; copy `signing.env.example`. Without that file the build is unsigned.
  - **Modes:** Azure Trusted Signing (cloud, fully automatic), a certificate on a **USB token** or in the Windows store (by thumbprint; Windows asks for the PIN), a `.pfx`, or any vendor's signing command (DigiCert KeyLocker, SSL.com eSigner).
  - **On GitHub:** releases sign automatically once the `HELARROW_SIGN` variable and the key secrets are set; pushes stay unsigned. A signing mode that is half set up, or a signature that fails `signtool verify`, stops the build rather than shipping unsigned.
  - **Extras:** `desktop\sign-file.bat` (drag an .exe onto it) and `desktop\make-test-cert.ps1` (a self-signed certificate to try the pipeline). The guide, including which certificate to buy, is [`docs/SIGNING.md`](docs/SIGNING.md).
- **Hand-finished store art (G30):** the header, main, vertical and library capsules and the library hero are now key art, not plain landmark shots. The archer stands in the foreground at full draw, seen over the shoulder, aiming at Sigiriya, the Kyohana castle or Ruwanweli. Each frame is then finished like a painted poster: a warm paper grade, a brushed vignette and dry-brush edges, paper grain, a ragged red sun, the title outlined in ink with a red offset and the red හෙළ seal, and a torn-paper tagline strip ("Draw the line. Loose the arrow.") on the larger capsules. `npx tsx scripts/steam-assets.mjs store [ids]` re-renders all of it, or only the listed assets.
- **The Steam trailer:** a one-minute trailer cut from the game itself, `desktop/steam/trailer/helarrow-trailer-1080p.mp4` (1920×1080, 30 fps, H.264 at 8 Mb/s, AAC stereo, about −14 LUFS) with a poster frame beside it. It opens cold on a slow-motion arrow to a Yaksha's mask, then the "HelaO2 presents" card on paper, the Lion Rock and Kyōhana drawn in ink under the narrator (*"The scribes of Hela drew the world in ink…"*), the horde, the hero drawing her bow, the **DRAW THE LINE. / LOOSE THE ARROW.** cards, and a drop into the action: the arrow chased in slow motion, Ink Step, Winter Brush, Ink Vortex and the Thunder Sigil, a gallop, Paris's market, Angkor, Yamato, Hạ Long Bay and Mont-Saint-Michel, a living village, the musket, four friends on a line, a Warden, and the colour brushed back into Hạ Long Bay at dawn. It ends on the logo in a splash of ink and a **Wishlist now on Steam** card over the key art. The narrator is the game's own narrator voice (Kokoro, Apache-2.0); the score and sound effects are original, synthesised for it. `bash scripts/trailer/build.sh` rebuilds it end to end; [scripts/trailer/README.md](scripts/trailer/README.md) has the shot list and how to re-cut it.
- **Error reports and analytics:** both are opt-in, asked once on first launch. Errors are always kept in a local log you can copy from Settings › Privacy. Reports carry an anonymous id, never names, chat or room codes.
- **Night and weather:** a lantern glow around the hero after dark, lamplight pools and lit windows in the cities, drifting ground mist, and rain puddles with ripples that dry out afterwards.
- **Saves:** three slots with autosave, Steam Cloud sync on desktop, and export / import of save files in the browser.
- **Desktop:** an Electron build with an embedded server for LAN co-op and optional Steamworks achievements (with progress stats), Steam Cloud saves and rich presence.

### What is implemented

| Area | Status |
|---|---|
| Ink-and-paper renderer: toon ramp, depth/colour ink lines, paper grain, hatching, weather washes (rain streaks, drips, haze, dust), speed lines, ink-wave transition | ✅ |
| Fifteen zones with analytic terrain (CPU + identical GLSL), water, roads, zone palettes, procedural landmarks (Sri Lanka + world wonders), LOD and impostors | ✅ |
| Procedural humanoid rig with IK, parkour poses, emotes; twenty heroes; wardrobe with face details; skill trees and XP | ✅ |
| Yakshas with Sanni masks, telegraphs, ink reactions; phased Wardens; the Colossus event | ✅ |
| Eastern enemy families (Oni, Dokkaebi, Ghul, Naga, Migoi) with looks and traits | ✅ |
| Families for the five newest lands (Jiangshi, Leshy, Curupira, Kobold, Div) with new heads, traits and tactics (Phase 10, X5) | ✅ |
| Mounted combat: archery and blade strikes from horses and elephants | ✅ |
| Eastern weapons: katana, woldo and shuriken | ✅ |
| Eastern heroes and companions: Chenda, Aigerim and Karma | ✅ |
| Heroes and companions of the five newest lands: Lan Ying, Vasilisa, Jaci, Ulrich and Kaya; face details in the wardrobe (Phase 10, X6) | ✅ |
| More people: land trades outside every village, friendship with the regulars, more varied crowds (Phase 10, X7) | ✅ |
| Props: per-land kits, shootable jars, lanterns, hives, bells and logs, breakable crates and pots, breakables indoors (Phase 10, X8) | ✅ |
| Companion bonds, abilities, revives, focus fire and a chosen travelling companion | ✅ |
| Rival archer nemesis: ambushes, ranks, adaptive traits, final duel | ✅ |
| Act VIII · The Scribe’s Past: six chapters across Anuradhapura, the Silk Road, Angkor, the Himalaya and the Margin | ✅ |
| Act IX · The Thousand Temples: Bagan (old Myanmar), a new land with Arimaddana, the Bilu, fifteen missions and three chapters | ✅ |
| Act X · Ravana’s Kingdom: Lankapura, a new land with Alakamandawa, sixteen missions, four chapters and the flying Dandu Monara | ✅ |
| Act XI · The Lantern Road: the Hill Country (Kandy and Sri Pada) with Senkadagala, fifteen missions, four chapters, the full Esala Perahera and the sunrise on Sri Pada | ✅ |
| Act XII · The Salt Witch: the Southern Shore (Yala and the reefs) with Mahagama, fifteen missions, four chapters, diving with breath, the coral garden and the Trincomalee wreck | ✅ |
| Act XIII · The Middle Kingdom (Phase 8): ancient China with Chang’an, ten missions, four chapters, the Terracotta Army, the Giant Buddha, the Yellow Mountain and Nian | ✅ |
| Act XIV · The Deathless (Phase 8): the Birch Kingdom with Novgorod, ten missions, four chapters, Kizhi, drowned Kitezh, Baba Yaga’s hut and Koschei | ✅ |
| Act XV · The Great Serpent (Phase 8): the Green Sea with Manaus, ten missions, four chapters, the Meeting of the Waters, the kapok, the tepui and Boiúna | ✅ |
| Act XVI · The Siren (Phase 8): the Rhineland with Cologne, ten missions, four chapters, the Pfalz, the Lorelei rock, the gingerbread house, the Black Forest castle and the Siren | ✅ |
| Act XVII · The One-Eyed Giant (Phase 8): Anatolia with Istanbul, ten missions, four chapters, the fairy chimneys and balloons, Pamukkale, Mount Nemrut, Göbekli Tepe, Akdamar and the One-Eyed Giant | ✅ |
| Act XVIII · The Wawel Dragon (Phase 10, X9): Poland with Kraków, eleven missions, four chapters, the Tatras and Morskie Oko, Wieliczka, Malbork, Białowieża, the strzyga and Smok Wawelski | ✅ |
| Act XIX · The Beast of the Gévaudan (Phase 10, X9): France with Paris, eleven missions, four chapters, Mont-Saint-Michel, Chambord, Provence, Carnac, the loup-garou and the Beast | ✅ |
| Act XX · The Fifth Sun (Phase 10, X9): the Valley of Mexico with Tenochtitlan, eleven missions, four chapters, Lake Texcoco and its causeways, Teotihuacan, the Great Ball Court, the chinampas, the nahual and Cipactli | ✅ |
| Act XXI · The Dragon’s Pearl (Phase 10, X9): Ayutthaya and Hạ Long Bay, eleven missions, four chapters, the rivers and the floating market, Wat Phra Si Sanphet, the Buddha in the banyan, the stone islands of the bay, the phi pop and Thuồng Luồng | ✅ |
| Act XXII · The Weighing of the Heart (Phase 10, X9): the Nile with Thebes, eleven missions, four chapters, the river and its fords, the Valley of the Kings, the pyramids of Giza and the Sphinx, the Colossi of Memnon, the restless ka and Ammit | ✅ |
| Phase 10, X10: leading a siege (war horn, hold/charge orders, volleys, the battering crew), your own fort (the keep in the Bone Meadows, recruits, raids), horses and hunting dogs (traits, training, gear, breeding), the tournament circuit (nine stops from Kyōhana to Cologne) and co-op fort raids (loud or silent plans for up to four) | ✅ |
| Act XXIII · The Gathering of Inks (Phase 10, X10), the finale: the Wardens' master revealed, the war horn at your keep calling every land, the final battle on the blank page with every recruited ally and townsfolk from every city, and the Erasure | ✅ |
| Companion side stories: three chapters per ally, unlocked by bond | ✅ |
| Story choices with lasting consequences (Kurogane, Akane, the Scribe’s brush) | ✅ |
| Lore page collectibles: 33 pages of the Scribe’s notebooks, a codex section, zone bonuses | ✅ |
| Player home: a cottage with a trophy wall, shelves, a lore frame and a bed | ✅ |
| Living economy: regional demand, daily market swings, gluts that recover | ✅ |
| Dynamic world events: falling stars, hunting parties, merchant ambushes, masked processions | ✅ |
| Villager day-night routines: work, dusk gatherings, indoors at night with a watchman | ✅ |
| Regional reputation: five tiers per land, kinder merchants, a Hero gift | ✅ |
| Co-op boss raids: Ascendant Wardens scaled to the party, add waves, weekly bonus | ✅ |
| Clans: tags and colours, weekly clan points, a top-clans board on the game server | ✅ |
| Seasonal pass: 30 free cosmetic tiers (cape dyes, bow tints, titles), four rotating themes | ✅ |
| Story chapters + cutscenes, tutorial, missions, festivals, wildlife, weather, day/night | ✅ |
| Five vehicles, the harbour sloop, mounts (horse, carriage, elephant), train, crow flight, swimming, parkour | ✅ |
| Inventory, gear upgrades, crafting, salvage, merchant | ✅ |
| Save slots, achievements, codex, daily/weekly challenges + leaderboards | ✅ |
| Endless Siege with Omens and boons; PvP Banner War; PvP Wanted (hide and hunt); co-op contracts | ✅ |
| Ranked PvP archery duels (best of five) and yabusame races (best of three) with Elo ranks | ✅ |
| Mobile and touch controls: floating stick, drag to look, thumb cluster, left-handed layout | ✅ |
| Optional WebGPU renderer (experimental): node materials and a TSL ink pass, WebGL2 stays the default | ✅ |
| Per-system assists (aim, stealth, damage, timers, perfect draw) and one-handed control layouts | ✅ |
| Steam release kit: store and library art, achievement icons, Trailer v2 reel, demo build (see desktop/README.md) | ✅ |
| Crowded cities: ~140 extra townsfolk per city in batched meshes with three levels of detail and a density slider | ✅ |
| Market crowds: stall queues, haggling, and a grand market every third market day | ✅ |
| Road traffic: travellers, pilgrims, bullock carts, riders and pack-horse caravans on every road | ✅ |
| Village life: farmers in the paddies, children playing tag, washers and fishers at the shore, monks on the roads | ✅ |
| Crowd reactions: onlookers at archery rounds and fights near towns, cheers, gasps, panic, and thanks when a city is saved | ✅ |
| Festival crowds: hundreds lining processions, gathering at lanterns and dances, fireworks and a finale | ✅ |
| Crowd sound: murmur that follows the crowd, cheering, market calls, children's laughter, temple gongs | ✅ |
| Militia: townsfolk volunteers hold your siege banners once a land counts you a Friend | ✅ |
| Named regulars: three townsfolk per city with routines and three-chapter stories | ✅ |
| Same crowds in co-op: shared clock and deterministic routes for city crowds, traffic and queues | ✅ |
| Hunting and tracking: daily trails, wind and noise, stag, boar, hare and ibex, game dishes and hunter's gear | ✅ |
| Taming mounts: wild horses and elephants, soothing, riding out the buck, a stable you whistle for | ✅ |
| Yaksha territory: four territories per land, warbands and prices by who holds them, counterattacks on freed camps | ✅ |
| Village rebuilding: well, granary, watchtower and shrine in every village, with workers, daily perks and a feast | ✅ |
| Ascension: ten stacking difficulty levels after the story, unlocked by beating Wardens, with bigger rewards | ✅ |
| Daily Ink Vaults: a seeded sky chamber per land per day, three waves and a champion under a curse, a daily relic | ✅ |
| Raid rotation: a weekly featured Ascendant with two affixes, bonus rewards, sigils and the Ascendant's Longbow | ✅ |
| Player trading with matched locks, and a clan hall with a server-backed shared stash in every city | ✅ |
| Weekly photo contest: themed scoring of every capture, a weekly board and your best thumbnail | ✅ |
| Quality and stability (Q1–Q2): crash dashboard, nightly 45-level playthroughs, soak and memory-leak runs | ✅ |
| Long life (L1–L3): real-calendar live events with community goals, remixed New Game+ and the Scribe’s Test, Steam screenshots and weekly featured photos | ✅ |
| Natural disasters: wildfires put out with Dream ink, earthquakes with rolling boulders, sandstorms with raiders, Himalayan avalanches | ✅ |
| WebGPU renderer finished: TSL sky, clouds, grass field, foliage sway and snow caps, matching WebGL2 | ✅ |
| Steam Deck pass: Deck profile and detection, 40 FPS cap, half the CPU and draw calls in busy scenes | ✅ |
| Faster loading and lower memory: parallel shader warm-up, on-demand CJK fonts, no GPU leaks between lands | ✅ |
| Balance pass: repeats pay less each day, arena foes are worth a fraction, sigils once a day | ✅ |
| Voice acting pipeline: line ids, per-language and per-actor scripts, take checks, recorded clips with synth fallback | ✅ |
| Depth of play (D1–D5): squad tactics per family, Warden set pieces, trick shots and Focus, consequences and five endings, six tales | ✅ |
| Look and feel (P1–P5): authored motion clips, head look-at and foot slope, per-weapon hit feel and varied deaths, land grades and valley fog, ground decals and weathering, recorded CC0 sounds | ✅ |
| Soundscape (A1): land ambience, surface footsteps, swim/dive/flight sounds, pause / down / reborn / checkpoint sounds, calmer music with reverb | ✅ |
| Neural voices (V1): narrated intro, every cutscene, briefing, recap and duel line voiced (Kokoro-82M, offline), shots wait for voice, music ducking | ✅ |
| Better first hour: open-world systems open with the story, each with a field-guide card | ✅ |
| Save conflict screen: both copies side by side when a slot changed on two machines; keep either or both | ✅ |
| Co-op rooms with migration, reconnect, matchmaking, browser, invites; dedicated server sim; spectators; kill-cam | ✅ |
| Map editor + Workshop; photo mode; trailer camera; Twitch stream mode | ✅ |
| Adaptive procedural soundtrack + procedural SFX + sound captions | ✅ |
| Localisation (19 languages, including the story, missions, achievements and lore codex); accessibility options | ✅ |
| Newest menu and HUD text translated: G12–G22 systems, items, curses, Wardens, camps, regulars’ stories | ✅ |
| Melee and thrown weapons; damage rebalance and crits | ✅ |
| Four-act campaign with trials and finale; 480 m zones with camps, shrines and fast travel | ✅ |
| Opt-in error reporting and analytics | ✅ |
| Secret cities (Tudor, colonial, Victorian) with enterable buildings; townsfolk crowds; rescue raids; checkpoints | ✅ |
| Stealth (sentry perception, hiding, takedowns), viewpoints and leaps of faith; spoken voice barks | ✅ |
| Act V and assassination contracts; chapter replay; nine heroes; companion pets; new rig poses | ✅ |
| Act VI and the Northern Highlands; Dunmarrow; human villains with boss phases; city allies | ✅ |
| Cave levels (Dambulla, the Catacombs, the Crystal Caves) with underground darkness; monsoon floods; sand-buried ruins; avalanches | ✅ |
| The Margin: floating paper islands, paper updrafts, the pencil-sketch fade toward the edge of the world, Marginalia | ✅ |
| Seasons: snow, snow caps on roofs, frozen lakes, blossom and autumn leaves, snowfall weather, the monsoon in the tropics | ✅ |
| More of old Japan: stone garden, hot springs (heal by wading in), bamboo path, ninja village, teahouse, sumo ring, six new missions | ✅ |
| More of old Korea: hanok guesthouse, kimjang yard, royal tomb, Hahoe mask-dance yard, ssireum ring, five new missions | ✅ |
| Boats in the East: sampans, the Han ferry, the Yamato lantern barge, three regattas (new regatta mission type) | ✅ |
| Eastern festivals keyed to the seasons: Obon, Tanabata, Chuseok, the Lotus Lantern parade | ✅ |
| Archery contests: yabusame, gungdo and Dunu Shilpa, with personal bests and weekly leaderboards | ✅ |
| Investigation missions: clues, suspects and an accusation (new investigate mission type), four cases | ✅ |
| Defend the village: build palisades and braziers, then hold the hearth through four waves; four villages | ✅ |
| Caravan runs: pack horses, elephants and porters on four trade routes; reward scales with the cargo that arrives | ✅ |
| Photo missions checked in photo mode: framing, distance, line of sight, night or snow; animals as subjects | ✅ |
| Puzzle shrines: bell melodies, ink pillars, a sacred-fire brazier race | ✅ |
| Bounty champions: six named elites with mask traits, summoning or regeneration, weekly respawn | ✅ |
| Fishing (zone catches, night moonfish), cooking at village and city fires, pottery at three kilns | ✅ |
| Level cap 40 with a capstone skill tier; prestige stars | ✅ |
| New Game+ cycles: tougher Yakshas, richer rewards, gear carried over | ✅ |
| Challenge scrolls: eight arena levels with twists and 1–3 star ratings, star milestones | ✅ |
| Warden Gauntlet boss rush on the Blank Page, weekly leaderboard | ✅ |
| Ink Tower weekly roguelike: seeded curses, boons, Warden floors, weekly board | ✅ |
| Weapon and ink mastery: five ranks per weapon and ink, titles, achievements | ✅ |
| Yamato Province and the Joseon Valley; Kyōhana and Hanyang; villages, villagers and village roads; Tomoe and Seo-yeon; Act VII | ✅ |
| Notoriety, disguises, distractions, alarm bells, human patrols; ziplines, chases; city side missions and restoration; gear sets | ✅ |
| Townsfolk routines; mounts; Galle harbour boat combat; pet commands and outfits | ✅ |
| Voiced cutscenes, lip movement, faces, ragdoll-style deaths; night lighting, mist and puddles; city music themes | ✅ |
| Steam achievement stats, Steam Cloud saves, PlayStation / Nintendo prompts; on-demand language chunks; story playthrough test | ✅ |
| Electron desktop build + Steamworks scaffolding | ✅ (store release: §30, §32) |

Code map and conventions: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. Real-world landmark notes: **§35**.

---

## 📑 Table of Contents

1. [Name, Identity & Branding](#1-name-identity--branding)
2. [Reference Video Analysis (frame by frame)](#2-reference-video-analysis-frame-by-frame)
3. [Vision & Design Pillars](#3-vision--design-pillars)
4. [Core Gameplay Loops](#4-core-gameplay-loops)
5. [The Player Character (Human-Shaped Hero)](#5-the-player-character-human-shaped-hero)
6. [Cameras: Third-Person & First-Person](#6-cameras-third-person--first-person)
7. [Combat System — The Bow & Beyond](#7-combat-system--the-bow--beyond)
8. [The Four Inks (World-Palette System)](#8-the-four-inks-world-palette-system)
9. [Crow Form (Flight Traversal)](#9-crow-form-flight-traversal)
10. [Vehicles & the Car Controller (Phase 2)](#10-vehicles--the-car-controller-phase-2)
11. [Enemies, AI & the Encounter Director](#11-enemies-ai--the-encounter-director)
12. [World, Zones & Level Design](#12-world-zones--level-design)
13. [Game Modes](#13-game-modes)
14. [Multiplayer Design & Network Architecture](#14-multiplayer-design--network-architecture)
15. [Customisation (Character, Gear, Controls, World)](#15-customisation-character-gear-controls-world)
16. [Controls & Input Map](#16-controls--input-map)
17. [HUD & UI Specification](#17-hud--ui-specification)
18. [Art Direction & Rendering Pipeline (Three.js)](#18-art-direction--rendering-pipeline-threejs)
19. [Animation System](#19-animation-system)
20. [Physics](#20-physics)
21. [Audio Design](#21-audio-design)
22. [Progression, Economy & Monetisation](#22-progression-economy--monetisation)
23. [Technology Stack](#23-technology-stack)
24. [Project Structure (Repository Layout)](#24-project-structure-repository-layout)
25. [Asset Pipeline](#25-asset-pipeline)
26. [Performance Budgets & Scalability](#26-performance-budgets--scalability)
27. [Save System, Accounts & Cloud](#27-save-system-accounts--cloud)
28. [Accessibility](#28-accessibility)
29. [QA, Testing & Telemetry](#29-qa-testing--telemetry)
30. [Production Roadmap & Milestones](#30-production-roadmap--milestones)
31. [Team & Roles](#31-team--roles)
32. [Publishing on Steam — Complete Checklist](#32-publishing-on-steam--complete-checklist)
33. [Marketing & Community](#33-marketing--community)
34. [Risks & Mitigations](#34-risks--mitigations)
35. [Legal, Licensing & Originality](#35-legal-licensing--originality)
36. [Glossary](#36-glossary)
37. [Definition of Done (per feature)](#37-definition-of-done-per-feature)

---

## 1. Name, Identity & Branding

### 1.1 Chosen title: **HELARROW**

| Aspect | Rationale |
|---|---|
| **Hela** | The old name for the island and people of Sri Lanka (*Hela Diva*). It gives the game a distinctive cultural root and lore direction (see 1.3) that no other archery game on Steam has. |
| **Arrow** | Says exactly what the core verb is. |
| **One word, 8 letters** | Easy to search, works as a hashtag and a URL, fits small Steam capsules and the in-game logo. |
| **Pronunciation** | "HEH-la-row". Short and memorable. |

**Full store title:** `HELARROW` (optionally with the subtitle `HELARROW: The Ink Wilds` for launch marketing).

**Tagline options**
- *Draw the line. Loose the arrow. Become the crow.* (primary)
- *A world sketched in ink. A war painted in red.*
- *Every arrow leaves a mark.*

**Backup names** (use these if trademark checks fail):
1. **INKWILD**
2. **Crimson Quill**
3. **Paperwind**
4. **Yaksha Fields**
5. **Ashen Quiver**

> ⚠️ Before announcing, search the Steam store, the itch.io catalogue, the USPTO/WIPO/EUIPO trademark databases (class 9 and class 41), and domain and social-handle availability (`helarrow.com`, `@helarrowgame`). Register the handles the same day.

### 1.2 Brand identity
- **Studio:** HELARROW is developed and published by **HelaO2**. The game opens with "HelaO2 presents" (boot screen and intro studio card), and the HelaO2 wordmark (navy `#011840`, or cream on dark) sits in the corner of the title, pause and loading screens and on the Credits screen.
- **Logo:** a single brush stroke that forms a drawn bow, with a red ink arrow crossing it. The wordmark uses a hand-inked display font. The reference HUD uses a bold brush/comic face; choose a licensed equivalent such as *Bangers*, *Permanent Marker* or a custom face.
- **Brand colours** (all taken from the reference):
  - Paper White `#EFEDE6`
  - Ink Black `#111111`
  - Vermilion Red `#E0102F` (sun, capes, ogres)
  - Royal Blue `#1E3BD6` (banner, team colour, crow mode)
  - Saffron `#F2D22E` (slot 1, arrow trails)
  - Magenta `#E0179A` (slot 4, dream mode)
- **Visual motif:** red against blue on white paper. Every piece of key art should have mostly white space, black line work and one or two saturated accents.

### 1.3 Recommended lore direction (original, culturally grounded)
The red, masked, horned enemies with spiked clubs map closely onto the **Yaksha / Raksha** figures of South Asian and Sri Lankan folklore, including the red *Raksha* masks used in traditional dance. HELARROW uses this as **original lore**:

> *The world of Hela was drawn by the First Scribe. When the scribe's ink spilled, the **Yakshas** (the game calls them ogres) crawled out of the red stains and began painting the world crimson. You are a **Sigil-Archer**, one of the few who can still draw on reality. Each arrow you loose redraws the world, and the crow is your ink-familiar.*

- The HUD's kill counter, "OGRES SLAIN", becomes **"YAKSHAS BANISHED"**. Keep "Ogres" as a localisation option.
- The four world palettes are **inks** spilled by the First Scribe (section 8).
- Hire a cultural consultant to review masks, patterns and names. The aim is to celebrate the folklore, not caricature it.

---

## 2. Reference Video Analysis (frame by frame)

The source video is 52 s at 30 fps, 1276×720, analysed at one frame per second plus HUD close-ups.

### 2.1 Timeline breakdown

| Time | Active slot (HUD) | World palette | What happens | Systems revealed |
|---|---|---|---|---|
| 00–02 s | **1 · Yellow** | White paper and black ink-line grass | A purple-haired heroine in a **flowing red cape** runs uphill through dense, wind-blown grass. Red pennant flags stand on the ridge. | Third-person chase camera, cloth/cape simulation, instanced stylised grass with wind, outline rendering |
| 02–04 s | 1 | Same | The camera crests the ridge and reveals a vista: **a red sun disk**, ruined cathedral, arches, a **castle on a mesa** and obelisks. A tall **blue banner** carries runic symbols. | Landmark-driven navigation, flat-colour sky elements, team/objective flags |
| 04–08 s | 1 | Same | Sprinting with the camera low behind the hero. **Coloured petals** are scattered in the grass and distant enemy silhouettes are visible. | Sprint state, camera FOV and lag, decorative scatter, long draw distance with impostors |
| 08–12 s | 1 | Same | **Draws the bow** over the right shoulder. A yellow arrow trail flies towards ogres on the ridge, and the camera shifts into an aim offset. | Aim mode, over-the-shoulder offset, projectile trails |
| 13–16 s | 1 | **Night variant**: dark teal sky, green grass, painterly clouds, mountain silhouettes | Ogres with **spiked clubs** advance. **Yellow light beams** stand up from the ground in the distance. | Dynamic time of day or palette shift, spawn beacons |
| 16–18 s | 1 → 2 | Back to ink white | A big **red disk** fills the lower-right screen, either a hit indicator or a sun or ink splat. Ogres close in. A **black spiky "ink star" burst** appears on impact, with an enemy health bar above the head. | Directional damage indicator, hit VFX, enemy health bars |
| 17–24 s | **2 · Red** | **Crimson grass**, pale sky, pastel mountains | Close fight. The **cape becomes blue**. Ogres swing clubs. Kills burst into **confetti cubes** (red, blue, yellow) and **coin and bubble particles**. A **ragdoll** ogre falls. The counter goes 0 → 5. | Melee-range enemy AI, ragdolls, loot drops, kill counter, outfit swap per palette |
| 25–32 s | **3 · Blue** | Crimson grass | Groups of 3–5 ogres. Rapid shooting. **Grey smoke puffs** mark deaths. Loot cubes float. **"OGRES SLAIN 6"**. A team meter (blue/red) sits under the counter. | Pack AI, death VFX, team score |
| 33–40 s | 3 | **Greyscale world** (pure white, grey solids) | **Transforms into a black crow** and flies low across a field of ruins, obelisks, mesas and rocks. On boost, **manga radial speed lines** frame the screen. Frame 40 is a dark transition flash. | Shapeshift, flight controller, speed-line post effect, large-scale ruins |
| 41 s | 3 | Greyscale | **Lands and re-forms in an explosion of black ink shards.** The red cape returns. | Transform VFX, shatter particles |
| 42–52 s | **4 · Magenta** | **Pencil sketch**: cream paper, thin hatched lines, **violet star-flowers** | Walks towards a **Gothic gate** and a **giant monolith with a light seam**. A second outfit variant appears (orange leggings, plaid skirt). | Sketch/hatching shader, quest landmark, star-flower interactables |

### 2.2 HUD close-up findings
- **Top-left:** a thin black bar, read as **health** (or stamina). It has no frame and no number.
- **Top-right:** the text **"OGRES SLAIN N"** in a bold brush font. Below it is a **mini team indicator**: a blue icon followed by a red bar, read as team score or objective progress.
- **Bottom-centre:** **four slanted pill-shaped buttons** with key numbers (`1`–`4`). Their underline colours are yellow, orange/red, blue and magenta. The selected slot fills with its colour. The slots switch **arrow type, world palette and outfit** together.
- **Centre:** a small circular reticle appears only when aiming.
- The overall HUD is **minimal, diegetic-leaning and comic-styled**, and uses less than 6% of the screen.

### 2.3 Visual technique checklist (what makes the look)
1. **Screen-space outlines** on everything, detected from depth and normal discontinuities.
2. **Flat or two-tone toon shading** with very few gradients.
3. **Hand-drawn clouds as line-only curves** in the sky; the sky has no fill.
4. **Thousands of grass blades** drawn as dark strokes that bend in wind.
5. **Paper grain plus vignette** over the whole frame.
6. **Very limited palette per scene**, with one saturated accent such as the red cape.
7. **Manga speed lines** at high speed.
8. **Shape-based VFX** (spiky ink stars, cubes, circles) instead of realistic fire or smoke.
9. **Anime-proportioned characters** in a VRM/MMD-like style, with readable silhouettes.

### 2.4 Weaknesses to improve on
| Reference weakness | HELARROW improvement |
|---|---|
| Arrows have little visible weight | Arrow drop, draw-tension zoom, release camera kick, hit-stop on crits |
| Enemies walk in straight lines | Behaviour trees, flanking, shield bearers, ranged throwers, leaping heavies |
| Palette swaps look random | The four inks are a **gameplay system** with tactical effects (section 8) |
| Bare HUD | Keep it minimal, but add quiver count, cooldown radials, ping markers and objective compass |
| No visible multiplayer | Full co-op and PvP built around the blue and red banners that already appear in the reference |
| No vehicles | Ink-chariots and cars in phase 2 (section 10) |

---

## 3. Vision & Design Pillars

**One-sentence vision:** *A hand-drawn world you can run, fly and later drive across, where every arrow you fire changes the colour of the world and sets the rules of the fight. Play it alone or with friends, straight from a browser or on Steam.*

### Pillars
1. **🖋️ Living Ink.** The world looks like a moving sketchbook. Every system (VFX, UI, transitions) obeys the ink-on-paper rules.
2. **🏹 The Perfect Draw.** Archery is the main verb and must feel great: tension, release, impact and feedback.
3. **🐦 Freedom of Form.** Run, sprint, slide, climb, glide, fly as a crow, and later drive. Moving around is part of the fun, not dead time between fights.
4. **🎨 Your Colours.** Deep customisation of the hero, gear, ink colours, controls and private game rules.
5. **🤝 Better Together.** Every mode supports 1–4-player co-op, and PvP supports up to 16 players (Red vs Blue).
6. **⚡ Instant Play.** A link opens the game in under 10 seconds on the web, and the same build ships on Steam.

### Target audience
- **Primary:** age 16–35, players of stylised action games (Genshin, Sable, Hi-Fi Rush, Okami, Splatoon fans).
- **Secondary:** streamers and clip-makers. The striking visuals produce clips that people share.
- **Rating target:** PEGI 12 / ESRB T. Violence is stylised and shown as ink, not blood.

### Comparable titles (for pitch and store tags)
*Sable* (look), *Okami* (ink and brush), *Hi-Fi Rush* (game feel), *Risk of Rain 2* (co-op horde), *Splatoon* (team ink), *Ghost of Tsushima* (wind and grass flow), *Deep Rock Galactic* (co-op loop).

---

## 4. Core Gameplay Loops

### 4.1 Moment-to-moment loop (about 30 seconds)
```
Spot ogres → Choose ink (1–4) → Position (run / crow / cover)
     → Draw → Aim → Release → Impact feedback → Loot burst → Repeat
```

### 4.2 Encounter loop (3–8 minutes)
1. Reach a **Banner Site** (blue flag = ally, red flag = corrupted).
2. Plant your banner, which starts the **Ink Siege**: 3 waves plus an elite.
3. Defend the zone, then choose a **reward card**: a buff, a cosmetic shard or an ink upgrade.
4. The site turns blue. Your world map gains territory, fast-travel and a new crow perch.

### 4.3 Session loop (30–90 minutes)
- Pick a **Zone** → finish 3–5 Banner Sites → face the **Zone Warden** (boss) → unlock the next Zone and the cosmetic sets that drop there.

### 4.4 Meta loop (weeks)
- **Sigil Tree** progression (skills), **Wardrobe** (cosmetics), **Bow Forge** (bow parts), **Seasons** (free cosmetic track), **Community Challenges** (global count of Yakshas banished).

```mermaid
flowchart LR
  A[Explore Zone] --> B[Banner Site]
  B --> C[Ink Siege Waves]
  C --> D[Reward Card + Loot]
  D --> E[Territory Gained]
  E --> A
  E --> F[Zone Warden Boss]
  F --> G[New Zone + Cosmetics]
  G --> H[Sigil Tree / Bow Forge / Wardrobe]
  H --> A
```

---

## 5. The Player Character (Human-Shaped Hero)

### 5.1 Body & proportions
- **Humanoid rig** following the **VRM 1.0 humanoid bone standard**. It is compatible with Mixamo-style retargeting and supports user-made avatars later.
- **Proportions:** stylised anime, about 6.5 heads tall. This stays readable at the distances seen in the reference while looking human.
- **Body types:** 2 base frames (A and B) × 3 heights × a body-width slider. Every outfit fits every body.
- **Secondary motion:** **cape** (cloth simulation), hair strands, skirt, quiver straps and bow string, all driven by **spring bones** (VRM SpringBone).
- **Face:** blend shapes for blinking, emotions (joy, anger, pain, focus) and visemes for voice lines.

### 5.2 Locomotion set
| Move | Input | Notes |
|---|---|---|
| Walk / Run | Analog stick or WASD | Speed blends with input magnitude |
| Sprint | Hold Shift / L3 | Drains stamina. The cape lifts and the camera FOV goes +8° (seen at 04–08 s) |
| Crouch / Sneak | C / B (tap) | Grass hides you (gameplay stealth) |
| Slide | Crouch while sprinting | Keeps momentum. You can aim while sliding (slow motion) |
| Jump | Space / A | Variable height. Coyote time 120 ms, jump buffer 150 ms |
| Mantle / Vault | Automatic near ledges up to 1.8 m | Uses ledge detection by raycast |
| Climb | Hold jump on climbable surfaces (ink-vine marked) | Stamina-limited |
| Glide (cape) | Hold jump while airborne | Slow descent. Leads into crow form |
| Dodge-roll | Alt / B | I-frames 0–250 ms. Stamina cost |
| Swim | Automatic in water | Ink water: no bow use |
| Crow form | Q / LB+RB | See section 9 |
| Mount vehicle | E / Y near a vehicle | Phase 2 (section 10) |

### 5.3 Stats
| Stat | Base | Meaning |
|---|---|---|
| Health | 100 | The top-left bar from the reference |
| Stamina | 100 | Sprint, dodge, climb and crow boost. A thin bar under health that is shown only when not full |
| Ink | 100 | Resource for special arrows and ink abilities |
| Focus | 0–100 | Builds from precision hits. Spend it on **Focus Draw** (slow motion) |

### 5.4 Character controller rules (feel targets)
- **Kinematic capsule** controller (not a rigid body) with step-up of 0.35 m, slope limit 50° and snap-to-ground.
- **Acceleration:** reach full run speed in 0.18 s and stop in 0.12 s. This keeps movement snappy.
- **Turning:** the root rotates toward movement or camera direction, with a rotation lerp of 720°/s. While aiming, the hero **strafes** and always faces the camera.
- **Momentum preservation** between slide, jump and glide.
- **Root motion** only for special actions (heavy melee, mantle). Normal locomotion is driven procedurally for responsiveness.

---

## 6. Cameras: Third-Person & First-Person

Toggle with **V** (keyboard) or **press R3** (gamepad). The choice is saved per mode and can be locked by server rules in PvP.

### 6.1 Third-person camera (default, from the reference)
| Mode | Offset (right, up, back) | FOV | Behaviour |
|---|---|---|---|
| Explore | (0.0, 1.6, 3.6) m | 60° | Lazy follow, auto-centres after 2 s idle, looks ahead along velocity |
| Sprint | (0.0, 1.4, 4.2) m | 68° | Lower and wider (matches 04–08 s), slight camera shake on footsteps (toggleable) |
| Aim | (0.55, 1.55, 1.6) m | 50° → 38° while drawing | Over-the-shoulder (matches 08–12 s). **Shoulder swap** with Tab / L3 |
| Combat-lock | Dynamic | 60° | Optional soft lock-on frames the target and the player |
| Crow | (0, 0.8, 4.5) behind the bird | 70°, rising to 85° on boost | Banking roll follows the bird (33–40 s) |
| Vehicle | Spring-arm chase camera | 65–80° by speed | Phase 2 |
| Photo | Free-fly | 20–110° | Depth of field, filters, hide HUD |

**Camera rules**
- **Collision** uses a sphere cast from the head to the desired position, pulling in quickly and easing out slowly.
- **Occlusion fading:** grass and props between the camera and the hero dissolve with a dithered fade, so the hero is never hidden. This matters because the reference grass is very tall.
- **Damping:** critically damped springs for position and rotation. No frame-rate-dependent lerps.
- **Look-ahead** in the direction of movement, up to 0.8 m.

### 6.2 First-person camera
- **True first-person body:** the player sees their own arms, bow, legs and cape when looking down. It uses the same full-body rig, with the head bones hidden from the first-person camera.
- **Bow in first person:** the string hand comes to the cheek (anchor point). The arrow fletching is visible, and the bow arm shakes slightly as the draw holds (stamina-based).
- **FOV:** 75° by default, adjustable from 60° to 110°.
- **Head bob:** subtle and can be turned off (accessibility).
- **Weapon rendering:** the first-person bow is drawn in a separate pass with its own FOV, so it never clips into walls.
- **The animation set is shared** between perspectives. Additive first-person "camera bones" layers adjust the arm pose.

### 6.3 Switching rules
- The switch blends over 0.35 s and is never instant. The camera travels into the head while the head mesh fades.
- When aiming in third person, an option lets the camera automatically switch to first person ("ADS goes first-person"). This option is enabled by default in **Hardcore PvP**.

---

## 7. Combat System — The Bow & Beyond

### 7.1 The draw cycle (core feel)
| Phase | Duration | Feedback |
|---|---|---|
| **Nock** | 0.15 s | Click sound. The arrow appears on the string |
| **Draw** | 0.35 s to full | FOV narrows, string creak, reticle shrinks, controller trigger resistance (DualSense) |
| **Full-draw window** | 0.4 s "perfect" window | A white ink circle closes. Releasing in the window = **Perfect Shot** (+50% damage, a pierce, +Focus) |
| **Hold** | Up to 3 s | Arm tremor grows and the reticle sways. Stamina drains |
| **Release** | Instant | Camera kick, string thrum, ink trail appears |
| **Recover** | 0.25 s | You can cancel into a dodge |

- **Ballistics:** real projectiles with gravity (not hitscan), a speed of 60–90 m/s based on draw strength, and drag. A **predicted arc** appears only in Training and Assist mode.
- **Hit zones:** head ×2.0, body ×1.0, limbs ×0.7. Weak points on armour (glowing ink cracks) count ×2.5.
- **Hit-stop:** 40 ms freeze on a crit, 80 ms on a kill. This is a key part of the game feel.
- **Hit feedback (from the reference):** **black spiky ink-star burst** at the impact point, white flash on the enemy, and a damage number in comic font (optional).
- **Death feedback (from the reference):** the enemy ragdolls, then dissolves into **grey ink bubbles** and drops **confetti cubes** (loot in the ink colours).

### 7.2 The Four Ink Arrows (HUD slots 1–4)
Each slot changes **arrow behaviour + world palette + hero outfit tint** together. This is the reference's slot system turned into a real mechanic.

| Slot | Ink | Arrow effect | Ink cost | World/palette effect (section 8) |
|---|---|---|---|---|
| **1** | 🟡 **Bone Ink** (Saffron) | Standard arrow. Fast, precise and free. Charged shots pierce | 0 | White paper world. Neutral |
| **2** | 🔴 **Crimson Ink** | Explosive splash. Ignites ink-grass and causes damage over time (DOT) | 15 | Grass turns red. Fire spreads through grass |
| **3** | 🔵 **Azure Ink** | Tether arrow. Pulls enemies or **grapples you** to the hit point. Unlocks **Crow Form** | 20 | World goes grey-blue. Wind currents become visible (flight) |
| **4** | 🟣 **Dream Ink** (Magenta) | Seed arrow. Plants **star-flowers** that heal allies, slow enemies or reveal secrets | 25 | Pencil-sketch world. Hidden glyphs and paths appear |

- **Swapping:** press 1–4 or use the D-pad. A radial wheel opens on hold. Swapping is instant, but the world palette changes over 0.6 s with an ink-wash sweep that starts at the hero.
- **Multiplayer rule:** in co-op, the **world palette is local per player**, and only the gameplay effects are shared. In PvP, each team's palette is shown on its own half of the map. See section 14.

### 7.3 Arrow modifiers (Bow Forge)
- Shapes: split-shot (3 arrows), ricochet, homing (weak), heavy (knockback), silent (stealth).
- Fletching: speed versus stability.
- Each modifier is a **component** stacked on an arrow entity. They mix freely with inks, which gives designers a large number of combinations.

### 7.4 Melee & close defence
The reference shows ogres reaching melee range, so the archer needs answers:
- **Bow Bash** (F / RB): short-range stagger.
- **Point-Blank Shot:** a release in under 2 m triggers a slow-motion flourish with bonus damage.
- **Dodge-roll** with a **Perfect Dodge** (dodging in the last 120 ms) → 1 s slow motion.
- **Kick** after a slide: launches small enemies.

### 7.5 Abilities (Sigil Tree, 3 equipped)
Examples: **Rain of Quills** (arrow storm in a circle), **Ink Decoy** (a paper clone that taunts), **Ink Wall** (a temporary brush-stroke cover), **Eagle Eye** (marks enemies through walls for the team), **Crow Swarm** (a flock that blinds).

### 7.6 Damage model
- Damage = base × draw% × zone × ink modifier × crit, then minus armour (flat) and resistances (% per ink).
- **Status effects:** Burning (crimson), Tethered (azure), Rooted (dream), Stagger (any heavy hit), Blind (crow swarm).
- **Friendly fire:** off in co-op, configurable in custom games.

---

## 8. The Four Inks (World-Palette System)

This is HELARROW's signature system. In the reference, the world changes between white ink, a night version, crimson grass, greyscale and pencil sketch. Here those changes are a **rendering and gameplay system**.

### 8.1 How it works (conceptually)
- Every material in the game uses the **same toon shader**. The shader reads a shared set of **palette parameters**: paper colour, ink line colour, grass base and tip colour, sky colour, accent colour, line thickness, hatching amount and paper grain.
- Each Ink is a **palette preset** plus a **post-process preset** (LUT, line style, grain, vignette).
- A **transition** is a radial **ink-wash wipe** in screen space and world space. The new palette spreads from an origin point (the hero or an arrow impact) as a noisy, brush-edged circle.
- Gameplay effects (fire spread, wind currents, hidden glyphs) are **separate systems** that listen for the active ink. They are not tied to the visuals, so multiplayer stays fair.

### 8.2 Palette presets
| Ink | Paper / sky | Lines | Grass | Accent | Post-FX |
|---|---|---|---|---|---|
| Bone | Warm white #EFEDE6, grey gradient top | Pure black, 1.5 px | Black strokes | Red sun, red cape | Paper grain 6%, vignette 25% |
| Crimson | Pale pink-white | Dark maroon | Red to orange gradient | Blue cape (complement) | Warm LUT, heat shimmer near fire |
| Azure | Pure white | Mid grey, 1 px | Grey-white | Black crow | Desaturate 90%, speed lines on boost |
| Dream | Cream paper #F1EAD8 | Pencil grey with **hatching** | Thin sketch strokes | Violet star-flowers, magenta | Pencil cross-hatch shader, edge wobble |
| **Night** (time of day) | Deep teal #0F2A33 with painterly clouds | Black | Deep green | Yellow beams | Bloom on beams, cool LUT |

### 8.3 Time of day & weather
- A full day cycle (20 real minutes by default, configurable in custom games). Each ink has day, dusk and night variants (the 13–16 s night look).
- Weather: wind strength (grass and cape), ink rain (lines streak down the screen), fog banks drawn as hatching.

---

## 9. Crow Form (Flight Traversal)

Seen at 33–41 s.

### 9.1 Transformation
- **Enter:** press Q while Azure is unlocked (or from a glide). The hero bursts into **black ink feathers** (a shard particle burst) and the crow appears with an upward impulse.
- **Exit:** press Q or land on the ground. The crow dives, and the hero re-forms in an **ink-shard explosion** (41 s) that knocks back nearby enemies. This is an offensive landing.
- **Cooldown:** 4 s after exit. Flight time is limited by **Stamina**, which regenerates on **perches** (banners, obelisk tips) and in **wind currents**.

### 9.2 Flight model (arcade, feel-first)
| Parameter | Value |
|---|---|
| Cruise speed | 18 m/s |
| Boost speed | 38 m/s (drains stamina, triggers **manga speed lines**, FOV 85°) |
| Dive | Up to 55 m/s; trades height for speed |
| Climb | Costs speed (energy model: height ↔ speed) |
| Roll and bank | Visual roll up to 60° when turning, with auto-level |
| Stall | Under 6 m/s → glide down |
| Collision | Soft. The crow bounces off and loses 30% speed. No instant death |

### 9.3 Crow abilities
- **Scout Mark:** looks at enemies to tag them for the team (ping).
- **Feather Drop:** drops a single ink feather bomb (small damage).
- **Carry (co-op):** in later upgrades, a crow can lift a downed ally a short distance.
- **PvP rule:** crows can be shot down. A hit forces a transformation back to human and causes fall damage.

---

## 10. Vehicles & the Car Controller (Phase 2)

Vehicles ship **after** the core archery and multiplayer loop is proven (see section 30, milestone M5). The architecture prepares for them from day one.

### 10.1 Vehicle roster (in the ink world style)
| Vehicle | Class | Seats | Notes |
|---|---|---|---|
| **Ink Runner** | Light buggy (car) | 2 (driver + archer) | Main car. The passenger can shoot 360° |
| **Paper Chariot** | Horse-drawn style, with ink-beast steeds | 3 | Lore vehicle for the story zones |
| **Scribe Truck** | Heavy | 4 + turret | PvP objective-escort mode |
| **Kite Glider** | Air | 1 | Late-game. Bridges crow form and vehicles |
| **Ink Bike** | Motorcycle | 1 | Fastest. Racing mode |

### 10.2 Car controller design (no code, behaviour spec)
- **Model:** a **raycast-vehicle** model (Rapier's vehicle controller): a single rigid-body chassis with four suspension rays. It is stable, cheap and suits networking.
- **Suspension:** each wheel has spring stiffness, damping, travel, rest length and anti-roll bar strength.
- **Tyres:** a simplified **Pacejka-like** grip curve per surface (grass, dirt, stone, ink puddles, which are slippery). Grip is split into longitudinal and lateral.
- **Drivetrain:** RWD, FWD or AWD per vehicle, with a torque curve, 5 automatic gears, reverse and an engine-braking value.
- **Arcade assists** (sliders in Customisation):
  - Steering assist (reduces oversteer)
  - Traction control
  - Drift assist (holds a drift angle; this is the fun mode)
  - Air control (pitch and roll mid-air for stunts)
  - Auto-flip when upside down for over 2 s
- **Handbrake drift:** lowers rear lateral grip. The rear wheels leave **ink-stroke skid marks**, which are decals that fade over 30 s.
- **Camera:** a chase spring arm that looks ahead into turns, adds FOV with speed, and shows speed lines above 120 km/h (reusing the crow effect).
- **Damage:** comic-style body deformation in 3 states per panel, ink smoke when damaged, and explosion into confetti paper on destruction (no gore).
- **Enter and exit:** E or Y. The hero animates to the door seat (IK on the steering wheel). First- and third-person views both work inside vehicles (cockpit and dashboard modelled in ink style).
- **Networking:** vehicles are **server-authoritative with client prediction for the driver** (section 14.5).

### 10.3 Vehicle customisation
Body kits, paint (any of the four inks plus custom), decals (brush stamps), wheels, horn sounds, engine audio profile, and handling tune (grip, weight, suspension) with presets.

---

## 11. Enemies, AI & the Encounter Director

### 11.1 Enemy roster (the Yaksha / Ogre family)
The reference shows red-skinned, horned, masked, slender humanoids with oversized **spiked clubs**. Our versions are **original designs** in that pattern.

| Enemy | Role | Behaviour | Weak point |
|---|---|---|---|
| **Yakka Grunt** | Melee fodder | Walks in packs of 3–5 (25–32 s) and swings a spiked club in a wide arc | Head mask |
| **Club Brute** | Heavy | 2.5× size. Ground-slam shockwave. **Health bar over head** (16 s) | Glowing back crack |
| **Stone Thrower** | Ranged | Lobs boulders and keeps its distance | Throwing arm |
| **Mask Shaman** | Support | Buffs the pack and **summons yellow spawn beams** (13–16 s) | Floating mask |
| **Shield Yakka** | Tank | Blocks from the front. Flank it or use an Azure pull | Back |
| **Leaper** | Assassin | Hides in tall grass and pounces. **Crimson fire reveals it** | Legs |
| **Ink Hound** | Swarm | Fast quadruped that hunts crows (jumps high) | Body |
| **Zone Warden** (boss ×5) | Boss | Multi-phase, giant, ties into its zone's landmark | Per boss |

**Zone Wardens (bosses)**
1. **Maha Kola** — a giant on the mesa castle. Phases change with each ink.
2. **The Red Sun** — the red sun disk itself (seen in the reference) descends as a boss. A bullet-hell sky fight in crow form.
3. **Monolith Sentinel** — the monolith with the light seam (42–52 s) awakens. A puzzle-fight using Dream Ink glyphs.
4. **Gurulu Matriarch** — a giant bird boss and the crow's rival. An aerial chase.
5. **The Spilled Scribe** — the final boss. Transitions through all four inks.

### 11.2 AI architecture
- **Behaviour Trees** for each enemy archetype, built in a **visual editor** (a data file, not code) so designers can tune them.
- **Utility scoring** inside selector nodes picks targets by weighted factors: distance, threat, low health, whether the target is a crow, and objective proximity.
- **Perception:** sight cone, hearing (sprinting is loud and crouching in grass is quiet), and team alert propagation.
- **Navigation:** a navmesh baked per zone from the terrain, with dynamic obstacles (ink walls, vehicles) and off-mesh links for leaps.
- **Crowd steering:** separation, alignment and avoidance so packs move like a crowd and not in single file.
- **Attack tokens:** only N enemies may attack a given player at once, with the others circling. This keeps fights readable and fair.
- **LOD for AI:** full behaviour tree within 60 m, simplified ticks to 150 m, and frozen and impostor-rendered beyond that.

### 11.3 Encounter Director (inspired by the "AI Director" concept)
- Tracks **player stress**: health lost, ammo, ink, recent deaths and team spread.
- Adjusts **wave composition, spawn timing and spawn location**, always off-screen and behind ridges.
- **Pacing curve:** build up → peak → relief (loot burst) → explore. This repeats per Banner Site.
- **Scales with player count**: 1–4 in co-op, with enemy count ×(1 + 0.6 per extra player) and elite chance raised.

---

## 12. World, Zones & Level Design

### 12.1 World structure
**Hub plus open zones.** Each zone is about 1.5 × 1.5 km and streamed in chunks. That is large enough for crow flight and cars, but still realistic for the browser.

| # | Zone | Default ink | Landmarks (from the reference) | Activities |
|---|---|---|---|---|
| 0 | **Scribe's Rest** (hub) | All (gallery) | Library tower, wardrobe, forge, matchmaking banner | Social, shops, training range |
| 1 | **Bone Meadows** | Bone | Rolling grass hills, red pennants, **blue banner pole**, red sun | Tutorial, first Banner Sites |
| 2 | **Crimson Steppe** | Crimson | Red grass seas, pastel mountains, stone tablets | Fire-spread fights, Leapers |
| 3 | **Grey Ruins** | Azure | **Ruined cathedral, arches, mesa castle, obelisk forest** | Crow flight, aerial races, perches |
| 4 | **Sketch Vale** | Dream | **Gothic gate, light-seam monolith, star-flower fields** | Puzzles, hidden glyph paths, story |
| 5 | **The Blot** (endgame) | Shifting | Melting landmarks | Endgame rotation, final boss |

### 12.2 Level-design rules
- **Silhouette landmarks** are visible from at least 800 m for navigation (as in the 02–04 s vista).
- **Ridgelines** hide enemy spawns and create "crest reveal" moments (as at 02 s).
- **Grass as gameplay:** tall grass gives stealth, burns (Crimson) and hides Leapers. Paths of trampled grass show where enemies have been.
- **Perch network:** a crow perch about every 150 m, so flight is always possible.
- **Readable combat arenas:** Banner Sites are 60–90 m bowls with cover rocks, elevation and two exits.
- **Secrets:** Dream Ink glyphs reveal hidden ledges, chests and lore pages.

### 12.3 World-building tools (in-editor, data-driven)
- **Terrain:** heightmap with splat-like **ink masks** (grass density, rock, path).
- **Scatter painter:** grass, flowers, rocks and petals placed by density maps, then baked into instance buffers.
- **Landmark prefabs:** modular ruins (arches, columns, walls, towers).
- **Spline tools:** paths, rivers, banners on ropes and race tracks (for cars).

---

## 13. Game Modes

| Mode | Players | Description |
|---|---|---|
| **Story Campaign** | 1–4 co-op | 5 zones, about 12–15 h. Drop-in and drop-out co-op |
| **Banner Siege** (co-op) | 1–4 | Endless waves with escalating modifiers and leaderboards |
| **Yaksha Hunt** | 1–4 | Timed hunt for elite targets across the open zone. Crow scouting matters |
| **Banner War** (PvP) | 8v8 | **Red vs Blue** capture-and-hold of banner points. The team colours come straight from the reference flags |
| **Wanted** (PvP) | 2–4 | Hide and hunt in a secret city: everyone is disguised as a townsperson, hunts one rival and is hunted by another. Proximity compass, lookalikes in the crowd, bonus for kills the target never saw coming |
| **Archery Duel** (PvP, ranked) | 2 (+ watchers) | 1v1 on marks 28 m apart, best of five rounds: down your rival or out-damage them in 60 s. Elo rating and ranks |
| **Yabusame Race** (PvP, ranked) | 2 (+ watchers) | Two riders side by side on the Yamato track, three boards and the clock, best of three heats |
| **Ink Duel** (PvP) | 1v1, 2v2 | Small arena. Best of 5 rounds. Ink loadouts are locked per round |
| **Crimson Tide** (PvPvE) | 4×4 squads | Teams compete to banish the most Yakshas. Kill-steals allowed. Extraction at the end |
| **Crow Race** | 2–12 | Flight races through rings over the ruins |
| **Ink Rally** (phase 2) | 2–12 | Car races with combat (the passenger shoots) |
| **Training Range** | 1 | Moving targets, a damage dummy and a **trick-shot challenges** ladder |
| **Custom Games** | 1–16 | Every rule exposed (section 15.5) |
| **Photo Mode** | 1 | Free camera, poses, filters, ink presets |
| **Creator Mode** (post-launch) | 1–8 | Level editor plus Steam Workshop sharing |

---

## 14. Multiplayer Design & Network Architecture

### 14.1 Goals
- Play with friends **from a browser link** or **Steam invite**, with cross-play between web and Steam.
- **Server-authoritative** for fairness (PvP) and security.
- Feels responsive at **≤ 120 ms** latency; playable up to 200 ms.

### 14.2 Topology
```mermaid
flowchart TB
  subgraph Clients
    W[Web Browser Client]
    S[Steam Desktop Client]
  end
  W & S -->|HTTPS| API[Account / Lobby / Matchmaking API]
  W & S -->|WebTransport or WebSocket / WebRTC DataChannel| GS[(Authoritative Game Server instances)]
  API --> MM[Matchmaker]
  MM --> FLEET[Game Server Fleet Orchestrator]
  FLEET --> GS
  API --> DB[(Player DB: profiles, cosmetics, progression)]
  GS --> TEL[Telemetry & Anti-Cheat Analysis]
  S -.Steamworks.-> STEAM[Steam: friends, invites, achievements, cloud]
```

### 14.3 Transport choices
| Need | Choice | Why |
|---|---|---|
| Real-time gameplay (unreliable, unordered) | **WebTransport (datagrams)**, falling back to **WebRTC DataChannel** (unreliable mode), then to **WebSocket** | UDP-like behaviour in the browser. WebSocket is the universal fallback |
| Reliable events (chat, inventory, lobby) | WebSocket / WebTransport streams | Ordered and reliable |
| Voice chat | WebRTC audio (peer-to-peer within a party, SFU for larger lobbies) | Push-to-talk, proximity voice in open zones |
| Steam client | Same protocols (Chromium wrapper) plus Steam Networking Sockets as an optional relay | Cross-play compatible |

### 14.4 Simulation model
- **Server tick:** 30 Hz (PvP) or 20 Hz (co-op PvE, to save cost). Snapshot send rate 20–30 Hz.
- **Client:** renders at display refresh. **Interpolates** remote entities with a 100 ms buffer.
- **Client-side prediction** for the local player's movement, with **server reconciliation** (rewind and replay inputs).
- **Inputs, not positions:** clients send input frames (movement axes, aim yaw and pitch, buttons, draw %) with sequence numbers.
- **Delta-compressed snapshots** with quantised positions (cm), rotations (smallest-three quaternion) and per-client interest sets.

### 14.5 Archery-specific netcode
- **Arrow spawn is predicted locally** (an instant visual) and confirmed by the server.
- **Lag compensation:** the server rewinds hitboxes to the shooter's view time (capped at 200 ms) for the first segment of the arrow's flight. After that, the arrow is simulated live on the server.
- **Hit confirmation** comes from the server. The client shows a tentative hit marker, then upgrades it to confirmed (the ink star bursts only when confirmed in PvP; immediately in co-op).
- **Vehicles:** the driver predicts and the server is authoritative. Passengers see interpolated motion. The vehicle state is a compact rigid-body snapshot.
- **Crow:** same prediction as the human, with a different movement model.

### 14.6 Interest management & scale
- A spatial grid of 64 m cells. Clients receive entities within about 250 m, plus "always relevant" items (team members, objectives, bosses).
- Lower update rate for distant entities (priority accumulator).
- **Ink palette changes** are **local cosmetic state** and do not use bandwidth beyond a "player X switched to ink N" event.

### 14.7 Sessions, lobbies & matchmaking
- **Parties** of up to 4, through friend codes, Steam friends or a shareable URL (`helarrow.gg/join/XXXX`).
- **Matchmaking** by region (ping), skill (Glicko-2 rating for ranked PvP), party size and mode.
- **Backfill** for co-op and casual PvP. **Host migration** is not needed because servers are dedicated.
- **Custom servers:** players can rent or self-host (Docker image) for communities. These can be listed in a server browser.

### 14.8 Server hosting
- Containerised game servers (Node.js or Bun runtime with the simulation core shared with the client) orchestrated on a game-server fleet manager (e.g. Agones on Kubernetes, Edgegap, Hathora or similar).
- Regions at launch: NA-East, NA-West, EU-West, Asia-South (Singapore/Mumbai) and Oceania.
- **Cost guardrail:** PvE co-op can fall back to **listen-server** (player-hosted via WebRTC) for private games, keeping costs under control.

### 14.9 Anti-cheat (browser-realistic)
- Server authority over movement, damage, inventory and cooldowns.
- Sanity checks: speed, aim snap-rate statistics, fire rate and impossible trajectories.
- Replay recording of flagged matches for review.
- Rate limits and signed session tokens. Never trust the client for currency or unlocks.
- On Steam, tie bans to the Steam account ID (SteamID) so banned players cannot simply make a new web guest account to return to ranked play.

### 14.10 Social
Text chat (with filtering), ping wheel (enemy, go here, need help, loot), emotes, quick-chat lines, report and block, and spectator mode for PvP.

---

## 15. Customisation (Character, Gear, Controls, World)

### 15.1 Character creator
- **Body:** frame A/B, height, build, skin tone (any colour, including ink-fantasy tones), body ink tattoos.
- **Face:** eye shape and colour, brows, mouth presets, face paint (Kolam-mask-inspired patterns), scars.
- **Hair:** 30+ styles at launch, two-tone colours with highlights, and spring-bone physics strength.
- **Voice:** 4 voice sets per frame, plus pitch slider.
- **Import:** user **VRM avatars** (Custom Games and offline only at first, with moderation for online use later).

### 15.2 Outfit system (layered)
Slots: **Head, Mask, Cape** (signature item, with physics), **Torso, Arms, Legs, Feet, Quiver, Back charm**.
- Each item has **dye channels** (primary, secondary, accent, ink trim).
- **Ink-reactive outfits:** clothes recolour with the active ink. The reference shows this: a red cape in Bone, blue cape in Crimson. Players can turn this off or set colours per ink.
- **Loadouts:** 5 saved outfits that can be swapped at banners.

### 15.3 Bow Forge
- Parts: **limbs** (draw weight vs speed), **riser** (stability), **string** (draw time), **sight** (reticle style), **charm**.
- Visual skins per part. Arrow trail colour and shape. Hit-burst style: ink star, petals, paper confetti or calligraphy kanji/Sinhala letter stamps.

### 15.4 Crow & vehicle customisation
- Crow: feather colours, tail shape, trail effect, call sound.
- Vehicles: see 10.3.

### 15.5 Game-rules customisation (Custom Games)
Every rule is a data value: player count, team sizes, friendly fire, enemy density, Director difficulty, allowed inks, crow on/off, vehicles on/off, time of day lock, gravity, arrow speed multiplier, health multiplier, respawn rules, score limits, first-person-only, and hit markers on/off. Rule presets can be shared as codes.

### 15.6 Controls & interface customisation
Full remapping (keyboard, mouse, gamepad), separate sensitivities (hip, aim, crow, vehicle), invert per axis, toggle or hold for everything, dead zones, aim assist strength (gamepad, PvE only by default), HUD scale, HUD element toggles, crosshair editor, subtitle size and background, and colour-blind palettes (section 28).

### 15.7 Graphics customisation
Presets (Potato / Low / Medium / High / Ultra / Custom) with sliders for render scale, grass density, outline quality, shadow quality, draw distance, cloth simulation quality, FPS cap, V-sync, motion blur (speed lines only), film grain (paper strength), FOV, and **Art-Style Override**. Players can lock their favourite ink look, which is purely cosmetic.

---

## 16. Controls & Input Map

### 16.1 Keyboard & mouse (default)
| Action | Key |
|---|---|
| Move | W A S D |
| Sprint | Left Shift (hold or toggle) |
| Jump / Glide | Space |
| Crouch / Slide | C / Left Ctrl |
| Dodge | Left Alt |
| Aim / Draw | Right Mouse (hold) |
| Fire | Left Mouse (release fires if drawn; tap = quick shot) |
| Ink slots | 1 · 2 · 3 · 4, or the mouse wheel |
| Ink wheel | Hold Q (tap Q = crow) |
| Crow form | Q (tap) |
| Melee / Bow Bash | F |
| Interact / Mount | E |
| Abilities | Z · X · R |
| Shoulder swap | Tab |
| First/third-person toggle | V |
| Ping | Middle Mouse |
| Map | M |
| Inventory | I |
| Chat / Team chat | Enter / Y |
| Push-to-talk | T |
| Scoreboard | ` (backtick) hold |
| Photo mode | P |
| Menu | Esc |

### 16.2 Gamepad (Xbox layout; PlayStation equivalents auto-mapped, Steam Input supported)
| Action | Button |
|---|---|
| Move / Look | LS / RS |
| Aim / Fire | LT / RT |
| Jump / Glide | A |
| Dodge | B |
| Crouch / Slide | B (hold) or R3 (configurable) |
| Interact | X |
| Crow form | Y |
| Ink slots | D-pad (↑1 →2 ↓3 ←4) |
| Abilities | LB + A/X/Y |
| Melee | RB |
| Sprint | L3 |
| Camera toggle | R3 |
| Ping | RB (hold for wheel) |
| Map / Menu | View / Menu |

**Gamepad extras:** gyro aiming (DualSense, Switch Pro and Steam Deck via Steam Input), adaptive trigger resistance on draw, and haptics on release and impact.

### 16.3 Vehicle controls (phase 2)
Throttle RT/W, brake and reverse LT/S, steer LS/A-D, handbrake A/Space, boost LB/Shift, horn L3/H, camera RS/mouse, exit Y/E, seat swap D-pad/F1–F4.

### 16.4 Touch (web mobile, stretch goal)
Virtual stick on the left, drag-to-look on the right, a large draw button that is pulled back like a slingshot (a natural fit for archery), and ink buttons above.

---

## 17. HUD & UI Specification

### 17.1 HUD layout (matches the reference, extended)
```
┌──────────────────────────────────────────────────────────────────┐
│ ▬▬▬▬▬▬▬▬ Health                          YAKSHAS BANISHED 6      │
│ ▬▬▬▬ Stamina (only when used)              🔵▮▮▮▮▮▬▬ 🔴 Team bar │
│                                                                  │
│                     ⟵ objective compass ⟶                        │
│                                                                  │
│                              ◦  (reticle only while aiming)      │
│                                                                  │
│ [party portraits                                    [quiver 24]  │
│  + health]                                          [ink ▮▮▮▮▯]  │
│              ⟦1 BONE⟧ ⟦2 CRIMSON⟧ ⟦3 AZURE⟧ ⟦4 DREAM⟧              │
│                    (Z)(X)(R) ability radials                     │
└──────────────────────────────────────────────────────────────────┘
```

### 17.2 HUD rules
- **Style:** slanted comic pills with a coloured underline, a bold brush font and a black outline, as in the reference.
- **Contextual visibility:** stamina, ink and quiver fade out after 3 s of no change. A **Cinematic HUD** option hides everything except the reticle while aiming.
- **Damage direction:** a **red ink splat** at the screen edge pointing to the source. The reference shows a big red disk at 16 s; ours is smaller and directional.
- **Enemy health bars:** above heads for elites and brutes only, as seen at 16 s. Normal enemies show only a hit flash.
- **Kill feed** (PvP): top-right, under the score, in brush font.
- **Ping markers:** diegetic ink circles in the world plus edge-of-screen arrows.

### 17.3 Menus
- **Main menu:** a living sketchbook. The camera hovers over the hero in the meadow, and menu items are written in as if by brush.
- **Screens:** Play (mode select), Wardrobe, Bow Forge, Sigil Tree, Codex (lore and bestiary), Settings, Social, Store (cosmetics only), Credits.
- **UI tech:** an HTML/CSS overlay above the WebGL canvas (section 23). It is accessible to screen readers for menus, and fully navigable by gamepad (focus management).
- **Loading screens:** ink drawings that complete themselves as loading progresses, plus gameplay tips.

---

## 18. Art Direction & Rendering Pipeline (Three.js)

### 18.1 Style guide summary
- **"A sketchbook come to life."** White space is a feature, not a lack of detail.
- Line weight: **thicker on silhouettes, thinner on inner creases**, varying with distance.
- At most **3 colours plus black and white per scene**, with one hero accent (the cape).
- Characters use **cel shading** (2 bands plus rim), and the environment uses **flat-colour shading** with hatching for shadow.
- VFX are **shape-based**: stars, circles, cubes, feathers, brush strokes, never photographic.

### 18.2 Render pipeline (frame order)
```mermaid
flowchart LR
  A[Shadow pass<br/>sun, low-res, stylised] --> B[G-Buffer-lite pass<br/>colour + normals + depth]
  B --> C[Toon lighting<br/>ramp + rim + hatch]
  C --> D[Instanced grass pass<br/>GPU wind]
  D --> E[Transparent & VFX<br/>ink particles, trails]
  E --> F[Edge detection<br/>depth + normal Sobel → ink lines]
  F --> G[Ink-wash palette transition<br/>radial brush mask]
  G --> H[Post stack<br/>LUT, paper grain, vignette,<br/>speed lines, bloom on beams]
  H --> I[UI overlay HTML/CSS]
```

### 18.3 Key rendering techniques and how to build them (described, not coded)
| Effect | Technique |
|---|---|
| **Outlines** | Post-process edge detection on the **depth and normal buffers** (Sobel/Roberts). Line width scales with distance. A **per-object ID buffer** gives clean silhouettes. Characters also get an **inverted-hull outline** for thicker, clean silhouettes |
| **Toon shading** | Custom material in **TSL (Three Shading Language)**. The light term is quantised through a **ramp texture** that can be swapped per ink, plus a fresnel rim and a stylised specular dot on hair |
| **Hatching** (Dream Ink) | A screen-space or tri-planar hatch texture set (3–4 densities) chosen by light intensity. A small UV wobble gives a hand-drawn jitter at about 8 fps ("boiling lines") |
| **Grass** (key to the look) | **GPU-instanced blades** (InstancedMesh or BatchedMesh) in chunked tiles of 32 m. The vertex shader adds wind from scrolling noise, bending from player and enemy positions (a trail texture), and burn state from a fire texture. LOD: 3D blades near the camera, card clumps in the middle, and a **painted texture** in the far distance. Target: 200k–600k visible blades on High |
| **Ink-line clouds** | Spline curves drawn as **screen-aligned thick lines** (Line2 / meshline). They drift slowly and are never filled, as in the reference |
| **Red sun** | A flat unlit disk with an ink-bleed edge shader. Always faces the camera |
| **Paper grain** | A full-screen overlay of a tiled paper texture plus fibre noise, multiplied in, with a strength that depends on the ink |
| **Speed lines** | Full-screen radial lines (procedural, in polar coordinates) whose intensity is driven by speed (crow boost, sprint, cars) |
| **Ink transition** | A world-space distance from the origin, modulated by noise. Each pixel picks the old or new palette, with a brush-edge band in between |
| **Ink-star hit burst** | A spiky star mesh scaled up quickly, followed by a dissolve. Billboarded, unlit black. Paired with hit-stop |
| **Confetti cubes / bubbles** | GPU particles (instanced) with simple physics, coloured from the active palette |
| **Ink shards** (crow transform) | Pre-fractured flat shards that burst out and fade (41 s) |
| **Cloth / cape** | A Verlet cloth grid (about 12×16) on the GPU or CPU, with collision against capsules on the body. It falls back to spring bones on Low |
| **Shadows** | One cascaded directional shadow, softened and then **posterised** to flat ink shadows. Contact shadows for characters |
| **Far landmarks** | Impostors (octahedral billboards) for ruins and castles more than 500 m away |
| **Fog** | Height plus distance fog that **fades geometry toward paper colour** rather than grey. This creates the reference's "unfinished sketch" horizon |

### 18.4 Renderer strategy
- **Primary:** Three.js **WebGPURenderer**, with all materials written in **TSL**, so the same shader graph compiles to WGSL (WebGPU) and GLSL (WebGL2 fallback).
- **Fallback:** WebGL2 automatically, for browsers without WebGPU.
- **As built today:** WebGL2 (`WebGLRenderer`, hand-written GLSL for the ink pass, sky, grass, snow and foliage) is the default. **Settings → Graphics → Renderer → WebGPU (experimental)**, or `?renderer=webgpu` in the URL, switches to `WebGPURenderer`. That mode keeps the toon materials and shadows (converted to node materials) and runs the ink pass rewritten in TSL: ink lines, saturation, haze, grain, vignette, ink-wave ring, damage and flash. The sky dome, ink clouds and ridges, the wrapping grass field (wind, parting around the archer, the grass mask that keeps roads bare), foliage wind sway and snow caps on world props all have TSL versions too, so the WebGPU picture now matches WebGL2 closely; the grass reads its ground height and mask from a map baked on each zone load (the analytic terrain only exists in GLSL). Only the drifting petals, the screen-space weather streaks, hatching and the colour-blind filter are still WebGL2-only. If WebGPU cannot start, the game uses WebGL2. `?renderer=webgpu-gl` runs the same node path on WebGPURenderer's WebGL2 backend (used by `npm run test:browser`).
- **Steam build:** a bundled Chromium (Electron) with WebGPU enabled, so the renderer is consistent on Windows, macOS and Linux (Steam Deck).

---

## 19. Animation System

### 19.1 Sources
- **Motion capture** (an affordable suit or a mocap studio day) for locomotion, archery and melee.
- **Hand-keyed** animation for stylised anime poses, the crow and ogre attacks.
- **Library packs** (licensed) for filler animations, all retargeted to the VRM humanoid rig.

### 19.2 Animation graph (human)
```mermaid
stateDiagram-v2
  [*] --> Grounded
  state Grounded {
    Idle --> Locomotion
    Locomotion --> Idle
    Locomotion --> Sprint
    Sprint --> Slide
    Locomotion --> Crouch
  }
  Grounded --> Airborne: jump / fall
  Airborne --> Grounded: land
  Airborne --> Glide: hold jump
  Glide --> Crow: Q
  Grounded --> Crow: Q
  Crow --> Grounded: land / Q
  Grounded --> Mantle: ledge
  Grounded --> Dodge: dodge
  Grounded --> Vehicle: mount
  Vehicle --> Grounded: exit
  Grounded --> Downed: HP 0 (co-op)
```
- **Upper-body layer** (masked, additive): bow states (idle → nock → draw → hold → release → recover), which run **on top of any locomotion**, so the player can shoot while running, sliding or gliding.
- **Aim offsets:** a 2D blend space (yaw ±90°, pitch ±75°) for the bow arm and spine.
- **Locomotion blend space:** 8-direction strafe while aiming, forward-only with turn-in-place while exploring.
- **Inverse kinematics:**
  - **Foot IK** on slopes and rocks (two-bone IK plus pelvis offset).
  - **Hand IK** for the string hand on the bowstring and the vehicle steering wheel.
  - **Look-at IK** so the head tracks the aim point and points of interest.
- **Procedural extras:** lean into turns, breathing, landing compression, cape lifting with speed.
- **Animation LOD:** distant characters update at a lower rate and skip IK.

### 19.3 Networking animation
Only **state plus parameters** (speed, direction, aim yaw and pitch, draw %, ink, flags) are sent. Every client runs the same animation graph locally. Animations are never streamed.

---

## 20. Physics

- **Engine:** **Rapier 3D** (WebAssembly), deterministic enough for prediction and fast in the browser. The same build runs on the server.
- **Uses:**
  - Kinematic **character controller** for the hero (capsule)
  - Arrows: **swept raycasts** per tick (not rigid bodies), which suits fast projectiles and avoids tunnelling
  - Ragdolls for ogres on death (from the reference), with active ragdoll blending for hit reactions on brutes
  - Raycast **vehicle controller** (phase 2)
  - Debris, loot cubes and ink shards: simple rigid bodies or GPU-only particles (cosmetic)
- **Collision layers:** world, player, enemy, projectile, vehicle, trigger, crow and cosmetic, with a matrix that controls what hits what.
- **Arrows stick** into surfaces (a decal or child mesh) and stay for 20 s. In PvP, arrows stuck in players are visible until respawn (a readability cue).

---

## 21. Audio Design

- **Music:** an adaptive score. Use **traditional Sri Lankan percussion** (Geta Bera, Thammattama, Yak Bera) and flute, blended with modern orchestral and lo-fi textures. Each ink has a **musical layer**: Bone (flute and strings), Crimson (war drums), Azure (airy pads and choir), Dream (music box and sitar-like plucks). Layers crossfade with the ink transition.
- **Combat intensity** stems are driven by the Director's stress value.
- **SFX highlights:** a deep layered bow-string thrum, an arrow whoosh with Doppler, a meaty "ink splat" on hit, the comic boing of a confetti burst, crow wing flaps, wind through grass that varies with grass density around the listener.
- **Spatial audio:** Web Audio API with HRTF panning for nearby sounds, distance attenuation and occlusion (low-pass behind terrain).
- **Voice:** hero barks (perfect shot, low health, ink swap), Yaksha growls and chants, and a narrator for the lore pages.
- **Mix:** dialogue ducks music. Hit confirmation sounds get priority. Separate volume sliders exist for every bus.

---

## 22. Progression, Economy & Monetisation

### 22.1 Progression
- **Player Level** (1–60): unlocks Sigil points, bow parts and modes.
- **Sigil Tree:** 4 branches, one per ink, plus a Crow/Traversal branch. Builds can be **respecced for free**, so players can experiment.
- **Mastery tracks** per ink and per weapon part (cosmetic rewards).
- **Codex completion:** bestiary, landmark sketches and lore pages.

### 22.2 Economy
- **Ink Shards** (earned in play): crafting bow parts and dyes.
- **Scribe Seals** (premium, optional): cosmetics only.
- **No pay-to-win.** All gameplay-affecting items are earned. Loot boxes are not sold; the store sells direct purchases only.

### 22.3 Business model (recommended)
| Option | Recommendation |
|---|---|
| **Premium on Steam** (US$19.99–24.99) | ✅ **Primary.** Full campaign, all modes, all gameplay content |
| **Free web demo** (Bone Meadows plus Banner Siege) | ✅ Funnel to Steam wishlists. The demo is playable instantly in the browser |
| **Cosmetic DLC packs** (outfit sets, bow skins, crow skins) | ✅ After launch |
| **Free seasonal updates** (new zones, modes, events) | ✅ Keeps the community engaged |
| Free-to-play with a battle pass | ⚠️ Consider only if multiplayer numbers justify it after 1.0 |

---

## 23. Technology Stack

| Layer | Choice | Purpose |
|---|---|---|
| Language | **TypeScript** (strict) | One language for client, server and tools |
| Rendering | **Three.js** (latest stable, `WebGPURenderer` + **TSL**, WebGL2 fallback) | Core 3D engine |
| Build | **Vite** | Fast dev server, code splitting, asset hashing |
| Architecture | **ECS** (e.g. *bitECS* or *Miniplex*) | Thousands of entities (grass chunks, arrows, particles, AI) with data-oriented performance. The simulation is shared by client and server |
| Physics | **Rapier 3D** (`@dimforge/rapier3d-compat`, WASM) | Character controller, ragdolls, vehicles |
| Spatial queries | **three-mesh-bvh** | Fast raycasts against complex static meshes (arrows, camera collision) |
| Characters | **@pixiv/three-vrm** | VRM avatars, spring bones, expressions, humanoid retargeting |
| Animation | Three.js `AnimationMixer` plus a custom layered graph | Blend trees, layers, IK |
| Post-processing | Three.js node-based post-processing (TSL) / *pmndrs postprocessing* on WebGL | Outlines, LUT, grain, speed lines |
| Pathfinding | **Recast/Detour** (e.g. *recast-navigation-js*) | Navmesh baking and crowd agents |
| Audio | **Web Audio API** (with *Howler.js* for simple cases) | Spatial audio and an adaptive music engine |
| UI | **SolidJS** or **React** + CSS (HTML overlay) | Menus, HUD, accessible UI |
| State / data | JSON/YAML data tables (validated with **Zod** schemas) | Designer-editable balance values, behaviour trees, rules |
| Networking (client) | **WebTransport** + **WebRTC** (e.g. *geckos.io*) + WebSocket fallback | Real-time gameplay |
| Game server | **Node.js / Bun** with the shared ECS simulation; *Colyseus* for rooms and lobbies (optional) | Authoritative simulation |
| Backend services | REST/GraphQL API, **PostgreSQL** (profiles, inventory), **Redis** (sessions, matchmaking queue) | Accounts and persistence |
| Fleet hosting | Agones/Kubernetes, Edgegap, Hathora or similar | Server orchestration by region |
| Desktop wrapper | **Electron** (bundled Chromium for consistent WebGPU) | Steam build |
| Steam integration | **steamworks.js** (Steamworks SDK bindings for Electron/Node) | Achievements, Cloud, friends, invites, overlay, Steam Input |
| Testing | **Vitest** (unit), **Playwright** (end-to-end and visual), headless bot clients (network load) | Quality |
| CI/CD | GitHub Actions → web deploy (CDN) + Steam build upload (SteamPipe via `steamcmd`) | Automated releases |
| Analytics | Self-hosted event pipeline (e.g. PostHog) plus crash reporting (e.g. Sentry) | Telemetry and stability |
| Editor tools | In-browser **level editor** (the game itself in editor mode) + **Blender** add-on for export rules | Content creation |

**Why a custom engine layer on Three.js (not a full engine):** Three.js gives complete rendering control, which this unusual ink style requires, and runs natively in the web. Everything above rendering (ECS, physics, networking, animation graph) is assembled from proven libraries with clear boundaries, so each part can be replaced.

---

## 24. Project Structure (Repository Layout)

A **monorepo** (pnpm workspaces), shown as a folder plan only:

```
helarrow/
├── README.md                 ← this document
├── docs/                     ← split-out GDD chapters, art bible, ADRs (decision records)
│   ├── art-bible/
│   ├── design/
│   ├── tech/
│   └── adr/
├── apps/
│   ├── client-web/           ← browser game (Vite app)
│   ├── client-steam/         ← Electron wrapper + Steamworks bridge
│   ├── server-game/          ← authoritative game server
│   ├── server-api/           ← accounts, lobbies, matchmaking, store
│   └── editor/               ← in-browser level / behaviour-tree / rules editor
├── packages/
│   ├── engine-core/          ← ECS, time step, scheduler, events
│   ├── engine-render/        ← Three.js renderer, TSL materials, post-FX, ink palettes
│   ├── engine-physics/       ← Rapier wrappers, character + vehicle controllers
│   ├── engine-anim/          ← animation graph, IK, VRM helpers
│   ├── engine-audio/         ← spatial audio, adaptive music
│   ├── engine-net/           ← transport, snapshots, prediction, interpolation
│   ├── game-sim/             ← gameplay systems shared by client and server
│   ├── game-data/            ← schemas + data tables (weapons, enemies, inks, rules)
│   ├── game-ui/              ← HUD and menus
│   └── tools/                ← asset validators, bakers (navmesh, grass, impostors)
├── assets-src/               ← source art (Blender, textures, audio sessions) – Git LFS
├── assets/                   ← exported runtime assets (glTF/KTX2/Opus) – generated
├── tests/                    ← e2e, visual regression, bot load tests
└── .github/workflows/        ← CI: lint, test, build web, build Steam depots
```

**Golden rule:** `game-sim` must never import rendering or browser APIs. It must run headless on the server, in tests and in bots.

---

## 25. Asset Pipeline

| Asset | Authoring | Runtime format | Notes |
|---|---|---|---|
| Characters | Blender (VRM add-on) / VRoid Studio for base → custom sculpt | **VRM 1.0 / glTF 2.0** | 15–30k triangles for the hero, 8–15k for enemies |
| Environment | Blender, modular kits | glTF + **Meshopt** or **Draco** compression | Merged per chunk, LOD0–LOD3, impostors |
| Textures | Substance / Krita (hand-painted, mostly flat) | **KTX2 (Basis Universal)** | Small palettes compress very well, with tiny downloads |
| Animations | Mocap + Blender cleanup | glTF animation clips | Retargeted to the VRM humanoid rig. Compressed keyframes |
| Grass / scatter | Density maps painted in the editor | Baked instance buffers per chunk | Streamed with the terrain |
| Audio | DAW sessions | **Opus/WebM** (music streamed), OGG fallback | Adaptive stems |
| UI | Figma | SVG + WOFF2 fonts | Brush font licensed for games |
| Data | YAML in the repository | JSON (validated) | Hot-reload in dev |

**Pipeline automation:** every commit to `assets-src` runs validators (triangle budgets, naming, bone names, texture sizes), converts the files and publishes **content-hashed** bundles to the CDN. The web client streams what it needs. The Steam build packs everything locally.

**Download budget (web):** the first playable load is **≤ 25 MB** (menu plus Bone Meadows starter chunk). The rest streams while playing.

---

## 26. Performance Budgets & Scalability

### 26.1 Targets
| Platform | Resolution | FPS target | Preset |
|---|---|---|---|
| High-end PC (RTX 3070 class) | 1440p | 120+ | Ultra |
| Mid PC (GTX 1660 / RX 6600) | 1080p | 60 | High |
| Integrated GPU laptop (Iris Xe / Radeon 680M) | 900p (dynamic) | 45–60 | Low/Medium |
| **Steam Deck** | 800p | 40–60 (Deck Verified goal) | Deck preset |
| Mobile browser (stretch) | Dynamic | 30 | Potato |

### 26.2 Frame budget (16.6 ms at 60 fps, mid PC)
| System | Budget |
|---|---|
| Gameplay sim (ECS, AI, physics) | 3.0 ms (CPU) |
| Animation and IK | 1.5 ms |
| Render submission (CPU) | 2.5 ms |
| GPU: scene + grass | 7.0 ms |
| GPU: post (edges, palette, grain) | 2.5 ms |
| Network, audio, UI | 1.0 ms |
| Headroom | ~1 ms |

### 26.3 Techniques
- **Instancing and batching** everywhere (grass, rocks, ruins, particles). Target under 600 draw calls.
- **Chunk streaming** with frustum and occlusion culling (hierarchical depth or landmark occluders).
- **Dynamic resolution scaling** that holds the FPS target (60, or the frame-rate cap: 40 on the Deck).
- **As built (G24):** distance culling of small props and of whole carts, animals and vehicles on a render layer (so `visible` stays the game's); character LOD (no shadows past `rigShadow`, no small details past `rigDetail`, townsfolk not drawn or posed past `rigCull`); cloth LOD for capes and banners; bones-only matrix refreshes during IK; one draw per sky cloud. A busy city on Low went from ~2,400 to ~1,160 draw calls, and the CPU update from ~18 ms to ~8 ms.
- **Web Workers:** physics and AI pathfinding on a worker, and asset decoding (KTX2 and Meshopt transcoders) on workers.
- **Object pools** for arrows, particles and audio voices, so no garbage-collection spikes occur during combat.
- **Shader warm-up** during loading, so the first ink transition does not stutter. As built (G25): `renderer.compileAsync` behind the boot and loading screens (parallel where `KHR_parallel_shader_compile` exists), and no `checkShaderErrors` in production.
- **Memory caps:** 1.5 GB GPU on High and 700 MB on Deck/Low.

---

## 27. Save System, Accounts & Cloud

- **Account options:** play as a guest on the web (local save, which can be upgraded later), a HELARROW account (email/OAuth), or **Steam login** (automatic on Steam). Steam and web accounts can be linked for cross-progression.
- **What is stored server-side:** progression, cosmetics, inventory and settings sync. The server is authoritative for anything tradeable or premium.
- **Local saves:** IndexedDB on the web. On Steam, files use **Steam Cloud** (Auto-Cloud) for offline single-player.
- **Versioned save schema** with migrations, so old saves always upgrade cleanly.

---

## 28. Accessibility

- Full remapping, hold/toggle for every action, one-handed preset.
- **Colour-blind modes:** the four inks also differ by **pattern and icon** (dots, stripes, waves, stars), not only by colour. Team colours red and blue can be replaced (for example orange and teal).
- **High-contrast outlines** mode (thicker lines and enemy silhouettes always visible).
- Aim assist and auto-draw options in PvE, adjustable game speed in single-player (70–100%).
- Subtitles with speaker names, size and background options. Visual cues for important sounds (directional sound indicators).
- Toggles for camera shake, speed lines, head bob, flashes and paper grain (motion sensitivity).
- Screen-reader-friendly menus, and a UI scale from 75% to 200%.
- Text-to-speech and speech-to-text for multiplayer chat.

---

## 29. QA, Testing & Telemetry

| Layer | What | How |
|---|---|---|
| Unit | Damage math, ballistics, ink rules, schema validation | Automated on every commit |
| Simulation | Deterministic replays of recorded inputs; the result must match | Catches netcode desyncs |
| Visual regression | Fixed camera shots per ink and zone, compared against baselines | Headless browser screenshots in CI |
| Performance | Automated fly-through benchmarks per preset; fails if a budget is exceeded | Nightly on reference hardware |
| Network | Bot clients (headless) joining servers with simulated latency and packet loss | 100–1000 bots per load test |
| Playtests | Weekly internal, monthly external (Discord), with recorded sessions and surveys | Questions on feel, clarity and fun |
| Compatibility | Chrome, Edge, Firefox, Safari (WebGPU and WebGL2 paths), Windows, macOS, Linux, Steam Deck | Device lab plus cloud browsers |
| Certification-style | Steam Deck Verified checklist, controller-only flows, text legibility at 800p | Before launch |

**Telemetry events (privacy-respecting, opt-out):** session start and end, FPS percentiles, load times, deaths (position and cause), ink usage, weapon pick rates, mode popularity, match quality (ping and quits), crash reports. These feed balance and performance dashboards.

---

## 30. Production Roadmap & Milestones

Timeline estimates assume the core team in section 31. These estimates are realistic for an indie team aiming at AAA-quality *feel and style* rather than AAA *content volume*.

| Phase | Duration | Milestone | Exit criteria |
|---|---|---|---|
| **M0 — Pre-production** | 6–8 weeks | GDD (this doc), art bible, tech spikes | Ink shader prototype matches the reference look; Rapier character controller and WebGPU/WebGL2 pipeline are proven; the name is legally cleared |
| **M1 — "Fun Prototype"** | 8 weeks | Greybox meadow, hero with third-person camera, bow draw/release, 1 enemy type, hit feedback | **10-minute playtest is fun with grey boxes.** Archery feel is approved |
| **M2 — Vertical Slice** | 12 weeks | Bone Meadows final-quality chunk, all 4 inks, crow form, 4 enemy types, 1 Banner Site, first-person mode, HUD as specified, 2-player co-op online | Looks and plays like the final game for 20 minutes. **Trailer capture + Steam page goes live (wishlists start)** |
| **M3 — Multiplayer Alpha** | 12 weeks | 4-player co-op, Banner War 8v8, matchmaking, accounts, character creator v1, Bow Forge v1 | Closed alpha with 200+ testers; netcode is stable at 150 ms |
| **M4 — Content Beta** | 16 weeks | Zones 1–4, 3 bosses, all modes except vehicles, progression, store, Steam integration (achievements, cloud, invites), accessibility pass | **Steam Next Fest demo** (web demo too); retention metrics hit their targets |
| **M5 — Vehicles & Polish** | 10 weeks | **Car controller (Ink Runner) + Ink Rally mode**, zone 5, final bosses, localisation (EN, SI, TA, JA, ES, PT-BR, FR, DE, ZH-CN, KO), Deck Verified | Content complete, with no blocker bugs |
| **M6 — Launch** | 6 weeks | Gold master, marketing beats, launch day ops | **1.0 release on Steam + free web demo** |
| **Live ops** | Ongoing | Seasons every 3 months: new zone or mode, cosmetics, Creator Mode + Workshop, more vehicles | Community-driven roadmap |

**About 18–20 months to 1.0.** An **Early Access** launch after M4 (about 12 months) is a valid alternative that lowers risk and funds development.

### 30.1 Prototype priority order (what to build first)
1. Ink rendering look (outlines + toon + paper) on a simple scene → **confirm the visual identity is achievable**
2. Character controller + third-person camera
3. Bow draw/release + projectile + hit feedback → **the archery feel**
4. Grass system with wind and occlusion fade
5. One ogre with a behaviour tree + ragdoll
6. Ink swap system (palette transition)
7. Crow form
8. Networking (2 players) → then scale
9. First-person mode
10. Everything else

---

## 31. Team & Roles

**Core team (about 10–14 people for the plan above; a smaller team means a longer timeline):**

| Role | Count | Key responsibilities |
|---|---|---|
| Creative Director / Game Director | 1 | Vision, pillars, final decisions on feel |
| Producer | 1 | Schedule, scope, milestones, Steam relations |
| Lead Engineer (engine/rendering) | 1 | Three.js pipeline, TSL shaders, performance |
| Gameplay Engineers | 2 | Character, combat, crow, vehicles, AI |
| Network Engineer | 1 | Netcode, servers, matchmaking, anti-cheat |
| Tools / Backend Engineer | 1 | Editor, asset pipeline, accounts, CI/CD |
| Technical Artist | 1 | Shaders, VFX, grass, ink transitions, asset budgets |
| Character Artist | 1 | Hero, outfits, Yakshas (VRM rigs) |
| Environment Artist | 1–2 | Modular ruins, landmarks, scatter |
| Animator | 1 | Mocap cleanup, keyframe, animation graph |
| Game / Level Designer | 1–2 | Encounters, zones, balance, modes |
| UI/UX Designer | 1 (part-time) | HUD, menus, accessibility |
| Audio Designer / Composer | 1 (contract) | Music, SFX, mix |
| QA | 1 + community | Test plans, regression, compatibility |
| Community / Marketing | 1 (from M2) | Discord, socials, Steam page, influencers |

**Solo or duo developers:** keep everything in this document, but **cut the scope**. Ship a single zone, co-op only (no PvP), no vehicles, Steam Early Access, and grow from there.

---

## 32. Publishing on Steam — Complete Checklist

### 32.1 Business setup
- [ ] Create a **Steamworks partner account**, complete the identity and banking/tax interview, and pay the **Steam Direct fee** (US$100 per app, recoupable after US$1,000 in revenue).
- [ ] Reserve the **App ID** for *HELARROW*, plus a separate App ID for the **Demo** and for the **Playtest** (Steam Playtest feature).
- [x] Developer and Publisher: **HelaO2** (the studio card, credits and installer already say so).

### 32.2 Store page ("Coming Soon" as early as M2)
- [ ] **Capsule art** (Steam's current required sizes — confirm them in the Steamworks docs before production):
  - Header capsule **920×430**
  - Small capsule **462×174**
  - Main capsule **1232×706**
  - Vertical capsule **748×896**
  - Page background **1438×810** (optional)
  - **Library assets:** capsule **600×900**, hero **3840×1240**, logo (transparent PNG, up to 1280×720), header **920×430**
  - All of these are rendered from the game as finished key art by `scripts/steam-assets.mjs` (G30) and kept in `desktop/steam/store/`
  - Community icon **184×184**, client icon (ICO/PNG)
- [ ] **Screenshots:** at least 5 at **1920×1080**, each showing a different ink or mode. Never use UI mock-ups.
- [x] **Trailer:** 60–90 s. The first 5 seconds must show the ink look and an arrow hit. End on the logo and "Wishlist now". Done: `desktop/steam/trailer/helarrow-trailer-1080p.mp4` (60.5 s).
- [ ] **Short description** (about 300 characters), a long description with GIFs, the feature list and system requirements.
- [ ] **Tags:** Action, Archery, Co-op, Online Co-Op, PvP, Stylized, Hand-drawn, Open World, Third Person, First Person, Fantasy, Anime, Multiplayer, Shooter, Atmospheric.
- [ ] **Content survey** and the **IARC age rating** questionnaire.
- [ ] **Languages** and which have full audio versus subtitles.

### 32.3 Technical integration
- [ ] Electron build signed (Windows code signing, macOS notarisation) and Linux build tested on **Steam Deck**.
- [ ] **steamworks.js** integration: initialise with the App ID, the **Steam Overlay** (requires the right Chromium flags in Electron), **achievements** (define 40–60 in the Steamworks admin), **stats**, **leaderboards** (Banner Siege, Crow Race), **Rich Presence** ("Defending a banner in Crimson Steppe"), **friends, invites and join-game**.
- [ ] **Steam Cloud** (Auto-Cloud paths for local saves).
- [ ] **Steam Input** API or a controller configuration template, plus Steam Deck glyphs.
- [x] **SteamPipe** depots per OS, with the **build upload automated in CI** through `steamcmd` (`.github/workflows/steam.yml`, `scripts/steampipe.mjs`, docs/STEAM-PUBLISHING.md); builds go live on `beta`, `default` is set by hand.
- [ ] **DRM:** none. Online modes are protected by the server-side Steam ownership check (auth session ticket) at login.
- [ ] **Workshop** (post-launch, Creator Mode maps and outfits).

### 32.4 Launch plan
- [ ] Coming Soon page live **at least 6–12 months before launch**, with a wishlist goal of **30k–50k+** for a healthy launch.
- [ ] **Steam Next Fest** with the demo (one appearance per game, so make it count).
- [ ] **Playtest** waves through Steam Playtest (sign-up button on the store page).
- [ ] Press kit page, key giveaway to creators (Keymailer, Lurkit or direct).
- [ ] Launch **discount** (10–15%) and a plan for seasonal sales.
- [ ] **Deck Verified** review submission.
- [ ] Day-one patch pipeline and support channels (Discord, Steam forums, an email address).

### 32.5 Web release alongside Steam
- [ ] Web demo on your own domain (CDN) plus portals (itch.io, CrazyGames, Poki-style) to drive wishlists. Every web build includes a **"Wishlist on Steam"** button.
- [ ] Shared accounts allow web demo progress to carry over to the Steam version.

---

## 33. Marketing & Community

- **Hook for content creators:** striking ink visuals plus sharp hit feedback (black ink stars, confetti) plus crow flights. Every 5–15 s of gameplay should be clip-worthy.
- **Short-form video plan:** "watch the world change colour" transitions, trick shots, crow speed-line dives, ogre ragdolls.
- **Devlog cadence:** a weekly GIF on X/Bluesky/Reddit (r/IndieDev, r/threejs, r/gamedev) and a monthly YouTube devlog explaining the Three.js techniques. The Three.js community spreads browser games that push the tech.
- **Discord:** playtest sign-ups, fan art (the ink style is easy for fans to draw), bug reports, and a weekly "Trick Shot Tuesday".
- **Cultural angle:** Sri Lankan folklore inspiration gives the game press interest and a home audience. Partner with Sri Lankan artists and musicians.
- **Events:** Steam Next Fest, regional festivals (e.g. Sri Lanka / South Asia game showcases), Gamescom Indie Arena Booth, IGF submissions.

---

## 34. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Browser performance with dense grass + outlines | High | High | Grass LOD, painted far field, dynamic resolution, a Deck preset; test integrated GPUs from M1 |
| WebGPU support gaps (Safari, Linux) | Medium | Medium | TSL materials compile to both back ends; the WebGL2 fallback is tested in CI; the Steam build bundles Chromium |
| Netcode complexity (arrows + lag compensation) | High | High | Prototype 2-player netcode in M2, not later; keep the shared ECS simulation deterministic-friendly; bot load tests |
| Scope creep ("AAA") | Very high | Very high | Pillars decide what is in or out. Vehicles are deliberately phase 2. Early Access fallback. Cut zones before cutting polish |
| Style looks "unfinished" rather than "artistic" | Medium | High | An art bible with do/don't examples; a technical artist from day one; weekly look reviews against the reference frames |
| Too close to the reference game | Medium | High | Original characters, lore (Yakshas, Hela), names and assets. The patterns are reused; the assets never are. Legal review before announcement |
| Server costs for multiplayer | Medium | Medium | Listen-server for private co-op, regional autoscaling, a 20 Hz tick for PvE |
| Cheating in PvP | Medium | Medium | Server authority, statistical detection, replay review, report pipeline |
| Low wishlists | Medium | High | Steam page live at M2, web demo funnel, consistent devlogs, Next Fest timing |
| Cultural misrepresentation | Low | High | Cultural consultant, Sri Lankan collaborators, respectful design reviews |

---

## 35. Legal, Licensing & Originality

- **Originality:** the reference video is used **only for analysis** of patterns: camera, palette swaps, HUD layout and pacing. Never trace or extract any character model, texture, UI art, font, music or name from it. All HELARROW characters, Yakshas, landmarks and UI are original.
- **Third-party licences:** keep a `THIRD_PARTY_LICENSES` register. Three.js and Rapier are permissive, but verify every dependency. **VRM models** carry their own usage licence field; only use avatars whose licence allows commercial and online use. Animation packs, fonts and sound libraries must be licensed for **commercial games**.
- **User content:** a Terms of Service and a content policy for imported VRMs, Workshop items and chat. Use DMCA/notice-and-takedown workflows.
- **Privacy:** a GDPR/CCPA-compliant privacy policy, consent for telemetry, account deletion and data export, and age gating for chat (COPPA considerations if under-13 players are possible).
- **Trademark:** file "HELARROW" in your main markets (class 9: software; class 41: entertainment services) before the public announcement.
- **Real-world landmarks:** the game uses stylised, low-poly interpretations of real places built entirely in code. No photos, scans or third-party models are used. Ancient monuments (Sigiriya, the Colosseum, the Taj Mahal, Petra, Machu Picchu, Chichen Itza, the Great Wall) are generally safe to depict. Before commercial release, review two cases. (1) **Christ the Redeemer:** the Archdiocese of Rio de Janeiro licenses the statue's image for commercial use. The game shows an unnamed "open-armed statue on a peak"; keep it generic or get a licence. (2) **The Lotus Tower (Colombo, 2019)** and other modern buildings may carry architectural copyright depending on the country's freedom-of-panorama rules. Get legal sign-off or replace them with a fictional tower. Do not use UNESCO or site-authority logos or names in marketing in a way that suggests endorsement. The eastern zones follow the same rule: Himeji, Kinkaku-ji, Fushimi Inari, Tōdai-ji, Gyeongbokgung, Bulguksa, Hwaseong and Cheomseongdae are historic sites drawn as stylised, renamed interpretations (White Heron Castle, the Golden Pavilion, the Mountain of a Thousand Torii, the Great Buddha Hall, Gyeongbok Palace, the Temple of the Buddha Land, the Fortress of Hwaseong, the Star-Gazing Tower). Shrines, temples and the seated Buddha are shown respectfully as places of worship, and no enemy spawns inside them.
- **Store compliance:** follow the Steam content rules and refund policy. Disclose any **AI-generated content** in the Steamworks content survey, as Steam requires.

---

## 36. Glossary

| Term | Meaning |
|---|---|
| **Ink** | One of four world-palette and arrow-type states (Bone, Crimson, Azure, Dream) |
| **Banner Site** | A capture or defend objective, marked by the blue or red flags from the reference |
| **Yaksha / Ogre** | The main enemy faction |
| **Sigil-Archer** | The player's class and lore identity |
| **Crow Form** | The flight transformation |
| **Director** | The AI system that controls pacing and spawns |
| **TSL** | Three Shading Language: Three.js's node-based shader system that compiles to WebGPU and WebGL |
| **VRM** | An open humanoid avatar format built on glTF |
| **ECS** | Entity-Component-System, a data-oriented game architecture |
| **Hit-stop** | A brief freeze-frame on impact that makes hits feel heavier |
| **Interest management** | Sending each client only the entities relevant to it |
| **Lag compensation** | The server rewinds time to judge hits from the shooter's point of view |
| **Impostor** | A billboard that stands in for a distant 3D object |

---

## 37. Definition of Done (per feature)

A feature is **done** only when all of these are true:
1. ✅ It matches this GDD (or the GDD has been updated through a decision record).
2. ✅ It works in **both third- and first-person** (where relevant).
3. ✅ It works in **multiplayer** (predicted, synced, server-validated) or is explicitly marked single-player-only.
4. ✅ It is **customisable** where the GDD says so (rebindable, toggleable, tunable via data tables).
5. ✅ It works with **keyboard and mouse, gamepad and Steam Deck**.
6. ✅ It respects the **ink art rules** (outlines, palette, shape-based VFX).
7. ✅ It meets **performance budgets** on the mid-PC and Deck presets.
8. ✅ It is **accessible** (colour-independent cues, subtitles, motion toggles).
9. ✅ It has **automated tests** (unit or simulation) plus a manual test case.
10. ✅ It has **telemetry events** where balancing needs them.
11. ✅ Its **localisation strings** are externalised.
12. ✅ It has been **playtested** and the feel has been signed off by the Game Director.

---

<div align="center">

### 🏹 HELARROW
*Every arrow redraws the world.*

**Status:** Pre-production · **Document version:** 1.0 · **Last updated:** 2026-10-14

</div>
