/**
 * Who made the game: the lines on the Credits screen (H1) and in the end
 * credits roll (END). One list, so the two never disagree.
 */
import { STUDIO } from './brand';

export const CREDIT_LINES: readonly [role: string, who: string][] = [
  ['Developed by', STUDIO],
  ['Published by', STUDIO],
  ['Made in', 'Sri Lanka'],
  ['Fonts', 'Bangers, Permanent Marker and Noto Sans'],
  ['Character motion', 'Quaternius (CC0)'],
  ['Music, sound effects and ambience', 'made with ElevenLabs'],
  ['Main cast voices', 'made with ElevenLabs'],
  ['Recorded sounds', 'Kenney (CC0)'],
  // 3D models from Sketchfab under CC BY 4.0 (credit required; see public/models/CREDITS.md).
  ['Market stall', 'Kisielev Mikhail (CC BY 4.0)'],
  ['Vietnamese meat stall', 'Khoa Nguyen (CC BY 4.0)'],
  ['Elephant', 'onderonvermez (CC BY 4.0)'],
  ['Elephant statue', 'Anthony.Ackermans (CC BY 4.0)'],
  ['Japanese temple', 'Jainesh Pathak (CC BY 4.0)'],
  ['Grandma', 'shreyhaldkar0 (CC BY 4.0)'],
  ['Old villager', 'emrekama714 (CC BY 4.0)'],
  ['Trees, rocks and flowers', 'Satendra Saraswat (CC BY 4.0)'],
  ['Market stall pack', 'assetfactory (Sketchfab, with permission)'],
];
