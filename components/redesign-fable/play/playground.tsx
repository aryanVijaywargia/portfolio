import { useTheme } from "next-themes";
import { createContext, FC, ReactNode, RefObject, useContext, useEffect, useMemo, useRef, useState } from "react";
import css from "../fable.module.css";
import { PlayEngine } from "./engine";
import type { ByteCommand, PlayStats } from "./engine";

/**
 * React's side of the playground: it owns the handful of DOM nodes the engine
 * moves, and hands the rest of the page a small API for talking to Byte.
 */

type PlayApi = {
  say: (text: string, hold?: number, priority?: number) => void;
  lob: () => void;
  command: (name: ByteCommand) => void;
  bark: (line?: string) => void;
  deliver: () => void;
  refresh: () => void;
  setStay: (stay: boolean) => void;
};

const NOOP_API: PlayApi = {
  say: () => {},
  lob: () => {},
  command: () => {},
  bark: () => {},
  deliver: () => {},
  refresh: () => {},
  setStay: () => {},
};

const ZERO_STATS: PlayStats = { hits: 0, fetches: 0, pets: 0, throws: 0 };

const PlayContext = createContext<PlayApi>(NOOP_API);
const PlayStatsContext = createContext<PlayStats>(ZERO_STATS);

export const usePlay = () => useContext(PlayContext);
export const usePlayStats = () => useContext(PlayStatsContext);

/**
 * Runs `handler` whenever the ball strikes the element behind `ref`.
 * `deliberate` is true only for a ball somebody threw: one that was dropped,
 * nudged or carried along by scrolling should not be able to make a choice.
 */
export const useBallHit = (ref: RefObject<HTMLElement>, handler: (deliberate: boolean) => void) => {
  const saved = useRef(handler);
  saved.current = handler;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const onHit = (event: Event) =>
      saved.current(Boolean((event as CustomEvent<{ deliberate: boolean }>).detail?.deliberate));
    el.addEventListener("fable:hit", onHit);
    return () => el.removeEventListener("fable:hit", onHit);
  }, [ref]);
};

type PlaygroundProps = {
  rootRef: RefObject<HTMLDivElement>;
  children: ReactNode;
};

export const Playground: FC<PlaygroundProps> = ({ rootRef, children }) => {
  const engineRef = useRef<PlayEngine | null>(null);
  const ballRef = useRef<HTMLButtonElement>(null);
  const skinRef = useRef<HTMLSpanElement>(null);
  const dogRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleTextRef = useRef<HTMLSpanElement>(null);
  const bubbleLiveRef = useRef<HTMLSpanElement>(null);
  const pingRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [stats, setStats] = useState<PlayStats>(ZERO_STATS);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const root = rootRef.current;
    const ball = ballRef.current;
    const ballSkin = skinRef.current;
    const dogWrap = dogRef.current;
    const dogCanvas = canvasRef.current;
    const bubble = bubbleRef.current;
    const bubbleText = bubbleTextRef.current;
    const bubbleLive = bubbleLiveRef.current;
    if (
      !root ||
      !ball ||
      !ballSkin ||
      !dogWrap ||
      !dogCanvas ||
      !bubble ||
      !bubbleText ||
      !bubbleLive
    ) {
      return undefined;
    }

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let engine: PlayEngine | null = null;

    const boot = () => {
      engine?.destroy();
      engine = new PlayEngine({
        nodes: {
          root,
          ball,
          ballSkin,
          dogWrap,
          dogCanvas,
          bubble,
          bubbleText,
          bubbleLive,
          pings: pingRefs.current.filter((el): el is HTMLSpanElement => Boolean(el)),
        },
        reduced: query.matches,
        getFloor: () => document.getElementById("fable-dock")?.offsetHeight ?? 56,
        getKennel: () => {
          const bay = document.getElementById("fable-kennel")?.getBoundingClientRect();
          return bay ? bay.left + bay.width * 0.42 : window.innerWidth - 80;
        },
        onStats: setStats,
      });
      engineRef.current = engine;
      engine.start(window.scrollY < window.innerHeight * 0.5);
    };

    boot();
    query.addEventListener?.("change", boot);
    return () => {
      query.removeEventListener?.("change", boot);
      engine?.destroy();
      engineRef.current = null;
    };
  }, [rootRef]);

  // The canvas reads its colours from the theme tokens, so it has to be told
  // when they flip. One frame later, so the new class has been applied.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => engineRef.current?.readPalette());
    return () => window.cancelAnimationFrame(id);
  }, [resolvedTheme]);

  const api = useMemo<PlayApi>(
    () => ({
      say: (text, hold, priority) => engineRef.current?.say(text, hold, priority),
      lob: () => engineRef.current?.lob(),
      command: (name) => engineRef.current?.command(name),
      bark: (line) => engineRef.current?.bark(line),
      deliver: () => engineRef.current?.deliver(),
      refresh: () => engineRef.current?.refresh(),
      setStay: (stay) => engineRef.current?.setStay(stay),
    }),
    []
  );

  return (
    <PlayContext.Provider value={api}>
      <PlayStatsContext.Provider value={stats}>
        {children}
        <div className={css.play}>
          <div aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <span
                key={index}
                ref={(el) => {
                  pingRefs.current[index] = el;
                }}
                className={css.ping}
              />
            ))}
          </div>
          <div ref={dogRef} className={css.dog}>
            <canvas ref={canvasRef} className={css.dogCanvas} aria-hidden="true" />
            <button
              type="button"
              className={css.dogHit}
              aria-label="Pet Byte"
              title="Byte. Pets accepted."
              onClick={() => engineRef.current?.pet()}
            />
          </div>
          <button
            ref={ballRef}
            type="button"
            className={css.ball}
            aria-label="Throw the ball for Byte"
            title="Drag and let go, or just click"
          >
            <span ref={skinRef} className={css.ballSkin} aria-hidden="true" />
          </button>
          <div ref={bubbleRef} className={css.bubble}>
            <span ref={bubbleTextRef} aria-hidden="true" />
            <span ref={bubbleLiveRef} className={css.srOnly} aria-live="polite" />
          </div>
        </div>
      </PlayStatsContext.Provider>
    </PlayContext.Provider>
  );
};
