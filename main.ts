// World's Worst Alarm Clock: Wake the Cat — v3.
//
// Procedurally rasterizes a flat cartoon scene at 2x supersampling
// and downsamples to a 1024x1024 PNG: a desperate red alarm clock
// leaning in with a megaphone, bells flying, shouting sound arcs at
// a huge orange cat fast asleep and completely unbothered on a bed.
// No text anywhere: sleep is drawn as bubbles, clock face uses dots.
// Node standard library only (node:zlib / node:fs / node:path).
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const OUT = 1024;
const SS = 2;
const W = OUT * SS;
const H = OUT * SS;
const buf = new Uint8ClampedArray(W * H * 4);

type Pt = [number, number];

function hex(c: string): [number, number, number] {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function blend(x: number, y: number, rgb: [number, number, number], a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  if (a >= 1) {
    buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2]; buf[i + 3] = 255;
  } else {
    buf[i] = buf[i] + (rgb[0] - buf[i]) * a;
    buf[i + 1] = buf[i + 1] + (rgb[1] - buf[i + 1]) * a;
    buf[i + 2] = buf[i + 2] + (rgb[2] - buf[i + 2]) * a;
    buf[i + 3] = 255;
  }
}

function fillRect(x0: number, y0: number, x1: number, y1: number, color: string, alpha = 1) {
  const rgb = hex(color);
  const xa = Math.max(0, Math.floor(x0 * SS)), xb = Math.min(W - 1, Math.ceil(x1 * SS));
  const ya = Math.max(0, Math.floor(y0 * SS)), yb = Math.min(H - 1, Math.ceil(y1 * SS));
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) blend(x, y, rgb, alpha);
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, color: string, alpha = 1, rot = 0) {
  const rgb = hex(color);
  const R = Math.max(rx, ry) + 2;
  const xa = Math.max(0, Math.floor((cx - R) * SS)), xb = Math.min(W - 1, Math.ceil((cx + R) * SS));
  const ya = Math.max(0, Math.floor((cy - R) * SS)), yb = Math.min(H - 1, Math.ceil((cy + R) * SS));
  const cos = Math.cos(rot), sin = Math.sin(rot);
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) blend(x, y, rgb, alpha);
    }
  }
}

function fillRoundRect(x: number, y: number, w: number, h: number, r: number, color: string, alpha = 1) {
  const rgb = hex(color);
  const xa = Math.max(0, Math.floor(x * SS)), xb = Math.min(W - 1, Math.ceil((x + w) * SS));
  const ya = Math.max(0, Math.floor(y * SS)), yb = Math.min(H - 1, Math.ceil((y + h) * SS));
  for (let py = ya; py <= yb; py++) {
    for (let px = xa; px <= xb; px++) {
      const gx = px / SS, gy = py / SS;
      const qx = Math.max(x + r - gx, 0, gx - (x + w - r));
      const qy = Math.max(y + r - gy, 0, gy - (y + h - r));
      if (qx * qx + qy * qy <= r * r || (gx >= x && gx <= x + w && gy >= y && gy <= y + h && (qx === 0 || qy === 0))) {
        blend(px, py, rgb, alpha);
      }
    }
  }
}

function fillPoly(pts: Pt[], color: string, alpha = 1) {
  const rgb = hex(color);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const xa = Math.max(0, Math.floor(minX * SS)), xb = Math.min(W - 1, Math.ceil(maxX * SS));
  const ya = Math.max(0, Math.floor(minY * SS)), yb = Math.min(H - 1, Math.ceil(maxY * SS));
  const n = pts.length;
  for (let py = ya; py <= yb; py++) {
    const gy = (py + 0.5) / SS;
    for (let px = xa; px <= xb; px++) {
      const gx = (px + 0.5) / SS;
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > gy) !== (yj > gy) && gx < ((xj - xi) * (gy - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) blend(px, py, rgb, alpha);
    }
  }
}

function strokeSeg(x0: number, y0: number, x1: number, y1: number, wdt: number, rgb: [number, number, number], alpha = 1) {
  const pad = wdt / 2 + 2;
  const xa = Math.max(0, Math.floor((Math.min(x0, x1) - pad) * SS));
  const xb = Math.min(W - 1, Math.ceil((Math.max(x0, x1) + pad) * SS));
  const ya = Math.max(0, Math.floor((Math.min(y0, y1) - pad) * SS));
  const yb = Math.min(H - 1, Math.ceil((Math.max(y0, y1) + pad) * SS));
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  for (let py = ya; py <= yb; py++) {
    for (let px = xa; px <= xb; px++) {
      const gx = (px + 0.5) / SS, gy = (py + 0.5) / SS;
      let t = ((gx - x0) * dx + (gy - y0) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = gx - (x0 + t * dx), ey = gy - (y0 + t * dy);
      if (ex * ex + ey * ey <= (wdt / 2) * (wdt / 2)) blend(px, py, rgb, alpha);
    }
  }
}

function strokePath(pts: Pt[], wdt: number, color: string, alpha = 1, closed = false) {
  const rgb = hex(color);
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    strokeSeg(a[0], a[1], b[0], b[1], wdt, rgb, alpha);
  }
}

function ellipsePts(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 48): Pt[] {
  const pts: Pt[] = [];
  const cos = Math.cos(rot), sin = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const ex = Math.cos(t) * rx, ey = Math.sin(t) * ry;
    pts.push([cx + ex * cos - ey * sin, cy + ex * sin + ey * cos]);
  }
  return pts;
}

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 20): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

// --- palette ---
const INK = "#2B1A12";
const WALL = "#F7D9A8";
const WALL_LO = "#F0C184";
const FLOOR = "#B97A4A";
const FLOOR_DK = "#9C6238";
const RUG = "#7A4A8C";
const RUG_IN = "#9A6AB0";
const CLOCK_RED = "#E63B2E";
const CLOCK_DK = "#B82518";
const CLOCK_LT = "#FF7A66";
const FACE = "#FFF6E0";
const METAL = "#FFC93F";
const CAT = "#F28C28";
const CAT_DK = "#D96F14";
const CAT_LT = "#FFB85C";
const CREAM = "#FFE8C2";
const PINK = "#F49AB0";
const BED = "#3FA7A0";
const BED_DK = "#2A7F79";
const PILLOW = "#FFF1F5";
const BLANKET = "#F2C14E";

function arc(cx: number, cy: number, r: number, a0: number, a1: number, wdt: number, color: string, alpha = 1) {
  const pts: Pt[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  strokePath(pts, wdt, color, alpha);
}

function scene() {
  // wall + floor
  fillRect(0, 0, 1024, 740, WALL);
  fillRect(0, 560, 1024, 740, WALL_LO, 0.5);
  fillRect(0, 740, 1024, 1024, FLOOR);
  for (let i = 0; i < 5; i++) {
    const y = 780 + i * 52;
    strokePath([[0, y], [1024, y]], 4, FLOOR_DK, 0.65);
  }
  fillRect(0, 712, 1024, 742, "#FFF3D6");
  strokePath([[0, 712], [1024, 712]], 5, INK, 0.8);
  // window with moon (no text) top-left
  fillRoundRect(60, 70, 220, 220, 16, "#8A5A33");
  fillRoundRect(74, 84, 192, 192, 10, "#2E4A7A");
  fillEllipse(150, 150, 42, 42, "#FFE9A8");
  fillEllipse(170, 138, 36, 36, "#2E4A7A");
  fillEllipse(220, 200, 6, 6, "#FFFFFF");
  fillEllipse(110, 220, 5, 5, "#FFFFFF");
  fillEllipse(240, 120, 5, 5, "#FFFFFF");
  strokePath([[170, 84], [170, 276]], 8, "#8A5A33");
  strokePath([[74, 180], [266, 180]], 8, "#8A5A33");

  // rug
  fillEllipse(540, 880, 470, 120, INK);
  fillEllipse(540, 876, 458, 112, RUG);
  fillEllipse(540, 876, 350, 78, RUG_IN);

  // ---- bed (right, cat sprawled on it) ----
  // shadow
  fillEllipse(700, 830, 330, 70, "#000000", 0.16);
  // headboard
  fillRoundRect(430, 300, 560, 260, 40, "#8A5A33");
  fillRoundRect(444, 314, 532, 232, 32, "#A06A3B");
  for (let i = 0; i < 5; i++) {
    const x = 480 + i * 110;
    fillEllipse(x, 430, 26, 26, "#8A5A33");
  }
  // mattress + blanket
  fillRoundRect(410, 640, 590, 180, 36, INK);
  fillRoundRect(418, 648, 574, 164, 30, BED);
  fillRoundRect(418, 648, 574, 60, 30, "#5FC4BB", 0.9);
  // pillow (left end of bed, white band peeking out behind the cat head)
  fillRoundRect(418, 522, 330, 168, 54, INK);
  fillRoundRect(428, 532, 310, 148, 48, PILLOW);
  fillRoundRect(428, 532, 310, 48, 32, "#FFFFFF", 0.95);
  fillRoundRect(428, 632, 310, 48, 32, "#F6D9E4", 0.8);
  // blanket folded at foot
  fillRoundRect(820, 620, 180, 200, 30, INK);
  fillRoundRect(828, 628, 164, 184, 26, BLANKET);
  strokePath([[828, 690], [992, 690]], 6, INK, 0.7);
  strokePath([[828, 750], [992, 750]], 6, INK, 0.7);

  // ---- CAT (big, center-right, fast asleep) ----
  const catCx = 720, catCy = 640;
  // (tail is drawn later, after the body, so its curl sits outside the silhouette)
  // body: huge flopped loaf
  fillEllipse(catCx, catCy + 30, 270, 150, INK);
  fillEllipse(catCx, catCy + 24, 260, 142, CAT);
  // belly lighter patch
  fillEllipse(catCx + 20, catCy + 90, 180, 80, CAT_LT, 0.8);
  // body stripes (short curved marks hugging the back, organic not dashes)
  for (const [sx, sy] of [[640, 548], [730, 535], [820, 548]] as [number, number][]) {
    const spts: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      spts.push([sx - 22 + t * 44, sy + Math.sin(t * Math.PI) * 10 - t * 6]);
    }
    strokePath(spts, 11, CAT_DK);
  }
  // hind leg sprawled
  fillEllipse(880, 730, 90, 55, CAT);
  strokePath(ellipsePts(880, 730, 90, 55), 7, INK, 1, true);
  fillEllipse(940, 745, 42, 28, CREAM);
  strokePath(ellipsePts(940, 745, 42, 28), 6, INK, 1, true);
  // tail: thick curl rising OUTSIDE the right silhouette, tip drooping over the back
  const tail: Pt[] = [
    ...cubic([930, 700], [1000, 640], [1010, 560], [955, 540], 14),
    ...cubic([955, 540], [915, 528], [905, 560], [925, 595], 10),
    ...cubic([925, 595], [940, 630], [930, 670], [930, 700], 10),
  ];
  fillPoly(tail, CAT);
  strokePath(tail, 8, INK, 1, true);
  // tail stripe bands across the curl
  strokePath(cubic([975, 600], [995, 615], [1000, 640], [995, 665], 10), 11, CAT_DK);
  strokePath(cubic([945, 545], [970, 560], [980, 580], [975, 600], 10), 11, CAT_DK);
  // front paw draped over face/ear (covering one ear — unbothered)
  fillRoundRect(545, 600, 120, 46, 22, CAT);
  strokePath([[545, 600], [545, 646]], 6, INK);
  // head resting on pillow, tilted
  const hx = 600, hy = 590;
  // ears (triangles, one flopped)
  fillPoly([[hx - 120, hy - 60], [hx - 110, hy - 150], [hx - 30, hy - 105]], CAT_DK);
  strokePath([[hx - 120, hy - 60], [hx - 110, hy - 150], [hx - 30, hy - 105]], 7, INK, 1, true);
  fillPoly([[hx - 105, hy - 80], [hx - 100, hy - 128], [hx - 55, hy - 102]], PINK);
  // flopped right ear (folded down)
  fillPoly([[hx + 60, hy - 105], [hx + 140, hy - 110], [hx + 125, hy - 30]], CAT_DK);
  strokePath([[hx + 60, hy - 105], [hx + 140, hy - 110], [hx + 125, hy - 30]], 7, INK, 1, true);
  // head round
  fillEllipse(hx, hy, 150, 125, INK);
  fillEllipse(hx, hy, 142, 118, CAT);
  // forehead marks: two short angled tuft strokes (kept irregular, not letter-like)
  strokePath(cubic([hx - 34, hy - 98], [hx - 28, hy - 82], [hx - 24, hy - 72], [hx - 18, hy - 64], 8), 9, CAT_DK);
  strokePath(cubic([hx + 30, hy - 100], [hx + 36, hy - 84], [hx + 40, hy - 74], [hx + 46, hy - 66], 8), 9, CAT_DK);
  // closed eyes: downward curved lids (happy sleep)
  arc(hx - 52, hy - 12, 26, Math.PI * 0.15, Math.PI * 0.85, 8, INK);
  arc(hx + 52, hy - 12, 26, Math.PI * 0.15, Math.PI * 0.85, 8, INK);
  // eyelashes tiny
  strokeSeg(hx - 78, hy - 2, hx - 88, hy + 8, 5, INK);
  strokeSeg(hx + 78, hy - 2, hx + 88, hy + 8, 5, INK);
  // muzzle cream
  fillEllipse(hx, hy + 52, 72, 52, CREAM);
  strokePath(ellipsePts(hx, hy + 52, 72, 52), 6, INK, 1, true);
  // nose (small pink triangle-ish)
  fillPoly([[hx - 16, hy + 28], [hx + 16, hy + 28], [hx, hy + 48]], PINK);
  strokePath([[hx - 16, hy + 28], [hx + 16, hy + 28], [hx, hy + 48]], 5, INK, 1, true);
  // mouth: tiny w sleepy smile
  strokePath(cubic([hx, hy + 48], [hx - 2, hy + 60], [hx - 18, hy + 64], [hx - 30, hy + 58], 10), 5, INK);
  strokePath(cubic([hx, hy + 48], [hx + 2, hy + 60], [hx + 18, hy + 64], [hx + 30, hy + 58], 10), 5, INK);
  // whiskers (long, drooping sleepy)
  for (const s of [-1, 1]) {
    strokePath([[hx + s * 70, hy + 30], [hx + s * 140, hy + 22]], 5, INK, 0.85);
    strokePath([[hx + s * 72, hy + 48], [hx + s * 145, hy + 52]], 5, INK, 0.85);
    strokePath([[hx + s * 70, hy + 64], [hx + s * 135, hy + 82]], 5, INK, 0.85);
  }
  // cheek blush
  fillEllipse(hx - 88, hy + 38, 20, 13, PINK, 0.7);
  fillEllipse(hx + 88, hy + 38, 20, 13, PINK, 0.7);
  // sleep bubbles: circles ascending from head (NOT letterforms)
  const bubbles: [number, number, number][] = [
    [700, 470, 16], [730, 430, 22], [765, 385, 30], [805, 335, 40],
  ];
  for (const [bx, by, br] of bubbles) {
    fillEllipse(bx, by, br, br, "#FFFFFF", 0.9);
    strokePath(ellipsePts(bx, by, br, br), 5, INK, 1, true);
    fillEllipse(bx - br * 0.3, by - br * 0.3, br * 0.28, br * 0.18, "#FFFFFF");
  }
  // drool bubble at mouth corner (comedy: deep sleep)
  fillEllipse(hx + 34, hy + 66, 14, 14, "#BFE8FF", 0.9);
  strokePath(ellipsePts(hx + 34, hy + 66, 14, 14), 4, INK, 0.8, true);

  // ---- ALARM CLOCK (left, desperate) ----
  const ccx = 238, ccy = 560;
  // shadow
  fillEllipse(ccx, 810, 150, 34, "#000000", 0.18);
  // legs (thin, splayed, straining)
  strokePath([[ccx - 60, ccy + 130], [ccx - 110, 810]], 16, INK);
  strokePath([[ccx + 60, ccy + 130], [ccx + 110, 810]], 16, INK);
  fillEllipse(ccx - 118, 814, 28, 14, METAL);
  strokePath(ellipsePts(ccx - 118, 814, 28, 14), 5, INK, 1, true);
  fillEllipse(ccx + 118, 814, 28, 14, METAL);
  strokePath(ellipsePts(ccx + 118, 814, 28, 14), 5, INK, 1, true);
  // left arm flailing up, mitten hand open (desperate waving)
  strokePath([[ccx - 120, ccy + 10], [ccx - 180, ccy - 65]], 18, INK);
  fillEllipse(ccx - 192, ccy - 82, 26, 30, CLOCK_LT, 1, 0.4);
  strokePath(ellipsePts(ccx - 192, ccy - 82, 26, 30, 0.4), 6, INK, 1, true);
  strokeSeg(ccx - 205, ccy - 105, ccx - 215, ccy - 125, 7, INK);
  strokeSeg(ccx - 192, ccy - 110, ccx - 195, ccy - 132, 7, INK);
  strokeSeg(ccx - 178, ccy - 105, ccx - 172, ccy - 125, 7, INK);
  // bells on top: domed bells with a lip band (one flying off!)
  function bell(bx: number, by: number, tilt: number) {
    const pts = ellipsePts(bx, by, 54, 48, tilt, 40);
    // dome
    fillPoly(pts, METAL);
    strokePath(pts, 7, INK, 1, true);
    // lip band across the bottom third
    const lip: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / 10);
      lip.push([bx + Math.cos(a) * 54, by + Math.sin(a) * 40]);
    }
    strokePath(lip, 8, CLOCK_DK);
    // highlight blob
    fillEllipse(bx - 18, by - 18, 16, 10, "#FFE08A", 0.95, tilt);
    // knob on top
    fillEllipse(bx, by - 50, 13, 11, CLOCK_DK);
    strokePath(ellipsePts(bx, by - 50, 13, 11), 5, INK, 1, true);
  }
  // attached left bell on its stem
  strokeSeg(ccx - 75, ccy - 120, ccx - 105, ccy - 165, 12, INK);
  bell(ccx - 115, ccy - 195, -0.25);
  // right bell flying off with motion lines (tilted, clearly detached)
  bell(ccx + 175, ccy - 235, 0.5);
  strokePath([[ccx + 125, ccy - 205], [ccx + 75, ccy - 175]], 6, INK, 0.85);
  strokePath([[ccx + 135, ccy - 235], [ccx + 85, ccy - 220]], 6, INK, 0.85);
  strokePath([[ccx + 130, ccy - 265], [ccx + 80, ccy - 260]], 6, INK, 0.85);
  // hammer between bells, flung sideways
  strokeSeg(ccx + 20, ccy - 145, ccx + 85, ccy - 200, 10, INK);
  fillEllipse(ccx + 95, ccy - 208, 17, 17, INK);
  // body: round clock, leaning right (tilt via offset face)
  fillEllipse(ccx, ccy, 155, 150, INK);
  fillEllipse(ccx, ccy, 145, 140, CLOCK_RED);
  fillEllipse(ccx - 40, ccy - 50, 70, 45, CLOCK_LT, 0.8);
  // face
  fillEllipse(ccx + 12, ccy, 108, 103, INK);
  fillEllipse(ccx + 12, ccy, 100, 96, FACE);
  // tick dots (no numerals)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const tx = ccx + 12 + Math.cos(a) * 78;
    const ty = ccy + Math.sin(a) * 74;
    fillEllipse(tx, ty, i % 3 === 0 ? 9 : 6, i % 3 === 0 ? 9 : 6, INK);
  }
  // hands: pointing wildly (7 and 2-ish, no numbers)
  strokeSeg(ccx + 12, ccy, ccx + 12 - 45, ccy + 38, 10, INK);
  strokeSeg(ccx + 12, ccy, ccx + 12 + 52, ccy - 40, 10, INK);
  fillEllipse(ccx + 12, ccy, 12, 12, CLOCK_DK);
  strokePath(ellipsePts(ccx + 12, ccy, 12, 12), 4, INK, 1, true);
  // clock face eyes? No — face is dial. Desperate expression: sweat drops + gritted mouth on body below face? Put expression on lower body rim: open shouting mouth is megaphone instead. Add strain lines.
  // sweat drops flying off clock (big teardrops so they read at thumbnail size)
  const sweats: [number, number][] = [[ccx - 158, ccy - 95], [ccx - 175, ccy - 25], [ccx + 148, ccy - 120], [ccx + 165, ccy - 40]];
  for (const [sx, sy] of sweats) {
    // round-bottom teardrop: pointed top, bulbous bottom
    fillEllipse(sx, sy + 4, 17, 16, "#7AD0FF");
    fillPoly([[sx - 13, sy - 2], [sx, sy - 32], [sx + 13, sy - 2]], "#7AD0FF");
    strokePath(ellipsePts(sx, sy + 4, 17, 16), 5, INK, 1, true);
    strokeSeg(sx - 13, sy - 2, sx, sy - 32, 5, INK);
    strokeSeg(sx + 13, sy - 2, sx, sy - 32, 5, INK);
    fillEllipse(sx - 5, sy + 2, 6, 4, "#FFFFFF", 0.9);
  }
  // right arm holding megaphone up toward the cat's ear (gap kept in air)
  strokePath([[ccx + 115, ccy + 20], [ccx + 170, ccy - 45]], 18, INK);
  // megaphone: cone pointing right and slightly up, mouth clear of the cat
  const mgx = ccx + 170, mgy = ccy - 60;
  fillPoly([[mgx - 20, mgy - 16], [mgx + 88, mgy - 58], [mgx + 88, mgy + 34], [mgx - 20, mgy + 16]], METAL);
  strokePath([[mgx - 20, mgy - 16], [mgx + 88, mgy - 58], [mgx + 88, mgy + 34], [mgx - 20, mgy + 16]], 7, INK, 1, true);
  fillEllipse(mgx + 88, mgy - 12, 15, 46, CLOCK_DK, 1, -0.18);
  strokePath(ellipsePts(mgx + 88, mgy - 12, 15, 46, -0.18), 6, INK, 1, true);
  fillRoundRect(mgx - 40, mgy - 6, 24, 30, 8, CLOCK_DK);
  strokePath([[mgx - 40, mgy - 6], [mgx - 40, mgy + 24], [mgx - 16, mgy + 24], [mgx - 16, mgy - 6]], 5, INK, 1);
  // sound arcs in the air gap between megaphone mouth and cat ear (kept off the fur)
  arc(mgx + 100, mgy - 16, 24, -0.95, 0.7, 9, CLOCK_RED);
  arc(mgx + 100, mgy - 16, 48, -0.9, 0.65, 9, "#FF8A3D");
  arc(mgx + 100, mgy - 16, 72, -0.85, 0.6, 9, CLOCK_RED);
  // motion lines under clock (vibrating/shaking)
  strokePath([[ccx - 90, 790], [ccx - 150, 790]], 7, INK, 0.8);
  strokePath([[ccx + 90, 790], [ccx + 150, 790]], 7, INK, 0.8);
  strokePath([[ccx - 90, 760], [ccx - 140, 760]], 6, INK, 0.7);
  strokePath([[ccx + 90, 760], [ccx + 140, 760]], 6, INK, 0.7);
  // ringing starbursts near bells
  for (const [sx, sy] of [[ccx - 105, ccy - 235], [ccx + 165, ccy - 295]] as [number, number][]) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      strokeSeg(sx + Math.cos(a) * 16, sy + Math.sin(a) * 16, sx + Math.cos(a) * 30, sy + Math.sin(a) * 30, 6, INK);
    }
  }
}

// --- PNG encode ---
const crcTable: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)], 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function main() {
  scene();
  const raw = new Uint8Array((OUT * 3 + 1) * OUT);
  for (let y = 0; y < OUT; y++) {
    const rowOff = y * (OUT * 3 + 1);
    raw[rowOff] = 0;
    for (let x = 0; x < OUT; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = (((y * SS + sy) * W) + (x * SS + sx)) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
        }
      }
      const o = rowOff + 1 + x * 3;
      const n = SS * SS;
      raw[o] = Math.round(r / n); raw[o + 1] = Math.round(g / n); raw[o + 2] = Math.round(b / n);
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, OUT); dv.setUint32(4, OUT);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || path.join(process.cwd(), "output");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}
main();
