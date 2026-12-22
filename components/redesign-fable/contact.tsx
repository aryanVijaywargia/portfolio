import { FC, FormEvent, useState } from "react";
import { ContactHoneypot } from "components/contact-honeypot";
import { CONTACT } from "content/contact";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import { V2_SECTION_HEADINGS } from "content/v2";
import type { ContactStatus } from "lib/contact-schema";
import { ExternalLink } from "./marks";
import { typeset } from "./figures";
import page from "./page.module.css";
import styles from "./contact.module.css";

const { email, status: availability, location } = CONTACT.contactInfo;

const sentence = (value: string) => {
  const words = value.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const ContactForm: FC = () => {
  const [status, setStatus] = useState<ContactStatus>("idle");
  const [statusMessage, setStatusMessage] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("idle");
    setStatusMessage("");

    // zod is only needed on submit, so it stays out of the page bundle.
    let contactSchema: typeof import("lib/contact-schema").contactSchema;
    try {
      ({ contactSchema } = await import("lib/contact-schema"));
    } catch {
      setStatus("error");
      setStatusMessage("Something went wrong");
      return;
    }

    const parsed = contactSchema.safeParse({
      name: data.get("name"),
      email: data.get("email"),
      message: data.get("message"),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setStatus("error");
      setStatusMessage(
        issue ? `${sentence(String(issue.path[0]))}: ${issue.message}` : "Check the fields above"
      );
      return;
    }

    setStatus("sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, website: data.get("website") }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Failed to send message");
      }

      setStatus("success");
      setStatusMessage("Message sent. I'll get back to you.");
      form.reset();
    } catch (error) {
      setStatus("error");
      setStatusMessage(error instanceof Error ? error.message : "Something went wrong");
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <ContactHoneypot />
      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input className={styles.input} type="text" name="name" autoComplete="name" required />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Email</span>
        <input className={styles.input} type="email" name="email" autoComplete="email" required />
      </label>
      <label className={`${styles.field} ${styles.wide}`}>
        <span className={styles.label}>Message</span>
        <textarea className={styles.input} name="message" rows={5} required />
      </label>
      <div className={`${styles.submit} ${styles.wide}`}>
        <button type="submit" className={page.button} disabled={status === "sending"}>
          {status === "sending" ? "Sending" : "Send message"}
        </button>
        <p
          role="status"
          aria-live="polite"
          className={styles.status}
          data-state={status === "error" ? "error" : undefined}
        >
          {status === "error" ? <span aria-hidden="true">× </span> : null}
          {statusMessage}
        </p>
      </div>
    </form>
  );
};

export const Contact: FC = () => (
  <section id="contact" className={`${page.wrap} ${page.section}`}>
    <div className={page.sectionHead}>
      <h2 className={page.h2}>{typeset(V2_SECTION_HEADINGS.contact)}</h2>
    </div>

    <a href={SOCIAL_ACCOUNTS.email.href} className={styles.email}>
      {email}
    </a>

    <div className={styles.body}>
      <dl className={styles.facts}>
        <div>
          <dt>Status</dt>
          <dd>{sentence(availability)}</dd>
        </div>
        <div>
          <dt>Based in</dt>
          <dd>{location}</dd>
        </div>
        <div>
          <dt>Elsewhere</dt>
          <dd className={styles.elsewhere}>
            <ExternalLink href={SOCIAL_ACCOUNTS.github.href}>
              {`${SOCIAL_ACCOUNTS.github.name} ${CONTACT.contactInfo.socials.github}`}
            </ExternalLink>
            <ExternalLink href={SOCIAL_ACCOUNTS.linkedin.href}>
              {`${SOCIAL_ACCOUNTS.linkedin.name} ${CONTACT.contactInfo.socials.linkedin}`}
            </ExternalLink>
          </dd>
        </div>
      </dl>
      <ContactForm />
    </div>
  </section>
);
