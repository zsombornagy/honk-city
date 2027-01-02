import { clockText } from '../../../core/text';
import type { MatchState } from '../../../link/messages';
import { derbyMove, pickRival, type Rival } from '../../../rules/derbyDriver';
import { derbyBots, derbyCars, derbyPlace, FIRST_BOT } from '../../../rules/games/derby';
import { placeText } from '../../../rules/games/places';
import type { CarId } from '../../../vehicles/catalog';
import { derbyStart, OUTSIDE } from '../../../world/plan';
import type { BotAt, BotSeat } from '../botCars';
import { type BotScene, GameView } from './game';

/** The drivers of the computer, and what they sit in. */
const CREW: readonly { name: string; model: CarId; paint: number }[] = [
  { name: 'Rusty Nail', model: 'estate', paint: 0xb5651d },
  { name: 'Big Dent', model: 'pickup', paint: 0x3f7fbf },
  { name: 'Old Rattle', model: 'bean', paint: 0x7a9a4a },
  { name: 'Loud Clank', model: 'muscle', paint: 0xd24b3e },
  { name: 'Mad Scrap', model: 'goat', paint: 0xe0b040 },
  { name: 'Grumpy Bolt', model: 'taxi', paint: 0x8a5fb0 },
  { name: 'Wild Spanner', model: 'coupe', paint: 0x40a8a0 },
];
/** Seconds after which somebody who is out is brought to the gate. */
const LOOKS = 3.5;

/** Whose car is broken is out, and the last one that still drives has won. */
export class DerbyGame extends GameView {
  /** How many were out at the last look, and for how long this player is. */
  private out = 0;
  private since = 0;
  private outside = false;
  /** Whom each car of the computer goes for. */
  private readonly hunts = new Map<number, number>();
  /** This player was in it. Whoever only looked on keeps the dents of their own drive. */
  private fought = false;

  /** Everybody has a place for the whole game, also when somebody leaves. */
  place({ yes }: MatchState) {
    return derbyStart([...yes].sort((a, b) => a - b).indexOf(this.me));
  }
  protected override nameOf(id: number) {
    return id < FIRST_BOT ? super.nameOf(id) : (CREW[id - FIRST_BOT]?.name ?? 'Somebody');
  }
  override badge({ list }: MatchState, id: number) {
    return list.some(([who]) => who === id) ? '💤' : '💥';
  }
  announce() {
    this.hud.toast(
      '💥 Demolition derby!',
      'Hit the others in the side, or jump onto their roof with the horn. The last one that drives wins!',
      true,
      5,
    );
  }
  override go() {
    this.fought = true;
    this.seat.player.fights = true;
  }
  show(state: MatchState, dt: number) {
    const { hud, me } = this,
      cars = derbyCars(state),
      left = Math.max(0, cars - state.list.length),
      place = derbyPlace(state, me),
      { damage } = this.seat.player;
    this.tellWhoIsOut(state);
    if (place === undefined) {
      hud.showJob(
        `💥 ${left} of ${cars} still drive · ${clockText(Math.ceil(state.clock))}`,
        damage < 0.3 ? 'Hit them in the side!' : damage < 0.7 ? 'Mind your car!' : 'Your car is nearly broken!',
        { time: state.clock / Math.max(1, state.total), care: Math.max(0, 1 - damage), icon: '🔧' },
      );
      return;
    }
    hud.showJob(`😵 You are ${placeText(place)}`, `${left} still drive · ${clockText(Math.ceil(state.clock))}`);
    this.since += dt;
    if (this.since < LOOKS || this.outside) return;
    // The others go on. Outside of the gate one is in nobody's way.
    this.outside = true;
    this.rest();
    this.seat.world.gather(OUTSIDE, false);
  }
  private tellWhoIsOut({ list }: MatchState) {
    if (this.out < list.length) {
      // The one that was out last is the first in the list.
      const [[who]] = list;
      this.sound.pop();
      if (who === this.me)
        this.hud.toast('😵 You are out!', this.seat.player.broken ? '' : 'You were away for too long.', true, 2.5);
      else this.hud.toast(`💥 ${this.nameOf(who)} is out!`, '', false, 2.5);
    }
    this.out = list.length;
  }
  tell(state: MatchState, more: string) {
    const place = derbyPlace(state, this.me);
    this.hud.toast(
      place === 1
        ? `🏆 You have won!${more}`
        : place
          ? `💥 You are ${placeText(place)}!${more}`
          : '💥 The derby is over',
      state.list
        .slice(0, 3)
        .map(([who], i) => `${i + 1}. ${this.nameOf(who)}`)
        .join(' · '),
      true,
      8,
    );
  }
  override rest() {
    this.seat.player.fights = false;
  }
  override end() {
    this.rest();
    if (this.fought) this.seat.player.repairAtOnce();
  }

  // ---- The cars of the computer -----------------------------------------------------------------

  override get fights() {
    return true;
  }
  override bots(state: MatchState): BotSeat[] {
    return derbyBots(state).map((id, i) => ({
      id,
      ...{ model: CREW[i].model, paint: CREW[i].paint, icon: '💢' },
      start: derbyStart(state.yes.length + i),
    }));
  }
  override drive(state: MatchState, bot: BotAt, { people, bots }: BotScene) {
    const all: Rival[] = [...people, ...bots].filter(({ id }) => !state.list.some(([who]) => who === id));
    this.hunts.delete(bot.id);
    // Nobody is hunted any more by those who are broken themselves.
    for (const { id, damage } of bots) if (damage >= 1) this.hunts.delete(id);
    const rival = state.phase === 'run' && bot.damage < 1 ? pickRival(bot, all, [...this.hunts.values()]) : undefined;
    if (rival) this.hunts.set(bot.id, rival.id);
    return derbyMove(bot, rival, all, state.clock);
  }
}
