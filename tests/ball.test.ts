import { describe, expect, it } from 'vitest';
import { BALL_RADIUS, Ball, type Kicker, teamOf } from '../src/rules/ball';
import { ballMove, type Move, shouldJump } from '../src/rules/ballPlayer';
import { botPlaces, LONGEST_BALL } from '../src/rules/games/ball';
import { type Contender, READY } from '../src/rules/games/game';
import { Match, prize } from '../src/rules/together';
import { CarPhysics } from '../src/vehicles/carPhysics';
import { CAR_SPECS } from '../src/vehicles/catalog';
import { makeColliders } from '../src/world/colliders';
import { addIslandColliders } from '../src/world/island';
import {
  FIELD,
  GATE,
  GOAL,
  keepOnField,
  kickOff,
  land,
  makeGround,
  makeLayout,
  NETWORK,
  onField,
  onWay,
  STADIUM,
} from '../src/world/plan';

const DT = 1 / 120,
  layout = makeLayout(),
  ground = makeGround(layout),
  solid = makeColliders(layout);
addIslandColliders(solid);
const car = (x: number, z: number, vx = 0, vz = 0): Kicker => ({
  x: FIELD.x + x,
  y: FIELD.y,
  z: FIELD.z + z,
  vx,
  vz,
  r: 1,
  long: { x: 1.1, z: 0 },
});
/** Lets the ball roll; the cars drive on as they are. Returns who got a goal. */
function roll(ball: Ball, seconds: number, cars: Kicker[] = [], look = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    for (const c of cars) {
      c.x += c.vx * DT;
      c.z += c.vz * DT;
    }
    const goal = ball.step(DT, cars);
    look();
    if (goal !== undefined) return goal;
  }
  return undefined;
}

describe('the stadium', () => {
  it('is flat, and its field can be driven on everywhere', () => {
    for (let x = -FIELD.length + 2; x < FIELD.length - 1; x += 4)
      for (let z = -FIELD.width + 2; z < FIELD.width - 1; z += 4) {
        const [px, pz] = [FIELD.x + x, FIELD.z + z];
        expect(ground.height(px, pz)).toBeCloseTo(FIELD.y, 1);
        expect(ground.surface(px, pz)).toBe('road');
        expect(solid.hit(px, pz, 1, FIELD.y), `${x} ${z}`).toBeUndefined();
      }
  });
  it('can be reached by road, through its gate', () => {
    expect(NETWORK.nearest(GATE).edge.name).toBe('Bowl Road');
    for (let z = onWay('Bowl Road', 0.1).z; z > FIELD.z; z -= 1)
      expect(solid.hit(STADIUM.at[0], z, 1.2, ground.height(STADIUM.at[0], z)), `${z}`).toBeUndefined();
  });
  it('has walls all around, so nobody leaves it by accident', () => {
    for (let a = 0; a < 6.28; a += 0.05) {
      let out = false;
      for (let r = 5; r < 75 && !out; r += 0.4) {
        const [x, z] = [FIELD.x + Math.sin(a) * r, FIELD.z + Math.cos(a) * r];
        // Through the gate one may leave.
        if (solid.hit(x, z, 0.9, FIELD.y + 0.3) || (z > FIELD.z + FIELD.width && Math.abs(x - FIELD.x) < 6)) break;
        out = !onField(x, z) && Math.abs(x - FIELD.x) > 7;
      }
      expect(out, `${a}`).toBe(false);
    }
  });
  it('has nothing in its way that stood there before', () => {
    for (const r of land.roads.roads)
      for (const p of r.points) if (r.name !== 'Bowl Road') expect(onField(p.x, p.z), r.name).toBe(false);
  });
  it('gives every player a place of their own on their side', () => {
    const at = ([0, 1] as const).flatMap((team) => [0, 1].map((slot) => ({ team, ...kickOff(team, slot) })));
    for (const [i, a] of at.entries()) {
      expect(Math.sign(a.x - FIELD.x)).toBe(a.team ? 1 : -1);
      // Everybody looks at the ball.
      expect(Math.sin(a.yaw) * (FIELD.x - a.x)).toBeGreaterThan(15);
      for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(7);
    }
  });
});

describe('the ball', () => {
  it('lies still until somebody comes', () => {
    const ball = new Ball();
    roll(ball, 5);
    expect([ball.state.x, ball.state.y, ball.state.z]).toEqual([FIELD.x, FIELD.y + BALL_RADIUS, FIELD.z]);
  });
  it('rolls away in front of a car, and further when that is faster', () => {
    const far = (speed: number) => {
      const ball = new Ball(),
        c = car(-12, 0, speed);
      roll(ball, 12 / speed + 0.1, [c]);
      c.vx = 0;
      roll(ball, 1.5, [c]);
      return ball.state.x - FIELD.x;
    };
    expect(far(6)).toBeGreaterThan(4);
    expect(far(15)).toBeGreaterThan(far(6) + 8);
  });
  it('goes to the side when it is hit at its side', () => {
    const ball = new Ball();
    roll(ball, 1.6, [car(-12, 1.1, 12)]);
    expect(ball.state.z).toBeLessThan(FIELD.z - 2);
  });
  it('stays so low that a car can reach it with a jump, however hard it is hit', () => {
    for (const speed of [10, 20, 30])
      for (const side of [0, 0.5, 1]) {
        const ball = new Ball();
        let top = 0;
        const c = car(-8, side, speed);
        roll(ball, 8 / speed + 2, [c], () => {
          top = Math.max(top, ball.state.y - FIELD.y - BALL_RADIUS);
        });
        expect(top, `${speed} ${side}`).toBeGreaterThan(0.1);
        // Its lower side is under the roof of a car that jumps.
        expect(top, `${speed} ${side}`).toBeLessThan(3.4);
      }
  });
  it('never goes up faster than cars can follow, also when it is hit again and again in the air', () => {
    const ball = new Ball();
    let top = 0;
    for (let n = 0; n < 60; n++) {
      // Somebody who is always just below it, and comes up with it
      const { x, y, z } = ball.state;
      roll(ball, 0.05, [{ x: x - 0.6, y: y - 2, z, vx: 16, vy: 8.7, vz: 0, r: 1 }]);
      if (n % 10 === 9) roll(ball, 0.6);
      top = Math.max(top, ball.state.vy);
    }
    expect(top).toBeGreaterThan(5);
    expect(top).toBeLessThan(9.6);
  });
  it('is stopped in the air by somebody who jumps, and flies over somebody who does not', () => {
    const shot = (jumps: boolean) => {
      const ball = new Ball(),
        keeper = new CarPhysics(CAR_SPECS[0], { height: () => FIELD.y, surface: () => 'road' });
      keeper.place(FIELD.x + 30, FIELD.z, -Math.PI / 2);
      Object.assign(ball.state, { x: FIELD.x + 14, y: FIELD.y + 3.4, vx: 24, vy: 8 });
      for (let t = 0; t < 1.7; t += DT) {
        if (jumps && t > 0.25) keeper.jump();
        keeper.step({ steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false }, DT);
        const { x, y, z, vx, vy, vz } = keeper;
        ball.step(DT, [{ x, y, z, vx, vy, vz, r: 1, long: { x: -0.9, z: 0 } }]);
      }
      return ball.state.x - FIELD.x;
    };
    expect(shot(false)).toBeGreaterThan(36);
    expect(shot(true)).toBeLessThan(31);
  });
  it('bounces on the ground, lower each time, and comes to rest', () => {
    const ball = new Ball();
    ball.state.y += 8;
    const tops: number[] = [];
    let last = 0;
    roll(ball, 12, [], () => {
      if (last > 0 && ball.state.vy <= 0) tops.push(ball.state.y);
      last = ball.state.vy;
    });
    expect(tops.length).toBeGreaterThan(2);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeLessThanOrEqual(tops[i - 1] + 1e-9);
    expect(ball.state.y).toBeCloseTo(FIELD.y + BALL_RADIUS);
  });
  it('never leaves the field, however hard and wherever it is hit', () => {
    for (let a = 0; a < 6.28; a += 0.11) {
      const ball = new Ball();
      Object.assign(ball.state, { vx: Math.sin(a) * 60, vz: Math.cos(a) * 60, vy: 14 });
      roll(ball, 14, [], () => {
        const { x, y, z } = ball.state;
        expect(Math.abs(x - FIELD.x)).toBeLessThan(FIELD.length + GOAL.deep);
        expect(Math.abs(z - FIELD.z)).toBeLessThan(FIELD.width);
        expect(y).toBeGreaterThan(FIELD.y + BALL_RADIUS - 0.01);
      });
    }
  });
  it('stays in the goal while everybody cheers', () => {
    for (const side of [-1, 1]) {
      const ball = new Ball();
      Object.assign(ball.state, { x: FIELD.x + side * (FIELD.length - 8), vx: side * 30, vy: 4 });
      for (let t = 0; t < 2.5; t += DT) {
        ball.step(DT, []);
        expect(Math.abs(ball.state.x - FIELD.x)).toBeLessThan(FIELD.length + GOAL.deep - BALL_RADIUS + 0.01);
      }
      expect(Math.abs(ball.state.x - FIELD.x)).toBeGreaterThan(FIELD.length);
    }
  });
  it('is a goal in the hole and nowhere else', () => {
    const shoot = (x: number, z: number, y = 0) => {
      const ball = new Ball();
      Object.assign(ball.state, { x: FIELD.x + x * (FIELD.length - 18), z: FIELD.z + z, vx: x * 30 });
      ball.state.y += y;
      return roll(ball, 1.2);
    };
    expect([shoot(1, 0), shoot(-1, 0), shoot(1, 5)]).toEqual([0, 1, 0]);
    expect([shoot(1, 9.5), shoot(-1, -12), shoot(1, 0, 14)]).toEqual([undefined, undefined, undefined]);
  });
  it('can be freed from a corner by one car alone', () => {
    const ball = new Ball();
    Object.assign(ball.state, { x: FIELD.x + FIELD.length - BALL_RADIUS, z: FIELD.z + FIELD.width - BALL_RADIUS });
    // Along the wall, as one would do it
    roll(ball, 2.4, [car(FIELD.length - 10, FIELD.width - 1.2, 9, 0)]);
    const { x, z } = ball.state;
    expect(Math.hypot(x - FIELD.x - FIELD.length, z - FIELD.z - FIELD.width)).toBeGreaterThan(4);
  });
});

it('makes two teams of everybody, as even as possible', () => {
  for (const players of [
    [0, 1],
    [0, 2, 3],
    [1, 2, 5, 6],
  ]) {
    const teams = players.map((id) => teamOf(players, id));
    expect(Math.abs(teams.filter((t) => t === 0).length - teams.filter((t) => t === 1).length)).toBeLessThan(2);
  }
  expect(teamOf([0, 1], 7)).toBeUndefined();
});

describe('a player of the computer', () => {
  /** A simple car: it turns as fast as a real one and needs time to get fast. */
  function drive(me: { x: number; z: number; yaw: number; v: number }, { to, speed }: Move) {
    const off = Math.atan2(to.x - me.x, to.z - me.z) - me.yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off)),
      want = Math.abs(turn) > 1 ? 5 : speed;
    me.yaw += Math.max(-2, Math.min(2, turn * 3)) * DT;
    me.v += Math.max(-9, Math.min(6, want - me.v)) * DT;
    me.x = Math.max(
      FIELD.x - FIELD.length + 1.5,
      Math.min(FIELD.x + FIELD.length - 1.5, me.x + Math.sin(me.yaw) * me.v * DT),
    );
    me.z = Math.max(
      FIELD.z - FIELD.width + 1.5,
      Math.min(FIELD.z + FIELD.width - 1.5, me.z + Math.cos(me.yaw) * me.v * DT),
    );
  }
  const kicker = (me: { x: number; z: number; yaw: number; v: number }): Kicker => ({
    ...{ x: me.x, y: FIELD.y, z: me.z, r: 1.05 },
    vx: Math.sin(me.yaw) * me.v,
    vz: Math.cos(me.yaw) * me.v,
  });
  it('gets goals on an empty field, and nearly never in the own one', () => {
    let good = 0,
      bad = 0,
      none = 0;
    for (const team of [0, 1] as const)
      for (let n = 0; n < 14; n++) {
        const ball = new Ball(),
          start = kickOff(team, n % 2),
          me = { x: start.x, z: start.z, yaw: start.yaw, v: 0 };
        Object.assign(ball.state, { x: FIELD.x + Math.sin(n * 2.4) * 36, z: FIELD.z + Math.cos(n * 1.7) * 20 });
        let goal: number | undefined;
        for (let t = 0; t < 60 && goal === undefined; t += DT) {
          drive(me, ballMove(me, ball.state, team, []));
          goal = ball.step(DT, [kicker(me)]);
        }
        if (goal === team) good++;
        else if (goal === undefined) none++;
        else bad++;
      }
    expect({ enough: good >= 20, bad: bad <= 3 }, `${good} good, ${bad} own goals, ${none} without`).toEqual({
      enough: true,
      bad: true,
    });
  });
  it('leaves the ball to somebody of the team who is nearer, and guards the own goal', () => {
    const ball = { x: FIELD.x + 10, y: FIELD.y, z: FIELD.z + 8, vx: 0, vy: 0, vz: 0 },
      { to } = ballMove({ x: FIELD.x - 30, z: FIELD.z }, ball, 0, [{ x: FIELD.x + 4, z: FIELD.z + 8 }]);
    expect(to.x).toBeLessThan(ball.x - 15);
    expect(onField(to.x, to.z)).toBe(true);
  });
});

describe('the game with the ball', () => {
  const somebody = (id: number): Contender => ({
    id,
    car: 'bean',
    paint: id,
    body: { x: id * 9, y: 0, z: 0, vx: 0, vz: 0, r: 1 } as Contender['body'],
    speed: 0,
    paused: false,
    swims: 0,
    gates: 0,
    ahead: 0,
    points: 0,
    damage: 0,
    grabbed: 0,
    stopped: false,
    hits: 0,
  });
  /** Somebody has played with the ball before: those goals do not count. */
  function game(players: number[], goal = 3) {
    const match = new Match(1, 'ball', players, () => 0, '', [], { rules: [goal] }),
      goals = [4, 7],
      there = new Set(players),
      look = (seconds: number) => {
        for (let t = 0; t < seconds; t += 0.1) match.update(0.1, [...there].map(somebody), { goals });
      };
    look(READY + 0.2);
    return { match, goals, there, look };
  }
  it('goes back to the kick-off after each goal, and ends with enough of them', () => {
    const { match, goals, look } = game([0, 1]);
    expect([match.state.phase, match.state.score]).toEqual(['run', [0, 0]]);
    for (const [i, team] of [0, 1, 0].entries()) {
      goals[team]++;
      look(0.3);
      // First they cheer.
      expect(match.state.phase).toBe('run');
      look(2.2);
      expect([match.state.phase, match.state.round]).toEqual(['ready', i + 1]);
      look(4);
      expect(match.state.phase).toBe('run');
    }
    expect(match.state.score).toEqual([2, 1]);
    goals[0]++;
    look(2.5);
    expect([match.state.phase, match.state.score]).toEqual(['over', [3, 1]]);
    expect([0, 1].map((id) => prize(match.state, id))).toEqual([25, 0]);
  });
  it('never takes a goal back, or counts it twice, when another computer leads and has not heard of it', () => {
    const { match, goals, look } = game([0, 1, 2]);
    goals[0]++;
    look(0.3);
    goals[0]--;
    look(0.3);
    expect(match.state.score).toEqual([1, 0]);
    goals[0]++;
    look(1);
    goals[0]--;
    look(1);
    expect([match.state.phase, match.state.round, match.state.score]).toEqual(['ready', 1, [1, 0]]);
    look(4);
    expect([match.state.phase, match.state.score]).toEqual(['run', [1, 0]]);
    // And the next one counts, whatever the numbers were before.
    goals[0]++;
    look(0.3);
    expect(match.state.score).toEqual([2, 0]);
  });
  it('pays everybody in the team that has won', () => {
    const { match, goals, look } = game([2, 3, 5, 6]);
    goals[1] += 3;
    look(2.5);
    expect([2, 3, 5, 6].map((id) => prize(match.state, id))).toEqual([0, 25, 0, 25]);
  });
  it('leaves everybody in their team when somebody goes, and the computer takes the free place', () => {
    const { match, goals, there, look } = game([0, 1, 2], 3);
    match.state.rules[1] = 1;
    expect(botPlaces(match.state)).toEqual([3]);
    goals[0] += 2;
    look(0.3);
    there.delete(0);
    look(6.5);
    expect([1, 2].map((id) => teamOf(match.state.teams, id))).toEqual([1, 0]);
    expect(botPlaces(match.state)).toEqual([0, 3]);
    goals[0]++;
    look(2.5);
    expect([1, 2].map((id) => prize(match.state, id))).toEqual([0, 25]);
  });
  it('ends when the whole other team has left, but not when the computer plays for it', () => {
    for (const fill of [0, 1]) {
      const { match, there, look } = game([0, 1, 2]);
      match.state.rules[1] = fill;
      there.delete(1);
      look(0.3);
      expect(match.ended, `${fill}`).toBe(!fill);
    }
  });
  it('goes on when one leaves, ends when nobody is left to play against, and does not go on for ever', () => {
    const { match, there, look } = game([0, 1, 2]);
    there.delete(2);
    look(0.5);
    expect(match.state.phase).toBe('run');
    look(LONGEST_BALL + 3);
    expect(['over', 'ended']).toContain(match.state.phase);
    const other = game([0, 1]);
    other.there.delete(1);
    other.look(0.5);
    expect(other.match.ended).toBe(true);
  });
});

describe('a jump', () => {
  it('goes as high as the ball flies, and nobody jumps twice in the air', () => {
    const c = new CarPhysics(CAR_SPECS[0], { height: () => 0, surface: () => 'road' });
    c.place(0, 0, 0);
    expect(c.jump()).toBe(true);
    expect(c.jump()).toBe(false);
    let top = 0,
      seconds = 0;
    do {
      c.step({ steer: 0, gas: 0, brake: 0, clutch: 0, handbrake: false, shiftUp: false, shiftDown: false }, 1 / 120);
      top = Math.max(top, c.y);
      seconds += 1 / 120;
    } while (c.airborne && seconds < 5);
    expect(top).toBeGreaterThan(2.3);
    expect(top).toBeLessThan(3.2);
    expect(seconds).toBeLessThan(1.5);
    expect(c.jump()).toBe(true);
  });
  it('is what a player of the computer does when the ball comes in the air, and not when it rolls', () => {
    const me = { x: FIELD.x, z: FIELD.z, vx: 0, vz: 0 },
      ball = (y: number, x = 7) => ({ x: FIELD.x + x, y: FIELD.y + y, z: FIELD.z, vx: -20, vy: 1, vz: 0 });
    expect(shouldJump(me, ball(4))).toBe(true);
    expect(shouldJump(me, ball(BALL_RADIUS))).toBe(false);
    expect(shouldJump(me, ball(4, 30))).toBe(false);
  });
});

describe('the walls of the stadium', () => {
  /** Flies over the field from here, and tells the largest step to the side and how far its ends came over the edge. */
  const fly = (from: { x: number; z: number; yaw: number; vx: number; vz: number }, length: number, seconds = 6) => {
    const c = { ...from, x: FIELD.x + from.x, z: FIELD.z + from.z };
    let jerk = 0,
      over = 0;
    for (let t = 0; t < seconds; t += STEP) {
      c.x += c.vx * STEP;
      c.z += c.vz * STEP;
      const { x, z } = c;
      keepOnField(c, { length, width: 1.8 });
      jerk = Math.max(jerk, Math.hypot(c.x - x, c.z - z));
      for (const end of [-0.5, 0.5]) {
        const ex = Math.abs(c.x + Math.sin(c.yaw) * length * end - FIELD.x),
          ez = Math.abs(c.z + Math.cos(c.yaw) * length * end - FIELD.z),
          // Out of the field, and out of the goal as well
          beside = Math.max(ex - FIELD.length, ez - FIELD.width),
          inGoal = Math.max(ex - FIELD.length - GOAL.deep, ez - GOAL.half);
        over = Math.max(over, Math.min(beside, inGoal));
      }
    }
    return { jerk, over, c };
  };
  const STEP = 1 / 120;
  it('hold a car that jumps at full speed, everywhere, from nose to tail, and without a jerk', () => {
    for (const length of [3.5, 6.8, 9.8])
      for (let a = 0; a < 6.28; a += 0.13)
        for (const turned of [0, 0.7, Math.PI / 2])
          for (const z of [0, 9, 20]) {
            const { jerk, over } = fly(
              { x: 0, z, yaw: a + turned, vx: Math.sin(a) * 35, vz: Math.cos(a) * 35 },
              length,
            );
            expect(over, `${length} m, ${a}, ${turned}, ${z}`).toBeLessThan(0.2);
            expect(jerk, `${length} m, ${a}, ${turned}, ${z}`).toBeLessThan(0.45);
          }
  });
  it('let somebody fly past a goal post and out of the goal, where there is nothing', () => {
    // Along the short wall, across the whole opening
    const along = fly({ x: FIELD.length - 2.2, z: 14, yaw: 0, vx: 0, vz: -12 }, 3.5, 2.3);
    expect(along.jerk).toBeLessThan(0.01);
    expect(along.c.z - FIELD.z).toBeLessThan(-12);
    const inside = fly({ x: FIELD.length + 4, z: 0, yaw: 0, vx: 0, vz: 12 }, 3.5, 2);
    expect(Math.abs(inside.c.x - FIELD.x - FIELD.length - 4)).toBeLessThan(0.1);
    expect(Math.abs(inside.c.z - FIELD.z)).toBeLessThan(GOAL.half);
  });
  it('are no higher than one sees them: a camera, a plane and paint go over them', () => {
    for (const [x, z] of [
      [FIELD.length + 0.4, 20],
      [20, -FIELD.width - 0.4],
    ]) {
      expect(solid.hit(FIELD.x + x, FIELD.z + z, 0.3, FIELD.y + 1)).toBeDefined();
      expect(solid.hit(FIELD.x + x, FIELD.z + z, 0.3, FIELD.y + 4)).toBeUndefined();
    }
  });
});
