// Plays Honk City without a person: a robot driver works for a while, then a pretend Thrustmaster
// T248 with a separate gear stick goes through the setup screen and drives off with it.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const out = process.argv[2];
const { page, errors, close } = await open({
  init: () => {
    // What a wheel looks like to a browser: pedals rest at 1, and an axis says 0 until it first moves.
    window.pads = [];
    navigator.getGamepads = () => window.pads;
    const pad = (id, axes, buttons) => ({ id, connected: true, mapping: '', axes: Array(axes).fill(0), buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })) });
    window.plugIn = () => { window.pads = [pad('Thrustmaster T248 (Vendor: 044f Product: b696)', 6, 25), null, pad('Shifter (Vendor: 044f Product: b68b)', 2, 14), null]; };
  },
});

const work = await page.evaluate(() => {
  const g = window.game, rounds = [];
  g.play();
  for (let round = 0; round < 12; round++) {
    const kind = round % 3 === 2 ? 'taxi' : 'pizza';
    g.job || g.startJob(kind);
    const start = g.time, money = g.save.money, stops = g.job.stops.length;
    let stuck = 0, bumps = 0, late = 0, back = 0;
    while (g.job && g.time - start < 400) {
      const i = g.job.index;
      window.run(0.5, back > 0 ? () => ({ brake: 1, steer: 0.6 }) : window.pilot);
      back -= 0.5;
      if (g.job && g.job.index === i && g.job.left === 0) late = 1;
      if (g.job && g.job.care < 1) bumps = 1;
      stuck = Math.abs(g.car.speed) < 0.5 && g.standing === 0 ? stuck + 0.5 : 0;
      if (stuck > 6) { back = 1.5; stuck = 0; }
    }
    rounds.push({ kind, stops, seconds: Math.round(g.time - start), earned: g.save.money - money, late, bumps, finished: !g.job });
  }
  return { rounds, stats: g.save.stats, goals: g.save.goals, money: g.save.money, dizzy: g.traffic.positions.filter((d) => d.waiting > 5).length };
});
console.table(work.rounds);
console.log(work.stats, work.goals.join(' '), 'money', work.money, 'stuck drivers', work.dizzy);
assert(work.rounds.every((r) => r.finished), 'every job can be finished');

const wheel = await page.evaluate(() => {
  const g = window.game, log = [];
  window.plugIn();
  const [w, , s] = window.pads;
  g.job = undefined; g.pause(); g.openSetup();
  const click = (text) => { const b = [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes(text)); if (!b) throw new Error('no button ' + text); b.click(); };
  const tick = (n = 5) => { for (let i = 0; i < n; i++) g.advance(1 / 60); };
  const slide = (i, ...values) => { for (const v of values) { const from = w.axes[i]; for (let k = 1; k <= 12; k++) { w.axes[i] = from + ((v - from) * k) / 12; tick(1); } } };
  const press = (p, i) => { p.buttons[i] = { pressed: true, value: 1 }; tick(); p.buttons[i] = { pressed: false, value: 0 }; tick(); };
  const ask = () => document.querySelector('.ask')?.textContent;
  tick(); click('Start setup'); tick();
  log.push(ask()); slide(0, -0.4);
  log.push(ask()); slide(0, 0.4); slide(0, 0);
  for (const axis of [5, 1, 4]) { log.push(ask()); w.axes[axis] = 0.98; tick(1); slide(axis, -1, 1); }
  for (const b of [0, 1, 2, 3, 4, 5, 7]) { log.push(ask()); press(s, b); }
  for (const b of [1, 0, 3, 4, 5, 6, 9]) { log.push(ask()); press(w, b); }
  log.push(ask());
  window.shoot = { log };
  return { log, axes: g.setup.bindings };
});
console.log(wheel.log.join(' | '));
if (out) await page.screenshot({ path: `${out}/wheel.png` });
const drive = await page.evaluate(() => {
  const g = window.game, [w, , s] = window.pads;
  [...document.querySelectorAll('.screen button')].find((e) => e.textContent.includes('save it')).click();
  g.play();
  const stick = (n) => s.buttons.forEach((_, i) => { s.buttons[i] = { pressed: i === n, value: Number(i === n) }; });
  const seen = [];
  g.car.place(-219.4, -200, 0);
  w.axes[5] = -1;
  for (const [b, t] of [[0, 1.8], [1, 2], [2, 2.5], [3, 3]]) { stick(b); window.run(t); seen.push([g.car.box.gear, Math.round(g.car.speed * 3.6)]); }
  w.axes[5] = 1; w.axes[1] = -1; window.run(4); w.axes[1] = 1;
  stick(-1); window.run(0.2); seen.push(['neutral', g.car.box.gear]);
  stick(7); w.axes[5] = -1; window.run(1.5); seen.push([g.car.box.gear, Math.round(g.car.speed * 3.6)]);
  g.save.gearMode = 'clutch'; g.settings(); stick(-1); window.run(0.2);
  stick(0); window.run(0.2); seen.push(['no clutch', g.car.box.gear]);
  w.axes[4] = -1; window.run(0.2); seen.push(['clutch', g.car.box.gear]);
  w.axes[4] = 1; w.axes[0] = 0.35; w.axes[5] = -1; window.run(0.4); seen.push(['steer', g.car.steer.toFixed(2)]);
  w.axes[5] = 1; w.axes[0] = 0;
  return { mode: g.save.gearMode, seen };
});
console.log(JSON.stringify(drive.seen));
const gears = drive.seen.map((s) => s[0]);
assert.deepEqual(gears.slice(0, 4), [1, 2, 3, 4]);
assert.equal(drive.seen[4][1], 0);
assert(drive.seen[5][0] === -1 && drive.seen[5][1] < -5, 'reverse drives backwards');
assert.equal(drive.seen[6][1], 0, 'no gear without the clutch');
assert.equal(drive.seen[7][1], 1);
assert(Number(drive.seen[8][1]) > 0.8);
assert.deepEqual(errors, []);
console.log('All good');
await close();
