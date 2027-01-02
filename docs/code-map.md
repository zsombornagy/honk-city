# Map of the code

Every source file and what it is for, in the order of the layers from [architecture.md](architecture.md#the-layers). Use it to
find the place; the comment at the top of each file says more, above all why.

`tests/docs.test.ts` compares this page with the folders. A new file without a line here fails, and so does a line without
a file.

## `src`

Where everything starts.

| File | What for |
|---|---|
| `main.ts` | Loads the font, finds out which map is played, and only then loads the rest |
| `start.ts` | Paints the surfaces, builds the world, creates the game, and moves the loading bar |

## `src/core`

Small things that everybody may use. No graphics, no browser.

| File | What for |
|---|---|
| `clock.ts` | The time of day: sunrise, sunset, how it passes, and the choices in the settings |
| `controls.ts` | `CarInput`: what a driver does, no matter with which device |
| `frames.ts` | Measures how long frames take, and makes a short name from the long one of a graphics card |
| `math.ts` | `clamp`, `lerp`, `damp`, angles, how loud something far away is, and chance that can be repeated (`makeRng`) |
| `quality.ts` | Beautiful or fast: the looks that the picture can have, and who chooses one |
| `rhythm.ts` | Something that is done again and again, but not too often |
| `signal.ts` | Tells several listeners that something happened |
| `text.ts` | Race times as text, 1:05, and distances whose unit stays on the same line |
| `timings.ts` | Where the time goes while loading: the names of the steps and how long they took |
| `weather.ts` | What the weather is on which day at which hour, and how much longer everything takes then |

## `src/link`

The way to other computers. See [together.md](together.md). Nothing of it runs when somebody plays alone.

| File | What for |
|---|---|
| `lobby.ts` | The way into a room and out of it: opening, looking for one, giving up, *Stop* |
| `messages.ts` | Everything that computers say to each other, and the check of every word that comes in |
| `peer.ts` | Opens and enters rooms with PeerJS. The only file that knows it |
| `room.ts` | Who is there, who gets which message, and who has gone: `HostRoom` for the referee, `GuestRoom` for all others |
| `track.ts` | Where a car is between two messages |

## `src/graphics`

How things are drawn. Knows nothing about cars or cities.

| File | What for |
|---|---|
| `air.ts` | Haze that is warm and bright towards the sun |
| `batch.ts` | Melts many painted shapes into one, because every single mesh costs time; also text and pictures on a canvas |
| `daylight.ts` | Colours and strength of all light for each time of day |
| `dissolve.ts` | Lets things come and go in dots instead of popping up, by their distance or by the clock |
| `clockHands.ts` | Hands of clocks that show the time of the game |
| `lamplight.ts` | The light of hundreds of lamps, kept in small maps |
| `picture.ts` | From the scene to the screen: dark corners, glow, colours, smooth edges |
| `rooms.ts` | Rooms behind windows, drawn by a shader without any shapes |
| `shaders.ts` | Numbers that all shaders share, and a safe way to change the shaders of Three.js |
| `sky.ts` | Sun, moon, stars, clouds, and what they throw onto shiny things |
| `standStill.ts` | For things that never move again: Three.js need not work out their place before every picture |
| `textures.ts` | Paints brick, asphalt, grass and the other surfaces when the game loads |
| `tunnelLight.ts` | Makes it dark in the tunnel and bright at its lamps |
| `wetGround.ts` | Water, puddles and ice on everything that looks up, for all materials at once |

## `src/graphics/people`

Bodies: for those on the pavement, and for those in the cars.

| File | What for |
|---|---|
| `dog.ts` | A dog that trots, sits down and wags its tail |
| `body.ts` | A body with thirteen bones, that holds a pose |
| `personShape.ts` | Somebody new: body, clothes, face and hair as one shape |
| `pose.ts` | How one walks, runs, waves, falls: where every joint is |

## `src/graphics/shops`

What one sees behind the glass of a shop, a lobby or an office. See "Shops are photographed" in [world.md](world.md).

| File | What for |
|---|---|
| `album.ts` | The big picture with all photos in it, and which one is where |
| `goods.ts` | Single things that one can buy, built from shapes |
| `pictures.ts` | Takes a photo of every scene while the game loads |
| `scenes.ts` | The kinds of shops: shelves, counters and windows full of these things |

## `src/audio`

What one hears.

| File | What for |
|---|---|
| `engine.worklet.ts` | Runs the engine in the thread where the browser calculates sound |
| `engineModel.ts` | The engine itself, cylinder by cylinder |
| `engineSound.ts` | Connects the engine to the speakers and to the car |
| `rotor.ts` | One second of a helicopter, calculated |
| `rain.ts` | Four seconds of rain, calculated |
| `sea.ts` | Calculates a calm sea of 27 seconds that has no beginning and no end |
| `sound.ts` | All other sounds: recordings, sounds made in code, volumes, pause |

## `src/input`

What the player wants. See [controls.md](controls.md).

| File | What for |
|---|---|
| `bindings.ts` | What each axis and button of a wheel means, how it is read, and the detectors that learn it |
| `choices.ts` | Which key or button does what, when the player has changed something |
| `controller.ts` | Game controllers: their usual buttons and the names on them, and how a thumb steers |
| `input.ts` | Mixes keyboard, mouse, touch, controllers and the wheel into one set of controls |
| `keys.ts` | The usual keys, which ones can be chosen, and what is printed on them |

## `src/vehicles`

How a car moves and looks. See [driving.md](driving.md).

| File | What for |
|---|---|
| `carMesh.ts` | One car on the road: shapes, paint, wheels, wreck and inside |
| `carParts.ts` | Draws the outside of a car from its numbers in the catalog |
| `carPhysics.ts` | How a car moves |
| `cockpit.ts` | What the driver sees: dashboard, gauges, steering wheel, mirror |
| `wetGlass.ts` | The windscreen from inside when it rains: drops, and two wipers |
| `cracks.ts` | Cracks in glass |
| `dents.ts` | Pushes the metal in where the car was hit |
| `freightMesh.ts` | What the six kinds of goods for the train look like, and the ropes on which they hang |
| `gearbox.ts` | Three ways to change gears, and how hard the engine pushes |
| `interior.ts` | Seats and what else one sees through the windows |
| `lampSpots.ts` | Where the lamps of each car are |
| `loft.ts` | Pulls a skin over curves and cuts windows, doors and wheel arches |
| `looseMotion.ts` | How a torn-off piece flies, bounces, rolls and comes to rest |
| `materials.ts` | Glass, chrome, tyres and lamps that all cars share |
| `plane.ts` | The plane: how it flies, looks and sounds in one object |
| `planeMesh.ts` | Draws the plane |
| `planePhysics.ts` | How a plane flies for somebody with two pedals and a wheel |
| `planes.ts` | The three planes of the airport: how fast, how nimble, how they sound |
| `planeShapes.ts` | The shapes of the jet and of the seaplane |
| `splats.ts` | Blots of paint that stick to a plane or a car, until it is washed |
| `tuning.ts` | The parts of the tuning shop, and what each of them changes about a car |
| `tuningShop.ts` | Buying parts, putting them in, and which car somebody drives with them |
| `looks.ts` | What only looks good: rims, stripes, light below the car, things on the roof |
| `stretch.ts` | Makes a limousine of any car: everything in front goes further to the front, and everything behind further back |
| `ride.ts` | What the game has to know about anything that is driven instead of a car |
| `train.ts` | The train: engine, tender and coaches on their rails, and what is solid of them |
| `trainDriver.ts` | Drives the train while the player does not |
| `trainMesh.ts` | Draws the engine and the coaches |
| `trainPhysics.ts` | How a train moves for somebody with two pedals |
| `topSpeed.ts` | How fast a car really gets, for its card in the garage |
| `wreck.ts` | What a crash does to a car, and the way back when it is mended |
| `wreckParts.ts` | The same car, sawn into the pieces that can come off |

## `src/vehicles/extras`

What was put onto a car in the tuning shop. Every part feels where the car is, so it fits onto all of them.

| File | What for |
|---|---|
| `bodies.ts` | Iron plates with rivets and a ram, or paper with sticky tape |
| `cut.ts` | Which piece of the car takes what along, in a crash or when a lid opens |
| `engines.ts` | Engines that one sees, and the cable of the electric one |
| `glow.ts` | The light on the road below the car |
| `index.ts` | Puts everything together that one car has |
| `onTop.ts` | Spoilers, and funny things on the roof |
| `stripes.ts` | Two stripes from the nose to the tail |
| `surface.ts` | Feels where the body of a car is, from above, from the side and from the front |
| `wheels.ts` | Tyres and rims that do not look like the usual ones |

## `src/vehicles/catalog`

One file for each car: numbers for driving, for the shop, and for the shape.

| File | What for |
|---|---|
| `baron.ts` | The big saloon with chrome everywhere |
| `bean.ts` | The first car, small and free |
| `boxy.ts` | The off-roader drawn with a ruler |
| `bus.ts` | The school bus |
| `camper.ts` | The camper with its surfboards |
| `colors.ts` | Colours of parts that every car has |
| `comet.ts` | The racing car |
| `streak.ts` | For the highway: a drop with a long tail |
| `booster.ts` | A car around a jet engine |
| `needle.ts` | The fastest and dearest: 300 km/h, if the road is long enough |
| `coupe.ts` | The sporty car with a long bonnet |
| `duck.ts` | A rubber duck on wheels |
| `estate.ts` | The fast family car |
| `fireengine.ts` | The fire engine |
| `goat.ts` | The square off-roader |
| `hotdog.ts` | The sausage |
| `hotrod.ts` | The hot rod: wheels beside the body, engine in the open |
| `icecream.ts` | The ice cream van |
| `index.ts` | All cars in the order of the garage |
| `limo.ts` | The long limousine |
| `monster.ts` | The monster truck |
| `muscle.ts` | The wide car with the big engine |
| `parts.ts` | Lamps, faces, seams, strips, panes, racks and exhausts to choose from |
| `pickup.ts` | The pickup, also used by the police |
| `rocket.ts` | The sports car |
| `taxi.ts` | The taxi with a sign that shines |
| `truckTrim.ts` | Grille, lamps and bumpers that the trucks share |
| `types.ts` | What a car has to say about itself |
| `wagon.ts` | The estate car with wood and luggage |
| `wedge.ts` | The flat sports car with its engine under glass |

## `src/world`

What is in the city, drawn and moving. See [world.md](world.md).

| File | What for |
|---|---|
| `blockGrounds.ts` | What lies on the ground of each kind of block |
| `city.ts` | Draws the plan, block by block |
| `colliders.ts` | Everything solid, in a grid, so that a car only looks around itself |
| `countryTraffic.ts` | Drivers on the island, only near the player |
| `decals.ts` | Cracks, manholes and shade as flat pictures on the ground |
| `driver.ts` | A calm driver who follows a road, gives way, brakes and forgives |
| `grassField.ts` | Grass that travels with the camera |
| `greenery.ts` | Shapes of trees and bushes, and how they move in the wind |
| `looseThings.ts` | Trees, stones, cacti and rails that fly away when a car hits them, and come back later |
| `materials.ts` | Materials that take their colours from the corners |
| `motion.ts` | What people, things and cars know about a moving car |
| `parking.ts` | Somebody who gets out of a car at the kerb, has something to do, and comes back |
| `propKinds.ts` | The list of things that can be knocked over |
| `props.ts` | Knocks them over and puts them back when nobody looks |
| `roads.ts` | Asphalt, lines, wear and pavements of the city |
| `scenery.ts` | Rocks and ramps |
| `traffic.ts` | Drivers in the city |
| `walks.ts` | The ways that people walk |
| `water.ts` | Waves and foam |
| `zebras.ts` | People who walk around two blocks and cross the street, always at the same second for everybody who plays together |

## `src/world/people`

Everybody on foot.

| File | What for |
|---|---|
| `crowd.ts` | Who there is, and where they begin: on a pavement, on a way, in pairs, or on a bench |
| `dogs.ts` | Dogs beside their owners, and the leashes |
| `feet.ts` | Where somebody can stand and go: on the ground, around cars, and not through houses |
| `index.ts` | What everybody is in the middle of, for each picture |
| `joints.ts` | Bodies with joints for those who are near by, and which pose they are in |
| `kindness.ts` | Who runs over to somebody that fell, and gives them a hand |
| `leap.ts` | Out of the way of a car, through the air, and over the ground |
| `passengers.ts` | Who waits at a bus stop, gets in, and gets out at another one |
| `rests.ts` | What people stop for: a talk, a shop window, the phone, a photo of a funny car |
| `walker.ts` | Everything that is known about one of them |

## `src/world/buildings`

One file for each kind of building.

| File | What for |
|---|---|
| `architect.ts` | The toolbox: walls, windows, doors, roofs |
| `bar.ts` | The wooden stand at the river |
| `church.ts` | Church and town hall |
| `colors.ts` | Colours that many buildings share |
| `far.ts` | Simple shapes for towns in the distance |
| `farm.ts` | Barn and windmill |
| `fireStation.ts` | Fire station |
| `garage.ts` | Greasy Garage |
| `hospital.ts` | Hospital |
| `house.ts` | Family houses in four styles |
| `index.ts` | Which file draws which building |
| `pizzeria.ts` | Pizza Boing |
| `policeStation.ts` | Police station |
| `roadside.ts` | Mountain hut, diner and petrol station |
| `school.ts` | School |
| `shop.ts` | Shops with flats above |
| `shed.ts` | Garages and sheds in gardens |
| `sign.ts` | Painted signs whose text always fits |
| `skyscraper.ts` | Glass towers and the statue |
| `station.ts` | The house of a railway station |
| `timber.ts` | Crooked houses of the old town |
| `wares.ts` | What a shop sells, by the words on its sign |
| `tower.ts` | Tall houses in the city |

## `src/world/island`

Draws the big island. See [island.md](island.md).

| File | What for |
|---|---|
| `audience.ts` | The people in the stadium, who jump at a goal |
| `airport.ts` | The airport: runway, houses, lamps, windsock |
| `stadium.ts` | The stadium: field, goals, gate, and where cars stand at the kick-off |
| `bridges.ts` | Bridges, their railings, and what they stand on: never on a road below |
| `cranes.ts` | A crane beside the rails of every station: what stands, and the arm that turns |
| `fields.ts` | Corn, wheat and other fields |
| `forest.ts` | Trees and stones outside of the city |
| `index.ts` | Puts the island together |
| `landMaterial.ts` | One material for all ground, from sand to snow |
| `levelCrossings.ts` | Barriers, red lamps and the bell where the railway meets a road |
| `meadow.ts` | Grass on hills |
| `rails.ts` | Crash barriers beside roads, where it goes down, piece by piece |
| `roadMeshes.ts` | The roads |
| `waterside.ts` | Draws boats, reeds, towels and the lights of the bar |
| `pathMesh.ts` | Draws the worn ways to the doors, over the bumps of the ground |
| `settlements.ts` | Builds towns when they come near and takes them down again |
| `stations.ts` | Platforms with their roofs, benches, lamps and name boards |
| `sweep.ts` | Pulls a shape along a road |
| `terrain.ts` | The ground in pieces, fine nearby and coarse far away |
| `tracks.ts` | The railway: stones, sleepers, rails, planks on the crossings, and the yards of the stations |
| `tunnel.ts` | The tunnel: tube, mouths and lamps |
| `waters.ts` | Lakes, rivers and ponds |

## `src/world/hideouts`

Things to stumble upon. Spoilers are in [surprises.md](surprises.md).

| File | What for |
|---|---|
| `bricks.ts` | A playroom for giants |
| `cats.ts` | Small ones and a big one |
| `cubes.ts` | A meadow without anything round |
| `index.ts` | All of them in one object, which reports what was found |
| `looseBlocks.ts` | Walls that fall apart when a car drives through, and build themselves up again |
| `owl.ts` | The mail at night |
| `train.ts` | The toy train, its track and its station |
| `yard.ts` | A yard without a gate |

## `src/world/plan`

The city as data. No graphics, so it can be tested in a moment.

| File | What for |
|---|---|
| `blocks.ts` | What stands on each kind of block |
| `busStops.ts` | Where there is room for a shelter at the kerb |
| `chart.ts` | What the maker of a world has to know about its nature |
| `cityRoads.ts` | The grid of roads and the way through it |
| `gardens.ts` | Bushes and paths around houses |
| `doorPaths.ts` | Worn ways from the doors of a village to the road |
| `crossings.ts` | Which arrows and stripes belong on a street of the city |
| `grid.ts` | The measures of the city |
| `ground.ts` | Height and kind of the ground, everywhere |
| `index.ts` | What the rest of the game may know about the plan |
| `layout.ts` | Plans the whole city |
| `map.ts` | The map of 36 letters |
| `nature.ts` | Coast, heights and water of the map that is played |
| `network.ts` | All roads of the world as one net, and the shortest way |
| `sights.ts` | Houses, places, stars and layout of the map that is played |
| `trail.ts` | The lane as a line that lies still, and the arrows on it |
| `wayfinder.ts` | Keeps a way as long as it is good, so that the arrows lie still |
| `types.ts` | Words of the plan: block, building, spot |
| `ways.ts` | Roads and towns of the map that is played |

## `src/world/plan/island`

The big island as data.

| File | What for |
|---|---|
| `airport.ts` | Where the runway, the houses and the plane of the airport are |
| `stadium.ts` | The stadium as one sees it, and its walls |
| `curve.ts` | Smooth lines through dots |
| `drawing.ts` | The map drawn by hand, in numbers: coast, mountains, roads, towns |
| `hideouts.ts` | Where the [surprises](surprises.md) are |
| `land.ts` | Height of the land, as the triangles that are drawn |
| `noise.ts` | Chance that belongs to a place: hills and ridges |
| `places.ts` | Places to find, and stars |
| `planner.ts` | Finds room for houses, lamps and other things beside roads |
| `plants.ts` | What grows where |
| `railway.ts` | The stations: where the train stops, and where the house, the lamps and the car are |
| `roadNet.ts` | Roads, and how they cut into the land |
| `shape.ts` | Coast, regions, water and distance to the sea |
| `track.ts` | The line of the railway, its height, and the level roads where it crosses them |
| `towns.ts` | Lanes, houses, squares and fields |
| `waterside.ts` | Where the fishing spot, the beach and the bar are, and what stands there |

## `src/world/plan/place`

A real place from a map file, as data. See [maps.md](maps.md).

| File | What for |
|---|---|
| `chosen.ts` | Which map is played. Has to be decided before anything asks |
| `country.ts` | Houses, and which of them is the pizzeria, the school and so on |
| `format.ts` | What is in a map file, and the check of it |
| `layout.ts` | What jobs need to know about the place |
| `nature.ts` | Hills from measured heights, a coast around them, rivers and ponds |
| `shapes.ts` | Inside or outside of an outline, and how far from its edge |
| `sights.ts` | Places to find, stars, and where one arrives |
| `village.ts` | Where the village is, and where the open country begins |
| `ways.ts` | Roads of the file in the words of the game |

## `src/effects`

What flies, burns and glows.

| File | What for |
|---|---|
| `debris.ts` | Splinters of a crash |
| `hose.ts` | Water from the fire engine |
| `houseFire.ts` | A house on fire |
| `index.ts` | All effects in one object |
| `marker.ts` | The glowing ring where one has to stop: it fills up, its picture is painted in it, and its beam of light is high in the sky |
| `puffs.ts` | Smoke, steam and dust |
| `spray.ts` | Drops from wheels in a river |
| `groundDisc.ts` | A disc that bends over the road: what all circles on the ground are drawn on |
| `wave.ts` | The light that runs outwards when a ring is full |
| `chaseRing.ts` | The circle that gets tighter around a car that is chased, and marks towards the police |
| `roadArrows.ts` | The arrows on the road that show the way |
| `paintDrops.ts` | Blobs of paint in the air, and the drops into which they burst |
| `shapes.ts` | The star |

## `src/effects/nature`

What lives and drifts around the player. See [world.md](world.md#life-in-the-air).

| File | What for |
|---|---|
| `index.ts` | What lives and drifts around the player, and which of it belongs to which place |
| `birds.ts` | Birds that sit on the ground until a car comes, and flocks in the sky |
| `butterflies.ts` | Butterflies over meadows |
| `drift.ts` | Leaves, seeds, sand and snowflakes in the wind |
| `rain.ts` | Streaks of rain around the camera |
| `places.ts` | What animals know about the land and the player |
| `wings.ts` | Many small things with two wings in one draw call |

## `src/rules`

What one can do and what one gets for it. See [rules.md](rules.md).

| File | What for |
|---|---|
| `busLine.ts` | Who gets in and out of the bus, and what they pay |
| `drift.ts` | What a drift is, its points, how a chain multiplies them, and what it pays |
| `goals.ts` | Goals and their rewards |
| `hunt.ts` | The police chase from the menu: how long, and what it pays |
| `nearMiss.ts` | What a near miss is, what it pays, and how a row of them counts |
| `ringStay.ts` | How long somebody has been in a ring, and what is forgiven |
| `maps.ts` | Keeps map files in the browser, and remembers which one is played |
| `referee.ts` | Starts, stops and leads the games of a room, on the computer of the referee |
| `releases.ts` | Every version, in words for players |
| `save.ts` | The saved game: loading, mending, storing |
| `backup.ts` | A file with all the progress: writing, reading, and refusing one that was changed |
| `shop.ts` | Paint and horns of the garage |
| `skyRings.ts` | The rings in the sky: where they are, and what they pay |
| `balloons.ts` | Where balloons hang, and what they bring |
| `ball.ts` | The ball of the stadium: how it rolls and bounces, what a car does to it, and when it is a goal |
| `ballPlayer.ts` | Where a player of the computer wants to go with the ball |
| `derbyDriver.ts` | The derby: how much a hit breaks, whom a driver of the computer goes for, and where it drives |
| `freight.ts` | The goods train: what comes from where, who waits for it, and what breaks or melts on the way |
| `paint.ts` | How blobs of paint fly and whom they hit, help for whoever aims, and when a hit counts |
| `surprises.ts` | Names, texts and rewards of what nobody tells the player about |
| `together.ts` | What all games have in common: asking, waiting for the start, somebody leaves, the coins |

## `src/rules/games`

Everything about a game except how it looks: its name, what can be chosen, its rules, what it pays. One file for each game.

| File | What for |
|---|---|
| `ball.ts` | Ball in the stadium: goals, kick-off, and which places the computer takes |
| `cops.ts` | Cops and robbers: how the robber is caught, and how long it has to get away |
| `derby.ts` | Demolition derby: how many cars, who is out, who has won, and the coins |
| `game.ts` | What a game is: its description, its choices, and the questions that its referee answers |
| `drift.ts` | The drift duel: the most points on the same course |
| `gang.ts` | The getaway gang: all flee together, and free each other |
| `hide.ts` | Hide and seek: times, distances, and who seeks |
| `index.ts` | The list of all games |
| `paint.ts` | Paint in the sky: who has hit others most often |
| `places.ts` | First, second, third |
| `race.ts` | A race: who is through all gates, and who is ahead |
| `tag.ts` | Tag: who is "it", and for how long |

## `src/rules/jobs`

One file for each kind of job.

| File | What for |
|---|---|
| `ambulance.ts` | Fetch patients without shaking them |
| `catchThief.ts` | Bump the sock thief |
| `courses.ts` | Gates and medal times of all races |
| `duckRescue.ts` | Fetch ducks from all over town |
| `eggs.ts` | Carry eggs very carefully |
| `finish.ts` | The end of a race or of a course for slides: what is kept of it, and the words on the way and at the end |
| `fireBrigade.ts` | Put out fires |
| `hikers.ts` | Bring lost hikers home |
| `index.ts` | The list of all jobs |
| `job.ts` | One round: stops, clock, care |
| `pizza.ts` | Deliver pizzas |
| `placeCourses.ts` | Races on a real place, found by rules |
| `post.ts` | Parcels for the whole island |
| `race.ts` | Drive through all gates |
| `schoolBus.ts` | Collect children |
| `slides.ts` | Courses where the medals are for drift points |
| `taxi.ts` | Drive people where they want to go |
| `types.ts` | What a job has to say about itself |

## `src/ui`

What the player reads and presses.

| File | What for |
|---|---|
| `buttonSetup.ts` | Shows and changes the keys, or the buttons of a controller |
| `dom.ts` | Makes elements of the page in one line |
| `garageScreen.ts` | Cars, paint and horns |
| `gameScreens.ts` | The list of all games, and one screen for each: who plays, how, and start |
| `frameRate.ts` | The box with the frame rate and the graphics card |
| `host.ts` | What the menus need from the game: one interface, and the rows that they show |
| `hud.ts` | Everything on the screen while driving |
| `listScreens.ts` | Lists: things to do, goals, surprises, planes, and how long a police chase shall be |
| `loading.ts` | The loading screen, and what it says when something fails |
| `loadingTimes.ts` | The small table with the times of loading, in the corner of the loading screen and of the first screen |
| `mainScreens.ts` | The first screen, the pause, and what is new |
| `mapScreen.ts` | The picture of the big map with names |
| `menu.ts` | One screen at a time, and the way through it without a mouse |
| `page.ts` | What screens are made of: a panel, a heading with a way back, a question with answers, a line of a list |
| `rows.ts` | Which button is above or below another one |
| `screens.ts` | All menus: which button leads where |
| `settingsScreens.ts` | The screens *Settings* and *Controls* |
| `style.css` | How it all looks, also on phones |
| `togetherScreens.ts` | The room: who is there, and its number |
| `tuningScreens.ts` | The tuning shop: all shelves, and one part with its bars |
| `touchControls.ts` | Buttons for phones and tablets |
| `travelScreens.ts` | The map with its places and its pin, and the list of all maps |
| `wheelSetup.ts` | Learns a wheel, as a whole or one control at a time |
| `mapPins.ts` | Pins on the small map, and how they make room for each other |
| `worldMap.ts` | Paints the map that both maps use |

## `src/game`

What happens now. See [architecture.md](architecture.md#the-game-and-its-systems).

| File | What for |
|---|---|
| `bowling.ts` | Counts pins |
| `browserEvents.ts` | What the browser tells on its own: windows, tabs, controllers that come and go |
| `cameraRig.ts` | All views, looking around, and the mirror |
| `carDamage.ts` | What breaks on the car of the player, and how it is mended: dents, smoke, a worn gearbox, the repair button |
| `context.ts` | What every system may use |
| `dashboard.ts` | What the displays show of the car and the purse, and the hint for somebody in neutral |
| `explorer.ts` | Finds places on the island |
| `game.ts` | Creates and connects the parts, and decides their order |
| `inputSetup.ts` | Which screen teaches the wheel, the controller or the keys, and what happens with the answers |
| `jobDirector.ts` | Runs jobs in the street |
| `keeper.ts` | Writes the progress into the browser, and notices another tab, a file, or a browser that keeps nothing |
| `leash.ts` | How far the camera is behind the car, when houses are in the way |
| `loop.ts` | Calls the game for each frame, or lets it rest |
| `menus.ts` | Is somebody driving, or which menu is open? And so whether the world moves and is heard |
| `moving.ts` | Puts the player somewhere else, or into something else, while the screen is dark: rescue, map, train, start of a game |
| `navigator.ts` | The way to the next stop: on the maps, and as arrows on the road |
| `neighbours.ts` | All cars of the world in one place, for everybody who asks: who is reckless, who gets paint, who stands in the way |
| `nightLights.ts` | Every lamp that shines at night |
| `pace.ts` | Keeps all frames the same length. See [smooth-frames.md](smooth-frames.md) |
| `passengers.ts` | People who get in and out |
| `playerCar.ts` | The car of the player: moving, and what it hits |
| `policeSystem.ts` | A chase against the clock: messages, the siren and rewards |
| `busSystem.ts` | Lets people get in and out of a bus that the player drives, and pays for them |
| `driftSystem.ts` | Counts the drift points of the player, shows them and pays for them |
| `weatherSystem.ts` | The weather of this moment: onto the roads, into the display, and time for jobs |
| `nearMissSystem.ts` | Looks at every car that is passed, and pays for near misses |
| `danger.ts` | Shows somebody who is chased how near the end is |
| `portraits.ts` | Paints the pictures of the cars in the garage |
| `planeTrips.ts` | Getting into the plane and out of it, and what one is told in the air |
| `rides.ts` | Everything that is driven instead of a car, in one object |
| `screenHost.ts` | What menus may see and do |
| `skyRound.ts` | The rings in the sky, one after the other |
| `balloonField.ts` | Balloons over the island for pilots with a paint gun |
| `freightYard.ts` | Moves the goods: on a crane, on the waggon, and beside the rails |
| `paintGun.ts` | The paint gun of the planes: who shoots, who is hit, and who hears about it |
| `stadiumBall.ts` | The ball in the stadium: who moves it, how others see it, and what one hears |
| `stage.ts` | Scene, camera, light, and the graphics card |
| `starHunt.ts` | Stars to collect |
| `startPoints.ts` | Every ring where something begins: jobs, the garage, the airport, the stadium, stations |
| `stunts.ts` | Jumps, drifts and swimming |
| `surprises.ts` | Tells the player when a surprise is found, and when the mail comes |
| `testDrive.ts` | A drive with parts that are not paid |
| `thiefSystem.ts` | The thief as part of a job |
| `trainTrips.ts` | A trip by train: stations, passengers, coins, steam and sounds |

## `src/game/together`

Other players. See [together.md](together.md).

| File | What for |
|---|---|
| `beacon.ts` | Blue and red lamps on the roof of a player who is the police |
| `bumps.ts` | Bumps between players: noticing them, telling them, and not counting one twice |
| `botCars.ts` | Cars of the computer in the stadium: one computer drives them, all see them, and in the derby they break. What they want says the game |
| `contact.ts` | Whether two players touch, and how each of them bounces |
| `matchPlay.ts` | What every game does for a player: the question, the start, the coins. The rest is in `games/` |
| `othersPolice.ts` | Police that chase somebody else, and what others hear of the own ones |
| `otherCar.ts` | The car of another player: its place, paint, dents, plane, horn, and the picture over it |
| `ownCar.ts` | What others get to know about the car of this player |
| `players.ts` | Everybody else in the room, their names, who leads, and who drives the train |
| `sharedWorld.ts` | Traffic, train and time of day that are the same for all |
| `startPlaces.ts` | Where everybody stands at the start of a game |
| `together.ts` | Only connects: messages to the part that knows about them, and answers for the rest of the game |

## `src/game/together/games`

How a player sees each game: where they stand at the start, what the display says, who is hidden. One file for each game.

| File | What for |
|---|---|
| `ballGame.ts` | Ball in the stadium |
| `copsGame.ts` | Cops and robbers, as the robber and as the police |
| `derbyGame.ts` | Demolition derby: the cars of the computer and their names, who is out, and where they go then |
| `game.ts` | The questions that every game answers, with the usual answers |
| `driftGame.ts` | The drift duel, which is the same job as alone |
| `gangGame.ts` | The getaway gang for one of its members: being stopped, and being freed |
| `hideGame.ts` | Hide and seek: cold and warm, the dark screen, the honks |
| `index.ts` | Which file belongs to which game |
| `paintGame.ts` | Paint in the sky |
| `raceGame.ts` | A race, which is the same job as alone |
| `ranking.ts` | "1. You 1:02 · 2. The Red Bean 1:09" |
| `tagGame.ts` | Tag |

## `src/game/pursuit`

Cars that chase or flee. They know nothing about coins or messages.

| File | What for |
|---|---|
| `escape.ts` | Which street the thief takes, in the city and on free roads |
| `helicopter.ts` | The helicopter of the police: how it flies, its searchlight, and whether the crew sees the player |
| `materials.ts` | Stripes, light bars and bags |
| `police.ts` | When police cars join a chase, when they are shaken off, when they have you, and how they stop you and drive home |
| `policeCar.ts` | One officer: sees late, and has a new idea every few seconds |
| `roadBlock.ts` | What waits on the road ahead: police cars across it with a gap, or spikes; and where that is |
| `roadCar.ts` | A car with real physics and a driver of its own: how he steers, brakes, passes others and backs out |
| `thief.ts` | The thief: the car, and how fast it flees |

## `src/dev`

Only for development; the build leaves it out.

| File | What for |
|---|---|
| `autopilot.ts` | Drivers for the tests: a careful one, a racer and a hunter |
| `again.ts` | A new game in the city of the old one, so that an album need not load everything for each picture |
| `friends.ts` | Players who only pretend to be there, for photos and measurements |
| `index.ts` | Puts `window.bench` on the page |
| `testBench.ts` | The one door for tools. See [testing.md](testing.md#the-test-bench) |
