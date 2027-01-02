# How Honk City is built

For engineers who want to understand the code, change it, or build a bigger game on it.

| Read this | To find out |
|---|---|
| [playing.md](playing.md) | How to play: every control, and everything there is to do |
| [architecture.md](architecture.md) | How the parts fit together: folders, start-up, one frame, who may talk to whom |
| [world.md](world.md) | How a map of 36 letters becomes a city with roads, houses, traffic and people |
| [island.md](island.md) | The big island around the city: a map drawn by hand and filled in by rules, and how it stays fast |
| [maps.md](maps.md) | Real villages as maps: how a file is made, opened and turned into a world |
| [loading.md](loading.md) | What happens while the game loads: in which order, what waits for what, where the time goes |
| [rendering.md](rendering.md) | One street taken apart: shapes, light, shadows, the photo lab, and what each of them costs |
| [controls.md](controls.md) | Keys, controllers, phones and wheels together, and how all of them move through menus |
| [steering-wheel.md](steering-wheel.md) | A steering wheel, from the numbers of the browser to the tyres, and why learning a pedal is hard |
| [driving.md](driving.md) | Physics, gears, car bodies, crashes, cameras, sound |
| [smooth-frames.md](smooth-frames.md) | Why even frames matter more than many, and how the game keeps them even |
| [together.md](together.md) | Several computers in one city: who talks to whom, who owns what, and the games |
| [together-decisions.md](together-decisions.md) | Every decision behind playing together, with what else was possible |
| [rules.md](rules.md) | Jobs, goals, police, the thief, and saved games |
| [surprises.md](surprises.md) | **Spoilers!** What is hidden in the world, and how to hide more |
| [code-map.md](code-map.md) | Every source file and what it is for |
| [working.md](working.md) | Setting up, what the owner wants, and how a day of work and a release go. For whoever continues, also for Claude Code |
| [testing.md](testing.md) | How we know that a change broke nothing: what every test watches, and how the tests are made |
| [tools.md](tools.md) | The robots, cameras and recorders that Claude Code built for itself: why, how they work, and what they cannot see |
| [extending.md](extending.md) | Recipes: a new job, car, building, block, prop, goal, button |
| [decisions.md](decisions.md) | Why it is built this way, what else was possible, and what each choice costs |
| [photos.md](photos.md) | What it looks like: every place, car and person at dawn, by day, in the evening and at night, each photo with a name to copy |
| [screens.md](screens.md) | Every menu, and what stands on the picture while driving, on a computer and on a phone |
| [bigger-world.md](bigger-world.md) | How it was decided: six ways to a world 20 times bigger, with pros and cons, and what came of it |
| [todo.md](todo.md) | What is being worked on, in which order |
| [plans.md](plans.md) | What was said and decided about everything that is on the list: to be read before one begins with it |
| [future-plans.md](future-plans.md) | What could come next, and what was decided against |

Everything here is kept up to date with the code; [extending.md](extending.md#done-means) says how.

New here? Read architecture.md, then the recipe in extending.md that is closest to what you want to do.

## Words used in the code

| Word | Meaning |
|---|---|
| Plan, layout | The city as plain data (`Layout`), without graphics |
| Place | A real village that was opened from a map file, instead of Honk City with its island |
| Land | The big island: heights and what the ground is made of |
| Way, node | A road outside of the city, and a place where such roads meet |
| Block | One of the 6 × 6 squares between the roads |
| Crossing | Where two roads meet, written as the numbers of the roads: `[2, 3]` |
| Spot | A place at the side of the road where a car stops, with an address |
| Start point | A glowing ring where a job begins, or the garage |
| Job definition | What is special about one kind of job: its stops, pay and words |
| Job | One round of such a job, with its clock and score |
| Stop, task | A place in a job, and what to do there: deliver, pick up, ram… |
| Obstacle, collider | Something that does not move: a house, a tree |
| Prop | Something in the street that can be knocked over |
| Catalog | The list of cars |
| Room, referee | Computers that play together, and the one that opened the room |
| Leader | The computer that drives the traffic for everybody at the moment |
| System | A class in `src/game` that looks after one part of the running game |
| Bench | The test bench: how tools reach into the running game |
