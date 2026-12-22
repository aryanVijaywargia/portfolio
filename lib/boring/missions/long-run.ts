import type { Site } from "lib/boring/contract";
import type { Vehicle } from "lib/boring/sim/types";

import { beside, isDriving, type Job, type Leg, type Stage } from "./stage";

const SIGN_SECONDS = 1;
const APPROVAL_SECONDS = 3;
const REPLAY_SECONDS = 0.5;
const STAMPS = 4;
/** How often to check that the spare auto is still there. */
const LOOK_SECONDS = 0.5;
/** The job auto waits clear of the start ring. */
const AUTO_AHEAD = 7;

/** Job 3: the auto dies halfway round, and the logbook carries on from where it was. */
export const longRun = (s: Stage): Job => {
  const { site } = s.ctx;
  const garage = site("garage");
  const stops = [site("stop-1"), site("stop-2"), site("stop-3")];
  const relief = site("relief-auto");
  let stamped = 0;

  const showStamps = (count: number) => {
    s.view.stamps = Array.from({ length: STAMPS }, (_, i) => (i < count ? 1 : 0));
  };
  const stamp = () => {
    stamped += 1;
    showStamps(stamped);
  };
  const clerk = (stop: Site) => s.person(stop.id, beside(stop, 0));

  const board: Leg = {
    recover: () => s.placeOnFoot(beside(garage, 0)),
    *play() {
      showStamps(stamped);
      if (!isDriving(s.player)) s.ride = s.autoAt(garage, stops[0], AUTO_AHEAD);
      s.say("Mechanic", "Four signatures, in order, each stamped in the logbook.");
      while (!isDriving(s.player)) {
        s.leadByRoad("the first stop", stops[0].roadP);
        yield;
      }
    },
  };

  const first: Leg = {
    recover: () => s.placeSeated(garage, stops[0]),
    *play() {
      stops.forEach(clerk);
      yield* s.stopIn(stops[0], "the first stop", SIGN_SECONDS, "Signing");
      stamp();
    },
  };

  const second: Leg = {
    recover: () => s.placeSeated(stops[0], stops[1]),
    *play() {
      // Out of sight, so that it does not appear out of thin air when it is needed.
      s.autoAt(relief, stops[2]);
      yield* s.stopIn(stops[1], "the second stop");
      stamp();
    },
  };

  const approval: Leg = {
    recover: () => s.placeSeated(stops[1], relief),
    *play() {
      s.ctx.hold(true);
      s.lead("Wait for the clerk's approval", null);
      s.say("Clerk", "A person must approve this one. One moment.");
      yield* s.wait(APPROVAL_SECONDS, "Waiting for approval");
      const broken = s.player.vehicle ?? s.ride;
      if (broken) s.breakDown(broken);
      s.view.meter = null;
      s.ctx.hold(false);
      s.say("Dispatch", "The auto died mid-job. Check the logbook: nothing lost.");
    },
  };

  const resume: Leg = {
    recover: () => s.placeOnFoot(beside(stops[1], 1.4)),
    *play() {
      showStamps(stamped);
      let spare: Vehicle | null = null;
      let sinceLook = LOOK_SECONDS;
      while (!isDriving(s.player) || s.player.vehicle!.stalled) {
        sinceLook += s.dt;
        if (sinceLook >= LOOK_SECONDS) {
          sinceLook = 0;
          spare = s.autoAt(relief, stops[2]);
        }
        if (s.player.vehicle?.stalled) s.lead("This auto is dead. Get out", relief.p);
        else s.lead("Run to the spare auto and get in", spare ? [spare.x, spare.z] : relief.p);
        yield;
      }
      s.lead("Replaying the logbook", null);
      const replay = s.wait(REPLAY_SECONDS, "Replaying the logbook");
      for (let time = 0; !replay.next().done; time += s.dt) {
        showStamps(Math.floor((time / REPLAY_SECONDS) * stamped + 1e-6));
        yield;
      }
      s.view.meter = null;
      showStamps(stamped);
      s.say("Clerk", "Approved. Carry on.");
      s.learn("survive");
    },
  };

  const third: Leg = {
    recover: () => s.placeSeated(relief, stops[2]),
    *play() {
      yield* s.stopIn(stops[2], "the third stop");
      stamp();
    },
  };

  const home: Leg = {
    recover: () => s.placeSeated(stops[2], garage),
    *play() {
      s.person("garage", beside(garage, 1.4));
      yield* s.stopIn(garage, "the garage");
      stamp();
      s.say("Mechanic", "Four of four, despite a breakdown. Aryan built an engine for that.");
      s.learn("continua");
    },
  };

  return { id: "long-run", legs: [board, first, second, approval, resume, third, home] };
};
