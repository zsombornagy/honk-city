import { FINE, iceAt, slowerBy, type Weather, weatherAt } from '../core/weather';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';

/** From so much on one should know about it, and when there is less than that it is over and may be told again the next time. */
const TELLS = 0.5,
  FORGETS = 0.1;

/** The weather of this moment: puts it onto the roads, tells the player, and gives jobs more time. The pattern of the days is in `core/weather.ts`. */
export class WeatherSystem {
  now: Weather = FINE;
  /** For tests and photos, which cannot wait for the rain. */
  forced?: Weather;
  private readonly told = new Set<string>();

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
  update() {
    const { now, player, jobs } = this,
      { x, y, z } = player.physics,
      road = this.game.ground.slippery(x, z, y);
    jobs.current?.mind(slowerBy(road?.wet ?? 0, road?.ice ?? 0));
    if (player.ride) return;
    this.tell('rain', now.rain, '🌧️ Rain!', 'The roads get slippery. Brake earlier.');
    this.tell('fog', now.fog * Number(y < 45), '🌫️ Fog', 'You see less, and others see you later.');
    this.tell('ice', iceAt(now, y), '❄️ Ice on the road!', 'Steer softly, and go slowly into the bends.');
    this.tell('bow', now.bow, '🌈 Look up!', 'The sun is back.');
  }
  /** Once each time it comes. */
  private tell(what: string, much: number, title: string, text: string) {
    if (much < FORGETS) this.told.delete(what);
    if (much < TELLS || this.told.has(what)) return;
    this.told.add(what);
    this.game.hud.toast(title, text, false, 4);
  }
}
