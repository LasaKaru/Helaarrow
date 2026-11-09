import type * as THREE from 'three';
import type { GameEvent } from '../../shared/protocol';
import type { World } from '../world/World';
import type { Palette } from '../render/Palette';
import type { Effects } from '../combat/Effects';
import type { GameAudio } from '../audio/Audio';
import type { Settings } from './Settings';
import type { BarkKey, VoiceKind } from '../../shared/barks';

/** A player the AI can target (local or remote). */
export interface TargetInfo {
  id: string;
  pos: THREE.Vector3;
  alive: boolean;
  crow: boolean;
  name: string;
  /** Stealth (README §8.6): 0 hidden (hay, crowd) … 1 plain sight; crouching and sprinting change how far sentries notice. */
  vis?: number;
  crouch?: boolean;
  sprint?: boolean;
  /** Drawing a bow (X2: archers who see it sidestep). */
  aiming?: boolean;
  /** Wearing a borrowed cloak (X3): this faction's people notice them only close up. */
  disguise?: string;
}

/**
 * Services shared by gameplay systems. Systems talk to each other through
 * this narrow interface rather than importing the Game class, which keeps
 * them testable and lets multiplayer reroute calls over the network.
 */
export interface GameContext {
  readonly scene: THREE.Scene;
  readonly world: World;
  readonly palette: Palette;
  readonly effects: Effects;
  readonly audio: GameAudio;
  readonly settings: Settings;
  /** True when this client simulates enemies and objectives. */
  readonly isAuthority: boolean;
  readonly localId: string;
  time: number;
  targets(): TargetInfo[];
  /** Apply damage to a player wherever they are (local or over the network). */
  damagePlayer(id: string, dmg: number, from: THREE.Vector3): void;
  /** Report an arrow/melee hit on an enemy (routed to the authority). */
  damageEnemy(enemyId: number, dmg: number, ink: number, head: boolean, dir: THREE.Vector3): void;
  /** Broadcast a gameplay event to peers. */
  send(e: GameEvent): void;
  shake(amount: number): void;
  hitStop(seconds: number): void;
  enemyLabel(plural: boolean): string;
  /** A spoken bark with a speech bubble (README §21.3); `speaker` throttles one character. */
  bark(key: BarkKey, pos: THREE.Vector3, voice: VoiceKind, speaker: string, priority?: number, cooldown?: number): void;
}
