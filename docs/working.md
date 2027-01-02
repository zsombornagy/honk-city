# Working on it

Everything that somebody needs to go on with this project, a person or Claude Code, is in the repository. This page is the way in: how to set it up, what the owner wants, and how a day of work goes.

## Setting up

```bash
git clone <this repository> && cd honk-city
npm ci                            # Node 24 or newer
npx playwright install chromium   # only for the robots and the pictures
npm run check && npm test && npm run build
npm run dev
```

Three things are **not** in here, because they are private. The game and all its tests work without them:

| Missing | Why | What to do |
|---|---|---|
| The map of a real village | It would show where somebody lives. Git ignores the folder `maps/` | `npm run map -- "Name of the place"` makes it again. Examples in documents use "Hallstatt, Austria", and tests a village that does not exist |
| The list of private words | Names and places that must never get into the repository. `npm run release` refuses to start without it | Write it into `.git/private-words.txt`, one regular expression in each line |
| The right to push | | A key of your own, and for commits a name and an address that may be public: `git config user.email` |

## What the owner wants

Said in the course of the work, and still true:

- **Small releases, often.** Players look forward to each one. Release without asking, but never without a [code review](#a-release).
- **Every change brings its documents**, in detail, in the same commit. [extending.md](extending.md#done-means) has the whole list.
- **The to-do list is alive.** [todo.md](todo.md) is changed at every step and not only at the end, because somebody follows it. What was said and decided about an item goes into [plans.md](plans.md) at once: read it before you begin with the item.
- **If something is slow again and again, make it faster.** Measure first, and never by making a check weaker.
- **Be gentle to the computer.** One heavy tool at a time and with low priority (`nice`): the fans get loud. Save by running fewer repeats, not by leaving out a check.
- **Album pictures never hold up a release.** Players do not see them. They are taken in one go when a larger plan is finished.
- **A five-year-old gaming laptop** is what it has to run on smoothly. It was never measured there.

About the game itself:

- **Friendly.** Nobody is hurt, there are no weapons, and the police are kind. Paint is paint.
- **Nothing of other games:** no names, sounds, pictures or characters, also not in documents. What was downloaded is listed in `public/sounds/CREDITS.txt`.
- **Surprises are only hinted at.** The news may say that there are some, but never what, where or how many. Nor do the README and the commit titles. [surprises.md](surprises.md) and the albums are for whoever works on the game.
- **Nothing private:** no names of players, no place where anybody lives.
- **Playing together is for one home.** Ask the owner before you switch on helper servers (`iceServers` in `src/link/peer.ts`): with them, strangers could be let in. Split screen comes later.
- **Jumping with a button only in the stadium.**
- **The weather comes by itself** and is not chosen in a menu.

## A day of work

Tests in a browser take minutes, and while they run nobody may change the files they read. So there are two more working copies of the same repository:

```mermaid
flowchart LR
  MAIN["main folder<br>branch main<br>the live todo.md"]
  NEXT["next<br>where the new version is written"]
  CHECK["check<br>where a finished state is tested"]
  NEXT -- "a commit" --> CHECK
  CHECK -- "findings" --> NEXT
  CHECK -- "npm run release" --> MAIN
```

```bash
git worktree add ../honk-city-next -b next
git worktree add --detach ../honk-city-check
ln -s ../honk-city/node_modules ../honk-city-next/node_modules    # the same for check
```

- **While you write:** unit tests and types, they are quick. `node tools/studio.mjs look script.js out.png` for a look at the game.
- **When a part is done:** the browser tests that fit it, `npm run verify -- events train`, in the other copy. Go on writing meanwhile.
- **Beside `together` and beside a release** nothing that needs the processor. Two computers that talk to each other get too slow otherwise, and the test fails for nothing.
- **Commit before every long run.** Working commits are called "Unfinished: …".
- **On a virtual Mac always `GRAPHICS=processor`.** [Why](tools.md#the-graphics-card-that-stops).

## A release

1. What is new for players, at the top of `RELEASES`, and the same number in the package files: [extending.md](extending.md#a-new-version).
2. `npm run verify`, everything once.
3. A code review of the whole change, in Claude Code with `/code-review`. Fix what it finds, with a test that was seen failing, and look a second time.
4. `npm run release -- events train`, with the browser tests that fit the last fixes. It does the rest.

A push to `main` is published at once, so nothing else pushes there.

## When Claude Code begins a new session

It remembers nothing but what is written down. Read `CLAUDE.md`, this page, and [todo.md](todo.md) with [plans.md](plans.md): that is where the work stands. Whatever you learn about the wishes of the owner belongs onto this page, and not only
into the notes of one computer. Private things about people do not: they stay in those notes.
