import { CITY_HALF, LANE, PLACES, type Place, roadAt } from '../world/plan';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';

const REWARD = 10;
/** Everybody knows this one from the start. */
const HOME: Place = {
  id: 'honkCity',
  icon: '🍕',
  name: 'Honk City',
  hint: '',
  x: 0,
  z: 0,
  reach: CITY_HALF,
  arrive: { x: roadAt(3) + 26, y: 0, z: roadAt(3) + LANE, yaw: Math.PI / 2 },
};

/** Finds the places of the big island when the car gets there. Once found one can jump there from the map. */
export class Explorer {
  readonly places = [HOME, ...PLACES];
  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
  ) {}

  isFound = ({ id }: Place) => id === HOME.id || this.game.save.found.includes(id);

  update() {
    const c = this.player.physics,
      { save, sound, hud } = this.game,
      { destination } = this.jobs;
    for (const p of this.places) {
      // Somebody on the mountain has not found the tunnel below.
      if (Math.hypot(p.x - c.x, p.z - c.z) > p.reach || (p.y !== undefined && Math.abs(p.y - c.y) > 8)) continue;
      if (destination && destination.x === p.x && destination.z === p.z) this.jobs.destination = undefined;
      if (this.isFound(p)) continue;
      save.found.push(p.id);
      save.money += REWARD;
      sound.fanfare();
      hud.toast(`${p.icon} You found ${p.name}!`, `+${REWARD} coins · now you can jump here from the map`, true, 5);
      this.game.store();
    }
  }
}
