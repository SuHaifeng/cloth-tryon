// A signed distance field baked onto a regular grid, sampled with trilinear
// interpolation. This is what the cloth solver collides against.

import type { Sdf } from './bodySdf';

export class SdfGrid {
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly data: Float32Array;

  constructor(
    readonly origin: [number, number, number],
    readonly cell: number,
    dims: [number, number, number],
    data?: Float32Array,
  ) {
    [this.nx, this.ny, this.nz] = dims;
    this.data = data ?? new Float32Array(this.nx * this.ny * this.nz);
  }

  static bake(sdf: Sdf, min: [number, number, number], max: [number, number, number], cell: number): SdfGrid {
    // One cell of padding so the surface never touches the grid border.
    const origin: [number, number, number] = [min[0] - cell, min[1] - cell, min[2] - cell];
    const dims: [number, number, number] = [
      Math.ceil((max[0] - min[0]) / cell) + 3,
      Math.ceil((max[1] - min[1]) / cell) + 3,
      Math.ceil((max[2] - min[2]) / cell) + 3,
    ];
    const g = new SdfGrid(origin, cell, dims);
    let idx = 0;
    for (let k = 0; k < g.nz; k++) {
      const z = origin[2] + k * cell;
      for (let j = 0; j < g.ny; j++) {
        const y = origin[1] + j * cell;
        for (let i = 0; i < g.nx; i++) {
          g.data[idx++] = sdf(origin[0] + i * cell, y, z);
        }
      }
    }
    return g;
  }

  index(i: number, j: number, k: number): number {
    return i + this.nx * (j + this.ny * k);
  }

  at(i: number, j: number, k: number): number {
    return this.data[i + this.nx * (j + this.ny * k)];
  }

  /**
   * Trilinear sample. Outside the grid we return a positive distance (to the
   * clamped point plus the distance to the box), which is all collision needs.
   */
  sample(x: number, y: number, z: number): number {
    const fx = (x - this.origin[0]) / this.cell;
    const fy = (y - this.origin[1]) / this.cell;
    const fz = (z - this.origin[2]) / this.cell;
    const mx = this.nx - 1.0001, my = this.ny - 1.0001, mz = this.nz - 1.0001;
    const cx = fx < 0 ? 0 : fx > mx ? mx : fx;
    const cy = fy < 0 ? 0 : fy > my ? my : fy;
    const cz = fz < 0 ? 0 : fz > mz ? mz : fz;
    const i = cx | 0, j = cy | 0, k = cz | 0;
    const tx = cx - i, ty = cy - j, tz = cz - k;
    const nx = this.nx, nxy = this.nx * this.ny;
    const d = this.data;
    const b = i + nx * j + nxy * k;
    const c00 = d[b] * (1 - tx) + d[b + 1] * tx;
    const c10 = d[b + nx] * (1 - tx) + d[b + nx + 1] * tx;
    const c01 = d[b + nxy] * (1 - tx) + d[b + nxy + 1] * tx;
    const c11 = d[b + nxy + nx] * (1 - tx) + d[b + nxy + nx + 1] * tx;
    const v = (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
    const ox = (fx - cx) * this.cell, oy = (fy - cy) * this.cell, oz = (fz - cz) * this.cell;
    const out = Math.sqrt(ox * ox + oy * oy + oz * oz);
    return out > 0 ? v + out : v;
  }

  /** Central-difference gradient, normalised. Writes into `out`. */
  gradient(x: number, y: number, z: number, out: Float32Array | number[], offset = 0): void {
    const h = this.cell * 0.5;
    const gx = this.sample(x + h, y, z) - this.sample(x - h, y, z);
    const gy = this.sample(x, y + h, z) - this.sample(x, y - h, z);
    const gz = this.sample(x, y, z + h) - this.sample(x, y, z - h);
    const len = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    out[offset] = gx / len;
    out[offset + 1] = gy / len;
    out[offset + 2] = gz / len;
  }
}
