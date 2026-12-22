import clsx from "clsx";
import { FC, Fragment, useRef, useState } from "react";
import { ContactDetails, EMAIL_PATTERN } from "./contact-details";
import styles from "./contact.module.css";
import kit from "./kit.module.css";

type Level = "error" | "warning" | "hint";
type Problem = { level: Level; text: string; from?: number; to?: number };

const RULES: { pattern: RegExp; level: Level; text: string }[] = [
  {
    pattern: /quick (call|chat|question|sync)/gi,
    level: "warning",
    text: "Nobody has ever had one of these.",
  },
  {
    pattern: /synerg\w*|circle back|touch base|leverage\w*/gi,
    level: "error",
    text: "Not a word. Try saying it to a friend.",
  },
  { pattern: /crypto|web3|nfts?\b/gi, level: "error", text: "Respectfully, no." },
  {
    pattern: /rock ?star|ninja|10x/gi,
    level: "warning",
    text: "Expected an engineer, found a costume.",
  },
  { pattern: /asap|urgent\w*/gi, level: "warning", text: "Compared to what?" },
  { pattern: /exposure|unpaid/gi, level: "error", text: "Cannot convert this to rent." },
  {
    pattern: /\bgolang\b|\bgo\b(?= )|postgres\w*|elasticsearch|agents?\b/gi,
    level: "hint",
    text: "You have my attention.",
  },
];

const SHORTEST = 10;
const LONG = 700;

const readMessage = (message: string): Problem[] =>
  RULES.flatMap(({ pattern, level, text }) => {
    const found = Array.from(message.matchAll(pattern), (match) => ({
      level,
      text,
      from: match.index!,
      to: match.index! + match[0].length,
    }));
    // A compliment works once.
    return level === "hint" ? found.slice(0, 1) : found;
  }).sort((a, b) => a.from - b.from);

const readRest = (name: string, email: string, message: string): Problem[] => {
  const problems: Problem[] = [];
  if (name.trim().length < 2) problems.push({ level: "error", text: "No name. Any name will do." });
  if (!EMAIL_PATTERN.test(email)) {
    problems.push({
      level: "error",
      text: email ? "I can’t reply to that address." : "No email, so I can’t write back.",
    });
  }
  if (message.trim().length < SHORTEST) {
    problems.push({ level: "error", text: "The message is a bit empty." });
  }
  if (message.length > LONG) {
    problems.push({ level: "hint", text: "It’s long. I’ll read it, but I’m making coffee first." });
  }
  return problems;
};

const OPENING =
  "Hi Aryan, we’re looking for a rockstar to build AI agents. It’s urgent.\n\nDo you have time for a quick call to discuss synergies?";

export const ContactLinter: FC = () => {
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(OPENING);

  const inMessage = readMessage(message);
  const problems = [...inMessage, ...readRest(name, email, message)];
  const errors = problems.filter(({ level }) => level === "error").length;
  const complaints = problems.filter(({ level }) => level !== "hint").length;
  const lineOf = (at: number) => message.slice(0, at).split("\n").length + 3;

  // The same text sits behind the textarea, where it can carry the underlines.
  const pieces = inMessage
    .filter(({ from }, index) => !index || from! >= inMessage[index - 1].to!)
    .map(({ from, to, level }, index, all) => (
      <Fragment key={from}>
        {message.slice(index ? all[index - 1].to : 0, from)}
        <mark data-level={level}>{message.slice(from, to)}</mark>
      </Fragment>
    ));
  const rest = message.slice(inMessage.length ? inMessage[inMessage.length - 1].to : 0);

  const show = ({ from, to }: Problem) => {
    if (from === undefined) return;
    messageRef.current!.focus();
    messageRef.current!.setSelectionRange(from, to!);
  };

  return (
    <div>
      <form className={styles.editor} onSubmit={(event) => event.preventDefault()}>
        <div className={styles.code}>
          <label className={styles.field}>
            <span>from</span>
            <input
              value={name}
              placeholder="your name"
              autoComplete="name"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>reply to</span>
            <input
              value={email}
              type="email"
              placeholder="you@somewhere.com"
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <div className={styles.message}>
            <div aria-hidden="true">
              {pieces}
              {rest}{" "}
            </div>
            <textarea
              ref={messageRef}
              aria-label="Your message"
              spellCheck={false}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
          </div>
        </div>
        <div className={styles.problems}>
          <h3>
            {complaints ? `${complaints} problem${complaints > 1 ? "s" : ""}` : "No problems"}
          </h3>
          <ul aria-live="polite">
            {problems.map((problem) => (
              <li key={`${problem.text}${problem.from ?? ""}`} data-level={problem.level}>
                <button type="button" onClick={() => show(problem)}>
                  <span>{problem.text}</span>
                  {problem.from === undefined
                    ? null
                    : <small>
                        line {lineOf(problem.from)}, “{message.slice(problem.from, problem.to)}”
                      </small>}
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.send}>
            <button type="submit" className={kit.button} disabled={errors > 0}>
              {errors ? "Fix the red ones to send" : "Send it"}
            </button>
          </div>
        </div>
      </form>
      <ContactDetails />
    </div>
  );
};
