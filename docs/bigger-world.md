# Honk City: ways to a world 20 times bigger

**Decided and built: way C, released as version 2.0.0.** [island.md](island.md) describes the result. The rest of this page is
the plan as it was written on 29 December 2026 for version 1.6.0, because it says why.

## What came of it

| Question | Answer |
| --- | --- |
| Which way? | C, a map drawn by hand and filled in by rules |
| How big? | About 2.5 km across, 23 km of roads |
| Does Honk City stay unchanged? | Yes. It lies on its own island in a bay, joined by three bridges. The plan had it inside the big land, but then its beaches, jumps and pins would have lost the sea around them |
| In steps? | No: all steps went out together, because the player asked for all of it at once |
| Which computer? | Still open. Everything was measured on the development computer only |

## Recommendation

Draw one big island by hand, as a map of regions, heights and roads, and let rules fill in the trees, houses and rocks (way C below). It is the only way that gives mountains, tunnels and serpentines in one continuous world and still feels designed.

Honk City stays where it is, unchanged, as one region of the island. The world grows by one region per release, so there is something new to drive after each step.

The first two steps are the real test: new foundations, then one mountain with a serpentine road. If driving there is not fun, we stop before building the rest.

## Where the game stands today

Building the present city 20 times over would not work: it would need about 2.5 GB of memory for shapes and would miss 60 pictures a second.

| Measure | Honk City 1.6.0 | 20 such cities at once |
| --- | --- | --- |
| Land | 0.28 km², 532 m across | 5.5 km² |
| Shapes in memory | 127 MB | about 2,500 MB (calculated) |
| Building it at the start | 0.8 s | about 16 s (calculated) |
| Drawing one picture, 16.7 ms allowed | 9 ms | 24 ms |

The drawing times were measured at 1920 × 1080 from behind the car, on the development computer. A weaker computer has less room.

Three parts of the game assume a small, flat, square world:

- **Roads are a grid.** Every road is straight and 72 m from the next. Twelve files outside the city plan rely on that, among them traffic, police, thief, races and the small map.
- **The ground is flat.** Each point has one height: road, kerb or ramp. A tunnel or a bridge needs two. The car also feels no slope: it would not roll down a hill.
- **Everything exists all the time.** All 170 buildings are made at the start and stay in memory.

Hills themselves are cheap. Calculating the shape of a 256 m square of hills took 0.24 ms and 0.1 MB in a first test, without roads. The detailed houses are what costs memory and time.

## What 20 times bigger means

Twenty times the land is an island about 2.4 km across, and that is enough for everything on the wish list.

![Sketch of an island 2.4 km across, with mountains, desert, forest, a lake, an old and a new city](images/bigger-world.png)

The loop of main roads in the sketch is about 6 km long, some 6 minutes at 60 km/h. Today the car crosses the whole island in about 20 seconds at 90 km/h.

Twenty times as *wide* would be 10.6 km across, which is 400 times the land. Crossing it takes 7 minutes in a straight line, and nearly all of it would be empty.

## The ways to build it

Only C and F give everything on the wish list with a designed feel, and F means starting again. "Work" is a rough judgement, counted in releases the size of 1.6.0.

| Way | One continuous world | Mountains, tunnels, serpentines | Feels designed | Work |
| --- | --- | --- | --- | --- |
| A. Bigger grid | Yes | No | Little | 1 to 2 |
| B. Separate maps with a journey between | No | Yes, within a map | Yes | 2, then 1 per map |
| C. Hand-drawn map, filled in by rules | Yes | Yes | Yes | About 6 |
| D. World made entirely by rules | Yes, even endless | Yes, but uneven | Little | 5 or more, hard to predict |
| E. A real place from map data | Yes | Yes, where they exist | It is real, not designed | 5 or more |
| F. Move to a game engine | Yes | Yes | Yes | A new game |

### A. Bigger grid

The map grows from 6 × 6 blocks to about 27 × 27, with new kinds of blocks such as forest, desert and old town.

- **Pro:** nearly all code stays, including jobs, police and traffic.
- **Pro:** the first result comes quickly.
- **Con:** everything stays flat and square, so no mountains, serpentines, rivers or tunnels.
- **Con:** a desert with a crossing every 72 m does not feel like a desert.
- **Con:** houses must still be loaded and dropped while driving.

### B. Separate maps with a journey between

Each place is an island of its own. A ferry, a train or a long tunnel hides the loading.

- **Pro:** only one map is in memory, so speed and loading stay about as they are.
- **Pro:** each map can be built, tested and released alone, and a failed one can be left out.
- **Pro:** arriving somewhere new is an event.
- **Con:** no mountain on the horizon that one can simply drive to.
- **Con:** jobs, chases and races end at the edge of a map.
- **Con:** the maps still need hills and curved roads, so most of the hard work of C remains.

### C. Hand-drawn map, filled in by rules

We decide where the mountain, the lake and every main road are. Rules place trees, rocks, fields and houses around them. Only the surroundings of the car are built in detail; the distance is a simple version.

- **Pro:** everything on the wish list is possible in one world.
- **Pro:** good corners, views and jumps are put there on purpose.
- **Pro:** it continues what the game does now: a plan as data, everything drawn by code, no downloads.
- **Pro:** jobs can cross the island, such as a pizza to a mountain hut.
- **Con:** the foundations come first, and that release shows almost nothing new.
- **Con:** traffic, police, thief and route finding need new logic for free-form roads.
- **Con:** drawing 5.5 km² well takes many rounds of driving and correcting.

### D. World made entirely by rules

A starting number produces mountains, rivers, roads and towns without a drawn map.

- **Pro:** size costs almost nothing, and the world could be endless or new each time.
- **Pro:** discovering unknown land is a game in itself.
- **Con:** good roads are the hardest thing to calculate. Many would be dull, too steep or senseless.
- **Con:** places look alike and are hard to remember.
- **Con:** an error in a rule can appear anywhere, so testing is much harder.

### E. A real place from map data

Roads and houses come from OpenStreetMap and heights from public elevation data.

- **Pro:** real serpentines, real villages, and perhaps a place the player knows.
- **Pro:** nobody has to invent a road network.
- **Con:** real distances are long and mostly empty for a game.
- **Con:** the data has gaps: widths, bridge heights and tunnels need repair by hand.
- **Con:** desert, old city and mountains are rarely found within a few kilometres.
- **Con:** it adds a download, and the source must be credited in the game.

### F. Move to a game engine

The game is rebuilt in Godot or Unity, which bring tools for landscapes, loading and physics.

- **Pro:** landscape editor, simple distant versions and physics are already there.
- **Pro:** as an installed program, force feedback in the wheel becomes possible.
- **Con:** about 17,000 lines of working game are written again before anything is new.
- **Con:** in the browser the download is far bigger, or the game must be installed.
- **Con:** the wheel and gear stick support, already built, has to be done again.

## Foundations that C needs

Most of this work is needed for B, D and E as well, so it is not lost if we change our minds later.

| Part | Today | Needed |
| --- | --- | --- |
| Roads | Straight lines in a grid | Curves with a width and a height, joined in a network |
| Finding the way | At most one corner, no search | A real search through the network |
| Ground | One height per point, nearly flat | Hills with roads cut into them, and a second level for tunnels and bridges |
| Car | Feels no slope | Rolls downhill, climbs slower, leans on a sideways slope |
| Loading | Everything at the start | Squares around the car are built and dropped while driving, without a jerk |
| Distance | Haze hides everything after 680 m | Simple mountains and towns visible for 2 to 3 km |
| Traffic and people | 16 cars and 60 people in the whole city | The same number, always near the player |
| Map | The island in the corner | A map that moves along, a full-screen map, and quick travel |
| Saved games | Stars are known by their number | Old stars keep their numbers and places |

Building one block of the city takes about 23 ms, longer than one picture may take. That work has to move to the background or be cut into slices.

## What each landscape needs

Forest and desert are the easy ones once the foundations exist. Tunnels, rivers and the old city are the hard ones.

| Landscape | Land | What has to be made | Difficulty | What it adds to play |
| --- | --- | --- | --- | --- |
| Mountains with serpentines | 1.5 km² | Rock and snow surfaces, crash barriers, roads cut into slopes | Hard | Hairpins, hill climbs, big jumps |
| Forest | 1.0 km² | Many cheap trees, dirt tracks | Easy | Rally stages |
| Desert | 1.0 km² | Dunes, canyon, cacti, sand that slides | Easy | Top speed and jumps |
| Farmland and 3 villages | 0.9 km² | Fields, barns, churches, narrow roads | Medium | Deliveries, tractors in the way |
| New city | 0.4 km² | Taller towers, wide avenues, a motorway | Medium | Fast chases |
| Lake and river | 0.3 km² | Water at different heights, shores, bridges | Hard | Bridges, a ferry, ducks |
| Honk City | 0.3 km² | Nothing: it stays as it is | Easy | Home, garage, all present jobs |
| Old city | 0.15 km² | Crooked lanes, city wall, joined houses, cobbles | Hard | Tight, slow, skilful driving |
| Tunnels | Under the mountain | Second ground level, lamps, echo, darkness | Hard | Short cuts, sound, surprise at the exit |

## Order of the steps for C

Each step is a release that can be played.

1. **Foundations.** Free-form roads, route search, and loading while driving. Honk City must look and drive as before, which the existing recordings can check.
2. **First mountain.** Hills, a serpentine road, forest and a lake, joined to Honk City. Decide here whether to go on.
3. **Tunnel, river and bridges.** The second ground level.
4. **Villages and the old city.**
5. **Desert and the new city.**
6. **Life across the island.** Jobs between regions, full-screen map, quick travel, new stars and races.

## Risks

- **An empty world.** Twenty times the land with today's jobs and stars feels emptier, not bigger. Every region needs its own things to do from the day it opens.
- **Speed on the player's computer.** All times here come from the development computer. The player's computer has to be tried before step 2 is finished.
- **Jerks while loading.** At 200 km/h the car covers a 72 m block in 1.3 seconds, so new land must be ready early.
- **Hills change the driving.** The car has only been tuned for flat roads and ramps.

## Decisions to make

- [x] **Which way?** Suggested: C.
- [x] **20 times the land, or 20 times as wide?** Suggested: the land, 2.4 km across.
- [x] **Does Honk City stay unchanged?** Suggested: yes, so saved games, stars and races keep working.
- [x] **What comes first after the foundations?** Suggested: the mountain, because it tests the hardest new thing, driving on slopes. In the end all of it came at once.
- [ ] **Which computer must run it smoothly?** Open: the model and graphics card of the player's computer.
