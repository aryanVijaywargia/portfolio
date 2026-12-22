import { FC } from "react";
import { FirstWord, HumanReview, Pipelines, RepeatSearch, ToolCalls } from "./scenes-gep";
import { Chargers, Club, DashCam, Degree, Hail, Riders } from "./scenes-early";

export type Scene = {
  name: string;
  /** What the work did, in one plain sentence. */
  line: string;
  Picture: FC;
  /** Where the full story is in content/experience. */
  achievement: string;
  /** Set when one achievement covers several scenes and only this part is about this one. */
  pointer?: number;
};

export const SCENES: Record<string, Scene[]> = {
  "gep-worldwide": [
    {
      name: "Streaming",
      line: "People used to stare at an empty box for five seconds. Now the answer starts in half of one.",
      Picture: FirstWord,
      achievement: "gep-agentic-runtime",
      pointer: 0,
    },
    {
      name: "Tool calls",
      line: "Every tool call used to introduce itself from scratch. Now they shake hands once and get on with it.",
      Picture: ToolCalls,
      achievement: "gep-agentic-runtime",
      pointer: 1,
    },
    {
      name: "Human review",
      line: "The agent stops to ask a person, and waits as long as that takes, even if its server restarts.",
      Picture: HumanReview,
      achievement: "gep-agentic-runtime",
      pointer: 2,
    },
    {
      name: "Search",
      line: "Search that goes by meaning and has a good memory. Asking twice is nearly free.",
      Picture: RepeatSearch,
      achievement: "gep-elasticsearch-platform",
    },
    {
      name: "Pipelines",
      line: "When a database changes, search finds out. It takes 171 pipelines to make that sound simple.",
      Picture: Pipelines,
      achievement: "gep-cdc",
    },
  ],
  "ihub-data": [
    {
      name: "Triple riders",
      line: "It counts the people on a motorbike, then checks who bothered with a helmet.",
      Picture: Riders,
      achievement: "ihub-triple-rider",
    },
    {
      name: "Dash cam",
      line: "It watches the road for potholes, trees in the way and overloaded bikes, frame by frame.",
      Picture: DashCam,
      achievement: "ihub-roadex",
    },
  ],
  "nit-agartala": [
    {
      name: "Degree",
      line: "Four years of computer science, with a suspicious number of side quests.",
      Picture: Degree,
      achievement: "nit-degree",
    },
    {
      name: "Developer club",
      line: "I ran the Google developer club, and the biggest dev fest in Northeast India.",
      Picture: Club,
      achievement: "nit-gdsc-explore",
    },
  ],
  imd: [
    {
      name: "Hailstorms",
      line: "It reads the weather so far and draws how bad tomorrow’s hail will be.",
      Picture: Hail,
      achievement: "imd-hailstorm",
    },
  ],
  omdena: [
    {
      name: "Charging habits",
      line: "A pile of car charging data with no labels. The job was finding the groups hiding in it.",
      Picture: Chargers,
      achievement: "omdena-ev",
    },
  ],
};
