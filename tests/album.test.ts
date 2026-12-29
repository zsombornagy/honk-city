import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a tool without types
import { album, PHOTOS, TIMES } from '../tools/photoList.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const ids: string[] = PHOTOS.map((p: { id: string }) => p.id),
  names = ids.flatMap((id) => Object.keys(TIMES).map((time) => `${id}_${time}`));

describe('the photo album', () => {
  it('has names that a double-click selects, each used once', () => {
    for (const id of ids) expect(id).toMatch(/^[a-z0-9_]+$/);
    expect(new Set(names).size).toBe(names.length);
  });
  it('is the page that the list describes: npm run photos writes it', () => {
    expect(readFileSync(join(ROOT, 'docs/photos.md'), 'utf8') === album()).toBe(true);
  });
  it('has every photo and none too many', () => {
    expect(names.filter((n) => !existsSync(join(ROOT, `docs/photos/${n}.webp`)))).toEqual([]);
    expect(readdirSync(join(ROOT, 'docs/photos'))).toHaveLength(names.length);
  });
});
