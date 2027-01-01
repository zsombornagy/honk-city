import type { MatchState } from '../../../link/messages';
import { TEAMS, teamOf } from '../../../rules/ball';
import { ballMove } from '../../../rules/ballPlayer';
import { ballGoal, ballWinner, botPlaces } from '../../../rules/games/ball';
import type { CarId } from '../../../vehicles/catalog';
import { kickOff } from '../../../world/plan';
import type { BotAt, BotSeat } from '../botCars';
import { type BotScene, GameView } from './game';

const MODELS: readonly CarId[] = ['bean', 'goat'],
  PAINT = [0xf2553d, 0x2f8fd0] as const;
/** Every other place belongs to the same team. */
const sideOf = (place: number) => (place % 2) as 0 | 1;

/** Two teams, two goals and a ball in the stadium. */
export class BallGame extends GameView {
  private team({ teams }: MatchState) {
    return TEAMS[teamOf(teams, this.me) ?? 0];
  }
  /** "🔴 2 : 1 🔵" */
  private goals({ score: [a = 0, b = 0] }: MatchState) {
    return `${TEAMS[0].icon} ${a} : ${b} ${TEAMS[1].icon}`;
  }
  /** Both teams on their own side, looking at the ball. */
  place({ teams }: MatchState) {
    const team = teamOf(teams, this.me);
    return team === undefined ? undefined : kickOff(team, Math.floor(teams.indexOf(this.me) / 2));
  }
  override badge({ teams }: MatchState, id: number) {
    return TEAMS[teamOf(teams, id) ?? 0].icon;
  }
  override ready(state: MatchState) {
    return this.goals(state);
  }
  announce(state: MatchState) {
    // Later rounds are only the next kick-off.
    if (state.round) return;
    const team = this.team(state);
    this.hud.toast(
      `${team.icon} You play for ${team.name}!`,
      `Push the ball into the ${team.icon === '🔴' ? 'blue' : 'red'} goal. ${ballGoal(state.rules)} goals win. The horn makes you jump!`,
      true,
      4,
    );
  }
  show(state: MatchState) {
    const team = this.team(state);
    this.hud.showJob(
      `⚽ ${this.goals(state)}`,
      `You are ${team.icon} ${team.name} · ${ballGoal(state.rules)} goals win`,
    );
  }
  tell(state: MatchState, more: string) {
    const winner = ballWinner(state),
      mine = winner !== undefined && winner === teamOf(state.teams, this.me);
    this.hud.toast(
      mine
        ? `🏆 You have won!${more}`
        : winner === undefined
          ? '🤝 Nobody has won'
          : `⚽ ${TEAMS[winner].name} has won!`,
      this.goals(state),
      true,
      8,
    );
  }

  /** The places in the two teams that nobody has. */
  override bots(state: MatchState): BotSeat[] {
    return botPlaces(state).map((place, i) => ({
      id: place,
      model: MODELS[i % MODELS.length],
      paint: PAINT[sideOf(place)],
      start: kickOff(sideOf(place), Math.floor(place / 2)),
      icon: TEAMS[sideOf(place)].icon,
    }));
  }
  override drive({ teams }: MatchState, bot: BotAt, { ball, people, bots }: BotScene) {
    const team = sideOf(bot.id),
      mates = [
        // Whoever stands still and looks on does not want the ball.
        ...people.filter((p) => teamOf(teams, p.id) === team && p.speed > 1.5),
        ...bots.filter((b) => b.id !== bot.id && sideOf(b.id) === team),
      ];
    return { ...ballMove(bot, ball, team, mates), ball };
  }
}
