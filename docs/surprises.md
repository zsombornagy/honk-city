# Surprises

> **Spoilers!** This page says what is hidden in the game and where. If you want to find it yourself, stop here and go for
> a drive.

Some things in the world are never announced. There is no job for them, no pin on the map, no goal, and the news of a
version says at most that they exist. They are for people who leave the road because something colourful stands in a field.

## What there is

| Id | Where | What happens |
|---|---|---|
| `cat` | Beside the door of some houses, on the lawn or close to the wall in a narrow lane, in the city and in all towns and villages | Leaps into the air at a honk or when a car comes too fast, lands, turns its back on the driver, and walks home. Says "Mew?" to a car that stops beside it |
| `bigCat` | On top of Sheep Hill | As big as a house. Breathes, snores, purrs next to a car that stands still, and opens its eyes at a honk |
| `train` | In the meadow east of Tootopolis | A toy train as big as a car, with a cat as driver. Stops at Clack Junction, whistles back at a horn, and brakes for whoever stands on the rails |
| `bricks` | South of Tootopolis | Walls and towers of giant toy bricks. A car goes through them, and they fly in all directions |
| `cubes` | In the meadows west of Cabbage Corner | Hills, trees, clouds, pigs and sheep, all made of cubes |
| `gem` | Inside the highest hill of `cubes` | One cube is not a stone |
| `wall` | A yard without a gate, outside of the wall of Old Crumbleton. The sign says 7½ | Tyre tracks lead into the wall, and there it is no wall |
| `broom` | In that yard | Sweeps by itself. At a honk it drops and pretends to be ordinary for five seconds |
| `owl` | Out on the land and in villages at night, never in Honk City or the two big towns: after 25 seconds of driving in the dark without a job or the police | Flies over the car and drops a letter. Drive to it to read it. Another one comes after five more minutes in the dark, or in the next night |

The first time, each pays 15 coins with a fanfare. Later letters pay 5. When something is found, the menu gets a page
"Surprises" with what was found so far. It does not say how much is missing, until nothing is.

At the third station of the Kettle Express, the platform has the number 3½. It pays nothing and nobody explains it.

On the map of a real place there are only the cats and the mail.

## Rules for new ones

- **Hint, do not copy.** They wink at things that many children like. No names, logos, figures, sounds or designs of
  others: a brick has knobs, but everything built from it is ours.
- **Nobody is told.** Not in `RELEASES`, not in the README, and not in the title of a commit. A test compares the news with
  this list. The [photo album](photos.md#surprises) does show them (`tools/photoListSurprises.mjs`): it is for people who review the
  game, and whoever plays does not look there.
- **Nothing is lost by missing them**, and nothing gets broken by finding them. Blocks do not damage a car, and nobody
  can hurt an animal.
- **They lie beside the way**, in sight of a road, so that curiosity is enough.

## How it is built

| Part | Where |
|---|---|
| Places, as data | `src/world/plan/island/hideouts.ts`: `HIDEOUTS`, `YARD`, `catPlaces` |
| Shapes and movement | `src/world/hideouts/` |
| Names, texts, letters, reward | `src/rules/surprises.ts` |
| Between them and the player | `src/game/surprises.ts`: messages, sounds, coins, when the mail comes |
| In the saved game | `surprises`: ids in the order of finding; `letters`: how many came |

`Hideouts` knows nothing about coins or messages. It reports through `onFound`, `onSound`, `onSay` and `onPuff`, and
`update` returns what the car feels: how much of its speed it keeps, and where the train touches it.

**Room.** Nothing grows within `free` metres of a hiding place: `inHideout` is asked when plants are planned
(`src/world/island/index.ts`), and `Meadow` leaves out the paving of the yard. A test checks that no road, house or tree
is in the way and that the ground is flat enough.

**Loose blocks** (`looseBlocks.ts`). A block that is hit leaves faster than the car comes (`FASTER`), or the car would drive through it in the air. Each block knows which ones lie on it. When one goes, they fall, and those on them. Leaves have
nothing below them, so they name the block that holds them (`heldBy`).
A block that lands turns onto the side that is lowest already. There is no pushing between blocks: nobody misses it while
driving, and 236 of them cost next to nothing. When the player is 80 m away, everything is built up again.

**The toy train** (`train.ts`) runs on an oval whose points know their distance from the start, so each wagon is only the
engine some metres earlier. For the player it is solid but cannot be pushed (`PlayerCar.hitThing`).

**Cats** (`cats.ts`) leap to the side and not away from the car, because in front of it they would have to be faster than
the car. Whatever happens, no car comes nearer to one than half a metre, and none goes home while
a car stands there.

**The wall that is none** is drawn like the others and left out of `yardWalls()`, the list of what is solid.

**Cost.** What is more than 700 m from the camera is hidden, and its parts stand still. Cats are drawn up to 110 m, except for the
big one, which can be seen from the road.

## Checks

`tests/surprises.test.ts` looks at the places, the blocks, the cats and the saved list. `npm run surprises` finds all of
them in the real game, and saves pictures if you name a folder: `npm run surprises -- some/folder`.

## A new one

1. An id in `Discovery` and a place in `HIDEOUTS`, or a rule like `catPlaces`. The id is stored in saved games: choose it once.
2. Its name and text in `SURPRISES`. TypeScript asks for them.
3. A class in `src/world/hideouts/` with a `group`, created and updated in `Hideouts`, with `onFound('its-id')` at the right moment.
4. What is solid goes into `addHideoutColliders`, sounds into `Sound.surprise`.
5. A line in the table above, a check in `tools/surprises.mjs`, and a photo in `tools/photoListSurprises.mjs`.
