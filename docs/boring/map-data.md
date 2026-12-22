# Offline Bhopal map-data pipeline

The game never calls a geocoder, tile service, Nominatim, or Overpass at runtime. `/boring` loads
the committed static asset at `/game/maps/bhopal-lakefront-v3.json`.

## Source and licence

- Source: [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0.
- Explicit refresh endpoint defaults to `https://overpass.kumi.systems/api/interpreter` and may be
  overridden with `OVERPASS_ENDPOINT`; the exact endpoint is recorded in the manifest.
- Candidate bbox: south `23.20`, west `77.35`, north `23.30`, east `77.47`.
- Projection origin: `23.25 N, 77.41 E`.
- Visible in-game credit: `© OpenStreetMap contributors`, linked to the OSM copyright page.

Garud MP Urban GIS and Bhopal Smart Map are not fetched, scraped, transformed, or shipped. The
[Incredible India Bhopal guide](https://www.incredibleindia.gov.in/en/madhya-pradesh/bhopal) and
[MP Tourism Bhopal guide](https://www.mptourism.com/destination-bhopal.php) were checked on
2026-07-13 only as human orientation references for the lakes, heritage, parks, cultural sites,
and market character. They are not geometry or game-asset sources; all spatial output remains
OSM-derived.

## Rebuild the committed game map (offline)

```sh
pnpm game:map:build
```

The build reads only `data/boring/map/bhopal-central.osm.json`. It does not use the network and is
not part of `pnpm build`, so normal application builds cannot silently change the city.

## Explicitly refresh the pinned source (networked)

```sh
pnpm game:map:fetch
pnpm game:map:build
```

The fetch step records the complete query, endpoint, UTC fetch time, bbox, snapshot path, and
SHA-256 checksum in `data/boring/map/source-manifest.json`. Review both the source diff and rendered
city before accepting a refresh.

## Three stages

1. `scripts/boring/map/pipeline.ts` projects, simplifies and validates the OSM snapshot: roads,
   closed water and green polygons, districts, landmarks and anchors. It lives in memory only.
2. `scripts/boring/map/world.ts` turns that into a small, driveable city. It scales it to 0.2,
   thins parallel roads until blocks have room for buildings, gives every road a width, and moves
   anchors onto a road or sidewalk.
3. `scripts/boring/map/crop.ts` keeps the lakefront the game is played on, closes the roads it cuts
   and adds the stops the jobs use. The whole city stays in `bhopal-v2.json` for tests.

## Runtime schema

`bhopal-lakefront-v3.json` is typed by `lib/boring/map/world-types.ts`. It holds roads with widths, junction
nodes, water, parks, four districts, landmarks with their clear radii, named stops, and the licence and
credit line. One unit is one metre, east is +X and south is +Z. Lanes, sidewalks, buildings and
props are derived at load time by `lib/boring/world` and are not stored.

## Validation and budgets

`pnpm game:map:build` stops if a district or landmark is missing, a polygon is open, a road segment
has no length, or the file passes 2 MB gzip. The file is about 74 KB raw and 21 KB gzip today.
`pnpm test:game` also checks that the committed file is what the pinned snapshot builds, and that a
road route joins the start to every landmark.

If a future payload exceeds 2 MB gzip, do not silently raise the limit. Measure parse/init time on
desktop and a mid-range phone, document the exception here, and get explicit approval.

## Updating safely

1. Run the explicit fetch and inspect `source-manifest.json`.
2. Build twice and verify byte-identical output for the same snapshot.
3. Run `pnpm test:game`.
4. Inspect all four districts, both lakes, and every landmark in the debug map.
5. Confirm fictional anchors remain outside sensitive landmark boundaries.
6. Re-record payload size, parse/init time, and visual screenshots.
