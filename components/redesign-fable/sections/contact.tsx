import Link from "next/link";
import { FC, FormEvent, ReactNode, useState } from "react";
import { ContactHoneypot } from "components/contact-honeypot";
import { CONTACT } from "content/contact";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import type { ContactStatus } from "lib/contact-schema";
import css from "../fable.module.css";
import { usePlay } from "../play/playground";
import { ArrowGlyph, Heading } from "./shared";

/** Editor-chrome text. Looks like a source comment; it is copy. */
const IDLE_COMMENT = "// read between standups";
const FORM_COMMENT = "// Fill in the strings and run it. Byte handles delivery.";

/* The schema's own messages are zod's defaults; these say the same thing the
   way a compiler would, since the form is pretending to be one. */
const FIELD_ERRORS: Record<string, string> = {
  name: "TypeError: name needs at least 2 characters. Initials count.",
  email: "TypeError: that email does not parse. I checked twice.",
  message: "TypeError: message needs at least 10 characters. Say a little more.",
};

const Lights: FC = () => (
  <span className={css.lights} aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

const Row: FC<{ n: number; indent?: number; children?: ReactNode }> = ({
  n,
  indent = 0,
  children,
}) => (
  <div className={css.codeRow}>
    <span className={css.lineNo} aria-hidden="true">
      {n}
    </span>
    <span style={{ paddingLeft: `${indent * 1.4}ch` }}>{children}</span>
  </div>
);

const K: FC<{ children: ReactNode }> = ({ children }) => (
  <span className={css.tokKey}>{children}</span>
);
const P: FC<{ children: ReactNode }> = ({ children }) => (
  <span className={css.tokPunct}>{children}</span>
);

const ContactInfo: FC = () => {
  const info = CONTACT.contactInfo;
  return (
    <div className={css.window} data-solid="nudge">
      <div className={css.windowBar}>
        <Lights />
        <span className={css.windowName}>contact_info.json</span>
      </div>
      <div className={css.code}>
        <Row n={1}>
          <P>{"{"}</P>
        </Row>
        <Row n={2} indent={1}>
          <K>&quot;status&quot;</K>
          <P>: </P>
          <span className={css.tokStr}>&quot;{info.status}&quot;</span>
          <P>,</P>
        </Row>
        <Row n={3} indent={1}>
          <K>&quot;email&quot;</K>
          <P>: </P>
          <a className={css.tokLink} href={SOCIAL_ACCOUNTS.email.href}>
            &quot;{info.email}&quot;
          </a>
          <P>,</P>
        </Row>
        <Row n={4} indent={1}>
          <K>&quot;socials&quot;</K>
          <P>: {"{"}</P>
        </Row>
        <Row n={5} indent={2}>
          <K>&quot;github&quot;</K>
          <P>: </P>
          <a
            className={css.tokLink}
            href={SOCIAL_ACCOUNTS.github.href}
            target="_blank"
            rel="noreferrer"
          >
            &quot;{info.socials.github}&quot;
          </a>
          <P>,</P>
        </Row>
        <Row n={6} indent={2}>
          <K>&quot;linkedin&quot;</K>
          <P>: </P>
          <a
            className={css.tokLink}
            href={SOCIAL_ACCOUNTS.linkedin.href}
            target="_blank"
            rel="noreferrer"
          >
            &quot;{info.socials.linkedin}&quot;
          </a>
        </Row>
        <Row n={7} indent={1}>
          <P>{"},"}</P>
        </Row>
        <Row n={8} indent={1}>
          <K>&quot;location&quot;</K>
          <P>: </P>
          <span className={css.tokStr}>&quot;{info.location}&quot;</span>
        </Row>
        <Row n={9}>
          <P>{"}"}</P>
        </Row>
        <Row n={10} />
        <Row n={11}>
          <span className={css.tokComment}>{IDLE_COMMENT}</span>
          <span className={css.caret} aria-hidden="true" />
        </Row>
      </div>
    </div>
  );
};

const ContactForm: FC = () => {
  const play = usePlay();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<ContactStatus>("idle");
  const [statusMessage, setStatusMessage] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const website = new FormData(event.currentTarget).get("website");
    setStatus("idle");
    setStatusMessage("");

    // zod is only needed on submit, so it stays out of the page's own bundle.
    let contactSchema: typeof import("lib/contact-schema").contactSchema;
    try {
      ({ contactSchema } = await import("lib/contact-schema"));
    } catch {
      setStatus("error");
      setStatusMessage("Something went wrong");
      return;
    }

    const parsed = contactSchema.safeParse({ name, email, message });
    if (!parsed.success) {
      setStatus("error");
      const issue = parsed.error.issues[0];
      setStatusMessage(
        FIELD_ERRORS[String(issue?.path[0])] ?? issue?.message ?? "Check the fields"
      );
      play.say("the compiler has notes.", 2000, 1);
      return;
    }

    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, website }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Failed to send message");
      }

      setStatus("success");
      setStatusMessage("Sent. It gets read between standups.");
      setName("");
      setEmail("");
      setMessage("");
      play.deliver();
    } catch (error) {
      setStatus("error");
      setStatusMessage(error instanceof Error ? error.message : "Something went wrong");
    }
  };

  return (
    <div className={css.window} data-solid="nudge">
      <div className={css.windowBar}>
        <Lights />
        <span className={css.windowTab}>
          sendMessage.ts <span aria-hidden="true">×</span>
        </span>
      </div>
      <form className={css.code} onSubmit={handleSubmit} noValidate>
        <ContactHoneypot />
        <div className={css.tokComment}>{FORM_COMMENT}</div>
        <div>
          <K>const</K> send <P>= </P>
          <K>async</K>
          <P> () ⇒ {"{"}</P>
        </div>
        <label className={css.field}>
          <span>
            <K>const</K> name <P>= &quot;</P>
          </span>
          <input
            type="text"
            aria-label="Your name"
            autoComplete="name"
            spellCheck={false}
            placeholder="Your Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <P>&quot;;</P>
        </label>
        <label className={css.field}>
          <span>
            <K>const</K> email <P>= &quot;</P>
          </span>
          <input
            type="email"
            aria-label="Your email"
            autoComplete="email"
            spellCheck={false}
            placeholder="your@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <P>&quot;;</P>
        </label>
        <div className={css.in1}>
          <K>await</K> api<P>.</P>submit<P>({"{"}</P>
        </div>
        <div className={css.in2}>
          name<P>, </P>email<P>,</P>
        </div>
        <div className={css.in2}>
          message<P>: `</P>
        </div>
        <div className={css.messageWrap}>
          <textarea
            rows={4}
            aria-label="Your message"
            placeholder="Type your message here..."
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        <div className={css.in1}>
          <P>`{"});"}</P>
        </div>
        <div>
          <P>{"}"}</P>
        </div>

        <div className={css.formFoot}>
          <button type="submit" className={css.run} disabled={status === "sending"}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14l11-7z" fill="currentColor" />
            </svg>
            {status === "sending" ? "sending..." : "run script"}
          </button>
          <p className={css.formStatus} role="status" data-status={status}>
            {status === "success" || status === "error" ? `> ${statusMessage}` : ""}
          </p>
        </div>
      </form>
    </div>
  );
};

export const Contact: FC = () => (
  <section id="contact" className={css.section} data-section="contact">
    <div className={css.contactGrid}>
      <div className={css.contactSide}>
        <Heading title="Send work, memes, or both." />
        <p className={css.lede}>
          Recruiters welcome. Crypto founders, respectfully, no. The form on the right is a real
          script that sends real mail, or you can skip it:
        </p>
        <p className={css.links}>
          <a href={SOCIAL_ACCOUNTS.email.href}>
            Email <ArrowGlyph />
          </a>
          <a href={SOCIAL_ACCOUNTS.github.href} target="_blank" rel="noreferrer">
            GitHub <ArrowGlyph />
          </a>
          <a href={SOCIAL_ACCOUNTS.linkedin.href} target="_blank" rel="noreferrer">
            LinkedIn <ArrowGlyph />
          </a>
          <Link href="/resume?theme=graphite">
            <a>
              Resume <ArrowGlyph />
            </a>
          </Link>
        </p>
        <ContactInfo />
      </div>
      <ContactForm />
    </div>
  </section>
);
