import { LoadingScreen } from "components/boring/loading-screen";
import { QUALITY, type QualityLevel } from "components/boring/render/quality";
import { GameAudio } from "lib/boring/audio/game-audio";
import { InputController } from "lib/boring/input/actions";
import type { WorldData } from "lib/boring/map/world-types";
import { CameraRig } from "lib/boring/sim/camera-rig";
import { GameSim } from "lib/boring/sim/game-sim";
import { phaseReducer } from "lib/boring/state/phase";
import { type GameSettings, loadSettings, saveSettings } from "lib/boring/state/settings";
import { World } from "lib/boring/world/world";
import { useRouter } from "next/router";
import { FC, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { DebugPanel } from "./debug-panel";
import { GameErrorBoundary } from "./error-boundary";
import styles from "./game.module.scss";
import { Hud, type HudState } from "./hud";
import type { RenderState } from "./interpolation";
import { drawCityMap, drawMinimap } from "./minimap";
import { Navigation } from "./navigation";
import { PauseMenu } from "./pause-menu";
import { type FrameStats, Scene } from "./scene";

const MAP_URL = "/game/maps/bhopal-v2.json";
const HUD_SECONDS = 0.12;
const CAPTION_MS = 6500;
/** Automatic quality steps down after this many slow seconds in a row. */
const SLOW_SECONDS = 5;
const SLOW_FPS = 27;
const WELCOME =
  "Welcome to Bhopal. The auto with the yellow key is yours to drive, or say Namaste to ask a driver for theirs.";

type Game = {
  world: World;
  sim: GameSim;
  rig: CameraRig;
  navigation: Navigation;
  cityMap: HTMLCanvasElement;
};

const hasWebGl = () => {
  const canvas = document.createElement("canvas");
  return Boolean(canvas.getContext("webgl2"));
};

const guessQuality = (): QualityLevel => {
  if (window.matchMedia("(pointer: coarse)").matches) return "low";
  return navigator.hardwareConcurrency <= 4 ? "medium" : "high";
};

/** Lets the browser paint the loading status between two heavy steps. */
const nextPaint = () => new Promise((resolve) => setTimeout(resolve, 30));

export const GameShell: FC = () => {
  const router = useRouter();
  const [phase, go] = useReducer(phaseReducer, "boot");
  const [progress, setProgress] = useState({ status: "Checking your browser", value: 0.1 });
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [game, setGame] = useState<Game | null>(null);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [autoQuality, setAutoQuality] = useState<QualityLevel>(guessQuality);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [caption, setCaption] = useState("");
  const [goodwill, setGoodwill] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<string>>(new Set());
  const [destination, setDestination] = useState<string | null>(null);
  const [stats, setStats] = useState<FrameStats>({ fps: 0, calls: 0, triangles: 0 });
  const [hud, setHud] = useState<HudState>({
    prompt: null,
    district: "",
    driving: false,
    speed: 0,
    remaining: null,
  });
  const input = useMemo(() => new InputController(), []);
  const audio = useMemo(() => new GameAudio(), []);
  const minimap = useRef<HTMLCanvasElement>(null);
  const hudClock = useRef(0);
  const slowSeconds = useRef(0);
  const quality = settings.quality === "auto" ? autoQuality : settings.quality;
  const debug = "debug" in router.query;

  useEffect(() => {
    if (!hasWebGl()) {
      go("webgl-unavailable");
      return undefined;
    }
    const abort = new AbortController();
    let sim: GameSim | null = null;
    const load = async () => {
      setProgress({ status: "Loading the map", value: 0.3 });
      const response = await fetch(MAP_URL, { signal: abort.signal });
      if (!response.ok) throw new Error(`the map file answered ${response.status}`);
      const data = (await response.json()) as WorldData;
      setProgress({ status: "Building the streets", value: 0.55 });
      await nextPaint();
      const world = new World(data);
      setProgress({ status: "Waking up the traffic", value: 0.8 });
      await nextPaint();
      if (abort.signal.aborted) return;
      const { vehicles, pedestrians } = QUALITY[guessQuality()];
      sim = new GameSim(world, {
        seed: "bhopal-1710",
        density: { vehicles, pedestrians },
      });
      sim.player.setLocked(true);
      setGame({
        world,
        sim,
        rig: new CameraRig({ reducedMotion: false }),
        navigation: new Navigation(world),
        cityMap: drawCityMap(world),
      });
      go("title");
    };
    load().catch((reason: Error) => {
      if (abort.signal.aborted) return;
      setError(reason.message);
      go("loading-error");
    });
    return () => {
      abort.abort();
      sim?.dispose();
    };
  }, [attempt]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    input.enabled = phase === "free-roam";
    if (phase === "free-roam" || phase === "title") game?.sim.player.setLocked(phase === "title");
    if (phase !== "free-roam") input.reset();
    return input.attach((action) => {
      if (action === "pause") go(phase === "pause" ? "free-roam" : "pause");
      if (action === "camera-left") game?.rig.rotate(-1);
      if (action === "camera-right") game?.rig.rotate(1);
      if (action === "zoom-in") game?.rig.zoom(1);
      if (action === "zoom-out") game?.rig.zoom(-1);
    });
  }, [game, input, phase]);

  useEffect(() => {
    const onHide = () => {
      if (document.hidden) go("pause");
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  useEffect(() => saveSettings(settings), [settings]);

  // The saved choice may be "on", but a browser only allows sound after a click or key press.
  useEffect(() => {
    if (phase === "free-roam") audio.setMuted(settings.muted);
    if (phase === "pause") audio.setMuted(true);
  }, [audio, phase, settings.muted]);

  useEffect(() => () => audio.dispose(), [audio]);

  useEffect(() => {
    if (!game) return;
    const { vehicles, pedestrians } = QUALITY[quality];
    Object.assign(game.sim.ctx.density, { vehicles, pedestrians });
  }, [game, quality]);

  useEffect(
    () =>
      game?.sim.subscribe((event) => {
        audio.onEvent(event);
        if (event.type === "caption") setCaption(event.text);
        if (event.type === "goodwill") setGoodwill((total) => total + event.amount);
        if (event.type === "recovered") setCaption("Back on the road, safe and sound.");
        if (event.type === "exit-blocked") {
          setCaption("There is no safe place to get out here. Drive on a little.");
        }
      }),
    [audio, game]
  );

  useEffect(() => {
    if (!caption) return undefined;
    const timer = setTimeout(() => setCaption(""), CAPTION_MS);
    return () => clearTimeout(timer);
  }, [caption]);

  const onFrame = useCallback((view: RenderState) => {
    if (!game) return;
    const { navigation, rig, sim, world } = game;
    const { player } = view;
    const driving = player.vehicle !== null;
    audio.drive(player.vehicle?.kind ?? null, player.speed);
    if (minimap.current) {
      drawMinimap(minimap.current, game.cityMap, world, {
        x: player.x,
        z: player.z,
        heading: player.heading,
        yaw: rig.yaw,
        driving,
        route: navigation.route.current,
        target: navigation.destination ? world.landmark(navigation.destination).p : null,
      });
    }
    const elapsed = sim.ctx.time - hudClock.current;
    if (elapsed < HUD_SECONDS) return;
    hudClock.current = sim.ctx.time;
    const found = navigation.update(elapsed, player.x, player.z);
    if (found) {
      setVisited(new Set(navigation.visited));
      setCaption(`You found ${found.name}.`);
    }
    setDestination(navigation.destination);
    const districtId = world.districtAt(player.x, player.z);
    const next: HudState = {
      prompt: sim.prompt(),
      district: world.data.districts.find(({ id }) => id === districtId)?.name ?? "",
      driving,
      speed: Math.round(Math.abs(player.speed) * 3.6),
      remaining: navigation.remaining === null ? null : Math.round(navigation.remaining / 10) * 10,
    };
    setHud((previous) =>
      previous.prompt?.text === next.prompt?.text &&
      previous.district === next.district &&
      previous.driving === next.driving &&
      previous.speed === next.speed &&
      previous.remaining === next.remaining
        ? previous
        : next
    );
  }, [audio, game]);

  const onStats = useCallback((next: FrameStats) => {
    setStats(next);
    slowSeconds.current = next.fps < SLOW_FPS ? slowSeconds.current + 1 : 0;
    if (slowSeconds.current < SLOW_SECONDS || settings.quality !== "auto") return;
    slowSeconds.current = 0;
    setAutoQuality((level) => (level === "high" ? "medium" : "low"));
  }, [settings.quality]);

  const fail = useCallback((message: string) => {
    setError(message);
    go("loading-error");
  }, []);

  const exit = () => {
    const from = document.referrer;
    const cameFromSite =
      from.startsWith(`${window.location.origin}/`) &&
      !new URL(from).pathname.startsWith("/boring");
    if (cameFromSite && window.history.length > 1) router.back();
    else void router.push("/");
  };

  if (phase === "webgl-unavailable") {
    return (
      <LoadingScreen
        status="This browser can't draw the 3D city, but everything about Aryan's work is in the text version."
        progress={0}
      />
    );
  }
  if (phase === "loading-error") {
    return (
      <LoadingScreen status={`The game stopped: ${error}.`} progress={0}>
        <button
          type="button"
          className={styles.primary}
          onClick={() => {
            setGame(null);
            go("boot");
            setAttempt((count) => count + 1);
          }}
        >
          Try again
        </button>
      </LoadingScreen>
    );
  }
  if (phase === "boot" || !game) {
    return <LoadingScreen status={progress.status} progress={progress.value} />;
  }

  const { data } = game.world;
  const start = () => {
    go("free-roam");
    setCaption(WELCOME);
  };
  return (
    <div className={styles.game} data-large={settings.largeText}>
      <GameErrorBoundary onError={(reason) => fail(reason.message)}>
        <Scene
          sim={game.sim}
          rig={game.rig}
          input={input}
          quality={quality}
          paused={phase === "pause"}
          reducedMotion={reducedMotion}
          route={game.navigation.route}
          onFrame={onFrame}
          onStats={onStats}
          onContextLost={() => fail("the graphics driver restarted")}
        />
      </GameErrorBoundary>
      {phase === "title"
        ? <section className={styles.titleScreen}>
            <h1 className={styles.title}>Boring Mode</h1>
            <p>Walk and drive around a small, friendly Bhopal.</p>
            <div className={styles.actions}>
              {/* Start is the only thing to do here, so keyboard users land on it. */}
              {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
              <button type="button" className={styles.primary} onClick={start} autoFocus>
                Start
              </button>
              <button
                type="button"
                aria-pressed={!settings.muted}
                onClick={() => setSettings({ ...settings, muted: !settings.muted })}
              >
                {settings.muted ? "Sound off" : "Sound on"}
              </button>
              <button type="button" onClick={exit}>
                Exit to portfolio
              </button>
            </div>
          </section>
        : <Hud
            state={hud}
            caption={caption}
            destination={destination ? game.world.landmark(destination).name : null}
            goodwill={goodwill}
            visited={visited.size}
            places={data.landmarks.filter(({ radius }) => radius > 0).length}
            muted={settings.muted}
            input={input}
            minimap={minimap}
            onMute={() => setSettings({ ...settings, muted: !settings.muted })}
            onPause={() => go("pause")}
          />}
      {phase === "pause"
        ? <PauseMenu
            world={data}
            visited={visited}
            destination={destination}
            settings={settings}
            quality={quality}
            onDestination={(landmark) => {
              game.navigation.setDestination(landmark);
              setDestination(landmark);
            }}
            onSettings={setSettings}
            onResume={() => go("free-roam")}
            onExit={exit}
          />
        : null}
      {debug ? <DebugPanel sim={game.sim} stats={stats} phase={phase} quality={quality} /> : null}
      <a
        className={styles.attribution}
        href={data.source.licenseUrl}
        target="_blank"
        rel="noreferrer"
      >
        {data.source.attribution}
      </a>
    </div>
  );
};
