# How a picture is made

One street of the city, taken apart. All pictures here show the same moment from the same place, and `npm run layers` takes them again. The files behind it are `src/game/stage.ts` (light, shadows, camera),
`src/graphics/picture.ts` (the photo lab) and `src/graphics/shaders.ts` (the only door into the shaders of Three.js). More about each of them is in [world.md](world.md#light-and-air).

<img src="images/layers/done.jpg" alt="A street beside a lake in the evening sun, as the player sees it" width="820">

```mermaid
flowchart LR
  subgraph before [Before]
    SUN["picture of the sun<br>4096 × 4096, only distances"]
    LAMPS["map of the lamps<br>only when it is dark"]
    MIRROR["picture of the mirror<br>only seen from inside"]
  end
  subgraph scene [The scene]
    DRAW["every part of the world:<br>colour × light, then the air<br>brighter than a screen can show"]
  end
  subgraph lab [The photo lab: picture.ts]
    CORNERS["dark corners<br>from the distances, half size"]
    GLOW["glow<br>four smaller and smaller pictures"]
    DEVELOP["develop<br>colours that fit a screen"]
  end
  SUN & LAMPS & MIRROR --> DRAW
  DRAW --> CORNERS & GLOW & DEVELOP
  CORNERS & GLOW --> DEVELOP --> SCREEN["screen"]
```

## Part by part

| | |
|---|---|
| <img src="images/layers/ground.jpg" alt="Only ground, roads and water" width="420"> | <img src="images/layers/houses.jpg" alt="Ground and houses" width="420"> |
| **The ground.** Land, roads, paving and water. The ground of the island is a grid that gets coarser with the distance; lines on the road are thin shapes a few millimetres above it | **Houses.** One block is a handful of meshes, one for each kind of surface, with all its houses in it. Far towns are simple shapes |
| <img src="images/layers/green.jpg" alt="Trees, bushes and grass are added" width="420"> | <img src="images/layers/life.jpg" alt="Cars, people and things are added" width="420"> |
| **Plants.** One tree is drawn many times over, each time a little different. From far away it is a photo of itself. Blades of grass follow the camera | **Life.** Cars, people, lamps, benches, birds. What moves has to be a thing of its own, so this is where most of the draw calls come from |

There are no model files behind any of this. Cars grow from [a few curves](driving.md), houses from [a plan](world.md), and surfaces are painted while the game [loads](loading.md).

## Light by light

| | |
|---|---|
| <img src="images/layers/wire.jpg" alt="The street as a net of triangles" width="420"> | <img src="images/layers/colour.jpg" alt="Flat colours without any light" width="420"> |
| **Triangles.** Most of them are where one looks closely: on cars, window frames and leaves | **Colours.** Bricks, planks and tiles are painted as colour, height and how shiny they are, all at once. Without light only the colour is left, and everything looks like paper |
| <img src="images/layers/sun.jpg" alt="Only sunlight, without shadows" width="420"> | <img src="images/layers/shadows.jpg" alt="Sunlight with shadows" width="420"> |
| **The sun.** The painted heights catch the light now. But it shines through the trees, and nothing seems to stand on the ground | **Its shadows.** Every point asks the picture of the sun: are you the first thing that it sees here? |
| <img src="images/layers/sky.jpg" alt="The light of the sky fills the shadows" width="420"> | <img src="images/layers/air.jpg" alt="With haze and the sky itself" width="420"> |
| **The sky** gives light from above, bluish, and from below a little of the colour of the ground. And what is shiny mirrors it | **The air.** What is far away fades into the haze, which is warmer towards the sun. Behind everything come clouds, the sun and some islands |

The picture of the sun is taken first. It looks down along the light and keeps no colours, only how far away everything is:

<img src="images/layers/shadowmap.jpg" alt="Roofs, trees and cars seen along the sunlight, as distances" width="420">

It covers a square of 190 m in front of the camera. That square moves with the car in whole pixels, or the edges of all shadows would crawl.

## The photo lab

The scene is not drawn onto the screen but into a picture that can hold much more light than a screen can show: a lamp in the sun is ten times as bright as white paper. What happens to it then is like the work of a photo lab.

| | |
|---|---|
| <img src="images/layers/depth.jpg" alt="Near things are light, far ones dark" width="420"> | <img src="images/layers/corners.jpg" alt="Edges, gaps and the ground below the car are dark" width="420"> |
| **How far away** every point is, comes along for free: it is needed anyway, so that near things hide far ones | **Dark corners.** From the distances alone one can tell where two walls meet or where something stands on the ground. Less of the sky reaches there. Twelve questions for each point, at half the size, then smoothed |
| <img src="images/layers/glow.jpg" alt="Only the brightest spots, blurred" width="420"> | <img src="images/layers/air.jpg" alt="The scene before it is developed" width="420"> |
| **Glow.** Only what is brighter than white. It is made smaller four times and then added up again, and so it spreads | **The scene as it came**, before the lab |
| <img src="images/layers/done.jpg" alt="The finished picture" width="420"> | |
| **Developed.** Corners darker, glow added, a little more contrast, warm light and cool shadows, darker towards the edges. And all of it squeezed into what a screen can show | |

## At night

Lamps would be the most expensive thing of all: normally every point of the picture has to ask every lamp. In a town with hundreds of them nothing would move any more. So their light is painted into a **map of the ground**, seen from above, and every
point only looks up its own place. A second map remembers where the light comes from, so that walls and cars are lit from the right side.

| | |
|---|---|
| <img src="images/layers/night_dark.jpg" alt="The street at night in moonlight" width="420"> | <img src="images/layers/night_done.jpg" alt="The same street with its lamps" width="420"> |
| **Moonlight.** Windows light up by themselves | **With the lamps** |

<img src="images/layers/night_map.jpg" alt="Street lamps and shops of the whole city as spots of light, seen from above" width="420">

## What is heavy

`npm run layers -- costs` measures the picture above. Here the processor did the work of a graphics card, in 960 × 540 points, so only the shares say something, and a real card shares its time out a little
differently. One picture had 747 draw calls and 3.7 million triangles, those of the shadows included.

| Step | Share of the time |
|---|---|
| The scene itself | 87% |
| The picture of the sun, for the shadows | 9% |
| Dark corners | 4% |
| Glow | below 1% |
| Developing | below 1% |

And so much faster is the picture without one part of the world and its shadows. The numbers add up to more than 100%, because what stands behind a house costs little, and appears when the house is gone:

| Part | Saves | Draw calls | Triangles |
|---|---|---|---|
| Trees, bushes, grass | 38% | 45 | 811,000 |
| Houses | 27% | 279 | 1,284,000 |
| Ground, roads, water | 27% | 141 | 416,000 |
| Cars | 13% | 158 | 385,000 |
| People and things | 13% | 82 | 680,000 |

- **Plants are the heaviest part** with the fewest draw calls. Leaves and blades of grass have holes, so many of them lie behind each other at the same place, and each has to be asked.
- **Houses have the most triangles.** They are cheap all the same, because one wall covers everything behind it.
- **The photo lab is cheap here, but not on a real card.** There the dark corners cost the most of all single things, because every point asks twelve others. So they are the first thing that goes when a computer is too slow
  (`looksFor` in `src/core/quality.ts`), and only then the picture gets fewer points.

What a picture costs on a real graphics card, in milliseconds and in seventeen places, is measured by `npm run frames`: see [smooth-frames.md](smooth-frames.md#what-one-picture-costs).
