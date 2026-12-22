# Boring Mode

`/boring` is a small third-person game set on the Bhopal lakefront. Three short jobs each work like
something Aryan built, and the real figure appears as the player finishes the step that shows it.

- [Plan](./plan.md): jobs, facts, camera and movement numbers, graphics and budgets
- [Map pipeline](./map-data.md): from OpenStreetMap to the playable streets
- [Look](./look): reference screenshots at high and low quality

Everything is original. Nothing comes from another game, and there is no theft, violence or police.

## Where things are

- `content/boring`: job titles, the facts and the boards at the overlook. A test checks every quote
  against the portfolio's own content files, so a fact changes there first.
- `lib/boring/missions`: the jobs. A job is a list of legs, and each leg is a checkpoint.
- `lib/boring/sim`: movement, camera, traffic and people. Plain TypeScript at a fixed 60 steps a
  second, with no React or Three.js, so it runs in Node tests.
- `lib/boring/contract.ts`: the types those parts share with the picture and the page.
- `components/boring/render`: draws the city, people and vehicles from the simulation's state.
- `components/boring/game`: the page: title, HUD, cards, pause menu, touch controls.
- `pages/boring`: `/boring` and its text version, `/boring/dossier`.

Run `pnpm test:game` and `pnpm typecheck:game` after a change. Open `/boring?debug` for frame rate,
draw calls and traffic state; it also puts the simulation on `window.boring`.
