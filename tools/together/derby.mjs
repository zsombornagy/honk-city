import assert from 'node:assert/strict';
import { answer, apart, check, computer, joinRoom, openRoom, until, wait } from './computers.mjs';

/** Hits break cars, whoever drives them and whoever counts that. */
export default async function derby() {
  const [a, b] = await Promise.all([computer('pickup'), computer('bean')]);
  for (const c of [a, b]) await c.ask(() => window.bench.play());
  await joinRoom(b, await openRoom(a));
  await until('they see each other', async () => (await a.see()).others[0]?.name && (await b.see()).others[0]?.x);
  const bots = (c) =>
      c.ask(() => window.bench.together.bots.fighters.map((f, i) => ({ ...f, ...window.bench.together.bots.cars[i] }))),
    damage = (c) => c.ask(() => window.bench.game.player.damage);
  await check('everybody and two cars of the computer stand at the same places on both screens', async () => {
    await a.ask(() => {
      window.bench.together.chosen.derby[0] = 4;
      window.bench.together.start('derby');
    });
    await until('the question', () => b.ask(() => window.bench.asking), 5);
    await answer(b);
    await until('ready', async () => (await a.match())?.phase === 'ready' && (await bots(b)).length === 2, 8);
    const [there, here] = [await bots(a), await bots(b)];
    assert.equal(there.length, 2);
    assert.ok(
      there.every((c, i) => apart(c, here[i]) < 1),
      'not at the same place',
    );
    await until('go', async () => (await b.match())?.phase === 'run', 14);
    // Neither of them has been in the stadium before. What is said there about jumping is not true in a derby.
    for (const c of [a, b]) assert.ok(!(await c.toasts()).some((t) => /nothing gets broken/.test(t)));
  });
  await check('a hit by the guest breaks a car that another computer drives, and both know it', async () => {
    const before = (await bots(a))[0].damage;
    await until(
      'a hit',
      async () => {
        // From the side, with some speed
        await b.ask(() => {
          const { car, together } = window.bench,
            [bot] = together.bots.cars,
            side = bot.yaw + Math.PI / 2,
            [x, z] = [Math.sin(side), Math.cos(side)];
          car.place(bot.x - x * 4 + bot.vx * 0.1, bot.z - z * 4 + bot.vz * 0.1, side);
          Object.assign(car, { vx: x * 18, vz: z * 18 });
        });
        await wait(0.7);
        return (await bots(a))[0].damage > before + 0.1;
      },
      12,
    );
    const [there, here] = [(await bots(a))[0].damage, (await bots(b))[0].damage];
    assert.ok(Math.abs(there - here) < 0.35, `${there} and ${here}`);
  });
  await check('landing on the roof of a friend hurts the friend', async () => {
    await a.ask(() => {
      window.bench.harm.amount = 0;
    });
    await until(
      'a hit from above',
      async () => {
        const { x, y, z } = await a.ask(() => ({ ...window.bench.car }));
        await b.ask(
          (at) => {
            const { car } = window.bench;
            car.place(at.x, at.z, 0);
            Object.assign(car, { y: at.y + 2.3, vy: -4, airborne: true, vx: 0, vz: 0 });
          },
          { x, y, z },
        );
        await wait(0.6);
        return (await damage(a)) > 0.15;
      },
      12,
    );
  });
  await check('whoever is out stands at the gate with a whole car, and the last one wins', async () => {
    await a.ask(() => {
      window.bench.harm.amount = 1;
    });
    await until('out', async () => (await b.match()).list.some(([who]) => who === 0), 4);
    await until(
      'at the gate and whole',
      async () => !(await damage(a)) && !(await a.ask(() => window.bench.rescuing)),
      12,
    );
    assert.equal((await b.match()).phase, 'run');
    const before = await b.money();
    await a.ask(() => {
      for (const bot of window.bench.together.bots.bots) bot.damage = 1;
    });
    await until('the end', async () => (await b.match())?.phase === 'over', 5);
    assert.equal((await b.match()).list[0][0], 1);
    assert.equal((await b.money()) - before, 30);
    await until('nobody plays', async () => !(await a.match()) && !(await b.match()), 14);
    assert.equal(await damage(b), 0);
    assert.equal((await bots(b)).length, 0);
  });
}
