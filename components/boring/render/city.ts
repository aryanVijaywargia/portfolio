import * as THREE from "three";

import type { World } from "lib/boring/world/world";
import { SIDEWALK_WIDTH } from "lib/boring/world/world";

import { createAtlas } from "./city/atlas";
import { createTreeline, drawBarricades, drawCountry, drawOutskirts } from "./city/backdrop";
import { Batch, type Runs } from "./city/batch";
import { drawBuilding } from "./city/buildings";
import { Field } from "./city/field";
import { drawGround, drawMarkings, drawPlots, LAND_Y } from "./city/flat";
import { drawLandmark } from "./city/landmarks";
import { createLeafTexture } from "./city/leaves";
import { bakedReach, createMaterials, createUniforms } from "./city/materials";
import { createNoise } from "./city/noise";
import { Plants } from "./city/plants";
import { drawBunting, drawPowerLines, drawSigns, drawStreetFurniture, drawWilds } from "./city/props";
import { Shade } from "./city/shade";
import { drawBoats, drawLakes, drawShore } from "./city/water";
import { QUALITY, type QualityLevel } from "./quality";
import { castPart, sweptBox, view } from "./view";

export type CityHandle = {
  group: THREE.Group;
  /** Shared with the sky, which draws its clouds from it. */
  noise: THREE.Texture;
  /** Height of whatever is underfoot. */
  groundHeight(x: number, z: number): number;
  /** Call each frame. `focus` is the player. */
  update(
    camera: THREE.Camera,
    focus: { x: number; z: number },
    time: number,
    reducedMotion: boolean
  ): void;
  dispose(): void;
};

const CHUNK = 72;
/** Multiples of the ground step, so chunk borders meet. */
const GROUND_CHUNK = 144;
const SMALL_GROUND_CHUNK = 72;
/** Plants cast shadows into view from this far outside it. */
const SHADOW_MARGIN = 14;

type Chunk = {
  box: THREE.Box3;
  /** The chunk and its shadow, or null when it throws none. */
  swept: THREE.Box3 | null;
  reach: number;
  mesh: THREE.Mesh;
  far: Runs["far"];
};

export const createCity = (world: World, quality: QualityLevel): CityHandle => {
  const preset = QUALITY[quality];
  const shadows = preset.shadowMapSize > 0;
  const low = quality === "low";
  const anisotropy = low ? 2 : 8;
  const group = new THREE.Group();
  group.name = "city";
  const textures = createNoise(anisotropy);
  const uniforms = createUniforms(textures);
  const atlas = createAtlas(low ? 0.5 : 1, anisotropy);
  const leaves = createLeafTexture(low ? 1 : 4);
  const materials = createMaterials(uniforms, preset, { atlas: atlas.texture, leaves });
  const field = new Field(world);
  const shade = new Shade();
  /** One batch for every square of `size` metres. */
  const layer = (size: number, blank?: readonly [number, number]) => {
    const columns = Math.ceil(field.nx / size);
    const rows = Math.ceil(field.nz / size);
    const batches = Array.from({ length: columns * rows }, () => new Batch(blank));
    const at = (x: number, z: number) => {
      const i = Math.max(0, Math.min(columns - 1, Math.floor((x - field.minX) / size)));
      const j = Math.max(0, Math.min(rows - 1, Math.floor((z - field.minZ) / size)));
      return batches[j * columns + i];
    };
    return { batches, at, columns };
  };
  const { batches: solids, at: solidAt } = layer(CHUNK, atlas.blank);
  /** Small parts, such as railings and shop wares, that only show from nearby. */
  const { batches: trims, at: trimAt } = layer(CHUNK, atlas.blank);
  // Without shadows there are draw calls to spare for leaving more ground out of view.
  const groundChunk = low ? SMALL_GROUND_CHUNK : GROUND_CHUNK;
  const { batches: flats, at: flatAt, columns } = layer(groundChunk);

  flats.forEach((batch, index) => {
    const x = field.minX + (index % columns) * groundChunk;
    const z = field.minZ + Math.floor(index / columns) * groundChunk;
    drawGround(world, field, { x, z, size: groundChunk, batch });
  });
  drawPlots(world, field, flatAt);
  drawMarkings(world, field, flatAt);

  world.buildings.forEach((building) => {
    const { x, z } = building;
    const small = trimAt(x, z);
    small.as("detail", () => {
      const height = drawBuilding(solidAt(x, z), small, building, atlas, low ? "plain" : "full");
      shade.block({ ...building, height });
    });
  });

  const plants = new Plants(field);
  const scene = { world, field, plants, shade, at: solidAt, trimAt, atlas, share: preset.props };
  drawBarricades(world, solidAt);
  drawShore(world, field, plants, solidAt, trimAt);
  drawPowerLines(scene);
  drawSigns(scene);
  drawStreetFurniture(scene);
  if (!low) drawBunting(scene);
  drawOutskirts(scene);
  drawWilds(scene);
  drawBoats(world, field, solidAt);
  world.data.landmarks.forEach((landmark) => {
    const [x, z] = landmark.p;
    const batch = solidAt(x, z);
    const sin = Math.sin(landmark.heading);
    const cos = Math.cos(landmark.heading);
    batch.frame(x, LAND_Y, z, landmark.heading);
    drawLandmark(batch, landmark, atlas, (kind, u, v, scale, y = 0) =>
      plants.add(kind, x + u * cos + v * sin, z - u * sin + v * cos, scale, u + v, 1, LAND_Y + y)
    );
    batch.frame(0, 0, 0, 0);
    if (landmark.id !== "kamla-park" && landmark.radius) {
      const [width, depth, height] = landmark.id === "gohar-mahal" ? [22, 18, 7] : [20, 15, 8];
      shade.block({ x, z, heading: landmark.heading, width, depth, height });
    }
  });
  plants.cast(shade);
  plants.build(materials.foliage, shadows);
  group.add(plants.group);

  const baked = shade.build(field);
  uniforms.shade.value = baked.texture;
  uniforms.shadeBounds.value.copy(baked.bounds);

  const geometries: THREE.BufferGeometry[] = [];
  const addMesh = (batch: Batch, material: THREE.Material, cast: boolean) => {
    const { geometry, runs } = batch.build();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = shadows;
    mesh.matrixAutoUpdate = false;
    if (cast && shadows) castPart(mesh, ...runs.shadow);
    geometries.push(geometry);
    group.add(mesh);
    return { mesh, runs };
  };
  const chunks: Chunk[] = [];
  const addLayer = (batches: Batch[], material: THREE.Material, cast: boolean, reach: number) =>
    batches.forEach((batch) => {
      if (!batch.vertices) return;
      const { mesh, runs } = addMesh(batch, material, cast);
      const box = mesh.geometry.boundingBox!;
      const swept = mesh.castShadow ? sweptBox(box) : null;
      chunks.push({ box, swept, reach, mesh, far: runs.far });
    });
  addLayer(flats, materials.flat, false, preset.drawDistance);
  addLayer(solids, materials.solid, true, preset.drawDistance);
  addLayer(trims, materials.solid, true, preset.trimDistance);
  const country = new Batch();
  drawCountry(field, country);
  addMesh(country, materials.flat, false);
  const lakes = new Batch();
  drawLakes(world, lakes);
  addMesh(lakes, materials.water, false);
  const treeline = createTreeline(world, field, materials.foliage);
  geometries.push(treeline.geometry);
  group.add(treeline);

  const [bakedFrom, bakedTo] = bakedReach(preset);
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();

  return {
    group,
    noise: textures.noise,
    groundHeight(x, z) {
      const edge = field.edgeAt(x, z);
      return edge < 0 ? 0.05 : edge < SIDEWALK_WIDTH ? 0.18 : LAND_Y;
    },
    update(camera, focus, time, reducedMotion) {
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      for (let i = 0; i < chunks.length; i += 1) {
        // Three.js leaves out what is off screen; this leaves out what is too far to matter.
        const { box, swept, reach, mesh, far } = chunks[i];
        const dx = Math.max(box.min.x - focus.x, 0, focus.x - box.max.x);
        const dz = Math.max(box.min.z - focus.z, 0, focus.z - box.max.z);
        const away = dx * dx + dz * dz;
        mesh.visible = away < reach * reach;
        if (swept) mesh.castShadow = view.blockCasts(box, swept);
        if (away < preset.detailDistance ** 2) mesh.geometry.setDrawRange(0, Infinity);
        else mesh.geometry.setDrawRange(...far);
      }
      plants.update(frustum, focus.x, focus.z, preset.drawDistance, shadows ? SHADOW_MARGIN : 0);
      uniforms.focus.value.set(focus.x, focus.z);
      view.openSun = (x, y, z) => {
        const away = Math.hypot(x - focus.x, z - focus.z);
        const share = shadows ? THREE.MathUtils.smoothstep(away, bakedFrom, bakedTo) : 1;
        return share ? 1 - share * (1 - baked.openSun(x, y, z)) : 1;
      };
      // Reduced motion holds the water and the leaves still.
      if (!reducedMotion) uniforms.time.value = time;
    },
    dispose() {
      group.removeFromParent();
      geometries.forEach((geometry) => geometry.dispose());
      plants.dispose();
      Object.values(materials).forEach((material) => material.dispose());
      [baked.texture, atlas.texture, leaves, textures.noise, textures.bumps].forEach((texture) =>
        texture.dispose()
      );
    },
  };
};
