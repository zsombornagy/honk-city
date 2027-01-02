# The tools

Claude Code wrote this game, and it has no hands for a steering wheel, no ears and no patience for a loading screen. So it built itself tools: robots that drive, a camera that finds
the same place again, a recorder that notices when anything has changed. They take up about 12,000 lines, a fifth of what the game itself has. This page says what each one is for, how it works, and what it
cannot see. What the tests watch is in [testing.md](testing.md).

## Which one do I need?

| Question | Tool |
|---|---|
| Does what I have changed still work? | `npm run verify -- events train`: only the robots that it concerns |
| Did I change something that I did not want to change? | [`npm run record`](#the-recorder) before, `npm run record -- compare` after |
| What does it look like now? | [The studio](#the-studio): a picture in three seconds |
| Did anything else look different? | [`npm run photos`](#the-photo-album), and then look which files git shows as changed |
| Does text fit, on every phone? | `npm run overlaps`, then [`npm run screens`](#the-album-of-screens) |
| Is the picture calm while one drives? | [`npm run calm`](#the-calm-picture) |
| Why is it slow? | [`npm run frames`](#measuring), and `npm run layers -- costs` |
| Does it go wrong between two computers? | [`npm run together`](#several-computers-at-once) |
| Does a tool still fit the game? | `npm test`: TypeScript reads the tools |

## How a tool gets into the game

```mermaid
flowchart LR
  subgraph node [Node: tools/]
    TOOL["events.mjs<br>what should happen"]
    OPEN["browser.mjs<br>server, browser, clock, dice"]
  end
  subgraph page [Chromium: the real game]
    BENCH["window.bench<br>testBench.ts"]
    GAME["Game.advance(1/60)<br>again and again"]
    ROBOT["autopilot.ts<br>looks at the road,<br>answers with pedals"]
  end
  TOOL --> OPEN -- "Playwright" --> BENCH --> GAME
  GAME -- "where am I?" --> ROBOT -- "gas, brake, steering" --> GAME
  BENCH -- "money, damage, texts" --> TOOL
```

The game runs in a real browser with its real code. Nothing is replaced but the clock, the dice and the hands. All tools start with `open()` in `tools/browser.mjs`, and it knows these tricks:

| Trick | Why | Where |
|---|---|---|
| **Time stands still** until a tool says so. `bench.run(10)` is ten seconds of the game, calculated as fast as the processor can | A robot finishes a pizza delivery in a moment, and a busy computer does not change the result | `holdTime`, `bench.freeze` |
| **The same dice** | A test that fails has to fail again, or nobody finds out why. `DICE=7` throws other ones, to look for rare faults | `sameDice`, `newGame` |
| **Everything but painting** | On the processor, painting is nine tenths of the time. Shaders, textures and their order stay, so a mistake in them is still noticed | `paintNothing` |
| **Waiting for what happens**, never for a number of seconds | A fixed time is too short on a busy computer and too long on all others | `until` in the tools |
| **One server for many browsers** | Several servers that start together rebuild the same cache at the same time | `runParts` |
| **Every error in the page counts** | A test can be right while the console is full of red | `errors` |

These can stand in front of a command:

| | |
|---|---|
| `GRAPHICS=processor` | Draws without the graphics card: see [below](#the-graphics-card-that-stops) |
| `DICE=7` | Other dice, for `events` |
| `FRESH=1` | The albums load the game again for every picture |
| `PICTURES=folder` | `overlaps` keeps its pictures |
| `PHOTOS=folder`, `RECORDS=folder`, `OUT=file` | Another place for photos, recordings and the film |
| `AT_ONCE=2` | How many tools `verify` runs side by side |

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

## The robots

Three drivers live in `src/dev/autopilot.ts`. They get what a player has, a place on the road and a goal, and answer with pedals and a steering angle. They cannot cheat: the same
physics and the same walls are in their way.

| Robot | Drives |
|---|---|
| `autopilot` | Like a careful person: along the line on the map, slowly into corners, and it stops where it should |
| `racer` | As fast as the bends allow: it looks up to 160 m ahead and brakes early enough. `skill` makes it better or worse, and so the medals of a race got their times |
| `hunter` | Behind the thief, and into the thief |

What they play:

| Command | Plays |
|---|---|
| `npm run playtest` | Every job of the city to its end. Then it plugs in a pretend T248 with a separate gear stick, goes through the setup like a person, and drives off |
| `npm run events` | What happens on the way: police, crashes, repairs, bowling, the bus, drifting, the derby for one alone. The longest list, because every one of these has gone wrong once |
| `npm run controls` | Menus with every device, two tabs, phones, impatient clicks. It began as a list of bugs, and each check failed before its bug was fixed |
| `npm run island` | Races and jobs on the island, places, quick travel, falling into the water |
| `npm run plane` | From the ring at the airport through all rings in the sky, a loop, a roof, a lake, and back into the car |
| `npm run train` | Once around the island with every stop, and then somebody stands on the rails |
| `npm run surprises` | **Spoilers!** That everything hidden can be found |
| `npm run place` | A village from a file, opened through the menu. Damaged files too |
| `npm run loading` | The loading screen when the connection is slow, when files get lost, and without 3D. `-- times` prints [where the time goes](loading.md#where-the-time-goes) |

`npm run verify` runs all of them and `together`, four at a time, and prints a line for each:

```
good   train      64 s
good   together   176 s

All good after 384 s.
```

Everything runs on the processor and nothing is painted, so starting the game takes 6 seconds and not 47. A tool that looks at the picture says `paints: true`. `verify` builds the game first, because `loading` looks at
the build. What went wrong stands below its line, and everything is in a file for each tool: the last line says where.

### Several computers at once

`npm run together` opens two and then four browsers. Each is a computer of its own with its own progress, and a PeerJS server on this computer introduces them, so nothing goes over the internet.
One file for each part in `tools/together/`: meeting, every game, friends who disappear, and single moments that once went wrong.

Here time passes as on the clock, because two computers have to agree about it. That made this tool fail by chance whenever something else was running. Now `until` counts the seconds **of the
game**: on a busy computer time passes more slowly there, and the tool waits longer by as much.

For a picture with friends in it no second browser is needed: `src/dev/friends.ts` has friends who only pretend. They speak the same messages through a wire that never leaves the page.

## The recorder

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

**It looks where no test looks.** When the menus and the game were first taken apart, all tests were green, and the recording found distances on the screen that were a quarter of a second old.

## Looking at the game

### The studio

Most of the time of a change used to be waiting: 40 seconds to load the game on the processor, for one look at a new lamp. `tools/studio.mjs` keeps the game open in the background.

```bash
node tools/studio.mjs look script.js out.png    # runs the script in the game, and takes a picture
node tools/studio.mjs stop
```

```js
// script.js: `bench` is there, and what it returns is printed
bench.play();
bench.setHour(19);
bench.place(200, 68.7, -Math.PI / 2, 8);
return bench.render.calls;
```

A look takes about three seconds. The studio notices changed code by itself and loads the game again, closes after half an hour without a visitor, and each copy of the repository has one of its own.
It is for looking while one works. Tests and albums begin with a new game every time.

### The photo album

[photos.md](photos.md) shows the city, the island, the cars and the people at four times of the day, next to each other. Each photo has a name to
copy. `npm run photos` takes them all again and writes the page; `npm run photos -- car_bean` only those whose name
starts like this. The list is `tools/photoList.mjs` with `tools/photoListIsland.mjs` and `tools/photoListSurprises.mjs`: a new photo is one
entry there. Never give an old name to a different photo, because people use the names to talk about them.

Every scene starts with a new game, a fixed clock and fixed chance. It is a new game in the same city (`bench.again`, `src/dev/again.ts`), because to load everything again takes
half a minute on the processor, and most of that is learning the shaders. Ten screens take two minutes that way and not six. If a picture ever looks as if something of the scene before
it was left, `FRESH=1` in front of the command loads the game for every one.

**Take the whole album on a computer with a real graphics card.** There it needs about four minutes, and on the processor 52. The reason is the painting alone: the city stays loaded, but the processor
needs about three seconds for each of the 1,388 pictures. On a fresh computer:

```bash
npm ci
npx playwright install chromium
npm run photos
```

Then commit `docs/photos` and `docs/photos.md` on a branch of their own, because a push to `main` publishes the game. The first time on another computer more files change than usual.
For a few photos the processor is fast enough: give their names.

Graphics cards still round a little differently each time, so the tool compares each photo with the old one and keeps the old file when nobody could see a difference. **So git
shows exactly what a change did to the picture.** Look at that list before you commit.

The album is for people and agents who review the game, so it also shows what is in [surprises.md](surprises.md).

### The album of screens

Photos show the world without anything on top of it. [screens.md](screens.md) shows the rest: every menu, and the boxes, messages and buttons
that stand on the picture while one drives, with a job, a chase, a game with others, a broken car. Each screen comes in three
sizes: a computer, a phone held sideways, and a phone held upright. That is where boxes lie on each other first.
`npm run screens` takes all of them, `npm run screens -- drive_ menu_pause_phone` only some.

The list is `tools/screenList.mjs`: `set` brings the game to the right moment, in the page and with the test bench. As in the photo
album chance and the clock are fixed, animations are switched off, and only pictures that have changed are written.
Pretended wheels and controllers are in the list as well, and three friends who only pretend to sit at other computers
(`src/dev/friends.ts`).

### Nothing on top of anything else

`npm run overlaps` measures instead of looking: does any box lie on another one, or stick out of the screen? On six sizes of phones, in six moments, with the longest texts that can come. The worst
ones come together, such as a crash in the middle of a police chase, and nobody would think of taking a photo of that.

### The calm picture

A photo cannot show what goes wrong **between** two pictures. `npm run calm` looks for three things:

- **Something pops up.** Along nine roads the same view is drawn twice: with the details for the place before, and for this one. What differs has appeared in one moment.
- **Something flickers.** The camera moves by three millimetres. Edges may change, but never a whole piece of a wall.
- **The camera jumps.** A car drives close to houses and through the tunnel.

### Only for judging

These take pictures into a folder and check nothing: `gallery.mjs` (cars and buildings from near), `inside.mjs` (the seat of every car), `wrecks.mjs` (every car after a light crash and broken), `scenes.mjs`
(special things in town). `node tools/sheet.mjs sheet.png 7 280 docs/photos/*_day.webp` puts many pictures with their names onto one sheet, because mistakes are seen best beside each other.

### Taking a picture apart

`npm run layers` draws one street again and again: only the ground, only the sun, only what is brighter than white. [rendering.md](rendering.md) is made of it.

### The pictures of the README

`npm run pictures` takes the still ones, also for the portfolio. `npm run film` makes the moving one at the top (`docs/images/film.webp`): five short scenes, ten pictures a second.
`OUT=file npm run film -- crash` makes one scene alone, to have a look. It is a moving WebP that `tools/film.mjs` puts together itself, so no program for videos is needed.

## Measuring

| Command | Measures |
|---|---|
| `npm run frames` | What one picture costs in seventeen heavy moments, in milliseconds: the world, telling the graphics card, the card. So it also shows how much room is left for a slower computer. See [smooth-frames.md](smooth-frames.md#what-one-picture-costs) |
| `npm run speed` | Pictures per second and loading time of the finished build, once around the middle of town, from behind and from inside |
| `npm run layers -- costs` | Which share each step and each part of the world has in one picture |
| `npm run together -- speed` | How much work three friends in sight are |

Nothing else may run meanwhile, or they measure that.

## Making maps

`npm run map -- "Hallstatt, Austria"` asks OpenStreetMap for a real place and makes a file to drive in. It is the only tool that makes something for players. [maps.md](maps.md) tells how.

## The graphics card that stops

The game was written in a virtual Mac, and its graphics driver can stop for good: the screen freezes while everything else goes on. It happened with eight browsers, with two, and after many minutes with one.
Three things came out of looking for the reason:

- **`GRAPHICS=processor`** draws without the card. That cannot freeze, and photos are as good. Loading takes 40 seconds, which is why painting is left out, the studio stays open and an album begins
  again in the same game. Only `speed` and `frames` need the real card. With the processor their numbers are good only for comparing one version with another.
- **No video decoder.** Every browser left a connection open in the driver, for good. Two switches in `DRAWS_WITH` stop that.
- **Only one browser at a time** draws with the card (`MOST_BROWSERS`).

On a computer of its own none of this is needed.

**A tool that paints should paint only what somebody will see.** `bench.run(seconds, control)` paints once at its end, and `bench.run(seconds, control, false)` does not. In a loop of small steps that
is the difference between 16 minutes and two: so long `npm run pictures` needed for ten pictures, because it painted every step of a jump. And a measured time only counts when the picture is
really there: the browser hands the work over and goes on at once, so ask for a pixel (`readPixels`) before you stop the clock.

## Working and releasing

| Command | Does |
|---|---|
| `npm run release` | Checks everything once more, looks for private words in all that is new, puts the version into `main`, waits until it is really online, and only then tags it. `-- dry` stops before anything leaves the computer. See [working.md](working.md#a-release) |
| `npm run charts` | Draws every chart of the documents with the same program as GitHub. One wrong letter, and GitHub shows an error instead of the chart. `-- folder` keeps the pictures |
| `claude --plugin-dir tools/todo-list` | Starts Claude Code with [todo.md](todo.md) beside the chat. It changes when the file does, so one sees what is done without asking. `/todo` opens it again |
| `node tools/graphics.mjs` | Whether the graphics card still answers |

Some questions come only once: is one car faster than the race allows? Which browser leaves something behind in the driver? The scripts for them are written in a minute and thrown away. When the same question comes a
second time, it becomes a tool or a test.

The other files in `tools/` are parts of these: `photoList.mjs`, `screenList.mjs`, `frameList.mjs` and `layerList.mjs` say what is taken or measured, and `develop.mjs` turns a picture into a file.

## When you build another one

- **See it fail.** Plant the bug that it should find. A tool that never said WRONG has not proved anything yet.
- **One line for what is good, and all there is to know for what is wrong.** Where the car was, and what the screen said.
- **Look at the whole game, and not at a copy of a rule.** A robot that knows the answer finds nothing.
- **Make waiting short before you make the tool clever.** What takes ten minutes is not run.
- Put the command into `package.json` and a line into this page. `tests/tools.test.ts` reads the new file without being told.
