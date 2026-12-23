/* The names en-GB dates use. Building a date formatter just for these held up
   the resume for a noticeable moment on phones. */
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sept",
  "Oct",
  "Nov",
  "Dec",
];

// Read in UTC, like the date-only strings in content/cv. Local time would turn
// the 1st of a month into the month before for anyone west of London.
export const formatYear = (date: string | Date) => `${new Date(date).getUTCFullYear()}`;

export const formatMonthYear = (date: string | Date) =>
  `${MONTHS[new Date(date).getUTCMonth()]} ${formatYear(date)}`;
