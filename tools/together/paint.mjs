import assert from 'node:assert/strict';
import { answer, apart, check, pair, until, wait } from './computers.mjs';

/** Paint guns in planes. */
export default async function paint() {
  const [a, b] = await pair(),
    plane = (c) =>
      c.ask(() => {
        const p = window.bench.plane,
          { paint } = window.bench.game;
        return {
          riding: window.bench.riding,
          ...{ x: p.x, y: p.y, z: p.z, id: p.spec.id, waits: p.waits, up: p.top.y },
          hits: paint.hits,
          spots: paint.spots,
        };
      }),
    others = (c) => c.ask(() => window.bench.together.inspect().others[0]);
  await check('the game with paint brings both into planes that wait in the sky', async () => {
    await a.ask(() => {
      window.bench.save.plane = 'jet';
    });
    await b.ask(() => {
      const { together } = window.bench;
      together.chosen.paint[0] = 5;
      together.start('paint');
    });
    await until('the question', () => a.ask(() => window.bench.asking), 5);
    assert.match(await a.ask(() => document.querySelector('.screen').textContent), /with paint\?.*5 hits wins/);
    await answer(a);
    await until('both sit in a plane', async () => (await plane(a)).riding && (await plane(b)).riding, 8);
    const before = await plane(a);
    await wait(0.8);
    const after = await plane(a);
    assert.deepEqual([before.id, (await plane(b)).id, after.waits], ['jet', 'stunt', true]);
    assert.ok(Math.hypot(before.x - after.x, before.y - after.y, before.z - after.z) < 0.5, 'it has left already');
    assert.ok(before.y > 120 && apart(before, await plane(b)) > 300);
  });
  await check('everybody sees the plane of the other one where it is, and which one it is', async () => {
    await until('go', async () => (await b.match()).phase === 'run', 9);
    for (const c of [a, b])
      await c.ask(() => {
        window.drive = { lift: 0, steer: 0 };
      });
    await wait(1);
    const [there, seen] = await Promise.all([plane(a), others(b)]);
    assert.equal(seen.ride, 'plane');
    assert.equal(await b.ask(() => window.bench.game.together.paintable[0].thing.children.length > 0), true);
    assert.ok(apart(there, seen) < 60, `${apart(there, seen).toFixed(0)} m`);
  });
  await check('nobody gets out of the plane in the middle of the game', async () => {
    await a.ask(() => window.bench.game.backToRoad());
    await wait(1);
    assert.equal((await plane(a)).riding, true);
    assert.ok((await a.toasts()).some((t) => /Nobody leaves the sky/.test(t)));
  });
  await check('whoever hits five times wins, both see the score, and the paint sticks on both screens', async () => {
    const money = await b.ask(() => window.bench.save.money);
    // One waits in the air like a balloon, and the other one comes from behind again and again.
    await a.ask(() => {
      window.hang = setInterval(() => {
        const p = window.bench.plane;
        Object.assign(p, { x: 0, y: 260, z: -400, speed: 40 });
        p.point(0);
      }, 15);
    });
    await b.ask(() => {
      window.drive = { lift: 0, steer: 0, fire: true };
      window.hunt = setInterval(() => {
        const p = window.bench.plane;
        if (p.z < -420 && p.z > -560) return;
        Object.assign(p, { x: 0, y: 259, z: -540, speed: 40 });
        p.point(0);
      }, 15);
    });
    await until('a hit', async () => (await plane(b)).hits > 0, 15);
    await until('blots on the own screen', async () => (await plane(a)).spots > 0, 3);
    await until('the first has won', async () => (await b.match())?.phase === 'over', 40);
    const { list } = await a.match(),
      me = await b.ask(() => window.bench.together.inspect().me);
    assert.deepEqual(list[0], [me, 5]);
    assert.equal(list[1][1], 0);
    await until('the prize', () => b.ask((m) => window.bench.save.money >= m + 15, money), 3);
    assert.ok(
      (await a.toasts()).some((t) => /has won/.test(t)),
      'the other one hears who has won',
    );
    // Two seconds between two hits that count
    assert.ok((await plane(a)).spots >= 5);
    const there = (await plane(a)).spots,
      here = await b.ask(
        () => window.bench.game.together.paintable[0].thing.children.filter((c) => c.name === 'blot').length,
      );
    assert.ok(Math.abs(there - here) <= 2, `${there} blots on one screen and ${here} on the other`);
    return `${(await plane(a)).spots} blots for 5 hits`;
  });
  await check('whoever washes the plane is clean for everybody, and can go on flying', async () => {
    for (const c of [a, b])
      await c.ask(() => {
        clearInterval(window.hang);
        clearInterval(window.hunt);
        window.drive = { lift: 0, steer: 0 };
      });
    const blots = () =>
      b.ask(() => {
        const { thing } = window.bench.game.together.paintable[0];
        return thing.children.filter((c) => c.name === 'blot').length;
      });
    assert.ok((await blots()) > 0);
    // The last blobs are still in the air.
    await wait(1.8);
    await a.ask(() => window.bench.game.player.paintwork.clean());
    await until('clean on the other screen', async () => (await blots()) === 0, 4);
    // Once more, while the other one has a menu open and sees nothing of it
    await b.ask(() => window.bench.pause());
    await a.ask(() => {
      const { paint } = window.bench.game;
      const splat = {
        kind: 'splat',
        who: window.bench.together.inspect().me,
        color: 1,
        at: [0, 2, 0, 0, 1, 0],
        counts: false,
      };
      window.bench.game.together.tell(splat);
      paint.seeSplat(splat, true, undefined, 'Bean');
    });
    await until('the blot', async () => (await blots()) === 1, 4);
    await a.ask(() => window.bench.game.player.paintwork.clean());
    await wait(0.8);
    await b.ask(() => window.bench.play());
    await until('clean after the menu', async () => (await blots()) === 0, 4);
    await until('the game is over', async () => !(await a.match()) && !(await b.match()), 12);
    assert.deepEqual([(await plane(a)).riding, (await plane(b)).waits], [true, false]);
  });
  await check('whoever gets out afterwards stands at the airport, and has not found it by that', async () => {
    await a.ask(() => window.bench.game.backToRoad());
    await until('the car', async () => !(await plane(a)).riding, 5);
    await wait(1);
    const [found, near] = await a.ask(() => {
      const { game, car } = window.bench,
        [airport] = game.explorer.places.filter((p) => Math.hypot(p.x - car.x, p.z - car.z) < p.reach);
      return [game.progress.found, airport?.id];
    });
    assert.ok(near, 'the car is somewhere else');
    assert.ok(!found.includes(near), `found ${near}`);
  });
}
