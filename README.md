# Honk City

A silly little city on a big island to drive around in, made for steering wheels. Deliver pizza, drive a taxi, put out
fires, catch the sock thief, race up a mountain, bowl with your car, find 40 stars and spend the money in the garage, or let the
police chase you. It runs in the browser, with nothing to install.

**Play: https://zsombornagy.github.io/honk-city/**

![Delivering pizza](docs/images/pizza.jpg)

![Behind the wheel, with working gauges and mirror](docs/images/inside.jpg)

## Controls

| | Keyboard | Wheel |
|---|---|---|
| Drive | Arrows or WASD | Wheel and pedals |
| Look around | J, L and K, or drag with the mouse | Any buttons, for example the little cross |
| Gears | E up, Q down, Shift clutch | Gear stick or paddles, clutch pedal |
| Horn, handbrake | H, Space | Buttons you choose |
| Camera (also from inside the car) | C | A button you choose |
| Fix the car after a crash | F | A button you choose, or the horn |
| Map | M, or click on the round map | A button you choose |
| Back to the road, menu | R, Esc | Buttons you choose |

Game controllers work without a setup. *Controls* in the menu shows what each key and button does, and changes it. Touch screens work too.
Use Chrome or Edge for a wheel.

**Setting up a wheel:** choose *Controls*, *Set up the wheel* on the first screen and do what it asks. A gear
stick or pedals with their own USB cable are fine. The same screen shows everything the browser
receives, and *Copy details* copies it, which helps when something does not respond. *Change one thing* adds a button later.
The little cross moves through menus without any setup. There is no force
feedback: browsers do not offer it for wheels.

**Gears** can be automatic, a stick without clutch, or a stick with clutch (menu → Settings → Gears).

![A long jump at the beach](docs/images/jump.jpg)

## Things to do

Ten jobs start at the glowing rings: pizza, taxi, school bus, ambulance, fire brigade, duck rescue, catching the thief,
parcels, eggs that break, and hikers who got lost. There are also eight races with medals, ten giant bowling pins at the
end of a jump, stars in hidden places, and 57 goals. *Menu → Things to do* lists them and shows the way.

- **The big island** begins behind the bridges: a mountain road with hairpins and snow at the top, a tunnel, a forest, a lake
  and a river, a desert with a canyon and a speedway, Tootopolis with its towers, an old town behind a wall, and five
  villages. Places that you found are on the map (`M`), and one click takes you there. A pin on any road
  shows the way to it.

- **The Whoosh Ring** is a highway of 10.8 km around the whole island, out in the sea: four lanes, one direction, long bridges. Three cars are built for
  it, and one of them reaches 300 km/h, if the road ahead is long enough.
- **The airport** lies south of Tootopolis. Stop in the ring there and you sit in a red plane: gas is up, brake is down. Golden
  rings in the sky lead once around the island. [How it flies](docs/driving.md#the-plane).
- **The Kettle Express** steams around the island and stops at six stations. Stop in the ring beside one and you drive it:
  gas goes, brake stops, the rails do the steering. Passengers pay when the train stands in the right place.
  [How it runs](docs/driving.md#the-train).
- **Your own village:** `npm run map -- "Hallstatt, Austria"` makes a map of a real place from OpenStreetMap, with its
  real streets, school, church and shops. *Maps → Open a map file* takes you there. The file stays on your computer.
  [How it works](docs/maps.md).
- **Play together:** up to four computers in the same Wi-Fi share one city. One opens a room, the others type its number. Drive around,
  bump into each other, play cops and robbers, or race. [How it works](docs/together.md).
- **Police chase:** *Menu → Police chase* starts one against the clock, from 1 to 15 minutes. Up to three cars, no garage to hide
  in, and nobody comes unless you ask. Two or three at your bumper stop you.
- **Near misses** pay: pass another car very closely and very fast, and more for each one in a row.
- **Crashes** leave dents and loose pieces. After a hard one doors, bumpers and a wheel lie on the road. One button
  brings everything back, for free.
- **Day and night** go by in about a quarter of an hour, with sunsets, stars and lit windows. In the settings you can stay
  at the time of day you like best.
- **In the menu the game stops completely** and saves, so it can stay open for days. Only with friends in the room the city goes on.

![The police are coming](docs/images/police.jpg)

![Driving home along the sea at night](docs/images/night.jpg)

![Up the mountain](docs/images/mountain.jpg)

![Old Crumbleton in the evening](docs/images/oldtown.jpg)

**[The photo album](docs/photos.md)** shows every place, car and person at four times of the day.

## How it is made

Designed and built with AI: [Zsombor Nagy](https://zsombor42.dev) directing, Claude Code writing the code.
Three.js draws it, TypeScript and Vite build it. There are no model or picture files: the city, cars,
people, sky, signs and engine sounds are made in code. The other sounds are free recordings.

The code is built in layers, each using only the ones before it: `src/core`, `src/link`, `src/graphics`, `src/audio`, `src/input`,
`src/vehicles`, `src/world`, `src/effects`, `src/rules`, `src/ui`, `src/game`. A test checks that it stays that way.
A new job, car or building is one file and one line in a list.

**[How it is built](docs/README.md)** explains everything for engineers: the architecture, the world, the driving, the
rules, the tests, recipes for new things, and the reasons behind the decisions.

Seven ideas worth a look:

- **A wheel is not a gamepad.** Browsers give a wheel numbered axes without names, pedals rest at 1 instead
  of 0, and an axis reads 0 until it first moves, which looks like a half pressed gas pedal.
  `src/input/bindings.ts` handles all of this and is tested without hardware.
- **Cars and houses from a few numbers.** A car body is a handful of curves (`src/vehicles/loft.ts`) from which arches,
  windows, pillars and door gaps follow. Facades are painted as colour, height and material at the same time
  (`src/graphics/textures.ts`), so light catches every brick and window frame.
- **An island from one page of numbers.** Coast, peaks, towns and roads are drawn by hand in
  `src/world/plan/island/drawing.ts`. Rules cut the roads into the hills and add houses, guardrails and 16,000 trees, and
  tests drive along every lane. Only what is near is built in detail. [How it works](docs/island.md).
- **Cars that fall apart.** Every corner near a crash is pushed in, and the car is sawn into pieces that hang, drag
  and fly off (`src/vehicles/wreck.ts`). A repair lets them fly back.
- **A day in shaders.** Sun, moon, haze and stars from one small table, three hundred lamps painted into a single map of
  light (`src/graphics/lamplight.ts`), waves, 15,000 tufts of grass that travel with the camera, and rooms
  behind the windows that are only imagined (`src/graphics/rooms.ts`). Slow computers drop the costly parts by themselves.
- **Engines without recordings.** Cylinders fire into an exhaust pipe, sample by sample (`src/audio/engineModel.ts`), so
  the 25 cars sound different, react to the gas pedal, and cough when they are damaged.
- **A robot test driver.** `npm run playtest` finishes the jobs of the city in the real game (`npm run island` does those
  of the island), then a pretend wheel with a
  separate gear stick goes through the setup screen and drives off with it.

## Work on it

```bash
npm install
npm run dev        # the game, also for other computers in the house
npm test           # physics, gearbox, city plan, jobs, saves, layers and wheel detection
npm run check      # format and lint rules (npm run format repairs most of them)
npm run playtest   # the robot driver (first: npx playwright install chromium)
npm run events     # police, crashes and repairs, bowling, sounds, and the pause that costs nothing
npm run island     # robots on the big island: races, jobs, places, bridges, police
npm run plane      # a whole trip by plane
npm run train      # once around the island by train, with level crossings
npm run together   # several browsers play in one city
npm run place      # robots on the map of a real place
npm run calm       # nothing pops up, flickers or jumps
npm run map        # makes such a map: npm run map -- "Hallstatt, Austria"
npm run controls   # menus with keys only, two tabs, fast screens
npm run record     # writes down whole test drives; `-- compare` proves that a change altered nothing
npm run photos     # the photo album in docs/photos.md: everything at four times of the day
npm run pictures   # new pictures for this page and the portfolio
npm run build      # the published site in dist/
npm run loading    # the loading screen: fast, on a slow connection, and without 3D
npm run speed      # frame rate and loading time of the built game
```

Every push to `main` is tested and published on GitHub Pages. Only the built site is public.

## Maps

Maps of real places are made from data of [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap
contributors, under the ODbL. None is part of this repository.

## Sounds

Recordings from [OpenGameArt.org](https://opengameart.org), nearly all public domain (CC0). The tyre screech is
["Car tire squeal skid loop"](https://opengameart.org/content/car-tire-squeal-skid-loop) by audible-edge (Tom Haigh),
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), converted and evened out in volume. Everybody who made one
is listed in [CREDITS.txt](public/sounds/CREDITS.txt).

The licences of Three.js, PeerJS and the font Fredoka are in [licences.txt](public/licences.txt).
