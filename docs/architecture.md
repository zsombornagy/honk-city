# Architecture

Honk City is a single page that runs in the browser. There is no server of ours: the build is a folder of static files, and
progress is kept in the browser of the player. Several players connect their browsers directly ([together.md](together.md)). TypeScript, Three.js and Vite are the only big dependencies. There is no
game engine and no user interface framework.

```mermaid
flowchart LR
  subgraph home [At home]
    WHEEL["wheel, stick, keyboard,<br>controller, touch"]
    subgraph browser [The browser of one player]
      GAME["Honk City<br>TypeScript, Three.js, WebGL"]
      KEPT[("progress and maps<br>kept in the browser")]
    end
    OTHER["the same game on<br>up to three other computers"]
  end
  PAGES["GitHub Pages<br>only files"] -- "loaded once" --> GAME
  WHEEL --> GAME
  GAME <--> KEPT
  GAME <-- "WebRTC, from browser to browser" --> OTHER
  PEER["PeerJS server<br>introduces them to each other"] -.-> GAME & OTHER
  FILE["a map file of a real village"] -- "opened by hand" --> GAME
```

## The layers

```mermaid
flowchart BT
  core[core<br>maths, control types] --> link[link<br>other computers]
  link --> graphics & audio & input
  graphics[graphics<br>batches, surfaces, light and air] --> vehicles
  audio[audio<br>sounds] --> vehicles
  input[input<br>keyboard, wheel, touch] --> vehicles
  vehicles[vehicles<br>physics, gearbox, cars] --> world
  world[world<br>plan, buildings, traffic, people] --> effects
  effects[effects<br>smoke, fire, water, rings] --> rules
  rules[rules<br>jobs, goals, shop, saves] --> ui
  ui[ui<br>displays and menus] --> game
  game[game<br>systems and the frame] --> dev[dev<br>test bench]
```

A folder may only import from folders **below** it in this picture. `src/main.ts` and `src/start.ts` stand above all of them.
`tests/architecture.test.ts` checks this on every push, together with two more rules:

- **No circles** between files.
- **No graphics** in `core`, `link`, `input`, `rules` and `world/plan`. These decide what happens, so they have to run in a
  unit test without a browser. It also counts when a file that they use brings graphics along. Types may be imported, because they disappear in the build.

The order is a line on purpose. "May `audio` use `input`?" has an answer without a discussion.

| Folder | Answers | Good files to start with |
|---|---|---|
| `src/core` | What does everybody need? | `math.ts`, `controls.ts`, `signal.ts` |
| `src/link` | How do several computers talk? | `room.ts`, `messages.ts` |
| `src/graphics` | How do we draw a lot, cheaply, and make it look warm? | `batch.ts`, `textures.ts`, `picture.ts` |
| `src/audio` | What does it sound like? | `sound.ts` |
| `src/input` | What does the player want to do? | `bindings.ts`, `input.ts` |
| `src/vehicles` | How does a car move and look? | `carPhysics.ts`, `catalog/bean.ts` |
| `src/world` | What is in the city and on the island? | `plan/map.ts`, `plan/island/drawing.ts`, `city.ts` |
| `src/effects` | What flies, burns and glows? | `index.ts` |
| `src/rules` | What can you do, and what do you get for it? | `jobs/types.ts`, `jobs/pizza.ts`, `save.ts` |
| `src/ui` | What does the player read and press? | `hud.ts`, `screens.ts`, `page.ts` |
| `src/game` | What happens now? | `game.ts`, `context.ts` |
| `src/dev` | How do tools control the game? | `testBench.ts` |

[code-map.md](code-map.md) lists every file.

## From the page to the first drive

```mermaid
flowchart TD
  HTML["index.html<br>loading screen with its own style"] --> MAIN["main.ts<br>font, and which map?"]
  MAIN --> START["start.ts"]
  START --> STAGE["Stage<br>wakes the graphics card"]
  STAGE --> PAINT["surfaces<br>brick, grass, asphalt"]
  PAINT --> PLAN["makeLayout()<br>the city as plain data"]
  PLAN --> CITY["City.build()<br>block by block, then the island"]
  CITY --> GAME["new Game()<br>makes and connects all systems"]
  GAME --> READY["game.start()<br>first picture"]
  READY --> LOOP["GameLoop"]
  CITY -. "new materials, learnt beside the work" .-> STAGE
  GAME -. "only in development" .-> BENCH["window.bench<br>for the robots"]
```

The page is there at once, the world is built while one watches, and the graphics card learns its work beside that. What happens in which order, what waits for what, and where the time goes: [loading.md](loading.md).

## The game and its systems

`Game` in `src/game/game.ts` does three things only: it creates the parts, connects them, and decides the order in a
frame. What the parts do is in the parts.

| System | Looks after |
|---|---|
| `stage.ts` | Renderer, scene, light, camera, and what to give up on slow computers. Knows nothing about the game |
| `loop.ts` | Calls the game for every frame, and stops completely in a menu |
| `menus.ts` | Whether somebody drives or which menu is open, and with it whether the world moves |
| `browserEvents.ts` | Listens to windows, tabs and devices that come and go |
| `keeper.ts` | Writes the progress into the browser |
| `dashboard.ts` | Shows speed, gear and coins |
| `neighbours.ts` | All cars of the world, for everybody who asks who is near |
| `pace.ts` | Decides which moments of the screen get a picture, so that all frames have the same length |
| `playerCar.ts` | The car of the player: moving and colliding. `carDamage.ts` is its other half: breaking and being repaired |
| `cameraRig.ts` | The four views, looking around, the flight over the city, the mirror |
| `jobDirector.ts` | Starting, running and ending jobs in the street; pay and messages |
| `passengers.ts` | People who wait, jump in and wave goodbye |
| `policeSystem.ts`, `thiefSystem.ts` | Bring the cars from `pursuit/` into the game: messages, sounds, rewards |
| `navigator.ts` | The way to the next stop: line and pins on the map, arrows on the road |
| `nightLights.ts` | Street lamps, shop windows, headlights, police lights and fire: what shines at night |
| `stunts.ts`, `bowling.ts`, `starHunt.ts`, `nearMissSystem.ts`, `driftSystem.ts`, `busSystem.ts` | Things to do without a job |
| `weatherSystem.ts` | Rain, fog and ice: on the roads, in the display, and more time for jobs |
| `stadiumBall.ts`, `paintGun.ts` | The ball in the stadium, and blobs of paint: for one alone as well as in a game with others |
| `testDrive.ts` | A drive with parts that are not paid |
| `moving.ts` | Puts the player somewhere else while the screen is dark: back to the road, a place on the map, into the plane or the train, the start of a game |
| `rides.ts` | What is driven instead of the car: `planeTrips.ts` with `skyRound.ts` and `balloonField.ts`, and `trainTrips.ts` with `freightYard.ts`. See [driving.md](driving.md#the-plane) |
| `explorer.ts` | Which places of the island were found |
| `surprises.ts` | What is found without being announced: messages, coins, the mail at night |
| `together/` | Everything about other players: their cars, shared traffic, games. Does nothing when one plays alone. See [together.md](together.md) |
| `screenHost.ts` | Everything that menus can see and do |

### The context

Systems share a small `GameContext` (`src/game/context.ts`): save, layout, ground, obstacles, stage, sound, input, HUD,
effects and time. It holds **services, not systems**. A system that needs another one asks for it by name in its
constructor:

```ts
new Navigator(game, player, jobs, police)
```

So the block of `new …` lines in `Game` is the complete list of who depends on whom. This is its largest part. Every system here also gets the context, and an arrow
means "asks":

```mermaid
flowchart TD
  subgraph player [The player]
    PC["playerCar.ts"]
    CAM["cameraRig.ts"] --> PC
    DASH["dashboard.ts"] --> PC
  end
  subgraph doing [What there is to do]
    JOBS["jobDirector.ts"] --> PC
    THIEF["thiefSystem.ts"] --> JOBS
    DRIFT["driftSystem.ts"] --> JOBS
    WEATHER["weatherSystem.ts"] --> JOBS
    EXPLORER["explorer.ts"] --> JOBS
    FREE["stunts.ts, bowling.ts, starHunt.ts,<br>nearMissSystem.ts, busSystem.ts, surprises.ts"] --> PC
  end
  POLICE["policeSystem.ts"] --> PC
  NAV["navigator.ts"] --> JOBS & POLICE
  subgraph elsewhere [Somewhere else]
    MOVING["moving.ts<br>behind a dark screen"] --> CAM & RIDES["rides.ts<br>plane and train"]
  end
  TOGETHER["together.ts<br>other players"] --> JOBS & POLICE & RIDES
  NEAR["neighbours.ts<br>all cars of the world"] --> POLICE & THIEF & TOGETHER
  MENUS["menus.ts"] --> JOBS & POLICE & MOVING & TOGETHER & DASH
```

### Which menu is open

`Menus` in `src/game/menus.ts` is the one place that knows whether somebody drives. Everything else follows from it: whether the world moves, whether one hears it, and who gets
the keys.

```mermaid
stateDiagram-v2
  [*] --> Title
  Title --> Driving: Drive!
  Driving --> Pause: menu, another window,<br>a controller that is gone
  Pause --> Driving: Keep driving
  Driving --> Map: its button
  Map --> Driving: the same button, or a place
  Driving --> Door: stands in the ring of the garage,<br>the planes or the stadium
  Pause --> Door: Cars, Games
  Door --> Driving
  Pause --> Learning: a wheel or keys are set up
  Learning --> Pause
  Driving --> Question: another player would like to play
  Pause --> Question
  Title --> Question
  Question --> Driving: yes, and the game begins
  Question --> [*]: no, back to where one was
```

How a menu is made is split in three, so that a new screen needs to know nothing about keys or the game:

| Part | Answers |
|---|---|
| `menu.ts` | What is selected, and what do the arrow keys, the horn and the little cross do? |
| `screens.ts` | Which button leads where? |
| `mainScreens.ts`, `listScreens.ts`, `garageScreen.ts`, `travelScreens.ts` and others | What is on the screen? Plain functions that return an element |

### How parts talk

| Way | When | Example |
|---|---|---|
| Method call | A part uses something below it | `player.hitChaser(...)` |
| Return value | A question with one answer | `police.update()` returns `'caught'` |
| `Signal` | Several listeners, or a sender that should not know them | `player.bumped` |
| `onSomething` | Exactly one listener, set in `Game.connectParts()` | `jobs.onGarage` |

There is no global event bus. Events are easy to send and hard to follow; here every connection can be found with
"go to definition".

## One frame

The browser calls `GameLoop`, which asks `Pace` whether this moment gets a picture and how much time has passed. Then it
calls `Game.frame`, which calls `advance(dt)` and draws.
`advance` never draws, so tests can play an hour in seconds.

```mermaid
sequenceDiagram
  participant L as GameLoop
  participant G as Game
  participant P as PlayerCar
  participant W as Traffic, police, thief
  participant J as Jobs, navigator, goals
  participant S as Stage
  L->>G: frame(seconds)
  G->>G: advance(dt), at most 0.05 s
  G->>P: drive: physics in steps of 1/120 s
  G->>W: move, and report who touches the player
  W->>P: push and dent
  G->>J: arrivals, pay, the way ahead, goals
  G->>G: showWorld: effects, people, camera
  G->>S: draw (and the mirror)
```

The order in `updateGame` matters. In front of everything the other players are moved to where they are now, and at the end the
own news is sent.

1. **The car first.** Everybody else reacts to where it is now, not to where it was.
2. **Traffic, police, thief, the train.** Whatever can touch the car, before anything asks about its speed or damage.
3. **Damage, props, stunts, stars, surprises.** Consequences of the movement. Surprises can slow the car down as well.
4. **Jobs, then the navigator, then the ring at the target.** An arrival changes the next stop, so the way comes after
   it. A thief moves along with its stop, so the ring comes last.
5. **Goals.** After everything that counts something.
6. **Sound, model, displays.** They only show what has been decided.

## Resting

A menu that is open costs no processor time at all: `GameLoop` does not ask for another frame. (In a room with others it still
says "I am here" now and then, without drawing.) It rests when
`Menus.mayRest` says so, and wakes up when

- a key is pressed or the mouse moves on the title screen (events),
- a button of a wheel is pressed: wheels send no events, so the loop asks ten times a second, only while one is connected,
- something calls `wake()` or `drawStill()`, for example a new colour in the garage.

The sound is quiet at once, but it is only switched off after three minutes in the menu (`offAfter` in `sound.ts`): in Safari it took seconds until it came back
from that. `npm run events` proves both, and that no frames are drawn while the menu is open.

## Coordinates and units

Metres, seconds, radians. `x` goes east, `z` goes south, `y` up. A car looks along `+z` at yaw 0, so forward is
`(sin yaw, cos yaw)` in `(x, z)`. A Three.js camera looks along `-z`; that is why the camera turns by π.
Speeds are in m/s everywhere and become km/h only on a display.

## Names

- A name says what something **is for**, in plain words: `obstacles`, not `solidManager`.
- Values with a unit say so in their comment or name: `seconds`, `metres`, `kmh`.
- Functions that build something start with `make`; `update` moves things in time; `animate` only changes how they look.
- Names that are written into saved games (car ids, goal ids, `gearMode`) can never change. See [rules.md](rules.md#saved-games).
- Comments explain why, or what a reader cannot see. They do not repeat the code.
