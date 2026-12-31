import { HOME, PLACES, type Place } from '../world/plan';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';

const REWARD = 10;
/** Finds the places of the map when the car gets there. Once found one can jump there from the map. */
export class Explorer {
  readonly places = [HOME, ...PLACES];
  /** Where the car was put by a game with others. To find a place one has to drive there. */
  private readonly gifts = new Set<string>();
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
  ) {}

  isFound = ({ id }: Place) => id === HOME.id || this.game.progress.found.includes(id);

  /** The car did not come here by itself. What is around it does not count until it has left and come back. */
  brought() {
    const c = this.player.physics;
    for (const p of this.places) if (Math.hypot(p.x - c.x, p.z - c.z) <= p.reach) this.gifts.add(p.id);
  }
  update() {
    const c = this.player.physics,
      { save, progress, sound, hud } = this.game,
      { destination } = this.jobs;
    for (const p of this.places) {
      // Somebody on the mountain has not found the tunnel below.
      if (Math.hypot(p.x - c.x, p.z - c.z) > p.reach || (p.y !== undefined && Math.abs(p.y - c.y) > 8)) {
        this.gifts.delete(p.id);
        continue;
      }
      // Seen from the sky is not found.
      if (this.player.aloft) continue;
      if (destination && destination.x === p.x && destination.z === p.z) this.jobs.destination = undefined;
      if (this.isFound(p) || this.gifts.has(p.id)) continue;
      progress.found.push(p.id);
      save.money += REWARD;
      sound.fanfare();
      hud.toast(`${p.icon} You found ${p.name}!`, `+${REWARD} coins · now you can jump here from the map`, true, 5);
      this.game.store();
    }
  }
}
