# Playing together

Up to four people, each at a computer of their own in the same home, drive through one Honk City. How it feels to play:
*Play together* in the menu, one opens a room, the others type its four digits. This page is about how it is built.

Three sentences explain most of it:

1. **Everybody owns their car.** Its physics run only on the computer of its driver, so it reacts at once, however slow the
   network is. The others get to know where it is, and draw it.
2. **Everything else has one owner at a time**, and that computer tells the others. Nobody votes, and nothing is calculated twice.
3. **There is no server of ours.** One browser talks to the other.

## Finding each other (`src/link/peer.ts`)

Browsers can talk directly (WebRTC), but somebody has to introduce them. The free server of [PeerJS](https://peerjs.com) does that:

```mermaid
sequenceDiagram
  participant A as Computer that opens the room
  participant S as PeerJS server
  participant B as Another computer
  A->>S: I am honk-city-4711
  B->>S: I look for honk-city-4711
  S-->>A: addresses of B
  S-->>B: addresses of A
  A->>B: from now on directly, inside of the home
```

- **Alone, nobody is asked for anything.** PeerJS is a file of its own that is only loaded when somebody opens or enters a room.
- **What the server learns:** the number of the room, and the internet address, like every web page. No name, no car, no place. The
  menu says so before anybody presses a button.
- **Only the same network.** PeerJS normally adds helpers that find a way through the internet. `iceServers: []` switches
  them off. So nobody from outside can come in, even if they guess the number.
- **After that the server may disappear.** The computers go on without it. Only nobody new can come in.
- **Two lanes.** Where a car is, is worthless a moment later: it goes through a channel that never repeats a lost message. *Somebody has
  joined* or *you were hit* has to arrive: it goes through one that does.
- **macOS asks once** whether the browser may find devices in the local network. Without a yes the computers do not reach each
  other, and the message about that says so.

## The room (`src/link/room.ts`)

The computer that opened the room is the **referee**, number 0. Guests get 1 to 3. Each guest has one wire, to the referee,
who passes on what is for the others.

- Both have to play the same version, or they would understand different things.
- `readMessage` in `messages.ts` looks at every field of every message: kind, type, length and range. What is wrong is thrown
  away, and what nobody has asked for is cut off. A guest cannot speak for somebody else: who it is, is known by the wire.
- Somebody who says nothing for 8 seconds is gone. A menu that is open still says "I am here" four times a second.
- When the referee leaves, the room is closed. Everybody plays on alone, exactly where they are.

## Who owns what

| What | Owner | How often it is sent |
|---|---|---|
| A car, its paint, dents, horn, plane | Its driver | Every frame |
| Traffic in the city and on the island, the train without a driver | The **leader** | 10 times a second |
| The train with a driver | Whoever drives it | Every frame, with the car |
| Police that chase somebody | The one who is chased | 20 times a second |
| Time of day | The referee chooses, the leader's clock goes on | With the traffic, and at once when it is chosen |
| Rules of a game | The referee | 5 times a second, and at every change |
| People, cones, trees, stars, coins, jobs, goals | Everybody for themselves | Never |

The leader is the one with the lowest number who has no menu open (`Together.leader`). So the traffic goes on when somebody
takes a break, and nobody notices the change, because everybody knows all cars already.

The referee chooses the time of day in a menu, and at that moment somebody else leads. So each choice has a number (`SkyMessage`), and
news with an older number does not change the sky.

**Why people and cones are not shared:** there are hundreds, nobody compares them, and they only have to jump away from every car. They do. What a friend knocks over
does not count here, and what friends do far away cannot be heard.

### A car between two messages (`track.ts`)

A message is always a little old, and sometimes late or lost. `Track` goes on from the last one, with the speed and the turn it
had. When the next message shows that this was wrong, the mistake fades away within about a third of a second instead of being corrected in one jump. The
two clocks have nothing to do with each other: the message that came fastest so far tells how far they are apart. More than 12
metres are no mistake but a jump on the map.

### Traffic (`driver.ts`, `traffic.ts`, `countryTraffic.ts`)

The computers that follow run the **same traffic code** as the leader, and `follow()` puts each car right ten times a second. Between two
messages a car really drives, brakes and turns, and nobody has to send that. On the island cars appear around each player, and
each of them has a number of cars of their own, also somebody in the train or the plane.

Whoever hits a car of the traffic moves it at once on their own screen and sends a `push` to the leader, who moves it for all.

### Two players who bump into each other (`contact.ts`)

Both computers see it, a moment apart. Each one moves only its own car, with the same formula, so the result fits. The one who
sees it first sends a `hit`; the other does not count the same bump twice. A heavy car is pushed less. Here every car has a circle at both
ends (`bumperOf`): traffic has two as well, but two players with one circle each would drive two metres into each other. Somebody with an open menu
stands like a rock.

### Police

Each player who drives too fast has police of their own, and the same three cars at most. The others see and hear them, and can
get in their way or ram them. During a game they stay at home.

## The games (`src/rules/together.ts`, `matchPlay.ts`)

`Match` is the referee: it only knows where everybody is, and keeps `MatchState`. It has no graphics and no network, so a test
plays a whole evening in a moment. `MatchPlay` is what one player sees of it: the start, the words, the arrows, the coins.

**Cops and robbers.** One is the robber, all others are police, and everybody is the robber once.

| | |
|---|---|
| Time to get away | 180 s from one police car, 120 s from two, 90 s from three |
| Head start | 34 m and 3 s |
| Caught | No more than 2.2 m of air between it and a police car for 5 s; faster with two or three; 2 s when the robber stands |
| Shaken off | The grip is gone after 3 s |
| Into the water | Caught, or it would be the best way out |
| Menu of the robber | The clock stops, and nobody can catch it |
| Coins | 30 for getting away, 20 for each police car that caught it |

**Race.** One of the courses that exist anyway, with everybody at the start at once. It runs as a normal race job on each
computer, and only the number of gates is sent. The game is over when all are through, or 60 s after the first one. Each car that
was beaten is worth 15 coins; the last one loses nothing.

A game brings every car to the start: out of a job, a plane or a menu, and repaired. A place on the map does not count as found
because of that: one has to drive there.

## What does not work

- Friends in other houses. It needs a helper that passes everything on ([future-plans.md](future-plans.md)).
- Maps of real places. The file stays on one computer, and so does its name. *Play together* is only offered in Honk City.
- One job for two. Everybody can do their own jobs next to each other.

## Trying it on one computer

```bash
npm run together            # two and four browsers, with a PeerJS server on this computer
npm run together -- games   # one part: meet, share, games, four or care
npm run together -- speed   # what three cars in sight cost
```

By hand: `npm run dev`, two windows side by side. A window that is completely covered by another one gets no frames from the browser.
In the console, `bench.friend().show({ car: 'monster', x: 10, z: 5 })` puts a pretend friend into the city.

**Something new that others should see:** does it belong to a car? A field in `CarState`, with a line in `readMessage` and in
`Together.ownState`. Is it one thing for all? Decide who owns it first; then it is a line in the table above.
