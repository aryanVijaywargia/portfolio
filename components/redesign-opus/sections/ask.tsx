import { FC } from "react";
import styles from "../page.module.css";
import list from "./list.module.css";

/** `short` is the answer in giant letters, `long` is the one with the details. */
export const QUESTIONS = [
  {
    question: "Who shouldn’t hire you?",
    short: "crypto",
    long: "Crypto founders, respectfully. Also anyone whose plan ends at “wrap the API”. I spend my days on the part under the wrapper, and I have opinions about it.",
  },
  {
    question: "What do you do all day?",
    short: "plumbing",
    long: "Streaming, tool connections, search, and getting an agent to wait politely until a human says yes. When it works, nobody thinks about it. That is the goal.",
  },
  {
    question: "What are you still bad at?",
    short: "routines",
    long: "Gym on weekdays, swimming on weekends, on paper. I also read non-fiction at the speed of continental drift.",
  },
  {
    question: "Can you do frontend?",
    short: "look around",
    long: "This answer could have been a sentence. It is several thousand coloured characters instead. Draw your own conclusions.",
  },
  {
    question: "Is AI taking your job?",
    short: "not yet",
    long: "I’m pretty sure AGI shows up at some point. I’d like to understand it before it starts assigning me story points.",
  },
  {
    question: "Who’s Byte?",
    short: "my dog",
    long: "He lives in the terminal and knows my CV better than I do. Type byte below and ask him something awkward.",
  },
];

type Props = { active: number; onActive: (index: number) => void };

export const Ask: FC<Props> = ({ active, onActive }) => (
  <section id="ask" className={styles.section}>
    <div className={styles.copy}>
      <h2 className={styles.title}>Before you hire me</h2>
      <ul className={list.list}>
        {QUESTIONS.map(({ question, short, long }, index) => (
          <li key={question} data-open={index === active || undefined}>
            <button
              type="button"
              className={list.row}
              aria-expanded={index === active}
              onClick={() => onActive(index)}
            >
              {question}
            </button>
            {index === active
              ? <div className={list.body}>
                  <p>
                    <span className="sr-only">{short}. </span>
                    {long}
                  </p>
                </div>
              : null}
          </li>
        ))}
      </ul>
    </div>
  </section>
);
