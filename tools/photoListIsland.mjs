// The part of the photo album that shows the big island. See photoList.mjs for how it works.

/** Heights are metres over the ground or the water at that place. */
const over = ({ land }, [x, up, z]) => [x, Math.max(land.height(x, z), -0.9) + up, z];
const view = (title, from, at, fov = 55) => ({
  title,
  look: ({ island }) => ({ from: over(island, from), at: over(island, at), fov }),
});
/**
 * Standing on a road, or `side` metres to the right of its middle and `up` above it, looking `ahead` along it. The
 * height counts from the road, so this works on bridges and in the tunnel.
 */
const road = (title, name, part, options = {}) => {
  const { back, side = 2, up = 1.9, ahead = 40, aimSide = 0, aimUp = 1.5, fov = 60 } = options;
  return {
    title,
    look: ({ island: { onWay } }) => {
      const here = onWay(name, part, { back, aside: side }),
        // How much of this road the metres ahead are
        [a, b] = [onWay(name, 0.5, { aside: 0 }), onWay(name, 0.501, { aside: 0 })],
        step = (ahead / Math.hypot(a.x - b.x, a.z - b.z)) * 0.001 * (back ? -1 : 1),
        there = onWay(name, Math.min(1, Math.max(0, part + step)), { back, aside: aimSide });
      return { from: [here.x, here.y + up, here.z], at: [there.x, there.y + aimUp, there.z], fov };
    },
  };
};
/** In front of the first building that `wanted` picks. `turn` looks at it from the side. */
const house = (title, wanted, { far = 20, up = 3, at = 0.45, turn = 0.5, fov = 50, n = 0 } = {}) => ({
  title,
  look: ({ island: { country } }) => {
    const b = country.buildings.filter(wanted)[n],
      yaw = (b.yaw ?? 0) + turn;
    return {
      from: [b.x + Math.sin(yaw) * (far + b.d / 2), b.y + up, b.z + Math.cos(yaw) * (far + b.d / 2)],
      at: [b.x, b.y + b.h * at, b.z],
      fov,
    };
  },
});
const kind = (k) => (b) => b.kind === k;
const sign = (s) => (b) => b.sign === s;
/** Cars and people are only where the player is, and they need a moment to get going. */
const near =
  (name, part, seconds = 3) =>
  (bench) => {
    bench.save.stats.pizzas = 1;
    bench.stand(bench.island.onWay(name, part));
    bench.run(seconds, () => ({ brake: 0, handbrake: true }), false);
  };
const drive = (name, part, options) => (bench) => {
  const { view = 'behind', speed = 14, back, car, seconds = 0.8 } = options ?? {};
  bench.save.stats.pizzas = 1;
  bench.save.view = view;
  if (car) bench.changeCar(car);
  bench.stand(bench.island.onWay(name, part, { back }), speed);
  bench.run(seconds, () => ({ gas: 0.5 }), false);
};
const nearest = (list, { car }) =>
  list.toSorted((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z));
const facing = (p, yaw, far, up, at, turn, fov) => ({
  from: [p.x + Math.sin(yaw + turn) * far, p.y + up, p.z + Math.cos(yaw + turn) * far],
  at: [p.x, p.y + at, p.z],
  fov,
});
/** At a station: metres along the rails to the road, metres to the side of the platform, and metres up. */
const station = (title, number, from, at, fov = 55) => ({
  title,
  look: ({ railway }) => {
    const { s, side, toRoad } = railway.stations[number],
      place = ([along, out, up]) => {
        const { x, y, z } = railway.beside(s + toRoad * along, side * out);
        return [x, y + up, z];
      };
    return { from: place(from), at: place(at), fov };
  },
});

/** High over the bay, on the way to the city. */
const inTheAir = (bench, kind) => {
  bench.boardPlane(kind);
  Object.assign(bench.plane, { x: 330, y: 150, z: 420, speed: 60, flying: true });
  bench.plane.point(-2.5);
  bench.run(1.2, () => ({ lift: 0 }), false);
};
export const ISLAND_GROUPS = [
  {
    name: 'The big island',
    scenes: [
      {
        photos: {
          isle_from_south: view('From the south', [100, 420, 1250], [100, 0, -500]),
          isle_from_east: view('From the east', [2300, 480, -700], [200, 0, -760]),
          isle_from_north: view('From the north', [150, 520, -2900], [100, 0, -700]),
          isle_from_west: view('From the west', [-2000, 480, -700], [200, 0, -760]),
          isle_from_above: {
            title: 'Straight down',
            look: () => ({ from: [96, 1250, -760], at: [96, 0, -761], fov: 95 }),
          },
          isle_bay: view('Honk City in its bay', [520, 170, 420], [20, 0, -120]),
          isle_from_city: view('Seen from the beach of Honk City', [100, 2.2, -258], [60, 60, -900]),
          isle_from_summit: view('The view from Muffin Top', [-660, 5, -1560], [100, 0, -500], 65),
        },
      },
    ],
  },
  {
    name: 'Bridges and the tunnel',
    scenes: [
      {
        photos: {
          bridge_north: view('North Bridge', [215, 6, -262], [140, 14, -322]),
          bridge_north_road: road('On the North Bridge', 'North Bridge', 0.1, { ahead: 70, aimUp: 5 }),
          bridge_east: view('East Bridge', [262, 5, -222], [325, 16, -144]),
          bridge_east_road: road('On the East Bridge', 'East Bridge', 0.03, { ahead: 70, aimUp: 6 }),
          bridge_west: view('West Bridge', [-265, 5, 222], [-330, 12, 144]),
          bridge_west_road: road('On the West Bridge', 'West Bridge', 0.03, { ahead: 70, aimUp: 6 }),
          bridge_river: view('Over the river', [590, 13, -500], [533, 2, -562]),
          bridge_canyon: view('Canyon Bridge from the side', [860, 6, -1462], [764, -4, -1506]),
          bridge_canyon_below: view('Canyon Bridge from the canyon', [845, 3, -1520], [764, 16, -1506], 65),
          tunnel_mouth: road('Into the Mole Tunnel', 'Mole Tunnel', 0.115, { ahead: 60, up: 2.4, aimUp: 3 }),
          tunnel_inside: road('In the Mole Tunnel', 'Mole Tunnel', 0.5, { ahead: 60, up: 2.2, aimUp: 2 }),
          tunnel_out: road('The desert at the end of the tunnel', 'Mole Tunnel', 0.83, {
            ahead: 60,
            up: 2.2,
            aimUp: 2,
          }),
        },
      },
    ],
  },
  {
    name: 'Mountains',
    scenes: [
      {
        photos: {
          mountain_bends: view('All the bends of Yodel Climb', [-560, 95, -900], [-570, 0, -1190], 60),
          mountain_bends_above: view('The bends from above', [-560, 330, -1080], [-575, 0, -1180], 60),
          mountain_hairpin: road('Around a hairpin', 'Yodel Climb', 0.27, { ahead: 45 }),
          mountain_rail: road('The valley over the guardrail', 'Yodel Climb', 0.62, { ahead: 50, up: 2.6, aimUp: 0 }),
          mountain_pass: road('On Muffin Pass', 'Muffin Pass', 0.36, { ahead: 60 }),
          mountain_pass_down: road('Down to the desert', 'Muffin Pass', 0.86, { ahead: 70, up: 3, aimUp: 0 }),
          mountain_track: road('The track to the top', 'Summit Track', 0.45, { ahead: 50 }),
          mountain_snow: view('In the snow', [-606, 5, -1510], [-690, 6, -1590]),
          mountain_peak: view('Muffin Top from the valley', [-330, 4, -900], [-690, 60, -1590], 45),
        },
      },
    ],
  },
  {
    name: 'Forest, water and fields',
    scenes: [
      {
        photos: {
          forest_road: road('Pine Road', 'Pine Road', 0.4, { ahead: 60, aimUp: 3 }),
          forest_mushroom: road('Mushroom Road', 'Mushroom Road', 0.3, { ahead: 60, aimUp: 3 }),
          forest_inside: view('Between the trees', [-640, 1.8, -330], [-600, 4, -300], 65),
          forest_above: view('Over the forest', [-480, 60, -200], [-740, 0, -420], 60),
          forest_track: road('The forest track', 'Squirrel Rally', 0.4, { ahead: 45, aimUp: 2 }),
          lake_shore: view('At the shore of Lake Splosh', [30, 2.4, -768], [150, 2, -905], 60),
          lake_above: view('Lake Splosh from above', [-60, 90, -660], [130, 0, -900], 60),
          lake_fishing: view('Somebody fishes in Lake Splosh', [103, 2.2, -759], [94, 0.6, -774], 55),
          lake_fishing_road: view('The fishing spot from Lake Road', [106, 2.4, -738], [95, 1, -772], 50),
          river_bar: view('The Damp Duck at the river', [491, 2.2, -553], [505, 1.2, -541], 62),
          river_bar_tables: view('Tables with a view of the railway bridge', [508, 2.3, -549], [517, 1, -490], 62),
          river_bar_bridge: view('The bar from the road bridge', [514, 3.4, -563], [504, 1, -541], 55),
          beach_south: {
            title: 'The beach in the south of Honk City',
            look: () => ({ from: [92, 2.4, 297], at: [82, 0.8, 309], fov: 62 }),
          },
          beach_south_path: {
            title: 'The way from the last street to the beach',
            look: () => ({ from: [71, 3.4, 219], at: [82, 0.5, 300], fov: 50 }),
          },
          river_above: view('The river', [590, 60, -330], [490, 0, -480], 60),
          river_low: view('On the river bank', [486, 2.6, -350], [520, 0, -440], 60),
          river_mouth: view('Where the river meets the sea', [560, 35, 560], [485, 0, 330], 60),
          coast_beach: view('A beach on the island', [1385, 2.4, 40], [1395, 1, -150], 60),
          fields_above: view('Fields of Cabbage Corner', [-60, 45, -560], [-150, 0, -700], 60),
          fields_ground: {
            title: 'Between sunflowers and wheat',
            look: ({ island: { country, land } }) => {
              const f = country.fields.find((f) => f.crop === 'sunflower');
              return {
                from: [f.x - 26, land.height(f.x - 26, f.z + 27) + 2.6, f.z + 27],
                at: [f.x + 8, land.height(f.x, f.z) + 0.8, f.z],
                fov: 60,
              };
            },
          },
          meadow_ground: view('Grass, bushes and hills', [330, 1.7, -500], [420, 6, -640], 60),
        },
      },
    ],
  },
  {
    name: 'Desert',
    scenes: [
      {
        photos: {
          desert_road: road('Mesa Road', 'Mesa Road', 0.3, { ahead: 60, aimUp: 3 }),
          desert_above: view('The desert from above', [700, 120, -1130], [800, 0, -1600], 60),
          desert_mesa: view('A table mountain', [880, 4, -1330], [950, 26, -1262], 60),
          desert_dunes: view('Dunes and cacti', [600, 3.5, -1230], [700, 2, -1180], 60),
          desert_canyon: view('The canyon from its edge', [900, 14, -1470], [1010, -14, -1465], 65),
          desert_canyon_floor: road('On the floor of the canyon', 'Canyon Run', 0.42, { ahead: 45, aimUp: 3 }),
          desert_speedway: road('Hot Tyre Speedway', 'Hot Tyre Speedway', 0.12, { ahead: 70 }),
          desert_speedway_above: view('The speedway from above', [960, 130, -1560], [960, 0, -1760], 65),
        },
      },
    ],
  },
  {
    name: 'The highway',
    scenes: [
      {
        photos: {
          ring_city: road('From Honk City out to the highway', 'South Bridge', 0.12, { ahead: 60 }),
          ring_above: view('The highway and Honk City', [330, 90, 800], [-60, 0, 420], 60),
          ring_sea: road('Four lanes, and nobody comes the other way', 'Whoosh Ring South', 0.52, { ahead: 90 }),
          ring_bridge: view('A long bridge in the north', [330, 46, -2350], [720, 8, -2180], 60),
          ring_exit: road('An exit, always on the right', 'Whoosh Ring South', 0.95, { ahead: 70, side: 5 }),
        },
      },
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.changeCar('needle');
          bench.stand(bench.island.onWay('Whoosh Ring North', 0.16), 82);
          bench.run(0.5, () => ({ gas: 1 }), false);
        },
        photos: { ring_fast: { title: 'Nearly 300 km/h' } },
      },
    ],
  },
  {
    name: 'Tootopolis',
    scenes: [
      {
        photos: {
          toot_above: view('Tootopolis from above', [640, 130, 260], [930, 20, -40]),
          toot_skyline: view('The skyline from the river', [610, 8, 60], [930, 45, -40]),
          toot_from_road: road('Arriving over the East Bridge', 'East Bridge', 0.86, { ahead: 60, aimUp: 12 }),
          toot_above_roofs: view('Between the towers', [1010, 95, 60], [900, 30, -90], 65),
        },
      },
      {
        set: near('Glass Street', 0.4, 6),
        photos: {
          toot_street: road('Glass Street', 'Glass Street', 0.3, { ahead: 60, aimUp: 6, fov: 65 }),
          toot_avenue: road('Rocket Avenue', 'Rocket Avenue', 0.3, { ahead: 60, aimUp: 6, fov: 65 }),
          toot_pavement: view('On the pavement', [835, 1.7, -81], [880, 3, -76], 60),
          toot_tower_door: house('At the foot of Toot Tower', (b) => b.h > 150, {
            far: 24,
            up: 2,
            at: 0.04,
            turn: 0.4,
          }),
          toot_tower: house('Toot Tower', (b) => b.h > 150, { far: 190, up: 40, at: 0.5, turn: 2.2, fov: 55 }),
          toot_glass: house('Glass and steel', kind('skyscraper'), { far: 60, up: 6, turn: 0.6, fov: 65, n: 2 }),
          toot_duck: house('The Golden Duck', kind('statue'), { far: 24, up: 3, at: 0.5, turn: 0.3 }),
        },
      },
    ],
  },
  {
    name: 'Old Crumbleton',
    scenes: [
      {
        photos: {
          old_above: view('Old Crumbleton from above', [930, 80, -540], [930, 0, -760]),
          old_wall: view('Outside the wall', [1080, 3, -640], [1000, 6, -690], 60),
          old_gate: road('Through the South Gate', 'South Gate', 0.2, { ahead: 40, aimUp: 4 }),
        },
      },
      {
        set: near('Baker Lane', 0.6, 6),
        photos: {
          old_lane: road('Baker Lane', 'Baker Lane', 0.12, { ahead: 40, aimUp: 3.5, side: 1 }),
          old_ring: road('Candle Lane', 'Candle Lane', 0.35, { ahead: 30, aimUp: 4, side: 1 }),
          old_market: view('The market square', [948, 2.4, -748], [905, 5, -780], 70),
          old_town_hall: house('The town hall', kind('townHall'), { far: 23, up: 2.4, at: 0.8 }),
          old_church: house('Bell Church', kind('church'), { far: 21, up: 2.4, at: 1.3, turn: 0.7, fov: 74 }),
          old_timber: house('Timber houses', kind('timber'), { far: 7, up: 1.8, at: 0.5, turn: 0, fov: 80, n: 6 }),
        },
      },
    ],
  },
  {
    name: 'Villages',
    scenes: [
      {
        set: near('Cabbage Road', 0.86),
        photos: {
          village_cabbage: road('Cabbage Corner', 'Cabbage Road', 0.8, { ahead: 50 }),
          village_cabbage_above: view('Cabbage Corner from above', [-160, 38, -450], [-250, 0, -560]),
          village_church: house('Cabbage Chapel', kind('church'), {
            far: 17,
            up: 2.4,
            at: 0.9,
            turn: 0.6,
            fov: 60,
            n: 1,
          }),
          village_barn: house('A barn', kind('barn'), { far: 15, up: 2.2, turn: 0.6 }),
          village_eggs: house('Eggs & Legs', sign('EGGS & LEGS'), { far: 13, up: 2.2, turn: -0.5 }),
        },
      },
      {
        set: near('Duck Road', 0.8),
        photos: {
          village_pondside: road('Pondside', 'Duck Road', 0.68, { ahead: 50 }),
          village_pondside_above: view('Pondside from above', [320, 38, -540], [235, 0, -620]),
          village_wet_duck: house('The Wet Duck', sign('THE WET DUCK'), { far: 13, up: 2.2 }),
        },
      },
      {
        set: near('Mill Road', 0.86),
        photos: {
          village_windmill: road('Windmill End', 'Mill Road', 0.72, { ahead: 50, aimUp: 4 }),
          village_windmill_above: view('Windmill End from above', [1130, 40, -810], [1235, 2, -900]),
          village_mill: house('A windmill', kind('windmill'), { far: 24, up: 2.4, at: 0.7, turn: -0.4, fov: 60 }),
        },
      },
      {
        set: near('Canyon Bridge', 0.94),
        photos: {
          village_dusty: road('Dusty Spoon', 'Canyon Bridge', 0.86, { ahead: 50 }),
          village_dusty_above: view('Dusty Spoon from above', [860, 40, -1520], [785, 0, -1605]),
          village_diner: house('The diner', kind('diner'), { far: 15, up: 2.4, at: 0.6 }),
          village_fuel: house('Glug Glug Fuel', kind('fuel'), { far: 17, up: 2.4, at: 0.5 }),
        },
      },
      {
        set: near('Yodel Climb', 0.93),
        photos: {
          village_alp: road('Yodel Hut', 'Yodel Climb', 0.965, { ahead: 45 }),
          village_alp_above: view('Yodel Hut from above', [-470, 45, -1330], [-565, 0, -1400]),
          village_hut: house('The hut itself', sign('YODEL HUT'), { far: 14, up: 2.2, turn: -0.5 }),
        },
      },
    ],
  },
  {
    name: 'Driving on the island',
    scenes: [
      { set: drive('North Bridge', 0.12), photos: { trip_bridge: { title: 'Over the North Bridge' } } },
      {
        set: drive('Yodel Climb', 0.5, { view: 'inside' }),
        photos: { trip_climb_inside: { title: 'Up the mountain, from inside' } },
      },
      { set: drive('Yodel Climb', 0.42), photos: { trip_climb: { title: 'Up the mountain' } } },
      { set: drive('Mole Tunnel', 0.35), photos: { trip_tunnel: { title: 'Through the tunnel' } } },
      {
        set: drive('Canyon Run', 0.38, { car: 'pickup' }),
        photos: { trip_canyon: { title: 'Through the canyon' } },
      },
      {
        set: drive('Summit Track', 0.7, { car: 'monster', speed: 9 }),
        photos: { trip_snow: { title: 'Through the snow' } },
      },
      { set: drive('Mushroom Road', 0.55), photos: { trip_forest: { title: 'Through the forest' } } },
      { set: drive('Clock Lane', 0.15, { speed: 6 }), photos: { trip_old_town: { title: 'Through the old town' } } },
      {
        set: (bench) => {
          drive('Glass Street', 0.2)(bench);
          bench.run(3, () => ({ gas: 0.3 }), false);
        },
        photos: { trip_new_town: { title: 'Through Tootopolis' } },
      },
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.changeCar('rocket');
          bench.startJob('race:speedway');
          const { x, z, yaw } = bench.job.definition.course.start;
          bench.stand({ x, z, yaw, y: bench.island.land.height(x, z) });
          bench.run(3, bench.racer(1), false);
        },
        photos: { trip_race: { title: 'A race on the speedway' } },
      },
      {
        set: (bench) => {
          bench.save.stats.pizzas = 1;
          bench.startJob('hikers');
          const { x, z, yaw } = bench.job.stop.spot;
          const y = bench.island.land.height(x, z);
          bench.stand({ x: x - Math.sin(yaw) * 16, z: z - Math.cos(yaw) * 16, yaw, y });
          bench.run(0.6, () => ({ handbrake: true }), false);
        },
        photos: { trip_hiker: { title: 'A lost hiker' } },
      },
      {
        set: near('Cloud Street', 0.5, 14),
        photos: {
          trip_traffic: {
            title: 'A car in Tootopolis',
            look: (bench) => {
              const [c] = nearest(bench.countryTraffic, bench);
              return facing(c, c.yaw, 8.5, 2.2, 1.4, 0.5, 55);
            },
          },
          trip_people: {
            title: 'People of Tootopolis',
            look: (bench) => {
              const [p] = nearest(bench.people, bench);
              return facing(p, p.yaw, 7, 1.8, 1.2, 0.4, 50);
            },
          },
        },
      },
    ],
  },
  {
    name: 'The coast, meadows and mist',
    scenes: [
      {
        photos: {
          coast_headland: {
            title: 'The big headland',
            look: () => ({ from: [250, 60, 470], at: [95, 0, 262], fov: 50 }),
          },
          coast_south: { title: 'The south coast', look: () => ({ from: [120, 120, 520], at: [60, 0, 200], fov: 55 }) },
          coast_bay: {
            title: 'The bay in the east',
            look: () => ({ from: [240, 60, 340], at: [330, 0, 150], fov: 55 }),
          },
          coast_corner: {
            title: 'A corner of town',
            look: () => ({ from: [-300, 32, 300], at: [-205, 0, 205], fov: 55 }),
          },
          coast_meadow: {
            title: 'Flowers behind the beach',
            look: () => ({ from: [240, 1.3, 14], at: [244, 0.5, 26], fov: 55 }),
          },
          coast_beam: {
            title: 'A ring on the road, and its beam in the sky',
            look: ({ layout: { garage } }) => ({
              from: [garage.stop.x - 32, 3, garage.stop.z + 2],
              at: [garage.stop.x, 9, garage.stop.z],
              fov: 62,
            }),
          },
          coast_forest_mist: view('Between hills in the forest', [-690, 32, -250], [-650, 24, -330], 60),
        },
      },
    ],
  },
  {
    name: 'Bumpy Landing, the airport',
    scenes: [
      {
        photos: {
          fly_airport: view('The airport from above', [900, 90, 420], [850, 0, 240], 60),
          fly_runway: view('Along the runway', [632, 3, 363], [900, 5, 363], 60),
        },
      },
      {
        photos: { fly_planes: view('Three planes wait for their pilots', [906, 7, 352], [868, 2, 315], 50) },
      },
      ...[
        ['fly', 'stunt', 'The stunt plane', 11],
        ['fly_jet', 'jet', 'The jet', 13],
        ['fly_sea', 'sea', 'The seaplane', 13],
      ].map(([id, kind, title, far]) => ({
        set: (bench) => inTheAir(bench, kind),
        photos: {
          [`${id}_behind`]: { title: `${title} in the air` },
          [`${id}_beside`]: {
            title,
            look: ({ plane }) => facing(plane, plane.yaw, far, 2.5, 1, 0.8, 50),
          },
        },
      })),
      {
        set: (bench) => {
          inTheAir(bench, 'stunt');
          bench.plane.lever = 1;
          bench.run(2.6, () => ({ lift: 1 }), false);
        },
        photos: { fly_loop: { title: 'At the top of a loop' } },
      },
      {
        set: (bench) => {
          bench.save.view = 'inside';
          inTheAir(bench, 'stunt');
        },
        photos: { fly_inside: { title: 'From the seat of the pilot' } },
      },
    ],
  },
  {
    name: 'The Rumble Bowl, the stadium',
    scenes: [
      {
        photos: {
          stadium_gate: view('The gate of the stadium', [810, 4, -232], [810, 4, -270], 60),
          stadium_above: view('The stadium from above', [752, 52, -222], [812, 0, -300], 55),
        },
      },
      {
        set: (bench) => {
          bench.place(786, -300, Math.PI / 2, 8);
          bench.run(0.8, () => ({ gas: 0.6 }), false);
        },
        photos: { stadium_ball: { title: 'A ball as large as a car' } },
      },
    ],
  },
  {
    name: 'The Kettle Express',
    scenes: [
      {
        set: (bench) => {
          bench.boardTrain(1);
          bench.run(0.5, undefined, false);
        },
        photos: { rail_station: station('A station', 1, [34, 20, 7], [-4, 3, 1.5]) },
      },
      {
        set: (bench) => {
          bench.boardTrain(5);
          for (const goods of [3, 4]) bench.freight.load(goods);
          bench.run(1, undefined, false);
        },
        photos: {
          rail_goods: {
            title: 'The crane loads the waggon',
            look: ({ train }) => facing(train.waggonPlace(1), train.pose.yaw, 14, 4, 1.4, 2.2, 55),
          },
        },
      },
      {
        set: (bench) => {
          bench.boardTrain(0);
          bench.run(20, () => ({ gas: 1 }), false);
        },
        photos: {
          rail_behind: { title: 'On the way to the bridge' },
          rail_beside: {
            title: 'The engine',
            look: ({ train }) => facing(train.pose, train.pose.yaw, 13, 3, 1.8, 0.75, 50),
          },
        },
      },
      {
        set: (bench) => {
          bench.save.view = 'inside';
          bench.boardTrain(0);
          bench.run(20, () => ({ gas: 1 }), false);
        },
        photos: { rail_inside: { title: 'Out of the window of the driver' } },
      },
      {
        set: (bench) => {
          const c = bench.railway.crossings[4],
            { pose } = bench.train;
          bench.car.place(c.x + 60, c.z + 60, 0, c.y + 1);
          pose.place(c.s - 110);
          const down = () => bench.crossings.closed.find((b) => Math.hypot(b.x - c.x, b.z - c.z) < 12),
            // Its own driver may want to stop at a station.
            roll = (seconds, control) => {
              pose.speed = 12;
              bench.run(seconds, control, false);
            };
          for (let i = 0; i < 80 && !down(); i++) roll(0.1);
          const b = down();
          bench.barrier = b;
          bench.car.place(b.x - Math.sin(b.yaw) * 9, b.z - Math.cos(b.yaw) * 9, b.yaw, b.y + 0.3);
          for (let i = 0; i < 26; i++) roll(0.1, () => ({ handbrake: true }));
        },
        photos: {
          rail_crossing: { title: 'The barriers are down' },
          rail_crossing_side: {
            title: 'The barriers are down, from the side',
            look: ({ barrier: b }) => ({
              from: [b.x + Math.sin(b.yaw - 2.2) * 15, b.y + 4, b.z + Math.cos(b.yaw - 2.2) * 15],
              at: [b.x, b.y + 1, b.z],
              fov: 55,
            }),
          },
        },
      },
    ],
  },
];
