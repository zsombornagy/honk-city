import type { MatchState } from '../../link/messages';
import type { GameContext } from '../context';
import type { PlayerCar } from '../playerCar';
import { nameAmong, nameOf, OtherCar } from './otherCar';

/** Everybody else in the room, and what follows from who is there: names, and who leads. */
export class Players {
  /** The own number. */
  me = 0;
  private readonly cars = new Map<number, OtherCar>();
  /** Everybody who was there when the game began that goes on now, see `MatchState.cars`. */
  roster: MatchState['cars'] = [];

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly clock: {
      readonly now: number;
      /** This computer has a menu open, or its pictures have stopped. Asked every time: a menu can open between any two messages. */
      readonly resting: boolean;
    },
  ) {}
  get resting() {
    return this.clock.resting;
  }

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
    this.cars.set(id, new OtherCar(this.game, this.clock));
  }
  /** Somebody is in the room, and nobody knows yet where they are. */
  get coming() {
    return this.all.some(([, car]) => !car.here);
  }
  /** The room is closed. The next one gives the same numbers to others. */
  clear() {
    for (const id of [...this.cars.keys()]) this.remove(id);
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
  get trainDriver(): { id: number; train: number[]; silent: boolean } | undefined {
    const [first] = this.here
      .filter(([, car]) => car.state?.ride === 'train')
      .sort(([a, p], [b, q]) => Number(p.paused) - Number(q.paused) || a - b);
    if (!first) return undefined;
    const [id, { state, silent }] = first;
    return { id, train: state!.train, silent };
  }
  /**
   * During a game the names are those of its beginning, also of those who have left. Otherwise "Red Bean 2" would become "Red Bean" as soon as the
   * first one is gone, and stand in the result under the same name. All computers have the same list from the referee, so all say the same.
   */
  nameOf(id: number): string {
    const { roster, me, cars, game, player } = this,
      others = [me, ...cars.keys()].filter((i) => !roster.some(([who]) => who === i)).sort((a, b) => a - b),
      all = [...roster.map(([who]) => who), ...others];
    if (!all.includes(id)) return 'Somebody';
    const names = [
      ...roster.map(([, car, paint]) => nameOf(car, paint)),
      ...others.map((i) => cars.get(i)?.name ?? nameOf(game.save.car, player.paint)),
    ];
    return nameAmong(names, all.indexOf(id));
  }
}
