// The mini build has the same checks in a much smaller download.
import * as z from "zod/mini";

/**
 * Validation contract for the contact form, shared by any client that posts to
 * /api/contact so the client-side check cannot drift from the server's.
 *
 * The API route and the v1 contact section still declare their own copies;
 * pointing them here would remove that duplication, but it means editing the
 * live site, so it is left as a deliberate follow-up.
 */
export const contactSchema = z.object({
  name: z.string().check(z.minLength(2), z.maxLength(100)),
  email: z.email(),
  message: z.string().check(z.minLength(10), z.maxLength(5000)),
});

export type ContactStatus = "idle" | "sending" | "success" | "error";
