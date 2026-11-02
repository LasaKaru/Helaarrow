/**
 * What the story choices do to the world (D4): which cities prosper and
 * which struggle (busier or emptier streets, cheaper or dearer shops), who
 * is lost from a city's regulars, how hard the Red Quill still patrols, and
 * who survives to the end. Pure, so tests and the endings can read it.
 */
import { choiceFor } from './choices';

export interface CityFate {
  /** +1 thriving, 0 as it was, -1 struggling. */
  prosper: number;
  /** Indexes of the city's regulars who did not make it. */
  lost: number[];
  /** Why, for the toast as you walk in. */
  why: string;
}

export interface WorldState {
  cities: Record<string, CityFate>;
  /** Red Quill patrols taken away at each notoriety level (noticed, wanted). */
  patrolCut: [number, number];
  /** Story characters still alive at the end. */
  survivors: string[];
  /** How many merciful choices (shapes the ending). */
  mercy: number;
}

/** Crowd size and shop prices for a city's fortune. */
export function fortune(prosper: number): { crowd: number; prices: number } {
  return prosper > 0 ? { crowd: 1.3, prices: 0.88 } : prosper < 0 ? { crowd: 0.55, prices: 1.18 } : { crowd: 1, prices: 1 };
}

/** The choices that count as mercy for the ending. */
const MERCY: Record<string, string> = { 'galle-lanterns': 'people', heron: 'spare', 'margin-act': 'peace', finale: 'redeem' };

export function worldState(choices: Readonly<Record<string, string>>): WorldState {
  const cities: Record<string, CityFate> = {};
  const fate = (key: string, prosper: number, why: string, lost: number[] = []): void => {
    const c = cities[key] ?? { prosper: 0, lost: [], why: '' };
    cities[key] = { prosper: c.prosper + prosper, lost: [...c.lost, ...lost], why: why || c.why };
  };
  const galle = choices['galle-lanterns'];
  if (galle === 'people') fate('galle', -1, 'Galle lost its spice stores to the fire, and prices are high — but every face you saved is here.');
  if (galle === 'stores') fate('galle', 1, 'Galle’s spice stores stand and its markets are busy — but one of its own did not come out of the fire.', [1]);
  const militia = choices.magistrate;
  if (militia === 'ravensmoor') {
    fate('ravensmoor', 1, 'Ravensmoor thrives behind the magistrate’s militia.');
    fate('kingsbridge', -1, 'Kingsbridge had no militia through the winter. Its streets are thin, and someone is missing.', [0]);
  }
  if (militia === 'kingsbridge') {
    fate('kingsbridge', 1, 'Kingsbridge thrives behind the magistrate’s militia.');
    fate('ravensmoor', -1, 'Ravensmoor had no militia through the winter. Its streets are thin, and someone is missing.', [0]);
  }
  const ash = choices.finale;
  const patrolCut: [number, number] = ash === 'execute' ? [1, 1] : ash === 'redeem' ? [2, 0] : [0, 0];
  const survivors: string[] = [];
  if (ash === 'redeem') survivors.push('Lord Ashgrave');
  if (choices.heron === 'spare') survivors.push('Lord Kurogane');
  if (choices['margin-act'] === 'peace') survivors.push('Akane');
  const mercy = Object.entries(MERCY).filter(([ch, key]) => choices[ch] === key).length;
  for (const k of Object.keys(cities)) cities[k].prosper = Math.max(-1, Math.min(1, cities[k].prosper));
  return { cities, patrolCut, survivors, mercy };
}

/** Every choice key is a real option (guards the tables above against typos). */
export function knownChoice(chapter: string, key: string): boolean {
  return !!choiceFor(chapter)?.options.some((o) => o.key === key);
}
