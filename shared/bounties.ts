import { CITIES, ZoneId } from './terrain';

/**
 * Co-op contracts (README §12.6): a contract board on each secret city's
 * square offers Red Quill marks built for a party. Twin Marks: two
 * lieutenants at posts far apart must fall within a few seconds of each
 * other, or the survivor bolts for a gate. Silent Hand: a mark with a guard
 * that must die before anyone raises the alarm. Both work solo, and the
 * guard grows with the party. The host runs them and tells the room.
 */
export type BountyKind = 'twin' | 'silent';

export interface BountyMark {
  name: string;
  x: number;
  z: number;
}

export interface BountyDef {
  id: string;
  kind: BountyKind;
  title: string;
  pitch: string;
  marks: BountyMark[];
  /** Guards per mark for one archer (more join for each partner). */
  guards: number;
  reward: { xp: number; shards: number };
  /** Twin Marks: extra for dropping both inside the window. */
  bonus?: { xp: number; shards: number };
}

/** Twin Marks: seconds between the two kills that still count as together. */
export const TWIN_WINDOW = 12;
/** After the window the survivor has this long before it reaches a gate (it really runs). */
export const MAX_GUARDS = 8;
/** Contracts can be taken again after this long. */
export const BOUNTY_COOLDOWN = 240;

/** Extra guards per partner, capped. */
export function guardsFor(base: number, players: number): number {
  return Math.min(MAX_GUARDS, base + 2 * Math.max(0, players - 1));
}

/** Were the two kills close enough together? */
export function inSync(a: number | null, b: number | null): boolean {
  return a !== null && b !== null && Math.abs(a - b) <= TWIN_WINDOW;
}

const at = (zone: ZoneId, dx: number, dz: number): [number, number] => [CITIES[zone].x + dx, CITIES[zone].z + dz];
/** On the ring street at angle `a` (0 north). */
const ring = (zone: ZoneId, a: number): [number, number] => {
  const r = Math.round(CITIES[zone].r * 0.58);
  return at(zone, Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r));
};
/** Just inside the gate at angle `a`. */
const gate = (zone: ZoneId, a: number): [number, number] => {
  const r = CITIES[zone].r - 8;
  return at(zone, Math.round(Math.sin(a) * r), Math.round(Math.cos(a) * r));
};
const mark = (name: string, p: [number, number]): BountyMark => ({ name, x: p[0], z: p[1] });

/** The board stands at the north edge of each city square. */
export function boardPos(zone: ZoneId): [number, number] {
  return at(zone, 0, 11.5);
}

const Q = Math.PI / 2;
export const BOUNTIES: Record<ZoneId, BountyDef[]> = {
  [ZoneId.Meadows]: [
    { id: 'b-ravens-twins', kind: 'twin', title: 'The Raven Twins', pitch: 'Two Quill couriers carry the same cipher, one at each end of the ring street. Drop one and the other burns it — unless both fall together.', marks: [mark('Corvin Hale', ring(ZoneId.Meadows, Q * 0.5)), mark('Corva Hale', ring(ZoneId.Meadows, Q * 2.5))], guards: 1, reward: { xp: 260, shards: 160 }, bonus: { xp: 200, shards: 120 } },
    { id: 'b-ravens-silent', kind: 'silent', title: 'The Bell-Ringer’s Debt', pitch: 'The Quill’s paymaster counts coin by the south gate. If his guard so much as shouts, he is gone for good. Quietly, archer.', marks: [mark('Paymaster Grell', gate(ZoneId.Meadows, Q * 2))], guards: 3, reward: { xp: 380, shards: 220 } },
  ],
  [ZoneId.Lanka]: [
    { id: 'b-galle-twins', kind: 'twin', title: 'Salt and Pepper', pitch: 'The Quill’s harbour factors keep two ledgers, at two ends of the fort. Close both books at once, or one sails at dawn.', marks: [mark('Factor Vos', ring(ZoneId.Lanka, Q * 1.5)), mark('Factor Mendis', ring(ZoneId.Lanka, Q * 3.5))], guards: 1, reward: { xp: 260, shards: 160 }, bonus: { xp: 200, shards: 120 } },
    { id: 'b-galle-silent', kind: 'silent', title: 'The Lighthouse Keeper', pitch: 'A Quill signaller sits by the north gate, ready to light the warning lamp. Let no guard see you, or the whole fort will know.', marks: [mark('Signaller Rook', gate(ZoneId.Lanka, 0))], guards: 3, reward: { xp: 380, shards: 220 } },
  ],
  [ZoneId.Wonders]: [
    { id: 'b-kings-twins', kind: 'twin', title: 'The Fog Brothers', pitch: 'Two printers set the Quill’s lies in type, a street apart in the fog. Stop both presses at once, or the morning papers carry their poison.', marks: [mark('Silas Penn', ring(ZoneId.Wonders, Q * 0.25)), mark('Abel Penn', ring(ZoneId.Wonders, Q * 2.25))], guards: 1, reward: { xp: 260, shards: 160 }, bonus: { xp: 200, shards: 120 } },
    { id: 'b-kings-silent', kind: 'silent', title: 'The Magistrate’s Clerk', pitch: 'The clerk who signs the Quill’s warrants waits by the east gate. One cry from his guard and he burns every page.', marks: [mark('Clerk Ambrose', gate(ZoneId.Wonders, Q))], guards: 3, reward: { xp: 380, shards: 220 } },
  ],
  [ZoneId.Highlands]: [
    { id: 'b-dun-twins', kind: 'twin', title: 'The Piper and the Drum', pitch: 'The Thane’s signallers, a piper and a drummer, stand at opposite ends of the high street. Silence both tunes together, or the castle wakes.', marks: [mark('Piper Dougal', ring(ZoneId.Highlands, Q * 1.25)), mark('Drummer Kerr', ring(ZoneId.Highlands, Q * 3.25))], guards: 1, reward: { xp: 280, shards: 170 }, bonus: { xp: 220, shards: 130 } },
    { id: 'b-dun-silent', kind: 'silent', title: 'The Tithe-Taker', pitch: 'Corrach’s tithe-taker counts the crofters’ silver by the west port. Take him quietly — if his men cry out, he rides for the castle.', marks: [mark('Tithe-taker Moray', gate(ZoneId.Highlands, Q * 3))], guards: 3, reward: { xp: 400, shards: 230 } },
  ],
  [ZoneId.Yamato]: [
    { id: 'b-kyo-twins', kind: 'twin', title: 'The Masked Kabuki Pair', pitch: 'Two Quill agents perform as masked actors at opposite ends of the high street, passing orders in their lines. Strike both before the curtain falls, or the survivor slips into the crowd.', marks: [mark('Masked Actor Raizō', ring(ZoneId.Yamato, Q * 0.75)), mark('Masked Actor Kōen', ring(ZoneId.Yamato, Q * 2.75))], guards: 1, reward: { xp: 290, shards: 175 }, bonus: { xp: 230, shards: 135 } },
    { id: 'b-kyo-silent', kind: 'silent', title: 'The Rice Broker', pitch: 'The Quill’s rice broker hoards the town’s grain by the east gate. If his ronin so much as draw steel, he flees to the castle. Quietly.', marks: [mark('Broker Denzaemon', gate(ZoneId.Yamato, Q))], guards: 3, reward: { xp: 410, shards: 235 } },
  ],
  [ZoneId.Joseon]: [
    { id: 'b-han-twins', kind: 'twin', title: 'The Magistrate’s Two Seals', pitch: 'A corrupt magistrate split his seal between two clerks, one at each end of the ring street. Together they can sign away the city. Take both seals at once.', marks: [mark('Clerk Yun', ring(ZoneId.Joseon, Q * 0.5)), mark('Clerk Baek', ring(ZoneId.Joseon, Q * 2.5))], guards: 1, reward: { xp: 290, shards: 175 }, bonus: { xp: 230, shards: 135 } },
    { id: 'b-han-silent', kind: 'silent', title: 'The Beacon Keeper', pitch: 'A Quill traitor keeps the signal fire by the north gate. One shout from his guard and the beacons will call the Quill’s army down the valley.', marks: [mark('Beacon Keeper Gu', gate(ZoneId.Joseon, 0))], guards: 3, reward: { xp: 410, shards: 235 } },
  ],
  [ZoneId.Anuradhapura]: [
    { id: 'b-vij-twins', kind: 'twin', title: 'The Two Tax Ledgers', pitch: 'The Quill’s tax gatherers split the royal ledger in two, one half at each end of the ring street. Burn one and the other doubles the tax. Take both at once.', marks: [mark('Gatherer Siriwardana', ring(ZoneId.Anuradhapura, Q * 0.5)), mark('Gatherer Ekanayake', ring(ZoneId.Anuradhapura, Q * 2.5))], guards: 1, reward: { xp: 300, shards: 180 }, bonus: { xp: 240, shards: 140 } },
    { id: 'b-vij-silent', kind: 'silent', title: 'The Relic Thief', pitch: 'A Quill agent bought a temple relic from a corrupt keeper and waits by the west gate for his cart. If his guard raises the conch, he is gone with it.', marks: [mark('Relic Broker Danton', gate(ZoneId.Anuradhapura, Q * 3))], guards: 3, reward: { xp: 420, shards: 240 } },
  ],
  [ZoneId.SilkRoad]: [
    { id: 'b-mar-twins', kind: 'twin', title: 'The Two Seals of the Bazaar', pitch: 'The Quill’s money-changers set the price of silk from two stalls at opposite ends of the bazaar. Close both stalls at once, or the survivor buys the whole city.', marks: [mark('Money-changer Navid', ring(ZoneId.SilkRoad, Q * 0.5)), mark('Money-changer Darius', ring(ZoneId.SilkRoad, Q * 2.5))], guards: 1, reward: { xp: 310, shards: 185 }, bonus: { xp: 250, shards: 145 } },
    { id: 'b-mar-silent', kind: 'silent', title: 'The Caravan Spy', pitch: 'A Quill spy counts the caravans at the south gate and sends his tallies east by pigeon. If his guard so much as shouts, the birds fly. Quietly.', marks: [mark('Tally-keeper Barzin', gate(ZoneId.SilkRoad, Q * 2))], guards: 3, reward: { xp: 430, shards: 245 } },
  ],
  [ZoneId.Angkor]: [
    { id: 'b-yas-twins', kind: 'twin', title: 'The Two Temple Treasurers', pitch: 'The Quill bought two treasurers of the royal temple, one at each end of the ring street, and they are melting the gold leaf off the gods. Take both together.', marks: [mark('Treasurer Sokha', ring(ZoneId.Angkor, Q * 0.5)), mark('Treasurer Vanna', ring(ZoneId.Angkor, Q * 2.5))], guards: 1, reward: { xp: 320, shards: 190 }, bonus: { xp: 260, shards: 150 } },
    { id: 'b-yas-silent', kind: 'silent', title: 'The Dam Keeper', pitch: 'A Quill agent holds the key to the city’s water gates by the north gate. One shout from his guard and he opens them — and the floods take the lower town.', marks: [mark('Dam Keeper Rithy', gate(ZoneId.Angkor, 0))], guards: 3, reward: { xp: 440, shards: 250 } },
  ],
  [ZoneId.Himalaya]: [
    { id: 'b-dzo-twins', kind: 'twin', title: 'The Two Salt Traders', pitch: 'Two Quill salt traders set the price of every grain that crosses the passes, one at each end of the ring street. Close both stalls together or the survivor flees over the mountains.', marks: [mark('Trader Norbu', ring(ZoneId.Himalaya, Q * 0.5)), mark('Trader Dorje', ring(ZoneId.Himalaya, Q * 2.5))], guards: 1, reward: { xp: 330, shards: 195 }, bonus: { xp: 270, shards: 155 } },
    { id: 'b-dzo-silent', kind: 'silent', title: 'The Horn Blower', pitch: 'A Quill traitor waits by the west gate with a great horn to call the raiders down from the passes. One shout from his guard and he blows it. Quietly, archer.', marks: [mark('Horn Blower Tashi', gate(ZoneId.Himalaya, Q * 3))], guards: 3, reward: { xp: 450, shards: 255 } },
  ],
  [ZoneId.Bagan]: [
    { id: 'b-ari-twins', kind: 'twin', title: 'The Two Gold-Leaf Thieves', pitch: 'Two Quill thieves are scraping the gold leaf off the pagodas, one at each end of the ring street. Catch both together, or the survivor melts the lot and is gone downriver.', marks: [mark('Thief Nyunt', ring(ZoneId.Bagan, Q * 0.5)), mark('Thief Saw', ring(ZoneId.Bagan, Q * 2.5))], guards: 1, reward: { xp: 350, shards: 205 }, bonus: { xp: 290, shards: 165 } },
    { id: 'b-ari-silent', kind: 'silent', title: 'The Gong Thief', pitch: 'A Quill agent by the north gate means to strike the great gong and call the ogres down on the city. One shout from his guard and he swings. Quietly, archer.', marks: [mark('Gong Thief Maung', gate(ZoneId.Bagan, 0))], guards: 3, reward: { xp: 470, shards: 265 } },
  ],
  [ZoneId.Lankapura]: [
    { id: 'b-ala-twins', kind: 'twin', title: 'The Two Mask Forgers', pitch: 'Two Quill forgers are carving false masks of the king, one at each end of the ring street, and selling them as relics. Take both at once, or the survivor burns the workshop and the proof with it.', marks: [mark('Forger Sena', ring(ZoneId.Lankapura, Q * 0.5)), mark('Forger Wijaya', ring(ZoneId.Lankapura, Q * 2.5))], guards: 1, reward: { xp: 360, shards: 210 }, bonus: { xp: 300, shards: 170 } },
    { id: 'b-ala-silent', kind: 'silent', title: 'The Conch Thief', pitch: 'A Quill agent by the north gate has stolen the temple conch and means to blow it to call the Yakshas down from the hills. One shout from his guard and he will. Quietly, archer.', marks: [mark('Conch Thief Bandara', gate(ZoneId.Lankapura, 0))], guards: 3, reward: { xp: 480, shards: 270 } },
  ],
  [ZoneId.Kandy]: [
    { id: 'b-sen-twins', kind: 'twin', title: 'The Two Lamp Thieves', pitch: 'Two Quill thieves are stealing the oil from the temple lamps and selling it on, one at each end of the ring street. Take both at once, or the survivor pours the lot into the lake and the proof with it.', marks: [mark('Thief Ranjith', ring(ZoneId.Kandy, Q * 0.5)), mark('Thief Upali', ring(ZoneId.Kandy, Q * 2.5))], guards: 1, reward: { xp: 370, shards: 215 }, bonus: { xp: 310, shards: 175 } },
    { id: 'b-sen-silent', kind: 'silent', title: 'The Drum Cutter', pitch: 'A Quill agent by the north gate means to slit the skins of the perahera drums before the procession. One shout from his guard and he does it. Quietly, archer.', marks: [mark('Drum Cutter Wimal', gate(ZoneId.Kandy, 0))], guards: 3, reward: { xp: 490, shards: 275 } },
  ],
  [ZoneId.Yala]: [
    { id: 'b-mah-twins', kind: 'twin', title: 'The Two Poachers', pitch: 'Two Quill poachers sell leopard skins out of Mahagama, one at each end of the ring street. Take both at once, or the survivor warns the hunters in the park and they scatter into the scrub.', marks: [mark('Poacher Siripala', ring(ZoneId.Yala, Q * 1)), mark('Poacher Karunadasa', ring(ZoneId.Yala, Q * 3))], guards: 1, reward: { xp: 390, shards: 225 }, bonus: { xp: 320, shards: 185 } },
    { id: 'b-mah-silent', kind: 'silent', title: 'The Well Salter', pitch: 'A Quill agent at the south gate is pouring sea salt into the town wells, a sack a night. One shout from his guard and he empties the lot. Quietly, archer.', marks: [mark('Salter Gamini', gate(ZoneId.Yala, Math.PI))], guards: 3, reward: { xp: 510, shards: 285 } },
  ],
  [ZoneId.China]: [
    { id: 'b-cha-twins', kind: 'twin', title: 'The Two Forgers', pitch: 'Two Quill forgers sell fake travel passes in Chang’an, one at each end of the ring street, and every pass lets another Yaksha through the gates. Take both at once, or the survivor burns the plates and runs for the river.', marks: [mark('Forger Liu', ring(ZoneId.China, Q * 1)), mark('Forger Zhao', ring(ZoneId.China, Q * 3))], guards: 1, reward: { xp: 400, shards: 230 }, bonus: { xp: 330, shards: 190 } },
    { id: 'b-cha-silent', kind: 'silent', title: 'The Lantern Thief', pitch: 'A Quill agent at the west gate steals the red lanterns from the doorways every night, and without them the houses have nothing to keep Nian away. One shout from his guards and he drops them all in the moat. Quietly, archer.', marks: [mark('Thief Gao', gate(ZoneId.China, Math.PI / 2))], guards: 3, reward: { xp: 520, shards: 290 } },
  ],
  [ZoneId.Rus]: [
    { id: 'b-rus-twins', kind: 'twin', title: 'The Two Moneylenders', pitch: 'Two Quill moneylenders work the ring street of Novgorod, one at each end, and every debt they write is paid in Yaksha ink. Take both at once, or the survivor burns the ledgers and flees into the wood.', marks: [mark('Usurer Kuzma', ring(ZoneId.Rus, Q * 1)), mark('Usurer Prokhor', ring(ZoneId.Rus, Q * 3))], guards: 1, reward: { xp: 420, shards: 240 }, bonus: { xp: 340, shards: 200 } },
    { id: 'b-rus-silent', kind: 'silent', title: 'The Letter Burner', pitch: 'A Quill agent at the east gate burns the birch-bark letters before they can be delivered, and the city is forgetting itself one letter at a time. One shout from his guards and he throws the whole sack in the brazier. Quietly, archer.', marks: [mark('Burner Yakim', gate(ZoneId.Rus, Math.PI / 2))], guards: 3, reward: { xp: 540, shards: 300 } },
  ],
  [ZoneId.Amazon]: [
    { id: 'b-ama-twins', kind: 'twin', title: 'The Two Rubber Barons', pitch: 'Two Quill rubber barons run Manaus from opposite ends of the ring street, and every ball of rubber they ship is paid for in Yaksha ink. Take both at once, or the survivor burns the ledgers and sails downriver.', marks: [mark('Baron Teodoro', ring(ZoneId.Amazon, Q * 1)), mark('Baron Lisboa', ring(ZoneId.Amazon, Q * 3))], guards: 1, reward: { xp: 440, shards: 250 }, bonus: { xp: 350, shards: 210 } },
    { id: 'b-ama-silent', kind: 'silent', title: 'The Dye Thief', pitch: 'A Quill agent at the east gate buys up every pot of urucum and genipapo dye in the city and pours it into the river. One shout from his guards and he tips the last pots over the wall. Quietly, archer.', marks: [mark('Thief Abílio', gate(ZoneId.Amazon, Math.PI / 2))], guards: 3, reward: { xp: 560, shards: 310 } },
  ],
  [ZoneId.Rhine]: [
    { id: 'b-rh-twins', kind: 'twin', title: 'The Two Robber Barons', pitch: 'Two Quill robber barons have chained the Rhine at Cologne and charge every boat a toll in colour. Take both at once, archer, or the survivor drops the chain and sinks the next barge to stop you.', marks: [mark('Baron von Kettel', ring(ZoneId.Rhine, Q * 1)), mark('Baron von Zoll', ring(ZoneId.Rhine, Q * 3))], guards: 1, reward: { xp: 460, shards: 260 }, bonus: { xp: 360, shards: 220 } },
    { id: 'b-rh-silent', kind: 'silent', title: 'The Forger of Clocks', pitch: 'A Quill clockmaker at the east gate is selling clocks that tell the wrong time, so every guard changes shift at the wrong hour. One shout from his men and he smashes the proofs. Quietly.', marks: [mark('Master Uhrwerk', gate(ZoneId.Rhine, Math.PI / 2))], guards: 3, reward: { xp: 580, shards: 320 } },
  ],
  [ZoneId.Anatolia]: [
    { id: 'b-an-twins', kind: 'twin', title: 'The Two Tax Farmers', pitch: 'Two Quill tax farmers have bought the right to tax Istanbul’s colours, and they take them street by street. Take both at once, archer, or the survivor burns the ledgers and the city never gets its colours back.', marks: [mark('Tax Farmer Kara', ring(ZoneId.Anatolia, Q * 1)), mark('Tax Farmer Demir', ring(ZoneId.Anatolia, Q * 3))], guards: 1, reward: { xp: 480, shards: 270 }, bonus: { xp: 370, shards: 230 } },
    { id: 'b-an-silent', kind: 'silent', title: 'The Tile Forger', pitch: 'A Quill forger at the east gate is selling grey tiles painted to look blue, and every mosque that buys them loses a little more colour. One shout from his guards and he breaks the moulds. Quietly.', marks: [mark('Forger Sahte', gate(ZoneId.Anatolia, Math.PI / 2))], guards: 3, reward: { xp: 600, shards: 330 } },
  ],
  [ZoneId.Poland]: [
    { id: 'b-pl-twins', kind: 'twin', title: 'The Two Toll Keepers', pitch: 'Two Quill toll keepers sit at the ends of the market square and charge every cart a colour to pass — the red of the beetroot, the gold of the rye. Take both at once, archer, or the other one runs with the strongbox and Kraków stays grey.', marks: [mark('Toll Keeper Szary', ring(ZoneId.Poland, Q * 1)), mark('Toll Keeper Blady', ring(ZoneId.Poland, Q * 3))], guards: 1, reward: { xp: 500, shards: 280 }, bonus: { xp: 380, shards: 240 } },
    { id: 'b-pl-silent', kind: 'silent', title: 'The Amber Counterfeiter', pitch: 'A Quill counterfeiter at the east gate is selling grey glass as Baltic amber, and every house that hangs one loses its warmth. One shout from his guards and he smashes the moulds. Quietly.', marks: [mark('Counterfeiter Fałsz', gate(ZoneId.Poland, Math.PI / 2))], guards: 3, reward: { xp: 620, shards: 340 } },
  ],
  [ZoneId.France]: [
    { id: 'b-fr-twins', kind: 'twin', title: 'The Two Tax Farmers of the Salt', pitch: 'Two Quill tax farmers have bought the salt tax of Paris and collect it in colour — the blue from the shutters, the red from the wine. Take both at once, archer, or the other burns the rolls and every house pays twice.', marks: [mark('Fermier Gris', ring(ZoneId.France, Q * 1)), mark('Fermier Terne', ring(ZoneId.France, Q * 3))], guards: 1, reward: { xp: 520, shards: 290 }, bonus: { xp: 390, shards: 250 } },
    { id: 'b-fr-silent', kind: 'silent', title: 'The Perfume Forger', pitch: 'A Quill forger at the east gate bottles grey water and sells it as lavender, and every house that wears it forgets what flowers smell like. One shout from his guards and he smashes the stills. Quietly.', marks: [mark('Forger Fadasse', gate(ZoneId.France, Math.PI / 2))], guards: 3, reward: { xp: 640, shards: 350 } },
  ],
  [ZoneId.Mexico]: [
    { id: 'b-mx-twins', kind: 'twin', title: 'The Two Tribute Counters', pitch: 'Two Quill tribute counters sit at the ends of the causeways and take a colour from every canoe and porter — the red of the cochineal, the green of the quetzal feather. Take both at once, archer, or the other burns the tally and the city pays it all again.', marks: [mark('Counter Tlilli', ring(ZoneId.Mexico, Q * 1)), mark('Counter Opochtli', ring(ZoneId.Mexico, Q * 3))], guards: 1, reward: { xp: 540, shards: 300 }, bonus: { xp: 400, shards: 260 } },
    { id: 'b-mx-silent', kind: 'silent', title: 'The Jade Forger', pitch: 'A Quill forger at the east gate is selling green-painted stone as jade, and every house that keeps it loses its luck. One shout from his guards and he smashes his paint pots. Quietly.', marks: [mark('Forger Pochotl', gate(ZoneId.Mexico, Math.PI / 2))], guards: 3, reward: { xp: 660, shards: 360 } },
  ],
  [ZoneId.Ayutthaya]: [
    { id: 'b-ay-twins', kind: 'twin', title: 'The Two River Tollmen', pitch: 'Two Quill tollmen have stretched chains across the river at both ends of the island and take a colour from every boat that passes — the gold off the temple roofs, the saffron off the monks’ robes. Take both at once, archer, or the other drops his chain and sinks the next boat out of spite.', marks: [mark('Tollman Khem', ring(ZoneId.Ayutthaya, Q * 1)), mark('Tollman Daeng', ring(ZoneId.Ayutthaya, Q * 3))], guards: 1, reward: { xp: 560, shards: 310 }, bonus: { xp: 410, shards: 270 } },
    { id: 'b-ay-silent', kind: 'silent', title: 'The Pearl Forger', pitch: 'A Quill forger by the east gate is selling painted glass as pearls from Hạ Long Bay, and every bride who wears them weeps on her wedding day. One shout from his guards and he throws the lot in the river. Quietly.', marks: [mark('Forger Sakda', gate(ZoneId.Ayutthaya, Math.PI / 2))], guards: 3, reward: { xp: 680, shards: 370 } },
  ],
  [ZoneId.Nile]: [
    { id: 'b-eg-twins', kind: 'twin', title: 'The Two Tomb Inspectors', pitch: 'Two Quill inspectors sit at the two fords of the river and take a colour from every boat and every porter — the blue of the faience, the gold of the funeral masks. Take both at once, archer, or the other burns his ledger and swears the tax was never paid.', marks: [mark('Inspector Hori', ring(ZoneId.Nile, Q * 1)), mark('Inspector Khay', ring(ZoneId.Nile, Q * 3))], guards: 1, reward: { xp: 580, shards: 320 }, bonus: { xp: 420, shards: 280 } },
    { id: 'b-eg-silent', kind: 'silent', title: 'The Papyrus Forger', pitch: 'A Quill forger by the east gate is selling blank papyrus as Books of the Dead, and every family that buries one with their father sends him into the dark with no map. One shout from his guards and he burns the lot. Quietly.', marks: [mark('Forger Pentu', gate(ZoneId.Nile, Math.PI / 2))], guards: 3, reward: { xp: 700, shards: 380 } },
  ],
  [ZoneId.Margin]: [
    { id: 'b-mar2-twins', kind: 'twin', title: 'The Two Erasers', pitch: 'Two Quill erasers are rubbing out Marginalia street by street, one at each end of the ring. Stop both at once, or the survivor erases the other half.', marks: [mark('Eraser Grey', ring(ZoneId.Margin, Q * 0.5)), mark('Eraser Pale', ring(ZoneId.Margin, Q * 2.5))], guards: 1, reward: { xp: 340, shards: 200 }, bonus: { xp: 280, shards: 160 } },
    { id: 'b-mar2-silent', kind: 'silent', title: 'The Forger', pitch: 'A Quill forger by the south gate is redrawing the townsfolk with red ink. If his guard shouts, he dips his pen and is gone. Quietly.', marks: [mark('Forger Smudge', gate(ZoneId.Margin, Q * 2))], guards: 3, reward: { xp: 460, shards: 260 } },
  ],
};

export function bountyById(id: string): BountyDef | undefined {
  for (const list of Object.values(BOUNTIES)) for (const b of list) if (b.id === id) return b;
  return undefined;
}
