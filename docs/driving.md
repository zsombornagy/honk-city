# Driving

## The way from a pedal to a moving car

```mermaid
flowchart LR
  D["wheel, stick, keyboard,<br>controller, touch"] --> I["Input.poll()"]
  I -- CarInput --> P["PlayerCar.drive()"]
  P --> G["Gearbox.step()"]
  G -- push and brake --> C["CarPhysics.step()<br>120 times a second"]
  C --> H["collisions"] --> M["CarMesh, camera, sound, gauges"]
```

`CarInput` in `src/core/controls.ts` is the only thing the car knows about devices.

How a wheel, a pedal or a key becomes one of its numbers is told in [controls.md](controls.md).

## Physics (`src/vehicles/carPhysics.ts`)

An arcade car in one file instead of a physics library:

- Speed is split into **forward** and **sideways**. The gearbox pushes forward; the tyres remove sideways speed, but only
  up to a limit. What is left is a slide. The handbrake lowers the limit.
- The steering angle gets smaller with speed, so the car can be controlled at 130 km/h with arrow keys.
- On hills the car is pulled down the slope, and it leans sideways with the ground.
- **Every car climbs every hill.** While somebody presses the gas, a hill holds the car back by at most a quarter of the power of its engine
  (`HELP_UPHILL`), and only slopes over 68° are too steep. Cars for rough ground (`offroad`) are faster on grass and sand, no more.
  On a slope that is too steep a car loses its speed and rolls back. Only what is steeper than 73° is a wall that throws it back and leaves
  dents. The old rule was "more than 2 m higher at the bumper", which made a wall out of every hill for a long car.
- **Nobody stays in the ground.** Other cars, police, stones and walls push the car aside and know nothing of hills, so a push can end inside of a
  slope. There every way out looked like a wall, and players sat in the mountain with one corner of the car in the open. Now each step begins with
  `outOfTheGround()`: the car is lifted onto the slope, or put back when that would be a jump up a cliff.
  A car that comes to stand across a thin wall was pushed to this side at one end and to that side at the other, and never came out. Now it
  slides off to the side where its middle is, and slowly pulls the end behind the wall along. Whether an end is behind something is asked
  directly, between it and the middle (`cutOff` in `playerCar.ts`), and not guessed from an angle. Nothing is ignored on the way: a version
  that ignored the wall for a while let cars slide into houses.
  `PlayerCar.drive` calls `outOfTheGround()` before it measures a step, or the way back would count as movement and the picture would tremble.
- The ground is a function `height(x, z, y)`; `y` tells a bridge from what is below it. Ramps are heights in it. A car takes off when the ground falls away faster than
  gravity pulls. Kerbs are too steep to count as ramps.
- **The air** takes more the faster one is (`AIR`), and a car with a good shape less of it (`air` in its `CarSpec`): that, and not only a strong engine, makes 300 km/h possible, after
  1.4 km of full gas. Above 150 km/h the same turn of the wheel does less and less (`CALM`). Before, a tenth of it was already all that the tyres can hold.
- **A river is a ford, and so is every shore** (`ford` in `src/world/plan/nature.ts`). The bed of a river is 3 m deep to look at, but wheels find firm gravel 55 cm under the water (`GRAVEL`), so every car gets through:
  slowly, because water holds back the more the faster one is (`WADES`). The lake and the sea are like that for 28 m from the shore (`SHALLOWS`), and the pond in the park everywhere. Further out it is deep: there one swims, and is brought back to the road.
  Below and beside a low bridge it stays deep (`Land.lowBridge`): over a river there are two metres up to the deck, and no car fits. Below a high one a car gets through, between its piers (`bridgePiers`). The plane does not land on any water.
- **The beach of Honk City** goes down where its sand is drawn (`seabed` in `ground.ts`): flat to the edge of the wet sand, and then to the gravel. Wheels that sink into sand that one sees look wrong at once.
- **A landing takes speed.** What goes straight into a slope is gone, and only what goes along it is left (`KEEPS`, `GAINS`). For a moment afterwards the
  springs hold the car on the ground (`SETTLES`). Before, a car kept all of its speed when it hit the next hill, and hopped from hill to hill: over
  steep ones at 140 km/h it was in the air for seven of eight seconds.
- **The nose follows the flight** in the air, a little late.
- **The wheels have a speed of their own** (`wheels`). On the ground it is that of the car. In the air the engine makes them race up to the red line, and the
  brake stops them at once. The speedometer, the engine and the turning wheels in the picture go by it. An automatic gearbox goes by the car,
  or it would land in the wrong gear.

It runs in fixed steps of 1/120 s, whatever the frame rate is. The same input gives the same drive on every computer,
which is also what makes recorded test drives possible. A fast
screen has frames without a step, so a gear change waits in `PlayerCar` until a step has seen it.

The gearbox has three modes. `auto` shifts by itself, `stick` follows the stick or the paddles, and `clutch` also wants the
clutch pressed, and crunches if it is not. A high gear at walking speed has little power, so choosing the right gear
matters.

Every crunch wears the gearbox (`wearGears` in `src/game/carDamage.ts`). After about seven it breaks, and the car stops
until the repair button is pressed. After half of that the message gets louder. Changes with the clutch make up for some of
it, and every repair makes it new; the button is there from that moment on. The other two modes never wear it.

### Wet and icy roads

`ground.slippery(x, z, y)` says how much water and ice is on the road at a place, each from 0 to 1. `holdIn` in `carPhysics.ts` makes one factor of it, on top of the grip that the ground has anyway.

- **Brakes lose a little less than corners do** (`BRAKES_KEEP`), or nobody would ever come to stand in front of a red light.
- **On grass and snow** rain changes little, and ice nothing: they are slippery enough.
- **All cars feel it**, because traffic, police and the drivers of the computer have the same physics. They know it, too: `careful` is how much more slowly they drive, and the police also ask how fast a bend can be on such a road (`CarPhysics.holds`). Without that they slid off the road at every bend.

How often there is such weather, and what the rules do about it, is in [rules.md](rules.md#weather).

## Collisions and damage (`src/game/playerCar.ts`, `src/game/carDamage.ts`)

The car is two circles, one at each end. A car longer than 5 m has a third one in the middle, and other cars see all three
(`PlayerCar.outline`); for shorter ones the middle is enough. What knocks over cones and makes people jump is `PlayerCar.nose`.
Whatever meets the player goes through `circlesOf` in `src/world/motion.ts`: traffic that brakes (`Driver.behindAll`), the police, and
the [surprises](surprises.md). Something new that only looks at `x` and `z` misses the ends of a bus. A hit moves it out of the wall, takes away the speed into the wall and turns it
along the wall. Every bump goes through one place, `bump()`:

1. Too soft, or too soon after the last one: nothing.
2. Sound and a shaking camera.
3. Above 4.5 m/s: dents, loose pieces, damage. At full damage the car is broken until somebody presses the button.
4. `bumped` tells the others. The job director uses it to shake the pizza.

### How a car falls apart (`src/vehicles/wreck.ts`)

Whole cars share their shapes. With its first crash a car gets a `Wreck`: the same car with shapes of its own, sawn into
pieces. The repair throws the wreck away and shows the shared shapes again, so nothing has to be undone.

```mermaid
flowchart LR
  D["drawCar()"] --> P["carParts<br>whole car, shared"]
  D --> W["wreckParts<br>the same car in pieces"]
  W --> R["Wreck<br>copies for one car"]
  R --> N["Dents<br>push corners in"]
  R --> S["strain<br>loose, then gone"]
  S --> F["Flight<br>bounces, rolls, lies still"]
```

- **Pieces:** bonnet, boot, two doors, two bumpers, two mirrors. `wreckParts.ts` cuts them out of the finished shapes, so
  a car only says where its door, bonnet and boot are (`panels` in the catalog). A test counts the corners: nothing may be
  missing or there twice.
- **Strain:** every crash loosens every piece, and more so on the side where it hit (`PLACE` in `wreck.ts`). At 1 a piece
  hangs on its hinge, flaps in the wind and swings in corners; a hanging bumper drags along the road with sparks. At its
  `tear` value it flies off and stays on the road.
- **Broken:** everything opens at once, a door and a back wheel leave the car, and it sinks to that corner. This has to
  be seen from behind too, where most players look from, although most crashes are at the front.
- **Inside** (`Cockpit`): cracks in three steps, warning lights, a mirror and a sun visor that hang down, the bonnet in
  front of the windscreen, and an airbag.
- **Repair:** only below 30 km/h (`MEND_BELOW`), and the car stands on its handbrake until it is whole. Before, a button mended it at full speed, and a crash cost nothing. `mend()` lets the pieces fly back before the whole car returns.

Traffic, police and the thief use the same code, but never break down. Traffic is whole again when nobody is near.

## Cars (`src/vehicles/catalog`)

Each car is one file with a `CarDefinition`:

| Part | Example |
|---|---|
| `spec`: numbers for driving and the shop | `gears`, `grip`, `mass`, `price`, `offroad` |
| `body` and `cabin`: a few curves | height and width along the car, where the windows are |
| Style | wheels, mirrors, door handles, antenna |
| `addDetails(kit)` | lamps, grille, an ice cream on the roof |

`loft.ts` pulls a skin over the curves and cuts out wheel arches, windows and door gaps. The driver's seat for the inside
view is worked out from the same curves.

No code outside the catalog asks *which* car it is. If one needs something special, it becomes a number or a property in
`CarSpec`: `hoseHeight`, `chaseDistance`, `engine`. That is why a new car needs no change anywhere else.

A car without a cabin of its own, such as a bus or a van, is one long body. It says itself where the driver sits (`seat`) and where the
mirrors and handles are, and `sidePanes` draws windows for the passengers. A car whose wheels stand beside its body, such as the hot
rod, has an `archGap` that makes the arches vanish.

The pieces for a crash (`wreckParts`) are only sawn for the car of the player and those in traffic (`ON_THE_ROAD` in
`src/world/driver.ts`). The others follow when somebody takes them in the garage, so more cars do not make loading longer.

`parts.ts` in the same folder has what cars share, and `carFace` puts together what an ordinary car has at both ends: lamps with a reflector or a pattern in the glass, the gaps around bonnet
and boot, air intakes, exhausts. `kit.onTop(x, z)` and `kit.onSide(y, z)` say where the paint is, also on the round shoulder, so a line or a strip follows the
body when its curves change.

The windows are tinted but clear. `interior.ts` therefore puts seats, a dashboard and a driver into every car. They are
hidden when the player sits inside, where `Cockpit` has a finer version, and the driver is gone when the car has broken down.

`CarMesh` puts a car together, with shared shapes and its own paint. Traffic, police and the thief use the same class.
`Cockpit` is only built when somebody wants to sit inside.

## Tuned cars

`tuned(spec, setup)` (`src/vehicles/tuning.ts`) returns a changed copy of a `CarSpec`, or the very same object when nothing is changed, so a car without parts drives exactly as ever. What no car had before is in `tune`:

| Number | What it does |
|---|---|
| `brakes` | The brake pedal |
| `softGrip`, `softDrag` | Hold on grass, sand and snow, and how much those hold back |
| `wetGrip`, `iceGrip` | Hold on a wet road and on ice. Racing tyres are made for the sun |
| `downforce` | More hold the faster it is, as a wing gives |
| `traction` | So much push reaches the road from standing. The rest is smoke: wheels that spin |
| `fade` | The part of its push that an engine has lost at top speed |

A limousine (`stretch.ts`) is the same car with everything in front of the driver further in front and everything behind further back, also its doors, its engine and the pieces into which it breaks. Spoilers, stripes, lights and hats are
in `src/vehicles/extras`. They find the roof by looking down onto it, so they fit onto every car. Other computers get the parts as one digit for each shelf (`packSetup`).

## The plane

At the airport the player changes into a plane. Anything that is driven instead of the car is a `Ride` (`src/vehicles/ride.ts`):
a pose, a voice for the engine, places for the eyes, and `step(controls, dt)`. `PlayerCar.board(ride)` hides the car, and from then on
each step moves the ride and copies its place and speed into `player.physics`. So the camera, the maps, the light, the island
that is built around the player and everything that can be knocked over go on asking the car, and know nothing of planes. [Decision 41](decisions.md)
says why.

**Three planes** (`planes.ts`) stand at the airport, and whoever stops in the ring chooses one: the stunt plane turns best, the jet does 520 km/h and needs a lot of sky, and the
seaplane lands on water. All are free. The last one is remembered (`plane` in the save).

**How they fly** (`planePhysics.ts`). A plane goes where its nose points, and the nose can point anywhere. So how it is turned is no angle but two arrows, `ahead` and `top`: at the top of a loop all
angles jump at once, and arrows do not. `measure` makes angles of them for everybody who only wants to know where north is.

| | On the ground | In the air |
|---|---|---|
| `lift`: gas and brake of a wheel, the left stick, the arrow keys | Up as soon as it is fast enough | The nose up or down, and it stays there. Held, it is a loop |
| `steer` | Turns, less when it is fast | Leans, at most 70 degrees, and goes around to that side. Pulling as well makes the bend tighter |
| The lever: gear stick 1 to 6, two paddles, the triggers, W and S | | The power, and with it the speed |
| Handbrake (H on a keyboard) | | One roll |
| Horn (the space bar) | | Paint |

- **Speed and height are the same thing** (`GRAVITY`): a dive makes fast, a climb costs speed. Slower than `STALL` the nose falls by itself until it flies again.
- **In a loop it stays on its back** until it comes around (`leanWith`). Otherwise it turns upright as soon as nobody steers: who lets go of everything flies level again.
- **Right after the start** it climbs softly (`fresh`), although the pedal is still down that made it roll. Otherwise every start would be a loop into the runway.
- **It does not break.** Coming down gently is a landing, and everything else a bump: `meetTheGround` and `bounce` turn the nose away from whatever is in the way (`turnAway`), and it flies on.
- **Water** is a runway for the seaplane (`floats`), and something to hop on for the others. What is below says `ground.below(x, z, y)` in `src/world/plan/ground.ts`, and not `height`, which is
  for wheels: water counts with its surface and not its bed, a hill also where a tunnel goes through, and a bridge only for who is above it, so one can fly under it.

**The camera** (`chasePlane` in `cameraRig.ts`) follows the same two arrows, a little late, so it flies every loop along. In a bend it leans only half as far as the plane, or nobody would know where the
ground is.

**The paint gun** (`paintGun.ts`, rules in `src/rules/paint.ts`). Blobs fly at 190 m/s on top of the speed of the plane. Whoever has somebody nearly in front of the nose is helped (`aimAt`): the blob goes to where the
other one is about to be. What was hit gets a blot where the blob touched it (`splats.ts`), and the button that mends a car washes it, as does a landing on water. Balloons (`balloonField.ts`) are for pilots who are
alone. How a hit reaches other computers is in [together.md](together.md#paint).

Everything solid has a top (`Collider.high`); a test looks for things without one, because they would be walls up to the sky.
A plane bounces off the side of a house (`bounce`) and hops off its roof (`hop`). 450 m outside of the island the wind turns it around.

**Getting in and out** (`src/game/planeTrips.ts`). The ring at the airport is a start point with `board` instead of a job. The button *back to the
road* leads back into the car: on the ground the car stands where the plane was, also when that still rolls. In the air it stands at the airport (`CAR_PARK`). The
plane is parked there again.

**What waits.** `Game.updateGame` leaves out what belongs to cars: jobs and rings, police, jumps, hints about gears, the garage, quick
travel. `PlayerCar.aloft` is true higher than 25 m over the ground: then nothing down there is found or wakes up.

**Rings in the sky** (`src/rules/skyRings.ts`, `src/game/skyRound.ts`) lead once around the island, past everything worth seeing. The next one
is golden and on the round map, the one after it pale.

## The train

The Kettle Express is the second `Ride`: an engine, a tender, two coaches and a goods waggon. Where the rails are is in [island.md](island.md#the-railway).
[Decision 45](decisions.md) says why it is always there, also when nobody drives it.

**How it moves** (`trainPhysics.ts`). It has one number for its place: `s`, the metres along the line. The rails do the steering, so gas and
brake are all there is. Somebody who has stopped with the brake stands, and only rolls backwards after letting go and pressing it once more.
It does not roll away on a slope, and it climbs every slope of the line. A real train needs half a kilometre to stop. This one needs about
90 m from top speed, so that one can brake when the station is in sight.

**Every part is on the rails by itself** (`train.ts`). Each coach asks the line for the places of its two ends and lies between them, so
it follows a bend and a slope. `hit()` says whether something touches the train. `Colliders.moving` asks it together with
the walls, so cars, police and the thief bump into a coach as into a house, only that this house has a speed (`Hit.vx`, `Hit.vz`).

**Whoever does not drive it** (`trainDriver.ts`) goes from station to station all day and waits a moment at each. `railsBefore` (`railway.ts`) measures how
much of the rails is free, and counts the nose and the tail of a car as well. The driver brakes for the player, for traffic, police and the thief, and whistles once
at the player when 70 m are left.

**A trip** (`src/game/trainTrips.ts`). The six rings beside the stations are start points with `board`, like the one at the airport. The train is
there at once: waiting three minutes for it would be true to life and boring. The next stop has a golden ring on the rails. The doors open within
7 m of it. Each passenger who gets out pays, standing exactly right pays more, and six stations in a row without missing one pay most. Who drives
past a station loses nothing but that row. The text at the top says when to brake. The button *back to the road* leads
to the car, which waits in the yard of the nearest station, because there is no road beside the rails.

**Goods.** The last waggon is open and has three places. At every stop `Freight` (`src/rules/freight.ts`) says what comes off and what goes on, see [rules.md](rules.md#the-goods-train). `FreightYard` (`src/game/freightYard.ts`) only looks at that and moves the goods there: the crane of
the station lifts one load after the other, about three seconds each. Nobody has to wait for it. When the train rolls off, the crane gets five times as fast, so a load never jumps. There are only six loads in the whole game. One that was unloaded lies there until the train is gone, and then it waits at its own
station again. Stones are heavy: `strength` in `trainPhysics.ts` is the part of its strength that the engine has left.

**What one hears** is made in code, like the engines: two strong and two weak breaths for each turn of the wheels, the gaps in the rails,
the whistle (it is the horn), and the bells of the crossings. Steam is smaller for whoever drives, because it is between the eyes and the rails.
In the view from inside the driver leans out of the window on the left, because the boiler is in the way.

## Cameras (`src/game/cameraRig.ts`)

Behind, far behind, on the bonnet, inside, and the flight behind the title screen. The outer cameras come closer instead of
looking through a house. `Leash` (`src/game/leash.ts`) says how close: it finds the wall to the centimetre, looks a quarter of a second
ahead, moves like a spring, and waits a moment before it goes back. It looks over low walls and past trees. Before, the camera
took half a metre at a time and up to 11 m in one frame, which trembled along every house. For the fifth of a second that the spring needs, one may
see through the corner of a house; that is the smaller evil. Inside, the eyes are fixed to the car and the wheel on the screen turns exactly as far as the
real one. The camera on the bonnet is screwed to the car: it tilts with it uphill, sideways and in a jump. The engine makes the body of the car tremble by a few
millimetres, but not in this view, because the bonnet right in front of the camera would dance up and down.
The mirror is a second, small picture of the city. It costs about a sixth of the big one, so
it is drawn in every frame: at half the rhythm it jerks, and the frames are not even. Only a computer that has no other quality left to give up
(`Stage.simplest`) draws it every other frame.

**What the driver must see** in every car, from the ice cream van to the Rocket (`cockpit.ts`, `seatIn` in `carParts.ts`, checked by
`carDetails.test.ts`; `node tools/inside.mjs <folder>` takes a picture from every seat):

- **The gauges** are always the same distance below the eyes. In a van the dashboard is far below, so there they stand on a foot. The
  speed is also a number between the two dials, because in a corner a spoke of the steering wheel is in front of the needle.
- Every driver sees over the own engine: the whole lane from 18 m on, and a car from 9.5 m on. A test looks out of every car (`carDetails.test.ts`). Whoever draws a large
  engine raises `eyeLevel` a little and keeps the engine flat, and does not move the seat away from the wheel.
- **The mirror** hangs at the upper edge of the windscreen, partly in front of the roof (`mirrorPlace`). In the middle of the windscreen of a low car it
  covered the next crossing. It hangs nearer to the eyes than the glass and is smaller, so it looks the same size.
- **The pillars** beside the windscreen are not there for whoever sits inside, only the thin frames of the windows. They hid up to a third of the picture on
  the left. In the shell they are a part of their own (`PILLAR` in `loft.ts`); everybody else sees `closed(shell)`, where they are painted like the rest.
  A dented car has the same. A test sends rays from the eyes to the left: less than 10 of 46 degrees may be dark.
- **The windscreen** begins at least 24 degrees above the eyes. Under a very low roof the driver leans forward until that is true.

**Looking around.** `Input.look` says what the player wants, and the rig turns it into an angle to the left (`look`) and up or
down (`tilt`). Both are added to the direction of whatever view is on, so there is no extra view for it.

| | Outside | Inside and on the bonnet |
|---|---|---|
| Hold left or right | The camera flies around the car | The head turns, inside not further than a neck allows |
| Let go | It waits a second, then comes back while the car drives; beside a parked car it stays | It comes back at once |
| Hold back | From the front, at once | Over the shoulder |

The arrows to the next stop, for whoever has them switched on, lie on the road, so they need to know nothing about where somebody looks.

**Between two steps.** The physics runs in fixed steps, and a picture nearly always falls between two of them.
`PlayerCar.atThisMoment` moves the car on by the missing part of a step while the world is shown, and puts it back
afterwards. [smooth-frames.md](smooth-frames.md) says why that matters more than the frame rate.

## Sound (`src/audio/sound.ts`)

Most sounds are recordings. Until one has arrived, or if it is missing, a sound made in code is played instead, so the game
never waits for sound. (Whistle, hoot and other small noises of `Sound.surprise` are always made in code.) Browsers allow sound only after a click or a key: `start()` can be called as often as you like.

### Around the car

`Sound.place` mixes the surroundings from three numbers between 0 and 1: how near the sea is, how big the town is, and how much
night it is. They change the volume of the city, the sea, gulls, birds and crickets.

The **sea** (`src/audio/sea.ts`) is calculated once, after the recordings have arrived, and then repeats about every 27 seconds. Five waves of
different length and strength each do three things: a deep roll comes in, it gets brighter while it breaks, and the hiss of the
foam runs back a moment later. A murmur below never stops. A recording did this before, but it was twelve seconds long with a
hole in it, and too loud. `tests/sea.test.ts` checks that waves come and go without holes or bangs.

### The engine (`src/audio/engineModel.ts`)

The engine is calculated, not recorded. `EngineModel` turns a crankshaft and lets one cylinder after the other fire:

1. Each bang is a sharp rise and a fall of pressure, a little different every time, with some noise in it.
2. The bangs run through one or two **pipes**, where waves go to the open end and come back upside down.
3. The **silencer** is a few resonances and a filter. More gas opens it: louder *and* brighter.
4. Air that is sucked in, ticking valves, the knock of a diesel, and crackles when the driver lets go of the gas.
5. Damage makes it miss beats and rattle.

The numbers of a car are its `engine` in the catalog (`EngineVoice`): cylinders, idle speed and red line, length and openness of
the exhaust. `burble` lets the two sides of a V8 fire out of turn. The model runs in an audio worklet
(`engine.worklet.ts`), a thread of its own, so a slow frame never makes it stutter. It is a plain class without a browser,
and `tests/engine.test.ts` listens to it: does it sing the note of its cylinders, does it overload, can small speakers play it?

`PlayerCar.sing` decides what the engine is told. It is a little faster than the wheels when the car sets off, because the
clutch slips, and gets less gas between two gears.
