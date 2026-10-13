import type { VoiceKind } from './barks';

/**
 * Who sounds like what in cutscenes (README §21.3): the Scribe narrates in
 * an old storyteller's voice, wardens rumble, and every named character
 * gets a man's, woman's or elder's voice. Unknown speakers default to a man.
 */
const SPEAKERS: Record<string, VoiceKind> = {
  'The Scribe': 'elder',
  'Old Scribe Piyal': 'elder',
  'Archivist Rhea': 'woman',
  'Leela': 'woman',
  'Ada': 'woman',
  'Isla': 'woman',
  'Isla MacRae': 'woman',
  'Lady Hester Vane': 'woman',
  'Morwen, the Grey Lady': 'woman',
  'Widow Agnes': 'elder',
  'Old Elspeth': 'elder',
  'Fergus the Piper': 'man',
  'Edmund': 'man',
  'Brother Malverne': 'elder',
  'Captain Varga': 'man',
  'Lord Ashgrave': 'warden',
  'Thane Corrach': 'brute',
  'Maha Kola, Zone Warden': 'warden',
  'Mahasona, Lord of the Lion Gate': 'warden',
  'The Ash Gladiator': 'warden',
  'The Cailleach, Winter Warden': 'warden',
};

const FEMALE = /\b(lady|widow|queen|sister|mother|archivist rhea|nalini|gwen|farah|agnes|elspeth|amaya|nila|dilani|hester|morwen)\b/i;

export function speakerVoice(name: string): VoiceKind {
  const known = SPEAKERS[name];
  if (known) return known;
  if (/warden|yaksha|demon/i.test(name)) return 'warden';
  if (/^old\b|elder|grand/i.test(name)) return 'elder';
  return FEMALE.test(name) ? 'woman' : 'man';
}

/** Seconds a line takes to say at normal pace (subtitles and lip movement). */
export function lineSeconds(text: string): number {
  return 0.6 + text.length * 0.06;
}
