import * as THREE from "three";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";

import type { Cell } from "./batch";

const SIZE = 2048;

type G = CanvasRenderingContext2D;
type Draw = (g: G, w: number, h: number) => void;

const HINDI =
  '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Mangal", "FreeSans", sans-serif';
const LATIN = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

/** Generic trades only: no real businesses. */
const SHOPS: [string, string, string, string][] = [
  ["चाय", "TEA & SNACKS", "#7d2a22", "#f4dfae"],
  ["किराना", "GENERAL STORE", "#1d4c45", "#f0dfb4"],
  ["कपड़े", "CLOTH HOUSE", "#b98524", "#2a1a14"],
  ["मिठाई", "SWEETS", "#7c2947", "#f7dca0"],
  ["किताबें", "BOOK DEPOT", "#24406b", "#f1e4c0"],
  ["दर्ज़ी", "TAILORS", "#d9cba8", "#6b2530"],
  ["मसाले", "SPICES", "#a8481c", "#f8e2b0"],
  ["फल", "FRUIT & JUICE", "#3a6430", "#f7ecbc"],
  ["बर्तन", "UTENSILS", "#3b3561", "#eccf8c"],
  ["ज़री", "ZARI WORK", "#5f1f3a", "#e8bd5a"],
  ["साइकिल", "CYCLE REPAIR", "#1e5a70", "#f4e3bb"],
  ["फोटो", "PHOTO STUDIO", "#c9a534", "#6d1f1c"],
  ["चश्मा", "OPTICALS", "#dcd2b8", "#1b4a63"],
  ["जूते", "FOOTWEAR", "#54301c", "#efd096"],
  ["नमकीन", "NAMKEEN", "#97291e", "#f8d860"],
  ["स्टेशनरी", "STATIONERY", "#285048", "#f2dc9c"],
];

const LANDMARK_SIGNS: Record<string, [string, string]> = {
  "kamla-park": ["कमला पार्क", "Kamla Park"],
  "gohar-mahal": ["गौहर महल", "Gohar Mahal"],
  "moti-masjid": ["मोती मस्जिद", "Moti Masjid"],
  "upper-lake": ["बड़ा तालाब", "Upper Lake"],
  "lower-lake": ["छोटा तालाब", "Lower Lake"],
};

const BILLBOARDS: [string, string, string, string][] = [
  ["झीलों का शहर", "CITY OF LAKES", "#1f5560", "#f4e0b2"],
  ["धीरे चलें", "GO SLOW, SAY HELLO", "#c9962c", "#1c1712"],
  ["पेड़ लगाएँ", "PLANT A TREE", "#3f6130", "#f5ebc4"],
  ["नमस्ते भोपाल", "NAMASTE BHOPAL", "#a8432f", "#f8e8c8"],
];

const STRIPES = ["#9c3a30", "#2c6058", "#b98330", "#35527c", "#7f4560", "#8f8a7c"];

const text = (
  g: G,
  value: string,
  x: number,
  y: number,
  size: number,
  font: string,
  color: string,
  limit: number
) => {
  g.font = `900 ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(value, x, y, limit);
};

/** Drips, scuffs and faded patches over anything painted. */
const weather = (g: G, w: number, h: number, amount: number, seed: string) => {
  const random = createSeededRandom(seed);
  g.save();
  for (let k = 0; k < 26 * amount; k += 1) {
    const r = (0.05 + random() * 0.22) * Math.max(w, h);
    const x = random() * w;
    const y = random() * h;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = random() < 0.6;
    blot.addColorStop(0, dark ? "rgba(40,28,18,0.17)" : "rgba(255,240,214,0.13)");
    blot.addColorStop(1, "rgba(60,44,30,0)");
    g.fillStyle = blot;
    g.fillRect(0, 0, w, h);
  }
  for (let k = 0; k < 30 * amount; k += 1) {
    const x = random() * w;
    const long = h * (0.15 + random() * 0.6);
    const drip = g.createLinearGradient(0, 0, 0, long);
    drip.addColorStop(0, "rgba(38,26,16,0.28)");
    drip.addColorStop(1, "rgba(38,26,16,0)");
    g.fillStyle = drip;
    g.fillRect(x, 0, 1 + random() * 3, long);
  }
  g.restore();
};

const signBoard =
  (hindi: string, latin: string, ground: string, lettering: string): Draw =>
  (g, w, h) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    const sheen = g.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, "rgba(255,255,255,0.16)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(0,0,0,0.24)");
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = lettering;
    g.globalAlpha = 0.65;
    g.lineWidth = 3;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.globalAlpha = 1;
    text(g, hindi, w * 0.27, h * 0.55, h * 0.6, HINDI, lettering, w * 0.42);
    text(g, latin, w * 0.72, h * 0.54, h * 0.36, LATIN, lettering, w * 0.46);
    weather(g, w, h, 0.9, latin);
  };

const wayfinding =
  (hindi: string, latin: string, ground: string): Draw =>
  (g, w, h) => {
    g.fillStyle = "#e9e2d0";
    g.fillRect(0, 0, w, h);
    g.fillStyle = ground;
    g.fillRect(6, 6, w - 12, h - 12);
    text(g, hindi, w / 2, h * 0.32, h * 0.38, HINDI, "#f1ead8", w * 0.9);
    text(g, latin, w / 2, h * 0.72, h * 0.3, LATIN, "#f1ead8", w * 0.9);
    weather(g, w, h, 0.5, latin);
  };

/** Dark room behind glass: curtains, bars, and a slanting reflection of the sky. */
const glazing = (g: G, w: number, h: number, warm: boolean, curtain: string) => {
  const room = g.createLinearGradient(0, 0, 0, h);
  room.addColorStop(0, warm ? "#8d5a26" : "#2a2c30");
  room.addColorStop(1, warm ? "#d79344" : "#15161a");
  g.fillStyle = room;
  g.fillRect(0, 0, w, h);
  g.fillStyle = curtain;
  g.globalAlpha = 0.8;
  [
    [0, 0.3],
    [0.74, 0.26],
  ].forEach(([from, wide]) => {
    for (let k = 0; k < 5; k += 1) {
      g.globalAlpha = 0.45 + (k % 2) * 0.35;
      g.fillRect((from + (wide * k) / 5) * w, 0, (wide * w) / 5 + 1, h);
    }
  });
  g.globalAlpha = 1;
  if (warm) return;
  const sky = g.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, "rgba(206,170,140,0.42)");
  sky.addColorStop(0.45, "rgba(150,140,146,0.10)");
  sky.addColorStop(0.46, "rgba(206,170,140,0.26)");
  sky.addColorStop(0.75, "rgba(120,120,134,0.04)");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
};

/** Frames are white, so the vertex colour paints them; it also tints the room a little. */
const casement =
  (columns: number, rows: number, curtain: string, warm = false): Draw =>
  (g, w, h) => {
    glazing(g, w, h, warm, curtain);
    const bar = w * 0.055;
    g.fillStyle = "#1a1714";
    for (let x = w * 0.1; x < w; x += w * 0.1) g.fillRect(x, 0, 2.5, h);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, bar);
    g.fillRect(0, h - bar, w, bar);
    for (let k = 0; k <= columns; k += 1) {
      g.fillRect((k / columns) * w - bar * (k ? (k === columns ? 1 : 0.6) : 0), 0, bar * 1.1, h);
    }
    for (let k = 1; k < rows; k += 1) g.fillRect(0, (k / rows) * h - bar * 0.3, w, bar * 0.6);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(0, bar, w, h * 0.05);
    for (let k = 1; k < columns; k += 1) g.fillRect((k / columns) * w + bar * 0.5, bar, 4, h);
  };

const louvres: Draw = (g, w, h) => {
  g.fillStyle = "#cfcfcf";
  g.fillRect(0, 0, w, h);
  [0, 1].forEach((side) => {
    const x = side * (w / 2);
    g.fillStyle = "#ffffff";
    g.fillRect(x + 3, 3, w / 2 - 6, h - 6);
    for (let y = 16; y < h - 18; y += 11) {
      if (Math.abs(y - h / 2) < 9) continue;
      const slat = g.createLinearGradient(0, y, 0, y + 11);
      slat.addColorStop(0, "#f4f4f4");
      slat.addColorStop(0.7, "#9d9d9d");
      slat.addColorStop(1, "#3e3e3e");
      g.fillStyle = slat;
      g.fillRect(x + 14, y, w / 2 - 28, 11);
    }
  });
  g.fillStyle = "#1c1a18";
  g.fillRect(w / 2 - 2, 0, 4, h);
  weather(g, w, h, 0.8, "louvres");
};

const roller: Draw = (g, w, h) => {
  for (let y = 0; y < h; y += 12) {
    const slat = g.createLinearGradient(0, y, 0, y + 12);
    slat.addColorStop(0, "#6f6f6f");
    slat.addColorStop(0.25, "#f2f2f2");
    slat.addColorStop(0.75, "#c4c4c4");
    slat.addColorStop(1, "#5c5c5c");
    g.fillStyle = slat;
    g.fillRect(0, y, w, 12);
  }
  g.fillStyle = "#8b8b8b";
  g.fillRect(0, h - 20, w, 16);
  g.fillStyle = "#33302c";
  g.fillRect(w * 0.46, h - 16, w * 0.08, 7);
  weather(g, w, h, 1.6, "roller");
};

const door: Draw = (g, w, h) => {
  g.fillStyle = "#e8e8e8";
  g.fillRect(0, 0, w, h);
  [0, 1].forEach((side) => {
    const x = side * (w / 2) + 7;
    const wide = w / 2 - 14;
    [
      [0.04, 0.28],
      [0.36, 0.24],
      [0.64, 0.31],
    ].forEach(([from, tall]) => {
      g.fillStyle = "#6a6a6a";
      g.fillRect(x + 6, from * h, wide - 12, tall * h);
      g.fillStyle = "#d0d0d0";
      g.fillRect(x + 11, from * h + 6, wide - 22, tall * h - 9);
    });
  });
  g.fillStyle = "#1b1815";
  g.fillRect(w / 2 - 2, 0, 4, h);
  g.fillStyle = "#a88a4a";
  g.fillRect(w / 2 - 13, h * 0.5, 7, 16);
  g.fillRect(w / 2 + 6, h * 0.5, 7, 16);
  weather(g, w, h, 1.2, "door");
};

const PATTERNS: Record<string, [w: number, h: number, draw: Draw]> = {
  casement: [160, 208, casement(2, 3, "#8b6a4e")],
  casementB: [160, 208, casement(2, 2, "#54706c")],
  casementLit: [160, 208, casement(2, 3, "#a06a3a", true)],
  slider: [240, 176, casement(2, 1, "#8d8578")],
  sliderLit: [240, 176, casement(2, 1, "#b17f48", true)],
  band: [320, 144, casement(5, 1, "#4a4c50")],
  louvres: [160, 208, louvres],
  roller: [256, 224, roller],
  door: [160, 240, door],
  jali: [
    128,
    96,
    (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      for (let x = 8; x < w; x += 16) {
        for (let y = 8; y < h; y += 16) {
          g.fillStyle = "#2b2521";
          g.beginPath();
          g.moveTo(x, y - 7);
          g.quadraticCurveTo(x + 1, y - 1, x + 7, y);
          g.quadraticCurveTo(x + 1, y + 1, x, y + 7);
          g.quadraticCurveTo(x - 1, y + 1, x - 7, y);
          g.quadraticCurveTo(x - 1, y - 1, x, y - 7);
          g.fill();
        }
      }
    },
  ],
  tin: [
    160,
    160,
    (g, w, h) => {
      for (let x = 0; x < w; x += 16) {
        const rib = g.createLinearGradient(x, 0, x + 16, 0);
        rib.addColorStop(0, "#777777");
        rib.addColorStop(0.4, "#ffffff");
        rib.addColorStop(1, "#777777");
        g.fillStyle = rib;
        g.fillRect(x, 0, 16, h);
      }
      weather(g, w, h, 2.4, "tin");
    },
  ],
  tiles: [
    192,
    192,
    (g, w, h) => {
      const random = createSeededRandom("tiles");
      for (let y = 0; y < h; y += 24) {
        for (let x = -12; x < w; x += 24) {
          const v = 175 + random() * 80;
          const left = x + ((y / 24) % 2) * 12;
          const tile = g.createLinearGradient(0, y, 0, y + 24);
          tile.addColorStop(0, `rgb(${v * 0.55},${v * 0.55},${v * 0.55})`);
          tile.addColorStop(0.3, `rgb(${v},${v * 0.97},${v * 0.94})`);
          tile.addColorStop(1, `rgb(${v * 0.85},${v * 0.82},${v * 0.8})`);
          g.fillStyle = tile;
          g.fillRect(left, y, 23, 24);
          g.fillStyle = "rgba(30,20,14,0.7)";
          g.fillRect(left + 22, y, 2, 24);
        }
      }
      weather(g, w, h, 1.4, "tiles");
    },
  ],
  brick: [
    392,
    288,
    (g, w, h) => {
      const random = createSeededRandom("brick");
      g.fillStyle = "#a39482";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 12) {
        for (let x = ((y / 12) % 2) * -14; x < w; x += 28) {
          const v = 120 + random() * 60;
          g.fillStyle = `rgb(${v}, ${v * 0.56}, ${v * 0.42})`;
          g.fillRect(x + 1, y + 1, 26, 10);
        }
      }
      weather(g, w, h, 1, "brick");
    },
  ],
  wood: [
    128,
    128,
    (g, w, h) => {
      const random = createSeededRandom("wood");
      for (let x = 0; x < w; x += 21) {
        const v = 180 + random() * 70;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, 0, 20, h);
        for (let k = 0; k < 7; k += 1) {
          g.fillStyle = "rgba(40,24,12,0.22)";
          g.fillRect(x + random() * 19, 0, 1.4, h);
        }
        g.fillStyle = "#3a2a1e";
        g.fillRect(x + 20, 0, 1.6, h);
      }
    },
  ],
};

/** Stocked shelves in lamplight; `fill` paints one bay of one shelf. */
const interior =
  (seed: string, fill: (g: G, x: number, y: number, r: () => number) => void): Draw =>
  (g, w, h) => {
    const random = createSeededRandom(`shop:${seed}`);
    g.fillStyle = "#2a1c13";
    g.fillRect(0, 0, w, h);
    const rows = 5;
    const tall = (h * 0.8) / rows;
    for (let row = 0; row < rows; row += 1) {
      const y = h * 0.05 + row * tall;
      g.fillStyle = "#120b07";
      g.fillRect(0, y, w, tall);
      for (let x = 4; x < w - 8; x += 13) fill(g, x, y + tall - 5, random);
      g.fillStyle = "#8a6238";
      g.fillRect(0, y + tall - 5, w, 5);
    }
    // Counter, packets hanging from the lintel, and a pool of tungsten light.
    g.fillStyle = "#6b4426";
    g.fillRect(0, h * 0.84, w, h * 0.16);
    g.fillStyle = "#9a6b3f";
    g.fillRect(0, h * 0.82, w, 7);
    for (let x = 6; x < w; x += 22) {
      if (random() < 0.4) continue;
      const pack = Math.floor(random() * PACKS.length);
      for (let k = 0; k < 4; k += 1) {
        g.fillStyle = PACKS[(pack + (k % 2) * 3) % PACKS.length];
        g.fillRect(x, 2 + k * 11, 11, 10);
      }
    }
    const lamp = g.createRadialGradient(w * 0.5, h * 0.12, 8, w * 0.5, h * 0.35, w * 0.62);
    lamp.addColorStop(0, "rgba(255,226,160,0.55)");
    lamp.addColorStop(0.45, "rgba(255,180,90,0.14)");
    lamp.addColorStop(1, "rgba(20,10,4,0.72)");
    g.fillStyle = lamp;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff3d0";
    g.beginPath();
    g.arc(w * 0.5, h * 0.13, 6, 0, 6.3);
    g.fill();
  };

const PACKS = [
  "#8c3a2c",
  "#b5802f",
  "#3f5f45",
  "#c9b88e",
  "#2f5560",
  "#7a2f3e",
  "#a3592b",
  "#d4cbb6",
];
const packets = (g: G, x: number, y: number, r: () => number) => {
  // The same product stands three abreast.
  const brand = Math.floor(x / 39) * 7 + Math.floor(y / 30) * 3;
  const h = 17 + ((brand * 5) % 11);
  g.fillStyle = PACKS[brand % PACKS.length];
  g.fillRect(x, y - h, 11.5, h);
  g.fillStyle = PACKS[(brand + 3) % PACKS.length];
  g.fillRect(x + 1.5, y - h * 0.68, 8.5, h * 0.3);
  g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.25})`;
  g.fillRect(x + 10, y - h, 1.5, h);
};
const jars = (g: G, x: number, y: number, r: () => number) => {
  g.fillStyle = `hsl(${18 + r() * 34}, ${45 + r() * 30}%, ${32 + r() * 26}%)`;
  g.fillRect(x, y - 20, 11, 20);
  g.fillStyle = "#b9b4a8";
  g.fillRect(x, y - 25, 11, 5);
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.fillRect(x + 2, y - 19, 2, 17);
};
const bolts = (g: G, x: number, y: number, r: () => number) => {
  for (let k = 0; k < 4; k += 1) {
    g.fillStyle = `hsl(${330 + r() * 90}, ${30 + r() * 30}%, ${28 + r() * 26}%)`;
    g.fillRect(x, y - 7 - k * 7, 12, 6);
  }
};
const books = (g: G, x: number, y: number, r: () => number) => {
  for (let k = 0; k < 3; k += 1) {
    const h = 18 + r() * 11;
    g.fillStyle = `hsl(${r() * 360}, ${25 + r() * 35}%, ${30 + r() * 30}%)`;
    g.fillRect(x + k * 4, y - h, 3.4, h);
  }
};
const pots = (g: G, x: number, y: number, r: () => number) => {
  const v = 130 + r() * 100;
  g.fillStyle = `rgb(${v}, ${v * 0.92}, ${v * 0.8})`;
  g.beginPath();
  g.ellipse(x + 6, y - 8, 6, 8, 0, 0, 6.3);
  g.fill();
  g.fillRect(x + 1, y - 18, 10, 3);
};

export type Atlas = {
  texture: THREE.CanvasTexture;
  blank: readonly [number, number];
  shops: Cell[];
  billboards: Cell[];
  stripes: Cell[];
  goods: Cell[];
  posters: Cell[];
  names: Record<string, Cell>;
  patterns: Record<string, Cell>;
};

/** Paints every sign, window and shopfront into one texture, so the city shares a material. */
export const createAtlas = (scale: number, anisotropy: number): Atlas => {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE * scale;
  canvas.height = SIZE * scale;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(scale, scale);
  const pad = 6;
  let x = 0;
  let y = 0;
  let shelf = 0;
  const place = (w: number, h: number, draw: Draw): Cell => {
    if (x + w + pad * 2 > SIZE) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    g.save();
    g.translate(x + pad, y + pad);
    // Spread the edges into the padding so mip levels do not bleed.
    g.save();
    g.beginPath();
    g.rect(-pad, -pad, w + pad * 2, h + pad * 2);
    g.clip();
    g.translate(-pad, -pad);
    g.scale((w + pad * 2) / w, (h + pad * 2) / h);
    draw(g, w, h);
    g.restore();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    draw(g, w, h);
    g.restore();
    const cell: Cell = [
      (x + pad) / SIZE,
      1 - (y + pad + h) / SIZE,
      (x + pad + w) / SIZE,
      1 - (y + pad) / SIZE,
    ];
    x += w + pad * 2;
    shelf = Math.max(shelf, h + pad * 2);
    return cell;
  };

  const patterns: Record<string, Cell> = {};
  Object.entries(PATTERNS).forEach(([key, [w, h, draw]]) => {
    patterns[key] = place(w, h, draw);
  });
  const blank = place(32, 32, (c, w, h) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, w, h);
  });
  const goods = [
    interior("kirana", packets),
    interior("jars", jars),
    interior("cloth", bolts),
    interior("books", books),
    interior("pots", pots),
  ].map((draw) => place(352, 256, draw));
  const stripes = STRIPES.map((color, k) =>
    place(192, 96, (c, w, h) => {
      c.fillStyle = "#cfc3a8";
      c.fillRect(0, 0, w, h);
      c.fillStyle = color;
      if (k === 5) c.fillRect(0, 0, w, h);
      else for (let i = 0; i < w; i += 48) c.fillRect(i, 0, 24, h);
      for (let i = 0; i < 9; i += 1) {
        const fold = c.createLinearGradient((i * w) / 9, 0, ((i + 1) * w) / 9, 0);
        fold.addColorStop(0, "rgba(0,0,0,0.20)");
        fold.addColorStop(0.5, "rgba(255,255,255,0.10)");
        fold.addColorStop(1, "rgba(0,0,0,0.12)");
        c.fillStyle = fold;
        c.fillRect((i * w) / 9, 0, w / 9 + 1, h);
      }
      weather(c, w, h, 1.2, color);
    })
  );
  const shops = SHOPS.map((entry) => place(480, 92, signBoard(...entry)));
  const names: Record<string, Cell> = {};
  Object.entries(LANDMARK_SIGNS).forEach(([id, [hindi, latin]]) => {
    names[id] = place(
      384,
      120,
      wayfinding(hindi, latin, id.endsWith("lake") ? "#1e4f5c" : "#5a3325")
    );
  });
  const billboards = BILLBOARDS.map(([hindi, latin, ground, lettering]) =>
    place(480, 224, (c, w, h) => {
      const back = c.createLinearGradient(0, 0, w, h);
      back.addColorStop(0, ground);
      back.addColorStop(1, "#2a1d16");
      c.fillStyle = back;
      c.fillRect(0, 0, w, h);
      c.fillStyle = lettering;
      c.globalAlpha = 0.12;
      for (let i = 0; i < 5; i += 1) {
        c.beginPath();
        c.arc(w * 0.86, h * 0.9, 30 + i * 30, 0, 6.3);
        c.fill();
      }
      c.globalAlpha = 1;
      text(c, hindi, w * 0.46, h * 0.4, h * 0.33, HINDI, lettering, w * 0.84);
      text(c, latin, w * 0.46, h * 0.74, h * 0.15, LATIN, lettering, w * 0.84);
      weather(c, w, h, 1, latin);
    })
  );
  const posters = [1, 2, 3].map((seed) =>
    place(224, 160, (c, w, h) => {
      const random = createSeededRandom(`posters:${seed}`);
      c.fillStyle = "#9c8f7c";
      c.fillRect(0, 0, w, h);
      for (let k = 0; k < 9; k += 1) {
        const pw = 38 + random() * 34;
        const ph = pw * 1.35;
        c.save();
        c.translate(random() * (w - 40) + 10, random() * (h - 70) + 6);
        c.rotate((random() - 0.5) * 0.12);
        c.fillStyle = `hsl(${random() * 65}, ${18 + random() * 34}%, ${42 + random() * 28}%)`;
        c.fillRect(0, 0, pw, ph);
        c.fillStyle = "rgba(20,14,10,0.6)";
        c.fillRect(5, 6, pw - 10, ph * 0.18);
        for (let line = 0; line < 5; line += 1) {
          c.fillRect(6, ph * (0.4 + line * 0.11), (pw - 12) * (0.5 + random() * 0.5), 2.4);
        }
        c.restore();
      }
      weather(c, w, h, 1.6, `posters:${seed}`);
    })
  );
  if (y + shelf > SIZE) throw new Error(`City atlas overflows: ${y + shelf} of ${SIZE}`);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return {
    texture,
    blank: [(blank[0] + blank[2]) / 2, (blank[1] + blank[3]) / 2],
    shops,
    billboards,
    stripes,
    goods,
    posters,
    names,
    patterns,
  };
};
