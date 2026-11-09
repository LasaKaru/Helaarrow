# Human enemies (Phase 10)

The Yakshas are not the only danger in Hela. Phase 10 adds people: outlaws,
cultists, hired soldiers, poachers and a rival guild of archers, with their
own ways of fighting. This page grows with each step of the phase.

| Step | What | Status |
|---|---|---|
| X1 | Factions, fighter roles as bodies and stats, roadside camps | ✅ |
| X2 | Each role fights its own way (shield walls, bracing spears, riders, crossbows behind pavises, scouts with dogs, fire pots, captains who rally) | planned |
| X3 | Morale, surrender and flight, alarms, torches at night, searching, questioning officers, disguises | planned |
| X4 | Forts and camps to take, and a human warlord in every land | planned |

## Factions (X1)

| Faction | Where | Fighters | Size | Reward |
|---|---|---|---|---|
| **Highwaymen** | Every land | Swordsmen, archers, spearmen, scouts, a fire-thrower, a captain | 3–5 | 60 XP, 40 ◆ |
| **The Red Quill** | Every land | Masked blades, shield-bearers, archers, crossbowmen, a fire-thrower, an officer | 4–6 | 90 XP, 60 ◆ |
| **Sellswords** | Every land, a company each | Shield-bearers, spearmen, crossbowmen, riders, an archer, a captain | 4–6 | 110 XP, 75 ◆ |
| **Poachers** | Hill Country, Angkor, the Southern Shore, the Green Sea, the Birch Kingdom, the Himalaya, Kandy | Archers, scouts, swordsmen, a fire-thrower, a captain | 3–5 | 80 XP, 55 ◆ |
| **The Black Fletchers** | Every land, rarely | Archers, crossbowmen, scouts, a master | 3–4 | 140 XP, 90 ◆ |

Bigger bands pay 15 % more per extra fighter. The Margin, being a sketch, has
no people to hire.

**Sellsword companies**, one per land, each in its own colours: the Grey
Company (Bone Meadows), the Hill Spears, the Company of Many Flags, the Black
Watch of the Glens, the Ronin of the Broken Fan, the Tiger Hunters, the Tank
Guards, the Caravan Swords, the Lotus Spears, the Snow Leopards, the Gilded
Fifty, the Ten-Headed Guard, the Kandyan Lances, the Salt Company, the Iron
Crossbow Corps, the Druzhina of the Black Boyar, the River Pirates of the
Black Fork, the Landsknechts of the Red Banner and the Raiders of the Steppe.

## Fighter roles (X1)

Each role borrows one of the Yaksha brains for now (X2 gives each its own) and
has its own health, pace and weapon:

| Role | Brain | Weapon | Health | Pace | Shot |
|---|---|---|---|---|---|
| Swordsman | melee | sword | 0.9× | 1× | — |
| Archer | ranged | bow | 0.8× | 1.05× | flat arrows, 13 |
| Shield-bearer | melee | mace | 1.3× | 0.85× | — |
| Spearman | melee | spear | 1× | 0.95× | — |
| Rider | melee | glaive | 1.1× | 1.45× | — |
| Crossbowman | ranged | bow | 1× | 0.85× | flat bolts, 22 |
| Scout | melee | sword | 0.65× | 1.3× | — |
| Fire-thrower | ranged | — | 0.85× | 1× | (pots in X2) |
| Captain | heavy | katana | 0.75× of a brute | 1.05× | — |

People wear no Sanni masks and have none of a land's Yaksha family powers.
Their clothes come from the land: outlaws and poachers wear the local
townsfolk's clothes gone ragged, with scarves and hoods; the Red Quill wears
its robes and masks; sellswords wear their company's colours; the Black
Fletchers wear black with gold fletching. They shout in human voices.

## Roadside camps (X1)

- **Where:** up to five camps per land, on the roads between the villages,
  at least 45 m from the city's edge, 40 m from a village, 80 m from the
  start, 40 m from a banner site, 70 m from the Warden and 45 m from a Yaksha
  camp, at least 110 m apart, never in water or a building. The first is
  always highwaymen; the rest are weighted draws from the factions that work
  in that land. The same land always has the same camps.
- **A camp:** two tents in the faction's colour, a ring of stones with a fire,
  and the faction's banner on a pole.
- **The band:** comes out when a player is within 120 m — half round the fire,
  the rest walking the road there and back. They are sentries: they must
  notice you before they hunt (sneaking and takedowns work). A captain leads
  every band of four or more; each extra co-op player adds a fighter.
- **Scattered:** when every member has fallen the host pays out (banner,
  shards, XP), the fire goes out and the camp's marker turns blue. Ten minutes
  later someone new moves in.
- **Out of sight:** when every player is 190 m away and nobody is hunting,
  the band goes back to its tents and comes out again, the same people, when
  someone returns. Members something else removes (a scene, a cleared arena)
  come back with the band rather than counting as fallen.
- **When:** in the campaign while free roaming — not in the tutorial, a scene,
  a siege or a Warden fight, or on a custom map. Opens with the field-guide
  card *Roadside camps* at chapter 3 (or after 90 minutes on a save).
- **Co-op:** the host runs the bands. Each enemy's network row carries a small
  code (faction and role) so partners draw the same person from the enemy's
  id; older clients ignore the extra field.

## Code

- `shared/factions.ts` — factions, roles, sellsword companies, dress per land
  (`humanLook`), camp spots (`warbandSpots`), band make-up (`warbandRoles`),
  rewards and the network code (`packHuman` / `unpackHuman`).
- `src/game/Warbands.ts` — the camps: building them, bringing bands out and
  putting them away, rewards and map markers.
- `src/ai/EnemyManager.ts` — `makeHuman` dresses an enemy as a faction member
  and gives it the role's stats; snapshots carry the code.
- Tests: `tests/factions.test.ts`; browser check 19 in `tests/browser/run.mjs`
  (a band comes out as people with their codes, scattering pays out and leaves
  the camp cold).
