# The steering wheel

From the hand on a wheel to the tyres on the road: every step, with real numbers. The game was made for a wheel with three pedals and a separate gear stick, and everything here was
first wrong in some way.

| The setup asks | And then one can try it |
|---|---|
| <a href="screens/controls_wheel_ask_computer.webp"><img src="screens/controls_wheel_ask_computer.webp" alt="The setup asks for a pedal" width="420"></a> | <a href="screens/controls_wheel_test_computer.webp"><img src="screens/controls_wheel_test_computer.webp" alt="Steering, gas, brake and gear as the game understands them" width="420"></a> |

## The whole way

```mermaid
flowchart TD
  subgraph devices [Devices, each with its own cable]
    WHEEL["wheel and pedals"]
    STICK["gear stick"]
  end
  subgraph once [Once in every picture: input.ts]
    READ["readPads()<br>a copy of all numbers"]
    MEAN["readSteer, readPedal,<br>readStick, readButton"]
    BEST["the strongest of wheel,<br>controller, keys and fingers"]
  end
  LEARNT[("Bindings, kept in the save:<br>which number is what")]
  subgraph steps [120 times a second: carPhysics.ts, gearbox.ts]
    SMOOTH["front wheels follow<br>the steering wheel"]
    LOCK["the faster, the less<br>they turn"]
    TYRES["tyres hold only so much"]
    GEARS["gear, clutch, power"]
  end
  WHEEL & STICK -- "numbers without names" --> READ --> MEAN --> BEST
  LEARNT --> MEAN
  BEST -- "CarInput" --> SMOOTH --> LOCK --> TYRES
  BEST -- "CarInput" --> GEARS --> TYRES
  TYRES --> SHOWN["the wheel on the screen turns<br>as far as the real one"]
```

## What the browser tells

Nothing by itself: there is no event for a wheel that turns. Whoever wants to know has to ask `navigator.getGamepads()`, again and again. `readPads` does that once for every picture and
copies the answer into plain objects (`PadFrame`), so that everything after it can be tested without any device. A wheel with pedals, and a gear stick beside it:

```js
[
  { id: 'Thrustmaster T248 (…)', n: 0, standard: false,
    axes:    [-0.2, 1, 1, 1, 0, 1.29],        // steering, three pedals, nothing, the little cross
    buttons: [0, 0, 1, 0, … 25 of them] },
  { id: 'Shifter (…)', n: 0, standard: false,
    axes:    [0, 0],
    buttons: [0, 0, 1, 0, … 14 of them] },     // third gear: this button is held as long as the gear is in
]
```

Which place means what differs between models, between Windows and a Mac, and with and without a driver. Even the order in the example is only an example. `n` tells two devices with the same name apart.

## What was learnt

The setup (below) turns this into `Bindings`: one entry for each control, kept with the progress of the game.

| Kind | What is kept | For |
|---|---|---|
| Steering | Device, number of the axis, its values on the left and on the right | The wheel |
| Axis | Device, number, value at rest, value when it is all the way down | Pedals |
| Button | Device, number | Paddles, gears of a stick, the horn. Also a pedal that is only a switch |
| Direction of the cross | Device, number of the axis, and the value of that direction | Looking around, the map |

## From a number to a meaning

**Steering** (`readSteer`). A wheel that turns 900° from lock to lock gives -1 at 450° to the left and 1 at 450° to the right. Nobody wants to turn that far for a street corner. So `steerRange` says which part of
the way is full steering: 0.35 unless somebody changes it with *Wheel: less turning* in the settings. The first 2° do nothing, because hardly any wheel comes back to exactly the same place.

| The wheel is turned by | The browser says | The car gets |
|---|---|---|
| 0° | 0 | 0 |
| 5° | 0.011 | 0.02 |
| 30° | 0.067 | 0.18 |
| 90° | 0.2 | 0.57 |
| 157° | 0.35 | 1, full steering |
| 450° | 1 | 1 |

**Pedals** (`readPedal`). Most rest at 1 and go to -1. The first and the last 4% of the way are left out: a foot that only lies there gives no gas, and a worn pedal still reaches full gas.

| The pedal says | Gas |
|---|---|
| 1 (nobody touches it) | 0 |
| 0.95 | 0 |
| 0.5 | 23% |
| -0.5 | 77% |
| -0.9 | 99% |
| exactly 0 | 0: a browser says that as long as the pedal has never moved, and half gas with nobody in the car is the worst that can happen |

**The gear stick** (`readStick`) holds a button for as long as a gear is in. So no button means neutral, and that is an answer as well. Only when the stick is not connected is there none, and then the paddles count.
`Gearbox.manual` decides what becomes of it: with *Gear stick* the gear follows, with *Gear stick + clutch* the pedal has to be down, or it crunches and the gear stays out until the clutch is
pressed or the stick moves again ([driving.md](driving.md)).

**All at once.** Wheel, controller, keys and fingers are read in every picture, and the strongest one wins. Somebody can help with the keyboard while another person holds the wheel. Nobody has to
say what they use. Only the names of the buttons in the hints follow whoever moved last, and a wheel that stands turned and is held by nobody does not count as moving (`ownMoved`).

## From the meaning to the road

`Input.poll` returns a `CarInput`: steering from -1 to 1, pedals from 0 to 1, and the gear. From here on nobody knows that there was a wheel. The car drives in steps of 1/120 second:

1. **The front wheels follow.** `CarPhysics.steer` comes closer to the wanted value in each step: more than half of the way after 50 ms, 83% after 100 ms. That hides the small steps of cheap wheels and still feels direct.
2. **The faster, the less.** `steerLock` says how far the front wheels turn at full steering. Without it a sneeze at 200 km/h would end in a wall:

   | Speed | Front wheels at full steering |
   |---|---|
   | standing | 36° |
   | 50 km/h | 26° |
   | 100 km/h | 16° |
   | 150 km/h | 6° |
   | 300 km/h | 1.5° |

3. **The tyres decide.** Speed, angle and the length of the car give how quickly it wants to turn. The grip of the tyres on this ground, in this weather, gives how quickly it can. The smaller one counts,
   and with the handbrake the back slides out.
4. **The screen shows it.** Seen from inside, the steering wheel turns by as many degrees as the real one (`WHEEL_TURN` in `cameraRig.ts`).

**How long it takes.** The numbers are read at the beginning of a picture, and the car of the same picture has already moved by them. So the way through the game costs one picture, 17 ms on most screens. Everything else is in the
cable, the browser and the screen.

**A gear change is never lost.** On a fast screen some pictures have no step of the car. So a pulled paddle waits in `PlayerCar` until a step has seen it.

## How a wheel is learnt

The game does not know any wheel. It **asks and watches**: "turn left", "press the gas".
Detectors in `src/input/bindings.ts` find the number that moved. The result, `Bindings`, is saved with the game.

Things that would otherwise go wrong, all covered by `tests/bindings.test.ts` with pretend devices:

| Trap | Answer |
|---|---|
| Pedals rest at 1 or -1, not at 0 | `rest` and `full` are learnt for each pedal |
| Chrome says exactly 0 until an axis first moves: "gas half pressed" | 0 counts as "no news" for a pedal that rests at ±1 |
| The first event of a pedal looks like a quick turn of a wheel | A wheel has to pass through values in the middle |
| Gas and brake are one axis that rests in the middle and goes to two sides | Each pedal takes only its own half |
| Nobody saw where a pedal rests, because it was pressed before its first value came | It has to come back and stay there; see below |
| A worn pedal trembles | Standing still means within a few percent of the way, not exactly |
| The little cross is one axis with a step for each direction | It is known by its resting value, which is outside of -1 to 1 |
| Stick and pedals have their own USB cable | Every binding remembers its device; all devices are read together |
| Two devices with the same name | `n` counts devices with the same name |
| The wheel is not straight when the question comes | Only the direction of the movement counts, never the position |
| Full lock is 450° away | `steerRange` says which part of the turn is enough |

What a browser cannot do: force feedback, or making the centring spring of a wheel softer. When a wheel is heavy, only its own
driver can change that. And when gas and brake share an axis, pressing both cancels out inside the wheel.

### How a pedal is learnt

This is the hardest part, because a mistake means full gas with nobody on the pedal. `PedalDetector` follows every free axis
with a `Track`, which accepts a pedal only when all of this is true:

1. It **stands still** for a quarter of a second. Time counts, not frames, so a fast screen changes nothing.
2. It stands at **one end** of the way it has been.
3. It came to the **other end** from somewhere. An end where the watching began proves nothing.
4. The way between them is long enough to be a pedal and not a trembling one.
5. It stands **near the place where it was first seen**. A foot that keeps a pedal down also stands still at an end, but far from
   there.

If only the last point fails, the numbers cannot tell a foot from a rest: somebody was very quick, or already on the pedal. Then
`unsure` is set, the screen says "take your foot off for a moment", and after a second and a half the learning starts again
from there.

For an axis that already has one pedal and rests in the middle, `otherSide` offers the free half. Its rest is known, so a stiff
brake that only goes half way is good enough.

### The little cross

The cross (D-pad) of many wheels is an axis with eight steps from -1 to 1, and a value above 1 when nobody touches it. No other
axis ever goes there. `ButtonDetector` therefore learns a direction **when it is let go**. While driving, the two corners next to
a direction count as well. The numbers go around in a circle: up is -1, and the corner to its left is 1.

## The setup screen (`src/ui/wheelSetup.ts`)

It is a list of `Step`s. Each one knows its question, how to listen (`feed`), which binding it fills (`now`) and how to empty it
(`clear`). The same steps serve two ways:

- **Start setup** asks for everything, one after the other. "No gear stick" jumps over the other gears.
- **Change one thing** lists all controls with their numbers. What is pressed on the wheel lights up in the list. A click asks
  only for that control. A button can do one thing, so a control that had it before is empty afterwards, and the screen says so.
  Every change is saved at once; "Leave it as it was" brings the old one back.
- Every device counts its buttons from 0, so a wheel and a separate gear stick both have a button 0. With more than one device the list
  says "button 0 of the gear stick" (`where`).

Below, the screen shows everything the browser receives. That is the first thing to look at when a wheel does something odd, and
*Copy details* copies it.

While a wheel is being set up only the keyboard moves through the screen, because every button of the wheel is an answer there.

## While driving

| What happens | What the game does |
|---|---|
| The cable comes out | It pauses and says so. When it is plugged in again, everything works as before |
| Another window comes in front | It pauses, [like everything else](controls.md#when-the-game-stops-by-itself) |
| A menu is open | The wheel leads through it: see [controls.md](controls.md#a-wheel-in-the-menus). Nothing is drawn then, and the game only asks ten times a second whether something was pressed |
| The menu is closed again | What is still held, such as a paddle, does nothing until it was let go |
| The car is broken and there is no button to fix it | The horn does it. Wheels that were set up long ago have no such button |
| The player sits in a plane | The pedals move the nose, and the gear stick is the power: see [controls.md](controls.md#in-a-plane) |

## Without a wheel on the table

Most work on this was done with no wheel at hand. Three things make that possible:

- The detectors in `bindings.ts` are plain code: numbers in, a binding out. `tests/bindings.test.ts` has a pretend device for each trap.
- `npm run playtest` plugs a pretend T248 with a separate gear stick into a real browser. It goes through the whole setup and drives off.
- When something is odd with a real wheel, *Copy details* on the setup screen copies what the browser sees and what was learnt. With that, the case becomes a test.
