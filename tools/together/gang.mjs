import assert from 'node:assert/strict';
import { answer, check, computer, joinRoom, openRoom, until, wait } from './computers.mjs';

/** Cops and robbers with cars of the computer. */
export default async function gang() {
  const [a, b] = await Promise.all([computer('rocket'), computer('bean')]);
  for (const c of [a, b]) await c.ask(() => window.bench.play());
  await joinRoom(b, await openRoom(a));
  await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
  const stars = (c) => c.ask(() => window.bench.police.level),
    stopped = (c) => c.ask(() => window.bench.together.match.progress.stopped);
  await check('both flee, each from police of their own', async () => {
    await a.ask(() => window.bench.together.start('gang'));
    await until('the question', () => b.ask(() => window.bench.asking), 5);
    await answer(b);
    await until('go', async () => (await b.match())?.phase === 'run', 16);
    for (const c of [a, b])
      await until(
        'police',
        () => c.ask(() => window.bench.police.active && window.bench.police.chasers.some((p) => p.visible)),
        14,
      );
  });
  await check('whoever is stopped cannot drive, and everybody hears of it', async () => {
    await b.ask(() => {
      window.bench.police.caught = 0.99;
      const { x, z } = window.bench.car;
      window.bench.police.chasers[0].place(x + 2.6, z, 0);
      window.bench.police.chasers[0].visible = true;
    });
    await until('b is stopped', () => stopped(b), 12);
    await until('a knows', async () => (await a.match())?.found.length === 1, 4);
    assert.equal((await a.match()).phase, 'run');
    // They drive home when they have said what they had to say.
    await until('the police are gone', () => b.ask(() => !window.bench.police.active), 12);
  });
  await check('a friend who comes close frees them, and the stars go on from where they were', async () => {
    // Both only stand there from now on, and would be caught again by luck.
    for (const c of [a, b])
      await c.ask(() => {
        window.each = () => {
          window.bench.police.caught = 0;
          window.bench.police.spot.seconds = 0;
        };
      });
    const before = await stars(a);
    const at = await b.ask(() => ({ x: window.bench.car.x, z: window.bench.car.z, yaw: window.bench.car.yaw }));
    // They have to come from somewhere.
    await a.ask(({ x, z, yaw }) => window.bench.place(x - Math.sin(yaw) * 60, z - Math.cos(yaw) * 60, yaw), at);
    await wait(0.6);
    await a.ask(({ x, z, yaw }) => window.bench.place(x + Math.cos(yaw) * 3.2, z - Math.sin(yaw) * 3.2, yaw), at);
    await until('b is free', async () => !(await stopped(b)), 10);
    await until('a knows', async () => (await a.match())?.found.length === 0, 4);
    await until('they are after b again', () => b.ask(() => window.bench.police.active), 5);
    assert.ok((await stars(b)) >= Math.min(before, 2), 'it began again with one star');
  });
  await check('with five stars everybody sees the helicopter', async () => {
    await b.ask(() => {
      window.bench.police.hunt.since = 300;
    });
    await until('a sees it', () => a.ask(() => window.bench.together.flyers.length === 1), 15);
  });
  await check('when all are stopped it is over for everybody, and nobody is left in the air', async () => {
    for (const c of [a, b])
      await c.ask(() => {
        window.each = () => {
          if (!window.bench.police.hunt) return;
          const { x, z } = window.bench.car,
            [first] = window.bench.police.chasers;
          // So near that the next moment does it, however short it is
          window.bench.police.caught = 0.999;
          first.place(x + 2.6, z, 0);
          first.visible = true;
        };
      });
    await until('it is over', async () => (await b.match())?.result === 'caught', 12);
    for (const c of [a, b]) await c.ask(() => (window.each = undefined));
    await until('nobody is in the air', () => a.ask(() => window.bench.together.flyers.length === 0), 14);
    await until('the next game can begin', async () => !(await a.match()) && !(await b.match()), 15);
    assert.equal(await b.ask(() => window.bench.police.active), false);
  });
  await check('police who honk get a road block in front of the robber', async () => {
    await a.ask(() => window.bench.together.start('cops'));
    await until('the question', () => b.ask(() => window.bench.asking), 5);
    await answer(b);
    await until('go', async () => (await b.match())?.phase === 'run', 16);
    // The referee is the robber first, and has to drive, or nobody knows where to put it.
    const set = async () => {
      await a.ask(() => {
        window.bench.place(68, -150, 0, 20);
      });
      await b.ask(() => window.bench.game.together.honked());
      await wait(0.15);
      return a.ask(() => window.bench.police.block.there);
    };
    await until('the road block', set, 15);
    await until('b sees it as well', async () => (await b.ask(() => window.bench.together.reckless.length)) > 0, 4);
  });
}
