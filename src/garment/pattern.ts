// 2D sewing-pattern panels and their triangulation.
//
// A panel is a closed polygon in its own 2D space (metres). Edges are numbered
// by their start corner: edge i runs from outline[i] to outline[i+1]. Seams
// refer to panels by name and edges by index.

import Delaunator from 'delaunator';

export type Vec2 = [number, number];

export interface Panel {
  name: string;
  outline: Vec2[]; // counter-clockwise
  /** Where the panel's 2D origin goes and how it is oriented before simulation. */
  placement: { origin: [number, number, number]; xAxis: [number, number, number]; yAxis: [number, number, number] };
}

export interface SeamSpec {
  a: { panel: string; edge: number };
  b: { panel: string; edge: number };
  /** true when edge b runs in the opposite direction to edge a. */
  reversed: boolean;
}

export interface PatternSpec {
  name: string;
  panels: Panel[];
  seams: SeamSpec[];
}

export interface PanelMesh {
  uv: Float32Array; // 2D pattern coordinates, 2 per vertex
  triangles: Uint32Array;
  /** Vertex indices along each outline edge, corners included at both ends. */
  edgeVerts: number[][];
}

export function polygonArea(poly: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export function pointInPolygon(x: number, y: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - a[0]) * dx + (py - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}

/**
 * Triangulate a panel with roughly equilateral triangles of edge `spacing`.
 * Boundary edges are resampled evenly (so two edges of equal length get the
 * same number of vertices, which makes seams pair up 1:1), the interior is a
 * hexagonal lattice, and Delaunator does the connectivity. Triangles whose
 * centroid falls outside the outline are dropped, which handles the concave
 * corners of sleeves and necklines.
 */
export function triangulatePanel(panel: Panel, spacing: number): PanelMesh {
  const poly = panel.outline;
  const pts: number[] = [];
  const edgeVerts: number[][] = [];
  const n = poly.length;

  const cornerIndex: number[] = [];
  for (let i = 0; i < n; i++) {
    cornerIndex.push(pts.length / 2);
    pts.push(poly[i][0], poly[i][1]);
  }
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const segs = Math.max(1, Math.round(len / spacing));
    const list = [cornerIndex[i]];
    for (let s = 1; s < segs; s++) {
      const t = s / segs;
      list.push(pts.length / 2);
      pts.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    }
    list.push(cornerIndex[(i + 1) % n]);
    edgeVerts.push(list);
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const rowH = (spacing * Math.sqrt(3)) / 2;
  let row = 0;
  for (let y = minY + rowH * 0.5; y < maxY; y += rowH, row++) {
    const off = row % 2 ? spacing / 2 : 0;
    for (let x = minX + off; x < maxX; x += spacing) {
      if (!pointInPolygon(x, y, poly)) continue;
      let dmin = Infinity;
      for (let i = 0; i < n && dmin > 0.6 * spacing; i++) dmin = Math.min(dmin, distToSegment(x, y, poly[i], poly[(i + 1) % n]));
      if (dmin > 0.6 * spacing) pts.push(x, y);
    }
  }

  const del = new Delaunator(Float64Array.from(pts));
  const tris: number[] = [];
  const t = del.triangles;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i], b = t[i + 1], c = t[i + 2];
    const cx = (pts[2 * a] + pts[2 * b] + pts[2 * c]) / 3;
    const cy = (pts[2 * a + 1] + pts[2 * b + 1] + pts[2 * c + 1]) / 3;
    if (!pointInPolygon(cx, cy, poly)) continue;
    const area2 = (pts[2 * b] - pts[2 * a]) * (pts[2 * c + 1] - pts[2 * a + 1]) - (pts[2 * c] - pts[2 * a]) * (pts[2 * b + 1] - pts[2 * a + 1]);
    if (Math.abs(area2) < 0.02 * spacing * spacing) continue; // collinear slivers on straight edges
    // Delaunator emits clockwise triangles in a y-up frame; store them CCW.
    tris.push(a, c, b);
  }
  return { uv: Float32Array.from(pts), triangles: Uint32Array.from(tris), edgeVerts };
}
