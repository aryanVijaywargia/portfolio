import { useAchievementActions } from "components/achievements";
import { FC, useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { Terminal } from "./terminal";
import { TerminalChatbot } from "./terminal-chatbot";
import { CopyButton } from "components/copy-button";
import { useChatbot } from "components/_stores/chatbot-store";
import { usePortfolioMode } from "components/_stores/portfolio-mode-context";
import type { CodeGroupProps } from "components/typography/code";
import { pickRandomStationIndex, RADIO_STATIONS } from "lib/music/radio-stations";
import type { MusicRequestKind, RadioStation } from "lib/music/radio-stations";
import type { ScratchpadNote } from "lib/scratchpad";

/**
 * Opening level for the radio, as a fraction of system volume.
 *
 * A third is audible on speakers without being punishing on headphones; the
 * `volume <0-100>` command inside the radio overrides it at any time.
 */
const RADIO_DEFAULT_VOLUME = 0.35;

const SnakeGame = dynamic(() => import("./snake-game").then((mod) => mod.SnakeGame), {
  ssr: false,
});
const DungeonGame = dynamic(() => import("./dungeon-game").then((mod) => mod.DungeonGame), {
  ssr: false,
});
const RacerGame = dynamic(() => import("./racer-game").then((mod) => mod.RacerGame), {
  ssr: false,
});
const GameMenu = dynamic(() => import("./game-menu").then((mod) => mod.GameMenu), {
  ssr: false,
});
const IntroReel = dynamic(() => import("./intro-reel").then((mod) => mod.IntroReel), {
  ssr: false,
});
const TerminalRadio = dynamic(() => import("./terminal-radio").then((mod) => mod.TerminalRadio), {
  ssr: false,
});
const TerminalScratchpad = dynamic(
  () => import("./terminal-scratchpad").then((mod) => mod.TerminalScratchpad),
  { ssr: false }
);
const TypingTest = dynamic(() => import("./typing-test").then((mod) => mod.TypingTest), {
  ssr: false,
});
const Code = dynamic(() => import("components/typography/code").then((mod) => mod.Code), {
  ssr: false,
});

/** What to open straight away when something outside the terminal starts it. */
export type TerminalLaunch =
  | "terminal"
  | "chatbot"
  | "games"
  | "radio"
  | "scratchpad"
  | "typing-test";

type InteractiveTerminalProps = {
  code?: string | string[];
  launch?: TerminalLaunch;
  initialScratchpadNotes: ScratchpadNote[] | null;
  language: CodeGroupProps["language"];
};

type ScratchpadLoadOptions = {
  quiet?: boolean;
  signal?: AbortSignal;
};

export const InteractiveTerminal: FC<InteractiveTerminalProps> = ({
  code,
  initialScratchpadNotes,
  language,
  launch,
}) => {
  const [mode, setMode] = useState<
    | "terminal"
    | "editor"
    | "chatbot"
    | "game-menu"
    | "snake"
    | "dungeon"
    | "racer"
    | "intro-reel"
    | "radio"
    | "scratchpad"
    | "typing-test"
  >("terminal");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTerminalMaximized, setIsTerminalMaximized] = useState(false);
  const [replayIntroKey, setReplayIntroKey] = useState(0);
  const [skipTerminalIntroOnce, setSkipTerminalIntroOnce] = useState(false);
  const [editorCode, setEditorCode] = useState<string | string[] | null>(code ?? null);
  const [musicStationIndex, setMusicStationIndex] = useState(0);
  const [scratchpadNotes, setScratchpadNotes] = useState<ScratchpadNote[]>(
    initialScratchpadNotes ?? []
  );
  const [isScratchpadLoading, setIsScratchpadLoading] = useState(initialScratchpadNotes === null);
  const [scratchpadLoadError, setScratchpadLoadError] = useState("");
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  /** Set once, so re-entering the radio does not undo the listener's volume. */
  const radioVolumeInitialisedRef = useRef(false);
  const triggerChatbot = useChatbot((state) => state.triggerChatbot);
  const requestChatbot = useChatbot((state) => state.requestChatbot);
  const clearTrigger = useChatbot((state) => state.clearTrigger);
  const closeChat = useChatbot((state) => state.closeChat);
  const { trackAchievementEvent } = useAchievementActions();
  const { activateBatman } = usePortfolioMode();

  const loadScratchpadNotes = useCallback(
    async ({ quiet = false, signal }: ScratchpadLoadOptions = {}) => {
      if (!quiet) {
        setScratchpadLoadError("");
        setIsScratchpadLoading(true);
      }

      try {
        const response = await fetch("/api/scratchpad", { signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || "Could not open the shared file.");

        setScratchpadNotes(Array.isArray(data.notes) ? data.notes : []);
        setScratchpadLoadError("");
      } catch (loadError) {
        if ((loadError as Error).name !== "AbortError" && !quiet) {
          setScratchpadLoadError((loadError as Error).message || "Could not open the shared file.");
        }
      } finally {
        if (!quiet && !signal?.aborted) setIsScratchpadLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadScratchpadNotes({
      quiet: initialScratchpadNotes !== null,
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [initialScratchpadNotes, loadScratchpadNotes]);

  const handleScratchpadNoteCreated = useCallback((note: ScratchpadNote) => {
    setScratchpadNotes((currentNotes) => [note, ...currentNotes].slice(0, 50));
  }, []);

  // Lock body scroll when modal is open
  useEffect(() => {
    const isModalOpen = isExpanded || isTerminalMaximized;
    if (isModalOpen) {
      const scrollY = window.scrollY;
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.left = "0";
      document.body.style.right = "0";
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.position = "";
        document.body.style.top = "";
        document.body.style.left = "";
        document.body.style.right = "";
        document.body.style.overflow = "";
        window.scrollTo(0, scrollY);
      };
    }
    return undefined;
  }, [isExpanded, isTerminalMaximized]);

  useEffect(() => {
    if (!skipTerminalIntroOnce || mode !== "terminal") return undefined;

    const timeoutId = window.setTimeout(
      () => {
        setSkipTerminalIntroOnce(false);
      },
      0
    );

    return () => window.clearTimeout(timeoutId);
  }, [mode, skipTerminalIntroOnce]);

  const handleSwitchToEditor = () => {
    setMode("editor");
    if (editorCode !== null) return;

    // @ts-ignore - raw-loader modules are configured in Next's webpack pipeline.
    import("!!raw-loader!content/code-blocks/hero.tsx").then((mod) => {
      setEditorCode(`${mod.default ?? ""}`);
    });
  };

  const handleSwitchToTerminal = () => {
    setMode("terminal");
  };

  const handleSwitchToChatbot = () => {
    setMode("chatbot");
    setIsExpanded(true);
  };

  const handleExitChatbot = () => {
    setSkipTerminalIntroOnce(true);
    setMode("terminal");
    setIsExpanded(false);
    closeChat();
    clearTrigger();
  };

  const handleSwitchToGame = () => {
    trackAchievementEvent({ type: "arcade:opened" });
    setMode("game-menu");
    setIsTerminalMaximized(true);
  };

  const handleSwitchToIntroReel = () => {
    setMode("intro-reel");
    setIsTerminalMaximized(true);
  };

  const startRadio = useCallback((stationIndex: number) => {
    const audio = musicAudioRef.current;
    const station = RADIO_STATIONS[stationIndex];
    if (!audio) return station;

    // Only the first entry sets a level. It used to be pinned to 1 on every
    // entry, so a live stream opened at full system output with no warning —
    // painful on headphones. Later entries leave whatever `volume <0-100>`
    // was last set to, so the listener's choice is not overridden.
    if (!radioVolumeInitialisedRef.current) {
      audio.volume = RADIO_DEFAULT_VOLUME;
      radioVolumeInitialisedRef.current = true;
    }
    audio.muted = false;
    if (audio.src !== station.streamUrl) {
      audio.src = station.streamUrl;
      audio.load();
    }
    audio.play().catch(() => undefined);
    setMusicStationIndex(stationIndex);
    setMode("radio");
    return station;
  }, []);

  const handleSwitchToRadio = () => {
    startRadio(0);
  };

  const handleSwitchToScratchpad = () => {
    setMode("scratchpad");
    setIsTerminalMaximized(true);
  };

  const handleSwitchToTypingTest = () => {
    setMode("typing-test");
    setIsTerminalMaximized(true);
  };

  // Only the first render launches; after that the terminal is the visitor's.
  useEffect(() => {
    if (launch === "chatbot") handleSwitchToChatbot();
    else if (launch === "games") handleSwitchToGame();
    else if (launch === "radio") handleSwitchToRadio();
    else if (launch === "scratchpad") handleSwitchToScratchpad();
    else if (launch === "typing-test") handleSwitchToTypingTest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChatbotMusicRequest = useCallback((_kind: MusicRequestKind): RadioStation => {
    const stationIndex = pickRandomStationIndex();
    const station = startRadio(stationIndex);
    setIsExpanded(false);
    setSkipTerminalIntroOnce(false);
    closeChat();
    clearTrigger();
    return station;
  }, [clearTrigger, closeChat, startRadio]);

  const handleExitRadio = () => {
    const audio = musicAudioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setSkipTerminalIntroOnce(true);
    setMode("terminal");
  };

  const handleExitGame = () => {
    setSkipTerminalIntroOnce(true);
    setMode("terminal");
    setIsTerminalMaximized(false);
  };

  const handleSelectGame = (gameId: string) => {
    if (gameId === "snake") {
      setMode("snake");
    } else if (gameId === "dungeon") {
      setMode("dungeon");
    } else if (gameId === "racer") {
      setMode("racer");
    }
  };

  const handleExitToGameMenu = () => {
    setMode("game-menu");
  };

  const handleMaximizeTerminal = () => {
    setIsTerminalMaximized(true);
  };

  const handleMinimizeTerminal = () => {
    setSkipTerminalIntroOnce(true);
    setMode("terminal");
    setIsTerminalMaximized(false);
  };

  useEffect(() => {
    if (mode !== "scratchpad" || !isTerminalMaximized) return undefined;

    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSkipTerminalIntroOnce(true);
      setMode("terminal");
      setIsTerminalMaximized(false);
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isTerminalMaximized, mode]);

  const handleExitIntroReel = () => {
    setSkipTerminalIntroOnce(true);
    setMode("terminal");
    setIsTerminalMaximized(false);
  };

  const handleChatbotMessageSent = useCallback(
    () => trackAchievementEvent({ type: "chatbot:message-sent" }),
    [trackAchievementEvent]
  );
  const handleSnakeScoreChange = useCallback(
    (score: number) => trackAchievementEvent({ type: "snake:score", score }),
    [trackAchievementEvent]
  );
  const handleRacerScoreChange = useCallback(
    (score: number) => trackAchievementEvent({ type: "racer:score", score }),
    [trackAchievementEvent]
  );
  const handleDungeonEscape = useCallback(
    () => trackAchievementEvent({ type: "dungeon:escaped" }),
    [trackAchievementEvent]
  );
  const handleValidCommand = useCallback(
    (command: string) => trackAchievementEvent({ type: "terminal:valid-command", command }),
    [trackAchievementEvent]
  );
  const handleSourceDiver = useCallback(
    () => trackAchievementEvent({ type: "terminal:source-diver" }),
    [trackAchievementEvent]
  );
  const handleSecretDiscovered = useCallback(
    () => trackAchievementEvent({ type: "terminal:secret-discovered" }),
    [trackAchievementEvent]
  );
  const handleRootAccess = useCallback(
    () => trackAchievementEvent({ type: "terminal:root-access" }),
    [trackAchievementEvent]
  );

  const isModal = isExpanded || isTerminalMaximized;
  const isInlineAudioMode = mode === "radio";

  // Determine terminal title
  const terminalTitle = isExpanded
    ? "🐕 Byte v1.0 (Connected)"
    : mode === "snake"
    ? "🐍 Snake - Terminal"
    : mode === "dungeon"
    ? "⚔️ Dungeon Quest - Terminal"
    : mode === "racer"
    ? "🏎️ Turbo Racer - Terminal"
    : mode === "game-menu"
    ? "🎮 Games - Terminal"
    : mode === "intro-reel"
    ? "whois.mp4 - Terminal"
    : mode === "radio"
    ? "radio — zsh"
    : mode === "scratchpad"
    ? "Shared Notes"
    : mode === "typing-test"
    ? "typetest - zsh"
    : mode === "editor"
    ? "/index.tsx"
    : "aryan@macbook - zsh";

  // Replay Rick intro (red button in terminal mode)
  const handleReplayIntro = () => {
    setReplayIntroKey((k) => k + 1);
  };

  // Minimize maximized terminal and replay Rick intro
  const handleMinimizeAndReplayIntro = () => {
    handleMinimizeTerminal();
    handleReplayIntro();
  };

  // Determine close handler
  const handleClose = isExpanded
    ? handleExitChatbot
    : isTerminalMaximized && mode === "terminal"
    ? handleMinimizeAndReplayIntro
    : isTerminalMaximized && mode === "intro-reel"
    ? handleExitIntroReel
    : isTerminalMaximized
    ? handleMinimizeTerminal
    : isInlineAudioMode
    ? handleExitRadio
    : mode === "editor" || mode === "scratchpad"
    ? handleSwitchToTerminal
    : mode === "terminal"
    ? handleReplayIntro
    : undefined;

  // Determine title click handler (for launching chatbot from title)
  const handleTitleClick = !isExpanded && mode === "terminal" ? requestChatbot : undefined;

  const layoutTransition = { type: "spring" as const, damping: 25, stiffness: 300 };
  const windowSizeClass = isExpanded
    ? "h-[min(80svh,42rem)] w-[calc(100vw-2rem)] max-w-2xl sm:w-[90vw]"
    : mode === "intro-reel" && isTerminalMaximized
    ? "h-[min(86svh,48rem)] w-[calc(100vw-2rem)] max-w-5xl sm:w-[94vw]"
    : mode === "scratchpad" && isTerminalMaximized
    ? "h-[min(88svh,50rem)] w-[calc(100vw-1rem)] max-w-4xl sm:w-[94vw]"
    : isTerminalMaximized
    ? "h-[min(80svh,42rem)] w-[calc(100vw-2rem)] max-w-3xl sm:w-[90vw]"
    : "h-[22rem] w-full sm:h-[24rem] lg:h-[27rem]";

  // Terminal content based on current mode
  const terminalContent = isExpanded
    ? <TerminalChatbot
        onExit={handleExitChatbot}
        onMessageSent={handleChatbotMessageSent}
        onPlayMusic={handleChatbotMusicRequest}
      />
    : mode === "game-menu"
    ? <GameMenu onSelectGame={handleSelectGame} onExit={handleExitGame} />
    : mode === "snake"
    ? <SnakeGame onGameEnd={handleExitToGameMenu} onScoreChange={handleSnakeScoreChange} />
    : mode === "dungeon"
    ? <DungeonGame onGameEnd={handleExitToGameMenu} onEscape={handleDungeonEscape} />
    : mode === "racer"
    ? <RacerGame onGameEnd={handleExitToGameMenu} onScoreChange={handleRacerScoreChange} />
    : mode === "intro-reel"
    ? <IntroReel onExit={handleExitIntroReel} />
    : mode === "radio"
    ? <TerminalRadio
        audio={musicAudioRef.current!}
        initialStationIndex={musicStationIndex}
        onExit={handleExitRadio}
      />
    : mode === "scratchpad"
    ? <TerminalScratchpad
        notes={scratchpadNotes}
        isLoading={isScratchpadLoading}
        loadError={scratchpadLoadError}
        onRefresh={loadScratchpadNotes}
        onNoteCreated={handleScratchpadNoteCreated}
      />
    : mode === "typing-test"
    ? <TypingTest onExit={handleMinimizeTerminal} />
    : mode === "editor"
    ? <div className="scrollbar-none h-full overflow-auto p-3">
        <Code
          className="text-[13px]"
          code={editorCode ?? "Loading source..."}
          language={language}
        />
      </div>
    : <Terminal
        onSwitchToEditor={handleSwitchToEditor}
        onSwitchToChatbot={handleSwitchToChatbot}
        onSwitchToGameMenu={handleSwitchToGame}
        onSwitchToIntroReel={handleSwitchToIntroReel}
        onSwitchToRadio={handleSwitchToRadio}
        onSwitchToScratchpad={handleSwitchToScratchpad}
        onSwitchToTypingTest={handleSwitchToTypingTest}
        triggerChatbot={triggerChatbot}
        onTriggerHandled={clearTrigger}
        onValidCommand={handleValidCommand}
        onSourceDiver={handleSourceDiver}
        onSecretDiscovered={handleSecretDiscovered}
        onRootAccess={handleRootAccess}
        onBatmanTheme={activateBatman}
        replayIntroKey={replayIntroKey}
        skipIntro={skipTerminalIntroOnce}
      />;

  const terminalWindow = (
    <motion.figure
      layout
      layoutId="terminal-window"
      transition={layoutTransition}
      className={`terminal-window relative flex min-h-0 flex-col overflow-hidden shadow-2xl ${
        isModal ? "pointer-events-auto" : ""
      } ${
        mode === "scratchpad"
          ? "notes-window rounded-xl border border-black/15 dark:border-white/15"
          : "rounded-lg"
      } ${windowSizeClass}`}
      onClick={isModal ? (e) => e.stopPropagation() : undefined}
    >
      {mode === "scratchpad"
        ? <motion.header
            layout="position"
            className="notes-titlebar flex h-12 shrink-0 items-center justify-between gap-3 border-b border-black/10 px-3 dark:border-white/10 sm:px-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#ffcc00]/15 text-[#9a7100] dark:text-[#ffcc00]"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                >
                  <path d="M6.25 5.75h7.5M6.25 9.75h7.5M6.25 13.75h4.5" />
                </svg>
              </span>

              <div className="min-w-0 leading-tight">
                <p className="truncate text-[12px] font-semibold text-[#303034] dark:text-[#f2f2f4]">
                  Shared Notes
                </p>
                <p className="hidden text-[10px] text-[#7c7c81] dark:text-[#8f8f95] sm:block">
                  Public board · anonymous
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-1.5 text-[10px] font-medium text-[#7c7c81] dark:text-[#929298] md:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#d89b00] dark:bg-[#ffcc00]" />
                Live
              </span>

              <button
                type="button"
                onClick={handleMinimizeTerminal}
                className="group inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/10 bg-white/55 px-2.5 text-[11px] font-medium text-[#515156] shadow-sm transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d89b00]/60 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#d5d5d8] dark:hover:bg-white/[0.1]"
                aria-label="Back to terminal"
              >
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6.5 3.5 2 8l4.5 4.5M2.5 8H14" />
                </svg>
                <span>Terminal</span>
                <kbd className="ml-0.5 hidden rounded border border-black/10 bg-black/[0.04] px-1 py-0.5 font-sans text-[9px] font-normal text-[#85858a] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#8f8f95] sm:inline">
                  Esc
                </kbd>
              </button>
            </div>
          </motion.header>
        : /* macOS Window Title Bar */
          <motion.header
            layout="position"
            className="terminal-titlebar flex h-8 items-center rounded-t-lg border-b border-[#cccccc] bg-[#dddddd] px-3 dark:border-[#1e293b]/60 dark:bg-[#0f172a]/90"
          >
            {/* Traffic Light Buttons */}
            <div className="flex shrink-0 items-center gap-2">
              {/* Red - Close */}
              <button
                onClick={handleClose}
                className={`traffic-light group flex h-3 w-3 items-center justify-center rounded-full bg-[#ff5f57] ${
                  handleClose ? "cursor-pointer" : ""
                }`}
                aria-label="Close"
              >
                {handleClose && (
                  <svg
                    className="h-2 w-2 text-[#4a0002] opacity-0 group-hover:opacity-100"
                    viewBox="0 0 12 12"
                    fill="currentColor"
                  >
                    <path d="M6 4.586L9.293 1.293a1 1 0 111.414 1.414L7.414 6l3.293 3.293a1 1 0 01-1.414 1.414L6 7.414l-3.293 3.293a1 1 0 01-1.414-1.414L4.586 6 1.293 2.707a1 1 0 011.414-1.414L6 4.586z" />
                  </svg>
                )}
              </button>
              {/* Yellow - Minimize */}
              <button
                onClick={isModal || isInlineAudioMode ? handleClose : undefined}
                className={`traffic-light group flex h-3 w-3 items-center justify-center rounded-full bg-[#febc2e] ${
                  isModal || isInlineAudioMode ? "cursor-pointer" : ""
                }`}
                aria-label="Minimize"
              >
                <svg
                  className="h-2 w-2 text-[#985700] opacity-0 group-hover:opacity-100"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                >
                  <rect x="1" y="5.5" width="10" height="1" />
                </svg>
              </button>
              {/* Green - Maximize/Zoom */}
              <button
                onClick={
                  isInlineAudioMode
                    ? undefined
                    : isModal
                    ? handleClose
                    : mode === "editor"
                    ? handleSwitchToTerminal
                    : handleMaximizeTerminal
                }
                disabled={isInlineAudioMode}
                className={`traffic-light group flex h-3 w-3 items-center justify-center rounded-full bg-[#28c840] ${
                  isInlineAudioMode ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                }`}
                aria-label={
                  isInlineAudioMode
                    ? "Audio player stays inline"
                    : isModal
                    ? "Exit fullscreen"
                    : "Fullscreen"
                }
              >
                <svg
                  className="h-2 w-2 text-[#006500] opacity-0 group-hover:opacity-100"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                >
                  <path d="M5 1H1v4h1V2.707l3.146 3.147.708-.708L2.707 2H5V1zm6 5h-1v2.293L6.854 5.146l-.708.708L9.293 9H7v1h4V6z" />
                </svg>
              </button>
            </div>

            {/* Tabs - decorative, both themes */}
            {!isModal && mode === "terminal" && (
              <div className="ml-3 flex shrink-0 items-center gap-1">
                <span className="rounded px-2 py-0.5 font-mono text-[11px] text-cyan-700 [background:rgba(6,182,212,0.12)] dark:text-[#67e8f9]">
                  ~/aryan
                </span>
              </div>
            )}

            {/* Explicit back affordance in editor mode */}
            {!isModal && mode === "editor" && (
              <button
                onClick={handleSwitchToTerminal}
                className="ml-3 inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-cyan-700 transition-colors [background:rgba(6,182,212,0.12)] hover:text-cyan-900 dark:text-[#67e8f9] dark:hover:text-cyan-200"
                aria-label="Back to terminal"
              >
                <span aria-hidden="true">←</span>
                <span>back</span>
              </button>
            )}

            {!isModal && isInlineAudioMode && (
              <button
                onClick={handleExitRadio}
                className="ml-3 inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] text-cyan-700 transition-colors [background:rgba(6,182,212,0.12)] hover:text-cyan-900 dark:text-[#67e8f9] dark:hover:text-cyan-200"
                aria-label="Back to terminal"
              >
                <span aria-hidden="true">←</span>
                <span>terminal</span>
              </button>
            )}

            {/* Window Title */}
            {/* `min-w-0` so this can shrink past its longest word, and `truncate`
                so it clips instead of wrapping. A flex item defaults to
                min-content width, which left the title stuck at 96.8px in a
                330px window - it wrapped to three lines and spilled out of the
                fixed 32px bar, over the tab chip. */}
            <div
              className={`min-w-0 flex-1 truncate text-center ${
                handleTitleClick ? "cursor-pointer" : ""
              }`}
              onClick={handleTitleClick}
              title={handleTitleClick ? "Launch Byte" : undefined}
            >
              <span className="select-none text-xs font-medium text-[#6b6b6b] dark:text-[#9d9d9d]">
                {terminalTitle}
              </span>
            </div>

            {/* Right side - Copy button for editor mode */}
            <div className="flex w-8 shrink-0 justify-end sm:w-14">
              {!isModal && mode === "editor" && (
                <CopyButton
                  content={Array.isArray(editorCode) ? editorCode.join("\n") : editorCode ?? ""}
                  className="text-gray-400 hover:text-white"
                />
              )}
            </div>
          </motion.header>}

      {/* Content */}
      <main
        className={`terminal-content relative min-h-0 flex-1 overflow-hidden ${
          mode === "scratchpad"
            ? "bg-[#f4f3ef] dark:bg-[#1c1c1e]"
            : "bg-white dark:bg-[#060810] dark:bg-gradient-to-b dark:from-[#0a0e1a] dark:to-[#060810]"
        }`}
      >
        {/* cyan radial tint at top (dark mode only) */}
        {mode !== "scratchpad" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden dark:block"
            style={{
              background: "radial-gradient(ellipse at top, rgba(6,182,212,0.08), transparent 60%)",
            }}
          />
        )}
        <div className="relative h-full">{terminalContent}</div>
      </main>

      {/* Status strip - only on the default terminal view (not games/chatbot/editor/modal) */}
      {!isModal && mode === "terminal" && (
        <footer className="terminal-statusbar relative flex h-7 shrink-0 items-center justify-between border-t border-slate-200 bg-slate-100/80 px-4 font-mono text-[11px] text-slate-500 dark:border-slate-400/10 dark:bg-[#0f172a]/60 dark:text-[#64748b]">
          <div className="flex items-center gap-3.5">
            <span className="text-cyan-600 dark:text-[#67e8f9]">● live</span>
            <span>main</span>
            <span className="hidden sm:inline">node 20.11</span>
          </div>
          <span className="hidden sm:inline">↵ try `help`</span>
        </footer>
      )}

      <style jsx>{`
        .terminal-window {
          box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.6),
            0 20px 50px -18px rgba(15, 23, 42, 0.25), 0 0 80px -25px rgba(6, 182, 212, 0.18);
        }
        :global(.dark) .terminal-window {
          box-shadow: 0 0 0 1px rgba(148, 163, 184, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.08),
            inset 0 0 0 1px rgba(255, 255, 255, 0.04), 0 30px 60px -20px rgba(0, 0, 0, 0.7),
            0 0 90px -20px rgba(6, 182, 212, 0.35);
        }

        .terminal-content {
          overscroll-behavior-y: auto;
        }

        .traffic-light {
          transition: filter 0.15s ease;
        }

        .terminal-window:not(:hover) .traffic-light {
          filter: saturate(0.8);
        }

        .notes-window {
          box-shadow: 0 26px 75px -22px rgba(0, 0, 0, 0.52), 0 8px 24px -12px rgba(0, 0, 0, 0.3);
        }

        .notes-titlebar {
          background: rgba(236, 235, 231, 0.96);
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif;
          backdrop-filter: blur(18px);
        }

        :global(.dark) .notes-titlebar {
          background: rgba(24, 24, 27, 0.96);
        }
      `}</style>
    </motion.figure>
  );

  return (
    <LayoutGroup>
      <audio ref={musicAudioRef} className="hidden" preload="none" aria-hidden="true" />
      {!isModal && terminalWindow}
      {isModal &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <AnimatePresence>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm"
                onClick={handleClose}
              />
            </AnimatePresence>
            <div className="pointer-events-none fixed inset-0 z-[110] flex items-center justify-center px-4 py-6 sm:px-6">
              {terminalWindow}
            </div>
          </>,
          document.body
        )}
    </LayoutGroup>
  );
};

export default InteractiveTerminal;
