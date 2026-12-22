export type Answers = { name: string; email: string; message: string };

export type SendResult = { sent: true } | { sent: false; reason: string; field?: keyof Answers };

const FAILED = "That didn’t go through. Try again?";

/** Posts to the same endpoint, with the same checks, as the rest of the site. */
export const sendMessage = async (
  answers: Answers,
  website: FormDataEntryValue | null
): Promise<SendResult> => {
  try {
    // zod is only needed here, so it stays out of the home page's first load.
    const { contactSchema } = await import("lib/contact-schema");
    const parsed = contactSchema.safeParse(answers);
    if (!parsed.success) {
      return {
        sent: false,
        reason: "That one doesn’t look right. Try again?",
        field: parsed.error.issues[0].path[0] as keyof Answers,
      };
    }

    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...parsed.data, website }),
    });
    if (response.ok) return { sent: true };

    // Only the rate limit has something useful to tell the reader.
    const body = response.status === 429 ? await response.json() : null;
    return { sent: false, reason: body?.error ?? FAILED };
  } catch {
    return { sent: false, reason: FAILED };
  }
};
