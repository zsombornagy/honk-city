// The moments for tools/frames.mjs. The page of the game reads this file too: `set` and `drive` run there, with the test bench.

export const MOMENTS = {
  town: {
    title: 'Through the middle of town',
    set: (bench) => bench.place(-120, 75.4, Math.PI / 2, 10),
    drive: () => ({ gas: 0.4 }),
  },
  town_rain: {
    title: 'The same in heavy rain',
    set: (bench) => {
      bench.setWeather({ clouds: 1, rain: 1, wet: 1 });
      bench.place(-120, 75.4, Math.PI / 2, 10);
    },
    drive: () => ({ gas: 0.4 }),
  },
  town_night: {
    title: 'The same at night',
    set: (bench) => {
      bench.setHour(23);
      bench.save.dayMode = 'night';
      bench.place(-120, 75.4, Math.PI / 2, 10);
    },
    drive: () => ({ gas: 0.4 }),
  },
  town_inside: {
    title: 'From inside, with the mirror',
    set: (bench) => {
      bench.save.view = 'inside';
      bench.place(-120, 75.4, Math.PI / 2, 10);
    },
    drive: () => ({ gas: 0.4 }),
  },
  town_inside_night: {
    title: 'From inside at night',
    set: (bench) => {
      bench.setHour(23);
      bench.save.dayMode = 'night';
      bench.save.view = 'inside';
      bench.place(-120, 75.4, Math.PI / 2, 10);
    },
    drive: () => ({ gas: 0.4 }),
  },
  chase: {
    title: 'A chase with all of the police',
    set: (bench) => {
      bench.startHunt(5);
      // Later there are more of them.
      for (let i = 0; i < 50; i++) {
        bench.place(i % 8 < 4 ? 219 : -219, 100, 0, 12);
        bench.run(2, () => ({ gas: 0.4 }), false);
      }
      bench.place(-120, 75.4, Math.PI / 2, 10);
      for (const [i, car] of bench.police.cars.entries()) car.place(-135 - i * 7, 75.4 + (i % 2) * 3, Math.PI / 2);
    },
    drive: () => ({ gas: 0.5 }),
  },
  friends: {
    title: 'Three others beside the car',
    set: (bench) => {
      bench.place(-120, 75.4, Math.PI / 2, 10);
      const all = ['pickup', 'rocket', 'monster'].map((car, i) => {
        const friend = bench.friend();
        return () => {
          const { x, y, z, yaw, vx, vz } = bench.car;
          friend.show({ car, x: x + 8 + i * 6, y, z: z - 3 + i * 2, yaw, vx, vz });
        };
      });
      window.each = () => all.forEach((show) => show());
    },
    drive: () => ({ gas: 0.4 }),
  },
  crash: {
    title: 'A broken car between its own pieces',
    set: (bench) => {
      const p = bench.layout.pizzeria;
      for (let i = 0; i < 5; i++) {
        bench.place(p.x - 5 + i * 3, p.z + p.d / 2 + 14, Math.PI + 0.12, 21);
        bench.run(1.2, undefined, false);
      }
    },
  },
  fire: {
    title: 'Water on a burning house',
    set: (bench) => {
      bench.startJob('fire');
      const { x, z } = bench.job.stop.spot;
      bench.place(x, z, 0);
      bench.run(0.8, () => ({ handbrake: true }), false);
    },
    drive: () => ({ handbrake: true }),
  },
  towers: {
    title: 'Between the glass towers',
    set: (bench) => bench.stand(bench.island.onWay('Glass Street', 0.3), 12),
    drive: () => ({ gas: 0.4 }),
  },
  oldtown: {
    title: 'The old town in the evening',
    set: (bench) => {
      bench.setHour(19.4);
      bench.save.dayMode = 'evening';
      bench.stand(bench.island.onWay('Clock Lane', 0.12), 5);
    },
    drive: () => ({ gas: 0.2 }),
  },
  forest: {
    title: 'Fast through the forest',
    set: (bench) => {
      bench.changeCar('rocket');
      bench.stand(bench.island.onWay('Lake Road', 0.3), 28);
    },
    drive: () => ({ gas: 0.8 }),
  },
  mountain: {
    title: 'Down from the mountain, with everything in sight',
    set: (bench) => bench.stand(bench.island.onWay('Yodel Climb', 0.73, { back: true }), 10),
    drive: () => ({ gas: 0.2 }),
  },
  meadow: {
    title: 'Off the road through grass and trees',
    set: (bench) => {
      bench.changeCar('monster');
      bench.stand(bench.island.onWay('Lake Road', 0.5), 16);
    },
    drive: () => ({ gas: 0.8, steer: 0.4 }),
  },
  plane: {
    title: 'Low over the city by plane',
    set: (bench) => {
      bench.boardPlane();
      Object.assign(bench.plane, { x: -300, z: 40, y: 60, yaw: Math.PI / 2, speed: 40, vy: 0, flying: true });
    },
  },
  plane_high: {
    title: 'High over the island by plane',
    set: (bench) => {
      bench.boardPlane();
      Object.assign(bench.plane, { x: 100, z: 300, y: 220, yaw: Math.PI, speed: 40, vy: 0, flying: true });
    },
  },
  train: {
    title: 'By train',
    set: (bench) => {
      bench.boardTrain(0);
      bench.run(12, () => ({ gas: 1 }), false);
    },
    drive: () => ({ gas: 1 }),
  },
};
