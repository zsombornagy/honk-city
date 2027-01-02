# The big island

Around Honk City lies an island of about 2.5 km from side to side: mountains with a serpentine road, a tunnel, a forest,
a lake and a river, a desert with a canyon, Tootopolis with its towers, old Crumbleton behind a wall, and five villages.
25 km of roads, a highway of 10.8 km around it, 3.5 km of railway, 17 places to find.

![The island from above](photos/isle_from_above_day.webp)

The game can also be played on [maps of real places](maps.md). They use the same land, roads and houses as this page
describes, but the numbers come from a file.

[bigger-world.md](bigger-world.md) compares the ways to a bigger world. This is way C: **the map is drawn by hand, and
rules fill it in**.

```mermaid
flowchart LR
  D["drawing.ts<br>coast, peaks, towns, roads<br>as short lists of numbers"] --> S["shape.ts<br>wild land: a height for each point"]
  D --> R["roadNet.ts<br>smooth roads with heights,<br>bridges and tunnels"]
  S --> L["land.ts<br>land with roads cut into it"]
  R --> L
  L --> T["towns.ts, plants.ts, places.ts<br>houses, trees, sights"]
  L --> W["wheels, robots, jobs, map"]
  T --> V["src/world/island<br>what one sees"]
  L --> V
```

## Honk City is an island of its own

The old city was not moved or changed. It lies in a bay and three bridges join it to the big land. A fourth one leads south to the highway.

**Why.** Its beaches, jumps, pins, stars and races depend on the sea around it and on flat ground, and saved games
remember stars and medals. So everything old stays exactly right, and the tests can prove it: the fingerprint of the city in
`tests/golden.test.ts` is the one of version 1.7.0. **The price:** two kinds of roads, the grid of the city and the free
roads outside, live side by side. `atHonkCity(x, z)` says which one counts.

## The plan (`src/world/plan/island`)

No graphics here, so everything below runs in a unit test.

| File | Holds |
|---|---|
| `drawing.ts` | **The map.** Coast, peaks, lake, river, canyon, table mountains, towns, and all roads as `NODES` and `WAYS` |
| `curve.ts`, `noise.ts` | Smooth lines through dots; hills and ridges from numbers |
| `shape.ts` | `wildHeight(x, z)`: the land without roads. `inRegion`: how much forest, desert or mountain is here |
| `roadNet.ts` | Roads as points with heights; `near`, `overAt` (bridge or tunnel), and how a road shapes the land around it |
| `land.ts` | `land.height(x, z, y)` and `land.surface(x, z, y)`: what a wheel feels |
| `towns.ts` | `planCountry()`: houses, squares, gates, walls, street lamps, fields |
| `planner.ts` | Finds room beside roads for houses, lamps and signs |
| `plants.ts` | What grows where, in squares of ground that are planned when somebody comes near |
| `hideouts.ts` | What nobody announces. Spoilers in [surprises.md](surprises.md) |
| `airport.ts` | Runway, houses, the parked plane, and where a flight begins |
| `track.ts` | `LINE` and `STOPS`: the railway, its height, its bridge, and the level roads where it crosses them |
| `railway.ts` | `RAILWAY`: the line with its crossings and stations, for everybody who asks |
| `places.ts` | `onWay(name, part)`, the 16 `PLACES`, the 20 `ISLAND_STARS` |

`NETWORK` in `src/world/plan/network.ts` joins the grid of the city and the free roads to one graph. `route()` searches in it, so
an arrow, a police car or a robot finds its way from a pizzeria to a mountain hut.

### Heights

- **Two floors.** `land.height(x, z, y)` wants to know how high the wheel is at the moment. On a bridge it answers with the
  bridge, below it with the river; in the mountain with the tunnel, on top with the meadow.
  At both ends the mountain is lower than the tunnel. There the roof of the tunnel (`SHELL`) is the ground for whoever is on top, or
  they would count as being inside and fall through the meadow.
  Beside the roof the meadow is lower still. Whoever slid down there came to stand across the thin wall of the tunnel, half in the roof, so
  a parapet stands on both sides wherever one could fall (`falls` in `tunnel.ts`).
- **Roads cut the land.** A road follows the land, but never steeper than 8.5 %, unless its two ends leave no choice: bridges reach
  13 %, the track to the summit 15 %. Near it the
  land is pulled up or down to the road, which makes the rock faces beside the bends.
- **One set of triangles.** The land is drawn as squares of 4 m, each in two triangles. The physics uses the same
  triangles. No car sinks into a hill or floats above it.

### What rules do, and what the hand does

By hand: where a mountain, a town or a bend is, names, signs, sights. By rules: every tree and stone, the houses along a
street, fields, guardrails (where the ground drops away beside the road), heights of roads.

Regions blend into each other over some 150 m, and their borders wind: `inRegion` moves the point it is asked about with
two sizes of noise.

## The drawing (`src/world/island`)

Everything on the island at once would be far too much, so each part has its own way to be cheap:

| What | Near | Far |
|---|---|---|
| Land (`terrain.ts`) | Squares of 4 m, laid while driving. From 235 to 325 m they take the shape of the coarse ones | Coarse squares of the whole island, always there, with holes where fine ones lie |
| Houses (`settlements.ts`) | Built one per frame from 250 m on, taken down at 330 m. A group fades in and out in half a second | Simple boxes in the colour of the house, with lit windows. They stay inside of the real house. Skyscrapers, windmills and the duck are always real |
| Trees (`forest.ts`) | Twigs, which dissolve from 82 to 104 m | Two crossed pictures, painted at the start from the real tree |
| Fields (`fields.ts`) | Every leaf, up to 32 to 44 m | Simple plants up to 100 to 132 m, then the colour of the ground |
| Grass (`meadow.ts`) | Tufts around the camera | The colour of the ground |
| Street things (`props.ts`) | Groups of 200 m, which dissolve from 240 to 300 m | Nothing |
| Roads, bridges, tunnel, crash barriers | Always there | Always there |
| The airport (`airport.ts`) | Always there | Always there |
| Railway, platforms, barriers (`tracks.ts`, `stations.ts`, `levelCrossings.ts`) | Always there | Always there |

Nothing in this table may *pop*: one kind always turns into the other over a stretch of the way. How that works is in
[world.md](world.md#near-and-far), and `npm run calm` measures it.

Trees, stones, cacti and crash barriers can be knocked away one by one. How that works is in [world.md](world.md), why in
[decisions.md](decisions.md), number 40.

`landMaterial.ts` decides the look of the ground from height, slope and region: grass, forest floor, sand, rock on steep
places, snow above 165 m. It also leaves out the ground in the tunnel mouths, in the shape of the
round roof and along the bend of the tunnel (`Hole`). The cracks in the rock repeat every 20 m, so a picture six times as big lies over them. At the foot of
the table mountains it also makes the edge between sand and rock ragged; without it the sand climbed up in clean triangles, the shape of the ground.

After a jump from the map, and for photos, everything near is built at once behind a dark screen.

`waters.ts` lays one flat sheet over the lake and a sloping ribbon along the river. Both are wider than the water: the
banks cut them to size.

### Groups of trees, beds of stone

Tall and low trees take turns every forty metres or so (`group` in `plants.ts`). Only the size follows from that: where a tree stands has not changed, because players know the
forest, and a test holds every place. Beside a road no tree is bigger than it always was, or its twigs would hang over the cars. Grey rock has old beds of stone, a little tilted, that run through a whole mountainside (`bed` in `landMaterial.ts`). The red rock of the
desert has always had layers.

### Ways to the doors

In a village a worn way goes from every door straight to the road (`doorPaths.ts` in the plan): about a metre wide at a house, three at a shop, and open at the
road, because people come from both sides. It is not planned together with the houses but found afterwards, so no house, tree or cat has moved for
it. Where a lamp stands straight ahead, the way leaves the house at a slant. There is none where no road is ahead within 22 m, and none on the pavement of the two towns. `pathMesh.ts` lays it over the triangles of
the ground. It comes and goes with its houses. The grass stays away from it, and a little beside it too: the map of the meadow has a corner only every 4 m.

### At the water

Three places with a little life, all planned in `waterside.ts` (plan): somebody fishes in Lake Splosh below Lake Road, people lie in the sun in the south of Honk City, and a wooden bar,
The Damp Duck, stands at the river with tables that look at the railway bridge. Long quiet stretches of shore lie between them.

- **What a car can hit flies away.** Chairs, tables, parasols, buckets and the seat of the angler are props like crates and cones (`propKinds.ts`). Only the bar and the two boats are solid.
- **They come last**, after all other buildings and props, because cats, parcels and games with others go by the number of a thing. Nobody gets parcels or eggs there.
- Nothing grows within `atWaterside`. Eight plants had to go for it.
- The bar has an area of light of its own in `nightLights.ts`: light on the ground is otherwise only kept for towns.
- Boats, reeds, towels and the line of bulbs are drawn in `src/world/island/waterside.ts`. The ways are like those to the doors of a village (`waterWays`).

### The highway

The Whoosh Ring goes once around everything (`RING` and `EXITS` in `drawing.ts`), 200 m off the coast.

| | |
|---|---|
| Shape | A square with very round corners: 650 m in the drawing, and nowhere tighter than 500 m. At 300 km/h the grip of the fastest car is enough for 450 m |
| Lanes | Four, all in one direction (`kind: 'highway'`, `oneWay`), clockwise. So the island is on the right, and every exit is a simple turn to the right, without a bridge over the other side |
| Ground | A dam that rises from the sea by itself, because every road lifts the land below it; grass and a beach on both sides, so that a slide does not end in the water at once |
| Bridges | Six, 500 to 600 m long. They rise by 6 m over 220 m: shorter, and a car at 300 km/h would take off |
| Traffic | 85 to 120 km/h in the middle of the three right lanes, and nobody leaves the highway (`LANES` in `countryTraffic.ts`). The left lane is free. 18 cars for each kilometre, against 5 on other roads, because near misses need somebody to miss. For somebody fast they appear ahead only, and are gone 190 m behind |
| Ways | The arrows never lead against the traffic (`NEVER` in `network.ts`): whoever misses an exit drives once around. The gates of the race are wider than the road |
| Exits | `ringCity` to Honk City, `ringEast` to Tootopolis, `ringDesert`, `ringWest` to the forest |

`tests/ring.test.ts` measures all of it, so that somebody who moves a dot hears of it before a car flies into the sea.

### The airport

Bumpy Landing lies south of Tootopolis: flat ground by the sea (`AIRPORT` in `drawing.ts`), a runway of 460 m from west to east,
a terminal, a tower, and a hangar one can drive into. It is no town: no people, no speed limit, and it is planned by hand in
`plan/island/airport.ts`, because a runway needs exact places. `Airport Road` is the last of all `WAYS`, so that the numbers of the other
roads stay the same. Its asphalt and paint lie flat on the ground with a polygon offset, or they would flicker when seen from the air.
What happens there is in [driving.md](driving.md#the-plane).

### The railway

One line of 3.5 km leads around the lake and the villages in the middle of the island, with six stations. `LINE` in `track.ts` is a list of dots,
like the roads. `layTrack` makes a smooth line through them that ends where it begins, and `STOPS` says beside which road a station is.

- **Its height** follows the land, but softer than a road does: never steeper than 4 %. Three things are fixed and the rest runs between
  them: the platforms are level, the bridge is one straight beam a little higher than both banks of the river, and at a crossing the rails are as
  high as the road.
- **The road becomes level at a crossing** (`levelRoad`): 5 m to each side it is flat, and it gets back to its own height over
  34 m. Otherwise cars would jump over the rails, or the rails would stick out of the asphalt. So the railway is laid *after* the roads
  and *before* the land is cut, in `roadNet.ts`.
- **A station** has a platform, a house, a paved yard for cars and a way from there to the road. The yard and the way are cut into the land like roads,
  but they are not in `NETWORK`: no arrow leads through them and no traffic turns into them. `besideTrack(track, s, out)` turns "so far along
  the line, so far to the right" into a place, and everything at a station is placed with it. The houses are planned last of all buildings, so
  that cats and parcels keep the houses they had.
- **A crane** stands on the other side of the rails (`cranes.ts`), where the goods waggon stops (`WAGGON_BEHIND`), with room for the goods of the place and for what the train brings. Its slab is the only thing one can bump into there.
- **Under a road** the bed of stones lies a little lower than beside it, so it ends exactly where the asphalt begins, at any angle.
- **Level crossings** (`levelCrossings.ts`). `isClosed` decides from the place, speed and length of the train. A train that waits
  at a platform keeps nobody waiting. A closed lane is a `Barrier`, and `CountryTraffic` brakes for it like for a car that stands
  there. Drivers lose their patience after 5 s, or a jam at a junction would never end. Whoever waits in a line at a barrier (`queue`) does not. The arms stop no player: they swing up when a car pushes them.
  Somebody who is in a hurry should not be stuck, and the train brakes for them.

How the train drives is in [driving.md](driving.md#the-train).

## Life

- **Traffic** (`countryTraffic.ts`): 18 cars for the whole island. They vanish when they are 400 m away and appear somewhere
  else, so there is always somebody on the road: behind the player from 170 m on, but ahead only beyond 310 m, where a car is a dot. `Driver` in `driver.ts` is what they share with the cars of the city.
- **People** walk along `countryWalks` in towns and villages.
- **Police** in a chase comes from the nearest place it could wait, in towns and in the country.
- **Lamps**: there is one map of lamp light, painted for the town that is nearest. See [world.md](world.md#day-and-night).
- **Sound**: `Sound.place` mixes sea, town, birds and crickets for where one is, and the tunnel gives an echo.

## The map and quick travel

`WorldMap` (`src/ui/worldMap.ts`) paints the world once on a big sheet of paper. The round map in the corner and the map
screen show parts of it. `Explorer` in the game notes a place when the player comes close to it. A place that was found
has a button to jump there. The others are a question mark with a hint, and the arrow leads there.

**Pointing at the map.** A click, or the pin that keys, the little cross or the wheel move (`Screens.map` with `aiming`), is a
point of the picture. `fromPicture` turns it into metres, and `pick` in `src/game/screenHost.ts` decides what is meant: an
icon within `ICON_REACH`, or else the nearest road. What was picked is on top of the list with its button already chosen, so
one more press is enough.

**Where the arrow leads** is `JobDirector.destination`. The navigator draws the way to it, on both maps, and gives it an icon
on the round map, which stays at the edge while it is far away. A pin goes away when the car is within 12 m. "Forget" on the map
takes back any choice.

**During a job** the buttons are there as well, but they ask first, because leaving ends the job. Only the police take the
jumps away. They were hidden during a job once, and players thought that jumping was broken.

## Change something

| Wish | Where |
|---|---|
| Move a road or bend it | `via` in `WAYS` |
| A new road | Two `NODES` (or old ones) and a line in `WAYS`. The name has to be new |
| A mountain, a table mountain | `PEAKS`, `MESAS` |
| A village | `TOWNS`, and its houses in `towns.ts` |
| A place to find | `PLACES`. Its `id` is stored in saved games: choose it once |
| A star | At the **end** of `ISLAND_STARS`: saved games know stars by their number |
| A race | `onIsland` in `src/rules/jobs/courses.ts`, with places from `onWay` |

Then run `npm test`: the tests drive along every lane, and complain about roads that are too steep, houses on roads, trees in
houses, and stops that cannot be reached. `npm run island` lets robots play there. `npm run photos` shows it.

## Limits

- On this map, roads can only cross each other on the ground at a node, and there is only one floor above and below.
- The shader of the land knows one tunnel at a time.
- Trees far away do not move in the wind and are lit a little more simply.
- Land, roads and the simple houses are made while loading. Twice the island would take twice as long.
