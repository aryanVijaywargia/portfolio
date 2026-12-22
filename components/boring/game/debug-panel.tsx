import type { CameraRig } from "lib/boring/sim/camera-rig";
import type { GameSim } from "lib/boring/sim/game-sim";
import { FC, useEffect } from "react";

import styles from "./game.module.scss";
import type { FrameStats } from "./scene";

type DebugPanelProps = {
  sim: GameSim;
  rig: CameraRig;
  stats: FrameStats;
  phase: string;
  quality: string;
};

/** Shown with `?debug` in the address. Also puts the simulation and camera on `window`. */
export const DebugPanel: FC<DebugPanelProps> = ({ sim, rig, stats, phase, quality }) => {
  useEffect(() => {
    Object.assign(window, { boring: sim, boringCamera: rig });
    return () => {
      Object.assign(window, { boring: undefined, boringCamera: undefined });
    };
  }, [rig, sim]);
  const { player, pedestrians } = sim.ctx;
  const traffic = sim.traffic.debug();
  const stuck = traffic.vehicles.filter(({ stuckFor }) => stuckFor > 5);
  return (
    <pre className={styles.debug}>
      {[
        `${stats.fps} fps  ${stats.calls} calls  ${(stats.triangles / 1000).toFixed(0)}k tris`,
        `${phase}  ${player.mode}  ${quality}`,
        `x ${player.x.toFixed(1)}  z ${player.z.toFixed(1)}  ${player.speed.toFixed(1)} m/s`,
        `vehicles ${traffic.active}/${traffic.pooled}  recovered ${traffic.recovered}`,
        `people ${pedestrians.filter(({ active }) => active).length}/${pedestrians.length}`,
        `ride ${sim.rides.phase}`,
        ...stuck.map(
          ({ id, kind, lane, state, stuckFor }) =>
            `stuck #${id} ${kind} ${state} ${stuckFor.toFixed(0)}s ${lane ?? "-"}`
        ),
      ].join("\n")}
    </pre>
  );
};
