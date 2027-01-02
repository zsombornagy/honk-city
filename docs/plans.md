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

## From a second review, by another program

It read 2.31.0 and had five points. Three were right and are fixed in 2.31.1: a map that fails or works no longer touches what another tab has chosen or replaced meanwhile, an old tab looks before it writes the
progress, and `architecture.test.ts` sees every kind of import and follows it over other files. Two are for later:

- **What goes on behind a menu** is decided in several places of `game.ts` (`playing`, `running`, `letGo`, and exceptions for rides and the wheel setup). One function without graphics could decide it: does time pass, who steers, may a
  job begin. Nothing is wrong there now, so it is done together with the next change to pausing.
- **The list of maps reads every map completely.** Measure first with several large maps. Only if the menu is slow, keep a small list beside them.

It also wanted the robots to play on GitHub before publishing. They stay here: `npm run release` runs them all before it publishes anything.

## From a third review

It read 2.31.1 and had 14 findings, nearly all of them right. Fixed in 2.31.2: coins that were only kept at the next save, older copies of the progress, the choice of a newer map file, map files with a word of their own, late
news of computer drivers, cars left over from a larger room, two moves at the same time, sounds that started twice, and a release that could go on after something had changed. Left out, and why:

- **Two tabs that save in the same millisecond.** The game looks right before it writes. Locks or another database would mean moving the progress of every player, for something that nobody will ever see.
- **Player number 100.** A room would need a hundred people who come and go in one evening.
- **The old game behind `bench.again`** still listens to the window. Only tools use that, and nobody resizes their windows. Worth doing when a tool behaves strangely.
- **Drawing that throws an error.** Then there is no picture any more, and a tidy state behind it helps nobody.
- **Larger rebuilds** (one place that decides what goes on behind a menu, screens that cannot change the progress, seeing and being there as two things): each together with the next feature that needs it.

## From a fourth review

It read 2.31.2 and had 12 findings, again nearly all of them right. Fixed in 2.31.3: a goal that got lost when another computer began to lead, *Stop* that ended the next game, the last points of somebody who leaves, driving on behind another
window after a question, hidden buttons that a controller could choose, removing a map that another tab had just replaced, two strange kinds of roads, and notes that got lost when a release could not update this folder. Left out, and why:

- **Faster search for a way.** The review measured invented maps with up to 2,304 crossings. Honk City has 96 and the largest real map here has 170: the slowest of 350 ways took 0.65 ms. Worth doing when somebody makes a map of a whole city.
- **Loading a file of progress while another tab saves.** One has just said that the progress here is to be replaced, and a copy of it is kept anyway.
- **Saves of a newer game** keep what this game does not know, also for other maps. More is not needed as long as everybody gets the same version from one page.
- **Larger rebuilds**: the same answer as in the third review. The order it suggests (menus first, then the garage, then seeing and being there) is a good one.

## Split screen, later

Only after several computers have been played with for a while. It draws the world twice, and the old laptop was never measured. What has to change:

- `src/input/input.ts` mixes all devices into one driver. Each player would need their own: the wheel for one, a controller or the keys for the other.
- `game.ts`, `stage.ts` and `cameraRig.ts`: time passes once, and then camera, shadows, lamps and details are set for each half, with a small display of its own.
- The second player is a guest with one of the cars of the first. Jobs, coins and police stay with the first one.
