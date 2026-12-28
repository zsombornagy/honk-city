import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RELEASES, releasesSince, VERSION } from '../src/rules/releases';

const json = (file: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', file), 'utf8'));

describe('versions', () => {
  it('are the same everywhere', () => {
    expect(json('package.json').version).toBe(VERSION);
    expect(json('package-lock.json').version).toBe(VERSION);
  });
  it('go down in the list, and each has something to tell', () => {
    const size = (v: string) => v.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);
    RELEASES.forEach((r, i) => {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(r.news.length).toBeGreaterThan(0);
      if (i) expect(size(r.version)).toBeLessThan(size(RELEASES[i - 1].version));
    });
  });
  it('shows everything since the last visit', () => {
    expect(releasesSince(VERSION)).toEqual([]);
    expect(releasesSince(RELEASES[2].version)).toEqual(RELEASES.slice(0, 2));
    expect(releasesSince('')).toEqual([RELEASES[0]]);
  });
});
