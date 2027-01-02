import assert from 'node:assert/strict';
import { answer, apart, check, pair, stand, until, wait } from './computers.mjs';

/** Races and police against robber, with questions and answers. */
export default async function games() {
  const [a, b] = await pair();
  await check('whoever is asked can say no, and then nobody is brought anywhere', async () => {
    await stand(a, 'Cabbage Road', 60);
    const before = await a.me();
    await b.ask(() => window.bench.together.start('cops'));
    await until('the question', () => a.ask(() => window.bench.asking), 5);
    assert.match(
      await a.ask(() => document.querySelector('.screen').textContent),
      /cops and robbers\?.*seconds head start/,
    );
    await until('how many said yes', () =>
      b.ask(() => /0 of 1 said yes/.test(document.querySelector('.job').textContent)),
    );
    // A horn that was meant for the road is no answer.
    await a.page.keyboard.press('Enter');
    await wait(0.2);
    assert.ok(await a.ask(() => window.bench.asking), 'answered by mistake');
    await answer(a, false);
    await until('nobody plays', async () => !(await a.match()) && !(await b.match()));
    assert.ok((await b.toasts()).some((t) => /Nobody wants/.test(t)));
    assert.ok(apart(before, await a.me()) < 2 && (await a.ask(() => window.bench.playing)));
  });
  await check('cops and robbers brings both to the start, and holds them there', async () => {
    await stand(b, 'Cabbage Road', 100);
    await a.ask(() => window.bench.pause());
    await b.ask(() => {
      const { together } = window.bench;
      // Two minutes to get away, and two cars of the computer for the police
      together.chosen.cops[0] = 120;
      together.chosen.cops[3] = 2;
      together.start('cops');
    });
    await answer(a);
    await until(
      'both know of it',
      async () => (await a.match())?.phase === 'ready' && (await b.match())?.phase === 'ready',
    );
    assert.equal((await b.match()).total, 120);
    await wait(1);
    for (const c of [a, b])
      await c.ask(() => {
        window.drive = { gas: 1 };
      });
    const before = await b.me();
    await wait(1.5);
    const [p, q] = await Promise.all([a.me(), b.me()]);
    assert.ok(apart(p, q) < 60 && apart(p, q) > 15, `${apart(p, q).toFixed(0)} m between them`);
    assert.ok(apart(before, q) < 1.5, 'it drove off before the start');
    assert.deepEqual([(await b.see()).others[0].badge, (await a.see()).others[0].badge], ['🦝', '🚓']);
    assert.ok(await a.ask(() => window.bench.playing), 'the referee is still in the menu');
  });
  await check('police cars of the computer come to the robber, and both see them', async () => {
    await until('go', async () => (await b.match()).phase === 'run', 9);
    for (const c of [a, b])
      await c.ask(() => {
        window.drive = { gas: 0, brake: 0, handbrake: true };
      });
    // The other player far away, so that only those cars are near.
    await b.ask(() => window.bench.place(200, 200, 0));
    await until('two cars', async () => (await b.see()).police.length === 2, 20);
    const mine = await a.ask(() => window.bench.police.cars.filter((c) => c.visible).map(({ x, z }) => ({ x, z })));
    assert.equal(mine.length, 2);
    await until('they have a hold of it', async () => (await b.match()).held > 0.1, 25);
  });
  await check('the police need some seconds at the bumper, and then they have the robber and get coins', async () => {
    // The round may begin anywhere, and a new place pays coins too. So this player knows all of them already.
    await b.ask(() => {
      const { explorer, progress } = window.bench.game;
      progress.found = explorer.places.map(({ id }) => id);
    });
    await wait(0.5);
    // The goals that this has reached are paid by now.
    await b.ask(() => window.bench.clearToasts());
    const [poor, rich] = await Promise.all([a.money(), b.money()]);
    const chase = setInterval(async () => {
      const at = await a.me();
      await b.ask(({ x, z }) => window.bench.place(x, z - 5, 0), at);
    }, 300);
    await until('caught', async () => (await b.match()).phase === 'over', 9);
    clearInterval(chase);
    const { result, list } = await a.match();
    assert.equal(result, 'caught');
    // Somebody who happens to reach a goal at this moment, or has a strike, gets coins for that as well.
    const said = (await b.toasts()).filter((t) => /\+\d+ coins/.test(t) && !/You have the/.test(t));
    const goals = said.reduce((sum, t) => sum + Number(/\+(\d+)/.exec(t)[1]), 0);
    assert.equal((await b.money()) - rich, 20 + goals, said.join());
    if (goals) console.log(said.join());
    assert.equal(await a.money(), poor);
    return `after ${list[0][1]} s`;
  });
  await check('then the other one is the robber, and the water is no way out', async () => {
    await until('the second round', async () => (await b.match()).round === 1, 12);
    await until('the sign over it', async () => (await a.see()).others[0].badge === '🦝');
    await until('go', async () => (await a.match()).phase === 'run', 9);
    await b.ask(() => window.bench.together.swam());
    await until('caught', async () => (await a.match()).phase === 'over', 3);
    assert.equal((await a.match()).result, 'caught');
    await until('the end', async () => !(await a.match()) && !(await b.match()), 12);
  });
  await check('a race: the same start, everybody through all gates, coins for the first one', async () => {
    for (const c of [a, b])
      await c.ask(() => {
        window.drive = {};
      });
    await a.ask(() => window.bench.together.start('race', 'block'));
    await answer(b);
    await until('go', async () => (await a.match())?.phase === 'run' && (await b.match())?.phase === 'run', 12);
    const [p, q] = await Promise.all([a.me(), b.me()]);
    assert.ok(apart(p, q) < 14, `${apart(p, q).toFixed(0)} m between them at the start`);
    const before = await b.money();
    const race = (c) =>
      c.ask(async () => {
        const { bench } = window;
        for (let i = 0; i < 20 && bench.jobKind === 'race'; i++) {
          const { x, z } = bench.job.stop.spot;
          bench.place(x, z, 0);
          await new Promise((r) => setTimeout(r, 120));
        }
      });
    await race(b);
    await until('the first one is done', async () => (await a.match()).list.length === 1);
    assert.match(await a.ask(() => document.querySelector('.job b').textContent), /2nd of 2/);
    await race(a);
    await until('the result', async () => (await a.match())?.phase === 'over');
    const { list } = await b.match();
    assert.deepEqual(
      list.map(([who]) => who),
      [1, 0],
    );
    assert.ok((await b.money()) - before >= 15, 'no coins');
    await until('it is over', async () => !(await a.match()) && !(await b.match()), 12);
    assert.equal(await b.ask(() => window.bench.job), undefined);
  });
  await check('nothing is left of a game when the referee leaves in the middle of it', async () => {
    await a.ask(() => window.bench.together.start('cops'));
    await answer(b);
    await until('it has begun', async () => (await b.match())?.phase === 'ready');
    await a.ask(() => window.bench.together.leave());
    await until('alone', async () => (await b.view()).phase === 'alone');
    assert.ok(!(await b.match()), 'the game goes on without a referee');
    await b.ask(() => {
      window.drive = { gas: 1 };
    });
    await until('it drives', async () => (await b.me()).v > 4);
  });
}
