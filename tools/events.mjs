// The things that happen on the way: police, crashes and repairs, bowling, sounds, and the pause that costs nothing.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
const out = process.argv[2];
const { page, errors, close } = await open();
const shot = (name) => out && page.screenshot({ path: `${out}/${name}.png` });
const say = (...a) => console.log(...a);

// Speeding brings the police; standing still ends it with a fine, driving off ends it with a reward.
const chase = await page.evaluate(() => {
  const g = window.game, log = {};
  g.play(); g.save.stats.pizzas = 1; g.save.money = 50; g.save.car = 'rocket'; g.save.cars.push('rocket'); g.host.changeCar();
  g.car.place(-219.4, -200, 0);
  window.run(3, () => ({ gas: 0.35 })); log.slow = g.police.active;
  g.car.place(-219.4, -200, 0);
  let t = 0; while (!g.police.active && t++ < 40) window.run(0.25, () => ({ gas: 1 }));
  log.started = g.police.active; log.kmh = Math.round(g.car.speed * 3.6);
  window.run(2.5, () => ({ gas: 0.3 }));
  return log;
});
await shot('police');
Object.assign(chase, await page.evaluate(() => {
  const g = window.game, log = {}, c = g.car, money = g.save.money;
  let t = 0; while (g.police.active && t++ < 160) window.run(0.25, () => ({ brake: c.speed > 0.5 ? 1 : 0, handbrake: true }), false);
  log.caught = g.save.stats.caught; log.fine = money - g.save.money; log.caughtAfter = t / 4;
  return log;
}));
Object.assign(chase, await page.evaluate(() => {
  const g = window.game, log = {}, c = g.car;
  window.run(9, () => ({ handbrake: true }));
  // Around the outside of the city, flat out and slower only for the corners.
  c.place(-219.4, -200, 0);
  let t = 0, far = 0, close = 999; const seen = [];
  const lap = (g) => {
    const way = Math.round(c.yaw / (Math.PI / 2)), k = ((way % 4) + 4) % 4, lane = 219.4;
    const [ax, az, ahead] = [[-lane, c.z + 24, 214 - c.z], [c.x + 24, lane, 214 - c.x], [lane, c.z - 24, 214 + c.z], [c.x - 24, -lane, 214 + c.x]][k];
    let turn = Math.atan2(ax - c.x, az - c.z) - c.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const want = ahead < 18 ? 10 : ahead < 110 ? Math.sqrt(100 + (ahead - 18) * 14) : 60;
    if (ahead < 9) turn = 0.9;
    return { gas: c.speed < want ? 1 : 0, brake: c.speed > want + 2 ? 1 : 0, steer: Math.max(-1, Math.min(1, -turn * 2.4)) };
  };
  while (g.save.stats.escapes === 0 && t++ < 500) { if (g.damage >= 1) g.fix(); window.run(0.25, lap, false); if (g.police.active) { far = Math.max(far, g.police.nearest); close = Math.min(close, g.police.nearest); } }
  log.escapes = g.save.stats.escapes; log.after = t / 4; log.far = Math.round(far); log.close = Math.round(close); log.caughtAgain = g.save.stats.caught - 1; log.kmhMax = Math.round(g.save.stats.topSpeed);
  g.police.stop();
  return log;
}));
say('police', chase);
assert(!chase.slow && chase.started && chase.caught === 1 && chase.fine === 10 && chase.escapes === 1);

// Into a wall at full speed, again and again; then one button.
const crash = await page.evaluate(() => {
  const g = window.game, c = g.car, log = { hits: [] };
  g.save.car = 'bean'; g.host.changeCar(); g.police.stop();
  const shell = g.mesh.body.children[0], geo = shell.geometry;
  const b = g.layout.buildings.find((b) => b.kind === 'pizzeria');
  let n = 0;
  while (g.damage < 1 && n++ < 8) {
    c.place(b.x - 5, b.z + b.d / 2 + 14, Math.PI); c.vz = -21;
    window.run(1.2, () => ({}));
    log.hits.push(Number(g.damage.toFixed(2)));
  }
  log.dented = shell.geometry !== geo;
  log.button = document.querySelector('.fix').textContent;
  window.run(1, () => ({ gas: 1 })); log.stands = Math.abs(c.speed) < 1.5;
  return log;
});
await shot('broken');
await page.evaluate(() => { const g = window.game; g.save.view = 'inside'; window.run(0.2); document.querySelectorAll('.toast').forEach((t) => t.remove()); });
await shot('broken-inside');
await page.keyboard.press('f');
Object.assign(crash, await page.evaluate(() => {
  const g = window.game; g.save.view = 'behind';
  window.run(1.6);
  const r = { damage: g.damage, whole: !g.mesh.dents.any, repairs: g.save.stats.repairs };
  g.car.place(-219.4, -100, 0); window.run(2, () => ({ gas: 1 })); r.drives = g.car.speed > 5;
  return r;
}));
await shot('fixed');
say('crash', crash);
assert(crash.dented && crash.stands && crash.damage === 0 && crash.whole && crash.repairs === 1 && crash.drives);

const pins = await page.evaluate(() => {
  const g = window.game, rolls = [];
  // The same ten pins, hit in the middle and at the side, slowly and fast.
  for (const car of ['bean', 'pickup', 'monster']) for (const v of [12, 20, 30]) for (const off of [0, 0.6, 1.4, 2.6]) {
    if (g.save.car !== car) { g.save.car = car; g.host.changeCar(); }
    const a = g.layout.alleys[0], before = g.save.stats.pins;
    g.props.items.filter((p) => p.kind === 'pin').forEach((p) => g.props.reset(p));
    g.car.place(a.x + off, a.z - 12, 0); g.car.vz = v;
    window.run(18 / v, () => ({ gas: 0.5 }), car === 'bean' && v === 20 && off === 0);
    window.run(3.6, () => ({ brake: g.car.speed > 1 ? 1 : 0 }), false);
    rolls.push([car, v, off, g.save.stats.pins - before]);
  }
  return { rolls, strikes: g.save.stats.strikes };
});
say('bowling', JSON.stringify(pins));
const down = pins.rolls.map((r) => r[3]);
assert(down.every((n) => n >= 1 && n <= 10) && down.includes(10) && down.filter((n) => n === 10).length < down.length * 0.8);

// Sounds need a real click first.
await page.mouse.click(600, 300);
await page.waitForFunction(() => window.game.sound.ready.length >= 29, undefined, { timeout: 8000 }).catch(() => {});
const sounds = await page.evaluate(() => window.game.sound.ready.length);
say('sounds ready', sounds);
assert.equal(sounds, 29);

// In the menu nothing is calculated or drawn, until somebody drives on.
const rest = await page.evaluate(async () => {
  const g = window.game, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  g.save.car = 'bean'; g.host.changeCar();
  g.frame = window.live; g.awake = false; g.wake();
  const count = async (ms) => { const a = g.renderer.info.render.frame, t = g.time; await wait(ms); return [g.renderer.info.render.frame - a, Number((g.time - t).toFixed(2))]; };
  const log = { driving: await count(700) };
  g.pause(); await wait(200);
  log.paused = await count(1500); log.audio = g.sound.ctx.state;
  log.saved = JSON.parse(localStorage.getItem('honk-city')).stats.repairs;
  return log;
});
await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
rest.keys = await page.evaluate(() => [window.game.sound.ctx.state, document.querySelector('.focus')?.textContent, window.game.awake]);
await shot('menu');
await page.keyboard.press('Enter');
rest.again = await page.evaluate(async () => { const g = window.game, a = g.renderer.info.render.frame; await new Promise((r) => setTimeout(r, 600)); return [g.playing, g.renderer.info.render.frame - a, g.sound.ctx.state]; });
say('pause', JSON.stringify(rest));
assert(rest.driving[0] > 10 && rest.paused[0] === 0 && rest.paused[1] === 0 && rest.audio === 'suspended' && rest.saved === 1);
assert(rest.keys[0] === 'suspended' && rest.keys[2] === false && rest.again[0] && rest.again[1] > 10 && rest.again[2] === 'running');
assert.deepEqual(errors, []);
console.log('All good');
await close();
