# Boring Mode art direction: cel-shaded Bhopal

Issue #64. Extends [the reference contract](./chinatown-wars-reference.md). Code:
`components/boring/render/city.ts` and `components/boring/render/city/`.

## Fixed time and light

17:10 on a clear, warm day. The shared toon gradient has three hard bands. The city was tuned
against this rig, without tone mapping:

| Light | Colour | Intensity | Notes |
| --- | --- | --- | --- |
| Hemisphere | `#fbe6c6` over `#8a7560` | 1.5 | |
| Sun | `#ffdca8` | 2.6 | from (-0.55, 0.75, 0.38), shadow `normalBias` 0.12 |
| Fog | `#efc596` | | 70 m to the preset's draw distance; this is the haze over the lakes |

Lower `normalBias` values stripe the walls with shadow acne. Keep the camera's near plane at 0.5 m or
more: road paint sits about 1 cm above the tarmac.

## Materials

The whole city uses four materials, so new geometry should reuse them rather than add one:

1. **Solid**: toon, vertex-coloured, with one canvas atlas for signs and façade patterns.
2. **Ink**: an inverted hull in `PALETTE.ink`.
3. **Flat**: ground and streets. Paving joints, tarmac patches, painted kerbs and grass strokes are
   drawn in the fragment shader, chosen by the `SURFACE` value of each vertex.
4. **Water**: three depth bands and pen-stroke ripples, driven by a distance-to-shore texture.

Colour comes from arguments to `Batch`, `mix` and `shade`; a building never gets its own material.

**Cutaway.** When something tall crosses the line from camera to player, solid and ink fragments
around that line are dropped in an ordered dither. Walls below 1.5 m stay, so the building still reads.

## District signatures

| District | Ground and plots | Buildings | Street |
| --- | --- | --- | --- |
| Old City | dusty ochre, brick and stone yards | narrow limewashed plaster, coloured shutters, jharokhas, awnings, washing lines | handcarts, overhead wires, bunting, worn dashes |
| Lakefront | sandy green, lawns | white and pale blue, some terracotta hip roofs | palms, benches, pale-blue parapets with red caps, railings, ghats |
| Shyamla Hills | olive scrub, laterite | low earth-toned houses under tiled roofs | dense neem, stepped laterite outcrops |
| New Bhopal | pale khaki, concrete and lawns | taller blocks, balconies, window bands, colour fins | black-and-white kerbs, bus shelters, billboards, gulmohar |

Upper Lake is open teal with long strokes and rowing boats. Lower Lake and the ponds are greener,
with short strokes and lily pads.

## Landmark kit

Original low-poly stand-ins, for orientation only. They were modelled from general knowledge of each
site, not from measurements, photographs or scans, so they are impressions rather than replicas, and
they still need checking against lawful photo or official references. Each stays inside its collision
circle. The main mass sits towards the road, because the game camera sees only about 17 m past the
player.

| Landmark | Features to keep |
| --- | --- |
| Taj-ul-Masajid | pink body; two tall octagonal minarets; three white domes; arched court behind |
| Gohar Mahal | cream courtyard block; two tiers of arches; brown timber balconies; corner chhatris |
| Moti Masjid | white hall on a red plinth; three white domes; two dark-red minarets |
| Kamla Park | round lawn quarters; central fountain; palm ring; pale-blue wall with red caps |
| Chowk Bazaar | ochre triple-arch gate; green domes; striped canopies behind |
| Bharat Bhavan | brick terraces; planted roof; sliced concrete light cones; ringed open-air theatre |
| Tribal Museum | overlapping tiled mono-pitch roofs; timber posts; abstract painted walls; banded posts |
| Manav Sangrahalaya | round huts with conical thatch; stilted long house; timber gateway |
| Van Vihar | wide green gate roof; stone piers; bamboo fence; watchtower and deer |
| New Market | awning-fronted rows; bilingual sign bands; green-capped clock pylon |
| Birla Mandir | cream and rust shikharas; stepped hall roof; gold finials; saffron pennant |
| Shaurya Smarak | tall banded pillar; reflecting ring; arc of dark walls; grassed domes |
| Rani Kamlapati | three white vaults; blue glazed concourse; platforms with a train |
| DB Mall | glazed corner drum with a red rim; long red front; rooftop plant |

Religious, memorial and protected sites carry no mission pads, jokes or adverts. Shop signs name
trades (चाय, किराना, कपड़े), never real businesses. Mission kiosks use one mustard and teal livery
and are labelled "a make-believe stall".

## Quality tiers

| | High | Medium | Low |
| --- | --- | --- | --- |
| Ink hulls | everything | everything | landmarks only |
| Dynamic shadows | yes | yes | none |
| Sign atlas | 1024 x 1536 | 1024 x 1536 | 512 x 768 |
| Small props | 100% | 70% | 35% |
| Façade detail | full | full | no balconies, sunshades, crates or wires |

Low keeps its edges through the dark gutter line, sidewalk lip, window frames and hard light bands,
which are part of the fill geometry.

## Colour-vision legibility

No cue relies on hue alone. Roads are the darkest large surface and have a near-white kerb over a dark
gutter. Water has light foam lines and a physical wall. Crossings are striped, and kiosks have a
striped awning, a roof finial and a text sign. This was a design rule; no simulated colour-blind
review has been done yet.

## Provenance

Everything is generated in code. See `public/game/assets/ATTRIBUTION.md`.
