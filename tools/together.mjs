// Several browsers play in one world, with a PeerJS server on this computer: nothing goes over the internet.
//   npm run together             everything
//   npm run together -- games    one part, for example games, derby or four: see PARTS
//   npm run together -- speed    how much work three cars in sight are. Only alone, or it measures the other parts
import { CAREFUL, runParts } from './browser.mjs';

const PARTS = [
  'meet',
  'share',
  'games',
  'paint',
  'ball',
  'derby',
  'gang',
  'drift',
  'tag',
  'four',
  'care',
  'moments',
  'menus',
];
const [part] = process.argv.slice(2);
/** Each one is a file in `tools/together`. They paint nothing, and time passes in them as on the clock: with more at once the processor is too slow for that. */
const AT_ONCE = Math.max(1, Math.floor(Number(process.env.PARTS ?? 3)) || 1);
if (!part)
  process.exit((await runParts(process.argv[1], PARTS, { atOnce: AT_ONCE, most: CAREFUL ? AT_ONCE : 1 })) ? 0 : 1);
if (![...PARTS, 'speed'].includes(part)) {
  console.error(`There is no part "${part}". There are: ${PARTS.join(', ')}, speed`);
  process.exit(1);
}
// Only now: this opens the browser.
const { closeAll } = await import('./together/computers.mjs'),
  { default: play } = await import(`./together/${part}.mjs`);
await play();
process.exit((await closeAll()) ? 0 : 1);
