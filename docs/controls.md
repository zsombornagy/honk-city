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
| `aim` | Wheel and pedals as a hand on the map | `Screens.point` |
| `fingers` | Nobody has used anything but the screen | `Game.chooseGears` |

## The steering wheel

A browser reports a wheel as numbered axes and buttons without names, so the game does not know any wheel. It asks the player, and watches which number moves. How that works, and
what becomes of the numbers on their way to the road, has a page of its own: [steering-wheel.md](steering-wheel.md).

## Keyboard, controllers, phones

- **Keys** are in `src/input/keys.ts`, by their place on the keyboard. The screen writes what is printed there if the browser tells
  (`getLayoutMap`), because the Y of one country is the Z of another. Steering with keys is smoothed, or the car would twitch.
- **Game controllers** need no setup, see below.
- **Phones** get buttons from `src/ui/touchControls.ts`. A lost finger lets go of everything. They have nothing to shift with,
  so while `Input.fingers` is true the gears are automatic, whatever was chosen in the settings. The choice is kept for the
  first key, wheel or controller. Without this, somebody at a wall could not drive backwards. *Controls* explains the buttons, but only
  where there are some (`for-touch` in the styles).
- **Dragging** the world with a mouse or finger turns the camera. Only drags that begin on the world count, not on a button,
  and only the finger that began it: another one may hold the gas.
- When the window loses the focus, all keys are let go, because nobody reports their release any more. The same happens when Cmd
  is pressed: a Mac is silent about keys that are released while it is down.

## Choosing keys and buttons

*Controls* in the menu has a row for each device. The wheel has [its own setup](steering-wheel.md#the-setup-screen-srcuiwheelsetupts). The keyboard and the controller share `ButtonSetup`
(`src/ui/buttonSetup.ts`): a list of everything with its key, and what is pressed lights up. A click asks for the new one.

- **Two uses swap.** Taking the key of the horn for the camera gives the horn the old key of the camera. So nothing is ever left without
  a key, and no key does two things (`src/input/choices.ts`). A wheel is different: there the control that lost its button is empty, because an
  axis cannot swap with a button.
- **Only changes are saved** (`keys` and `buttons` in the save). Everything else follows the game, also when a later version finds a better key.
- **Nobody can lock themselves out.** The arrow keys always drive and move through menus, Escape is always the menu, Enter always chooses, and
  a controller has the same buttons in menus whatever they do on the road (`CONTROLLER_MENU`). Keys that belong to the browser or the
  computer are refused (`isFree`).
- **The triggers stay gas and brake**, because they are the only buttons that know "a little".
- `Learner` is what the three screens have in common. `movedBy` says who may move through the screen at the moment: while a key is being
  chosen, every key is an answer, apart from Escape. What is still held after the answer has to be let go first.

## A wheel in the menus

Nobody should have to let go of the wheel, also when it has no paddles set up because there is a gear stick:

| In a menu | Does |
|---|---|
| The little cross, arrow keys | Moves: up and down go to the row above and below, left and right to the button beside (`src/ui/rows.ts`). It works without any setup: `CrossFinder` knows it by its resting value |
| Paddles, Tab | Go through all buttons, one after the other |
| Buttons to look left and right | Left and right |
| Horn | Chooses. On a slider it takes hold, the paddles move it, and the horn lets go |
| Menu | Back |
| *Menu: up*, *down*, *choose* in "Change one thing" | The same, on any button. It may be one that does something else while driving (`inMenus` in `wheelSetup.ts`) |

**What is chosen is in sight.** Enter and the horn choose it, so a screen that opens with something further down selected scrolls to it
(`Screens.show`). The heading of every menu stays at the top while the rest moves below it (`.panel > .row:first-child`): it holds the
way back, and what one needs while looking at the list, such as the coins in the garage or the number of a room. Because it is always in sight, going to its button with keys also moves the list
to its top (`Screens.moved`): without a mouse nothing else leads there.

A direction that is held goes on by itself. Several buttons can mean the same direction, and together they are one press
(`holdMenuKeys`). Choosing and going back never repeat. What is held while a menu opens, such as the stick in a bend, does
nothing there until it was let go (`forgetMenuKeys`). A button that was chosen for menus loses its other meaning in them.

**The map** has a button of its own (`map`), and the same button closes it. To put a pin on it, the wheel moves left and right,
gas is up and brake is down. The wheel counts from where it stood when that began, because it does not come back to the middle
by itself. With a controller the right stick takes the pin into the hand without any button before (`pinStick`), and a small push moves it slowly.
The button that chooses then leads there at once: whoever has put a pin somewhere with so much care wants to go there. Only a click with the mouse still
shows first what is at a place, because one clicks around on a map to read it.

## In a plane

While somebody sits in a plane `Input.pilot` is true, and `CarInput` gets three more numbers: `lift` for the nose, `boost` for the power, and `fire`.

| | Wheel | Controller | Keyboard |
|---|---|---|---|
| Nose up and down | Gas and brake pedal | Left stick: pulling back is up | Arrow up and down |
| Lean | The wheel | Left stick | Arrow left and right |
| Power | Gear stick, or the paddles | Triggers | W and S |
| Paint | The horn | The button of the horn | Space bar |
| Roll | Handbrake button | Handbrake button | H |

The pedals are the nose and not the gear stick, because one wants to pull a little, and a gear stick knows only places. On the ground gas is still gas.

## Game controllers (`src/input/controller.ts`)

The browser puts the buttons of nearly all controllers in the same order and calls that `standard`. So `standardBindings` is the
whole setup, and every controller that is connected can drive. This is what the buttons do until somebody changes them:

| Xbox | PlayStation | Nintendo | Does |
|---|---|---|---|
| Left stick | Left stick | Left stick | Steers; moves through menus, like the cross |
| RT, LT | R2, L2 | ZR, ZL | Gas; brake and backwards |
| A | ✕ | B | Handbrake; OK in menus |
| B | ○ | A | Fixes the car; back in menus |
| X | □ | Y | Horn |
| Y | △ | X | Camera |
| RB, LB | R1, L1 | R, L | Gear up, gear down |
| Right stick | Right stick | Right stick | Looks around; press it to look back |
| Menu, View | Options, Create | +, − | Menu, back to the road |
| Up on the cross | the same | the same | Opens the map |

- **A thumb is not a wheel.** `stickSteer` leaves out the middle, because old sticks do not come back to it exactly, and steers
  little for a small push. The end of the way still gives everything.
- **Triggers are pedals.** A browser says "pressed" long before a trigger is all the way down, and for other buttons that counts as
  more than half. `readPads` leaves triggers as they are.
- **Hints use the names on the buttons** while `Input.controller` is set: from the first touch of a controller until somebody
  types, touches the screen or moves the wheel. Only movement of the wheel counts: one that nobody holds may stand turned. `controllerHelp` says what cannot be changed.
- **It shakes** in crashes and when gears crunch, if the browser and the controller can, and if the player likes it
  (`save.rumble`, *Controller shakes* in *Controls*).
- **Not everything that says `standard` is a controller.** Some wheels and pedals do as well. What was set up as a wheel is
  left out, apart from its little cross and the back button in menus.

The clutch is only for pedals and the keyboard: *Gear stick* works well with RB and LB, *Gear stick + clutch* does not.

## When the game stops by itself

The game pauses and saves when its tab is hidden, when its window loses the focus, when the wheel is
unplugged or the controller in use is gone, and when no
picture was drawn for three seconds. The second and the last are for a computer that is locked or whose time is over: a browser
is not told about that, but it notices these. [decisions.md](decisions.md#31-the-game-stops-when-its-window-is-not-in-front) says
what it costs.
