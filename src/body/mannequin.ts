import { buildBodyShape, makeBodySdf, type BodyShape } from './bodySdf';
import type { BodyParams } from './params';
import { SdfGrid } from './sdfGrid';
import { surfaceNets, type TriMesh } from './surfaceNets';

export interface Mannequin {
  shape: BodyShape;
  /** Collision field. Same grid the render mesh was extracted from. */
  sdf: SdfGrid;
  mesh: TriMesh;
}

/**
 * Build the body mesh and its SDF. `cell` is the grid spacing in metres; 1.4 cm
 * gives roughly 20k triangles for an average adult.
 */
export function buildMannequin(params: BodyParams, cell = 0.014): Mannequin {
  const shape = buildBodyShape(params);
  const sdf = SdfGrid.bake(makeBodySdf(shape), shape.bounds.min, shape.bounds.max, cell);
  const mesh = surfaceNets(sdf);
  return { shape, sdf, mesh };
}
