import { FC, FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { ContactHoneypot } from "components/contact-honeypot";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import type { ContactStatus } from "lib/contact-schema";
import { ContactDetails } from "./contact-details";
import styles from "./contact.module.css";
import kit from "./kit.module.css";
import { Answers, sendMessage } from "./send-message";

type Question = {
  field: keyof Answers;
  ask: (name: string) => string;
  placeholder: string;
  maxLength: number;
  /** What to say when the answer will not do. */
  refuse: (answer: string) => string;
};

const QUESTIONS: Question[] = [
  {
    field: "name",
    ask: () => "Hi, who’s this?",
    placeholder: "your name",
    maxLength: 100,
    refuse: (answer) => (answer.length < 2 ? "I need a bit more than that." : ""),
  },
  {
    field: "email",
    ask: (name) => `Hello ${name}. Where do I write back?`,
    placeholder: "you@somewhere.com",
    maxLength: 254,
    refuse: (answer) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer) ? "" : "That one would bounce. Try again?",
  },
  {
    field: "message",
    ask: () => "Got it. So, what’s up?",
    placeholder: "a job, an idea, a bug you found on this site",
    maxLength: 5000,
    refuse: (answer) => (answer.length < 10 ? "Go on, I’m listening." : ""),
  },
];

const EMPTY: Answers = { name: "", email: "", message: "" };

const mailto = ({ name, message }: Answers) =>
  `${SOCIAL_ACCOUNTS.email.href}?subject=${encodeURIComponent(
    `Hello from ${name}`
  )}&body=${encodeURIComponent(message)}`;

/** The contact form, asked one question at a time. */
export const ContactPrompt: FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const hasStarted = useRef(false);
  const [answers, setAnswers] = useState(EMPTY);
  const [asking, setAsking] = useState<keyof Answers | null>("name");
  // One per question, so changing an earlier answer keeps the one being typed.
  const [drafts, setDrafts] = useState(EMPTY);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<ContactStatus>("idle");

  const question = QUESTIONS.find(({ field }) => field === asking);
  const draft = question ? drafts[question.field] : "";
  const answered = QUESTIONS.filter(({ field }) => field !== asking && answers[field]);
  const firstName = answers.name.split(/\s+/)[0];

  const focusCurrent = () =>
    rootRef.current?.querySelector<HTMLElement>("[data-current]")?.focus({ preventScroll: true });

  // Follow the conversation, but never take focus from a page that just loaded.
  useEffect(() => {
    if (hasStarted.current) focusCurrent();
  }, [asking, status]);

  // The message box grows with the message.
  useEffect(() => {
    const box = rootRef.current?.querySelector("textarea");
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [asking, draft]);

  const ask = (field: keyof Answers, text: string, why = "") => {
    hasStarted.current = true;
    setAsking(field);
    setDrafts({ ...drafts, [field]: text });
    setNote(why);
    setStatus("idle");
  };

  const answer = () => {
    if (!question) return;
    const text = draft.trim();
    const objection = question.refuse(text);
    setNote(objection);
    if (objection) {
      focusCurrent();
      return;
    }

    hasStarted.current = true;
    const next = { ...answers, [question.field]: text };
    setAnswers(next);
    const unanswered = QUESTIONS.find(({ field }) => !next[field]);
    setAsking(unanswered?.field ?? null);
    setDrafts({ ...drafts, [question.field]: "" });
  };

  const send = async (website: FormDataEntryValue | null) => {
    setStatus("sending");
    setNote("");
    const result = await sendMessage(answers, website);
    if (result.sent) {
      setStatus("success");
    } else if (result.field) {
      ask(result.field, answers[result.field], result.reason);
    } else {
      setStatus("error");
      setNote(result.reason);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (question) answer();
    else if (status !== "sending") send(new FormData(event.currentTarget).get("website"));
  };

  const handleMessageKey = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    answer();
  };

  const startAgain = () => {
    setAnswers({ ...answers, message: "" });
    ask("message", "");
  };

  if (status === "success") {
    return (
      <div ref={rootRef}>
        <div className={styles.prompt}>
          <div className={styles.asking} role="status">
            <p>Sent. Thanks, {firstName}.</p>
            <span className={styles.note}>I’ll write back to {answers.email}.</span>
          </div>
          <div className={styles.again}>
            <button
              type="button"
              data-current=""
              className={`${kit.button} ${kit.outline}`}
              onClick={startAgain}
            >
              Say something else
            </button>
          </div>
        </div>
        <ContactDetails />
      </div>
    );
  }

  const field = question && {
    id: "contact-prompt",
    "data-current": "",
    value: draft,
    placeholder: question.placeholder,
    maxLength: question.maxLength,
    "aria-invalid": Boolean(note),
    "aria-describedby": "contact-note",
    onChange: (event: { target: { value: string } }) => {
      setDrafts({ ...drafts, [question.field]: event.target.value });
      setNote("");
    },
  };

  return (
    <div ref={rootRef}>
      <form noValidate className={styles.prompt} onSubmit={handleSubmit}>
        <ContactHoneypot />
        {answered.map((past) => (
          <div key={past.field} className={styles.asked}>
            <p>{past.ask(firstName)}</p>
            <button
              type="button"
              title="Change this"
              disabled={status === "sending"}
              onClick={() => ask(past.field, drafts[past.field] || answers[past.field])}
            >
              {answers[past.field]}
            </button>
          </div>
        ))}

        {field && question
          ? <div className={styles.asking}>
              <label htmlFor="contact-prompt">{question.ask(firstName)}</label>
              <div className={styles.line}>
                {question.field === "message"
                  ? <textarea {...field} rows={1} onKeyDown={handleMessageKey} />
                  : <input
                      {...field}
                      type={question.field === "email" ? "email" : "text"}
                      autoComplete={question.field}
                    />}
                <button type="submit" className={kit.button}>
                  Next
                </button>
              </div>
            </div>
          : <div className={styles.asking}>
              <p>That’s everything, {firstName}. Shall I take it?</p>
              <div className={kit.buttonRow}>
                <button
                  type="submit"
                  data-current=""
                  className={kit.button}
                  aria-disabled={status === "sending"}
                >
                  {status === "sending" ? "Sending" : "Send it"}
                </button>
                {status === "error" && (
                  <a href={mailto(answers)} className={`${kit.button} ${kit.outline}`}>
                    Use my own email
                  </a>
                )}
              </div>
            </div>}

        <p id="contact-note" role="status" className={styles.note}>
          {note || (question?.field === "message" && draft && "Shift + Enter for a new line")}
        </p>
      </form>
      <ContactDetails />
    </div>
  );
};
