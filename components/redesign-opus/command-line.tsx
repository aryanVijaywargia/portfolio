import { FC, FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import styles from "./command-line.module.css";
import { COMMANDS, CommandResult, interpret } from "./commands";

const HINTS = ["help", "boom", "kill", "games", "byte", "wow"];
const LISTED = Object.entries(COMMANDS).filter(([, command]) => command.about);

/** The prompt at the foot of the screen. Typing anywhere on the page lands in it. */
export const CommandLine: FC<{ onRun: (result: CommandResult) => void }> = ({ onRun }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [reply, setReply] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [hint, setHint] = useState(0);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setHint((index) => (index + 1) % HINTS.length), 2600);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const focusOnType = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const busy = target.closest("input, textarea, select, .terminal-window, [role=dialog]");
      if (busy || event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[a-z]$/i.test(event.key)) inputRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", focusOnType);
    return () => window.removeEventListener("keydown", focusOnType);
  }, []);

  useEffect(() => {
    if (!reply) return undefined;
    const timer = window.setTimeout(() => setReply(""), 5000);
    return () => window.clearTimeout(timer);
  }, [reply]);

  const run = (command: string) => {
    setValue("");
    if (!command.trim()) return;
    const next = [...history, command];
    setHistory(next);
    setCursor(next.length);
    if (command.trim().toLowerCase() === "help") {
      setReply("");
      setHelpOpen(true);
      return;
    }
    const result = interpret(command);
    setHelpOpen(false);
    setReply(result.say ?? "");
    onRun(result);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(value);
  };

  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setHelpOpen(false);
      inputRef.current?.blur();
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = cursor + (event.key === "ArrowUp" ? -1 : 1);
      if (next < 0 || next > history.length) return;
      setCursor(next);
      setValue(history[next] ?? "");
    }
    if (event.key === "Tab" && value) {
      const match = LISTED.find(([name]) => name.startsWith(value.toLowerCase()));
      if (match) {
        event.preventDefault();
        setValue(match[0]);
      }
    }
  };

  return (
    <div className={styles.dock}>
      {helpOpen
        ? <ul className={styles.help} aria-label="Commands">
            {LISTED.map(([name, command]) => (
              <li key={name}>
                <button type="button" onClick={() => run(name)}>
                  <b>{name}</b> <span>{command.about}</span>
                </button>
              </li>
            ))}
          </ul>
        : null}
      <p role="status" className={styles.reply}>
        {reply}
      </p>
      <form className={styles.line} onSubmit={submit}>
        <label htmlFor="command">
          visitor<span>@aryan</span> ~ $
        </label>
        <input
          ref={inputRef}
          id="command"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKey}
          placeholder={`try ${HINTS[hint]}`}
          aria-label="Command line"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <button type="button" onClick={() => (helpOpen ? setHelpOpen(false) : run("help"))}>
          {helpOpen ? "close" : "help"}
        </button>
      </form>
    </div>
  );
};
