# /boring: build plan

A small third-person open-world game on the Bhopal lakefront at golden hour. You cover a dispatcher's delivery round. Each of three jobs models something Aryan built, and the real figure appears as you finish the step that demonstrates it. All original: nothing from Rockstar, no theft, violence or police.

## 1. First 75 seconds

- 0:00 Title over an orbit of the lake (centre -323.8, -169.9, radius 140, height 40): "Aryan Vijaywargia", "Senior Software Engineer", buttons "Play, about 5 min", "Résumé" (`/resume`), "Text version" (`/boring/dossier`).
- 0:05 Play locks the pointer; a 2 s crane shot (no letterbox bars) lands behind the player. Card: "Job 1: First Cup".
- 0:07 Dispatch phones; fact `role` shows with "WASD move, mouse look, hold Shift to sprint".
- 0:10 Jog 10 m to the parked auto through pickup `nit`; E to get in; drive 83 m along a GPS line.
- 0:26 Chai stall: wait 5.0 s, empty-handed. Order again: first cup at 0.5 s; fact `ttft`.
- 0:38 Drive 248 m, taking four cups at the kerb as the lake opens.
- 1:02 Overlook: "JOB DONE: First Cup", your time, four lit boards (Résumé, Email, GitHub, LinkedIn) and two new jobs.

## 2. World

`scripts/boring/map/crop.ts` reads `public/game/maps/bhopal-v2.json` and writes `bhopal-lakefront-v3.json`: bounds minX -580, minZ -305, maxX -80, maxZ 135; roads with both ends inside (28 roads, 22 nodes, 2.5 km, one network); both lakes whole; no rails; landmarks `kamla-park`, `gohar-mahal`, `moti-masjid` as scenery; anchors replaced by the sites below. The 14 cut roads end in barricades before collision-free backdrop blocks.

Density: the lakefront plan in `lib/boring/world/buildings.ts` becomes fill 0.9, gap 1 to 4 m, two rows. The crop test requires 12 buildings within 40 m of `start` and `garage`, 10 of `chai-stall`.

Sites (x, z) are fictional kerbside stops; rings are road centres.

- `start` (-269.6, -212.7), facing east on Neem road.
- `chai-stall` (-220.9, -153.2), ring (-228.1, -153.5), Neem Road.
- `handoff-1` to `-4` rings: (-235.8, -135.9), (-266.4, -114.4), (-300.1, -129.7), (-358.0, -154.6).
- `overlook` boards (-411.0, -172.9) on VIP road's lake side, ring (-406.4, -179.5).
- `garage` (-226.5, -231.6), ring (-232.7, -231.7), Berasia Road.
- `stop-1` to `-3` rings: (-175.3, -266.0), (-114.7, -215.5), (-119.5, -164.2).
- `relief-auto` (-113.6, -199.4), 16 m past `stop-2`.
- `gali` ring (-122.9, -181.1), `customer` (-124.7, -185.7), in a dead-end lane.
- `stall-1` to `-6`: (-130.0, -174.4), (-142.7, -183.4), (-154.4, -173.1), (-166.6, -182.9), (-178.6, -173.1), (-190.6, -182.9).
- Pickups: `nit` (-262.6, -212.2), `herdr` (-418.9, -178.3), `omdena` (-226.7, -222.6), `roadex` (-110.4, -207.3), `isro` (-196.6, -173.1).

## 3. Jobs

No job can be failed: R returns you to the last checkpoint (CP) with your vehicle. "Stop" means under 1 m/s inside a ring. After Job 1 the others open in any order; T skips the drive. A fact unlocks when its step completes.

**Job 1, First Cup** (75 s, driving). Starts on Play.

1. `start`. Dispatch: "You're covering Aryan's round today. Take the auto ahead." Fact `role`. CP.
2. E beside the auto; stop in the `chai-stall` ring. CP.
3. Held 5.0 s under a "First cup" meter. Stall: "Old way: all five cups packed before you get any."
4. E; a cup is in hand 0.5 s later. Stall: "First cup in half a second. That's Aryan's way." Fact `ttft`. CP.
5. Pass `handoff-1` to `-4` in order, any speed. Stall: "Go. My runners have the other four." CP at each.
6. Stop in the `overlook` ring. Job done; boards unlock.

**Job 2, Find It** (75 s, on foot). E in the `gali` ring.

1. Customer: "I need a book on fixing a bicycle. I don't know the title." CP.
2. Q searches the exact words: a ring sweeps the lane in 2.0 s; stalls show "0 matches". Dispatch: "No stall uses those words. Press F to search by meaning."
3. F, 2.0 s: `stall-5` "Cycle Repair Handbook 92%" and `stall-3` "Two-Wheeler Care 78%" glow. Customer: "Yes, that handbook!" Fact `semantic`. CP.
4. Sprint 55 m to `stall-5`, E, return, E. Wrong stall: "Not this one." CP.
5. A friend asks the same; F answers in 0.1 s. Dispatch: "Asked before, so the answer was remembered." Fact `cache`. Job done.

No timings show: the sweep is not to scale.

**Job 3, Don't Lose the Run** (120 s, a 538 m driving loop). E in the `garage` ring.

1. Board the job auto. Mechanic: "Four signatures, in order, each stamped in the logbook." CP.
2. Stop 1 s at `stop-1`: stamp 1. CP.
3. Stop at `stop-2`: stamp 2. Clerk: "A person must approve this one. One moment." CP.
4. After 3.0 s the engine cuts and the screen dips 0.4 s. Dispatch: "The auto died mid-job. Check the logbook: nothing lost."
5. Run 16 m and board `relief-auto`: stamps 1 and 2 replay in exactly 0.5 s. Clerk: "Approved. Carry on." Fact `survive`. CP.
6. Stop at `stop-3`, then `garage`: stamps 3 and 4. Mechanic: "Four of four, despite a breakdown. Aryan built an engine for that." Fact `continua`. Job done.

R keeps every stamp; quitting resets the job.

**Pickups**: five glowing folders, collected within 2 m. **Overlook**: E within 2.5 m of a board opens its link in a new tab; "Open to work" shows when `CONTACT.contactInfo.status` is `open_to_work`. The phone number and `hidden` entries never appear.

## 4. Facts

Cards show the plain line large, quote and origin small, two a job at most. Sources: E `content/experience.ts`, P `content/projects.tsx`, C `content/contact.ts`.

id | Plain line | Exact quote | Origin, source
---|---|---|---
`role` | Aryan is a senior software engineer. | Senior Software Engineer | GEP Worldwide, E
`ttft` | AI replies start in half a second, not five. | cut TTFT from ~5s batch to ~500ms streaming | GEP Worldwide, E
`semantic` | Search that understands meaning, not just words. | semantic KNN search with configurable thresholds | GEP Worldwide, E
`cache` | Repeat searches return almost instantly. | cut p95 vectorization latency from ~200ms to <10ms on hits | GEP Worldwide, E
`survive` | A restart loses no work. | 100% in-flight survival across pod restarts, p95 < 500ms resume latency | GEP Worldwide, E
`continua` | Aryan's own engine replays an AI agent's steps after a crash. | event-sourced replay, byte-exact divergence detection | Continua, P
`nit` | A computer science degree. | Computer Science & Engineering · CGPA 8.59 | NIT Agartala, E
`herdr` | Shared memory for AI coding assistants. | shares approved memory with new sessions | Herdr Brain, P
`omdena` | Picked for an international electric-car charging team. | Selected among 50 ML engineers from 20 countries | Omdena × EnergyHub, E
`roadex` | Spots road hazards in dash-cam video. | 3 YOLO-based CV pipelines (pothole, triple-rider, tree obstruction) | IHub-Data, IIIT Hyderabad, E
`isro` | Research on early signs of earthquakes. | earthquake precursor research | Earthquake Precursor Detection - ISRO-NESAC, P
`email` | Email. | aryanvijaywargia@gmail.com | C
`github` | GitHub. | https://github.com/aryanVijaywargia | C
`linkedin` | LinkedIn. | https://www.linkedin.com/in/aryan-vijaywargia/ | C

The facts test decodes entities, strips tags, collapses whitespace, then requires every quote and origin as a substring of its source; it rejects ellipses and plain lines over 12 words.

## 5. Camera and movement

- On foot: distance 3.6 m, pivot 1.55 m, shoulder 0.45 m right; FOV 58°, 64° sprinting; pitch -15° to 50°, resting 10°; yaw free, recentring at 1.8 rad/s after 2.5 s idle.
- Driving: distance 6.5 m, pivot 1.7 m, centred; FOV 60° to 70° with speed; pitch -5° to 35°, resting 9°; yaw follows heading (half-life 0.25 s), free look returns after 1.5 s, C looks back.
- Position half-life 0.06 s. Mouse 0.0022 rad/px under pointer lock. Touch: left stick, right-half drag 0.005 rad/px.
- `World.raycast` tests building and landmark boxes with height, never shoreline walls: pull in at once, ease out over 0.25 s, minimum 0.8 m; the player fades under 1.1 m.
- Walk 2.0 m/s (stick under half), jog 5.5 by default, sprint 9.0 on Shift (today 2.2 and 5.5); acceleration 30 m/s², turn 14 rad/s; step length 0.75, 1.5, 2.3 m.
- Driving never touches a person: people step back earlier; the guaranteed stop stays, its caption goes.

## 6. Graphics, in priority order

1. **Light and sky**: `render/sky.ts` (new), `game/scene.tsx`. Drop `flat`; ACES; `Sky` with the sun 22° up on bearing (-0.58, +0.81) in XZ, over the Upper Lake from the overlook; PMREM into `scene.environment`; sun 3.0, hemisphere 0.55; `FogExp2` 0.0022 in the horizon colour; one soft shadow map following the player.
2. **Ground and water**: `city/materials.ts`, `city/water.ts`, `city/flat.ts`. No pen strokes, hard steps, checker kerbs or depth bands. Asphalt from smooth noise: cracks, stains, kerb dust, worn paint. Water: fresnel between deep colour and reflected sky, two scrolling normals, sun glitter.
3. **Player figure**: `people/figure.ts`, `people/wardrobe.ts`, `render/people.ts`. 1.74 m tall, head radius 0.12, jointed limbs, hands, backpack, smooth normals, 6k triangles (crowd 1.2k); jog and sprint cycles with arm swing and lean. `toon.ts` becomes `materials.ts` (standard material, per-vertex roughness via `onBeforeCompile`); ink hulls and the cutaway go.
4. **Look gate**: stop and save four eye-level screenshots (high and low) to `docs/boring/look/`: Neem road behind the player; the chai stall while driving; VIP road toward the sun; the overlook boards against the lake. Pass: no outlines, no visible map edge, the player reads as a person, shadows present. Fix before continuing.
5. **Façades**: `city/atlas.ts`, `city/buildings.ts`. Windows recessed 0.15 m, grime, shutters, fictional signboards, tanks, AC units.
6. **Vehicles**: `render/vehicles.ts`. Rounded auto and hatchback, dark glass, emissive lights.
7. **Edges and props**: `city/props.ts`, `render/mission-props.ts` (new). Barricades, backdrop blocks, stalls, rings, boards.
8. **Post**: `render/post.ts` (new). Half-size bloom 0.35, grade, `OutputPass`, 4x MSAA.

Tiers in `render/quality.ts` (high, medium, low): pixel ratio 1.5, 1.25, 1; shadows 2048 over 70 m, 1024 over 45 m, blobs; environment map on, on, gradient dome; water full, one normal, flat tint; post on high only; props 1, 0.7, 0.35; vehicles 14, 10, 6; people 40, 28, 14. Under 150 draw calls, 400k triangles.

## 7. Shared interfaces

`lib/boring/contract.ts`, copied from here first, then frozen:

```ts
type SiteId = "start"|"chai-stall"|"overlook"|"garage"|"gali"|"customer"|"relief-auto"
  |`handoff-${1|2|3|4}`|`stop-${1|2|3}`|`stall-${1|2|3|4|5|6}`|`pickup-${FactId}`;
type Site = { id: SiteId; p: Point2; roadP: Point2; heading: number };
type MissionId = "first-cup"|"find-it"|"long-run";
type Fact = { id: FactId; plain: string; quote: string; origin?: string;
  kind: "work"|"project"|"education"|"contact"; source: string };
type PropView = { id: string; kind: "ring"|"stall"|"person"|"cup"|"book"|"folder"|"board"|"sweep";
  x: number; z: number; heading: number; state: number };
type MissionView = { active: MissionId|null; objective: string; marker: Point2|null;
  seconds: number; meter: { label: string; value: number; of: number }|null;
  stamps: (0|1)[]|null; line: { who: string; text: string }|null;
  prompt: { key: "E"|"Q"|"F"|"T"; text: string }|null; props: readonly PropView[];
  open: MissionId[]; done: MissionId[]; facts: FactId[] };
type MissionCtx = { sim: SimContext; site(id: SiteId): Site; park: TrafficApi["park"];
  people: Pick<PedestrianApi, "spawnScripted"|"walkTo"|"despawn">;
  place(pose: Pose, vehicle: Vehicle|null): void; hold(on: boolean): void };
interface MissionSystem { readonly view: MissionView; step(dt: number, input: SimInput): void;
  restore(save: SaveData): void; snapshot(): SaveData; quit(): void }
type SaveData = { v: 1; done: MissionId[]; facts: FactId[] };
type CameraPose = { position: Vec3; lookAt: Vec3; fov: number; playerFade: number };
type CameraShot = { from: Vec3; to: Vec3; lookAt: Vec3; seconds: number };
```

Also: `SimInput` gains `scan`, `meaning`, `skip`; `Vehicle` gains `stalled`; `SimEvent` gains `mission` (started, checkpoint, done) and `fact`; `GameSim` takes `missions: (ctx: MissionCtx) => MissionSystem`; `CameraRig` gains `look(dx, dy)` and `cut(shot|null)`; `LANDMARK_SOLIDS` boxes `gohar-mahal` (22, 18, 9) and `moti-masjid` (20, 20, 12).

## 8. Work packages, one owner per file

- **A, world, movement, camera, input.** Owns `lib/boring/contract.ts`, `scripts/boring/map/**`, `public/game/maps/**`, `lib/boring/world/**`, `lib/boring/map/**`, `lib/boring/sim/**`, `lib/boring/input/**`, `game/look-controls.ts`, `game/touch-controls.tsx`, `package.json`. Assumes a `MissionSystem` is handed in; none in tests.
- **B, picture.** Owns `components/boring/render/**`, `game/scene.tsx`, `game/route-line.ts`, `game/interpolation.ts`, `docs/boring/look/**`. Reads `CameraPose`, sim entities, `view.props`, `view.marker`; never writes sim state.
- **C, jobs, content, save.** Owns `content/boring/**`, `lib/boring/missions/**`, `lib/boring/state/save.ts`. Assumes `MissionCtx`; fakes it in tests.
- **D, shell, HUD, docs.** Owns the rest of `components/boring/**`, `pages/boring/**`, `lib/boring/state/phase.ts`, `settings.ts`, `lib/boring/audio/**`, the rest of `docs/boring/**`. Reads `MissionView` and events, passes C's factory to A's `GameSim`, calls `rig.cut` for title and intro. Deletes `chinatown-wars-reference.md`, rewrites the other docs, hides `hidden` entries on the text version.

## 9. Checks

- **A**: `test:game`, `typecheck:game`, crop test: 28 roads, 22 nodes, connected, sites walkable, density thresholds. Rig test: 500 random poses, never inside a building. Jog reaches 5.5, sprint 9.0 m/s. Ten-minute soak: nobody touched. Pointer lock in Chrome, Firefox, Safari.
- **B**: look gate; budgets from `/boring?debug`; no `toon`, `ink` or `cutaway` identifiers; `three` only in the `/boring` chunk.
- **C**: facts test; each job played in Node with R at every checkpoint; Job 1 reads 5.0 s and 0.5 s within one step; Job 3 replay lasts 0.5 s; save round trip.
- **D**: phase tests; full play on desktop and phone; a first-timer finishes Job 1 within 90 s; no text under 14 px; links open only on a press; lint, build.

## 10. Cut list, first to go first

1. AC units, tanks, bloom, grade.
2. Skip-the-drive.
3. Runner figures (rings stay).
4. Recessed windows.
5. Pickups down to `nit`, `herdr`, `roadex`.
6. Job 2 step 5.
7. `stop-3`; three stamps.

Never cut: Job 1, the orbit camera, sprint, graphics items 1 to 4.
