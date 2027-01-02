import assert from 'node:assert/strict';
import { answer, apart, check, computer, joinRoom, openRoom, until, wait } from './computers.mjs';

/** The game with the ball. */
export default async function ball() {
  const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
  for (const c of [a, b]) await c.ask(() => window.bench.play());
  // One has played alone before, and the other one waits in the stadium.
  await a.ask(() => {
    window.bench.game.ball.goals = [4, 2];
  });
  await b.ask(() => window.bench.place(790, -290, 0));
  await joinRoom(b, await openRoom(a));
  await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
  await wait(1);
  await check('old goals of somebody else are nothing to cheer about', async () => {
    assert.deepEqual(await b.ask(() => window.bench.game.ball.goals), [4, 2]);
    assert.ok(!(await b.toasts()).some((t) => /GOAL/.test(t)));
    assert.equal(await b.ask(() => window.bench.save.stats.goals), 0);
  });
  const ball = (c) => c.ask(() => ({ ...window.bench.game.ball.state, goals: [...window.bench.game.ball.goals] })),
    apart3 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  await check('the game with the ball brings both into the stadium, each on their own side', async () => {
    await b.ask(() => {
      const { together } = window.bench;
      together.chosen.ball.splice(0, 2, 3, 0);
      together.start('ball');
    });
    await until('the question', () => a.ask(() => window.bench.asking), 5);
    assert.match(await a.ask(() => document.querySelector('.screen').textContent), /stadium\?.*3 goals wins/);
    await answer(a);
    await until(
      'both are there',
      async () => apart(await a.me(), await b.me()) > 50 && apart(await a.me(), await b.me()) < 75,
      8,
    );
    const [p, q, at] = [await a.me(), await b.me(), await ball(a)];
    assert.ok(Math.abs(apart(p, at) - apart(q, at)) < 2, 'one is nearer to the ball');
    const badges = async () => [(await a.see()).others[0].badge, (await b.see()).others[0].badge].sort();
    await until('a sign over each car', async () => String(await badges()) === String(['🔴', '🔵'].sort()), 3);
  });
  await check('the ball is at the same place on both screens, whoever pushes it', async () => {
    await until('go', async () => (await b.match()).phase === 'run', 9);
    let worst = 0,
      moved = 0;
    for (const c of [b, a]) {
      const before = await ball(a);
      // Straight at the ball, from ten metres away
      await c.ask(() => {
        const { x, z } = window.bench.game.ball.state,
          { car } = window.bench,
          yaw = Math.atan2(x - car.x, z - car.z);
        window.bench.place(x - Math.sin(yaw) * 10, z - Math.cos(yaw) * 10, yaw, 11);
        window.drive = { gas: 0.5 };
      });
      for (let i = 0; i < 16; i++) {
        await wait(0.08);
        worst = Math.max(worst, apart3(...(await Promise.all([ball(a), ball(b)]))));
      }
      await c.ask(() => {
        window.drive = { brake: 0, gas: 0, handbrake: true };
      });
      moved += apart3(before, await ball(a));
    }
    assert.ok(moved > 8, `the ball has moved only ${moved.toFixed(1)} m`);
    // Both are asked one after the other, and it flies fifteen metres in a second.
    assert.ok(worst < 4, `${worst.toFixed(1)} m apart`);
    await wait(2);
    const rest = apart3(...(await Promise.all([ball(a), ball(b)])));
    assert.ok(rest < 1, `${rest.toFixed(2)} m apart when it is calm again`);
    return `at most ${worst.toFixed(1)} m apart while it flies, ${rest.toFixed(2)} m after that`;
  });
  await check('a goal counts once, everybody hears it, and the kick-off follows', async () => {
    const score = async () => (await b.match())?.score,
      // The computer that leads decides where the ball is.
      shoot = (to) =>
        a.ask((to) => {
          const s = window.bench.game.ball.state;
          Object.assign(s, { x: 810 + to * 30, y: 10.7, z: -298, vx: to * 24, vy: 0, vz: 0 });
        }, to);
    await shoot(1);
    await until('one to nothing', async () => String(await score()) === '1,0', 6);
    // With the score of this game, and not with all goals that were ever shot
    for (const c of [a, b])
      await until('the cheering', async () => (await c.toasts()).some((t) => /GOAL for Red!.*1 : 0/.test(t)), 3);
    await until('the kick-off', async () => (await b.match()).phase === 'ready', 6);
    await until('the ball in the middle', async () => Math.abs((await ball(b)).x - 810) < 0.5, 3);
    await until('go', async () => (await b.match()).phase === 'run', 8);
    await shoot(-1);
    await until('one all', async () => String(await score()) === '1,1', 6);
    await until('go', async () => (await b.match()).round === 2 && (await b.match()).phase === 'run', 12);
    assert.deepEqual(await score(), [1, 1]);
  });
  await check('the first team with enough goals has won, and both hear who', async () => {
    const money = [await a.money(), await b.money()];
    for (let n = 2; n <= 3; n++) {
      // Each goal is followed by a new round, and while everybody cheers nothing counts.
      await until('go', async () => (await b.match())?.round === n && (await b.match()).phase === 'run', 12);
      await a.ask(() =>
        Object.assign(window.bench.game.ball.state, { x: 840, y: 10.7, z: -298, vx: 24, vy: 0, vz: 0 }),
      );
      await until(`${n} goals`, async () => (await b.match())?.score[0] === n, 6);
    }
    await until('the end', async () => (await b.match())?.phase === 'over', 6);
    await wait(0.3);
    const more = [(await a.money()) - money[0], (await b.money()) - money[1]].sort((x, y) => x - y);
    assert.deepEqual(more, [0, 25]);
    // Somebody goes on shooting while the result is shown: that is no goal of this game.
    await a.ask(() => {
      for (const t of document.querySelectorAll('.toast')) t.remove();
      Object.assign(window.bench.game.ball.state, { x: 840, y: 10.7, z: -298, vx: 24, vy: 0, vz: 0 });
    });
    await until('the goal after the end', async () => (await a.toasts()).some((t) => /GOAL/.test(t)), 6);
    assert.ok(!(await a.toasts()).some((t) => /GOAL.*\d : \d/.test(t)), 'it says a score');
    await until('no game any more', async () => !(await a.match()), 12);
  });
  await check('the computer fills up the teams, and both screens show the same cars', async () => {
    const bots = (c) => c.ask(() => window.bench.game.together.bots.cars.map(({ x, z, icon }) => ({ x, z, icon })));
    await a.ask(() => {
      const { together } = window.bench;
      together.chosen.ball[1] = 1;
      together.start('ball');
    });
    await until('the question', () => b.ask(() => window.bench.asking), 5);
    await answer(b);
    await until('go', async () => (await b.match())?.phase === 'run', 14);
    const before = await bots(a);
    assert.deepEqual(before.map((c) => c.icon).sort(), ['🔴', '🔵'].sort());
    // People only look on.
    await wait(5);
    const [there, here, at] = [await bots(a), await bots(b), await ball(b)];
    assert.ok(
      there.every((c, i) => apart(c, before[i]) > 3),
      'they stand still',
    );
    assert.ok(
      there.every((c, i) => apart(c, here[i]) < 3),
      'not at the same place',
    );
    assert.ok(apart(at, { x: 810, z: -298 }) > 1, 'nobody has touched the ball');
    // The one who leads closes the page. The other one is alone then, and so is the field.
    await a.ask(() => window.bench.together.leave());
    await until('gone', async () => !(await bots(a)).length && !(await bots(b)).length, 6);
  });
}
