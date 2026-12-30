import type { Sound } from '../audio/sound';
import type { Effects } from '../effects';
import type { Input } from '../input/input';
import type { Progress, Save } from '../rules/save';
import type { Hud } from '../ui/hud';
import type { Colliders } from '../world/colliders';
import type { LooseThings } from '../world/looseThings';
import type { Layout, makeGround } from '../world/plan';
import type { Stage } from './stage';

/**
 * What every part of the game may use. The parts get this instead of each other; the few that really need
 * another part get it by name in their constructor, so it is easy to see who depends on whom.
 */
export interface GameContext {
  readonly save: Save;
  /** What was found and won on the map that is played. In Honk City it is a part of the save itself. */
  readonly progress: Progress;
  readonly layout: Layout;
  readonly ground: ReturnType<typeof makeGround>;
  /** Houses, trees and everything else that does not move. */
  readonly obstacles: Colliders;
  /** Those of them that fly away when a car hits them. */
  readonly loose: LooseThings;
  readonly stage: Stage;
  readonly sound: Sound;
  readonly input: Input;
  readonly hud: Hud;
  readonly effects: Effects;
  /** Seconds since the start; stands still in menus. */
  readonly time: number;
  /** Writes the save to the browser. */
  store(): void;
}
