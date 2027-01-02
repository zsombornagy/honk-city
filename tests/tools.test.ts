import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
/** "does not exist", "did you mean", "is read-only", "no such file", "has no such export". */
const GONE = /error TS(2339|2551|2540|2307|2305|2724):/;
/** What the browser brings along. TypeScript cannot know which kind of element a tool has found, and that is no mistake of ours. */
const OF_THE_BROWSER = /on type '(Element|Node|ChildNode|EventTarget|HTML\w*|Object3D<.*>|string.*|number.*|\{.*)'/;

/** Everything that TypeScript finds in the tools. They are plain JavaScript, so most of it means nothing. */
function findings() {
  const tsc = resolve(ROOT, 'node_modules/.bin/tsc');
  try {
    return execFileSync(tsc, ['--noEmit', '--pretty', 'false', '-p', 'tools'], { cwd: ROOT, encoding: 'utf8' });
  } catch (error) {
    return (error as { stdout: string }).stdout;
  }
}

describe('tools', () => {
  it('only use what the game still has', () => {
    const all = findings().split('\n');
    // It has really looked: without `page.d.ts` or with a broken `tsconfig.json` nothing would be found at all.
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((line) => GONE.test(line) && !OF_THE_BROWSER.test(line))).toEqual([]);
  });
});
