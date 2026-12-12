// Naive surface nets: one vertex per grid cell that straddles the zero level,
// placed at the average of the edge crossings, and one quad per grid edge that
// crosses zero. Produces a watertight, reasonably even mesh straight from the
// SDF, so the rendered body and the collision body are the same shape.

import type { SdfGrid } from './sdfGrid';

export interface TriMesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

const CORNERS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

export function surfaceNets(grid: SdfGrid): TriMesh {
  const { nx, ny, nz, origin, cell } = grid;
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const pos: number[] = [];
  const corner = new Float64Array(8);

  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = grid.at(i + CORNERS[c][0], j + CORNERS[c][1], k + CORNERS[c][2]);
          corner[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of EDGES) {
          const va = corner[a], vb = corner[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t;
          sy += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t;
          sz += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t;
          n++;
        }
        cellVert[i + cx * (j + cy * k)] = pos.length / 3;
        pos.push(
          origin[0] + (i + sx / n) * cell,
          origin[1] + (j + sy / n) * cell,
          origin[2] + (k + sz / n) * cell,
        );
      }
    }
  }

  const idx: number[] = [];
  const cv = (i: number, j: number, k: number) => cellVert[i + cx * (j + cy * k)];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, b, c, a, c, d);
    else idx.push(a, c, b, a, d, c);
  };

  // For every grid edge with a sign change, connect the 4 cells around it.
  for (let k = 1; k < cz; k++) {
    for (let j = 1; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        // x-directed edge from (i,j,k) to (i+1,j,k)
        const a = grid.at(i, j, k), b = grid.at(i + 1, j, k);
        if (a < 0 !== b < 0) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), a < 0);
      }
    }
  }
  for (let k = 1; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 1; i < cx; i++) {
        const a = grid.at(i, j, k), b = grid.at(i, j + 1, k);
        if (a < 0 !== b < 0) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), a < 0);
      }
    }
  }
  for (let k = 0; k < cz; k++) {
    for (let j = 1; j < cy; j++) {
      for (let i = 1; i < cx; i++) {
        const a = grid.at(i, j, k), b = grid.at(i, j, k + 1);
        if (a < 0 !== b < 0) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), a < 0);
      }
    }
  }

  const positions = new Float32Array(pos);
  const normals = new Float32Array(positions.length);
  for (let v = 0; v < positions.length; v += 3) {
    grid.gradient(positions[v], positions[v + 1], positions[v + 2], normals, v);
  }
  return { positions, normals, indices: new Uint32Array(idx) };
}
