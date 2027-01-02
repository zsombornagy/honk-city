import '../src/graphics/air';
import '../src/graphics/lamplight';
import '../src/graphics/tunnelLight';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/core/math';
import { Batch } from '../src/graphics/batch';
import { HIGH, roomPane } from '../src/graphics/rooms';
import { EVERYWHERE } from '../src/graphics/shaders';
import { COLUMNS, LAYERS, ROWS } from '../src/graphics/shops/album';
import { photographShops } from '../src/graphics/shops/pictures';
import { INTERIORS, SHOP_KINDS } from '../src/graphics/shops/scenes';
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

describe('the photos of the shops', () => {
  it('look the same whatever the hour and the weather are, and change nothing outside', () => {
    const light = { airClouds: 0.42, townLamps: 1, tunnelNear: 1 },
      number = (name: string) => EVERYWHERE[name].value as number,
      seen: number[][] = [],
      dry: boolean[] = [];
    for (const [name, value] of Object.entries(light)) EVERYWHERE[name].value = value;
    let to: unknown = 'the screen';
    const clear = new THREE.Color(0x336699),
      renderer = {
        autoClear: true,
        shadowMap: { autoUpdate: false },
        getRenderTarget: () => to,
        setRenderTarget: (t: unknown) => {
          to = t;
        },
        getClearColor: (c: THREE.Color) => c.copy(clear),
        getClearAlpha: () => 0.5,
        setClearColor: (c: THREE.ColorRepresentation) => clear.set(c),
        render(scene: THREE.Object3D) {
          const things = scene.children.find((o) => o instanceof THREE.Mesh);
          if (!things) return;
          seen.push(Object.keys(light).map(number));
          dry.push('STAYS_DRY' in ((things.material as THREE.Material).defines ?? {}));
        },
      };
    photographShops(renderer as unknown as THREE.WebGLRenderer);
    expect(seen).toHaveLength(SHOP_KINDS.length * LAYERS);
    expect(seen.every((all) => all.every((v) => v === 0))).toBe(true);
    expect(dry).not.toContain(false);
    expect(Object.keys(light).map(number)).toEqual(Object.values(light));
    expect([to, renderer.autoClear, renderer.shadowMap.autoUpdate, clear.getHex()]).toEqual([
      'the screen',
      true,
      false,
      0x336699,
    ]);
    for (const name of Object.keys(light)) EVERYWHERE[name].value = 0;
  });
});

describe('what a shop sells', () => {
  it('has a picture of its own: every kind has a wall, a middle and a window, and all of it is inside the frame', () => {
    for (const kind of SHOP_KINDS)
      for (const part of ['wall', 'middle', 'window'] as const) {
        const b = new Batch();
        INTERIORS[kind][part](b, makeRng(5));
        const g = b.geometry() as THREE.BufferGeometry;
        g.computeBoundingBox();
        const { min, max } = g.boundingBox as THREE.Box3;
        expect(max.y - min.y, `${kind}, ${part}`).toBeGreaterThan(0.4);
        expect(min.y, `${kind}, ${part}`).toBeGreaterThan(-0.05);
        // The camera stands at 6.5 m, and the plane of the picture is at 0.
        expect(max.z, `${kind}, ${part}`).toBeLessThan(1);
        expect(min.z, `${kind}, ${part}`).toBeGreaterThan(-1.5);
      }
    expect(SHOP_KINDS.length * LAYERS).toBeLessThanOrEqual(COLUMNS * ROWS);
  });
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
      'Bäckerei Nowhere',
      'FROG HOTEL',
      'DUSTY SPOON',
    ].map((sign) => waresOf(sign));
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
      'bakery',
      'lobby',
      'cafe',
    ]);
  });
  it('fits also where a sign in a town says it', () => {
    const wares = [
      'CLOUD COFFEE',
      'HATS OFF',
      'YE OLDE SOCKS',
      'CANDLES & CO',
      'THE GRUMPY BAKER',
      'CROOKED CLOCKS',
      'PIE & SWORD',
      'CHEESE CASTLE',
      'MEGA NOODLE',
      'HOVER SHOES',
      'PIXEL PIZZA',
      'ROBO PETS',
      'GIGA GUMMIES',
      'BUBBLE TEA LAB',
      'THE WET DUCK',
    ];
    expect([1, 2, 3].map((place) => wares.map((sign) => waresOf(sign, place)).join(' '))).toEqual(
      Array(3).fill(
        'cafe clothes clothes household bakery household bakery grocery cafe clothes pizza toys grocery cafe cafe',
      ),
    );
  });
  it('is different all over the city, and the same every time', () => {
    const kinds = makeLayout()
      .buildings.filter((b) => b.kind === 'shop')
      .map((b) => waresOf(b.sign, b.x));
    expect(new Set(kinds).size).toBeGreaterThan(7);
    expect(waresOf('Nowhere 7')).toBe(waresOf('Nowhere 7'));
    // Many shops of a real place have no name on the map
    expect(new Set([0, 1, 2, 3, 4, 5].map((place) => waresOf('OPEN', place))).size).toBeGreaterThan(3);
  });
});
