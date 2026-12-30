import * as THREE from 'three';
import { wrapAngle } from '../core/math';
import { arrowMesh } from '../effects';
import type { MapPin } from '../ui/hud';
import { type Point, pathLength, route } from '../world/plan';
import type { CameraRig } from './cameraRig';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import type { Police } from './pursuit/police';

/** Seconds between two looks for a better way. */
const REFRESH = 0.25;

/** Finds the way and shows it: the line on the map, the pins, and the arrow at the top. */
export class Navigator {
  path: Point[] = [];
  private age = 0;
  private readonly arrow = arrowMesh();
  /** Hangs in front of the camera, tilted, so the arrow can be read from every view and never hides. */
  private readonly compass = new THREE.Group();

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly rig: CameraRig,
    private readonly police: Police,
  ) {
    this.compass.rotation.x = 0.95;
    this.compass.scale.setScalar(0.62);
    this.compass.add(this.arrow);
    game.stage.camera.add(this.compass);
    // The way begins at the car itself, so this is right in every frame, not only after a refresh.
    jobs.distance = () => pathLength(this.path);
  }

  /** Looks for the way again in the next frame. */
  refresh() {
    this.age = 9;
  }
  clear() {
    this.path = [];
  }
  hideArrow() {
    this.arrow.visible = false;
  }

  update(dt: number) {
    const c = this.player.physics,
      { save } = this.game;
    // The very first drive leads to the pizzeria.
    const to = this.jobs.next ?? (save.stats.pizzas === 0 && !this.jobs.closed ? this.jobs.startPoints[0] : undefined);
    this.age += dt;
    if (to && this.age > REFRESH) {
      this.path = route(c, to, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
      this.age = 0;
    } else if (!to) this.path = [];
    this.turnArrow(dt);
    this.drawMap(to);
  }

  private turnArrow(dt: number) {
    const c = this.player.physics,
      { stage, time } = this.game;
    this.arrow.visible = this.path.length > 1;
    if (!this.arrow.visible) return;
    const next = this.path.find((p, i) => i > 0 && Math.hypot(p.x - c.x, p.z - c.z) > 13) ?? this.path.at(-1)!;
    // The camera looks along -z, so straight ahead is half a turn.
    const turn = Math.atan2(next.x - c.x, next.z - c.z) - this.rig.heading + Math.PI;
    this.arrow.rotation.y += wrapAngle(turn - this.arrow.rotation.y) * Math.min(1, dt * 8);
    this.compass.position.set(
      0,
      Math.tan((stage.camera.fov * Math.PI) / 360) * 8 * 0.45 + Math.sin(time * 4) * 0.05,
      -8,
    );
  }
  private drawMap(to: Point | undefined) {
    const c = this.player.physics,
      { jobs, police } = this,
      job = jobs.current;
    const pins: MapPin[] = job
      ? [{ x: job.stop.spot.x, z: job.stop.spot.z, icon: job.definition.chasesThief ? '🧦' : '📍', far: true }]
      : (jobs.closed ? [] : jobs.startPoints).map((p) => ({
          x: p.x,
          z: p.z,
          icon: p.icon,
          far: p === to || p.alwaysOnMap,
        }));
    // Something that has no ring of its own: a place to find, or a pin that the player has put on the map.
    const { destination } = jobs;
    if (!job && destination && !destination.marker)
      pins.push({ x: destination.x, z: destination.z, icon: destination.icon, far: true });
    if (police.active)
      for (const car of police.cars) if (car.visible) pins.push({ x: car.x, z: car.z, icon: '🚓', far: true });
    this.game.hud.drawMap(c.x, c.z, c.yaw, this.path, pins);
  }
}
