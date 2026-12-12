// A T-shirt drafted from the body measurements: a front and a back panel with
// cut-on (kimono) sleeves, sewn at the shoulders, along the top of the sleeves,
// under the arms and down the sides. Hem, cuffs and neckline stay open.

import type { Mannequin } from '../body/mannequin';
import type { PatternSpec, SeamSpec, Vec2 } from './pattern';

export interface TShirtOptions {
  ease: number; // extra girth over the chest, metres
  sleeveLength: number; // metres along the top of the sleeve
  hemBelowHip: number; // metres the hem sits below the hip line
}

export const DEFAULT_TSHIRT: TShirtOptions = { ease: 0.1, sleeveLength: 0.2, hemBelowHip: 0.04 };

export function draftTShirt(body: Mannequin, opts: TShirtOptions = DEFAULT_TSHIRT): PatternSpec {
  const { params, landmarks, heightM } = body.shape;
  const s = heightM / 1.75;
  const chestC = params.chest / 100;
  const hipC = params.hips / 100;
  const waistC = params.waist / 100;

  const hemY = landmarks.hipY - opts.hemBelowHip;
  const w = (Math.max(chestC, waistC) + opts.ease) / 4; // half width of one panel at the chest
  const whem = Math.max(w, (hipC + 0.06) / 4);
  const L = landmarks.neckBaseY - hemY + 0.01; // panel height at the side neck point
  const nw = 0.09 * s;
  const sh = landmarks.shoulderHalfWidth + 0.015;
  const S: Vec2 = [sh, L - 0.045 * s];
  // Cut-on sleeve aligned with the A-pose arm. The underarm point U sits on
  // the side seam line, far enough below the shoulder that the sleeve opening
  // clears the upper arm.
  const drop = (42 * Math.PI) / 180;
  const dir: Vec2 = [Math.cos(drop), -Math.sin(drop)];
  const down: Vec2 = [-Math.sin(drop), -Math.cos(drop)];
  const armGirth = 0.3 * chestC;
  const cuff = (armGirth + 0.1) / 2; // half the sleeve girth at the hem of the sleeve
  const c = cuff * 1.1; // a little wider at the armhole
  const a = (w - S[0] + Math.sin(drop) * c) / Math.cos(drop);
  const U: Vec2 = [S[0] + down[0] * c + dir[0] * a, S[1] + down[1] * c + dir[1] * a];
  const len = Math.max(opts.sleeveLength * s, a + 0.08);
  const T: Vec2 = [S[0] + dir[0] * len, S[1] + dir[1] * len];
  const B: Vec2 = [T[0] + down[0] * cuff, T[1] + down[1] * cuff];

  const neckSteps = 8;
  const outline = (neckDepth: number): Vec2[] => {
    const right: Vec2[] = [[whem, 0], U, B, T, S, [nw, L]];
    const neck: Vec2[] = [];
    for (let i = 1; i < neckSteps; i++) {
      const th = (i / neckSteps) * Math.PI;
      neck.push([nw * Math.cos(th), L - neckDepth * Math.sin(th)]);
    }
    const left: Vec2[] = [[-nw, L], [-S[0], S[1]], [-T[0], T[1]], [-B[0], B[1]], [-U[0], U[1]], [-whem, 0]];
    // CCW starting at the left hem corner.
    return [left[5], ...right, ...neck, ...left.slice(0, 5)];
  };

  // Edge numbering (identical for front and back):
  // 0 hem, 1 right side, 2 right underarm, 3 right cuff, 4 right sleeve top,
  // 5 right shoulder, 6..6+neckSteps-1 neckline, then left shoulder, left
  // sleeve top, left cuff, left underarm, left side.
  const nl = 6 + neckSteps; // index of left shoulder edge
  const sewn = [1, 2, 4, 5, nl, nl + 1, nl + 3, nl + 4];

  const { front, back } = torsoDepth(body, hemY, hemY + L, whem);
  const gap = 0.03;
  const panels = [
    {
      name: 'front',
      outline: outline(0.09 * s),
      placement: { origin: [0, hemY, front + gap] as [number, number, number], xAxis: [1, 0, 0] as [number, number, number], yAxis: [0, 1, 0] as [number, number, number] },
    },
    {
      name: 'back',
      outline: outline(0.025 * s),
      placement: { origin: [0, hemY, back - gap] as [number, number, number], xAxis: [1, 0, 0] as [number, number, number], yAxis: [0, 1, 0] as [number, number, number] },
    },
  ];
  const seams: SeamSpec[] = sewn.map((e) => ({ a: { panel: 'front', edge: e }, b: { panel: 'back', edge: e }, reversed: false }));
  return { name: 't-shirt', panels, seams };
}

/** Furthest front and back extent of the body between two heights. */
function torsoDepth(body: Mannequin, y0: number, y1: number, halfWidth: number): { front: number; back: number } {
  let front = 0, back = 0;
  const g = body.sdf;
  for (let y = y0; y <= y1; y += 0.02) {
    for (let x = -halfWidth; x <= halfWidth; x += 0.02) {
      for (let z = 0.4; z > 0; z -= 0.004) {
        if (g.sample(x, y, z) < 0) { front = Math.max(front, z); break; }
      }
      for (let z = -0.4; z < 0; z += 0.004) {
        if (g.sample(x, y, z) < 0) { back = Math.min(back, z); break; }
      }
    }
  }
  return { front, back };
}
