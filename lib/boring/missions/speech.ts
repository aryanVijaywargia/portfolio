import type { MissionView } from "lib/boring/contract";

type Line = NonNullable<MissionView["line"]>;

const SECONDS_PER_WORD = 0.4;
const SHORTEST = 2.5;

export const readingSeconds = (text: string) =>
  Math.max(SHORTEST, text.split(/\s+/).length * SECONDS_PER_WORD);

/** Spoken lines, one at a time, each up long enough to read. They never hold up the job. */
export class Speech {
  current: Line | null = null;
  private readonly waiting: Line[] = [];
  private left = 0;

  say(who: string, text: string) {
    if (this.current?.text === text || this.waiting.some((line) => line.text === text)) return;
    this.waiting.push({ who, text });
    if (!this.current) this.next();
  }

  step(dt: number) {
    if (!this.current) return;
    this.left -= dt;
    if (this.left <= 1e-6) this.next();
  }

  /** The player is ahead of the talk: drops lines nobody has seen yet. */
  moveOn() {
    this.waiting.length = 0;
  }

  clear() {
    this.moveOn();
    this.current = null;
  }

  private next() {
    this.current = this.waiting.shift() ?? null;
    if (this.current) this.left = readingSeconds(this.current.text);
  }
}
