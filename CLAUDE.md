# Honk City

A driving game for the browser: TypeScript, Three.js, Vite. Start with `docs/README.md`; `docs/code-map.md` finds the file.
`docs/working.md` says what the owner wants and how a day of work goes: read it before the first change. `docs/todo.md` and `docs/plans.md` say where the work stands.

## Every change

`docs/extending.md` has the list under "Done means". Above all:

- Update the documents in the same commit: correct what is now wrong, not only add what is new.
- Tests that were seen failing. `docs/testing.md` says what is tested, `docs/tools.md` which tool answers which question.
- Comments and documents in plain, simple English that say why.
- `npm run check && npm test && npm run build`, then the browser tools that fit the change, one at a time.
- What you learn about the wishes of the owner goes into `docs/working.md`, and where the work stands into `docs/todo.md`: a fresh checkout has to be enough to go on.

## Releases

A push to `main` is published at once. The recipe is in `docs/extending.md` under "A new version". Before it: a code review of the
whole change, and its findings fixed. `npm run release` does the rest.

## Never

- Change ids of things that are saved, or a step in `MIGRATIONS` that players already have.
- Give an old photo name to another photo.
- Import graphics into `src/core`, `src/input`, `src/rules` or `src/world/plan`.
- Write anything private into the repository, also not into commits: names of players, places where somebody lives, `maps/`.
- Use names, sounds or pictures of other games. Everything downloaded is listed in `public/sounds/CREDITS.txt`.
