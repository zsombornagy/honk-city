/**
 * Plays on the map of a real place: opens its file in the menu as a player does, then a robot drives the jobs and the
 * races there. `node tools/place.mjs` uses a village that does not exist; `node tools/place.mjs maps/some.json` any other.
 */
import { readFileSync } from 'node:fs';
import { village } from '../tests/fixtures/village.ts';
import { open, runParts } from './browser.mjs';

const PARTS = ['menus', 'work', 'races', 'tabs'];
const part = PARTS.find((p) => process.argv.includes(p)),
  own = process.argv.slice(2).find((a) => a.endsWith('.json')),
  text = own ? readFileSync(own, 'utf8') : JSON.stringify(village()),
  { name } = JSON.parse(text);
if (!part) {
  // Two at a time: more would only wait for each other.
  const args = (p) => (own ? [p, own] : [p]);
  process.exit((await runParts(process.argv[1], PARTS, { atOnce: 2, args })) ? 0 : 1);
}
let failed = false;
const check = (what, good, seen) => {
  console.log(good ? 'good   ' : 'WRONG  ', what, good ? '' : JSON.stringify(seen));
  failed ||= !good;
};
const file = (content, called = 'map.json') => ({
  name: called,
  mimeType: 'application/json',
  buffer: Buffer.from(content),
});
const ready = (page) =>
  page.waitForFunction(() => window.bench && !document.querySelector('#loading'), undefined, { timeout: 120_000 });
/** Presses a button that loads the page again, and waits until the game is there. */
async function travel(page, button) {
  await page.evaluate(() => {
    window.old = true;
  });
  await button.click();
  await page.waitForFunction(() => !window.old, undefined, { timeout: 30_000 });
  await ready(page);
}

/** Two tabs share the chosen map and the files. A second copy of the module in one page is a second tab: it has a memory of its own. */
async function twoTabs() {
  const { page, close } = await open();
  const result = await page.evaluate(async (text) => {
    const first = JSON.parse(text),
      // Three files of the same map, and another map.
      [old, one, two] = [0, 1, 2].map((n) => ({ ...first, id: 'x', buildings: first.buildings.slice(n) })),
      other = { ...first, id: 'y' },
      read = (map) => new File([JSON.stringify(map)], 'map.json'),
      long = (map) => map && first.buildings.length - map.buildings.length,
      seen = {};
    let n = 0;
    /** Everything as new: `old` has worked, and `one` has replaced it and is being loaded by the tab `a`. */
    const begin = async () => {
      const [a, b] = await Promise.all([1, 2].map(() => import(`/src/rules/maps.ts?tab=${n++}`)));
      for (const map of await a.knownMaps()) await a.removeMap(map);
      await a.addMap(read(old));
      a.chooseMap('x');
      await a.chosenMap();
      await a.keepMap();
      await a.addMap(read(one));
      await a.chosenMap();
      return [a, b];
    };
    {
      const [a, b] = await begin();
      await b.addMap(read(other));
      b.chooseMap('y');
      await a.giveUpMap(new Error('no room'));
      seen.chosen = localStorage.getItem('honk-city-map');
      b.chooseMap('x');
      seen.mended = long(await b.chosenMap());
    }
    {
      const [a, b] = await begin();
      await b.addMap(read(two));
      await a.keepMap();
      await b.chosenMap();
      await b.giveUpMap(new Error('no room'));
      b.chooseMap('x');
      seen.safe = long(await b.chosenMap());
    }
    {
      const [a, b] = await begin();
      await b.addMap(read(two));
      await a.giveUpMap(new Error('no room'));
      b.chooseMap('x');
      seen.newest = long(await b.chosenMap());
    }
    {
      const [a, b] = await begin();
      await b.addMap(read(two));
      b.chooseMap('x');
      await a.giveUpMap(new Error('no room'));
      seen.still = localStorage.getItem('honk-city-map');
    }
    {
      // The list is open in one tab, and the other one adds a newer file with the same name and as many houses.
      const [a, b] = await begin(),
        mine = (await a.knownMaps()).find((m) => m.id === 'x');
      await new Promise((done) => setTimeout(done, 5));
      await b.addMap(read(one));
      seen.stale = [await a.removeMap(mine), (await b.knownMaps()).length];
      seen.fresh = [await a.removeMap((await a.knownMaps())[0]), (await b.knownMaps()).length];
    }
    {
      const { id } = await (await begin())[0].addMap(read({ ...other, map: 'a note of somebody' }));
      seen.listed = (await (await import(`/src/rules/maps.ts?tab=${n++}`)).knownMaps()).some((m) => m.id === id);
    }
    return seen;
  }, text);
  check('a map that fails does not take away the one that another tab has chosen', result.chosen === 'y', result);
  check('and its own older file is back', result.mended === 0, result);
  check('a map that works does not throw away what the file of another tab still needs', result.safe === 0, result);
  check('a map that fails does not throw away a newer file', result.newest === 2, result);
  check('nor the choice of that newer file', result.still === 'x', result);
  check('removing a map leaves a newer file of another tab alone', `${result.stale}` === 'false,1', result);
  check('and removes what is on the list now', `${result.fresh}` === 'true,0', result);
  check('a map with a word of its own in the file is still in the list', result.listed, result);
  await close();
}

/** A new browser in which the map is opened from the menu. */
async function visit(steps) {
  const { page, errors, close } = await open();
  // For the check without 3D.
  await page.addInitScript(() => {
    if (!localStorage.getItem('no-3d')) return;
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
      return kind.startsWith('webgl') ? null : real.call(this, kind, ...more);
    };
  });
  await page.evaluate(() => bench.unfreeze());
  await page.getByRole('button', { name: '🌍 Maps' }).click();
  await page.locator('input[type=file]').setInputFiles(file(text));
  await page.getByText(`${name} is here`).waitFor();
  await travel(page, page.locator('.task', { hasText: name }).getByRole('button', { name: 'Drive there' }));
  await page.evaluate(async () => {
    window.plan = await import('/src/world/plan/index.ts');
    window.put = (x, z, yaw = 0) => {
      bench.car.place(x, z, yaw, plan.land.height(x, z) + 0.3);
      bench.run(0.3, undefined, false);
    };
    bench.play();
    bench.save.dayMode = 'day';
  });
  await steps(page, errors);
  check('no errors in the browser', errors.length === 0, errors.slice(0, 3));
  await close();
}

const drive = (ids, most) => async (page) => {
  for (const id of ids) {
    const once = () =>
      page.evaluate(
        ([id, most]) => {
          const all = bench.jobIds.filter((j) => j.startsWith(id));
          if (!all.length) return undefined;
          bench.startJob(all[0]);
          const start = bench.job.definition.startsAt(bench.layout);
          bench.endJob();
          put(start.x, start.z, start.yaw);
          bench.startJob(all[0]);
          const { job } = bench,
            // Through gates like a racer, to doors like a careful driver, and after the thief like a hunter
            robot = id === 'thief' ? bench.hunter : job.stop.task === 'through' ? bench.racer(0.85) : bench.autopilot;
          let seconds = 0,
            still = 0;
          while (bench.job === job && seconds < most) {
            bench.run(1, robot, false);
            seconds++;
            // With the nose against a wall: back up and turn, as everybody does.
            still = Math.abs(bench.car.speed) < 0.5 && !bench.standing && id !== 'thief' ? still + 1 : 0;
            if (still > 4) {
              const turned = -(robot(bench).steer ?? 0) || 0.6;
              bench.run(1.8, () => ({ brake: 1, gas: 0, steer: turned }), false);
              still = 0;
            }
            if (bench.damage > 0.9) bench.fix();
          }
          const { x, z } = bench.car;
          return {
            done: job.done,
            stop: job.index,
            stops: job.stops.length,
            seconds,
            medal: job.medal,
            metres: Math.round(job.length),
            at: [x, z],
          };
        },
        [id, most],
      );
    let r = await once();
    // Whether a thief is caught is also a matter of luck.
    for (let more = 0; more < 2 && r && !r.done && id === 'thief'; more++) r = await once();
    if (!r) continue;
    check(`${id}: ${r.metres} m in ${r.seconds} s${r.medal ? `, medal ${r.medal}` : ''}`, r.done, r);
    await page.evaluate(() => bench.job && bench.endJob());
  }
};

const menus = async (page) => {
  const start = await page.evaluate(() => [plan.MAP_NAME, plan.HONK_CITY, bench.car.y > 1, !!bench.job]);
  check('the game begins there, and not in the middle of a job', String(start) === `${name},false,true,false`, start);

  const found = await page.evaluate(() => {
    for (const p of plan.PLACES) put(p.arrive.x, p.arrive.z, p.arrive.yaw);
    for (const p of plan.PLACES) {
      const { x, z } = plan.NETWORK.nearest(p).at;
      put(x, z);
      if (bench.job) bench.endJob();
    }
    for (const { x, z } of plan.ISLAND_STARS) put(x, z);
    const { save } = bench,
      there = save.elsewhere[plan.MAP_ID];
    return {
      places: [there.found.length, plan.PLACES.length],
      stars: [there.stars.length, plan.ISLAND_STARS.length],
      city: [save.found.length, save.stars.length],
    };
  });
  check('every place can be found', found.places[0] === found.places[1], found);
  check('every star can be taken', found.stars[0] === found.stars[1], found);
  check('they do not count for Honk City', String(found.city) === '0,0', found);

  const swim = await page.evaluate(async () => {
    const { south } = plan.WORLD,
      splashes = bench.save.stats.splashes;
    bench.car.place(0, south + 40, 0, 0);
    bench.run(2, undefined, false);
    await new Promise((done) => setTimeout(done, 700));
    const { d } = plan.NETWORK.nearest(bench.car);
    return [bench.save.stats.splashes - splashes, d < 5, bench.car.y > 1];
  });
  check('somebody in the sea comes back to a road', String(swim) === '1,true,true', swim);

  const night = await page.evaluate(() => {
    const { x, z, yaw } = bench.layout.start;
    put(x, z, yaw);
    bench.callPolice();
    bench.setHour(23);
    bench.run(1);
    const chased = bench.police.cars.filter((c) => c.visible).length;
    bench.police.stop();
    bench.startHunt(1);
    bench.run(6, undefined, false);
    const hunted = bench.police.cars.filter((c) => c.visible).length;
    bench.police.stop();
    return [chased > 0, hunted > 0, bench.countryTraffic.length > 0, bench.people.length > 10];
  });
  check('police, traffic and people are there', night.every(Boolean), night);

  await page.evaluate(() => {
    bench.pause();
    bench.unfreeze();
  });
  await page.getByRole('button', { name: '🗺️ Map' }).click();
  await page.getByRole('button', { name: '🌍 Other maps' }).click();
  await page.getByText('You are here').waitFor();
  for (const [content, says] of [
    ['{}', 'This is not a map for this game.'],
    ['no json', 'This is not a map for this game.'],
    [JSON.stringify({ ...JSON.parse(text), version: 9 }), 'This map is for a newer game.'],
    [JSON.stringify({ ...JSON.parse(text), roads: [] }), 'The map has no roads.'],
  ]) {
    await page.locator('input[type=file]').setInputFiles(file(content));
    await page.locator('p[role=status]', { hasText: says }).waitFor({ timeout: 5000 });
  }
  check('wrong files are refused with a reason', true);

  await travel(page, page.locator('.task', { hasText: 'Honk City' }).getByRole('button', { name: 'Drive there' }));
  const home = await page.evaluate(async () => {
    const plan = await import('/src/world/plan/index.ts');
    return [plan.HONK_CITY, bench.save.stars.length, Object.keys(bench.save.elsewhere).length];
  });
  check('back in Honk City, and the progress is kept', String(home) === 'true,0,1', home);

  // Two villages with the same name: whoever has just opened the second one goes there.
  await page.evaluate(() => bench.unfreeze());
  // A large file takes a while. Whoever drives again by then is not pulled back into the menu, whatever comes of the file.
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise((done) => {
        window.goOn = done;
      });
      return read.call(this);
    };
    window.readAtOnce = () => {
      File.prototype.text = read;
    };
  });
  for (const [what, content] of [
    ['good', text],
    ['broken', '{}'],
  ]) {
    await page.getByRole('button', { name: '🌍 Maps' }).click();
    await page.locator('input[type=file]').setInputFiles(file(content));
    await page.waitForFunction(() => window.goOn);
    await page.getByRole('button', { name: 'Back' }).click();
    const screens = await page.evaluate(async () => {
      bench.play();
      window.goOn();
      window.goOn = undefined;
      await new Promise((done) => setTimeout(done, 600));
      const open = document.querySelectorAll('.screen').length;
      bench.showTitle();
      return open;
    });
    check(`a ${what} map file that is ready too late does not stop the drive`, screens === 0, screens);
  }
  await page.evaluate(() => window.readAtOnce());

  await page.getByRole('button', { name: '🌍 Maps' }).click();
  const twin = JSON.parse(text);
  twin.id = 'zz-twin';
  twin.buildings = twin.buildings.slice(0, -1);
  await page.locator('input[type=file]').setInputFiles(file(JSON.stringify(twin)));
  await page.getByText(`${name} is here`).waitFor();
  const labels = await page.locator('.task', { hasText: name }).allTextContents();
  check('two maps with the same name look different', new Set(labels).size === 2, labels);
  await travel(page, { click: () => page.keyboard.press('Enter') });
  const where = () => page.evaluate(async () => (await import('/src/world/plan/index.ts')).MAP_ID);
  check('and Enter leads to the one that was opened', (await where()) === 'zz-twin', await where());

  // A newer file of the map that is played now, but nothing can be built from it.
  await page.evaluate(() => {
    bench.unfreeze();
    bench.save.elsewhere['zz-twin'] = { stars: [77], medals: {}, times: {}, found: [] };
    bench.play();
    bench.pause();
  });
  const roads = twin.roads.length;
  const replace = async (map) => {
    await page.locator('input[type=file]').setInputFiles(file(JSON.stringify(map)));
    await page.getByText(`${name} is here`).waitFor();
  };
  await page.getByRole('button', { name: '🗺️ Map' }).click();
  await page.getByRole('button', { name: '🌍 Other maps' }).click();
  await replace({ ...twin, buildings: twin.buildings.slice(0, 1) });
  // Twice, because the second one must not take the place of the good one.
  await replace({ ...twin, buildings: twin.buildings.slice(0, 2) });
  await page.evaluate(() => {
    window.old = true;
  });
  await page.getByRole('button', { name: 'Load it again' }).click();
  await page.getByText('The one you had before is back').waitFor({ timeout: 60_000 });
  await ready(page);
  await page.evaluate(() => bench.unfreeze());
  await page.getByRole('button', { name: '🌍 Maps' }).click();
  const twinRow = page.locator('.task', { hasText: `${roads} roads and ${twin.buildings.length} buildings` });
  await travel(page, twinRow.getByRole('button', { name: 'Drive there' }));
  const kept = await page.evaluate(() => bench.save.elsewhere['zz-twin'].stars);
  check(
    'a broken new file does not destroy the map that worked',
    (await where()) === 'zz-twin' && kept[0] === 77,
    kept,
  );

  // Without 3D nothing can start, and that is not the fault of the map.
  await page.evaluate(() => {
    bench.unfreeze();
    localStorage.setItem('no-3d', '1');
    location.reload();
  });
  await page.getByText('cannot draw 3D').waitFor({ timeout: 60_000 });
  const chosen = await page.evaluate(() => {
    localStorage.removeItem('no-3d');
    return localStorage.getItem('honk-city-map');
  });
  check('a browser without 3D does not blame the map', chosen === 'zz-twin', chosen);
  await page.reload();
  await ready(page);

  // A good one takes its place, and then the old one is not needed any more.
  await page.evaluate(() => {
    bench.unfreeze();
    bench.play();
    bench.pause();
  });
  await page.getByRole('button', { name: '🗺️ Map' }).click();
  await page.getByRole('button', { name: '🌍 Other maps' }).click();
  await replace({ ...twin, buildings: twin.buildings.slice(0, -1) });
  await travel(page, page.getByRole('button', { name: 'Load it again' }));
  const left = await page.evaluate(
    () =>
      new Promise((done) => {
        const ask = indexedDB.open('honk-city');
        ask.onsuccess = () => {
          const all = ask.result.transaction('maps').objectStore('maps').getAllKeys();
          all.onsuccess = () => {
            ask.result.close();
            done(all.result);
          };
        };
      }),
  );
  check('a good new file takes its place', (await where()) === 'zz-twin' && !left.includes('zz-twin~before'), left);
  await page.evaluate(() => {
    bench.unfreeze();
    bench.play();
    bench.pause();
  });
  await page.getByRole('button', { name: '🗺️ Map' }).click();
  await page.getByRole('button', { name: '🌍 Other maps' }).click();
  await travel(page, page.locator('.task', { hasText: 'Honk City' }).getByRole('button', { name: 'Drive there' }));

  // A map that is good as a file but cannot be played: it has no room for a house.
  await page.evaluate(() => bench.unfreeze());
  const flat = JSON.parse(text);
  flat.id = 'empty';
  flat.name = 'Empty Place';
  flat.buildings = flat.buildings.slice(0, 1);
  await page.getByRole('button', { name: '🌍 Maps' }).click();
  await page.locator('input[type=file]').setInputFiles(file(JSON.stringify(flat)));
  await page.getByText('Empty Place is here').waitFor();
  await page.evaluate(() => {
    window.old = true;
  });
  await page.locator('.task', { hasText: 'Empty Place' }).getByRole('button', { name: 'Drive there' }).click();
  await page.getByText('The map could not be opened').waitFor({ timeout: 60_000 });
  await ready(page);
  check(
    'a map that cannot be played leads back to Honk City',
    await page.evaluate(async () => (await import('/src/world/plan/index.ts')).HONK_CITY),
  );
  await page.evaluate(() => bench.unfreeze());
  await page.getByRole('button', { name: '🌍 Maps' }).click();
  const row = page.locator('.task', { hasText: 'Empty Place' });
  await row.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove it' }).click();
  await page.getByText('Open a map file').waitFor();
  check('a map can be removed', (await row.count()) === 0);
};

const everything = async (page, errors) => {
  await menus(page);
  // The broken map is told in the console as well, on purpose.
  const real = errors.filter((e) => !/There is no room|creating WebGL context/.test(e));
  errors.length = 0;
  errors.push(...real);
};
if (part === 'tabs') await twoTabs();
else
  await visit(
    {
      menus: everything,
      work: drive(['pizza', 'taxi', 'fire', 'bus', 'ambulance'], 600),
      races: drive(['ducks', 'thief', 'race:near', 'race:middle', 'race:far'], 1500),
    }[part],
  );
process.exit(failed ? 1 : 0);
