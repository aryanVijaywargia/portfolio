import type { SiteId } from "lib/boring/contract";

import { beside, gap, IN_HAND, isOnFoot, type Job, type Leg, type Stage } from "./stage";

const SEARCH_SECONDS = 2;
const CACHED_SECONDS = 0.1;
/** Reaches the far end of the lane from the customer. */
const SWEEP_RADIUS = 75;
const REACH = 3.5;
/** Someone who drove here is told to get out from a little further off. */
const REACH_SEATED = 6;

export const STALLS = ["stall-1", "stall-2", "stall-3", "stall-4", "stall-5", "stall-6"] as const;
const RIGHT = "stall-5";
const MATCHES: Partial<Record<SiteId, string>> = {
  "stall-5": "Cycle Repair Handbook 92%",
  "stall-3": "Two-Wheeler Care 78%",
};

/** Job 2: exact words find nothing, meaning finds the book, and asking twice is instant. */
export const findIt = (s: Stage): Job => {
  const { site } = s.ctx;
  const customer = site("customer");
  const right = site(RIGHT);

  const clearStalls = () => STALLS.forEach((id) => label(id, undefined, 0));
  const label = (id: SiteId, text: string | undefined, state: 0 | 1) => {
    const stall = s.prop(id)!;
    stall.label = text;
    stall.state = state;
  };

  /** A ring runs down the lane, and each stall answers as it passes. */
  function* search(seconds: number, answer: (id: SiteId) => void) {
    const [x, z] = customer.p;
    clearStalls();
    let time = 0;
    for (;;) {
      const radius = Math.min(1, time / seconds) * SWEEP_RADIUS;
      s.put({ id: "sweep", kind: "sweep", x, z, heading: customer.heading, state: radius });
      STALLS.forEach((id) => {
        if (gap({ x, z }, site(id).p) <= radius) answer(id);
      });
      if (time >= seconds - 1e-6) break;
      yield;
      time += s.dt;
    }
    s.drop("sweep");
  }
  const byWords = (id: SiteId) => label(id, "0 matches", 0);
  const byMeaning = (id: SiteId) => {
    if (MATCHES[id]) label(id, MATCHES[id], 1);
  };

  const backToCustomer = () => s.placeOnFoot(beside(customer, 1.4));

  const ask: Leg = {
    recover: () => {
      s.drop("sweep");
      backToCustomer();
    },
    *play() {
      clearStalls();
      s.person("customer", beside(customer, 0));
      s.say("Customer", "I need a book on fixing a bicycle. I don't know the title.");
      s.lead("Search the stalls for those exact words", null);
      yield* s.press("Q", "Search exact words");
      yield* search(SEARCH_SECONDS, byWords);
      s.say("Dispatch", "No stall uses those words. Press F to search by meaning.");
      s.lead("Search by meaning instead", null);
      yield* s.press("F", "Search by meaning");
      yield* search(SEARCH_SECONDS, byMeaning);
      s.say("Customer", "Yes, that handbook!");
      s.learn("semantic");
    },
  };

  const fetch: Leg = {
    recover: backToCustomer,
    *play() {
      for (;;) {
        s.lead("Run to the 92% match and pick up the book", right.p);
        const near = STALLS.find((id) => gap(s.player, site(id).p) < REACH_SEATED);
        const inReach = near && isOnFoot(s.player) && gap(s.player, site(near).p) < REACH;
        if (near === RIGHT && s.player.vehicle) s.lead("Get out and pick up the book", right.p);
        if (inReach && s.offer("E", "Ask for the handbook")) {
          if (near === RIGHT) break;
          s.say("Stallholder", "Not this one.");
        }
        yield;
      }
      s.carry("book");
      clearStalls();
    },
  };

  const giveBack: Leg = {
    recover: () => s.placeOnFoot(beside(right, 1.4)),
    *play() {
      s.person("friend", beside(customer, -1.4));
      for (;;) {
        s.lead("Take the book back to the customer", customer.p);
        const away = gap(s.player, customer.p);
        if (away < REACH_SEATED && s.player.vehicle) {
          s.lead("Get out and hand over the book", customer.p);
        }
        if (away < REACH && isOnFoot(s.player) && s.offer("E", "Hand over the book")) break;
        yield;
      }
      s.drop(IN_HAND);
    },
  };

  const askAgain: Leg = {
    recover: backToCustomer,
    *play() {
      s.say("Friend", "I need a book on fixing a bicycle too.");
      s.lead("Same question. Search by meaning again", null);
      yield* s.press("F", "Search by meaning");
      yield* search(CACHED_SECONDS, byMeaning);
      s.say("Dispatch", "Asked before, so the answer was remembered.");
      s.learn("cache");
    },
  };

  return { id: "find-it", legs: [ask, fetch, giveBack, askAgain] };
};
