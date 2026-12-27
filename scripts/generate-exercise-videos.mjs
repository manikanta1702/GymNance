// Generates a short animated demonstration video for each exercise.
// Output:
//   client/public/videos/exercise-<id>.mp4
//   client/public/videos/posters/exercise-<id>.jpg
//
// Usage:
//   node scripts/generate-exercise-videos.mjs            (all exercises)
//   node scripts/generate-exercise-videos.mjs 1 8 17     (only these ids)
//
// Needs ffmpeg on PATH and Windows fonts (arialbd.ttf) for the text overlay.

import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import exercises from "../client/src/data/exercises.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const OUT_DIR = path.join(root, "client", "public", "videos");
const POSTER_DIR = path.join(OUT_DIR, "posters");
mkdirSync(POSTER_DIR, { recursive: true });

const OUT_W = 640;
const OUT_H = 360;
const SS = 2; // supersampling for smooth lines
const W = OUT_W * SS;
const H = OUT_H * SS;
const FPS = 20;
const DURATION = 4;
const FRAMES = FPS * DURATION;
const FY = 312; // floor line in design coordinates
const TAU = Math.PI * 2;

// ---------- colors ----------
const OUTLINE = [16, 13, 22];
const BODY = [243, 238, 228];
const BODY_FAR = [168, 163, 158];
const GOLD = [212, 175, 55];
const GOLD_HI = [246, 220, 138];
const SUPPORT = [96, 80, 46];
const SUPPORT_DARK = [62, 52, 32];
const CABLE = [152, 130, 80];

// ---------- math helpers ----------
const mix = (a, b, t) => a + (b - a) * t;
const P = (x, y) => ({ x, y });
const mixP = (a, b, t) => P(mix(a.x, b.x, t), mix(a.y, b.y, t));
const ease = (t, cycles = 2) => (1 - Math.cos(TAU * cycles * t)) / 2;

// ---------- raster helpers (design coordinates in, render pixels scaled by SS) ----------
function discRaw(buf, cx, cy, r, c) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  const r2 = r * r;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        const i = (y * W + x) * 3;
        buf[i] = c[0];
        buf[i + 1] = c[1];
        buf[i + 2] = c[2];
      }
    }
  }
}

function disc(buf, p, r, c) {
  discRaw(buf, p.x * SS, p.y * SS, r * SS, c);
}

function limb(buf, a, b, w, c) {
  const x1 = a.x * SS;
  const y1 = a.y * SS;
  const x2 = b.x * SS;
  const y2 = b.y * SS;
  const r = (w * SS) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / (r * 0.8)));

  for (let i = 0; i <= steps; i++) {
    discRaw(buf, x1 + (dx * i) / steps, y1 + (dy * i) / steps, r, c);
  }
}

function bone(buf, a, b, w = 9, c = BODY) {
  limb(buf, a, b, w + 4.5, OUTLINE);
  limb(buf, a, b, w, c);
}

function propLine(buf, a, b, w = 7, c = SUPPORT) {
  limb(buf, a, b, w + 3, OUTLINE);
  limb(buf, a, b, w, c);
}

function propDisc(buf, x, y, r, c = GOLD) {
  disc(buf, P(x, y), r + 2.5, OUTLINE);
  disc(buf, P(x, y), r, c);
  disc(buf, P(x - r * 0.28, y - r * 0.28), r * 0.32, GOLD_HI);
}

function weightDisc(buf, x, y, r = 9) {
  propDisc(buf, x, y, r, GOLD);
}

function weightBar(buf, a, b, plate = 8) {
  propLine(buf, a, b, 5, GOLD);
  weightDisc(buf, a.x, a.y, plate);
  weightDisc(buf, b.x, b.y, plate);
}

// ---------- background (built once) ----------
function makeBackground() {
  const buf = Buffer.alloc(W * H * 3);
  const glows = [
    { x: OUT_W * 0.88 * SS, y: OUT_H * 0.02 * SS, rx: 300 * SS * 1.35, ry: 300 * SS, c: [74, 36, 128], k: 0.5 },
    { x: OUT_W * 0.06 * SS, y: OUT_H * 1.02 * SS, rx: 300 * SS * 1.35, ry: 300 * SS, c: [212, 175, 55], k: 0.11 },
  ];
  const fy = FY * SS;

  for (let y = 0; y < H; y++) {
    const ty = y / (H - 1);
    for (let x = 0; x < W; x++) {
      let r = mix(15, 7, ty);
      let g = mix(12, 6, ty);
      let b = mix(21, 9, ty);

      for (const gl of glows) {
        const dx = (x - gl.x) / gl.rx;
        const dy = (y - gl.y) / gl.ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1) {
          const f = (1 - d) * (1 - d) * gl.k;
          r += gl.c[0] * f;
          g += gl.c[1] * f;
          b += gl.c[2] * f;
        }
      }

      if (y >= fy && y < fy + 4 * SS) {
        r += 42;
        g += 34;
        b += 14;
      }

      const i = (y * W + x) * 3;
      buf[i] = Math.min(255, r);
      buf[i + 1] = Math.min(255, g);
      buf[i + 2] = Math.min(255, b);
    }
  }

  return buf;
}

// ---------- stick figure ----------
function drawFigure(buf, fig) {
  const segs = [];
  const discs = [];

  segs.push({ a: fig.shoulder, b: fig.hip, w: 18, c: BODY });
  if (fig.neck) segs.push({ a: fig.shoulder, b: fig.neck, w: 14, c: BODY });

  for (const a of fig.arms || []) {
    segs.push({ a: a.s, b: a.e, w: 10, c: a.c || BODY });
    segs.push({ a: a.e, b: a.h, w: 9, c: a.c || BODY });
    discs.push({ x: a.e.x, y: a.e.y, r: 5, c: a.c || BODY });
    discs.push({ x: a.h.x, y: a.h.y, r: 5.5, c: a.c || BODY });
  }

  for (const l of fig.legs || []) {
    segs.push({ a: l.h, b: l.k, w: 13, c: l.c || BODY });
    segs.push({ a: l.k, b: l.f, w: 11, c: l.c || BODY });
    discs.push({ x: l.k.x, y: l.k.y, r: 6.5, c: l.c || BODY });
    discs.push({ x: l.f.x, y: l.f.y, r: 6, c: l.c || BODY });
  }

  discs.push({ x: fig.head.x, y: fig.head.y, r: 15, c: BODY });

  for (const s of segs) limb(buf, s.a, s.b, s.w + 4.5, OUTLINE);
  for (const d of discs) disc(buf, P(d.x, d.y), d.r + 2.5, OUTLINE);
  for (const s of segs) limb(buf, s.a, s.b, s.w, s.c);
  for (const d of discs) disc(buf, P(d.x, d.y), d.r, d.c);
}

// ============================================================
// MOTIONS
// ============================================================

// 1-6: bench press / incline / decline / dumbbell / fly
function benchPress(buf, t, opt = {}) {
  const { incline = 0, fly = false, dumbbell = false } = opt;
  const p = ease(t, 2);
  const th = (incline * Math.PI) / 180;

  const hip = P(415, 225);
  const shoulder = P(hip.x - 132 * Math.cos(th), hip.y - 132 * Math.sin(th));
  const head = P(shoulder.x - 26 * Math.cos(th), shoulder.y - 26 * Math.sin(th));
  const neck = mixP(shoulder, head, 0.5);

  // bench
  const benchA = P(shoulder.x - 20, shoulder.y + 16);
  const benchB = P(hip.x + 22, hip.y + 16);
  propLine(buf, benchA, benchB, 10, SUPPORT);
  propLine(buf, P(benchA.x + 16, benchA.y + 4), P(benchA.x + 16, FY), 6, SUPPORT_DARK);
  propLine(buf, P(benchB.x - 16, benchB.y + 4), P(benchB.x - 16, FY), 6, SUPPORT_DARK);

  // legs
  const legs = [
    { h: hip, k: P(hip.x + 18, hip.y + 44), f: P(hip.x + 28, FY), c: BODY_FAR },
    { h: hip, k: P(hip.x + 12, hip.y + 48), f: P(hip.x + 20, FY) },
  ];

  // arms and hands
  const baseX = shoulder.x + 12;
  const handY = fly ? mix(shoulder.y - 14, shoulder.y - 122, p) : mix(shoulder.y - 24, shoulder.y - 148, p);
  const spread = fly ? mix(72, 8, p) : 10;
  const h1 = P(fly ? baseX - spread : baseX - 8, handY + (fly ? 10 * (1 - p) : 0));
  const h2 = P(fly ? baseX + spread * 0.55 : baseX + 12, handY + (fly ? 6 * (1 - p) : 0));
  const bend = fly ? 20 : 36 * (1 - p) + 5;
  const mkArm = (s, h, far) => ({
    s,
    e: P(mix(s.x, h.x, 0.5) - bend, mix(s.y, h.y, 0.55)),
    h,
    c: far ? BODY_FAR : BODY,
  });
  const sA = P(shoulder.x - 8, shoulder.y - 2);
  const sB = P(shoulder.x + 20, shoulder.y - 2);
  const arms = [mkArm(sA, h1, true), mkArm(sB, h2, false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  if (fly || dumbbell) {
    weightDisc(buf, h1.x, h1.y, 9);
    weightDisc(buf, h2.x, h2.y, 9);
  } else {
    weightBar(buf, P(baseX - 40, handY), P(baseX + 40, handY), 9);
  }
}

// 7: cable crossover
function crossover(buf, t) {
  const p = ease(t, 2);
  const head = P(320, 96);
  const neck = P(320, 113);
  const shoulder = P(320, 132);
  const hip = P(320, 210);

  propLine(buf, P(78, 40), P(78, FY), 6, SUPPORT_DARK);
  propLine(buf, P(562, 40), P(562, FY), 6, SUPPORT_DARK);
  const pulleyL = P(92, 132);
  const pulleyR = P(548, 132);

  const handL = mixP(P(200, 150), P(300, 176), p);
  const handR = mixP(P(440, 150), P(340, 176), p);

  const legs = [
    { h: hip, k: P(298, 258), f: P(292, FY), c: BODY_FAR },
    { h: hip, k: P(342, 258), f: P(348, FY) },
  ];

  const sL = P(290, 140);
  const sR = P(350, 140);
  const arms = [
    { s: sL, e: P(mix(sL.x, handL.x, 0.5), mix(sL.y, handL.y, 0.5) + 8), h: handL },
    { s: sR, e: P(mix(sR.x, handR.x, 0.5), mix(sR.y, handR.y, 0.5) + 8), h: handR },
  ];

  propLine(buf, pulleyL, handL, 3, CABLE);
  propLine(buf, pulleyR, handR, 3, CABLE);
  propDisc(buf, pulleyL.x, pulleyL.y, 6, SUPPORT);
  propDisc(buf, pulleyR.x, pulleyR.y, 6, SUPPORT);

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, handL.x, handL.y, 5);
  weightDisc(buf, handR.x, handR.y, 5);
}

// 8: push ups
function pushup(buf, t) {
  const p = ease(t, 2); // 1 = up
  const off = mix(16, -4, p);

  const foot = P(432, 300);
  const hip = P(370, 266 + off);
  const shoulder = P(258, 238 + off);
  const head = P(232, 222 + off);
  const neck = mixP(shoulder, head, 0.45);
  const knee = P(402, 284 + off * 0.7);
  const hand = P(262, 306);

  const legs = [
    { h: hip, k: knee, f: foot, c: BODY_FAR },
    { h: hip, k: P(knee.x + 8, knee.y + 3), f: P(foot.x + 8, foot.y) },
  ];

  const mk = (dx, far) => {
    const s = P(shoulder.x + dx, shoulder.y + 2);
    const h = P(hand.x + dx, hand.y);
    return { s, e: P(s.x - 8 - 42 * (1 - p), mix(s.y, h.y, 0.52)), h, c: far ? BODY_FAR : BODY };
  };
  const arms = [mk(-8, true), mk(6, false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 9-10: pull ups / chin ups
function pullup(buf, t, opt = {}) {
  const { narrow = false } = opt;
  const p = ease(t, 2);
  const barY = 36;

  propLine(buf, P(196, barY), P(444, barY), 7, GOLD);

  const grip = narrow ? 46 : 64;
  const hands = [P(320 - grip, barY + 4), P(320 + grip, barY + 4)];
  const sy = mix(155, 100, p);
  const shoulder = P(320, sy);
  const neck = P(320, sy - 16);
  const head = P(320, sy - 32);
  const hip = P(320, sy + 80);
  const legs = [
    { h: hip, k: P(310, sy + 118), f: P(306, sy + 156), c: BODY_FAR },
    { h: hip, k: P(330, sy + 118), f: P(336, sy + 156) },
  ];

  const mkArm = (side, hand, far) => {
    const s = P(320 + side * 14, sy + 4);
    const e = P(320 + side * (8 + 36 * p), mix(s.y, hand.y, 0.5) + 12 * p);
    return { s, e, h: hand, c: far ? BODY_FAR : BODY };
  };
  const arms = [mkArm(-1, hands[0], true), mkArm(1, hands[1], false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 11: lat pulldown
function pulldown(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(346, 20), P(346, 96), 4, CABLE);
  propLine(buf, P(300, 272), P(430, 272), 10, SUPPORT);
  propLine(buf, P(350, 276), P(350, FY), 7, SUPPORT_DARK);

  const hip = P(372, 256);
  const shoulder = P(346, 164);
  const neck = P(346, 148);
  const head = P(346, 130);
  const legs = [
    { h: hip, k: P(408, 266), f: P(420, FY), c: BODY_FAR },
    { h: hip, k: P(402, 270), f: P(414, FY) },
  ];

  const handY = mix(92, 152, p);
  const hands = [P(346 - 58, handY), P(346 + 58, handY)];
  const mkArm = (side, hand, far) => {
    const s = P(346 + side * 16, 168);
    const e = P(346 + side * (34 + 20 * p), mix(s.y, hand.y, 0.5) + 4);
    return { s, e, h: hand, c: far ? BODY_FAR : BODY };
  };
  const arms = [mkArm(-1, hands[0], true), mkArm(1, hands[1], false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(hands[0].x, handY), P(hands[1].x, handY), 6, GOLD);
  propLine(buf, P(346, handY), P(346, 22), 3, CABLE);
}

// 12: seated cable row
function seatedRow(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(496, 60), P(496, FY), 7, SUPPORT_DARK);
  propLine(buf, P(452, 286), P(500, 270), 9, SUPPORT);
  propLine(buf, P(300, 266), P(400, 266), 9, SUPPORT);
  propLine(buf, P(340, 270), P(340, FY), 6, SUPPORT_DARK);

  const hip = P(346, 252);
  const shoulder = P(344, 164);
  const neck = P(344, 148);
  const head = P(344, 130);
  const legs = [
    { h: hip, k: P(408, 232), f: P(462, 276), c: BODY_FAR },
    { h: hip, k: P(404, 236), f: P(458, 280) },
  ];

  const handX = mix(452, 352, p);
  const hand = P(handX, 216);
  const arms = [
    {
      s: P(350, 168),
      e: P(mix(350, handX, 0.5), mix(168, 216, 0.5) + (18 * (1 - p) - 6 * p)),
      h: hand,
      c: BODY_FAR,
    },
    {
      s: P(356, 172),
      e: P(mix(356, handX, 0.5), mix(172, 216, 0.5) + (20 * (1 - p) - 4 * p)),
      h: P(handX - 6, 220),
    },
  ];

  propLine(buf, P(492, 206), hand, 3, CABLE);
  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(hand.x - 10, hand.y - 12), P(hand.x - 10, hand.y + 14), 6, GOLD);
}

// 13-15: bent over row / one arm row / T-bar row
function bentRow(buf, t, opt = {}) {
  const { oneArm = false, tbar = false } = opt;
  const p = ease(t, 2);

  const hip = P(384, 232);
  const th = (64 * Math.PI) / 180;
  const shoulder = P(hip.x - 84 * Math.sin(th), hip.y - 84 * Math.cos(th));
  const head = P(shoulder.x - 26 * Math.sin(th), shoulder.y - 26 * Math.cos(th));
  const neck = mixP(shoulder, head, 0.5);

  const legs = [
    { h: hip, k: P(386, 268), f: P(380, FY), c: BODY_FAR },
    { h: hip, k: P(378, 270), f: P(372, FY) },
  ];

  const hx = shoulder.x + 8;
  const hy = mix(shoulder.y + 80, shoulder.y + 34, p);
  const farH = P(hx - 8, hy - 2);
  const nearH = P(hx + 6, hy + 2);

  const mkArm = (s, h, far) => ({
    s,
    e: P(mix(s.x, h.x, 0.5) + 14, mix(s.y, h.y, 0.5)),
    h,
    c: far ? BODY_FAR : BODY,
  });
  const s1 = P(shoulder.x - 8, shoulder.y + 6);
  const s2 = P(shoulder.x + 10, shoulder.y + 6);
  const arms = oneArm ? [mkArm(s2, nearH, false)] : [mkArm(s1, farH, true), mkArm(s2, nearH, false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  if (tbar) {
    weightBar(buf, P(farH.x - 22, hy), P(nearH.x + 22, hy), 8);
    weightDisc(buf, nearH.x, nearH.y + 2, 13);
  } else if (oneArm) {
    weightDisc(buf, nearH.x, nearH.y, 10);
  } else {
    weightDisc(buf, farH.x, farH.y, 8);
    weightDisc(buf, nearH.x, nearH.y, 10);
  }
}

// 16: face pull
function facePull(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(548, 40), P(548, FY), 6, SUPPORT_DARK);
  propLine(buf, P(542, 120), P(362, 128), 3, CABLE);

  const hip = P(330, 212);
  const shoulder = P(330, 130);
  const neck = P(330, 114);
  const head = P(330, 96);
  const legs = [
    { h: hip, k: P(320, 258), f: P(312, FY), c: BODY_FAR },
    { h: hip, k: P(342, 258), f: P(350, FY) },
  ];

  const hand = mixP(P(432, 146), P(362, 128), p);
  const s = P(338, 138);
  const e = P(mix(s.x, hand.x, 0.5) + 4, mix(s.y, hand.y, 0.5) - 24);
  const arms = [
    { s: P(326, 140), e: P(e.x - 8, e.y + 4), h: P(hand.x - 10, hand.y + 2), c: BODY_FAR },
    { s, e, h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(hand.x - 12, hand.y - 10), P(hand.x - 12, hand.y + 14), 6, GOLD);
}

// 17, 18, 50: squats
function squat(buf, t, opt = {}) {
  const { front = false, goblet = false } = opt;
  const p = ease(t, 2); // 1 = standing
  const d = 1 - p;

  const hip = P(330 - 24 * d, mix(212, 270, d));
  const knee = P(346 + 24 * d, mix(262, 252, d));
  const foot = P(338, FY);
  const shoulder = P(hip.x + 8 + 10 * d, hip.y - 82);
  const neck = P(shoulder.x, shoulder.y - 14);
  const head = P(shoulder.x, shoulder.y - 32);

  const legs = [
    { h: hip, k: P(knee.x + 8, knee.y + 2), f: P(foot.x + 8, foot.y), c: BODY_FAR },
    { h: hip, k: knee, f: foot },
  ];

  if (goblet) {
    const hp = P(shoulder.x + 22, shoulder.y + 16);
    const arms = [
      { s: P(shoulder.x - 6, shoulder.y + 4), e: P(shoulder.x + 8, shoulder.y + 18), h: P(hp.x - 6, hp.y + 4), c: BODY_FAR },
      { s: P(shoulder.x + 6, shoulder.y + 4), e: P(shoulder.x + 22, shoulder.y + 16), h: hp },
    ];
    drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
    weightDisc(buf, hp.x, hp.y, 12);
    return;
  }

  const rackX = front ? 26 : -8;
  const hp = P(shoulder.x + rackX, shoulder.y - 2);
  const arms = [
    { s: P(shoulder.x - 4, shoulder.y + 2), e: P(shoulder.x + 10, shoulder.y + 14), h: P(hp.x - 10, hp.y + 2), c: BODY_FAR },
    { s: P(shoulder.x + 8, shoulder.y + 2), e: P(shoulder.x + 22, shoulder.y + 12), h: hp },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(shoulder.x - 44, shoulder.y + 2), P(shoulder.x + 34, shoulder.y + 2), 5, GOLD);
  weightDisc(buf, shoulder.x + (front ? 30 : -22), shoulder.y + 2, 14);
}

// 19: leg press
function legPress(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(188, 150), P(250, 246), 10, SUPPORT);
  propLine(buf, P(230, 252), P(320, 252), 9, SUPPORT);
  propLine(buf, P(250, 258), P(250, FY), 7, SUPPORT_DARK);

  const hip = P(262, 240);
  const shoulder = P(222, 172);
  const neck = P(212, 162);
  const head = P(200, 148);
  const foot = P(mix(372, 458, p), 228);
  const knee = P(mix(hip.x, foot.x, 0.5) + 4, mix(hip.y, foot.y, 0.5) - 34 - 14 * (1 - p));

  const legs = [
    { h: hip, k: P(knee.x + 6, knee.y - 4), f: P(foot.x + 8, foot.y - 4), c: BODY_FAR },
    { h: hip, k: knee, f: foot },
  ];
  const arms = [{ s: P(222, 180), e: P(238, 206), h: P(238, 236) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(foot.x + 16, 150), P(foot.x + 16, 300), 8, SUPPORT);
  weightDisc(buf, foot.x + 16, 170, 15);
  weightDisc(buf, foot.x + 16, 282, 15);
}

// 20: leg extension
function legExtension(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(224, 254), P(338, 254), 10, SUPPORT);
  propLine(buf, P(280, 258), P(280, FY), 7, SUPPORT_DARK);

  const hip = P(270, 240);
  const shoulder = P(260, 166);
  const neck = P(258, 152);
  const head = P(254, 134);
  const knee = P(342, 238);
  const a = (p * 85 * Math.PI) / 180;
  const ankle = P(knee.x + 62 * Math.sin(a), knee.y + 62 * Math.cos(a));

  const legs = [{ h: hip, k: knee, f: ankle }];
  const arms = [{ s: P(252, 174), e: P(244, 210), h: P(252, 240) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, ankle.x, ankle.y, 8);
}

// 21: lying leg curl
function legCurl(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(208, 256), P(432, 256), 10, SUPPORT);
  propLine(buf, P(250, 260), P(250, FY), 7, SUPPORT_DARK);
  propLine(buf, P(410, 260), P(410, FY), 7, SUPPORT_DARK);

  const hip = P(352, 238);
  const shoulder = P(278, 238);
  const neck = P(258, 234);
  const head = P(238, 230);
  const knee = P(414, 244);
  const ankle = P(mix(478, 444, p), mix(262, 188, p));

  const legs = [{ h: hip, k: knee, f: ankle }];
  const arms = [{ s: P(272, 244), e: P(300, 256), h: P(330, 258) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, ankle.x, ankle.y, 8);
}

// 23-24: walking lunges / Bulgarian split squat
function lunge(buf, t, opt = {}) {
  const { bench = false, dumbbells = false } = opt;
  const p = ease(t, 2); // 1 = top
  const d = 1 - p;

  const hip = P(338, mix(230, 212, p));
  const fKnee = P(388 + 8 * d, mix(270, 260, p));
  const fFoot = P(402, FY);
  const bKnee = P(286 - 4 * d, mix(288, 270, p));
  const bFoot = P(256, FY - 10 * d);
  const shoulder = P(hip.x + 4, hip.y - 82);
  const neck = P(shoulder.x, shoulder.y - 14);
  const head = P(shoulder.x, shoulder.y - 32);

  const legs = [
    { h: hip, k: bKnee, f: bFoot, c: BODY_FAR },
    { h: hip, k: fKnee, f: fFoot },
  ];

  const hA = P(shoulder.x + 2, shoulder.y + 66);
  const hB = P(shoulder.x + 12, shoulder.y + 66);
  const arms = [
    { s: P(shoulder.x - 4, shoulder.y + 4), e: P(shoulder.x + 2, shoulder.y + 34), h: hA, c: BODY_FAR },
    { s: P(shoulder.x + 6, shoulder.y + 4), e: P(shoulder.x + 12, shoulder.y + 34), h: hB },
  ];

  if (bench) propLine(buf, P(200, FY - 34), P(290, FY - 34), 9, SUPPORT);

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  if (dumbbells) {
    weightDisc(buf, hA.x, hA.y, 8);
    weightDisc(buf, hB.x, hB.y, 8);
  }
}

// 25: standing calf raise
function calfRaise(buf, t) {
  const p = ease(t, 2);
  const rise = 24 * p;

  propLine(buf, P(258, FY - 18), P(392, FY - 18), 10, SUPPORT);
  propLine(buf, P(270, FY - 16), P(270, FY), 7, SUPPORT_DARK);
  propLine(buf, P(380, FY - 16), P(380, FY), 7, SUPPORT_DARK);

  const hip = P(322, 208 - rise);
  const shoulder = P(322, 128 - rise);
  const neck = P(322, 112 - rise);
  const head = P(322, 94 - rise);
  const knee = P(322, 254 - rise);
  const ankle = P(322, FY - 22 - rise);
  const toe = P(342, FY - 22);
  const heel = P(306, FY - 22 - 22 * p);

  const legs = [{ h: hip, k: knee, f: ankle }];
  const arms = [
    { s: P(300, 134 - rise), e: P(286, 164 - rise), h: P(290, 186 - rise), c: BODY_FAR },
    { s: P(344, 134 - rise), e: P(358, 164 - rise), h: P(354, 186 - rise) },
  ];

  propLine(buf, P(shoulder.x - 34, shoulder.y - 6), P(shoulder.x + 34, shoulder.y - 6), 8, SUPPORT);

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  bone(buf, ankle, toe, 8);
  bone(buf, ankle, heel, 8);
  weightDisc(buf, shoulder.x - 28, shoulder.y - 8, 7);
  weightDisc(buf, shoulder.x + 28, shoulder.y - 8, 7);
}

// 26-27: dumbbell shoulder press / Arnold press
function overheadPress(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(268, 278), P(372, 278), 10, SUPPORT);
  propLine(buf, P(320, 282), P(320, FY), 7, SUPPORT_DARK);

  const hip = P(320, 238);
  const shoulder = P(320, 156);
  const neck = P(320, 140);
  const head = P(320, 122);
  const legs = [
    { h: hip, k: P(276, 250), f: P(270, FY), c: BODY_FAR },
    { h: hip, k: P(364, 250), f: P(370, FY) },
  ];

  const handY = mix(150, 54, p);
  const handL = P(304 - 6 * p, handY);
  const handR = P(336 + 6 * p, handY);
  const mk = (side, hand, far) => {
    const s = P(320 + side * 28, 160);
    return { s, e: P(320 + side * (38 + 14 * p), mix(s.y, hand.y, 0.52)), h: hand, c: far ? BODY_FAR : BODY };
  };
  const arms = [mk(-1, handL, true), mk(1, handR, false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, handL.x, handL.y, 9);
  weightDisc(buf, handR.x, handR.y, 9);
}

// 28-30: lateral / front / rear raise
function raise(buf, t, opt = {}) {
  const { mode = "lateral" } = opt;
  const p = ease(t, 2);

  if (mode === "front") {
    const hip = P(332, 212);
    const shoulder = P(330, 130);
    const neck = P(330, 114);
    const head = P(330, 96);
    const legs = [
      { h: hip, k: P(322, 258), f: P(314, FY), c: BODY_FAR },
      { h: hip, k: P(342, 258), f: P(350, FY) },
    ];
    const hand = mixP(P(352, 206), P(416, 132), p);
    const e = P(mix(shoulder.x, hand.x, 0.5), mix(shoulder.y, hand.y, 0.5) + 4);
    const arms = [
      { s: P(shoulder.x - 4, shoulder.y + 4), e: P(e.x - 4, e.y), h: P(hand.x - 4, hand.y), c: BODY_FAR },
      { s: P(shoulder.x + 4, shoulder.y + 4), e: P(e.x + 4, e.y), h: hand },
    ];
    drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
    weightDisc(buf, hand.x - 4, hand.y, 8);
    weightDisc(buf, hand.x, hand.y, 8);
    return;
  }

  const rear = mode === "rear";
  const off = rear ? -14 : 0;
  const hip = P(320, 212);
  const shoulder = P(320 + off, 132 + (rear ? 12 : 0));
  const neck = P(320 + off * 1.4, 116 + (rear ? 12 : 0));
  const head = P(320 + off * 1.9, 98 + (rear ? 12 : 0));
  const legs = [
    { h: hip, k: P(298, 258), f: P(292, FY), c: BODY_FAR },
    { h: hip, k: P(342, 258), f: P(348, FY) },
  ];

  const shY = shoulder.y + 8;
  const sL = P(shoulder.x - 28, shY);
  const sR = P(shoulder.x + 28, shY);
  const handL = P(mix(296, 224, p), mix(210, shY - 32, p));
  const handR = P(mix(344, 416, p), mix(210, shY - 32, p));
  const eL = P(mix(sL.x, handL.x, 0.5) - 6, mix(sL.y, handL.y, 0.5) + 4);
  const eR = P(mix(sR.x, handR.x, 0.5) + 6, mix(sR.y, handR.y, 0.5) + 4);
  const arms = [
    { s: sL, e: eL, h: handL, c: BODY_FAR },
    { s: sR, e: eR, h: handR },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, handL.x, handL.y, 8);
  weightDisc(buf, handR.x, handR.y, 8);
}

// 31: upright row
function uprightRow(buf, t) {
  const p = ease(t, 2);

  const hip = P(330, 212);
  const shoulder = P(330, 130);
  const neck = P(330, 114);
  const head = P(330, 96);
  const legs = [
    { h: hip, k: P(322, 258), f: P(314, FY), c: BODY_FAR },
    { h: hip, k: P(342, 258), f: P(350, FY) },
  ];

  const handY = mix(214, 150, p);
  const hand = P(350, handY);
  const s = P(334, 136);
  const e = P(mix(s.x, hand.x, 0.4) + 6, mix(s.y, hand.y, 0.35) - 16 * p);
  const arms = [
    { s: P(326, 138), e: P(e.x - 6, e.y), h: P(hand.x - 10, hand.y), c: BODY_FAR },
    { s, e, h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightBar(buf, P(hand.x - 40, handY), P(hand.x + 40, handY), 8);
}

// 32-35: curls
function curl(buf, t, opt = {}) {
  const { bar = false, preacher = false } = opt;
  const p = ease(t, 2);

  if (preacher) propLine(buf, P(292, 208), P(430, 196), 12, SUPPORT);

  const hip = P(336, 212);
  const shoulder = P(330, 130);
  const neck = P(330, 114);
  const head = P(330, 96);
  const legs = [
    { h: hip, k: P(326, 258), f: P(318, FY), c: BODY_FAR },
    { h: hip, k: P(344, 258), f: P(352, FY) },
  ];

  const elb = P(preacher ? 356 : 340, preacher ? 190 : 188);
  const a = (mix(6, 132, p) * Math.PI) / 180;
  const hand = P(elb.x + 60 * Math.sin(a), elb.y + 60 * Math.cos(a));
  const s = P(preacher ? 352 : 336, 138);

  const arms = [
    { s: P(s.x - 6, s.y), e: P(elb.x - 10, elb.y + 2), h: P(hand.x - 10, hand.y + 2), c: BODY_FAR },
    { s, e: elb, h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  if (preacher) propLine(buf, P(276, 198), P(292, 208), 10, SUPPORT);

  if (bar) {
    weightBar(buf, P(hand.x - 26, hand.y), P(hand.x + 26, hand.y), 7);
  } else {
    weightDisc(buf, hand.x + 2, hand.y, 9);
  }
}

// 36: tricep pushdown
function pushdown(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(548, 40), P(548, FY), 6, SUPPORT_DARK);

  const hip = P(334, 212);
  const shoulder = P(326, 130);
  const neck = P(324, 114);
  const head = P(320, 96);
  const legs = [
    { h: hip, k: P(326, 258), f: P(318, FY), c: BODY_FAR },
    { h: hip, k: P(344, 258), f: P(352, FY) },
  ];

  const elb = P(334, 184);
  const s = P(328, 138);
  const a = (mix(102, 6, p) * Math.PI) / 180;
  const hand = P(elb.x + 58 * Math.sin(a), elb.y + 58 * Math.cos(a));
  const arms = [
    { s: P(s.x - 4, s.y), e: P(elb.x - 8, elb.y), h: P(hand.x - 6, hand.y), c: BODY_FAR },
    { s, e: elb, h: hand },
  ];

  propLine(buf, P(542, 74), hand, 3, CABLE);
  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  propLine(buf, P(hand.x - 12, hand.y - 6), P(hand.x - 12, hand.y + 8), 6, GOLD);
}

// 37-38: overhead tricep extension / skull crushers
function overheadTricep(buf, t) {
  const p = ease(t, 2);

  const hip = P(332, 212);
  const shoulder = P(330, 130);
  const neck = P(330, 114);
  const head = P(330, 96);
  const legs = [
    { h: hip, k: P(324, 258), f: P(316, FY), c: BODY_FAR },
    { h: hip, k: P(342, 258), f: P(350, FY) },
  ];

  const elb = P(326, 86);
  const s = P(328, 134);
  const a = (mix(-150, 0, p) * Math.PI) / 180;
  const hand = P(elb.x + 50 * Math.sin(a), elb.y - 50 * Math.cos(a));
  const arms = [
    { s: P(s.x - 4, s.y), e: P(elb.x - 8, elb.y + 4), h: P(hand.x - 8, hand.y), c: BODY_FAR },
    { s, e: elb, h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, hand.x, hand.y, 10);
}

// 39: parallel bar dips
function dips(buf, t) {
  const p = ease(t, 2);

  propLine(buf, P(224, 196), P(224, FY), 8, SUPPORT);
  propLine(buf, P(416, 196), P(416, FY), 8, SUPPORT);
  propLine(buf, P(196, 196), P(264, 196), 7, GOLD);
  propLine(buf, P(376, 196), P(444, 196), 7, GOLD);

  const off = mix(22, 0, p);
  const hip = P(320, 234 + off);
  const shoulder = P(320, 148 + off);
  const neck = P(320, 132 + off);
  const head = P(320, 114 + off);
  const legs = [
    { h: hip, k: P(300, 268 + off), f: P(296, 290 + off), c: BODY_FAR },
    { h: hip, k: P(340, 268 + off), f: P(344, 290 + off) },
  ];

  const handL = P(258, 196);
  const handR = P(382, 196);
  const mk = (side, hand, far) => {
    const s = P(320 + side * 26, 152 + off);
    return {
      s,
      e: P(320 + side * (40 + 14 * (1 - p)), mix(s.y, hand.y, 0.4) + 6),
      h: hand,
      c: far ? BODY_FAR : BODY,
    };
  };
  const arms = [mk(-1, handL, true), mk(1, handR, false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 40: plank
function plank(buf, t) {
  const bob = Math.sin(TAU * t * 2) * 1.5;
  const shoulder = P(250, 244 + bob);
  const neck = P(236, 236 + bob);
  const head = P(222, 228 + bob);
  const hip = P(366, 270 + bob);
  const knee = P(406, 288 + bob * 0.8);
  const toe = P(448, 306);
  const e = P(254, 296);
  const hand = P(294, 306);

  const legs = [
    { h: hip, k: knee, f: toe, c: BODY_FAR },
    { h: hip, k: P(knee.x + 8, knee.y + 2), f: P(toe.x + 8, toe.y) },
  ];
  const arms = [
    { s: P(shoulder.x - 6, shoulder.y + 4), e: P(e.x - 6, e.y), h: P(hand.x - 8, hand.y), c: BODY_FAR },
    { s: P(shoulder.x + 6, shoulder.y + 4), e: P(e.x + 6, e.y), h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 41: side plank
function sidePlank(buf, t) {
  const bob = Math.sin(TAU * t) * 2;
  const shoulder = P(256, 250 + bob);
  const neck = P(240, 244 + bob);
  const head = P(226, 236 + bob);
  const hip = P(370, 276 + bob);
  const knee = P(410, 292);
  const foot = P(452, 306);
  const topHand = P(230, 176 - bob * 0.5);

  const legs = [
    { h: hip, k: knee, f: foot, c: BODY_FAR },
    { h: hip, k: P(knee.x + 8, knee.y + 1), f: P(foot.x + 8, foot.y) },
  ];
  const arms = [
    { s: P(shoulder.x + 2, shoulder.y + 6), e: P(262, 300), h: P(306, 306) },
    { s: P(shoulder.x - 4, shoulder.y - 2), e: P(242, 214 - bob * 0.4), h: topHand, c: BODY_FAR },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 42: crunches
function crunches(buf, t) {
  const p = ease(t, 2);
  const hip = P(392, 270);
  const shoulder = P(mix(286, 304, p), mix(268, 226, p));
  const neck = mixP(shoulder, P(shoulder.x - 22, shoulder.y - 4), 0.5);
  const head = P(shoulder.x - 24, shoulder.y - 4 - 4 * p);
  const knee = P(434, 236);
  const foot = P(486, 306);

  const legs = [
    { h: hip, k: P(knee.x + 6, knee.y - 2), f: P(foot.x + 8, foot.y), c: BODY_FAR },
    { h: hip, k: knee, f: foot },
  ];
  const arms = [{ s: P(shoulder.x - 2, shoulder.y - 6), e: P(shoulder.x - 18, shoulder.y - 26), h: P(head.x - 2, head.y - 8) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 43: bicycle crunches
function bicycle(buf, t) {
  const twist = Math.sin(TAU * t * 2);
  const p = ease(t, 4);
  const hip = P(390, 272);
  const shoulder = P(300 + 10 * twist, mix(262, 232, p));
  const neck = mixP(shoulder, P(shoulder.x - 20, shoulder.y - 6), 0.5);
  const head = P(shoulder.x - 22, shoulder.y - 6);

  const a = 0.5 + 0.5 * Math.sin(TAU * t * 2);
  const legFor = (w, far) => ({
    h: hip,
    k: P(mix(432, 350, w), mix(280, 236, w)),
    f: P(mix(496, 392, w), mix(288, 266, w)),
    c: far ? BODY_FAR : BODY,
  });
  const legs = [legFor(1 - a, true), legFor(a, false)];
  const arms = [{ s: P(shoulder.x - 2, shoulder.y - 6), e: P(shoulder.x - 18, shoulder.y - 24), h: P(head.x - 4, head.y - 10) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 44: leg raises
function legRaise(buf, t) {
  const p = ease(t, 2);
  const hip = P(384, 282);
  const shoulder = P(294, 286);
  const neck = P(276, 284);
  const head = P(256, 282);
  const ang = (mix(88, 160, p) * Math.PI) / 180;
  const ankle = P(hip.x + 96 * Math.sin(ang), hip.y + 96 * Math.cos(ang));
  const knee = mixP(hip, ankle, 0.5);

  const legs = [
    { h: hip, k: P(knee.x + 6, knee.y + 2), f: P(ankle.x + 6, ankle.y + 2), c: BODY_FAR },
    { h: hip, k: knee, f: ankle },
  ];
  const arms = [{ s: P(shoulder.x, shoulder.y + 4), e: P(shoulder.x + 16, shoulder.y + 18), h: P(shoulder.x + 34, shoulder.y + 20) }];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 45: hanging leg raise
function hangingLegRaise(buf, t) {
  const p = ease(t, 2);
  const barY = 36;

  propLine(buf, P(206, barY), P(434, barY), 7, GOLD);

  const hands = [P(268, barY + 4), P(372, barY + 4)];
  const sy = 128;
  const shoulder = P(320, sy);
  const neck = P(320, sy - 14);
  const head = P(320, sy - 30);
  const hip = P(320, sy + 90);
  const ang = (mix(5, 85, p) * Math.PI) / 180;
  const ankle = P(hip.x + 86 * Math.sin(ang), hip.y + 86 * Math.cos(ang));
  const knee = mixP(hip, ankle, 0.5);

  const legs = [
    { h: hip, k: P(knee.x + 5, knee.y + 2), f: P(ankle.x + 5, ankle.y + 2), c: BODY_FAR },
    { h: hip, k: knee, f: ankle },
  ];

  const mk = (side, hand, far) => {
    const s = P(320 + side * 12, sy + 4);
    return { s, e: P(320 + side * (8 + 6 * p), mix(s.y, hand.y, 0.5) + 4 * p), h: hand, c: far ? BODY_FAR : BODY };
  };
  const arms = [mk(-1, hands[0], true), mk(1, hands[1], false)];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 46: Russian twists
function russianTwist(buf, t) {
  const sw = Math.sin(TAU * t * 2);
  const hip = P(344, 272);
  const shoulder = P(288, 224);
  const neck = P(276, 212);
  const head = P(260, 200);
  const knee = P(394, 246);
  const foot = P(428, 304);

  const legs = [
    { h: hip, k: P(knee.x + 6, knee.y + 2), f: P(foot.x + 8, foot.y), c: BODY_FAR },
    { h: hip, k: knee, f: foot },
  ];

  const hand = P(318 + 40 * sw, 226);
  const s = P(300, 228);
  const e = P(mix(s.x, hand.x, 0.5), mix(s.y, hand.y, 0.5) + 8);
  const arms = [
    { s: P(s.x - 4, s.y + 2), e: P(e.x - 4, e.y), h: P(hand.x - 8, hand.y + 2), c: BODY_FAR },
    { s, e, h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  weightDisc(buf, hand.x, hand.y + 2, 11);
}

// 47: mountain climbers
function mountainClimbers(buf, t) {
  const sw = Math.sin(TAU * t * 2);
  const bob = Math.sin(TAU * t * 4) * 1.5;
  const shoulder = P(256, 240 + bob);
  const neck = P(238, 230 + bob);
  const head = P(222, 222 + bob);
  const hip = P(368, 264 + bob);

  const legFor = (tuck, far) => ({
    h: hip,
    k: P(mix(412, 316, tuck), mix(288, 272, tuck)),
    f: P(mix(452, 344, tuck), mix(306, 300, tuck)),
    c: far ? BODY_FAR : BODY,
  });
  const a = 0.5 + 0.5 * sw;
  const legs = [legFor(1 - a, true), legFor(a, false)];

  const arms = [
    { s: P(shoulder.x - 4, shoulder.y + 4), e: P(250, 290), h: P(252, 306), c: BODY_FAR },
    { s: P(shoulder.x + 6, shoulder.y + 4), e: P(284, 290), h: P(278, 306) },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 48: burpees (squat to jump with overhead arms)
function burpee(buf, t) {
  const p = ease(t, 2);
  const d = 1 - p;
  const jump = Math.max(0, p - 0.86) / 0.14;
  const lift = 22 * jump;

  const hip = P(330 - 20 * d, mix(212, 270, d) - lift);
  const knee = P(346 + 22 * d, mix(262, 250, d) - lift * 0.6);
  const foot = P(338, FY - lift);
  const shoulder = P(hip.x + 10 * d, hip.y - 82);
  const neck = P(shoulder.x + 4 * d, shoulder.y - 14);
  const head = P(shoulder.x + 6 * d, shoulder.y - 32);

  const legs = [
    { h: hip, k: P(knee.x + 8, knee.y), f: P(foot.x + 8, foot.y), c: BODY_FAR },
    { h: hip, k: knee, f: foot },
  ];

  const upHand = P(shoulder.x + 16, shoulder.y - 64 - lift);
  const downHand = P(shoulder.x + 66, 296);
  const hand = mixP(downHand, upHand, p);
  const e = P(mix(shoulder.x, hand.x, 0.5) + 6, mix(shoulder.y, hand.y, 0.5));
  const arms = [
    { s: P(shoulder.x - 4, shoulder.y + 4), e: P(e.x - 6, e.y), h: P(hand.x - 6, hand.y), c: BODY_FAR },
    { s: P(shoulder.x + 4, shoulder.y + 4), e: P(e.x + 4, e.y), h: hand },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });
}

// 22, 49: Romanian deadlift / kettlebell swing
function hinge(buf, t, opt = {}) {
  const { kettlebell = false } = opt;
  const p = ease(t, 2); // 1 = standing

  const hip = P(mix(322, 338, p), mix(240, 216, p));
  const th = (mix(68, 6, p) * Math.PI) / 180;
  const shoulder = P(hip.x + 78 * Math.sin(th), hip.y - 78 * Math.cos(th));
  const head = P(shoulder.x + 22 * Math.sin(th), shoulder.y - 22 * Math.cos(th));
  const neck = mixP(shoulder, head, 0.5);

  const legs = [
    { h: hip, k: P(350, 268), f: P(342, FY), c: BODY_FAR },
    { h: hip, k: P(344, 270), f: P(336, FY) },
  ];

  const armAng = ((kettlebell ? mix(18, 74, p) : mix(0, 2, p)) * Math.PI) / 180;
  const hand = P(shoulder.x + 68 * Math.sin(armAng), shoulder.y + 68 * Math.cos(armAng));
  const e = mixP(shoulder, hand, 0.5);
  const arms = [
    { s: P(shoulder.x - 4, shoulder.y + 4), e: P(e.x - 6, e.y), h: P(hand.x - 6, hand.y), c: BODY_FAR },
    { s: P(shoulder.x + 4, shoulder.y + 4), e: P(e.x + 6, e.y), h: P(hand.x + 6, hand.y) },
  ];

  drawFigure(buf, { head, neck, shoulder, hip, arms, legs });

  if (kettlebell) {
    weightDisc(buf, hand.x, hand.y + 8, 14);
  } else {
    weightBar(buf, P(hand.x - 34, hand.y), P(hand.x + 34, hand.y), 9);
  }
}

// ---------- motion picker ----------
function motionFor(ex) {
  switch (ex.id) {
    case 1:
      return (b, t) => benchPress(b, t, { incline: 0 });
    case 2:
      return (b, t) => benchPress(b, t, { incline: 17 });
    case 3:
      return (b, t) => benchPress(b, t, { incline: -14 });
    case 4:
      return (b, t) => benchPress(b, t, { dumbbell: true });
    case 5:
      return (b, t) => benchPress(b, t, { incline: 17, dumbbell: true });
    case 6:
      return (b, t) => benchPress(b, t, { fly: true });
    case 7:
      return crossover;
    case 8:
      return pushup;
    case 9:
      return (b, t) => pullup(b, t, { narrow: false });
    case 10:
      return (b, t) => pullup(b, t, { narrow: true });
    case 11:
      return pulldown;
    case 12:
      return seatedRow;
    case 13:
      return (b, t) => bentRow(b, t, {});
    case 14:
      return (b, t) => bentRow(b, t, { oneArm: true });
    case 15:
      return (b, t) => bentRow(b, t, { tbar: true });
    case 16:
      return facePull;
    case 17:
      return (b, t) => squat(b, t, {});
    case 18:
      return (b, t) => squat(b, t, { front: true });
    case 19:
      return legPress;
    case 20:
      return legExtension;
    case 21:
      return legCurl;
    case 22:
      return (b, t) => hinge(b, t, {});
    case 23:
      return (b, t) => lunge(b, t, { dumbbells: false });
    case 24:
      return (b, t) => lunge(b, t, { bench: true, dumbbells: true });
    case 25:
      return calfRaise;
    case 26:
      return overheadPress;
    case 27:
      return overheadPress;
    case 28:
      return (b, t) => raise(b, t, { mode: "lateral" });
    case 29:
      return (b, t) => raise(b, t, { mode: "front" });
    case 30:
      return (b, t) => raise(b, t, { mode: "rear" });
    case 31:
      return uprightRow;
    case 32:
      return (b, t) => curl(b, t, {});
    case 33:
      return (b, t) => curl(b, t, {});
    case 34:
      return (b, t) => curl(b, t, { bar: true, preacher: true });
    case 35:
      return (b, t) => curl(b, t, {});
    case 36:
      return pushdown;
    case 37:
      return overheadTricep;
    case 38:
      return overheadTricep;
    case 39:
      return dips;
    case 40:
      return plank;
    case 41:
      return sidePlank;
    case 42:
      return crunches;
    case 43:
      return bicycle;
    case 44:
      return legRaise;
    case 45:
      return hangingLegRaise;
    case 46:
      return russianTwist;
    case 47:
      return mountainClimbers;
    case 48:
      return burpee;
    case 49:
      return (b, t) => hinge(b, t, { kettlebell: true });
    case 50:
      return (b, t) => squat(b, t, { goblet: true });
    default:
      return (b, t) => curl(b, t, {});
  }
}

// ---------- ffmpeg helpers ----------
const FONT = "C\\:/Windows/Fonts/arialbd.ttf";

function escapeText(text) {
  return String(text)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\u2019")
    .replace(/:/g, "\\:");
}

function textFilter(text, { size, color, x, y, shadow = true }) {
  const shadowPart = shadow ? ":shadowcolor=black@0.65:shadowx=0:shadowy=2" : "";
  return `drawtext=fontfile='${FONT}':text='${escapeText(text)}':fontcolor=${color}:fontsize=${size}:x=${x}:y=${y}${shadowPart}`;
}

async function renderExercise(ex) {
  const id = String(ex.id).padStart(2, "0");
  const outPath = path.join(OUT_DIR, `exercise-${ex.id}.mp4`);
  const posterPath = path.join(POSTER_DIR, `exercise-${ex.id}.jpg`);

  const motion = motionFor(ex);
  const bg = makeBackground();
  const sub = `${ex.muscle} / ${ex.category}`.toUpperCase();

  const vf = [
    `scale=${OUT_W}:${OUT_H}:flags=lanczos`,
    textFilter(sub, { size: 13, color: "0xD4AF37", x: 26, y: 22 }),
    "drawbox=x=26:y=44:w=44:h=2:color=0xD4AF37@0.85:t=fill",
    textFilter(ex.name, { size: 22, color: "0xF7F3EA", x: 26, y: `h-46` }),
  ].join(",");

  const args = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "-s",
    `${W}x${H}`,
    "-r",
    String(FPS),
    "-i",
    "-",
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "24",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    outPath,
  ];

  const ff = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  ff.stderr.on("data", (d) => {
    err += d.toString();
  });

  for (let i = 0; i < FRAMES; i++) {
    const frame = Buffer.allocUnsafe(W * H * 3);
    bg.copy(frame);
    motion(frame, i / FRAMES);
    if (!ff.stdin.write(frame)) {
      await once(ff.stdin, "drain");
    }
  }
  ff.stdin.end();

  const [code] = await once(ff, "close");
  if (code !== 0) {
    throw new Error(`ffmpeg failed for exercise ${ex.id} (${ex.name}):\n${err}`);
  }

  const poster = spawnSync(
    "ffmpeg",
    ["-y", "-hide_banner", "-loglevel", "error", "-ss", "0.25", "-i", outPath, "-frames:v", "1", "-q:v", "5", posterPath],
    { encoding: "utf8" }
  );
  if (poster.status !== 0) {
    throw new Error(`poster failed for exercise ${ex.id}:\n${poster.stderr}`);
  }

  return outPath;
}

// ---------- main ----------
const wanted = process.argv
  .slice(2)
  .map(Number)
  .filter((n) => Number.isFinite(n));

const list = wanted.length ? exercises.filter((ex) => wanted.includes(ex.id)) : exercises;
const t0 = Date.now();

console.log(`Rendering ${list.length} exercise video(s) to ${OUT_DIR}`);

for (const ex of list) {
  const started = Date.now();
  await renderExercise(ex);
  console.log(`  [${String(ex.id).padStart(2, "0")}/50] ${ex.name} (${Date.now() - started} ms)`);
}

console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
