# Honk City

A driving game for the browser: TypeScript, Three.js, Vite. Start with `docs/README.md`; `docs/code-map.md` finds the file.

## Every change

`docs/extending.md` has the list under "Done means". Above all:

- Update the documents in the same commit: correct what is now wrong, not only add what is new.
- Tests that were seen failing. `docs/testing.md` says which tool proves what.
- Comments and documents in plain, simple English that say why.
- `npm run check && npm test && npm run build`, then the browser tools that fit the change, one at a time.

## Releases

A push to `main` is published at once. The recipe is in `docs/extending.md` under "A new version". Before it: a code review of the
whole change, and its findings fixed.

## Never

- Change ids of things that are saved, or a step in `MIGRATIONS` that players already have.
- Give an old photo name to another photo.
- Import graphics into `src/core`, `src/input`, `src/rules` or `src/world/plan`.
- Use names, sounds or pictures of other games. Everything downloaded is listed in `public/sounds/CREDITS.txt`.
