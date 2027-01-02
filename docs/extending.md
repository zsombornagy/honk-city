# Recipes

Each recipe lists **every** place that has to change. If you need more than that, the design has a gap: better to add a
property to the definition than an `if (id === …)` somewhere else.

## A new job

1. Copy `src/rules/jobs/pizza.ts` to a new file and change it. The types in `src/rules/jobs/types.ts` explain every field.
2. Add it to `JOBS` in `src/rules/jobs/index.ts`.

It now has a glowing ring, a pin on the map, a place in the list of things to do, a clock, pay, and tests: `golden.test.ts`
goes through all jobs. Run `npx vitest run -u` once to store its numbers.

```ts
export const mail: JobDefinition = {
  id: 'mail',
  icon: '✉️',
  name: 'Post round',
  about: 'Three letters, three doors.',
  color: 0x4a7fb5,
  startsAt: (layout) => layout.school.stop,
  plan({ addHouse }) {
    for (let i = 0; i < 3; i++) addHouse('deliver', 150, 300);
  },
  announce: () => ({ title: '✉️ Three letters!', text: 'Right in front of each door.' }),
  title: (job) => `✉️ Letter ${job.index + 1} of ${job.stops.length}`,
  marker: () => ({ icon: '📬' }),
  arrive: (visit) => ({ pay: 8, tip: visit.tip() }),
  finished: 'All letters delivered!',
};
```

To count something for a goal, add a field to `Stats` and `newSave()` in `src/rules/save.ts` and raise it in `count`.

A new kind of **task** is a bigger step: add it to `Task` in `types.ts`, and say in `JobDirector.update` when it counts as
done.

## A new race

One entry in `COURSES` in `src/rules/jobs/courses.ts`. With `inCity` gates are crossings, `[0, 0]` is the north-west
corner. With `onIsland` they are places on named roads. The arrow finds the way between gates, and medal times follow from the length and the speeds.

With `points` (gold, silver, bronze) the medals are for drift points and not for the time. Let the robot in `tests/drift.test.ts` drive it first, or nobody knows what is fair.

On a real place there are three races from rules, in `placeCourses.ts` there.

## A new goal

One line in `GOALS` in `src/rules/goals.ts`. The `id` is stored in saved games: choose it once. One that can only be reached in Honk City gets
`onlyInHonkCity`, and so does a job.

## A new car

1. Add its id to `CarId` in `src/vehicles/catalog/types.ts`.
2. Copy the most similar car in `src/vehicles/catalog` and change numbers, curves and details. `parts.ts` there has lamps,
   seams, intakes and exhausts, and `kit.onTop` and `kit.onSide` tell where the paint is. `panels` says where a crash
   opens it, and `engine` how it sounds.
3. Add it to the list in `src/vehicles/catalog/index.ts`.

4. TypeScript asks for the id in `CARS` in `src/rules/save.ts`. Give it a place in the order of prices, two photos in
   `MORE_CARS` in `tools/photoList.mjs`, and a line in the [map of the code](code-map.md).

Look through the camera on the bonnet (`bonnetView`) as well: lamps or a sausage on the roof are easily in front of it. A test
complains if it does not see the road, and if the last gear is never reached.

No names or badges of real makes, and nothing in front that only one make has: a round badge on a van, a blue oval, four rings or two kidneys are
enough. A *kind* of car belongs to nobody. A fast estate, a chrome saloon or a boxy off-roader may remind of real ones, with a face of
its own.

The garage with its picture, the inside view, crashes and tests follow. To see it in traffic, add it to `ON_THE_ROAD` in
`src/world/driver.ts`. Look at it with `node tools/gallery.mjs <folder> cars [ids]`,
`node tools/inside.mjs <folder> [ids]` and `node tools/wrecks.mjs <folder> [ids]`.

## A new building

1. Add its kind to `BuildingKind` in `src/world/plan/types.ts`.
2. Draw it in a new file in `src/world/buildings` with the tools of the `Architect`, and add it to `index.ts` there.
   TypeScript complains until you do.
3. Build it on a block: `build('library', x, z, w, d, h, facing, color, accent, sign)` in `src/world/plan/blocks.ts`.

It gets an obstacle, an address and a place on the small map by itself.

## A new kind of block

1. `BlockKind` in `src/world/plan/types.ts`, what stands on it in `BLOCK_KINDS`, and how its ground looks in
   `src/world/blockGrounds.ts`.
2. A letter in `LEGEND` and on the `MAP` in `src/world/plan/map.ts`.
3. If jobs need it, add it to `Landmarks` and to the list in `layout.ts`, and set it in the block's plan.

The snapshot of the plan changes, because later blocks get other random numbers. Look at the city, then update it.

## Something new on the island

Roads, mountains, villages, places and stars: see the table in [island.md](island.md#change-something).

## A new map

Of a real place: `npm run map -- "Hallstatt, Austria"`, then `npm run place -- maps/hallstatt.json`. See [maps.md](maps.md).
A second one drawn by hand needs more: files like those in `src/world/plan/island`, and a choice between them in `nature.ts`,
`ways.ts` and `sights.ts` in `src/world/plan`.

## A new surprise

See [surprises.md](surprises.md#a-new-one). It contains spoilers.

## A new prop

`PropKind` in `src/world/plan/types.ts`, its properties and shape in `src/world/propKinds.ts`, and `prop('kind', x, z)` in a
block.

## A new lamp

Everything that shines at night is collected in `src/game/nightLights.ts`. Lamps that stand still belong to `shops` or
`lightStreets`, moving ones are pushed to `lamps` in `update`. `glows` is what one sees of the lamp itself. Something that
should shine by itself multiplies its `totalEmissiveRadiance` with `townLamps`, like the signs in
`src/world/buildings/sign.ts`.

## A new photo

An entry in `GROUPS` in `tools/photoList.mjs`, or in `tools/photoListIsland.mjs` for the big island, then `npm run photos -- its_name`. The page is written again as well.

## A new menu or message

Something new that stands on the picture while driving goes into the column `middle` in `hud.ts` if it can: on phones the boxes in there push each
other down. `npm run overlaps` tells whether anything lies on something else.

An entry in `SCREENS` in `tools/screenList.mjs`, then `npm run screens -- its_name`, and a look at all three sizes in [screens.md](screens.md). On a phone
the map, the speed and the buttons leave little room, and a message that is fine on a computer may lie on top of them.

## A new button

1. Add it to `ACTIONS` in `src/input/bindings.ts`, give it a key in `KEYS` (`src/input/keys.ts`), and a button in `BUTTONS`
   (`src/input/controller.ts`) if one is free. TypeScript then asks for its name in `src/ui/buttonSetup.ts`. A player who has given that key to
   something else keeps it, and the new thing has none until they choose one.
2. Ask for it in `src/ui/wheelSetup.ts`.
3. Hints ask `Input.keyName` and `Input.controllerButton` for the name. Never write a key into a text.
4. React to it in `Game.useButtons`, or in `Input.poll` when it is held down, as for looking around.

Wheels that are set up already do not have it until somebody chooses *Change one thing*, so it needs another way as well. The repair button, for example, also
works with the horn.

## A new version

1. A new entry at the top of `RELEASES` in `src/rules/releases.ts`, in words for players.
2. The same number in the package files: `npm version 1.5.0 --no-git-tag-version`. A test compares them.
3. No release waits for pictures: players do not see them, and a whole album takes many minutes. A new entry in the list of screens gets `waits: true`, and both albums are taken in one go when a larger plan is finished.
4. `npm run release` checks everything, pushes to `main`, waits until the version is online, and tags it. What comes before is in [working.md](working.md#a-release).

The number reads *big change . new things . repairs*. Everybody who has played before sees the news once, before the title
screen. Changes that no player notices need no version.

## A new system

For something that goes on while driving, such as rain or fuel:

1. A class in `src/game` that takes `GameContext`, and other systems by name if it really needs them.
2. Create it in `Game`, and call its `update` at the right place in `updateGame`. [architecture.md](architecture.md#one-frame)
   explains the order.
3. Rules that can be tested without graphics belong in `src/rules`.

## Done means

A change is finished when all of this is true. Reviews of this project found the same few things again and again; this list is
made of them.

- **The documents are right.** Read what `docs/` says about the part you changed, and correct it in the same commit. A new file
  gets a line in [code-map.md](code-map.md), a new test one in [testing.md](testing.md#unit-tests-tests). A choice with another
  sensible answer gets an entry in [decisions.md](decisions.md). Something from [future-plans.md](future-plans.md) that is done
  is deleted there, and what is planned stands in [todo.md](todo.md) and [plans.md](plans.md) instead.
- **A test can fail.** It was seen failing without the change, or it does not count.
- **The layers hold.** Rules without graphics, no circles, systems that ask for each other by name.
- **Comments say why**, in simple words. What the code does, the code says.
- **Old saves load**, and an older tab does not destroy what a newer game has stored.
- **It is there for everybody:** keyboard, wheel, controller and phone; big and small windows; fast and slow screens.
- **The picture stays calm:** nothing pops up, flickers or trembles. `npm run calm` drives past and looks.
- **It costs little:** nothing while the game rests, no long frames while driving.
- **Players hear about it** in `src/rules/releases.ts`, if they can notice it.
- **Somebody else has looked.** A code review before every release, and its findings are fixed.

## Growing further

Where today's design would need to change first:

| Wish | What to do |
|---|---|
| A bigger city | `BLOCKS` and `MAP`. Then hide or load blocks by distance, as the towns of the island do: Honk City itself is always there |
| Honk City twice | `makeLayout()` reads `MAP` directly, as do `blockAt` and the measures in `grid.ts`. Turn them into a parameter |
| One job for several players | The job runs on each computer alone. Its stops and clock would have to belong to the referee, like the games in `src/rules/games` |
| Other languages | Texts are in the definitions and in `src/ui`. Replace them with keys |
| Stories | A `JobDefinition` that depends on the save: `startsAt` and `plan` get the layout only, so pass the save as well |
