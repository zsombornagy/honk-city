// Menus, keys, two tabs, fast screens: situations that once went wrong and are easy to break again.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { open, unpainted } from './browser.mjs';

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
    console.log(
      `WRONG   ${name}: ${e.message
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 14)
        .join(' ')}`,
    );
  }
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.evaluate(() => window.bench.tick());
};
const focused = () => page.evaluate(() => document.querySelector('.screen .focus')?.textContent);
const find = async (text) => {
  for (let i = 0; i < 80; i++) {
    if ((await focused())?.includes(text)) return;
    // Through all of them: up and down would only visit one in each row.
    await press('Tab');
  }
  assert.fail(`cannot reach "${text}"`);
};
/** The button of one line in the settings: several lines have the same answers. */
const findIn = async (line, text) => {
  for (let i = 0; i < 40; i++) {
    const at = await page.evaluate(() => {
      const e = document.querySelector('.screen .focus');
      return [e?.textContent, e?.closest('.setting')?.textContent ?? ''];
    });
    if (at[0] === text && at[1].startsWith(line)) return;
    await press('Tab');
  }
  assert.fail(`cannot reach "${text}" of "${line}"`);
};
const heading = () => page.evaluate(() => document.querySelector('.screen h1, .screen h2')?.textContent);
const reopen = () =>
  page.evaluate(() => {
    window.bench.play();
    window.bench.tick();
    window.bench.pause();
  });

await check('sounds arrive although somebody clicked while loading', () =>
  page.waitForFunction(() => window.bench.sounds.length >= 31, undefined, { timeout: 4000 }),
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

await check('the garage has a picture of every car, painted in its colour', async () => {
  const seen = await page.evaluate(async () => {
    const { bench } = window,
      money = bench.save.money;
    window.paints = true;
    bench.play();
    bench.save.money = 1e5;
    bench.openGarage();
    const all = () => [...document.querySelectorAll('.card img')];
    for (let i = 0; i < 400 && !all().every((p) => p.src); i++) await new Promise((next) => setTimeout(next, 50));
    /** The colour in the middle of the picture of the first car. */
    const middle = async () => {
      const [first] = all();
      for (let i = 0; i < 100 && !first.src; i++) await new Promise((next) => setTimeout(next, 50));
      await first.decode();
      const g = Object.assign(document.createElement('canvas'), { width: 300, height: 196 }).getContext('2d');
      g.drawImage(first, 0, 0);
      const { data } = g.getImageData(0, 0, 300, 196),
        sum = [0, 0, 0, 0];
      for (let i = 0; i < data.length; i++) sum[i % 4] += data[i];
      return sum;
    };
    const pictures = all().map((p) => p.src),
      yellow = await middle();
    document.querySelector('[aria-label="Blue paint"]').click();
    const painted = await middle();
    const log = {
      cars: bench.carIds.length,
      pictures: new Set(pictures).size,
      full: yellow[3] / 255 / (300 * 196),
      changed: painted[2] / painted[0] > (yellow[2] / yellow[0]) * 1.2,
    };
    delete bench.save.colors.bean;
    bench.changeCar('bean');
    bench.save.money = money;
    bench.play();
    window.paints = false;
    return log;
  });
  assert.equal(seen.pictures, seen.cars);
  assert(seen.full > 0.12 && seen.full < 0.8, `the car fills ${seen.full} of its picture`);
  assert(seen.changed, 'the picture follows the paint');
});
await check('the garage stays where it is when something is chosen', async () => {
  const at = await page.evaluate(async () => {
    const { bench } = window,
      panel = () => document.querySelector('.panel'),
      blue = () => document.querySelector('[aria-label="Blue paint"]');
    bench.openGarage();
    blue().scrollIntoView({ block: 'center' });
    const before = panel().scrollTop;
    blue().click();
    const log = { before, after: panel().scrollTop, focus: document.activeElement === blue() };
    delete bench.save.colors.bean;
    bench.changeCar('bean');
    // Just enough for the dearest car: all the others that are not bought yet cannot be pressed afterwards.
    const money = bench.save.money;
    bench.save.money = 2200;
    bench.openGarage();
    [...document.querySelectorAll('.card')].at(-1).click();
    log.bought = document.activeElement.textContent.includes('Record Ruby');
    const purse = () => document.querySelector('.purse .chip').textContent.replace(/\D/g, '');
    log.purse = [purse(), String(bench.save.money)];
    bench.save.cars = ['bean'];
    bench.save.money = money;
    bench.changeCar('bean');
    bench.play();
    return log;
  });
  assert(at.before > 100, 'the paint is further down');
  assert.equal(at.after, at.before);
  assert(at.focus && at.bought, JSON.stringify(at));
  assert.equal(at.purse[0], at.purse[1], 'the coins behind the garage are the ones that are left');
});
await check('no pictures are painted while driving', async () => {
  await page.reload();
  await page.waitForFunction(() => window.bench);
  const painted = await page.evaluate(async () => {
    const { bench } = window,
      make = HTMLCanvasElement.prototype.toDataURL;
    let count = 0;
    bench.play();
    HTMLCanvasElement.prototype.toDataURL = function (...a) {
      count++;
      return make.apply(this, a);
    };
    bench.openGarage();
    bench.play();
    await new Promise((next) => setTimeout(next, 1500));
    const closed = count;
    bench.openGarage();
    const all = () => [...document.querySelectorAll('.card img')];
    for (let i = 0; i < 400 && !all().every((p) => p.src); i++) await new Promise((next) => setTimeout(next, 50));
    HTMLCanvasElement.prototype.toDataURL = make;
    bench.play();
    return { closed, later: all().length === 0 && count };
  });
  assert(painted.closed <= 1, `${painted.closed} pictures while driving`);
  assert(painted.later >= 17, 'and the rest when the garage opens again');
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

await check('up and down go to the car above and below in the garage', async () => {
  const at = () =>
    page.evaluate(() => {
      const { left, top } = document.querySelector('.screen .focus').getBoundingClientRect();
      return [Math.round(left), Math.round(top + document.querySelector('.panel').scrollTop)];
    });
  await find('Quick Quentin');
  const start = await at();
  await press('ArrowDown');
  const below = await at();
  assert(below[0] === start[0] && below[1] > start[1], `${start} -> ${below}`);
  await press('ArrowRight');
  const beside = await at();
  assert(beside[0] > below[0] && beside[1] === below[1], `${below} -> ${beside}`);
  await press('ArrowLeft');
  await press('ArrowUp');
  assert.deepEqual(await at(), start);
});

await check(
  'every car in the garage can be looked at, also without money, and the way up leaves no row out',
  async () => {
    await page.evaluate(() => {
      const { bench } = window;
      bench.play();
      window.purse = bench.save.money;
      bench.save.money = 3;
      bench.openGarage();
    });
    const at = () =>
      page.evaluate(() => {
        const e = document.querySelector('.screen .focus'),
          kind = e.matches('.card')
            ? 'car'
            : /Parts, stripes/.test(e.textContent)
              ? 'tuning'
              : e.matches('.swatch')
                ? 'paint'
                : e.closest('.row:first-child')
                  ? 'top'
                  : 'horn';
        return [kind, e.querySelector('b')?.textContent ?? '', e.querySelector('em')?.textContent ?? ''];
      });
    // The longest way: from the horns at the bottom to the top
    await page.evaluate(() => {
      const all = [...document.querySelectorAll('.panel button')];
      all.at(-1).focus();
    });
    const seen = [await at()];
    for (let i = 0; i < 40 && seen.at(-1)[0] !== 'top'; i++) {
      await press('ArrowUp');
      seen.push(await at());
    }
    const kinds = seen.map(([kind]) => kind),
      rows = await page.evaluate(
        () =>
          new Set([...document.querySelectorAll('.card')].map((c) => Math.round(c.getBoundingClientRect().top))).size,
      );
    assert.equal(kinds.filter((k) => k === 'car').length, rows, kinds.join(' '));
    assert.match(kinds.join(' '), /^(horn )+(paint )+tuning (car )+top$/);
    // A car that is too dear says how much is missing, and the horn does not buy it.
    await find('to go');
    await press('Enter');
    assert.deepEqual(await page.evaluate(() => [window.bench.save.money, window.bench.save.cars.length > 20]), [
      3,
      false,
    ]);
    await page.evaluate(() => {
      window.bench.save.money = window.purse;
      window.bench.play();
    });
  },
);

await check('the garage teaches the graphics card nothing new, or everything would stand still', async () => {
  const learnt = await page.evaluate(async () => {
    const { bench } = window,
      { programs } = bench.game.stage.renderer.info;
    await bench.game.portraits.prepare();
    const before = programs.length;
    bench.save.colors.bean = 0x123456;
    bench.openGarage();
    const first = document.querySelector('.card img');
    for (let i = 0; i < 400 && !first.src; i++) await new Promise((next) => setTimeout(next, 20));
    delete bench.save.colors.bean;
    bench.play();
    return [programs.length - before, !!first.src];
  });
  assert.deepEqual(learnt, [0, true]);
});

await check('the tuning shop: a test drive is free and ends by itself, and a part is paid once', async () => {
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.endJob();
    window.purse = bench.save.money;
    bench.save.money = 130;
    bench.openGarage();
  });
  const now = () =>
    page.evaluate(() => {
      const { bench } = window;
      return {
        playing: bench.playing,
        money: bench.save.money,
        setup: bench.save.setups[bench.save.car]?.engine ?? '',
        power: bench.game.player.spec.power,
        title: document.querySelector('.screen h2')?.textContent,
      };
    });
  const choose = async (...texts) => {
      for (const text of texts) {
        await find(text);
        await press('Enter');
      }
    },
    usual = (await now()).power;
  await choose('Parts, stripes');
  // The car wears what one comes to, without opening anything.
  const worn = async (text) => {
    await find(text);
    await page.waitForFunction(() => document.querySelector('.shop .tuned')?.src);
    return page.evaluate(() => [
      document.querySelector('.shop .tuned').src,
      document.querySelector('.shop .facts').textContent,
    ]);
  };
  const [bertha, aboutBertha] = await worn('Big Bertha');
  await page.waitForFunction((src) => document.querySelector('#part-engine-big img').src === src, bertha);
  const [box, aboutBox] = await worn('Lightning Box');
  await page.waitForFunction(
    () => document.querySelector('.shop .tuned').src === document.querySelector('#part-engine-electric img').src,
  );
  assert(/Big Bertha.*👍.*👎.*▲/.test(aboutBertha) && /Lightning Box/.test(aboutBox), aboutBertha);
  assert(box.length > 1000);
  // Far down the car is still in sight, below the heading, and a mouse that only lies there changes nothing.
  await worn('A pizza');
  const low = await page.evaluate(() => {
    const top = (q) => document.querySelector(q).getBoundingClientRect(),
      about = () => document.querySelector('.shop .facts h3').textContent,
      other = document.querySelector('#part-roof-hat'),
      said = [about()];
    other.dispatchEvent(new PointerEvent('pointerenter'));
    other.dispatchEvent(new PointerEvent('pointermove', { movementX: 0, movementY: 0, bubbles: true }));
    said.push(about());
    other.dispatchEvent(new PointerEvent('pointermove', { movementX: 4, movementY: 1, bubbles: true }));
    said.push(about());
    return {
      said,
      free: top('.shop .tuned').top - top('.screen .row').bottom,
      scrolled: document.querySelector('.panel').scrollTop,
    };
  });
  assert(low.scrolled > 300 && low.free > -2, JSON.stringify(low));
  assert(/pizza/.test(low.said[0]) && low.said[1] === low.said[0] && /hat/.test(low.said[2]), low.said.join());
  await choose('Lightning Box', 'Test drive');
  const driving = await now();
  assert(
    driving.playing && driving.power > usual * 1.3 && driving.money === 130 && !driving.setup,
    JSON.stringify(driving),
  );
  // Somebody who looks into the menu meanwhile goes on afterwards.
  await page.evaluate(() => {
    const { bench } = window;
    bench.run(5, undefined, false);
    bench.pause();
    bench.play();
    bench.run(41, undefined, false);
  });
  const back = await now();
  assert(!back.playing && /^Tuning/.test(back.title) && back.power === usual, JSON.stringify(back));
  // It is over when somebody does something else, and nobody is thrown into the shop then.
  await choose('Lightning Box', 'Test drive');
  await page.evaluate(() => {
    window.bench.run(3, undefined, false);
    // As from the ring of the airport
    window.bench.game.flyOff('stunt');
  });
  await page.waitForFunction(() => window.bench.riding && !window.bench.rescuing);
  const elsewhere = await page.evaluate(() => {
    const { bench } = window;
    bench.run(50, () => ({ gas: 0.3, lift: 0.1 }), false);
    const { trial, mesh } = bench.game.player,
      seen = [bench.playing, bench.riding, trial === undefined, mesh.root.visible];
    bench.game.rides.leave();
    bench.openGarage();
    bench.game.menus.screens.tuning();
    return seen;
  });
  assert.deepEqual(elsewhere, [true, true, true, false]);
  // A job is driven with the parts that are paid.
  await choose('Lightning Box', 'Test drive');
  const atWork = await page.evaluate(() => {
    const { bench } = window;
    bench.run(1, undefined, false);
    bench.startJob('pizza');
    const { trial, spec } = bench.game.player,
      seen = [trial === undefined, spec.power];
    bench.endJob();
    bench.openGarage();
    bench.game.menus.screens.tuning();
    return seen;
  });
  assert.deepEqual(atWork, [true, usual]);
  // The card learns once how stripes are painted, and not again for every picture.
  // Counted when it happens: what was learned for one picture only is gone again after it.
  await page.evaluate(() => {
    const { prototype } = WebGL2RenderingContext,
      { linkProgram } = prototype;
    window.learned = 0;
    prototype.linkProgram = function (program) {
      window.learned++;
      linkProgram.call(this, program);
    };
  });
  const pictured = () => page.waitForFunction(() => document.querySelector('.tuned')?.src);
  await pictured();
  await page.evaluate(() => {
    window.learned = 0;
  });
  for (const color of ['white', 'red']) {
    await page.evaluate((id) => document.querySelector(id).click(), `#part-stripes-${color}`);
    await pictured();
    await page.evaluate(() => window.bench.game.menus.screens.tuning());
  }
  assert.equal(await page.evaluate(() => window.learned), 0);
  // What was earned on the way, such as for the first flight, is not the question here.
  await page.evaluate(() => {
    window.bench.save.money = 130;
    window.bench.game.menus.screens.tuning();
  });
  await choose('Lightning Box', 'Buy it');
  const bought = await now();
  assert.deepEqual([bought.money, bought.setup], [10, 'electric']);
  assert.match(await focused(), /Lightning Box.*In the car/);
  // Out and in again costs nothing, and something too dear is not sold.
  await choose('The usual engine');
  assert.equal((await now()).power, usual);
  await choose('Lightning Box');
  assert.equal((await now()).money, 10);
  await choose('Big Bertha', 'Buy it');
  assert.deepEqual([(await now()).money, (await now()).setup], [10, 'electric']);
  await page.evaluate(() => {
    const { bench } = window;
    Object.assign(bench.save, { money: window.purse, parts: {}, setups: {} });
    bench.changeCar(bench.save.car);
    bench.play();
  });
});

await check('sliders move with the arrow keys', async () => {
  await reopen();
  await find('Settings');
  await press('Enter');
  const range = () => page.evaluate(() => document.querySelector('.screen .focus')?.type === 'range');
  for (let i = 0; i < 30 && !(await range()); i++) await press('ArrowDown');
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
  await find('Controls');
  await press('Enter');
  assert.equal(await heading(), 'Controls');
  await find('the wheel');
  await press('Enter');
  assert.equal(await heading(), 'Steering wheel');
  await find('Start setup');
  await press('Enter');
  await page.evaluate(() => window.bench.tick());
  assert.match(await page.locator('.ask').textContent(), /left/);
  await press('Escape');
  assert.equal(await heading(), 'Controls');
  await press('Escape');
  assert.equal(await heading(), 'Break time');
});

await check('keys can be changed without a mouse, and the hints know it', async () => {
  const said = () => page.locator('p[role=status]').textContent();
  await find('Controls');
  await press('Enter');
  await find('Change keys');
  await press('Enter');
  await find('Fix the car');
  await press('Enter');
  await press('Enter');
  assert.match(await said(), /always does the same/);
  // The key of the horn, which gets the old one for it.
  await press('h');
  assert.match(await said(), /Fix the car: H.*Horn is now F/);
  assert.match(await focused(), /Fix the car/);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.tick();
  });
  assert.deepEqual(await page.evaluate(() => window.bench.save.keys), { fix: 'KeyH', horn: 'KeyF' });
  const honks = () => page.evaluate(() => window.bench.save.stats.honks);
  const before = await honks();
  await press('f');
  assert.equal(await honks(), before + 1);
  await reopen();
  for (const name of ['Controls', 'Change keys', 'Everything as it was']) {
    await find(name);
    await press('Enter');
  }
  assert.deepEqual(await page.evaluate(() => window.bench.save.keys), {});
  await press('Escape');
  await press('Escape');
});

await check('the car moves evenly when the screen does not fit the steps of the physics', async () => {
  const uneven = await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.save.view = 'bonnet';
    bench.stand(bench.island.onWay('Lake Road', 0.5), 20);
    const at = [];
    let last;
    for (let i = 0; i < 40; i++) {
      bench.tick(1 / 72);
      const p = bench.eye;
      if (last) at.push(Math.hypot(p.x - last.x, p.z - last.z));
      last = { x: p.x, z: p.z };
    }
    bench.save.view = 'behind';
    // From one picture to the next a coasting car gets a little slower, never faster and slower in turns.
    return Math.max(...at.slice(10).map((d, i, all) => (i ? Math.abs(d / all[i - 1] - 1) : 0)));
  });
  assert(uneven < 0.05, `${(uneven * 100).toFixed(0)} % from one picture to the next`);
});

await check('the frame rate can be shown', async () => {
  await page.evaluate(() => {
    window.bench.play();
    window.bench.pause();
  });
  await find('Settings');
  await press('Enter');
  await findIn('Frame rate', 'Show');
  await press('Enter');
  await page.evaluate(() => {
    window.bench.play();
    window.bench.unfreeze();
  });
  await page.waitForFunction(() =>
    /\d fps.*average \d+.*lowest \d+/.test(document.querySelector('.frame-rate').textContent),
  );
  assert.match(await page.locator('.frame-rate').textContent(), /longest frame \d+ ms · .+ · \d+ × \d+/);
  // It must not lie on anything that is needed, least of all on the button that mends the car.
  const covered = await page.evaluate(() => {
    const fix = document.querySelector('.fix');
    fix.classList.remove('hidden');
    fix.classList.add('broken');
    const a = document.querySelector('.frame-rate').getBoundingClientRect();
    const hit = ['.fix', '.clock', '.menu-button', '.job', '.map', '.dash'].filter((s) => {
      const b = document.querySelector(s).getBoundingClientRect();
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    });
    return hit;
  });
  assert.deepEqual(covered, []);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/frame-rate.png` });
  await page.evaluate(() => {
    window.bench.freeze();
    window.bench.save.showFrames = false;
  });
});

await check('the red arrows lie on the road only for whoever wants them', async () => {
  const lie = () =>
    page.evaluate(() => {
      const { bench } = window;
      bench.play();
      bench.endJob();
      bench.startJob('bus');
      bench.run(0.6, undefined, false);
      const { mesh } = bench.game.navigator.arrows;
      return [mesh.visible && mesh.count > 0, bench.game.navigator.path.length > 1];
    });
  // The way is found all the same, for the map.
  assert.deepEqual(await lie(), [false, true]);
  for (const [answer, seen] of [
    ['Show', true],
    ['Hide', false],
  ]) {
    await reopen();
    await find('Settings');
    await press('Enter');
    await findIn('Arrows on the road', answer);
    await press('Enter');
    assert.deepEqual(await lie(), [seen, true], answer);
  }
  await page.evaluate(() => window.bench.endJob());
});

await check('one can look around the car, and the camera comes back', async () => {
  const side = () =>
    page.evaluate(() => {
      const { eye, car } = window.bench;
      const yaw = Math.atan2(car.x - eye.x, car.z - eye.z) - car.yaw;
      return Math.atan2(Math.sin(yaw), Math.cos(yaw));
    });
  const run = (seconds, speed = 0) =>
    page.evaluate(
      ([seconds, speed]) => {
        const { bench } = window;
        for (let i = 0; i < seconds * 60; i++) {
          Object.assign(bench.car, { vx: Math.sin(bench.car.yaw) * speed, vz: Math.cos(bench.car.yaw) * speed });
          bench.tick();
        }
      },
      [seconds, speed],
    );
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.save.view = 'behind';
    bench.stand(bench.island.onWay('Lake Road', 0.5));
  });
  await run(0.5);
  assert(Math.abs(await side()) < 0.1);
  await page.keyboard.down('j');
  await run(0.8);
  await page.keyboard.up('j');
  await run(3);
  assert((await side()) > 1.2, 'beside a parked car it stays');
  await run(3, 12);
  assert(Math.abs(await side()) < 0.15, 'while driving it comes back');
  await page.keyboard.down('k');
  await run(0.1);
  assert(Math.abs(await side()) > 3);
  await page.keyboard.up('k');
  // Dragging the world with the mouse
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(840, 300, { steps: 4 });
  await run(0.1);
  await page.mouse.up();
  assert(Math.abs((await side()) + 1.2) < 0.2, `${await side()}`);
});

await check('the game stops when another window comes in front', async () => {
  const states = await page.evaluate(() => {
    window.bench.play();
    const before = window.bench.playing;
    dispatchEvent(new Event('blur'));
    return [before, window.bench.playing];
  });
  assert.deepEqual(states, [true, false]);
  assert.equal(await heading(), 'Break time');
});

await check('the car can be changed from the menu, but not during a job', async () => {
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.pause();
  });
  await find('Cars');
  await press('Enter');
  assert.match(await heading(), /Greasy Garage/);
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.startJob('pizza');
    bench.pause();
  });
  assert.equal(await page.getByRole('button', { name: /Cars.*after this job/ }).isDisabled(), true);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.endJob?.();
  });
  await reopen();
  if (await page.getByText('Stop this job').count()) await page.getByText('Stop this job').click();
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

await check('a game controller drives, is called by its buttons, and pauses the game when it is gone', async () => {
  const {
    page: p,
    errors,
    close,
  } = await open({
    init: () => {
      window.pads = [];
      navigator.getGamepads = () => window.pads;
    },
  });
  const seen = await p.evaluate(() => {
    const { bench } = window,
      id = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
      pad = {
        id,
        index: 0,
        mapping: 'standard',
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        shakes: 0,
        vibrationActuator: {
          playEffect: async () => {
            pad.shakes++;
          },
        },
      },
      set = (i, value) => {
        pad.buttons[i] = { pressed: value > 0, value };
        bench.tick();
      },
      event = (type) => dispatchEvent(Object.assign(new Event(type), { gamepad: pad })),
      log = {};
    bench.play();
    bench.tick();
    window.pads = [pad];
    event('gamepadconnected');
    set(7, 1);
    bench.run(2, undefined, false);
    log.speed = bench.car.speed;
    set(7, 0);
    const b = bench.layout.buildings.find((b) => b.kind === 'pizzeria');
    for (let i = 0; i < 8 && bench.damage < 1; i++) {
      bench.place(b.x - 5, b.z + b.d / 2 + 14, Math.PI, 21);
      bench.run(1.2, undefined, false);
    }
    log.shakes = pad.shakes;
    log.fix = document.querySelector('.fix').textContent;
    set(9, 1);
    set(9, 0);
    const at = () => document.querySelector('.focus').textContent;
    log.first = at();
    pad.axes[1] = 0.9;
    bench.tick();
    bench.tick();
    log.second = at();
    pad.axes[1] = 0;
    set(1, 1);
    set(1, 0);
    log.playing = bench.playing;
    // Another button for the camera, with nothing but the controller in the hands.
    const text = () => document.querySelector('.panel').textContent,
      to = (name) => {
        for (let i = 0; i < 40 && !at().includes(name); i++) {
          set(5, 1);
          set(5, 0);
        }
        set(0, 1);
        set(0, 0);
      };
    set(9, 1);
    set(9, 0);
    // The right stick takes the pin into the hand by itself, and one press leads there.
    to('Map');
    const pin = () => ['left', 'top'].map((k) => Number.parseFloat(document.querySelector('.pin').style[k])),
      from = pin();
    log.noPin = document.querySelector('.pin').classList.contains('hidden');
    pad.axes[2] = -0.9;
    pad.axes[3] = -0.9;
    for (let i = 0; i < 25; i++) bench.tick();
    pad.axes[2] = pad.axes[3] = 0;
    bench.tick();
    const moved = pin();
    for (let i = 0; i < 10; i++) bench.tick();
    log.pin = [moved[0] < from[0] - 2, moved[1] < from[1] - 2, String(pin()) === String(moved)];
    set(0, 1);
    set(0, 0);
    log.leads = [bench.playing, !!bench.destination];
    set(9, 1);
    set(9, 0);
    to('Controls');
    log.controls = text();
    to('Change buttons');
    log.buttons = text();
    to('Camera');
    set(4, 1);
    set(4, 0);
    log.changed = text();
    for (let i = 0; i < 3; i++) {
      set(1, 1);
      set(1, 0);
    }
    log.playing &&= bench.playing;
    window.pads = [];
    event('gamepaddisconnected');
    log.gone = bench.playing;
    return log;
  });
  assert(seen.speed > 3 && seen.shakes > 0, JSON.stringify(seen));
  assert.equal(seen.fix, '🔧 Press ○ to fix the car');
  assert.match(seen.controls, /DualSense Wireless Controller is ready.*Controller shakes/);
  assert.match(seen.buttons, /R2 is gas.*Camera △/);
  assert.match(seen.changed, /Camera: L1\. Gear down is now △/);
  assert.equal(seen.first, 'Keep driving');
  assert.deepEqual([seen.noPin, seen.pin, seen.leads], [true, [true, true, true], [true, true]]);
  // The row below
  assert.match(seen.second, /Map/);
  assert.deepEqual([seen.playing, seen.gone], [true, false]);
  assert.deepEqual(errors, []);
  await close();
});
await check('the button that wakes a controller only wakes it', async () => {
  const {
    page: p,
    errors,
    close,
  } = await open({
    init: () => {
      window.pads = [];
      navigator.getGamepads = () => window.pads;
    },
  });
  const seen = await p.evaluate(async () => {
    const { bench } = window,
      wait = () => new Promise((r) => setTimeout(r, 250)),
      title = () => document.querySelector('.panel h2')?.textContent,
      event = (type) => dispatchEvent(Object.assign(new Event(type), { gamepad: pad })),
      pad = {
        id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
        index: 0,
        mapping: 'standard',
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      },
      log = [];
    bench.play();
    bench.unfreeze();
    bench.pause();
    await wait();
    [...document.querySelectorAll('.tile')].find((b) => b.textContent.includes('Controls')).click();
    // A browser speaks of a controller only when a button goes down.
    pad.buttons[0] = { pressed: true, value: 1 };
    window.pads = [pad];
    event('gamepadconnected');
    await wait();
    log.push(title(), document.querySelector('.panel').textContent.includes('Xbox 360 Controller is ready'));
    pad.buttons[0] = { pressed: false, value: 0 };
    await wait();
    // The next press is meant.
    pad.buttons[1] = { pressed: true, value: 1 };
    await wait();
    log.push(title());
    return log;
  });
  assert.deepEqual(seen, ['Controls', true, 'Break time']);
  assert.deepEqual(errors, []);
  await close();
});

await check('looking around does not end a job', async () => {
  const state = () =>
    page.evaluate(() => {
      const { bench } = window;
      return [bench.jobKind, bench.job?.index, bench.job?.stop.spot.x, bench.save.money].join();
    });
  await page.evaluate(() => {
    window.bench.play();
    window.bench.place(0, 0, 0);
    window.bench.startJob('pizza');
    window.bench.pause();
  });
  const before = await state();
  const ask = async () => {
    await find('Things to do');
    await press('Enter');
    await find('Show me');
    await press('Enter');
    assert.match(await heading(), /^Stop “Pizza/);
  };
  await ask();
  // The first thing that the horn or Enter chooses is the safe one.
  assert.equal(await focused(), 'Keep driving');
  await press('Enter');
  assert.equal(await page.evaluate(() => window.bench.playing), true);
  assert.equal(await state(), before);
  await page.evaluate(() => window.bench.pause());
  await ask();
  await press('Escape');
  assert.equal(await heading(), 'Things to do');
  assert.equal(await state(), before);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.pause();
  });
  await ask();
  await find('Stop it');
  await press('Enter');
  assert.equal(await page.evaluate(() => window.bench.jobKind), undefined);
});

/** Icons that were drawn on the round map in the last moment. */
const onRoundMap = () =>
  page.evaluate(() => {
    const real = CanvasRenderingContext2D.prototype.fillText,
      seen = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) {
      if (this.canvas.classList.contains('map')) seen.push(text);
      return real.call(this, text, ...at);
    };
    window.bench.run(0.1, undefined, false);
    CanvasRenderingContext2D.prototype.fillText = real;
    return seen;
  });
/** Clicks on the big map, in metres. */
const clickMap = async (x, z) => {
  const [u, v] = await page.evaluate(
    async ([x, z]) => {
      const { WORLD: w } = await import('/src/world/plan/index.ts');
      return [(x - w.west) / (w.east - w.west), (z - w.north) / (w.south - w.north)];
    },
    [x, z],
  );
  const box = await page.locator('.world').boundingBox();
  await page.mouse.click(box.x + u * box.width, box.y + v * box.height);
};
await check('a click on the map puts a pin there, and the arrow, the way and the round map lead to it', async () => {
  const to = await page.evaluate(async () => {
    const plan = await import('/src/world/plan/index.ts');
    const { bench } = window;
    bench.play();
    bench.endJob();
    bench.save.stats.pizzas = 1;
    const { x, z } = plan.NETWORK.along(
      plan.NETWORK.edges.find((e) => e.name === 'Cabbage Road'),
      // Not close to an icon: that would be chosen instead of the road
      120,
    );
    return { x, z };
  });
  await press('m');
  assert.equal(await heading(), 'Map');
  await clickMap(to.x, to.z);
  assert.match(await page.locator('.chosen').textContent(), /Cabbage Road/);
  assert(await page.locator('.pin').isVisible(), 'the pin is on the map');
  await press('Enter');
  assert((await onRoundMap()).includes('📍'), 'the pin is on the round map');
  const end = await page.evaluate(() => window.bench.path.at(-1));
  assert(Math.hypot(end.x - to.x, end.z - to.z) < 25, `the way leads to ${JSON.stringify([end, to])}`);
  // It is gone when the car is there.
  await page.evaluate(({ x, z }) => {
    window.bench.car.place(x, z, 0);
    window.bench.run(0.5, undefined, false);
  }, end);
  assert(!(await onRoundMap()).includes('📍'));
});
await check('a place to find is on the round map as well, and can be forgotten', async () => {
  await page.evaluate(() => window.bench.place(0, 0, 0));
  await press('m');
  await page.getByRole('button', { name: 'Show me' }).nth(2).click();
  assert((await onRoundMap()).includes('❓'));
  await press('m');
  await page.getByRole('button', { name: 'Forget' }).click();
  await press('m');
  assert.equal(await heading(), undefined);
  assert(!(await onRoundMap()).includes('❓'));
});
await check('a click on an icon leads to a place that was found, also out of a job', async () => {
  const at = await page.evaluate(async () => {
    const { bench } = window,
      plan = await import('/src/world/plan/index.ts'),
      place = plan.PLACES.find((p) => p.id === 'summit');
    bench.save.found.push('summit');
    bench.startJob('pizza');
    return place;
  });
  await page.locator('canvas.map').click();
  assert.equal(await heading(), 'Map');
  await clickMap(at.x, at.z);
  await page.locator('.chosen').getByRole('button', { name: 'Jump' }).click();
  assert.match(await heading(), /^Stop/);
  await press('ArrowRight');
  await press('Enter');
  await page.waitForTimeout(900);
  const there = await page.evaluate(() => [window.bench.car.x, window.bench.car.z, !!window.bench.job]);
  assert(Math.hypot(there[0] - at.arrive.x, there[1] - at.arrive.z) < 5 && !there[2], JSON.stringify(there));
});
await check('a wheel without paddles opens the map, puts a pin on it, and goes through menus', async () => {
  const seen = await page.evaluate(async () => {
    const { bench } = window,
      ID = 'Thrustmaster T248 (Vendor: 044f Product: b696)',
      REST = 23 / 7,
      own = navigator.getGamepads,
      wheel = {
        id: ID,
        connected: true,
        mapping: '',
        axes: [0.4, 1, 1, 1, 1, 1, 0, 0, 0, REST],
        buttons: Array.from({ length: 25 }, () => ({ pressed: false, value: 0 })),
      };
    navigator.getGamepads = () => [wheel];
    const on = (index) => ({ id: ID, n: 0, kind: 'button', index }),
      before = bench.bindings;
    bench.bind({
      steer: { id: ID, n: 0, index: 0, left: -1, right: 1 },
      gas: { id: ID, n: 0, kind: 'axis', index: 5, rest: 1, full: -1 },
      brake: { id: ID, n: 0, kind: 'axis', index: 1, rest: 1, full: -1 },
      gears: {},
      actions: { horn: on(3), menu: on(9), map: on(13) },
    });
    bench.play();
    bench.tick();
    const push = (index) => {
        wheel.buttons[index] = { pressed: true, value: 1 };
        bench.tick();
        wheel.buttons[index] = { pressed: false, value: 0 };
        bench.tick();
      },
      cross = (v) => {
        wheel.axes[9] = v;
        bench.tick();
        wheel.axes[9] = REST;
        bench.tick();
      },
      title = () => document.querySelector('.screen h2')?.textContent,
      focus = () => document.querySelector('.focus')?.textContent,
      pin = () => ['left', 'top'].map((k) => Number.parseFloat(document.querySelector('.pin').style[k]));
    const log = {};
    push(13);
    log.open = title();
    push(13);
    log.closed = title();
    push(13);
    cross(-3 / 7);
    log.second = focus();
    push(3);
    const from = pin();
    for (let i = 0; i < 20; i++) bench.tick();
    log.still = String(pin()) === String(from);
    wheel.axes[0] = 0.9;
    for (let i = 0; i < 30; i++) bench.tick();
    wheel.axes[0] = 0.4;
    wheel.axes[5] = -1;
    for (let i = 0; i < 20; i++) bench.tick();
    wheel.axes[5] = 1;
    const steered = pin();
    log.steered = steered[0] > from[0] + 3 && steered[1] < from[1] - 3;
    cross(5 / 7);
    log.crossed = pin()[0] < steered[0];
    // One press, and the way is there: nobody has to look for another button first.
    push(3);
    log.drives = title();
    log.target = !!bench.destination;
    push(9);
    log.menu = title();
    push(9);
    log.back = title();
    navigator.getGamepads = own;
    bench.bind(before);
    bench.tick();
    return log;
  });
  assert.equal(seen.open, 'Map');
  assert.equal(seen.closed, undefined);
  assert.match(seen.second, /pin/);
  assert(seen.still, 'a wheel that stands turned does not move the pin');
  assert(seen.steered, 'wheel and gas move the pin');
  assert(seen.crossed, 'the cross moves the pin');
  assert.deepEqual([seen.drives, seen.target], [undefined, true]);
  assert.deepEqual([seen.menu, seen.back], ['Break time', undefined]);
});

await check('up on the cross of a controller opens the map, and then only moves', async () => {
  const seen = await page.evaluate(() => {
    const { bench } = window,
      own = navigator.getGamepads,
      pad = {
        id: 'Xbox Wireless Controller (Vendor: 045e Product: 02fd)',
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      },
      push = (index) => {
        pad.buttons[index] = { pressed: true, value: 1 };
        bench.tick();
        pad.buttons[index] = { pressed: false, value: 0 };
        bench.tick();
      },
      title = () => document.querySelector('.screen h2')?.textContent;
    navigator.getGamepads = () => [pad];
    bench.play();
    bench.tick();
    push(12);
    const open = title();
    push(13);
    push(12);
    const still = title();
    push(1);
    navigator.getGamepads = own;
    bench.tick();
    const back = title();
    bench.play();
    return [open, still, back];
  });
  assert.deepEqual(seen, ['Map', 'Map', undefined]);
});

await check('a pin on one road is not reached from another one above it', async () => {
  const seen = await page.evaluate(async () => {
    const plan = await import('/src/world/plan/index.ts'),
      { bench } = window;
    // In the tunnel with the mountain above it, but not at its icon, which is a place of its own
    const edge = plan.NETWORK.edges.find((e) => e.name === 'Mole Tunnel'),
      icon = plan.PLACES.find((p) => p.id === 'tunnel');
    let spot;
    for (let s = 0; s < edge.length && !spot; s += 5) {
      const at = plan.NETWORK.along(edge, s);
      if (plan.land.height(at.x, at.z) - at.y > 12 && Math.hypot(at.x - icon.x, at.z - icon.z) > 110) spot = at;
    }
    const u = (spot.x - plan.WORLD.west) / (plan.WORLD.east - plan.WORLD.west),
      v = (spot.z - plan.WORLD.north) / (plan.WORLD.south - plan.WORLD.north);
    bench.play();
    bench.endJob();
    bench.openMap();
    const picture = document.querySelector('.world'),
      box = picture.getBoundingClientRect();
    picture.dispatchEvent(
      new MouseEvent('click', { clientX: box.left + u * box.width, clientY: box.top + v * box.height }),
    );
    document.querySelector('.chosen button').click();
    const { x, y, z, pin } = bench.destination,
      after = (height) => {
        bench.car.place(x, z, 0);
        bench.car.y = height;
        bench.run(0.05, undefined, false);
        return !!bench.destination;
      };
    return [pin, after(plan.land.height(x, z)), after(y)];
  });
  assert.deepEqual(seen, [true, true, false]);
});
await check('whoever keeps the job keeps the pin that was just put on the map', async () => {
  await page.evaluate(() => {
    const { bench } = window;
    bench.play();
    bench.endJob();
    bench.startJob('bus');
    bench.openMap();
  });
  await find('pin on the map');
  await press('Enter');
  const pin = () =>
    page.evaluate(() => {
      const { classList, style } = document.querySelector('.pin');
      return [classList.contains('hidden'), style.left, style.top];
    });
  const from = await pin();
  for (let i = 0; i < 6; i++) await press('ArrowLeft');
  const put = await pin();
  assert.notEqual(put[1], from[1]);
  await press('Enter');
  assert.match(await page.locator('.panel').textContent(), /Stop it/);
  // No: the job goes on, and the place is still there.
  await press('Escape');
  const kept = await pin();
  assert.equal(kept[0], false);
  // The map moves a pin to the next road, so it is not exactly where it was put.
  for (const i of [1, 2])
    assert(Math.abs(Number.parseFloat(kept[i]) - Number.parseFloat(put[i])) < 2, `${from} → ${put} → ${kept}`);
  assert(await page.evaluate(() => !!window.bench.job));
  await page.evaluate(() => {
    window.bench.endJob();
    window.bench.play();
  });
});

await check('Enter does not lead somewhere else when there is nothing to do at the chosen place', async () => {
  const at = await page.evaluate(async () => {
    const { bench } = window,
      plan = await import('/src/world/plan/index.ts'),
      place = plan.PLACES.find((p) => p.id === 'cabbage');
    bench.play();
    bench.endJob();
    bench.save.found.push('cabbage');
    bench.car.place(place.arrive.x, place.arrive.z, 0);
    bench.run(0.1, undefined, false);
    bench.police.active = true;
    return place;
  });
  await press('m');
  await clickMap(at.x, at.z);
  assert.match(await page.locator('.chosen').textContent(), /You are here/);
  assert.equal(await focused(), 'Back');
  await page.evaluate(() => {
    window.bench.police.stop();
    window.bench.play();
  });
});

await check('the map says why one cannot jump', async () => {
  const hint = async (job, police) => {
    await page.evaluate(
      ([job, police]) => {
        const { bench } = window;
        bench.play();
        bench.endJob();
        bench.police.stop();
        if (job) bench.startJob('pizza');
        if (police) bench.police.active = true;
        bench.pause();
      },
      [job, police],
    );
    await find('🗺️ Map');
    await press('Enter');
    return page.evaluate(() => document.querySelector('.places p[role=status]')?.textContent ?? '');
  };
  assert.equal(await hint(false, false), '');
  assert.equal(await hint(true, false), '');
  assert.match(await hint(false, true), /^No jumping in a chase/);
  assert.match(await hint(true, true), /^No jumping in a chase/);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.police.stop();
    window.bench.endJob();
  });
});

await check('what is hidden on a screen cannot be chosen', async () => {
  // Alone, the choices for several players are hidden.
  const hidden = await page.evaluate(() => {
    const { screens } = window.bench.game.menus;
    screens.game('ball', () => screens.pause());
    return document.querySelectorAll('.screen .hidden button').length;
  });
  assert(hidden > 0);
  for (let i = 0; i < 12; i++) {
    assert(await page.evaluate(() => !!document.querySelector('.screen .focus')?.getClientRects().length), `step ${i}`);
    await press('Tab');
  }
  await page.evaluate(() => window.bench.game.menus.screens.pause());
});

await check('Tab goes through everything, also backwards and to links', async () => {
  await page.evaluate(() => window.bench.showTitle());
  const seen = async () =>
    page.evaluate(() => [document.activeElement.textContent, document.querySelector('.focus')?.textContent]);
  const start = await seen();
  let link;
  for (let i = 0; i < 12 && !link; i++) {
    await press('Tab');
    const [active, marked] = await seen();
    assert.equal(active, marked);
    if (active === 'Sound credits') link = i;
  }
  assert(link !== undefined, 'the link cannot be reached');
  for (let i = 0; i <= link; i++) await press('Shift+Tab');
  assert.deepEqual(await seen(), start);
  // Enter and Space press a button once, not twice.
  for (const key of ['Enter', 'Space']) {
    await page.evaluate(() => {
      window.clicks = 0;
      document.querySelector('.screen').addEventListener(
        'click',
        (e) => {
          window.clicks++;
          e.stopImmediatePropagation();
        },
        { capture: true },
      );
    });
    await press(key);
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => window.clicks), 1, key);
    await page.evaluate(() => window.bench.showTitle());
  }
});

await check('somebody whose browser keeps nothing is told once', async () => {
  const told = await page.evaluate(() => {
    const { bench } = window,
      real = Storage.prototype.setItem;
    let times = 0;
    const watch = new MutationObserver((all) => {
      for (const m of all) for (const n of m.addedNodes) if (n.textContent.includes('keeps no progress')) times++;
    });
    watch.observe(document.body, { childList: true, subtree: true });
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
    for (let i = 0; i < 3; i++) {
      bench.play();
      bench.pause();
    }
    bench.play();
    bench.run(1, () => ({ gas: 1 }), false);
    Storage.prototype.setItem = real;
    return new Promise((done) => setTimeout(() => done([times, bench.car.speed > 1]), 50));
  });
  assert.deepEqual(told, [1, true]);
});

await check('the list of things to do goes on with the job that is going on', async () => {
  await page.evaluate(() => {
    window.bench.play();
    window.bench.startJob('pizza');
    window.bench.pause();
  });
  await find('Things to do');
  await press('Enter');
  await find('Go on with it');
  await press('Enter');
  assert.deepEqual(await page.evaluate(() => [window.bench.playing, window.bench.jobKind]), [true, 'pizza']);
});

await check('the last stop of a job is one message, with the sum of everything', async () => {
  const said = await page.evaluate(() => {
    const { bench } = window,
      said = [];
    for (; bench.job; ) {
      bench.clearToasts();
      const before = bench.save.money;
      bench.game.jobs.arrive(bench.job);
      said.push({
        coins: bench.save.money - before,
        texts: [...document.querySelectorAll('.toast')].map((e) => e.textContent).filter((t) => !/Goal/.test(t)),
      });
    }
    return said;
  });
  assert(said.length > 1);
  const { coins, texts } = said.at(-1),
    sum = said.reduce((all, s) => all + s.coins, 0);
  assert.equal(texts.length, 1, texts.join(' | '));
  assert(texts[0].includes(`You earned ${sum} coins · the last stop ${coins}`), texts[0]);
});

await check('on phones the chosen time of a chase, the room and the coins are in sight', async () => {
  const phone = await open({ width: 740, height: 360, phone: true }),
    p = phone.page,
    inSight = (selector) =>
      p.evaluate((selector) => {
        const r = document.querySelector(selector).getBoundingClientRect(),
          at = document.elementFromPoint((r.left + r.right) / 2, r.top + 4),
          low = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 4),
          e = document.querySelector(selector);
        return e.contains(at) && e.contains(low);
      }, selector);
  for (const [width, height] of [
    [740, 360],
    [360, 740],
  ])
    for (const minutes of [1, 5, 15]) {
      await p.setViewportSize({ width, height });
      await p.evaluate((minutes) => {
        window.bench.play();
        window.bench.pause();
        const { screens } = window.bench.game.menus;
        screens.huntMinutes = minutes;
        screens.hunt(() => {});
      }, minutes);
      assert(await inSight('.card.focus'), `${minutes} minutes in ${width} x ${height}`);
    }
  await p.evaluate(() => {
    window.bench.openGarage();
    const panel = document.querySelector('.panel');
    panel.scrollTop = panel.scrollHeight;
  });
  assert(await inSight('.panel h2'), 'the coins in the garage');
  const above = await p.evaluate(() => {
    const { left, right, top } = document.querySelector('.panel').getBoundingClientRect();
    return document.elementFromPoint((left + right) / 2, top + 8).className;
  });
  assert.equal(above, 'row', 'nothing moves above the heading');
  await phone.close();
});

await check('the news of an old version is in sight, and keys lead back to the top of a long menu', async () => {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 900, height: 420 });
  const scrolled = () => page.evaluate(() => document.querySelector('.panel').scrollTop);
  await page.evaluate(() => {
    window.bench.play();
    window.bench.pause();
    window.bench.game.menus.screens.news(() => {});
    const all = [...document.querySelectorAll('.panel .row:last-child button')];
    all.at(-1).click();
  });
  assert.equal(await scrolled(), 0, 'the text that was asked for');
  // The last button is selected, and the next one is at the top.
  await page.evaluate(() => {
    const panel = document.querySelector('.panel');
    panel.scrollTop = panel.scrollHeight;
  });
  await find('Great!');
  assert.equal(await scrolled(), 0, 'back at the top');
  await page.setViewportSize(size);
});

await check('the duck does not change its colour all at once when the lamps come on', async () => {
  const parts = await page.evaluate(() => {
    const { bench } = window,
      { jobs } = bench.game;
    bench.play();
    if (bench.job) bench.endJob();
    bench.startJob('ducks');
    const { x, z } = bench.job.stop.spot;
    bench.place(x - 12, z, Math.PI / 2);
    const parts = [];
    for (let lamps = 0; lamps <= 1.001; lamps += 0.01) {
      jobs.light(lamps);
      parts.push(jobs.duck.geometry.userData.part ?? 1);
    }
    bench.endJob();
    return parts;
  });
  assert.equal(parts[0], 1);
  assert(parts.at(-1) < 0.3);
  for (const [i, part] of parts.entries()) assert(i === 0 || parts[i - 1] - part < 0.12, `${parts[i - 1]} to ${part}`);
});

await check('phones have a horn, and buttons that do not lie on each other', async () => {
  const phone = await open({ width: 320, height: 568, phone: true }),
    p = phone.page;
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [360, 330],
    [422, 390],
    [500, 375],
    [667, 375],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => {
      window.bench.play();
      window.bench.run(0.1);
    });
    const boxes = await p.evaluate(() =>
      [...document.querySelectorAll('.touch button, .map')].map((e) => {
        const { left, right, top, bottom } = e.getBoundingClientRect();
        return { name: e.className, left, right, top, bottom };
      }),
    );
    assert.equal(boxes.length, 6);
    for (const [i, a] of boxes.entries()) {
      assert(
        a.left >= 0 && a.right <= width && a.top >= 0 && a.bottom <= height,
        `${a.name} leaves ${width}x${height}`,
      );
      for (const b of boxes.slice(i + 1))
        assert(
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          `${a.name} and ${b.name} at ${width}x${height}`,
        );
    }
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/phone-${width}.jpg`, type: 'jpeg' });
    if (height === 640) {
      const finger = await p.context().newCDPSession(p);
      const at = (name) => {
        const b = boxes.find((b) => b.name.includes(name));
        return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
      };
      const touch = (type, ...names) =>
        finger.send('Input.dispatchTouchEvent', { type, touchPoints: names.map((n, id) => ({ ...at(n), id })) });
      // Gas and horn at the same time
      await touch('touchStart', 'gas');
      await touch('touchStart', 'gas', 'horn');
      const log = await p.evaluate(() => {
        window.bench.run(1, undefined, false);
        return [window.bench.save.stats.honks, window.bench.car.speed > 1];
      });
      assert.deepEqual(log, [1, true]);
      await touch('touchEnd');
      await p.evaluate(() => {
        for (let i = 0; i < 8 && window.bench.damage < 1; i++) {
          const b = window.bench.layout.buildings.find((b) => b.kind === 'pizzeria');
          window.bench.car.place(b.x - 5, b.z + b.d / 2 + 14, Math.PI);
          window.bench.car.vz = -21;
          window.bench.run(1.2, () => ({}));
        }
      });
      assert.equal(await p.locator('.fix').textContent(), '🔧 Tap to fix the car');
      // Gears that somebody has chosen once, for a wheel or by mistake: fingers have to get out of a corner all the same.
      await p.evaluate(() => {
        window.bench.fix();
        window.bench.run(3, () => ({}));
        window.bench.setGearMode('stick');
        window.bench.car.place(0, -219.4, Math.PI / 2);
        window.bench.car.vx = window.bench.car.vz = 0;
      });
      await touch('touchStart', 'brake');
      const backwards = await p.evaluate(() => {
        window.bench.run(2.5, undefined, false);
        return [window.bench.car.speed < -1, window.bench.save.gearMode];
      });
      await touch('touchEnd');
      assert.deepEqual(backwards, [true, 'stick']);
      const names = await p.locator('.touch button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
      assert(names.every(Boolean), String(names));
    }
  }
  assert.deepEqual(phone.errors, []);
  await phone.close();
});

await check('progress can be saved to a file and comes back on a computer that knows nothing', async () => {
  const first = await open({ width: 900, height: 700 }),
    p = first.page;
  await p.evaluate(() => {
    const { bench } = window;
    bench.play();
    Object.assign(bench.save, { money: 4321, goals: ['pizza1'] });
    bench.save.cars.push('needle');
    bench.pause();
  });
  await p.getByRole('button', { name: 'Settings' }).click();
  const [download] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('button', { name: 'Save to a file' }).click(),
    ]),
    path = await download.path(),
    text = await readFile(path, 'utf8');
  assert.match(download.suggestedFilename(), /^honk-city-\d{4}(-\d\d){4}\.json$/);
  assert(!text.includes('4321'), 'the coins do not stand there for everybody');
  await p.getByText(`Look for ${download.suggestedFilename()}`).waitFor();
  await first.close();

  // A new system: nothing is there any more.
  const second = await open({ width: 900, height: 700 }),
    q = second.page,
    pick = (content) =>
      q
        .locator('.progress input')
        .setInputFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(content) }),
    settings = async () => {
      await q.evaluate(() => {
        window.bench.play();
        window.bench.pause();
      });
      await q.getByRole('button', { name: 'Settings' }).click();
    };
  await settings();
  // The horn of a wheel cannot open the window of the browser, and the game says so.
  await q.evaluate(() => {
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } });
    [...document.querySelectorAll('.progress button')].at(-1).click();
  });
  await q.getByText('A mouse or the keyboard is needed').waitFor();
  await pick(text.replace(/"progress": "(.)/, (_, c) => `"progress": "${c === 'A' ? 'B' : 'A'}`));
  await q.getByText('Something in this file was changed').waitFor();
  await pick(text);
  await q.getByText('4,321 coins · 2 cars').waitFor();
  // The safe answer comes first, and changes nothing.
  assert.equal(await q.evaluate(() => document.querySelector('.screen .focus').textContent), 'No, keep mine');
  await q.getByRole('button', { name: 'No, keep mine' }).click();
  assert.equal(await q.evaluate(() => window.bench.save.money), 0);
  await pick(text);
  await Promise.all([q.waitForNavigation(), q.getByRole('button', { name: 'Yes, load the file' }).click()]);
  await q.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  assert.deepEqual(await q.evaluate(() => [window.bench.save.money, window.bench.save.cars, window.bench.save.goals]), [
    4321,
    ['bean', 'needle'],
    ['pizza1'],
  ]);
  // And it stays: what the old game knew was not written over it on the way out.
  await q.reload();
  await q.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  assert.equal(await q.evaluate(() => window.bench.save.money), 4321);
  await second.close();
});

await check('an old tab does not undo what happened in a new one', async () => {
  // Playwright says that every page has the focus; here the old one is in the background.
  await page.evaluate(() => {
    document.hasFocus = () => !!window.inFront;
  });
  const second = await page.context().newPage();
  await unpainted(second);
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
