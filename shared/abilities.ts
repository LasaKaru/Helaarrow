/** Powers (README §7.5). Data shared by client and tests. */
export type AbilityId = 'rain' | 'decoy' | 'wall' | 'eagle' | 'swarm' | 'thunder';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  icon: string;
  cooldown: number;
  inkCost: number;
  description: string;
  /** Ultimate abilities charge from kills instead of a timer. */
  ultimate?: boolean;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  rain: { id: 'rain', name: 'Rain of Quills', icon: '☔', cooldown: 14, inkCost: 20, description: 'Call a storm of ink arrows onto the aimed spot.' },
  decoy: { id: 'decoy', name: 'Ink Decoy', icon: '👤', cooldown: 18, inkCost: 15, description: 'A paper double draws Yaksha attacks for 8 seconds.' },
  wall: { id: 'wall', name: 'Ink Wall', icon: '🧱', cooldown: 16, inkCost: 15, description: 'Paint a brush-stroke wall that blocks Yakshas for 9 seconds.' },
  eagle: { id: 'eagle', name: 'Eagle Eye', icon: '👁️', cooldown: 20, inkCost: 10, description: 'Mark every Yaksha nearby; marked foes take 25% more damage.' },
  swarm: { id: 'swarm', name: 'Crow Swarm', icon: '🐦', cooldown: 15, inkCost: 20, description: 'A flock of ink crows stuns and pecks foes in front of you.' },
  thunder: { id: 'thunder', name: 'Thunder Sigil', icon: '⚡', cooldown: 0, inkCost: 0, ultimate: true, description: 'Ultimate: a lightning strike that devastates a wide area. Charges from kills.' },
};

export const DEFAULT_LOADOUT: AbilityId[] = ['rain', 'swarm', 'wall', 'thunder'];
export const ULT_KILLS = 12;
