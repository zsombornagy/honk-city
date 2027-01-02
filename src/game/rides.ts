import type { MapPin } from '../ui/mapPins';
import type { Ride } from '../vehicles/ride';
import type { GameContext } from './context';
import { PlaneTrips } from './planeTrips';
import type { PlayerCar } from './playerCar';
import { TrainTrips, type TrainWorld } from './trainTrips';

interface RideWorld extends TrainWorld {
  /** The car was put somewhere without driving there. */
  brought(): void;
}

/** Everything about one thing that can be driven instead of a car. */
export interface Trips {
  readonly ride: Ride;
  /** Whether the player sits in it. */
  readonly aboard: boolean;
  /** For the small map. */
  readonly pins: MapPin[];
  leave(): void;
  /** In every frame, also while nobody sits in it. */
  update(dt: number): void;
}

/**
 * Things that are no cars: the plane and the train. Whoever gets in leaves the car behind, and finds it again after getting out.
 * How they move is in `vehicles`, and what happens on the way is in the trips.
 */
export class Rides {
  readonly plane: PlaneTrips;
  readonly train: TrainTrips;
  private readonly all: Trips[];

  constructor(game: GameContext, player: PlayerCar, world: RideWorld) {
    this.plane = new PlaneTrips(game, player, world.brought);
    this.train = new TrainTrips(game, player, world);
    this.all = [this.plane, this.train];
  }
  get pins(): MapPin[] {
    return this.all.flatMap((t) => t.pins);
  }
  /** Out of whatever it is, and back into the car. */
  leave() {
    this.all.find((t) => t.aboard)?.leave();
  }
  update(dt: number) {
    for (const t of this.all) t.update(dt);
  }
}
