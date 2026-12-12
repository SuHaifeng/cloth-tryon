// Analytic (approximate) signed distance function of the mannequin.
//
// The body is a smooth union of a lofted elliptical torso and tapered capsules
// for neck, arms, legs and feet, plus an ellipsoid head. It is only used to bake
// the SDF grid (see sdfGrid.ts); the solver never calls it directly because a
// trilinear grid lookup is much cheaper than evaluating ~20 primitives.
//
// Coordinates: metres, y up, feet on y = 0, body faces +z, arms in an A-pose.

import type { BodyParams } from './params';

export type Sdf = (x: number, y: number, z: number) => number;

interface Ring {
  y: number; // height of the cross-section
  a: number; // half width (x)
  b: number; // half depth (z)
  zc: number; // centre offset in z (the back is flatter than the front)
}

interface TaperedCapsule {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  ra: number; rb: number;
}

export interface BodyShape {
  params: BodyParams;
  heightM: number;
  rings: Ring[];
  limbs: TaperedCapsule[];
  bust: TaperedCapsule[]; // female only (degenerate capsules = spheres)
  head: { cx: number; cy: number; cz: number; rx: number; ry: number; rz: number };
  /** Landmarks other modules (garments) need. */
  landmarks: {
    shoulderY: number;
    neckBaseY: number;
    armpitY: number;
    chestY: number;
    waistY: number;
    hipY: number;
    crotchY: number;
    shoulderHalfWidth: number;
  };
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** Half-axis a of an ellipse with axis ratio r = b/a and perimeter c (Ramanujan II). */
export function ellipseHalfWidth(circumference: number, ratio: number): number {
  const h = ((1 - ratio) / (1 + ratio)) ** 2;
  const k = Math.PI * (1 + ratio) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  return circumference / k;
}

export function ellipsePerimeter(a: number, b: number): number {
  const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

export function buildBodyShape(params: BodyParams): BodyShape {
  const H = params.height / 100;
  const female = params.sex === 'female';
  const s = H / 1.75; // generic length scale for parts we do not expose as sliders

  const chestC = params.chest / 100;
  const waistC = params.waist / 100;
  const hipC = params.hips / 100;
  const shoulderHalf = params.shoulders / 200;

  const crotchY = 0.47 * H;
  const hipY = 0.52 * H;
  const waistY = (female ? 0.625 : 0.61) * H;
  const chestY = 0.72 * H;
  const armpitY = 0.75 * H;
  const shoulderY = 0.815 * H;
  const neckBaseY = 0.835 * H;

  // Torso cross-sections. Depth/width ratios are rough anthropometric averages.
  const ring = (y: number, girth: number, ratio: number, zc = 0): Ring => {
    const a = ellipseHalfWidth(girth, ratio);
    return { y, a, b: a * ratio, zc };
  };
  // For female bodies the torso ring carries the underbust; the bust itself is
  // added as two blobs so the bust slider changes the front profile, not the ribcage.
  const torsoChestC = female ? Math.min(chestC, 0.86 * chestC + 0.02) : chestC;
  const hip = ring(hipY, hipC, female ? 0.78 : 0.74, -0.005);
  const waist = ring(waistY, waistC, 0.74, 0);
  const chest = ring(chestY, torsoChestC, female ? 0.72 : 0.68, 0);
  const armpit: Ring = {
    y: armpitY,
    a: Math.max(chest.a * 0.98, shoulderHalf * 0.78),
    b: chest.b * 0.92,
    zc: -0.005,
  };
  const shoulder: Ring = { y: shoulderY - 0.02 * s, a: shoulderHalf * 0.86, b: chest.b * 0.62, zc: -0.015 };
  const neck: Ring = { y: neckBaseY, a: 0.058 * s, b: 0.055 * s, zc: -0.015 };
  const crotch: Ring = { y: crotchY + 0.01, a: hip.a * 0.93, b: hip.b * 0.88, zc: -0.005 };
  const rings = [crotch, hip, waist, chest, armpit, shoulder, neck];

  // Legs: hip joint -> knee -> ankle -> toe.
  const thighR = Math.max(0.06, (0.6 * hipC) / (2 * Math.PI)) * (female ? 1.0 : 0.95);
  const legX = hip.a * 0.48;
  const kneeY = 0.285 * H;
  const ankleY = 0.045 * H;
  const limbs: TaperedCapsule[] = [];
  for (const side of [-1, 1]) {
    const x = side * legX;
    limbs.push(cap(x, crotchY + 0.04 * s, 0, side * legX * 0.85, kneeY, 0.005, thighR, 0.052 * s));
    limbs.push(cap(side * legX * 0.85, kneeY, 0.005, side * legX * 0.8, ankleY, -0.01, 0.05 * s, 0.032 * s));
    limbs.push(cap(side * legX * 0.8, ankleY * 0.6, -0.03 * s, side * legX * 0.85, 0.025 * s, 0.17 * s, 0.035 * s, 0.03 * s));
  }

  // Arms in an A-pose, 42 degrees from vertical.
  const armAngle = (42 * Math.PI) / 180;
  const upperLen = 0.186 * H;
  const foreLen = 0.146 * H;
  const handLen = 0.1 * H;
  const upperR = Math.max(0.04, (0.3 * chestC) / (2 * Math.PI));
  for (const side of [-1, 1]) {
    const sx = side * (shoulderHalf - 0.035 * s);
    const sy = shoulderY - 0.035 * s;
    const dx = side * Math.sin(armAngle);
    const dy = -Math.cos(armAngle);
    const ex = sx + dx * upperLen, ey = sy + dy * upperLen;
    const wx = ex + dx * foreLen, wy = ey + dy * foreLen;
    const hx = wx + dx * handLen, hy = wy + dy * handLen;
    limbs.push(cap(sx, sy, -0.01, ex, ey, -0.01, upperR, 0.034 * s));
    limbs.push(cap(ex, ey, -0.01, wx, wy, 0.0, 0.033 * s, 0.025 * s));
    limbs.push(cap(wx, wy, 0.0, hx, hy, 0.005, 0.026 * s, 0.022 * s));
  }

  // Neck.
  limbs.push(cap(0, neckBaseY - 0.02 * s, -0.012, 0, 0.885 * H, -0.005, 0.054 * s, 0.05 * s));

  const bust: TaperedCapsule[] = [];
  if (female) {
    const extra = Math.max(0, chestC - torsoChestC); // girth the torso ring did not take
    const r = 0.045 * s + extra * 0.35;
    for (const side of [-1, 1]) {
      const bx = side * chest.a * 0.42;
      const bz = chest.b * 0.62;
      const by = chestY + 0.01;
      bust.push(cap(bx, by, bz, bx, by - 0.01, bz, r, r));
    }
  }

  const head = { cx: 0, cy: 0.935 * H, cz: 0.01 * s, rx: 0.075 * s, ry: 0.112 * s, rz: 0.095 * s };

  const armSpan = shoulderHalf + Math.sin(armAngle) * (upperLen + foreLen + handLen) + 0.06;
  const bounds = {
    min: [-armSpan, -0.02, -0.25 * s] as [number, number, number],
    max: [armSpan, H + 0.03, 0.28 * s] as [number, number, number],
  };

  return {
    params,
    heightM: H,
    rings,
    limbs,
    bust,
    head,
    landmarks: { shoulderY, neckBaseY, armpitY, chestY, waistY, hipY, crotchY, shoulderHalfWidth: shoulderHalf },
    bounds,
  };
}

function cap(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): TaperedCapsule {
  return { ax, ay, az, bx, by, bz, ra, rb };
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdTaperedCapsule(c: TaperedCapsule, x: number, y: number, z: number): number {
  const bax = c.bx - c.ax, bay = c.by - c.ay, baz = c.bz - c.az;
  const pax = x - c.ax, pay = y - c.ay, paz = z - c.az;
  const len2 = bax * bax + bay * bay + baz * baz;
  let t = len2 > 0 ? (pax * bax + pay * bay + paz * baz) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = pax - bax * t, dy = pay - bay * t, dz = paz - baz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (c.ra + (c.rb - c.ra) * t);
}

/** Inigo Quilez's ellipsoid approximation, good enough near the surface. */
function sdEllipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const k0 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
  const k1 = Math.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2);
  return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}

function sdTorso(rings: Ring[], x: number, y: number, z: number): number {
  const lo = rings[0], hi = rings[rings.length - 1];
  const yc = Math.min(Math.max(y, lo.y), hi.y);
  let i = 0;
  while (i < rings.length - 2 && rings[i + 1].y < yc) i++;
  const r0 = rings[i], r1 = rings[i + 1];
  let t = (yc - r0.y) / (r1.y - r0.y);
  t = t * t * (3 - 2 * t); // smoothstep keeps the silhouette from looking faceted
  const a = r0.a + (r1.a - r0.a) * t;
  const b = r0.b + (r1.b - r0.b) * t;
  const zc = r0.zc + (r1.zc - r0.zc) * t;
  const zz = z - zc;
  const k0 = Math.sqrt((x / a) ** 2 + (zz / b) ** 2);
  const k1 = Math.sqrt((x / (a * a)) ** 2 + (zz / (b * b)) ** 2);
  const d2 = k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b);
  const dy = Math.max(lo.y - y, y - hi.y);
  // Exterior/interior combination of the 2D distance and the vertical caps.
  if (dy > 0 && d2 > 0) return Math.hypot(d2, dy);
  return Math.max(d2, dy);
}

export function makeBodySdf(shape: BodyShape): Sdf {
  const { rings, limbs, bust, head } = shape;
  const s = shape.heightM / 1.75;
  const kLimb = 0.035 * s;
  const kBust = 0.05 * s;
  return (x, y, z) => {
    let d = sdTorso(rings, x, y, z);
    for (let i = 0; i < limbs.length; i++) d = smin(d, sdTaperedCapsule(limbs[i], x, y, z), kLimb);
    for (let i = 0; i < bust.length; i++) d = smin(d, sdTaperedCapsule(bust[i], x, y, z), kBust);
    d = smin(d, sdEllipsoid(x - head.cx, y - head.cy, z - head.cz, head.rx, head.ry, head.rz), 0.03 * s);
    return d;
  };
}
