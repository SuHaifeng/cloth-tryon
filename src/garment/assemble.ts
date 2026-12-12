// Turn a sewing pattern into one simulation mesh: triangulate each panel,
// lift it into 3D with its placement frame, and list seam vertex pairs.

import { triangulatePanel, type PatternSpec } from './pattern';

export interface ClothMesh {
  name: string;
  positions: Float32Array; // initial 3D positions, 3 per vertex
  uv: Float32Array; // pattern-space coordinates (metres), 2 per vertex
  triangles: Uint32Array;
  /** Pairs of vertex indices that the seam constraints pull together. */
  seamPairs: Uint32Array;
  panelOffsets: { name: string; start: number; count: number }[];
}

export function assemble(pattern: PatternSpec, spacing: number): ClothMesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const tris: number[] = [];
  const offsets: ClothMesh['panelOffsets'] = [];
  const edgeVerts = new Map<string, number[][]>();

  for (const panel of pattern.panels) {
    const pm = triangulatePanel(panel, spacing);
    const base = pos.length / 3;
    const { origin, xAxis, yAxis } = panel.placement;
    const count = pm.uv.length / 2;
    for (let i = 0; i < count; i++) {
      const u = pm.uv[2 * i], v = pm.uv[2 * i + 1];
      pos.push(
        origin[0] + xAxis[0] * u + yAxis[0] * v,
        origin[1] + xAxis[1] * u + yAxis[1] * v,
        origin[2] + xAxis[2] * u + yAxis[2] * v,
      );
      uv.push(u, v);
    }
    // Keep triangle winding facing outward: if the panel's frame is mirrored
    // relative to the outward direction (back panels), flip the triangles.
    // "Outward" here means away from the body's vertical axis.
    const nx = xAxis[1] * yAxis[2] - xAxis[2] * yAxis[1];
    const nz = xAxis[0] * yAxis[1] - xAxis[1] * yAxis[0];
    const outward = nx * origin[0] + nz * origin[2] >= 0;
    for (let t = 0; t < pm.triangles.length; t += 3) {
      const a = pm.triangles[t] + base, b = pm.triangles[t + 1] + base, c = pm.triangles[t + 2] + base;
      if (outward) tris.push(a, b, c);
      else tris.push(a, c, b);
    }
    edgeVerts.set(panel.name, pm.edgeVerts.map((e) => e.map((i) => i + base)));
    offsets.push({ name: panel.name, start: base, count });
  }

  const pairs: number[] = [];
  const seen = new Set<string>();
  for (const seam of pattern.seams) {
    const ea = edgeVerts.get(seam.a.panel)?.[seam.a.edge];
    const ebRaw = edgeVerts.get(seam.b.panel)?.[seam.b.edge];
    if (!ea || !ebRaw) throw new Error(`bad seam ${seam.a.panel}:${seam.a.edge} - ${seam.b.panel}:${seam.b.edge}`);
    const eb = seam.reversed ? [...ebRaw].reverse() : ebRaw;
    // Pair by normalised arc position; with equal edge lengths this is 1:1.
    const [long, short, longIsA] = ea.length >= eb.length ? [ea, eb, true] : [eb, ea, false];
    for (let i = 0; i < long.length; i++) {
      const t = long.length === 1 ? 0 : i / (long.length - 1);
      const j = Math.round(t * (short.length - 1));
      const va = longIsA ? long[i] : short[j];
      const vb = longIsA ? short[j] : long[i];
      const key = va < vb ? `${va}-${vb}` : `${vb}-${va}`;
      if (va === vb || seen.has(key)) continue;
      seen.add(key);
      pairs.push(va, vb);
    }
  }

  return {
    name: pattern.name,
    positions: Float32Array.from(pos),
    uv: Float32Array.from(uv),
    triangles: Uint32Array.from(tris),
    seamPairs: Uint32Array.from(pairs),
    panelOffsets: offsets,
  };
}
