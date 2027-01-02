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
| Shall the source become public? | No. Before that the whole history has to be searched for private things, and it needs a licence for code and pictures |

## The pictures and the big tidying

Two working branches: `album` has the new photos and the game as it was before the tidying. `tidy` has everything, also those photos. What is left:

1. Six photos are framed badly and get another place for the camera: `bridge_west` (a tree in front), `nature_beach` (only grass), `job_child` and `person_3` (a post), `person_2` and `person_4` (a parked car).
2. `npm run pictures` and `npm run film`, and look at them.
3. The proof that the tidied game is the same: `npm run record` on `album`, `npm run record -- compare` on `tidy`, both with the same `RECORDS` folder. Then all robots.
4. `npm run layers` makes the pictures and the shares for [rendering.md](rendering.md), and [loading.md](loading.md) gets its table of times.
5. A last code review, and the release of 2.31.1 "Fair for everybody".

## Split screen, later

Only after several computers have been played with for a while. It draws the world twice, and the old laptop was never measured. What has to change:

- `src/input/input.ts` mixes all devices into one driver. Each player would need their own: the wheel for one, a controller or the keys for the other.
- `game.ts`, `stage.ts` and `cameraRig.ts`: time passes once, and then camera, shadows, lamps and details are set for each half, with a small display of its own.
- The second player is a guest with one of the cars of the first. Jobs, coins and police stay with the first one.
