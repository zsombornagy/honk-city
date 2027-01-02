# To do

What was noticed while playing, and what an outside look at all pictures found, in the order in which it is done. Each group is one small
release; the numbers of later ones are a plan and may change. `[x]` is done, `[~]` is being worked on, `[ ]` waits, `[?]` is an idea that nobody has decided on. What is released
tells about itself in the news, and its group goes away here some versions later. What was said and decided about each of them, and how it could be built, is in [plans.md](plans.md). More about the ideas, and why each of them waits, is in [future-plans.md](future-plans.md).

## 2.20.0 · A very long highway, and cars for it (released)

- [x] A ring of about 10 km around the whole island, one way, partly on bridges over the sea, with bends that one can take at 300 km/h.
- [x] New cars that are much faster: some reach 300 km/h with a long run-up on the highway.
- [x] At 300 km/h everything still works: walls, loose things, traffic, the camera, and the land that is laid while driving.
- [x] Code review, checks, release.

## 2.20.1 · Near misses (released)

- [x] Coins for a near miss: to pass another car very closely and very fast, without touching it. The closer and the faster, the more, and several in a row count more and more.
- [x] No coins for a trick: not twice for the same car, not for a car that stands, and a crash ends the row.
- [x] Code review, checks, release.

## 2.20.2 · Clearer menus and boxes (released)

- [x] The menu for a chase shows the chosen time without scrolling, on phones too.
- [x] Choosing the job that is already going on offers to go on with it.
- [x] The number of the room stays in sight while others join.
- [x] On a phone the map says “Tap a place”, and names of places are not squeezed.
- [x] A distance and its unit stay on one line.
- [x] The last stop of a job and its total are one message.
- [x] Buttons of two devices with the same number say which device they belong to.
- [x] From inside on a phone: the map covers a gauge, the goal and the menu cover the mirror.
- [x] The gauge of the train is red at full power. Red is for braking.
- [x] The controls speak of the buttons on the screen, and that gears change by themselves with them.
- [x] The garage shows which paint is on the car.
- [x] The rescue duck is a duck at night and not two lights.
- [x] A straight edge between pink and blue on the snow at sunset: looked at. It is a real shadow, of a steep rock face 50 to 70 m behind, and stays.
- [x] The album: “first delivery” shows the last one; three photos cut something off; two are older than the clocks.
- [x] Code review, checks, release.

## 2.21.0 · Front doors (released)

- [x] Doors and garages are connected to the road: an apron at the garage and the fire station, a worn path at every door of a village.
- [x] Zebras and arrows fit the crossing: none into the grass, a bridge counts as a road.
- [x] Code review, checks, release.

## 2.21.1 · Walls with a story (released)

- [x] Plain walls get a darker foot, a shadow below ledges and here and there a trace of rain.
- [x] Shops at a corner look to both streets, and towers have an entrance.
- [x] Code review, checks, release.

## 2.22.0 · At the water (released)

- [x] A fishing spot at Lake Splosh.
- [x] A beach with some life in the south.
- [x] A bar at the river, with a view of the train.
- [x] Code review, checks, release.

## 2.22.1 · Places that are used (released)

- [x] Squares and the school yard look used. At dusk the bar at the river stands out.
- [x] Forests in groups with gaps, and layers in the rocks.
- [x] Code review, checks, release.

## 2.22.2 · Over the engine (released)

- [x] From inside Flaming Fred and the muscle car one sees the road over the engine. Measured in all cars, and a test holds it.
- [x] Code review, checks, release.

## 2.22.3 · Take it with you (released)

- [x] Save the progress to a file, and load it again, also on another computer. The coins are not easy to change in it.
- [x] Code review, checks, release.

## Faster checks before a release (done)

- [x] Tests that only look at what happens do not draw the city: 6 seconds to start and not 47.
- [x] Parts that do not need each other run side by side: one command for all.
- [x] Find out why the graphics of the virtual machine get stuck: a fault in its driver, after much work on the graphics card. The tests do not use the card any more.

## 2.22.4 · Lights on, and no waiting (released)

- [x] No splinters fly through the cabin after a crash, and no engine tray sticks out.
- [x] The headlights are on in the tunnel by day too.
- [x] The sound is there at once after the menu. In Safari on a Mac it came late, because the game switched the sound of the browser off in the menu.
- [x] The garage opens at once: the graphics card learns to paint its pictures beforehand.
- [x] With a controller or a wheel one gets to every car in the garage, also to those that are still too dear, and the way up leaves no row out.
- [x] The red frame around a button is equally wide on all sides.
- [x] Code review, checks, release.

## 2.22.5 · Wet wheels (released)

- [x] One can drive slowly through all water near a shore: lake, sea and ponds. Only far out it is deep and the car is brought back. Under a bridge with enough room too.
- [x] With a game controller one chooses a target on the map directly with the stick.
- [x] White arrows painted on the four lanes of the Whoosh Ring say that it is one way.
- [x] A new README: what it is, why it is interesting, how it was built with AI, and a short film. How to play has a page of its own.
- [x] The red arrows on the road that show the way are a choice in the settings, and off at first. The round map still shows the way.
- [x] The car can only be fixed when it is slower than 30 km/h, and while it is being fixed it brakes as with the handbrake.
- [x] Code review, checks, release.

## 2.23.0 · Loops and paint (released)

Why the one there is now is not: it is slower than the fast cars (115 to 215 km/h), gas always means up and brake always means down, and it does everything that is exciting by itself.

- [x] Flying feels like flying: up and down with the stick, the gas only for the speed. Diving makes fast, climbing costs speed, loops and rolls are possible. No easy mode: this is the only way to fly.
- [x] With a steering wheel: the wheel leans the plane, the gas pedal lifts the nose, the brake pushes it down, the gear stick is the lever for the power (1 slow, 6 full), paddles do the same without a stick. The horn button shoots, the handbrake button rolls. Which pedal is up, and where the power is, stays easy to swap, because only a real wheel shows whether it feels right.
- [x] With a controller: the left stick leans and lifts, the triggers are the power, one button shoots. With keys: arrows, W and S for the power, Space shoots.
- [x] Different planes that one chooses at the airport, for example a stunt plane, a fast jet, and a seaplane that lands on water.
- [x] A paint gun on the planes: whoever is hit gets blots of paint in the colour of the other player, and everybody in the room sees them. Nobody crashes from it. It paints cars on the ground as well, those of other players, the traffic and the police; a hit on a player counts the same in a car as in a plane. Cars cannot shoot back at first.
- [x] A game for it when playing together: the first one who has hit others ten times wins. It counts hits that one lands and not those one takes, so it works for two, three and four, and nobody is out and has to watch. Everybody sees the score all the time. Alone there are balloons to hit.
- [x] After a hit that plane cannot be hit for two seconds, or one unlucky player would be everybody's ten points.
- [x] Paint comes off again: by landing on water, or with the button that mends the car.
- [x] Code review: 13 findings.
- [x] All 13 fixed.
- [x] A last look of the review at the fixes: 4 more, fixed as well.
- [x] Browser tests for them, and new pictures of the planes and the menus.
- [x] Release.

## 2.24.0 · The Rumble Bowl (released)

For two to four players in one room. What is missing of four, the computer can play.

- [x] A stadium on the island: field, walls, two goals, an audience, and a road to it.
- [x] Ball: a ball as large as a car, two goals, two teams. One against one, two against one and two against two. The first team with five goals wins. Also there for whoever plays alone.
- [x] The computer drives for a team that has one player less, if everybody wants that.
- [x] Tag: whoever is "it" has to touch somebody, and then that one is. The longest time without being "it" wins. For a moment after a touch nobody can be tagged back.
- [x] Hide and seek: some seconds to hide the car, with a dark screen for the seeker. Who is found helps to seek. Names and pins on the map are gone meanwhile.
- [x] The menu of the room gets a page for games, because there are more than fit beside each other.
- [x] Documents and news.
- [x] Code review: 9 findings.
- [x] All 9 fixed.
- [x] A last look of the review: 3 more, fixed as well.
- [x] Playing together once more with all parts, and pictures.
- [x] Release.

## 2.25.0 · The tuning shop (released)

Every part has a good side and a bad side. So there is no best car, only one that fits what somebody wants to do: race, climb, play ball, crash or look silly.

- [x] Engine: a strong one is fast but heavy in the nose and spins its wheels, an electric one starts like a rocket but has a low top speed, a small one is slow but makes the car light and nimble.
- [x] Tyres: racing tyres hold on the road and slip on grass, big ones climb everything and are slow in bends, hard ones slide beautifully and stop late.
- [x] Spoiler: presses the car onto the road in fast bends, and costs top speed. Small, large and ridiculous.
- [x] Springs: low is calm in bends and bumps on every kerb, high climbs and jumps well and leans over.
- [x] Gears: short ones start quickly and end early, long ones are slow to start and go on for ever.
- [x] Body: light breaks sooner and is pushed around, armoured is slow and pushes the others. And every car can be stretched into a limousine: very calm, and no bend is wide enough.
- [x] To look at: rims, stripes and stickers, neon light below, exhausts, a hat on the roof. They change nothing and cost little.
- [x] The weight also counts with the ball in the stadium: a heavy car pushes it harder.
- [x] Parts cost coins. Bars show before one buys what gets better and what gets worse, and a test drive is free. Each car keeps its own parts.
- [x] Others in the room see all of it. For races one can agree on cars without tuning.
- [x] A test drives every mix of parts around the same courses: none may win everywhere.
- [x] Code review: 10 findings.
- [x] All 10 fixed.
- [x] A second look of the review: 7 findings, all fixed.
- [x] All browser tests again. No release waits for pictures any more: they are taken in one go at the end of this list.
- [x] Release.

## 2.26.0 · A city that seems alive (released)

Said by players: the other cars do not follow real physics, they go as if on rails. The people do not look real, and they walk right through a car that is parked on the pavement.

- [x] First find out what looks wrong, before anything is changed: asked the players, and read how cars and people move.
- [x] People never walk through a car: they go around one that is parked on the pavement, or wait.
- [x] Cars come off their rails: all of them get the same physics as the police and the player. They have weight, steer with their front wheels, and a hit pushes them as it would push a real one.
- [x] Cars: soft starting and braking with the nose going up and down, leaning in bends, slowing down before a bend and not in it, a gap that grows with the speed.
- [x] People look more real: bodies with true proportions, faces, hair and clothes, tall and small, old and young. Today each one is a single stiff shape.
- [x] Proper animations: knees, hips, elbows and a neck that bend. Walking without sliding feet, running, standing, waving, cheering, leaping aside, falling and getting up, and one goes over into the other softly.
- [x] A good balance: only the nearest people get joints, the others are even simpler than before. Measured: all cars of the city take 0.04 ms for each picture and the people hardly more than before, so every car has real physics.
- [x] Code review: 7 findings in two rounds, all fixed, each with a test.
- [x] All browser tests once more.
- [x] Release.

## 2.26.1 · Somebody with something to do (released)

- [x] Cars: indicators before a turn. Everybody decides where to go before the junction, and on every computer the same.
- [x] The drivers in the cars look like the people on the pavement.
- [x] Every driver a little different: one in a hurry, one who is careful, one who honks.
- [x] People with something to do: two who walk together and stop to talk, looking into shop windows, and at a phone.
- [x] The big lamps of the stadium light up the field at night, and the audience jumps when there is a goal.
- [x] Code review: 11 findings in two rounds, all fixed.
- [x] All browser tests.
- [x] Release.

## 2.26.2 · Dogs and photographers (released)

- [x] Dogs on a leash, who sit down when their owner stops.
- [x] People sit on the benches.
- [x] People stop and take a picture of a funny car.
- [x] Code review: 5 findings, all fixed. All browser tests.
- [x] Release.

## 2.26.3 · A better game with the ball (released)

Said by players: the stadium is too small to drive around in, the ball is too big, and when it flies to the goal it goes over all cars and nobody can do anything.

- [x] The field is a good deal larger, and the goals are lower.
- [x] A smaller ball that stays lower: it bounces and rolls more than it flies.
- [x] Cars can jump in the stadium, with one button, to reach a ball in the air or to save a goal. On the keyboard, the gamepad and the steering wheel.
- [x] No dents and no broken cars in the stadium while the ball is played.
- [x] The cars of the computer can do the same, and the audience has more seats.
- [x] Code review: 12 findings in two rounds, all fixed. All browser tests, and whole games of the computer against itself.
- [x] Release.

## 2.26.4 · Parts that one sees (released)

- [x] The test drive says what is tested: the name of the part, and what gets better and worse.
- [x] Engines: a big one that sticks out of the bonnet, a battery with a cable, a tiny one that rattles. Each with a sound of its own.
- [x] Iron body: plates with rivets and a ram in front, which fits the derby. Paper body: folds and sticky tape.
- [x] Racing tyres are smooth and wide, and bath soap leaves bubbles.
- [x] Stripes are only on the paint and not on the windows, and one sees them from inside, on the bonnet. So one also sees the engine and the ram from there.
- [x] Code review: 12 findings in two rounds, all fixed, with tests on every car. All browser tests.
- [x] Release.

## 2.26.5 · A shop to look at (released)

Said by a player: the shop is a lot of text on many buttons, and one has to open each of them to see what it looks like and what it does.

- [x] The car stays large on one side, and wears each part as soon as one comes to it, with what gets better and worse beside it. Nothing has to be opened.
- [x] Small pictures of the own car with every part instead of sentences, only with a name and a price.
- [x] The same with the keyboard, the gamepad, the steering wheel, the mouse and on a phone.
- [x] Code review: 6 findings, all fixed. All browser tests.
- [x] Release.

## 2.26.6 · Into the deep (released)

Said by players: one should get much further through water, and much slower where it is deep.

- [x] Water has a depth that counts: up to the wheels it splashes, up to the doors the car crawls, and only where it is over the roof the rescue duck comes.
- [x] One sees it: a bow wave and bubbles. Cars for rough ground and those on stilts get further.
- [x] The same in the sea and in the lake. The river stays shallow, and the police turn around: they have a boat.
- [x] Code review: 6 findings, all fixed. All browser tests.
- [x] Release.

## 2.26.7 · One place for all games (released)

Said by a player: games should also be there for one alone against the computer, and with four people perhaps only two want to play ball. It should be easier to choose.

- [x] First in the code: each game is a thing of its own with the same few questions, instead of many places that ask which game it is. Then the menu and the derby are easier.
- [x] One list of games with pictures: first the game, then who plays, then start. The chase by the police is in it as well.
- [x] Ball alone against the computer.
- [x] In a room one chooses who plays. The others drive around as before, and the computer fills empty places.
- [x] A ring in front of the stadium begins a game, too.
- [x] Code review: 5 findings, all fixed. All browser tests.
- [x] Release.

## 2.27.0 · Demolition derby (released)

- [x] An arena with walls and an audience: the Rumble Bowl, which is large enough now. And cars can jump in it.
- [x] Everybody against everybody: whose car is broken is out, and the last one that still drives wins. Nobody can mend a car in it.
- [x] Cars of the computer fill the arena up to eight, so it is fun for two and also alone.
- [x] Who is out does not have to wait: after a few seconds the car is whole again, stands at the gate and can go anywhere.
- [x] Code review: 9 findings, and 2 more in a second look at the fixes. All fixed. All browser tests.
- [x] Release.

## 2.27.1 · A clean workshop (released with 2.28.0)

Wanted after the games: everything in order again, so that it is a good piece for a portfolio as well.

- [x] A big review of all changes since 2.22, not version by version but as a whole. Three mistakes found and mended.
- [x] Files that had grown too large are one file for each thing now: parts on cars, people, and three systems out of `game.ts`. What both kinds of drivers had twice is there once.
- [x] The documents compared with the code and corrected. Tests now hold the names and numbers in them.
- [x] Nothing that a player notices.

## 2.28.0 · Police with five levels (released)

- [x] The longer one gets away, the higher the level, and the more coins: more cars, faster cars, road blocks, spikes on the road, and a helicopter with a searchlight. And a chase without an end.
- [x] Together: all players flee as one gang, and whoever gets away last brings the coins for all. Who was caught can be freed.
- [x] Cops and robbers with the same levels, if one chooses them. Players who are the police honk for a road block. The helicopter comes by itself with the fifth star.
- [x] Code review, checks, release.

## 2.29.0 · Drift points (released)

- [x] Long and clean slides bring points, with a multiplier that grows with every bend and is lost at a touch.
- [x] Three courses for drifting with medals: down the bends of the mountain road, over the pass, and around the speedway.
- [x] Together: a drift duel on the same course at the same time, with the points of all on the screen.
- [x] Code review, checks, release.

## 2.29.1 · Rain, ice and fog (released)

Weather that comes and passes by itself, as in the real world, and changes how a car drives. Mostly the sun shines.

- [x] Rain: wet roads hold less, and brakes need longer. Puddles splash, and wipers go in the view from inside.
- [x] Ice: one slides at every bend. Only up in the mountains, and in cold nights until the morning sun.
- [x] Fog: early in the morning, by the water and in the valleys. One sees only the next hundred metres, and lights become important.
- [x] It follows a pattern that one can see coming: clouds gather, it rains for some minutes, and the road dries again. Nothing to choose in a menu.
- [x] Everybody in a room has the same weather, and the other cars drive more carefully as well.
- [x] Code review, checks, release.

## 2.29.2 · More life in the city (released)

- [x] Bus stops with a shelter, and people who wait there. Somebody who drives the bus can pick them up.
- [x] Zebras that people cross: they look first, and cars wait for them. Whoever drives on makes them leap back.
- [x] Cars go around somebody who stands in the way, instead of waiting for ever.
- [x] Places to park along the streets: a car stops there, somebody gets out, has something to do, and comes back.
- [x] People run from a car that slides, and help each other up.
- [x] Code review, checks, release.

## 2.30.0 · Shops worth looking into (released)

- [x] Everything behind glass on the ground floor is more detailed and more realistic, and no longer like a child's drawing: all shops, the bottom floor of
  the towers, and Pizza Boing. Shelves with depth, goods that one recognizes, light.
- [x] Every kind of shop has its own goods: books, bread, socks, fishing things. Towers have a lobby behind the glass, and Pizza Boing an oven and a counter.
- [x] Code review, checks, release.

## 2.30.1 · Beautiful or fast (released)

- [x] The picture gets better again after a slow moment.
- [x] A choice “beautiful / fast” in the menu.
- [x] Code review, checks, release.

## 2.31.0 · The goods train (released)

- [x] Load something at one station and unload it at another: an open waggon, a crane at every station, and goods that are fragile, heavy or melt.
- [x] Code review, checks, release.

## Pictures of everything, when the rest is done

- [x] Faster: one loaded game begins again for every picture. Ten screens take two minutes, and not six and a half.
- [x] The album of screens is new, and the race of four has its picture again.
- [x] The album of photos: all 1,388 are new, with goods, rain, fog and ice. Looked through by day and by night.
- [x] Six of them were framed badly (a tree, a post or a car in front) and are taken again. The camera now looks for a place with nothing in front of it, and leaves out people who sit in a car.
- [x] The ten pictures of the README are new. Taking them needs two minutes now and not sixteen.
- [x] The film of the README is new, with the flight at its end.
- [x] How to take the whole album on a real Mac with one command, in four minutes and not in 52: written down in `docs/tools.md`.
- [x] Into `main`, together with the tidying below.

## The big tidying

First the code:

- [x] The menus in parts: how one moves through them, where each button leads, and every screen as a function of its own.
- [x] The game in parts: menus, saving, displays, events of the browser, all cars. With tests that were not possible before.
- [x] Buying in the garage is a rule now, with tests.
- [x] The other large files: damage and repair of the car, the rings, the end of a race, the input, the lamps, the cockpit, and the robots for playing together. `together.ts` stays as it is, because it only connects.
- [x] The proof that everything is as it was: 4,841 recorded moments are the same before and after. Only the number of the version is another one.
- [x] All robots have played the whole game once, also with the new checks for 2.31.1. All good.
- [x] A review of everything from the last days, in two rounds. The first found eight things, all in tools and documents. The second looked at everything since 2.20 together and found five real mistakes, each where two features meet.
- [x] 2.31.1 "Fair for everybody": those five mistakes, each seen fixed by a unit test or in a real browser.
- [x] A second review, by another program. Three of its five points were right and are fixed, with tests that failed before: maps and progress with the game open in two windows, and a gap in the test of the imports. The other two are in `docs/plans.md`.
- [x] The source is public. All versions of all files, all messages and all authors were searched for private things: there are none. And there is a `LICENSE` now: everybody may read and try the code, and asks before using it for more.
- [x] A last look at the whole change, without findings, and the release.

Then the documents, when the code stays as it is:

- [x] Charts: the whole project, the start, who needs whom, which menu leads where, the way of a change until it is online.
- [x] How a picture is made, step by step with screenshots: shapes, colours, light, shadows, corners, glow; and which part costs how much.
- [x] How loading works, in detail: what happens in which order, what waits for what, and where the time goes.
- [x] How a steering wheel is handled, in detail: from the numbers of the browser to the wheels of the car.
- [x] All tools and tests: what each one is for, why it was built, how it works inside, and what it has found.
- [x] A fresh checkout has everything that is needed to go on: no helper, rule or note that only exists on this computer. Tried out with a real fresh clone.
- [~] All documents once more. The owner reads them now and says what should change.

## 2.31.2 Every coin counts

- [x] The findings of a third review: what was right and matters is fixed, and most of it has a test now (not the sounds and the release tool). What was left out, and why, is in `docs/plans.md`.
- [x] The robots for maps, jobs, loading and playing together.
- [x] The code review found nothing, and 2.31.2 is online.

## 2.31.3 The goal counts

- [x] The findings of a fourth review: most are fixed, each fix for players with a test. What was left out, and why, is in `docs/plans.md`.
- [x] The robots for maps, menus, jobs and playing together.
- [ ] More reviews and wishes, then the code review and the release.

## Ideas, not decided yet

- [ ] Steam, or another shop, one day. Only a thought so far. Because of it the licence keeps all rights.
- [ ] Derby: whoever is out can sit in the stand, look on, and throw tyres into the arena with the horn. Left out of 2.27.0, because driving on is more fun than waiting.
- [?] More to do up there: races through the rings against the clock, dropping parcels, putting out fires from the air.
- [?] Split screen: two players on one computer.
- [?] The story of this project for the portfolio, with a short film.
- [?] Playing together with friends in other houses.
- [?] A garage with a name for each player.
- [?] Ramps, pins and parcels on maps of real places.
- [?] Say again how to get the first pizza when nothing happens for a while.

## Ideas for players who want a challenge, not decided yet

- [?] Race against a ghost: the own best drive, or that of somebody else at home, goes along as a see-through car. With a table of the best times.
- [?] Build your own track: put down ramps, loops, gates and walls, race on it, and give it to others as a file.
- [?] A racing league: drivers of the computer who race for real, from the village cup to the big final, each with a car and a way of driving.
- [?] Program a car: a few lines or blocks tell it when to steer and brake, and then the own robot races against those of the others.
- [?] Replay: see the last jump or crash again in slow motion from every side, and save it as a picture or a short film.
