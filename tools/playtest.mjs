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
  paints: !!out || undefined,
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
      trouble = [],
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
        // The ring of the garage is open during a job, too. Who backs into it in a jam is in the shop, and has to drive out again.
        if (!bench.playing && document.querySelector('.screen')?.textContent.startsWith('Greasy Garage')) bench.play();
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
      let where = '';
      if (bench.job) {
        // Rare, and hard to find afterwards: where does it stand?
        const { x, z, speed } = bench.car,
          { spot, task } = bench.job.stop,
          round = (...all) => all.map((v) => Number(v.toFixed(1))).join(' ');
        where = `car ${round(x, z, speed)}, ${task} ${round(spot.x, spot.z)}, in the ring ${round(bench.standing)}`;
        trouble.push(bench.trouble);
        bench.endJob();
      }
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
        ...(where && { where }),
      });
    }
    return {
      rounds,
      trouble,
      stats: bench.save.stats,
      goals: bench.save.goals,
      money: bench.save.money,
      medals: bench.save.medals,
      dizzy: bench.traffic.filter((d) => d.waiting > 5).length,
    };
  }, part);
  console.table(work.rounds);
  if (work.trouble.length) console.log('trouble', JSON.stringify(work.trouble));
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
  for (const b of [1, 0, 3, 4, 5, 6, 8, 9, 13, 10, 11, 12]) {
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
  for (let i = 0; i < 12; i++) click('Skip');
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
// Only one thing is changed: the horn gets the button of the camera, and everything else stays.
const one = await page.evaluate(() => {
  const { bench } = window,
    w = window.pads[0];
  const click = (text) =>
    [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes(text)).click();
  const row = (name) =>
    [...document.querySelectorAll('.controls button')].find((e) => e.textContent.startsWith(`${name}:`)).textContent;
  // Nobody presses a pedal.
  w.axes[1] = 0;
  click('It works, save it');
  bench.openWheelSetup();
  click('Change one thing');
  const set = (name, i) => {
    click(`${name}:`);
    bench.tick();
    w.buttons[i] = { pressed: true, value: 1 };
    bench.tick();
    w.buttons[i] = { pressed: false, value: 0 };
    bench.tick();
  };
  set('Camera', 7);
  const camera = row('Camera');
  set('Horn', 7);
  const note = document.querySelector('#note').textContent;
  click('Gas:');
  click('Leave it as it was');
  w.buttons[7] = { pressed: true, value: 1 };
  bench.tick();
  const lit = [...document.querySelectorAll('.controls .lit')].map((e) => e.textContent);
  w.buttons[7] = { pressed: false, value: 0 };
  // With the keyboard: one more Enter must not delete what was only looked at.
  const kept = structuredClone(bench.save.bindings);
  const gear = [...document.querySelectorAll('.controls button')].find((e) => e.textContent.startsWith('Gear 2:'));
  gear.focus();
  gear.click();
  bench.tick();
  const chosen = document.activeElement.textContent;
  click('Leave it as it was');
  // Somebody buys a gear stick later: it works at once.
  for (const name of ['Gear 1', 'Gear 2', 'Gear 3', 'Gear 4', 'Gear 5', 'Gear 6', 'Reverse']) {
    click(`${name}:`);
    click('Use nothing for this');
  }
  bench.save.gearMode = 'auto';
  set('Gear 1', 9);
  const mode = bench.save.gearMode;
  bench.save.bindings = kept;
  return {
    camera,
    note,
    lit,
    chosen,
    mode,
    after: ['Horn', 'Camera', 'Gas', 'Brake'].map(row),
    saved: bench.save.bindings.actions,
  };
});
console.log(JSON.stringify(one));
if (out) await page.screenshot({ path: `${out}/one-thing.png` });
assert.equal(one.camera, 'Camera: button 7');
assert.match(one.note, /Camera had it before/);
assert.deepEqual(one.lit, ['Horn: button 7']);
assert.equal(one.chosen, 'Leave it as it was');
assert.equal(one.mode, 'stick', 'a new gear stick is used');
assert.deepEqual(one.after, ['Horn: button 7', 'Camera: nothing', 'Gas: slider 1', 'Brake: slider 1']);
assert.equal(one.saved.horn.index, 7);

assert.deepEqual(errors, []);
console.log('All good');
await close();
