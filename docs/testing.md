# Testing

A game is hard to test because "correct" is often a feeling. So there are different nets for different fish:

| Command | Proves | Takes about | In CI |
|---|---|---|---|
| `npm run check` | Format and lint rules | 1 s | yes |
| `npm test` | Rules, physics, plan, bindings, saves, layers | 1 s | yes |
| `npm run build` | Types, and that it can be built | 2 s | yes |
| `npm run playtest` | Every job of the city can be finished in the real game (parcels, eggs and hikers are in `island`); a pretend wheel can be set up and drives | 10 s | no |
| `npm run events` | Ball in the stadium for one alone. Police that do not stick to the car, that stop somebody who drives on, that wait at the water, a chase from the menu (won, lost, given up), people who are never in the ground, the bus and its passengers, a parked car whose driver is out, gears without the clutch, crashes, repairs, bowling, sounds, the news after an update, and that a pause costs nothing | 10 s | no |
| `npm run controls` | Menus with keys only, a game controller, changing a key and a button, sliders, looking around, the map with its pin (mouse, keys, wheel), the frame rate, the garage (its pictures, its place after a choice, no painting while driving), losing the focus, two tabs, fast screens, impatient clicks, jobs that nobody wanted to stop, phones | 30 s | no |
| `npm run island` | On the big island: races, jobs, places, quick travel, water, police | 25 s | no |
| `npm run place` | A map file is opened from the menu, robots play all its jobs and races, wrong files are refused, a bad new file does not replace a good map, a file that is ready too late does not stop the drive, and the way back to Honk City is open. Takes another file as well: `npm run place -- maps/name.json` | 40 s | no |
| `npm run surprises` | **Spoilers!** Everything in [surprises.md](surprises.md) can be found in the real game | 12 s | no |
| `npm run plane` | A whole trip by plane: into the ring, one of three planes, through all rings in the sky, a loop with the real key, over a tower, against it and onto a roof, under a bridge, a roll, a landing on the runway and one on the lake, balloons and cars painted, and back into the car, also in the middle of the air | 20 s | no |
| `npm run train` | A whole trip by train: into the ring, once around the island with every stop, past a station, back into the car. Then the train that drives itself: a car on the rails, a car against a coach, barriers, and traffic that waits | 30 s | no |
| `npm run together` | Two and then four browsers in one room: finding each other, a wrong number, the same traffic, train and police on both screens, bumps, every game to its end, somebody who disappears, the internet that disappears, and single moments: a hit right after a menu has opened, the selected tile when somebody comes in, a train whose driver is stuck, a broken message, shapes that would stay on the graphics card. With a PeerJS server on this computer, so it needs no internet. `-- speed` measures three cars in sight | 60 s | no |
| `npm run calm` | Along nine roads nothing pops up, nothing flickers on the ground or from the air, and the camera behind the car never jumps, and never shows a house from inside | 35 s | no |
| `npm run record -- compare` | **Nothing at all changed** | 20 s | no |
| `node tools/studio.mjs look script.js out.png` | A quick look while one works: the game stays open, so a picture takes 3 seconds. Only after a change of the code it takes 40, because the processor has to learn all shaders again | 3 s | no |
| `npm run photos` | What everything looks like, at four times of the day: [photos.md](photos.md) | 4 min | no |
| `npm run screens` | Every menu, and what stands on the picture in special moments, on a computer and on a phone: [screens.md](screens.md) | 5 min | no |
| `npm run loading` | The loading screen: fast, slow, without 3D, and with scripts that get lost (needs a build) | 10 s | no |
| `npm run overlaps` | Whether any box lies on another one or sticks out, on six sizes of phones in six moments with the longest texts, and on the first screen in four windows. `PICTURES=folder` keeps pictures | 20 s | no |
| `npm run speed` | Frame rate and loading time (needs a build), with `-- maps/name.json` on that map | 20 s | no |
| `npm run frames` | What one picture costs in seventeen heavy moments, in milliseconds: the world, handing it to the graphics card, the card itself, and how many draw calls and triangles. Names pick some of them: `npm run frames -- town chase`. Run it alone. See [smooth-frames.md](smooth-frames.md#what-one-picture-costs) | 2 min | no |
| `npm run layers` | Nothing. It takes one street apart for [rendering.md](rendering.md): a picture of each step, and which share of the time each step and each part of the world needs. `npm run layers -- costs` only measures. Run it alone | 4 min | no |

The browser tools need `npx playwright install chromium` once. They use the graphics card, which the CI machine does not
have; that is why they run on the computer of the developer, before a push. Do not run two of them at the same time:
only one browser draws at a time (`MOST_BROWSERS` in `tools/browser.mjs`). On a virtual Mac the graphics driver can stop for good under this load: the screen freezes, and everything else
goes on. It happened with eight browsers, with two, and with one that took the whole album. So take photos in small groups and only of what has changed.
`GRAPHICS=processor npm run events` draws without the graphics card and cannot freeze. Loading takes 40 seconds, but photos are as good and hardly slower, so this is
the normal way on a virtual Mac. Only `speed` and `frames` need the real card. With `GRAPHICS=processor` the numbers of `frames` are some seconds, and good only for comparing one version with another. Parts of a tool that do not need each other start with `takeTurns` or `runParts`: one
after the other on the graphics card, two at a time on the processor. A tool never waits a fixed time for something, but until it has happened.

`npm run controls` began as a list of bugs. Each check failed before its bug was fixed. When you fix a bug that a unit test
cannot reach, add it there first and see it fail.

## Unit tests (`tests/`)

| File | Watches |
|---|---|
| `architecture.test.ts` | Layers, circles, no graphics in the rules, and nothing that stops an older browser from reading the code |
| `docs.test.ts` | Files, links, commands and names of the code in these documents exist, the numbers of cars, jobs and goals are right, and every source file is in the [map](code-map.md) and every test in this table |
| `tools.test.ts` | Tools only use what the game still has: TypeScript reads them, and a name that was moved or taken away is an error |
| `golden.test.ts` | Fixed numbers: the plan of the city, drives with each car, pay of every job, an old save |
| `save.test.ts` | Migration steps, broken and damaged saves, versions that never existed, controls of a wheel that cannot work, chosen keys that cannot be used, a browser that refuses to store |
| `backup.test.ts` | A file gives back all the progress, is refused when a letter was changed, and never takes a wheel away |
| `licences.test.ts` | The licence of everything in the published game is shown, also of what a package brings along |
| `releases.test.ts` | The version is the same everywhere, and every release has something to tell |
| `jobs.test.ts`, `layout.test.ts` | Distances, pay, that every spot can be reached, and that the car begins in the right lane |
| `island.test.ts` | The land and its roads: no road too steep, no step in the ground, every bridge and tunnel can be driven, nobody falls from the meadow into the tunnel, and there is a way from everywhere to everywhere |
| `coast.test.ts` | The coast of Honk City: wet where it is drawn, no square, nothing in the sea that stood on land, unchanged at the bridges; the pond in town |
| `nature.test.ts` | Birds land on dry ground and fly away before a car is there; butterflies and birds sleep at night; none of them takes numbers from the luck of the game; the beam over a ring hangs high |
| `towns.test.ts`, `places.test.ts` | Every lane is free, every house stands well and can be reached, places and stars are where a car can go |
| `plants.test.ts` | The forest is the same as ever, plant by plant: one number for all of them. When the land changes on purpose, write down the new number |
| `place.test.ts` | A village that does not exist ([maps.md](maps.md)): free lanes, bridges with room below, rivers that run downhill, every job, the thief on free roads, damaged map files |
| `mapMaker.test.mjs` | The map maker: clearings in forests, rivers in pieces, which road goes over which, one-way streets, ids in every alphabet |
| `countryTraffic.test.ts` | Drivers on the island keep to their road, also after a junction; they stay in line at a barrier; others wait for the nose of a long car |
| `daylight.test.ts` | The clock, and light that never jumps, not even at midnight or between sun and moon |
| `album.test.ts` | Both albums are complete and their names are unique |
| `choices.test.ts` | Keys that are chosen: two uses swap, no key does two things, and which keys are never given away |
| `dissolve.test.ts` | Things that dissolve still see lamps and haze, and keep what others have changed in their shader |
| `roadArrows.test.ts` | Arrows are there for fast cars and slow computers, never point two ways, and fade without changing their size |
| `rooms.test.ts` | A room behind a window is as high as the window, all windows of a shop look into one room, and what it sells fits to its sign |
| `standStill.test.ts` | Houses stay where they were built, windmills turn, and what is built later stands in its place |
| `batch.test.ts` | Shapes that are melted into one share their corners, look the same as before, and leave the shape alone that they were made from; walls know where their foot and top are |
| `lampSpots.test.ts` | The glow of every car sits in the middle of its lamps |
| `clockHands.test.ts` | Every corner of a hand knows the middle of its clock, or the hand would be torn apart when it turns |
| `waterside.test.ts` | The fishing spot, the beach and the bar stand dry, beside the water and not in a road, and ways lead there |
| `ways.test.ts` | Ways from doors reach the road and cross no house; arrows and stripes in the city lead somewhere |
| `gardens.test.ts` | Bushes that hug the walls, paths that lead to the door |
| `wreck.test.ts` | Every car can be sawn into pieces and none is lost; drivers fit inside; pieces come to rest and find their way back; the camera on the bonnet sees the road |
| `splinters.test.ts` | Splinters of a crash stay out of the cabin |
| `engine.test.ts` | Each engine: its note, its volume, no overload, enough middle notes for small speakers |
| `sea.test.ts` | Waves come and go, without holes, bangs or a cut-off top |
| `timings.test.ts` | The times of loading: nothing is lost, and the same name twice is added up |
| `pace.test.ts` | Even frames on screens from 60 to 240 Hz, with fast, slow and busy computers; the picture gets beautiful again, and tries that less and less often when it is too much; short names of graphics cards; no frame without time after a rest |
| `police.test.ts` | How one police car drives: like a car, with room for a bend and brakes before a corner; it does not bounce off, goes around a slow car, backs out, jumps from ramps, and keeps its wheels out of the water |
| `huntRobot.test.ts` | How hard a chase is, for a robot in a slow and in a fast car |
| `nearMiss.test.ts` | What counts as a near miss and what does not, rows, and that nobody is paid twice for the same car |
| `quality.test.ts` | Every look is easier to draw than the one before; what *By itself*, *Beautiful* and *Fast* may do |
| `ring.test.ts` | The highway: one ring in one direction, exits on the right, bends and bridges for 300 km/h, and cars that reach it only with a long run-up |
| `chaseRing.test.ts` | Circles lie on the road, also on a dam, on a slope and below a car that jumps; the one of a chase gets tighter |
| `ringStay.test.ts` | A ring fills up for who stops in it, forgives a small mistake, and not somebody who drives through |
| `splats.test.ts` | Blots of paint stick where a blob touches, never in the air beside it or on a shadow, and can be washed off |
| `piers.test.ts` | What a bridge stands on stops who drives below it, is not felt on the deck, and stands in no road |
| `drift.test.ts` | Points for drifting: what counts, chains, what a crash takes. A robot with a real car gets bronze for one pull in each bend, gold for dancing, and nothing without the handbrake |
| `weather.test.ts` | The pattern of 400 days: mostly sun, nothing comes suddenly, the same for everybody who knows the day. Wet and frozen roads: ways to stop, bends, which tyres are good for what, and that a job gets back the time which a robot loses on them. Dry tunnels, ice where it is high, and how rain sounds |
| `driftDuel.test.ts` | Who wins the duel, when it ends, on which courses; coins and medals for drift points, and that nobody gets them by turning around in one place |
| `gang.test.ts` | The getaway gang: paid the same, over when all are stopped, no time to win in a menu |
| `tag.test.ts` | Tag goes on with a touch and not back at once; hide and seek gives time to hide, and whoever is found seeks as well; both are fair when somebody leaves or has a break |
| `shop.test.ts` | Buying in the garage: with exactly enough money, with one coin too few, and the same thing twice |
| `finish.test.ts` | The end of a race and of a course for slides: the best time, medal and points stay, and the words say what the next medal needs |
| `menus.test.ts` | Which menu is open and where one is afterwards: doors of rings, questions of others, the map button; when the world rests and is silent. And keeping the progress when the browser is full or a file has replaced it |
| `tuningShop.test.ts` | Parts are paid once, belong to one car, and come back from a save and from a message as they were; the bars show a good and a bad side |
| `tunedCars.test.ts` | Every mix of parts gets away from grass, sand, snow and water, limousines drive up all ramps, and whoever sits in one sees as much as before |
| `tuning.test.ts` | Every part is better at something and worse at something else, in slow and in fast cars; none of the 2304 mixes is nearly the best on more than half of the courses; a car without parts is the same as ever |
| `paint.test.ts` | Blobs of paint hit what is in front of them and jump over nobody, help for whoever aims nearly right, and the game to ten hits with two, three and four players |
| `ball.test.ts` | The stadium is flat, closed and can be reached; the ball rolls, bounces, never leaves the field, and is a goal only in the hole |
| `ford.test.ts` | Every car gets through the river, slowly and without swimming; lake, sea and pond are shallow near the shore, with the wheels under water, and deep further out; no way through the narrowest strait |
| `thief.test.ts` | When the thief is hit: hard, or pushed along for two seconds |
| `traffic.test.ts` | Ten minutes of traffic that flows, and nobody drives through anybody: calm cars, bumped ones, and the police. They go around somebody who stands in the lane, and park at the kerb |
| `trail.test.ts` | Arrows on the road: in the right lane, turning back, on every road of the island, and that they lie still however somebody drives; they do not change their mind all the time |
| `leash.test.ts` | The camera behind the car: quick but without a jump, patient between two houses, never inside of the car |
| `loose.test.ts` | Things that fly away, and trees that fall over and stay lying: they stop nobody who drives, disappear, do not land on the car, and come back when the player is far away |
| `hunt.test.ts` | The chase from the menu: that none begins by itself, when it is won and lost, police that come back, stop the car and then drive away, a third car, that three of them surround a slow car, that hiding does not help, and what it pays. The five levels: what each one brings, a way past every road block, who gets flat tyres, and what the helicopter sees |
| `carDetails.test.ts` | What a drawing hides by mistake: number plates that something covers, paint in front of an air intake, chrome inside of the body, and what the driver of each car can see: a windscreen that is more than a slit, thin pillars, a mirror above the road |
| `bridges.test.ts` | Nothing that a bridge stands on is on a road below, and no bridge hangs in the air because of that |
| `mapPins.test.ts` | Pins on the small map: beside each other, the goal in its true place, the police beside the arrow of the player, no jumps |
| `car.test.ts` | Gears and jumps; the order of the garage, and that a car is as long as its drawing, that it reaches the speed on its card, and needs all its gears; that every car climbs every hill; that a car pushed into a slope comes out again; that it does not hop from hill to hill; wheels that race in the air |
| `playerCar.test.ts` | The real car of the player among real walls: every car at every angle comes off a thin wall or the train that it stands across, without a jump, and out again wherever one drives off the roof of the tunnel. A car that is put back on its slope does not tremble in the picture. Trees do a little damage and never stop a car |
| `plane.test.ts` | The airport is flat and free; all three planes take off, fly loops, get fast in a dive, bounce off mountains and never get into them, land, and turn back at the end of the world; the seaplane swims; the rings hang free and can be reached |
| `train.test.ts` | The line has no corner and is not too steep, lies on dry ground or on its bridge, and meets each road at the same height; stations can be reached by car; the train stops, climbs and drives itself; when a crossing closes; what the driver sees on the rails, and the whistle; solid things that move |
| `rows.test.ts` | Up and down in a menu: the nearest button in the next row, and the same column again after a wide one |
| `cameraRig.test.ts` | The camera on the bonnet is fixed to the car, whichever way that tilts |
| `headlights.test.ts` | The light of a car leaves the road only when the car does |
| `loading.test.ts` | The car on the loading screen drives in whole pieces and is never left behind |
| `input.test.ts` | Game controllers: soft steering, triggers, menus, names of buttons, shaking; the cross of a wheel in menus; gears for fingers; changed keys and buttons, and that menus keep theirs; looking around, also with one finger while another one drives |
| `link.test.ts` | Messages that are broken, invented or too large are thrown away; who is let into a room, who hears what, who is gone; the way into a room, with *Stop* and late answers at every moment, and PeerJS that is really stopped; numbers that are never given twice; a car that moves evenly although messages are late, lost or in the wrong order |
| `together.test.ts` | Cops and robbers and the race from start to end, with players who leave, and ties; sixty rooms in which anything happens, and no coin is ever lost; a free place for everybody at every start; the referee; who leads and who drives the train; two cars that bump come to the same end on both computers, and no bump counts twice; what others hear of the own car; traffic that is the same on two computers |
| `pose.test.ts` | Feet never slide on the ground, knees bend only the way they go, and every corner of a body is held by its bones |
| `audience.test.ts` | Fans sit near to their goal, jump for their own team only, and sit down again |
| `dog.test.ts` | Dogs have their paws on the ground and are no larger than dogs |
| `visibleParts.test.ts` | Engines, iron and tape sit on every car where one sees them, and the test drive says what is tried |
| `people.test.ts` | People go around a car on the pavement, and never through it; they run from a car that slides, and help each other up |
| `zebras.test.ts` | People cross on zebras, at the same second on every computer, and no car drives into them |
| `bus.test.ts` | There is room for every bus stop, people get in and out, and only who comes from another stop pays |
| `walks.test.ts` | People walk on top of the pavement, and the pavement is known where they may land |
| `surprises.test.ts` | **Spoilers!** Room for every hiding place, blocks that fly, fall and come back, cats that always get away, news that give nothing away; they notice the ends of a long car |
| `derby.test.ts` | Who is out, who has won and what it pays; where eight cars stand; how much a hit breaks; whom a driver of the computer goes for, and that it never wants into a wall |
| `derbyFight.test.ts` | The computer fights alone, with real physics and walls but without pictures: nobody leaves the field, nobody is out at once, and a derby ends in good time |
| `togetherRoom.test.ts` | The real `Together` as the referee, without pictures: friends join, finish, leave, wish, get stuck, all in any order between two looks. Results are right, no coin is lost, no name stands for two. A game without a room, from its start to its end |
| `menuWords.test.ts` | Distances keep their unit, and buttons of two devices with the same number say whose they are |
| `bindings.test.ts` | Learning a wheel: every trap in [steering-wheel.md](steering-wheel.md#how-a-wheel-is-learnt) |
| `freight.test.ts` | The goods train: never two loads on one place, eggs that break and ice that melts; cranes stand on free land, lift every load to its place, and lose none when the train leaves early |

`golden.test.ts` compares with stored results. When it fails, ask one question: **did I mean to change this?** If yes,
run `npx vitest run -u` and look at the difference in the commit. If no, you have found a bug.

## All browser tests at once

`npm run verify` runs every browser test that asks what *happens*, four tools at a time, and prints one table; `npm run verify -- events train` only those. It takes two
or three minutes. They run on the processor, and `paintNothing` in `tools/browser.mjs` takes the painting away from them: shaders, textures and the order of everything stay, only
the last step is missing. Starting the game takes 6 seconds that way and not 47. A tool that looks at the picture says `paints: true`: photos, screens, `calm`, `record`,
and every tool that was given a folder for pictures. `verify` builds the game first, because `loading` looks at the build, and starts one server for all.

`events` throws the same dice in every run (`sameDice`), so a test that fails does so again. `DICE=7 npm run events` takes other ones, to look for rare faults when there is time.

## The test bench

In development `window.bench` (`src/dev/testBench.ts`) is the door for tools:

```js
bench.play();
bench.startJob('race:block');
bench.run(10, () => ({ gas: 1 }));   // ten seconds, in a moment
bench.save.money;
```

`run` calls `Game.advance` again and again without waiting for the clock. The second argument takes over the controls;
`bench.autopilot` is a driver that finds the way by itself. You can use all of this in the console of the browser while you
work on something: `bench.place(0, 0, 0)`, `bench.changeCar('monster')`, `bench.setHour(21)`.

For most things the bench has a word, and then the inside of the game can be rebuilt without touching the tools. For the rest there is `bench.game`, the running game itself. Tools are plain JavaScript, so a moved
name used to show up only when that tool ran, perhaps weeks later. Now `tests/tools.test.ts` lets TypeScript read all tools and fails when one uses something that the game no longer has.

## The photo album

[photos.md](photos.md) shows the city, the island, the cars and the people at four times of the day, next to each other. Each photo has a name to
copy. `npm run photos` takes them all again and writes the page; `npm run photos -- car_bean` only those whose name
starts like this. The list is `tools/photoList.mjs` with `tools/photoListIsland.mjs` and `tools/photoListSurprises.mjs`: a new photo is one
entry there. Never give an old name to a different photo, because people use the names to talk about them.

Every scene starts with a new game, a fixed clock and fixed chance. It is a new game in the same city (`bench.again`, `src/dev/again.ts`), because to load everything again takes
half a minute on the processor, and most of that is learning the shaders. Ten screens take two minutes that way and not six. If a picture ever looks as if something of the scene before
it was left, `FRESH=1` in front of the command loads the game for every one.

Graphics cards still round a little differently each time, so the tool compares each photo with the old one and keeps the old file when nobody could see a difference. **So git
shows exactly what a change did to the picture.** Look at that list before you commit.

The album is for people and agents who review the game, so it also shows what is in [surprises.md](surprises.md).

## The pictures of the README

`npm run pictures` takes the still ones, also for the portfolio. `npm run film` makes the moving one at the top (`docs/images/film.webp`): five short scenes, ten pictures a second.
`OUT=file npm run film -- crash` makes one scene alone, to have a look. It is a moving WebP that `tools/film.mjs` puts together itself, so no program for videos is needed.

## The album of screens

Photos show the world without anything on top of it. [screens.md](screens.md) shows the rest: every menu, and the boxes, messages and buttons
that stand on the picture while one drives, with a job, a chase, a game with others, a broken car. Each screen comes in three
sizes: a computer, a phone held sideways, and a phone held upright. That is where boxes lie on each other first.
`npm run screens` takes all of them, `npm run screens -- drive_ menu_pause_phone` only some.

The list is `tools/screenList.mjs`: `set` brings the game to the right moment, in the page and with the test bench. As in the photo
album chance and the clock are fixed, animations are switched off, and only pictures that have changed are written.
Pretended wheels and controllers are in the list as well, and three friends who only pretend to sit at other computers
(`src/dev/friends.ts`).

## Recordings: proof for a refactor

`npm run record` plays about 5,000 moments of the game and writes down everything that can be noticed: position, money,
jobs, texts, sounds and their volume, menus, shapes in the scene and hashes of pictures. After a change,
`npm run record -- compare` plays the same again and lists every difference.

```bash
git stash                     # or check out the state before your change
npm run record                # write down how it was
git stash pop
npm run record -- compare     # every part should say "the same"
```

For this to work the game has to be repeatable. The tool replaces chance by numbers that depend only on the time in the
game, runs timers on that time too, and turns off CSS animations. Recordings are not in the repository: pictures differ
between graphics cards.

Use it for changes that should change nothing. After a change you wanted, make a new recording.

**A test that cannot fail proves nothing.** When this net was made, bugs were planted on purpose (for example a
different bounce off walls) to see whether it caught them. Do the same when you add a check.

## Before a push

```bash
npm run check && npm test && npm run build
npm run playtest
npm run events
npm run controls
npm run island
npm run plane
npm run train
npm run together
npm run place
npm run calm
```

GitHub Actions runs the first line again and then publishes. If it fails, the old version stays online.

```mermaid
flowchart LR
  IDEA["an idea or a bug"] --> RED["a test that was<br>seen failing"]
  RED --> CODE["code and documents<br>in one commit"]
  CODE --> UNIT["check, unit tests, build<br>seconds"]
  UNIT --> REVIEW["code review"]
  REVIEW -- findings --> RED
  REVIEW --> ROBOTS["robots play in real browsers<br>npm run verify, minutes"]
  ROBOTS -- something is wrong --> RED
  ROBOTS --> PUSH["push to main"]
  PUSH --> CI["GitHub Actions:<br>check, unit tests, build"]
  CI -- good --> SITE["the published game"]
  CI -- wrong --> OLD["the old version stays"]
```

## Never tested

Said openly, so that nobody relies on it: the wheel tests use pretend devices shaped like a Thrustmaster T248 with a
separate stick, not the real ones. The same goes for game controllers. Sounds are measured, not heard. Touch controls
are tested with a pretended phone, never on a real one. Playing together is tested with several browsers on one computer, and the delays of a
Wi-Fi are imitated in `link.test.ts`. In one home it has been played over a real Wi-Fi, and that worked, but nobody has measured anything there.
