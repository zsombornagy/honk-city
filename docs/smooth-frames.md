# Smooth frames

What makes driving feel smooth, how the game keeps it that way, and how to look at it.

## Even is better than many

A screen shows a new picture at fixed moments, 60 or 144 times a second. A picture that is late waits for the next moment. So a
computer that is a little too slow for 60 does not show 55 pictures evenly: most stay for one moment and some for two. The eye
sees that at once. 30 even pictures look calmer than 50 uneven ones.

Three things have to be right:

| | Where | What went wrong without it |
|---|---|---|
| The car is drawn where it is **now** | `PlayerCar.atThisMoment` | At 72 pictures a second it moved twice as far in one picture as in the next |
| Pictures come in a **rhythm** that the computer can keep | `src/game/pace.ts` | Between 41 and 60 pictures a second nothing was done about it |
| The **clock** of the game follows the screen | `Pace.next` | The clock of a browser trembles a little, the screen does not |

## The car between two steps

Physics runs 120 times a second, whatever the screen does. On a 144 Hz screen with 72 pictures a second, each picture is 1.67
steps after the last: sometimes one step has passed, sometimes two. `atThisMoment` moves the car on by the missing part of a
step, using how far it went in the last one, and puts it back after the world was shown.

A push from another car does not count as movement, because it does not go on. That is why `moved` is measured right after each
step and not from picture to picture.

## The rhythm (`Pace`)

`GameLoop` asks `Pace.next(now)` at every moment of the screen. The answer is how many seconds the game should go on, or
nothing: this moment gets no picture.

1. **How fast is the screen?** From twenty gaps in a row, one of the shortest shows the screen; the longer ones are the computer
   being late. A slower screen has to be seen three times, because a laptop may switch from 144 to 60 Hz on its battery, but
   a busy computer only looks like that.
2. **Which rhythm?** The slowest one that still gives about 60: every picture at 60 or 75 Hz, every second one at 120, 144 and
   165, every fourth at 240. More than that costs power and noise, and nobody sees it in this game.
3. **Is it kept?** For every second and a half it counts late pictures. More than a tenth in two windows in a row, or half in one:

```mermaid
flowchart TD
  L["pictures are late"] --> A{"would one moment more<br>still give 45 a second?"}
  A -- yes --> S["slower rhythm"]
  A -- no --> Q{"can the picture<br>get simpler?"}
  Q -- yes --> P["Quality.simplify():<br>no dark corners, then fewer pixels"]
  Q -- no --> F{"is a fifth late, and would<br>it stay above 28?"}
  F -- yes --> S
  F -- no --> N["leave it"]
```

After 30 calm seconds a slower rhythm is given up again, then after 60, 120 and so on: perhaps something else was busy.

4. **May it be more beautiful again?** When the rhythm is as fast as it should be and 40 seconds were calm, the picture goes one step back up. A browser does not tell how busy the graphics card is, so trying is the only way to
   find out. If pictures come late within 15 seconds after that, this was the reason: the step is taken back at once, before the rhythm is touched. The next try waits twice as long, also when it was only too much later, in the next town. A change of the size is a small hitch of its own, so a computer that is at its limit
   must not try often. In this time a slower rhythm is never taken for a slower screen.

## Beautiful or fast (`Quality`)

`src/core/quality.ts` has one list of looks, from the most beautiful to the fastest: everything; no dark corners; then fewer and fewer points, down to 0.7 for each one of the page. Nothing else is on the list, because only for these two it is known what they bring.
*Settings → Picture* chooses who walks on it:

| Choice | Begins at | Goes down | Goes up |
|---|---|---|---|
| By itself | where it ended last time | when pictures are late | to the top |
| Beautiful | the top | never, the rhythm gets slower instead | |
| Fast | no dark corners, and not more points than the page has, or where the game has ended by itself if that is even faster | when pictures are late | to no dark corners and the points of the page |

The step is kept in the save (`pictureStep`), so a slow computer does not stutter at every start until the game has found out again. On another computer with the same save it finds its way from there.

Not counted: the first four seconds, one single very long frame (a jump to another town), and time in a menu. While a wheel is
set up or buttons are chosen nothing is simplified, because nothing would draw the picture again.

## Looking at it

*Frame rate* in the settings shows a box (`src/ui/frameRate.ts`) with numbers from the last ten seconds (`FrameMeter` in
`src/core/frames.ts`):

| Shown | Means |
|---|---|
| 60 fps | Pictures in the last half second |
| average | In all of the ten seconds |
| lowest | What the longest single frame would give |
| Graph | One bar for each frame; red ones took much longer than usual. A flat green row is what we want |
| longest frame | In milliseconds; 16.7 is one moment at 60 Hz |
| Graphics card | What the browser uses. A laptop often has two: if the slow one stands here, choose the fast one for the browser in the settings of the system |
| Size | Pixels that are drawn. Smaller than the window means that quality was given up |

## What one picture costs

`npm run speed` only sees pictures that are late. `npm run frames` measures the work behind each picture in heavy moments (they are in
`tools/frameList.mjs`), so it also shows how much room is left for a slower computer. At 60 pictures a second there are 16.7 ms.

| Column | Means |
|---|---|
| world | Everything that moves and thinks: the car, traffic, people, houses that are built on the way |
| draw | The processor tells the graphics card what to draw. It grows with the draw calls, and more so on Windows |
| card | Until the graphics card is done. Includes the waiting itself, so it is never near zero |
| worst | The longest of a hundred pictures, without the two longest |

What came out of the first round:

- **Shared corners.** `Batch` used to take every shape apart into single triangles. Now they share their corners: 6.3 instead of 9.6
  million in the whole game, for the same triangles.
- **Boxes are pulled, not built.** A town is thousands of boxes. `Batch.box` pulls a single one into size, and houses near by
  are built in two thirds of the time, which are the long pictures when one arrives in a town.

- **What never moves stays where it is.** `standStill()` keeps Three.js from working out the place of 1,400 houses, fields and trees before every
  picture, and the mirror and the main picture share that work.

On the fast computer that these were measured on, an ordinary picture costs as much as before: about 12 ms in the middle of town at
1920 x 1080. Arriving in the old town went from 15 to 13 ms, and its longest pictures from 27 to 22.

Looked at and left alone, because the gain is small or can be seen:

- The mirror as every second picture: it was like that once and looked jerky.
- A smaller picture for shadows: the edges of shadows would get rough.
- Leaving out loose things behind the camera: 350,000 triangles less, but about 40 draw calls more, which costs an older computer as much.

## Checking a change

- `tests/pace.test.ts` plays pretended screens from 60 to 240 Hz with fast, slow and trembling computers.
- `npm run controls` measures how evenly the car moves at 72 pictures a second.
- `npm run speed` measures the built game.
- `npm run frames` measures what heavy moments cost.

Long frames that remain: the first picture after a jump on the map, up to 0.4 s, while a town is built. The screen is blue then.
