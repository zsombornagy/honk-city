import assert from 'node:assert/strict';
import { answer, check, pair, until, wait } from './computers.mjs';

/** The game for drift points. */
export default async function drift() {
  const [a, b] = await pair();
  await check('a drift duel: everybody sees the points of all, and the most win', async () => {
    await a.ask(() => window.bench.together.start('drift', 'slide-climb'));
    await until('the question', () => b.ask(() => window.bench.asking), 5);
    await answer(b);
    await until('go', async () => (await b.match())?.phase === 'run', 16);
    assert.equal(await b.ask(() => window.bench.job?.definition.id), 'race:slide-climb');
    const money = await b.money();
    await a.ask(() => (window.bench.job.points = 500));
    await b.ask(() => (window.bench.job.points = 1900));
    await until(
      'both know',
      async () => {
        const [here, there] = [await a.match(), await b.match()];
        return [here, there].every((m) => JSON.stringify(m.list) === '[[1,1900],[0,500]]');
      },
      5,
    );
    // Through all gates, whoever has fewer points first
    for (const c of [a, b])
      for (let i = 0; i < 40 && (await c.ask(() => window.bench.job)); i++) {
        await c.ask(() => {
          const { x, z, yaw } = window.bench.job.stop.spot;
          window.bench.place(x, z, yaw ?? 0, 5);
        });
        await wait(0.15);
      }
    await until('over', async () => (await a.match())?.phase === 'over', 5);
    const won = (await a.match()).list;
    assert.deepEqual(won[0], [1, 1900]);
    await until('coins for b', async () => (await b.money()) >= money + 15, 3);
    await until('it has ended', async () => !(await a.match()), 12);
  });
}
