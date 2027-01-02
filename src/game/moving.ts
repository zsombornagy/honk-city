import { clamp } from '../core/math';
import { planeSpec } from '../vehicles/planes';
import { atHonkCity, BLOCKS, CITY_HALF, LANE, NETWORK, PITCH, roadAt, type Stand } from '../world/plan';
import type { CameraRig } from './cameraRig';
import type { GameContext } from './context';
import type { DriftSystem } from './driftSystem';
import type { Explorer } from './explorer';
import type { PlayerCar } from './playerCar';
import type { Rides } from './rides';
import type { Stunts } from './stunts';
import type { TestDrive } from './testDrive';

/** Who has to know that the car is somewhere else now. */
interface Parts {
  camera: CameraRig;
  stunts: Stunts;
  explorer: Explorer;
  trial: TestDrive;
  drifting: DriftSystem;
  rides(): Rides | undefined;
}

/** Puts the player somewhere else, or into something else, while the screen is dark. Only one of it at a time. */
export class Moving {
  /** The screen is dark, and nobody drives. */
  dark = false;
  /** Which move is the last one. The start of a game does not wait for the one before it. */
  private last = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly parts: Parts,
  ) {}
  /** Makes the screen dark and does it then. Nobody drives before the last move is over. */
  private behind(move: () => void) {
    this.dark = true;
    this.last++;
    const mine = this.last;
    return this.game.hud.blink(() => {
      move();
      if (mine === this.last) this.dark = false;
    });
  }
  /** From the car into something else, or back, behind a dark screen. */
  changeSeat(change: () => void) {
    if (this.dark) return;
    this.parts.trial.stop();
    void this.behind(() => {
      change();
      this.land();
    });
  }
  /** Onto the nearest road. */
  rescue() {
    if (this.dark) return;
    // Not only when it is over: a slow screen would be time enough to bring the points home.
    this.parts.drifting.drop();
    void this.behind(() => {
      const c = this.player.physics;
      if (!atHonkCity(c.x, c.z)) {
        const { edge, s } = NETWORK.nearest(c),
          // Not into the middle of a crossing, and never back into the water.
          place = NETWORK.along(
            edge,
            clamp(s, Math.min(14, edge.length / 2), Math.max(edge.length - 14, edge.length / 2)),
          ),
          way = !edge.road?.oneWay && Math.sin(c.yaw) * place.dx + Math.cos(c.yaw) * place.dz < 0 ? -1 : 1,
          [dx, dz] = [place.dx * way, place.dz * way];
        c.place(place.x - dz * edge.lane, place.z + dx * edge.lane, Math.atan2(dx, dz), place.y + 0.5);
        this.land();
        return;
      }
      const nearest = (v: number) => roadAt(clamp(Math.round((v + CITY_HALF) / PITCH), 0, BLOCKS));
      const roadX = nearest(c.x),
        roadZ = nearest(c.z),
        limit = CITY_HALF - 14;
      if (Math.abs(c.x - roadX) < Math.abs(c.z - roadZ)) c.place(roadX - LANE, clamp(c.z, -limit, limit), 0);
      else c.place(clamp(c.x, -limit, limit), roadZ + LANE, Math.PI / 2);
      this.land();
    });
  }
  /** At once to the start of a game, whatever was going on. Everything else has to be over already. */
  toTheStart(place: Stand, flying: boolean) {
    this.dark = false;
    if (flying)
      this.changeSeat(() => {
        // The screen may have been dark already because this player was just getting into the train.
        if (this.player.ride) this.parts.rides()?.leave();
        this.parts.rides()?.plane.takeAt(place, planeSpec(this.game.save.plane).id);
      });
    else this.jumpTo(place, true);
  }
  /** From the map to a place that was found. */
  jumpTo({ x, y, z, yaw }: Stand, brought = false) {
    if (this.dark) return;
    void this.behind(() => {
      // The screen may have been dark already because this player was just getting into the train.
      if (brought && this.player.ride) this.parts.rides()?.leave();
      this.player.physics.place(x, z, yaw, y + 0.3);
      if (brought) this.parts.explorer.brought();
      this.land();
    });
  }
  /** After the car was put somewhere. */
  private land() {
    this.player.forgetSteps();
    this.parts.camera.snap();
    this.parts.stunts.forgetJump();
    this.parts.drifting.drop();
  }
}
