# Future plans

Ideas that are still open, with the reason for each. Nothing here is broken in a way that stops the game. When something
is done, delete it here and tell it in the news. The list began with an outside review of version 2.0.0; version 2.0.1
fixed the bugs that the review found.

**Where the next feature comes from:** watch somebody play from a fresh start, without helping. Where do they ask for
help, and which moment do they want again? That says more than any list.

## For players

| Idea | Why |
|---|---|
| Repeat the hint for the first pizza when nothing happens for a while | It disappears after some seconds, maybe while somebody is still learning to steer |
| Gears on touch screens: hide the gear stick modes, or add buttons for them | One can choose a gear stick there, but has nothing to shift with |
| “Try again” when the game itself does not load | If the main script does not arrive, the loading screen stays for ever |
| Better pictures again after a slow moment | Quality goes down when frames are slow, and stays down until the page is loaded again |
| Maps drawn by hand besides Honk City, and ramps, pins or parcels on real places | When somebody has played on a real place for a while: see what is missing there |
| A choice “beautiful / fast” in the menu | Only if a computer really struggles; see “Measure first” |

Small things that look wrong: the engine tray sticks out of some cars after a crash, and splinters can fly through the
cabin. The purse and the job text overlap by a few pixels at a width of about 820. Headlights stay off in the tunnel by
day.

## Measure first

- **On a gaming laptop that is some years old:** time until one can drive, the first crash, the first look from
  inside, Old Crumbleton in the evening, the mountain. So far everything was measured on one computer.
- **With real things:** a steering wheel with its own stick, a phone in the hand, small speakers.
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
| Give the right to publish only to the publishing step of the GitHub workflow | With the next change to the workflow |
| A short test in a real browser on GitHub: title, drive, pause, repair, reload | When it is clear that the graphics work there reliably |

Small corrections for the documents: a pause draws nothing, but still looks at connected controllers ten times a second,
so “costs nothing” is a little too much. And `npm run playtest` alone does not play every job: parcels, eggs and hikers
are in `npm run island`.

**Decided against:** a rewrite, an entity component system, a global event bus, a framework for dependency injection, and
splitting long files only because they are long. None of them would have prevented a bug that we had.

## Showing the project

A short story for the portfolio, linked from the title screen: one real bug, how it was found, and the proof that it is
gone. The best candidate is the gear change that got lost on fast screens (commit `5e74702`, and the check “every gear
change counts on a fast screen” in `tools/controls.mjs`). To go with it, a short film: deliver a pizza, crash, repair, and
drive up the mountain at sunset. What was decided and noticed by a person has to come from that person.
