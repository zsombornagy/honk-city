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
- The ground is a function `height(x, z)`. Ramps are heights in it. A car takes off when the ground falls away faster than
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
3. Above 4.5 m/s: dents, flying bits, damage. At full damage the car is broken until somebody presses the button.
4. `bumped` tells the others. The job director uses it to shake the pizza.

`Dents` really moves the corners of the body. Cars share their shapes, so a car gets its own copy with its first dent, and
a repair throws the copy away.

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
`CarSpec`: `hoseHeight`, `chaseDistance`, `engineTone`. That is why a new car needs no change anywhere else.

`CarMesh` puts a car together, with shared shapes and its own paint. Traffic, police and the thief use the same class.
`Cockpit` is only built when somebody wants to sit inside.

## Cameras (`src/game/cameraRig.ts`)

Behind, far behind, on the bonnet, inside, and the flight behind the title screen. The outer cameras come closer instead of
looking through a wall. Inside, the eyes are fixed to the car and the wheel on the screen turns exactly as far as the
real one. The mirror is a second, small picture of the city. It is drawn every other frame, or every fourth on slow
computers.

## Sound (`src/audio/sound.ts`)

Recordings carry the character; oscillators under the engine give a clear note that follows the revs. Until a recording
has arrived, or if one is missing, a sound made in code is played instead, so the game never waits for sound and never
goes silent. Browsers allow sound only after a click or a key: `start()` can be called as often as you like.
