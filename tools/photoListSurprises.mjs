// The part of the photo album that shows what docs/surprises.md tells about. Spoilers! See photoList.mjs for how it works.

/** Beside a hiding place, in metres to the east and to the south of its middle. */
const beside = (what, east, south, yaw = 0) => {
  return async (bench) => {
    bench.plan = await import('/src/world/plan/index.ts');
    const { x, z } = bench.plan.HIDEOUTS[what];
    bench.car.place(x + east, z + south, yaw, height(bench, x + east, z + south) + 0.3);
    bench.run(0.3, undefined, false);
  };
};
const height = ({ plan }, x, z) => plan.land.drawn(x, z);
/** Straight on at one speed, for some seconds. */
const roll = (bench, yaw, speed, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    Object.assign(bench.car, { vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed });
    bench.tick();
  }
};
/** From and to metres east, over the ground, and south of the middle of a hiding place. */
const see = (title, what, [e, up, s], [toE, toUp, toS], fov = 50) => ({
  title,
  look: (bench) => {
    const { x, z } = bench.plan.HIDEOUTS[what],
      over = (e, up, s) => [x + e, height(bench, x + e, z + s) + up, z + s];
    return { from: over(e, up, s), at: over(toE, toUp, toS), fov };
  },
});
/** The same for the yard, where one side is the front: metres to its right, over the ground, and to its front. */
const yard = (title, [aside, up, front], [toAside, toUp, toFront], fov = 55) => ({
  title,
  look: (bench) => {
    const { x, z, yaw } = bench.plan.HIDEOUTS.yard,
      [s, c] = [Math.sin(yaw), Math.cos(yaw)],
      over = (a, up, f) => [x + a * c + f * s, height(bench, x, z) + up, z - a * s + f * c];
    return { from: over(aside, up, front), at: over(toAside, toUp, toFront), fov };
  },
});
const press = (code) => {
  for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code }));
};
const cat = (title, far, up, turn) => ({
  title,
  look: ({ hideouts: { cats } }) => {
    const [c] = cats.cats;
    return {
      from: [c.x + Math.sin(turn) * far, c.y + up, c.z + Math.cos(turn) * far],
      at: [c.x, c.y + c.up + 0.35, c.z],
      fov: 40,
    };
  },
});
const toCat = (bench) => {
  const [c] = bench.hideouts.cats.cats;
  bench.car.place(c.x + 6, c.z + 6, 0, c.y + 0.3);
  bench.run(0.3, undefined, false);
};

export const SURPRISES = {
  name: 'Surprises',
  scenes: [
    { set: toCat, photos: { surprise_cat: cat('A cat', 4.5, 1.6, 0.6) } },
    {
      set: (bench) => {
        toCat(bench);
        press('KeyH');
        bench.run(0.35, undefined, false);
      },
      photos: { surprise_cat_leap: cat('A cat that did not expect a horn', 4.5, 1.6, 0.6) },
    },
    {
      set: beside('bigCat', 9, 9),
      photos: {
        surprise_big_cat: see('The big cat', 'bigCat', [15, 7, 24], [0, 4, 0]),
        surprise_big_cat_side: see('The big cat, from the side', 'bigCat', [-20, 7, 9], [0, 4, 0]),
      },
    },
    {
      set: async (bench) => {
        await beside('train', 0, 0)(bench);
        bench.run(14, undefined, false);
      },
      photos: {
        surprise_train: see('The toy railway', 'train', [4, 16, 46], [0, 0, 0], 60),
        surprise_train_near: {
          title: 'The toy train',
          look: ({ hideouts: { train } }) => {
            const { x, y, z, yaw } = train.state;
            return {
              from: [x + Math.sin(yaw + 0.7) * 11, y + 3.5, z + Math.cos(yaw + 0.7) * 11],
              at: [x - Math.sin(yaw) * 3, y + 1.2, z - Math.cos(yaw) * 3],
              fov: 55,
            };
          },
        },
      },
    },
    {
      set: beside('bricks', 0, -26),
      photos: { surprise_bricks: see('Walls of bricks', 'bricks', [15, 8, -28], [0, 2, 0], 58) },
    },
    {
      set: async (bench) => {
        await beside('bricks', 0, -26)(bench);
        roll(bench, 0, 15, 2.6);
        bench.run(3, undefined, false);
      },
      photos: { surprise_bricks_fallen: see('After a car has been there', 'bricks', [15, 8, -28], [0, 2, 0], 58) },
    },
    {
      set: beside('cubes', 0, -20),
      photos: {
        surprise_cubes: see('The meadow of cubes', 'cubes', [18, 8, -26], [0, 2, 0], 58),
        surprise_cubes_south: see('The meadow of cubes, from the south', 'cubes', [-16, 6, 28], [0, 2, 0], 58),
      },
    },
    {
      set: async (bench) => {
        await beside('cubes', 0, -20)(bench);
        roll(bench, 0, 15, 2);
        bench.run(3, undefined, false);
      },
      photos: { surprise_cubes_fallen: see('After a car has been there', 'cubes', [18, 8, -26], [0, 1, 0], 58) },
    },
    {
      set: beside('yard', 30, 30),
      photos: {
        surprise_yard: yard('A yard without a gate', [5, 3.2, 22], [0, 1.5, 8]),
        surprise_yard_inside: yard('Inside the yard', [6, 3.4, 6.5], [-1.5, 0.6, -4], 65),
      },
    },
  ],
};
