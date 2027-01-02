# Rules: jobs, goals, police and saved games

## Jobs

A job has three parts, in three places:

| Part | Where | Knows |
|---|---|---|
| **Definition**: what is special about pizza, taxi, a race… | `src/rules/jobs/*.ts` | Stops, pay, words. No graphics, no clock |
| **Job**: one round of it | `src/rules/jobs/job.ts` | Current stop, time, care, coins. No graphics |
| **Director**: what happens in the street | `src/game/jobDirector.ts` | Rings, passengers, messages, sound |

```mermaid
stateDiagram-v2
  [*] --> Waiting: no job
  Waiting --> Driving: stop in a ring until it is full, 0.9 s<br>start(definition)
  Driving --> Driving: arrive() at a stop<br>pay, comment, next stop
  Driving --> Finished: arrive() at the last stop
  Driving --> Cancelled: menu, or the thief got away
  Finished --> Waiting: end()
  Cancelled --> Waiting: end()
```

`JobDefinition` in `types.ts` is the list of everything a job can be. Most fields are optional. `pizza.ts` is the best
example to read: it fits on one page.

The director never asks "is this the pizza job?". It asks for properties: `fragile`, `chat`, `siren`, `course`,
`chasesThief`. A stop has a `task`, which says what counts as an arrival:

| Task | Arrived when | Used by |
|---|---|---|
| `deliver`, `pickup`, `dropoff` | The ring is full | Pizza, taxi, school bus, ambulance, ducks, post, eggs, hikers |
| `hose` | It stands long enough for the fire to go out | Fire brigade |
| `through` | It drives through | Races |
| `ram` | It bumps into the car that is the stop | Thief |

**A ring forgives** (`src/rules/ringStay.ts`). It fills up for everybody who is slower than 2.5 m/s and not more than 0.6 m outside of what one sees; whoever has been in it may roll 2.6 m
too far. Outside it drains slowly and does not begin again from nothing. It fills from the middle to its edge, with a small scale of tones, and when it is full a wave of light runs outwards
(`src/effects/wave.ts`).

### Clock, care and pay

- Each stop gives time for its distance along the roads: metres / 8 + 16 seconds. A job with `timeLimit` has one clock for
  everything instead.
- Running out of time never ends a job. It only costs the tip. The thief is the one exception.
- Every stop that pays says so, apart from the last one: there a single message has the sum of the whole job and, in small print, what the
  last stop brought (`JobDirector.finish`). Two amounts at once looked like two rewards.
- `care` starts at 1 and falls with every bump while something `fragile` is on board.
- `addHouse(task, min, max)` measures along the roads and not as the crow flies, so a stop is never just around the corner.

### Races

`COURSES` in `courses.ts` lists gates: crossings in the city, places on roads on the island. `race()` turns each course into a job definition, so a race is an ordinary job
with a `course`. Medal times are worked out from the length and an average speed: a new course needs no tuning by hand.

## Goals (`src/rules/goals.ts`)

A goal is a line with a function that looks at the save: `progress: (s) => [s.stats.fires, 1]`. The game only ever
**counts** things in `save.stats`; goals look at the counts. So the code for fires knows nothing about goals, and a new
goal about something that is already counted is one line. `suggestion()` picks the next goal to show. On the map of a real
place it leaves out goals that are `onlyInHonkCity`.

## The garage

A car or horn is bought once and stays. Paint is free. Prices of cars are in the catalog (`price`), those of horns in
`src/rules/shop.ts`, and so is buying itself: `takeCar` and `takeHorn`. There are two ways in: the blue ring in the city, and *Cars* in the menu. `Menus.garageClosed` says why the
second one is shut during a job, a chase or a rescue; otherwise it would be a way out of a chase.

25 cars cost from nothing to 2200 coins, and one job pays 10 to 60. So there is always one that is nearly affordable, and one
to dream of. Cars differ in more than speed: grass does not slow down some, and heavy ones push traffic aside. The three goals
for collectors (`cars4`, `cars10`, `carsAll`) count what is in `save.cars`; a new car makes the last one longer for those who have not
reached it yet.

The speed on a card is driven, not read from the gears (`topSpeed` in `src/vehicles/topSpeed.ts`): the air stops most cars before the
last gear ends. After every choice the garage is drawn again, at the same place and with the same button selected. The paint that is
on the car has a check mark. A car that still has the paint it came with, in a colour that is not for sale, gets a sentence instead.

**The tuning shop** is behind a button in the garage (`src/vehicles/tuningShop.ts`, with the parts in `tuning.ts`). A part is paid once, belongs to one car, and can be taken off and put on again for free. What
is tried on a test drive (`src/game/testDrive.ts`) is never saved. Why no part is simply better: [decision 58](decisions.md#58-every-part-of-the-tuning-shop-has-a-bad-side).

`Portraits` in `src/game/portraits.ts` paints the pictures of the cars, see
[decisions.md](decisions.md#36-the-garage-paints-its-own-pictures-of-the-cars).

## Surprises (`src/rules/surprises.ts`)

Some things are never announced: no goal, no pin and no line in the news speaks of them. Each pays a few coins when it is
found first, and from then on a page in the menu lists it. What they are is on a page of its own, because it spoils the fun:
[surprises.md](surprises.md).

## Police and thief

`src/game/pursuit` holds the cars and how they think, without messages or coins. `policeSystem.ts` and `thiefSystem.ts`
turn events into game: `police.update()` returns `back`, `lost`, `caught`, `found` or `won`, and the system answers with a
message, a sound or coins.

**Nobody is chased for driving fast.** A chase begins in the menu and nowhere else
([why](decisions.md#48-the-police-come-only-when-somebody-asks-for-them)). In the code it is a *hunt*. `Police.startHunt(seconds)` starts it, and `police.hunt` is
there as long as it goes on. What it pays is in `src/rules/hunt.ts`.

```mermaid
stateDiagram-v2
  [*] --> Rest: menu, 4 s head start
  Rest --> Chased: back
  Chased --> Rest: lost, all cars shaken off
  Chased --> Arrest: caught
  Chased --> [*]: found, or in the water
  Arrest --> [*]: they drive home
  Chased --> [*]: won
  Rest --> [*]: won
  Rest --> [*]: given up in the menu
  Chased --> [*]: given up in the menu
```

- **Five levels** (`LEVELS` in `src/rules/hunt.ts`), shown as stars. They come with the time and with nothing else, so nobody is punished for a mistake:

  | Stars | From | What they bring | Coins a minute |
  |---|---|---|---|
  | 1 | The start | One car | 10 |
  | 2 | 18 s | Two cars | 12 |
  | 3 | 1 min | Three cars, and now and then a road block | 16 |
  | 4 | 2.5 min | Four cars, a little faster, and spikes | 20 |
  | 5 | 4.5 min | Even faster, and a helicopter | 26 |

- **A road block** (`RoadBlock`) stands 100 to 200 m ahead, on the road that the player is on (`roadAhead`): a street beside it that only looks as if it were ahead does not count. On one side there are at least 3.7 m free, so a car always fits through, and on a lane that is too narrow for that there is none, only spikes. The police use the gap as well, whether they chase, stop somebody or drive home. It is cleared away behind the player. Never on the highway, where nobody
  would see it in time.
- **Spikes** lie across the lane of the player, and the other one is free. Who drives over them has flat tyres (`PlayerCar.puncture`): for 7 s the car slides and is slow, and then they are as good as new.
- **The helicopter** has a searchlight that runs after the player. Whoever was in it for a moment cannot shake the cars off (`guided`), and they are back sooner. Under a roof it sees nothing. After 4 s in a tunnel, or if the car
  has left the light for as long as that with quick bends, the crew has lost it. When the chase is over, it flies home with its light off.
- **Without an end:** a chase can also go on until they have the player. It always pays, also when one gives up or when something else begins, such as the game of a friend, and therefore less (`runReward`).
- They come from where the player will be in 4 seconds, at least 70 m away. From behind they would never see a fast car again.
- A car that is 45 m behind for 3 s and does not come closer, stuck, or on another level (in the tunnel below the player) has lost
  the player and stays away for 12 s. Nobody is behind in the first 8 s after it came. When none is left there are 8 s of rest.
- **Caught** is who is slower than 3 m/s next to them for 3.5 s: enough time to back out of a corner. While driving, one police car at the bumper
  does not count, because nobody could keep that up for minutes. Two need 7 s and three 4.5 s (`GRIP_SECONDS`), the car gets slower the longer they
  have a hold of it (`SURROUNDED`), and whoever shakes them off has all of that time again after a second.
- Then comes the **arrest** (`police.arrest`): the car brakes by itself, the police stop around it, and nobody can drive, start a job or
  enter the garage for about three seconds. The box with the clock is gone at once. Whoever lost gets 3 coins for each whole minute. Afterwards the police
  drive away, and are gone when they are 60 m away.
- A touch does not throw a police car aside (`RoadCar.steady`), and does not make the player faster. Only a crash at more than
  8 m/s sends it sliding.
- **The water is no way out.** Somebody who drives into the lake or the sea is put back on a road, which would shake off everybody. So the police boat has
  them (`PoliceSystem.swim`), and the chase is over. For the same reason *back to the road*,
  as a button and in the menu, says no while the police have a hold of the car (`Game.backToRoad`).
- The siren is loud when they come, softer with distance, and after some seconds it goes to the back by itself.
- Police cars follow `route()` until they are 26 m away. Then `PoliceCar.chase` takes over: an officer sees everything a
  third to two thirds of a second late, and every few seconds has another idea, such as watching from behind, pushing, driving beside or cutting in.
  Whoever is slower than 6 m/s is surrounded: one police car goes in front, the others to the side on which they
  are (`Police.sharePlaces`), around the player and never through. One that is alone stays at the corner, because alone it cannot close the way. A car that has overtaken then turns around quickly, because one that is slow and far away
  counts as stuck and stays away for a while.
- **Hiding does not win.** Whoever stays within 25 m for 20 s is found, wherever that is. The police cannot drive everywhere: there are
  yards, hills and walls, and a rule is simpler than closing every hole. The display warns after 8 s.
- No rings (`JobDirector.closed`), no garage, no jumps on the map. Otherwise the best plan would be to hide. The rings only wake up
  again when the car has left them, so nobody who is caught in one starts a job.
- The numbers come from a robot that follows the roads and never dodges, except that it aims at the gap of a road block (`tests/huntRobot.test.ts`). In three minutes it is caught in more than half of the
  tries with a Bean, and in about a quarter with the Red Rocket. One that rams every road block is caught far more often. In version 2.8 it won most of them, and players said it was too easy. Out of a
  ring of three police cars it gets away in about half of the tries, with full gas. Somebody who turns off the road does better.

**How close it is** is shown on the road around the car (`warn` in `src/game/danger.ts`, `src/effects/chaseRing.ts`): a red circle gets tighter until it touches the car, and marks
point to the police cars, broader the closer they are. From inside one does not see that piece of road, so there the edge of the screen gets red as well.

### The thief

- The thief picks streets that lead away, and slows down when nobody follows, so there is always a chance.
- A hit is a bump at more than 2 m/s, or two seconds at his bumper (`ThiefSystem`). With real cars one can push somebody along a whole street, and without the second
  rule nothing would come of it.
- The cars of the police and the thief are real cars: see [below](#how-they-drive).

### How they drive

`RoadCar` has the same physics as the car of the player (`CarPhysics`). What it adds is a driver: he gets a place to go to and a speed, and answers with a steering wheel and
two pedals, like a person.

- **Before a bend he brakes.** The place he wants to get to says how tight the bend is, and the grip of the tyres how fast one may be in it (`CAREFUL`).
- **Around calm people** he drives in a bow (`passBy`). When that does not work he pushes them, and feels it himself (`meet`).
- **Against a wall** he waits for a moment, backs out, and tries it past the thing, first on one side and then on the other.
- **Behind somebody slow he hurries** (`want` in `Police.update`): a car that came from ahead has to turn around, is 40 m behind then, and would need half a minute to be back.
- **Nobody is a ghost.** Two police cars that touch push each other apart (`part`), and so do a police car and the player: each one half of the way.
- The pickup of the police is tuned (`TUNED`). One from the shop would never see a fast car again.

## Drift points

Whoever slides gets points (`src/rules/drift.ts`), shown while they grow.

| | |
|---|---|
| A slide | From 12° between where the car looks and where it goes, at 25 km/h or more. Measured: in a bend without the handbrake it is never more than 5°, and with it 15° to 60°. So nobody gets points by accident. From 100° on the car has only spun around |
| Points | 100 in a second at 45° and 36 km/h. More for more speed, up to 108 km/h |
| A chain | Slides with no more than 2.2 s between them. Each one to the other side multiplies all of it, up to five times. In the air the clock stands still |
| Safe | When the chain has ended. Whoever bumps into anything before that loses it, and so does whoever is put back on the road |
| Coins | One for 250 points, and no more than 10 for a chain, because one can do it everywhere |

**Courses for drifting** (`SLIDES`) are races where nobody looks at the clock: the medals are for points (`points` in `courses.ts`). A slide only counts there while the car comes nearer to the next gate (`DriftSystem`): no points, no multiplier and no time for the chain. Otherwise turning around in one place would
be the easiest way to gold. Bronze is for one pull at the handbrake in each bend, and gold for whoever swings from side to side on the way as well. A robot in `tests/drift.test.ts` holds that.

## Weather

Nobody chooses it. It follows from the day and the hour (`src/core/weather.ts`), and `day` in the save counts the days.

| | How often | When | On the road |
|---|---|---|---|
| Sun | Most of the time, and the whole first day | | As ever |
| Rain | Nearly every second day, for 2 to 4 minutes | Between 9 and 20 o'clock. Clouds gather before it, and the road dries slowly after it. Often there is a rainbow | 76% of the hold, and 88% on grass |
| Fog | One morning in three | From 4 to 9 o'clock, in the valleys and by the sea. Above about 100 m one looks down on it | As ever, but one sees only about 150 m |
| Ice | One night in four, and in the mountains more than every second one | From midnight until the sun has melted it, at about 8 o'clock | 42% of the hold |

- **Tunnels are dry,** and meadows do not freeze. High up in the mountains it snows instead, and above the clouds there is nothing.
- **Tyres** are good or bad at it: racing tyres in the rain, monster tyres and bath soap on ice.
- **Everybody slows down:** traffic, police, and the drivers of the computer (`careful`).
- **A job gets its time back.** On a slippery road the clock gives back what a careful driver loses there (`slowerBy`, `Job.mind`): a sixth of the time in the rain, and nearly half of it on ice. So no medal is out of reach. And people give a bigger tip, in every job (`Job.arrive`).
- **Who stops the clock** in the settings has sunshine for good.

## The goods train

At each of the six stations a crane loads what this place has, and unloads what somebody there waits for (`src/rules/freight.ts`).

| Goods | From | To | Mind |
|---|---|---|---|
| 🥚 Giant eggs | Honk Bridge | Cactus Halt | They break when somebody brakes harder than 2.9 m/s² for longer than a moment. Who has only a key for the brake can tap it. The sign "Brake now!" comes early enough for a soft foot |
| 🛟 Rubber rings | Tootopolis | Lake Splosh | |
| 🪨 Castle stones | Old Crumbleton | Cabbage Corner | Heavy: the engine has a third less strength |
| 🌵 Cactuses | Cactus Halt | Honk Bridge | |
| 🧊 Lake ice | Lake Splosh | Tootopolis | It melts by the second, and is gone after seven minutes |
| 🥬 Cabbages | Cabbage Corner | Old Crumbleton | |

```mermaid
stateDiagram-v2
  [*] --> beside: waits at the crane
  beside --> waggon: the train stops here<br>3 seconds on the hook
  waggon --> waggon: eggs break, ice melts
  waggon --> there: three stations further<br>15 coins, or less
  there --> beside: nobody looks any more
```

- **Always three stations further.** So the three places on the waggon are always enough, and nobody has to choose what to leave behind.
- **15 coins** for a load that arrives as it should. Broken eggs and melted ice bring less, but never less than a third of it. 12 loads are a goal.
- **Whoever gets in** finds only the goods of this station on the waggon. What the driver had loaded is not the player's business.
- **In a room** everybody sees the goods: the message about the train has one number more, with one bit for each kind.

## The bus line

Whoever drives the bus is a bus driver (`src/rules/busLine.ts`), without any job from the menu. There are shelters all over Honk City, where people wait.

- **Stop** beside one of them, and they get in, one after the other, up to 12. The map shows all stops with 🚏 as long as somebody drives the bus.
- **At another stop** everybody gets out who has come from somewhere else, and pays 4 coins. Nobody pays at the stop where they got in.
- **Not** during a job, a game or a police chase. Whoever changes the car has no passengers any more. And whoever drives off while somebody is still on the way to the door leaves them behind: they walk back to the stop.
- At a stop there are people again when the bus has been far away, and nobody sees how they got there (`src/world/people/passengers.ts`).

## Near misses

Whoever passes another car very closely and very fast gets coins (`src/rules/nearMiss.ts`). It is decided when the other car is completely behind, by the closest moment.

| | |
|---|---|
| Close | No more than 1.6 m of air, from bumper to bumper (`wholeOf`), and no touch. In the middle of the next lane it is 2.3 m. On narrow roads, where less air is usual, no more than three quarters of that |
| Fast | The player at least 72 km/h, and 43 km/h faster or slower than the other one. Somebody who comes towards the player counts as well |
| Coins | 1 to 4, for how close and how fast. In a row the second one counts twice, the third one three times, and from the fourth on four times |
| A row | Ends after 9 seconds without one, and with every crash |
| No trick | The same car counts again only after 25 seconds, and one that stands or slides never. Also nothing for a car that was touched, however gently |

## Saved games

`src/rules/save.ts` keeps one JSON text in `localStorage` under `honk-city`.

- **Loading never fails.** A missing or blocked save starts a new game. From a damaged one `mend()` keeps every field that
  passes its check in `CHECKS`, and the rest starts as in a new game. The damaged text stays under `honk-city-damaged`.
  A version that never existed counts as the oldest one. Of a wheel only the control that cannot work is forgotten, such as a pedal without its two ends.
- **A browser that refuses to store** does not stop the game. The player is told once that nothing is kept.
- **New fields are free.** `load()` lays the save over a new game, so whatever is missing starts at its default.
  TypeScript asks for a check in `CHECKS` for each one.
- **Each map has its own progress.** Stars, places, medals and times of Honk City are in the save itself, those of other
  maps in `elsewhere`, by the id of the map. `progressOn(save, id)` gives the right ones. Coins, cars and goals are shared.
  The maps themselves are too big for `localStorage` and lie in a database of the browser ([maps.md](maps.md)).
- **Changed fields need a step.** Raise `SAVE_VERSION` and add a function to `MIGRATIONS`. Steps run one after another
  from any old version. A step that players already have must never change.
- **Ids are for ever.** Cars, horns, goals, courses, places, surprises, views and gear modes are stored by id. Change the text on the screen
  as you like, not the id. Stars of Honk City are stored by their number, so new ones belong at the end of the list.

`tests/fixtures/save-2026-12.json` is a save from an older game, with a wheel that was set up in it. It has to load for
as long as the game exists. Add a new file there when the format changes; do not edit the old one.

`seenVersion` remembers the newest version whose news the player has seen (`src/rules/releases.ts`). A new game starts with
the current one, so the news only greets people who come back. Step 1 → 2 of the migrations empties it for older saves.

**Two tabs, one save.** Each tab keeps the save in memory, so an old tab could overwrite a newer one. When another tab
saves, a tab gets a `storage` event, stops saving, and loads the page again as soon as somebody comes back to it. That event comes a moment later, and never to a page that the browser had put aside and brings back with
the "back" button. So `Keeper.store` also looks itself, right before it writes (`savedElsewhere`): what is there has to be what this tab has read or written last.

Saving happens after every arrival, reward and purchase, in the menu, and when the page goes to the background.

### A file with the progress (`src/rules/backup.ts`)

The save is only in one browser, so a new system on the computer would take it away. *Settings* has two buttons for that. The file says in plain words what it is, and holds the
whole save stirred up and with a seal: the coins do not stand there to be changed, and a file with a wrong letter is refused instead of giving back half a game. This is no protection
against somebody who reads the source, and need not be. A loaded save goes the same way as an old one (`migrate`, `mend`), so files from older versions work, and one from a newer
version is refused. Before anything is replaced, the player sees both side by side, and the safe answer is selected. The last five that were replaced stay in the
browser as `honk-city-before-` with the time; without room for that nothing is replaced. A wheel that is set up here stays, because another computer may give it another name, and so does how beautiful the picture is. A page is never
told whether a download has arrived, so the game does not say "saved" but asks the player to look. Maps of real places are not in the file, only what was found on them.
