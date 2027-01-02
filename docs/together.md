# Playing together

Up to four people, each at a computer of their own in the same home, drive through one Honk City. *Play together* in the menu: one
opens a room, the others type its four digits. This page explains every part of it for somebody who has to change or to check it.
Why it is built like this, and what else was possible, is in [together-decisions.md](together-decisions.md).

1. [The idea in three sentences](#the-idea)
2. [The parts](#the-parts)
3. [Getting into a room](#getting-into-a-room)
4. [Every message](#every-message)
5. [Who owns what](#who-owns-what)
6. [Showing what is somewhere else](#showing-what-is-somewhere-else)
7. [Touching each other](#touching-each-other)
8. [The games](#the-games)
9. [One frame, and one beat](#one-frame-and-one-beat)
10. [When something goes wrong](#when-something-goes-wrong)
11. [Trust and privacy](#trust-and-privacy)
12. [What the rest of the game does differently](#what-the-rest-of-the-game-does-differently)
13. [Numbers to turn](#numbers-to-turn)
14. [How it is tested](#how-it-is-tested)
15. [Adding something](#adding-something)
16. [For a review](#for-a-review)

## The idea

1. **Everybody owns their car.** Its physics run only on the computer of its driver, so it reacts at once, however slow the
   network is. The others get to know where it is, and draw it.
2. **Everything else has one owner at a time**, and that computer tells the others. Nobody votes, and nothing is agreed upon.
3. **There is no server of ours.** One browser talks to the other.

Whoever plays alone notices nothing of all this: no code of it runs, and nothing is asked from the internet.

| Word | Meaning |
|---|---|
| **Room** | Everybody who plays together at the moment |
| **Referee** | The computer that opened the room. Always number 0, for as long as the room exists |
| **Guest** | Everybody else. Numbers from 1 on, in the order in which they come. No number is given twice |
| **Leader** | The computer that drives the traffic for all. It changes: the lowest number that has no break |
| **Break** | The world of a computer stands still: its window is hidden, it has no pictures, somebody sets up a wheel, or has a menu open in the plane or the train. A menu in the car is **no** break |
| **Wire** | The connection of two computers |
| **Match** | One game: cops and robbers, a race, paint, ball, demolition derby, tag, hide and seek, the getaway gang, or a drift duel |
| **Bot** | A car in the stadium that the computer drives, because there are not four people |

Referee and leader are different things on purpose. The referee is about *who is here* and has to stay the same. The leader is about *who
has time to calculate*, and changes with every break.

## The parts

```mermaid
flowchart TB
  subgraph link [src/link: no game, no graphics]
    peer[peer.ts<br>PeerJS] --> lobby[lobby.ts<br>the way in and out]
    room[room.ts<br>who is there] --> lobby
    messages[messages.ts<br>what is said] --> room
    track[track.ts<br>between two messages]
  end
  subgraph rules [src/rules]
    oneGame[games/<br>the rules of each game] --> match[together.ts<br>asks, waits, ends] --> referee[referee.ts<br>starts, stops, tells]
  end
  subgraph game [src/game/together]
    together[together.ts<br>only connects]
    together --> players[players.ts<br>who is there, who leads] --> otherCar[otherCar.ts]
    together --> ownCar[ownCar.ts]
    together --> bumps[bumps.ts] --> contact[contact.ts]
    together --> sharedWorld[sharedWorld.ts]
    together --> othersPolice[othersPolice.ts]
    together --> matchPlay[matchPlay.ts] --> view[games/<br>how each game looks] --> startPlaces[startPlaces.ts]
  end
  screens[src/ui/togetherScreens.ts<br>src/ui/gameScreens.ts]
  lobby --> together
  track --> otherCar & othersPolice
  referee --> together
  match --> matchPlay
  together --> screens
```

| File | Knows | Does not know |
|---|---|---|
| `src/link/peer.ts` | PeerJS, the browser | What is sent |
| `src/link/lobby.ts` | One is alone, on the way, or in; attempts, *Stop*, giving up | Words, menus, the game |
| `src/link/room.ts` | Numbers, who hears what, who is gone. Two classes: `HostRoom` and `GuestRoom` | PeerJS, the browser, the game |
| `src/link/messages.ts` | The form of every message | What it is for |
| `src/link/track.ts` | A moving point with a direction | Cars |
| `src/rules/games/` | The rules of each game, one file for each | Other games, network, graphics |
| `src/rules/together.ts` | What all games have in common | Which game it is |
| `src/rules/referee.ts` | Which game may start, and when to tell how it stands | Who hears it |
| `src/game/together/players.ts` | The cars of the others, names, who leads, who drives the train | What is sent |
| `src/game/together/ownCar.ts` | How the own car becomes a message | Who hears it |
| `src/game/together/bumps.ts` | When a bump is new | The formula (`contact.ts`) |
| `src/game/together/sharedWorld.ts` | Traffic, train, time of day | Who leads. It is told |
| `src/game/together/othersPolice.ts` | Police of others | |
| `src/game/together/matchPlay.ts` | The question, the start, the coins | Which game it is |
| `src/game/together/games/` | How one game looks for a player | The rules |
| `src/game/together/together.ts` | All of these, and the rest of the game | How any of them works |
| `src/ui/togetherScreens.ts` | `TogetherView`: what the menu of the room may see and press | Everything else |
| `src/ui/gameScreens.ts` | `GamesView`: which games there are, who could play, what was chosen | Any game by its name, except that some have courses |

The layers are checked by `tests/architecture.test.ts`. `link` may only use `core`.

## Getting into a room

Browsers can talk directly (WebRTC), but somebody has to introduce them. The free server of [PeerJS](https://peerjs.com) does that.

```mermaid
sequenceDiagram
  participant A as Referee
  participant S as PeerJS server
  participant B as Guest
  A->>S: I am honk-city-4711
  B->>S: I look for honk-city-4711
  S-->>A: addresses of B
  S-->>B: addresses of A
  A->>B: a direct wire, inside of the home
  Note over S: is not needed any more
  B->>A: hello, version 2.15.0
  alt same version, and a place is free
    A->>B: welcome, you are 2, here are 0 and 1
    A->>A: tells 1: joined 2
    A->>B: sky: the time of day
  else
    A->>B: no: full, or another version
  end
```

1. **The number.** Four random digits. The name on the server is `honk-city-` with these digits, because that server is shared with programs of
   other people. When a number is taken, the next one is tried, up to six times.
2. **The wire** has two lanes, see [below](#two-lanes).
3. **Hello.** Until the referee has answered, the guest is not in. *Stop* closes the wire also at this moment.
4. **Every number is given once.** Also somebody who comes back gets a new one. The two lanes do not wait for each other, so old news of
   somebody can arrive after they have left; no new player can then be taken for the old one.

*Stop* also stops the search itself: the server is not asked any more, and nothing is left waiting. Each step has a patience of its own: 12
seconds for the server, 12 for the way to the room, 12 for the welcome. Whoever is refused hears why, and then the referee closes the wire.

`Lobby` knows how far one is. It is always one of four states, and `trouble` says why one is alone again if nobody wanted that:

```mermaid
stateDiagram-v2
  [*] --> alone
  alone --> opening: open a room
  alone --> joining: type a number
  opening --> open: the room is there
  joining --> open: welcome
  opening --> alone: stop, or any trouble
  joining --> alone: stop, or any trouble
  open --> alone: leave, the referee leaves, 8 s of silence
```

A slow answer can belong to an attempt that was given up long ago. So every attempt in `Lobby` has a number, and an answer with an old number is closed
and forgotten.

**Leaving.** `bye` is sent, and the wire is closed 0.3 s later so that it still arrives. Closing the page does the same (`pagehide`).

## Every message

All are JSON. `readMessage` (`src/link/messages.ts`) is the only door: what it does not know or does not like never reaches the game.

| Kind | From → to | Lane | When | What for |
|---|---|---|---|---|
| `hello` | Guest → referee | Safe | Once | The version |
| `welcome` | Referee → guest | Safe | Once | Your number, and who is there |
| `no` | Referee → guest | Safe | Instead | Full, or another version |
| `joined`, `left` | Referee → guests | Safe | When it happens | |
| `bye` | Both | Safe | At the end | |
| `car` | Everybody → all | Fast | Every frame, but no more than 90 times a second; 4 times a second in a break | Where a car is, and everything one can see of it |
| `world` | Leader → all | Fast | 10 times a second | Traffic, the train, the clock |
| `sky` | Referee → all | Safe | When chosen, and when somebody comes | The time of day and the count of days, with a number |
| `police` | Who is chased → all | Fast | 20 times a second while police are there | Their places, whether they howl, spikes on the road, and the helicopter with its light |
| `push` | Who has hit → owner | Safe | At a bump | A car of the traffic or the police slides away |
| `hit` | Who has noticed → the other one | Safe | At a bump | Two players |
| `ball` | Leader → all | May get lost | 30 times a second while it moves | Place and speed of the ball in the stadium, and all goals since the room is open |
| `bots` | Leader → all | May get lost | 30 times a second | Cars of the computer in the stadium |
| `shots` | Whoever shoots → all | Safe | With every blob | Where blobs of paint begin, and how they fly |
| `splat` | Whoever shoots → all | Safe | At a hit | Who was hit, where on the plane or car, in which colour, and whether it counts |
| `wish` | Guest → referee | Safe | When pressed | Start or stop a game, yes or no to the question of somebody else |
| `match` | Referee → all | Safe | 5 times a second, and at every new phase | How the game stands |

### What is let in

Every number has a limit that fits its meaning (`SHAPES` in `messages.ts`). It is not there to find cheaters, but so that nothing can
break or slow down the game of somebody else.

| What | Limit |
|---|---|
| Places | 20 km from the middle |
| Speed | 500 m/s |
| Texts | 40 letters. They are only looked up in lists, never shown |
| Cars of the traffic | 60 in the city, 60 on the island; the leader sends 16 and up to 36 |
| Police cars of one player | 8; four chase at most, and two stand in the way |
| Rows (a car of the traffic, the police, the train) | Every number has its own limit. A row that is too short makes the whole message worthless; an empty one is a car that is not there |
| Players | Three others, however many a referee announces |
| Course of a race or a drift duel | One that exists for this game, or the whole match is not believed |
| Players, cars and results of a match | Everybody once, no more than four together, no time below zero |

Whoever knocks and does not say `hello` within 8 seconds is sent away, whatever else they say.

### Two lanes

- **Fast:** never repeated and not in order. When 64 kB are waiting already, the network is jammed, and nothing more is added. Where a car was a moment ago is worthless, and waiting for it would hold up what is new.
  Each of these messages says everything again, so one that is lost does no harm.
- **Safe:** arrives, and in order. For what is said once.

PeerJS offers only "unordered", which still repeats. So `peer.ts` opens a second channel itself (`negotiated`, `maxRetransmits: 0`). Until
that one is open, everything goes through the safe one.

### Who hears what

Every guest has one wire, to the referee. The referee passes on what is for the others and writes the number of the sender on it. `push` and
`hit` have a `to` and go only there. A guest cannot speak for somebody else: the number belongs to the wire, and a letter that already has one from a guest is thrown away.
`sky` and `match` count only from the referee, on both sides.

### Counters instead of events

`car` contains `honks` and `swims`: how often, not "now". The message can be lost, and the next one still says that the number has gone up. For the same
reason the race sends the number of gates and not "gate passed".

## Who owns what

| What | Owner | The others |
|---|---|---|
| A car, its paint, damage, horn, plane | Its driver | Show it |
| Traffic in the city and on the island | The leader | Drive the same cars by the same rules, and are put right |
| The train without a driver | The leader | Let it roll, and are put right |
| The train with a driver | The driver | The same |
| Police that chase somebody | The one who is chased | Show them |
| The time of day, and the weather with it | The referee chooses the time, the clock of the leader goes on | Take it over |
| The rules of a match | The referee | Show it |
| People, cones, trees, birds, stars, coins, jobs, goals, saves | Everybody for themselves | Never hear of it |

**The leader** is the lowest number that has no break. Everybody works that out for themselves from the same facts, so nobody has to be
elected. For a moment two computers can both think that they lead: they hear of a break a little apart. That does no harm, because each one takes
`world` only from the leader it sees, and a car is never more than some centimetres apart.

**People and cones** are not shared. There are hundreds, nobody compares them, and they only have to jump away from every car, which they do. What
a friend knocks over does not count here, and what friends do far away cannot be heard.

**The time of day** needs a number (`choice`). The referee chooses it, and at that moment somebody else may lead, whose next message
still has the old time. News with a lower number than the last choice does not change the sky.

## Showing what is somewhere else

### Cars: `track.ts`

A message is always a little old, and sometimes late or lost. `Track` goes on from the last one:

- **Where is it now?** Its place, plus speed times age. With the turn of the car as well, so it does not leave a bend on a straight line.
  Never more than a quarter of a second ahead; then it stops.
- **How old is the news?** The two clocks have nothing to do with each other. Of all messages the one that needed the least time tells how far
  the clocks are apart; every other one was held up on the way by what is more. Clocks drift, so this is forgotten very slowly.
- **It was somewhere else.** The mistake is not corrected at once but fades, to a third within about a tenth of a second. More than 12 metres are no mistake but a
  jump on the map.
- **Older news** than the last is thrown away.

At 20 m/s, with a message in five lost and delays up to 80 ms, the shown car is less than 60 cm from the real one and never jumps
(`tests/link.test.ts`).

### Traffic: `driver.ts`, `traffic.ts`, `countryTraffic.ts`

Traffic is not only shown. A computer that follows runs the **same code** as the leader: its cars steer, brake for everybody and
turn. `follow()` puts each one right ten times a second, softly. So a car moves smoothly between two messages, and whoever takes over the lead
has everything already.

- A row has the place, the speed, how it slides, and **where it wants to go next**. Chance decides about that, so it has to be sent.
- On the island a car only exists near a player. The leader keeps a number of cars around **each** player, also around
  somebody in the train or the plane.
- An empty row is a car that is not there. Its number stays, because a `push` names it.

### Police: `othersPolice.ts`

Shown with a `Track` like the cars of players. Gone when nothing was heard of them for a second.

## Touching each other

### Two players: `contact.ts`

Both computers see the same two cars, a moment apart. Each one moves **only its own** car, with the same formula, so the result fits.

1. Every car is a box with round ends: everything that is nearer than its radius to its middle line. The shortest way between two middle lines
   says where they touch, and in which direction each is pushed.
2. Who notices first bounces, and sends `hit` with what it means for the other one.
3. The other one either has noticed it too and has bounced already, or does it now. For 0.3 s after a bump the same two do not count
   another one.
4. The heavier car is pushed less. Both are pushed out of each other by a little more than half.
5. Somebody with a break is a rock: not pushed, not dented, and the other one gets out of the way alone. Whether it is a break
   is asked at the moment of the bump, and not remembered from the last frame.
6. In a pile-up one bump is calculated after the other, each with the car where the one before has left it.
7. Two cars that stand inside of each other, for example on the same spot after a jump on the map, part to their sides, which is the
   shortest way out. The car with the lower number always goes to the same side, because two computers that see the cars a few
   centimetres differently must not choose the same side for both. They are apart after two steps at most.
8. On a slow computer two fast cars can be deep in each other before anybody has looked. Then it goes back along the way they came, to
   where they touched first. Otherwise they would slip past each other without a scratch. Two that already part would be pulled
   right through each other. So when their middles have passed, it only counts as a crash if they did not touch at the last look
   and can have driven from there, in less than 0.4 seconds: a car that is put back on the road jumps, and has no crash with everybody on the way.

### Traffic and police of others

Whoever hits a car that another computer drives sends it sliding at once on their own screen, and sends a `push` to the owner. For 0.35 s they do not
believe news about this car, because the owner did not know of the bump yet. Then the owner's story is the true one for all.

## The games

`Match` (`src/rules/together.ts`) runs on the computer of the referee only, inside of `Referee`, which decides whether a wish is granted and when to tell the others. It gets the place, speed and counters of everybody and keeps one object, `MatchState`,
which is sent as it is. `MatchPlay` is what each player sees of it. It reacts to a state and not to events, so it does not matter
when somebody hears of it, and each round is told and paid only once (`id:round`).

```mermaid
stateDiagram-v2
  [*] --> ask: somebody wishes a game
  ask --> ready: everybody has answered, or 20 s, and two play at least
  ask --> ended: nobody else wants to
  ready --> run: 5 s
  run --> over: caught, away, all through the gates
  over --> ready: next robber
  over --> ended: everybody was the robber, or it was a race
  ready --> ended: stopped, or fewer than two are left
  run --> ended: the same
```

**Each game is a thing of its own.** `GAMES` (`src/rules/games`) has one entry for each: its name, what can be chosen, its coins and its `GameReferee`, which answers the same few questions for every game (`begin`, `look`, `next`, `abandoned`).
On the side of the player `VIEWS` (`src/game/together/games`) has one `GameView` for each, with questions such as `place`, `show`, `badge` and `tell`. `Match` and `MatchPlay` never ask which game it is.

**Who plays** is chosen by whoever wishes for a game. Those in `wish.without` are not even asked, and go on driving. In the stadium they cannot kick the ball (`Together.kickers`).

**Alone** there is no room, and `Together` has a referee all the same (`playAlone`). Ball is against cars of the computer, and a race against the clock. This referee looks whenever the world has moved on and not ten times a second, so a break stops the game as well. `alone` in `GAMES` says
where that is possible. A game that began with several ends when only one is left. When a room is opened a game alone is over.

**Everybody is asked** (`ask`). Whoever wishes for a game has said yes. The others go on driving and get a question on the screen (`MatchPlay.askWhether`,
`Screens.question`), with what was chosen. For the first 0.9 seconds it hears no key: in a menu the horn means *yes*, and somebody may just be honking. Whoever says
no, or nothing for 20 seconds, drives on alone and sees the others play. It also comes over a menu or the title, and with *Not now* one is back there. In the screens for the
wheel it waits until they are closed. An answer carries the number of the game (`wish.about`), or a *yes* that is still on its way could count for the next one.

**What one can choose** for cops and robbers (`CopsRules`): the time, the head start, how long the police have to hold the robber, and police cars that the computer drives.
The numbers travel with the wish and with the match. The referee looks each of them up in the `choices` of the game (`readChoices`), and takes the usual one for anything else. The screen of a game is made from the same list.

**Police of the computer** (`Police.help`) are the same three cars as in a chase from the menu. They are driven by the computer of the robber, which knows every
moment where that car is, and tells the others where they are, as with every police (`police`). They decide nothing: the robber says in `car.grabbed` how many are at the
bumper, and the referee counts them like people.

`ready` brings every car to the start: out of a job, a plane, the train or a menu, and repaired. Only a window that is hidden stays in its menu.
A place on the map does not count as found because of that: one has to drive there.

**Cops and robbers.** One is the robber, all others are police, and everybody is the robber once, in the order of their numbers.

| | |
|---|---|
| Time to get away | 180 s from one police car, 120 s from two, 90 s from three or more, or 1, 2, 3 or 5 minutes |
| Head start | 34 m, and 3, 10 or 20 s |
| Police of the computer | None, up to three, or as many as the [stars](rules.md#police-and-thief) say, with road blocks, spikes and helicopter. Then the robber has to hold out for 4 minutes |
| Caught | No more than 2.2 m of air between it and a police car for 5 s; 3.5 s with two, 2.9 s with three; 2 s when the robber stands. Gentle police need 1.7 times as long, strict ones 0.6 times |
| Road blocks | A player who is the police honks: one stands in front of the robber, at most every 20 s (`MatchPlay.hunts`). The computer of the robber puts it there, because it knows best where the robber will be |
| Shaken off | The grip is gone after 3 s |
| Into the water | Caught, or it would be the best way out |
| Menu of the robber | The clock goes on, and the car rolls to a stop: no hiding place |
| Break of the robber | The clock stops, and nobody can catch it |
| Coins | 30 for getting away, 20 for each police car that caught it |

**Race.** One of the courses that exist anyway. It runs as a normal race job on each computer, with its medals and their coins, and only the
number of gates is sent. It is over when all are through, or 60 s after the first one, or after 15 minutes. Each car that was
beaten is worth 15 coins more; the last one loses nothing.

- **Who counts:** those who are still there, and those who were through before they left. Whoever leaves on the way counts as if they had
  never been there. Places, coins and "2nd of 3" all use this one list (`racers`).
- **Finishing and leaving at once:** when somebody leaves, the referee looks at their gates once more before it forgets them. The finish counts,
  also when both happened between two looks.
- **Names in the result** are those of the beginning. The referee sends with every match who was there and in which car, so "Red Bean 2" does not
  become "Red Bean" because the first one has gone, and somebody who comes later sees the same names as all others.
- **Only one is left:** nobody drives on alone. When somebody has finished before, the result is still shown and paid; otherwise the race just ends.
- **A tie:** the referee looks ten times a second. Two who are through between two looks share the better place and its coins.
- **Two clocks:** the place is decided by the clock of the referee, which never stops. The medal and the best time use the clock of
  the job on the own computer, as when one plays alone: it stops in a break, and is slower on a computer with fewer than 20 pictures a second.
- **The start rows** are up to 9 metres apart. The time for a medal is calculated from where the own car really starts, so the second row
  has up to a second more.

**A wish waits, and belongs to somebody.** Somebody who has just come in can press *Race* before anybody knows where their car is. The referee keeps the first wish until
all have said where they are, at most 3 seconds. The menu says "in a moment" as long as somebody is still coming in. When the one who
wished has left by then, or is still not there, the next one's wish counts, with 3 seconds of its own, and without another wish nothing begins. The tiles
can still be selected then, and pressing them does nothing: if they could not, the selection would move to *Close the room* under the thumb of somebody
with a wheel.

During a match there are no jobs, no police of the game, no garage and no quick travel.

## One frame, and one beat

In every frame (`Game.updateGame`):

1. `control` — nobody drives before the start.
2. `before` — the others, their police, the clock and the train are moved to where they are now.
3. The own car, traffic with `company`, own police: as always.
4. `after` — bumps with players and their police, the match on the screen, and then everything that others have to know is sent.

Ten times a second (`beat`), also in a break, when no frame is drawn: is somebody silent, "I am here", and the clock of the match on the
computer of the referee.

## When something goes wrong

| What | What happens |
|---|---|
| No internet | A room cannot be opened or entered, and the menu says so. A game that goes on, goes on |
| The PeerJS server disappears later | Nothing. The referee tries every 3 s to be found again, for the next guest |
| The number does not exist | "There is no room with this number" |
| The computers do not reach each other | After 12 s of looking for the way, with the hint about Wi-Fi and the question that macOS asks |
| The pictures of a computer stop, but it still runs (a covered window) | After 1 s it tells the others that it has a break, and somebody else leads |
| A whole computer is stuck and says nothing | After 1 s without a word everybody counts it as somebody with a break: it does not lead, and cannot be caught. Its car stands and hits nobody with the speed it had, and its train waits where it is. If it comes back, it goes on |
| The computer of the referee is stuck | Nobody hears anybody. After 1 s each one drives the traffic alone, and after 8 s the room is closed |
| Two versions | Refused, with the advice to load the page again |
| A fifth player | Refused, "full" |
| Fast messages are lost or late | See [above](#showing-what-is-somewhere-else). Nobody notices |
| A guest is silent for 8 s | Is gone for all. The match goes on if two are left |
| The referee is silent for 8 s, or leaves | The room is closed. Everybody plays on alone, where they are, with their own save |
| Somebody opens a menu | Their world goes on behind it, and the car brakes until it stands. It can be pushed and caught |
| The leader has a break | The next one leads, within a tenth of a second |
| All have a break | Nobody leads, and the world stands still |
| Two get into the train at once | The lower number stays, the other one is back in the car |
| The robber leaves | The next robber |
| A broken message | Thrown away |

## Trust and privacy

- **Alone, nobody is asked for anything.** PeerJS is a file of its own, loaded when somebody opens or enters a room.
- **What the server of PeerJS learns:** the number of the room, and the internet address, like every web page. The menu says so before
  anybody presses a button. No name, no car, no place; there is no text that one could type.
- **Made for one network, but not locked.** PeerJS normally adds helpers that find a way through the internet (STUN and TURN).
  `iceServers: []` switches them off, so two computers only meet when one can reach the other directly. That is the same Wi-Fi, or
  something that behaves like it, such as a VPN or the network of a school. The game does not check who somebody is: whoever can reach the computer and
  knows or guesses the four digits is in. So the menu says that the number is only for people one knows. All others see at once who comes in, and closing the
  room puts everybody out.
- **A map of a real place never leaves the computer**, and neither does its name. *Play together* exists only in Honk City.
- **Players trust each other.** Every computer says where its own car is, so somebody who changes the program can cheat. These are people in one
  living room. But no message can break the game of somebody else: each one is checked, and texts are only looked up in lists, never shown.
- **No message is written into a save.** What a room can change there is little, and all of it comes from the own game: the coins of `prize`; in a race also what every
  race gives, its coins, medal, best time and count; and the time of day, which goes on from that of the room when one leaves. A match ends the job that somebody is doing.

## What the rest of the game does differently

Everything goes through the class `Together`, which `Game` creates. Without a room each answer is "nobody".

| Who asks | What | Why |
|---|---|---|
| Traffic | `company` | Brake for others, stay around them, lead or follow |
| People, cones, trees | `near` | Jump away and fall over also for others |
| Traffic, people | `reckless` | Police of others brake for nobody |
| Train | `onRails` | The driver brakes for others on the rails |
| `nightLights.ts` | `lit` | Headlights and blue lights of others |
| Navigator, map | `pins` | Where the others are |
| `policeSystem.ts` | `siren`, `match.playing` | One siren for all, and none of its own during a match |
| Sky, clock | `hour`, `day` | One time of day, and one weather: it is calculated from these two (`weatherAt`), so nothing else has to be sent |
| Jobs, garage, map | `match.playing` | Closed during a match |
| Ring at the station | `trainDriver` | The train has a driver already |

## Numbers to turn

| Where | What |
|---|---|
| Top of each file in `src/rules/games/` | Everything about how that game feels: times, distances, coins |
| Top of `src/game/together/startPlaces.ts` | The rows at the start |
| Top of `src/link/track.ts` | How far ahead to guess, how softly to correct |
| Top of `src/link/room.ts` | How many players, and when somebody counts as gone |
| Top of `src/game/together/together.ts` | How often is told where the own car is |
| Top of `src/game/together/sharedWorld.ts` | How many cars, and how often they are sent |

## How it is tested

| What | Where |
|---|---|
| Messages that are broken, invented or too large; who is let in and who hears what; the way in, with *Stop* and late answers; tracks with late and lost messages | `tests/link.test.ts` |
| Cops and robbers and the race from start to end, the referee, places at the start, who leads, bumps, the own car as a message, traffic on two computers, the clock | `tests/together.test.ts` |
| The other games: their rules, and what the cars of the computer do | `tests/paint.test.ts`, `tests/ball.test.ts`, `tests/tag.test.ts`, `tests/derby.test.ts`, `tests/derbyFight.test.ts` |
| The real `Together` as the referee, and friends who join, finish, leave, wish and get stuck in any order between two looks | `tests/togetherRoom.test.ts` |
| Real browsers with a PeerJS server on this computer: everything above in the real game | `npm run together` |
| Playing alone is unchanged | `npm run record -- compare` |

```bash
npm run together            # two and four browsers
npm run together -- games   # one part: meet, share, games, paint, ball, derby, gang, drift, tag, four, care, moments or menus
npm run together -- speed   # what three cars in sight cost
```

By hand on one computer: `npm run dev`, two windows. Both go on, also the one with a menu, as long as its window can be seen. In the console, `bench.friend().show({ car: 'monster', x: 10, z: 5 })` puts a pretend friend into the city.

**Never tested:** a bad Wi-Fi. Delay and loss are only imitated in `link.test.ts`.

## Adding something

- **Something new to see on a car:** a field in `CarState`, a line for its check in `messages.ts`, a line in `ownCar.ts`, and `OtherCar` shows
  it. If it is an event, make it a counter.
- **Something new that exists once:** decide first who owns it. Then a line in the [table](#who-owns-what), and what happens when the owner opens a menu, or
  leaves.
- **A new game:** its name in `MatchState.game` and `WishMessage.wish` (`messages.ts`). A file in `src/rules/games` with its `GameDefinition` and its referee, and a line in `GAMES`. A file in `src/game/together/games` with its `GameView`, and a line in `VIEWS`. The menu, the question and the coins then
  work by themselves, and the compiler says what is missing.
- **A changed message** needs nothing special: two versions never play together. Only `hello` and `no` must stay as they are for ever, or an old
  version could not be told that it is old.

## For a review

Start with `src/link/messages.ts`, then `room.ts` and `lobby.ts`, then `src/game/together/together.ts`. These must always be true:

1. Alone, nothing of PeerJS is loaded, nothing is sent, and the game is the same as without this code.
2. Nothing from another computer reaches the game without `readMessage`, and none of it is written into a save. What a room may change there is in [Trust and privacy](#trust-and-privacy).
3. Each thing has one owner. Only the owner moves it for good; all others guess until the next message.
4. After *Stop* or *Leave*, no late answer changes anything, and no timer, wire or car is left.
5. Whoever has a break loses nothing by it, and the others can go on.
6. The referee is number 0 for as long as the room exists, and no other number is given twice. The leader may change at any moment.
7. No match takes coins away, and each round pays once.
8. What happens between two looks of the referee counts as much as what it sees: somebody who leaves is asked for their last news first.

Known limits, so that nobody has to find them again: players could cheat; the room ends with the referee; the way of a message always
counts as 20 ms; a real Wi-Fi has never been measured; for a moment two computers can both think that they lead; nobody has to say yes before a guest comes in.

## What does not work

Friends in other houses, maps of real places, one job for two, two players on one screen. See [future-plans.md](future-plans.md).

## Paint

Everybody is in a plane with a paint gun. The first one with ten hits has won; five or twenty can be chosen. The rules are in `src/rules/games/paint.ts`, how blobs fly is in `src/rules/paint.ts`, and the gun is
`src/game/paintGun.ts`.

1. At the start everybody hangs in the sky over Honk City on a circle and looks to its middle (`inTheSky` in `startPlaces.ts`), in the plane they have flown last. `PlanePhysics.waits` holds them there.
2. Whoever shoots sends `shots`. The others only draw these blobs.
3. On the computer of the one who shoots, a blob meets a plane or a car. It sends `splat` to all, and everybody sticks the blot to the same place of what they see there.
4. `hits` in the message about the own car counts up. The referee compares it with what it was when the game began, so nobody can lose a hit with a lost message.
5. `washes` in the same message counts up with every washing. When it has changed, all others wash that plane as well, also somebody who had a menu open meanwhile.

A hit counts only when the last one is two seconds old (`Protection`). Everybody hears of every hit, so all agree on that, except for two hits in the same moment: then both count. Whoever has a menu open cannot be hit.

A plane is sent with the two arrows of [driving.md](driving.md#the-plane) (`axes`) and not with angles, and `OtherCar.fly` turns it softly from one message to the next.

Nobody gets out of the plane while the game lasts (`MatchPlay.inTheSky`): the ring of the airport is closed then, and there would be no way back. Whoever gets out afterwards stands at the airport, but has not found it by that (`Explorer.brought`).

## Ball

The stadium (`src/world/plan/island/stadium.ts`) lies between Tootopolis and the railway. The ball (`src/rules/ball.ts`, `src/game/stadiumBall.ts`) is always there, also for somebody who plays alone.

1. The leader says where the ball is, as with the traffic, and not the referee: the referee may have a menu open. Everybody lets the ball roll by the same rules in between, so one sees the own kick at once. The difference
   goes away softly (`receive`). In tests the two screens were never more than 70 cm apart.
2. Only the leader counts goals. `goals` counts up since the room is open, and the referee compares it with the beginning of the game. So no goal is lost with a lost message, and none counts twice.
3. After a goal everybody cheers for two seconds (`CHEERS`), and then comes the next round: `ready` brings all to the kick-off.
4. Teams are every other player in the order of their numbers at the start (`teams`), also when somebody leaves. When the one who asks wants it, the computer takes the free places, also that of somebody who has left (`botPlaces`). The leader drives those cars (`botCars.ts`), and what they want is in
   `src/rules/ballPlayer.ts`: whoever is nearer goes to the ball, gets behind it in a bend and then pushes it to the other goal, and the other one guards the own.

## Demolition derby

Everybody against everybody in the stadium (`src/rules/games/derby.ts`, `derbyGame.ts`). Whose car is broken is out, and the last one that still drives has won.

1. Each computer knows the damage of its own car, and tells it as always. The leader knows that of the cars of the computer (`damage` in `bots`). Whoever hits one of those tells the leader how much that breaks (`harm` in `push`).
2. How much a hit breaks is the same rule for all (`derbyHarm`): the nose is strong and the side is soft, a wall does nearly nothing, and somebody on the roof hurts the most. After a hit nothing counts for a moment (`SPARED`), or one tangle would
   be the end of a car. One hit has an upper limit as well.
3. `list` in the state is the order in which cars went out, the last one first. When only the computer still drives it is over, because nobody wants to watch that.
4. Who is out is brought to the gate after a few seconds, with a whole car, and can drive wherever they want. Also back into the arena, but there their car breaks nothing any more (`MatchPlay.fighting`): they can push, and not decide who wins.
   Somebody who leaves the room after being out keeps the place.
5. The ball is away as long as a derby runs (`MatchPlay.arena`).
   A computer that rests, because of a menu or another window in front, cannot be hit. So whoever rests for more than 15 seconds all in all is out (`LONGEST_BREAK`), or doing nothing would be the best way to win.
6. The drivers of the computer (`derbyDriver.ts`) go for the nearest, and at most two for the same one. Whoever is nearly broken hides, but only while two others are fit: once four of them sat in four corners and waited for the end. And now and then each takes a new run-up from the middle, by the clock. How long a derby lasts was not guessed but measured: `tests/derbyFight.test.ts` lets them fight without pictures.

## Getaway gang

Everybody flees, each from police of their own (`src/rules/games/gang.ts`, `gangGame.ts`).

1. The police of each player are driven by the computer of that player, as in every chase. With `stops` they also decide by themselves when they have somebody, and whoever hides in one place is found as in a chase alone, with the same warning.
2. Whoever is stopped says so (`stopped` in `car`) and cannot drive. A friend who has driven more than 6 m since then and stays close for a second and a half frees them (`RESCUE`). Two who only park side by side would free each other for ever. Who stands beside them without any effect is told to back off and come again. That, too, is seen by the computer of the one who is stopped, so there is never a question who is right.
3. The referee only looks whether anybody is still on the way. When nobody is, or the time is up, it is over, and all get the same coins, because the last one has driven for the others as well.
4. Who opens a menu while all others are stopped wins no time: the clock stands.
5. The stars count from the start of the game and not from the last rescue, or being caught would be a way to get rid of the helicopter.

## Drift duel

All on the same course at the same time (`src/rules/games/drift.ts`, `driftGame.ts`). It runs as a normal job on each computer, as a race does, with its medals.

- Each computer counts the points of its own player and sends them with `car` (`points`). Everybody sees the points of all, in the display.
- **The most points win**, and not the first one who is through. But then the others have only a minute left (`LAST_CHANCE`).
- Cars can push each other, and whoever is pushed loses the chain of that moment. That is part of it.

## Tag, and hide and seek

Both are only rules (`src/rules/games/tag.ts` and `hide.ts`), in the streets as they are. The referee sees who touches whom.

- **Tag:** `robber` is whoever is "it". After a touch nobody can be touched for three seconds (`SAFE`), or the same two would do it to and fro. The list says how long everybody was it, and the shortest time wins.
- **Hide and seek:** while there is time to hide, the seeker stands still and sees a dark screen with the seconds (`Hud.curtain`). Then seekers see no pins of those who hide (`HideGame.hides`), only "cold", "warm" and "hot", and every 25
  seconds all hidden cars honk. Whoever hides more than 230 m away (`AREA`) is on the map after all. Somebody is found by a car that stays near for half a second (`LOOK`), and seeks as well from then on. Everybody seeks once.
