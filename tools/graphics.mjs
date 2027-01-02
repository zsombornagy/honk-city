// Does the graphics card still answer? node tools/graphics.mjs
// In a virtual Mac its driver can stop for good, and then every tool that draws with it waits for ever: docs/tools.md tells more.
import { chromium } from 'playwright';

const SECONDS = 20;
const late = setTimeout(() => {
  console.log('The graphics card does not answer. Only a restart helps. GRAPHICS=processor works without it.');
  process.exit(1);
}, SECONDS * 1000);
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }),
  page = await browser.newPage();
const answer = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return 'There is no graphics card for a browser here.';
  gl.clearColor(1, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const pixel = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return pixel[0] === 255 ? 'The graphics card is fine.' : 'The graphics card draws something else than it should.';
});
await browser.close();
clearTimeout(late);
console.log(answer);
