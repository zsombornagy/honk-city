import type { MapPin } from '../ui/mapPins';
import { Plane } from '../vehicles/plane';
import { PLANES, type PlaneId } from '../vehicles/planes';
import { circlesOf, nearestTo } from '../world/motion';
import { AIRPORT, CAR_PARK, PARKED_PLANE, PARKED_PLANES, type Stand, TAKE_OFF, WORLD } from '../world/plan';
import { BalloonField } from './balloonField';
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

/** The planes of the airport: when one gets in and out, and what a pilot is told. How they fly is in `vehicles`. */
export class PlaneTrips implements Trips {
  private readonly planes: readonly Plane[];
  /** The one that was taken last. */
  plane: Plane;
  readonly sky: SkyRound;
  readonly balloons: BalloonField;
  private told = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly brought: () => void,
  ) {
    this.planes = PLANES.map(({ id }) => new Plane(game.ground, EDGES, id));
    [this.plane] = this.planes;
    this.sky = new SkyRound(game);
    this.balloons = new BalloonField(game);
    game.stage.scene.add(...this.planes.map((p) => p.root), this.sky.group, this.balloons.group);
    for (const p of this.planes) this.park(p);
  }
  get ride() {
    return this.plane;
  }
  get aboard() {
    return this.player.ride === this.plane;
  }
  private placeOf(plane: Plane): Stand {
    return PARKED_PLANES[this.planes.indexOf(plane)];
  }
  private park(plane: Plane) {
    const { x, y, z, yaw } = this.placeOf(plane);
    plane.running = false;
    plane.pose.place(x, z, yaw, y);
    // The propeller stops.
    plane.show({ x, y, z, yaw, pitch: 0, roll: 0 }, 0, 0);
  }
  /** What a pilot has to know first, in the words of what they hold. */
  private get lesson() {
    const { input } = this.game;
    if (input.wheelConnected) return 'Gas pedal: nose up. Brake: nose down. Gear stick: power. Horn: paint!';
    if (input.controllerButton('horn'))
      return `Left stick: lean, pull back to climb. Triggers: power. ${input.controllerButton('horn')}: paint!`;
    return input.fingers
      ? 'Green: nose up. Red: nose down.'
      : `Arrows: fly. ${input.keyName('gas')} and ${input.keyName('brake')}: power. ${input.keyName('handbrake')}: paint!`;
  }

  /** The car stands in the ring of the airport, and somebody has chosen. */
  board(id: PlaneId = this.plane.id) {
    const { sound, hud, input } = this.game;
    this.plane = this.planes.find((p) => p.id === id) ?? this.planes[0];
    input.pilot = true;
    this.plane.pose.place(TAKE_OFF.x, TAKE_OFF.z, TAKE_OFF.yaw, TAKE_OFF.y);
    this.plane.running = true;
    this.player.board(this.plane);
    this.sky.start();
    this.balloons.start();
    sound.fanfare();
    hud.toast(`${this.plane.pose.spec.icon} ${this.plane.pose.spec.name}`, this.lesson, true, 8);
  }
  /** Somebody else has begun a game: into the plane that was flown last, which is in the air already. */
  takeAt({ x, y, z, yaw }: Stand, id: PlaneId) {
    if (this.aboard) this.leave();
    this.board(id);
    const { pose } = this.plane;
    Object.assign(pose, { x, y, z, flying: true, speed: (pose.spec.slow + pose.spec.fast) / 2 });
    pose.point(yaw);
  }
  /** Out of it, and back into the car. In the air that would be a long step, so there the car waits at the airport. */
  leave() {
    const { plane } = this,
      { pose } = plane,
      // Also when it still rolls. But the plane goes back to its place, and nobody may stand in there.
      stays = !pose.flying && !pose.afloat && PARKED_PLANES.every((p) => Math.hypot(pose.x - p.x, pose.z - p.z) > 12),
      { x, y, z, yaw } = stays ? pose : CAR_PARK;
    // Before getting out: afterwards that would be the car.
    this.player.paintwork.clean();
    this.player.leaveRide(x, z, yaw, y);
    // Who has come into the plane by a game has never been at the airport.
    if (!stays) this.brought();
    this.sky.stop();
    this.balloons.stop();
    pose.waits = false;
    this.park(plane);
    this.game.input.pilot = false;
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

  /** Nobody drives through a plane that waits. */
  private touchParked() {
    for (const plane of this.planes) {
      const { x, y, z } = plane.pose,
        car = nearestTo(circlesOf(this.player.outline), x, z),
        dx = car.x - x,
        dz = car.z - z,
        d = Math.hypot(dx, dz) || 1,
        depth = car.r + plane.radius - d;
      if (depth > 0 && Math.abs(car.y - y) < 3) this.player.hitThing({ nx: dx / d, nz: dz / d, depth, vx: 0, vz: 0 });
    }
  }

  update(dt: number) {
    if (!this.aboard) {
      this.touchParked();
      return;
    }
    const { hud, time, sound, effects, input } = this.game,
      { pose } = this.plane,
      { icon } = pose.spec;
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
      hud.toast(pose.afloat ? '🌊 Splash! What a landing!' : '🛬 What a landing!', '', false, 2);
      if (pose.afloat) {
        sound.splash(0.8);
        this.player.paintwork.clean();
      }
      pose.touched = 0;
    }
    if (pose.bumped) {
      // It does not break, but one should feel it.
      const hard = Math.min(1, pose.bumped / 50),
        wet = this.game.ground.below(pose.x, pose.z, pose.y + 2).water;
      if (wet) sound.splash(0.4 + hard * 0.5);
      else sound.boing();
      this.player.shake = Math.max(this.player.shake, 0.3 + hard * 0.5);
      input.rumble(0.3 + hard * 0.6, 0.5, 0.25);
      for (let i = 0; i < 4 + hard * 10; i++)
        effects.puffs.add(pose.x + Math.random() * 3 - 1.5, pose.y + 0.3, pose.z + Math.random() * 3 - 1.5, 1.6);
      pose.bumped = 0;
    }
    this.sky.update(pose, time);
    this.balloons.update(dt, time);
    hud.showJob(
      pose.flying
        ? `${icon} ${Math.round(pose.y)} m high · power ${Math.round(pose.lever * 100)} %`
        : `${icon} ${pose.afloat ? 'On the water' : 'On the ground'}`,
      pose.flying ? this.sky.text(pose) : `Full gas to take off · ${input.wayOut}: back into the car`,
    );
  }
}
