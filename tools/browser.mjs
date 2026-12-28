// Shared by the tools: a dev server, a headless browser and the game under manual control.
import { chromium } from 'playwright';
import { createServer } from 'vite';

export async function open({ width = 1280, height = 720, init } = {}) {
  const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (init) await page.addInitScript(init);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.game && !document.querySelector('#loading'));
  await page.evaluate(() => {
    const g = window.game;
    g.adapt = () => {};
    // Time only passes when a tool says so.
    window.live = g.frame.bind(g);
    g.frame = () => {};
    window.draw = () => g.draw();
    window.run = (seconds, control, draw = true) => {
      const poll = g.input.poll.bind(g.input);
      for (let t = 0; t < seconds; t += 1 / 60) {
        if (control) g.input.poll = (dt) => ({ ...poll(dt), ...control(g) });
        g.advance(1 / 60);
      }
      g.input.poll = poll;
      if (draw) window.draw();
    };
    // Goes after the thief: along the roads first, then straight at the car.
    window.hunter = (g) => {
      const c = g.car, t = g.thief.car, d = Math.hypot(t.x - c.x, t.z - c.z);
      if (d > 24) { 
        // Only real corners are a reason to slow down.
        const p = window.pilot(g), [, a, b] = g.path, left = b && Math.abs(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - c.yaw)) > 0.5 ? Math.hypot(a.x - c.x, a.z - c.z) : 99;
        return left > 25 ? { ...p, gas: c.speed < 21 ? 1 : 0, brake: 0, handbrake: false } : { ...p, handbrake: false }; }
      let turn = Math.atan2(t.x + Math.sin(t.yaw) * t.speed * 0.3 - c.x, t.z + Math.cos(t.yaw) * t.speed * 0.3 - c.z) - c.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      return { steer: Math.max(-1, Math.min(1, -turn * 2.2)), gas: c.speed < (Math.abs(turn) > 0.7 ? 7 : 19) ? 1 : 0, brake: c.speed > (Math.abs(turn) > 0.7 ? 9 : 22) ? 0.7 : 0 };
    };
    // Follows the route on the map like a careful driver.
    window.pilot = (g) => {
      const c = g.car, path = g.path;
      if (path.length < 2) return { gas: 0, brake: 1 };
      const end = path.at(-1), left = Math.hypot(end.x - c.x, end.z - c.z), v = c.speed;
      let aim = path.find((p, i) => i > 0 && Math.hypot(p.x - c.x, p.z - c.z) > 9) ?? end;
      const turn = Math.atan2(Math.sin(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw), Math.cos(Math.atan2(aim.x - c.x, aim.z - c.z) - c.yaw));
      const corner = path.length > 2 ? Math.hypot(path[1].x - c.x, path[1].z - c.z) : 99;
      const want = left < 4 ? 0 : Math.min(15, 3 + left * 0.3, Math.abs(turn) > 0.4 ? 5 : 99, 5 + corner * 0.3);
      return { steer: Math.max(-1, Math.min(1, -turn * 2.2)), gas: v < want ? 0.8 : 0, brake: v > want + 1 && v > 0.5 ? 0.7 : 0, handbrake: want === 0 };
    };
  });
  return { page, errors, close: async () => { await browser.close(); await server.close(); } };
}
