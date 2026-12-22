# Boring Mode game documentation

`/boring` is an original, peaceful, open-world portfolio game set in a compressed version of
central Bhopal. These documents are the implementation contract for the vertical slice.

- [Chinatown Wars-inspired visual and gameplay reference](./chinatown-wars-reference.md)
- [Peaceful interaction language and three-mission design bible](./game-design-bible.md)
- [Offline Bhopal map data pipeline](./map-data.md)
- [Art direction](./art-direction.md)

The game borrows a design grammar—an angled overhead camera, compact objectives, cel-shaded
geometry, comic panels, and a PDA/GPS flow. It does not contain Rockstar assets, code, branding,
fonts, audio, dialogue, maps, mission text, or extracted game data.

## Where things are

- `lib/boring/sim`: the game itself. Plain TypeScript at a fixed 60 steps a second, no React or
  Three.js, so it runs in Node tests.
- `components/boring/render`: draws the city, vehicles and people from the simulation's state.
- `components/boring/game`: the page: loading, title, HUD, pause menu, touch controls.
- `pages/boring`: `/boring` and its text version, `/boring/dossier`.

Open `/boring?debug` for frame rate, draw calls and traffic state. It also puts the simulation on
`window.boring`. Missions are not built yet.
