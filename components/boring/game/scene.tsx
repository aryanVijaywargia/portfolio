import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createCity } from "components/boring/render/city";
import { createMissionProps } from "components/boring/render/mission-props";
import { createPeople } from "components/boring/render/people";
import { createPost } from "components/boring/render/post";
import { QUALITY, type QualityLevel } from "components/boring/render/quality";
import { createAtmosphere, VIEW_DISTANCE } from "components/boring/render/sky";
import { createVehicles } from "components/boring/render/vehicles";
import type { InputController } from "lib/boring/input/actions";
import type { CameraRig } from "lib/boring/sim/camera-rig";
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

/** Any priority above zero tells React Three Fiber that the callback draws the frame itself. */
const DRAWS_FRAME = 1;
const EXPOSURE = 1.1;
/** Low enough that a wall or a shoulder beside the lens is not sliced open. */
const NEAR = 0.12;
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
  const { scene, gl, camera, size, viewport } = useThree();
  const preset = QUALITY[quality];
  const stats = useRef({ frames: 0, seconds: 0 });
  const view = useMemo(() => new RenderState(sim), [sim]);
  const last = useRef({ x: view.player.x, z: view.player.z });
  const world = useMemo(() => {
    const shadows = preset.shadowMapSize > 0;
    const city = createCity(sim.ctx.world, quality);
    const { groundHeight } = city;
    return {
      city,
      atmosphere: createAtmosphere(scene, gl, city.noise, preset),
      vehicles: createVehicles({ shadows }),
      people: createPeople({ shadows, groundHeight }),
      missionProps: createMissionProps({ shadows, groundHeight }),
      routeLine: createRouteLine(groundHeight),
    };
  }, [gl, preset, quality, scene, sim]);
  const post = useMemo(
    () => (preset.post ? createPost(gl, scene, camera) : null),
    [camera, gl, preset, scene]
  );

  useEffect(() => {
    const parts = Object.values(world);
    parts.forEach((part) => scene.add(part.group));
    return () =>
      parts.forEach((part) => {
        scene.remove(part.group);
        part.dispose();
      });
  }, [scene, world]);

  useEffect(() => () => post?.dispose(), [post]);
  useEffect(
    () => post?.setSize(size.width, size.height, viewport.dpr),
    [post, size.height, size.width, viewport.dpr]
  );

  useEffect(() => rig.setReducedMotion(reducedMotion), [reducedMotion, rig]);

  useFrame(
    ({ clock }, frameSeconds) => {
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

      camera.updateMatrixWorld();

      const time = clock.elapsedTime;
      const still = paused ? 0 : dt;
      world.atmosphere.update(camera, player);
      world.city.update(camera, player, time, reducedMotion);
      world.vehicles.update(view.vehicles, player, still);
      world.people.update(view.pedestrians, player, still, reducedMotion, pose.playerFade);
      world.missionProps.update(sim.missions?.view.props ?? [], player, time, reducedMotion);
      world.routeLine.update(route.current, reducedMotion ? 0 : time);
      onFrame(view);

      // One frame is several passes, and the counts should cover them all.
      gl.info.reset();
      if (post) post.render();
      else gl.render(scene, camera);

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
      // Any priority above zero tells React Three Fiber that this callback draws the frame.
    },
    1
  );

  return null;
};

export type SceneProps = GameLoopProps & { onContextLost: () => void };

/** Changing the quality rebuilds the picture, never the simulation. */
export const Scene: FC<SceneProps> = ({ onContextLost, ...loop }) => {
  const preset = QUALITY[loop.quality];
  return (
    <Canvas
      key={loop.quality}
      shadows={preset.shadowMapSize > 0 ? "soft" : false}
      dpr={[1, preset.maxPixelRatio]}
      camera={{ fov: 58, near: NEAR, far: VIEW_DISTANCE }}
      gl={{
        antialias: loop.quality !== "low" && !preset.post,
        powerPreference: "high-performance",
      }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = EXPOSURE;
        gl.info.autoReset = false;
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
