import * as THREE from "three";

import { PALETTE } from "../toon";
import type { Cell } from "./batch";

const WIDTH = 1024;
const HEIGHT = 1536;

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

const HINDI = '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Mangal", sans-serif';
const LATIN = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

/** Generic trades only: no real businesses. */
const SHOPS: [string, string, string, string][] = [
  ["चाय", "TEA", "#b93f35", "#fbe9c4"],
  ["किराना", "KIRANA", "#1f6b62", "#fbe9c4"],
  ["कपड़े", "CLOTH", "#e3a92f", "#2a2230"],
  ["मिठाई", "SWEETS", "#c2497a", "#fff1d6"],
  ["किताबें", "BOOKS", "#2f5688", "#fbe9c4"],
  ["दर्ज़ी", "TAILOR", "#f1e3c2", "#7d2f3a"],
  ["मसाले", "SPICES", "#d2622a", "#fff1d6"],
  ["फल", "FRUIT", "#4f8a3d", "#fff6d8"],
  ["बर्तन", "UTENSILS", "#514a7c", "#f8dfa0"],
  ["ज़री", "ZARI", "#8e2f55", "#f5cf6a"],
  ["साइकिल", "CYCLES", "#2a7f97", "#fff1d6"],
  ["फोटो", "PHOTO", "#f0d34f", "#a4312f"],
  ["चश्मा", "OPTICS", "#f4ecd8", "#1f5f7d"],
  ["जूते", "SHOES", "#7d4a2c", "#fbe3b0"],
  ["नमकीन", "NAMKEEN", "#cf3f2f", "#ffe27a"],
  ["स्टेशनरी", "STATIONERY", "#35736b", "#ffe9b0"],
];

const LANDMARK_SIGNS: Record<string, [string, string]> = {
  "kamla-park": ["कमला पार्क", "Kamla Park"],
  "taj-ul-masajid": ["ताज-उल-मसाजिद", "Taj-ul-Masajid"],
  "gohar-mahal": ["गौहर महल", "Gohar Mahal"],
  "chowk-bazaar": ["चौक बाज़ार", "Chowk Bazaar"],
  "moti-masjid": ["मोती मस्जिद", "Moti Masjid"],
  "bharat-bhavan": ["भारत भवन", "Bharat Bhavan"],
  "tribal-museum": ["जनजातीय संग्रहालय", "Tribal Museum"],
  "manav-sangrahalaya": ["मानव संग्रहालय", "Manav Sangrahalaya"],
  "van-vihar": ["वन विहार", "Van Vihar"],
  "new-market": ["न्यू मार्केट", "New Market"],
  "birla-mandir": ["बिरला मंदिर", "Birla Mandir"],
  "shaurya-smarak": ["शौर्य स्मारक", "Shaurya Smarak"],
  "rani-kamlapati-station": ["रानी कमलापति", "Rani Kamlapati Stn"],
  "db-mall": ["डीबी मॉल", "DB Mall"],
  "upper-lake": ["बड़ा तालाब", "Upper Lake"],
  "lower-lake": ["छोटा तालाब", "Lower Lake"],
};

const BILLBOARDS: [string, string, string, string][] = [
  ["झीलों का शहर", "CITY OF LAKES", "#2f7f8a", "#fbe9c4"],
  ["धीरे चलें", "GO SLOW, SAY HELLO", "#e9b949", "#17181d"],
  ["पेड़ लगाएँ", "PLANT A TREE", "#5f8546", "#fff6d8"],
  ["नमस्ते भोपाल", "NAMASTE BHOPAL", "#df604f", "#fff1d6"],
];

const STRIPES = ["#c8473c", "#2f7d73", "#e0a030", "#3c6499", "#b0527f", "#d7d0bd"];

const text = (
  g: CanvasRenderingContext2D,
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

const signBoard =
  (hindi: string, latin: string, ground: string, ink: string): Draw =>
  (g, w, h) => {
    g.fillStyle = ground;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 5;
    g.strokeRect(2, 2, w - 4, h - 4);
    text(g, hindi, w * 0.3, h * 0.54, h * 0.62, HINDI, ink, w * 0.5);
    text(g, latin, w * 0.76, h * 0.55, h * 0.4, LATIN, ink, w * 0.4);
  };

const wayfinding =
  (hindi: string, latin: string, ground: string): Draw =>
  (g, w, h) => {
    g.fillStyle = "#fbf6e6";
    g.fillRect(0, 0, w, h);
    g.fillStyle = ground;
    g.fillRect(4, 4, w - 8, h - 8);
    text(g, hindi, w / 2, h * 0.32, h * 0.4, HINDI, "#fff8e4", w * 0.9);
    text(g, latin, w / 2, h * 0.72, h * 0.36, LATIN, "#fff8e4", w * 0.9);
  };

/** Drawn in greys so the vertex colour paints the frame; the glass stays dark either way. */
const pane =
  (columns: number, rows: number, glass: string, shine: string): Draw =>
  (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    const edge = w * 0.09;
    g.fillStyle = PALETTE.ink;
    g.fillRect(edge * 0.55, edge * 0.55, w - edge * 1.1, h - edge * 1.1);
    const cw = (w - edge * 2) / columns;
    const ch = (h - edge * 2) / rows;
    for (let i = 0; i < columns; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        const x = edge + i * cw + 2;
        const y = edge + j * ch + 2;
        g.fillStyle = glass;
        g.fillRect(x, y, cw - 4, ch - 4);
        g.fillStyle = shine;
        g.beginPath();
        g.moveTo(x, y + (ch - 4) * 0.7);
        g.lineTo(x + (cw - 4) * 0.75, y);
        g.lineTo(x + cw - 4, y);
        g.lineTo(x + cw - 4, y + (ch - 4) * 0.12);
        g.lineTo(x, y + ch - 4);
        g.closePath();
        g.fill();
      }
    }
  };

const PATTERNS: Record<string, [w: number, h: number, draw: Draw]> = {
  window: [64, 96, pane(2, 2, "#3b4a55", "#6f8b93")],
  slider: [96, 64, pane(3, 1, "#35505c", "#7fa6ab")],
  band: [256, 64, pane(8, 1, "#33525f", "#82adb2")],
  glass: [128, 128, pane(4, 4, "#3c6f80", "#93c4c6")],
  shutters: [
    64,
    96,
    (g, w, h) => {
      g.fillStyle = PALETTE.ink;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.fillRect(5, 5, w / 2 - 7, h - 10);
      g.fillRect(w / 2 + 2, 5, w / 2 - 7, h - 10);
      g.fillStyle = "#8f8f8f";
      for (let y = 12; y < h - 10; y += 9) {
        g.fillRect(9, y, w / 2 - 15, 3);
        g.fillRect(w / 2 + 6, y, w / 2 - 15, 3);
      }
    },
  ],
  roller: [
    96,
    96,
    (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#a9a9a9";
      for (let y = 4; y < h; y += 10) g.fillRect(0, y, w, 4);
      g.fillStyle = "#5d5d5d";
      g.fillRect(0, h - 8, w, 8);
      g.fillRect(0, 0, 4, h);
      g.fillRect(w - 4, 0, 4, h);
    },
  ],
  door: [
    64,
    96,
    (g, w, h) => {
      g.fillStyle = PALETTE.ink;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.fillRect(6, 6, w / 2 - 8, h - 6);
      g.fillRect(w / 2 + 2, 6, w / 2 - 8, h - 6);
      g.fillStyle = "#9b9b9b";
      [14, 44, 70].forEach((y) => {
        g.fillRect(12, y, w / 2 - 20, 18);
        g.fillRect(w / 2 + 8, y, w / 2 - 20, 18);
      });
    },
  ],
  jali: [
    96,
    64,
    (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#4c4238";
      for (let x = 8; x < w; x += 16) {
        for (let y = 8; y < h; y += 16) {
          g.beginPath();
          g.moveTo(x, y - 6);
          g.lineTo(x + 6, y);
          g.lineTo(x, y + 6);
          g.lineTo(x - 6, y);
          g.fill();
        }
      }
    },
  ],
  railing: [
    128,
    48,
    (g, w, h) => {
      g.fillStyle = "#4d4a48";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, 8);
      g.fillRect(0, h - 7, w, 7);
      for (let x = 2; x < w; x += 12) g.fillRect(x, 0, 5, h);
    },
  ],
  tiles: [
    128,
    128,
    (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = "#b4b4b4";
        g.fillRect(0, y, w, 4);
        for (let x = (y / 16) % 2 ? 0 : 8; x < w; x += 16) g.fillRect(x, y, 3, 16);
      }
    },
  ],
  slabs: [
    128,
    128,
    (g, w, h) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#d4d4d4";
      for (let i = 0; i < 4; i += 1) {
        g.fillRect(i * 32, 0, 2, h);
        g.fillRect(0, i * 32, w, 2);
      }
      g.fillStyle = "#e6e6e6";
      g.fillRect(34, 2, 30, 30);
      g.fillRect(66, 66, 62, 30);
      g.fillRect(2, 98, 30, 30);
    },
  ],
  solar: [
    96,
    64,
    (g, w, h) => {
      g.fillStyle = "#cfd6d6";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#27405e";
      for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 2; j += 1) g.fillRect(3 + i * 23, 3 + j * 30, 20, 27);
      }
      g.fillStyle = "#5b7ea2";
      g.fillRect(3, 3, 43, 5);
    },
  ],
  mural: [
    256,
    64,
    (g, w, h) => {
      g.fillStyle = "#f3e2bd";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#a8432f";
      for (let x = 0; x < w; x += 16) {
        g.beginPath();
        g.moveTo(x, h);
        g.lineTo(x + 8, h - 14);
        g.lineTo(x + 16, h);
        g.fill();
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + 8, 12);
        g.lineTo(x + 16, 0);
        g.fill();
      }
      ["#1f5f62", "#c97a24", "#7a2f3d", "#4e7038"].forEach((color, k) => {
        const x = 34 + k * 62;
        g.strokeStyle = color;
        g.fillStyle = color;
        g.lineWidth = 5;
        g.beginPath();
        g.arc(x, 32, 13, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(x, 32, 5, 0, Math.PI * 2);
        g.fill();
        for (let d = 0; d < 6; d += 1)
          g.fillRect(x + 21 + (d % 2) * 8, 18 + Math.floor(d / 2) * 12, 5, 5);
      });
    },
  ],
};

const goods =
  (colors: string[]): Draw =>
  (g, w, h) => {
    g.fillStyle = "#2c2524";
    g.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row += 1) {
      const y = 10 + row * 22;
      for (let x = 4; x < w - 6; x += 12) {
        g.fillStyle = colors[(x / 4 + row * 3) % colors.length | 0];
        g.fillRect(x, y + ((x + row) % 3), 9, 15);
      }
      g.fillStyle = "#a37b4f";
      g.fillRect(0, y + 17, w, 4);
    }
  };

export type Atlas = {
  texture: THREE.CanvasTexture;
  blank: readonly [number, number];
  shops: Cell[];
  billboards: Cell[];
  stripes: Cell[];
  goods: Cell[];
  names: Record<string, Cell>;
  patterns: Record<string, Cell>;
};

/** Paints every sign and façade pattern into one texture, so the whole city shares a material. */
export const createAtlas = (kiosks: { id: string; label: string }[], scale: number): Atlas => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(scale, scale);
  const pad = 4;
  let x = 0;
  let y = 0;
  let shelf = 0;
  const place = (w: number, h: number, draw: Draw): Cell => {
    if (x + w + pad * 2 > WIDTH) {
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
      (x + pad) / WIDTH,
      1 - (y + pad + h) / HEIGHT,
      (x + pad + w) / WIDTH,
      1 - (y + pad) / HEIGHT,
    ];
    x += w + pad * 2;
    shelf = Math.max(shelf, h + pad * 2);
    return cell;
  };

  const blank = place(32, 32, (c, w, h) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, w, h);
  });
  const patterns: Record<string, Cell> = {};
  Object.entries(PATTERNS).forEach(([key, [w, h, draw]]) => {
    patterns[key] = place(w, h, draw);
  });
  const stripes = STRIPES.map((color) =>
    place(128, 32, (c, w, h) => {
      c.fillStyle = "#fbf1da";
      c.fillRect(0, 0, w, h);
      c.fillStyle = color;
      for (let i = 0; i < w; i += 32) c.fillRect(i, 0, 16, h);
    })
  );
  const shelves = [
    ["#d85a45", "#e9b949", "#7c9a5a", "#f5ecd7"],
    ["#3c6499", "#b0527f", "#e9b949", "#5ca7a2"],
    ["#e08a35", "#c8473c", "#8aa64f", "#f0d34f"],
  ].map((colors) => place(120, 96, goods(colors)));
  const shops = SHOPS.map((entry) => place(240, 56, signBoard(...entry)));
  const names: Record<string, Cell> = {};
  Object.entries(LANDMARK_SIGNS).forEach(([id, [hindi, latin]]) => {
    names[id] = place(
      240,
      80,
      wayfinding(hindi, latin, id.endsWith("lake") ? "#1f6a78" : "#6d3b2b")
    );
  });
  kiosks.forEach(({ id, label }) => {
    names[id] = place(240, 56, (c, w, h) => {
      c.fillStyle = PALETTE.mustard;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = PALETTE.ink;
      c.lineWidth = 6;
      c.strokeRect(3, 3, w - 6, h - 6);
      text(c, label.toUpperCase(), w / 2, h * 0.42, h * 0.4, LATIN, PALETTE.ink, w * 0.9);
      text(c, "a make-believe stall", w / 2, h * 0.76, h * 0.23, LATIN, PALETTE.ink, w * 0.8);
    });
  });
  const billboards = BILLBOARDS.map(([hindi, latin, ground, ink]) =>
    place(240, 112, (c, w, h) => {
      c.fillStyle = ground;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 0.18;
      c.fillStyle = ink;
      for (let i = 0; i < 9; i += 1) {
        for (let j = 0; j < 7; j += 1) {
          c.beginPath();
          c.arc(w - i * 13 - (j % 2) * 6, h - j * 11, 5 - i * 0.5, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
      text(c, hindi, w / 2, h * 0.38, h * 0.38, HINDI, ink, w * 0.9);
      text(c, latin, w / 2, h * 0.76, h * 0.2, LATIN, ink, w * 0.9);
    })
  );
  if (y + shelf > HEIGHT) throw new Error(`City atlas overflows: ${y + shelf} of ${HEIGHT}`);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = scale === 1 ? 4 : 1;
  return {
    texture,
    blank: [(blank[0] + blank[2]) / 2, (blank[1] + blank[3]) / 2],
    shops,
    billboards,
    stripes,
    goods: shelves,
    names,
    patterns,
  };
};
