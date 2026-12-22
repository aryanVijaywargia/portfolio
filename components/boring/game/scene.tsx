import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createCity } from "components/boring/render/city";
import { createPeople } from "components/boring/render/people";
import { QUALITY, type QualityLevel } from "components/boring/render/quality";
import { PALETTE } from "components/boring/render/toon";
import { createVehicles } from "components/boring/render/vehicles";
import type { InputController } from "lib/boring/input/actions";
import { CameraRig } from "lib/boring/sim/camera-rig";
import type { GameSim } from "lib/boring/sim/game-sim";
import { FC, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { RenderState } from "./interpolation";
import { createRouteLine } from "./route-line";

export type FrameStats = { fps: number; calls: number; triangles: number };

type GameLoopProps = {
  sim: GameSim;
  rig: CameraRig;
  input: InputController;
  quality: QualityLevel;
  /** The simulation stands still, and so does the picture. */
  paused: boolean;
  reducedMotion: boolean;
  route: { current: readonly (readonly [number, number])[] };
  onFrame: (view: RenderState) => void;
  onStats: (stats: FrameStats) => void;
};

const SUN = new THREE.Vector3(-0.55, 0.75, 0.38).normalize();
const SHADOW_REACH = 55;
/** No vehicle covers this many metres in a frame, so a longer step is a recovery. */
const TELEPORT_METRES = 5;

const GameLoop: FC<GameLoopProps> = ({
  sim,
  rig,
  input,
  quality,
  paused,
  reducedMotion,
  route,
  onFrame,
  onStats,
}) => {
  const { scene, gl, camera } = useThree();
  const preset = QUALITY[quality];
  const sun = useRef<THREE.DirectionalLight>(null);
  const stats = useRef({ frames: 0, seconds: 0 });
  const view = useMemo(() => new RenderState(sim), [sim]);
  const last = useRef({ x: view.player.x, z: view.player.z });
  const world = useMemo(() => {
    const { world: map } = sim.ctx;
    const shadows = preset.shadowMapSize > 0;
    return {
      city: createCity(map, quality),
      vehicles: createVehicles({ shadows }),
      people: createPeople({ shadows, groundHeight: (x, z) => (map.onRoad(x, z) ? 0.05 : 0.18) }),
      routeLine: createRouteLine(),
    };
  }, [preset, quality, sim]);

  useEffect(() => {
    const parts = Object.values(world);
    parts.forEach((part) => scene.add(part.group));
    return () =>
      parts.forEach((part) => {
        scene.remove(part.group);
        part.dispose();
      });
  }, [scene, world]);

  useEffect(() => {
    const light = sun.current!;
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene]);

  useEffect(() => rig.setReducedMotion(reducedMotion), [reducedMotion, rig]);

  useFrame(({ clock }, frameSeconds) => {
    const dt = Math.min(frameSeconds, 0.1);
    if (!paused) {
      view.update(sim.advance(dt, () => input.sample(rig.yaw), view.capture));
    }
    const { player } = view;
    const target = { ...player, driving: player.vehicle !== null };
    if (Math.hypot(player.x - last.current.x, player.z - last.current.z) > TELEPORT_METRES) {
      rig.snap(target);
    }
    last.current = { x: player.x, z: player.z };
    const pose = rig.update(paused ? 0 : dt, target);
    camera.position.set(...pose.position);
    camera.lookAt(...pose.lookAt);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }

    const light = sun.current!;
    // Whole-metre steps stop shadow edges from crawling as the light follows the player.
    light.target.position.set(Math.round(player.x), 0, Math.round(player.z));
    light.position.copy(light.target.position).addScaledVector(SUN, 90);

    const time = clock.elapsedTime;
    world.city.update(camera, player, time, reducedMotion);
    world.vehicles.update(view.vehicles, player, paused ? 0 : dt);
    world.people.update(view.pedestrians, player, paused ? 0 : dt, reducedMotion);
    world.routeLine.update(route.current, player, reducedMotion ? 0 : time);
    onFrame(view);

    const sample = stats.current;
    sample.frames += 1;
    sample.seconds += frameSeconds;
    if (sample.seconds >= 1) {
      onStats({
        fps: Math.round(sample.frames / sample.seconds),
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
      });
      sample.frames = 0;
      sample.seconds = 0;
    }
  });

  return (
    <>
      <hemisphereLight args={["#fbe6c6", "#8a7560", 1.5]} />
      <directionalLight
        ref={sun}
        color="#ffdca8"
        intensity={2.6}
        castShadow={preset.shadowMapSize > 0}
        shadow-mapSize={[preset.shadowMapSize || 1, preset.shadowMapSize || 1]}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
        shadow-camera-near={10}
        shadow-camera-far={190}
        shadow-normalBias={0.12}
      />
    </>
  );
};

export type SceneProps = GameLoopProps & { onContextLost: () => void };

/** Changing the quality rebuilds the picture, never the simulation. */
export const Scene: FC<SceneProps> = ({ onContextLost, ...loop }) => {
  const preset = QUALITY[loop.quality];
  return (
    <Canvas
      key={loop.quality}
      flat
      shadows={preset.shadowMapSize > 0 ? "percentage" : false}
      dpr={[1, preset.maxPixelRatio]}
      camera={{ fov: 38, near: 0.5, far: preset.drawDistance + 60 }}
      gl={{ antialias: loop.quality !== "low", powerPreference: "high-performance" }}
      onCreated={({ gl, scene }) => {
        scene.background = new THREE.Color(PALETTE.haze);
        scene.fog = new THREE.Fog(PALETTE.haze, 70, preset.drawDistance);
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          // React Three Fiber drops the context on purpose when it unmounts.
          if (!gl.domElement.isConnected) return;
          event.preventDefault();
          onContextLost();
        });
      }}
    >
      <GameLoop {...loop} />
    </Canvas>
  );
};
