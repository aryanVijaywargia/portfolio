import type { TerminalLaunch } from "components/interactive-terminal";

export type CommandResult = {
  say?: string;
  goTo?: string;
  launch?: TerminalLaunch;
  href?: string;
  effect?: "theme" | "boom" | "kill" | "party";
};

type Command = { run: CommandResult; about?: string };

/** What the command line understands. Entries without `about` are for people who guess. */
export const COMMANDS: Record<string, Command> = {
  about: { run: { goTo: "about" }, about: "who I am, with photographic evidence" },
  work: { run: { goTo: "experience" }, about: "where I have been all your life" },
  continua: { run: { goTo: "continua" }, about: "kill a worker, watch it recover" },
  projects: { run: { goTo: "projects" }, about: "things I have built" },
  ask: { run: { goTo: "ask" }, about: "questions you were too polite to ask" },
  contact: { run: { goTo: "contact" }, about: "say hi, in very large letters" },
  resume: { run: { href: "/resume" }, about: "the serious version" },
  byte: { run: { launch: "chatbot" }, about: "ask my dog about me" },
  games: { run: { launch: "games" }, about: "snake, a dungeon, a racer" },
  radio: { run: { launch: "radio" }, about: "what I have on right now" },
  notes: { run: { launch: "scratchpad" }, about: "leave one for the next visitor" },
  typetest: { run: { launch: "typing-test" }, about: "prove you can type" },
  terminal: { run: { launch: "terminal" }, about: "the full shell, secrets included" },
  theme: { run: { effect: "theme" }, about: "day or night" },
  boom: { run: { effect: "boom" }, about: "you know what this does" },

  home: { run: { goTo: "top" } },
  experience: { run: { goTo: "experience" } },
  kill: { run: { goTo: "continua", effect: "kill" } },
  wow: { run: { effect: "party", say: "WOW indeed." } },
  hi: { run: { goTo: "contact", say: "Hi. The big letters are for you." } },
  hello: { run: { goTo: "contact", say: "Hello. The big letters are for you." } },
  game: { run: { launch: "games" } },
  chatbot: { run: { launch: "chatbot" } },
  scratchpad: { run: { launch: "scratchpad" } },
  rick: { run: { launch: "terminal" } },
  light: { run: { effect: "theme" } },
  dark: { run: { effect: "theme" } },
  whoami: {
    run: { say: "The paradox of “Who am I?” is: we never know, but we constantly find out." },
  },
  ls: { run: { say: "about  work  continua  projects  ask  contact  resume.pdf  secrets/" } },
  "cd secrets": { run: { say: "Nice try. Open the terminal and look for sudo." } },
  sudo: { run: { launch: "terminal", say: "That needs the real terminal." } },
  exit: { run: { say: "There is no exit. There is a contact form." } },
  vim: { run: { say: "You would never get out." } },
  coffee: { run: { say: "∞ and counting." } },
};

const distance = (a: string, b: string) => {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  Array.from(a).forEach((letter, i) => {
    const next = [i + 1];
    Array.from(b).forEach((other, j) => {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + (letter === other ? 0 : 1)));
    });
    row = next;
  });
  return row[b.length];
};

export const interpret = (input: string): CommandResult => {
  const typed = input.trim().toLowerCase().replace(/\s+/g, " ");
  const known = COMMANDS[typed] ?? COMMANDS[typed.split(" ")[0]];
  if (known) return known.run;
  const [closest] = Object.keys(COMMANDS).sort((a, b) => distance(typed, a) - distance(typed, b));
  return distance(typed, closest) <= 2
    ? { say: `Did you mean ${closest}?` }
    : { say: `${input.trim()}: not a thing here. Try help.` };
};
