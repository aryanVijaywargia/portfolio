import { LoadingScreen } from "components/boring/loading-screen";
import { QUALITY, type QualityLevel } from "components/boring/render/quality";
import { FACTS } from "content/boring/facts";
import { JOB_TITLES } from "content/boring/jobs";
import { CONTACT } from "content/contact";
import { GameAudio } from "lib/boring/audio/game-audio";
import type { CameraShot, FactId } from "lib/boring/contract";
import { InputController } from "lib/boring/input/actions";
import type { WorldData } from "lib/boring/map/world-types";
import { boardLink, createMissions } from "lib/boring/missions";
import { CameraRig } from "lib/boring/sim/camera-rig";
import { GameSim } from "lib/boring/sim/game-sim";
import type { SimEvent } from "lib/boring/sim/types";
import { phaseReducer } from "lib/boring/state/phase";
import { emptySave, loadSave, storeSave } from "lib/boring/state/save";
import { type GameSettings, loadSettings, saveSettings } from "lib/boring/state/settings";
import { World } from "lib/boring/world/world";
import Link from "next/link";
import { useRouter } from "next/router";
import { FC, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { DebugPanel } from "./debug-panel";
import { GameErrorBoundary } from "./error-boundary";
import styles from "./game.module.scss";
import { Hud, type HudState } from "./hud";
import type { RenderState } from "./interpolation";
import { FactCard, type JobCard, JobTitle } from "./job-cards";
import { attachLookControls, type LookControls } from "./look-controls";
import { drawCityMap, drawMinimap } from "./minimap";
import { Navigation } from "./navigation";
import { PauseMenu } from "./pause-menu";
import { type FrameStats, Scene } from "./scene";

const MAP_URL = "/game/maps/bhopal-lakefront-v3.json";
const HUD_SECONDS = 0.1;
const JOB_CARD_MS = 3800;
const FACT_CARD_MS = 7500;
const HINT_MS = 12000;
const NOTICE_MS = 5000;
/** Automatic quality steps down after this many slow seconds in a row. */
const SLOW_SECONDS = 4;
const SLOW_FPS: Record<QualityLevel, number> = { high: 45, medium: 27, low: 0 };

/** Drifts along VIP Road towards the sun and the Upper Lake while the title is up. */
const TITLE_SHOT: CameraShot = {
  from: [-318, 5, -141],
  to: [-336, 3.4, -133],
  lookAt: [-430, 7, -88],
  seconds: 90,
};
const INTRO_SECONDS = 1.6;

const FINDABLE = (Object.keys(FACTS) as FactId[]).filter((id) => FACTS[id].kind !== "contact");
const isFindable = (id: FactId) => FINDABLE.includes(id);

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

/** Swoops down to behind the player. */
const introShot = ({ x, z, heading }: { x: number; z: number; heading: number }): CameraShot => {
  const back = (metres: number, height: number): [number, number, number] => [
    x - Math.sin(heading) * metres,
    height,
    z - Math.cos(heading) * metres,
  ];
  return { from: back(16, 10), to: back(6, 3), lookAt: back(-4, 1.5), seconds: INTRO_SECONDS };
};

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
  const [jobCard, setJobCard] = useState<JobCard | null>(null);
  const [factCards, setFactCards] = useState<FactId[]>([]);
  const [notice, setNotice] = useState("");
  const [hint, setHint] = useState(false);
  const [cutting, setCutting] = useState(true);
  const [stalled, setStalled] = useState(false);
  const [stats, setStats] = useState<FrameStats>({ fps: 0, calls: 0, triangles: 0 });
  const [hud, setHud] = useState<HudState | null>(null);
  const input = useMemo(() => new InputController(), []);
  const audio = useMemo(() => new GameAudio(), []);
  const viewport = useRef<HTMLDivElement>(null);
  const look = useRef<LookControls | null>(null);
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
        missions: createMissions,
      });
      sim.missions!.restore(loadSave());
      sim.player.setLocked(true);
      const rig = new CameraRig({ world, reducedMotion: false });
      rig.cut(TITLE_SHOT);
      setGame({
        world,
        sim,
        rig,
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
    if (phase === "free-roam") game?.sim.player.setLocked(false);
    else input.reset();
    if (phase === "pause") look.current?.unlock();
    return input.attach((action) => {
      if (action === "pause") go(phase === "pause" ? "free-roam" : "pause");
    });
  }, [game, input, phase]);

  useEffect(() => {
    if (!game || !viewport.current) return undefined;
    const controls = attachLookControls({
      element: viewport.current,
      rig: game.rig,
      input,
      onRelease: () => go("pause"),
    });
    look.current = controls;
    return () => {
      controls.detach();
      look.current = null;
    };
  }, [game, input]);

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

  useEffect(() => {
    if (!game) return undefined;
    const { view } = game.sim.missions!;
    const save = () => storeSave(game.sim.missions!.snapshot());
    const onFact = (event: Extract<SimEvent, { type: "fact" }>) => {
      const link = boardLink(event, view);
      if (!link) {
        save();
        if (isFindable(event.id)) setFactCards((cards) => [...cards, event.id]);
        return;
      }
      if (link.startsWith("mailto:")) {
        window.location.href = link;
        return;
      }
      const tab = window.open(link, "_blank");
      if (tab) tab.opener = null;
      else setNotice("Your browser blocked the new tab. The same links are in the pause menu.");
    };
    return game.sim.subscribe((event) => {
      audio.onEvent(event);
      if (event.type === "fact") onFact(event);
      if (event.type === "mission" && event.phase !== "checkpoint") {
        setJobCard({ id: event.id, seconds: event.phase === "done" ? view.seconds : null });
        if (event.phase === "done") save();
      }
      if (event.type === "caption") setNotice(event.text);
      if (event.type === "exit-blocked") {
        setNotice("There is no safe place to get out here. Drive on a little.");
      }
    });
  }, [audio, game]);

  const [factCard] = factCards;
  useEffect(() => {
    if (!factCard || jobCard || phase !== "free-roam") return undefined;
    const timer = setTimeout(() => setFactCards((cards) => cards.slice(1)), FACT_CARD_MS);
    return () => clearTimeout(timer);
  }, [factCard, jobCard, phase]);

  useEffect(() => {
    if (!jobCard) return undefined;
    const timer = setTimeout(() => setJobCard(null), JOB_CARD_MS);
    return () => clearTimeout(timer);
  }, [jobCard]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!hint) return undefined;
    const timer = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, [hint]);

  const onFrame = useCallback((view: RenderState) => {
    if (!game) return;
    const { navigation, rig, sim, world } = game;
    const { player } = view;
    const job = sim.missions!.view;
    const driving = player.vehicle !== null;
    audio.drive(player.vehicle?.stalled ? null : player.vehicle?.kind ?? null, player.speed);
    if (minimap.current) {
      drawMinimap(minimap.current, game.cityMap, world, {
        x: player.x,
        z: player.z,
        heading: player.heading,
        yaw: rig.yaw,
        driving,
        route: navigation.route.current,
        target: job.marker,
      });
    }
    const elapsed = sim.ctx.time - hudClock.current;
    if (elapsed < HUD_SECONDS) return;
    hudClock.current = sim.ctx.time;
    navigation.update(elapsed, player.x, player.z, job.marker);
    setCutting(rig.cutting);
    setStalled(Boolean(player.vehicle?.stalled));
    const { remaining } = navigation;
    setHud({
      objective: job.objective,
      meter: job.meter && { ...job.meter },
      stamps: job.stamps && [...job.stamps],
      line: job.line && { ...job.line },
      prompt: job.prompt && { ...job.prompt },
      other: sim.prompt(),
      driving,
      speed: Math.round(Math.abs(player.speed) * 3.6),
      remaining: remaining === null ? null : Math.round(remaining / 10) * 10,
    });
  }, [audio, game]);

  const onStats = useCallback((next: FrameStats) => {
    setStats(next);
    // The title renders before everything has settled, so it says nothing about play.
    if (phase !== "free-roam" || settings.quality !== "auto") return;
    slowSeconds.current = next.fps < SLOW_FPS[quality] ? slowSeconds.current + 1 : 0;
    if (slowSeconds.current < SLOW_SECONDS) return;
    slowSeconds.current = 0;
    setAutoQuality((level) => (level === "high" ? "medium" : "low"));
  }, [phase, quality, settings.quality]);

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

  const reload = () => {
    setGame(null);
    setHud(null);
    setFactCards([]);
    setJobCard(null);
    go("boot");
    setAttempt((count) => count + 1);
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
        <button type="button" className={styles.primary} onClick={reload}>
          Try again
        </button>
      </LoadingScreen>
    );
  }
  if (phase === "boot" || !game) {
    return <LoadingScreen status={progress.status} progress={progress.value} />;
  }

  const { data } = game.world;
  const job = game.sim.missions!.view;
  const play = () => {
    game.rig.cut(reducedMotion ? null : introShot(game.sim.ctx.player));
    look.current?.lock();
    setHint(true);
    go("free-roam");
  };
  return (
    <div className={styles.game} data-large={settings.largeText}>
      <div ref={viewport} className={styles.view}>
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
      </div>
      {phase === "title"
        ? <section className={styles.titleScreen}>
            <h1 className={styles.title}>{CONTACT.footer.name}</h1>
            <p>
              {CONTACT.footer.title}. Three short jobs around Bhopal&apos;s lakes show what Aryan
              builds.
            </p>
            <div className={styles.actions}>
              {/* Play is the main thing to do here, so keyboard users land on it. */}
              {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
              <button type="button" className={styles.primary} onClick={play} autoFocus>
                {job.done.length ? "Continue" : "Play, about 5 minutes"}
              </button>
              <Link href="/resume">
                <a>Résumé</a>
              </Link>
              <Link href="/boring/dossier">
                <a>Text version</a>
              </Link>
              <button
                type="button"
                aria-pressed={!settings.muted}
                onClick={() => setSettings({ ...settings, muted: !settings.muted })}
              >
                {settings.muted ? "Sound off" : "Sound on"}
              </button>
              <button type="button" onClick={exit}>
                Exit
              </button>
            </div>
          </section>
        : <div className={styles.bars} data-open={!cutting}>
            {hud && !cutting
              ? <Hud
                  state={notice && !hud.line ? { ...hud, line: { who: "", text: notice } } : hud}
                  learnt={job.facts.filter(isFindable).length}
                  total={FINDABLE.length}
                  hint={hint}
                  muted={settings.muted}
                  input={input}
                  minimap={minimap}
                  onMute={() => setSettings({ ...settings, muted: !settings.muted })}
                  onPause={() => go("pause")}
                />
              : null}
            {stalled ? <div className={styles.dip} /> : null}
            {jobCard
              ? <JobTitle
                  card={jobCard}
                  roundDone={job.done.length === Object.keys(JOB_TITLES).length}
                />
              : null}
            {factCard && !cutting && !jobCard ? <FactCard key={factCard} id={factCard} /> : null}
          </div>}
      {phase === "pause"
        ? <PauseMenu
            source={data.source}
            jobs={job}
            settings={settings}
            quality={quality}
            onSettings={setSettings}
            onResume={() => {
              look.current?.lock();
              go("free-roam");
            }}
            onLeaveJob={() => {
              game.sim.missions!.quit();
              go("free-roam");
            }}
            onRestart={() => {
              storeSave(emptySave());
              reload();
            }}
            onExit={exit}
          />
        : null}
      {debug
        ? <DebugPanel sim={game.sim} rig={game.rig} stats={stats} phase={phase} quality={quality} />
        : null}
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
