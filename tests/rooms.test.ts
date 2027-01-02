import { describe, expect, it } from 'vitest';
import { HIGH, roomPane } from '../src/graphics/rooms';
import { SHOP_KINDS } from '../src/graphics/shops/scenes';
import { waresOf } from '../src/world/buildings/wares';
import { makeLayout } from '../src/world/plan';

/** What a pane tells the shader: a number for the look of its room, how high and how wide the room is, and how many windows it has: none for a home. */
function room(g: ReturnType<typeof roomPane>) {
  const c = g.attributes.color,
    bays = Math.floor(c.getZ(0) / 100);
  return { seed: c.getX(0), high: c.getY(0), wide: c.getZ(0) - bays * 100, bays };
}

describe('the rooms behind the windows', () => {
  it('are as high as their window, or it shows nonsense above the ceiling that flickers', () => {
    for (const inside of ['home', 'books', 'lobby'] as const)
      for (const h of [1, 2, 3.4, 5])
        for (const sill of [0, 0.55, 0.8]) {
          const r = room(roomPane(2, h, 0, 0.6, sill, 0.3, inside));
          expect(r.high, `${h} m from ${sill} m`).toBeGreaterThan(sill + h);
          expect(r.bays).toBe(inside === 'home' ? 0 : 1);
        }
  });
  it('stay as they are when the window is lower', () => {
    expect(room(roomPane(2, 1.4, 0, 1, 0.8, 0.3, 'home')).high).toBeCloseTo(HIGH.home);
    expect(room(roomPane(2, 2, 0, 1, 0.55, 0.3, 'books')).high).toBeCloseTo(HIGH.shop);
  });
  it('have a number that is the same after rounding', () => {
    for (const seed of [0, 0.1234567, 0.5, 0.9999]) {
      const n = room(roomPane(1, 1, 0, 0, 0, seed, 'home')).seed * 1024;
      expect(n).toBe(Math.floor(seed * 1024));
    }
  });
  it('tell one kind of shop from another', () => {
    for (const seed of [0, 0.4, 0.9999])
      SHOP_KINDS.forEach((kind, i) => {
        const { seed: number } = room(roomPane(2, 2, 0, 1, 0.55, seed, kind));
        expect(Math.floor(number), kind).toBe(i);
        expect(number - i).toBeCloseTo(seed, 2);
      });
  });
  it('are one room behind all windows of a shop, and each pane looks into its own part of it', () => {
    const front = { wide: 12, bays: 4, left: -6, seed: 0.3 },
      panes = [-4.5, -1.5, 1.5, 4.5].map((x) => roomPane(2.6, 2, x, 0.6, 0.55, 0, 'toys', front));
    for (const g of panes) expect(room(g)).toMatchObject({ bays: 4, seed: room(panes[0]).seed });
    for (const g of panes) expect(room(g).wide).toBeCloseTo(12, 4);
    // The left edge of each pane, in metres from the left end of the room
    expect(
      panes.map((g) => Math.round(Math.min(...[0, 1, 2, 3].map((i) => g.attributes.uv.getX(i))) * 10) / 10),
    ).toEqual([0.2, 3.2, 6.2, 9.2]);
  });
});

describe('what a shop sells', () => {
  it('fits to its sign', () => {
    const wares = [
      'BOOK NOOK',
      'SOCK SHOP',
      'CAKE CLOUD',
      'BAIT & CAKE',
      'FISH & CHIPS',
      'PLANT HUGS',
      'MAGIC MOPS',
      'TOY VOLCANO',
      'Café Central',
      'BANANA BANK',
    ].map(waresOf);
    expect(wares).toEqual([
      'books',
      'clothes',
      'bakery',
      'sport',
      'cafe',
      'plants',
      'household',
      'toys',
      'cafe',
      'office',
    ]);
  });
  it('is different all over the city, and the same every time', () => {
    const kinds = makeLayout()
      .buildings.filter((b) => b.kind === 'shop')
      .map((b) => waresOf(b.sign));
    expect(new Set(kinds).size).toBeGreaterThan(7);
    expect(waresOf('Nowhere 7')).toBe(waresOf('Nowhere 7'));
  });
});
