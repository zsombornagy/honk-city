# The city

This page is about Honk City itself, its streets and its light. The land around it is described in [island.md](island.md).

The city exists twice: as a **plan**, which is plain data, and as a **drawing** of that plan. Everything that decides
something (jobs, traffic, physics, the map in the corner) reads the plan. The drawing is only looked at.

```mermaid
flowchart LR
  MAP["map.ts<br>36 letters"] --> LAY
  KINDS["blocks.ts<br>what stands on each kind of block"] --> LAY
  LAY["makeLayout()<br>Layout"] --> CITY["City: meshes"]
  LAY --> COL["obstacles"]
  LAY --> GROUND["height and surface"]
  LAY --> JOBS["jobs, traffic, people"]
  LAY --> HUD["map in the corner"]
```

## The plan (`src/world/plan`)

| File | Holds |
|---|---|
| `grid.ts` | Measures: 6 × 6 blocks, 72 m from road to road, 14 m wide roads, the shape of the island |
| `map.ts` | The map, one letter for each block |
| `blocks.ts` | `BLOCK_KINDS`: what stands on each kind of block, and whether it is grass |
| `layout.ts` | `makeLayout()`: puts blocks, beaches, trees and stars together |
| `roads.ts` | `onRoad`, `nearestCrossing`, `route`, `pathLength` |
| `gardens.ts` | `planGardens()`: bushes and paths around the houses, from a dice of its own |
| `ground.ts` | `makeGround()`: how high and how slippery it is at any point |

### The map

```ts
const MAP = ['rrsrCp', 'rYstrS', 'sttFtr', 'rtPtsr', 'pGstrL', 'rrHrBr'];
```

Each letter is explained in the `LEGEND` below it. Swap two letters and the houses, the jobs, the ground, the small
map and the police station move with them. A map without a place that jobs need fails at start-up with a clear message
(`complete` in `layout.ts`), not in the middle of a job.

### Always the same city

All chance in the plan comes from `makeRng(42)`. Everybody gets the same city, stars keep their numbers in saved games,
and tests can compare the plan with a stored fingerprint.

The price: **the order of the calls is part of the result.** One more `rng()` in the plan of the first block changes
every block after it. That is allowed, but it is a change of the city: the snapshot test will report it.

### Finding the way

Inside the city `route(from, to, heading)` needs no search. The road grid has no gaps, so the shortest way between two
crossings has at most one corner: it is enough to compare the ends of both streets. `heading` makes turning around more
expensive. As soon as one end lies outside of the city, the same function searches in `NETWORK` (`network.ts`), a graph of
all roads with the bridges in between.

## The drawing

`City.build()` goes through the plan block by block. Two ideas keep it fast.

**Batches.** The graphics card is slow at switching between objects, not at drawing triangles. `Batch` collects
hundreds of small shapes, paints each in its own colour (stored in the corners), and joins them to one mesh per material
and block. A window with a frame, a sill and shutters costs nothing extra.

**Painted surfaces.** There are no picture files. `src/graphics/textures.ts` paints bricks, tiles and grass on three
canvases at the same time: colour, height, and material (roughness, metal, and where the colour of the house shows
through). The height becomes a normal map, so light catches every joint. One set of surfaces serves all houses.

### Buildings

`src/world/buildings/index.ts` maps each kind to a function, one file each:

```ts
export type DrawBuilding = (architect: Architect, building: Building) => void;
```

`Architect` is the toolbox: walls, windows, doors, roofs, signs, and `side()`, which turns the drawing around so that
every wall can be drawn as if it were the front. Each building gets its own random numbers from its position, so
changing one house never changes its neighbour. When the
architect moves, all batches move along, also one that was fetched earlier: `wall` always draws where the work is.

**Rooms behind the windows** (`src/graphics/rooms.ts`) are not built. A pane is one flat rectangle; for each pixel the
shader follows the line of sight into an imagined box and finds the wall, the floor or the shelf that it hits. So a room
moves correctly when one drives past, for the price of two triangles. Far office windows are painted into the wall.
Homes are flat drawings, because one sees them from the street and far up.

**Shops are photographed** (`src/graphics/shops/`). `goods.ts` builds single things from real shapes: books, loaves, socks, a bicycle. `scenes.ts` puts them together to twelve kinds of shops, a lobby and an office among them, each
with a wall, something in the middle of the room, and what stands behind the glass. While the game loads, `photographShops` takes one picture of each, with a lamp and shadows, all into one big picture, and throws the shapes away. The shader
hangs the three pictures one behind the other into the room, so they move against each other when one drives past. In the game that costs three looks into one picture, whatever the shelves hold.
All windows of a shop look into one room (`Front`): each pane knows where it is in it. Every second bay is turned around, and there are two pictures of each wall and each window, so a long shelf does not repeat itself.
What a shop sells comes from its sign (`waresOf` in `src/world/buildings/wares.ts`). A new kind needs a scene in `INTERIORS` and a word there.

**Clocks** (`src/graphics/clockHands.ts`) on churches, the school, the town hall and at the stations show the time of the game. The hands are parts of
the big mesh of their block, so nothing can turn them one by one. Each corner of a hand knows where it is on its clock, and the shader turns it there.

Railings and gutters are thinner than a pixel from far away. They are in a mesh of their own (`userData.fine`), which
dissolves from 120 to 165 m.

**Walls have a story.** `Batch.wall` tells every corner how far the foot and the top of its wall are away (`ends`), and the shader of all walls goes by that
(`WALL` in `src/graphics/textures.ts`): a darker foot where the street splashes, a shade under whatever sticks out at the top, and here and there a few
stripes where rain runs down. It costs no extra parts. The height counts from the ground of the house (`Batch.foot`, set by `Architect.build`), so a window on a roof has no
splashes from the street. Under a gable the wall goes on upwards and has no shade there (`goesOnUp`). Walls without a house, such as the piers of bridges, are
only damp near the sea.

**Doors can be found.** `Architect.lobby` is the way into a tall house: a frame, two glass doors, light and plants. A shop with `corner` has a shop window and an awning
around that corner, and its plain side faces the yard. The plan says which ones those are (`src/world/plan/blocks.ts`).

### Ground, water and plants

| File | How it works |
|---|---|
| `roads.ts`, `decals.ts` | Roads, and flat stains on them: cracks, patches, manholes, arrows, leaves, dirt along walls. All stains are one mesh with one picture |
| `water.ts` | Sea and pond: waves in the shader, foam at the shore. Two small pictures tell the shader how far the coast is: a coarse one of the whole world and a fine one of Honk City. At night it mirrors only the dark part of the sky: that sky has a row of street lamps in it for cars and windows, and out at sea they were two warm spots without a reason |
| `grassField.ts` | 15,000 tufts that always stand around the eye. The shader moves each to the nearest place in a repeating pattern, so none is ever made or removed. A mask keeps them off roads, sand and houses. Some tufts carry flowers: single daisies on lawns, whole patches of one colour in wild meadows |
| `greenery.ts` | Trees and bushes of cards with leaves that move in the wind |

**The coast** is one function, `shore(x, z)` in `src/world/plan/grid.ts`: metres to the water, negative on land. It begins with a
square with round corners, because everything in town was planned for that. `HEADLANDS` push it out into the sea, and small waves make
bays. It only ever grows: what stood on the beach still does. Where the bridges land (`LANDINGS`) it stays as it was. Wheels,
sand, meadow, foam, rocks and both maps ask this one function, so they cannot disagree. `shoreLine()` and `meadowLine()` are the same as
lines to draw. The mainland on the other side of the bay is part of `COAST` in `src/world/plan/island/drawing.ts`. The pond in town has
an edge of its own, `pondEdge`.

**The colour of grass** is `TURF` in `src/graphics/textures.ts`: damp and dark, dry and yellow, clover, and a few bare spots, from noise of
three sizes. City and country use the same lines, so nobody sees where one ends.

Bushes are not in the way of a car: they hug the walls, and their shader bends the leaves aside when the player brushes past.

A tree that a car hits falls over, away from the car and to the side, and lies there for some seconds (`topple` in `src/world/looseThings.ts`). Stones and
guard rails fly. All of them are back when nobody is looking.

**Places look used.** The ground of the fountain square has a darker way where people walk from the taxi stand, and the school yard has a court, hopscotch and a way to the door
(`src/world/blockGrounds.ts`). All of it is paint: nothing to drive against. The open part of both stays empty on purpose.

**Paint and ways lead somewhere.** `paintAt` (`src/world/plan/crossings.ts`) asks the network of roads before it puts an arrow straight ahead: at the edge of
the city only the four bridges have one. Streets at the edge have no zebras, because on their other side is a meadow. The garage and the fire
station have an apron of smooth concrete down to the road (`apron` in `src/world/blockGrounds.ts`). Nothing of this changes what wheels feel.

## Light and air

| File | How it works |
|---|---|
| `src/core/clock.ts` | The time of day: how fast it goes, and the choices in the settings |
| `src/graphics/daylight.ts` | `Daylight`: every colour and strength of light for an hour. Plain numbers, tested without a screen |
| `src/graphics/air.ts` | Haze that is warmer when one looks towards the sun; mist in banks on low ground, thick in the morning, thin in the evening; shadows of clouds that wander over the land |
| `src/graphics/sky.ts` | Clouds, sun, moon, stars and islands behind everything, and what they throw onto shiny things |
| `src/graphics/lamplight.ts` | The lamps of the town, see below |
| `src/game/nightLights.ts` | Collects the lamps: streets, shops, cars, police, fire, rings, and fireflies in the parks |
| `src/graphics/picture.ts` | What happens to the finished picture, see below |
| `src/game/stage.ts` | The sun or the moon as a lamp, its shadows, and what is switched off on slow computers |

### Life in the air

`src/effects/nature/` fills the air around the player. Nobody can touch any of it, and nothing in the rules knows about it.

| What | Where and when |
|---|---|
| Leaves | Everywhere with trees, most of all in the forest. A few in town |
| Seeds of flowers | Over some meadows, when the sun is high |
| Sand, snowflakes | In the desert, and close to the snow of the mountain |
| Butterflies | 18 of them over grass, by day. A car that comes near frightens them |
| Birds on the ground | One group ahead of a driving player. They fly up before the car is there |
| Flocks | Three, always somewhere in the sky by day |

Gulls live at the sea, pigeons in towns, crows in the forest and the desert, sparrows elsewhere. `Nature` looks twice a second where the
player is, and chooses.

Nobody sees them come or go: birds and butterflies grow and shrink within a second, and a flock gets its colour only when it comes in from
far away. A search for a place asks for the height of the ground many times, so after a bad place birds wait for half a second.

It is cheap because each kind is one draw call, and there is only as much of it as fits around the player. Leaves are moved by
the graphics card alone, like the grass: a box of 56 m around the eye, and what leaves it on one side comes in on the other. Birds
and butterflies are moved here, their wings by the shader. All of them have random numbers of their own. If they took them from
`Math.random`, a bird would change what the police do next.

### Day and night

A day takes about 16 minutes, the night a third of it. `Game` moves `save.hour`, and `Stage.setHour` turns it into light.

**The light of an hour** comes from `LOOKS` in `daylight.ts`: five rows with all colours, one for each height of the sun,
from deep night to noon. Everything between two rows is mixed. To change a mood, change a row and look at the
[photo album](photos.md). There is one lamp with shadows. In the twilight the sun fades out, the lamp moves to the moon
while it is dark, and fades in again, so nobody sees it jump. It turns in steps of a fifth of a degree: with a new
direction in every frame the edges of all shadows would shiver.

**The weather** (`src/core/weather.ts`, rules in [rules.md](rules.md#weather)) goes the same way. `WeatherSystem` reads it from the day and the hour, and everybody else gets ready numbers:

- `Daylight.cover` takes the colours and most of the sun away, and the sky draws more clouds, the rainbow, and the fog in front of all that.
- `Stage.setHour` pulls the haze closer. Fog lies in the valleys, so it gets thinner when the camera is high.
- `wetGround.ts` changes all materials at once: what looks up gets darker and shines, with puddles where it is flat, or a white skin of ice. In tunnels it stays dry. A material under a roof, or the sea, is left out with `staysDry`.
- `Rain` draws streaks around the camera in one call, never closer than a windscreen. `WetGlass` is that windscreen from inside, with wipers.
- `ground.slippery` tells the tyres, see `CarPhysics`.

**Numbers for every shader.** Whoever wants all materials to know something (how dark it is, how bright the lamps are)
puts it into `EVERYWHERE` in `shaders.ts`. One change is seen by all of them at once.

**Hundreds of lamps for the price of one.** Lamps of Three.js cost time in every pixel for each lamp. So `LampMap`
paints the light of all lamps into a map of the ground, seen from above, and every surface looks up its own place.
A second texture remembers where the light comes from, so walls, cars and people are lit from the right side. There are two such
maps: one of the town, painted again only when a street lamp falls or stands up, and a sharper one ahead of the camera for
everything that moves, which fades out towards its rim. The price: these lamps throw no shadows, and light goes through walls. The light of a car climbs with its nose (`Lamp.rise`), or
the road uphill would be higher than the lamp and stay dark. When the nose points away from the road, in a jump, less of the light falls onto it (`lightOnRoad`).

**Windows** light up one by one at dusk, because each room compares a number of its own with `townAwake`.

**Lights by day.** In a tunnel, and 14 m before and behind it, cars have their lights on at any hour (`underground` in `nightLights.ts`), and as bright at dusk as at
midnight. So have a train, a plane and the police, but only there. The map of moving lamps is then only drawn while a tunnel
is near, and materials look at it only in the dark part. The darkness of the tunnel takes the sun away but not what the lamps have given (`lampShine`): before, it
swallowed the headlights at night as well.

### The picture

A frame is drawn into a picture with more brightness than a screen can show. `Picture` then makes corners darker (from
the depth of the picture, at half the size), lets very bright spots glow, and at last turns it into colours for the
screen. The mirror in the car is drawn without these steps.

**Depth is counted backwards** (`reversedDepthBuffer` in `Stage`), in numbers that are finest near zero. That is just as exact at 2 km as at
2 m. The usual way is only exact near the camera: seen from the plane, the paving and the lawns of the city, which lie a centimetre
above each other, flickered all over. Whoever reads the depth in a shader has to ask for `USE_REVERSED_DEPTH_BUFFER`, as `Picture` and
`Sky` do. In TypeScript, never look at the `z` of `project(camera)`, and never change `projectionMatrix` by hand: Three.js works it
out again. Two surfaces in *exactly* the same place flicker all the same. So every kind of road lies 3 mm above the one before.

Shadows cover a square of 190 m in front of the camera. It moves in whole pixels of the shadow picture, otherwise all
edges would crawl while driving.

`Pace` (`src/game/pace.ts`) counts late frames. When there are too many, `Quality` (`src/core/quality.ts`) first gives up the dark corners,
then sharpness, one step at a time, and takes the steps back when all is well. *Picture* in the settings decides it for good, and *Frame rate* in the settings shows the numbers and the name of the graphics card.

Three.js has no official way to change a part of its shaders. `patch` and `swap` in `src/graphics/shaders.ts` are the only
door, and `swap` stops with an error when the text it looks for is gone, so an update of Three.js cannot break the picture
silently.

### Near and far

What is far away is drawn with less detail, or not at all. A switch from one to the other catches the eye, even at the edge of it. So
`dissolve` (`src/graphics/dissolve.ts`) makes a copy of a material that comes or goes in fine dots:

| | For |
|---|---|
| `within: [a, b]` | Whole up to `a` metres, gone at `b` |
| `beyond: [a, b]` | The other way round. With the same numbers, the two versions of a tree fill each other's holes exactly |
| `share` | A number from 0 to 1 instead of a distance: houses that have just been built |

The distance is that of the whole thing (or of each corner, with `corners`) to `detailEye`, the camera of the big picture. `Stage.draw` sets
it, so the mirror shows the same trees as the window. **Whatever the code hides by distance has to be gone by itself before.** So the
limit in the code is the second number plus the size of the group. A shadow needs `dissolveShadow`, and the
first picture needs a `sample` of the new material and its shadow (`Island.samples`). Otherwise the graphics card learns the program when the first such thing
comes near, and the picture stands still for a moment.

`npm run calm` drives along nine roads and counts what changes from one step to the next.

## What moves in the city

| File | How it works |
|---|---|
| `driver.ts` | What all drivers in traffic share: steering, braking, sliding away, dents |
| `traffic.ts` | 16 cars that keep to the right lane, brake for what is ahead, give way to who is at a crossing first (`Driver.givesWay`), choose a street at each crossing, and slide away when hit |
| `zebras.ts` | 24 people who walk around two blocks and over the street between them. Where they are follows from the seconds that all players share |
| `parking.ts` | Now and then somebody parks, gets out, walks along the pavement and comes back. Where they are follows from how long the car has stood there |
| `people/`, `walks.ts` | People walk around their block, leap aside, look after the car and walk back, and cheer when you honk. Nobody gets hurt: whoever is bumped rolls over and gets up |
| `props.ts` | Cones, bins, pins… Shapes of one kind are drawn together (`InstancedMesh`). They fly, lie down, and return when nobody looks |
| `propKinds.ts` | Properties of each kind: how much it slows a car, how it sounds, whether it topples others |
| `colliders.ts` | Houses and trees as boxes and circles, sorted into squares of 24 m, so a car only checks its neighbourhood |
| `looseThings.ts` | A collider with `loose` does not stop a car. The thing flies aside, disappears after 2.4 s, and is back after 40 s when the player is 220 m away. Whoever draws it (`Owner`: the forest, the rails, the trees of the city) takes it out of the picture and says how it looks |

They all see the player as a `MovingBody`: a circle with a speed. None of them knows the car, the jobs or the score.
What happened comes back as a return value (`TrafficContact`, the speed that is kept) or a callback (`onKnock`,
`onOuch`, `onHonk`).

## People (`src/world/people/`)

Each person is one mesh; all life comes from moving, turning and squashing it. What somebody does is a `State`:

```mermaid
stateDiagram-v2
  walk --> cheer: horn close by
  cheer --> walk
  walk --> jump: a car comes this way
  jump --> stare: lands on the feet
  stare --> walk: walks back to the pavement
  walk --> tumble: bumped
  tumble --> flat: comes to rest
  flat --> walk
```

The picture shows the usual way. Whoever cheers or stares can leap or be bumped as well.

- **Zebras:** `Round` in `zebras.ts` is a way with a timetable: three seconds at the kerb, looking to both sides, and then over the street. `Zebras.on` tells the traffic who is on a zebra, and a car stops in front of it, or does not enter the crossing when it
  would have to stop behind it. Nobody honks at that (`polite`).
- **Going around:** whoever stands behind somebody for two seconds looks for a way past (`around` in `traffic.ts`): only when the other lane is free for 48 m, also of players and police, and never in front of a crossing (`passes` remembers that it has looked).
- **Parking** (`park`): at most one in every few cars, never near a bus stop, a gate, or the place where the player has to go. The car waits until its driver is back at the door, also when somebody has frightened them away. Whoever pushes it away from the kerb makes the driver come back at once.
- **Helping** (`kindness.ts`): whoever sees somebody fall from less than 24 m runs over, and the one who lies there waits for the hand, for six seconds at most. Then they talk about it.
- **A car that slides** makes everybody within 13 m run away, before it is there.
- **In a room** people on zebras and drivers of parked cars are the same for everybody, because cars stop for them. All others are only alike: nothing depends on them.

- **Leaping** is upright and to the side, away from the path of the car, and never through a house.
- **Tumbling** turns around the middle of the body, not around the feet. `CORNERS` lists what can touch the ground: feet, hands,
  belly, head and hat. `lowest` keeps all of them above it. Before, somebody who was head down was in the ground.
- While off their walk, everybody stands on the real ground, also on a slope. Lawns and paving of the island lie on the land
  like slabs that the wheels do not feel, so `slabAt` in `src/world/walks.ts` knows their height.
- Whoever is further away than 800 m stands still, and nobody notices.
