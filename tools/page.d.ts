// What the tools find in the page of the game. With it TypeScript notices when a tool uses something that has moved: see tests/tools.test.ts.
import type { Bench } from '../src/dev';

declare global {
  const bench: Bench;
  /** Several tools load it first. */
  const plan: typeof import('../src/world/plan');
  interface Window {
    bench: Bench;
    /** Tools leave things of their own in the page, from one call to the next. */
    // biome-ignore lint/suspicious/noExplicitAny: they can be anything.
    [own: string]: any;
  }
}
