import { describe, expect, it } from 'vitest';
import { buildMannequin } from '../src/body/mannequin';
import { PRESETS, defaultBody, type Sex } from '../src/body/params';
import { ellipseHalfWidth, ellipsePerimeter } from '../src/body/bodySdf';

describe('ellipse helpers', () => {
  it('round-trips perimeter and half width', () => {
    for (const r of [0.5, 0.7, 1]) {
      const a = ellipseHalfWidth(0.9, r);
      expect(ellipsePerimeter(a, a * r)).toBeCloseTo(0.9, 6);
    }
  });
});

describe('mannequin', () => {
  const m = buildMannequin(defaultBody('female'));

  it('is inside at the torso centre and outside beside it', () => {
    const { chestY } = m.shape.landmarks;
    expect(m.sdf.sample(0, chestY, 0)).toBeLessThan(-0.05);
    expect(m.sdf.sample(0, chestY, 0.4)).toBeGreaterThan(0.1);
    expect(m.sdf.sample(0, -0.5, 0)).toBeGreaterThan(0.3); // outside the grid
  });

  it('has a mesh of roughly 20k triangles with outward winding', () => {
    const tris = m.mesh.indices.length / 3;
    expect(tris).toBeGreaterThan(12000);
    expect(tris).toBeLessThan(40000);
    // Face normal from the winding should agree with the SDF gradient.
    const p = m.mesh.positions, n = m.mesh.normals, ix = m.mesh.indices;
    let agree = 0;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      if (fx * n[a] + fy * n[a + 1] + fz * n[a + 2] > 0) agree++;
    }
    expect(agree / (ix.length / 3)).toBeGreaterThan(0.98);
  });

  it('measured girths follow the sliders', () => {
    // Walk around the waist and measure the SDF zero crossing.
    const girth = (mm: typeof m, y: number) => {
      let len = 0, prev: [number, number] | null = null, first: [number, number] | null = null;
      for (let s = 0; s <= 360; s++) {
        const th = (s / 360) * Math.PI * 2;
        let lo = 0, hi = 0.4;
        for (let it = 0; it < 30; it++) {
          const mid = (lo + hi) / 2;
          if (mm.sdf.sample(Math.cos(th) * mid, y, Math.sin(th) * mid) < 0) lo = mid; else hi = mid;
        }
        const pt: [number, number] = [Math.cos(th) * lo, Math.sin(th) * lo];
        if (prev) len += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
        else first = pt;
        prev = pt;
      }
      void first;
      return len;
    };
    const base = defaultBody('male');
    const thin = buildMannequin({ ...base, waist: 75 });
    const wide = buildMannequin({ ...base, waist: 100 });
    const gThin = girth(thin, thin.shape.landmarks.waistY);
    const gWide = girth(wide, wide.shape.landmarks.waistY);
    expect(gThin).toBeGreaterThan(0.7);
    expect(gThin).toBeLessThan(0.82);
    expect(gWide).toBeGreaterThan(0.95);
    expect(gWide).toBeLessThan(1.07);
  });

  it('builds every preset', () => {
    for (const sex of ['male', 'female'] as Sex[]) {
      expect(PRESETS[sex].length).toBeGreaterThanOrEqual(6);
      for (const p of PRESETS[sex]) {
        const mm = buildMannequin({ ...p.params, skinTone: 0 }, 0.02);
        expect(mm.mesh.indices.length).toBeGreaterThan(0);
      }
    }
  });
});
