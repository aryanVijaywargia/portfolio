import type { SiteId } from "lib/boring/contract";

import { beside, type Job, type Leg, type Stage } from "./stage";

const BATCH_SECONDS = 5;
const STREAM_SECONDS = 0.5;
/** The opening camera move lands before Dispatch speaks. */
const INTRO_SECONDS = 2;
const CUPS = 5;
/** Where the starter auto waits, along the road from the start. */
const AUTO_AHEAD = 10;

const HANDOFFS = ["handoff-1", "handoff-2", "handoff-3", "handoff-4"] as const;

/** Job 1: five cups at once keep you waiting, one at a time gets you moving. */
export const firstCup = (s: Stage): Job => {
  const { site } = s.ctx;
  const start = site("start");
  const stall = site("chai-stall");
  const overlook = site("overlook");
  let cups = 0;

  const showCups = () => {
    s.view.meter = { label: "Cups", value: cups, of: CUPS, counts: true };
  };
  const runner = (id: SiteId) => {
    const pose = beside(site(id), 0);
    s.person(id, pose);
    s.put({ id: `cup-${id}`, kind: "cup", ...pose, state: 1 });
  };

  const drive: Leg = {
    recover: () => s.placeOnFoot(beside(start, 0)),
    *play() {
      s.person("chai-stall", beside(stall, 1.4));
      s.ride = s.autoAt(start, stall, AUTO_AHEAD);
      const stop = s.stopIn(stall, "the chai stall");
      for (let time = 0; !stop.next().done; time += s.dt) {
        if (time >= INTRO_SECONDS && !s.view.facts.includes("role")) {
          s.say("Dispatch", "You're covering Aryan's round today. Take the auto ahead.");
          s.learn("role");
        }
        yield;
      }
      s.learn("role");
    },
  };

  const order: Leg = {
    recover: () => s.placeSeated(stall, site("handoff-1")),
    *play() {
      s.ctx.hold(true);
      s.lead("Wait for your order", null);
      s.say("Stall", "Old way: all five cups packed before you get any.");
      yield* s.wait(BATCH_SECONDS, "First cup");
      s.lead("Order again, one cup at a time", null);
      yield* s.press("E", "Order one cup at a time");
      yield* s.wait(STREAM_SECONDS, "First cup");
      s.carry("cup");
      cups = 1;
      s.say("Stall", "First cup in half a second. That's Aryan's way.");
      s.say("Stall", "Go. My runners have the other four.");
      s.learn("ttft");
      s.ctx.hold(false);
    },
  };

  const collect = HANDOFFS.map((id, index): Leg => {
    const previous = index ? site(HANDOFFS[index - 1]) : stall;
    return {
      recover: () => s.placeSeated(previous, site(id)),
      *play() {
        HANDOFFS.slice(index).forEach((later) => {
          runner(later);
          s.ring(site(later), 0);
        });
        showCups();
        yield* s.passThrough(site(id), "the next runner");
        s.drop(`cup-${id}`);
        cups = index + 2;
        showCups();
      },
    };
  });

  const deliver: Leg = {
    recover: () => s.placeSeated(site("handoff-4"), overlook),
    *play() {
      showCups();
      yield* s.stopIn(overlook, "the overlook");
      s.say("Dispatch", "Five cups delivered. Aryan's résumé and links are on the lit boards.");
    },
  };

  return { id: "first-cup", legs: [drive, order, ...collect, deliver] };
};
