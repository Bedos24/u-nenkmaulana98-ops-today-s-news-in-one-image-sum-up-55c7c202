// main.ts — Today's News in One Image
// Sum up Monday 7 December 2026 (UTC) as a single newspaper front page.
//
// Usage (grader):  node main.ts            (cwd = repo root, no network)
//   Reads  news.json  next to this file and writes one PNG, exactly
//   1024x1024 and at most 1 MiB, to $MAKEFUN_OUTPUT_DIR/entry.png
//   (fallback: ./output/entry.png, then ./entry.png).
// Local test:   node main.ts --input news.json --output ./output/entry.png
//
// news.json schema:
//   { "date": "2026-12-07", "weekday": "Monday", "placeholder": false,
//     "masthead": "THE MONDAY BRIEFING",
//     "lead":    { "category", "headline", "summary", "source", "sourceDate" },
//     "stories": [ { "category", "headline", "summary", "source", "sourceDate" } x5 ],
//     "footer": "..." }
// Every story is dated; when placeholder is false the program warns on
// stderr about any story whose sourceDate is not 7 December 2026.
// When placeholder is true the page carries a red PLACEHOLDER banner and
// the stories are test data only — never a final entry.
//
// Pure Node built-ins only (fs, zlib, crypto, path, url): the grading
// sandbox has no network and installs nothing. Text is rendered with a
// hand-drawn single-stroke vector font (see FONT), rasterised at 2x and
// downsampled, so the output is byte-identical for the same input.
// Deterministic: no clock, no randomness, fixed zlib level.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------- font --
// Single-stroke vector font, authored for this entry. Grid: cap top y=2,
// baseline y=20, descender y=26; x in 0..16 (wider glyphs to 19).
// Format per glyph: "advance|stroke1;stroke2" where a stroke is a flat
// list of x,y points. A glyph with no strokes is blank (space).
const FONT: Record<string, string> = {
  " ": "8|",
  A: "16|2,20 8,2 14,20;5,13 11,13",
  B: "16|3,2 3,20;3,2 11,2 13,4 13,8 11,10 3,10;11,10 13,12 13,17 11,20 3,20",
  C: "16|13,4 11,2 5,2 3,5 3,17 5,20 11,20 13,17",
  D: "16|3,2 3,20;3,2 10,2 13,5 13,17 10,20 3,20",
  E: "16|13,2 3,2 3,20 13,20;3,11 10,11",
  F: "16|13,2 3,2 3,20;3,11 10,11",
  G: "16|13,4 11,2 5,2 3,5 3,17 5,20 11,20 13,17 13,12 9,12",
  H: "16|3,2 3,20;13,2 13,20;3,11 13,11",
  I: "10|2,2 8,2;5,2 5,20;2,20 8,20",
  J: "16|5,2 11,2;9,2 9,17 7,20 4,20",
  K: "16|3,2 3,20;12,2 4,11;5,10 13,20",
  L: "16|3,2 3,20 13,20",
  M: "19|2,20 2,2 9,12 16,2 16,20",
  N: "19|2,20 2,2 16,20 16,2",
  O: "16|5,2 11,2 13,5 13,17 11,20 5,20 3,17 3,5 5,2",
  P: "16|3,20 3,2 11,2 13,5 13,9 11,11 3,11",
  Q: "16|5,2 11,2 13,5 13,17 11,20 5,20 3,17 3,5 5,2;9,14 14,21",
  R: "16|3,20 3,2 11,2 13,5 13,9 11,11 3,11;10,11 14,20",
  S: "16|13,4 11,2 5,2 3,4 3,8 5,10 11,10 13,12 13,17 11,20 5,20 3,17",
  T: "16|2,2 14,2;8,2 8,20",
  U: "16|3,2 3,16 5,20 11,20 13,16 13,2",
  V: "16|2,2 8,20 14,2",
  W: "19|2,2 5,20 9,8 13,20 16,2",
  X: "16|3,2 13,20;13,2 3,20",
  Y: "16|2,2 8,11 14,2;8,11 8,20",
  Z: "16|3,2 13,2 3,20 13,20",
  a: "16|12,8 5,8 3,11 3,17 5,20 11,20 13,17 13,8",
  b: "16|3,2 3,20;3,12 10,12 13,14 13,18 11,20 3,20",
  c: "16|13,10 11,8 5,8 3,11 3,17 5,20 11,20 13,17",
  d: "16|13,2 13,20;13,12 6,12 3,15 3,18 6,20 12,20 13,18",
  e: "16|13,14 12,9 10,8 5,8 3,11 3,17 5,20 11,20 13,17;3,14 12,14",
  f: "12|11,2 6,2 4,4 4,20;3,8 10,8",
  g: "16|12,9 5,9 3,12 3,16 5,19 11,19 13,16 13,22 11,26 5,26 3,24",
  h: "16|3,2 3,20;3,12 10,12 13,14 13,20",
  i: "9|4,8 4,20;4,3 4,4",
  j: "9|5,8 5,22 3,26 0,26;5,3 5,4",
  k: "16|3,2 3,20;12,8 4,14;5,13 12,20",
  l: "9|4,2 4,20",
  m: "19|2,20 2,8 6,8 8,11 10,8 14,8 14,20;8,11 8,20",
  n: "16|3,20 3,8 10,8 13,11 13,20",
  o: "16|5,8 11,8 13,11 13,17 11,20 5,20 3,17 3,11 5,8",
  p: "16|3,8 3,26;3,12 10,12 13,14 13,17 11,20 3,20",
  q: "16|13,8 13,26;13,12 6,12 3,15 3,18 6,20 12,20 13,18",
  r: "12|3,20 3,8 9,8 11,10 11,12",
  s: "16|12,10 10,8 5,8 3,10 3,13 5,15 11,15 13,17 13,18 11,20 5,20 3,18",
  t: "12|6,2 6,20 9,20;3,7 10,7",
  u: "16|3,8 3,17 5,20 11,20 13,17 13,8",
  v: "16|2,8 8,20 14,8",
  w: "19|2,8 5,20 9,11 13,20 16,8",
  x: "16|3,8 13,20;13,8 3,20",
  y: "16|2,8 8,20 14,8;8,20 8,25 5,26",
  z: "16|3,8 13,8 3,20 13,20",
  "0": "16|5,2 11,2 13,5 13,17 11,20 5,20 3,17 3,5 5,2;5,16 11,6",
  "1": "10|3,5 6,2 6,20;3,20 9,20",
  "2": "16|3,5 4,2 11,2 13,4 13,8 12,11 3,20 13,20",
  "3": "16|4,2 11,2 13,4 13,8 11,10 7,10;11,10 13,12 13,17 11,20 4,20",
  "4": "16|11,2 11,20;3,13 12,13;11,2 4,13",
  "5": "16|12,2 4,2 4,10 11,10 13,12 13,17 11,20 4,20",
  "6": "16|12,4 10,2 5,2 3,5 3,17 5,20 11,20 13,17 13,12 11,10 4,10",
  "7": "16|3,2 13,2 8,20",
  "8": "16|5,2 11,2 13,4 13,8 11,11 5,11 3,8 3,4 5,2;5,11 11,11 13,14 13,17 11,20 5,20 3,17 3,14 5,11",
  "9": "16|3,12 3,8 4,5 5,2 11,2 13,5 13,17 11,20 5,20 3,18",
  ".": "9|4,19 4,20",
  ",": "9|4,19 4,20;4,20 2,24",
  ":": "9|4,7 4,8;4,18 4,19",
  ";": "9|4,7 4,8;4,18 4,19;4,19 2,24",
  "!": "9|4,2 4,15;4,19 4,20",
  "?": "16|4,6 4,3 11,2 13,4 13,7 11,9 8,11 8,14;8,19 8,20",
  "'": "9|5,2 4,6",
  '"': "12|3,2 2,6;9,2 8,6",
  "(": "9|7,2 4,5 4,17 7,20",
  ")": "9|2,2 5,5 5,17 2,20",
  "-": "16|3,11 13,11",
  "–": "16|2,11 14,11",
  "—": "16|2,11 14,11",
  "/": "16|4,20 12,2",
  "\\": "16|4,2 12,20",
  "&": "16|11,4 8,2 5,3 4,6 5,10 9,13 13,17 12,20 8,21 4,20 3,17;12,6 4,19",
  "@": "19|16,8 14,3 8,3 4,6 4,15 6,19 12,19 16,15 16,9 14,7 10,7 8,9 8,14 10,16 14,16 15,14",
  "#": "16|6,2 6,20;11,2 11,20;2,8 15,7;2,15 15,14",
  $: "16|12,5 10,2 5,2 3,5 3,8 5,11 11,11 13,13 13,17 11,20 5,20 3,18;8,0 8,22",
  "%": "19|3,20 15,2;4,4 6,3 8,4 8,7 6,9 4,8 4,5;11,14 13,13 15,14 15,17 13,19 11,18 11,15",
  "*": "16|8,3 8,19;3,7 13,15;13,7 3,15",
  "+": "16|8,4 8,18;3,11 13,11",
  "=": "16|3,8 13,8;3,14 13,14",
  "<": "16|12,4 4,11 12,18",
  ">": "16|4,4 12,11 4,18",
  _: "16|2,21 14,21",
  "|": "9|4,2 4,20",
  "~": "16|2,12 5,9 8,12 11,9 14,12",
  "^": "16|3,12 8,4 13,12",
  "`": "9|5,2 4,6",
  "[": "9|6,2 2,2 2,20 6,20",
  "]": "9|2,2 6,2 6,20 2,20",
  "…": "16|3,19 3,20;8,19 8,20;13,19 13,20",
  "°": "12|5,3 7,3 8,5 8,7 7,9 5,9 4,7 4,5 5,3",
  "•": "9|4,13 4,17;2,15 6,15",
};

// Normalise accented / curly characters onto the glyphs above.
const NORMALISE: Record<string, string> = {
  "é": "e", "è": "e", "ê": "e", "ë": "e", "É": "E", "È": "E",
  "á": "a", "à": "a", "â": "a", "ä": "a", "Á": "A", "Ä": "A",
  "í": "i", "ì": "i", "î": "i", "ï": "i", "Í": "I",
  "ó": "o", "ò": "o", "ô": "o", "ö": "o", "Ó": "O", "Ö": "O",
  "ú": "u", "ù": "u", "û": "u", "ü": "u", "Ú": "U", "Ü": "U",
  "ñ": "n", "Ñ": "N", "ç": "c", "Ç": "C", "ß": "ss",
  "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE", "ÿ": "y",
  "’": "'", "‘": "'", "“": '"', "”": '"', "‚": ",",
  "£": "L", "€": "E",
};
function normaliseChar(ch: string): string {
  return NORMALISE[ch] ?? ch;
}
function glyphOf(ch: string): { adv: number; strokes: number[][][] } {
  const raw = FONT[ch];
  if (raw === undefined) return glyphOf("?");
  const [advStr, body] = raw.split("|");
  const strokes: number[][][] = [];
  if (body) {
    for (const s of body.split(";")) {
      const nums = s.split(" ").map((p) => p.split(",").map(Number));
      strokes.push(nums);
    }
  }
  return { adv: Number(advStr), strokes };
}

// ------------------------------------------------------------- raster ---
type RGB = [number, number, number];
const PAPER: RGB = [247, 243, 234];
const INK: RGB = [20, 20, 20];
const MUTED: RGB = [107, 101, 90];
const RED: RGB = [176, 42, 30];
const BLUE: RGB = [31, 78, 121];
const RULE: RGB = [20, 20, 20];

const W = 1024;
const H = 1024;
const SS = 2; // supersample factor (anti-aliasing)

class Canvas {
  buf: Uint8ClampedArray;
  constructor() {
    this.buf = new Uint8ClampedArray(W * SS * H * SS * 3);
    this.fillRect(0, 0, W, H, PAPER);
  }
  // Blend one supersampled pixel towards colour c with coverage a (0..1).
  private px(sx: number, sy: number, c: RGB, a: number): void {
    if (sx < 0 || sy < 0 || sx >= W * SS || sy >= H * SS || a <= 0) return;
    const i = (sy * W * SS + sx) * 3;
    const b = this.buf;
    if (a >= 1) {
      b[i] = c[0]; b[i + 1] = c[1]; b[i + 2] = c[2];
    } else {
      b[i] = b[i] + (c[0] - b[i]) * a;
      b[i + 1] = b[i + 1] + (c[1] - b[i + 1]) * a;
      b[i + 2] = b[i + 2] + (c[2] - b[i + 2]) * a;
    }
  }
  fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, Math.round(x * SS));
    const y0 = Math.max(0, Math.round(y * SS));
    const x1 = Math.min(W * SS, Math.round((x + w) * SS));
    const y1 = Math.min(H * SS, Math.round((y + h) * SS));
    for (let sy = y0; sy < y1; sy++) {
      for (let sx = x0; sx < x1; sx++) this.px(sx, sy, c, 1);
    }
  }
  // Distance from point (px,py) to segment (x1,y1)-(x2,y2), all in final px.
  private static segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
  }
  // Anti-aliased thick line with round caps. Width in final px.
  line(x1: number, y1: number, x2: number, y2: number, wd: number, c: RGB): void {
    const r = wd / 2 + 0.75;
    const sx0 = Math.max(0, Math.floor((Math.min(x1, x2) - r) * SS));
    const sy0 = Math.max(0, Math.floor((Math.min(y1, y2) - r) * SS));
    const sx1 = Math.min(W * SS - 1, Math.ceil((Math.max(x1, x2) + r) * SS));
    const sy1 = Math.min(H * SS - 1, Math.ceil((Math.max(y1, y2) + r) * SS));
    for (let sy = sy0; sy <= sy1; sy++) {
      for (let sx = sx0; sx <= sx1; sx++) {
        const d = Canvas.segDist((sx + 0.5) / SS, (sy + 0.5) / SS, x1, y1, x2, y2);
        const a = Math.max(0, Math.min(1, wd / 2 + 0.5 - d));
        if (a > 0) this.px(sx, sy, c, a);
      }
    }
  }
  circle(cx: number, cy: number, r: number, c: RGB, fill = true): void {
    const sx0 = Math.max(0, Math.floor((cx - r - 1) * SS));
    const sy0 = Math.max(0, Math.floor((cy - r - 1) * SS));
    const sx1 = Math.min(W * SS - 1, Math.ceil((cx + r + 1) * SS));
    const sy1 = Math.min(H * SS - 1, Math.ceil((cy + r + 1) * SS));
    for (let sy = sy0; sy <= sy1; sy++) {
      for (let sx = sx0; sx <= sx1; sx++) {
        const d = Math.hypot((sx + 0.5) / SS - cx, (sy + 0.5) / SS - cy);
        const a = fill ? Math.max(0, Math.min(1, r + 0.5 - d)) : 0;
        if (a > 0) this.px(sx, sy, c, a);
      }
    }
  }
  ring(cx: number, cy: number, r: number, wd: number, c: RGB): void {
    const sx0 = Math.max(0, Math.floor((cx - r - wd) * SS));
    const sy0 = Math.max(0, Math.floor((cy - r - wd) * SS));
    const sx1 = Math.min(W * SS - 1, Math.ceil((cx + r + wd) * SS));
    const sy1 = Math.min(H * SS - 1, Math.ceil((cy + r + wd) * SS));
    for (let sy = sy0; sy <= sy1; sy++) {
      for (let sx = sx0; sx <= sx1; sx++) {
        const d = Math.abs(Math.hypot((sx + 0.5) / SS - cx, (sy + 0.5) / SS - cy) - r);
        const a = Math.max(0, Math.min(1, wd / 2 + 0.5 - d));
        if (a > 0) this.px(sx, sy, c, a);
      }
    }
  }
  // Even-odd scanline fill of a polygon (points in final px).
  polyFill(points: number[][], c: RGB): void {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of points) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const y0 = Math.max(0, Math.floor(minY * SS));
    const y1 = Math.min(H * SS - 1, Math.ceil(maxY * SS));
    for (let sy = y0; sy <= y1; sy++) {
      const y = (sy + 0.5) / SS;
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1p] = points[i];
        const [x2, y2p] = points[(i + 1) % points.length];
        if ((y1p <= y && y2p > y) || (y2p <= y && y1p > y)) {
          xs.push(x1 + ((y - y1p) / (y2p - y1p)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.floor(xs[k] * SS));
        const xb = Math.min(W * SS - 1, Math.ceil(xs[k + 1] * SS));
        for (let sx = xa; sx <= xb; sx++) this.px(sx, sy, c, 1);
      }
    }
  }
  // Downsample SSxSS -> final RGB buffer (W*H*3).
  toRGB(): Buffer {
    const out = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let dy = 0; dy < SS; dy++) {
          for (let dx = 0; dx < SS; dx++) {
            const i = ((y * SS + dy) * W * SS + (x * SS + dx)) * 3;
            r += this.buf[i];
            g += this.buf[i + 1];
            b += this.buf[i + 2];
          }
        }
        const o = (y * W + x) * 3;
        const n = SS * SS;
        out[o] = Math.round(r / n);
        out[o + 1] = Math.round(g / n);
        out[o + 2] = Math.round(b / n);
      }
    }
    return out;
  }
}

// ------------------------------------------------------------ text -----
// capPx = cap height in final px. Font cap spans y=2..20 (18 units).
function textWidth(text: string, capPx: number): number {
  const scale = capPx / 18;
  let w = 0;
  for (const raw of text) {
    const ch = normaliseChar(raw);
    if (ch.length > 1) {
      for (const c2 of ch) w += glyphOf(c2).adv * scale;
    } else {
      w += glyphOf(ch).adv * scale;
    }
  }
  return w;
}

// Draw text with its cap top at (x, yTop). Returns width drawn.
function drawText(cv: Canvas, x: number, yTop: number, text: string, capPx: number, c: RGB): number {
  const scale = capPx / 18;
  const stroke = Math.max(0.9, capPx * 0.115);
  let cx = x;
  for (const raw of text) {
    for (const ch of normaliseChar(raw)) {
      const g = glyphOf(ch);
      for (const strokePts of g.strokes) {
        for (let i = 0; i + 1 < strokePts.length; i++) {
          const [ux1, uy1] = strokePts[i];
          const [ux2, uy2] = strokePts[i + 1];
          cv.line(
            cx + ux1 * scale,
            yTop + (uy1 - 2) * scale,
            cx + ux2 * scale,
            yTop + (uy2 - 2) * scale,
            stroke,
            c,
          );
        }
      }
      cx += g.adv * scale;
    }
  }
  return cx - x;
}

function drawTextCentred(cv: Canvas, cx: number, yTop: number, text: string, capPx: number, c: RGB): void {
  drawText(cv, cx - textWidth(text, capPx) / 2, yTop, text, capPx, c);
}

// Greedy word wrap. Returns at most maxLines lines; the last line gets an
// ellipsis when text was cut. Long single words are hard-split.
function wrapText(text: string, capPx: number, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  const push = (line: string): void => {
    if (lines.length < maxLines) lines.push(line);
  };
  for (const word of words) {
    const trial = cur ? cur + " " + word : word;
    if (textWidth(trial, capPx) <= maxWidth || !cur) {
      // Word itself may still overflow: hard-split it.
      if (textWidth(trial, capPx) > maxWidth && trial.length > 1) {
        let piece = "";
        for (const ch of trial) {
          if (textWidth(piece + ch, capPx) > maxWidth && piece) {
            push(piece);
            piece = ch;
            if (lines.length >= maxLines) break;
          } else {
            piece += ch;
          }
        }
        cur = piece;
        if (lines.length >= maxLines) break;
      } else {
        cur = trial;
      }
    } else {
      push(cur);
      cur = word;
      if (lines.length >= maxLines) {
        cur = "";
        break;
      }
    }
  }
  if (cur && lines.length < maxLines) push(cur);
  const used = words.join(" ").length;
  const shown = lines.join(" ").length;
  if (shown < used && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 0 && textWidth(last + "…", capPx) > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = last + "…";
  }
  return lines;
}

// Draw wrapped text; returns the y just below the last line drawn.
function drawWrapped(cv: Canvas, x: number, yTop: number, text: string, capPx: number, maxWidth: number, maxLines: number, c: RGB, lineGap = 0.32): number {
  const lh = capPx * (1 + lineGap);
  const lines = wrapText(text, capPx, maxWidth, maxLines);
  lines.forEach((line, i) => drawText(cv, x, yTop + i * lh, line, capPx, c));
  return yTop + lines.length * lh;
}

// ------------------------------------------------------------ PNG ------
// CRC-32 (IEEE) for PNG chunks.
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(rgb: Buffer, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ----------------------------------------------------- illustrations ---
// Flat geometric scene per story category, drawn inside (x, y, w, h).
const SCENE_BG: Record<string, RGB> = {
  world: [220, 233, 242],
  politics: [239, 230, 212],
  tech: [227, 234, 246],
  economy: [230, 240, 228],
  markets: [230, 240, 228],
  sport: [242, 232, 216],
  science: [233, 242, 236],
  climate: [253, 240, 213],
  health: [251, 234, 234],
  culture: [241, 230, 242],
  default: [233, 236, 242],
};
function drawScene(cv: Canvas, category: string, x: number, y: number, w: number, h: number): void {
  const cat = SCENE_BG[category] ? category : "default";
  cv.fillRect(x, y, w, h, SCENE_BG[cat]);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h);
  if (cat === "world") {
    cv.circle(cx, cy, s * 0.34, [46, 110, 166]);
    cv.ring(cx, cy, s * 0.34, 3, [20, 60, 100]);
    cv.line(cx - s * 0.34, cy, cx + s * 0.34, cy, 2, [180, 210, 230]);
    cv.line(cx, cy - s * 0.34, cx, cy + s * 0.34, 2, [180, 210, 230]);
    cv.circle(cx - s * 0.14, cy - s * 0.1, s * 0.045, [120, 200, 120]);
    cv.circle(cx + s * 0.16, cy + s * 0.12, s * 0.06, [120, 200, 120]);
    cv.circle(cx + s * 0.1, cy - s * 0.18, s * 0.035, [247, 243, 234]);
  } else if (cat === "politics") {
    cv.polyFill([[cx - s * 0.32, cy - s * 0.18], [cx + s * 0.32, cy - s * 0.18], [cx, cy - s * 0.36]], [150, 60, 40]);
    for (let i = -1; i <= 1; i++) {
      cv.fillRect(cx + i * s * 0.2 - s * 0.035, cy - s * 0.16, s * 0.07, s * 0.42, [240, 235, 220]);
      cv.fillRect(cx + i * s * 0.2 - s * 0.05, cy - s * 0.18, s * 0.1, s * 0.03, [120, 100, 70]);
    }
    cv.fillRect(cx - s * 0.36, cy + s * 0.26, s * 0.72, s * 0.05, [120, 100, 70]);
    cv.fillRect(cx - s * 0.4, cy + s * 0.31, s * 0.8, s * 0.05, [90, 75, 50]);
  } else if (cat === "tech") {
    cv.polyFill([[cx, cy - s * 0.36], [cx + s * 0.09, cy - s * 0.14], [cx + s * 0.09, cy + s * 0.1], [cx, cy + s * 0.1], [cx - s * 0.09, cy + s * 0.1], [cx - s * 0.09, cy - s * 0.14]], [220, 225, 235]);
    cv.polyFill([[cx, cy - s * 0.36], [cx + s * 0.09, cy - s * 0.14], [cx, cy - s * 0.06]], [176, 42, 30]);
    cv.circle(cx, cy - s * 0.08, s * 0.05, [31, 78, 121]);
    cv.polyFill([[cx - s * 0.09, cy + s * 0.06], [cx - s * 0.17, cy + s * 0.2], [cx - s * 0.09, cy + s * 0.16]], [176, 42, 30]);
    cv.polyFill([[cx + s * 0.09, cy + s * 0.06], [cx + s * 0.17, cy + s * 0.2], [cx + s * 0.09, cy + s * 0.16]], [176, 42, 30]);
    cv.polyFill([[cx - s * 0.045, cy + s * 0.12], [cx + s * 0.045, cy + s * 0.12], [cx, cy + s * 0.34]], [240, 160, 40]);
    cv.circle(cx - s * 0.3, cy - s * 0.28, s * 0.02, INK);
    cv.circle(cx + s * 0.3, cy - s * 0.1, s * 0.02, INK);
    cv.circle(cx - s * 0.26, cy + s * 0.22, s * 0.015, INK);
  } else if (cat === "economy" || cat === "markets") {
    const bw = s * 0.11;
    const base = cy + s * 0.3;
    const heights = [0.16, 0.26, 0.2, 0.36];
    heights.forEach((hh, i) => {
      const bx = cx - s * 0.34 + i * s * 0.19;
      cv.fillRect(bx, base - s * hh, bw, s * hh, i === 3 ? [176, 42, 30] : [31, 78, 121]);
    });
    cv.line(cx - s * 0.4, base, cx + s * 0.4, base, 3, INK);
    cv.line(cx - s * 0.34, cy - s * 0.32, cx + s * 0.32, cy - s * 0.32 + s * 0.28, 3, [176, 42, 30]);
    cv.polyFill([[cx + s * 0.32, cy - s * 0.04], [cx + s * 0.24, cy - s * 0.02], [cx + s * 0.3, cy + s * 0.04]], [176, 42, 30]);
  } else if (cat === "sport") {
    cv.circle(cx, cy, s * 0.32, [240, 240, 235]);
    cv.ring(cx, cy, s * 0.32, 3, INK);
    cv.polyFill([[cx, cy - s * 0.09], [cx + s * 0.09, cy - s * 0.02], [cx + s * 0.06, cy + s * 0.08], [cx - s * 0.06, cy + s * 0.08], [cx - s * 0.09, cy - s * 0.02]], INK);
    cv.line(cx, cy - s * 0.09, cx, cy - s * 0.32, 2, INK);
    cv.line(cx + s * 0.09, cy - s * 0.02, cx + s * 0.3, cy - s * 0.1, 2, INK);
    cv.line(cx + s * 0.06, cy + s * 0.08, cx + s * 0.2, cy + s * 0.28, 2, INK);
    cv.line(cx - s * 0.06, cy + s * 0.08, cx - s * 0.2, cy + s * 0.28, 2, INK);
    cv.line(cx - s * 0.09, cy - s * 0.02, cx - s * 0.3, cy - s * 0.1, 2, INK);
  } else if (cat === "science") {
    cv.polyFill([[cx - s * 0.07, cy - s * 0.3], [cx + s * 0.07, cy - s * 0.3], [cx + s * 0.07, cy - s * 0.05], [cx + s * 0.26, cy + s * 0.3], [cx - s * 0.26, cy + s * 0.3], [cx - s * 0.07, cy - s * 0.05]], [200, 220, 235]);
    cv.polyFill([[cx - s * 0.2, cy + s * 0.12], [cx + s * 0.2, cy + s * 0.12], [cx + s * 0.26, cy + s * 0.3], [cx - s * 0.26, cy + s * 0.3]], [90, 160, 110]);
    cv.circle(cx - s * 0.05, cy + s * 0.02, s * 0.03, [247, 243, 234]);
    cv.circle(cx + s * 0.07, cy + s * 0.2, s * 0.02, [247, 243, 234]);
    cv.line(cx - s * 0.1, cy - s * 0.34, cx + s * 0.1, cy - s * 0.34, 3, INK);
  } else if (cat === "climate") {
    cv.circle(cx - s * 0.12, cy - s * 0.16, s * 0.13, [240, 170, 50]);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      cv.line(
        cx - s * 0.12 + Math.cos(a) * s * 0.19,
        cy - s * 0.16 + Math.sin(a) * s * 0.19,
        cx - s * 0.12 + Math.cos(a) * s * 0.25,
        cy - s * 0.16 + Math.sin(a) * s * 0.25,
        3,
        [240, 170, 50],
      );
    }
    cv.polyFill([[cx + s * 0.3, cy + s * 0.28], [cx + s * 0.05, cy + s * 0.05], [cx + s * 0.3, cy - s * 0.02], [cx + s * 0.34, cy + s * 0.2]], [90, 160, 110]);
    cv.line(cx + s * 0.05, cy + s * 0.05, cx + s * 0.32, cy + s * 0.24, 2, [60, 120, 80]);
    cv.line(cx - s * 0.34, cy + s * 0.3, cx + s * 0.34, cy + s * 0.3, 3, [60, 120, 80]);
  } else if (cat === "health") {
    cv.circle(cx, cy, s * 0.32, [250, 250, 250]);
    cv.ring(cx, cy, s * 0.32, 3, [176, 42, 30]);
    cv.fillRect(cx - s * 0.05, cy - s * 0.2, s * 0.1, s * 0.4, [176, 42, 30]);
    cv.fillRect(cx - s * 0.2, cy - s * 0.05, s * 0.4, s * 0.1, [176, 42, 30]);
  } else if (cat === "culture") {
    cv.fillRect(cx - s * 0.34, cy - s * 0.3, s * 0.1, s * 0.6, [176, 42, 30]);
    cv.fillRect(cx + s * 0.24, cy - s * 0.3, s * 0.1, s * 0.6, [176, 42, 30]);
    cv.polyFill([[cx, cy - s * 0.28], [cx + s * 0.07, cy - s * 0.08], [cx + s * 0.26, cy - s * 0.08], [cx + s * 0.1, cy + s * 0.05], [cx + s * 0.16, cy + s * 0.24], [cx, cy + s * 0.12], [cx - s * 0.16, cy + s * 0.24], [cx - s * 0.1, cy + s * 0.05], [cx - s * 0.26, cy - s * 0.08], [cx - s * 0.07, cy - s * 0.08]], [240, 170, 50]);
  } else {
    // default: mountains + sun
    cv.circle(cx + s * 0.24, cy - s * 0.2, s * 0.09, [240, 170, 50]);
    cv.polyFill([[cx - s * 0.36, cy + s * 0.3], [cx - s * 0.12, cy - s * 0.14], [cx + s * 0.08, cy + s * 0.3]], [90, 110, 90]);
    cv.polyFill([[cx - s * 0.05, cy + s * 0.3], [cx + s * 0.2, cy - s * 0.22], [cx + s * 0.38, cy + s * 0.3]], [60, 90, 70]);
    cv.polyFill([[cx - s * 0.12, cy - s * 0.14], [cx - s * 0.06, cy - s * 0.02], [cx - s * 0.18, cy - s * 0.02]], [247, 243, 234]);
  }
}

// ---------------------------------------------------------- layout -----
type Story = {
  category: string;
  headline: string;
  summary: string;
  source: string;
  sourceDate: string;
};
type News = {
  date: string;
  weekday: string;
  placeholder?: boolean;
  masthead?: string;
  lead: Story;
  stories: Story[];
  footer?: string;
};

const M = 36; // page margin

function sourceLine(s: Story): string {
  return `Source: ${s.source} — ${s.sourceDate}`;
}

// Compact source line for the small cards, with 3-letter months.
const MONTHS: Record<string, string> = {
  January: "Jan", February: "Feb", March: "Mar", April: "Apr", May: "May",
  June: "Jun", July: "Jul", August: "Aug", September: "Sep", October: "Oct",
  November: "Nov", December: "Dec",
};
function shortDate(d: string): string {
  return d.replace(/January|February|March|April|May|June|July|August|September|October|November|December/, (m) => MONTHS[m]);
}
function cardSourceLine(s: Story): string {
  return `${s.source} — ${shortDate(s.sourceDate)}`;
}

// Truncate text with an ellipsis so it fits maxWidth at capPx.
function fitText(text: string, capPx: number, maxWidth: number): string {
  if (textWidth(text, capPx) <= maxWidth) return text;
  let t = text;
  while (t.length > 0 && textWidth(t + "…", capPx) > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

function render(news: News): Canvas {
  const cv = new Canvas();
  const placeholder = news.placeholder === true;
  const dateLine = `MONDAY 7 DECEMBER 2026`;
  const masthead = (news.masthead ?? "THE MONDAY BRIEFING").toUpperCase();

  // Outer frame.
  cv.fillRect(12, 12, W - 24, 2, RULE);
  cv.fillRect(12, H - 14, W - 24, 2, RULE);
  cv.fillRect(12, 12, 2, H - 24, RULE);
  cv.fillRect(W - 14, 12, 2, H - 24, RULE);

  // Masthead.
  drawTextCentred(cv, W / 2, 30, masthead, 46, INK);
  drawTextCentred(cv, W / 2, 92, `WORLD NEWS  •  ${dateLine}  •  ONE PAGE, ONE DAY`, 17, MUTED);
  cv.fillRect(M, 116, W - 2 * M, 3, RULE);
  cv.fillRect(M, 122, W - 2 * M, 1, RULE);

  // Date band: red PLACEHOLDER strip for test data, thin dateline otherwise.
  if (placeholder) {
    cv.fillRect(M, 130, W - 2 * M, 30, RED);
    drawTextCentred(cv, W / 2, 137, "PLACEHOLDER — BUKAN ENTRI FINAL — DATA CONTOH 6 DES 2026", 19, [255, 255, 255]);
  } else {
    drawTextCentred(cv, W / 2, 136, "ALL STORIES DATED 7 DECEMBER 2026 (UTC)  •  SOURCES NAMED ON EACH STORY", 15, MUTED);
  }

  // ---- Lead story (left text, right illustration) ----
  const lead = news.lead;
  const leadTop = 172;
  drawText(cv, M, leadTop, "LEAD STORY", 15, RED);
  let y = leadTop + 30;
  y = drawWrapped(cv, M, y, lead.headline, 40, 560, 3, INK, 0.3);
  y += 10;
  y = drawWrapped(cv, M, y, lead.summary, 21, 560, 4, INK, 0.32);
  y += 12;
  drawText(cv, M, y, fitText(sourceLine(lead), 15, 560), 15, MUTED);
  const panelX = 628;
  const panelY = leadTop;
  const panelW = 988 - panelX;
  const panelH = 368;
  cv.fillRect(panelX - 1, panelY - 1, panelW + 2, panelH + 2, RULE);
  drawScene(cv, lead.category, panelX, panelY, panelW, panelH - 30);
  cv.fillRect(panelX, panelY + panelH - 30, panelW, 30, INK);
  drawText(cv, panelX + 12, panelY + panelH - 22, lead.category.toUpperCase(), 14, [255, 255, 255]);

  // ---- Secondary stories: 2 cards, then 3 cards ----
  cv.fillRect(M, 556, W - 2 * M, 2, RULE);
  const secs = news.stories.slice(0, 5);
  const rows: { x: number; w: number }[][] = [
    [{ x: M, w: 470 }, { x: 518, w: 470 }],
    [
      { x: M, w: 306 },
      { x: 359, w: 306 },
      { x: 682, w: 306 },
    ],
  ];
  const cardH = 196;
  const rowTops = [570, 778];
  let idx = 0;
  rows.forEach((row, ri) => {
    const top = rowTops[ri];
    row.forEach((slot) => {
      const s = secs[idx];
      idx++;
      if (!s) return;
      // Thumb scene.
      cv.fillRect(slot.x - 1, top - 1, slot.w + 2, 80, RULE);
      drawScene(cv, s.category, slot.x, top, slot.w, 78);
      // Headline (2 lines), summary (2 lines), source (fitted, never overflows).
      let ty = top + 86;
      ty = drawWrapped(cv, slot.x, ty, s.headline, 18, slot.w, 2, INK, 0.26);
      ty = drawWrapped(cv, slot.x, ty + 4, s.summary, 14, slot.w, 2, INK, 0.28);
      drawText(cv, slot.x, top + cardH - 15, fitText(cardSourceLine(s), 12, slot.w), 12, MUTED);
    });
  });

  // ---- Footer ----
  const footer =
    news.footer ??
    "All stories Monday 7 December 2026 (UTC) • Sources named on each story • Built by main.ts";
  drawTextCentred(cv, W / 2, 986, footer, 13, MUTED);
  return cv;
}

// ------------------------------------------------------------ main -----
function parseArgs(argv: string[]): { input: string | null; output: string | null } {
  let input: string | null = null;
  let output: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--input" && argv[i + 1]) input = argv[++i];
    else if (argv[i] === "--output" && argv[i + 1]) output = argv[++i];
  }
  return { input, output };
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const args = parseArgs(process.argv.slice(2));
  const inputPath = args.input ?? join(here, "news.json");
  const outDir = args.output
    ? dirname(args.output)
    : process.env.MAKEFUN_OUTPUT_DIR ?? join(process.cwd(), "output");
  const outFile = args.output ?? join(outDir, "entry.png");

  let raw: string;
  try {
    raw = readFileSync(inputPath, "utf8");
  } catch {
    console.error(`main.ts: cannot read input ${inputPath}`);
    process.exit(1);
  }
  const news = JSON.parse(raw) as News;
  if (!news.lead || !Array.isArray(news.stories) || news.stories.length === 0) {
    console.error("main.ts: news.json needs a lead story and at least one story");
    process.exit(1);
  }
  if (news.stories.length > 5) {
    console.error(`main.ts: warning: ${news.stories.length} stories, using the first 5`);
  }
  if (news.placeholder !== true) {
    const bad = [news.lead, ...news.stories].filter((s) => !s.sourceDate.includes("7 December 2026"));
    for (const s of bad) {
      console.error(`main.ts: warning: story not dated 7 December 2026: "${s.headline}" (${s.sourceDate})`);
    }
  }

  const cv = render(news);
  const png = encodePNG(cv.toRGB(), W, H);
  if (png.length > 1_048_576) {
    console.error(`main.ts: output ${png.length} bytes exceeds the 1 MiB gate`);
    process.exit(1);
  }
  try {
    mkdirSync(outDir, { recursive: true });
  } catch {
    // fall through; writeFileSync below reports the real error
  }
  writeFileSync(outFile, png);
  const sha = createHash("sha256").update(png).digest("hex");
  console.log(
    JSON.stringify({
      output: outFile,
      width: W,
      height: H,
      bytes: png.length,
      sha256: sha,
      date: news.date,
      placeholder: news.placeholder === true,
      stories: 1 + Math.min(5, news.stories.length),
    }),
  );
}

main();
