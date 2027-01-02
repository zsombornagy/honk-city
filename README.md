# Honk City

An open-world driving game that runs entirely in your browser. Deliver pizza, race through the mountains, fly a plane, or
explore the island together with friends in the same Wi-Fi.

I designed Honk City and built it with Claude Code, which wrote the code. I wanted to find out how far AI-assisted development
can take a 3D game: from procedural world generation and vehicle physics to hardware integration and automated playtesting.

**[Play Honk City](https://zsombornagy.github.io/honk-city/)** · [Technical documentation](docs/README.md) · [Screenshots](#screenshots) · [How to play](docs/playing.md)

![A short film: delivering pizza, a mountain road, the view from the driver's seat, a crash, and the island from a plane](docs/images/film.webp)

There are ten jobs, from pizza and taxi to rescuing ducks and catching the sock thief. There are races with medals, ten giant
bowling pins at the end of a jump, a police chase for whoever asks for one, 25 cars with a tuning shop, and three planes with paint guns.
In the stadium cars play ball, or fight until only one still drives, against friends or against the computer. There is nothing to install. It is made for steering wheels, and works with a
keyboard, a game controller and a touch screen too.

## Engineering highlights

| | Why it is interesting |
|---|---|
| **Procedural world** | There are no model or picture files. Cars grow from [a few curves](docs/driving.md), facades are painted as colour, height and material at once, and an island with 16,000 trees follows from [one page of numbers](docs/island.md). |
| **Hardware integration** | Real steering wheels, pedals and separate gear sticks. A browser only reports axes without names, so the game [asks and watches](docs/steering-wheel.md) until it knows which one is the brake. |
| **Audio synthesis** | [Engines without recordings](docs/decisions.md#20-the-engine-is-calculated-not-recorded): cylinders fire into an exhaust pipe, sample by sample. So every car sounds different, and coughs when it is damaged. |
| **Cars that fall apart** | Corners near a crash are pushed in, and the body is [sawn into pieces](docs/decisions.md#21-a-wreck-is-another-car-not-a-changed-one) that hang, drag and fly off. |
| **Multiplayer** | Up to four computers in the same Wi-Fi [share one city](docs/together.md) with the same traffic, train and police, and play nine games in it, without a game server. |
| **Real-world maps** | One command turns a real village from OpenStreetMap into [a map to drive in](docs/maps.md). |
| **Automated playtesting** | [Robot drivers](docs/testing.md) finish the jobs in the real game, set up a pretend wheel, and play together in up to four browsers. |

Three.js draws it, TypeScript and Vite build it. There is no game engine and no physics library.

```mermaid
flowchart LR
  PLAN["the plan<br>a map of letters, lists of numbers,<br>or a real village"] --> WORLD["the world<br>roads, houses, traffic, people"]
  INPUT["wheel, keys,<br>controller, touch"] --> CAR["physics<br>120 steps a second"]
  WORLD <--> CAR
  CAR --> RULES["rules<br>jobs, goals, police, games"]
  WORLD --> RULES
  RULES --> SHOWN["picture, sound, menus"]
  OTHERS["other players"] <-- WebRTC --> WORLD
  ROBOTS["robots that test it"] -.-> INPUT
  ROBOTS -.->|look at| SHOWN
```

[More charts](docs/architecture.md): the layers, the systems, the way through a frame.

## Building with AI

I decided what the game should be, played it, and said what was wrong with it. Claude Code wrote the code, the tests and the documents.
What made that work for more than a small demo was not one good prompt, but the things around the code that tell an AI when it is wrong.

**Architecture that can be checked.** The code is built in layers, each using only the ones before it, and a test fails when one reaches the wrong way. A new
job, car or building is one file and one line in a list. Every larger decision is [written down](docs/decisions.md) with what else was possible and what it costs,
because an AI that starts a new session remembers nothing of the last one.

**Nets against regressions.** More than 1,800 unit tests run in seconds. Before the big refactor, a tool recorded about 5,000 moments of the game: positions, money, sounds,
pictures. Afterwards it played them again and compared. It found distances on the screen that were a quarter of a second old, which no unit test had looked at. Every release gets a
code review first, and a bug is only fixed when a test was seen failing because of it.

**An AI that plays its own game.** Claude cannot hold a steering wheel. So the game has [a test bench](docs/testing.md), and robots drive through it: they deliver, crash, flee from the police, and take the train around the island.
That turns "it should work" into something that can be seen before anybody else plays it.

### Three stories

**The pedal that pressed itself.** Some pedals rest at 1 instead of 0, and Chrome reports exactly 0 until a pedal first moves, which looks like half gas with nobody
in the car. Some wheels even put gas and brake on the same axis. Each trap became a test with a pretend device, and the setup screen now learns a pedal by watching where it comes to rest.
Where the numbers cannot tell a foot from a rest, it says so and asks. [How a pedal is learnt](docs/steering-wheel.md#how-a-pedal-is-learnt)

**The arrows that were always right.** The first arrows on the road were laid anew from the car in every picture. Each picture was correct, and together they flickered as soon as
somebody did not follow them exactly. No test noticed, a person did at once. Now they are nailed to the road, and a test drives badly on purpose to see that they
lie still. [Why they are built that way](docs/decisions.md#38-the-way-lies-on-the-road)

**The car on the water.** When the shallow sea was added, all its new tests were green, and the car drove on top of the water. The tests asked whether the ground
was smooth and whether cars come out again, but not how deep the wheels were. It came to light because Claude had to explain why old recorded drives had changed, instead
of simply accepting new numbers. The test for the depth came first, was seen failing, and then the fix.

### What needed a person

- **What is fun.** The police once came whenever somebody drove too fast. It was a good feature on paper, and a nuisance in play. Now [a chase begins only when somebody asks for one](docs/decisions.md#48-the-police-come-only-when-somebody-asks-for-them).
- **How big the world gets, and how.** Claude compared [six ways to a bigger world](docs/bigger-world.md). I chose the map that is drawn by hand and filled in by rules.
- **Where to stop.** Playing together stays inside one home. That needs no server of our own and no accounts, and the game only connects computers that reach each other directly, as in one Wi-Fi.
- **Whether it looks and feels right.** A frame rate can be high and still [look uneven](docs/smooth-frames.md), and a test can only measure what somebody has thought of.

## Screenshots

| | |
|---|---|
| ![Delivering pizza](docs/images/pizza.jpg) | ![Behind the wheel, with working gauges and mirror](docs/images/inside.jpg) |
| ![A long jump at the beach](docs/images/jump.jpg) | ![The police are coming](docs/images/police.jpg) |
| ![Up the mountain](docs/images/mountain.jpg) | ![Old Crumbleton in the evening](docs/images/oldtown.jpg) |
| ![Driving home along the sea at night](docs/images/night.jpg) | ![The garage](docs/images/garage.jpg) |

**[The photo album](docs/photos.md)** shows every place, car and person at four times of the day, and [the album of screens](docs/screens.md) every menu.

## Running locally

```bash
npm install
npm run dev        # the game, also for other computers in the house
npm test           # the unit tests
npm run check      # format and lint rules
npm run build      # the published site in dist/
npm run verify     # robots play the whole game (first: npx playwright install chromium)
```

[testing.md](docs/testing.md) lists all the tools, and `npm run map -- "Hallstatt, Austria"` makes a map of a real place. Every push to `main` is tested and published on GitHub Pages.

## Technical documentation

[How it is built](docs/README.md) is the way in. Good places to start:

- [Architecture](docs/architecture.md): how the parts fit together, and what happens in one frame
- [Decisions](docs/decisions.md): why it is built this way, and what each choice costs
- [Testing](docs/testing.md): how we know that a change broke nothing
- [Extending](docs/extending.md): recipes for a new job, car or building

## Credits and licences

Designed and directed by [Zsombor Nagy](https://zsombor42.dev), code written by Claude Code.

**This game.** All rights reserved. Read the code, learn from it, and run it on your own computer; please ask before you publish, sell or reuse it: [LICENSE](LICENSE).

**Maps.** Maps of real places are made from data of [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap
contributors, under the ODbL. None is part of this repository.

**Sounds.** The engines and many small sounds are made in code. The others are recordings from [OpenGameArt.org](https://opengameart.org), nearly all public domain (CC0). The tyre screech is
["Car tire squeal skid loop"](https://opengameart.org/content/car-tire-squeal-skid-loop) by audible-edge (Tom Haigh),
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), converted and evened out in volume. Everybody who made one
is listed in [CREDITS.txt](public/sounds/CREDITS.txt).

The licences of Three.js, PeerJS and the font Fredoka are in [licences.txt](public/licences.txt).
