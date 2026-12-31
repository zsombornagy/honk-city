import type { CarState } from '../../link/messages';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { nameAmong, nameOf, OtherCar } from './otherCar';

/** Everybody else in the room, and what follows from who is there: names, and who leads. */
export class Players {
  /** The own number. */
  me = 0;
  /** This computer has a menu open, or its pictures have stopped. */
  resting = false;
  private readonly cars = new Map<number, OtherCar>();

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {}

  get count() {
    return this.cars.size;
  }
  /** Also those that have not said yet where they are. */
  get all(): [number, OtherCar][] {
    return [...this.cars];
  }
  /** Those that can be seen. */
  get here(): [number, OtherCar][] {
    return this.all.filter(([, car]) => car.here);
  }
  /** Those that sit in their car, and not in a train or a plane. */
  get driving(): [number, OtherCar][] {
    return this.here.filter(([, car]) => car.driving);
  }
  get(id: number) {
    return this.cars.get(id);
  }
  add(id: number) {
    this.remove(id);
    this.cars.set(id, new OtherCar(this.game));
  }
  remove(id: number) {
    this.cars.get(id)?.dispose();
    this.cars.delete(id);
  }

  /**
   * Who drives the traffic for all: the lowest number that has time to calculate. Everybody works this out for themselves from the same
   * facts. Undefined when everybody has a break.
   */
  get leader(): number | undefined {
    const awake = this.here.filter(([, car]) => !car.paused).map(([id]) => id);
    if (!this.resting) awake.push(this.me);
    return awake.length ? Math.min(...awake) : undefined;
  }
  /** Who else sits in the train. If two have got in at the same moment, the one who drives. */
  get trainDriver(): { id: number; state: CarState } | undefined {
    const [first] = this.here
      .filter(([, car]) => car.state?.ride === 'train')
      .sort(([a, p], [b, q]) => Number(p.paused) - Number(q.paused) || a - b);
    return first && { id: first[0], state: first[1].state! };
  }
  nameOf(id: number): string {
    const all = [this.me, ...this.cars.keys()].sort((a, b) => a - b);
    if (!all.includes(id)) return 'Somebody';
    const names = all.map((i) => this.cars.get(i)?.name ?? nameOf(this.game.save.car, this.player.paint));
    return nameAmong(names, all.indexOf(id));
  }
}
