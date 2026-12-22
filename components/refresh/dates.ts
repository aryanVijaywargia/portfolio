const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();

/** Whole months between two dates, counting up to today when no end is given. */
export const monthsSince = (start: string, end?: string) =>
  Math.max(1, monthIndex(end ? new Date(end) : new Date()) - monthIndex(new Date(start)));
