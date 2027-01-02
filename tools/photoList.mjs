// What is in the photo album. Both sides read this file: Node for the names, and the page of the game for `set` and
// `look`, which run there and get the test bench. An id never changes its meaning: people point at photos with it.

import { ISLAND_GROUPS } from './photoListIsland.mjs';
import { SURPRISES } from './photoListSurprises.mjs';

/** `hour` is the time of day in the game. */
export const TIMES = {
  dawn: { name: 'Dawn', hour: 6.4 },
  day: { name: 'Day', hour: 12.5 },
  evening: { name: 'Evening', hour: 19.1 },
  night: { name: 'Night', hour: 23 },
};

const CARS = {
  bean: 'Bean',
  pickup: 'Muddy Buddy',
  icecream: 'Ice cream van',
  rocket: 'Rocket',
  monster: 'Big Stomper',
};
/** Cars that came later, with two photos each from outside instead of four: the album is long enough. */
const MORE_CARS = {
  wagon: 'Timber Tim',
  taxi: 'Checkers',
  goat: 'Billy Goat',
  camper: 'Snoozy',
  hotdog: 'Sir Sausage',
  bus: 'Big Banana',
  muscle: 'Growly Gus',
  fireengine: 'Captain Splash',
  hotrod: 'Flaming Fred',
  limo: 'Long Larry',
  duck: 'Captain Quack',
  comet: 'Night Comet',
  streak: 'Silver Streak',
  booster: 'Jet Jennifer',
  needle: 'Record Ruby',
  estate: 'Quick Quentin',
  boxy: 'Boxy Boris',
  baron: 'Baron Bling',
  coupe: 'Zippy Zoe',
  wedge: 'Lady Lightning',
};
const HIGH = {
    icecream: 1.9,
    monster: 1.5,
    camper: 1.1,
    hotdog: 1.1,
    bus: 1.3,
    fireengine: 1.3,
    duck: 1.3,
    goat: 1.1,
    boxy: 1.05,
  },
  FAR = {
    icecream: 1.5,
    monster: 1.4,
    pickup: 1.15,
    wagon: 1.1,
    goat: 1.2,
    camper: 1.25,
    hotdog: 1.25,
    bus: 1.6,
    fireengine: 1.6,
    limo: 1.45,
    duck: 1.3,
    boxy: 1.15,
    baron: 1.15,
  };
/** Where cars stand for their portraits: the road along the southern beach. */
const X = 24,
  Z = 216;

const block = (bench, kind, n = 0) => bench.layout.blocks.filter((b) => b.kind === kind)[n];
/** The front of a building that looks south: x, and z of the wall. */
const front = (bench, kind, n = 0) => {
  const b = bench.layout.buildings.filter((b) => b.kind === kind && b.facing === 0)[n];
  return { x: b.x, z: b.z + b.d / 2, h: b.h };
};
const prop = (bench, kind, n = 0) => bench.layout.props.filter((p) => p.kind === kind)[n];
/** From `far` metres in front of something that looks towards `yaw`, turned aside by `turn`. */
const facing = (p, yaw, far, up, at, turn = 0.5, fov = 40) => ({
  from: [p.x + Math.sin(yaw + turn) * far, up, p.z + Math.cos(yaw + turn) * far],
  at: [p.x, at, p.z],
  fov,
});
/** Only people near the player are drawn. The nearest is the first. Whoever sits in a car is no picture of a person. */
const people = ({ people, car }) =>
  people
    .filter((p) => !p.drives)
    .toSorted((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z));
/** How much room is left around the line from the camera to what it looks at, in metres. Cars, posts and trees stand in the way, and so do walls. */
const room = ({ traffic, layout }, { from: [ax, , az], at: [bx, , bz] }) => {
  const long = (bx - ax) ** 2 + (bz - az) ** 2,
    // What stands right beside the person is no obstacle, it is the place.
    past = ({ x, z }, thick) => {
      const part = Math.min(0.75, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long));
      return Math.hypot(ax + (bx - ax) * part - x, az + (bz - az) * part - z) - thick;
    },
    // A house that looks east or west has its width along z.
    wall = ({ x, z, w, d, facing }) => {
      const [wide, deep] = facing % 2 ? [d, w] : [w, d];
      return Math.max(Math.abs(x - ax) - wide / 2, Math.abs(z - az) - deep / 2) - 1.5;
    };
  return Math.min(
    ...traffic.map((c) => past(c, 2.6)),
    ...layout.props.map((p) => past(p, p.kind === 'shelter' ? 2 : 0.6)),
    ...layout.trees.map((t) => past(t, 1.5)),
    ...layout.buildings.map(wall),
  );
};
/** The first of these views with nothing in front of it, or the one with the most room. People and cars stand somewhere else whenever the city changes. */
const free = (bench, views) =>
  views.find((v) => room(bench, v) > 0) ?? views.toSorted((a, b) => room(bench, b) - room(bench, a))[0];
/** The next stop of a job, seen from behind the car, from the other side of the road. */
const atStop =
  (far, up, at, aside = 0.5) =>
  (bench) => {
    const { x, z } = bench.job.stop.spot,
      { yaw } = bench.car;
    return free(
      bench,
      [aside, -aside, 0.15, 0.8].map((turn) => facing({ x, z }, yaw + Math.PI, far, up, at, turn, 55)),
    );
  };
const drive = (bench, seconds, control = {}) => bench.run(seconds, () => control, false);
const standStill = (bench, car = 'bean') => {
  bench.changeCar(car);
  bench.place(X, Z + 3.4, Math.PI / 2);
  drive(bench, 0.1);
};
/** Through the city, with the first police car close behind. */
const chased = (bench) => {
  bench.place(-219.4, -200, 0);
  bench.callPolice();
  for (let i = 0; i < 60 && !(bench.police.cars[0].visible && bench.police.nearest < 30); i++)
    drive(bench, 0.25, { gas: 0.3 });
};
/** On the road, so many metres before the next stop of a job. */
export const beforeStop = (bench, metres) => {
  const { x, z } = bench.job.stop.spot,
    // The roads of the city run straight, and everybody drives on the right. So the side of the road says where to.
    off = (v) => v - Math.round(v / 72) * 72,
    yaw = Math.abs(off(x)) < Math.abs(off(z)) ? (off(x) > 0 ? Math.PI : 0) : (off(z) > 0 ? 0.5 : -0.5) * Math.PI;
  bench.place(x - Math.sin(yaw) * metres, z - Math.cos(yaw) * metres, yaw);
};
export const crash = (bench, times, speed) => {
  const p = bench.layout.pizzeria;
  for (let i = 0; i < times; i++) {
    bench.place(p.x - 5 + i * 3, p.z + p.d / 2 + 14, Math.PI + 0.12, speed);
    drive(bench, 1.4);
  }
  bench.place(X, Z + 3.4, Math.PI / 2);
  drive(bench, 0.4);
};

/**
 * Each scene starts with a fresh game, so a photo does not depend on the ones before it. `set` prepares the scene,
 * `look` says where the camera stands. Without `look` it is the camera of the player.
 */
export const GROUPS = [
  {
    name: 'The whole city',
    scenes: [
      {
        photos: {
          city_from_south: { title: 'From the south', look: () => ({ from: [0, 150, 430], at: [0, 0, 40], fov: 50 }) },
          city_from_east: { title: 'From the east', look: () => ({ from: [430, 150, 0], at: [40, 0, 0], fov: 50 }) },
          city_from_north: {
            title: 'From the north',
            look: () => ({ from: [0, 150, -430], at: [0, 0, -40], fov: 50 }),
          },
          city_from_west: { title: 'From the west', look: () => ({ from: [-430, 150, 0], at: [-40, 0, 0], fov: 50 }) },
          city_from_above: { title: 'Straight down', look: () => ({ from: [0, 330, 1], at: [0, 0, 0], fov: 80 }) },
          city_over_roofs: { title: 'Over the roofs', look: () => ({ from: [150, 60, 150], at: [0, 5, 0], fov: 50 }) },
          city_from_beach: {
            title: 'From the beach',
            look: () => ({ from: [252, 3, 180], at: [100, 12, 40], fov: 60 }),
          },
          city_out_to_sea: { title: 'Out to sea', look: () => ({ from: [232, 3.2, 30], at: [400, 6, 0], fov: 60 }) },
          city_sky_west: {
            title: 'The sky in the west',
            look: () => ({ from: [-240, 3, 40], at: [-400, 60, 40], fov: 75 }),
          },
          city_sky_south: {
            title: 'The sky in the south',
            look: () => ({ from: [40, 3, 236], at: [90, 85, 400], fov: 80 }),
          },
          city_sky_east: {
            title: 'The sky in the east',
            look: () => ({ from: [240, 3, 40], at: [400, 60, 40], fov: 75 }),
          },
        },
      },
    ],
  },
  {
    name: 'Streets',
    scenes: [
      {
        photos: {
          street_middle: {
            title: 'In the middle of town',
            look: () => ({ from: [0, 3, 110], at: [0, 7, 40], fov: 60 }),
          },
          street_east: { title: 'Looking east', look: () => ({ from: [-60, 2.2, 3], at: [40, 5, 0], fov: 60 }) },
          street_west: { title: 'Looking west', look: () => ({ from: [60, 2.2, -3], at: [-40, 5, 0], fov: 60 }) },
          street_crossing: { title: 'A crossing', look: () => ({ from: [91, 13, 93], at: [72, 0, 72], fov: 55 }) },
          street_houses: {
            title: 'Between the houses',
            look: (bench) => {
              const b = block(bench, 'houses');
              return { from: [b.x - 30, 2.2, b.z + 39], at: [b.x + 40, 3, b.z + 33], fov: 60 };
            },
          },
          street_pavement: {
            title: 'On the pavement in front of the shops',
            look: (bench) => {
              const s = front(bench, 'shop');
              return { from: [s.x - 12, 1.7, s.z + 3.4], at: [s.x + 14, 2, s.z + 2], fov: 60 };
            },
          },
          street_road_surface: {
            title: 'The road itself',
            look: () => ({ from: [-30, 1.6, 2], at: [-22, 0, -0.5], fov: 55 }),
          },
          street_lamp: {
            title: 'A street lamp',
            look: (bench) => facing(prop(bench, 'lamp', 9), prop(bench, 'lamp', 9).yaw, 11, 1.8, 3, 0.7, 48),
          },
        },
      },
    ],
  },
  {
    name: 'Blocks from above',
    scenes: [
      {
        photos: Object.fromEntries(
          [
            ['houses', 'Houses'],
            ['shops', 'Shops'],
            ['towers', 'Towers'],
            ['park', 'Park'],
            ['lake', 'Duck pond'],
            ['stuntYard', 'Stunt yard'],
            ['fountainSquare', 'Fountain square'],
            ['pizzeria', 'Pizzeria'],
            ['garage', 'Garage'],
            ['hospital', 'Hospital'],
            ['school', 'School'],
            ['fireStation', 'Fire station'],
            ['policeStation', 'Police station'],
          ].map(([kind, title]) => [
            `block_${kind.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`,
            {
              title,
              look: (bench) => {
                const b = block(bench, kind);
                return { from: [b.x + 38, 30, b.z + 46], at: [b.x, 3, b.z], fov: 62 };
              },
            },
          ]),
        ),
      },
    ],
  },
  {
    name: 'Buildings',
    scenes: [
      {
        photos: {
          ...Object.fromEntries(
            [
              ['house_a', 'A house', 'house', 0],
              ['house_b', 'Another house', 'house', 5],
              ['house_c', 'A third house', 'house', 9],
              ['shop_a', 'A shop', 'shop', 0],
              ['shop_b', 'Another shop', 'shop', 4],
              ['shop_c', 'A third shop', 'shop', 8],
              ['tower_a', 'A tower', 'tower', 1],
              ['tower_b', 'Another tower', 'tower', 4],
            ].map(([id, title, kind, n]) => [
              id,
              {
                title,
                look: (bench) => {
                  const f = front(bench, kind, n),
                    tall = kind === 'tower';
                  return { from: [f.x - 7, 2.6, f.z + (tall ? 17 : 13)], at: [f.x, tall ? 7 : 3.6, f.z], fov: 58 };
                },
              },
            ]),
          ),
          ...Object.fromEntries(
            [
              ['pizzeria', 'Pizzeria', 22],
              ['garage', 'Garage', 24],
              ['hospital', 'Hospital', 36],
              // Past the street lamp in front of its sign
              ['school', 'School', 36, -0.25],
              ['fireStation', 'Fire station', 30],
              ['policeStation', 'Police station', 30],
            ].map(([kind, title, far, turn = -0.55]) => [
              kind.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`),
              {
                title,
                look: (bench) => {
                  const b = bench.layout[kind];
                  return facing(b, (b.facing * Math.PI) / 2, far, 5, 4.5, turn, 55);
                },
              },
            ]),
          ),
          window_shop: {
            title: 'A shop window from close up',
            look: (bench) => {
              const f = front(bench, 'shop', 2);
              return { from: [f.x - 6.5, 1.7, f.z + 4], at: [f.x - 4.5, 1.7, f.z], fov: 50 };
            },
          },
        },
      },
    ],
  },
  {
    name: 'Nature',
    scenes: [
      {
        photos: {
          nature_trees: {
            title: 'Trees in the park',
            look: (bench) => {
              const b = block(bench, 'park');
              return { from: [b.x + 6, 1.8, b.z + 24], at: [b.x - 6, 3.4, b.z], fov: 58 };
            },
          },
          nature_grass: {
            title: 'Grass from close up',
            look: (bench) => {
              const b = block(bench, 'park');
              return { from: [b.x + 8, 0.8, b.z + 12], at: [b.x - 4, 0.6, b.z + 2], fov: 50 };
            },
          },
          nature_garden: {
            title: 'A garden with bushes',
            look: (bench) => {
              const f = front(bench, 'house', 2);
              return { from: [f.x + 6, 1.5, f.z + 6], at: [f.x + 1, 1, f.z], fov: 50 };
            },
          },
          nature_pond: {
            title: 'The duck pond',
            look: (bench) => {
              const b = block(bench, 'lake');
              return { from: [b.x - 21, 2.4, b.z + 20], at: [b.x, 0.5, b.z], fov: 58 };
            },
          },
          nature_fountain: {
            title: 'The fountain',
            look: (bench) => {
              const b = block(bench, 'fountainSquare');
              return { from: [b.x + 12, 3, b.z + 15], at: [b.x, 2.4, b.z], fov: 50 };
            },
          },
          nature_beach: { title: 'Beach and waves', look: () => ({ from: [286, 2.6, 68], at: [298, 0, 18], fov: 60 }) },
          nature_rocks: {
            title: 'Rocks in the water',
            look: () => ({ from: [262, 2.6, 100], at: [274, 0, 78], fov: 55 }),
          },
        },
      },
    ],
  },
  {
    name: 'Things in the street',
    scenes: [
      {
        photos: {
          ...Object.fromEntries(
            [
              ['bench', 'Bench', 3, -0.15],
              ['hydrant', 'Hydrant', 2.4],
              ['bin', 'Bin', 3],
              ['mailbox', 'Mailbox', 3.2],
              ['crate', 'Crates', 5],
              ['cone', 'Traffic cones', 4.5],
            ].map(([kind, title, far, turn = -0.6]) => [
              `thing_${kind}`,
              { title, look: (bench) => facing(prop(bench, kind), prop(bench, kind).yaw ?? 0, far, 1.5, 0.6, turn) },
            ]),
          ),
          thing_ramp: {
            title: 'A ramp on the beach',
            look: () => ({ from: [230, 3, -26], at: [244, 1.6, -8], fov: 55 }),
          },
          thing_bowling: {
            title: 'Bowling pins',
            look: (bench) => {
              const a = bench.layout.bowlingAlleys[0];
              return { from: [a.x - 5, 3, a.z - 11], at: [a.x, 1, a.z], fov: 50 };
            },
          },
        },
      },
    ],
  },
  {
    name: 'Cars',
    scenes: Object.entries({ ...CARS, ...MORE_CARS }).map(([car, name]) => {
      const up = HIGH[car] ?? 0.8,
        k = FAR[car] ?? 1,
        view = (title, x, y, z, fov = 40) => ({
          title: `${name}, ${title}`,
          look: () => ({ from: [X + x * k, up + y * k, Z + 3.4 + z * k], at: [X, up, Z + 3.4], fov }),
        });
      return {
        set: (bench) => standStill(bench, car),
        photos: {
          // Behind the long car there would be a letter box, as if it stood on its roof.
          [`car_${car}_front`]: view('from the front', car === 'limo' ? 6 : 4.4, 1, car === 'limo' ? 2.4 : 4.4),
          [`car_${car}_back`]: view('from behind', -5, 1.3, 3.4),
          ...(car in CARS && {
            [`car_${car}_side`]: view('from the side', 0.3, 0.3, 6.6),
            [`car_${car}_above`]: view('from above', -2, 6.4, 3.2),
          }),
        },
      };
    }),
  },
  {
    name: 'What the player sees',
    scenes: [
      ...Object.entries({ ...CARS, ...MORE_CARS }).map(([car, name]) => ({
        set: (bench) => {
          bench.changeCar(car);
          bench.save.view = 'inside';
          bench.place(-120, 75.4, Math.PI / 2);
          bench.run(1.2, () => ({ gas: 0.7, steer: 0.1 }), false);
        },
        photos: { [`view_inside_${car}`]: { title: `Inside: ${name}` } },
      })),
      ...['behind', 'bonnet', 'far'].map((view) => ({
        set: (bench) => {
          bench.save.view = view;
          bench.place(-60, 3.4, Math.PI / 2);
          bench.run(2.2, () => ({ gas: 0.8 }), false);
        },
        photos: {
          [`view_${view}`]: {
            title: { behind: 'Behind the car', bonnet: 'On the bonnet', far: 'From far away' }[view],
          },
        },
      })),
      {
        set: (bench) => {
          bench.place(-60, 3.4, Math.PI / 2);
          bench.startJob('pizza');
          bench.run(2.5, bench.autopilot, false);
        },
        photos: { view_job: { title: 'On the way with a pizza, with the ring in sight' } },
      },
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.save.view = 'inside';
          chased(bench);
          const { car, police } = bench;
          drive(bench, 2, { gas: 0.3 });
          police.cars[0].place(car.x + 1.6, car.z - 9, car.yaw - 0.05);
          bench.run(0.05);
        },
        photos: { view_mirror_police: { title: 'Police in the mirror' } },
      },
    ],
  },
  {
    name: 'Other cars',
    scenes: [
      {
        set: (bench) => drive(bench, 2),
        photos: {
          traffic_front: {
            title: 'A car in traffic, from the front',
            look: ({ traffic: [, , , c] }) => facing(c, c.yaw, 8, 2, 1.5, 0.5, 48),
          },
          traffic_back: {
            title: 'A car in traffic, from behind',
            look: ({ traffic: [, , , c] }) => facing(c, c.yaw + Math.PI, 8, 2.2, 1.5, 0.5, 48),
          },
        },
      },
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          chased(bench);
          drive(bench, 5, { gas: 0.1 });
        },
        photos: {
          police_front: {
            title: 'Police, from the front',
            look: ({ police: { cars } }) => facing(cars[0], cars[0].yaw, 7, 2.6, 1, 0.6, 45),
          },
          police_back: {
            title: 'Police, from behind',
            look: ({ police: { cars } }) => facing(cars[0], cars[0].yaw + Math.PI, 7, 2.6, 1, 0.6, 45),
          },
        },
      },
      {
        set: (bench) => {
          bench.place(100, -147, Math.PI / 2);
          bench.startJob('thief');
          drive(bench, 3);
        },
        photos: {
          thief_back: {
            title: 'The thief',
            look: ({ thief: c }) => facing(c, c.yaw + Math.PI, 6.5, 2.4, 1, 0.6, 45),
          },
          thief_front: {
            title: 'The thief, from the front',
            look: ({ thief: c }) => facing(c, c.yaw, 6.5, 2.2, 1, 0.55, 45),
          },
        },
      },
    ],
  },
  {
    name: 'Jobs',
    scenes: [
      ...[
        ['ambulance', 'patient', 'Somebody waits for the ambulance'],
        ['bus', 'child', 'A child waits for the school bus', 'bus'],
        ['ducks', 'duck', 'A duck on the road'],
      ].map(([job, id, title, car = 'bean']) => ({
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.changeCar(car);
          bench.startJob(job);
          beforeStop(bench, 11);
          bench.run(0.6, () => ({ handbrake: true }), false);
        },
        photos: { [`job_${id}`]: { title, look: atStop(17, 4.5, 1) } },
      })),
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.changeCar('fireengine');
          bench.startJob('fire');
          beforeStop(bench, 0);
          bench.run(1.6, () => ({ handbrake: true }), false);
        },
        photos: {
          job_fire: {
            title: 'Water for a house that burns',
            look: ({ job: { stop } }) => {
              const { spot: s, building: b } = stop;
              return {
                from: [s.x + (s.x - b.x) * 0.5 + 9, 6, s.z + (s.z - b.z) * 0.5 + 9],
                at: [(s.x + b.x) / 2, 3, (s.z + b.z) / 2],
                fov: 62,
              };
            },
          },
        },
      },
    ],
  },
  {
    name: 'Weather',
    scenes: [
      ['weather_rain', 'Rain', { clouds: 1, rain: 1, wet: 1 }],
      ['weather_fog', 'Fog', { fog: 1 }],
      ['weather_ice', 'Ice on the road', { ice: 1, iceUp: 1 }],
    ].map(([id, title, weather]) => ({
      set: (bench) => {
        bench.setWeather(weather);
        bench.place(X, Z + 3.4, Math.PI / 2);
        bench.run(1, undefined, false);
      },
      photos: { [id]: { title } },
    })),
  },
  {
    name: 'Playing together',
    scenes: [
      {
        set: (bench) => {
          bench.place(-10, 219, Math.PI / 2);
          bench.friends = [
            ['pickup', 0xf2553d, 9, -3.6, 0.15],
            ['monster', 0x3fd0c9, -1, -5.5, 0],
            ['rocket', 0x2f8fd0, 8, 1.5, -0.12],
          ].map(([car, paint, ahead, side, turn], i) => {
            const friend = bench.friend(),
              { x, y, z } = bench.car;
            return () =>
              friend.show({ car, paint, x: x + ahead, y, z: z + side, yaw: Math.PI / 2 + turn, paused: i === 1 });
          });
          for (const show of bench.friends) show();
          bench.run(0.3, undefined, false);
        },
        photos: {
          together_street: {
            title: 'Four cars from four computers. One of them has a break',
            look: (bench) => {
              // Whoever says nothing for some seconds is gone.
              for (const show of bench.friends) show();
              const { x, z } = bench.car;
              return { from: [x + 24, 5, z + 4], at: [x + 2, 1.2, z - 2.5], fov: 45 };
            },
          },
        },
      },
      {
        set: (bench) => {
          bench.place(-30, 140, 0);
          bench.friends = [
            ['rocket', 0xffc93c, 26, 219],
            ['pickup', 0xf2553d, 12, 221],
            ['bean', 0x2f8fd0, 5, 217],
          ].map(([car, paint, x, z]) => {
            const friend = bench.friend();
            return () => friend.show({ car, paint, x, y: bench.car.y, z, yaw: Math.PI / 2 });
          });
          for (const show of bench.friends) show();
          // A game that the own car only watches.
          bench.together.match.receive({
            kind: 'match',
            id: 1,
            game: 'cops',
            phase: 'run',
            asker: 1,
            yes: [0, 1, 2, 3],
            rules: [0, 3, 1, 0],
            round: 0,
            clock: 60,
            total: 120,
            players: [1, 2, 3],
            robber: 1,
            held: 0,
            result: '',
            place: 0,
            course: '',
            list: [],
          });
          bench.run(0.3, undefined, false);
        },
        photos: {
          together_cops: {
            title: 'Cops and robbers: the raccoon marks the robber',
            look: (bench) => {
              for (const show of bench.friends) show();
              return { from: [37, 4.2, 224], at: [14, 1.2, 219], fov: 48 };
            },
          },
        },
      },
    ],
  },
  {
    name: 'Broken cars',
    scenes: [
      {
        set: (bench) => {
          bench.changeCar('bean');
          crash(bench, 1, 14);
        },
        photos: {
          crash_small: {
            title: 'After one crash',
            look: () => ({ from: [X + 5, 2, Z + 8], at: [X, 0.7, Z + 3.4], fov: 42 }),
          },
        },
      },
      {
        set: (bench) => {
          bench.changeCar('bean');
          crash(bench, 4, 21);
        },
        photos: {
          crash_big: {
            title: 'Broken, from the front',
            look: () => ({ from: [X + 5.5, 2.2, Z + 8.5], at: [X, 0.7, Z + 3.4], fov: 45 }),
          },
          crash_big_back: {
            title: 'Broken, from behind',
            look: () => ({ from: [X - 5.5, 2.2, Z + 8], at: [X, 0.7, Z + 3.4], fov: 45 }),
          },
        },
      },
      {
        set: (bench) => {
          bench.save.view = 'inside';
          crash(bench, 4, 21);
          bench.run(0.1);
        },
        photos: { crash_inside: { title: 'Broken, from inside' } },
      },
      ...['pickup', 'icecream', 'rocket', 'bus', 'limo'].map((car) => {
        const name = { ...CARS, ...MORE_CARS }[car],
          far = car === 'bus' ? 2 : car === 'limo' || car === 'icecream' ? 1.5 : 1.1;
        return {
          set: (bench) => {
            bench.changeCar(car);
            crash(bench, 4, 21);
          },
          photos: {
            [`crash_${car}`]: {
              title: `Broken: ${name}, from the front`,
              look: () => ({
                from: [X + 5.5 * far, 1 + 1.2 * far, Z + 3.4 + 5 * far],
                at: [X, 0.8 * far, Z + 3.4],
                fov: 45,
              }),
            },
            [`crash_${car}_back`]: {
              title: `Broken: ${name}, from behind`,
              look: () => ({
                from: [X - 5.5 * far, 1 + 1.2 * far, Z + 3.4 + 4.6 * far],
                at: [X, 0.8 * far, Z + 3.4],
                fov: 45,
              }),
            },
          },
        };
      }),
      {
        set: (bench) => {
          bench.changeCar('pickup');
          crash(bench, 4, 21);
        },
        photos: {
          crash_parts: {
            title: 'What lies in front of the wall afterwards',
            look: ({ layout: { pizzeria: p } }) => ({
              from: [p.x + 8, 4, p.z + p.d / 2 + 15],
              at: [p.x - 1, 0.3, p.z + p.d / 2 + 4],
              fov: 50,
            }),
          },
        },
      },
    ],
  },
  {
    name: 'People',
    scenes: [
      {
        set: (bench) => drive(bench, 1),
        photos: {
          ...Object.fromEntries(
            [0, 1, 2, 3, 4, 5].map((n) => [
              `person_${n + 1}`,
              {
                title: `Person ${n + 1}`,
                look: (bench) => {
                  const who = people(bench)[n];
                  return free(
                    bench,
                    [0.35, -0.35, 0.8, -0.8, 0].map((turn) => facing(who, who.yaw, 3.9, 1.8, 1.2, turn)),
                  );
                },
              },
            ]),
          ),
          person_back: {
            title: 'Somebody from behind',
            look: (bench) => facing(people(bench)[0], people(bench)[0].yaw + Math.PI, 3.6, 1.8, 1.05, 0.4),
          },
          people_street: {
            title: 'People on the pavement',
            look: (bench) => {
              const [, who] = people(bench);
              return free(
                bench,
                [0.25, -0.25, 0.6, -0.6].map((turn) => facing(who, who.yaw, 11, 2.2, 1.2, turn, 50)),
              );
            },
          },
        },
      },
      {
        set: (bench) => {
          const [p] = people(bench);
          bench.place(p.x - 6, p.z, Math.PI / 2);
          drive(bench, 0.1);
          dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }));
          dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyH' }));
          drive(bench, 0.45);
        },
        photos: {
          people_cheer: {
            title: 'Somebody who likes your horn',
            look: (bench) => facing(people(bench)[0], people(bench)[0].yaw, 4.2, 1.8, 1.4),
          },
        },
      },
    ],
  },
  ...ISLAND_GROUPS,
  SURPRISES,
];

/** Every id with everything about it, in the order of the album. */
export const PHOTOS = GROUPS.flatMap(({ name, scenes }) =>
  scenes.flatMap((scene) => Object.entries(scene.photos).map(([id, photo]) => ({ id, group: name, scene, ...photo }))),
);

/** The album as a text: docs/photos.md. */
export function album() {
  const times = Object.entries(TIMES),
    line = (cells) => `| ${cells.join(' | ')} |`;
  return `# Photo album

What the game looks like: the city, the big island, the cars and the people, at ${times.length} times of the day next to each other.

**See something you do not like?** Every photo has its name below it. Double-click the name to select all of it, copy
it, and say what is wrong: "\`car_bean_front_night\`: the lamps are too bright". Without the time at the end,
\`car_bean_front\` means all ${times.length} photos of that row. Click a photo to see it bigger.

**After a change** take the photos again. Nobody has to edit this page: it is written by the same command.

\`\`\`bash
npm run photos                        # all of them
npm run photos -- car_bean            # only those whose name starts like this
npm run photos -- car_bean_front_night view_inside
\`\`\`

The camera, the clock and chance are fixed, so a photo only changes when the game does. The list is in
\`tools/photoList.mjs\`.

${GROUPS.map(
  ({ name }) =>
    `- [${name}](#${name
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
      .replaceAll(' ', '-')})`,
).join('\n')}
${GROUPS.map(
  ({ name }) =>
    `\n## ${name}\n${PHOTOS.filter((p) => p.group === name)
      .map(({ id, title }) => {
        const file = (time) => `photos/${id}_${time}.webp`;
        return `\n### ${title}\n\n${[
          line(times.map(([, t]) => t.name)),
          line(times.map(() => '---')),
          line(times.map(([time]) => `[![${title}](${file(time)})](${file(time)})`)),
          line(times.map(([time]) => `\`${id}_${time}\``)),
        ].join('\n')}\n`;
      })
      .join('')}`,
).join('')}`;
}
