# Future plans

Ideas that are still open, with the reason for each. Nothing here is broken in a way that stops the game. When something
is done, delete it here and tell it in the news. The list began with an outside review of version 2.0.0; version 2.0.1
fixed the bugs that the review found.

**Where the next feature comes from:** watch somebody play from a fresh start, without helping. Where do they ask for
help, and which moment do they want again? That says more than any list.

| Watch without helping | What it tells |
|---|---|
| Start, steer, find the pizza ring | Does the first hint disappear while they still learn the pedals? |
| Crash, repair, drive away backwards | Can they do it without reading? |
| Pause, leave, come back | Do they find the car, and know what the game remembered? |
| Choose what to do next | What do they want again? That should be easier to find |

## For players

| Idea | Why |
|---|---|
| A goods train, with something to load at one station and to unload at another | When somebody has gone around with the passengers often enough |
| Two players on one screen, side by side | When playing on several computers has been tried. The city is drawn twice, so first measure how slow that is |
| The referee says yes to each guest, or closes the door when all are there | Today the four digits are enough, for people in one home. Needed before anybody plays in a large or unknown network |
| Playing together with friends in other houses | Needs a helper on the internet that passes everything on, and longer room numbers. Not before somebody asks for it |
| Repeat the hint for the first pizza when nothing happens for a while | It disappears after some seconds, maybe while somebody is still learning to steer |
| Better pictures again after a slow moment | Quality goes down when frames are slow, and stays down until the page is loaded again |
| Maps drawn by hand besides Honk City, and ramps, pins or parcels on real places | When somebody has played on a real place for a while: see what is missing there |
| Garages with names, one for each player | If people who share a computer quarrel about coins and paint. Until then one garage is part of the fun |
| A choice “beautiful / fast” in the menu | Only if a computer really struggles; see “Measure first” |

Small things that look wrong: the engine tray sticks out of some cars after a crash, and splinters can fly through the
cabin. The purse and the job text overlap by a few pixels at a width of about 820. Headlights stay off in the tunnel by
day.

## Measure first

- **On a gaming laptop that is some years old:** time until one can drive, the first crash, the first look from
  inside, Old Crumbleton in the evening, the mountain. So far everything was measured on one computer.
- **Playing together in a real Wi-Fi:** it works (January 2027, in one home, without any helper). Still to look at: do cars of others move evenly? Is cops and robbers with three police cars fair? The numbers are at
  the top of `src/rules/together.ts`. For ten minutes with every computer as the referee once: driving in traffic, a chase at night, a race, a menu and a small window on the
  computer of the referee, a computer that sleeps, and somebody who leaves and comes back.
- **The browser tools before a release** run on this computer and not on GitHub, which only checks, tests and builds. A short one there would need a machine that can draw 3D.
- **With real things:** a steering wheel with its own stick, a phone in the hand, small speakers.
- **Engine sound in Safari on a Mac:** once it came some time after the car had begun to move. On 1 January 2027 it was gone, and nobody knows why: no change was made for
  it. If it comes back, ask for Bluetooth headphones first, and whether opening and closing the menu helps.
- **300 km/h on the highway** on that laptop: is it smooth while the land is laid and traffic appears?
- **Below 20 pictures per second** the game runs slower than real time, race clocks as well, because `src/game/game.ts`
  takes at most 50 ms per frame. That protects the physics. Change it only if somebody notices.
- **The download** is about 1 MB of scripts (300 kB packed), nearly all in one file. Splitting it further helps only if the
  download turns out to be the slow part, and not the building of the city.

## In the code

| Idea | When |
|---|---|
| Move buying and choosing in the garage from `src/ui/screens.ts` into the rules, with tests: exactly enough money, one coin too few, the same horn twice | With the next change to the shop |
| Keep `src/rules/save.ts` pure, and put `localStorage` and the event between tabs into a small adapter | When saves go anywhere else than the browser |
| A test that holds the place of every island star by its number. The stars of the city are already in `golden.test.ts` | Before the next stars |
| Play whole rounds of every job at many levels in a unit test, and a clear error when a job wants more places than there are | With the next job |
| Teach `architecture.test.ts` to see dynamic imports, imports without names, and graphics that arrive through another file | When one slips through |
| Clearer names: `PlayerCar.velocity` (it is a speed, without direction), `Game.time`, `Game.mayRest`, `ScreenHost.changed()`, `Game.land()` | When working on that code anyway |
| Run the checks for pull requests as well, and decide on a licence for code and pictures | Before the source becomes public. Look through the whole history for private things first |
| A smooth edge where a dirt road meets steep ground: on the Summit Track the snow cuts into it in the shape of its triangles | When working on `roadMeshes.ts` or `terrain.ts` |
| A short test in a real browser on GitHub: title, drive, pause, repair, reload | When it is clear that the graphics work there reliably |

A small correction for the documents: a pause draws nothing, but still looks at connected controllers ten times a second,
so “costs nothing” is a little too much.

**Decided against:** a rewrite, an entity component system, a global event bus, a framework for dependency injection, and
splitting long files only because they are long. None of them would have prevented a bug that we had.

## Showing the project

A short story for the portfolio, linked from the title screen: one real bug, how it was found, and the proof that it is
gone. Two candidates. The first is two pedals that arrive
as one number: commit `e121297`, the detector in `src/input/bindings.ts`, “gas and brake on one axis” in
`tests/bindings.test.ts`, and the pretend wheel in `tools/playtest.mjs`. The second is the gear change that got lost on fast screens (commit `5e74702`, and the check “every gear
change counts on a fast screen” in `tools/controls.mjs`). To go with it, a short film: deliver a pizza, crash, repair, and
drive up the mountain at sunset. What was decided and noticed by a person has to come from that person.
