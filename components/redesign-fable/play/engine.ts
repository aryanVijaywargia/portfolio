import { drawDog } from "./dog";
import type { DogPalette, DogPose } from "./dog";

/**
 * The playground: one ball, one dog, and every element marked `data-solid`.
 *
 * The ball lives in document coordinates, so the page is the level. The
 * viewport supplies the moving parts: its bottom edge is the floor (the dock),
 * its sides are walls, and scrolling shoves the ball around the way a moving
 * platform would. Byte lives in viewport coordinates and always stands on that
 * floor, which is why he can keep up with any amount of scrolling.
 *
 * At rest he must not cover anything a reader wants: he looks for a stretch of
 * floor with no text or controls behind it, and when there is none he hops
 * down into his bay in the dock and takes the ball with him.
 *
 * Nothing here touches React. The component hands over a few DOM nodes and the
 * engine writes transforms and one small canvas each frame.
 */

export type PlayStats = { hits: number; fetches: number; pets: number; throws: number };

export type ByteCommand =
  | "fetch"
  | "sit"
  | "speak"
  | "zoomies"
  | "moon"
  | "earth"
  | "treat"
  | "goodboy"
  | "nap"
  | "ball"
  | "byte";

type SolidKind = "rock" | "swing" | "pin" | "nudge" | "static";

type Solid = {
  el: HTMLElement;
  kind: SolidKind;
  l: number;
  t: number;
  r: number;
  b: number;
  ang: number;
  angV: number;
  dx: number;
  dy: number;
  dvx: number;
  dvy: number;
  live: boolean;
  lastEvent: number;
  lastPoke: number;
};

type Particle = {
  kind: "dust" | "heart" | "z" | "bang";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
};

type DogMode = "enter" | "idle" | "chase" | "carry" | "sleep" | "deliver" | "zoom";

export type EngineNodes = {
  root: HTMLElement;
  ball: HTMLElement;
  ballSkin: HTMLElement;
  dogWrap: HTMLElement;
  dogCanvas: HTMLCanvasElement;
  bubble: HTMLElement;
  bubbleText: HTMLElement;
  bubbleLive: HTMLElement;
  pings: HTMLElement[];
};

/** `hard` boxes may never be covered: controls, and type at headline size. */
type Box = { l: number; t: number; r: number; b: number; hard: boolean };
type Rest = { x: number; perch: boolean };

export type EngineOptions = {
  nodes: EngineNodes;
  reduced: boolean;
  getFloor: () => number;
  /** Centre of Byte's bay in the dock, in viewport pixels. */
  getKennel: () => number;
  onStats: (stats: PlayStats) => void;
};

const G = 2500;
const DOG_G = 2700;
const RESTITUTION = 0.64;
const CANVAS_W = 300;
const CANVAS_H = 250;
const ORIGIN_X = 150;
const ORIGIN_Y = 212;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

const CONTROLS = "a, button, input, textarea, label, summary";
const BLOCKS = `${CONTROLS}, img, svg, canvas, [data-solid]`;

const NAGS = [
  "throw it.",
  "again?",
  "the ball. please.",
  "I can do this all day. I have no other tasks.",
  "you can also just hit it with the cursor.",
];
const PETS = ["acceptable.", "five stars.", "more.", "noted in the logs."];

export class PlayEngine {
  private n: EngineNodes;
  private reduced: boolean;
  private getFloor: () => number;
  private getKennel: () => number;
  private onStats: (stats: PlayStats) => void;

  private raf = 0;
  private last = 0;
  private running = false;
  private destroyed = false;

  private vw = 0;
  private vh = 0;
  private dpr = 1;
  private scale = 1;
  private radius = 13;
  private floorH = 56;
  private scrollY = 0;
  private prevFloor = 0;
  private scrollSpeed = 0;
  private scrollTravel = 0;
  private gravity = 1;

  private solids: Solid[] = [];
  private solidMap = new Map<HTMLElement, Solid>();
  private measureQueued = 0;
  private resizeObs: ResizeObserver | null = null;
  private mutationObs: MutationObserver | null = null;

  private ball = {
    x: 0,
    y: -200,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    squash: 0,
    squashAngle: 0,
    held: false,
    asleep: false,
    calm: 0,
    onFloor: false,
    grounded: false,
    offered: false,
    ledge: 0,
    freeSince: 0,
    live: false,
    /** Thrown by a person, as opposed to dropped, nudged or scrolled. */
    thrown: false,
    /** Dropping through the furniture, after sitting on it for too long. */
    falling: false,
    /** Resting in the dock beside Byte. */
    parked: false,
  };

  private pointer = {
    x: -999,
    y: -999,
    vx: 0,
    vy: 0,
    t: 0,
    mouse: false,
    downX: 0,
    downY: 0,
    downT: 0,
    lastBat: 0,
  };

  private dog = {
    x: -140,
    vx: 0,
    y: 0,
    vy: 0,
    face: 1,
    mode: "enter" as DogMode,
    t: 0,
    idle: 0,
    react: 0,
    gait: 0,
    stride: 0,
    sit: 0,
    lie: 0,
    crouch: 0,
    wind: 0,
    jumpCd: 0,
    look: 0,
    ear: 0,
    earV: 0,
    tailPhase: 0,
    mouth: 0,
    bark: 0,
    blink: 0,
    nextBlink: 2,
    tongue: 0,
    hold: false,
    perch: 0,
    perchGoal: 0,
    after: "idle" as "idle" | "sleep",
    envelope: false,
    stay: false,
    dropX: 0,
    phase: 0,
    passes: 0,
    nag: 0,
    ledgeTries: 0,
    live: false,
    drawClock: 0,
    mouthX: 0,
    mouthY: 0,
  };

  private particles: Particle[] = [];
  private palette: DogPalette = {
    coat: "#ee7a42",
    coatFar: "#c75f2e",
    cream: "#f6e8d2",
    ink: "#17180f",
    collar: "#d9f53f",
    halo: "#0e0f0c",
    paper: "#fffdf6",
  };
  private off: HTMLCanvasElement | null = null;
  private sil: HTMLCanvasElement | null = null;

  private stats: PlayStats = { hits: 0, fetches: 0, pets: 0, throws: 0 };
  private statsDirty = false;
  private pingIndex = 0;

  private speech = {
    text: "",
    shown: 0,
    clock: 0,
    began: 0,
    hold: 0,
    priority: 0,
    active: false,
    dx: 0,
    bottom: 0,
    anchor: 0,
    scroll: 0,
  };
  private rest: Rest = { x: 0, perch: true };
  private restScroll = 0;
  private restStale = true;
  private cleanup: Array<() => void> = [];

  constructor(options: EngineOptions) {
    this.n = options.nodes;
    this.reduced = options.reduced;
    this.getFloor = options.getFloor;
    this.getKennel = options.getKennel;
    this.onStats = options.onStats;
  }

  /* ------------------------------------------------------------------ */
  /* lifecycle                                                          */
  /* ------------------------------------------------------------------ */

  start(playIntro: boolean) {
    this.resize();
    this.readPalette();
    this.measure();

    const on = <K extends keyof WindowEventMap>(
      target: Window | Document | HTMLElement,
      type: K | string,
      handler: (event: any) => void,
      options?: AddEventListenerOptions
    ) => {
      target.addEventListener(type, handler, options);
      this.cleanup.push(() => target.removeEventListener(type, handler, options));
    };

    on(window, "resize", () => {
      this.resize();
      this.queueMeasure();
    });
    on(
      window,
      "scroll",
      () => {
        this.scrollY = window.scrollY;
        // No frame loop when motion is reduced, so the bubble is re-homed here.
        if (this.reduced && this.speech.active) this.positionBubble();
      },
      { passive: true }
    );
    on(document, "visibilitychange", () => {
      if (document.hidden) this.pause();
      else this.resume();
    });
    on(window, "pointermove", (event: PointerEvent) => this.onPointerMove(event), {
      passive: true,
    });
    on(this.n.ball, "pointerdown", (event: PointerEvent) => this.onBallDown(event));
    on(this.n.ball, "pointerup", (event: PointerEvent) => this.onBallUp(event));
    on(this.n.ball, "pointercancel", (event: PointerEvent) => this.onBallUp(event));
    on(this.n.ball, "click", (event: MouseEvent) => {
      // Pointer taps are handled on pointerup; this is the keyboard path.
      if (event.detail === 0) this.lob();
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObs = new ResizeObserver(() => this.queueMeasure());
      this.resizeObs.observe(this.n.root);
    }
    if (typeof MutationObserver !== "undefined") {
      this.mutationObs = new MutationObserver(() => this.queueMeasure(400));
      this.mutationObs.observe(this.n.root, { childList: true, subtree: true });
    }

    this.scrollY = window.scrollY;
    this.prevFloor = this.floorDoc();

    if (this.reduced) {
      this.placeStatic();
      return;
    }

    const d = this.dog;
    if (playIntro) {
      this.ball.x = this.vw * 0.66;
      this.ball.y = this.scrollY - 60;
      this.ball.vx = -this.vw * 0.2;
      this.ball.vy = 100;
      this.ball.live = false;
      window.setTimeout(
        () => {
          this.ball.live = true;
          this.ball.freeSince = performance.now();
        },
        950
      );
      d.x = -140;
      d.mode = "enter";
      d.t = -1.25;
      window.setTimeout(
        () =>
          this.say("I'm Byte. throw the ball. I bring it back. that's the whole product.", 3200),
        4200
      );
    } else {
      this.ball.live = true;
      this.ball.x = this.vw * 0.5;
      this.ball.y = this.scrollY - 40;
      d.mode = "enter";
      d.t = -0.2;
    }

    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    this.destroyed = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.measureQueued);
    this.resizeObs?.disconnect();
    this.mutationObs?.disconnect();
    this.cleanup.forEach((fn) => fn());
    this.cleanup = [];
    this.solids.forEach((solid) => this.clearSolidStyle(solid));
  }

  private pause() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private resume() {
    if (this.destroyed || this.reduced || this.running) return;
    this.running = true;
    this.last = performance.now();
    this.prevFloor = this.floorDoc();
    this.raf = requestAnimationFrame(this.frame);
  }

  private resize() {
    this.vw = document.documentElement.clientWidth;
    this.vh = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = this.vw < 640 ? 0.86 : this.vw < 1100 ? 1.05 : 1.22;
    this.radius = this.vw < 640 ? 11 : 13;
    this.floorH = this.getFloor();

    const canvas = this.n.dogCanvas;
    const w = Math.round(CANVAS_W * this.dpr);
    const h = Math.round(CANVAS_H * this.dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.off = document.createElement("canvas");
      this.sil = document.createElement("canvas");
      this.off.width = this.sil.width = w;
      this.off.height = this.sil.height = h;
    }
    this.n.ball.style.setProperty("--ball-size", `${this.radius * 2}px`);
    this.dog.x = clamp(this.dog.x, -200, this.vw + 200);
    this.ball.asleep = false;
    this.restStale = true;
    if (this.reduced) this.placeStatic();
  }

  /** Re-read the theme tokens; call after the theme flips. */
  readPalette() {
    const style = getComputedStyle(this.n.root);
    const read = (name: string, fallback: string) =>
      style.getPropertyValue(name).trim() || fallback;
    this.palette = {
      coat: read("--byte-coat", this.palette.coat),
      coatFar: read("--byte-coat-far", this.palette.coatFar),
      cream: read("--byte-cream", this.palette.cream),
      ink: read("--byte-ink", this.palette.ink),
      collar: read("--ball", this.palette.collar),
      halo: read("--byte-halo", this.palette.halo),
      paper: read("--byte-paper", this.palette.paper),
    };
    this.dog.live = true;
    if (this.reduced) this.placeStatic();
  }

  private floorDoc() {
    return this.scrollY + this.vh - this.floorH;
  }

  private floorView() {
    return this.vh - this.floorH;
  }

  /* ------------------------------------------------------------------ */
  /* solids                                                             */
  /* ------------------------------------------------------------------ */

  refresh() {
    this.queueMeasure(60);
  }

  private queueMeasure(delay = 160) {
    window.clearTimeout(this.measureQueued);
    this.measureQueued = window.setTimeout(() => this.measure(), delay);
  }

  private measure() {
    if (this.destroyed) return;
    this.floorH = this.getFloor();
    const scrollY = window.scrollY;
    const found = this.n.root.querySelectorAll<HTMLElement>("[data-solid]");
    const next: Solid[] = [];
    const seen = new Map<HTMLElement, Solid>();

    found.forEach((el) => {
      const previous = this.solidMap.get(el);
      if (previous?.live) {
        next.push(previous);
        seen.set(el, previous);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      const solid: Solid = previous ?? {
        el,
        kind: "static",
        l: 0,
        t: 0,
        r: 0,
        b: 0,
        ang: 0,
        angV: 0,
        dx: 0,
        dy: 0,
        dvx: 0,
        dvy: 0,
        live: false,
        lastEvent: 0,
        lastPoke: 0,
      };
      solid.kind = (el.dataset.solid as SolidKind) || "static";
      solid.l = rect.left;
      solid.r = rect.right;
      solid.t = rect.top + scrollY;
      solid.b = rect.bottom + scrollY;
      next.push(solid);
      seen.set(el, solid);
    });

    this.solids = next;
    this.solidMap = seen;
    this.ball.asleep = false;
    this.restStale = true;
  }

  private clearSolidStyle(solid: Solid) {
    solid.el.style.removeProperty("--hr");
    solid.el.style.removeProperty("--hx");
    solid.el.style.removeProperty("--hy");
  }

  private impulse(solid: Solid, vx: number, vy: number, atX: number, strength: number) {
    const mid = (solid.l + solid.r) / 2;
    const half = Math.max(1, (solid.r - solid.l) / 2);
    const offset = clamp((atX - mid) / half, -1, 1);
    switch (solid.kind) {
      case "rock":
        solid.angV += (vx * 0.2 + offset * Math.abs(vy) * 0.14) * strength;
        break;
      case "swing":
        solid.angV += (vx * 0.1 - offset * Math.abs(vy) * 0.05) * strength;
        break;
      case "pin": {
        const dir = Math.abs(vx) > 60 ? Math.sign(vx) : offset >= 0 ? -1 : 1;
        solid.angV += dir * clamp(Math.hypot(vx, vy) * 0.5, 160, 620) * strength;
        break;
      }
      case "nudge":
        solid.dvx += vx * 0.05 * strength;
        solid.dvy += vy * 0.05 * strength;
        break;
      default:
        return;
    }
    solid.live = true;
  }

  private stepSolids(dt: number) {
    for (const solid of this.solids) {
      if (!solid.live) continue;
      if (solid.kind === "nudge") {
        solid.dvx += (-260 * solid.dx - 17 * solid.dvx) * dt;
        solid.dvy += (-260 * solid.dy - 17 * solid.dvy) * dt;
        solid.dx = clamp(solid.dx + solid.dvx * dt, -12, 12);
        solid.dy = clamp(solid.dy + solid.dvy * dt, -12, 12);
        if (
          Math.abs(solid.dx) + Math.abs(solid.dy) < 0.05 &&
          Math.hypot(solid.dvx, solid.dvy) < 2
        ) {
          solid.dx = solid.dy = solid.dvx = solid.dvy = 0;
          solid.live = false;
          this.clearSolidStyle(solid);
          continue;
        }
        solid.el.style.setProperty("--hx", `${solid.dx.toFixed(2)}px`);
        solid.el.style.setProperty("--hy", `${solid.dy.toFixed(2)}px`);
        continue;
      }
      const [k, c, max] =
        solid.kind === "rock"
          ? [150, 6.5, 13]
          : solid.kind === "swing"
          ? [46, 2.4, 15]
          : [34, 4.6, 62];
      solid.angV += (-k * solid.ang - c * solid.angV) * dt;
      solid.ang += solid.angV * dt;
      if (Math.abs(solid.ang) > max) {
        solid.ang = Math.sign(solid.ang) * max;
        solid.angV *= -0.3;
      }
      if (Math.abs(solid.ang) < 0.03 && Math.abs(solid.angV) < 0.6) {
        solid.ang = solid.angV = 0;
        solid.live = false;
        this.clearSolidStyle(solid);
        continue;
      }
      solid.el.style.setProperty("--hr", `${solid.ang.toFixed(2)}deg`);
    }
  }

  /* ------------------------------------------------------------------ */
  /* free space                                                         */
  /* ------------------------------------------------------------------ */

  /** Everything readable or clickable in a band of the viewport. */
  private blockers(top: number, bottom: number): Box[] {
    const boxes: Box[] = [];
    const add = (rect: DOMRect, hard: boolean) => {
      if (rect.width < 3 || rect.height < 3 || rect.bottom <= top || rect.top >= bottom) return;
      boxes.push({ l: rect.left, t: rect.top, r: rect.right, b: rect.bottom, hard });
    };
    const range = document.createRange();
    this.n.root.querySelectorAll<HTMLElement>("[data-section]").forEach((section) => {
      const bounds = section.getBoundingClientRect();
      if (bounds.bottom <= top || bounds.top >= bottom) return;
      section
        .querySelectorAll<HTMLElement>(BLOCKS)
        .forEach((el) => add(el.getBoundingClientRect(), el.matches(CONTROLS)));
      const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue?.trim()) continue;
        range.selectNodeContents(node);
        Array.from(range.getClientRects()).forEach((rect) => {
          // A headline's line box is taller than its ink: trim the leading.
          const big = rect.height > 44;
          const trim = big ? rect.height * 0.14 : 0;
          add(new DOMRect(rect.x, rect.y + trim, rect.width, rect.height - trim * 2), big);
        });
      }
    });
    return boxes;
  }

  private get perchScale() {
    return clamp((this.floorH - 8) / (84 * this.scale), 0.4, 1);
  }

  /** The nearest clear stretch of floor, or failing that the bay in the dock. */
  private findRest(): Rest {
    this.restScroll = this.scrollY;
    this.restStale = false;
    const floorV = this.floorView();
    const need = 96 * this.scale + this.radius * 2 + 24;
    const taken = this.blockers(floorV - 92 * this.scale, floorV)
      .map((box) => [box.l - 12, box.r + 12])
      .sort((a, b) => a[0] - b[0]);
    const here = this.dog.x;
    let best: number | null = null;
    let edge = 8;
    const consider = (from: number, to: number) => {
      if (to - from < need) return;
      const x = clamp(here, from + need / 2, to - need / 2) - this.radius;
      if (best === null || Math.abs(x - here) < Math.abs(best - here)) best = x;
    };
    taken.forEach(([l, r]) => {
      consider(edge, l);
      edge = Math.max(edge, r);
    });
    consider(edge, this.vw - 8);
    return best === null ? { x: this.getKennel(), perch: true } : { x: best, perch: false };
  }

  /** The page under him has changed and has stopped moving. */
  private shouldHeel() {
    const moved = this.restStale || Math.abs(this.scrollY - this.restScroll) > 6;
    return moved && this.scrollSpeed < 30 && !this.ball.held;
  }

  /** Idle and somewhere he should not be: pick up the ball and move. */
  private heel(then: "idle" | "sleep" = "idle") {
    const d = this.dog;
    const b = this.ball;
    const rest = this.findRest();
    this.rest = rest;
    const settled = d.perchGoal === (rest.perch ? 1 : 0) && Math.abs(rest.x - d.x) < 28;
    if (settled) return;
    if (b.parked || (b.offered && b.onFloor)) {
      b.parked = false;
      b.asleep = false;
      d.hold = true;
    }
    d.mode = "carry";
    d.after = then;
    d.dropX = rest.x;
    d.t = 0;
  }

  /** End of a carry: put the ball down where it will not be in the way. */
  private settle() {
    const d = this.dog;
    const b = this.ball;
    d.mode = d.after;
    d.after = "idle";
    d.idle = 0;
    d.nag = 0;
    d.vx = 0;
    d.face = 1;
    d.perchGoal = this.rest.perch ? 1 : 0;
    if (!d.hold) return;
    if (!this.rest.perch) {
      this.dropBall();
      return;
    }
    d.hold = false;
    b.parked = true;
    b.offered = true;
    b.thrown = false;
    b.vx = b.vy = b.spin = 0;
  }

  /* ------------------------------------------------------------------ */
  /* pointer                                                            */
  /* ------------------------------------------------------------------ */

  private onPointerMove(event: PointerEvent) {
    const p = this.pointer;
    const now = performance.now();
    const dt = Math.max(1, now - p.t) / 1000;
    if (p.t && dt < 0.2) {
      const vx = (event.clientX - p.x) / dt;
      const vy = (event.clientY - p.y) / dt;
      p.vx += (vx - p.vx) * 0.45;
      p.vy += (vy - p.vy) * 0.45;
    } else {
      p.vx = p.vy = 0;
    }
    p.x = event.clientX;
    p.y = event.clientY;
    p.t = now;
    p.mouse = event.pointerType === "mouse";
    if (this.reduced) return;

    const b = this.ball;
    if (b.held) {
      b.x = clamp(p.x, this.radius, this.vw - this.radius);
      b.y = Math.min(p.y + this.scrollY, this.floorDoc() - this.radius);
      return;
    }
    if (!p.mouse) return;

    const speed = Math.hypot(p.vx, p.vy);

    // The cursor is a paddle: sweep it through the ball and the ball goes.
    if (b.live && !this.dog.hold && speed > 320 && now - p.lastBat > 140) {
      const dx = b.x - p.x;
      const dy = b.y - this.scrollY - p.y;
      if (dx * dx + dy * dy < (this.radius + 16) ** 2) {
        p.lastBat = now;
        b.vx = clamp(p.vx * 0.85, -2200, 2200);
        b.vy = clamp(p.vy * 0.85 - 260, -2200, 1600);
        this.launch(false);
        this.ping(b.x, b.y - this.scrollY);
      }
    }

    // And it can shove the furniture a little.
    if (speed > 520) {
      const target = (event.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-solid]");
      const solid = target ? this.solidMap.get(target) : undefined;
      if (solid && now - solid.lastPoke > 260) {
        solid.lastPoke = now;
        this.impulse(solid, clamp(p.vx, -900, 900), clamp(p.vy, -900, 900), p.x, 0.32);
      }
    }
  }

  private onBallDown(event: PointerEvent) {
    if (this.reduced) return;
    const b = this.ball;
    if (!b.live) return;
    event.preventDefault();
    try {
      this.n.ball.setPointerCapture(event.pointerId);
    } catch {
      /* capture is a nicety; the window listener still tracks the pointer */
    }
    const p = this.pointer;
    p.downX = event.clientX;
    p.downY = event.clientY;
    p.downT = performance.now();
    p.x = event.clientX;
    p.y = event.clientY;
    p.vx = p.vy = 0;
    p.t = p.downT;
    b.held = true;
    b.asleep = false;
    b.offered = false;
    b.parked = false;
    if (this.dog.hold) {
      this.dog.hold = false;
      this.dog.mode = "idle";
      this.dog.idle = 0;
    }
    this.wake();
    this.n.ball.dataset.held = "true";
  }

  private onBallUp(event: PointerEvent) {
    const b = this.ball;
    if (!b.held) return;
    b.held = false;
    delete this.n.ball.dataset.held;
    const p = this.pointer;
    const moved = Math.hypot(event.clientX - p.downX, event.clientY - p.downY);
    const quick = performance.now() - p.downT < 320;
    if (moved < 7 && quick) {
      this.lob();
      return;
    }
    const stale = performance.now() - p.t > 90;
    b.vx = stale ? 0 : clamp(p.vx, -2600, 2600);
    b.vy = stale ? 0 : clamp(p.vy, -2600, 2600);
    this.launch(!stale && Math.hypot(b.vx, b.vy) > 300);
  }

  /**
   * Marks the ball as in play, so Byte goes after it. Only a `deliberate`
   * throw may answer a question on the way.
   */
  private launch(deliberate: boolean) {
    const b = this.ball;
    b.asleep = false;
    b.offered = false;
    b.parked = false;
    b.falling = false;
    b.thrown = deliberate;
    b.y = Math.min(b.y, this.floorDoc() - this.radius);
    b.calm = 0;
    b.ledge = 0;
    b.freeSince = performance.now();
    this.stats.throws += 1;
    this.statsDirty = true;
    this.wake();
    this.dog.nag = 0;
    this.dog.ledgeTries = 0;
  }

  /** A throw for people who would rather not drag: straight up, with a lean. */
  lob() {
    if (this.reduced) {
      this.say("reduced motion is on, so I'm sitting this one out. good call, honestly.", 4200, 2);
      return;
    }
    const b = this.ball;
    if (!b.live) return;
    if (this.dog.hold) this.dog.hold = false;
    const away = b.x > this.vw / 2 ? -1 : 1;
    b.vx = away * rand(160, 520);
    b.vy = -rand(1150, 1500) * Math.sqrt(Math.max(this.gravity, 0.3));
    b.held = false;
    this.launch(true);
    this.ping(b.x, b.y - this.scrollY);
  }

  /* ------------------------------------------------------------------ */
  /* speech                                                             */
  /* ------------------------------------------------------------------ */

  say(text: string, hold = 3200, priority = 1) {
    const s = this.speech;
    if (s.active && priority < s.priority) return;
    s.text = text;
    s.shown = this.reduced ? text.length : 0;
    s.clock = 0;
    s.began = performance.now();
    s.hold = hold / 1000;
    s.priority = priority;
    s.active = true;
    this.n.bubbleLive.textContent = text;
    this.n.bubbleText.textContent = this.reduced ? text : "";
    // With nowhere clear to put it the line is still announced, just not shown.
    if (this.placeBubble()) this.n.bubble.dataset.on = "true";
    else delete this.n.bubble.dataset.on;
    if (this.reduced) {
      window.clearTimeout(this.reducedTimer);
      this.reducedTimer = window.setTimeout(() => this.hush(), hold + 1500);
    }
  }

  private reducedTimer = 0;

  private hush() {
    this.speech.active = false;
    this.speech.priority = 0;
    delete this.n.bubble.dataset.on;
  }

  private stepSpeech() {
    const s = this.speech;
    if (!s.active) return;
    // Wall-clock, so a slow frame rate cannot leave a line hanging on screen.
    s.clock = (performance.now() - s.began) / 1000;
    const target = Math.min(s.text.length, Math.floor(s.clock * 42));
    if (target !== s.shown) {
      s.shown = target;
      this.n.bubbleText.textContent = s.text.slice(0, target);
    }
    if (s.clock > s.text.length / 42 + s.hold) this.hush();
  }

  /**
   * Finds room for the bubble near Byte's head: clear of every control and
   * headline, and of body text unless the line matters enough to sit on a
   * little of it for a moment.
   */
  private placeBubble() {
    const d = this.dog;
    const sp = this.speech;
    const width = this.n.bubble.offsetWidth || Math.min(280, this.vw - 24);
    const lines = Math.ceil((sp.text.length * 7.7) / (width - 26));
    const height = lines * 18.5 + 30;
    const floorV = this.floorView();
    const head = d.perch > 0.5 ? floorV : floorV - (82 + d.sit * 8 - d.lie * 34) * this.scale;
    const boxes = this.blockers(0, floorV);
    let best: { left: number; bottom: number; cost: number } | null = null;

    for (const lift of [0, 44, 96, 160, 230, 310]) {
      for (const shift of [0, -0.55, 0.55, -1.1, 1.1, -1.7, 1.7, -2.4, 2.4]) {
        const left = clamp(d.x - width / 2 + d.face * 24 + shift * width, 12, this.vw - width - 12);
        const bottom = head - 8 - lift;
        const top = bottom - height;
        if (top < 8) continue;
        let cost = 0;
        for (const box of boxes) {
          if (box.r < left || box.l > left + width || box.b < top || box.t > bottom) continue;
          cost += box.hard ? Infinity : 1;
        }
        // With nowhere clear, only the strip just above him may be written over.
        if (cost > 0 && lift > 96) continue;
        if (!best || cost < best.cost) best = { left, bottom, cost };
        if (cost === 0) break;
      }
      if (best?.cost === 0) break;
    }
    if (!best || best.cost === Infinity || (best.cost > 0 && sp.priority === 0)) return false;

    sp.dx = best.left - d.x;
    sp.bottom = this.vh - best.bottom;
    sp.anchor = d.x;
    sp.scroll = this.scrollY;
    this.n.bubble.style.setProperty("--tail-x", `${clamp(-sp.dx, 18, width - 18).toFixed(0)}px`);
    this.positionBubble();
    return true;
  }

  private positionBubble() {
    const d = this.dog;
    const sp = this.speech;
    // What was clear when he started talking may not be once things move.
    const walked = Math.abs(d.x - sp.anchor) > 90 && Math.abs(d.vx) < 20;
    const scrolled = Math.abs(this.scrollY - sp.scroll) > 40;
    if (scrolled && this.scrollSpeed > 60) {
      delete this.n.bubble.dataset.on;
      return;
    }
    if (walked || scrolled) {
      sp.anchor = d.x;
      sp.scroll = this.scrollY;
      if (this.placeBubble()) this.n.bubble.dataset.on = "true";
      else delete this.n.bubble.dataset.on;
      return;
    }
    const width = this.n.bubble.offsetWidth;
    const left = clamp(d.x + sp.dx, 12, Math.max(12, this.vw - width - 12));
    this.n.bubble.style.transform = `translate3d(${left.toFixed(1)}px, ${(-sp.bottom).toFixed(
      1
    )}px, 0)`;
  }

  /* ------------------------------------------------------------------ */
  /* commands                                                           */
  /* ------------------------------------------------------------------ */

  command(name: ByteCommand) {
    const d = this.dog;
    if (this.reduced) {
      const calm: Partial<Record<ByteCommand, string>> = {
        speak: "woof. quietly.",
        goodboy: "I know.",
        treat: "there is no treat. I checked.",
        byte: "fetch, sit, speak, zoomies, moon, earth, treat, nap. most of them need motion.",
      };
      this.say(calm[name] ?? "that one needs motion, and you asked for less of it.", 3600, 2);
      return;
    }
    this.wake();
    switch (name) {
      case "fetch":
        d.stay = false;
        this.ball.offered = false;
        this.ball.asleep = false;
        this.say("on it.", 1400, 2);
        break;
      case "sit":
        d.stay = true;
        if (d.hold) this.dropBall();
        d.mode = "idle";
        d.idle = 1;
        this.say("sitting. under protest. say fetch when you're done.", 3400, 2);
        break;
      case "speak":
        this.bark("woof. that's the whole API.");
        break;
      case "zoomies":
        d.stay = false;
        if (d.hold) this.dropBall();
        d.mode = "zoom";
        d.passes = 4;
        d.t = 0;
        this.say("ZOOMIES", 1800, 2);
        break;
      case "moon":
        this.gravity = 0.17;
        this.ball.asleep = false;
        this.say("moon gravity. fetch takes longer now. worth it.", 3600, 2);
        break;
      case "earth":
        this.gravity = 1;
        this.ball.asleep = false;
        this.say("back on Earth. sadly.", 2400, 2);
        break;
      case "treat":
        d.tongue = 2.4;
        this.hearts(3);
        this.say("there is no treat. I checked. I'll allow it.", 3400, 2);
        break;
      case "goodboy":
        d.tongue = 1.6;
        this.hearts(5);
        this.say("I know.", 2000, 2);
        break;
      case "nap":
        if (d.hold) this.dropBall();
        d.stay = true;
        d.mode = "sleep";
        d.t = 0;
        break;
      case "ball":
        this.lob();
        break;
      case "byte":
        this.say("I know: fetch, sit, speak, zoomies, moon, earth, treat, nap.", 5200, 2);
        break;
    }
  }

  get staying() {
    return this.dog.stay;
  }

  setStay(stay: boolean) {
    this.command(stay ? "nap" : "fetch");
  }

  bark(line?: string) {
    const d = this.dog;
    this.wake();
    d.bark = 0.5;
    d.earV += 9;
    if (!this.reduced) {
      this.particles.push({
        kind: "bang",
        x: d.x + d.face * 46 * this.scale,
        y: this.floorView() - d.y - 62 * this.scale,
        vx: d.face * 40,
        vy: -30,
        life: 0,
        max: 0.5,
        size: 1,
      });
    }
    if (line) this.say(line, 3000, 2);
  }

  pet() {
    this.stats.pets += 1;
    this.statsDirty = true;
    if (this.reduced) {
      this.say(pick(PETS), 2200, 2);
      this.onStats({ ...this.stats });
      return;
    }
    this.wake();
    this.dog.tongue = 1.8;
    this.dog.earV -= 6;
    this.hearts(3);
    this.say(pick(PETS), 2000, 1);
  }

  /** Contact form success: he takes the letter out himself. */
  deliver() {
    if (this.reduced) {
      this.say("delivered. he reads everything, eventually.", 4200, 3);
      return;
    }
    const d = this.dog;
    this.wake();
    if (d.hold) this.dropBall();
    d.stay = false;
    d.envelope = true;
    d.mode = "deliver";
    d.phase = 0;
    d.t = 0;
    this.say("I'll take it from here.", 1800, 3);
  }

  private hearts(count: number) {
    const d = this.dog;
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        kind: "heart",
        x: d.x + rand(-18, 26) * this.scale,
        y: this.floorView() - d.y - rand(54, 74) * this.scale,
        vx: rand(-22, 22),
        vy: rand(-70, -40),
        life: -i * 0.12,
        max: 1.1,
        size: rand(0.8, 1.2),
      });
    }
  }

  private wake() {
    const d = this.dog;
    d.idle = 0;
    this.scrollTravel = 0;
    if (d.mode === "sleep" && !d.stay) {
      d.mode = "idle";
      d.earV += 8;
    }
  }

  private dropBall() {
    const d = this.dog;
    const b = this.ball;
    d.hold = false;
    b.parked = false;
    b.thrown = false;
    // Set down rather than tossed, so it stays in the clear spot he chose.
    b.vx = d.face * 12 + d.vx * 0.3;
    b.vy = -150;
    b.offered = true;
    b.asleep = false;
    b.calm = 0;
    b.freeSince = performance.now();
  }

  /* ------------------------------------------------------------------ */
  /* frame                                                              */
  /* ------------------------------------------------------------------ */

  private frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = clamp((now - this.last) / 1000, 0.001, 0.034);
    this.last = now;

    const floor = this.floorDoc();
    const floorVel = clamp((floor - this.prevFloor) / dt, -6000, 6000);
    this.scrollTravel += Math.abs(floor - this.prevFloor);
    this.prevFloor = floor;
    this.scrollSpeed += (Math.abs(floorVel) - this.scrollSpeed) * Math.min(1, dt * 10);

    this.stepBall(dt, floor, floorVel, now);
    this.stepDog(dt, now);
    this.stepSolids(dt);
    this.stepSpeech();
    this.render(dt);

    if (this.statsDirty) {
      this.statsDirty = false;
      this.onStats({ ...this.stats });
    }
  };

  private stepBall(dt: number, floor: number, floorVel: number, now: number) {
    const b = this.ball;
    const r = this.radius;
    if (!b.live) return;

    if (this.dog.hold) {
      b.x = this.dog.mouthX;
      b.y = this.dog.mouthY + this.scrollY;
      b.vx = this.dog.vx;
      b.vy = 0;
      b.spin = 0;
      return;
    }
    if (b.parked) {
      b.x = this.dog.x + (50 * this.scale * this.perchScale + r + 4);
      b.y = floor + this.floorH - 4 - r;
      return;
    }
    if (b.held) {
      b.vx = b.vy = 0;
      return;
    }

    b.squash = Math.max(0, b.squash - dt * 5.5);

    if (b.asleep) {
      if (b.onFloor) {
        b.y = floor - r;
        return;
      }
      if (b.y < this.scrollY - r) b.asleep = false;
      else {
        b.ledge += dt;
        // Nobody came for it: it stops being in the reader's way and drops.
        if (b.ledge < 2.5) return;
        b.asleep = false;
        b.offered = false;
        b.falling = true;
      }
    }

    const steps = 4;
    const h = dt / steps;
    let grounded = false;
    let onFloor = false;

    for (let i = 0; i < steps; i += 1) {
      b.vy += G * this.gravity * h;
      b.x += b.vx * h;
      b.y += b.vy * h;

      if (b.x < r) {
        b.x = r;
        if (b.vx < 0) {
          if (b.vx < -240) this.thud(b.x - r, b.y, -b.vx, 0);
          b.vx = -b.vx * RESTITUTION;
        }
      } else if (b.x > this.vw - r) {
        b.x = this.vw - r;
        if (b.vx > 0) {
          if (b.vx > 240) this.thud(b.x + r, b.y, b.vx, 0);
          b.vx = -b.vx * RESTITUTION;
        }
      }

      // Above the viewport the ball is a ghost: the top edge drags it along
      // and nothing up there can trap it, so it always falls back into view.
      const ceiling = this.scrollY - 90;
      if (b.y < ceiling) {
        b.y = ceiling;
        if (b.vy < 0) b.vy = 0;
      }
      const ghost = b.y < this.scrollY - r;

      if (b.y > floor - r) {
        b.y = floor - r;
        const rel = b.vy - floorVel;
        if (rel > 0) {
          if (rel > 260) this.thud(b.x, floor, rel, Math.PI / 2);
          b.vy = rel > 90 ? floorVel - rel * RESTITUTION : floorVel;
        }
        b.vy = Math.max(b.vy, -1700);
        b.vx *= 1 - 1.9 * h;
        b.spin = b.vx / r;
        grounded = true;
        onFloor = true;
        b.falling = false;
      }

      if (!ghost && !b.falling) {
        for (const s of this.solids) {
          if (b.x + r < s.l || b.x - r > s.r || b.y + r < s.t || b.y - r > s.b) continue;
          const cx = clamp(b.x, s.l, s.r);
          const cy = clamp(b.y, s.t, s.b);
          const dx = b.x - cx;
          const dy = b.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          let nx = 0;
          let ny = -1;
          let pen = 0;
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            nx = dx / d;
            ny = dy / d;
            pen = r - d;
          } else {
            const dl = b.x - s.l;
            const dr = s.r - b.x;
            const dtp = b.y - s.t;
            const db = s.b - b.y;
            const m = Math.min(dl, dr, dtp, db);
            if (m === dtp) [nx, ny] = [0, -1];
            else if (m === db) [nx, ny] = [0, 1];
            else if (m === dl) [nx, ny] = [-1, 0];
            else [nx, ny] = [1, 0];
            pen = m + r;
          }
          b.x += nx * pen;
          b.y += ny * pen;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const impact = -vn;
            const bounce = impact > 90 ? RESTITUTION : 0;
            b.vx -= (1 + bounce) * vn * nx;
            b.vy -= (1 + bounce) * vn * ny;
            if (impact > 230) this.strike(s, impact, cx, cy, nx, ny, now);
          }
          if (ny < -0.7) {
            grounded = true;
            b.vx *= 1 - 1.9 * h;
            b.spin = b.vx / r;
          }
        }
      }
    }

    b.onFloor = onFloor;
    b.grounded = grounded;
    b.angle += b.spin * dt;
    if (!grounded) b.spin *= 1 - 0.4 * dt;

    const speed = Math.hypot(b.vx, b.vy - (onFloor ? floorVel : 0));
    if (grounded && speed < 22) {
      b.calm += dt;
      if (!onFloor) b.ledge += dt;
      if (b.calm > 0.3) {
        b.asleep = true;
        b.thrown = false;
        b.vx = b.vy = 0;
        b.spin = 0;
      }
    } else {
      b.calm = 0;
      if (!grounded) b.ledge = 0;
    }
    if (onFloor) b.ledge = 0;
  }

  private thud(x: number, yDoc: number, impact: number, angle: number) {
    const b = this.ball;
    b.squash = clamp(impact / 2600, 0.06, 0.34);
    b.squashAngle = angle;
    if (impact > 420) this.ping(x, yDoc - this.scrollY);
  }

  private strike(
    solid: Solid,
    impact: number,
    x: number,
    yDoc: number,
    nx: number,
    ny: number,
    now: number
  ) {
    const b = this.ball;
    this.thud(x, yDoc, impact, Math.atan2(ny, nx));
    this.impulse(solid, -nx * impact + b.vx * 0.3, -ny * impact, x, 1);
    if (now - solid.lastEvent < 320) return;
    solid.lastEvent = now;
    this.stats.hits += 1;
    this.statsDirty = true;
    this.ping(x, yDoc - this.scrollY);
    solid.el.dispatchEvent(
      new CustomEvent("fable:hit", { bubbles: true, detail: { deliberate: b.thrown } })
    );
  }

  private ping(x: number, y: number) {
    const el = this.n.pings[this.pingIndex % this.n.pings.length];
    this.pingIndex += 1;
    if (!el) return;
    el.style.transform = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
    delete el.dataset.on;
    // Restart the CSS animation.
    void el.offsetWidth;
    el.dataset.on = "true";
  }

  /* ------------------------------------------------------------------ */
  /* Byte                                                               */
  /* ------------------------------------------------------------------ */

  private moveDog(target: number, maxSpeed: number, dt: number) {
    const d = this.dog;
    const gap = target - d.x;
    const dir = Math.sign(gap) || 1;
    const braking = (d.vx * d.vx) / (2 * 3400);
    const want = Math.abs(gap) < braking + 6 ? 0 : dir * maxSpeed;
    const accel = d.y > 0 ? 900 : 3400;
    if (d.vx < want) d.vx = Math.min(want, d.vx + accel * dt);
    else d.vx = Math.max(want, d.vx - accel * dt);
    if (Math.abs(d.vx) > 40) {
      const facing = Math.sign(d.vx);
      if (facing !== d.face && d.y === 0 && Math.abs(d.vx) > 120) this.dust(3);
      d.face = facing;
    }
    return Math.abs(gap) < 20;
  }

  private dust(count: number) {
    const d = this.dog;
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        kind: "dust",
        x: d.x - d.face * rand(8, 26) * this.scale,
        y: this.floorView() - rand(1, 6),
        vx: -d.face * rand(20, 90),
        vy: -rand(14, 60),
        life: 0,
        max: rand(0.3, 0.5),
        size: rand(2.5, 5.5),
      });
    }
  }

  private stepDog(dt: number, now: number) {
    const d = this.dog;
    const b = this.ball;
    const S = this.scale;
    const floorV = this.floorView();
    const ballVX = b.x;
    const ballVY = b.y - this.scrollY;
    const topSpeed = clamp(this.vw * 0.75, 430, 980);
    const wanted = b.live && !b.held && !d.hold && !b.offered && !d.stay;
    if (d.mode !== "idle" && d.mode !== "sleep") d.perchGoal = 0;
    const wasGrounded = d.y === 0;

    // A ball that has come to rest up on the furniture gets fetched again,
    // a couple of times at most, so he never loops while someone is reading.
    if (b.offered && b.ledge > 1.1 && d.ledgeTries < 2 && !d.stay) {
      d.ledgeTries += 1;
      b.offered = false;
    }

    d.t += dt;
    d.jumpCd = Math.max(0, d.jumpCd - dt);
    let sitGoal = 0;
    let lieGoal = 0;

    switch (d.mode) {
      case "enter": {
        if (d.t < 0) break;
        const arrived = this.moveDog(this.vw * 0.2, topSpeed, dt);
        if (wanted && d.x > 20) d.mode = "chase";
        else if (arrived) d.mode = "idle";
        break;
      }
      case "idle": {
        const following = b.held && Math.abs(ballVX - d.x) > 150 && !d.stay;
        // Follow the hand, loosely, like he has been promised something.
        if (following) {
          d.perchGoal = 0;
          this.restStale = true;
          this.moveDog(ballVX - Math.sign(ballVX - d.x) * 110, topSpeed * 0.7, dt);
        } else this.moveDog(d.x, 0, dt);
        d.idle += dt;
        if (b.held) d.idle = 0;
        if (wanted) {
          d.react += dt;
          if (d.react > 0.16) {
            d.mode = "chase";
            d.react = 0;
            d.earV += 6;
          }
        } else {
          d.react = 0;
        }
        const scrolling = this.scrollSpeed > 260;
        if (d.idle > 0.55 && !scrolling) sitGoal = 1;
        // A ball that rolled away from him is lying on something: go and get it.
        const strayed = b.offered && b.asleep && b.onFloor && !b.parked;
        if (strayed && Math.abs(b.x - d.x) > 110 * S && !d.stay && d.idle > 1) {
          b.offered = false;
          break;
        }
        if (this.shouldHeel() && d.idle > 0.3 && !wanted) {
          this.heel();
          break;
        }
        if (b.offered && !b.held && d.idle > 9 && !d.stay) {
          d.nag += dt;
          if (d.nag > 24) {
            d.nag = 0;
            if (!this.speech.active) this.say(pick(NAGS), 2600, 0);
          }
        }
        if (d.idle > 48 && this.scrollTravel < 500) {
          d.mode = "sleep";
          d.t = 0;
        }
        break;
      }
      case "chase": {
        if (!wanted) {
          d.mode = "idle";
          d.idle = 0;
          break;
        }
        // Stand a head's length short of the ball so the mouth lands on it.
        const lead = clamp(b.vx * 0.12, -90, 90);
        const reach = 30 * S;
        const side = Math.abs(ballVX - d.x) > reach ? Math.sign(ballVX - d.x) : d.face;
        const target = clamp(ballVX + lead - side * reach, 30, this.vw - 30);
        this.moveDog(target, topSpeed, dt);

        const mouthX = d.x + d.face * 36 * S;
        const mouthY = floorV - d.y - 38 * S;
        const since = now - b.freeSince;
        const near = Math.hypot(ballVX - mouthX, ballVY - mouthY);
        if (since > 260 && near < this.radius + 17 * S) {
          this.grab();
          break;
        }
        const height = mouthY - ballVY;
        if (
          d.y === 0 &&
          d.wind === 0 &&
          d.jumpCd === 0 &&
          since > 260 &&
          height > 26 * S &&
          Math.abs(ballVX - mouthX) < 70 * S &&
          (b.vy > -260 || b.asleep) &&
          ballVY > -40
        ) {
          d.wind = 0.11;
          d.jumpCd = 0.7;
        }
        break;
      }
      case "carry": {
        const arrived = this.moveDog(d.dropX, topSpeed * 0.62, dt);
        if (arrived || d.t > 4) this.settle();
        break;
      }
      case "sleep": {
        this.moveDog(d.x, 0, dt);
        lieGoal = 1;
        if (wanted) d.mode = "chase";
        else if (this.shouldHeel()) this.heel("sleep");
        if (!d.stay && this.scrollTravel > 900) this.wake();
        if (Math.random() < dt * 0.55 && d.lie > 0.9) {
          this.particles.push({
            kind: "z",
            x: d.x + d.face * 40 * S,
            y: floorV - 26 * S,
            vx: d.face * 9,
            vy: -22,
            life: 0,
            max: 2,
            size: rand(0.8, 1.2),
          });
        }
        break;
      }
      case "deliver": {
        if (d.phase === 0) {
          this.moveDog(this.vw + 220, topSpeed, dt);
          if (d.x > this.vw + 130) {
            d.phase = 1;
            d.t = 0;
          }
        } else if (d.phase === 1) {
          d.vx = 0;
          if (d.t > 0.9) {
            d.phase = 2;
            d.envelope = false;
            d.x = -140;
          }
        } else if (this.moveDog(this.vw * 0.26, topSpeed * 0.7, dt)) {
          this.restStale = true;
          d.mode = "idle";
          d.idle = 0;
          d.tongue = 2;
          this.say("delivered. he reads everything, eventually.", 4200, 3);
        }
        break;
      }
      case "zoom": {
        const goal = d.passes % 2 === 0 ? this.vw - 70 : 70;
        if (this.moveDog(goal, topSpeed * 1.25, dt)) {
          d.passes -= 1;
          this.dust(4);
          if (d.passes <= 0) {
            this.restStale = true;
            d.mode = "idle";
            d.idle = 0;
            d.tongue = 2.5;
            this.say("ok. done. normal dog again.", 2400, 1);
          }
        }
        break;
      }
    }

    // Jump: a short wind-up, then one impulse sized to reach the ball.
    if (d.wind > 0) {
      d.wind = Math.max(0, d.wind - dt);
      d.crouch += (1 - d.crouch) * Math.min(1, dt * 30);
      if (d.wind === 0) {
        const mouthY = floorV - 38 * S;
        const height = clamp(mouthY - ballVY + 16, 30, this.vh * 0.92);
        d.vy = -Math.sqrt(2 * DOG_G * height);
        d.y = 0.01;
        this.dust(4);
      }
    } else {
      d.crouch += (0 - d.crouch) * Math.min(1, dt * 14);
    }
    if (d.y > 0 || d.vy < 0) {
      d.vy += DOG_G * dt;
      d.y -= d.vy * dt;
      if (d.y <= 0) {
        d.y = 0;
        d.vy = 0;
        d.crouch = 0.8;
        d.earV += 7;
        this.dust(3);
      }
    }

    d.x += d.vx * dt;
    if (d.mode !== "deliver" && d.mode !== "enter") d.x = clamp(d.x, 34, this.vw - 34);

    // Pose springs.
    const moving = Math.abs(d.vx) > 30 || d.y > 0;
    if (moving) sitGoal = 0;
    d.sit += (sitGoal - d.sit) * Math.min(1, dt * 9);
    d.perch += (d.perchGoal - d.perch) * Math.min(1, dt * 10);
    if (Math.abs(d.perchGoal - d.perch) < 0.004) d.perch = d.perchGoal;
    d.lie += (lieGoal - d.lie) * Math.min(1, dt * 5);

    // Legs follow his own speed, or the page's when you scroll under him.
    const treadmill =
      d.mode === "idle" || d.mode === "sleep" ? Math.min(this.scrollSpeed, 900) * 0.5 : 0;
    const legSpeed = Math.max(Math.abs(d.vx), d.lie > 0.5 ? 0 : treadmill);
    d.gait += dt * (4 + legSpeed * 0.022);
    const strideGoal = clamp(legSpeed / 420, 0, 1);
    d.stride += (strideGoal - d.stride) * Math.min(1, dt * 12);

    // Ears lag behind everything he does.
    const earGoal = clamp(-Math.abs(d.vx) * 0.0007 - (d.y > 0 ? 0.25 : 0), -0.6, 0.3);
    d.earV += (190 * (earGoal - d.ear) - 13 * d.earV) * dt;
    d.ear = clamp(d.ear + d.earV * dt, -0.75, 0.5);

    // Where he is looking.
    let lookGoal = 0;
    if (d.lie < 0.4) {
      let tx = 0;
      let ty = 0;
      let has = false;
      if (b.live && (b.held || !b.asleep || d.mode === "chase")) {
        tx = ballVX;
        ty = ballVY;
        has = true;
      } else if (this.pointer.mouse && now - this.pointer.t < 5000) {
        tx = this.pointer.x;
        ty = this.pointer.y;
        has = true;
      }
      if (has && !d.hold) {
        const hx = d.x + d.face * 30 * S;
        const hy = floorV - d.y - 44 * S;
        const forward = (tx - hx) * d.face;
        if (forward > -40) lookGoal = clamp(Math.atan2(hy - ty, Math.max(40, forward)), -0.3, 0.85);
        else if (d.mode === "idle" && Math.abs(d.vx) < 5 && Math.abs(tx - d.x) > 70)
          d.face = -d.face;
      }
      if (d.hold) lookGoal = 0.2;
    }
    d.look += (lookGoal - d.look) * Math.min(1, dt * 9);

    // Tail speed is the mood meter.
    const happy = b.held
      ? 22
      : d.hold || d.tongue > 0
      ? 17
      : d.mode === "chase"
      ? 14
      : d.sit > 0.5
      ? 8
      : 5;
    d.tailPhase += dt * (d.lie > 0.5 ? 0.6 : happy);

    d.bark = Math.max(0, d.bark - dt);
    d.tongue = Math.max(0, d.tongue - dt);
    const mouthGoal =
      d.bark > 0
        ? Math.sin(d.bark * 26) > 0
          ? 1
          : 0.2
        : d.hold || d.envelope
        ? 0.55
        : d.tongue > 0
        ? 0.7
        : b.held
        ? 0.5
        : 0;
    d.mouth += (mouthGoal - d.mouth) * Math.min(1, dt * 22);

    d.nextBlink -= dt;
    if (d.nextBlink < 0) {
      d.blink = 0.12;
      d.nextBlink = rand(2.2, 5);
    }
    d.blink = Math.max(0, d.blink - dt);

    if (wasGrounded && d.y === 0 && Math.abs(d.vx) > 500 && Math.random() < dt * 9) this.dust(1);

    d.live =
      moving ||
      d.stride > 0.02 ||
      d.wind > 0 ||
      d.crouch > 0.02 ||
      Math.abs(d.sit - sitGoal) > 0.01 ||
      Math.abs(d.lie - lieGoal) > 0.01 ||
      d.perch !== d.perchGoal ||
      d.bark > 0 ||
      this.particles.length > 0 ||
      b.held ||
      d.mode === "chase";
  }

  private grab() {
    const d = this.dog;
    const b = this.ball;
    d.hold = true;
    d.mode = "carry";
    d.t = 0;
    d.earV += 5;
    b.asleep = false;
    b.thrown = false;
    b.ledge = 0;
    this.stats.fetches += 1;
    this.statsDirty = true;
    this.rest = this.findRest();
    d.dropX = this.rest.x;
    if (this.stats.fetches === 3) this.say("three for three. put that on the resume.", 3000, 1);
    if (this.stats.fetches === 10) this.say("ten. I'd like to discuss a raise.", 3000, 1);
  }

  /* ------------------------------------------------------------------ */
  /* drawing                                                            */
  /* ------------------------------------------------------------------ */

  private pose(): DogPose {
    const d = this.dog;
    return {
      sit: d.sit,
      lie: d.lie,
      gait: d.gait,
      stride: d.stride,
      air: clamp(d.y / 40, 0, 1),
      crouch: d.crouch,
      look: d.look,
      ear: d.ear,
      tail: Math.sin(d.tailPhase) * (d.lie > 0.5 ? 0.08 : 0.42) - 0.1,
      mouth: d.mouth,
      blink: d.blink > 0,
      asleep: d.lie > 0.7,
      tongue: d.tongue > 0 && !d.hold,
      envelope: d.envelope,
    };
  }

  private render(dt: number) {
    const b = this.ball;
    const d = this.dog;
    const floorV = this.floorView();

    // Byte first: drawing him is what tells us where his mouth is.
    d.drawClock += dt;
    const interval = d.live ? 0 : d.lie > 0.5 ? 0.12 : 0.033;
    if (d.drawClock >= interval) {
      d.drawClock = 0;
      this.drawDog(dt);
    }
    this.placeDog();
    this.n.dogWrap.dataset.face = d.face > 0 ? "r" : "l";
    if (this.speech.active) this.positionBubble();

    if (b.live) {
      const size = 22;
      const x = b.x - size;
      const y = b.y - this.scrollY - size;
      this.n.ball.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      const q = b.squash;
      const a = b.squashAngle;
      this.n.ballSkin.style.transform =
        q > 0.01
          ? `rotate(${a.toFixed(3)}rad) scale(${(1 - q).toFixed(3)}, ${(1 + q * 0.6).toFixed(
              3
            )}) rotate(${(b.angle - a).toFixed(3)}rad)`
          : `rotate(${b.angle.toFixed(3)}rad)`;
      if (this.n.ball.dataset.live !== "true") this.n.ball.dataset.live = "true";
    }
  }

  /** In the bay he is drawn smaller and lower, so he fits inside the dock. */
  private placeDog() {
    const d = this.dog;
    const left = d.x - ORIGIN_X;
    const top = this.floorView() - ORIGIN_Y - d.y + d.perch * (this.floorH - 4);
    const size = 1 - d.perch * (1 - this.perchScale);
    this.n.dogWrap.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(
      1
    )}px, 0) scale(${size.toFixed(3)})`;
  }

  private drawDog(dt: number) {
    const canvas = this.n.dogCanvas;
    const ctx = canvas.getContext("2d");
    const off = this.off;
    const sil = this.sil;
    if (!ctx || !off || !sil) return;
    const octx = off.getContext("2d");
    const sctx = sil.getContext("2d");
    if (!octx || !sctx) return;

    const d = this.dog;
    const k = this.dpr;
    const S = this.scale;
    const w = canvas.width;
    const h = canvas.height;

    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, w, h);
    octx.setTransform(k * S * d.face, 0, 0, k * S, ORIGIN_X * k, ORIGIN_Y * k);
    const mouth = drawDog(octx, this.pose(), this.palette);
    d.mouthX = d.x + mouth.x * S * d.face;
    d.mouthY = this.floorView() - d.y + mouth.y * S;

    sctx.globalCompositeOperation = "source-over";
    sctx.clearRect(0, 0, w, h);
    sctx.drawImage(off, 0, 0);
    sctx.globalCompositeOperation = "source-in";
    sctx.fillStyle = this.palette.halo;
    sctx.fillRect(0, 0, w, h);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Ground shadow shrinks as he leaves the floor.
    const lift = clamp(d.y / 260, 0, 1);
    ctx.fillStyle = `rgba(0,0,0,${(0.26 * (1 - lift * 0.7)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      ORIGIN_X * k,
      (ORIGIN_Y + d.y + 1) * k,
      (34 - lift * 14) * S * k,
      (4.5 - lift * 2) * S * k,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    const o = 1.7 * k;
    const ring: Array<[number, number]> = [
      [o, 0],
      [-o, 0],
      [0, o],
      [0, -o],
      [o * 0.7, o * 0.7],
      [-o * 0.7, o * 0.7],
      [o * 0.7, -o * 0.7],
      [-o * 0.7, -o * 0.7],
    ];
    ring.forEach(([x, y]) => ctx.drawImage(sil, x, y));
    ctx.drawImage(off, 0, 0);

    // Particles are stored in viewport space and drawn relative to the canvas.
    if (this.particles.length) {
      const left = d.x - ORIGIN_X;
      const top = this.floorView() - ORIGIN_Y - d.y;
      this.particles = this.particles.filter((p) => {
        p.life += dt > 0.02 ? dt : Math.max(dt, 0.016);
        if (p.life < 0) return true;
        if (p.life > p.max) return false;
        p.x += p.vx * 0.016;
        p.y += p.vy * 0.016;
        const t = p.life / p.max;
        const x = (p.x - left) * k;
        const y = (p.y - top) * k;
        ctx.globalAlpha = 1 - t;
        if (p.kind === "dust") {
          ctx.fillStyle = this.palette.cream;
          ctx.globalAlpha = (1 - t) * 0.5;
          ctx.beginPath();
          ctx.arc(x, y, p.size * (0.6 + t) * k, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "heart") {
          const r = 5 * p.size * k * (0.6 + Math.min(1, t * 4) * 0.4);
          ctx.fillStyle = "#f2757c";
          ctx.beginPath();
          ctx.moveTo(x, y + r);
          ctx.bezierCurveTo(x - r * 2, y - r * 0.4, x - r * 0.6, y - r * 1.7, x, y - r * 0.5);
          ctx.bezierCurveTo(x + r * 0.6, y - r * 1.7, x + r * 2, y - r * 0.4, x, y + r);
          ctx.fill();
        } else if (p.kind === "z") {
          ctx.fillStyle = this.palette.cream;
          ctx.strokeStyle = this.palette.halo;
          ctx.lineWidth = 3 * k;
          ctx.font = `700 ${Math.round((11 + t * 9) * p.size * k)}px ui-monospace, monospace`;
          ctx.strokeText("z", x, y);
          ctx.fillText("z", x, y);
        } else {
          ctx.strokeStyle = this.palette.collar;
          ctx.lineWidth = 2.5 * k;
          ctx.lineCap = "round";
          const reachOut = (8 + t * 16) * k;
          [-0.5, 0, 0.5].forEach((angle) => {
            const dirX = Math.cos(angle) * d.face;
            const dirY = Math.sin(angle) - 0.3;
            ctx.beginPath();
            ctx.moveTo(x + dirX * reachOut, y + dirY * reachOut);
            ctx.lineTo(x + dirX * (reachOut + 7 * k), y + dirY * (reachOut + 7 * k));
            ctx.stroke();
          });
        }
        ctx.globalAlpha = 1;
        return true;
      });
    }
  }

  /** Reduced motion: no loop at all. Byte sits in his bay with the ball. */
  private placeStatic() {
    const d = this.dog;
    const b = this.ball;
    d.x = this.getKennel();
    d.y = 0;
    d.face = 1;
    d.sit = 1;
    d.lie = 0;
    d.stride = 0;
    d.perch = d.perchGoal = 1;
    d.mode = "idle";
    this.particles = [];
    this.drawDog(0);
    this.placeDog();
    this.n.dogWrap.dataset.face = "r";
    b.live = true;
    b.x = d.x + 50 * this.scale * this.perchScale + this.radius + 4;
    this.n.ball.style.transform = `translate3d(${(b.x - 22).toFixed(1)}px, ${(
      this.vh -
      4 -
      this.radius -
      22
    ).toFixed(1)}px, 0)`;
    this.n.ball.dataset.live = "true";
    if (this.speech.active) this.placeBubble();
  }
}
