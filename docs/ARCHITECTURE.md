# HELARROW — Code Architecture

This document maps the design in the [README](../README.md) onto the code. It is the entry point for engineers joining the project.

## Principles

1. **Zero-download content.** Every character, landmark, vehicle, VFX, texture and sound is generated in code (procedural meshes, canvas textures, Web Audio synthesis). The game loads ~250 KB gzipped plus fonts, with no asset files.
2. **One palette drives everything.** `Palette` owns the live colours of the world. Materials and shaders *bind* to it once, so the ink swap (README §8) is a single lerp.
3. **Shared, render-free rules.** `shared/` (terrain, inks, rules, protocol) has no Three.js or DOM dependency and is used by the client, the server and the tests.
4. **Systems talk through `GameContext`.** Gameplay systems never import `Game`. They receive a narrow context (`damagePlayer`, `damageEnemy`, `send`, `targets` …). That interface is where multiplayer reroutes calls over the network.
5. **Authority is a flag, not a fork.** The same code runs on the host and on clients; `ctx.isAuthority` decides whether a system simulates or mirrors.

## Directory map

```
shared/                 Pure data + logic, shared by client, server and tests
  terrain.ts            Per-zone analytic height field (CPU) + identical GLSL port, roads
  zones.ts              Zone table: spawn, banner sites, boss, vehicles, palette tint
  inks.ts               The Four Inks: arrow stats + world palettes + night tint
  rules.ts              Tuning: damage, ballistics solve, enemy table, wave plans
  heroes.ts             Ten playable heroes: default looks, bios, stat perks (incl. stealth)
  items.ts              Bows, quivers, charms, consumables, rarity, loot rolls
  abilities.ts          Powers (cooldown, ink cost) + ultimate, default loadout
  missions.ts           Per-zone mission givers and missions (hunt/relics/race/delivery)
  savesync.ts           Steam Cloud sync decisions (G29): local/cloud/same/conflict from the last agreed stamp
  onboarding.ts         The first hour (G28): which story chapter opens events, patrols, hunting, taming and disasters; field-guide cards
  balance.ts            Repeat rules (G26): repeatPay() decays with clears per day (RepeatLog); arena kills at REPEAT.arenaKill
  voicescript.ts        Voice acting (G27): voiceId(speaker, text), voiceScript() (intro, cutscenes, missions, recaps, duels, barks), manifests, coverage
  casting.ts            Neural voice casting (V1): castFor(speaker) → Kokoro voice/blend, speed, pitch; the narrator
  squad.ts              Squad tactics (D1): family doctrines, flank slots, leading aim, retreat, cover
  setpiece.ts           Warden set pieces (D2): weak points per phase, arena turns, the finishing blow
  trickshots.ts         Trick shots (D3): ricochet, pin, split, long/wind shots, skewer, Focus, tiers
  consequences.ts       What choices do to the world (D4): city fortunes, the lost, Red Quill patrols, survivors
  endings.ts            Five endings and afterwords (D4), as a Scribe-narrated cutscene
  tales.ts              Hand-written tales in the secret cities (D5): cast, steps, twists, choices
  soundscape.ts         Soundscape rules (A1): each land's ambience, ground surfaces, footstep recipes, ambience mix, muffle
  narration.ts          The title intro's narration lines and the tagline (V1)
  crashdash.ts          Crash dashboard (Q1): CrashBook aggregate (builds, GPUs, days, signatures), crash-free rate, renderDashboard HTML, QA reports
  liveEvents.ts         Live events (L1): twelve real-calendar festivals (lunar dates from the moon), challenges, community goals, rewards
  remix.ts              New Game+ remix (L2): seeded spawn remix and escorts, phase counts, Ink Unbound, the Scribe's Test modifiers
  castingcall.ts        Casting human voice actors (Phase 9): roles, plain-word direction, the casting call and per-role booklets
  timeline.ts           Steam game recording markers (W6): game moments to timeline events, modes, rate limits
  tradingcards.ts       Steam trading card set (W6): cards (hero key art), backgrounds, emoticons, badges, Steam's sizes
  rignames.ts           Mocap import (Phase 9): joint names of common skeletons (Mixamo, Unreal, Rigify, BVH), manifest checks
  ruleset.ts            Rules (R4): Story / Classic / Immersive: HUD, aim help, damage, regeneration, falls, timers, stealth
  look.ts               The Living World (R1): Ink / Painted / Realistic parameters, the shading ramp levels, each land's ground palette
  regions.ts            Online regions (W4): time zone → region, neighbours, server list parsing, picking the closest server
  photoshare.ts         Weekly featured photos (L3): submission checks, one per player per week, featured list, pruning
  deck.ts               Steam Deck (G24): detection, the Deck profile, frame pacing under a cap, dynamic-resolution thresholds
  fastmath.ts           hypot/hypot3 for per-frame hot paths (V8's Math.hypot is ~15× slower and allocates)
  emotes.ts             Emotes and townsfolk poses (POSE), emote/ping wheel slots, chat sanitiser
  protocol.ts           Wire messages, validators, sanitisers, room meta
  masks.ts              Sanni-mask Yaksha variants and traits
  families.ts           enemy families per zone (eastern lands and, X5, the five newest): names, colours, head style, trait tuning
  factions.ts           human factions (X1): roles, dress per land, sellsword companies, roadside camp spots, network code
  trades.ts             land trades (X7): what each land works at, where, and each job's working pose
  props.ts              props that answer back (X8): kinds and tuning, where each place gets which, loot, land kits, breakables inside rooms, log slopes
  forts.ts              forts and warlords (X4): a warlord per land, fort tuning, garrisons, phases, ids
  command.ts            Leading a siege (X10): the war horn, orders, volleys, battering the gate; the finale's allied host
  raidplan.ts           Co-op fort raids (X10): plans, the vote count, pay multipliers
  stronghold.ts         Your own fort (X10): the keep, works and costs, recruits, raid rules, save parsing
  breeding.ts           Horses and hunting dogs (X10): traits, training, offspring, gear, what traits do, save parsing
  tournament.ts         The tournament circuit (X10): the nine stops and rivals, contest rules and scoring, field siting
  morale.ts             human morale (X3): nerve per faction, breaking into kneeling or flight, questioning, torches
  mounted.ts            mounted combat: which mounts can fight, the saddle strike, momentum and charge bonuses
  companions.ts         companion bond levels, stats, abilities and revive tuning
  rival.ts              the rival archer: ranks, adaptive traits, stats, lines
  sidestories.ts        companion side stories: chapters, goals, bond gates, progress parser
  choices.ts            story choices: the three decisions, their options and lasting effects
  lore.ts               lore pages: 33 notebook pages, their landmarks and fixed spots
  home.ts               the player home: where it stands, its price, the rested bonus, saved state
  economy.ts            living economy: goods kinds, regional demand, daily swing, glut and recovery, prices
  worldevents.ts        dynamic world events: kinds, goals, timers, rewards, timing
  routines.ts           villager routines: the day phase and what villagers do at each hour
  reputation.ts         regional reputation: tiers, gains per deed, price effects
  bossraid.ts           co-op boss raids: party scaling, add waves, rewards, gong spots; the weekly featured raid rotation, affixes and sigils (G18)
  clans.ts              clans: validation, the pure ClanStore (create/join/leave/report/top); the guild hall stash (G19)
  seasonpass.ts         seasonal pass: season/theme from the date, tier rewards, XP per tier
  countryside.ts        Countryside planner (H7): themed features on a jittered grid, clear of everything reserved; emptiness measure
  daily.ts              Daily streak ladder and the seal spot picker (H10)
  levels.ts             Level plan (H8): chapters as numbered levels, checkpoints, par times, stars, milestones (docs/LEVELS.md)
  stuck.ts              Stuck guard (H4): safe-ground trail, fall/wedge watch, spiral search for free ground
  lagguard.ts           Lag guard (H3): the lighter-settings ladder, sustained-lag watch, Fix lag step count
  crashguard.ts         Crash guard decisions (H2): error windows, background systems, last-session marks, Safe Mode
  storeassets.ts        Steam store/library art: sizes, shots, logo placement (F50); key-art hero framing, heroCamera (G30)
  crowd.ts              Background crowd sizes, street-graph walking, stepping aside (G1)
  traffic.ts            Road traffic: counts per zone, road links, keep-left placement, stepping along roads (G3)
  villagelife.ts        Village life: counts per village, shore finding, the children's game of tag (G4)
  spectators.ts         Crowd reactions: ring and arc layouts for onlookers, cheer hop and bow curves (G5)
  festivalcrowd.ts      Festival crowds: sizes, route lining (clear of bends), gathering rings, fireworks timing (G6)
  crowdaudio.ts         Crowd sound: murmur and cheer levels from head counts, spot-sound ranges and timing (G7)
  militia.ts            Militia: volunteers per reputation tier, the ring round the banner, damage (G8)
  regulars.ts           Named regulars: six story templates, names per city style, schedules, chapter gating (G9)
  tracks.ts             Shared routes: hash-driven street-graph and road routes and clock-driven queues, identical for every player (G10)
  demo.ts               The Steam demo: its lands and last chapter (F50)
  contentstrings.ts     Every mission/achievement/codex string the content packs translate (F46)
  sigils.ts             Brush Sigil gesture recogniser
  weather.ts            Weather kinds + deterministic weatherAt(zone, t) schedule (reweighted per season)
  archery.ts            Archery ranges (yabusame, gungdo, Dunu Shilpa): targets, rules, boards, face scoring
  gauntlet.ts           Warden Gauntlet order, health scale, rest, scoring
  tower.ts              Ink Tower: weekly curse order, floors, seeded boons, floor scoring
  mastery.ts            weapon/ink mastery tracks, rank thresholds, bonuses, titles
  scrolls.ts            Challenge scroll levels: waves, rule twist, par times, star rating, milestones
  crafts.ts             Fishing catch tables, dishes and their costs, kiln positions, pottery grading
  hunting.ts            Hunting (G12): quarry, zone grounds, seeded daily trails that walk round obstacles, wind, hearing and scent, spoils
  taming.ts             Taming (G13): wild herds and coats, soothe and ride times, the buck balance step, mount names, stable parsing, tamed vehicle ids that carry owner, kind and coat
  territory.ts          Yaksha territory (G14): territory of a point (nearest camp, city at peace), march windows, which freed camp is attacked, warband size, price multipliers
  villagebuild.ts       Village rebuilding (G15): the four projects, costs and perks, site spots, shortfall, daily use, save parsing
  ascension.ts          Ascension (G16): the ten rules, the combined modifiers for a level, unlocking by Warden, save parsing
  vault.ts              Daily Ink Vaults (G17): today's landmark, curse, waves and relic per land, cursed wave sizes, rewards, the daily save
  trade.ts              Player trading (G19): what can be traded, offer sanitising, and the two-sided lock state machine both peers run
  photocontest.ts       Weekly photo contest (G20): the themes, this week's theme, the picture score (subject, numbers, thirds, size, light), the saved best
  disasters.ts          Natural disasters (G21): which lands suffer which, timings, fire spreading and dousing, the downhill direction, the avalanche front test
  champions.ts          Bounty champions: zone, mask, gift (summoner / regen), lair, reward
  shrines.ts            Puzzle shrines: kind, riddle, melody / inks / braziers, reward, part layout
  festivals.ts          Festival kinds, the season each eastern festival keeps to, failure lines
  seasons.ts            Seasons: wall-clock seasonAt(t), zone climates, snow cover, freezing, seasonal tree colours
  cinema.ts             Cinematics (J1): cast, directions, framings (close, over-the-shoulder, two-shot, wide,
                        low, reveal, orbit, aerial, track) and the camera maths behind them, cuts and cues
                        cutsceneAllowed (J8): the 'Cutscenes' setting — all scenes, story only (chapter
                        scenes and the recap), or off; Game.cineOk also keeps every scene solo (none in co-op)
  scenes.ts             Scene composer (J2): stages a chapter's authored intro/outro — quest-givers act out
                        their lines at their own spot (walk-up two-shot, over-the-shoulder and push-ins on the
                        speaker), villains and companions in their looks, Wardens from below, narration over the
                        hero, act title cards, a triumphant close after a Warden; lines and timings unchanged
                        checkpointScene (J3): a beat for the step just done (talk, arrive, fight, banners, Warden)
                        and an over-the-shoulder reveal of the next objective under its card; stepTarget
                        briefingScene / missionStartScene / missionDoneScene (J4): every mission's briefing (title
                        card, the giver telling the pitch), start (reveal of where it leads) and thanks
                        wardenRevealScene / victoryScene / championScene / championClaimedScene / villainScene
                        (J5): boss entrances with name cards, world time held while a stand-in plays the live
                        boss (CutActor.replaces → Yaksha.hide), and closing beats
                        flyoverScene (J6): the first arrival in each land: an aerial under its name card, three
                        landmarks, down to the hero (Game.maybeFlyover, seen lands in helarrow.flyovers.v1;
                        Story.update waits while any scene plays)
                        recapScene (J7): "Previously…" when a save is continued (Game.maybeRecap): the
                        last two chapters' synopses and the chapter under way, over shots of the hero
  story.ts              Twelve-act, 57-chapter campaign: steps (trials, counts such as 'sunrise' and
                        'wreck', viewpoints, assassinations), cutscenes, progress parser with save migration
  barks.ts              Spoken bark lines per situation, voice profiles, range/volume
  civilians.ts          Townsfolk wardrobes per city style, street-graph helpers, raid tuning
  stealth.ts            Sentry detection rate, takedown / air-assassination and hay rules
  pets.ts               Companion pets, unlock rules, follow goal
  reactions.ts          Ink combo reactions (steam, wildfire, overgrowth, shatter…)
  skills.ts             Hero skill trees, XP curve, effects
  crafting.ts           Gear upgrade costs, recipes, salvage, material drops
  challenges.ts         Daily/weekly challenge pools + leaderboard rules
  achievements.ts       Achievements and lifetime stats
  codex.ts              Lore codex entries
  modifiers.ts          Endless Siege Omens (curses) and boons
  war.ts                PvP Banner War state, teams, scoring
  wanted.ts             PvP Wanted (hide and hunt): contract ring, scoring, compass bands
  duel.ts               PvP duels and yabusame races: rounds, heats, Elo rating, ranks, marks
  bounties.ts           Co-op contracts: Twin Marks and Silent Hand per city, guard scaling
  steam.ts              Steam API names, STAT_* stats, partner-site manifest, cloud merge rule
  notoriety.ts          City notoriety levels, decay, poster/herald/cloak/crowd costs
  restoration.ts        City restoration projects, perks and coffer income
  harbour.ts            Galle harbour raid: waves, boat health, cannon arc helpers
  villains.ts           Red Quill lieutenants' looks and weapons, boss phases, guard looks
  voices.ts             Speaker → voice profile and sex (speakerGender) for cutscene lines, line timing
  hints.ts              Field-guide hint definitions (one-time stealth tips)
  maps.ts               Map editor props, HLM1 map codes
  twitch.ts             IRC parsing, chat polls and stream effects
  music.ts              Adaptive score rules: zone themes, cues, talas, phrases, stingers
  elaudio.ts            Recorded score, effects and ambience (ElevenLabs): effect names and variants, each land's bed,
                        the bed mix (night, rain, towns, water, caves), the track for each cue, land, city and stinger
  telemetry.ts          Opt-in report schema, scrubbing, validation, aggregate
  camerapath.ts         Trailer camera splines, HLC1 path codes, presets
  weapons.ts            Weapon table (Kastane, Vel, Gada, Chakram, Shuriken, Katana, Woldo), combos, heavies, damage, unlocks
  outposts.ts           Outer-ring Yaksha camps and seeded ink shrines per zone

server/
  app.ts                startServer(): static dist/, WebSocket /ws, all /api routes
  main.ts               Standalone entry (npm start)
  rooms.ts              RoomServer: join, host election/migration, reconnect grace,
                        public listing, quick match, relay, rate limits (unit-tested)
  sim/ServerSim.ts      Dedicated-room simulation: Yaksha AI, director, snapshots
  leaderboard.ts        /api/leaderboard, /api/score
  clans.ts              /api/clan (create, join, leave, points), /api/clans (weekly top), saved to data/clans.json
  maps.ts               Workshop: /api/maps
  telemetry.ts          /api/telemetry sink + summary; /admin/crashes and /api/telemetry/dashboard (Q1)
  community.ts          Live-event community goals (L1): /api/community, per-install daily cap, data/community.json
  photos.ts             Weekly featured photos (L3): /api/photos, /api/photos/featured, /admin/photos moderation

desktop/                Electron shell (main/preload), embedded server, optional Steamworks
scripts/build-desktop.mjs   Bundles the server and copies dist/ (or dist-demo/) into desktop/
scripts/levels-doc.mjs      Regenerates the level table in docs/LEVELS.md from shared/levels.ts (H8)
scripts/qa-windows.mjs      Windows path and code checks (H5): npm run qa:windows
scripts/anim-bake.mjs       Bakes animation clips onto the rig (P1); --manifest bakes recorded mocap from any common skeleton (Phase 9)
scripts/casting-call.mjs    The casting call and actor booklets (Phase 9) into voice/casting/
scripts/store-text.mjs      Steam store text in 17 languages (W6): checks the limits, prints Steam markup to paste
scripts/trading-cards.mjs   Renders the Steam trading card set (W6): cards, backgrounds, emoticons, badges
scripts/hd-textures.mjs     HD texture pack (R2): picks and downloads CC0 ground textures from Poly Haven into public/hd/
scripts/look-shots.mjs      The same view in each Living World look (R1), for comparing
scripts/crash-dashboard.mjs Offline crash + QA dashboard from telemetry files and nightly reports (Q1): npm run dashboard
tests/browser/leak.mjs      Memory-leak run (Q2): repeated play cycles, heap/GPU/scene/DOM growth per cycle: npm run test:leak
tests/browser/deck.mjs      Steam Deck legibility (Phase 9): twelve screens at 1280×800, every drawn text ≥ 9 px: npm run test:deck
desktop/screenshots.cjs     Photo mode pictures (L3): PNG to Pictures/HELARROW, Steam screenshot library through koffi
desktop/timeline.cjs        Steam game recording markers (W6): ISteamTimeline through koffi (mode, state, events), requests checked again
desktop/updater.cjs         Auto-updater (I2): electron-updater over GitHub Releases, off in dev, under Steam and in
                            portable/unpacked builds; status to the page over IPC (updates:*), install on restart
shared/changelog.ts         What's new notes per version, compareVersions, newSince (I2)
shared/ground.ts            Ground detail per quality (pebbles, wildflowers) and the WearMap (trample + path wear, 2 m cells) (I10)
shared/lighting.ts          Light effects per quality (sun shafts, AO, water reflections, cutscene DoF), shaftStrength, dofFocus (I9)
build-windows.bat           Builds the signed Windows installer on a PC (I3): npm ci, desktop:prepare, desktop/build/dist.cjs
desktop/build/sign.cjs      Code-signing hook for electron-builder (win.signtoolOptions.sign) and CLI: off | azure | store |
                            pfx | command, from the environment or desktop/signing.env (I3) — docs/SIGNING.md
desktop/build/dist.cjs      Runs electron-builder --win nsis, pins the update publisher when signed, verifies signatures (I3)
scripts/set-version.mjs     Stamps a release tag's version into package.json and desktop/package.json (I1)
.github/workflows/          CI (every push: tests, browser suite, Windows build), Release (v* tags → draft
                            GitHub Release), windows-build (the shared Windows job) — docs/RELEASING.md (I1),
                            Nightly QA (campaign bot + soak test, I4)
tests/browser/campaign.mjs  Campaign bot: a new game through all 45 levels via the Level Complete card (I4)
tests/browser/soak.mjs      Soak test: an hour of play; heap slope, GPU objects per Bone Meadows visit, frame time (I4)
scripts/steam-assets.mjs    Renders the Steam store/library art and achievement icons from the game (F50); poses the archer and paints the finish: grade, vignette, sun, title, seal, tagline (G30)

src/
  main.ts               Boot (WebGL2 check, language, error capture) → new Game()
  core/
    math.ts             Damping, springs, RNG, segment tests, two-bone IK, bone aiming
    Input.ts            Action map, rebinding, pointer lock, gamepad (standard mapping), touch source;
                        InputLike is what gameplay reads (also implemented by bots)
    padGlyphs.ts        Controller prompt styles (Xbox / Steam Deck, PlayStation, Nintendo)
    layouts.ts          Control layouts: standard and three one-handed schemes, conflict-free (F49)
  render/
    Palette.ts          Live palette + transitions + night blending + material binding; an underwater
                        blend (blue-green tint, fog pulled in to ~55 m, sun hidden) while the camera is below
                        the water line
    Materials.ts        Shared toon ramp, cached toon/flat materials
    InkPost.ts          Full-screen ink pass: depth-Laplacian lines, colour edges,
                        + sun shafts, soft ambient shadows, screen-space water reflections (view ray ∩ water
                        plane, rippled, Fresnel) and cutscene depth of field, in the same pass (I9)
    GpuInkPost.ts       The ink pass in TSL for the optional WebGPU renderer (F48)
    Lod.ts              View LOD (G24): the camera position and frame count the game sets each frame; cloth
                        LOD for capes and banners; character shadow/detail/cull distances from the preset
    dispose.ts          disposeTree(): free a removed subtree's geometries and materials (G25: zone changes no longer leak)
    merge.ts            mergeStatic(): a group's static leaf meshes merged per material (G25: road carts)
    PropCull.ts         Distance culling (G24): small static props mesh by mesh, carts, animals and vehicles as
                        wholes, moved to a render layer the cameras skip (game code keeps `visible`)
    GpuExtras.ts        WebGPU-only extras (G22): the sky dome and ink clouds as node materials, the TSL grass field over a baked height/mask map, foliage sway and snow-cap colour nodes
    gpu.ts              Creates WebGPURenderer on demand (falls back to WebGL2 if it cannot start)
                        hatching, paper grain, speed lines, ink-wave, damage splat
    Sky.ts              Gradient dome, line-only clouds (Line2), red sun; setSun() moves the sun disc and the
                        light that follows sunDirection for a while (Sri Pada's sunrise) and null puts it back
    Grass.ts            Infinite GPU grass (camera-wrapped instances) + star petals, pebbles and wildflower
                        clumps; every layer samples the wear texture (trampled and worn grass, I10)
    Atmosphere.ts       Hero lantern, lamp point lights, ground mist, rain puddles with ripples
                        (InkPost also draws the weather washes: rain, drips, haze, dust)
  world/
    World.ts            Builds one zone: terrain, zone landmarks, roads, foliage, colossi,
                        field props, banner sites; dispose() for zone switches
    zones/kit.ts        Zone materials + ZoneKit (batches, colliders, avoid list, updaters)
    zones/shapes.ts     Arch walls, domes, dagobas, lathes, hip roofs, massifs
    zones/meadows.ts    Bone Meadows landmarks
    zones/lanka.ts      Sigiriya, Nine Arch Bridge + train, tea terraces, village, dagobas,
                        Lotus Tower horizon
    zones/wonders.ts    Colosseum, Taj Mahal, El Castillo, Great Wall, Petra, Machu Picchu,
                        open-armed statue
    zones/highlands.ts  Eilean Mhor Castle and causeway, standing stones, viaduct, Storr, crofts
    zones/eastern.ts    Shared East Asian pieces: upswept eave roofs, ridges, pagodas, torii,
                        stone lanterns, pillared pavilions, bronze bells
    zones/yamato.ts     Golden Pavilion, floating torii, White Heron Castle, Inari torii tunnel,
                        pagoda temple, Great Buddha Hall, keyhole tomb, Field of Swords, Fuji
    zones/joseon.ts     Gyeongbok Palace, Bulguksa-style temple and twin pagodas, Hwaseong
                        fortress, Cheomseongdae, dolmens, river bridges, jangseung, Seorak
    zones/anuradhapura.ts  Ruwanweli Seya and its elephant wall, Jetavana, Thuparama, Sri Maha Bodhi,
                        Twin Ponds, Isurumuniya, Samadhi Buddha, Brazen Palace, the tank, Mihintale
    zones/silk.ts       Caravanserai, mud-brick citadel, oasis and noria, yardangs, the Buried City
                        (rises with sandstorm dust), beacon towers, a walking camel caravan
    zones/khmer.ts      Shared Khmer pieces: lotus-bud prangs, Bayon tower faces, naga balustrades
    zones/angkor.ts     Temple-mountain and moat, Bayon, Ta Prohm, Elephant Terrace, Bakheng, Gate of
                        Faces, floating village; monsoon floods (kit.waterOffset)
    zones/caves.ts      Cave levels: Dambulla, the Catacombs of the Bone Saints, the Crystal Caves;
                        each registers kit.caves (World.caveAt → Game darkens and lights the lantern)
    zones/himalaya.ts   Tiger's Nest, White Dzong, Great Chorten, walkable rope bridges, mani wall,
                        glacier, a recurring avalanche, the Windhorse Plateau
    zones/yamato2.ts    Yamato additions on levelled plinths (zones/plinth.ts): stone garden, hot springs
                        (kit.warmPools → Game heals the wader), bamboo path, ninja village, teahouse, sumo ring
    zones/joseon2.ts    Joseon additions on plinths: hanok guesthouse, kimjang yard, royal tomb, mask-dance yard, ssireum ring
    zones/boats.ts      The Han ferry raft and Yamato's lantern barge (moving kit.platforms you ride), Khmer race boats
    zones/archery.ts    The archery ranges' targets (with colliders), track, pavilion and judges' stands
    zones/shrines.ts    Puzzle shrines' stone parts with colliders (bell frames, brazier bowls, ink pillars, tablet)
    zones/crafts.ts     Cooking fires (moved off buildings) and the potter's wheel, kiln and clay pile
    zones/margin.ts     The Margin: floating paper islands (cyl colliders on their tops), paper updrafts
                        (kit.updrafts → World.updraftAt → Player lift), the Scribe's Desk, the Blank
                        Page; kit.sketchAt → Palette.sketch fades the world to pencil toward the edge
    zones/bagan.ts      Bagan (Act IX): Ananda, Shwezigon, Dhammayangyi, Thatbyinnyu, Bupaya, Mount Popa's
                        monastery, the Ogress's court, ~200 seeded small temples, drifting hot-air balloons
    zones/burmese.ts    Burmese shapes: bell stupa on terraces, tiered pyatthat roof, sikhara, chinthe lion
    zones/lankapura.ts  Ravana's Kingdom (Act X): the escarpment, Ravana Falls (a cliff-following curtain with one
                        shared scrolling CanvasTexture, so revisits leak nothing), Ravana Cave (dome cavern +
                        kit.caves), Trikuta Palace, Ashok Vatika, Weragantota, Kanniya's steaming wells,
                        Ussangoda, the Court of Ten Faces
    zones/hela.ts       Hela shapes: peacock statue (parts placed in the statue's own frame), lion-footed pillar
    zones/kandy.ts      The Hill Country (Act XI): Kandy Lake (cloud wall with landing steps, island), the Temple
                        of the Tooth (moat, gatehouse, Octagon, drummers' hall, golden canopy), the Audience Hall,
                        Sri Pada (stairway sampled along sriPadaPath, lantern posts, rest halts, summit shrine and
                        bell, instanced pilgrims walking the path), Peradeniya (palms with fronds composed
                        tilt-then-yaw), the Lampless Glade, and the ambient night Perahera. Night lamps share one
                        material per kind whose colour follows Palette.night, plus additive halo instances
    zones/yala.ts       The Southern Shore (Act XII): Sithulpawwa (granite slabs, stair, dagoba, cave temple),
                        Elephant Rock and the Leopard Rocks, the waterholes, the safari lodge on stilts, the
                        salt pans (the Warden's arena), the beach with oruwas and stilt fishermen, the
                        Hikkaduwa reef (corals, a bleached patch, sea grass, clams), the Trincomalee wreck
                        (hull built in its own frame, bell, anchor), Swami Rock with its gopuram and stair, and
                        instanced fish schools and turtles. The sea is one water rectangle east of yalaCoastX
    zones/china.ts      The Middle Kingdom (Phase 8, Act XIII): the Giant Buddha in its red sandstone cliff over the
                        Li River (chinaRiverX), bamboo rafts, the Terracotta Army in rows in its pit with the Lishan
                        mound and spirit way, paddy water on the Dragon's Backbone (terraceSteps in the CPU and GLSL
                        terrain), the stone stair up the Yellow Mountain to the summit pavilion and welcoming pine,
                        the Firecracker Court hung with red lanterns (Nian's arena) and karst towers on the horizon.
                        Chang'an uses the 'tang' city style (the hanok plan with Tang materials and the Great Wild
                        Goose Pagoda)
    zones/rus.ts        The Birch Kingdom (Phase 8, Act XIV): Kizhi (log tiers of lathe-turned onion domes, the
                        tent-roofed bell tower, fence, landing stage and the ferry jetty), drowned Kitezh under
                        Lake Svetloyar, Baba Yaga's hut on hen's legs behind a fence of skull lamps, the stone at
                        the crossroads, the oak of Buyan with its golden chain and Koschei's chest, Koschei's black
                        tower on its crag and his court of cages, birch groves, and taiga ridges on the horizon.
                        Novgorod uses the 'terem' style (the baronial plan with St Sophia for its keep); its
                        villages the new 'izba' style in Village.ts
    zones/amazon.ts     The Green Sea (Phase 8, Act XV): the dark band of the Rio Negro at the Meeting of the
                        Waters, the plank bridge on stilts, the lily lagoon with its landing, the kapok tree with
                        a spiral stair and canopy platform, the tepui's fluted walls, waterfall and rock garden,
                        the Marajoara mound with painted urns, Boiúna's sandbar, and forest and tepuis on the
                        horizon. Manaus uses the 'belle' style (the Victorian plan in pastel stucco with the
                        Teatro Amazonas dome for its tower)
    zones/rhine.ts      The Rhineland (Phase 8, Act XVI): the Pfalz toll castle on its island, the Lorelei's slate
                        cliff with a stair up its back and her statue, vineyard rows on the terraces, the Black
                        Forest castle on its hill, the gingerbread house with its oven and cage, Triberg's giant
                        cuckoo clock, the Lorelei's meadow and the Rhinegold, and wooded hills and Alps on the
                        horizon. Cologne uses the 'rhenish' style (the Tudor plan with the cathedral's twin
                        spires for its tower); its villages the new 'fachwerk' style in Village.ts
    zones/anatolia.ts   Anatolia (Phase 8, Act XVII): the fairy chimneys with cave doors and their balloons,
                        Pamukkale's travertine pools, the stone heads on Mount Nemrut's terrace, Göbekli Tepe's
                        carved pillars, the Akdamar church on its island in Lake Van, the giant's stony plain,
                        and steppe ridges and Ararat on the horizon. Istanbul uses the 'ottoman' style (the oasis
                        plan in whitewash and lead domes with the Great Dome for its tower); its villages the new
                        'konak' style in Village.ts
    zones/poland.ts     Poland (Phase 10, X9, Act XVIII): the Tatra crags with snow on Rysy and Giewont's cross,
                        Morskie Oko and its mountain hut, Wieliczka's shaft house and salt chapel door, Malbork's
                        brick walls and High Castle, Białowieża's fallen giants and wisent, Wawel's crag with the
                        Dragon's Den and statue. Kraków uses the 'polish' style (the Tudor plan in pastel and red
                        brick, St Mary's two towers); its villages the new 'chata' style in Village.ts
    zones/france.ts     France (Phase 10, X9, Act XIX): Mont-Saint-Michel's ramparts, houses and abbey spire,
                        Chambord's keep, towers and chimneys, the lavender rows, Carnac's alignments, the Beast's
                        clearing, and Mont Blanc on the horizon. Paris uses the 'parisian' style (the Victorian plan
                        in limestone and slate, Notre-Dame's towers and gallery); its villages the new 'mas' style
    zones/mexico.ts     The Valley of Mexico (Phase 10, X9, Act XX): stone faces, stairs and shrines over the
                        terrain's stepped Pyramids of the Sun and the Moon, the Avenue of the Dead's platforms,
                        the Great Ball Court's walls and rings, the chinampas, the causeway walls, and
                        Popocatépetl and Iztaccíhuatl on the horizon. Tenochtitlan uses the 'aztec' style (the
                        oasis plan in white stucco, the Templo Mayor's twin shrines); its villages use 'adobe'
    zones/ayutthaya.ts  Ayutthaya and Hạ Long Bay (Phase 10, X9, Act XXI): Wat Phra Si Sanphet's three bell chedis,
                        the Buddha's head in the banyan roots, the floating market's boats, the bridge railings,
                        junks and floating houses in the bay, the hidden cove and the pearl, and the stone islands
                        on the horizon. Ayutthaya uses the 'siamese' style (the Khmer plan in whitewash and brick,
                        Wat Chaiwatthanaram's prang); its villages use 'stilt'
    zones/nile.ts       The Nile (Phase 10, X9, Act XXII): the pyramids' gilded capstones, temples and causeways,
                        the Sphinx, the Colossi of Memnon, the tomb doorways and broken scales in the Valley of the
                        Kings, reeds and shadufs along the banks, and the desert ridges. Thebes uses the 'egyptian'
                        style (the oasis plan in plastered mud brick, the pylon of Karnak); its villages use 'adobe'
    Perahera.ts         The full Esala Perahera (I13): ~90 performers and 8 tuskers, every body part one
                        InstancedMesh (≈26 draw calls); Route samples a polyline by distance (closed loops wrap);
                        peraheraState keeps the zone's ambient night parade home while the festival runs
    Village.ts          Villages (gasshō, minka, choga, giwa, gama, yurt, adobe, stilt, stone, tent; paddies or fields, well,
                        water wheel); exports villager spots
    Foliage.ts          Instanced species library with GPU wind sway, per-zone rules
    Colossi.ts          Giant Yakshas and a giant crow circling the horizon
    Landmarks.ts        Procedural mesa castle, cathedral, gothic gate, colonnade, monolith
    City.ts             Secret walled cities (Tudor / colonial / Victorian / baronial / Edo / hanok / Sinhala / oasis / Khmer / dzong): streets, wall and Bigger cities (H6): an outer ring street with more rows of houses from 72 m, and an outer town of plinthed houses, stalls and carts along the road out of the gate facing the land’s middle.
    Countryside.ts      Countryside builder (H7): per-land feature builders merged per 160 m cell; groves, orchards and meadows go to Foliage as fixed spots
                        gatehouses, landmarks with viewpoint summits and hay carts, houses
                        (some enterable), props; exports the street graph and spots
    GeoBatch.ts         Merges transformed primitives into one mesh per material
    Colliders.ts        Grid broadphase: cylinders + oriented boxes, push-out, point tests
    Banner.ts           Waving cloth banners and pennants (team colours)
    (zones are 480 m in radius; horizon scenery is scaled out by HORIZON_SCALE)
    Chunks.ts           Instanced chunking for LOD / impostors
    InkPaint.ts         Painted bridges (Azure) and vines (Dream)
    Wildlife.ts         Animals with flee/graze behaviour
    CustomProps.ts      Builds map-editor props
  characters/
    Humanoid.ts         Procedural rig: gait, foot placement on terrain, leg/arm IK,
                        upper-body modes (bow, club, throw, glide, bash), roll, fall,
                        seated (driving), emotes
    HeroModel.ts        Hero body: anime head/eyes, bow, string + nocked arrow, quiver,
                        cape styles; rebuilds hair/outfit/headgear from a PlayerLook
    HeroParts.ts        Hair styles, outfits and headgear generators
    YakshaModel.ts      Yaksha ogres: horned crown, harness, spiked club, hit flash
    CrowModel.ts        Crow familiar with procedural flapping
    ElephantModel.ts    Perahera elephants (and the elephant-calf pet), howdah canopy for rides
    HorseModel.ts       Procedural horse with walk / trot / gallop gait (mounts, carriages)
    OxModel.ts          Procedural humped zebu ox that pulls the bullock carts on the roads (G3)
    PetModel.ts         Pets: small quadruped rig (dog, cat, mongoose), peacock, calf
    WeaponModels.ts     Procedural Kastane, Vel, Gada and Chakram
    Cape.ts             Verlet cloth with body-sphere and ground collision
    parts.ts            Limb/lathe/skirt/shell/bow/club/arrow geometry generators
  player/
    Player.ts           Local controller: run/sprint/slide/jump/glide/dodge, parkour
                        (mantle, climb, wall-run, rolls), swimming, bow draw with perfect
                        window, inks, crow flight, mounted combat (updateMounted), damage/downed,
                        pose capture (kill-cam); diving (I14): crouch in deep water to go under, jump to
                        rise, 40 s of breath that refills on the surface, drowning damage once per second
                        at zero, no bow or glide underwater
    CameraRig.ts        Third/first-person camera: springs, shoulder swap, aim zoom,
                        collision pull-in, recoil, trauma shake
  vehicles/
    VehicleModels.ts    Tuk-tuk, jeep, motorbike, oruwa boat, balloon, sloop, the Dandu Monara (peacock chariot:
                        named wing and tail groups) and mount specs + models; floats() / flies()
    Vehicle.ts          Raycast-suspension car controller, drift, pose for networking; balloon drift and
                        Dandu Monara flight (glide with speed, Jump climbs, lands where it touches, beats its
                        wings, folds them back and fans its tail on the ground)
    VehicleManager.ts   Per-zone vehicles, remote drivers
  combat/
    Powers.ts           Ability casting, decoys, ink walls, crow swarm, eagle marks,
                        thunder ultimate, networked fx
    Arrows.ts           Ballistic arrows, swept hits (enemies/props/terrain), trails,
                        piercing, sticking
    Effects.ts          Instanced particle pools + timed VFX (ink stars, confetti,
                        bubbles, shards, embers, beams, rings, flower fields)
    Loot.ts             Magnetic ink/health cubes
    Thrown.ts           Chakram (returns) and Vel javelin projectiles, hits, Banner War tests
  ai/
    Yaksha.ts           Enemy entity: state, model, health bar, snapshot interpolation
    Boss.ts             Warden phases and arena hazards
    EnemyManager.ts     AI (targeting, attack tokens, crowd separation, melee arcs,
                        slams, rock lobs, burn/root/tether), hit queries, snapshots
  game/
    Game.ts             Orchestrator: renderer, loop, GameContext, zone loading, net routing,
                        HUD glue, social (chat/emotes/pings)
    Siege.ts            Encounter director: banner sieges, waves, roaming packs, boss, endless
    Missions.ts         Mission givers, dialog, beacons, relics, race rings, deliveries; plays a mission's briefing
                        before the accept prompt the first time it is offered (J4)
    Inventory.ts        Bag, equipment, stats, shop, persistence
    Attract.ts          Title-screen attract mode: BotInput, bot heroine, virtual director;
                        brawl() fights the enemies already placed (the intro's battle shot, J7)
    Intro.ts            Cinematic intro: shot list across zones (Yamato, Angkor and Ravana's Kingdom
                        added in J7), a choreographed fight, translated captions, title slam
    Ending.ts           The ending (END): colours flood the Margin, a narrated tour of the lands restored,
                        the feast at the keep, the archer at rest, THE END, credits roll, last card; hold to skip
    Tutorial.ts         First-ten-minutes guided mission
    Story.ts, Cutscene.ts   Campaign director, in-engine cutscenes, chapter replay; a finished chapter is saved as
                            `pending` before its outro and paid once even after a quit, crash or land change (I4).
                            The cutscene player (J1) stages a scene's cast, frames shots on it (shared/cinema.ts
                            frameShot), cuts white / hard / ink / black, shows title cards, plays sound cues, slows
                            world time, shakes a handheld camera, keeps the camera out of walls, and skips on a held
                            key or button
                        Game.cineOk / playScene gate gameplay scenes to calm moments; Story holds a step until its
                        checkpoint scene ends and announces the checkpoint once even if the scene is cut short
    CutsceneCast.ts     Cutscene stand-ins (J1): the hero in the player's own look and weapon, quest-givers (the
                        live NPC is hidden meanwhile), Yakshas and Wardens; walking, facing, poses (emotes, kneel,
                        bow draw, roar) and lip movement for whoever speaks
    Seals.ts            Hidden ink seals, one per opened level, on countryside features (H10)
    LevelFlow.ts        Level flow (H9): timed level runs, checkpoint banners and respawns, banish count, stars, milestones, star chests, HUD strip, level map rows
    Contracts.ts        Act V assassination targets: spawn, guard, marker, unseen bonus
    Bounties.ts         City contract board; host-run co-op contracts shared with the party
    Warbands.ts         Roadside camps of human factions (X1): bands come out near a camp, go away when nobody is near, pay out when scattered
    Trades.ts           Workers at each land's trade outside its villages (X7): one batch of figures, work poses and props
    Props.ts            Shootable and breakable props (X8): jars, lanterns, hives, bells, logs, crates and pots; the host deals their damage, everyone sees them go ({k:'prop'} events)
    Forts.ts            One fort per land (X4): palisade and gate colliders, watchtowers, alarm and reinforcements, a three-phase warlord, taken for good
    FortRaid.ts         Co-op fort raids (X10): the planning table by the war horn, loud/silent votes counted by the host, the plan's effects and bonus
    Captives.ts         Prisoners (X3): question a kneeling fighter for its purse, the next camp and an outlaw's cloak (a timed disguise)
    Civilians.ts        Townsfolk crowds (walk, loiter, poses, flee, cower) and rescue raids
    Crowd.ts            Background crowd (G1): ~140 batched walkers per city, full bodies lent up close
    Figures.ts          Batched low-poly people in eight instanced meshes, shared by Crowd and Traffic
    Traffic.ts          Road traffic (G3): walkers, pilgrim and monk bands, bullock carts, riders and pack-horse caravans
    VillageLife.ts      Village life (G4): batched farmers, children, washers and fishers with day routines
    Spectators.ts       Onlookers (G5): gather at archery rounds and fights near towns; cheer, gasp, flee, leave
    FestivalCrowd.ts    Festival crowds (G6): hundreds of batched festival-goers, parade dancers, fireworks
    Militia.ts          Militia (G8): townsfolk spear-carriers and archers who hold siege banners with you
    Stronghold.ts       Your own fort (X10): the keep's seven works, recruits from the freed, live and offline raids, the forge and kennel dailies
    Husbandry.ts        Horses and hunting dogs (X10): the stables and kennel posts — training, gear, breeding and births, your hunting dog
    Regulars.ts         Named regulars (G9): street-graph routines, speech bubbles, chapter dialogs, saved progress
    Stealth.ts          Hiding (hay, crowds), takedowns, viewpoint sync, leap-of-faith steering
    Pets.ts             Companion pets (yours and partners'): follow, sit, sniff out Yakshas, commands
    Allies.ts           Recruited city allies following and fighting beside you (solo): bonds, abilities, revives, focus, the chosen companion
    Villagers.ts        Village people: field work, chatting, doorways; greet the player, cower near Yakshas
    Hints.ts            Field-guide cards shown once per situation
    Tactics.ts          Whistle and thrown-stone distractions, ink stains, alarm bells
    Notoriety.ts        Per-city notoriety, wanted posters, herald, cloaks, hired crowds, patrols
    Ziplines.ts         City ziplines (summit and gatehouse ropes) and ledge shimmy
    Chases.ts           Pickpocket chases through the city streets
    Restoration.ts      City restoration ledger, perks, plaza banners, coffer, gear-set outfitter
    Harbour.ts          Galle harbour bell, smuggler boat waves, sloop bow cannon
    Trial.ts            Arena trials: waves around a ring, fail / retry
    Outposts.ts         Yaksha camps (garrisons, freeing) and ink shrines
    Archery.ts          Archery rounds: start gate / judge, hit scoring from arrow impacts, bests, leaderboards
    Tournament.ts       The tournament circuit (X10): a contest field and rival per host land, butts / running target / popinjay rounds, the final
    Gauntlet.ts         Warden Gauntlet runs (EnemyManager.bossZone gives each Warden its own moves)
    Tower.ts            Ink Tower climbs (boons/curses feed applyRunMods and EnemyManager.curse via Game.activeCurses)
    Rival.ts            Akane's ambushes (EnemyManager archer/warded/wary flags fire arrows and adapt)
    SideStories.ts      Companion side stories: talk to the follower, count kills/stats, travel and Warden goals
    LorePages.ts        Lore page pickups on dry, open ground (codex-backed, zone bonus)
    Home.ts             The cottage: walls with door gap, trophies, shelves, lore frame, bed (sleep to dawn)
    Economy.ts          Market state per zone (recent sales, decay) feeding Inventory sell/buy prices
    WorldEvents.ts      Runs one open-world event at a time (beam, foes, cart, timer, reward)
    Reputation.ts       Points per zone from deeds; tier-ups, the Hero gift; prices follow the tier
    BossRaid.ts         Raid gong and fight (authority-run; 'bossraid' ask/start/end events for co-op)
    Clans.ts            My clan, clan API calls, batched point reports
    SeasonPass.ts       Season XP (restarts each season), owned cosmetics kept for good, worn title
    Scrolls.ts          Challenge scroll runs: arena ring, waves, rule checks, stars and rewards
    Crafts.ts           Fishing (cast, bite window), cooking, clay and the three-press pottery wheel
    Hunting.ts          Hunting (G12): instanced prints pulled over the grass, signs, quarry models, spooking and fleeing, boar charges, Arrows.prey hit test, dressing a kill
    Taming.ts           Taming (G13): wild horse and elephant herds, soothing, breaking in with Vehicle.buck, the saved stable, whistling a mount; VehicleManager.addTamed builds other players' mounts from their ids
    Territory.ts        Yaksha territory (G14): border crossings, warbands in Yaksha land, the counterattack waves and losing a camp (Outposts.lose), the price multiplier the shop applies
    Rebuilding.ts       Village rebuilding (G15): construction sites and finished buildings with colliders, workers in a Figures batch, daily perks, the watchtower lookout markers, the feast
    Ascension.ts        Ascension (G16): the city stele and its panel, the level per save slot; Game.applyAscension feeds EnemyManager.asc, player stats, healing, rewards, territory and the downed penalty
    LiveEvents.ts       Live events in the game (L1): running events, challenge progress from the challenge counters, seals, community sync
    Vault.ts            Daily Ink Vaults (G17): the portal, the sky chamber (floor and wall-ring colliders added only during a run), waves, champion, chest, falling out; its curse joins Game.activeCurses
    BossRaid.ts         Co-op boss raids (F41) at each zone's gong; the week's featured raid applies its affixes (warded shield, enrage, regrowth, thralls, swift and masked adds) and pays sigils (G18)
    Trading.ts          Player trading (G19): invites, the trade window, trade events addressed to one peer, the swap when both locks match
    GuildHall.ts        The clan hall (G19): banner in the clan colour, member board, and the stash that deposits and withdraws through the clan API
    PhotoContest.ts     Weekly photo contest (G20): gathers the theme's subjects, projects and line-of-sight checks them, keeps the best thumbnail, posts to photo-weekly
    Disasters.ts        Natural disasters (G21): the scheduler, fires and their arrow interactions, rolling boulders, the sandstorm's forced weather and extra arrow wind, the avalanche front
    Champions.ts        Champion spawning near its lair, summoning / regeneration, weekly bounty
    Shrines.ts          Puzzle shrines at runtime: melody playback, arrow-hit rules per kind, solved state, rewards
    Weather.ts          Weather director (follows shared schedule, lightning)
                        Game.updateSeason → Palette (snow/autumn/spring), World.setSeason (Foliage canopies,
                        frozen water as an ice platform), render/Snow.ts (snow caps on world props), InkPost
                        (snowflakes, drifting petals and leaves)
    Festivals.ts        Vesak and Perahera events; in Kandy the Perahera is the instanced PeraheraParade on
                        KANDY.perahera, protecting the Maligawa tusker once round the lake
    Pilgrimage.ts       Sri Pada's night pilgrimage (I12): keeps the Hill Country dark while the 'sri-pada'
                        chapter is open; reaching the summit in the dark starts the sunrise (sky.setSun, a dawn
                        factor that multiplies palette.night down, the sea-of-clouds instances and the peak's
                        shadow triangle) and fires story count 'sunrise' once the sun clears the clouds
    ColossusEvent.ts    The fightable Colossus
    Progression.ts      Hero XP, levels, skill points
    Challenges.ts       Daily/weekly challenge tracking
    Profile.ts          Lifetime stats, achievements, codex unlocks, weapon/ink mastery counts (Game.lastStrike credits kills)
    SaveGame.ts         Save slots
    War.ts              PvP Banner War client
    Wanted.ts           PvP Wanted controller (host ring and clock, client mirror)
    Duel.ts             Duel/race controller (host rules, client mirror, local rating record)
    Replay.ts           Kill-cam recording and playback
    Editor.ts           Map editor
    StreamMode.ts       Twitch chat polls → in-game effects
    PhotoMode.ts        Photo mode free camera + look panel
    Trailer.ts          Trailer camera: keyframes, presets, WebM recording
    Settings.ts         Persisted settings + quality presets; cutscenes, subtitleSize, subtitleBackdrop (J8)
    context.ts          GameContext interface
  net/
    NetClient.ts        WebSocket client (isolated so a WebTransport transport can replace it)
    RemotePlayer.ts     Buffered, interpolated remote avatars, nameplates, chat bubbles,
                        emotes, seated drivers, teams, spectators
    Leaderboard.ts      Leaderboard API client
    Twitch.ts           Anonymous Twitch IRC (justinfan) over WebSocket
  audio/
    (game) Tales.ts     Runs the tales (D5): tellers, steps, finds, ambushes, the closing choice
    Soundscape.ts       Land ambience (A1): birds, insects, frogs, water, surf, paper, drips; flight wind, swimming, splashes
    VoiceClips.ts       Recorded voice takes (G27): per-language manifests, Web Audio playback, loudness for lip sync
    Audio.ts            Procedural SFX, weather beds, city ambience and bells, pet calls,
                        crowd murmur and cheering, market calls, laughter, gongs, fireworks (G6–G7),
                        captions, recording tap
    Voice.ts            Spoken barks with speechSynthesis (throttled, distance-faded) + bubbles
    Music.ts            Adaptive score: cue changes on the bar, layered intensity, stingers (fades out under a recorded track)
    MusicTracks.ts      Recorded score: streamed, crossfaded looping tracks (3 decoded at most), preloaded stingers
    ElBank.ts           Recorded effects (loaded in the background) and ambience beds (loaded when a land asks)
  i18n/
    index.ts            t(), translateTree(), language switching. t() tries an exact key, then the
                        most specific {0} pattern (placeholders are translated in turn, so
                        "A {0}" ← "wild {0} horse" ← "bay"), then splits " · " / " + " lists, a
                        leading icon, or "name: text" and translates the pieces (G23)
    <lang>.ts           18 interface dictionaries (keys = English source strings), plus es-419.ts: Latin American Spanish as changes over es.ts (W2)
                        (H11 adds the studio, credits, recovery, Safe Mode, Troubleshooting,
                        unstuck, level flow, milestones, seals and streak text)
    story/<lang>.json   Story text per language (loaded on demand)
    content/<lang>.json Missions, NPC roles, achievements and the codex per language (F46), plus the
                        systems' names and text: items, quarry, coats, village projects, ascension
                        rules, raid affixes, photo themes, disasters, curses, Wardens, camps,
                        villages and the regulars' stories (G23). The string list is
                        shared/contentstrings.ts, checked by tests/content-i18n
  platform/
    Native.ts           Desktop bridge (window.helarrowNative): quit, achievements, stats, cloud, presence
    DeckKeyboard.ts     Steam Deck on-screen keyboard over focused text fields (Phase 9, Deck Verified)
    edition.ts          DEMO flag (VITE_DEMO=1, `npm run build:demo`)
    Updates.ts          Desktop updater bridge, status lines for Settings › Updates, What's new after an update (I2)
    CrashGuard.ts       Crash guard (H2): guarded background systems, frame-loop recovery screen, WebGL context loss,
                        unclean-exit detection and Safe Mode (session flag, settings held back from saving)
    CloudSaves.ts       Steam Cloud save sync (push after save; at boot, the side that changed wins and conflicts go to the conflict screen, G29; tombstones)
    Telemetry.ts        Local error log + opt-in crash reports and analytics
  ui/
    fonts.ts            fontsFor()/allFonts(): the CJK font stylesheets load per language, or for the picker (G25)
    TouchControls.ts    On-screen stick, look drag and thumb buttons feeding Input (F47)
    Hud.ts, Menu.ts     HUD (reference layout, breath bar while diving) and all menus (title, zones, co-op,
    styles.css, dom.ts  heroes & wardrobe, settings, controls rebinding, pause, end)
    InventoryPanel.ts   Inventory / merchant screen
    JournalPanel.ts     Mission journal; replay finished chapters here, or a note saying which land to replay them in (J8)
    SkillsPanel.ts, ChallengesPanel.ts, CodexPanel.ts, BoonPicker.ts
    MapView.ts          Minimap, compass, full world map
    LoadingScreen.ts    Ink progress + tips
    LevelCard.ts        Level Complete card (H9): stars, time vs par, rewards, Next level / Level map / Keep exploring
    brand.ts            HelaO2 studio logo, "presents" card and corner mark (H1); files in public/brand/
    SigilOverlay.ts     Brush Sigil drawing overlay
    Social.ts           Chat log + input, emote/ping wheel, world-space ping markers
    Cinematic.ts        Letterbox, captions, paper and black fades, ink wipe, title cards, hold-to-skip, title slam
    EndCredits.ts       The ending's THE END card, the credits roll up the scroll's paper, and the last card
    creditsList.ts      Who made the game: one list for the Credits screen and the end credits
```

## Frame order

```
Input.pollGamepad
Game.update(dt)
  ├─ palette (ink transition + day/night)
  ├─ camera look (+ gamepad aim assist), or emote-wheel steering
  ├─ title only: Attract.think (bot input)
  ├─ Player.update      → movement, bow, crow, driving, emotes, HeroModel (rig IK + cape)
  ├─ Trial / Contracts (story), Outposts, secret-city check, Civilians, Stealth, Pets
  ├─ Vehicles, ramming, Powers, Missions
  ├─ EnemyManager.update → AI (authority) or interpolation (clients), models
  ├─ Siege.update        → waves / boss (authority only)
  ├─ Arrows / Effects / Loot / RemotePlayers / World banners
  ├─ Grass pushers; camera: CameraRig (playing) / Intro / Attract director (title)
  ├─ Sky follow, sun shadow follow
  ├─ Network: avatar state 20 Hz, world snapshot 12 Hz (authority)
  ├─ Story / cutscene / kill-cam / photo / trailer camera overrides
  └─ HUD + adaptive audio (Audio.setMusic → shared pickCue → MusicDirector)
Render: scene → MSAA half-float target (colour + depth) → InkPost → screen
Trailer.composite (only while recording): canvas + letterbox + title card → MediaRecorder
```

## Multiplayer model (co-op phase)

| Concern | Owner |
|---|---|
| Rooms, membership, host election and migration, relay, validation, rate limits | `server/rooms.ts` |
| Enemies, banner sites, waves, boss, kill count | Host client (`isAuthority`) |
| Own avatar movement, own arrow hit detection | Each client |
| Enemy health changes | Host applies `hit` events (damage capped server-side by the validator) |
| Player damage | Host sends `hurt` to the victim; the victim applies i-frames/dodges |
| Cosmetic FX (explosions, flowers, shards, slams, rocks, powers) | Broadcast `fx`/`rock` events |
| Zone | Host's world snapshot carries the zone id; clients load it |
| Vehicles | The driver sends the vehicle pose inside its avatar state; others mirror it |
| Mission hunts | Clients ask the host to `spawn` the elite; missions themselves are per player |
| Townsfolk crowds | Each client (cosmetic, seeded per zone) |
| Rescue raids, assassination contracts, camp garrisons | Host (spawns sentries; story progress stays per player) |
| Sentry perception (alert, spotted, lost) | Authority, using each target's `vis` / crouch / sprint from `targets()` |
| Pets | Each owner; the pet id travels in the player look on join |
| Chat, emotes, pings, mission completions | Relayed `chat` / `emote` / `ping` / `mission` events (chat sanitised and limited to 5 lines / 5 s by the server) |

When the host disconnects the server promotes the next player. That client calls `EnemyManager.promoteToAuthority()` and `Siege.adoptAuthority()` and keeps the fight running.

Dedicated rooms (`meta.ded`; allowed unless the server runs with `DEDICATED=0`) run `server/sim/ServerSim.ts` instead: the server becomes the authority (host id `srv`) and every player is a client. Dropped players have a 20 s grace window to reconnect with their token. Rooms can be public (listed in `/api/rooms`, found by `/api/match`). Banner War adds team assignment and PvP arrow hits (`pvp` events) on top of the same model.

## Adding content

- **A new enemy:** add an `EnemyKind` and stats in `shared/rules.ts`, a look in `ai/Yaksha.ts` (`LOOKS`), and behaviour branches in `EnemyManager.think`.
- **A new ink:** add an entry to `shared/inks.ts` (palette + stats), handle its impact in `Game.onImpact` / `EnemyManager.applyDamage`, and add a HUD colour.
- **A new landmark:** write a builder in `world/Landmarks.ts` using `GeoBatch`, then place it in `World.buildLandmarks`.
- **A new outfit layer:** add a generator in `HeroParts.ts`, a `PlayerLook` field (`shared/protocol.ts` constants + sanitiser) and a wardrobe control.
- **A new zone:** add a `ZoneId`, height function + GLSL twin and roads in `shared/terrain.ts`, an entry in `shared/zones.ts`, a builder in `world/zones/`, foliage rules, missions, and run `npm run test:browser` for terrain parity.
- **A new mission:** add an NPC and a `MissionDef` to `shared/missions.ts`. The four mission types need no code.
- **A new power:** add it to `shared/abilities.ts` and a branch in `combat/Powers.cast` (send an `fx` event for co-op visuals).
- **A new emote:** add it to `shared/emotes.ts` and a pose in `Humanoid.solveArms` (plus body motion in `Humanoid.update`).
- **A new UI string:** write it in English as usual; add the same key to every file in `src/i18n/` (the i18n test fails if a dictionary is missing a key). Use `{0}` placeholders for numbers and names. Regional variants (`es-419.ts`, W2) hold only their differences from their base language (`BASE_LANG`); add a key there only when Latin America says it differently.
- **New mission, achievement or codex text, or a new item or system name:** add its translation to every `src/i18n/content/<lang>.json` (`tests/content-i18n.test.ts` lists anything missing).
- **A new music cue or stinger:** add it to `shared/music.ts` (`CUES` mix, `talaFor`, `pickCue` priority or `STINGERS`) and call `audio.stinger(kind)` where it should play.
- **A new analytics event:** add the name to `ANALYTICS_EVENTS` in `shared/telemetry.ts` (the server drops unknown names) and call `telemetry.track()`.
- **A new weapon:** add it to `shared/weapons.ts` (combo, heavy, unlock level) and the end of `WEAPON_ORDER` (its index is the network id), a title in `shared/mastery.ts`, a model in `characters/WeaponModels.ts`, and (if it needs a new move) a pose in `Humanoid.meleeArms`.
- **A new chapter or trial:** add a `Chapter` to `shared/story.ts` (trial goals take waves of `[grunts, throwers, brutes, masked]`); saves track chapters by id, so insert anywhere.
- **A new camp:** add a `camp(...)` row to `shared/outposts.ts`.
- **A new village:** add a `VillageDef` (zone, style, position, radius, house count) to `VILLAGES` in `shared/terrain.ts`, and a road to it in `ROADS`. The terrain flattens a pad for it (CPU and GLSL), `world/Village.ts` builds it, and villagers fill its spots; run `npm run test:browser` for parity.
- **A new secret city:** add a `CityDef` to `CITIES` in `shared/terrain.ts` (the plateau and GLSL blend follow) and, for a new style, branches in `world/City.ts`.
- **A new bark line:** add it to `BARKS` in `shared/barks.ts`; call `ctx.bark(key, pos, voice, speaker)` where it should be said.
- **A new pet:** add a `PetDef` to `shared/pets.ts` and a body in `characters/PetModel.ts`; the wardrobe lists it automatically.
- **A new assassination:** add an `assassinate` step (name, post, health multiplier, guards) to a chapter in `shared/story.ts`.
- **A new trailer preset:** add a case to `preset()` in `shared/camerapath.ts` and list it in `PRESETS`.

## Testing

- `npm test`: Vitest unit tests for ballistics, damage, waves, IK, collision maths, terrain/GLSL parity, protocol validation, the room server (host migration, reconnect, matchmaking), the dedicated sim, and every shared rule module (weather, story, reactions, skills, crafting, challenges, achievements, modifiers, war, maps, twitch, music, telemetry, camera paths, i18n dictionaries, civilians, harbour, pets, Steam names and cloud merge, Wanted, co-op contracts, save export).
- `npm run typecheck`: strict TypeScript across client, server, shared code and tests.
- `npm run test:browser`: headless Chromium (SwiftShader) run. It checks CPU↔GLSL terrain parity in every zone, starts a siege in each zone, and fails on page errors.
- `npm run test:story`: headless playthrough of Acts V and VI. Every story step is completed through the game's own systems (travel, talking, viewpoints, missions, banners, trials, assassinations and bosses), and the run fails if chapters stop advancing, a cutscene never ends or the page throws.
- `npm run steam:achievements`: regenerates the Steamworks achievement list in `desktop/steam/` (a unit test fails when it is stale).
- `npm run steam:assets [icons|store]`: re-renders the achievement icons and the store and library art (after achievements or the look change).
- `npm run build:demo` / `npm run desktop:prepare:demo`: the Steam demo build (first two lands, Acts I–II).
- Manual or automated browser runs: `window.helarrow` exposes the running `Game` for debugging and smoke tests. Example: `helarrow.debugCamera = { pos, target }` sets a free camera.
