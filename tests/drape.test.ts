import { describe, expect, it } from 'vitest';
import { buildMannequin } from '../src/body/mannequin';
import { defaultBody } from '../src/body/params';
import { assemble } from '../src/garment/assemble';
import { draftTShirt } from '../src/garment/tshirt';
import { polygonArea, triangulatePanel } from '../src/garment/pattern';
import { FABRICS } from '../src/sim/fabrics';
import { ClothSolver } from '../src/sim/xpbd';

describe('pattern triangulation', () => {
  const body = buildMannequin(defaultBody('male'));
  const pattern = draftTShirt(body);

  it('covers the panel area with CCW triangles', () => {
    for (const panel of pattern.panels) {
      expect(polygonArea(panel.outline)).toBeGreaterThan(0);
      const pm = triangulatePanel(panel, 0.015);
      let area = 0;
      for (let t = 0; t < pm.triangles.length; t += 3) {
        const [a, b, c] = [pm.triangles[t], pm.triangles[t + 1], pm.triangles[t + 2]];
        const ar = ((pm.uv[2 * b] - pm.uv[2 * a]) * (pm.uv[2 * c + 1] - pm.uv[2 * a + 1]) -
          (pm.uv[2 * c] - pm.uv[2 * a]) * (pm.uv[2 * b + 1] - pm.uv[2 * a + 1])) / 2;
        expect(ar).toBeGreaterThan(0);
        area += ar;
      }
      expect(area / polygonArea(panel.outline)).toBeGreaterThan(0.97);
      expect(area / polygonArea(panel.outline)).toBeLessThan(1.001);
    }
  });

  it('pairs seams one to one for a symmetric front and back', () => {
    const mesh = assemble(pattern, 0.015);
    const nVerts = mesh.positions.length / 3;
    expect(nVerts).toBeGreaterThan(3000);
    expect(nVerts).toBeLessThan(9000);
    expect(mesh.seamPairs.length / 2).toBeGreaterThan(100);
  });
});

describe('t-shirt drape', () => {
  for (const sex of ['female', 'male'] as const) {
    it(`sews and settles on the ${sex} default body`, () => {
      const body = buildMannequin(defaultBody(sex));
      const mesh = assemble(draftTShirt(body), 0.015);
      const solver = new ClothSolver(mesh, FABRICS.cotton, body.sdf);
      let ms = 0;
      const frames = 150; // 2.5 s at 60 Hz
      for (let f = 0; f < frames; f++) {
        solver.step(1 / 60);
        ms += solver.stats.lastStepMs;
      }
      const st = solver.stats;
      console.log(sex, {
        verts: solver.n,
        avgStepMs: +(ms / frames).toFixed(2),
        seamGapMm: +(st.maxSeamGap * 1000).toFixed(2),
        maxSpeed: +st.maxSpeed.toFixed(3),
        minBodyDistMm: +(solver.minBodyDistance() * 1000).toFixed(2),
        p99Strain: +solver.strain(0.99).toFixed(3),
        maxStrain: +solver.strain(1).toFixed(3),
      });
      expect(st.maxSeamGap).toBeLessThan(0.01);
      expect(solver.minBodyDistance()).toBeGreaterThan(-0.004);
      expect(solver.strain(0.99)).toBeLessThan(0.1);
      expect(solver.strain(1)).toBeLessThan(1);
      expect(st.maxSpeed).toBeLessThan(0.3);
    });
  }
});
