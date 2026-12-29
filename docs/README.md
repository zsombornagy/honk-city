# How Honk City is built

For engineers who want to understand the code, change it, or build a bigger game on it.

| Read this | To find out |
|---|---|
| [architecture.md](architecture.md) | How the parts fit together: folders, start-up, one frame, who may talk to whom |
| [world.md](world.md) | How a map of 36 letters becomes a city with roads, houses, traffic and people |
| [island.md](island.md) | The big island around the city: a map drawn by hand and filled in by rules, and how it stays fast |
| [driving.md](driving.md) | Physics, gears, steering wheels, car bodies, crashes, cameras |
| [rules.md](rules.md) | Jobs, goals, police, the thief, and saved games |
| [testing.md](testing.md) | How we know that a change broke nothing, and which tool to use when |
| [extending.md](extending.md) | Recipes: a new job, car, building, block, prop, goal, button |
| [decisions.md](decisions.md) | Why it is built this way, what else was possible, and what each choice costs |
| [photos.md](photos.md) | What it looks like: every place, car and person at dawn, by day, in the evening and at night, each photo with a name to copy |
| [bigger-world.md](bigger-world.md) | How it was decided: six ways to a world 20 times bigger, with pros and cons, and what came of it |
| [future-plans.md](future-plans.md) | What could come next, and what was decided against |

New here? Read architecture.md, then the recipe in extending.md that is closest to what you want to do.

## Words used in the code

| Word | Meaning |
|---|---|
| Plan, layout | The city as plain data (`Layout`), without graphics |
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
| System | A class in `src/game` that looks after one part of the running game |
| Bench | The test bench: the only way for tools to reach into the running game |
