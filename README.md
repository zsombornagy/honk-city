# Honk City

A silly little city to drive around in, made for steering wheels. Deliver pizza, drive a taxi, put out fires,
catch the sock thief, race for gold, bowl with your car, find 20 stars and spend the money in the garage. Too fast?
Then the police come. It runs in the browser, with nothing to install.

**Play: https://zsombornagy.github.io/honk-city/**

![Delivering pizza](docs/images/pizza.jpg)

![Behind the wheel, with working gauges and mirror](docs/images/inside.jpg)

## Controls

| | Keyboard | Wheel |
|---|---|---|
| Drive | Arrows or WASD | Wheel and pedals |
| Gears | E up, Q down, Shift clutch | Gear stick or paddles, clutch pedal |
| Horn, handbrake | H, Space | Buttons you choose |
| Camera (also from inside the car) | C | A button you choose |
| Fix the car after a crash | F | A button you choose, or the horn |
| Back to the road, menu | R, Esc | Buttons you choose |

Game controllers and touch screens work too. Use Chrome or Edge for a wheel.

**Setting up a wheel:** choose *Set up steering wheel* on the first screen and do what it asks. A gear
stick or pedals with their own USB cable are fine. The same screen shows everything the browser
receives, and *Copy details* copies it, which helps when something does not respond. There is no force
feedback: browsers do not offer it for wheels.

**Gears** can be automatic, a stick without clutch, or a stick with clutch (menu → Gears).

![A long jump at the beach](docs/images/jump.jpg)

## Things to do

Eight jobs start at the glowing rings: pizza, taxi, school bus, ambulance, fire brigade, duck rescue, catching the
thief, and three races with medals. *Menu → Things to do* lists them and shows the way. There are also ten giant
bowling pins at the end of a jump, stars in hidden places, and 34 goals.

- **Police:** more than 90 km/h in town starts a chase. Get out of their sight, hide in the garage, or stop and pay
  10 coins. Fire engines, ambulances and racing cars may be fast, and so may everybody at the beach.
- **Crashes** leave dents and loose pieces. After a hard one doors, bumpers and a wheel lie on the road. One button
  brings everything back, for free.
- **Day and night** go by in about a quarter of an hour, with sunsets, stars and lit windows. In the menu you can stay
  at the time of day you like best.
- **In the menu the game stops completely** and saves, so it can stay open for days.

![The police are coming](docs/images/police.jpg)

![Driving home along the sea at night](docs/images/night.jpg)

**[The photo album](docs/photos.md)** shows every place, car and person at four times of the day.

## How it is made

Designed and built with AI: [Zsombor Nagy](https://zsombor42.dev) directing, Claude Code writing the code.
Three.js draws it, TypeScript and Vite build it. There are no model or picture files: the city, cars,
people, sky, signs and engine sounds are made in code. The other sounds are free recordings.

The code is built in layers, each using only the ones before it: `src/core`, `src/graphics`, `src/audio`, `src/input`,
`src/vehicles`, `src/world`, `src/effects`, `src/rules`, `src/ui`, `src/game`. A test checks that it stays that way.
A new job, car or building is one file and one line in a list.

**[How it is built](docs/README.md)** explains everything for engineers: the architecture, the world, the driving, the
rules, the tests, recipes for new things, and the reasons behind the decisions.

Six ideas worth a look:

- **A wheel is not a gamepad.** Browsers give a wheel numbered axes without names, pedals rest at 1 instead
  of 0, and an axis reads 0 until it first moves, which looks like a half pressed gas pedal.
  `src/input/bindings.ts` handles all of this and is tested without hardware.
- **Cars and houses from a few numbers.** A car body is a handful of curves (`src/vehicles/loft.ts`) from which arches,
  windows, pillars and door gaps follow. Facades are painted as colour, height and material at the same time
  (`src/graphics/textures.ts`), so light catches every brick and window frame.
- **Cars that fall apart.** Every corner near a crash is pushed in, and the car is sawn into pieces that hang, drag
  and fly off (`src/vehicles/wreck.ts`). A repair lets them fly back.
- **A day in shaders.** Sun, moon, haze and stars from one small table, three hundred lamps painted into a single map of
  light (`src/graphics/lamplight.ts`), waves, 15,000 tufts of grass that travel with the camera, and rooms
  behind the windows that are only imagined (`src/graphics/rooms.ts`). Slow computers drop the costly parts by themselves.
- **Engines without recordings.** Cylinders fire into an exhaust pipe, sample by sample (`src/audio/engineModel.ts`), so
  the five cars sound different, react to the gas pedal, and cough when they are damaged.
- **A robot test driver.** `npm run playtest` finishes every kind of job in the real game, then a pretend wheel with a
  separate gear stick goes through the setup screen and drives off with it.

## Work on it

```bash
npm install
npm run dev        # the game, also for other computers in the house
npm test           # physics, gearbox, city plan, jobs, saves, layers and wheel detection
npm run check      # format and lint rules (npm run format repairs most of them)
npm run playtest   # the robot driver (first: npx playwright install chromium)
npm run events     # police, crashes and repairs, bowling, sounds, and the pause that costs nothing
npm run controls   # menus with keys only, two tabs, fast screens
npm run record     # writes down whole test drives; `-- compare` proves that a change altered nothing
npm run photos     # the photo album in docs/photos.md: everything at four times of the day
npm run pictures   # new pictures for this page and the portfolio
npm run build      # the published site in dist/
npm run loading    # the loading screen: fast, on a slow connection, and without 3D
npm run speed      # frame rate and loading time of the built game
```

Every push to `main` is tested and published on GitHub Pages. Only the built site is public.

## Sounds

Recordings from [OpenGameArt.org](https://opengameart.org), nearly all public domain (CC0). The tyre screech is
["Car tire squeal skid loop"](https://opengameart.org/content/car-tire-squeal-skid-loop) by audible-edge (Tom Haigh),
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), converted and evened out in volume. Everybody who made one
is listed in [CREDITS.txt](public/sounds/CREDITS.txt).
