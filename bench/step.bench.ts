// npm run bench: average wall time of a 1/60 s solver step and of a body rebuild.
import { it } from 'vitest';
import { buildMannequin } from '../src/body/mannequin';
import { defaultBody } from '../src/body/params';
import { assemble } from '../src/garment/assemble';
import { draftTShirt } from '../src/garment/tshirt';
import { FABRICS } from '../src/sim/fabrics';
import { ClothSolver } from '../src/sim/xpbd';

function time(label: string, runs: number, fn: () => void): void {
  fn(); // warm up
  const t0 = performance.now();
  for (let i = 0; i < runs; i++) fn();
  const ms = (performance.now() - t0) / runs;
  process.stdout.write(`${label.padEnd(48)} ${ms.toFixed(2)} ms\n`);
}

it('timings', () => {
  const body = buildMannequin(defaultBody('male'));
  const mesh = assemble(draftTShirt(body), 0.015);
  const solver = new ClothSolver(mesh, FABRICS.cotton, body.sdf);
  for (let i = 0; i < 60; i++) solver.step(1 / 60);
  time(`step: t-shirt ${solver.n} verts, ${solver.opts.substeps} substeps`, 120, () => solver.step(1 / 60));
  const fine = assemble(draftTShirt(body), 0.0105);
  const s2 = new ClothSolver(fine, FABRICS.cotton, body.sdf);
  for (let i = 0; i < 60; i++) s2.step(1 / 60);
  time(`step: t-shirt ${s2.n} verts, ${s2.opts.substeps} substeps`, 60, () => s2.step(1 / 60));
  time('body rebuild (SDF bake + surface nets)', 5, () => buildMannequin({ ...defaultBody('male'), waist: 90 }));
});
