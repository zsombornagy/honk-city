import { type MatchState, MOST_PLAYERS } from '../../link/messages';
import { GOALS_TO_WIN, teamOf } from '../ball';
import { type Contender, type GameDefinition, GameReferee, numbers, oneOf, type Scene } from './game';

/** Seconds of cheering after a goal, until the next kick-off, and for a whole game. */
const CHEERS = 2,
  KICK_OFF = 3.5;
export const LONGEST_BALL = 900;
/** For everybody in the team that has won. */
export const TEAM_COINS = 25;
export const ballGoal = ([goal]: readonly number[]): number => oneOf(GOALS_TO_WIN, goal);
/**
 * The places in the two teams that the computer takes, if everybody wanted that: then there are always two against two. Also that of somebody who has left.
 */
export const botPlaces = ({ game, phase, rules, players, teams }: MatchState): number[] =>
  game === 'ball' && rules[1] && phase !== 'ask' && phase !== 'ended'
    ? Array.from({ length: MOST_PLAYERS }, (_, place) => place).filter((place) => !players.includes(teams[place]))
    : [];
/** The team that has more goals, or nobody. */
export const ballWinner = ({ score: [a = 0, b = 0] }: MatchState): 0 | 1 | undefined =>
  a === b ? undefined : a > b ? 0 : 1;

/** A goal, some cheering, and everybody stands at the kick-off again, until one team has enough of them. */
class BallReferee extends GameReferee {
  /** Goals of both teams in the last look, and seconds for which everybody still cheers. */
  private before?: readonly number[];
  private cheers = 0;

  override begin() {
    this.state.teams = [...this.state.players];
    this.state.score = [0, 0];
  }
  override remember(_all: readonly Contender[], { goals }: Scene) {
    this.before = goals.slice();
  }
  /** Everybody who is left may play for the same team. Then the other one needs cars of the computer. */
  override get enough() {
    const { teams, players, rules } = this.state;
    return !!rules[1] || new Set(players.map((id) => teamOf(teams, id))).size > 1;
  }
  look(dt: number, _all: readonly Contender[], { goals }: Scene) {
    const { state } = this;
    state.total += dt;
    if (this.cheers) {
      // Nobody scores now. But another computer may begin to lead, and if it has not heard of the goal yet, the numbers go back and forth.
      this.cheers = Math.max(0, this.cheers - dt);
      if (this.cheers) return;
      // A game without an end is no fun for whoever has to have lunch.
      if (Math.max(...state.score) >= ballGoal(state.rules) || state.total > LONGEST_BALL) this.over();
      else Object.assign(state, { phase: 'ready', round: state.round + 1, clock: KICK_OFF });
      return;
    }
    // Only what is new counts, and a goal that was counted stays.
    const more = goals.map((n, team) => Math.max(0, n - (this.before?.[team] ?? n)));
    this.before = goals.slice();
    state.score = more.map((n, team) => n + (state.score[team] ?? 0));
    if (Math.max(...more) || state.total > LONGEST_BALL) this.cheers = CHEERS;
  }
}

export const BALL: GameDefinition = {
  icon: '⚽',
  name: 'Ball in the stadium',
  asks: 'ball in the stadium',
  how: 'Two teams, two goals, and a ball as large as a car. Fast cars are there first, and long ones are good in front of the own goal.',
  about: ({ rules }) =>
    `⚽ Two teams, two goals${rules[1] ? ', and the computer fills up' : ''}. The first team with ${ballGoal(rules)} goals wins.`,
  over: '⚽ Finished!',
  onlyHonkCity: true,
  choices: [
    { name: 'Goals to win', usual: GOALS_TO_WIN[0], values: numbers(GOALS_TO_WIN) },
    {
      name: 'The computer plays too',
      usual: 1,
      values: [
        [1, 'Until it is two against two'],
        [0, 'No, only we'],
      ],
      onlyTogether: true,
    },
  ],
  alone: true,
  prize(state, me) {
    const winner = ballWinner(state);
    return winner !== undefined && teamOf(state.teams, me) === winner ? TEAM_COINS : 0;
  },
  referee: BallReferee,
};
