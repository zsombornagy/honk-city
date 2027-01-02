# Maps of real places

Honk City is the main map. Besides it, the game can open **map files**: a real village with its real streets, made from
[OpenStreetMap](https://www.openstreetmap.org). The houses stand where they stand in reality and look invented. School,
church, shops and fire station are where they belong, and the jobs start there.

```mermaid
flowchart LR
  OSM["OpenStreetMap<br>and heights"] -->|npm run map| FILE["maps/name.json"]
  FILE -->|"Maps on the first screen or on the map, Open a map file"| DB["database of the browser"]
  DB -->|"main.ts, choosePlace"| PLAN["src/world/plan/place<br>the same plan as for the island"]
  PLAN --> GAME["land, roads, traffic, jobs, police"]
```

## Make one and play it

```bash
npm run map -- "Hallstatt, Austria"                # writes maps/hallstatt-r….json
npm run map -- "Hallstatt, Austria" "My village"   # with another title
```

It needs the internet and takes about a minute. Then, on the computer where it is played: *Maps* on the title screen (or
*Other maps* in the pause), *Open a map file…*, choose the file, *Drive there*. The browser remembers the map until it
is removed there.

**Which place?** A village or a small town, up to 5 km from side to side. Of a larger one the map shows the 5 km around its
middle. A city has too many houses, and a place at the sea loses its sea: it becomes a flat meadow. The tool says so.

### A map can tell where somebody lives

So git ignores the folder `maps`, the game sends the file nowhere, and none is part of the published site. The map maker asks two
public services for a place name and a rectangle, and sends nothing else. Whoever wants to publish a map has to
decide that on purpose. Do not write the name of a real home into documents, tests or commits: examples here use a place that
everybody knows, and tests use a village that does not exist (`tests/fixtures/village.ts`).

### The licence

The data belongs to the contributors of OpenStreetMap, under the
[ODbL](https://opendatacommons.org/licenses/odbl/). Their name has to be visible: it is in the file (`credits`), and the
game shows it on the title screen and in the pause. A published map file has to stay under the same licence. Heights come from
the open [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), and their name is in `credits` as well.

## The map maker (`tools/map.mjs`)

| File | What it does |
|---|---|
| `tools/map.mjs` | Asks for the place, fetches, cuts everything at the edges, writes the file |
| `tools/map/roads.mjs` | Joins pieces of streets, finds crossings, and where one road needs a bridge over another or over a river |
| `tools/map/buildings.mjs` | Turns the outline of each building into a rectangle with a front, and finds out what it is for |
| `tools/map/shapes.mjs` | Puts together what comes in pieces: outlines with clearings in them, rivers. Makes the id |
| `tools/map/heights.mjs` | Reads the heights, and softens them: a road must not climb over the noise of a measurement |
| `tools/map/geometry.mjs` | Lines, areas, cutting |

## The file

JSON, described by the types in `src/world/plan/place/format.ts`. Points are `[x, z]` in metres from the middle, east and
south. `readPlace` checks **everything** before anything is built, because a file may come from anywhere, and its errors are
sentences for players.

| Field | Holds |
|---|---|
| `id` | A text. Progress is saved under this name. It holds the number of the place in OpenStreetMap: made again, a place keeps its progress, and two places with the same name do not mix |
| `name`, `credits` | What the player reads |
| `land`, `heights` | The edges, and a height every 40 m, in tenths of a metre |
| `nodes`, `roads` | A graph: each road goes from one node to another, with `via` between them, `oneWay`, and `over` where it is a bridge |
| `buildings` | Middle, size, direction, kind, and for some a use (`school`, `church`, `food`…) and a name |
| `woods`, `fields`, `ponds`, `rivers` | Outlines and lines. A clearing is part of the outline, which goes there and back along a narrow slit |
| `islands` | Land in ponds. May be missing |

Change the format only by adding fields that may be missing. Otherwise raise `version`, and keep reading the old one:
people have files.

## From the file to a world (`src/world/plan/place`)

The rest of the game does not know which map it is on. It asks the same functions as always, and three small files choose
who answers:

| File in `src/world/plan` | Chooses | Honk City | A place |
|---|---|---|---|
| `nature.ts` | Coast, heights, water, woods | `island/shape.ts` | `place/nature.ts` |
| `ways.ts` | Roads and towns | `island/drawing.ts` | `place/ways.ts` |
| `sights.ts` | Houses, places, stars, layout | `island/towns.ts`, `island/places.ts`, `layout.ts` | `place/country.ts`, `place/sights.ts`, `place/layout.ts` |

**The map is chosen before the world is planned.** `src/main.ts` loads only what is needed to know the map, calls
`choosePlace`, and then loads the rest with `import('./start')`. Many files plan their part of the world while they are
loaded; `choosePlace` throws an error when somebody has asked already. So another map always means loading the page again.

What the rules add to the data:

- **An island.** The map ends in the sea, low land at a beach and high land at a cliff. No wall, no fog, and falling off the edge is
  something the game knows already.
- **The roles.** Jobs need a pizzeria, a school, a hospital, a fire station, a police station and a garage. `ROLES` in
  `country.ts` takes the real one if it is near enough, then something similar, and at last a free place at a street.
  The real name goes on the sign.
- **Houses** keep place, direction and rough size. They move away from a road that is wider in the game, and a house that
  still stands in the way is left out. On a slope they get a wall under them (`foot`).
- **Bridges** rise until 5.8 m are free above the road below them (`liftBridges` in `roadNet.ts`). Nobody measured them.
- **Roads over water** stay above it (`roadBed`).
- **Names.** Streets without one are called *Side street* or *Field track*.
- **Places to find, 20 stars and three races** (`src/rules/jobs/placeCourses.ts`) are chosen by rules, and always the same
  for the same file. A star is saved by its place and not by its number, so it stays found when the map is made again.

## What is only in Honk City

Ramps, bowling, the garden of hidden things (except for what lives beside houses), the islands' own jobs (parcels, eggs, hikers) and the
goals that count places, stars and races (`onlyInHonkCity`). Coins, cars, and all other goals are the same everywhere.

Progress on a place is in `save.elsewhere[id]`; `progressOn(save, MAP_ID)` gives the right one, and systems find it as
`game.progress`. Removing a map keeps its progress, for the day when it comes back.

## When something goes wrong

A file that is no map is refused in the menu with a reason. A map that turns out to be unplayable while loading leads
back to Honk City, for example one with fewer than twelve houses to drive to. Honk City then says why (`giveUpMap` in `src/rules/maps.ts`). Nobody can get stuck.

**A new file for a map that is there already** (the same `id`) does not take its place at once, because only building it shows
whether it is good. `addMap` keeps the old one as `<id>~before`. When the game has started with the new one, `keepMap` throws the
old one away. If it does not start, `giveUpMap` brings the old one back. Several bad files in a row do not push the good one out.
**Another tab may do something else meanwhile.** So both only act when the file in the database is still the one that this tab has tried, and only take back the choice of this map. Otherwise a slow tab would throw away what a
newer file still needs.
If a part of the game got lost on its way over the network, or if the browser cannot draw 3D, the map is not blamed
(`didNotArrive`, `canDraw`).

**Two maps with the same name** differ in the menu by their numbers of roads and buildings, and the menu chooses by `id`. The map
that is played now has a button *Load it again* after its file was opened.

## Checks

- `tests/place.test.ts` plans the invented village: every lane is free, bridges are high enough, rivers run downhill, each
  house stands on the ground, each job can be planned, and damaged files are refused.
- `tests/mapMaker.test.mjs` gives the map maker what is difficult in OpenStreetMap: pieces, holes, tunnels, trunk roads.
- `npm run place` opens it through the menu in the real game, and robots play every job and race.
  `npm run place -- maps/name.json` does the same with your map. **Do this with every new map** before you give it to somebody.

## Limits

- One floor above the ground: a bridge over a bridge is not possible.
- No roundabout knows who has the right of way; it is a ring of one-way roads.
- No sea, see above.
- Medals of a race stay when the map is made again, even if the race has become a little longer.
- Railways, power lines, walls and hedges are not in the file.
- The letters ą ć ę ń ś ź ż and others that the font Fredoka does not have come from a font of the computer.
