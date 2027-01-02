import { BusLine, SEATS } from '../rules/busLine';
import type { Passengers } from '../world/people/passengers';
import type { Prop } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** The bus stands at a stop when it is slower than this, in m/s, and its middle no further away, in metres. */
const SLOW = 0.6,
  AT = 10.5;

/** Whoever drives the bus is a bus driver: people at the stops get in, and pay when they get out somewhere else. The rules are in `rules/busLine.ts`. */
export class BusSystem {
  private readonly line = new BusLine();
  /** The bus has just come: one word about it is enough for each visit. */
  private greets = true;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly passengers: Passengers,
    private readonly stops: readonly Prop[],
  ) {}

  private get drives() {
    return this.player.spec.id === 'bus' && !this.player.ride && this.stops.length > 0;
  }
  /** For the map, as long as somebody sits in the bus. */
  get pins() {
    return this.drives ? this.stops.map(({ x, z }) => ({ x, z, icon: '🚏' })) : [];
  }
  private places(stop: Prop) {
    return (i: number) => {
      const aside = -1.2 + (i % 5) * 0.62,
        ahead = 1.15 + Math.floor(i / 5) * 0.6;
      return {
        x: stop.x + Math.cos(stop.yaw) * aside + Math.sin(stop.yaw) * ahead,
        z: stop.z - Math.sin(stop.yaw) * aside + Math.cos(stop.yaw) * ahead,
      };
    };
  }
  /** `free`: the player has no job and no game, and nobody is after them. */
  update(dt: number, free: boolean) {
    const { line, passengers, player } = this;
    if (!this.drives) {
      if (line.riders.length) line.leave();
      passengers.goHome();
      return;
    }
    const c = player.physics,
      at =
        free && player.groundSpeed < SLOW && !player.mesh.broken
          ? this.stops.findIndex((s) => Math.hypot(s.x - c.x, s.z - c.z) < AT)
          : -1;
    if (at < 0) {
      this.greets = true;
      line.missed(passengers.missed());
    }
    const news = line.update(dt, at < 0 ? undefined : at, at < 0 ? 0 : passengers.waiting(at));
    if (!news) return;
    const { hud, sound, save } = this.game,
      stop = this.stops[at],
      // The door is at the front, on the side of the stop, whichever way the bus stands.
      [fx, fz] = [Math.sin(c.yaw), Math.cos(c.yaw)],
      side = Math.sign((stop.x - c.x) * -fz + (stop.z - c.z) * fx) || 1,
      out = player.spec.width / 2 + 0.3,
      door = {
        x: c.x + fx * player.spec.length * 0.3 - fz * side * out,
        y: c.y,
        z: c.z + fz * player.spec.length * 0.3 + fx * side * out,
      };
    if (news.kind === 'in') {
      passengers.board(at, door);
      if (this.greets) hud.toast('🚌 Hop on!', 'Now bring them to another bus stop.');
      this.greets = false;
      hud.streak(`🚌 ${line.riders.length} on board`, line.riders.length >= SEATS ? 'The bus is full' : '');
      sound.door();
      return;
    }
    passengers.alight(news.people, door, this.places(stop));
    save.money += news.coins;
    save.stats.riders += news.people;
    sound.coin();
    hud.toast(
      `🚏 ${news.people === 1 ? 'Somebody gets' : `${news.people} people get`} out`,
      `Thank you, bus driver! +${news.coins} coins`,
    );
    this.greets = false;
    this.game.store();
  }
}
