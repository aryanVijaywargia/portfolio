import * as THREE from "three";

import type { World } from "lib/boring/world/world";

import { createAtlas } from "./city/atlas";
import { Batch } from "./city/batch";
import { drawBuilding } from "./city/buildings";
import { Field } from "./city/field";
import { drawGreens, drawGround, drawMarkings, drawPlots, drawRails, drawStreets } from "./city/flat";
import { drawLandmark } from "./city/landmarks";
import { createMaterials, createUniforms, createWaterMaterial } from "./city/materials";
import { Plants } from "./city/plants";
import { drawHills, drawKiosks, drawSigns, drawStreetFurniture, drawWaterLife, drawWilds, drawWires } from "./city/props";
import { createShoreTexture, drawLakes, drawLakeWalls, SHORE_REACH } from "./city/water";
import { QUALITY, type QualityLevel } from "./quality";

export type CityHandle = {
  group: THREE.Group;
  /** Call each frame. `focus` is the player; used for culling and the occlusion cutaway. */
  update(
    camera: THREE.Camera,
    focus: { x: number; z: number },
    time: number,
    reducedMotion: boolean
  ): void;
  dispose(): void;
};

/** Multiple of the ground step, so chunk borders meet. */
const CHUNK = 96;
/** Earth drawn past the playable bounds, so the camera never sees an edge. */
const APRON = 1;
/** Shadows reach into view from this far outside it. */
const SHADOW_MARGIN = 14;
const CUT_RADIUS = 4.6;
const FOCUS_HEIGHT = 1;

type Chunk = { box: THREE.Box3; meshes: THREE.Mesh[] };

export const createCity = (world: World, quality: QualityLevel): CityHandle => {
  const preset = QUALITY[quality];
  const shadows = preset.shadowMapSize > 0;
  const group = new THREE.Group();
  group.name = "city";
  const uniforms = createUniforms();
  const kiosks = world.data.anchors.filter(({ kind }) => kind === "mission" || kind === "spawn");
  const atlas = createAtlas(kiosks, quality === "low" ? 0.5 : 1);
  const materials = createMaterials(uniforms, atlas.texture);
  const field = new Field(world);
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  const columns = Math.ceil((maxX - minX) / CHUNK) + APRON * 2;
  const rows = Math.ceil((maxZ - minZ) / CHUNK) + APRON * 2;

  const solids: Batch[] = [];
  const flats: Batch[] = [];
  for (let i = 0; i < columns * rows; i += 1) {
    const solid = new Batch(atlas.blank);
    solid.inked = preset.cityOutlines;
    solids.push(solid);
    flats.push(new Batch());
  }
  const chunkAt = (x: number, z: number) => {
    const i = Math.max(0, Math.min(columns - 1, Math.floor((x - minX) / CHUNK) + APRON));
    const j = Math.max(0, Math.min(rows - 1, Math.floor((z - minZ) / CHUNK) + APRON));
    return j * columns + i;
  };
  const solidAt = (x: number, z: number) => solids[chunkAt(x, z)];
  const flatAt = (x: number, z: number) => flats[chunkAt(x, z)];

  flats.forEach((batch, index) => {
    const x = minX + ((index % columns) - APRON) * CHUNK;
    const z = minZ + (Math.floor(index / columns) - APRON) * CHUNK;
    const grid = { x, z, size: CHUNK, batch };
    drawGround(field, grid);
    drawStreets(world, field, grid);
  });
  drawRails(world, field, flatAt);
  drawPlots(world, field, flatAt);
  drawMarkings(world, field, flatAt);
  drawLakeWalls(world, field, solidAt);

  const detail = quality === "low" ? "plain" : "full";
  world.buildings.forEach((building) =>
    drawBuilding(solidAt(building.x, building.z), building, atlas, detail)
  );

  const plants = new Plants(world);
  const scene = { world, field, plants, at: solidAt, atlas, share: preset.props };
  drawKiosks(scene);
  drawSigns(scene);
  drawStreetFurniture(scene);
  if (quality !== "low") drawWires(scene);
  drawHills(scene);
  drawWilds(scene);
  drawWaterLife(scene);
  world.data.landmarks.forEach((landmark) => {
    // Landmarks keep their outlines at every quality level.
    const batch = solidAt(landmark.p[0], landmark.p[1]);
    batch.inked = true;
    batch.frame(landmark.p[0], 0, landmark.p[1], landmark.heading);
    const sin = Math.sin(landmark.heading);
    const cos = Math.cos(landmark.heading);
    drawLandmark(batch, landmark, atlas, (kind, x, z, scale, y) =>
      plants.add(
        kind,
        landmark.p[0] + x * cos + z * sin,
        landmark.p[1] - x * sin + z * cos,
        scale,
        x + z,
        1,
        y
      )
    );
    batch.frame(0, 0, 0, 0);
    batch.inked = preset.cityOutlines;
  });
  plants.build(materials.solid, preset.cityOutlines ? materials.ink : null, shadows);
  group.add(plants.group);

  const geometries: THREE.BufferGeometry[] = [];
  const addMesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    cast: boolean,
    receive: boolean
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast && shadows;
    mesh.receiveShadow = receive && shadows;
    mesh.matrixAutoUpdate = false;
    geometries.push(geometry);
    group.add(mesh);
    return mesh;
  };

  const chunks: Chunk[] = [];
  solids.forEach((solid, index) => {
    const box = new THREE.Box3();
    const meshes: THREE.Mesh[] = [];
    if (flats[index].vertices) {
      const { fill } = flats[index].build();
      box.union(fill.boundingBox!);
      meshes.push(addMesh(fill, materials.flat, false, true));
    }
    if (solid.vertices) {
      const { fill, ink } = solid.build();
      box.union(fill.boundingBox!);
      meshes.push(addMesh(fill, materials.solid, true, true));
      if (ink) meshes.push(addMesh(ink, materials.ink, false, false));
    }
    if (!meshes.length) return;
    box.min.x -= SHADOW_MARGIN;
    box.min.z -= SHADOW_MARGIN;
    box.max.x += SHADOW_MARGIN;
    box.max.z += SHADOW_MARGIN;
    chunks.push({ box, meshes });
  });

  const greens = new Batch();
  drawGreens(world, greens);
  addMesh(greens.build().fill, materials.flat, false, true);
  const shore = createShoreTexture(world);
  const waterMaterial = createWaterMaterial(uniforms, shore.texture, shore.bounds, SHORE_REACH);
  const lakes = new Batch();
  drawLakes(world, lakes);
  addMesh(lakes.build().fill, waterMaterial, false, true);

  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  let lastTime = 0;
  let open = 0;

  /** Is something solid on the sight line, or just beside it? */
  const hidden = (camera: THREE.Vector3, x: number, z: number) => {
    const dx = camera.x - x;
    const dz = camera.z - z;
    const flat = Math.hypot(dx, dz);
    if (flat < 0.1) return false;
    const rise = (camera.y - FOCUS_HEIGHT) / flat;
    const ux = dx / flat;
    const uz = dz / flat;
    for (let out = 1; out < flat; out += 1) {
      const y = FOCUS_HEIGHT + rise * out;
      if (y > 26) return false;
      for (let side = -1.5; side <= 1.5; side += 1.5) {
        const cell = field.cell(x + ux * out + uz * side, z + uz * out - ux * side);
        if (cell >= 0 && field.tall[cell] > y) return true;
      }
    }
    return false;
  };

  return {
    group,
    update(camera, focus, time, reducedMotion) {
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      const reach = preset.drawDistance;
      for (let i = 0; i < chunks.length; i += 1) {
        const { box, meshes } = chunks[i];
        const dx = Math.max(box.min.x - focus.x, 0, focus.x - box.max.x);
        const dz = Math.max(box.min.z - focus.z, 0, focus.z - box.max.z);
        const visible = dx * dx + dz * dz < reach * reach && frustum.intersectsBox(box);
        for (let k = 0; k < meshes.length; k += 1) meshes[k].visible = visible;
      }
      plants.update(frustum, focus.x, focus.z, reach, shadows ? SHADOW_MARGIN * 0.6 : 0);

      const dt = Math.max(0, Math.min(0.1, time - lastTime));
      lastTime = time;
      const target = hidden(camera.position, focus.x, focus.z) ? 1 : 0;
      const step = reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
      open += (target - open) * step;
      if (open < 0.02 && !target) open = 0;
      uniforms.cutRadius.value = CUT_RADIUS * open;
      uniforms.cutFocus.value.set(focus.x, FOCUS_HEIGHT, focus.z);
      // Reduced motion holds the water still.
      if (!reducedMotion) uniforms.time.value = time;
    },
    dispose() {
      group.removeFromParent();
      geometries.forEach((geometry) => geometry.dispose());
      plants.dispose();
      materials.solid.dispose();
      materials.ink.dispose();
      materials.flat.dispose();
      waterMaterial.dispose();
      shore.texture.dispose();
      atlas.texture.dispose();
    },
  };
};
