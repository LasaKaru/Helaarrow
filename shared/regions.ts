/**
 * Online regions (W4): where a player is, so quick match and the room list
 * put them with players near them (low ping) who speak their language.
 *
 * The region is guessed from the device's time zone (no location lookup, no
 * network call) and can be set by hand in Settings. Each region names the
 * time-zone areas it covers; a game server can also say which region it is
 * in (REGION) so the client can pick the closest of several servers.
 * Pure: shared by the game, the server and tests.
 */

export interface Region {
  id: string;
  name: string;
}

export const REGIONS: readonly Region[] = [
  { id: 'na-east', name: 'North America (East)' },
  { id: 'na-west', name: 'North America (West)' },
  { id: 'sa', name: 'South America' },
  { id: 'eu-west', name: 'Europe (West)' },
  { id: 'eu-east', name: 'Europe (East)' },
  { id: 'ru', name: 'Russia & Central Asia' },
  { id: 'me', name: 'Middle East & Africa' },
  { id: 'in', name: 'South Asia' },
  { id: 'sea', name: 'Southeast Asia' },
  { id: 'cn', name: 'China' },
  { id: 'ea', name: 'East Asia' },
  { id: 'oce', name: 'Oceania' },
];

const IDS = new Set(REGIONS.map((r) => r.id));

export function isRegion(id: unknown): id is string {
  return typeof id === 'string' && IDS.has(id);
}

export function regionName(id: string): string {
  return REGIONS.find((r) => r.id === id)?.name ?? id;
}

/** Specific zones first (they would otherwise fall under a broader prefix). */
const ZONES: [RegExp, string][] = [
  [/^Asia\/(Shanghai|Chongqing|Harbin|Urumqi|Kashgar)$/, 'cn'],
  [/^Asia\/(Hong_Kong|Macau|Taipei|Tokyo|Seoul|Pyongyang)$/, 'ea'],
  [/^Asia\/(Kolkata|Calcutta|Colombo|Dhaka|Karachi|Kathmandu|Thimphu|Kabul)$/, 'in'],
  [/^Asia\/(Yekaterinburg|Omsk|Novosibirsk|Krasnoyarsk|Irkutsk|Yakutsk|Vladivostok|Magadan|Kamchatka|Almaty|Tashkent|Bishkek|Dushanbe|Ashgabat|Samarkand|Qyzylorda|Aqtobe)$/, 'ru'],
  [/^Asia\/(Bangkok|Ho_Chi_Minh|Saigon|Jakarta|Makassar|Jayapura|Kuala_Lumpur|Singapore|Manila|Yangon|Rangoon|Phnom_Penh|Vientiane|Brunei)$/, 'sea'],
  [/^Asia\/(Dubai|Riyadh|Tehran|Baghdad|Qatar|Kuwait|Bahrain|Muscat|Amman|Beirut|Damascus|Jerusalem|Tel_Aviv|Baku|Tbilisi|Yerevan)$/, 'me'],
  [/^Europe\/(Moscow|Samara|Volgograd|Kirov|Saratov|Ulyanovsk|Astrakhan|Kaliningrad|Minsk)$/, 'ru'],
  [/^Europe\/(Warsaw|Kyiv|Kiev|Bucharest|Sofia|Athens|Helsinki|Riga|Tallinn|Vilnius|Budapest|Prague|Bratislava|Belgrade|Zagreb|Ljubljana|Sarajevo|Skopje|Tirane|Chisinau|Istanbul)$/, 'eu-east'],
  [/^(Europe|Atlantic\/(Reykjavik|Canary|Madeira|Faroe))\//, 'eu-west'],
  [/^America\/(Los_Angeles|Vancouver|Tijuana|Phoenix|Denver|Edmonton|Boise|Anchorage|Juneau|Whitehorse|Yellowknife|Hermosillo|Mazatlan|Chihuahua)$/, 'na-west'],
  [/^Pacific\/Honolulu$/, 'na-west'],
  [/^America\/(Sao_Paulo|Argentina\/.+|Buenos_Aires|Santiago|Bogota|Lima|Caracas|Montevideo|Asuncion|La_Paz|Guayaquil|Fortaleza|Recife|Bahia|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Rio_Branco|Maceio|Araguaina|Paramaribo|Cayenne|Guyana)$/, 'sa'],
  [/^America\//, 'na-east'],
  [/^Africa\//, 'me'],
  [/^(Australia|Pacific\/(Auckland|Fiji|Guam|Port_Moresby|Noumea|Tongatapu|Apia))\b/, 'oce'],
  [/^Asia\//, 'ea'],
];

/** The region for an IANA time zone ('Europe/Berlin' → 'eu-west'); unknown zones fall back to Western Europe. */
export function regionFromTimeZone(tz: string | undefined | null): string {
  if (!tz) return 'eu-west';
  for (const [re, id] of ZONES) if (re.test(tz)) return id;
  return 'eu-west';
}

/** The device's region, from its time zone (no network). */
export function detectRegion(): string {
  try {
    return regionFromTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return 'eu-west';
  }
}

/** Neighbouring regions (a quick match looks here before the whole world). */
const NEAR: Record<string, readonly string[]> = {
  'na-east': ['na-west', 'sa', 'eu-west'],
  'na-west': ['na-east', 'oce', 'ea'],
  sa: ['na-east', 'na-west', 'eu-west'],
  'eu-west': ['eu-east', 'na-east', 'me'],
  'eu-east': ['eu-west', 'ru', 'me'],
  ru: ['eu-east', 'eu-west', 'cn'],
  me: ['eu-east', 'eu-west', 'in'],
  in: ['sea', 'me', 'ea'],
  sea: ['ea', 'in', 'oce'],
  cn: ['ea', 'sea', 'ru'],
  ea: ['cn', 'sea', 'oce'],
  oce: ['sea', 'ea', 'na-west'],
};

/** How close two regions are for matchmaking: 0 = same, 1 = neighbours, 2 = elsewhere. */
export function regionDistance(a: string | undefined, b: string | undefined): number {
  if (!a || !b) return 2;
  if (a === b) return 0;
  return NEAR[a]?.includes(b) ? 1 : 2;
}

export interface ServerEntry {
  region: string;
  url: string;
}

/**
 * Game servers from build configuration (VITE_GAME_SERVERS, a JSON list of
 * { region, url }); invalid entries are dropped. An empty list means "the
 * server this page came from" (or the desktop's built-in one).
 */
export function parseServers(raw: unknown): ServerEntry[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((s): s is ServerEntry => !!s && typeof s === 'object' && isRegion((s as ServerEntry).region) && typeof (s as ServerEntry).url === 'string' && /^https?:\/\/[^\s"'<>]+$/.test((s as ServerEntry).url))
    .map((s) => ({ region: s.region, url: s.url.replace(/\/+$/, '') }))
    .slice(0, 16);
}

/**
 * Which server to play on: the lowest measured ping; without any ping
 * answer, the one in (or nearest) the player's region; null when none.
 */
export function pickServer(servers: readonly ServerEntry[], pings: ReadonlyMap<string, number>, region: string): ServerEntry | null {
  if (!servers.length) return null;
  const answered = servers.filter((s) => pings.has(s.url)).sort((a, b) => pings.get(a.url)! - pings.get(b.url)!);
  if (answered.length) return answered[0];
  return [...servers].sort((a, b) => regionDistance(region, a.region) - regionDistance(region, b.region))[0];
}
