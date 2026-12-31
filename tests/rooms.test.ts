import { describe, expect, it } from 'vitest';
import { HIGH, roomPane } from '../src/graphics/rooms';

/** What a pane tells the shader: a number for the look of its room, whether it is a shop, and how high the room is. */
function room(g: ReturnType<typeof roomPane>) {
  const c = g.attributes.color,
    kind = c.getY(0),
    shop = Math.min(1, Math.max(0, kind));
  return { seed: c.getX(0), shop, high: HIGH[shop ? 'shop' : 'home'] + Math.abs(kind - shop) };
}

describe('the rooms behind the windows', () => {
  it('are as high as their window, or it shows nonsense above the ceiling that flickers', () => {
    for (const shop of [true, false])
      for (const h of [1, 2, 3.4, 5])
        for (const sill of [0, 0.55, 0.8]) {
          const r = room(roomPane(2, h, 0, 0.6, sill, 0.3, shop ? 'shop' : 'home'));
          expect(r.high, `${h} m from ${sill} m`).toBeGreaterThan(sill + h);
          expect(r.shop).toBe(shop ? 1 : 0);
        }
  });
  it('stay as they are when the window is lower', () => {
    expect(room(roomPane(2, 1.4, 0, 1, 0.8, 0.3, 'home')).high).toBeCloseTo(HIGH.home);
    expect(room(roomPane(2, 2, 0, 1, 0.55, 0.3, 'shop')).high).toBeCloseTo(HIGH.shop);
  });
  it('have a number that is the same after rounding', () => {
    for (const seed of [0, 0.1234567, 0.5, 0.9999]) {
      const n = room(roomPane(1, 1, 0, 0, 0, seed, 'home')).seed * 1024;
      expect(n).toBe(Math.floor(seed * 1024));
    }
  });
  it('tell a shop from a place where nobody buys anything', () => {
    for (const seed of [0, 0.4, 0.9999]) {
      const shop = room(roomPane(2, 2, 0, 1, 0.55, seed, 'shop')),
        office = room(roomPane(2, 2, 0, 1, 0.55, seed, 'office'));
      expect(shop.seed).toBeLessThan(1);
      expect(office.seed).toBeCloseTo(shop.seed + 1);
      expect(office.high).toBeCloseTo(shop.high);
    }
  });
});
