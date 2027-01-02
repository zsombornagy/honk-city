import { clamp } from '../core/math';
import { FINE, fogAt, iceAt, slowerBy, type Weather, weatherAt } from '../core/weather';
import { SNOW_LINE } from '../world/plan';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';

/** From so much on one should know about it, and when there is less than that it is over and may be told again the next time. */
const TELLS = 0.5,
  FORGETS = 0.1;
/** The rain comes from here, in metres over the sea. In a plane one can be above it. */
const CLOUDS = 260;
/** Where the land is this much below the snow, in metres, rain begins to be snow, and a little higher nothing else comes down. */
const SNOWS = [40, 30] as const;

/** The weather of this moment: puts it onto the roads, tells the player, and gives jobs more time. The pattern of the days is in `core/weather.ts`. */
export class WeatherSystem {
  now: Weather = FINE;
  /** For tests and photos, which cannot wait for the rain. */
  forced?: Weather;
  /** How hard it rains where the player is: not in a tunnel, not above the clouds, and up in the mountains it is snow. One number for eyes, ears and the windscreen. */
  rains = 0;
  private readonly told = new Set<string>();
  /** Drops that are still to come from the wheels. */
  private drops = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
  ) {}

  /** Whoever has stopped the clock has the sun for good: no weather comes, and none goes. */
  read({ hour, day, passes }: { hour: number; day: number; passes: boolean }) {
    this.now = this.forced ?? (passes ? weatherAt(day, hour) : FINE);
    this.game.ground.weather.now = this.now;
  }
  update(dt: number) {
    const { now, player, jobs } = this,
      { x, y, z } = player.physics,
      road = this.game.ground.slippery(x, z, y);
    jobs.current?.mind(slowerBy(road?.wet ?? 0, road?.ice ?? 0), dt);
    this.rains = player.rainOn = road ? now.rain * this.reaches(x, y, z) : 0;
    if (player.ride) return;
    this.splash(road?.wet ?? 0, dt);
    this.tell('rain', this.rains, now.rain, '🌧️ Rain!', 'The roads get slippery. Brake earlier.');
    this.tell('fog', fogAt(now, y), now.fog, '🌫️ Fog', 'You see less, and others see you later.');
    this.tell('ice', iceAt(now, y), now.iceUp, '❄️ Ice on the road!', 'Steer softly, and go slowly into the bends.');
    this.tell('bow', now.bow, now.bow, '🌈 Look up!', 'The sun is back.');
  }
  /** The part of the rain that comes down as rain there. */
  private reaches(x: number, y: number, z: number) {
    const [begins, ends] = SNOWS.map((below) => SNOW_LINE - below),
      land = this.game.ground.height(x, z, y);
    return clamp((CLOUDS - y) / 15, 0, 1) * clamp((ends - land) / (ends - begins), 0, 1);
  }
  /** Behind the wheels, the more the faster. */
  private splash(wet: number, dt: number) {
    const c = this.player.physics,
      fast = Math.abs(c.speed);
    if (wet < 0.3 || fast < 6 || c.airborne || c.wading) return;
    this.drops += Math.min(5, dt * fast * 2.6 * wet);
    const fx = Math.sin(c.yaw),
      fz = Math.cos(c.yaw),
      { length, width } = c.spec;
    for (; this.drops > 1; this.drops--) {
      const side = Math.random() < 0.5 ? 1 : -1,
        at = (Math.random() < 0.6 ? -0.36 : 0.3) * length;
      this.game.effects.spray.add(
        c.x + fx * at + fz * side * width * 0.42,
        c.y + 0.2,
        c.z + fz * at - fx * side * width * 0.42,
        { x: fz * side, z: -fx * side },
        c,
        fast * 0.3,
        0.03,
      );
    }
  }
  /** Once each time it comes. `here` is where the player is, and `anywhere` says when it is over: behind a tunnel it is still the same rain. */
  private tell(what: string, here: number, anywhere: number, title: string, text: string) {
    if (anywhere < FORGETS) this.told.delete(what);
    if (here < TELLS || this.told.has(what)) return;
    this.told.add(what);
    this.game.hud.toast(title, text, false, 4);
  }
}
