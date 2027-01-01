import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a tool without types
import { album, PHOTOS, TIMES } from '../tools/photoList.mjs';

// @ts-expect-error: a tool without types
import { ALL_SCREENS, SIZES, screenAlbum, TAKEN } from '../tools/screenList.mjs';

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

describe('the album of screens', () => {
  const screens: string[] = ALL_SCREENS.map((s: { id: string }) => s.id),
    pictures = screens.flatMap((id) => Object.keys(SIZES).map((size) => `${id}_${size}`));
  it('has names that a double-click selects, each used once in both albums', () => {
    for (const id of screens) expect(id).toMatch(/^[a-z0-9_]+$/);
    expect(new Set([...names, ...pictures]).size).toBe(names.length + pictures.length);
  });
  it('is the page that the list describes: npm run screens writes it', () => {
    expect(readFileSync(join(ROOT, 'docs/screens.md'), 'utf8') === screenAlbum()).toBe(true);
  });
  it('has every picture that does not wait, and none too many', () => {
    const taken = TAKEN.flatMap((s: { id: string }) => Object.keys(SIZES).map((size) => `${s.id}_${size}.webp`));
    expect(readdirSync(join(ROOT, 'docs/screens')).sort()).toEqual(taken.sort());
  });
});
