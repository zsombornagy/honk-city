# Decisions about playing together

Why [playing together](together.md) is built the way it is, what else was possible, and what each choice costs. The two largest ones are
also in [decisions.md](decisions.md), numbers 46 and 47.

## The big ones

### T1. Everybody calculates their own car

**Why.** A steering wheel that answers a moment too late feels broken. This way nobody ever waits for the network.
**Instead of** the same calculation everywhere with only the keys being sent (lockstep, or rollback as in Photon Quantum). Every computer would need
exactly the same numbers: physics, chance, people and the island would have to be written again with fixed-point numbers, and one forgotten
`Math.random` would tear the worlds apart. Also instead of one computer that calculates everything: then three of four drive with a delay.
**Costs.** Two computers see a bump a moment apart. And one could cheat.

### T2. One owner for everything else, instead of agreeing

**Why.** With one owner there is never a question who is right. Two computers that agree need more messages, more waiting, and rules for when they do not.
**Costs.** Every shared thing needs an answer to "what if the owner leaves?". They are in the table [When something goes wrong](together.md#when-something-goes-wrong).

### T3. A star, not everybody with everybody

All guests are connected to the referee, who passes messages on.
**Why.** Three wires instead of six. One computer knows who is there, in which order, and gives the numbers. With a mesh, two could be
connected to the third but not to each other, and nobody would understand what they see.
**Costs.** What a guest says to a guest makes two steps, about a millisecond at home. And without the referee the room is over (T5).

### T4. PeerJS introduces, and nobody else helps

**Why.** Browsers cannot find each other by themselves. A server of our own costs money and somebody who looks after it. The free one was tried
in this home network with another game before. Helpers that lead through the internet (STUN, TURN) are switched off: the wish was "same
home, same network".
**Instead of** a program that one computer has to start: a page from the web may not talk to it without certificates. Also instead of
copying long codes by hand: nobody types those with a steering wheel.
**Not promised:** that nobody else can come in. Without helpers it is unlikely, but a VPN or a large network is also a direct way. The menu therefore
asks to give the number only to people one knows. Asking the referee about each guest is in [future-plans.md](future-plans.md): it would be one more thing to press for children who sit
in one room.
**Costs.** Opening a room needs the internet for a second. If that server disappears for good, one line in `peer.ts` names another one.

### T5. When the referee leaves, the room is over

**Why.** It happens when somebody goes to bed, and then the others open a new room in ten seconds. Nobody loses anything: the save, the
place and the car stay.
**Instead of** choosing a new referee: new wires between the guests, a match without a clock in between, and two who both think it is them. That is the
hardest part of such programs, for something that hardly ever matters here.

### T6. Referee and leader are two roles

**Why.** The window of a computer can be hidden, or it can be stuck. If the referee had to drive the traffic, nobody could move as long as that lasts. The leader changes in a moment, because everybody has all cars already (T8).
**Costs.** The time of day has two masters: chosen by one, counted by the other. That is why a choice has a number.

## What is shared

### T7. Traffic, police, train and time of day are shared; people and cones are not

**Why.** One says "look out, the red car!", and both have to see it. Nobody ever says that about a cone. People are hundreds, and each of them only has to jump
out of the way.
**Costs.** A friend can drive around something that lies on the road only on their screen.

### T8. Those who follow drive the traffic as well

**Why.** Ten messages a second are enough, because in between each car really drives. And the lead can change without a jump.
**Instead of** showing the cars like those of players: six times as many messages for up to fifty cars, and a new leader would first have to find out where each
car wanted to go.
**Costs.** Whatever decides about a car by chance has to be in its row.

### T9. Police belong to the one they chase

**Why.** They have to react to one car, sharply. On its own computer that car is exactly where they think it is.
**Costs.** Four players can have twelve police cars in one city.

### T10. Saves stay with everybody

**Why.** Coins, cars and goals are what players care about most. No message is ever written into them, so no bug in here can destroy them. A match pays coins,
a race is a race with its medal, and the time of day goes on from that of the room: that is all ([Trust and privacy](together.md#trust-and-privacy)).
**Costs.** No common garage, and no job together.

## On the wire

### T11. Two lanes

**Why.** The place of a car from a moment ago is worthless. If the network repeats it, everything newer waits behind it, and the car stops and jumps. What is said
once has to arrive.
**Costs.** PeerJS cannot do that, so `peer.ts` opens the second lane itself.

### T12. Each message says everything

**Why.** A lost one does no harm, nobody has to ask again, and somebody who comes later needs no special greeting.
**Instead of** sending only what has changed: a quarter of the size, but every message then depends on the one before it.
**Costs.** About 30 kB a second for each car. In a home that is nothing.

### T13. Counters, not events

A horn is "pressed 7 times", not "pressed now".
**Why.** It follows from T11 and T12: an event in a lost message would be lost for ever.

### T14. JSON, not bytes

**Why.** One can read it while looking for a mistake, and `readMessage` checks it field by field.
**Costs.** Four to five times the size.

### T15. Every message is checked at one door

**Why.** One wrong number in the physics and a car is at "not a number" for ever. After the door, the rest of the game may believe what it gets. The shapes are
written as data, and TypeScript complains when a field has no check.
**Costs.** Each field is written twice: as a type and as a check.

### T16. Two versions do not play together

**Why.** Then no message ever has to understand an older one. Everybody gets the new version by loading the page again.
**Costs.** `hello` and `no` have to stay as they are for ever. They are the only words that two versions say to each other.

## On the screen

### T17. Guess ahead, then fade the mistake

**Why.** Showing the car where it was would be a few metres behind at full speed, and one would bump into air. A guess is wrong now and then, but only by
centimetres.
**Instead of** showing everything a tenth of a second late, as many shooting games do. There the car next to you is not where you see it.

### T18. Clocks are compared by the fastest message

**Why.** No extra messages, and it repairs itself. The one that was held up the least is the nearest to the truth.
**Costs.** The way there always counts as 20 ms, whatever it really is.

### T19. A bump is noticed by both, and each moves its own car

**Why.** With one judge, one of the two would feel each bump late.
**Costs.** Very rarely both notice different bumps. `hit` and the short pause make sure that at least the same one does not count twice.

### T20. Nobody types a name

A player is "Red Bean", from the car and its paint. The second one is "Red Bean 2".
**Why.** Nothing to type with a steering wheel, no names of people on the way through a network, and one finds the friend by looking
for a red bean.

### T21. A break is not an absence

A car whose computer has a break stands there with ⏸️, is a rock, and cannot be caught.
**Why.** Nothing is calculated there, and that must never be a disadvantage. A menu in the car was a break as well up to version 2.17.2, see [T37](#t37-a-menu-does-not-stop-the-world-of-others).
**Costs.** It could be used to hide. The clock of the robber stops as well, so nothing is gained.

## The games

### T22. A state, not a story

The referee sends how the match stands, again and again, and `MatchPlay` works out what is new.
**Why.** Nobody can miss the start. Somebody who comes back from a menu sees the right thing at once.

### T23. The robber is caught by staying close, not by touching

**Why.** The same rule as with the police of the game, which players know. Touching once would be over in ten seconds, and ramming would be rewarded.

### T24. Shorter against more

180, 120 and 90 seconds against one, two and three. **Not yet proven:** the numbers come from robots. See [future-plans.md](future-plans.md).

### T25. The race is the race that exists

**Why.** Gates, arrows, medals and coins are there and tested. Only "how many gates" has to be sent.
**Costs.** One can also win a medal in it. That is nice. But a race then has two clocks: the medal follows the game time of the own computer, as always, and the
place follows the referee. One clock for both would either stop for nobody in a menu, or make old best times worthless.

A tie is a tie: who was through first within a tenth of a second is not decided by who opened the room. Exact times would need clocks that agree, for something that
two children on one sofa settle better themselves.

### T26. Losing costs nothing

**Why.** Coins buy cars, and nobody should have to be afraid of playing with a friend who is better.

## In the code

### T27. The network knows nothing of the game

`src/link` uses only `src/core`.
**Why.** A room with four players, late messages and broken data can be tested in a millisecond, without browsers. And PeerJS can be exchanged in one file.

### T28. The rest of the game asks, and gets "nobody"

The game never asks "am I in a room?" It asks for `near` or `company`, and alone the list is empty.
**Why.** Otherwise there would be two games in one code, and one of them hardly tested. A recording proves that playing alone is unchanged.

### T29. One class connects, and all others can be tried alone

`Together` once did everything: finding a room, the list of players, bumps, the referee, and the way to the game. Now each of these is a class of
its own, and `Together` only passes on.
**Why.** Everything that is hard about playing together happens *between* moments: *Stop* while an answer is on its way, a bump that both have noticed, a
leader who opens a menu. With four browsers such a moment is luck. Alone, with a clock that the test turns, it is one line.
**Costs.** One more file to open before one sees the whole. That is what [the parts](together.md#the-parts) are for.

### T30. Two kinds of room

`HostRoom` and `GuestRoom` instead of one class that asks everywhere which of them it is.
**Why.** What a guest may believe and what a referee may believe are different questions. In one class each `if` was a chance to mix them up.

### T31. A computer that is stuck counts as one that has a break

There are two ways to be stuck. When only the pictures stop, the computer itself says after a second that it has a break. When everything stops, it cannot say
anything, so all others notice after a second that they hear nothing, and draw the same conclusion each for themselves.
**Why.** The browser stops the pictures of a window that is covered, sometimes without telling the page. Traffic for all of them would stand still.
**Instead of** the referee telling everybody who is stuck: one more message, and no help when the referee is the one.
**Costs.** With a very bad network somebody can look like having a break for a moment. The room still waits 8 seconds before it gives anybody up.

### T32. No number is given twice

**Why.** A number stands for one stay in the room. Late news, the clock of a leader, a place in a race: all of it belongs to a number, and with a used one the new player would
inherit it. That happened: traffic stood still for one player because the new number 1 had a younger clock than the old one.
**Instead of** a second number for each stay in every message. That says the same with more to check.

### T33. The first wish counts, and waits for everybody

**Why.** The wish and the first news of a car travel on different lanes. Without waiting, somebody could start a race and not be in it. Each wish belongs to its
sender and only counts while they are there, or two players would be pulled out of their jobs into a game that nobody there wanted. Later wishes of others
wait behind the first one, in case its sender leaves.

### T34. A car is one shape, not three circles

**Why.** With a circle at the nose, in the middle and at the tail, two buses in the same place could get caught: pushed out of one circle, they were in the next one, back and
forth. In 9 of 560 tried positions they never came out. A box with round ends has no gaps, so there is always a shortest way out, and it is
the same one on both computers.
**Instead of** a special rule for "exactly the same place". That was the first repair, and it only moved the problem a centimetre further.
**Costs.** A little more geometry in `contact.ts`. Traffic and police keep their circles: they are driven by one computer and never start inside of each other.

### T35. Anything can happen between two looks

The referee looks ten times a second. Messages are read at once, so somebody can finish and leave in between.
**Why it is written down.** Two reviews found the same kind of mistake again and again: each part was right, and the tests moved everything in the same tidy
steps as the referee. `tests/togetherRoom.test.ts` therefore uses the real `Together` with chance deciding what comes between two looks, and then
checks results, purses, names and who has wished.
**Instead of** a referee that works through every message as it comes. A tenth of a second is fair for a tie, and one place that decides is easier to check than many.

### T36. The referee says how everybody is called during a game

Names are made from cars ([T20](#t20-nobody-types-a-name)), and with equal cars they are counted. For the length of a game the referee sends the list of who began it, with their cars.
**Why.** Counting only who is there renames the second one when the first one leaves. Remembering who has left works on computers that saw it, and gives another name on one that
came later. Only a list that all have is the same for all.
**Costs.** A few more letters in a message that is sent five times a second.

### T37. A menu does not stop the world of others

With somebody else in the room, the world goes on behind a menu, and the own car brakes until it stands (`Game.running`, `letGo`).
**Why.** Alone, a menu stops everything, and that is good. With others it was strange: a car in the middle of the road suddenly stood like a rock with a sign over it, the
chase of cops and robbers waited for somebody who looked at the map, and in one's own menu the friends froze.
**Except** in the plane and the train: neither can roll to a stop without its driver, so there it is a break as before. Also in the screens for a wheel, which need
all keys for themselves, and in a window that nobody sees, because a browser gives it no pictures.
**Costs.** A menu is no safe place any more. The clock of a job runs on, and the graphics card works behind the menu.

### T38. Everybody is asked

A game begins with a question, and only those who say yes are brought to the start.
**Why.** Before, whoever pressed *Race* pulled all others out of what they were doing, perhaps from the last metre of a delivery.
**Instead of** a vote, where the majority decides for all: four people can do two things at the same time. Also instead of waiting without an end: after 20 seconds
silence means no, or one empty chair would keep everybody from playing.
**Costs.** A game begins some seconds later. Two games at the same time are still not possible: those who said no only drive around.

### T39. The robber's computer drives the extra police

**Why.** Police have to react to every turn of the robber. On any other computer they would follow a guess of where that car is. The code for police that chase the own car and
tell others about it was there already.
**Instead of** the referee, who drives nothing else either, or cars that belong to the traffic of the leader.
**Costs.** The robber could cheat by saying that nobody is at the bumper. So could everybody here, about anything.
