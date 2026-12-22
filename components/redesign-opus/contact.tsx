import { FC, FormEvent, useState } from "react";
import { ContactHoneypot } from "components/contact-honeypot";
import { CONTACT } from "content/contact";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import type { ContactStatus } from "lib/contact-schema";
import styles from "./contact.module.css";
import page from "./page.module.css";

const FIELD_ERRORS: Record<string, string> = {
  name: "Add your name, two letters or more.",
  email: "That email address doesn’t look right.",
  message: "Write a little more, at least ten characters.",
};

const FAILED = "That didn’t send. Try again, or email me directly.";

const ContactForm: FC = () => {
  const [status, setStatus] = useState<ContactStatus>("idle");
  const [note, setNote] = useState("");

  const fail = (message: string) => {
    setStatus("error");
    setNote(message);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setStatus("sending");
    setNote("");

    try {
      // Loaded on submit to keep zod out of the page bundle.
      const { contactSchema } = await import("lib/contact-schema");
      const parsed = contactSchema.safeParse(fields);
      if (!parsed.success) {
        const field = String(parsed.error.issues[0].path[0]);
        fail(FIELD_ERRORS[field]);
        form.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
        return;
      }

      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, website: fields.website }),
      });
      if (!response.ok) {
        fail(FAILED);
        return;
      }

      form.reset();
      setStatus("success");
      setNote("Sent. I’ll get back to you.");
    } catch {
      fail(FAILED);
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <ContactHoneypot />
      <label>
        Your name
        <input type="text" name="name" autoComplete="name" />
      </label>
      <label>
        Your email
        <input type="email" name="email" autoComplete="email" />
      </label>
      <label className={styles.message}>
        Message
        <textarea name="message" rows={4} />
      </label>
      <div className={styles.send}>
        <button type="submit" disabled={status === "sending"}>
          {status === "sending" ? "Sending" : "Send message"}
        </button>
        <p role="status">{note}</p>
      </div>
    </form>
  );
};

export const Contact: FC = () => (
  <footer id="contact" className={styles.band}>
    <div className={page.wrap}>
      <h2 className={styles.heading}>Say hello</h2>
      <div className={styles.body}>
        <div className={styles.direct}>
          <p>I’m open to work, and to interesting problems in general.</p>
          <a className={styles.email} href={SOCIAL_ACCOUNTS.email.href}>
            {CONTACT.contactInfo.email}
          </a>
          <p className={styles.elsewhere}>
            <a href={SOCIAL_ACCOUNTS.github.href} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href={SOCIAL_ACCOUNTS.linkedin.href} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
            <a href="/resume">Resume</a>
          </p>
        </div>
        <ContactForm />
      </div>
      <p className={styles.end}>
        Human? Machine? Curious either way. <a href="/llms.txt">llms.txt</a>
      </p>
    </div>
  </footer>
);
