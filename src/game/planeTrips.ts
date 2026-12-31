import type { MapPin } from '../ui/mapPins';
import { Plane } from '../vehicles/plane';
import { circlesOf, nearestTo } from '../world/motion';
import { AIRPORT, CAR_PARK, PARKED_PLANE, TAKE_OFF, WORLD } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';
import type { Trips } from './rides';
import { SkyRound } from './skyRound';

/** So far out over the sea one may fly, in metres from the edge of the island. */
const OUT = 450,
  { west, east, north, south } = WORLD,
  EDGES = { west: west - OUT, east: east + OUT, north: north - OUT, south: south + OUT };
/** Seconds between two words about the same thing. */
const TELL_AGAIN = 6;

/** The plane of the airport: when one gets in and out, and what a pilot is told. How it flies is in `vehicles`. */
export class PlaneTrips implements Trips {
  readonly plane: Plane;
  readonly sky: SkyRound;
  private told = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
  ) {
    this.plane = new Plane(game.ground, EDGES);
    this.sky = new SkyRound(game);
    game.stage.scene.add(this.plane.root, this.sky.group);
    this.park();
  }
  get ride() {
    return this.plane;
  }
  get aboard() {
    return this.player.ride === this.plane;
  }
  private park() {
    const { x, y, z, yaw } = PARKED_PLANE,
      { pose } = this.plane;
    this.plane.running = false;
    pose.place(x, z, yaw, y);
    // The propeller stops.
    this.plane.show({ x, y, z, yaw, pitch: 0, roll: 0 }, 0, 0);
  }

  /** The car stands in the ring of the airport. */
  board() {
    const { sound, hud } = this.game;
    this.plane.pose.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw, TAKE_OFF.y);
    this.plane.running = true;
    this.player.board(this.plane);
    this.sky.start();
    sound.fanfare();
    hud.toast('✈️ You are the pilot!', 'Gas: faster and up. Brake: down again. Steer as in a car.', true, 6);
  }
  /** Out of it, and back into the car. In the air that would be a long step, so there the car waits at the airport. */
  leave() {
    const { pose } = this.plane,
      // Also when it still rolls. But the plane goes back to its place, and nobody may stand in there.
      stays = !pose.flying && Math.hypot(pose.x - PARKED_PLANE.x, pose.z - PARKED_PLANE.z) > 12,
      { x, y, z, yaw } = stays ? pose : CAR_PARK;
    this.player.leaveRide(x, z, yaw, y);
    this.sky.stop();
    this.park();
    this.game.sound.door();
    this.game.hud.toast('🚗 Back in the car', `The plane waits at ${AIRPORT.name}.`);
  }

  get pins(): MapPin[] {
    return this.aboard
      ? [
          { ...this.sky.next, icon: '💫', far: true, goal: true },
          { ...PARKED_PLANE, icon: '✈️', far: true },
        ]
      : [];
  }

  /** Nobody drives through the plane that waits. */
  private touchParked() {
    const { x, y, z } = this.plane.pose,
      car = nearestTo(circlesOf(this.player.outline), x, z),
      dx = car.x - x,
      dz = car.z - z,
      d = Math.hypot(dx, dz) || 1,
      depth = car.r + this.plane.radius - d;
    if (depth > 0 && Math.abs(car.y - y) < 3) this.player.hitThing({ nx: dx / d, nz: dz / d, depth, vx: 0, vz: 0 });
  }

  update(dt: number) {
    if (!this.aboard) {
      this.touchParked();
      return;
    }
    const { hud, time, sound, effects, input } = this.game,
      { pose } = this.plane;
    this.told -= dt;
    if (pose.turned && this.told < 0) {
      this.told = TELL_AGAIN;
      hud.toast('🌬️ The wind turns you around', 'Out there is only water.');
    }
    if (pose.tookOff) {
      pose.tookOff = false;
      this.game.save.stats.flights++;
    }
    if (pose.touched) {
      sound.crash(1 + pose.touched);
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          effects.puffs.add(pose.x + Math.cos(pose.yaw) * s * 1.2, pose.y + 0.2, pose.z - Math.sin(pose.yaw) * s * 1.2);
      hud.toast('🛬 What a landing!', '', false, 2);
      pose.touched = 0;
    }
    this.sky.update(pose, time);
    const out = input.controllerButton('reset') ?? `the ${input.keyName('reset')} key`;
    hud.showJob(
      pose.flying ? `✈️ ${Math.round(pose.y)} m high` : '✈️ On the ground',
      pose.flying
        ? `${this.sky.text(pose)}${this.sky.started ? '' : ' · gas: up, brake: down'}`
        : `Full gas to take off · ${out}: back into the car`,
    );
  }
}
