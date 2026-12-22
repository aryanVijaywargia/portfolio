import type { Fact, FactId } from "lib/boring/contract";

const GEP = "GEP Worldwide";
const EXPERIENCE = "content/experience.ts";
const PROJECTS = "content/projects.tsx";
const CONTACT = "content/contact.ts";

/** Everything the game says about Aryan. A test checks each quote and origin against `source`. */
export const FACTS: Record<FactId, Fact> = {
  role: {
    id: "role",
    plain: "Aryan is a senior software engineer.",
    quote: "Senior Software Engineer",
    origin: GEP,
    kind: "work",
    source: EXPERIENCE,
  },
  ttft: {
    id: "ttft",
    plain: "AI replies start in half a second, not five.",
    quote: "cut TTFT from ~5s batch to ~500ms streaming",
    origin: GEP,
    kind: "work",
    source: EXPERIENCE,
  },
  semantic: {
    id: "semantic",
    plain: "Search that understands meaning, not just words.",
    quote: "semantic KNN search with configurable thresholds",
    origin: GEP,
    kind: "work",
    source: EXPERIENCE,
  },
  cache: {
    id: "cache",
    plain: "Repeat searches return almost instantly.",
    quote: "cut p95 vectorization latency from ~200ms to <10ms on hits",
    origin: GEP,
    kind: "work",
    source: EXPERIENCE,
  },
  survive: {
    id: "survive",
    plain: "A restart loses no work.",
    quote: "100% in-flight survival across pod restarts, p95 < 500ms resume latency",
    origin: GEP,
    kind: "work",
    source: EXPERIENCE,
  },
  continua: {
    id: "continua",
    plain: "Aryan's own engine replays an AI agent's steps after a crash.",
    quote: "event-sourced replay, byte-exact divergence detection",
    origin: "Continua",
    kind: "project",
    source: PROJECTS,
  },
  nit: {
    id: "nit",
    plain: "A computer science degree.",
    quote: "Computer Science & Engineering · CGPA 8.59",
    origin: "NIT Agartala",
    kind: "education",
    source: EXPERIENCE,
  },
  herdr: {
    id: "herdr",
    plain: "Shared memory for AI coding assistants.",
    quote: "shares approved memory with new sessions",
    origin: "Herdr Brain",
    kind: "project",
    source: PROJECTS,
  },
  omdena: {
    id: "omdena",
    plain: "Picked for an international electric-car charging team.",
    quote: "Selected among 50 ML engineers from 20 countries",
    origin: "Omdena × EnergyHub",
    kind: "work",
    source: EXPERIENCE,
  },
  roadex: {
    id: "roadex",
    plain: "Spots road hazards in dash-cam video.",
    quote: "3 YOLO-based CV pipelines (pothole, triple-rider, tree obstruction)",
    origin: "IHub-Data, IIIT Hyderabad",
    kind: "work",
    source: EXPERIENCE,
  },
  isro: {
    id: "isro",
    plain: "Research on early signs of earthquakes.",
    quote: "earthquake precursor research",
    origin: "Earthquake Precursor Detection - ISRO-NESAC",
    kind: "project",
    source: PROJECTS,
  },
  email: {
    id: "email",
    plain: "Email.",
    quote: "aryanvijaywargia@gmail.com",
    kind: "contact",
    source: CONTACT,
  },
  github: {
    id: "github",
    plain: "GitHub.",
    quote: "https://github.com/aryanVijaywargia",
    kind: "contact",
    source: CONTACT,
  },
  linkedin: {
    id: "linkedin",
    plain: "LinkedIn.",
    quote: "https://www.linkedin.com/in/aryan-vijaywargia/",
    kind: "contact",
    source: CONTACT,
  },
};
