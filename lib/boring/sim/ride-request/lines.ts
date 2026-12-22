import type { VehicleKind } from "../types";

/**
 * Everything the ride request says. Short, whole sentences, so each can be translated on its own.
 * `{ride}` is a vehicle from RIDE_NAMES and `{where}` a phrase from PLACES.
 */
export const RIDE_NAMES: Record<VehicleKind, string> = {
  hatchback: "hatchback",
  auto: "auto",
  scooter: "scooter",
  bus: "city bus",
  bicycle: "bicycle",
};

export const PLACES = {
  ahead: "just ahead",
  behind: "behind you",
  left: "on your left",
  right: "on your right",
};

export const RIDE_LINES = {
  accept: [
    "Namaste! Haan ji, yes, of course. Let me pull over safely.",
    "Namaste! Zaroor, happy to help. Stopping at the kerb.",
    "Namaste, dost! My stop is close by, friend. You can take it from here.",
  ],
  decline: [
    "Namaste! Maaf kijiye, sorry, I'm heading the other way.",
    "Namaste! Sorry, I'm on my way to work. Have a good day!",
    "Namaste! Not today, I'm picking up family. Shubh yatra, safe travels!",
  ],
  busDecline: ["Namaste! Sorry, my passengers are counting on me today."],
  another: ["The {ride} {where} may be able to help."],
  walkOn: ["Another driver may say yes, and it's a lovely day to walk."],
  nobody: [
    "Namaste! No driver is close enough just now. Face one nearby and greet again.",
    "Namaste! Try again when a driver is passing slowly, away from the junction.",
  ],
  noSpace: ["Sorry, there's no safe place to stop just here. Try a little further along."],
  onTheWay: ["Namaste! A driver has said yes and is on the way."],
  patience: ["The {ride} is already stopping for you. Ek minute, just a moment."],
  keys: [
    "Yeh lijiye, here are the keys. Drive gently!",
    "Here you go, the keys are yours. Aaram se, take it easy!",
  ],
  ready: ["Dhanyavaad, thank you! The {ride} is yours to borrow."],
  readyAgain: ["The {ride} {where} is ready for you."],
  goodbye: ["No problem at all. Phir milenge, see you again!"],
  blocked: ["The driver couldn't stop safely and had to move on. No worries, try another."],
};

export type RideLine = keyof typeof RIDE_LINES;
