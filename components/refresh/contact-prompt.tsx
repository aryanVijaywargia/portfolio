import { FC, KeyboardEvent, useRef, useState } from "react";
import { ContactDetails, EMAIL_PATTERN } from "./contact-details";
import styles from "./contact.module.css";
import kit from "./kit.module.css";

type Question = {
  ask: (answers: string[]) => string;
  placeholder: string;
  /** What to say when the answer will not do. */
  refuse: (answer: string) => string;
};

const firstName = (answers: string[]) => answers[0].split(" ")[0];

const QUESTIONS: Question[] = [
  {
    ask: () => "Hi, who’s this?",
    placeholder: "your name",
    refuse: (answer) => (answer.length < 2 ? "I need a bit more than that." : ""),
  },
  {
    ask: (answers) => `Hello ${firstName(answers)}. Where do I write back?`,
    placeholder: "you@somewhere.com",
    refuse: (answer) => (EMAIL_PATTERN.test(answer) ? "" : "That one would bounce. Try again?"),
  },
  {
    ask: () => "Got it. So, what’s up?",
    placeholder: "a job, an idea, a bug you found on this site",
    refuse: (answer) => (answer.length < 10 ? "Go on, I’m listening." : ""),
  },
];

export const ContactPrompt: FC = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [refusal, setRefusal] = useState("");
  const question = QUESTIONS[answers.length];

  const answer = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const text = draft.trim();
    const objection = question.refuse(text);
    setRefusal(objection);
    if (objection) return;
    setAnswers([...answers, text]);
    setDraft("");
  };

  const reopen = (index: number) => {
    setDraft(answers[index]);
    setAnswers(answers.slice(0, index));
    setRefusal("");
    inputRef.current?.focus();
  };

  return (
    <div>
      {/* Clicking anywhere in the box goes to the line being typed, as in a terminal. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div className={styles.prompt} onClick={() => inputRef.current?.focus()}>
        {answers.map((text, index) => (
          <div key={QUESTIONS[index].placeholder} className={styles.asked}>
            <p>{QUESTIONS[index].ask(answers)}</p>
            <button
              type="button"
              title="Change this"
              onClick={(event) => {
                event.stopPropagation();
                reopen(index);
              }}
            >
              {text}
            </button>
          </div>
        ))}
        {question
          ? <div className={styles.asking}>
              <label htmlFor="contact-prompt">{question.ask(answers)}</label>
              <div>
                <input
                  ref={inputRef}
                  id="contact-prompt"
                  value={draft}
                  placeholder={question.placeholder}
                  autoComplete="off"
                  onKeyDown={answer}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <span role="status">{refusal || (draft ? "Enter" : "")}</span>
              </div>
            </div>
          : <div className={styles.asking}>
              <p>That’s everything, {firstName(answers)}. Shall I take it?</p>
              <div className={kit.buttonRow}>
                <button type="button" className={kit.button}>
                  Send it
                </button>
                <button
                  type="button"
                  className={`${kit.button} ${kit.outline}`}
                  onClick={() => reopen(2)}
                >
                  Change the last bit
                </button>
              </div>
            </div>}
      </div>
      <ContactDetails />
    </div>
  );
};
