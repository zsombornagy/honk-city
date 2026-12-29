// Plays Honk City without a person: a robot driver works for a while, then a pretend Thrustmaster
// T248 with a separate gear stick goes through the setup screen and drives off with it.
import assert from 'node:assert/strict';
// `npm run playtest` runs its parts at the same time, each in its own browser:
// node tools/playtest.mjs [folder for pictures] [1 | 2 | 3 | wheel]
import { open, runParts } from './browser.mjs';

const [out = '', part] = process.argv.slice(2);
if (!part) {
  const good = await runParts(process.argv[1], ['1', '2', '3', 'wheel'], { args: (p) => [out, p] });
  process.exit(good ? 0 : 1);
}
const { page, errors, close } = await open({
  init: () => {
    // What a wheel looks like to a browser: pedals rest at 1, and an axis says 0 until it first moves.
    window.pads = [];
    navigator.getGamepads = () => window.pads;
    const pad = (id, axes, buttons) => ({
      id,
      connected: true,
      mapping: '',
      axes: Array(axes).fill(0),
      buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })),
    });
    window.plugIn = () => {
      window.pads = [
        pad('Thrustmaster T248 (Vendor: 044f Product: b696)', 6, 25),
        null,
        pad('Shifter (Vendor: 044f Product: b68b)', 2, 14),
        null,
      ];
    };
  },
});

if (part !== 'wheel') {
  const work = await page.evaluate(async (part) => {
    const bench = window.bench,
      rounds = [];
    bench.play();
    const plan = {
      1: ['pizza', 'taxi', 'fire', 'bus', 'thief', 'race:block'],
      2: ['ambulance', 'ducks', 'race:zigzag', 'pizza', 'taxi', 'thief'],
      3: ['race:tour', 'pizza', 'pizza', 'taxi', 'taxi', 'taxi', 'thief'],
    }[part];
    // The thief is the only one who may get away, about once in thirty times. Then there is another try.
    let tries = 0;
    for (let n = 0; n < plan.length; n++) {
      const kind = plan[n];
      if (bench.job) throw new Error('still busy with ' + bench.jobKind);
      bench.startJob(kind);
      const start = bench.time,
        money = bench.save.money,
        stops = bench.job.stops.length;
      // The shortest way between two stops: nobody wants to drive just a few metres.
      let from = { x: bench.car.x, z: bench.car.z },
        shortest = Infinity;
      for (const s of bench.job.stops) {
        shortest = Math.min(shortest, Math.hypot(s.spot.x - from.x, s.spot.z - from.z));
        from = s.spot;
      }
      let fixes = 0,
        stuck = 0,
        bumps = 0,
        late = 0,
        back = 0;
      while (bench.job && bench.time - start < 400) {
        const i = bench.job.index;
        // A rescue from the water fades the screen, in real time.
        await new Promise((next) => setTimeout(next));
        while (bench.rescuing) await new Promise((next) => setTimeout(next, 50));
        if (bench.damage >= 1 && !bench.fixing) {
          bench.fix();
          fixes++;
        }
        window.bench.run(
          0.5,
          back > 0
            ? () => ({ brake: 1, steer: 0.6 })
            : bench.jobKind === 'thief'
              ? window.bench.hunter
              : window.bench.autopilot,
          false,
        );
        back -= 0.5;
        if (bench.job && bench.job.index === i && bench.job.left === 0) late = 1;
        if (bench.job && bench.job.care < 1) bumps = 1;
        stuck = Math.abs(bench.car.speed) < 0.5 && bench.standing === 0 ? stuck + 0.5 : 0;
        if (stuck > 6) {
          back = 1.5;
          stuck = 0;
        }
      }
      const finished = !bench.job && bench.save.money > money;
      if (kind === 'thief' && !finished && !bench.job && ++tries < 3) {
        n--;
        continue;
      }
      rounds.push({
        kind,
        stops,
        seconds: Math.round(bench.time - start),
        earned: bench.save.money - money,
        late,
        bumps,
        fixes,
        shortest: Math.round(shortest),
        finished,
      });
    }
    return {
      rounds,
      stats: bench.save.stats,
      goals: bench.save.goals,
      money: bench.save.money,
      medals: bench.save.medals,
      dizzy: bench.traffic.filter((d) => d.waiting > 5).length,
    };
  }, part);
  console.table(work.rounds);
  console.log(
    work.stats,
    work.goals.join(' '),
    'money',
    work.money,
    'medals',
    work.medals,
    'stuck drivers',
    work.dizzy,
  );
  assert(
    work.rounds.every((r) => r.finished),
    'every job can be finished',
  );
  assert.deepEqual(errors, []);
  console.log('All good');
  await close();
  process.exit(0);
}

const wheel = await page.evaluate(() => {
  const bench = window.bench,
    log = [];
  window.plugIn();
  const [w, , s] = window.pads;
  bench.play();
  bench.pause();
  bench.openWheelSetup();
  const click = (text) => {
    const b = [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes(text));
    if (!b) throw new Error('no button ' + text);
    b.click();
  };
  const tick = (n = 5) => {
    for (let i = 0; i < n; i++) bench.tick();
  };
  const slide = (i, ...values) => {
    for (const v of values) {
      const from = w.axes[i];
      for (let k = 1; k <= 12; k++) {
        w.axes[i] = from + ((v - from) * k) / 12;
        tick(1);
      }
    }
  };
  const press = (p, i) => {
    p.buttons[i] = { pressed: true, value: 1 };
    tick();
    p.buttons[i] = { pressed: false, value: 0 };
    tick();
  };
  const ask = () => document.querySelector('.ask')?.textContent;
  tick();
  click('Start setup');
  tick();
  log.push(ask());
  slide(0, -0.4);
  log.push(ask());
  slide(0, 0.4);
  slide(0, 0);
  for (const axis of [5, 1, 4]) {
    log.push(ask());
    w.axes[axis] = 0.98;
    tick(1);
    slide(axis, -1, 1);
    // A pedal has to stay up for a moment.
    tick(20);
  }
  for (const b of [0, 1, 2, 3, 4, 5, 7]) {
    log.push(ask());
    press(s, b);
  }
  for (const b of [1, 0, 3, 4, 5, 6, 8, 9]) {
    log.push(ask());
    press(w, b);
  }
  log.push(ask());
  window.shoot = { log };
  return { log };
});
console.log(wheel.log.join(' | '));
if (out) await page.screenshot({ path: `${out}/wheel.png` });
const drive = await page.evaluate(() => {
  const bench = window.bench,
    [w, , s] = window.pads;
  [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes('save it')).click();
  bench.play();
  const stick = (n) =>
    s.buttons.forEach((_, i) => {
      s.buttons[i] = { pressed: i === n, value: Number(i === n) };
    });
  const seen = [];
  bench.car.place(-219.4, -200, 0);
  w.axes[5] = -1;
  for (const [b, t] of [
    [0, 1.8],
    [1, 2],
    [2, 2.5],
    [3, 3],
  ]) {
    stick(b);
    window.bench.run(t);
    seen.push([bench.car.gearbox.gear, Math.round(bench.car.speed * 3.6)]);
  }
  w.axes[5] = 1;
  w.axes[1] = -1;
  window.bench.run(4);
  w.axes[1] = 1;
  stick(-1);
  window.bench.run(0.2);
  seen.push(['neutral', bench.car.gearbox.gear]);
  stick(7);
  w.axes[5] = -1;
  window.bench.run(1.5);
  seen.push([bench.car.gearbox.gear, Math.round(bench.car.speed * 3.6)]);
  bench.setGearMode('clutch');
  stick(-1);
  window.bench.run(0.2);
  stick(0);
  window.bench.run(0.2);
  seen.push(['no clutch', bench.car.gearbox.gear]);
  w.axes[4] = -1;
  window.bench.run(0.2);
  seen.push(['clutch', bench.car.gearbox.gear]);
  w.axes[4] = 1;
  w.axes[0] = 0.35;
  w.axes[5] = -1;
  window.bench.run(0.4);
  seen.push(['steer', bench.car.steer.toFixed(2)]);
  w.axes[5] = 1;
  w.axes[0] = 0;
  return { mode: bench.save.gearMode, seen };
});
console.log(JSON.stringify(drive.seen));
const gears = drive.seen.map((s) => s[0]);
assert.deepEqual(gears.slice(0, 4), [1, 2, 3, 4]);
assert.equal(drive.seen[4][1], 0);
assert(drive.seen[5][0] === -1 && drive.seen[5][1] < -5, 'reverse drives backwards');
assert.equal(drive.seen[6][1], 0, 'no gear without the clutch');
assert.equal(drive.seen[7][1], 1);
assert(Number(drive.seen[8][1]) > 0.8);
// The same wheel without its driver: gas and brake pull one axis to two sides. The rest is skipped.
const shared = await page.evaluate(() => {
  const bench = window.bench;
  const click = (text) =>
    [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes(text)).click();
  const w = window.pads[0];
  const slide = (i, ...values) => {
    for (const v of values) {
      const from = w.axes[i];
      for (let k = 1; k <= 12; k++) {
        w.axes[i] = from + ((v - from) * k) / 12;
        bench.tick();
      }
    }
  };
  const said = [];
  const ask = () => said.push(document.querySelector('.ask').textContent);
  bench.pause();
  bench.openWheelSetup();
  click('Start setup');
  w.axes.fill(0);
  slide(0, -0.4, 0.4, 0);
  ask();
  slide(1, -1, 0);
  for (let i = 0; i < 20; i++) bench.tick();
  ask();
  slide(1, 1, 0);
  ask();
  click('I have no clutch');
  click('No gear stick');
  for (let i = 0; i < 8; i++) click('Skip');
  const tried = [-1, 0, 1].map((v) => {
    w.axes[1] = v;
    bench.tick();
    return document.querySelector('#try').textContent;
  });
  return { said, tried };
});
console.log(shared.said.join(' | '), shared.tried.join(' | '));
assert.match(shared.said[2], /clutch/);
assert.deepEqual(
  shared.tried.map((t) => t.match(/gas.*?%.*?brake \d+%/)[0]),
  ['gas 100% · brake 0%', 'gas 0% · brake 0%', 'gas 0% · brake 100%'],
);
assert.deepEqual(errors, []);
console.log('All good');
await close();
