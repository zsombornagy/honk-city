import { MARKER_RADIUS, RoadArrows } from '../effects';
import { type MapPin, withGoal } from '../ui/mapPins';
import { type Point, pathLength, Wayfinder } from '../world/plan';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import type { Police } from './pursuit/police';

/** Seconds between two looks for a better way. */
const REFRESH = 0.25;
/** The first arrow lies so many metres before the bumper, where a driver can see it over the bonnet. */
const AHEAD = 3;

/** Finds the way and shows it: the line on the map, the pins, and, for whoever wants them, the arrows on the road. */
export class Navigator {
  private readonly way = new Wayfinder();
  private age = 0;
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
    jobs.wayTo = ({ x, z }) => {
      const end = this.path.at(-1);
      return end && Math.hypot(end.x - x, end.z - z) < 1 ? pathLength(this.path) : undefined;
    };
  }

  get path(): Point[] {
    return this.way.path;
  }
  /** Whatever else belongs on the round map. */
  extraPins: () => MapPin[] = () => [];
  /** Looks for the way again in the next frame. */
  refresh() {
    this.age = 9;
  }
  clear() {
    this.way.clear();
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
      this.way.look(c, to, this.game.time);
      this.age = 0;
    } else if (!to) this.clear();
    if (this.player.ride || !save.roadArrows) this.hideArrows();
    else this.layArrows();
    this.drawMap(to);
  }

  private layArrows() {
    const { physics: c, spec } = this.player,
      ahead = spec.length / 2 + AHEAD,
      bumper = { x: c.x + Math.sin(c.yaw) * ahead, z: c.z + Math.cos(c.yaw) * ahead };
    this.arrows.show(this.way.arrows(c, bumper, MARKER_RADIUS + 1.5, this.game.time), c.y, this.game.time);
  }
  private drawMap(to: Point | undefined) {
    const c = this.player.physics,
      { jobs, police } = this,
      job = jobs.current;
    let pins: MapPin[] = job
      ? [
          {
            x: job.stop.spot.x,
            z: job.stop.spot.z,
            icon: job.definition.chasesThief ? '🧦' : '📍',
            far: true,
            goal: true,
          },
        ]
      : (jobs.closed ? [] : jobs.startPoints).map((p) => ({
          x: p.x,
          z: p.z,
          icon: p.icon,
          far: p === to || p.alwaysOnMap,
          goal: p === to,
        }));
    pins.push(...this.extraPins());
    // Something that has no ring of its own: a place to find, or a pin that the player has put on the map.
    const { destination } = jobs;
    if (!job && destination && !destination.marker)
      pins = withGoal(pins, { x: destination.x, z: destination.z, icon: destination.icon, far: true });
    if (police.active)
      for (const car of police.cars)
        if (car.visible) pins.push({ x: car.x, z: car.z, icon: '🚓', far: true, drives: true });
    this.game.hud.drawMap(c.x, c.z, c.yaw, this.path, pins);
  }
}
