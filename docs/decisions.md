# Decisions

What was decided, why, what else was possible, and what it costs. If you want to change one of them, read its price
first: maybe it has become too high.

## 1. A web page, not an installed game

**Why.** It has to start on any computer with one click and update by itself. The one doubt was the steering wheel, and
browsers can read one with the Gamepad API.
**Instead of** Unity, Godot or a native program.
**Costs.** No force feedback. Wheels have to be set up once by hand. Chrome or Edge work best. Sound only after a click.

## 2. Three.js and no game engine

**Why.** The game needs drawing, not a scene editor or a physics world. Plain TypeScript can be read, tested and changed
by people and by AI tools without a special program.
**Costs.** Collisions, particles and cameras are our own code. They are small because they only do what this game needs.

## 3. Our own arcade physics

**Why.** A car that is fun with a wheel *and* with arrow keys needs tuning by feel. In about 160 lines every number can be
found and changed. A rigid body library gives realistic behaviour that is hard to make friendly.
**Costs.** No stacked objects, no rolling over, no loops. The car always lands on its wheels, which suits this game.

## 4. Physics in fixed steps

`PlayerCar` moves the car in steps of 1/120 s, whatever the frame rate is.
**Why.** The same drive on a slow and on a fast computer, no driving through walls at 20 frames a second, and repeatable
tests.
**Costs.** Several steps per frame. They are cheap. A picture falls between two steps, so `PlayerCar.atThisMoment`
moves the car on by the rest of the time while it is drawn. Without that it jumps too far in one picture and not far
enough in the next.

## 5. The city is data first

`src/world/plan` describes the city without graphics; everything else reads that.
**Why.** Jobs, traffic, the map and the houses can never disagree about where something is. The plan can be tested in
milliseconds: is every address on a road, does every star lie on land?
**Instead of** objects in the 3D scene that also hold the rules.
**Costs.** Two descriptions of a building, one for size and one for looks.

## 6. No model and picture files

Cars, houses, people and surfaces are made in code.
**Why.** There is one style, any size of detail, nothing to license, and a download of about 220 kB for the code. A change
to all windows is a change of one function.
**Costs.** An artist cannot open a car in Blender. Loading needs a second or two of work, hence the loading screen. For
organic shapes, such as animals, model files would be the better choice; nothing stands in the way of adding a loader.

## 7. Definitions instead of cases

Jobs, cars, buildings, blocks, props and goals are objects in a list. The code that uses them asks for **properties**, never
for a name.
**Why.** A new job used to mean changes all over one big class. Now it is one file and one line.
`Record<Kind, Definition>` makes TypeScript complain about whatever is missing.
**Costs.** A property such as `chasesThief` is used by one job only. That is accepted: it still says *what* happens instead
of *who* does it.

## 8. Systems with a small context, not an entity component system

**Why.** There is one player and a few dozen moving things. Classes with names from the game are easier to read than
components and queries, and there is no speed problem to solve.
**Costs.** The order of the updates is written by hand in `Game.updateGame`. With thousands of moving things, or many
combinations of abilities, look at an entity component system again.

## 9. Layers that are checked by a test

**Why.** A drawing of an architecture is out of date after a month. A test is not. The strict line of folders keeps the rules
free of graphics, and that keeps the tests fast.
**Costs.** Now and then something has to move down a layer before it can be used in two places. That is the point.

## 10. No framework for the interface

The displays use normal HTML elements, made by a small helper (`src/ui/dom.ts`), and a canvas for the map and
the gauges.
**Why.** A handful of screens and a few chips. The HUD changes in every frame and writes only what is different.
**Costs.** Lists are drawn again by hand after a change. With twenty screens, use a small framework.

## 11. Menus get a host, not the game

`Screens` only knows `ScreenHost`: a dozen functions such as `play`, `tasks` and `honk`.
**Why.** It is written down what menus can do, and `ui` stays below `game`.

## 12. The game stops completely in a menu

**Why.** It should be possible to leave it open for days without a warm lap or an empty battery.
**Instead of** drawing slowly, or drawing a blurred moving picture.
**Costs.** Whatever changes while resting has to ask for a new picture (`drawStill`). Wheels send no events, so they are
asked ten times a second.

## 13. Nothing can be lost

Nobody gets hurt, running out of time only costs the tip, a wreck is repaired for free with one button, and a fine is never
more than the player has.
**Why.** It is a game for small and big drivers, and trying things out should always be worth it.
**In the code** this means: no "game over" state anywhere. Every job ends in `JobDirector.end()`.

## 14. Saves with versions, on this computer only

**Why.** Progress matters to players more than anything else in this repository. No account, no server and no personal data.
Playing together changes nothing about that: everybody keeps their own save ([46](#46-everybody-drives-their-own-car-and-one-computer-drives-the-rest)).
**Costs.** Progress does not follow to another computer, and clearing the browser deletes it.

## 15. The news and the version are one list

`RELEASES` in `src/rules/releases.ts` is what players read *and* the version of the game.
**Why.** A separate changelog is forgotten. Here a release without news is not possible.
**Instead of** a number from the build or from git, which means nothing to a player.
**Costs.** Somebody has to write two friendly sentences. `package.json` repeats the number; a test compares them.

## 16. Tools go through one test bench

**Why.** The tools used to read private fields of the game. Every rename broke them, so nobody wanted to rename anything.
**Costs.** A new thing to test may need a new line in `testBench.ts`.
**Later.** Tools reached past the bench all the same, and the big tidying broke six of them while every unit test was green. Forbidding it would have meant a method for every small question. Now they may use `bench.game`, and
`tests/tools.test.ts` lets TypeScript read the tools, so a rename that breaks one is known within a second.

## 17. Recordings as the proof for a refactor

**Why.** Unit tests check what somebody thought of. The big refactor moved nearly every line, so it needed a net that notices
*anything*. It paid off at once: a rewritten system showed distances
that were a quarter of a second old, which no unit test looked at.
**Costs.** Work to make the game repeatable, and recordings that are only valid on one computer.

## 18. Browser tests run on the developer's computer

**Why.** The machines of GitHub Actions have no graphics card. Drawing in software makes these tests slow and unreliable, and
an unreliable test is soon ignored.
**Costs.** Somebody can forget them. The list "before a push" is in [testing.md](testing.md#before-a-push).

## 19. Private code, public game

GitHub Actions publishes only `dist/` to GitHub Pages.
**Why.** The game can be shown and played by everybody while the code stays private.
**Costs.** Players cannot see the code behind a bug. The names in the build are shortened, so error reports are hard to read.

## 20. The engine is calculated, not recorded

**Why.** The first version stretched one recording over four times its pitch and hid a buzzer under it. A measurement showed that the
free recordings are almost only a hum below 80 Hz, which small speakers cannot play. A model has every
engine speed, answers to the gas pedal, gives each car a voice from nine numbers, and can cough when it is damaged.
**Instead of** many recordings at fixed speeds that fade into each other: good ones cost money, 25 cars would be a big
download, and damage would need more of them.
**Costs.** Tuning by ear and by looking at spectra. Without audio worklets the engine is silent.

## 21. A wreck is another car, not a changed one

After a crash the car is shown by a `Wreck` with shapes of its own.
**Why.** Whole cars stay as cheap as before: shared shapes, few draw calls. A repair cannot forget anything, because the
original was never touched.
**Instead of** building all cars from loose pieces, or a physics library for the pieces that fly around.
**Costs.** Some 40 more draw calls for a crashed car, and pieces that do not hit each other.

## 22. Light, not only shapes

Warm sun, haze, soft dark corners and glow, instead of only more details on every model.
**Why.** Light changes everything on the screen at once and costs the same however big the city gets. More triangles only help
what is close.
At first it was one fixed afternoon. Decision 24 let the day pass.
**Costs.** The picture is drawn into a buffer first, about 2 to 3 ms for each frame. Slow computers do without the dark
corners. Our own shader parts depend on the version of Three.js.

## 23. Tricks for things nobody can reach

Rooms are painted by a shader, grass exists only around the eye, clouds and islands are drawn once.
**Why.** A driver passes a window in half a second. It has to look right, not be right.
**Costs.** None of these can become part of the game: nobody will ever walk into such a room.

## 24. A day that passes, with lamps in a map

Five rows of colours for the height of the sun, and all lamps of the town painted into a map of the ground.
**Why.** The same streets look new four times. A table can be tuned by eye and tested by numbers: no jump at midnight, no
moon while the sun shines. The map costs the same for one lamp and for three hundred, and measured there is no
difference between a frame by day and by night.
**Instead of** a physical model of the air, which is right but hard to steer, and of lamps of Three.js, which would
have been affordable for perhaps ten of them.
**Costs.** Lamps throw no shadows and shine through walls. Only the light that comes most strongly at a place decides the
direction. A long bridge over a road would need a second map.

## 25. Photos with names instead of descriptions

`npm run photos` takes over 1,100 small photos and writes [photos.md](photos.md), where each has a name to copy.
**Why.** "The third house looks odd in the evening" is hard to find, `house_c_evening` is not. After a change git shows
which photos are different, also where nobody expected it.
**Instead of** a test that fails when a picture changes: most changes of pictures are wanted, and graphics cards round differently.
**Later** the menus got an album of their own, [screens.md](screens.md), in the sizes of a computer and a phone. On its first day it showed six
places where boxes lay on each other or where a phone talked about a key.
**Costs.** About 45 MB in the repository, and more with each change of the light, because then all photos are new. If that
becomes too much, take the photos before a release only.

## 26. A bigger world drawn by hand and filled in by rules

One map in numbers (`src/world/plan/island/drawing.ts`), from which the land, roads, towns and forests follow.
**Why.** Good bends, views and jumps are put there on purpose, but nobody has to place 16,000 trees.
**Instead of** five other ways, compared in [bigger-world.md](bigger-world.md).
**Costs.** Moving one number can move a tree or a stone somewhere else. Tests that drive along every road catch what matters.

## 27. The old city stays an island

Honk City keeps its grid, its beaches and its sea, and bridges lead to the new land.
**Why.** Saved games, medals and stars stay right, and a test can prove that nothing in it changed.
**Instead of** melting it into the new land, or building it again with free roads.
**Costs.** Two kinds of roads and two kinds of traffic. `route()` and `Driver` hide most of the difference.

## 28. The wheels feel the triangles that are drawn

**Why.** The usual way, a smooth formula for the physics and triangles for the eye, makes cars sink into hills or hover.
**Costs.** The land has corners every 4 m, and at high speed one can feel them a little. The car smooths that.

## 29. Even frames before many frames

`Pace` aims at about 60 pictures a second in an even rhythm: every second one of a 144 Hz screen, for example. When
pictures come late, each one stays a moment longer, if that is still 45 a second. Otherwise the picture gets simpler, and
only when nothing is left to give up and a fifth of the pictures is late, the rhythm slows down to 30.
**Why.** 45 pictures a second that take turns between one and two moments of the screen look worse than 30 even ones. A
fast screen does not need more either: the computer stays cooler and quieter.
**Instead of** drawing as many as possible, which is what a browser does when nobody asks for anything else.
**Costs.** On a fast computer with a 144 Hz screen one sees 72 pictures a second, not 144. A faster rhythm and a more beautiful picture can only be found by trying, and a try that fails is a second of late pictures.

## 30. The police see late

Close to the player, an officer follows what the player did a moment ago, and has a new idea every few seconds: watch from
behind, push, drive beside, cut in (`PoliceCar.chase`).
**Why.** Before, each car aimed at a point beside the player at the speed of the player. That is so exact that it looked
like a rod between the cars.
**Costs.** They miss a bend now and then, which is part of the fun.
**Later:** being close has to lead to something. See [39](#39-the-police-catch-a-car-that-drives).

## 31. The game stops when its window is not in front

**Why.** A browser is not told that the time for today is over, that somebody locked the computer, or that a call came in.
But all of these take the focus away from the game, or stop it for some seconds, and it can see that.
**Costs.** Looking something up in a second window stops the game as well.

## 32. Surprises that are not announced

Some things in the world have no job, no pin and no goal. The news of a version may say that there are surprises, never
which ones. The menu speaks of them after the first one is found, and does not say how many are missing.
**Why.** Everything else in the game tells the player where to go. Finding something that nobody mentioned feels different, and
it gives a reason to leave the road.
**Instead of** a list with a counter, which would turn them into one more task.
**Costs.** Many players will miss most of them. And the documents have to warn before they tell: the details are only in
[surprises.md](surprises.md).

## 33. Real places as files that the player opens

`npm run map` makes a file from OpenStreetMap, and the menu opens it. See [maps.md](maps.md).
**Why.** Driving in one's own street is fun, but a public map of it says where somebody lives. A file stays with those who
made it. And anybody can have a map without a new version of the game.
**Instead of** maps that are part of the site, or a game that fetches any place by itself. That would need a server of
others for every player, and hide the mistakes of a map until somebody drives into them.
**Costs.** Somebody has to run a command and carry a file to the other computer. Each browser has to open it once.

## 34. Another map loads the page again

`main.ts` chooses the map, and only then loads the files that plan the world.
**Why.** The plan is made of constants (`NETWORK`, `PLACES`, `land`) that dozens of files import. They stay simple
constants, Honk City stays the same to the last digit, and nothing of the old map can be left over in memory.
**Instead of** a world that is handed to every function. That is cleaner on paper and would have changed almost every file.
**Costs.** Some seconds of loading. Asking for the world too early is a mistake that only shows when the game runs, so
`choosePlace` throws an error then.

## 35. Houses of real places are invented

Place, size and direction are real, walls and colours are not.
**Why.** The data has no more than that. And nobody asked the people who live there.
**Costs.** Those who live there look for their own house by its place and not by its colour.

## 36. The garage paints its own pictures of the cars

`src/game/portraits.ts` draws each car once with the graphics card of the game and turns the result into a small picture.
**Why.** With twenty-five cars a name and a joke are not enough to choose. The pictures are always right: a new car has one without
any work, and it changes with the paint.
**Instead of** picture files, which somebody has to make again after every change, or cars that turn in the menu, which would
keep the graphics card busy while the game rests.
**Costs.** The pictures appear one after the other when the garage opens for the first time, in one or two seconds together. Whoever
drives out earlier gets the rest next time: painting would make the driving stutter.

## 37. The chase from the menu uses the same police

**No longer true:** since version 2.17.1 it is the only chase there is. See [48](#48-the-police-come-only-when-somebody-asks-for-them).

## 38. The way lies on the road

Arrows on the lane (`src/world/plan/trail.ts` says where, `src/effects/roadArrows.ts` draws them), and rings on the ground. The beam of
light over a ring hangs in the sky: it begins 17 m over the road and ends at 78 m. It is there to find the ring from far away. Whoever is near sees
the ring itself, and a beam down to the road would only stand in the picture.
Something that moves, like the thief, has no beam, and its sign is right over its roof. All other pictures are painted in the ring, see [51](#51-what-belongs-to-the-road-is-drawn-on-the-road).
**Why.** A big arrow in front of the sky and walls of coloured light around each ring hid the best part of the picture. On the
road the arrows say more: in which lane, how far to the corner, and where to turn around.
**How.** They are nailed to the road. `Guide` is the right lane as a line, and where an arrow lies depends only on its distance from the
end of that line, never on the car. `Wayfinder` keeps a way until the car is 13 m beside it or another one is 12 m shorter, because
two ways of the same length would take turns. New arrows then stay for 2.5 seconds at least, however the car turns, because somebody who
drives around for fun saw them switch there and back; a new target gets its arrows at once. `RoadArrows` lets the old ones fade out before the
new ones appear, and both are half see-through: the road is what one looks at. Only a car that looks the wrong way gets arrows of its own: a curve back into the lane, laid
once and again after 16 m. When the target itself moves, as the thief does, the counting moves along.
The first version laid the arrows anew from the car in every frame. That was right in every frame, and flickered as soon as somebody
did not follow them exactly.
**Instead of** a smaller arrow in the sky, or a line along the whole way, which would be the map once more.
**Costs.** A hill, a wall or another car can hide them. The round map always shows the way as well.
**A choice since 2.22.5, and off at first** (`roadArrows` in the save, "Arrows on the road" in the settings). Whoever knows the city finds them in the way of the picture, and the red line on the round map
says the same. So no text may speak of arrows on the road as if everybody had them.

## 39. The police catch a car that drives

It is enough to have police cars at the bumper for some seconds, two at least. Before, only a car that stood still was caught.
**Why.** Nobody stops. So the police came, touched the car, flew off as from a rubber wall and came again, until a minute had
passed. It looked broken, and it was: there was no way for them to win.
**Instead of** police that block the road, or push so hard that the car spins. That is how it is done in films, and with a wheel in the hands of
a child it is only annoying.
**Costs.** A slow car on a straight road is caught. It has to use the corners, where the officers react late.

## 40. Trees and fences do not stop a car

A car knocks away stones and guard rails (`src/world/looseThings.ts`), without damage and with nearly all of its speed. A tree falls over and stays
lying for some seconds. It costs a little speed and does a little damage, but trees alone never break a car (`TREE` in `playerCar.ts`).
Up to version 2.17.1 trees flew away like everything else, and that looked as if they were made of paper.
Every car climbs every hill. Houses, bridges and the tunnel are still solid.
**Why.** The players are children who want to drive up the mountain and smash cacti on the way. Being thrown back by a small stone,
or stuck at a fence that one hardly sees, was the most annoying part of the game. Only one kind of car could climb, and the police
climbed better than all of them, which felt unfair.
**Instead of** rolling over low things with big wheels only. It was built and thrown away: it needs a height for each
thing, and a small car would still be stuck.
**Costs.** A guard rail no longer saves anybody from falling down. A fall does no harm, and the button *back to the road* helps.

## 41. The plane flies like a car, and the car stays the player

**Half of it is no longer true:** since 2.23.0 planes fly like planes, see [54](#54-planes-fly-like-planes). That the car stays the player still is.

A plane is a `Ride`: it moves, and `player.physics` is told where it is. Gas is up and brake is down.
**Why.** The players have a steering wheel and pedals, and many are children. A real plane needs a stick, a rudder, a throttle and
an hour of patience, and it falls down when one of them is wrong. Here everybody flies at the first try. For the code: forty
places ask `player.physics` where the player is. If the plane were a second player, all of them would have to ask twice, and each
new one could forget it.
**Instead of** lift, drag and stalls. Also instead of a plane as one more car in the garage: then somebody could buy it and stand in a
street with it, and all rules for cars would need an exception.
**Costs.** `player.physics` is a car that does not drive while somebody flies, so whatever is about *cars* (jumps, gears, damage, police) must
look at `player.ride`. The train is the second `Ride`, and needed no change there.

## 42. Honk City is still a square inside

The coast looks grown, with headlands and bays, but it is the old square with round corners plus a sum of soft bumps.
**Why.** Ramps, pins, trees, stars and three bridges were placed for the old coast, and saved games know the stars. A coast that only grows
outwards leaves every one of them where it is. A formula can also be asked anywhere, 120 times a second for each car, and it gives the
distance to the water, which the foam, the beach and the rocks need as well.
**Instead of** a hand-drawn line like the one of the big island. That is more freedom, but it needs a chart that is worked out before the game
starts, and every place on the beach would have to be checked and moved.
**Costs.** The distance is only exact near the water. The streets inside are still a grid, on purpose: children learn their way
around quickly.

## 43. Things dissolve in dots

What is only drawn nearby disappears in a pattern of dots over a stretch of the way ([world.md](world.md#near-and-far)).
**Why.** Children who played saw houses, trees and bushes pop in and out all the time. A measurement agreed: from one frame to the next, whole
squares of the picture changed at once.
**Instead of** half transparent things. Those have to be drawn from back to front, throw no proper shadow and show their own inside;
a forest of them is slow and wrong. Also instead of drawing everything further away: the edge would be further away, but still an edge, and
the computer of a player is five years old. Skyscrapers are the exception. There are few of them, and a simple shape could never hide
behind the real one against the sky.
**Costs.** Looking closely one can see the dots. Within the stretch two versions of a tree are drawn. The ground has to know its own coarse
shape, four more numbers for each corner.

## 44. The menu has two floors

*Break time* has only what somebody wants in the middle of a game, as big tiles. What is set once and then forgotten is behind *Settings*
(how it looks and sounds) and *Controls* (what somebody holds in the hands).
**Why.** The menu had grown to fifteen buttons, seven rows of settings and three paragraphs about keys. Players no longer found the map in it.
**The rule for something new:** is it wanted while playing? A tile, and at most eight of them. Is it about how the game looks or sounds?
*Settings*. Is it about a device? *Controls*. Does it lead to a place? The map.
**Instead of** tabs: with a wheel or a controller somebody can only go forwards and back, and a tab is one more direction.
**Costs.** Changing the view from the menu takes two more steps. There is a button for it.

## 45. The train is always somewhere, and it comes when it is called

The Kettle Express drives around the island all the time, with a driver of its own. Somebody who stops in the ring of a station finds it
standing there at once.
**Why.** A railway without a train is a strange road that nobody can use. With one there are barriers that close, a whistle behind the hill, and
something to race against. But a round takes minutes, and nobody who wants to drive a train wants to wait for one.
**The rails are a line with a length**, not a road for a very long car. One number says where the train is. So it cannot derail, a coach cannot get
lost, and a test can drive the whole line in a moment.
**Instead of** a train that exists only while somebody drives it: simpler, but then the rails and the barriers would be dead. Also instead of points,
a second line and a timetable. That is a different game, and one can build it on top of this one.
**Costs.** The train jumps to the station when somebody gets in. The screen is dark at that moment, but whoever has just seen it drive away may
wonder. It is solid and it moves, so every car has to ask for it (`Colliders.moving`). It never runs into the player: the driver
brakes in time, or it would push a car in front of it for kilometres.

## 46. Everybody drives their own car, and one computer drives the rest

When several computers play together, each one calculates its own car and tells the others where it is. Traffic, train and time of
day belong to one computer at a time ([together.md](together.md), with all smaller decisions in [together-decisions.md](together-decisions.md)).
**Why.** A steering wheel that answers a moment too late feels broken. This way nobody ever waits for the network. A wrong guess about
somebody else's car is small and fades away.
**Instead of** the same calculation on every computer, with only the keys being sent (lockstep, or rollback as in Photon Quantum). There every
computer needs exactly the same numbers, so all physics, chance and island would have to be written again with fixed-point numbers, and one forgotten
`Math.random` would tear the worlds apart. Also instead of one computer that calculates all cars: then three of four drive with a delay.
**Costs.** When two cars touch, each computer sees it a moment earlier or later. And one could cheat, by claiming to be somewhere
else. These are people in the same living room.

## 47. A free server introduces, and nobody else helps

PeerJS brings two browsers together. Helpers that lead through the internet are switched off.
**Why.** Browsers cannot find each other in a network by themselves. A server of our own would cost money and somebody who looks after it.
Without helpers from outside a room only opens to the same home, so four digits are enough, and they can be typed with the
buttons of a steering wheel.
**Instead of** a program that one computer in the house has to start. It would need no internet, but a page from the web may not
talk to it without certificates.
**Costs.** Without internet nobody can open a room. If the server of PeerJS disappears, one line in `src/link/peer.ts` has to name another one.

## 48. The police come only when somebody asks for them

There is no speed limit. A chase begins in the menu, with a time that the player chooses.
**Why.** Up to version 2.17.0 more than 90 km/h in town brought the police. That is a joke that works a few times. But nearly every car is faster, the
streets are long and straight, and driving fast is what people want here, so somebody was after them nearly all the time, also in the middle of
something else. A chase is fun for somebody who has decided to be chased.
**Instead of** a switch in the settings, a higher limit or a longer pause between two chases. Each of them keeps two kinds of chase with different rules
alive, and the second one was the reason for most special cases in `Police`: fines, a sign, a bar of its own, and jobs that may drive fast.
**Costs.** The city lost a surprise. Whoever never opens the menu does not meet the police; a goal points there.

## 49. Police and thief drive real cars

They have the physics of the player's car and a driver with a wheel and two pedals (`RoadCar`).
**Why.** Before, they were points that turned as fast as they liked: at 90 km/h with 2.7 times their weight to the side, where a car has about one. They looked like kites on a string,
stood still from one moment to the next, and drove through the traffic and through each other.
**Instead of** a lower limit for the turning. That was the first idea, but then every other part of a car would have to be invented again, one by one: brakes, slides, leaning,
hills, jumps. All of that was there already, and tested.
**Costs.** They are not where they want to be, but where a car can be. The plan around a slow car had to become patient (`Police.sharePlaces`), and how fast they catch up had to be
tuned again until a robot was caught as often as before.

## 50. One can drive through a river, and through all water near a shore

**Why.** A river was a wall: one got a splash, a dark screen and a place on the next road. Somebody who follows a friend, or flees from the police across the meadows, does not want to look for a bridge.
**How.** Only the wheels know about it. The land is drawn as before, with a deep bed, and `Land.open` gives no height lower than 55 cm under the water of a river.
**Instead of** a bed that is really shallow. It would look like a puddle from the bank, and all heights of the land would change, with every tree and stone beside the river.
**The lake, the sea and the pond in the park** were left out at first. But from a car the arm of the sea around Honk City looks just like a river, and nobody understood why the one is a ford and
the other takes the car away. So the first 28 m from every shore are shallow (`SHALLOWS`), and only behind that it is deep: there the car is brought back, and the police have their boat.
**Not wider,** because the narrowest strait between Honk City and the island is 74 m. With two wide shores nobody would need the bridges. A test measures it.
**Costs.** Police and thief get through as well. Somebody who stands in the river and looks down sees no gravel, only dark water.

## 51. What belongs to the road is drawn on the road

The picture of a job is painted in its ring, a ring fills up where the car stands, and a chase tightens a circle around the car (`GroundDisc` in `src/effects/groundDisc.ts`).
**Why.** Pictures that floated under the beam stood in front of the sky and belonged to nothing. The ring shrank a little while one waited and never got anywhere. And the second green bar
of a chase was a riddle: it went up and down, and nobody knew what it was about. Whoever drives looks at the road, so that is where it has to be told.
**Instead of** more words in the box at the top. Nobody reads with three police cars behind them.
**Costs.** From far away one sees which job it is only on the map; the beam only says that there is something. From the driver's seat the road around the car is out of sight, hence the red edge.

## 52. The highway is a ring in the sea, in one direction

**Why.** To drive very fast one needs kilometres without a crossing, without a tight bend, and without anybody who comes the other way. On the island there is no such place. A ring never ends, so nobody has to turn
around, and one sees the whole island from it.
**Instead of** a straight road to a new island. One has to come back the same way, and the map would become twice as wide for one line.
**One direction**, because at 300 km/h nobody can avoid somebody who comes towards them, and because every exit is then a simple turn to the right.
**White arrows in every lane** (`highway` in `roadMeshes.ts`) say so since 2.22.5. Before, somebody saw four full lanes with everybody going the same way and wondered where the others were.
**Costs.** From one exit to the one before it is a trip around the island. Whoever turns around meets everybody else: it is not forbidden, and the arrows avoid it.

## 53. 300 km/h is possible, but not everywhere

**Why.** A number that one reaches in every street is not exciting. The fastest car needs 1.4 km of full gas, and only the highway has that.
**How.** The air holds everybody back with the square of the speed, so the last 20 km/h take as long as the first 250. The wheel gets calmer at speed, which also changed the six cars that could do more than 150 km/h before.
**Costs.** Somebody who buys the dearest car and stays in the city does not notice much of it.

## 54. Planes fly like planes

The nose goes where one pulls it, the speed comes from a lever and from diving, and loops are possible.
**Why.** The first plane did what the pedals asked for, softly and by itself: gas was up and fast, brake was down and slow, and before every mountain it pulled up. Nobody could do anything wrong, so nobody
did anything twice. What makes flying fun is that height is speed, and that one may fly low and get away with it.
**How.** Two arrows instead of three angles, see [driving.md](driving.md#the-plane). With a wheel the pedals are the nose, because they can be pressed a little, and the gear stick is the lever: it has six places and nothing else to do in the sky.
**Kept:** it cannot break. Whoever flies into a hill bounces and flies on. After a real crash one would be back at the airport, and that is a minute without fun for one second of bad luck.
**Instead of** an easy way beside the real one. It would have been the first thing everybody finds, and the boring one.
**Costs.** The first minute is harder. The camera must follow upside down, and everything that asks for an angle has to live with its jump at the top of a loop.

## 55. Paint instead of weapons

Planes shoot blobs of paint. Who is hit gets blots in the colour of the other one, flies on, and can wash them off.
**Why.** To chase each other in the sky one needs something to do when one is behind the other. Paint can be seen by everybody, hurts nobody, and looks sillier with every hit.
**The one who shoots decides who was hit,** and tells everybody. Over a network both see each other a moment late. A hit that one has clearly seen and that does not count is worse than one that the other
one did not expect.
**The game counts hits that one lands,** and not those one takes. The first wish was "whoever was hit ten times has lost". With two players that is the same, but with three or four somebody would be out early and
have to watch. After a hit two seconds bring no more points, or all would hunt the same player.
**Instead of** teams, lives or health.
**Costs.** A changed browser could claim hits. The room is one home, so that is a matter for the living room.

## 56. A stadium instead of games anywhere

The ball has a field of its own with walls, and the field is a place on the island that everybody can find.
**Why.** A ball in the streets would roll into the sea or behind a house, and nobody would have seen whether it was a goal. With walls one never has to fetch it. And a stadium that stands there makes one curious, also alone.
**The leader has the ball, not the referee.** One computer has to decide, and the leader is always one that is awake.
**Instead of** everybody having the ball while they touch it. That feels the quickest, but when two touch it at the same time both are right.
**Costs.** Whoever is not the leader sees their own kick corrected a little after a few hundredths of a second.

## 57. Hide and seek helps the seekers

"Hot" and "cold", a horn every 25 seconds, and a border.
**Why.** The island is ten square kilometres. Without help the seekers would look for three minutes and find nobody, and the one in the cabbage field would be just as bored.
**Instead of** a smaller map, or a fence around it.

## 58. Every part of the tuning shop has a bad side

There is no better engine, only another one.
**Why.** In most games tuning is a ladder: the dearest part is the best one, and when everybody has it all cars are the same again. Here a part is a choice. Whoever wants to win on the highway loses in the village, and two players
with the same car can build two different ones.
**How.** A part changes the numbers of a car (`src/vehicles/tuning.ts`), and the physics stays as it is. `tests/tuning.test.ts` drives every part, and all 2304 mixes, over eight courses. A part that is not better somewhere and worse
somewhere else does not pass, and neither does a mix that is nearly the best on more than half of them. It found eight unfair parts on the first day. The bars in the shop are a quick guess, and the same test compares them with real driving.
**Parts cost coins, and belong to one car.** So jobs have a purpose again, and one thinks about it. A test drive is free, or nobody would dare to buy something with a bad side.
**What only looks good** changes nothing, and costs little.
**Instead of** points that one can put into speed or grip. Nobody sees a point, and everybody sees a barn door on a small yellow car.
**Costs.** Each new part needs a bad side that is as funny as its good one.

## 59. Everybody on the road has the same physics

The calm cars of the traffic are driven with two pedals and a steering wheel, as the police and the player are.
**Why.** Before, they were points that moved along a line: from standing to full speed in a moment, and around a corner without leaning. Players saw at once that they went as if on rails.
**How.** `Driver` (`src/world/driver.ts`) has a `CarPhysics` and only decides where to steer and how fast to be. It brakes before a bend and not in it, follows somebody with a gap that grows with the speed, and a push makes it slide as far as its tyres allow.
In the city a bend is a curve from one lane into the other, and people agree who drives first before they are on a crossing (`agree` in `src/world/traffic.ts`): with real steering, two who turn left would otherwise stand nose to nose in the middle.
**Instead of** real physics only for the nearest cars. It was measured: all cars of the city together take 0.04 milliseconds for each picture, so there is nothing to save, and no moment in which a car changes how it drives.
**Two drivers, one car.** `Driver` is calm: it keeps its lane, brakes for everybody, and goes on from the news of another computer. `RoadCar` (police, the thief, cars of the computer in the stadium) goes where it is told, pushes, and backs out of a corner. They share
what is true for every car: the physics, how far to turn the wheel (`steerFor`), and where two cars touch (`deepestTouch`). One class for both would be full of questions about who is driving.
**Costs.** A car can now be somewhere where it did not want to be. So it always steers to a place ahead of it on its way, and never assumes that it is there.

## 60. People have bones, and only near by

Somebody nearer than 40 metres is a skin over thirteen bones. Everybody else is one stiff shape, simpler than the one that all of them had before.
**Why.** A stiff shape can hop and sway, but it cannot walk. And at 40 metres nobody sees a knee.
**How.** `personShape.ts` makes a body with its clothes as one shape, once with all details and once with few. `pose.ts` says where the joints are, as plain numbers, so a test can ask it. `body.ts` puts the bones there. There are 24 bodies with bones,
and `people/joints.ts` lends them to whoever is near.
**Walking is worked out backwards:** first where the foot is, then the knee and the hip that fit. A foot on the ground goes back as fast as the body goes forward, and so it stays in its place. Animations that are drawn by hand slide as soon as
somebody is a little faster or smaller.
**Instead of** people that somebody else has made, with recorded movements. They are large, all of them look the same after a while, and they would not fit to cars and houses that are made here.
**Costs.** Measured on the busiest square: 1.6 % of all triangles, and 0.035 milliseconds for each picture.

## 61. A shop to look at, not to read

In the tuning shop the own car wears a part as soon as somebody comes to it, with the mouse or with the keys.
**Why.** The first shop had thirty buttons with two sentences each, and one had to open every one of them to see it. Players said that this is a lot of text, and hard to figure out.
**How.** The car stays large beside the shelves, with the four things that change the most. The buttons are small pictures of the own car. Each is painted only when somebody has it in sight, and what one looks at comes first (`Portraits`).
**A mouse that only lies there says nothing,** or the large car would show another part than the one that is chosen with the keys.
**On a phone** there is no place for a large car. There the buttons say what is good and bad, and a tap opens the page of the part.

## 62. Deep water is slow water

Beyond the shallows the firm ground goes down bit by bit, and the deeper a car is, the slower. Only when the water is over the roof the rescue comes.
**Why.** Before, there were 28 metres to play in, and then the car was taken away in a moment. Players wanted to get further, and to feel that it is deep.
**How.** `seaDepth` and `bedDepth` (`src/world/plan/island/shape.ts`) say how deep the ground is, and `CarPhysics.sunk` how much of the car is under water. What holds it back grows with the square of the speed, so that everybody always gets away again: a test drives
every car into the deep and out of it.
**High cars get further** (`drownsAt`), and stilts are good for something.
**In a chase and in games with others the water ends for everybody at the same depth** (`SHARED_DEPTH`), and the police come that far as well. Otherwise the sea would be the best place to hide.
**In the middle of a strait it is always too deep,** however narrow or wide it is. Otherwise nobody would need the bridges.
**Costs.** The bed that one sees is much deeper than the one that wheels feel. In dark water nobody notices.

## 63. First the game, then who plays

There is one list of games, for one player and for several. Before, games with others were behind *Play together*, and the chase was in the menu.
**Why.** Players asked why they cannot play ball alone, and with four people perhaps only two want to play. Nobody thinks "I am alone, what is there for me". One thinks "I want to play ball".
**How.** `GAMES` says what each game is called, what can be chosen and how many it needs, and one screen shows any of them. Whoever asks can leave somebody out. Those drive around as before.
**A game that needs others is in the list also for one alone,** and its screen leads to the room. Otherwise nobody would know that it exists.
**Each game is a file of its own** for its rules and one for how it looks. Before, two classes asked in forty places which game it is, and each new game made all others harder to read.
**Instead of** two games at the same time in one room. That needs two referees and two clocks for everybody, and nobody has missed it yet.
**Costs.** A game alone has a referee like one with others, although there is nobody to agree with. So there is only one way in which a game can go.

## 64. The derby breaks cars, the stadium does not

In the stadium nothing breaks, because of the ball. Only as long as a derby runs hits count there, and then nobody can mend a car.
**Why.** A derby without damage is only pushing. But the damage of the street would be too much: three good crashes, and a round would be over in ten seconds.
**How.** The nose is strong, the side is soft, and a wall does nearly nothing (`derbyHarm`). So one thinks about where to hit, and it is no use to only drive fast. Jumping onto a roof hurts the most, because that is the hardest to do.
**Measured, not guessed.** The first drivers of the computer chased each other in a circle for four minutes. A test lets them fight without pictures in seconds, and so the strength of a hit was chosen: a round lasts about a minute or a little more.
**Who is out does not watch the end,** but is brought to the gate and drives on. Waiting is no game.
**Instead of** several lives. That makes a round longer, but nobody is afraid for the car any more.

## 65. The police want somebody more with time, and with nothing else

A chase has five levels, shown as stars, and they come by the clock: more cars, road blocks, spikes, a helicopter.
**Why.** Players wanted police that get serious. Stars for near misses, broken lamps or rammed cars would have punished whoever drives badly, and those are the ones who need the gentle beginning most.
The first minute is as it always was.
**Everything can be escaped.** A road block has a gap, spikes lie in one lane only, flat tyres mend themselves, and the helicopter sees nothing under a roof. A thing that simply ends a chase would be no fun, and neither would one that nobody notices.
**Instead of** losing a star by hiding or with new paint. Hiding already ends a chase, because it was the best plan once ([48](#48-the-police-come-only-when-somebody-asks-for-them)), and there is no garage in one.
**Costs.** Long chases are harder than before. So they pay more, and whoever had won one of 15 minutes already keeps that.

## 66. Drift points are only safe when it ended well

Points for drifting grow for everybody to see, and they are lost if the car touches anything before it drives straight again.
**Why.** Without a risk the best plan would be to slide all the time and everywhere. With it there is a question in every bend: one more, or bring home what I have?
**The handbrake is needed.** A bend that is only driven fast turns the car by less than 5° against its way, and points begin at 12°. That was measured for every car, so nobody gets points by accident, and no car is shut out.
**Medals are for points and not for seconds,** on courses of their own. A robot that pulls once in each bend gets bronze, and one that dances gets gold; a test holds both.
**Few coins outside of a course.** One can drift everywhere and all day long, and it must not be the best way to get rich.
**Instead of** points for being fast through a bend. That is what races are for.

## 67. Nobody chooses the weather

Rain, fog and ice come and go by themselves, with a pattern, and the sun shines most of the time.
**Why.** Weather in a menu is a switch that one tries once. Weather that comes is something that happens to everybody, and with others there is no question whose choice counts.
**How.** The whole weather is worked out from one number, the day, and the hour. So nothing has to be sent but that number, every computer sees the same rain, and a test can look at 400 days in a moment.
**A job gives back the time that the road has cost,** second by second. First it was one factor for the whole job. But only a part of a mountain road is frozen, and with a factor for the worst moment a gold medal would have been a present. A robot drives the same bends dry, wet
and frozen, and the numbers come from there: on ice it needs nearly twice as long, and not 1.4 times, as first guessed.
**More tip,** because whoever goes out in such weather has earned it. The prizes of races stay the same.
**Stop the clock, and the sun stays.** It was first planned that the weather stands still with it. But then somebody who stops it in the rain would have rain for ever, and no way out of it that one could find.
**Costs.** Wet ground is one more question for every dot of the picture, also when the sun shines. Painted by the processor, where every dot counts, a street in town takes 4% longer than before, and 16% in heavy rain (`npm run frames`, 2 January 2027).

## 68. People on a zebra have a timetable

Whoever crosses a street in Honk City is where the clock says, to the second, and goes on even when nobody is there to see it.
**Why.** In a room only the cars are sent, and every computer has people of its own. That was never a problem, because nothing depended on them. But a car that stops for somebody has to have a reason that everybody sees.
**How.** The room shares its seconds (`seconds` in `src/game/together/together.ts`), and a round over two zebras is a sum of parts with a length and a time. So one number brings all 24 people to the same place. The driver of a parked car works alike, with the seconds since the car stopped.
**Instead of** sending people as well: 24 of them, many times a second, for something that one can work out.
**Players do not have to stop.** People see them coming and leap back, as they always did. A rule that costs something would make every drive through the city slow, and somebody who stops does it because it is nice.
**Costs.** Somebody on a round cannot stop for a talk or a shop window. Others do that.

## 69. Shops are photographed while the game loads

What one sees behind the glass of a shop are pictures, and the game takes them itself: it builds twelve kinds of rooms (ten shops, a lobby and an office) from shapes, photographs them once and throws the shapes away.
**Why.** The shelves were drawn by hand, flat and with few colours. From near by they looked like a child's drawing. A real shelf of books has nearly 50,000 triangles, and a street has many shops: nobody could draw that in every frame.
**How.** See "Shops are photographed" in [world.md](world.md). Three pictures hang one behind the other, so they move against each other like a real room.
**Instead of** pictures from files: they would have to be loaded, and with every new kind of shop somebody would have to paint or find some. Also instead of real shapes behind the glass for the nearest shops: then they would pop up, and the picture is good enough to stand right in front of it.
**Costs.** A quarter of a second of work while loading, at a moment when the game waits for the graphics card anyway, and 35 MB of its memory. Right at the glass, things in the window look flat from the side.

## 70. Goods always go three stations further

The train has an open waggon with three places, and each of the six stations has one kind of goods that is wanted three stations further on.
**Why.** After three stops there are always three loads on the waggon, one comes off and one goes on, and both use the same place. So there is never a question what fits, and nobody needs a list or a button. What is left to do is to drive well, and the goods make a difference there: eggs, ice and stones each want something else.
**Instead of** coupling waggons, which was the first idea. Somebody would have to drive backwards to a siding and stop within half a metre, and then out of the cab. That is work for somebody who loves trains, and all others would leave.
Also instead of a job with a list to choose from: then the train would stand at a menu.
**The third coach had to go** for it. A longer train would be longer than its platforms.
**Costs.** On the first two stops only something is loaded, and the first coins for goods come at the third.

## 71. Menus are functions, and one class knows which one is open

`screens.ts` had grown to 1,270 lines and `game.ts` to 1,130. We do not split files only because they are long ([future-plans.md](future-plans.md)). These two were split because each did several
things, and because one of them could not be tested: to ask "does a question of another player lead back to the map?" one needed the whole game in a browser.

Now a screen is a function that gets what it shows and returns an element. `Screens` says which button leads where, `Menu` how one moves through any screen, and `Menus` in `src/game` whether
somebody drives at all. Saving, the displays, the events of the browser and the list of all cars are parts of their own as well. By the same rule the damage of the car left
`playerCar.ts`, and the rings and the end of a race left `jobDirector.ts`. `together.ts` is as long and stayed: it only connects parts that exist already.
**Proof.** The recording of about 5,000 moments of the game is the same before and after, with every menu in it ([tools.md](tools.md#the-recorder)). Only the number of the version differs.
**Instead of** a framework for user interfaces: a menu is drawn once and then waits. There is nothing to keep up to date, apart from the room, which simply draws itself again.
**Costs.** Somebody who looks for a button reads two files: what it says is in the function, and where it leads in `screens.ts`.

## 72. Everybody may read the code, and nobody gets it for free

The source is public, as a piece of work to show. A free licence such as MIT would be usual, but it cannot be taken back, and with it anybody could sell the game. The owner may want to bring it to a shop one day. So
the [licence](../LICENSE) keeps all rights, and says in plain words what is welcome: reading, learning, and running it at home.
**Instead of** no licence at all. By law that means nearly the same, but nobody can be sure what the owner wants.
**Costs.** Nobody will help to build it. That can change on any day, because a free licence can always be given later.
