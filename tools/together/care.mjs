import assert from 'node:assert/strict';
import { apart, check, computer, cutOff, joinRoom, pair, stand, until, wait } from './computers.mjs';

/** What the first review found, so that it stays repaired. */
export default async function care() {
  const [a, b] = await pair();
  await check('bumps from before the room opened are not told to anybody', async () => {
    const c = await computer('bean');
    await c.ask(() => window.bench.play());
    await c.ask(() => {
      for (const d of window.bench.traffic) d.touch({ x: d.x, y: d.y, z: d.z, vx: 0, vz: 0, r: 1 }).push(0, 0);
    });
    await joinRoom(c, (await a.view()).code);
    await wait(0.4);
    const dizzy = await a.ask(() => window.bench.traffic.filter((d) => d.dizzy > 0).length);
    await c.ask(() => window.bench.together.leave());
    await until('it has gone', async () => (await a.see()).others.length === 1);
    await c.page.context().close();
    assert.ok(dizzy < 3, `${dizzy} cars stand still`);
  });
  await check('stopping while the door is still closed really stops', async () => {
    const c = await computer('bean');
    await c.ask(
      (code) => {
        const { together } = window.bench;
        together.join(code);
        // Exactly when the wire is there and before anybody has answered.
        let pending;
        Object.defineProperty(together.lobby, 'pending', {
          get: () => pending,
          set: (room) => {
            pending = room;
            if (room)
              queueMicrotask(() => {
                window.stopped = true;
                together.leave();
              });
          },
        });
      },
      (await a.view()).code,
    );
    await until('the wire', () => c.ask(() => window.stopped));
    await wait(1);
    assert.equal((await c.view()).phase, 'alone');
    assert.equal((await a.see()).others.length, 1);
    await c.page.context().close();
  });
  await check('the referee changes the time of day in a menu while a friend drives', async () => {
    await a.ask(() => window.bench.pause());
    await a.ask(() => window.bench.together.setDay(23, false));
    await wait(0.6);
    const hours = await Promise.all([a, b].map((c) => c.ask(() => window.bench.hour)));
    assert.deepEqual(hours, [23, 23]);
  });
  await check(
    'the car of a computer that is stuck is a rock: no dents, and it does not shoot off afterwards',
    async () => {
      await a.ask(() => window.bench.play());
      await b.ask(() => window.bench.play());
      await stand(a, 'Cabbage Road', 140);
      await a.ask(() => window.bench.fix());
      await wait(2);
      await a.ask(() => {
        window.stuck = true;
      });
      await until('the break', async () => (await b.see()).others[0].paused);
      const before = await a.me();
      for (let i = 0; i < 4; i++) {
        await stand(b, 'Cabbage Road', 130, 14);
        await wait(0.9);
      }
      // The last one has bounced off and stands.
      await stand(b, 'Cabbage Road', 100);
      await wait(0.3);
      await a.ask(() => {
        window.stuck = false;
      });
      await wait(0.3);
      const after = await a.me();
      assert.ok(
        after.v < 1 && apart(before, after) < 1,
        `${after.v.toFixed(1)} m/s, ${apart(before, after).toFixed(1)} m`,
      );
      assert.equal(await a.ask(() => window.bench.damage), 0);
      assert.ok((await b.ask(() => window.bench.damage)) > 0, 'nobody has hit anything');
    },
  );
  await check('pins that a friend knocks over do not count here', async () => {
    const pins = () => Promise.all([a, b].map((c) => c.ask(() => window.bench.save.stats.pins)));
    const [mine, theirs] = await pins();
    await a.ask(() => {
      const [alley] = window.bench.layout.bowlingAlleys;
      window.bench.place(alley.x - 30, alley.z - 30, 0);
    });
    await b.ask(() => {
      const [alley] = window.bench.layout.bowlingAlleys;
      window.bench.place(alley.x, alley.z - 14, 0, 18);
    });
    await wait(2);
    const [now, others] = await pins();
    assert.ok(others > theirs, 'the friend has hit no pin');
    assert.equal(now, mine);
  });
  await check('a game that begins while the screen is dark brings the car there, and not the train', async () => {
    await b.ask(() => {
      const { x, z } = window.bench.railway.stations[1].ring;
      window.bench.place(x, z, 0);
    });
    await until('the dark screen', () => b.ask(() => window.bench.rescuing), 6);
    // Both have said yes a moment ago. A question would come behind the dark screen.
    await a.ask(() => window.bench.together.start('cops'));
    await until('it is asked', async () => (await b.match())?.phase === 'ask', 3);
    await b.ask(() => window.bench.together.reply(true));
    await until('the start', async () => (await b.match())?.phase === 'ready', 2);
    await wait(1.2);
    assert.equal((await a.see()).others.find((o) => o.id === 1).ride, '');
    assert.ok(apart(await a.me(), await b.me()) < 60, 'they are not at the start');
    await a.ask(() => window.bench.together.stop());
    await until('no game', async () => !(await b.match()));
  });
  await check('without the server on the internet the game goes on', async () => {
    cutOff();
    await wait(1.5);
    assert.deepEqual([(await a.view()).phase, (await b.view()).phase], ['open', 'open']);
    await stand(b, 'Cabbage Road', 200);
    await wait(0.5);
    const [seen, real] = await Promise.all([a.see(), b.me()]);
    assert.ok(apart(seen.others[0], real) < 1);
  });
}
