# Plans: what we have thought about already

[todo.md](todo.md) says what comes next, in one line each. Here is the rest: what players said, what was decided and why, how it could be built, and what is still open. So nobody has to remember it when its turn comes.
Whoever works on something reads its part first, and corrects it. When it is released its part goes away: then the reasons are in [decisions.md](decisions.md).

## A shop to look at (2.26.5)

**Said:** "just a lot of text on all these buttons … you need to select each option one by one to see how it looks like and what exactly it does."
**Decided:** the own car stays large on one side and wears a part as soon as one comes to it, with the mouse or the keys. Beside it only what gets better and worse. Buttons have a small picture of the own car with the part, a name and a price.
**How:** `tuningScreen` in `src/ui/tuningScreens.ts`. Pictures are painted one after the other by `Portraits`; what one looks at comes first, and small ones only when they are in sight, because each is a whole car.
**Open:** on a phone one taps, so there the page of the part stays. Perhaps one could buy directly beside the large picture.

## Into the deep (2.26.6)

**Said:** "you should go through water much farther than now but it should be much slower when you are deep in the water."
**Today:** the first 28 m from every shore are shallow (`SHALLOWS`, surface `ford`, one fixed resistance `WADES`). Behind that is `water`, and the rescue comes at once.
**Decided:** the depth counts. Up to the wheels it splashes, up to the doors the car crawls, and only over the roof comes the rescue. Cars for rough ground and those on stilts get further, so stilts are good for something.
**How:** the ground has to tell how deep it is (`waterLevel` minus `height`). The bed falls slowly for 60 to 90 m instead of 0.3 m for each metre. Resistance and grip by depth compared with the height of the car. Never so strong that somebody gets stuck: they must always be able to drive back.
**Mind:** the same in sea, lake, river and ponds; police and friends; bridges over shallow water; seaplanes land on it; the robots of the tests drive through fords.

## One place for all games (2.26.7)

**Said:** games with others should also be there for one alone against the computer, so they do not belong in a menu that is called multiplayer. The chase by the police is the same kind of thing. With four people perhaps only two want to play football. "We need a better UI/UX for choosing these."
**Idea:** not "alone" and "together" as two places, but one list of games. First the game, then who plays:

1. **What?** Large pictures: ball, derby, race, chase, tag, hide and seek, paint. Each says for how many it is, and whether it works alone.
2. **Who?** Everybody in the room has a tile. Those who want to play are in, the others go on driving around as before. Empty places can be filled by the computer.
3. **How?** Only what is special about this game, such as goals or lives. The usual values are chosen already, so the start is one press away.

**Alone:** ball and derby with cars of the computer, the chase as today. Race against cars of the computer would need drivers who know the courses; tag and hide and seek need some that run away and hide. They come later, and until then the list says "from two players".
**Some of them:** the question with yes and no exists already, and whoever says no does not play. What is missing: choosing before, two games at the same time in one room (today there is one referee with one state), and that those who do not play are not in the way in the stadium.
**How:** the referee (`src/rules/together.ts`) already runs on one computer. For one alone it has to run without a room. Ways in: the menu, and a ring in front of the stadium.
**Open:** may two games run at once, for example two play ball and two race? That is more work than all the rest. First step: one game, and everybody who does not play is free.

## Demolition derby (2.27.0)

**Decided:** up to eight cars, and the computer fills the empty places. Everybody against everybody in the stadium. Who breaks down is out, the last one who still drives has won. No repairs. After four minutes the best car wins. When only the computer is left it is over at once.
Hitting with the front costs less than being hit. To jump onto somebody's roof hurts them the most. Who is out looks on from the stand and throws tyres into the arena. Iron body and ram are good here, and one can agree on cars without tuning.
**Done:** the referee and its tests, on the branch `derby`.
**To do:** cars of the computer that go for the weakest or nearest one and get away when they are broken themselves; damage in the stadium while a derby runs (otherwise nothing breaks there); messages about the damage of the computer's cars; the stand and the tyres; the menu.
**Open:** one life or three? One with short rounds for now, both can be chosen. A repair kit to race for? Perhaps later.

## A clean workshop (2.27.1)

**Said:** "make sure all documentation is up to date and do a big refactor pass, maybe a big review of all the changes in the last 2 days, make sure everything is architected in a solid way that it would look really good as a portfolio piece too."
**When:** after the shop, the water, the games menu and the derby, because those still change much.
**Noticed already, to look at first:**

- `src/world/people.ts` does too much: walking, leaping, pairs, dogs, benches, photographs, and who gets a body with joints. Better: one file for where people are and what they decide, one for how that is shown, and one for each thing they do.
- `src/vehicles/extras.ts` has grown from stripes to engines, iron, tape and tyres. Better: one file for each kind of part, and one that puts them onto a car and cuts them up for a wreck.
- `src/game/game.ts` is more than a thousand lines: test drive, stadium and garage could be systems of their own.
- Three kinds of drivers: the traffic (`Driver`), police and bots (`RoadCar`) and the robots of the tests. The first two have a physics, pedals and a steering wheel each.
- `src/game/together/matchPlay.ts` asks in many places which game it is. Each game could be a thing of its own with the same few questions: that also makes the games menu and the derby easier, so perhaps this comes **before** them.
- The tools measure time in different ways; `together.mjs` waits in the time of the game, others by the clock.

**How:** small steps, each with all tests, no changes for players. First a review of the whole, then a list, then the work.

## Police with five levels (2.28.0)

**Wanted by players, and most of all together with others.** Stars for how much the police want somebody. Each level brings more: one car, several, road blocks, spikes, a helicopter with a light. One loses a level by hiding, and by a new paint or another car.
**Together:** one is chased and the others are the police with the same means, or all are chased together and help each other.
**Mind:** it stays friendly, nobody is hurt, and there are no weapons. Names and signs of other games are not used.
**Open:** what raises the level (speed, near misses, knocked lamps, hitting police cars)? Should it also be there without a chase, all the time, or only when somebody wants it?

## Drift points (2.29.0)

**Wanted, as a duel.** Points for the angle and the speed of a slide, more for a long chain, lost in a crash. `slip` of `CarPhysics` is the measure; spinning wheels do not count. Together: who has more in two minutes, or whoever drifts a marked bend better. Hard tyres ("bath soap") are made for it.

## Shops worth looking into (2.30.0), beautiful or fast (2.30.1), the goods train (2.31.0)

**Shops:** they look empty or alike from near by. Each kind gets a window of its own; the pizzeria and the towers are the ones that were named. `rooms.ts` draws rooms without shapes, so more of them cost little.
**Beautiful or fast:** one choice in the settings for slow computers, and one that looks by itself. What costs the most has to be measured on the old laptop first, never guessed.
**Goods train:** one couples waggons and brings them to a place. The train, the rails and the signals exist.

## Later: more life in the city

Bus stops with people who wait; zebras that people cross, looking first, and cars that wait for them (then traffic has to know about people on foot); cars that go around somebody who stands in the way, park, and somebody gets out; people who run from a car that slides and help each other up.
People are in `src/world/people.ts`, their poses in `src/graphics/people/pose.ts`. Everybody near by has joints, at most 24.
