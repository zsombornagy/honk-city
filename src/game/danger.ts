import type { GameContext } from './context';

/**
 * Shows somebody who is chased how near the end is: a circle that gets tighter around their car, and marks that point to the police. From inside one does not
 * see the road around the car, so there the edge of the screen gets red as well.
 */
export function warn(
  { effects, hud, save, time }: GameContext,
  car: { x: number; y: number; z: number },
  caught: number,
  police: readonly { x: number; z: number }[],
) {
  effects.chase.show(car, caught, police, time);
  hud.danger(save.view === 'inside' || save.view === 'bonnet' ? caught : 0);
}
