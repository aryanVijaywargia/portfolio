import { CONTACT } from "content/contact";
import type { FactId } from "lib/boring/contract";

export type Board = {
  /** What a press reports. The résumé has no fact of its own, so it reports `role`. */
  fact: Extract<FactId, "role" | "email" | "github" | "linkedin">;
  label: string;
  prompt: string;
  href: string;
};

const openToWork = CONTACT.contactInfo.status === "open_to_work";

/** The four boards at the overlook, left to right as you face them. */
export const BOARDS: readonly Board[] = [
  {
    fact: "role",
    label: openToWork ? "Résumé · Open to work" : "Résumé",
    prompt: "Open Aryan's résumé",
    href: "/resume",
  },
  {
    fact: "email",
    label: "Email",
    prompt: "Email Aryan",
    href: `mailto:${CONTACT.contactInfo.email}`,
  },
  {
    fact: "github",
    label: "GitHub",
    prompt: "Open Aryan's GitHub",
    href: CONTACT.socialLinks.github,
  },
  {
    fact: "linkedin",
    label: "LinkedIn",
    prompt: "Open Aryan's LinkedIn",
    href: CONTACT.socialLinks.linkedin,
  },
];
