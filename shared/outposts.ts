/**
 * The outer ring (README §12.4). When the play area grew from 300 m to
 * 480 m, each zone gained explorable content beyond its banner sites:
 *
 *   Yaksha camps  — fortified garrisons; clear one to free it for good, earn
 *                   loot, and unlock it as a fast-travel point
 *   Ink shrines   — inkwells hidden across the map; collect them all for a
 *                   zone reward
 *
 * Positions are fixed data (camps) or seeded (shrines) so every player and
 * every save sees the same world.
 */
import { BAGAN, baganRiverX, LANKAPURA, lankapuraRiverX, KANDY, YALA, yalaCoastX, CHINA, chinaRiverX, RUS, AMAZON, amazonRiverZ, RHINE, rhineRiverX, ANATOLIA, POLAND, FRANCE, MEXICO, AYUTTHAYA, nileRiverX, HIGHLANDS, YAMATO, JOSEON, ANURADHA, SILK, ANGKOR, HIMAL, himalRiverZ, ZoneId } from './terrain';
import type { TrialWave } from './story';

export interface CampDef {
  id: string;
  zone: ZoneId;
  name: string;
  x: number;
  z: number;
  /** Garrison: one wave [grunts, throwers, brutes, masked]. */
  garrison: TrialWave;
  reward: { shards: number; item?: string };
}

export interface ShrineDef {
  id: string;
  zone: ZoneId;
  x: number;
  z: number;
}

const camp = (zone: ZoneId, id: string, name: string, x: number, z: number, garrison: TrialWave, shards: number, item?: string): CampDef =>
  ({ id, zone, name, x, z, garrison, reward: { shards, item } });

export const CAMPS: readonly CampDef[] = [
  camp(ZoneId.Meadows, 'mc-ridge', 'Ridge Bonefire', 360, 60, [6, 2, 1, 1], 140, 'tea'),
  camp(ZoneId.Meadows, 'mc-castle', 'Under the Mesa Castle', -70, 400, [7, 2, 1, 2], 180, 'charm-feather'),
  camp(ZoneId.Meadows, 'mc-gate', 'West Gate Warband', -360, -120, [6, 3, 1, 2], 170),
  camp(ZoneId.Meadows, 'mc-south', 'South Cathedral Den', 110, -400, [8, 2, 2, 2], 220, 'quiver-lacquer'),
  camp(ZoneId.Lanka, 'lc-stupa', 'Great Stupa Squatters', -280, 290, [7, 2, 1, 2], 180, 'tea'),
  camp(ZoneId.Lanka, 'lc-ridge', 'Ella Ridge Lookout', 340, -230, [6, 3, 1, 2], 190, 'charm-elephant'),
  camp(ZoneId.Lanka, 'lc-jungle', 'Jungle Drums', -380, -140, [8, 2, 2, 2], 210),
  camp(ZoneId.Lanka, 'lc-falls', 'Above the Falls', 260, 340, [7, 3, 2, 3], 240, 'bow-dunu'),
  camp(ZoneId.Wonders, 'wc-wall', 'Wall Breach', 380, -240, [8, 3, 1, 2], 200, 'tea'),
  camp(ZoneId.Wonders, 'wc-andes', 'Andes Foothill Camp', -300, -360, [7, 3, 2, 2], 220, 'charm-sun'),
  camp(ZoneId.Wonders, 'wc-dunes', 'Dune Raiders', 380, 260, [8, 2, 2, 3], 230),
  camp(ZoneId.Wonders, 'wc-peak', 'Statue Peak Watch', -360, 260, [9, 3, 2, 3], 260, 'quiver-well'),
  camp(ZoneId.Highlands, 'hc-corrie', 'Corrie Reivers', -380, 260, [8, 3, 2, 2], 230, 'tea'),
  camp(ZoneId.Highlands, 'hc-storr', 'Under the Old Man', 380, -200, [8, 2, 2, 3], 240, 'charm-feather'),
  camp(ZoneId.Highlands, 'hc-pass', 'Raven Pass Bothy', -330, -260, [9, 3, 2, 3], 250),
  camp(ZoneId.Highlands, 'hc-ben', 'Ben Ardach Cairn', 60, 330, [9, 3, 3, 3], 280, 'quiver-well'),
  camp(ZoneId.Yamato, 'yc-cedar', 'Cedar Grove Bandits', -350, 280, [9, 3, 2, 3], 260, 'tea'),
  camp(ZoneId.Yamato, 'yc-paddy', 'Paddy Raiders', -320, -300, [8, 3, 2, 2], 250, 'charm-lotus'),
  camp(ZoneId.Yamato, 'yc-coast', 'Pirate Cove', 390, -60, [9, 2, 2, 3], 270),
  camp(ZoneId.Yamato, 'yc-pass', 'Mountain Pass Barrier', 70, 380, [10, 3, 3, 3], 300, 'quiver-well'),
  camp(ZoneId.Joseon, 'jc-maple', 'Maple Ridge Warband', 350, 250, [9, 3, 2, 3], 260, 'tea'),
  camp(ZoneId.Joseon, 'jc-reeds', 'Reed Marsh Lurkers', -390, 40, [8, 3, 2, 2], 250, 'charm-feather'),
  camp(ZoneId.Joseon, 'jc-pass', 'Mountain Fortress Ruin', 290, -350, [10, 3, 2, 3], 280),
  camp(ZoneId.Joseon, 'jc-tomb', 'Royal Tomb Robbers', -330, 320, [9, 2, 3, 3], 300, 'quiver-well'),
  camp(ZoneId.Anuradhapura, 'ac-ritigala', 'Ritigala Ruin Squatters', -385, -60, [9, 3, 2, 3], 270, 'tea'),
  camp(ZoneId.Anuradhapura, 'ac-mihintale', 'Mihintale Stair Raiders', 400, -140, [9, 3, 2, 3], 280, 'charm-elephant'),
  camp(ZoneId.Anuradhapura, 'ac-bund', 'Tank Bund Poachers', -340, 230, [8, 3, 3, 2], 270),
  camp(ZoneId.Anuradhapura, 'ac-forest', 'Wilpattu Edge Camp', 60, -385, [10, 3, 3, 3], 310, 'quiver-well'),
  camp(ZoneId.SilkRoad, 'sc-salt', 'Salt Flat Brigands', -380, -200, [9, 3, 2, 3], 280, 'tea'),
  camp(ZoneId.SilkRoad, 'sc-pass', 'Mountain Pass Bandits', 100, 400, [9, 3, 3, 3], 300, 'charm-feather'),
  camp(ZoneId.SilkRoad, 'sc-tower', 'Ruined Watchtower', 400, 180, [10, 3, 2, 3], 290),
  camp(ZoneId.SilkRoad, 'sc-bones', 'Bone Valley Camp', -120, -400, [10, 3, 3, 3], 320, 'quiver-well'),
  camp(ZoneId.Angkor, 'kc-quarry', 'Kulen Quarry Raiders', 140, 400, [10, 3, 2, 3], 300, 'tea'),
  camp(ZoneId.Angkor, 'kc-delta', 'Flooded Forest Camp', 390, -200, [9, 3, 3, 2], 290, 'charm-feather'),
  camp(ZoneId.Angkor, 'kc-ruin', 'Strangler Fig Ruin', -400, 230, [10, 3, 2, 3], 300),
  camp(ZoneId.Angkor, 'kc-trail', 'Elephant Trail Camp', -30, -400, [10, 3, 3, 3], 320, 'quiver-well'),
  camp(ZoneId.Himalaya, 'hm-pass', 'High Pass Raiders', 160, 380, [10, 3, 3, 3], 320, 'tea'),
  camp(ZoneId.Himalaya, 'hm-cave', 'Hermit Cave Squatters', -400, -160, [10, 3, 2, 3], 300, 'charm-feather'),
  camp(ZoneId.Himalaya, 'hm-moraine', 'Moraine Watch', 400, 160, [9, 3, 3, 3], 300),
  camp(ZoneId.Himalaya, 'hm-salt', 'Salt Trader Ruins', 40, -400, [10, 3, 3, 3], 320, 'quiver-well'),
  camp(ZoneId.Margin, 'mg-blot', 'The Spreading Blot', -380, -180, [10, 3, 3, 3], 320, 'tea'),
  camp(ZoneId.Margin, 'mg-scrawl', 'Scrawl Hollow', 120, 400, [10, 3, 3, 3], 330, 'charm-feather'),
  camp(ZoneId.Margin, 'mg-crease', 'The Crease', 400, 160, [10, 3, 3, 3], 320),
  camp(ZoneId.Margin, 'mg-tear', 'The Tear', -360, 230, [11, 3, 3, 4], 340, 'quiver-well'),
  camp(ZoneId.Bagan, 'bg-kiln', 'The Brick Kilns', 120, -400, [10, 3, 3, 3], 330, 'tea'),
  camp(ZoneId.Bagan, 'bg-ruin', 'Fallen Stupa Field', 400, -160, [10, 3, 3, 4], 340, 'charm-feather'),
  camp(ZoneId.Bagan, 'bg-sand', 'Sandbar Camp', -380, 200, [10, 3, 2, 3], 320),
  camp(ZoneId.Bagan, 'bg-popa', 'Popa Foothill Bandits', 370, 260, [11, 3, 3, 4], 350, 'quiver-well'),
  camp(ZoneId.Lankapura, 'lp-tea', 'The Burnt Tea Estate', 120, -400, [10, 3, 3, 3], 340, 'tea'),
  camp(ZoneId.Lankapura, 'lp-gem', 'Gem Pit Raiders', 400, -150, [10, 3, 3, 4], 350, 'charm-feather'),
  camp(ZoneId.Lankapura, 'lp-heights', 'Cliff-Top Yakshas', -380, 220, [11, 3, 3, 4], 360, 'quiver-well'),
  camp(ZoneId.Lankapura, 'lp-forest', 'Forest Hollow', 370, 260, [10, 3, 2, 3], 330),
  camp(ZoneId.Kandy, 'kd-factory', 'The Old Tea Factory', 120, -400, [10, 3, 3, 3], 350, 'tea'),
  camp(ZoneId.Kandy, 'kd-pits', 'Gem Pit Bandits', -380, -180, [10, 3, 3, 4], 360, 'charm-feather'),
  camp(ZoneId.Kandy, 'kd-ridge', 'Knuckles Ridge Camp', 380, 240, [11, 3, 3, 4], 370, 'quiver-well'),
  camp(ZoneId.Kandy, 'kd-ford', 'Mahaweli Ford', 400, -150, [10, 3, 2, 3], 340),
  camp(ZoneId.Yala, 'yl-poachers', 'Poachers’ Hide', -390, 110, [11, 3, 3, 4], 370, 'charm-feather'),
  camp(ZoneId.Yala, 'yl-tank', 'The Dry Tank Camp', -330, -40, [10, 3, 3, 3], 360, 'herb'),
  camp(ZoneId.Yala, 'yl-dunes', 'Dune Camp', 110, 390, [11, 3, 3, 4], 380, 'quiver-well'),
  camp(ZoneId.Yala, 'yl-scrub', 'Thorn Scrub Raiders', -60, -390, [10, 3, 2, 3], 350),
  camp(ZoneId.China, 'cn-smugglers', 'Salt Smugglers’ Junk Yard', -390, -60, [11, 3, 3, 4], 380, 'charm-feather'),
  camp(ZoneId.China, 'cn-kiln', 'The Cold Kiln', 390, 120, [10, 3, 3, 3], 370, 'herb'),
  camp(ZoneId.China, 'cn-beacon', 'Fallen Beacon Camp', 160, 390, [11, 3, 3, 4], 390, 'quiver-well'),
  camp(ZoneId.China, 'cn-tombs', 'Tomb Robbers’ Hollow', -60, -390, [10, 3, 2, 3], 360),
  camp(ZoneId.Rus, 'ru-robbers', 'Nightingale the Robber’s Nest', -390, -60, [11, 3, 3, 4], 390, 'charm-feather'),
  camp(ZoneId.Rus, 'ru-kurgan', 'The Old Kurgan', 390, 120, [10, 3, 3, 3], 370, 'herb'),
  camp(ZoneId.Rus, 'ru-tar', 'Tar Burners’ Camp', 160, 390, [11, 3, 3, 4], 390, 'quiver-well'),
  camp(ZoneId.Rus, 'ru-wolves', 'Wolf Hollow', -60, -390, [10, 3, 2, 3], 370),
  camp(ZoneId.Amazon, 'am-rubber', 'Rubber Tappers’ Ruin', -390, -60, [11, 3, 3, 4], 400, 'charm-feather'),
  camp(ZoneId.Amazon, 'am-gold', 'Gold Panners’ Camp', 390, -40, [10, 3, 3, 3], 380, 'herb'),
  camp(ZoneId.Amazon, 'am-barge', 'The Sunken Barge', 160, 400, [11, 3, 3, 4], 400, 'quiver-well'),
  camp(ZoneId.Amazon, 'am-fig', 'Strangler Fig Hollow', -60, -390, [10, 3, 2, 3], 380),
  camp(ZoneId.Rhine, 'rh-robber', 'Robber Knights’ Ruin', 390, -40, [11, 3, 3, 4], 410, 'charm-feather'),
  camp(ZoneId.Rhine, 'rh-charcoal', 'The Charcoal Kilns', 380, 160, [10, 3, 3, 3], 390, 'herb'),
  camp(ZoneId.Rhine, 'rh-mill', 'The Haunted Mill', -40, 400, [11, 3, 3, 4], 410, 'quiver-well'),
  camp(ZoneId.Rhine, 'rh-quarry', 'The Slate Quarry', 120, -390, [10, 3, 2, 3], 390),
  camp(ZoneId.Anatolia, 'an-caravan', 'The Raided Caravanserai', 390, -40, [11, 3, 3, 4], 420, 'charm-feather'),
  camp(ZoneId.Anatolia, 'an-underground', 'The Underground City', 330, 120, [10, 3, 3, 3], 400, 'herb'),
  camp(ZoneId.Anatolia, 'an-castle', 'Uçhisar Rock', -20, 380, [11, 3, 3, 4], 420, 'quiver-well'),
  camp(ZoneId.Anatolia, 'an-quarry', 'The Marble Quarry', 140, -380, [10, 3, 2, 3], 400),
  camp(ZoneId.Poland, 'pl-toll', 'The Teutonic Toll House', 390, -40, [11, 3, 3, 4], 430, 'charm-feather'),
  camp(ZoneId.Poland, 'pl-amber', 'The Amber Smugglers’ Barn', 330, 120, [10, 3, 3, 3], 410, 'herb'),
  camp(ZoneId.Poland, 'pl-saltroad', 'The Old Salt Road', -340, -200, [11, 3, 3, 4], 430, 'quiver-well'),
  camp(ZoneId.Poland, 'pl-quarry', 'The Limestone Quarry', 140, -380, [10, 3, 2, 3], 410),
  camp(ZoneId.France, 'fr-mill', 'The Burnt Windmill', 390, -40, [11, 3, 3, 4], 440, 'charm-feather'),
  camp(ZoneId.France, 'fr-abbey', 'The Ruined Abbey', 330, 120, [10, 3, 3, 3], 420, 'herb'),
  camp(ZoneId.France, 'fr-smugglers', 'The Smugglers’ Cove', -340, -200, [11, 3, 3, 4], 440, 'quiver-well'),
  camp(ZoneId.France, 'fr-quarry', 'The Chalk Quarry', 140, -380, [10, 3, 2, 3], 420),
  camp(ZoneId.Mexico, 'mx-salt', 'The Raided Salt Works', 390, -40, [11, 3, 3, 4], 450, 'charm-feather'),
  camp(ZoneId.Mexico, 'mx-obsidian', 'The Obsidian Mine', 330, 120, [10, 3, 3, 3], 430, 'herb'),
  camp(ZoneId.Mexico, 'mx-landing', 'The Smugglers’ Canoe Landing', -340, -200, [11, 3, 3, 4], 450, 'quiver-well'),
  camp(ZoneId.Mexico, 'mx-quarry', 'The Basalt Quarry', 120, -400, [10, 3, 2, 3], 430),
  camp(ZoneId.Ayutthaya, 'ay-barn', 'The Burnt Rice Barn', 60, 320, [11, 3, 3, 4], 460, 'charm-feather'),
  camp(ZoneId.Ayutthaya, 'ay-cave', 'The Pirates’ Cave', 140, -300, [10, 3, 3, 3], 440, 'herb'),
  camp(ZoneId.Ayutthaya, 'ay-wat', 'The Sunken Wat', -110, 300, [11, 3, 3, 4], 460, 'quiver-well'),
  camp(ZoneId.Ayutthaya, 'ay-quarry', 'The Laterite Quarry', -60, -330, [10, 3, 2, 3], 440),
  camp(ZoneId.Nile, 'eg-quarry', 'The Granite Quarry', 180, 300, [11, 3, 3, 4], 470, 'charm-feather'),
  camp(ZoneId.Nile, 'eg-tomb', 'The Robbed Tomb', -260, -150, [10, 3, 3, 3], 450, 'herb'),
  camp(ZoneId.Nile, 'eg-oasis', 'The Raided Oasis', 250, -200, [11, 3, 3, 4], 470, 'quiver-well'),
  camp(ZoneId.Nile, 'eg-landing', 'The Smugglers’ Landing', 50, 100, [10, 3, 2, 3], 450),
];

/** mulberry32 (kept local so shared code has no renderer imports). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SHRINES_PER_ZONE = 10;
export const CAMP_TRIGGER = 85;
export const SHRINE_RADIUS = 3.2;

/** Seeded shrine spots in a ring from 120 m to 460 m, spread around the compass. */
export function shrinesFor(zone: ZoneId): ShrineDef[] {
  const r = rng(7700 + zone * 131);
  const out: ShrineDef[] = [];
  for (let i = 0; i < SHRINES_PER_ZONE; i++) {
    const a = ((i + r() * 0.7) / SHRINES_PER_ZONE) * Math.PI * 2;
    let d = 120 + r() * 340;
    // Highlands: keep shrines out of the loch (step outward until the shore).
    while (zone === ZoneId.Highlands && d < 460 && inLoch(Math.sin(a) * d, Math.cos(a) * d)) d += 12;
    // Yamato: off the lake; Joseon: out of the river.
    while (zone === ZoneId.Yamato && d < 460 && inLake(Math.sin(a) * d, Math.cos(a) * d)) d += 12;
    while (zone === ZoneId.Joseon && d < 460 && inRiver(Math.sin(a) * d, Math.cos(a) * d)) d += 12;
    // Anuradhapura: out of the tank.
    while (zone === ZoneId.Anuradhapura && d < 460 && inTank(Math.sin(a) * d, Math.cos(a) * d)) d += 12;
    while (zone === ZoneId.Bagan && d < 460 && (Math.abs(Math.sin(a) * d - baganRiverX(Math.cos(a) * d)) < 34 || Math.hypot(Math.sin(a) * d - BAGAN.popa[0], Math.cos(a) * d - BAGAN.popa[1]) < 40)) d += 12;
    // Yala: shrines out at sea come back in to the land (step inward to the beach), and off Sithulpawwa's dome.
    while (zone === ZoneId.Yala && d > 60 && Math.sin(a) * d > yalaCoastX(Math.cos(a) * d) - 24) d -= 12;
    while (zone === ZoneId.Yala && d < 460 && Math.hypot(Math.sin(a) * d - YALA.sithulpawwa[0], Math.cos(a) * d - YALA.sithulpawwa[1]) < 46) d += 12;
    // The Middle Kingdom: out of the Li River and off the karst towers.
    while (zone === ZoneId.China && d < 460 && (Math.abs(Math.sin(a) * d - chinaRiverX(Math.cos(a) * d)) < 30 || CHINA.karsts.some(([kx, kz, kr]) => Math.hypot(Math.sin(a) * d - kx, Math.cos(a) * d - kz) < kr + 6))) d += 12;
    // The Birch Kingdom: out of Lake Svetloyar.
    while (zone === ZoneId.Rus && d < 460 && Math.hypot(Math.sin(a) * d - RUS.lake[0], Math.cos(a) * d - RUS.lake[1]) < RUS.lakeR + 10) d += 12;
    // The Green Sea: out of the river and the lagoon, and off the tepui.
    while (zone === ZoneId.Amazon && d < 460 && (Math.abs(Math.cos(a) * d - amazonRiverZ(Math.sin(a) * d)) < AMAZON.riverW + 10 || Math.hypot(Math.sin(a) * d - AMAZON.tepui[0], Math.cos(a) * d - AMAZON.tepui[1]) < AMAZON.tepuiR + 10 || Math.hypot(Math.sin(a) * d - AMAZON.lagoon[0], Math.cos(a) * d - AMAZON.lagoon[1]) < AMAZON.lagoonR + 8)) d += 12;
    // The Rhineland: out of the river, off the Lorelei and the castle hill.
    while (zone === ZoneId.Rhine && d < 460 && (Math.abs(Math.sin(a) * d - rhineRiverX(Math.cos(a) * d)) < RHINE.riverW + 10 || Math.hypot(Math.sin(a) * d - RHINE.lorelei[0], Math.cos(a) * d - RHINE.lorelei[1]) < RHINE.loreleiR + 10 || Math.hypot(Math.sin(a) * d - RHINE.castle[0], Math.cos(a) * d - RHINE.castle[1]) < 40)) d += 12;
    // Anatolia: out of the lake, off Nemrut and the travertine.
    while (zone === ZoneId.Anatolia && d < 460 && (Math.hypot(Math.sin(a) * d - ANATOLIA.lake[0], Math.cos(a) * d - ANATOLIA.lake[1]) < ANATOLIA.lakeR + 10 || Math.hypot(Math.sin(a) * d - ANATOLIA.nemrut[0], Math.cos(a) * d - ANATOLIA.nemrut[1]) < 70 || Math.hypot(Math.sin(a) * d - ANATOLIA.pamukkale[0], Math.cos(a) * d - ANATOLIA.pamukkale[1]) < ANATOLIA.pamukkaleR + 6)) d += 12;
    // Poland: out of Morskie Oko, off Wawel's crag and Malbork's mound.
    while (zone === ZoneId.Poland && d < 460 && (Math.hypot(Math.sin(a) * d - POLAND.lake[0], Math.cos(a) * d - POLAND.lake[1]) < POLAND.lakeR + 10 || Math.hypot(Math.sin(a) * d - POLAND.wawel[0], Math.cos(a) * d - POLAND.wawel[1]) < 30 || Math.hypot(Math.sin(a) * d - POLAND.malbork[0], Math.cos(a) * d - POLAND.malbork[1]) < 40)) d += 12;
    // France: out of the bay, off the Mount and Chambord's terrace.
    while (zone === ZoneId.France && d < 460 && (Math.hypot(Math.sin(a) * d - FRANCE.bay[0], Math.cos(a) * d - FRANCE.bay[1]) < FRANCE.bayR + 10 || Math.hypot(Math.sin(a) * d - FRANCE.chambord[0], Math.cos(a) * d - FRANCE.chambord[1]) < 50)) d += 12;
    // The Valley of Mexico: out of the lake round the city, off the pyramids.
    // The Nile: out of the river.
    while (zone === ZoneId.Nile && d < 460 && Math.abs(Math.sin(a) * d - nileRiverX(Math.cos(a) * d)) < 32) d += 12;
    // Ayutthaya and Hạ Long Bay: off the rivers round the city and out of the sea.
    while (zone === ZoneId.Ayutthaya && d < 460 && ((Math.hypot(Math.sin(a) * d + 200, Math.cos(a) * d + 60) > 84 + AYUTTHAYA.riverIn - 6 && Math.hypot(Math.sin(a) * d + 200, Math.cos(a) * d + 60) < 84 + AYUTTHAYA.riverOut + 8) || Math.sin(a) * d > AYUTTHAYA.shoreX - 24)) d += 12;
    while (zone === ZoneId.Mexico && d < 460 && ((Math.hypot(Math.sin(a) * d - 260, Math.cos(a) * d + 250) > 84 + MEXICO.lakeIn - 6 && Math.hypot(Math.sin(a) * d - 260, Math.cos(a) * d + 250) < 84 + MEXICO.lakeOut + 8) || Math.hypot(Math.sin(a) * d - MEXICO.sun[0], Math.cos(a) * d - MEXICO.sun[1]) < 50 || Math.hypot(Math.sin(a) * d - MEXICO.moon[0], Math.cos(a) * d - MEXICO.moon[1]) < 36)) d += 12;
    while (zone === ZoneId.Kandy && d < 460 && (Math.hypot((Math.sin(a) * d - KANDY.lake[0]) / KANDY.lakeA, (Math.cos(a) * d - KANDY.lake[1]) / KANDY.lakeB) < 1.3 || Math.hypot(Math.sin(a) * d - KANDY.peak[0], Math.cos(a) * d - KANDY.peak[1]) < 60)) d += 12;
    while (zone === ZoneId.Lankapura && d < 460 && ((Math.cos(a) * d < LANKAPURA.pool[1] + 10 && Math.abs(Math.sin(a) * d - lankapuraRiverX(Math.cos(a) * d)) < 24) || Math.hypot(Math.sin(a) * d - LANKAPURA.palace[0], Math.cos(a) * d - LANKAPURA.palace[1]) < 40 || Math.abs(Math.sin(a) * d - LANKAPURA.cliffX + 10) < 16)) d += 12;
    while (zone === ZoneId.Himalaya && d < 460 && (Math.abs(Math.cos(a) * d - himalRiverZ(Math.sin(a) * d)) < 20 || Math.hypot((Math.sin(a) * d - HIMAL.lake[0]) / HIMAL.lakeA, (Math.cos(a) * d - HIMAL.lake[1]) / HIMAL.lakeB) < 1.2)) d += 12;
    while (zone === ZoneId.Angkor && d < 460 && (Math.hypot((Math.sin(a) * d - ANGKOR.lake[0]) / ANGKOR.lakeA, (Math.cos(a) * d - ANGKOR.lake[1]) / ANGKOR.lakeB) < 1.2 || (Math.abs(Math.sin(a) * d - ANGKOR.wat[0]) < 70 && Math.abs(Math.cos(a) * d - ANGKOR.wat[1]) < 62))) d += 12;
    while (zone === ZoneId.SilkRoad && d < 460 && Math.hypot((Math.sin(a) * d - SILK.oasis[0]) / SILK.oasisA, (Math.cos(a) * d - SILK.oasis[1]) / SILK.oasisB) < 1.2) d += 12;
    out.push({ id: `sh-${zone}-${i}`, zone, x: Math.round(Math.sin(a) * d), z: Math.round(Math.cos(a) * d) });
  }
  return out;
}

function inLake(x: number, z: number): boolean {
  return Math.hypot((x - YAMATO.lake[0]) / YAMATO.lakeA, (z - YAMATO.lake[1]) / YAMATO.lakeB) < 1.15 || Math.hypot(x - YAMATO.kofun[0], z - (YAMATO.kofun[1] - 13)) < 52;
}

function inTank(x: number, z: number): boolean {
  return Math.hypot((x - ANURADHA.tank[0]) / ANURADHA.tankA, (z - ANURADHA.tank[1]) / ANURADHA.tankB) < 1.15;
}

function inRiver(x: number, z: number): boolean {
  return Math.abs(x - (JOSEON.riverX + JOSEON.riverAmp * Math.sin(z * JOSEON.riverFreq))) < 26;
}

function inLoch(x: number, z: number): boolean {
  const ld = Math.abs(z - (HIGHLANDS.lochZ + HIGHLANDS.lochAmp * Math.sin(x * HIGHLANDS.lochFreq)));
  return x < 230 && ld < HIGHLANDS.lochWidth * 0.9;
}

export function campsFor(zone: ZoneId): CampDef[] {
  return CAMPS.filter((c) => c.zone === zone);
}

/** Shard bonus for collecting every shrine in a zone. */
export const SHRINE_SET_REWARD = { shards: 300, item: 'charm-lotus' };
