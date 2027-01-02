// The things that happen on the way: police, crashes and repairs, bowling, sounds, and the pause that costs nothing.
import assert from 'node:assert/strict';
import { open, sameDice } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({ init: sameDice, paints: !!out || undefined });
const shot = (name) => out && page.screenshot({ path: `${out}/${name}.png` });
const say = (...a) => console.log(...a);

// Nobody is chased for driving fast. In a chase from the menu a fast car can shake them all off, and the task says so all the time.
const chase = await page.evaluate(() => {
  const bench = window.bench,
    log = { before: 0 };
  bench.play();
  bench.save.stats.pizzas = 1;
  bench.save.money = 50;
  bench.save.cars.push('rocket');
  bench.changeCar('rocket');
  bench.car.place(-219.4, -200, 0);
  for (let i = 0; i < 44; i++) {
    bench.run(0.25, () => ({ gas: 1 }), false);
    if (bench.police.cars.some((c) => c.visible)) log.before++;
  }
  log.kmh = Math.round(bench.save.stats.topSpeed);
  bench.car.place(-219.4, -200, 0);
  bench.callPolice();
  bench.run(2.5, () => ({ gas: 0.3 }));
  log.started = bench.police.active;
  log.task = document.querySelector('.job b').textContent;
  return log;
});
await shot('police');
Object.assign(
  chase,
  await page.evaluate(() => {
    const bench = window.bench,
      log = {},
      c = bench.car;
    // The same chance every time: otherwise the police sometimes push this driver into a corner it cannot get out of.
    const chance = Math.random;
    let n = 7;
    Math.random = () => {
      n = (n * 16807) % 2147483647;
      return n / 2147483647;
    };
    // Around the outside of the city, flat out and slower only for the corners.
    c.place(-219.4, -200, 0);
    let t = 0,
      far = 0,
      close = 999;
    const lap = () => {
      const way = Math.round(c.yaw / (Math.PI / 2)),
        k = ((way % 4) + 4) % 4,
        lane = 219.4;
      const [ax, az, ahead] = [
        [-lane, c.z + 24, 214 - c.z],
        [c.x + 24, lane, 214 - c.x],
        [lane, c.z - 24, 214 + c.z],
        [c.x - 24, -lane, 214 + c.x],
      ][k];
      let turn = Math.atan2(ax - c.x, az - c.z) - c.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const want = ahead < 18 ? 10 : ahead < 110 ? Math.sqrt(100 + (ahead - 18) * 14) : 60;
      if (ahead < 9) turn = 0.9;
      return {
        gas: c.speed < want ? 1 : 0,
        brake: c.speed > want + 2 ? 1 : 0,
        steer: Math.max(-1, Math.min(1, -turn * 2.4)),
      };
    };
    while (bench.save.stats.escapes === 0 && bench.police.active && t++ < 500) {
      if (bench.damage >= 1) bench.fix();
      window.bench.run(0.25, lap, false);
      if (bench.police.active) {
        far = Math.max(far, bench.police.nearest);
        close = Math.min(close, bench.police.nearest);
      }
    }
    log.escapes = bench.save.stats.escapes;
    log.after = t / 4;
    log.far = Math.round(far);
    log.close = Math.round(close);
    bench.police.stop();
    Math.random = chance;
    return log;
  }),
);
say('police', chase);
assert(chase.before === 0 && chase.kmh > 120, 'nobody comes because of the speed');
assert(chase.started && /★☆☆☆☆ 4:/.test(chase.task) && chase.escapes === 1, 'a fast car shakes them off');

// Ball in the stadium for one: cars of the computer fill the teams, a break stops the clock, and afterwards nothing of it is left.
const alone = await page.evaluate(async () => {
  const { bench } = window,
    log = {},
    press = (text) =>
      [...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes(text)).click(),
    ring = bench.game.jobs.startPoints.find((p) => p.icon === '⚽'),
    state = () => bench.together.match.state,
    drive = async (seconds, input) => {
      for (let t = 0; t < seconds; t += 0.25) {
        bench.run(0.25, input, false);
        // Words of the referee come by the clock.
        await new Promise((done) => setTimeout(done, 5));
      }
    };
  // Through the ring in front of it
  bench.place(ring.x + 30, ring.z, 0);
  bench.run(0.1, undefined, false);
  bench.place(ring.x, ring.z, Math.PI);
  await drive(3, () => ({ handbrake: true }));
  log.ring = document.querySelector('.screen h2')?.textContent;
  // Whoever has a job is asked first.
  bench.play();
  bench.game.jobs.start(bench.game.jobs.startPoints.find((p) => p.job).job);
  bench.pause();
  press('Games');
  press('Ball in the stadium');
  press('Start');
  log.asks = document.querySelector('.screen h2')?.textContent;
  log.still = !!bench.game.jobs.current;
  press('Stop it and play');
  await drive(1);
  // The way to the start takes real time.
  while (bench.rescuing) await new Promise((done) => setTimeout(done, 25));
  log.ready = [state()?.phase, state()?.players.length];
  await drive(6);
  const { ball } = bench.game,
    { x, z } = ball.state;
  log.run = state()?.phase;
  log.bots = bench.together.pins.length;
  await drive(20);
  // Nobody touches the pedals, and the others play all the same.
  log.played = Math.hypot(ball.state.x - x, ball.state.z - z) > 1 || ball.goals.some(Boolean);
  const total = state().total;
  bench.pause();
  await new Promise((done) => setTimeout(done, 400));
  log.waits = state().total === total;
  press('Stop the game');
  await drive(1);
  log.after = [state()?.phase, bench.together.pins.length, bench.playing];
  return log;
});
console.log('alone in the stadium', JSON.stringify(alone));
assert(/Ball in the stadium/.test(alone.ring ?? ''), 'the ring in front of the stadium leads to the ball');
assert(/^Stop “/.test(alone.asks ?? '') && alone.still, 'nobody loses a job without being asked');
assert(alone.ready[0] === 'ready' && alone.ready[1] === 1 && alone.run === 'run', 'one alone can play ball');
assert(alone.bots === 3 && alone.played, 'the computer fills both teams and plays');
assert(alone.waits, 'a break stops the game');
assert(!alone.after[0] && alone.after[1] === 0 && alone.after[2], 'afterwards nothing of it is left');

// The derby for one alone: the computer fills the arena, hits break cars, and nobody mends one in it.
const derby = await page.evaluate(async () => {
  const bench = window.bench,
    { player, together, save } = bench.game,
    { harm } = bench,
    log = {},
    press = (text) =>
      [...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes(text)).click(),
    drive = async (seconds, control) => {
      for (let t = 0; t < seconds; t += 0.25) {
        bench.run(0.25, control, false);
        // Words of the referee come by the clock.
        await new Promise((done) => setTimeout(done, 5));
      }
    },
    state = () => together.match.state,
    until = async (what, most, control) => {
      for (let t = 0; t < most && !what(); t += 0.25) await drive(0.25, control);
      return what();
    };
  bench.play();
  bench.pause();
  press('Games');
  press('Demolition derby');
  press('Start');
  await drive(1);
  // The way to the start takes real time.
  for (let i = 0; i < 100 && bench.rescuing; i++) await new Promise((done) => setTimeout(done, 50));
  log.runs = await until(() => state()?.phase === 'run', 12);
  log.bots = together.bots.cars.length;
  log.whole = player.damage;
  player.repair();
  harm.crash({ speed: 20, nx: 1, nz: 0, car: true });
  // A wall spares nobody from the next hit, and the gearbox is no reason to be out.
  harm.amount = harm.spared = 0;
  harm.crash({ speed: 7, nx: 0, nz: 1 });
  log.wall = player.damage;
  harm.crash({ speed: 20, nx: 1, nz: 0, car: true });
  log.hurt = player.damage;
  for (let i = 0; i < 12; i++) harm.wearGears();
  log.gears = player.damage === log.hurt;
  log.ball = bench.game.ball.mesh.visible;
  player.repair();
  await drive(1.5);
  log.mended = player.damage < log.hurt;
  log.offers = [...document.querySelectorAll('#hud button, .fix')].filter(
    (b) => /Fix|fix the car/.test(b.textContent) && b.getClientRects().length,
  ).length;
  // One of the others is nearly broken, and a small hit is the end of it.
  const [bot] = together.bots.bots;
  bot.damage = 0.99;
  bot.spared = 0;
  together.bots.hurt(bot, 15, 1, 0);
  log.out = await until(() => state().list.some(([who]) => who === bot.seat.id), 2);
  const { money } = save;
  harm.amount = 1;
  log.over = await until(() => state()?.phase === 'over' || !state(), 5);
  log.place = state()?.list.findIndex(([who]) => who === together.players.me) + 1;
  log.coins = save.money - money;
  log.gone = await until(() => !state(), 15);
  for (let i = 0; i < 100 && bench.rescuing; i++) await new Promise((done) => setTimeout(done, 50));
  await drive(1);
  log.after = [player.fights, player.damage, together.bots.cars.length];
  return log;
});
console.log('derby', JSON.stringify(derby));
assert(derby.runs && derby.bots === 5 && derby.whole === 0, 'the computer fills the arena up to six');
assert(derby.wall < 0.05 && derby.gears, 'walls do nearly nothing, and the gearbox nothing');
assert(!derby.ball, 'no ball in the arena');
assert(derby.hurt > 0.1 && derby.hurt < 0.6 && !derby.mended, 'a hit hurts, and nobody mends a car in the derby');
assert(derby.offers === 0, 'and nothing offers to mend it');
assert(derby.out, 'a broken car of the computer is out');
assert(
  derby.over && derby.place > 1 && derby.place < 7 && derby.coins > 0,
  'whoever is out gets a place, and coins for everybody who was beaten',
);
assert(
  derby.gone && !derby.after[0] && derby.after[1] === 0 && derby.after[2] === 0,
  'afterwards the car is whole and nobody else is there',
);

// A chase from the menu: rings and garage are closed, it can be won, lost and given up, and nobody jumps out of it.
const hunt = await page.evaluate(() => {
  const bench = window.bench,
    { save } = bench,
    log = {},
    choose = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text)),
    start = (minutes) => {
      bench.pause();
      choose('Games').click();
      choose('Police chase').click();
      choose(minutes).click();
    },
    title = () => document.querySelector('.job b').textContent;
  const { x, z } = bench.layout.garage.stop;
  bench.place(x, z, 0);
  bench.run(0.1, undefined, false);
  start('2 minutes');
  bench.run(2.5, undefined, false);
  log.garage = bench.playing;
  log.title = title();
  bench.pause();
  log.closed = choose('Cars').disabled;
  // And no game is a way out of it.
  choose('Games').click();
  choose('Race').click();
  log.games = document.querySelector('.screen [role=status]')?.textContent;
  choose('Back').click();
  choose('Back').click();
  choose('Map').click();
  log.hint = document.querySelector('.places p[role=status]')?.textContent;
  bench.play();
  // Stands still and is caught
  const { hunts, caught } = save.stats;
  let t = 0;
  while (bench.police.hunt && t++ < 400) bench.run(0.25, () => ({ handbrake: true }), false);
  log.caughtAfter = t / 4;
  log.lost = save.stats.hunts === hunts && save.stats.caught === caught + 1;
  // Stars and a clock that runs would be nonsense beside "Got you!". After "Found you!" the police leave at once, and then it says "Free driving" already.
  const card = document.querySelector('.job');
  log.told = card.classList.contains('hidden') || !/🚨/.test(card.textContent);
  // The police stay for a moment, and they stand in the ring of the garage.
  bench.run(6, () => ({ handbrake: true }), false);
  log.stopped = bench.playing && !bench.police.active;
  // A chase that ends in the ring of the garage: the car stands there, but did not come for it.
  bench.place(x + 60, z, 0);
  bench.run(0.1, undefined, false);
  start('5 minutes');
  bench.place(x, z, 0);
  bench.run(0.3, undefined, false);
  bench.pause();
  choose('Give up').click();
  bench.run(2, () => ({ handbrake: true }), false);
  log.stays = bench.playing;
  bench.play();
  // A ring that was chosen before leads nowhere during a chase.
  bench.pause();
  choose('Things to do').click();
  [...document.querySelectorAll('.task button')].at(-1).click();
  bench.run(0.5, undefined, false);
  const before = bench.path.length;
  start('5 minutes');
  bench.run(1, undefined, false);
  log.ways = [before > 1, bench.path.length];
  bench.pause();
  choose('Things to do').click();
  log.shows = document.querySelectorAll('.task button').length;
  bench.play();
  // Gives up
  bench.pause();
  choose('Give up').click();
  log.givenUp = !bench.police.active && bench.playing;
  // Is always somewhere else, and wins
  start('1 minute');
  const { money } = save;
  for (let i = 0; i < 62 && bench.police.hunt; i++) {
    bench.place(i % 8 < 4 ? 219 : -219, 100, 0, 12);
    bench.run(1, () => ({ gas: 0.4 }), false);
  }
  log.won = save.stats.hunts - hunts;
  log.paid = save.money - money;
  log.after = title();
  return log;
});
say('hunt', hunt);
assert(/chase has to end/.test(hunt.games ?? ''), 'no game begins in the middle of a chase');
assert(hunt.garage && hunt.closed && /^🚨 ★☆☆☆☆ 1:5/.test(hunt.title), 'everything is closed in a chase');
assert.match(hunt.hint, /^No jumping in a chase/);
assert(hunt.lost && hunt.caughtAfter < 60 && hunt.givenUp);
assert(hunt.told, 'the clock of the chase is gone when it is lost');
assert(hunt.stopped && hunt.stays, 'nobody is pulled into the garage after a chase');
assert(hunt.ways[0] && hunt.ways[1] === 0 && hunt.shows === 0, 'no way to a ring that is not there');
assert(hunt.won === 1 && hunt.paid >= 10 && !hunt.after.includes('★'));

// Pulls the car along a road at an even speed, so that every change comes from the police. It has to be the true speed: they
// go by it.
await page.evaluate(() => {
  const { bench } = window,
    road = (t) => bench.island.onWay('Lake Road', t);
  let long = 0;
  for (let k = 0; k < 1000; k++) {
    const a = road(k / 1000),
      b = road((k + 1) / 1000);
    long += Math.hypot(a.x - b.x, a.z - b.z);
  }
  window.pull = (i, speed) => {
    const t = 0.1 + (i * speed) / 60 / long,
      { x, z, yaw } = road(Math.min(t, 0.95));
    Object.assign(bench.car, { x, z, yaw, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed });
    bench.tick();
    return t < 0.95;
  };
});
// The police do not hang on the player as if on a rod: they fall back, come close and change sides.
const loose = await page.evaluate(() => {
  const { bench } = window;
  const back = [],
    side = [],
    RUNS = 4;
  // An officer has ideas, and some of them are bad. One run says little.
  for (let run = 0; run < RUNS; run++) {
    bench.police.stop();
    bench.stand(bench.island.onWay('Lake Road', 0.1), 12);
    bench.callPolice();
    for (let i = 0; i < 60 * 50 && window.pull(i, 12); i++) {
      const { x, z, yaw } = bench.car;
      const p = bench.police.cars[0];
      if (!p.visible || p.distance > 24) continue;
      const dx = p.x - x,
        dz = p.z - z;
      back.push(-(dx * Math.sin(yaw) + dz * Math.cos(yaw)));
      side.push(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    }
  }
  const range = (all) => {
    const s = [...all].sort((a, b) => a - b);
    return [0.05, 0.5, 0.95].map((q) => Number(s[Math.floor(s.length * q)]?.toFixed(1)));
  };
  bench.police.stop();
  return { near: back.length / 60 / RUNS, back: range(back), side: range(side) };
});
// Whoever does not shake them off is stopped while driving: no gas, nobody jumps into the garage, and they drive home.
const arrest = await page.evaluate(() => {
  const { bench } = window,
    log = { touches: 0, thrown: 0 },
    { stats } = bench.save,
    before = stats.caught;
  bench.save.money = 50;
  const p = bench.police.cars[0];
  let i = 0;
  // Three of them are around a slow car.
  bench.police.stop();
  // What happened before must not make a wreck of it now.
  bench.fix();
  bench.run(2, undefined, false);
  bench.save.money = 50;
  bench.stand(bench.island.onWay('Lake Road', 0.1), 6);
  bench.callPolice();
  window.pull(0, 6);
  window.pull(1, 6);
  for (const [n, c] of bench.police.cars.entries()) {
    const { x, z, yaw, y } = bench.island.onWay('Lake Road', 0.092 - n * 0.004);
    c.place(x, z, yaw, y);
    c.speed = 6;
    c.arrive();
    c.visible = true;
  }
  for (i = 2; !bench.police.arrest && window.pull(i, 6); i++) {
    if (p.distance < 3) log.touches++;
    if (bench.police.cars.some((c) => c.dizzy > 0)) log.thrown++;
  }
  // Neither the button nor the menu is a way out of their hands.
  bench.pause();
  [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Back to the road')).click();
  bench.play();
  log.stays = !bench.rescuing;
  log.after = Math.round(i / 60);
  log.caught = stats.caught - before;
  log.coins = bench.save.money;
  log.speed = [];
  for (let k = 0; k < 4; k++) {
    log.speed.push(Math.round(bench.car.speed));
    bench.run(0.7, () => ({ gas: 1 }), false);
  }
  bench.run(1.5, () => ({ gas: 0, handbrake: true }), false);
  log.over = !bench.police.active && !bench.police.arrest;
  log.home = p.visible;
  bench.run(10, () => ({ handbrake: true }), false);
  log.gone = !p.visible;
  bench.run(1.5, () => ({ gas: 1 }), false);
  log.drives = Math.round(bench.car.speed);
  log.damage = bench.damage;
  return log;
});
say('arrest', arrest);
assert(arrest.caught === 1 && arrest.coins === 50, 'the police catch a car that drives on');
assert(arrest.stays, 'nobody jumps out of their hands');
assert.equal(arrest.thrown, 0, 'the police do not bounce off');
assert(arrest.speed[0] > 3 && arrest.speed[2] < 3, 'the car is braked, and gas does not help');
assert(arrest.over && arrest.home && arrest.gone && arrest.drives > 4, 'they drive home, and the player drives on');
assert(arrest.damage < 0.6, 'they stop a car, they do not wreck it');

// Rings forgive, and say what is true.
const rings = await page.evaluate(() => {
  const { bench } = window,
    log = {},
    hold = () => ({ handbrake: true }),
    /** So many metres beside the middle of the ring at the next stop. */
    beside = (metres) => {
      const { x, z } = bench.job.stop.spot;
      bench.place(x + metres, z, Math.PI / 2);
    };
  bench.play();
  bench.startJob('fire');
  for (let i = 0; i < 5 && bench.job.stop.task !== 'hose'; i++) {
    beside(0);
    bench.run(1.2, hold, false);
  }
  beside(0);
  bench.run(1.2, hold, false);
  log.sprays = [bench.hoseOn, bench.firePower];
  log.says = document.querySelector('.job').textContent;
  // Out of it: the water stops, the fire does not go out by itself, and the ring drains where one sees it.
  beside(14);
  bench.run(0.1, hold, false);
  log.left = [bench.hoseOn, bench.firePower, bench.ringFill];
  log.saysOutside = document.querySelector('.job').textContent;
  bench.endJob();
  // Rolled a bit too far at the end of a job: backing up through the ring does not begin the same job again.
  const p = bench.layout.pizzeria.stop;
  bench.place(p.x, p.z, Math.PI / 2);
  bench.run(0.1, hold, false);
  bench.startJob('pizza');
  bench.place(p.x + 6, p.z, Math.PI / 2);
  bench.endJob();
  bench.run(0.2, hold, false);
  bench.place(p.x + 2, p.z, Math.PI / 2);
  bench.run(2, hold, false);
  log.again = bench.jobKind;
  bench.place(p.x + 20, p.z, Math.PI / 2);
  bench.run(0.2, hold, false);
  bench.place(p.x, p.z, Math.PI / 2);
  bench.run(1.5, hold, false);
  log.later = bench.jobKind;
  bench.endJob();
  return log;
});
say('rings', rings);
assert(rings.sprays[0] && rings.sprays[1] < 0.85 && /water is on/.test(rings.says), 'the hose works');
assert(!rings.left[0] && rings.left[1] > 0.55 && rings.left[2] > 0.2, 'nothing jumps when one rolls out of a ring');
assert(!/water is on/.test(rings.saysOutside), 'it says that the water is on, and it is not');
assert(rings.again !== 'pizza' && rings.later === 'pizza', 'only a new visit begins a job again');

// The water is no way out.
const wet = await page.evaluate(async () => {
  const { bench } = window,
    log = {},
    { stats } = bench.save,
    swim = async () => {
      const { x, z, yaw } = bench.island.onWay('Lake Road', 0.1);
      bench.stand({ x, z, yaw, y: bench.island.land.height(x, z) }, 12);
      return () => {
        // Off the beach of the city
        bench.place(330, 30, Math.PI / 2, 15);
        for (let i = 0; i < 60 * 8 && !bench.rescuing; i++) bench.tick();
      };
    };
  const waitForRoad = () =>
    new Promise((done) => {
      const look = () => (bench.rescuing ? setTimeout(look, 50) : done());
      look();
    });
  const { caught } = stats;
  const dive = await swim();
  bench.startHunt(5);
  bench.run(6, undefined, false);
  log.hunting = !!bench.police.hunt;
  dive();
  log.hunt = [bench.rescuing, !!bench.police.hunt, bench.police.active, stats.caught - caught];
  await waitForRoad();
  bench.police.stop();
  return log;
});
say('wet', wet);
assert.deepEqual(wet, { hunting: true, hunt: [true, false, false, 1] });

// Five stars: a helicopter, something on the road, flat tyres that mend themselves, and a chase without an end that pays what it has brought.
const stars = await page.evaluate(async () => {
  const { bench } = window,
    log = {},
    { police } = bench;
  // Straight through the city, where something can be put in the way.
  bench.place(68, -210, 0, 14);
  const { money } = bench.save;
  bench.startHunt(undefined, 300);
  for (let i = 0; i < 25 && !(police.helicopter.visible && police.block.there); i++) {
    bench.run(1, () => ({ gas: bench.car.speed < 14 ? 0.6 : 0 }), false);
    // So slowly nobody gets away from four cars, and this is not about that.
    police.caught = 0;
  }
  log.there = [police.level, police.helicopter.visible, bench.save.stats.topLevel];
  // Spikes right in front of the car
  const { x, y, z, yaw } = bench.car;
  police.block.clear();
  police.block.spikes.lay([x + Math.sin(yaw) * 9, y, z + Math.cos(yaw) * 9, yaw]);
  bench.car.vx = Math.sin(yaw) * 20;
  bench.car.vz = Math.cos(yaw) * 20;
  const holds = [];
  for (let i = 0; i < 60 * 2; i++) {
    bench.tick();
    holds.push(bench.car.hold);
  }
  log.flat = Math.min(...holds) < 1;
  bench.run(8, undefined, false);
  log.whole = bench.car.hold === 1;
  for (let i = 0; i < 60 * 60 && police.hunt; i++) bench.tick();
  log.caught = [!police.hunt, bench.save.money - money > 50, bench.save.stats.longestRun > 300];
  // It flies home, and nobody stays.
  bench.run(25, undefined, false);
  log.gone = !police.helicopter.visible;
  police.stop();
  return log;
});
say('stars', stars);
assert.deepEqual(stars, { there: [5, true, 5], flat: true, whole: true, caught: [true, true, true], gone: true });

// Drifting: points that grow, coins when it has ended well, nothing after a crash, and a medal on a course for it.
const drift = await page.evaluate(async () => {
  const { bench } = window,
    log = {},
    { save } = bench,
    // On the runway, where nothing stands in the way
    { runway } = bench.island,
    west = { x: runway.x - 180, z: runway.z },
    chip = () => document.querySelector('.toast.chain')?.textContent ?? '',
    // From side to side with the handbrake
    dance = (seconds) => {
      for (let t = 0, side = 1; t < seconds; t += 0.8, side = -side) {
        bench.run(0.35, () => ({ gas: 1, steer: side, handbrake: true }), false);
        bench.run(0.45, () => ({ gas: 1, steer: -side * 0.15 }), false);
      }
    };
  bench.changeCar('bean');
  const rest = () => bench.run(2.6, () => ({ gas: 0.2 }), false);
  bench.place(west.x, west.z, Math.PI / 2, 15);
  const { money } = save;
  dance(4.8);
  log.chip = /^🌀 \d+ × [2-5]$/.test(chip());
  rest();
  log.paid = save.money > money;
  log.gone = chip();
  log.best = save.stats.bestDrift > 250;
  // The same again, and into something before it is safe
  bench.place(west.x, west.z, Math.PI / 2, 15);
  const before = save.money;
  dance(3.2);
  bench.game.player.bumped.emit(6, false);
  bench.run(0.1, undefined, false);
  log.lost = [chip(), save.money - before];
  // On a course they count for the medal, and the robot takes it to the end.
  bench.startJob('race:slide-climb');
  const { job } = bench;
  job.points = 1600;
  for (let i = 0; i < 200 && bench.job === job; i++) {
    const { x, z, yaw } = job.stop.spot;
    bench.place(x, z, yaw ?? 0, 8);
    bench.run(0.2, undefined, false);
  }
  log.medal = [job.medal, save.medals['slide-climb'], save.points['slide-climb'] >= 1600];
  return log;
});
say('drift', drift);
assert.deepEqual(drift, {
  ...{ chip: true, paid: true, gone: '', best: true, lost: ['', 0], medal: [2, 2, true] },
});

// Rain: clouds first, then wet roads and a word about it; it is dry in the tunnel, a job gets its time back, and whoever stops the clock has the sun again.
const weather = await page.evaluate(async () => {
  const { bench } = window,
    log = {},
    { save } = bench,
    icon = () => document.querySelector('.clock span').textContent;
  bench.place(68, -200, 0);
  Object.assign(save, { day: 1, hour: 9, dayMode: 'passes' });
  bench.run(0.1, undefined, false);
  log.before = bench.weather.rain;
  for (; save.hour < 21 && bench.weather.rain < 0.95; save.hour += 0.1) bench.tick();
  bench.run(0.5, undefined, false);
  log.rain = [bench.weather.clouds > 0.9, bench.weather.rain > 0.9, icon(), /Rain/.test(document.body.textContent)];
  // Long enough on the road for the drops, the spray and the wipers to be drawn
  save.view = 'inside';
  bench.setWeather({ clouds: 1, rain: 1, wet: 1 });
  bench.run(1.5, () => ({ gas: 0.6 }));
  log.wipers = bench.game.player.mesh.cockpit.wet.group.visible;
  save.view = 'chase';
  // What has a roof over it stays dry, and the sea does not freeze.
  log.wet = [];
  const dry = (m) => 'STAYS_DRY' in (m.defines ?? {}),
    { cockpit, paint } = bench.game.player.mesh;
  // The wipers are on the other side of the glass.
  for (const part of cockpit.group.children.filter((o) => o !== cockpit.wet.group))
    part.traverse(({ material: m }) => {
      if (m?.isMeshStandardMaterial && m !== paint && !dry(m)) log.wet.push('cockpit');
    });
  log.seas = 0;
  bench.game.stage.scene.traverse(({ material: m }) => {
    if (!m?.customProgramCacheKey?.().startsWith('water-')) return;
    log.seas++;
    if (!dry(m)) log.wet.push(m.customProgramCacheKey());
  });
  log.seas = log.seas > 1;
  // From a mountain one looks down on the fog, and up there the sun shines.
  const sunAt = (place) => {
    bench.setWeather({ fog: 1 });
    bench.stand(place, 0);
    bench.run(1, undefined, false);
    bench.setHour(10);
    return [bench.car.y, bench.game.stage.light.light.g];
  };
  const [[low, grey], [high, bright]] = ['Lake Road', 'Muffin Pass'].map((name) =>
    sunAt(bench.island.onWay(name, 0.5)),
  );
  log.above = low < 45 && high > 85 && bright > grey * 2;
  const stop = (wet) => {
    bench.setWeather({ wet });
    bench.place(68, -200, 0, 20);
    bench.run(0.05, undefined, false);
    bench.run(6, () => ({ brake: bench.car.speed > 0.5 ? 1 : 0 }), false);
    return bench.car.z;
  };
  log.longer = stop(1) > stop(0) + 1;
  bench.setWeather({ ice: 1, iceUp: 1 });
  bench.startJob('pizza');
  const { job } = bench;
  bench.run(2, undefined, false);
  log.extra = job.extra > 0.5;
  bench.endJob();
  bench.setWeather();
  save.dayMode = 'day';
  bench.game.applySettings();
  bench.run(0.1, undefined, false);
  log.stopped = [bench.weather.rain, icon()];
  Object.assign(save, { day: 0, dayMode: 'passes' });
  bench.game.applySettings();
  return log;
});
say('weather', weather);
assert.deepEqual(weather, {
  ...{
    before: 0,
    rain: [true, true, '🌧️', true],
    wipers: true,
    wet: [],
    seas: true,
    above: true,
    longer: true,
    extra: true,
    stopped: [0, '☀️'],
  },
});

// The bus: people get in at one stop, and pay at the next one. And somebody who parks is not in their car.
const streets = await page.evaluate(() => {
  const { bench } = window,
    { save } = bench,
    log = {},
    stops = bench.layout.props.filter((p) => p.kind === 'shelter'),
    car = bench.spec.id,
    // Beside the kerb in front of the shelter, as a bus stands there
    at = (s) => bench.place(s.x + Math.sin(s.yaw) * 6.4, s.z + Math.cos(s.yaw) * 6.4, s.yaw + Math.PI / 2, 0);
  if (bench.job) bench.endJob();
  bench.changeCar('bus');
  const { money } = save,
    { riders } = save.stats;
  at(stops[0]);
  bench.run(8);
  log.in = save.money === money && save.stats.riders === riders;
  at(stops[3]);
  bench.run(3);
  const paid = save.stats.riders - riders;
  log.people = paid > 1 && save.money - money === paid * 4;
  // Without the bus nobody gets in.
  bench.changeCar('bean');
  at(stops[0]);
  bench.run(6);
  at(stops[3]);
  bench.run(3);
  log.onlyBus = save.stats.riders === riders + paid;
  const [d] = bench.traffic,
    // The middle of a street, far from the next crossing
    x = -36,
    z = 5.85;
  bench.place(x + 30, z - 9, -1.57, 0);
  Object.assign(d, { from: [2, 3], to: [3, 3], next: [4, 3], x, z, yaw: Math.PI / 2, speed: 0, corner: undefined });
  Object.assign(d, { spot: 36, parks: 0, aside: -2.45 });
  bench.run(10);
  const e = d.errand.at(d.errand.metres());
  log.walks = bench.walkers.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 0.7);
  log.stands = Math.hypot(d.x - x, d.z - z) < 0.3;
  const sits = () => d.mesh.interior.geometry.drawRange.count === Infinity;
  log.empty = !sits();
  bench.run(45);
  log.drives = d.parks === undefined && sits();
  bench.changeCar(car);
  return log;
});
say('streets', streets);
assert.deepEqual(streets, {
  in: true,
  people: true,
  onlyBus: true,
  walks: true,
  stands: true,
  empty: true,
  drives: true,
});

// Somebody who stops waits for the police: the car that overtook has to turn around, not vanish.
loose.jumps = await page.evaluate(() => {
  const { bench } = window;
  let jumps = 0;
  for (const ahead of [12, 16, 20, 24]) {
    const at = bench.island.onWay('Lake Road', 0.5);
    bench.stand(at);
    bench.callPolice();
    bench.tick();
    const p = bench.police.cars[0];
    p.place(at.x + Math.sin(at.yaw) * ahead, at.z + Math.cos(at.yaw) * ahead, at.yaw, at.y);
    for (let i = 0; i < 60 * 6 && bench.police.active; i++) {
      const { x, z } = p;
      bench.tick();
      if (p.visible && Math.hypot(p.x - x, p.z - z) > 5) jumps++;
    }
    bench.police.stop();
  }
  return jumps;
});
say('loose', loose);
assert.equal(loose.jumps, 0, 'the police do not vanish when somebody stops');
assert(loose.near > 15, 'the police stay close');
assert(loose.back[2] - loose.back[0] > 6 && loose.side[2] - loose.side[0] > 3, 'the police move around');

// People leap aside and land on their feet; whoever is bumped turns over. Nobody is ever in the ground.
const people = await page.evaluate(() => {
  const { bench } = window;
  const states = {};
  let deepest = 0,
    furthest = 0;
  const drive = (speed, aside, from) => {
    for (let n = 0; n < 12; n++) {
      const all = bench.walkers.filter((p) => p.state === 'walk');
      const p = all[(n * 7) % all.length];
      const yaw = n * 0.9;
      bench.car.place(
        p.x - Math.sin(yaw) * from + Math.cos(yaw) * aside,
        p.z - Math.cos(yaw) * from - Math.sin(yaw) * aside,
        yaw,
        p.floor + 0.1,
      );
      for (let i = 0; i < 60 * 3; i++) {
        if (i < 60) Object.assign(bench.car, { vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed });
        bench.tick();
        const now = bench.look(p.id);
        states[now.state] = (states[now.state] ?? 0) + 1;
        deepest = Math.max(deepest, now.under);
        furthest = Math.max(furthest, Math.hypot(now.x - p.x, now.z - p.z));
      }
    }
  };
  drive(14, 0.4, 14);
  // Suddenly there: nobody can jump that fast.
  drive(24, 0.2, 1.8);
  // The pavements of Tootopolis lie higher than the ground that wheels feel.
  let sunk = 0;
  for (const p of bench.walkers.filter((p) => p.state === 'walk' && Math.hypot(p.x - 930, p.z + 30) < 290)) {
    const yaw = p.id;
    bench.car.place(p.x - Math.sin(yaw) * 1.8, p.z - Math.cos(yaw) * 1.8, yaw, p.floor + 0.1);
    for (let i = 0; i < 60 * 2; i++) {
      if (i < 20) Object.assign(bench.car, { vx: Math.sin(yaw) * 14, vz: Math.cos(yaw) * 14 });
      bench.tick();
      const now = bench.look(p.id);
      // What lies under them there, and not where they stood before: beside a street one rolls a little downhill.
      sunk = Math.max(sunk, bench.pavement(now.x, now.z) - now.floor);
    }
  }
  return { states, deepest, furthest, sunk };
});
say('people', people);
assert(people.states.jump && people.states.stare && people.states.tumble && people.states.flat);
assert(people.sunk < 0.03, `${people.sunk.toFixed(2)} m in the pavement`);
assert(people.deepest < 0.12, `${people.deepest.toFixed(2)} m under the ground`);

// Gears without the clutch: first it crunches, after a while the gearbox gives up, and one button mends it.
const gears = await page.evaluate(() => {
  const { bench } = window;
  bench.changeCar('bean');
  bench.setGearMode('clutch');
  bench.stand(bench.island.onWay('Lake Road', 0.5), 12);
  let n = 0;
  const change = (clutch) => {
    n++;
    const stick = 1 + (n % 3);
    bench.run(0.1, () => ({ stick, clutch }), false);
  };
  for (let i = 0; i < 40; i++) change(1);
  const careful = bench.damage;
  n = 0;
  while (bench.damage < 1 && n < 30) change(0);
  const log = { careful, crunches: n };
  bench.clearToasts();
  bench.fix();
  bench.run(3, () => ({ stick: 0 }), false);
  log.after = bench.damage;
  // The button helps as soon as there is a warning, not only when it is too late.
  for (let i = 0; i < 5; i++) change(0);
  bench.tick();
  log.button = document.querySelector('.fix:not(.hidden)')?.textContent;
  bench.fix();
  bench.run(3, () => ({ stick: 0 }), false);
  for (let i = 0; i < 5; i++) change(0);
  log.mended = bench.damage === 0;
  bench.setGearMode('auto');
  return log;
});
// A broken car is mended at a walking pace, and it stands on its brakes meanwhile.
const mending = await page.evaluate(() => {
  const { bench } = window,
    { player } = bench.game,
    press = (speed) => {
      bench.place(-219.4, -150, 0, speed);
      bench.harm.amount = 0.5;
      player.repair();
      return bench.fixing;
    },
    log = { fast: press(40 / 3.6), said: document.querySelector('.toasts').textContent };
  bench.clearToasts();
  log.backwards = press(-38 / 3.6);
  log.slow = press(28 / 3.6);
  const from = bench.car.z;
  // The gas pedal is pressed all the time.
  bench.run(0.5, () => ({ gas: 1 }), false);
  log.half = bench.car.speed * 3.6;
  log.lights = bench.game.player.mesh.brakes.emissiveIntensity > 2;
  bench.run(0.8, () => ({ gas: 1 }), false);
  log.still = bench.fixing ? bench.car.speed * 3.6 : -1;
  log.metres = bench.car.z - from;
  bench.run(3, () => ({ gas: 0 }), false);
  log.whole = bench.damage === 0 && !bench.fixing;
  // Whoever brakes as well stops sooner.
  press(28 / 3.6);
  bench.run(0.5, () => ({ brake: 1 }), false);
  log.braked = bench.car.speed * 3.6;
  bench.run(3, () => ({ gas: 0 }), false);
  return log;
});
say('mending', mending);
assert(!mending.fast && /30 km/.test(mending.said), 'nobody mends a car at 40 km/h, and is told why');
assert(!mending.backwards, 'backwards neither');
assert(mending.lights, 'the brake lights are on');
assert(mending.braked > -2 && mending.braked < mending.half - 8, 'the brake pedal helps');
assert(mending.slow && mending.whole, 'below 30 km/h it is mended');
assert(
  mending.half < 20 && mending.still >= 0 && mending.still < 5 && mending.metres < 10,
  'the car brakes while it is being mended',
);
say('gears', gears);
assert(gears.careful === 0 && gears.crunches >= 6 && gears.crunches <= 9 && gears.after === 0);
assert(gears.button?.includes('Fix') && gears.mended, 'worn gears can be mended');

// Into a wall at full speed, again and again; then one button.
const crash = await page.evaluate(() => {
  const bench = window.bench,
    c = bench.car,
    log = { hits: [], before: bench.save.stats.repairs };
  bench.changeCar('bean');
  bench.police.stop();
  const b = bench.layout.buildings.find((b) => b.kind === 'pizzeria');
  let n = 0;
  while (bench.damage < 1 && n++ < 8) {
    c.place(b.x - 5, b.z + b.d / 2 + 14, Math.PI);
    c.vz = -21;
    window.bench.run(1.2, () => ({}));
    log.hits.push(Number(bench.damage.toFixed(2)));
  }
  log.dented = bench.dented;
  log.wreck = bench.wreck;
  log.button = document.querySelector('.fix').textContent;
  window.bench.run(1, () => ({ gas: 1 }));
  log.stands = Math.abs(c.speed) < 1.5;
  return log;
});
await shot('broken');
await page.evaluate(() => {
  const bench = window.bench;
  bench.save.view = 'inside';
  window.bench.run(0.2);
  window.bench.clearToasts();
});
await shot('broken-inside');
await page.keyboard.press('f');
Object.assign(
  crash,
  await page.evaluate(() => {
    const bench = window.bench;
    bench.save.view = 'behind';
    window.bench.run(1.6);
    const r = { damage: bench.damage, whole: !bench.dented, repairs: bench.save.stats.repairs };
    bench.car.place(-219.4, -100, 0);
    window.bench.run(2, () => ({ gas: 1 }));
    r.drives = bench.car.speed > 5;
    return r;
  }),
);
await shot('fixed');
say('crash', crash);
assert.deepEqual(crash.wreck.glass.sort(), ['back', 'front', 'left', 'right']);
assert(crash.wreck.wheel && crash.wreck.gone.length >= 4 && crash.wreck.loose.length >= 3, 'the car falls apart');
assert(
  crash.dented &&
    crash.stands &&
    crash.damage === 0 &&
    crash.whole &&
    crash.repairs === crash.before + 1 &&
    crash.drives,
);

// The other car gets dents as well, and is whole again when nobody is near.
const other = await page.evaluate(() => {
  const bench = window.bench,
    d = bench.traffic[0];
  bench.place(d.x + Math.sin(d.yaw) * 15, d.z + Math.cos(d.yaw) * 15, d.yaw + Math.PI, 20);
  bench.run(0.8, () => ({ gas: 1 }));
  const log = { dented: d.mesh.wreck !== undefined, mine: bench.damage > 0 };
  // To the other end of the city. The mirrored place would be too near for a car in the middle.
  const side = d.x < 0 ? 1 : -1;
  bench.place(side * 219.4, side * 100, 0);
  bench.run(0.2, undefined, false);
  log.whole = d.mesh.wreck === undefined;
  bench.fix();
  bench.run(1.6, undefined, false);
  return log;
});
say('traffic', other);
assert(other.dented && other.mine && other.whole);

// People walk around every car, whoever drives it: police, a thief, and the cars of friends from bumper to bumper.
const around = await page.evaluate(() => {
  const { bench } = window,
    { game } = bench,
    [police] = game.police.police.cars,
    { thief } = game.thief.thief.car ? game.thief : { thief: undefined },
    was = [police.visible, thief.car.visible],
    friend = bench.friend(),
    { x, y, z } = bench.car,
    at = (c) => game.neighbours.inTheWay.find((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.5);
  police.place(x + 12, z, 0, y);
  thief.car.place(x - 12, z, 0, y);
  police.visible = thief.car.visible = true;
  friend.show({ x, z: z + 15 });
  bench.game.together.before(0);
  const seen = [police, thief.car, { x, z: z + 15 }].map((c) => !!at(c)?.long);
  [police.visible, thief.car.visible] = was;
  friend.leave();
  return seen;
});
say('cars in the way of people', around);
assert.deepEqual(around, [true, true, true]);

// A bus is longer than its middle: its nose touches the car in front, its tail the one behind, and people jump in time.
// The step before may have ended in the water, and the way back to the road takes a moment of real time.
await page.waitForFunction(() => !window.bench.rescuing);
const long = await page.evaluate(() => {
  const bench = window.bench,
    log = {};
  for (const [name, side] of [
    ['nose', -1],
    ['tail', 1],
  ]) {
    // One that is alone, or the bus is pushed back by another one.
    const alone = (c) => bench.traffic.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 20),
      d = bench.traffic.find((c) => c.dizzy <= 0 && alone(c));
    bench.changeCar('bus');
    // Four metres between the middles, so only the end of the bus is in the other car.
    bench.place(d.x + Math.sin(d.yaw) * side * 4.4, d.z + Math.cos(d.yaw) * side * 4.4, d.yaw, 0);
    const before = Math.hypot(bench.car.x - d.x, bench.car.z - d.z);
    bench.run(0.1, undefined, false);
    log[name] = Math.hypot(bench.car.x - d.x, bench.car.z - d.z) - before;
  }
  // And it stops with its nose at a wall, not in it.
  const wall = bench.layout.buildings.find((b) => b.kind === 'shop' && b.facing === 0);
  bench.place(wall.x, wall.z + wall.d / 2 + 14, Math.PI, 6);
  bench.run(3, () => ({ gas: 0.4 }), false);
  log.wall = bench.car.z - bench.spec.length / 2 - (wall.z + wall.d / 2);
  bench.fix();
  bench.run(1.6, undefined, false);
  bench.changeCar('bean');
  return log;
});
say('long cars', long);
assert(long.nose > 0.3 && long.tail > 0.3 && long.wall > -0.15);

const pins = await page.evaluate(() => {
  const bench = window.bench,
    rolls = [];
  // The same ten pins, hit in the middle and at the side, slowly and fast.
  for (const car of ['bean', 'pickup', 'monster'])
    for (const v of [12, 20, 30])
      for (const off of [0, 0.6, 1.4, 2.6]) {
        if (bench.save.car !== car) {
          bench.changeCar(car);
        }
        const a = bench.layout.bowlingAlleys[0],
          before = bench.save.stats.pins;
        bench.resetPins();
        bench.car.place(a.x + off, a.z - 12, 0);
        bench.car.vz = v;
        window.bench.run(18 / v, () => ({ gas: 0.5 }), car === 'bean' && v === 20 && off === 0);
        window.bench.run(3.6, () => ({ brake: bench.car.speed > 1 ? 1 : 0 }), false);
        rolls.push([car, v, off, bench.save.stats.pins - before]);
      }
  return { rolls, strikes: bench.save.stats.strikes };
});
say('bowling', JSON.stringify(pins));
const down = pins.rolls.map((r) => r[3]);
assert(
  down.every((n) => n >= 1 && n <= 10) && down.includes(10) && down.filter((n) => n === 10).length < down.length * 0.8,
);

// Sounds need a real click first.
await page.mouse.click(600, 300);
await page.waitForFunction(() => window.bench.sounds.length >= 33, undefined, { timeout: 8000 }).catch(() => {});
const sounds = await page.evaluate(() => window.bench.sounds.length);
say('sounds ready', sounds);
assert.equal(sounds, 33, '32 sounds and the engine');

// What the review of the wrecks found. The sound has to run for some of it.
const details = await page.evaluate(() => {
  const bench = window.bench,
    c = bench.car,
    log = {},
    road = (speed, id) => {
      bench.endJob();
      if (id) bench.changeCar(id);
      bench.police.stop();
      bench.place(-219.4, -200, 0, speed);
    },
    wall = bench.layout.buildings.find((b) => b.kind === 'shop' && b.facing === 0),
    crash = (speed) => {
      bench.place(wall.x, wall.z + wall.d / 2 + 7, Math.PI, speed);
      bench.run(1.2, undefined, false);
    };
  // A car that is mended while it drives can still brake.
  road(0, 'bean');
  crash(13);
  road(25);
  bench.fix();
  bench.run(1, () => ({ brake: 1 }), false);
  log.brakes = c.speed;
  // A light bump at the back leaves the windows of the doors alone; a broken car has no whole one.
  bench.run(2, undefined, false);
  bench.changeCar('icecream');
  crash(10);
  log.lightGlass = bench.wreck.glass;
  for (let i = 0; i < 6 && bench.damage < 1; i++) crash(20);
  log.brokenGlass = bench.wreck.glass;
  // The brake does not drive a broken car backwards.
  bench.run(2, () => ({ brake: 1 }), false);
  log.creeps = Math.abs(c.speed);
  // Only a bumper that reaches the road scratches along it.
  for (const id of ['pickup', 'monster']) {
    road(0, id);
    for (let i = 0; i < 9 && !bench.wreck?.loose.includes('bumperFront'); i++) crash(id === 'monster' ? 16 : 12);
    road(15);
    bench.run(0.5, () => ({ gas: 0.5 }), false);
    log[id] = [bench.wreck.loose.filter((p) => p.startsWith('bumper')).length, bench.scraping];
  }
  // Backwards the engine works as well.
  road(0, 'bean');
  bench.run(1.5, () => ({ brake: 1 }), false);
  log.backwards = [c.speed, bench.engineRev];
  // A piece of another car starts at that car, and is gone when the car is.
  const before = bench.looseThings.length,
    // A car in traffic that was hit on the way keeps its pieces on the road, as it should.
    dented = () => [...bench.traffic, ...bench.countryTraffic].filter((d) => d.mesh.wreck).length,
    dentedBefore = dented();
  bench.place(100, -147, 1.57);
  bench.startJob('thief');
  bench.run(0.3, undefined, false);
  const t = bench.thief,
    known = bench.looseThings.length;
  log.signs = [bench.signHeight];
  bench.place(t.x + Math.sin(t.yaw) * 6, t.z + Math.cos(t.yaw) * 6, t.yaw + Math.PI, 30);
  for (let i = 0; i < 40 && bench.looseThings.length === known; i++) bench.tick();
  const pieces = bench.looseThings.slice(known);
  log.pieces = pieces.length;
  log.farAway = pieces.filter(
    (p) => Math.hypot(p.x - t.x, p.z - t.z) > 8 && Math.hypot(p.x - c.x, p.z - c.z) > 8,
  ).length;
  bench.endJob();
  bench.changeCar('bean');
  bench.startJob('pizza');
  bench.run(0.1, undefined, false);
  log.signs.push(bench.signHeight);
  bench.endJob();
  bench.tick();
  log.left = bench.looseThings.length - before;
  log.others = dented() - dentedBefore;
  return log;
});
say('details', JSON.stringify(details));
assert(details.brakes < 14, 'brakes while it is mended');
assert.deepEqual(details.lightGlass.includes('left') || details.lightGlass.includes('right'), false);
assert(['left', 'right', 'front'].every((s) => details.brokenGlass.includes(s)));
assert(details.creeps < 0.5);
assert(details.pickup[0] > 0 && details.pickup[1] > 0.02 && details.monster[0] > 0 && details.monster[1] < 0.01);
assert(details.backwards[0] < -2 && details.backwards[1] > 0.3);
// The sign of the thief is right over the roof of a car, all others are painted on the road.
assert(details.signs[0] > 3 && details.signs[0] < 5 && details.signs[1] === 0, 'height of the signs');
assert(details.pieces > 0 && details.farAway === 0);
assert(details.left === 0 || details.others > 0, 'the pieces are gone when the car is');

// In the menu nothing is calculated or drawn, until somebody drives on.
const rest = await page.evaluate(async () => {
  const bench = window.bench,
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  bench.changeCar('bean');
  bench.unfreeze();
  const count = async (ms) => {
    const a = bench.render.frames,
      t = bench.time;
    await wait(ms);
    return [bench.render.frames - a, Number((bench.time - t).toFixed(2))];
  };
  // Until ten pictures have come. How long that takes says nothing about the game when other tests run beside this one.
  const first = bench.render.frames;
  for (let i = 0; i < 300 && bench.render.frames - first <= 10; i++) await wait(50);
  const log = { driving: [bench.render.frames - first] };
  const { sound } = bench.game;
  bench.pause();
  await wait(300);
  // Quiet at once, but not switched off: in Safari it takes long until the sound comes back from that.
  log.quiet = [sound.out.gain.value, bench.audioState];
  bench.play();
  await wait(50);
  log.back = [sound.out.gain.value > 0, bench.audioState];
  // Somebody who stays away for longer pays nothing.
  sound.offAfter = 100;
  bench.pause();
  await wait(400);
  log.paused = await count(1500);
  log.audio = bench.audioState;
  const saved = JSON.parse(localStorage.getItem('honk-city')).stats.repairs;
  log.saved = saved > 0 && saved === bench.save.stats.repairs;
  return log;
});
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowUp');
rest.keys = await page.evaluate(() => [
  window.bench.audioState,
  document.querySelector('.focus')?.textContent,
  window.bench.loopAwake,
]);
await shot('menu');
await page.keyboard.press('Enter');
rest.again = await page.evaluate(async () => {
  const bench = window.bench,
    a = bench.render.frames;
  for (let i = 0; i < 300 && (bench.render.frames - a <= 10 || bench.audioState !== 'running'); i++)
    await new Promise((r) => setTimeout(r, 50));
  return [bench.playing, bench.render.frames - a, bench.audioState];
});
say('pause', JSON.stringify(rest));
assert(
  rest.quiet[0] === 0 && rest.quiet[1] === 'running' && rest.back[0] && rest.back[1] === 'running',
  `the sound in the menu: ${JSON.stringify([rest.quiet, rest.back])}`,
);
assert(
  rest.driving[0] > 10 && rest.paused[0] === 0 && rest.paused[1] === 0 && rest.audio === 'suspended' && rest.saved,
);
assert(
  rest.keys[0] === 'suspended' &&
    rest.keys[2] === false &&
    rest.again[0] &&
    rest.again[1] > 10 &&
    rest.again[2] === 'running',
);
// The news after an update: once for somebody who has played before, never for a new player.
await page.addInitScript(() => {
  const next = sessionStorage.getItem('save-before-loading');
  if (next === null) return;
  sessionStorage.removeItem('save-before-loading');
  localStorage.clear();
  if (next) localStorage.setItem('honk-city', next);
});
const visit = async (save) => {
  if (save !== undefined) await page.evaluate((s) => sessionStorage.setItem('save-before-loading', s), save);
  await page.reload();
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  return page.locator('.screen h1, .screen h2').first().textContent();
};
const press = async (key) => {
  await page.keyboard.press(key);
  await page.evaluate(() => window.bench.tick());
};
assert.equal(await visit(''), 'HonkCity', 'a new player sees the title');
assert.match(await visit('{"version":1,"money":12}'), /What’s new/, 'an old player sees the news');
await shot('news');
await press('ArrowRight');
await press('ArrowRight');
await press('Enter');
const older = await page.evaluate(async () => (await import('/src/rules/releases.ts')).RELEASES[1].version);
assert.equal(await page.locator('.screen .btn.on').textContent(), older, 'older news with the keys only');
await press('Escape');
assert.match(await page.locator('.screen h1').textContent(), /Honk/, 'the title comes after the news');
await shot('news-title');
assert.equal(await visit(), 'HonkCity', 'the news comes only once');
await page.evaluate(() => {
  window.bench.play();
  window.bench.tick();
  window.bench.pause();
});
await page.getByText('Settings').click();
await page.getByText('What’s new').click();
assert.match(await page.locator('.screen h2').textContent(), /What’s new/, 'the settings have the news too');
await shot('news-menu');
say('news good');
assert.deepEqual(errors, []);
console.log('All good');
await close();
