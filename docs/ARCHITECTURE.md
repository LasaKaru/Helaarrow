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
  heroes.ts             Six playable heroes: default looks, bios, stat perks
  items.ts              Bows, quivers, charms, consumables, rarity, loot rolls
  abilities.ts          Powers (cooldown, ink cost) + ultimate, default loadout
  missions.ts           Per-zone mission givers and missions (hunt/relics/race/delivery)
  emotes.ts             Emotes, emote/ping wheel slots, chat sanitiser
  protocol.ts           Wire messages, validators, sanitisers

server/
  rooms.ts              RoomServer: join/host election/migration/relay/rate limit (unit-tested)
  main.ts               HTTP static server for dist/ + WebSocket endpoint /ws

src/
  main.ts               Boot (WebGL2 check) → new Game()
  core/
    math.ts             Damping, springs, RNG, segment tests, two-bone IK, bone aiming
    Input.ts            Action map, rebinding, pointer lock, gamepad (standard mapping);
                        InputLike is what gameplay reads (also implemented by bots)
  render/
    Palette.ts          Live palette + transitions + night blending + material binding
    Materials.ts        Shared toon ramp, cached toon/flat materials
    InkPost.ts          Full-screen ink pass: depth-Laplacian lines, colour edges,
                        hatching, paper grain, speed lines, ink-wave, damage splat
    Sky.ts              Gradient dome, line-only clouds (Line2), red sun
    Grass.ts            Infinite GPU grass (camera-wrapped instances) + star petals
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
    Foliage.ts          Instanced species library with GPU wind sway, per-zone rules
    Colossi.ts          Giant Yakshas and a giant crow circling the horizon
    Landmarks.ts        Procedural mesa castle, cathedral, gothic gate, colonnade, monolith
    GeoBatch.ts         Merges transformed primitives into one mesh per material
    Colliders.ts        Grid broadphase: cylinders + oriented boxes, push-out, point tests
    Banner.ts           Waving cloth banners and pennants (team colours)
  characters/
    Humanoid.ts         Procedural rig: gait, foot placement on terrain, leg/arm IK,
                        upper-body modes (bow, club, throw, glide, bash), roll, fall,
                        seated (driving), emotes
    HeroModel.ts        Hero body: anime head/eyes, bow, string + nocked arrow, quiver,
                        cape styles; rebuilds hair/outfit/headgear from a PlayerLook
    HeroParts.ts        Hair styles, outfits and headgear generators
    YakshaModel.ts      Yaksha ogres: horned crown, harness, spiked club, hit flash
    CrowModel.ts        Crow familiar with procedural flapping
    Cape.ts             Verlet cloth with body-sphere and ground collision
    parts.ts            Limb/lathe/skirt/shell/bow/club/arrow geometry generators
  player/
    Player.ts           Local controller: run/sprint/slide/jump/glide/dodge, bow draw
                        with perfect window, inks, grapple, crow flight, damage/downed
    CameraRig.ts        Third/first-person camera: springs, shoulder swap, aim zoom,
                        collision pull-in, recoil, trauma shake
  vehicles/
    VehicleModels.ts    Tuk-tuk and jeep specs + procedural models
    Vehicle.ts          Raycast-suspension car controller, drift, pose for networking
    VehicleManager.ts   Per-zone vehicles, remote drivers
  combat/
    Powers.ts           Ability casting, decoys, ink walls, crow swarm, eagle marks,
                        thunder ultimate, networked fx
    Arrows.ts           Ballistic arrows, swept hits (enemies/props/terrain), trails,
                        piercing, sticking
    Effects.ts          Instanced particle pools + timed VFX (ink stars, confetti,
                        bubbles, shards, embers, beams, rings, flower fields)
    Loot.ts             Magnetic ink/health cubes
  ai/
    Yaksha.ts           Enemy entity: state, model, health bar, snapshot interpolation
    EnemyManager.ts     AI (targeting, attack tokens, crowd separation, melee arcs,
                        slams, rock lobs, burn/root/tether), hit queries, snapshots
  game/
    Game.ts             Orchestrator: renderer, loop, GameContext, zone loading, net routing,
                        HUD glue, social (chat/emotes/pings)
    Siege.ts            Encounter director: banner sieges, waves, roaming packs, boss, endless
    Missions.ts         Mission givers, dialog, beacons, relics, race rings, deliveries
    Inventory.ts        Bag, equipment, stats, shop, persistence
    Attract.ts          Title-screen attract mode: BotInput, bot heroine, virtual director
    Intro.ts            Cinematic intro: shot list across zones, captions, title slam
    Settings.ts         Persisted settings + quality presets
    context.ts          GameContext interface
  net/
    NetClient.ts        WebSocket client (isolated so a WebTransport transport can replace it)
    RemotePlayer.ts     Buffered, interpolated remote avatars, nameplates, chat bubbles,
                        emotes, seated drivers
  audio/
    Audio.ts            Procedural SFX + adaptive Geta Bera-inspired drum score
  ui/
    Hud.ts, Menu.ts     HUD (reference layout) and all menus (title, zones, co-op,
    styles.css, dom.ts  heroes & wardrobe, settings, controls rebinding, pause, end)
    InventoryPanel.ts   Inventory / merchant screen
    JournalPanel.ts     Mission journal
    Social.ts           Chat log + input, emote/ping wheel, world-space ping markers
    Cinematic.ts        Letterbox, captions, paper fades, title slam
```

## Frame order

```
Input.pollGamepad
Game.update(dt)
  ├─ palette (ink transition + day/night)
  ├─ camera look (+ gamepad aim assist), or emote-wheel steering
  ├─ title only: Attract.think (bot input)
  ├─ Player.update      → movement, bow, crow, driving, emotes, HeroModel (rig IK + cape)
  ├─ Vehicles, ramming, Powers, Missions
  ├─ EnemyManager.update → AI (authority) or interpolation (clients), models
  ├─ Siege.update        → waves / boss (authority only)
  ├─ Arrows / Effects / Loot / RemotePlayers / World banners
  ├─ Grass pushers; camera: CameraRig (playing) / Intro / Attract director (title)
  ├─ Sky follow, sun shadow follow
  ├─ Network: avatar state 20 Hz, world snapshot 12 Hz (authority)
  └─ HUD + adaptive audio
Render: scene → MSAA half-float target (colour + depth) → InkPost → screen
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
| Chat, emotes, pings, mission completions | Relayed `chat` / `emote` / `ping` / `mission` events (chat sanitised and limited to 5 lines / 5 s by the server) |

When the host disconnects the server promotes the next player. That client calls `EnemyManager.promoteToAuthority()` and `Siege.adoptAuthority()` and keeps the fight running.

The phase-3 plan in the README (§14) moves enemy simulation to a dedicated authoritative server. `game-sim` code is already free of rendering so it can move server-side.

## Adding content

- **A new enemy:** add an `EnemyKind` and stats in `shared/rules.ts`, a look in `ai/Yaksha.ts` (`LOOKS`), and behaviour branches in `EnemyManager.think`.
- **A new ink:** add an entry to `shared/inks.ts` (palette + stats), handle its impact in `Game.onImpact` / `EnemyManager.applyDamage`, and add a HUD colour.
- **A new landmark:** write a builder in `world/Landmarks.ts` using `GeoBatch`, then place it in `World.buildLandmarks`.
- **A new outfit layer:** add a generator in `HeroParts.ts`, a `PlayerLook` field (`shared/protocol.ts` constants + sanitiser) and a wardrobe control.
- **A new zone:** add a `ZoneId`, height function + GLSL twin and roads in `shared/terrain.ts`, an entry in `shared/zones.ts`, a builder in `world/zones/`, foliage rules, missions, and run `npm run test:browser` for terrain parity.
- **A new mission:** add an NPC and a `MissionDef` to `shared/missions.ts`. The four mission types need no code.
- **A new power:** add it to `shared/abilities.ts` and a branch in `combat/Powers.cast` (send an `fx` event for co-op visuals).
- **A new emote:** add it to `shared/emotes.ts` and a pose in `Humanoid.solveArms` (plus body motion in `Humanoid.update`).

## Testing

- `npm test`: Vitest unit tests for ballistics, damage, waves, IK, collision maths, terrain/GLSL parity, protocol validation and the room server (host migration, rate limiting, room limits).
- `npm run typecheck`: strict TypeScript across client, server, shared code and tests.
- `npm run test:browser`: headless Chromium (SwiftShader) run. It checks CPU↔GLSL terrain parity in every zone, starts a siege in each zone, and fails on page errors.
- Manual or automated browser runs: `window.helarrow` exposes the running `Game` for debugging and smoke tests. Example: `helarrow.debugCamera = { pos, target }` sets a free camera.
