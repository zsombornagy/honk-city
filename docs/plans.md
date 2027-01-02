# Plans: what we have thought about already

[todo.md](todo.md) says what comes next, in one line each. Here is the rest: what players said, what was decided and why, how it could be built, and what is still open. So nobody has to remember it when its turn comes.
Whoever works on something reads its part first, and corrects it. When it is released its part goes away: then the reasons are in [decisions.md](decisions.md).

## More life in the city (2.29.2)

**Said:** first for later, then wanted for sure. It began with "the people could look and behave more realistically" and "the other cars are not driving realistically"; the first half of that is released (2.26.0 to 2.26.2).
**Today:** people are in `src/world/people/`, their poses in `src/graphics/people/pose.ts`. Everybody near by has joints, at most 24. They walk around their block or along their street and never cross one. Traffic is in `src/world/traffic.ts` (city) and `countryTraffic.ts`
(island), one driver is `src/world/driver.ts`, with a real physics, pedals and a steering wheel.
**Bus stops:** a shelter as a new thing beside the road, people with the pose for waiting, and the bus job uses them. So that job looks less made up.
**Zebras:** the difficult part. People need a way from one block to the next, and traffic has to know about them: `agree` in `traffic.ts` decides who is on a crossing, and somebody on foot can be one more who asks there. Cars of players do not have to stop, people leap back as they do today.
**Going around:** police cars can do it already (`passBy` in `roadCar.ts`). For the traffic only when nobody comes the other way, and only after some seconds.
**Parking:** places beside the road as in the real world, a car that stays there, and a person who appears at its door. The driver in the car has to disappear then (`interior.ts` draws them into the car).
**Running away and helping:** the poses for running, falling and getting up exist. New is that somebody looks for whoever lies there and gives them a hand.
**Mind:** together in a room only the cars are the same for everybody, people are not. With zebras that matters: a car that waits for somebody whom the other player does not see looks strange. Perhaps the crossings of people have to come from the clock that all share.

## Shops worth looking into (2.30.0), beautiful or fast (2.30.1), the goods train (2.31.0)

**Shops:** they look empty or alike from near by. Each kind gets a window of its own; the pizzeria and the towers are the ones that were named. `rooms.ts` draws rooms without shapes, so more of them cost little.
**Beautiful or fast:** one choice in the settings for slow computers, and one that looks by itself. What costs the most has to be measured on the old laptop first, never guessed.
**Goods train:** one couples waggons and brings them to a place. The train, the rails and the signals exist.
