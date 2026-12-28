// Menus, keys, two tabs, fast screens: situations that once went wrong and are easy to break again.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const { page, errors, close } = await open({
  init: () => {
    // Somebody who cannot wait and clicks while the game is still loading.
    const timer = setInterval(() => {
      dispatchEvent(new PointerEvent('pointerdown'));
      if (window.bench && !document.querySelector('#loading')) clearInterval(timer);
    }, 4);
  },
});
const failed = [];
const check = async (name, test) => {
  try {
    await test();
    console.log(`good    ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`WRONG   ${name}: ${e.message.split('\n').slice(0, 4).join(' ')}`);
  }
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.evaluate(() => window.bench.tick());
};
const focused = () => page.evaluate(() => document.querySelector('.screen .focus')?.textContent);
const find = async (text) => {
  for (let i = 0; i < 30; i++) {
    if ((await focused())?.includes(text)) return;
    await press('ArrowDown');
  }
  assert.fail(`cannot reach "${text}"`);
};
const heading = () => page.evaluate(() => document.querySelector('.screen h1, .screen h2')?.textContent);
const reopen = () =>
  page.evaluate(() => {
    window.bench.play();
    window.bench.tick();
    window.bench.pause();
  });

await check('sounds arrive although somebody clicked while loading', () =>
  page.waitForFunction(() => window.bench.sounds.length >= 28, undefined, { timeout: 4000 }),
);

await check('a finished job does not start again by itself', async () => {
  const log = await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.save.stats.pizzas = 1;
    bench.startJob('bus');
    for (let i = 0; i < 9 && bench.job; i++) {
      const { x, z } = bench.job.stop.spot;
      bench.place(x, z, 0);
      bench.run(0.9, undefined, false);
    }
    const kids = bench.save.stats.kids,
      ring = bench.layout.school.stop;
    bench.run(2, undefined, false);
    const again = !!bench.job;
    bench.place(ring.x + 40, ring.z, 0);
    bench.run(0.2, undefined, false);
    bench.place(ring.x, ring.z, 0);
    bench.run(1, undefined, false);
    const later = bench.jobKind;
    bench.endJob();
    return { kids, again, later };
  });
  assert.deepEqual(log, { kids: 4, again: false, later: 'bus' });
});

await check('every gear change counts on a fast screen', async () => {
  const gears = await page.evaluate(() => {
    const { bench } = window;
    bench.setGearMode('stick');
    bench.place(0, 0, 0);
    const out = [];
    for (let i = 0; i < 12; i++) {
      const up = i % 2 === 0,
        before = bench.car.gearbox.gear;
      let first = true;
      bench.run(
        0.1 + i / 1000,
        () => {
          const now = first;
          first = false;
          return { shiftUp: up && now, shiftDown: !up && now };
        },
        false,
        240,
      );
      out.push(bench.car.gearbox.gear - before);
    }
    bench.setGearMode('auto');
    return out.join();
  });
  assert.equal(gears, '1,-1,1,-1,1,-1,1,-1,1,-1,1,-1');
});

await check('the engine is silent in the garage', async () => {
  const loud = await page.evaluate(() => {
    const { bench } = window,
      { x, z } = bench.layout.garage.stop;
    bench.place(x + 40, z, 0);
    bench.run(1, () => ({ gas: 1 }), false);
    bench.place(x, z, 0);
    bench.run(1.5, undefined, false);
    const [, engine, tyres, wind, scrape, , ...loops] = bench.levels;
    return [bench.playing, engine, tyres, wind, scrape, ...loops].map(Number);
  });
  assert(
    loud.every((v) => v === 0),
    loud.join(),
  );
});

await check('the garage opens at "Drive out"', async () => {
  await reopen();
  for (let i = 0; i < 4; i++) await press('ArrowDown');
  await page.evaluate(() => {
    window.bench.save.money = 5000;
    window.bench.play();
    window.bench.openGarage();
  });
  assert.equal(await focused(), 'Drive out');
});

await check('sliders move with the arrow keys', async () => {
  await reopen();
  const range = () => page.evaluate(() => document.querySelector('.screen .focus')?.type === 'range');
  for (let i = 0; i < 30 && !(await range()); i++) await press('ArrowDown');
  await press('ArrowDown');
  const volume = () => page.evaluate(() => window.bench.save.volume);
  const before = await volume();
  await press('ArrowLeft');
  const quieter = await volume();
  assert(quieter < before, `${before} -> ${quieter}`);
  await press('ArrowRight');
  assert.equal(await volume(), before);
});

await check('sliders move with two paddles and the horn', async () => {
  const volume = () => page.evaluate(() => window.bench.save.volume);
  const before = await volume();
  await press('Enter');
  await press('ArrowUp');
  const changed = await volume();
  assert(changed < before, `${before} -> ${changed}`);
  await press('ArrowDown');
  await press('Enter');
  await press('ArrowDown');
  assert.equal(await volume(), before);
});

await check('the wheel screen works with keys', async () => {
  await reopen();
  await find('Steering wheel');
  await press('Enter');
  assert.equal(await heading(), 'Steering wheel');
  await find('Start setup');
  await press('Enter');
  await page.evaluate(() => window.bench.tick());
  assert.match(await page.locator('.ask').textContent(), /left/);
  await press('Escape');
  assert.equal(await heading(), 'Break time');
});

await check('touching Cmd does not leave the gas on', async () => {
  await page.evaluate(() => {
    window.bench.play();
    window.bench.place(0, 0, 0);
  });
  await page.keyboard.down('w');
  await page.keyboard.down('Meta');
  // A Mac does not tell when W is let go now.
  await page.evaluate(() => dispatchEvent(new KeyboardEvent('keyup', { key: 'Meta', code: 'MetaLeft' })));
  const speed = await page.evaluate(() => {
    window.bench.run(1, undefined, false);
    return window.bench.car.speed;
  });
  await page.keyboard.up('Meta');
  await page.keyboard.up('w');
  assert(speed < 0.1, `${speed} m/s`);
});

await check('Enter keeps driving after a click on the menu button', async () => {
  await page.evaluate(() => {
    window.bench.play();
    window.bench.unfreeze();
  });
  await page.locator('.menu-button').click();
  assert.equal(await heading(), 'Break time');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  const playing = await page.evaluate(() => window.bench.playing);
  await page.evaluate(() => window.bench.freeze());
  assert(playing);
});

await check('an old tab does not undo what happened in a new one', async () => {
  // Playwright says that every page has the focus; here the old one is in the background.
  await page.evaluate(() => {
    document.hasFocus = () => !!window.inFront;
  });
  const second = await page.context().newPage();
  await second.addInitScript(() => {
    window.holdTime = true;
  });
  await second.goto(page.url());
  await second.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  await second.evaluate(() => {
    window.bench.save.money = 7777;
    window.bench.play();
    window.bench.pause();
  });
  const money = () => second.evaluate(() => JSON.parse(localStorage.getItem('honk-city')).money);
  assert.equal(await money(), 7777);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.pause();
  });
  assert.equal(await money(), 7777);
  // Coming back to the old tab loads what is new.
  await Promise.all([
    page.waitForNavigation({ timeout: 4000 }),
    page.evaluate(() => {
      window.inFront = true;
      dispatchEvent(new Event('focus'));
    }),
  ]);
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  assert.equal(await page.evaluate(() => window.bench.save.money), 7777);
  await second.close();
});

assert.deepEqual(errors, []);
await close();
console.log(failed.length ? `${failed.length} went wrong` : 'All good');
process.exit(failed.length ? 1 : 0);
