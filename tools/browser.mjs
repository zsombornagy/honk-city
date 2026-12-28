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
  await page.addInitScript(() => { window.holdTime = true; });
  if (init) await page.addInitScript(init);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.bench && !document.querySelector('#loading'));
  return { page, errors, close: async () => { await browser.close(); await server.close(); } };
}
