import * as THREE from 'three';
import { canvasTexture } from '../graphics/batch';
import { type BallMessage, short } from '../link/messages';
import { BALL_RADIUS, Ball, type Kicker, TEAMS } from '../rules/ball';
import type { Audience } from '../world/island/audience';
import { FIELD, HONK_CITY } from '../world/plan';
import type { GameContext } from './context';
import type { PlayerCar } from './playerCar';

/** What the ball has to know about everybody in the room. */
export interface BallWorld {
  /** Cars of the other players. */
  cars(): readonly Kicker[];
  /** This computer decides where the ball is. Alone it always does. */
  leads(): boolean;
  /** The ball waits in the middle for the kick-off. */
  waits(): boolean;
  /** The game with the ball, if there is one: its number, and whether goals count now. */
  match(): { id: number; counts: boolean; plays: boolean } | undefined;
  /** Something else is going on in the stadium, and nobody wants a ball there. */
  away(): boolean;
  tell(message: BallMessage): void;
}
const STEP = 1 / 120;
/** Seconds that the ball lies in the goal, and between two messages while it moves and while it does not. */
const CHEERS = 2,
  EVERY = 1 / 30,
  RARELY = 0.5;
/** Nobody further away than this, in metres, plays or looks. */
const NEAR = 110;
/** From so many metres on the ball is not put right softly, but at once. */
const JUMP = 4;

/** Black and white like an old football, painted once. */
function skin() {
  return canvasTexture(512, 256, (c) => {
    c.fillStyle = '#f6f3ea';
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#2a2e36';
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 6; k++) {
        const x = (k + (row % 2) / 2) * 85.3 + 20,
          y = 32 + row * 64,
          // Near the poles everything is drawn together.
          wide = 21 / Math.max(0.45, Math.sin(((row + 0.5) / 4) * Math.PI));
        for (const around of [0, -512]) {
          c.beginPath();
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            c.lineTo(x + around + Math.cos(a) * wide, y + Math.sin(a) * 21);
          }
          c.fill();
        }
      }
  });
}

/** The ball in the stadium. It is always there, also for somebody who plays alone. */
export class StadiumBall {
  readonly mesh: THREE.Mesh;
  /** Goals of both teams since the game was opened. */
  goals: [number, number] = [0, 0];
  /** All goals when the game with this number began. */
  private base = { id: -1, goals: [0, 0] };
  private readonly ball = new Ball();
  private time = 0;
  private cheers = 0;
  private sent = -Infinity;
  private heard = -Infinity;
  /** Who has sent the last news. Nobody yet: then old goals are no reason to cheer. */
  private from?: number;
  private quiet = 0;

  constructor(
    private readonly game: GameContext,
    private readonly player: PlayerCar,
    private readonly world: BallWorld,
    private readonly audience?: Audience,
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 32, 22),
      new THREE.MeshStandardMaterial({ map: skin(), roughness: 0.45 }),
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.position.set(FIELD.x, FIELD.y + BALL_RADIUS, FIELD.z);
    if (HONK_CITY) game.stage.scene.add(this.mesh);
  }
  get state() {
    return this.ball.state;
  }
  private near({ x, z }: { x: number; z: number }) {
    return Math.abs(x - FIELD.x) < NEAR && Math.abs(z - FIELD.z) < NEAR;
  }
  /** Whether this player is there. */
  get watched() {
    return this.near(this.player.physics);
  }

  update(dt: number, now: number) {
    this.audience?.update(dt, this.game.stage.camera.position);
    const { player, world, ball } = this,
      others = world.cars().filter((c) => this.near(c)),
      match = world.match(),
      own =
        this.watched && !player.ride && match?.plays !== false
          ? { ...player.outline, vy: player.physics.airborne ? player.physics.vy : 0, mass: player.spec.mass }
          : undefined;
    if (world.away()) {
      this.ball.reset();
      this.cheers = 0;
      this.mesh.visible = false;
      return;
    }
    this.quiet -= dt;
    if (match?.counts && match.id !== this.base.id) this.base = { id: match.id, goals: [...this.goals] };
    if (world.waits()) {
      ball.reset();
      this.cheers = 0;
    } else if (own || others.length || this.cheers) this.roll(dt, [own, ...others]);
    if (world.leads()) this.say(now);
    this.show(dt);
  }
  private roll(dt: number, cars: readonly (Kicker | undefined)[]) {
    const { ball, world } = this;
    for (this.time += dt; this.time >= STEP; this.time -= STEP) {
      const goal = ball.step(STEP, cars, (car, speed) => {
        if (car === 0) this.kicked(speed);
      });
      if (ball.knocked > 2.5) this.thump(ball.knocked);
      // Only the computer that leads counts, or a goal would be two.
      if (goal !== undefined && !this.cheers && world.leads()) {
        this.goals[goal]++;
        this.cheers = CHEERS;
        this.goal(goal);
      }
    }
    if (!this.cheers) return;
    this.cheers = Math.max(0, this.cheers - dt);
    if (!this.cheers && world.leads()) ball.reset();
  }
  private kicked(speed: number) {
    const { sound, input } = this.game,
      c = this.player.physics;
    if (speed < 2) return;
    // One should feel that it has a weight.
    const slower = 1 - Math.min(0.12, speed * 0.006);
    c.vx *= slower;
    c.vz *= slower;
    input.rumble(Math.min(0.7, speed * 0.03), 0.3, 0.12);
    if (speed > 9) sound.boing();
  }
  private thump(speed: number) {
    const { x, z } = this.player.physics,
      far = Math.hypot(x - this.state.x, z - this.state.z);
    if (this.quiet > 0 || far > 90) return;
    this.quiet = 0.12;
    this.game.sound.thump(Math.min(1, speed / 22) * (1 - far / 90));
  }
  /**
   * "2 : 1" for the game that is going on, or for everything that was ever shot. From the own count: the word of the referee may come before or after the goal.
   * While somebody is asked or the result is shown a goal is fun, but it has no score.
   */
  private get score() {
    const { goals, base } = this,
      match = this.world.match();
    if (match && !match.counts) return '';
    const [a, b] = match ? goals.map((n, i) => n - base.goals[i]) : goals;
    return `${a} : ${b}`;
  }
  /** Into a room: what was before does not count. */
  meet() {
    this.from = undefined;
    this.base.id = -1;
  }
  private goal(team: 0 | 1) {
    const { save, sound, hud } = this.game;
    if (!this.watched) return;
    this.audience?.cheer(team);
    sound.fanfare();
    sound.cheer();
    hud.toast(`⚽ GOAL for ${TEAMS[team].name}! ${TEAMS[team].icon}`, this.score, true, 2.5);
    save.stats.goals++;
    this.game.store();
  }

  private say(now: number) {
    const { x, y, z, vx, vy, vz } = this.state,
      moves = Math.abs(vx) + Math.abs(vy) + Math.abs(vz) > 0.05;
    if (now - this.sent < (moves ? EVERY : RARELY)) return;
    this.sent = now;
    this.world.tell({
      kind: 'ball',
      t: short(now, 3),
      at: [x, y, z, vx, vy, vz].map((v) => short(v, 3)),
      goals: [...this.goals],
    });
  }
  /**
   * Where the ball is on the computer that leads. In between this one lets it roll by the same rules, and sees the own kick at once. So both are nearly the
   * same, and the difference goes away softly.
   */
  receive(from: number, { t, at, goals }: BallMessage) {
    const first = this.from === undefined;
    // Every computer has a clock of its own.
    if (from === this.from && t <= this.heard) return;
    this.from = from;
    this.heard = t;
    const { state } = this,
      [x, y, z, vx, vy, vz] = at,
      off = Math.hypot(x - state.x, y - state.y, z - state.z),
      share = off > JUMP ? 1 : 0.3;
    state.x += (x - state.x) * share;
    state.y += (y - state.y) * share;
    state.z += (z - state.z) * share;
    const turn = off > JUMP ? 1 : 0.5;
    state.vx += (vx - state.vx) * turn;
    state.vy += (vy - state.vy) * turn;
    state.vz += (vz - state.vz) * turn;
    for (const team of [0, 1] as const) {
      const more = goals[team] > this.goals[team];
      this.goals[team] = goals[team];
      if (!more || first) continue;
      // Also for the case that this computer has to lead in a moment: the ball lies behind the line, and that goal is counted.
      this.cheers = CHEERS;
      this.goal(team);
    }
  }

  private show(dt: number) {
    const { x, y, z, vx, vz } = this.state,
      { mesh } = this,
      speed = Math.hypot(vx, vz);
    mesh.visible = this.near(this.game.stage.camera.position) || this.watched;
    mesh.position.set(x, y, z);
    if (speed < 0.05) return;
    // It rolls without sliding, around the line across its way.
    mesh.quaternion.premultiply(
      TURN.setFromAxisAngle(AXIS.set(vz / speed, 0, -vx / speed), (speed * dt) / BALL_RADIUS),
    );
  }
}
const TURN = new THREE.Quaternion(),
  AXIS = new THREE.Vector3();
