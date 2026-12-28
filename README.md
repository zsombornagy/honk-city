# Honk City

A silly little city to drive around in, made for steering wheels. Deliver pizza, drive a taxi, find
20 stars, jump off ramps and spend the money in the garage. It runs in the browser, with nothing to install.

**Play: https://zsombornagy.github.io/honk-city/**

![Delivering pizza](docs/images/pizza.jpg)

## Controls

| | Keyboard | Wheel |
|---|---|---|
| Drive | Arrows or WASD | Wheel and pedals |
| Gears | E up, Q down, Shift clutch | Gear stick or paddles, clutch pedal |
| Horn, handbrake | H, Space | Buttons you choose |
| Camera, back to the road, menu | C, R, Esc | Buttons you choose |

Game controllers and touch screens work too. Use Chrome or Edge for a wheel.

**Setting up a wheel:** choose *Set up steering wheel* on the first screen and do what it asks. A gear
stick or pedals with their own USB cable are fine. The same screen shows everything the browser
receives, and *Copy details* copies it, which helps when something does not respond. There is no force
feedback: browsers do not offer it for wheels.

**Gears** can be automatic, a stick without clutch, or a stick with clutch (menu → Gears).

![A long jump at the beach](docs/images/jump.jpg)

## How it is made

Designed and built with AI: [Zsombor Nagy](https://zsombor42.dev) directing, Claude Code writing the code.
Three.js draws it, TypeScript and Vite build it. There are no model, picture or sound files: the city, cars,
people and signs are made in code, and the engine and horns are Web Audio.

| | |
|---|---|
| `src/input` | Learns any wheel, pedals and separate shifter, then mixes all devices into one set of controls |
| `src/vehicle` | Arcade physics with grip, slides and jumps; the gearbox; the five cars |
| `src/world` | The city plan as plain data, and everything drawn from it: buildings, traffic, people, props |
| `src/game` | Jobs, goals, saving and the main loop |
| `src/ui` | Heads-up display, menus and the wheel setup |

Three ideas worth a look:

- **A wheel is not a gamepad.** Browsers give a wheel numbered axes without names, pedals rest at 1 instead
  of 0, and an axis reads 0 until it first moves, which looks like a half pressed gas pedal.
  `src/input/bindings.ts` handles all of this and is tested without hardware.
- **Cars and houses from a few numbers.** A car body is a handful of curves (`src/vehicle/loft.ts`) from which arches,
  windows, pillars and door gaps follow. Facades are painted as colour, height and material at the same time
  (`src/world/textures.ts`), so light catches every brick and window frame.
- **A robot test driver.** `npm run playtest` finishes twelve jobs in the real game, then a pretend wheel with a
  separate gear stick goes through the setup screen and drives off with it.

## Work on it

```bash
npm install
npm run dev        # the game, also for other computers in the house
npm test           # physics, gearbox, city plan, jobs and wheel detection
npm run playtest   # the robot driver (first: npx playwright install chromium)
npm run pictures   # new pictures for this page and the portfolio
npm run build      # the published site in dist/
npm run loading    # the loading screen: fast, on a slow connection, and without 3D
npm run speed      # frame rate and loading time of the built game
```

Every push to `main` is tested and published on GitHub Pages. Only the built site is public.
