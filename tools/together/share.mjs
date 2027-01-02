import assert from 'node:assert/strict';
import { apart, check, pair, stand, until, wait } from './computers.mjs';

/** One world for all: traffic, train, time of day. */
export default async function share() {
  const [a, b] = await pair();
  const cars = (c) =>
    c.ask(() => ({
      city: window.bench.traffic.map(({ x, z }) => ({ x, z })),
      country: window.bench.everyCountryCar.map((d) => (d.parked ? undefined : { x: d.x, z: d.z })),
      train: window.bench.train.pose.s,
      hour: window.bench.hour,
    }));
  /** Both at once, and how far apart the same cars are, the worst one last. */
  const compare = async () => {
    const [p, q] = await Promise.all([cars(a), cars(b)]),
      far = (one, two) =>
        one.map((c, i) => (c && two[i] ? apart(c, two[i]) : c || two[i] ? 99 : 0)).sort((x, y) => x - y);
    return { city: far(p.city, q.city), country: far(p.country, q.country), p, q };
  };
  await check('both see the same traffic in the city', async () => {
    await wait(2.5);
    const { city } = await compare();
    assert.ok(city.at(-1) < 3, `one car is ${city.at(-1).toFixed(1)} m apart`);
    return `the worst of ${city.length} is ${city.at(-1).toFixed(2)} m apart`;
  });
  await check('on the island there is traffic around both of them, and it is the same', async () => {
    await stand(a, 'Cabbage Road', 100);
    await b.ask(() => {
      const { x, y, z, yaw } = window.bench.island.places.at(-1).arrive;
      window.bench.stand({ x, y, z, yaw });
    });
    let seen;
    // They come one after the other, each where nobody looks.
    await until(
      'cars around both of them',
      async () => {
        const { p } = await compare(),
          people = await Promise.all([a.me(), b.me()]);
        seen = people.map((m) => p.country.filter((c) => c && apart(c, m) < 420).length);
        return seen[0] >= 2 && seen[1] >= 1;
      },
      25,
    );
    const { country } = await compare();
    // One may have appeared or gone a moment ago.
    assert.ok(country.at(-2) < 4, `cars are ${country.at(-2).toFixed(1)} m apart`);
    return `${seen.join(' and ')} cars`;
  });
  await check('both are in the same rain, although one has played for more days than the other', async () => {
    // Whoever leads has the sky of everybody: the second day, with rain some time before the evening.
    const at = await a.ask(() => {
      const { world } = window.bench.together;
      Object.assign(world, { day: 1, hour: 9 });
      for (; world.hour < 20 && window.bench.weather.rain < 0.9; world.hour += 0.2)
        window.bench.game.weather.read(world);
      return world.hour;
    });
    const sees = (c) =>
      c.ask(() => [window.bench.weather.rain > 0.7, window.bench.game.ground.slippery(0, 0, 0)?.wet > 0.2]);
    await until('rain on both', async () => [...(await sees(a)), ...(await sees(b))].every(Boolean), 5);
    return `at ${at.toFixed(1)} o'clock`;
  });
  await check('the train and the time of day are the same', async () => {
    const { p, q } = await compare();
    assert.ok(Math.abs(p.train - q.train) < 3, `the train is ${Math.abs(p.train - q.train).toFixed(1)} m apart`);
    assert.ok(Math.abs(p.hour - q.hour) < 0.02, `${p.hour} and ${q.hour}`);
  });
  await check('when the referee opens a menu, it goes on driving the traffic of everybody', async () => {
    const before = await cars(b);
    await a.ask(() => window.bench.pause());
    await wait(2);
    const moved = (await cars(b)).city.filter((c, i) => apart(c, before.city[i]) > 5).length;
    assert.ok(moved > 8, `only ${moved} cars moved`);
    assert.ok((await a.see()).leads);
    await a.ask(() => window.bench.play());
  });
  await check('when the referee is stuck, the traffic of the other one goes on', async () => {
    await a.ask(() => {
      window.stuck = true;
    });
    await until('the other one leads', async () => (await b.see()).leads);
    const before = await cars(b);
    await wait(2);
    const after = await cars(b),
      moved = after.city.filter((c, i) => apart(c, before.city[i]) > 5).length;
    assert.ok(moved > 8, `only ${moved} cars moved`);
    await a.ask(() => {
      window.stuck = false;
    });
    await until('the referee leads again', async () => !(await b.see()).leads && (await a.see()).leads);
    await wait(0.6);
    const { city } = await compare(),
      jumped = (await cars(b)).city.filter((c, i) => apart(c, after.city[i]) > 40).length;
    assert.ok(city.at(-2) < 3, `${city.at(-2).toFixed(1)} m apart`);
    assert.equal(jumped, 0);
  });
  await check('a car that the guest hits slides away on both screens', async () => {
    const spot = await b.ask(() => {
      const { bench } = window,
        i = bench.traffic.findIndex((d) => d.dizzy <= 0 && d.speed > 3),
        d = bench.traffic[i];
      bench.place(
        d.x - Math.cos(d.yaw) * 5,
        d.z + Math.sin(d.yaw) * 5,
        Math.atan2(Math.cos(d.yaw), -Math.sin(d.yaw)),
        17,
      );
      return i;
    });
    await until('it slides here', () => b.ask((i) => window.bench.traffic[i].dizzy > 0, spot), 3);
    await until('and there', () => a.ask((i) => window.bench.traffic[i].dizzy > 0, spot), 2);
    await wait(2.5);
    const { city } = await compare();
    assert.ok(city.at(-1) < 4, `${city.at(-1).toFixed(1)} m apart afterwards`);
  });
  await check('the police of one player are seen, heard and rammed by the other', async () => {
    await a.ask(() => window.bench.place(-30, 0, 0));
    await b.ask(() => window.bench.place(-30, 25, 0));
    await b.ask(() => window.bench.callPolice());
    await until('a police car', async () => (await a.see()).police.length > 0);
    await until('it is close, and it howls', async () => (await a.see()).siren < 60, 12);
    const [seen, real] = await Promise.all([
      a.see(),
      b.ask(() => window.bench.police.cars.filter((c) => c.visible).map(({ x, z }) => ({ x, z }))),
    ]);
    assert.ok(apart(seen.police[0], real[0]) < 3, `${apart(seen.police[0], real[0]).toFixed(1)} m apart`);
    assert.equal(await a.ask(() => window.bench.police.active), false);
    await a.ask(() => {
      const { bench } = window,
        [c] = bench.together.inspect().police;
      bench.place(c.x + 5, c.z, -Math.PI / 2, 24);
    });
    await until('it slides', () => b.ask(() => window.bench.police.cars.some((c) => c.dizzy > 0)), 3);
    await b.ask(() => window.bench.police.stop());
    await until('all gone', async () => (await a.see()).police.length === 0);
  });
  await check('one drives the train, the other one sees that and cannot get in', async () => {
    await b.ask(() => window.bench.boardTrain(2));
    await b.ask(() => {
      window.drive = { gas: 1, brake: 0, handbrake: false };
    });
    await wait(3);
    const { p, q } = await compare();
    assert.ok(Math.abs(p.train - q.train) < 3, `${Math.abs(p.train - q.train).toFixed(1)} m apart`);
    assert.equal((await a.see()).others[0].ride, 'train');
    assert.ok(await a.ask(() => window.bench.together.trainDriver));
    return `at ${await a.ask(() => window.bench.train.pose.speed.toFixed(0))} m/s`;
  });
}
