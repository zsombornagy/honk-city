# Controls

How a wheel, a gear stick, a keyboard, a finger or a game controller becomes a few numbers that a car understands.

```mermaid
flowchart LR
  W["wheel, pedals, stick"] --> R["readPads()"] --> B["Bindings<br>which number does what"]
  G["game controller"] --> R
  K["keys"] --> I["Input.poll()"]
  T["buttons on a phone,<br>dragging the world"] --> I
  B --> I
  I -- CarInput --> C["the car"]
  I -- "pressed, look, menuKeys" --> M["game, camera, menus"]
```

`Input.poll()` in `src/input/input.ts` runs once for each frame. All devices work at the same time and the strongest signal
wins. Nothing has to be switched over: somebody can help with the keyboard while another person holds the wheel.

| Result | What it is | Who uses it |
|---|---|---|
| `CarInput` | Steering, gas, brake, clutch, handbrake, gears | `PlayerCar.drive` |
| `pressed` | Actions that began in this frame: horn, camera, repair… | `Game.useButtons` |
| `look` | Looking around: held buttons, and how far the world was dragged | `CameraRig` |
| `menuKeys` | Next, back, left, right, OK | `Screens` |

## A wheel is not a gamepad

A browser reports a wheel as numbered axes and buttons without names, and the numbers differ between models, between Windows and
Mac, and with and without a driver. So the game does not know any wheel. It **asks and watches**: "turn left", "press the gas".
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

Below, the screen shows everything the browser receives. That is the first thing to look at when a wheel does something odd, and
*Copy details* copies it.

While a wheel is being set up only the keyboard moves through the screen, because every button of the wheel is an answer there.

## Keyboard, controllers, phones

- **Keys** are in `KEY_ACTIONS`, by their place on the keyboard. Steering with keys is smoothed, or the car would twitch.
- **Game controllers** that the browser calls `standard` work without a setup (`standardBindings`). The right stick looks around,
  but not on a device that is a wheel or has a pedal of ours: some wheels call themselves a controller.
- **Phones** get buttons from `src/ui/touchControls.ts`. A lost finger lets go of everything.
- **Dragging** the world with a mouse or finger turns the camera. Only drags that begin on the world count, not on a button,
  and only the finger that began it: another one may hold the gas.
- When the window loses the focus, all keys are let go, because nobody reports their release any more. The same happens when Cmd
  is pressed: a Mac is silent about keys that are released while it is down.

In menus the paddles move the selection and the horn chooses, so nobody has to let go of the wheel. On a slider the horn takes
hold of it, the paddles move it, and the horn lets go.

## When the game stops by itself

The game pauses and saves when its tab is hidden, when its window loses the focus, when the wheel is unplugged, and when no
picture was drawn for three seconds. The second and the last are for a computer that is locked or whose time is over: a browser
is not told about that, but it notices these. [decisions.md](decisions.md#31-the-game-stops-when-its-window-is-not-in-front) says
what it costs.
