import assert from 'node:assert/strict';
import { answer, apart, check, computer, joinRoom, openRoom, stand, until, wait } from './computers.mjs';

/** A full room. */
export default async function four() {
  const all = await Promise.all(['pickup', 'bean', 'bus', 'goat'].map(computer));
  for (const c of all) await c.ask(() => window.bench.play());
  const [referee, ...guests] = all;
  const code = await openRoom(referee);
  for (const g of guests) await joinRoom(g, code);
  await check('four see each other in the right places', async () => {
    await until('three others everywhere', async () =>
      (await Promise.all(all.map((c) => c.see()))).every(
        (s) => s.others.filter((o) => o.ride !== undefined).length === 3,
      ),
    );
    for (const [i, c] of all.entries()) await stand(c, 'Cabbage Road', 40 + i * 30);
    await wait(1);
    const real = await Promise.all(all.map((c) => c.me())),
      seen = await Promise.all(all.map((c) => c.see()));
    for (const s of seen)
      for (const o of s.others) assert.ok(apart(o, real[o.id]) < 0.5, `${o.name} is ${apart(o, real[o.id])} m off`);
  });
  await check('nobody else gets in', async () => {
    const fifth = await computer('taxi');
    await fifth.ask((code) => window.bench.together.join(code), code);
    await until('the message', async () => (await fifth.view()).trouble === 'full');
    assert.equal((await fifth.view()).phase, 'alone');
    await fifth.page.close();
  });
  await check(
    'three police cars against one robber: a short round, and everybody has a place of their own',
    async () => {
      await guests[2].ask(() => window.bench.together.start('cops'));
      for (const c of all) if (c !== guests[2]) await answer(c);
      await until('all know', async () => (await Promise.all(all.map((c) => c.match()))).every(Boolean));
      await wait(1.5);
      assert.equal((await referee.match()).total, 90);
      const real = await Promise.all(all.map((c) => c.me()));
      for (const [i, p] of real.entries())
        for (const q of real.slice(i + 1)) assert.ok(apart(p, q) > 3, `two are ${apart(p, q).toFixed(1)} m apart`);
    },
  );
  await check('a computer that is switched off is gone after a while, and the game goes on', async () => {
    await all[1].page.context().close();
    await until('three are left', async () => (await referee.see()).others.length === 2, 14);
    await until('the others know', async () => (await all[2].see()).others.length === 2);
    await until('it is out of the game', async () => (await referee.match()).players.length === 3, 2);
  });
}
