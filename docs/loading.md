# Loading

There are no model files and no textures to fetch. The download is small, and then the computer builds a city and an island with seven towns from numbers. So loading is mostly **work**, and not waiting for
the network. This page says what that work is, in which order it is done, and how a page that is so busy still moves.

## What happens

```mermaid
sequenceDiagram
  participant N as Network
  participant P as Processor
  participant G as Graphics card
  N->>P: index.html, with the loading screen in it
  Note over P: the little car is on the screen
  N->>P: main.ts, the style, the letters
  P->>P: which map? Perhaps one from a file
  N->>P: the rest of the game
  Note over P: while the files run, they plan the island:<br>heights, roads, towns, rails
  P->>G: Stage: wake up
  P->>P: paint 14 surfaces: brick, grass, asphalt …
  loop after every few houses
    P->>P: City.build() goes on
    P->>G: here are new materials, learn to draw them
    P->>P: let the browser draw: the car moves
  end
  P->>P: new Game(): cars, people, menus
  P->>G: everything that may appear later, learn that as well
  P->>P: photograph the shops, saw the wrecks
  G->>P: ready
  P->>G: the first picture, and one through the mirror
  Note over P,G: Drive!
  N->>P: recordings of sounds, nobody waits for them
```

| Step | Where | What it does |
|---|---|---|
| 1 | `index.html` | Holds the loading screen with its own small style, so it is there before any script. If no script comes, a few lines in the page say so |
| 2 | `main.ts` | Fetches the letters, because the signs in the city are painted with them. Asks `src/rules/maps.ts` which map is played |
| 3 | `start.ts` arrives | With it comes the whole game. Many files plan their part of the world at the moment when they are loaded, as plain constants. That is why the map has to be known before, and why `main.ts` is so small ([decision 34](decisions.md#34-another-map-loads-the-page-again)) |
| 4 | `new Stage()` | Wakes the graphics card first of all, so that it can work beside the processor from now on |
| 5 | `surface()` | Paints every surface: colour, height and how shiny it is, all at once |
| 6 | `makeLayout()` | The plan of the city as plain data. It takes no time worth speaking of |
| 7 | `City.build()` | Draws it: roads, 36 blocks, then the island with its ground, forest, towns, fields and water |
| 8 | `new Game()` | Creates all systems and connects them |
| 9 | `game.start()` | Hands over the last materials, uses the waiting time, draws once, and starts the loop |

## How the page stays alive

A script that works for two seconds without a break is a page that is frozen for two seconds. So the work is cut into slices:

- **The builder is a generator.** `City.build()` does a few houses and then says `yield { done: 0.3, what: 'Houses of the city' }`. `start.ts` takes that, moves the little car on the loading screen, gives the browser a moment, and
  asks for the next slice. The builder knows nothing about a loading screen, and a test runs it to its end without one.
- **Not too many moments.** Each one waits for the next picture of the screen. With more than a hundred slices, that alone would be seconds. So the browser gets one only when the last was 50 ms ago (`PATIENCE` in `loading.ts`).
- **The car moves without the page.** It drives with a `transform` and a transition, which the browser does on its own even when the script is busy. It is sent on in pieces of half a second, never in the middle of one, because Safari jumped then.

## Nobody waits for the graphics card

A graphics card has to translate every kind of material into a program of its own before it can draw it. There are many, and each can take a good part of a second. If one first asks for a program when it is needed, the picture stands still.

- **Early.** After each slice `Stage.learn()` looks for materials that are new and hands them over (`renderer.compile`), without asking whether they are ready. While the processor builds the next houses, the card learns the last ones.
- **Also what nobody sees yet.** A splinter, a wreck, the beam of a helicopter, a house that fades in: each has a sample that is put into the scene for the first picture and taken out again (`wreckSamples`, `Island.samples`).
  Otherwise the game would stop for a moment in the middle of the first crash.
- **The waiting time is used.** When all is handed over, the card usually needs a little longer. In that time the game photographs the rooms behind the shop windows and saws the cars into pieces.
- **Once for real.** Shadows and the mirror are learnt only while drawing. So the first picture is drawn once from outside and once through the mirror, and nobody sees that.

## What is not done now

| What | When |
|---|---|
| Houses of a town near by | While one drives there, a few in each picture. Far towns are simple shapes |
| Pictures of the cars in the garage | One after the other, when the garage is opened |
| Wrecks of cars that do not drive in the city | When somebody takes such a car |
| Recordings of sounds | They are fetched after the start, and unpacked after the first click, because no browser makes a sound before |
| Playing together | Its library is a file of its own, fetched when somebody opens or enters a room |

## When something goes wrong

```mermaid
flowchart TD
  Q1{"does the first<br>script arrive?"} -- "no, or nothing after 25 seconds" --> A1["the page itself offers<br>Try again"]
  Q1 -- yes --> Q2{"does the rest arrive?"}
  Q2 -- no --> A2["Is the internet there?<br>Try again"]
  Q2 -- yes --> Q3{"can this browser<br>draw 3D?"}
  Q3 -- no --> A3["it says so, and which<br>browser can"]
  Q3 -- yes --> Q4{"does the world get built?"}
  Q4 -- "no, and it was a map from a file" --> A4["back to Honk City,<br>and it says why"]
  Q4 -- "no" --> A5["Something broke down.<br>Try again"]
  Q4 -- yes --> GO["Drive!"]
```

The last map that worked is kept until a new one has been seen working, so a bad file never locks anybody out. `npm run loading` tries the fast, the slow and the broken ways in real browsers.

## Where the time goes

The corner of the loading screen lists it in small print, and the first screen keeps the list (not on small screens). `timings.done('Houses of the city')` in
`src/core/timings.ts` books everything since the last call under that name, so nothing can hide between two names.

`npm run loading -- times` prints the same list for the finished build, the middle one of three visits. This is a Mac without its graphics card, a shared virtual machine, with all files already on
it. What is painted costs nothing here, so these are the times of the processor alone, and only good for comparing one line with another:

| What | Seconds |
|---|---|
| Page, letters, choosing the map | 0.04 |
| Game files and plan of the land | 0.28 |
| Waking the graphics card, drawing the loading screen | 0.79 |
| Painting bricks and grass | 0.48 |
| Plan and roads of the city | 0.11 |
| Handing out shaders | 0.11 |
| Houses of the city | 0.44 |
| Hills and mountains | 0.30 |
| Planting the forest | 0.51 |
| Towns, fields, roads, rails, water, trees of the city | 0.26 |
| Cars, people and menus | 0.45 |
| First moment of the game | 0.05 |
| Photos for the shop windows | 0.55 |
| Sawing cars into pieces | 0.31 |
| Waiting for shaders, first picture | 0.62 |
| **All together** | **5.33** |

No single thing stands out any more: the largest line is a seventh of the whole.

Three rules came out of this list:

- **Nobody waits for the graphics card.** Shaders used to be handed over at the very end, and then everything stood still until they were ready.
- **The bar gets a moment to draw only every 50 ms.**
- **Cheap questions first.** Most places in the forest stay empty. `soil()` in `plants.ts` finds that out before it asks for the height of the ground.
