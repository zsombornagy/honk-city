import { passTime } from '../../core/clock';
import { type PushMessage, type SkyMessage, short, type WorldState } from '../../link/messages';
import type { CountryTraffic } from '../../world/countryTraffic';
import type { Driver } from '../../world/driver';
import type { Traffic } from '../../world/traffic';
import type { TrainTrips } from '../trainTrips';

/** News about the world so many times a second. In between, everybody lets it go on by the same rules. */
const EVERY = 0.1;
/** Cars on the roads of the island for the first player, and for each one more. */
const CARS = 18,
  CARS_EACH = 6;

interface Parts {
  traffic: Traffic;
  countryTraffic: CountryTraffic;
  train?: TrainTrips;
}

/**
 * What all players see together: the other cars, the train and the time of day. One computer leads: it decides, and tells the others.
 * The others do not just show that. They drive the same cars by the same rules and are put right ten times a second. So every car moves
 * smoothly, and any of them can take the lead in a moment when the leader opens a menu.
 */
export class SharedWorld {
  /** This computer decides. */
  leads = true;
  /** Another player sits in the train. */
  private driven = false;
  /** Each message moves the train only once, or it would be held back at the same place until the next one. */
  private lastTrain?: number[];
  hour = 12;
  day = 0;
  passes = true;
  /** Seconds that go on also when the clock is stopped: people on zebras follow them. */
  beat = 0;
  /** Counts how often the referee has chosen a time of day. A newer choice wins. */
  private choice = 0;
  private pause = 0;
  /** Of the news: when it was sent, and by whom. */
  private last = -Infinity;
  private leader = -1;

  constructor(private readonly parts: Parts) {}

  /** The room is open, with the sky of whoever has opened it. */
  begin(hour: number, passes: boolean, day: number, beat = 0) {
    Object.assign(this, { hour, day, passes, beat, leads: true, last: -Infinity, choice: 0 });
    // Bumps from before are nobody's business.
    for (const [, cars] of this.owned) for (const car of cars) car.takePush();
  }
  /** The room is closed. From here on this computer decides everything itself. */
  end() {
    this.setLead(true);
  }
  /**
   * Does this computer decide? And if another player sits in the train: how it moves. When their computer is `silent`, the train waits where
   * everybody sees it now, or it would roll on for ever with nobody at the brake.
   */
  setLead(leads: boolean, driver?: { train: number[]; silent: boolean }) {
    const { train: trips } = this.parts,
      train = driver?.train;
    this.leads = leads;
    this.driven = !!train;
    trips?.setElsewhere(this.driven || !leads);
    if (train && trips && !trips.aboard) {
      if (driver.silent) this.moveTrain([trips.train.pose.s, 0, 0, trips.freight.code]);
      else if (train !== this.lastTrain) this.moveTrain(train);
    }
    this.lastTrain = train;
  }
  private setSky({ hour, day, passes, choice }: Omit<SkyMessage, 'kind'>) {
    Object.assign(this, { hour: ((hour % 24) + 24) % 24, day, passes, choice });
  }
  /** The referee has chosen: on the computer of the referee. */
  choose(hour: number, passes: boolean) {
    this.setSky({ hour, day: this.day, passes, choice: this.choice + 1 });
  }
  /** The same on all others. */
  chosen(sky: SkyMessage) {
    if (sky.choice > this.choice) this.setSky(sky);
  }
  get sky(): SkyMessage {
    return { kind: 'sky', hour: short(this.hour, 4), day: this.day, passes: this.passes, choice: this.choice };
  }
  /** `players` are all together. */
  prepare(players: number) {
    this.parts.countryTraffic.grow(CARS + CARS_EACH * (players - 1));
  }

  receive(from: number, state: WorldState) {
    // Every computer counts its seconds from another moment.
    if (from !== this.leader) this.last = -Infinity;
    this.leader = from;
    if (state.t <= this.last || this.leads) return;
    this.last = state.t;
    const { traffic, countryTraffic, train } = this.parts;
    traffic.follow(state.city);
    countryTraffic.follow(state.country);
    this.beat = state.beat;
    // The leader may not have heard yet that the referee has chosen another time of day.
    if (state.choice >= this.choice) this.setSky(state);
    // Whoever sits in it knows better than the leader, who may not even have heard of that yet.
    if (train?.elsewhere && !this.driven && !train.aboard) this.moveTrain(state.train);
  }
  private moveTrain([s, speed, throttle, goods]: number[]) {
    const { train } = this.parts;
    if (!train || goods === undefined) return;
    train.train.pose.follow(s, speed, throttle);
    train.freight.code = goods;
  }
  get trainRow(): number[] {
    const { train } = this.parts;
    if (!train) return [];
    const { pose } = train.train;
    return [short(pose.s), short(pose.speed), short(pose.throttle), train.freight.code];
  }

  /** The cars that belong to the leader. */
  private get owned(): ['city' | 'country', readonly Driver[]][] {
    const { traffic, countryTraffic } = this.parts;
    return [
      ['city', traffic.cars],
      ['country', countryTraffic.everyCar],
    ];
  }
  /** Traffic that the player has just hit, for the computer that drives it. */
  pushes(leader: number | undefined): PushMessage[] {
    const news: PushMessage[] = [];
    for (const [what, cars] of this.owned)
      cars.forEach((car, number) => {
        const slide = car.takePush()?.map((v) => short(v));
        if (slide && !this.leads && leader !== undefined)
          news.push({ kind: 'push', to: leader, what, number, slide, harm: 0 });
      });
    return news;
  }
  /** Somebody else has hit one. */
  pushed({ what, number, slide }: PushMessage) {
    for (const [name, cars] of this.owned) if (name === what) cars[number]?.pushAside(slide);
  }

  update(dt: number) {
    this.beat += dt;
    if (this.passes) passTime(this, dt);
  }
  /** What the others have to hear now, if anything. */
  news(dt: number, now: number): WorldState | undefined {
    this.pause -= dt;
    if (!this.leads || this.pause > 0) return undefined;
    this.pause = EVERY;
    const { traffic, countryTraffic } = this.parts;
    return {
      kind: 'world',
      t: now,
      hour: short(this.hour, 4),
      day: this.day,
      passes: this.passes,
      beat: short(this.beat),
      choice: this.choice,
      city: traffic.pack(),
      country: countryTraffic.pack(),
      train: this.trainRow,
    };
  }
}
