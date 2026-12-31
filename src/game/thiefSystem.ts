import type { Job } from '../rules/jobs';
import type { Driver } from '../world/driver';
import type { GameContext } from './context';
import type { JobDirector } from './jobDirector';
import type { PlayerCar } from './playerCar';
import { Thief } from './pursuit/thief';

const DARK_PAINT = 0x23252b;
/** Harder than so many m/s is a hit. So is staying at the bumper of the thief for so many seconds: whoever pushes him along the street has him as well. */
const HARD = 2,
  PUSHED = 2;

/** The thief is there as long as a job chases it. Its stops move along with the car, and a hard bump is an arrival. */
export class ThiefSystem {
  readonly thief = new Thief();
  /** After a bump the thief is safe for a moment, so one crash does not count three times. */
  private pause = 0;
  /** Seconds at the bumper. */
  private pushed = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly jobs: JobDirector,
    private readonly traffic: () => readonly Driver[],
  ) {
    game.stage.scene.add(this.thief.car.mesh.root);
    this.thief.car.visible = false;
  }

  /** A job began, moved on or ended. */
  jobChanged(job: Job | undefined) {
    const { car } = this.thief,
      wanted = !!job?.definition.chasesThief;
    if (wanted && !car.visible) this.thief.start(this.player.physics);
    car.visible = wanted;
    if (wanted) Object.assign(job.stop.spot, { x: car.x, y: car.y, z: car.z });
  }

  update(dt: number) {
    this.pause -= dt;
    const job = this.jobs.current;
    if (!job?.definition.chasesThief) return;
    const { car } = this.thief,
      { effects, hud, time } = this.game,
      body = this.player.chaseBody;
    const { obstacles, ground, loose } = this.game;
    this.thief.update(dt, time, body, { obstacles, ground, loose, traffic: this.traffic() });
    Object.assign(job.stop.spot, { x: car.x, y: car.y, z: car.z });
    const contact = car.touch(body),
      hard = this.player.hitChaser(contact, 0.3);
    // They come apart for a moment again and again, and that does not count.
    this.pushed = contact ? this.pushed + dt : Math.max(0, this.pushed - dt * 0.5);
    if ((hard > HARD || this.pushed > PUSHED) && this.pause < 0) {
      this.pause = 1.3;
      this.pushed = 0;
      const { vx, vz } = this.player.physics;
      effects.debris.burst(car.x, car.y + 1, car.z, vx, vz, 10, DARK_PAINT);
      this.jobs.arrive(job);
    } else if (job.left === 0) {
      this.jobs.end('🧦 The thief got away!');
      hud.toast('Try again at the police station.');
    }
  }
}
