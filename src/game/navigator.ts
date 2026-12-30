import { MARKER_RADIUS, RoadArrows } from '../effects';
import type { MapPin } from '../ui/hud';
import { type Guide, guideTo, layArrows, metresLeft, type Point, pathLength, route } from '../world/plan';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import type { Police } from './pursuit/police';

/** Seconds between two looks for a better way. */
const REFRESH = 0.25;
/** The first arrow lies so many metres before the bumper, where a driver can see it over the bonnet. */
const AHEAD = 3;

/** Finds the way and shows it: the line on the map, the pins, and the arrows on the road. */
export class Navigator {
  path: Point[] = [];
  private age = 0;
  private guide: Guide = [];
  /** Metres that the arrows are moved, so that a new guide does not move them. */
  private shift = 0;
  private readonly arrows: RoadArrows;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly police: Police,
  ) {
    this.arrows = new RoadArrows(game.ground);
    game.stage.scene.add(this.arrows.mesh);
    // The way begins at the car itself, so this is right in every frame, not only after a refresh.
    jobs.distance = () => pathLength(this.path);
  }

  /** Looks for the way again in the next frame. */
  refresh() {
    this.age = 9;
  }
  clear() {
    this.path = [];
    this.guide = [];
    this.shift = 0;
  }
  hideArrows() {
    this.arrows.mesh.visible = false;
  }

  update(dt: number) {
    const c = this.player.physics,
      { save } = this.game;
    // The very first drive leads to the pizzeria.
    const to = this.jobs.next ?? (save.stats.pizzas === 0 && !this.jobs.closed ? this.jobs.startPoints[0] : undefined);
    this.age += dt;
    if (to && this.age > REFRESH) {
      this.path = route(c, to, { x: Math.sin(c.yaw), z: Math.cos(c.yaw) });
      const guide = guideTo(this.path),
        { bumper } = this;
      // A thief drives on, and the arrows are counted from the target.
      this.shift = this.guide.length ? this.shift + metresLeft(this.guide, bumper) - metresLeft(guide, bumper) : 0;
      this.guide = guide;
      this.age = 0;
    } else if (!to) this.clear();
    this.layArrows();
    this.drawMap(to);
  }

  /** Where the arrows begin. */
  private get bumper() {
    const { physics: c, spec } = this.player,
      ahead = spec.length / 2 + AHEAD;
    return { x: c.x + Math.sin(c.yaw) * ahead, z: c.z + Math.cos(c.yaw) * ahead, yaw: c.yaw };
  }
  private layArrows() {
    const arrows = layArrows(this.guide, this.bumper, MARKER_RADIUS + 1.5, this.shift);
    this.arrows.show(arrows, this.player.physics.y, this.game.time);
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
