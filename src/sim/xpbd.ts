// XPBD cloth solver, small-steps flavour: many substeps with one constraint
// iteration each (Macklin et al. 2019, "Small Steps in Physics Simulation").
//
// Constraints in this first version:
//   - stretch: distance constraint on every mesh edge (rest length from the
//     2D pattern, so the triangulated lattice's diagonals also carry shear)
//   - bending: distance constraint across every interior edge, between the two
//     vertices opposite it
//   - seams: zero-length distance between paired vertices; the rest length
//     ramps from the initial gap to 0 during the sewing phase
//   - body collision: push out along the SDF gradient, with simple friction
//
// Not here yet: self-collision, layer collision, anisotropic (warp/weft)
// stretch and shear, dihedral bending, multithreading.

import type { SdfGrid } from '../body/sdfGrid';
import type { ClothMesh } from '../garment/assemble';
import type { Fabric } from './fabrics';

export interface SolverOptions {
  substeps: number;
  gravity: number;
  thickness: number; // collision offset from the body surface, metres
  sewTime: number; // seconds over which seams close; gravity is off meanwhile
}

export const DEFAULT_SOLVER: SolverOptions = { substeps: 15, gravity: -9.81, thickness: 0.006, sewTime: 0.6 };

export interface SolverStats {
  time: number; // simulated seconds since reset
  lastStepMs: number;
  maxSeamGap: number;
  maxSpeed: number;
  sewn: boolean;
}

interface DistanceSet {
  ids: Uint32Array; // 2 per constraint
  rest: Float32Array;
}

export class ClothSolver {
  readonly n: number;
  readonly x: Float32Array;
  readonly prev: Float32Array;
  readonly v: Float32Array;
  readonly invMass: Float32Array;
  readonly stretch: DistanceSet;
  readonly bend: DistanceSet;
  readonly seams: DistanceSet;
  private seamStart: Float32Array;
  private normal = new Float32Array(3);
  stats: SolverStats = { time: 0, lastStepMs: 0, maxSeamGap: Infinity, maxSpeed: 0, sewn: false };

  constructor(
    readonly mesh: ClothMesh,
    public fabric: Fabric,
    public collider: SdfGrid,
    public opts: SolverOptions = DEFAULT_SOLVER,
  ) {
    this.n = mesh.positions.length / 3;
    this.x = mesh.positions.slice();
    this.prev = mesh.positions.slice();
    this.v = new Float32Array(this.n * 3);
    this.invMass = new Float32Array(this.n);
    this.computeMasses();
    const { stretch, bend } = buildTopology(mesh);
    this.stretch = stretch;
    this.bend = bend;
    this.seams = { ids: mesh.seamPairs.slice(), rest: new Float32Array(mesh.seamPairs.length / 2) };
    this.seamStart = new Float32Array(this.seams.rest.length);
    for (let c = 0; c < this.seamStart.length; c++) {
      this.seamStart[c] = dist(this.x, this.seams.ids[2 * c], this.seams.ids[2 * c + 1]);
    }
  }

  private computeMasses(): void {
    const mass = new Float32Array(this.n);
    const uv = this.mesh.uv, t = this.mesh.triangles;
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i], b = t[i + 1], c = t[i + 2];
      const area = Math.abs(
        (uv[2 * b] - uv[2 * a]) * (uv[2 * c + 1] - uv[2 * a + 1]) - (uv[2 * c] - uv[2 * a]) * (uv[2 * b + 1] - uv[2 * a + 1]),
      ) / 2;
      const m = (area * this.fabric.density) / 3;
      mass[a] += m; mass[b] += m; mass[c] += m;
    }
    for (let i = 0; i < this.n; i++) this.invMass[i] = mass[i] > 0 ? 1 / mass[i] : 0;
  }

  setFabric(f: Fabric): void {
    this.fabric = f;
    this.computeMasses();
  }

  step(dt: number): void {
    const t0 = performance.now();
    const { substeps, gravity, thickness, sewTime } = this.opts;
    const h = dt / substeps;
    const f = this.fabric;
    const x = this.x, p = this.prev, v = this.v, w = this.invMass, n = this.n;
    const damp = Math.exp(-f.damping * h);

    for (let s = 0; s < substeps; s++) {
      const time = this.stats.time + (s + 1) * h;
      const sewing = time < sewTime;
      const g = sewing ? 0 : gravity;
      // Ramp seam rest lengths to zero while sewing.
      const ramp = sewing ? 1 - time / sewTime : 0;
      for (let c = 0; c < this.seams.rest.length; c++) this.seams.rest[c] = this.seamStart[c] * ramp;

      for (let i = 0; i < n; i++) {
        if (w[i] === 0) continue;
        const k = 3 * i;
        v[k + 1] += g * h;
        p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
        x[k] += v[k] * h; x[k + 1] += v[k + 1] * h; x[k + 2] += v[k + 2] * h;
      }

      solveDistance(x, w, this.stretch, f.stretchCompliance / (h * h));
      solveDistance(x, w, this.bend, f.bendCompliance / (h * h));
      solveDistance(x, w, this.seams, 0); // last, so seams win ties with stretch
      this.collide(thickness, f.friction);

      for (let i = 0; i < 3 * n; i++) v[i] = ((x[i] - p[i]) / h) * damp;
    }

    this.stats.time += dt;
    this.stats.sewn = this.stats.time >= sewTime;
    let gap = 0;
    for (let c = 0; c < this.seams.rest.length; c++) gap = Math.max(gap, dist(x, this.seams.ids[2 * c], this.seams.ids[2 * c + 1]));
    let vmax = 0;
    for (let i = 0; i < n; i++) {
      const k = 3 * i;
      vmax = Math.max(vmax, v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]);
    }
    this.stats.maxSeamGap = gap;
    this.stats.maxSpeed = Math.sqrt(vmax);
    this.stats.lastStepMs = performance.now() - t0;
  }

  private collide(thickness: number, friction: number): void {
    const x = this.x, p = this.prev, g = this.collider, nrm = this.normal;
    for (let i = 0; i < this.n; i++) {
      const k = 3 * i;
      const d = g.sample(x[k], x[k + 1], x[k + 2]) - thickness;
      if (d >= 0) continue;
      g.gradient(x[k], x[k + 1], x[k + 2], nrm);
      x[k] -= nrm[0] * d; x[k + 1] -= nrm[1] * d; x[k + 2] -= nrm[2] * d;
      // Friction: remove part of the tangential motion of this substep.
      const dx = x[k] - p[k], dy = x[k + 1] - p[k + 1], dz = x[k + 2] - p[k + 2];
      const dn = dx * nrm[0] + dy * nrm[1] + dz * nrm[2];
      const tx = dx - dn * nrm[0], ty = dy - dn * nrm[1], tz = dz - dn * nrm[2];
      x[k] -= tx * friction; x[k + 1] -= ty * friction; x[k + 2] -= tz * friction;
    }
  }

  /** Smallest body SDF value over all cloth vertices (negative = penetrating). */
  minBodyDistance(): number {
    let m = Infinity;
    for (let i = 0; i < this.n; i++) m = Math.min(m, this.collider.sample(this.x[3 * i], this.x[3 * i + 1], this.x[3 * i + 2]));
    return m;
  }

  /**
   * Relative edge stretch against the pattern length at quantile q (1 = max).
   * The worst edges currently sit at seam corners (neck point, underarm).
   */
  strain(q = 1): number {
    const { ids, rest } = this.stretch;
    const e = new Float32Array(rest.length);
    for (let c = 0; c < rest.length; c++) e[c] = dist(this.x, ids[2 * c], ids[2 * c + 1]) / rest[c] - 1;
    e.sort();
    return e[Math.min(e.length - 1, Math.floor(q * e.length))];
  }
}

function dist(x: Float32Array, a: number, b: number): number {
  const dx = x[3 * a] - x[3 * b], dy = x[3 * a + 1] - x[3 * b + 1], dz = x[3 * a + 2] - x[3 * b + 2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** One Gauss-Seidel pass over a set of distance constraints (lambda reset per substep). */
function solveDistance(x: Float32Array, w: Float32Array, set: DistanceSet, alphaTilde: number): void {
  const ids = set.ids, rest = set.rest;
  for (let c = 0; c < rest.length; c++) {
    const a = ids[2 * c], b = ids[2 * c + 1];
    const wa = w[a], wb = w[b];
    const wsum = wa + wb;
    if (wsum === 0) continue;
    const ka = 3 * a, kb = 3 * b;
    const dx = x[ka] - x[kb], dy = x[ka + 1] - x[kb + 1], dz = x[ka + 2] - x[kb + 2];
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-9) continue;
    const C = len - rest[c];
    const dl = -C / (wsum + alphaTilde);
    const sx = (dx / len) * dl, sy = (dy / len) * dl, sz = (dz / len) * dl;
    x[ka] += sx * wa; x[ka + 1] += sy * wa; x[ka + 2] += sz * wa;
    x[kb] -= sx * wb; x[kb + 1] -= sy * wb; x[kb + 2] -= sz * wb;
  }
}

/** Unique edges (stretch) and opposite-vertex pairs across interior edges (bending). */
export function buildTopology(mesh: ClothMesh): { stretch: DistanceSet; bend: DistanceSet } {
  const t = mesh.triangles, uv = mesh.uv;
  const edgeOpp = new Map<number, number>(); // edge key -> first opposite vertex
  const n = mesh.positions.length / 3;
  const sIds: number[] = [];
  const bIds: number[] = [];
  const key = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  for (let i = 0; i < t.length; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = t[i + e], b = t[i + ((e + 1) % 3)], o = t[i + ((e + 2) % 3)];
      const k = key(a, b);
      const prev = edgeOpp.get(k);
      if (prev === undefined) {
        edgeOpp.set(k, o);
        sIds.push(a, b);
      } else {
        bIds.push(prev, o);
      }
    }
  }
  const restOf = (ids: number[]) => {
    const r = new Float32Array(ids.length / 2);
    for (let c = 0; c < r.length; c++) {
      const a = ids[2 * c], b = ids[2 * c + 1];
      r[c] = Math.hypot(uv[2 * a] - uv[2 * b], uv[2 * a + 1] - uv[2 * b + 1]);
    }
    return r;
  };
  return {
    stretch: { ids: Uint32Array.from(sIds), rest: restOf(sIds) },
    bend: { ids: Uint32Array.from(bIds), rest: restOf(bIds) },
  };
}
