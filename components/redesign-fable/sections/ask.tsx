import { FC, useRef, useState } from "react";
import { DogIcon } from "components/icons/dog-icon";
import css from "../fable.module.css";
import { useBallHit } from "../play/playground";
import { Heading } from "./shared";

/* Drafts. Every answer leans on something in content/ or is a joke at my own
   expense; `byte` is the dog's review of the answer. */
const QUESTIONS = [
  {
    q: "Who shouldn't hire you?",
    a: "Anyone who needs a pixel-perfect landing page by Friday. I can do frontend, and this site is the evidence, but my best work is the part nobody screenshots: streaming, search, and things that survive a restart. Also crypto founders. Respectfully, no.",
    byte: "he would add a terminal to the landing page.",
  },
  {
    q: "What are you still bad at?",
    a: "Reading. I get through non-fiction at a pace best described as ongoing. Routines: I lift on weekdays and swim on weekends, in theory. And scope: Continua is a side project that now has its own SDK and a trace debugger.",
    byte: "also throwing. ask me how I know.",
  },
  {
    q: "Why is there a dog on your portfolio?",
    a: "Byte was the chatbot in the terminal. Then he needed a body, then a ball, and now the whole page has physics. Nobody asked for this. He answers questions about me more patiently than I do.",
    byte: "I'm the senior one here. he's the one with the thumbs.",
  },
  {
    q: "Is the AI work real, or is it a wrapper?",
    a: "My day job is the runtime underneath the agents: the streaming adapter, the connection pooling, and the machinery that pauses a run until a human answers. Time to first token went from about 5 seconds to about 500 ms. None of that is a prompt in a trench coat.",
    byte: "I'm a wrapper. I'm at peace with it.",
  },
  {
    q: "Is stack-agnostic a polite word for unfocused?",
    a: "Fair question. Python for the ML research, C# and .NET for search, Go for Continua. I go where the hard part is and learn whatever it happens to be written in. Every detour looks intentional in hindsight.",
    byte: "I have one skill. it's fetch. very employable.",
  },
  {
    q: "Do the numbers on this page hold up?",
    a: "The commits and merged PRs are counted from my own repos. The latency figures are measured, not vibes. Coffee is the one metric I refuse to track honestly.",
    byte: "the fetch counter is audited. by me.",
  },
  {
    q: "What happens if I actually write to you?",
    a: "A person reads it between standups and replies. Work, memes, or both are welcome. If I'm slow, I'm probably travelling and the out-of-office is doing its best.",
    byte: "I carry the mail. I have never read it. can't read.",
  },
] as const;

type Question = typeof QUESTIONS[number];

/** One question. It opens on a click, or when a thrown ball hits it. */
const Item: FC<{ item: Question; index: number; open: boolean; onOpen: () => void }> = ({
  item,
  index,
  open,
  onOpen,
}) => {
  const ref = useRef<HTMLButtonElement>(null);
  useBallHit(ref, (deliberate) => deliberate && onOpen());

  return (
    <li className={css.askItem}>
      <h3 className={css.askH}>
        <button
          ref={ref}
          type="button"
          className={css.askQ}
          data-solid="nudge"
          aria-expanded={open}
          aria-controls={`ask-${index}`}
          onClick={onOpen}
        >
          <span className={css.askMark} aria-hidden="true" />
          {item.q}
        </button>
      </h3>
      <div id={`ask-${index}`} className={css.askPanel} hidden={!open}>
        <p className={css.askA}>{item.a}</p>
        <p className={css.heckle}>
          <DogIcon className={css.heckleDog} />
          <span className={css.srOnly}>Byte adds: </span>
          <q>{item.byte}</q>
        </p>
      </div>
    </li>
  );
};

/**
 * The questions a careful person asks before hiring someone, answered ahead
 * of time. Byte gets the last word on each.
 */
export const Ask: FC = () => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="ask" className={`${css.section} ${css.ask}`} data-section="ask">
      <div className={css.askSide}>
        <Heading title="Before you hire me" />
        <p className={css.lede}>
          The awkward questions, answered before the call so we can skip that part. Byte reviewed
          every answer and has notes.
        </p>
        <p className={css.hint}>Click a question, or throw the ball at one.</p>
      </div>

      <ol className={css.askList}>
        {QUESTIONS.map((item, index) => (
          <Item
            key={item.q}
            item={item}
            index={index}
            open={openIndex === index}
            onOpen={() => setOpenIndex(index)}
          />
        ))}
      </ol>
    </section>
  );
};
