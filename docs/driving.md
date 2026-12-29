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

## Steering wheels (`src/input`)

A wheel is not a gamepad. The browser reports numbered axes and buttons without names, and it differs from model to
model. So the game **asks and watches**: "turn left", "press the gas". The three detectors in `bindings.ts` find the
number that moved. The result, `Bindings`, is saved.

Things that would otherwise go wrong, all covered by tests with pretend devices:

| Trap | Answer |
|---|---|
| Pedals rest at 1 or -1, not at 0 | `rest` and `full` are learnt for each pedal |
| Chrome says exactly 0 until an axis first moves: "gas half pressed" | 0 counts as "no news" for a pedal that rests at ±1 |
| The first event of a pedal looks like a quick turn of a wheel | A wheel has to pass through values in the middle |
| Gas and brake can be one axis that rests in the middle and goes to two sides | Each pedal takes only its own half; both at once cancel each other in the wheel itself |
| Nobody saw where a pedal rests, because it was pressed before its first value came | It has to come back from the other end and stay there; when that is not clear, the screen asks for the foot to be taken off |
| Stick and pedals have their own USB cable | Every binding remembers its device; all devices are read together |
| Two devices with the same name | `n` counts devices with the same name |
| The wheel is not straight when the question comes | Only the direction of the movement counts, never the position |
| Full lock is 450° away | `steerRange` says which part of the turn is enough |

All devices work at the same time and the strongest signal wins. Nothing has to be switched over: somebody can help with
the keyboard while another person holds the wheel. Browsers offer no force feedback for wheels.

In menus the paddles move the selection and the horn chooses, so nobody has to let go of the wheel. On a slider the horn
takes hold of it, the paddles move it, and the horn lets go. While a wheel is being set up only the keyboard moves through
the screen, because every button of the wheel is an answer there.

## Physics (`src/vehicles/carPhysics.ts`)

An arcade car in about 160 lines instead of a physics library:

- Speed is split into **forward** and **sideways**. The gearbox pushes forward; the tyres remove sideways speed, but only
  up to a limit. What is left is a slide. The handbrake lowers the limit.
- The steering angle gets smaller with speed, so the car can be controlled at 130 km/h with arrow keys.
- On hills the car is pulled down the slope, and it leans sideways with the ground.
- The ground is a function `height(x, z, y)`; `y` tells a bridge from what is below it. Ramps are heights in it. A car takes off when the ground falls away faster than
  gravity pulls. Kerbs are too steep to count as ramps.

It runs in fixed steps of 1/120 s, whatever the frame rate is. The same input gives the same drive on every computer,
which is also what makes recorded test drives possible. A fast
screen has frames without a step, so a gear change waits in `PlayerCar` until a step has seen it.

The gearbox has three modes. `auto` shifts by itself, `stick` follows the stick or the paddles, and `clutch` also wants the
clutch pressed, and crunches if it is not. A high gear at walking speed has little power, so choosing the right gear
matters.

## Collisions and damage (`src/game/playerCar.ts`)

The car is two circles, one at each end. A hit moves it out of the wall, takes away the speed into the wall and turns it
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
- **Repair:** `mend()` lets the pieces fly back before the whole car returns.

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

`parts.ts` in the same folder has what cars share: lamps with a reflector or a pattern in the glass, the gaps around bonnet
and boot, air intakes, exhausts. `kit.onTop(x, z)` and `kit.onSide(y, z)` say where the paint is, so a line or a strip follows the
body when its curves change.

The windows are tinted but clear. `interior.ts` therefore puts seats, a dashboard and a driver into every car. They are
hidden when the player sits inside, where `Cockpit` has a finer version, and the driver is gone when the car has broken down.

`CarMesh` puts a car together, with shared shapes and its own paint. Traffic, police and the thief use the same class.
`Cockpit` is only built when somebody wants to sit inside.

## Cameras (`src/game/cameraRig.ts`)

Behind, far behind, on the bonnet, inside, and the flight behind the title screen. The outer cameras come closer instead of
looking through a wall. Inside, the eyes are fixed to the car and the wheel on the screen turns exactly as far as the
real one. The mirror is a second, small picture of the city. It is drawn every other frame, or every fourth on slow
computers.

## Sound (`src/audio/sound.ts`)

Most sounds are recordings. Until one has arrived, or if it is missing, a sound made in code is played instead, so the game
never waits for sound. Browsers allow sound only after a click or a key: `start()` can be called as often as you like.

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
