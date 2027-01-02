import assert from 'node:assert/strict';
import { answer, apart, check, pair, until, wait } from './computers.mjs';

/** Tag and hide and seek. */
export default async function tag() {
  const [a, b] = await pair(),
    begin = async (game) => {
      await a.ask((game) => {
        const { together } = window.bench;
        together.chosen.tag[0] = 2;
        together.chosen.hide[0] = 30;
        together.start(game);
      }, game);
      await until('the question', () => b.ask(() => window.bench.asking), 5);
      await answer(b);
      await until('go', async () => (await b.match())?.phase === 'run', 14);
      // Each computer writes it on its own screen, one a little later than the other.
      for (const c of [a, b]) await until('go on the screen', async () => !/Start in/.test(await job(c)), 3);
    },
    id = (c) => c.ask(() => window.bench.together.inspect().me),
    job = (c) => c.ask(() => document.querySelector('.job').textContent),
    shown = (c) => c.ask(() => !document.querySelector('.curtain').classList.contains('hidden')),
    beside = async (c, other, away = 2.4) => {
      const p = await other.me();
      await c.ask(([x, z]) => window.bench.place(x, z, 0), [p.x + away, p.z]);
    };
  await check('tag: a touch hands on "it", and both screens say who it is', async () => {
    await begin('tag');
    const me = await id(a),
      other = await id(b);
    assert.equal((await b.match()).robber, me);
    assert.match(await job(a), /You are "it"/);
    assert.match(await job(b), /Run from the/);
    assert.equal((await b.see()).others[0].badge, '😈');
    // It may not drive off at once.
    await wait(3.4);
    await beside(a, b);
    await until('the other one is it', async () => (await a.match()).robber === other, 4);
    await until('and knows it', async () => /You are "it"/.test(await job(b)), 2);
    await wait(1);
    assert.equal((await a.match()).robber, other, 'it went back at once');
    await a.ask(() => window.bench.together.stop());
    await until('no game', async () => !(await a.match()) && !(await b.match()), 4);
  });
  await check('hide and seek: whoever seeks sees nothing at first, and no pin on the map', async () => {
    await begin('hide');
    assert.deepEqual([await shown(a), await shown(b)], [true, false]);
    const from = await a.me();
    await a.ask(() => {
      window.drive = { gas: 1 };
    });
    await b.ask(() => window.bench.place(window.bench.car.x + 60, window.bench.car.z + 40, 0));
    await wait(1.2);
    assert.ok(apart(from, await a.me()) < 1.5, 'the seeker has driven off');
    const pins = (c) => c.ask(() => window.bench.game.together.pins.length);
    assert.deepEqual([await pins(a), await pins(b)], [0, 1]);
    await a.ask(() => {
      window.drive = { handbrake: true };
    });
  });
  await check('hide and seek: then the seeker looks, and finds', async () => {
    // Nobody wants to wait for half a minute here.
    await a.ask(() => {
      const { state } = window.bench.game.together.referee.match;
      state.clock -= 28;
    });
    await until('the curtain is gone', async () => !(await shown(a)), 6);
    assert.match(await job(a), /1 still hidden/);
    assert.match(await job(b), /Still hidden/);
    await beside(a, b, 6);
    await until('found', async () => (await a.match()).phase === 'over', 5);
    assert.ok((await b.toasts()).some((t) => /Found!|Everybody is found/.test(t)));
    await until('now the other one seeks', async () => (await a.match())?.robber === (await id(b)), 14);
    await until('with a curtain', () => shown(b), 9);
    await a.ask(() => window.bench.together.stop());
    await until('and without when it stops', async () => !(await shown(b)), 4);
  });
}
