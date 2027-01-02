# Plans: what we have thought about already

[todo.md](todo.md) says what comes next, in one line each. Here is the rest: what players said, what was decided and why, how it could be built, and what is still open. So nobody has to remember it when its turn comes.
Whoever works on something reads its part first, and corrects it. When it is released its part goes away: then the reasons are in [decisions.md](decisions.md).

## Questions to the owner that are still open

Each was asked and not answered yet. Until then the game does what is written here.

| Question | Until then |
|---|---|
| One life or three in the demolition derby? | One |
| Do the engines sound right, and do other cars drive too carefully? | As they are |
| Is a test drive of 45 seconds long enough to feel a part? | 45 seconds |
| Does it run smoothly on the old gaming laptop, also at 300 km/h on the highway? | Nobody has measured it. *Fast* in the settings helps if it stutters |
| Is "Building with AI" in the README right? It speaks in the name of the owner | It stays as it is |
| Which licence does the code get? | The source is public since 2 January 2027, and without a licence nobody may use it. All versions of all files, all messages and all authors were searched for private things: there are none. With a free licence like MIT anybody could also sell the game, so this waits until the owner knows whether it may go to a shop like Steam one day. |

## The pictures and the big tidying

Two working branches: `album` has the new photos and the game as it was before the tidying. `tidy` has everything, also those photos. What is left:

1. The proof that the tidied game is the same: `npm run record` on `album`, `npm run record -- compare` on `tidy`, both with the same `RECORDS` folder. Then all robots.
2. `npm run layers` makes the pictures and the shares for [rendering.md](rendering.md), and [loading.md](loading.md) gets its table of times.
3. A last code review, and the release of 2.31.1 "Fair for everybody".

## From a second review, by another program

It read 2.31.0 and had five points. Three were right and are fixed in 2.31.1: a map that fails or works no longer touches what another tab has chosen or replaced meanwhile, an old tab looks before it writes the
progress, and `architecture.test.ts` sees every kind of import and follows it over other files. Two are for later:

- **What goes on behind a menu** is decided in several places of `game.ts` (`playing`, `running`, `letGo`, and exceptions for rides and the wheel setup). One function without graphics could decide it: does time pass, who steers, may a
  job begin. Nothing is wrong there now, so it is done together with the next change to pausing.
- **The list of maps reads every map completely.** Measure first with several large maps. Only if the menu is slow, keep a small list beside them.

It also wanted the robots to play on GitHub before publishing. They stay here: `npm run release` runs them all before it publishes anything.

## Split screen, later

Only after several computers have been played with for a while. It draws the world twice, and the old laptop was never measured. What has to change:

- `src/input/input.ts` mixes all devices into one driver. Each player would need their own: the wheel for one, a controller or the keys for the other.
- `game.ts`, `stage.ts` and `cameraRig.ts`: time passes once, and then camera, shadows, lamps and details are set for each half, with a small display of its own.
- The second player is a guest with one of the cars of the first. Jobs, coins and police stay with the first one.
