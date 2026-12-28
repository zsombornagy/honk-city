# Testing

A game is hard to test because "correct" is often a feeling. So there are different nets for different fish:

| Command | Proves | Takes about | In CI |
|---|---|---|---|
| `npm run check` | Format and lint rules | 1 s | yes |
| `npm test` | Rules, physics, plan, bindings, saves, layers | 1 s | yes |
| `npm run build` | Types, and that it can be built | 2 s | yes |
| `npm run playtest` | Every kind of job can be finished in the real game; a pretend wheel can be set up and drives | 10 s | no |
| `npm run events` | Police, crashes, repairs, bowling, sounds, the news after an update, and that a pause costs nothing | 10 s | no |
| `npm run controls` | Menus with keys only, sliders, two tabs, fast screens, impatient clicks | 10 s | no |
| `npm run record -- compare` | **Nothing at all changed** | 20 s | no |
| `npm run loading` | The loading screen: fast, slow, and without 3D (needs a build) | 10 s | no |
| `npm run speed` | Frame rate and loading time (needs a build) | 20 s | no |

The browser tools need `npx playwright install chromium` once. They use the graphics card, which the CI machine does not
have; that is why they run on the computer of the developer, before a push. Do not run two of them at the same time:
each one already uses several browsers.

`npm run controls` began as a list of bugs. Each check failed before its bug was fixed. When you fix a bug that a unit test
cannot reach, add it there first and see it fail.

## Unit tests (`tests/`)

| File | Watches |
|---|---|
| `architecture.test.ts` | Layers, circles, and no graphics in the rules |
| `docs.test.ts` | Files, links and commands named in these documents exist |
| `golden.test.ts` | Fixed numbers: the plan of the city, drives with each car, pay of every job, an old save |
| `save.test.ts` | Migration steps, broken saves, a browser that refuses to store |
| `releases.test.ts` | The version is the same everywhere, and every release has something to tell |
| `jobs.test.ts`, `layout.test.ts` | Distances, pay, and that every spot can be reached |
| `gardens.test.ts` | Bushes that hug the walls, paths that lead to the door |
| `wreck.test.ts` | Every car can be sawn into pieces and none is lost; drivers fit inside; pieces come to rest and find their way back |
| `engine.test.ts` | Each engine: its note, its volume, no overload, enough middle notes for small speakers |
| `car.test.ts`, `bindings.test.ts` | Gears, jumps, pedals that rest at 1, a stick with its own cable |

`golden.test.ts` compares with stored results. When it fails, ask one question: **did I mean to change this?** If yes,
run `npx vitest run -u` and look at the difference in the commit. If no, you have found a bug.

## The test bench

Tools never reach into the game. In development `window.bench` (`src/dev/testBench.ts`) is the one door:

```js
bench.play();
bench.startJob('race:block');
bench.run(10, () => ({ gas: 1 }));   // ten seconds, in a moment
bench.save.money;
```

`run` calls `Game.advance` again and again without waiting for the clock. The second argument takes over the controls;
`bench.autopilot` is a driver that finds the way by itself. You can use all of this in the console of the browser while you
work on something: `bench.place(0, 0, 0)`, `bench.changeCar('monster')`.

Because the bench is the only door, the inside of the game can be rebuilt without touching the tools.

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
```

GitHub Actions runs the first line again and then publishes. If it fails, the old version stays online.

## Never tested

Said openly, so that nobody relies on it: the wheel tests use pretend devices shaped like a Thrustmaster T248 with a
separate stick, not the real ones. Sounds are measured, not heard. Touch controls have never been used on a real phone.
