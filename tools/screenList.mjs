// What is in the album of screens, docs/screens.md. Both sides read this file: Node for the names, and the page of the
// game for `set`, which runs there and gets the test bench. An id never changes its meaning: people point at pictures
// with it.
import { beforeStop, crash } from './photoList.mjs';

/** `sharp`: pixels of the picture for one pixel of the page, as on a phone. `width` is how wide the album shows it. */
export const SIZES = {
  computer: { name: 'Computer', page: { width: 1280, height: 720 }, shown: 520 },
  phone: { name: 'Phone', page: { width: 740, height: 360, phone: true, sharp: 1.5 }, shown: 400 },
  upright: { name: 'Phone, held upright', page: { width: 360, height: 740, phone: true, sharp: 1.5 }, shown: 150 },
};

// ---- Hands ---------------------------------------------------------------------------------------
/** Presses the button with this text on the open screen. */
const press = (text) => {
  const all = [...document.querySelectorAll('.screen button')],
    found = all.find((b) => b.textContent.includes(text));
  if (!found) throw new Error(`No button "${text}" but ${all.map((b) => b.textContent).join(', ')}`);
  found.click();
};
const pause = (bench, ...buttons) => {
  now(bench);
  bench.pause();
  buttons.forEach(press);
};
/** To the end of a long screen. */
export const further = () => {
  for (const e of document.querySelectorAll('.panel, .places')) e.scrollTop = e.scrollHeight;
};
/** Real seconds, for what does not wait for the clock of the game. */
const until = async (ask) => {
  for (let i = 0; i < 200 && !ask(); i++) await new Promise((done) => setTimeout(done, 25));
  if (!ask()) throw new Error(`Waited too long for ${ask}`);
};
/** Drives on until something can be read in the box of the job. */
const runUntil = (bench, text, control, seconds = 60) => {
  const box = document.querySelector('.job');
  for (let t = 0; t < seconds && !text.test(box.textContent); t += 0.25) bench.run(0.25, control, false);
  if (!text.test(box.textContent)) throw new Error(`Never said ${text}, but "${box.textContent}"`);
};
/** The last moment is drawn, and old messages are gone: they go by the clock on the wall. */
const now = (bench, control, seconds = 0.1) => {
  bench.clearToasts();
  bench.run(seconds, control);
};

// ---- Somebody who has played for a while -----------------------------------------------------------
const played = (bench) => {
  const { save } = bench;
  Object.assign(save, {
    money: 340,
    cars: ['bean', 'wagon', 'pickup'],
    goals: ['pizza1', 'taxi1', 'fire1', 'race1'],
    found: ['oldtown', 'airport'],
    medals: { block: 3, zigzag: 1 },
  });
  Object.assign(save.stats, { pizzas: 7, taxi: 3, fires: 1, ducks: 4, races: 2, honks: 31, longestHunt: 2 });
  // What this makes of the goals is no news.
  now(bench);
};
const pizza = (bench) => {
  played(bench);
  bench.place(-60, 3.4, Math.PI / 2);
  bench.startJob('pizza');
  bench.run(5, bench.autopilot, false);
};

// ---- Things to hold in the hands -------------------------------------------------------------------
const pad = (id, axes, buttons, mapping = '') => ({
  id,
  index: 0,
  mapping,
  connected: true,
  axes: Array(axes).fill(0),
  buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })),
});
const wheel = () => {
  window.pads = [
    pad('Thrustmaster T248 (Vendor: 044f Product: b696)', 6, 25),
    null,
    pad('Shifter (Vendor: 044f Product: b68b)', 2, 14),
    null,
  ];
  return window.pads;
};
const slide = (bench, on, axis, ...values) => {
  for (const v of values) {
    const from = on.axes[axis];
    for (let k = 1; k <= 12; k++) {
      on.axes[axis] = from + ((v - from) * k) / 12;
      bench.tick();
    }
  }
};
const push = (bench, on, i) => {
  for (const pressed of [true, false]) {
    on.buttons[i] = { pressed, value: pressed ? 1 : 0 };
    for (let k = 0; k < 5; k++) bench.tick();
  }
};
/** Answers the setup up to its last question. */
const setUpWheel = (bench) => {
  const [w, , stick] = wheel();
  bench.play();
  bench.pause();
  bench.openWheelSetup();
  bench.tick();
  press('Start setup');
  bench.tick();
  slide(bench, w, 0, -0.4, 0.4, 0);
  for (const axis of [5, 1, 4]) {
    w.axes[axis] = 0.98;
    bench.tick();
    slide(bench, w, axis, -1, 1);
    for (let k = 0; k < 20; k++) bench.tick();
  }
  for (const i of [0, 1, 2, 3, 4, 5, 7]) push(bench, stick, i);
  for (const i of [1, 0, 3, 4, 5, 6, 8, 9, 13, 10, 11, 12]) push(bench, w, i);
};
const controller = () => {
  window.pads = [pad('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 4, 17, 'standard')];
};

// ---- Friends -------------------------------------------------------------------------------------
/** Three others in the room. They say where they are until the picture is taken: whoever is silent for seconds is gone. */
const friends = (bench, places) => {
  const all = [
    ['pickup', 0xf2553d],
    ['rocket', 0x2f8fd0],
    ['monster', 0x3fd0c9],
  ].map(([car, paint], i) => {
    const friend = bench.friend();
    return () => {
      const { x, y, z, yaw } = bench.car,
        [ahead, side] = places[i],
        [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      friend.show({
        car,
        paint,
        x: x + ahead * s - side * c,
        y,
        z: z + ahead * c + side * s,
        yaw,
        paused: i === 2,
      });
    };
  });
  const show = () => all.forEach((f) => f());
  show();
  setInterval(show, 100);
};
const room = (
  bench,
  places = [
    [9, -3.4],
    [16, 0],
    [-9, 0],
  ],
) => {
  played(bench);
  bench.place(-60, 3.4, Math.PI / 2);
  friends(bench, places);
  bench.run(0.3, undefined, false);
};
/** A game with everybody, as the referee tells it. */
const GAME = {
  kind: 'match',
  id: 1,
  phase: 'ready',
  asker: 1,
  yes: [1, 0, 2, 3],
  rules: [0, 3, 1, 0],
  round: 0,
  clock: 2.4,
  total: 120,
  players: [0, 1, 2, 3],
  robber: 0,
  held: 0,
  found: [],
  teams: [0, 1, 2, 3],
  score: [],
  result: '',
  place: 20,
  course: 'block',
  cars: [],
  list: [],
};
const match = async (bench, game, { runs = 74, ...more }, phase = 'run') => {
  const state = {
    ...GAME,
    game,
    ...more,
  };
  const { match } = bench.together;
  match.receive(state);
  await until(() => !bench.rescuing);
  // The others need a moment to say where they are now.
  await new Promise((done) => setTimeout(done, 600));
  if (phase !== 'ready') {
    match.receive({ ...state, phase: 'run', clock: runs });
    bench.run(1.5, () => ({ gas: 0.5 }), false);
  }
  if (phase === 'over') {
    bench.clearToasts();
    match.receive({ ...state, phase, clock: 5, result: 'away', list: [[0, 120]] });
    bench.run(0.1);
  } else {
    if (phase === 'ready') bench.run(0.1);
    else now(bench, () => ({ gas: 0.5 }), 0.3);
  }
};

/** `set` brings the game there. It begins in the car, only the first group begins at the title. `loading`: the page is still on its way, and `script` never arrives, or not at all. */
export const SCREENS = [
  {
    name: 'Before the first drive',
    screens: {
      start_loading: { title: 'It loads', loading: { lost: false } },
      start_failed: { title: 'A part of it did not arrive', loading: { lost: true } },
      start_title: { title: 'The first screen', set: (bench) => bench.showTitle() },
      start_title_again: {
        title: 'The first screen for somebody who has played before',
        set: (bench) => {
          played(bench);
          bench.showTitle();
        },
      },
      start_news: {
        title: 'What is new',
        set: (bench) => {
          bench.showTitle();
          press('What’s new');
        },
      },
    },
  },
  {
    name: 'The menu',
    screens: {
      menu_pause: {
        title: 'Break time',
        set: (bench) => {
          played(bench);
          pause(bench);
        },
      },
      menu_pause_job: {
        title: 'Break time in the middle of a job',
        set: (bench) => {
          pizza(bench);
          bench.save.surprises = ['cat'];
          pause(bench);
        },
      },
      menu_pause_chase: {
        title: 'Break time in a police chase',
        set: (bench) => {
          played(bench);
          bench.startHunt(5);
          bench.run(3, () => ({ gas: 0.6 }), false);
          pause(bench);
        },
      },
      menu_tasks: {
        title: 'Things to do',
        set: (bench) => {
          played(bench);
          pause(bench, 'Things to do');
        },
      },
      menu_stop_job: {
        title: 'Really stop this job?',
        set: (bench) => {
          pizza(bench);
          // The pizza is the one that it can go on with.
          pause(bench, 'Things to do', 'Show me');
        },
      },
      menu_games: {
        title: 'All games',
        waits: true,
        set: (bench) => {
          played(bench);
          pause(bench, 'Games');
        },
      },
      menu_ball: {
        title: 'A game for one, against the computer',
        waits: true,
        set: (bench) => {
          played(bench);
          pause(bench, 'Games', 'Ball in the stadium');
        },
      },
      menu_derby: {
        title: 'The derby, before it begins',
        waits: true,
        set: (bench) => {
          played(bench);
          pause(bench, 'Games', 'Demolition derby');
        },
      },
      menu_chase: {
        title: 'Police chase',
        set: (bench) => {
          played(bench);
          pause(bench, 'Games', 'Police chase');
        },
      },
      menu_goals: {
        title: 'Goals',
        set: (bench) => {
          played(bench);
          pause(bench, 'Goals');
        },
      },
      menu_surprises: {
        title: 'Surprises',
        set: (bench) => {
          played(bench);
          bench.save.surprises = ['cat', 'bricks', 'owl'];
          pause(bench, 'Surprises');
        },
      },
      menu_settings: {
        title: 'Settings',
        set: (bench) => pause(bench, 'Settings'),
      },
      menu_settings_end: {
        title: 'Settings, further down',
        set: (bench) => {
          pause(bench, 'Settings');
          further();
        },
      },
      menu_garage: {
        title: 'The garage',
        set: async (bench) => {
          played(bench);
          bench.openGarage();
          bench.run(0.1);
          await until(() => [...document.querySelectorAll('.card img')].every((i) => i.src));
        },
      },
      menu_tuning: {
        title: 'The tuning shop',
        waits: true,
        set: async (bench) => {
          played(bench);
          bench.save.setups = { bean: { spoiler: 'wing', stripes: 'white' } };
          bench.save.parts = { bean: ['spoiler:wing', 'stripes:white'] };
          bench.openGarage();
          bench.run(0.1);
          press('Parts, stripes');
          await until(() =>
            [...document.querySelectorAll('.shop img')].every(
              (m) => m.src || m.getBoundingClientRect().top > innerHeight || !m.offsetParent,
            ),
          );
        },
      },
      menu_part: {
        title: 'One part: what gets better, and what gets worse',
        waits: true,
        set: async (bench) => {
          played(bench);
          bench.openGarage();
          bench.run(0.1);
          press('Parts, stripes');
          press('Racing tyres');
          await until(() => document.querySelector('.tuned')?.src);
        },
      },
      menu_garage_end: {
        title: 'The garage, further down',
        set: async (bench) => {
          played(bench);
          bench.openGarage();
          bench.run(0.1);
          await until(() => [...document.querySelectorAll('.card img')].every((i) => i.src));
          further();
        },
      },
    },
  },
  {
    name: 'Maps',
    screens: {
      map_open: {
        title: 'The map',
        set: (bench) => {
          played(bench);
          pause(bench, 'Map');
        },
      },
      map_picked: {
        title: 'A place that somebody has pointed at',
        set: (bench) => {
          played(bench);
          pause(bench, 'Map');
          const picture = document.querySelector('.picture > :first-child'),
            { left, top, width, height } = picture.getBoundingClientRect();
          picture.dispatchEvent(
            new MouseEvent('click', { clientX: left + width * 0.6, clientY: top + height * 0.4, bubbles: true }),
          );
        },
      },
      map_pin: {
        title: 'Moving the pin without a mouse',
        set: (bench) => {
          played(bench);
          pause(bench, 'Map', 'Put a pin');
        },
      },
      map_list: {
        title: 'Which map?',
        set: async (bench) => {
          pause(bench, 'Map', 'Other maps');
          await until(() => /Open a map file/.test(document.querySelector('.screen').textContent));
        },
      },
    },
  },
  {
    name: 'Controls',
    screens: {
      controls_devices: { title: 'What is there', set: (bench) => pause(bench, 'Controls') },
      controls_keys: { title: 'The keys', set: (bench) => pause(bench, 'Controls', 'Change keys') },
      controls_keys_ask: {
        title: 'Another key for something',
        set: (bench) => {
          pause(bench, 'Controls', 'Change keys');
          document.querySelector('.uses button').click();
        },
      },
      controls_controller: {
        title: 'The buttons of a controller',
        set: (bench) => {
          controller();
          bench.play();
          bench.run(0.1, undefined, false);
          push(bench, window.pads[0], 0);
          pause(bench, 'Controls', 'Change buttons');
        },
      },
      controls_wheel_start: {
        title: 'The setup of a wheel begins',
        set: (bench) => {
          wheel();
          bench.play();
          bench.pause();
          bench.openWheelSetup();
          bench.tick();
        },
      },
      controls_wheel_ask: {
        title: 'The setup asks for a pedal',
        set: (bench) => {
          const [w] = wheel();
          bench.play();
          bench.pause();
          bench.openWheelSetup();
          bench.tick();
          press('Start setup');
          bench.tick();
          slide(bench, w, 0, -0.4, 0.4, 0);
        },
      },
      controls_wheel_test: { title: 'Everything is set up, and one can try it', set: setUpWheel },
      controls_wheel_list: {
        title: 'One thing of the wheel can be changed',
        set: (bench) => {
          setUpWheel(bench);
          press('It works, save it');
          bench.openWheelSetup();
          press('Change one thing');
        },
      },
    },
  },
  {
    name: 'Play together',
    screens: {
      together_alone: { title: 'Nobody is there yet', set: (bench) => pause(bench, 'Play together') },
      together_number: {
        title: 'The number of a room',
        set: (bench) => {
          pause(bench, 'Play together', 'I have a number');
          for (const digit of ['4', '8']) press(digit);
        },
      },
      together_trouble: {
        title: 'It did not work',
        set: (bench) => {
          const { together } = bench,
            real = together.view.bind(together);
          together.view = () => ({ ...real(), trouble: 'apart' });
          pause(bench, 'Play together');
        },
      },
      together_waits: {
        title: 'The room is open, and nobody else is in',
        set: (bench) => {
          number(bench);
          bench.together.host();
          pause(bench, 'Play together');
        },
      },
      together_room: {
        title: 'Four in one room',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together');
        },
      },
      together_games: {
        title: 'All games for a room',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together', 'Play a game');
        },
      },
      together_ball: {
        title: 'Ball in the stadium: how it goes',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together', 'Play a game', 'Ball in the stadium');
        },
      },
      together_field: {
        title: 'Ball in the stadium: two against two',
        set: async (bench) => {
          room(bench);
          await match(bench, 'ball', { rules: [5, 1, 0, 0], score: [2, 1], round: 3 });
          bench.place(790, -301, Math.PI / 2, 6);
          friends(bench, [
            [9, 5],
            [34, -3],
            [27, 8],
          ]);
          Object.assign(bench.game.ball.state, { x: 804, y: 11.4, z: -299, vx: 4, vy: 2, vz: 1 });
          bench.run(0.25, () => ({ gas: 0.5 }), false);
          now(bench);
        },
      },
      together_tag: {
        title: 'Tag: this player is "it"',
        set: async (bench) => {
          room(bench, [
            [14, 0],
            [22, 3],
            [-14, 2],
          ]);
          await match(bench, 'tag', {
            ...{ rules: [3, 0, 0, 0], total: 180, runs: 97 },
            list: [
              [2, 0],
              [1, 21],
              [0, 62],
            ],
          });
        },
      },
      together_hide: {
        title: 'Hide and seek: the others hide, and one sees nothing',
        set: async (bench) => {
          room(bench);
          await match(bench, 'hide', { rules: [45, 0, 0, 0], total: 255, runs: 233 });
        },
      },
      together_rules: {
        title: 'Cops and robbers: how it goes',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together', 'Play a game', 'Cops and robbers');
        },
      },
      together_paint: {
        title: 'Paint in the sky: how it goes',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together', 'Play a game', 'Paint in the sky');
        },
      },
      together_question: {
        title: 'Somebody asks whether one plays',
        set: async (bench) => {
          room(bench);
          bench.clearToasts();
          bench.together.match.receive({
            ...GAME,
            game: 'cops',
            phase: 'ask',
            clock: 17,
            yes: [1],
            rules: [180, 10, 1, 2],
          });
          await until(() => document.querySelector('.screen'));
        },
      },
      together_asked: {
        title: 'One has asked the others',
        set: (bench) => {
          room(bench);
          bench.clearToasts();
          bench.together.match.receive({ ...GAME, game: 'cops', phase: 'ask', clock: 12, asker: 0, yes: [0, 2] });
          now(bench);
        },
      },
      together_courses: {
        title: 'Which race?',
        set: (bench) => {
          number(bench);
          room(bench);
          pause(bench, 'Play together', 'Play a game', 'Race');
        },
      },
      together_drive: {
        title: 'Driving around with others',
        set: async (bench) => {
          room(bench);
          await new Promise((done) => setTimeout(done, 600));
          now(bench);
        },
      },
      together_ready: {
        title: 'Cops and robbers: in a moment',
        set: async (bench) => {
          room(bench);
          bench.clearToasts();
          await match(bench, 'cops', {}, 'ready');
        },
      },
      together_robber: {
        title: 'Cops and robbers: the robber, and somebody is close',
        set: async (bench) => {
          room(bench, [
            [-7, 0],
            [6, 3],
            [-14, 2],
          ]);
          await match(bench, 'cops', { held: 0.4 });
        },
      },
      together_police: {
        title: 'Cops and robbers: one of the police',
        set: async (bench) => {
          room(bench, [
            [24, 0],
            [6, 3],
            [-9, 0],
          ]);
          await match(bench, 'cops', { robber: 1 });
        },
      },
      together_result: {
        title: 'Cops and robbers: the robber got away',
        set: async (bench) => {
          room(bench);
          await match(bench, 'cops', {}, 'over');
        },
      },
      together_race: {
        title: 'A race of four',
        set: async (bench) => {
          room(bench);
          await match(bench, 'race');
        },
      },
    },
  },
  {
    name: 'While driving',
    screens: {
      drive_behind: {
        title: 'From behind',
        set: (bench) => {
          played(bench);
          bench.place(-60, 3.4, Math.PI / 2);
          bench.run(3, () => ({ gas: 0.5 }), false);
          now(bench, () => ({ gas: 0.5 }));
        },
      },
      drive_inside: {
        title: 'From inside',
        set: (bench) => {
          played(bench);
          bench.save.view = 'inside';
          bench.place(-60, 3.4, Math.PI / 2);
          bench.run(3, () => ({ gas: 0.5 }), false);
          now(bench, () => ({ gas: 0.5 }));
        },
      },
      drive_night: {
        title: 'At night',
        set: (bench) => {
          played(bench);
          bench.save.dayMode = 'night';
          bench.setHour(23);
          bench.place(-60, 3.4, Math.PI / 2);
          bench.run(3, () => ({ gas: 0.5 }), false);
          now(bench, () => ({ gas: 0.5 }));
        },
      },
      drive_job_begins: {
        title: 'A job begins',
        set: (bench) => {
          played(bench);
          bench.place(-60, 3.4, Math.PI / 2);
          bench.clearToasts();
          bench.startJob('pizza');
          bench.run(0.5, bench.autopilot);
        },
      },
      drive_job: {
        title: 'In the middle of a job',
        set: (bench) => {
          pizza(bench);
          now(bench, bench.autopilot);
        },
      },
      drive_job_stop: {
        title: 'The first one is delivered, and somebody says thank you',
        set: (bench) => {
          played(bench);
          bench.startJob('pizza');
          beforeStop(bench, 0);
          bench.clearToasts();
          const { index } = bench.job;
          for (let i = 0; i < 40 && bench.job?.index === index; i++) bench.run(0.1, () => ({ handbrake: true }), false);
          bench.run(0.3, () => ({ handbrake: true }));
        },
      },
      drive_job_done: {
        title: 'The last one is delivered: one message says what there was for all of it',
        set: (bench) => {
          played(bench);
          bench.startJob('pizza');
          bench.job.arrive();
          beforeStop(bench, 0);
          bench.clearToasts();
          for (let i = 0; i < 40 && bench.job; i++) bench.run(0.1, () => ({ handbrake: true }), false);
          bench.run(0.3, () => ({ handbrake: true }));
        },
      },
      drive_race: {
        title: 'A race',
        set: (bench) => {
          played(bench);
          bench.startJob('race:block');
          bench.run(6, bench.racer(1), false);
          now(bench, bench.racer(1));
        },
      },
      drive_goal: {
        title: 'A goal is reached, with a new star',
        set: (bench) => {
          bench.place(-60, 3.4, Math.PI / 2);
          bench.run(1, undefined, false);
          bench.clearToasts();
          bench.save.stats.pizzas = 1;
          bench.save.stats.honks = 50;
          bench.run(1);
        },
      },
      drive_chase: {
        title: 'A chase from the menu, and they have a hold of the car',
        set: (bench) => {
          played(bench);
          bench.startHunt(5);
          for (let i = 0; i < 240 && bench.police.caught < 0.35; i++) bench.run(0.25, undefined, false);
          now(bench);
        },
      },
      drive_chase_lost: {
        title: 'A chase from the menu, and they have caught it',
        set: (bench) => {
          played(bench);
          bench.startHunt(5);
          bench.run(4, undefined, false);
          bench.clearToasts();
          for (let i = 0; i < 400 && bench.police.hunt; i++) bench.run(0.25, undefined, false);
          bench.run(0.3);
        },
      },
      drive_broken: {
        title: 'The car is broken',
        set: (bench) => {
          played(bench);
          crash(bench, 5, 21);
          now(bench);
        },
      },
      drive_mail: {
        title: 'Something in the night',
        set: (bench) => {
          played(bench);
          bench.save.dayMode = 'night';
          bench.setHour(23);
          bench.stand(bench.island.onWay('Lake Road', 0.3), 4);
          bench.run(0.5, undefined, false);
          bench.hideouts.owl.come(bench.car.yaw);
          bench.clearToasts();
          for (let i = 0; i < 40 && !bench.hideouts.owl.group.children[1].visible; i++)
            bench.run(0.1, undefined, false);
          bench.run(0.2);
        },
      },
    },
  },
  {
    name: 'In the plane and in the train',
    screens: {
      ride_planes: {
        title: 'Which plane?',
        set: (bench) => {
          played(bench);
          bench.run(0.1);
          bench.game.choosePlane();
        },
      },
      ride_plane_begins: {
        title: 'Just got into the plane',
        set: (bench) => {
          played(bench);
          bench.run(1, undefined, false);
          bench.clearToasts();
          bench.boardPlane();
          bench.run(0.5);
        },
      },
      ride_plane: {
        title: 'In the air, with the next ring in front',
        set: (bench) => {
          played(bench);
          bench.boardPlane();
          bench.run(1, undefined, false);
          const { x, y, z } = bench.skyRing,
            { plane } = bench,
            yaw = Math.atan2(x - plane.x, z - plane.z);
          Object.assign(plane, {
            x: x - Math.sin(yaw) * 130,
            y,
            z: z - Math.cos(yaw) * 130,
            speed: 40,
            flying: true,
          });
          plane.point(yaw);
          bench.run(0.6, () => ({ lift: 0 }), false);
          now(bench);
        },
      },
      ride_plane_paint: {
        title: 'Shooting balloons with paint',
        set: (bench) => {
          played(bench);
          bench.boardPlane();
          const [{ target }] = bench.game.rides.plane.balloons.targets,
            { plane } = bench;
          Object.assign(plane, { x: target.x - 9, y: target.y - 4, z: target.z - 120, speed: 40, flying: true });
          plane.point(0.07);
          bench.run(0.5, () => ({ lift: 0, fire: true }), false);
          now(bench, () => ({ lift: 0, fire: true }));
        },
      },
      ride_train: {
        title: 'On the rails',
        set: (bench) => {
          played(bench);
          bench.boardTrain(0);
          bench.run(6, () => ({ gas: 1 }), false);
          now(bench, () => ({ gas: 1 }));
        },
      },
      ride_train_brake: {
        title: 'The train has to brake now',
        set: (bench) => {
          played(bench);
          bench.boardTrain(0);
          runUntil(bench, /[Bb]rake/, () => ({ gas: 1 }));
          now(bench, () => ({ gas: 0.2 }));
        },
      },
      ride_plane_menu: {
        title: 'Break time in the plane',
        set: (bench) => {
          played(bench);
          bench.boardPlane();
          bench.run(0.5, undefined, false);
          pause(bench);
        },
      },
    },
  },
];
/** The number of a room comes from the server that introduces the computers, and there is none here. */
function number(bench) {
  const { together } = bench,
    real = together.view.bind(together);
  together.view = () => ({ ...real(), code: '4821' });
}

/** Every screen with its id, in the order of the album. */
export const ALL_SCREENS = SCREENS.flatMap(({ name, screens }) =>
  Object.entries(screens).map(([id, screen]) => ({ id, group: name, ...screen })),
);

/** A new screen with `waits: true` has no picture yet, so the page leaves it out. Whoever takes the pictures takes that line away. */
export const TAKEN = ALL_SCREENS.filter((s) => !s.waits);

/** The album as a text: docs/screens.md. */
export function screenAlbum() {
  const sizes = Object.entries(SIZES),
    line = (cells) => `| ${cells.join(' | ')} |`,
    anchor = (name) => name.toLowerCase().replaceAll(' ', '-');
  return `# Album of screens

Every menu, and what stands on the picture while one drives, in ${sizes.length} sizes next to each other. It is made for people and agents
who review the game. How the world itself looks is in the [photo album](photos.md).

**See something you do not like?** Every picture has its name below it. Double-click the name to select all of it, copy
it, and say what is wrong: "\`menu_pause_phone\`: the last button is cut off". Without the size at the end, \`menu_pause\`
means all ${sizes.length} pictures of that row. Click a picture to see it bigger.

**After a change** take the pictures again. Nobody has to edit this page: it is written by the same command.

\`\`\`bash
npm run screens                       # all of them
npm run screens -- menu_              # only those whose name starts like this
npm run screens -- menu_pause_phone drive_
\`\`\`

${sizes.map(([, { name, page }]) => `- ${name}: ${page.width} × ${page.height}`).join('\n')}

The clock, chance and everything that moves are fixed, so a picture only changes when the game does. The list is in
\`tools/screenList.mjs\`.

${SCREENS.map(({ name }) => `- [${name}](#${anchor(name)})`).join('\n')}
${SCREENS.map(
  ({ name, screens }) =>
    `\n## ${name}\n${Object.entries(screens)
      .filter(([, { waits }]) => !waits)
      .map(([id, { title }]) => {
        const file = (size) => `screens/${id}_${size}.webp`;
        return `\n### ${title}\n\n${[
          line(sizes.map(([, s]) => s.name)),
          line(sizes.map(() => '---')),
          line(
            sizes.map(
              ([size, { shown }]) =>
                `<a href="${file(size)}"><img src="${file(size)}" alt="${title}" width="${shown}"></a>`,
            ),
          ),
          line(sizes.map(([size]) => `\`${id}_${size}\``)),
        ].join('\n')}\n`;
      })
      .join('')}`,
).join('')}`;
}
