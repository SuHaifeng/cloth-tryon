# cloth-tryon

Real-time cloth simulation for virtual try-on. A hand-written XPBD solver drapes
sewing-pattern garments onto a procedural, parametric mannequin, rendered with
Three.js in the browser. CPU only, no downloaded assets.

This is the starting point: one body, one garment, one layer. See
`task-plan.md` for what comes next.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit + drape tests (headless, Node)
npm run bench      # solver step and body rebuild timings
npm run build      # type check + production bundle
```

## What works

- **Mannequin** (`src/body`): male and female bodies from an analytic SDF (lofted
  elliptical torso + tapered capsules + ellipsoid head), A-pose. Sliders for
  height, chest/bust, waist, hips and shoulder width; 6 presets per sex; 6 skin
  tones. The SDF is baked to a 1.4 cm grid and the render mesh (~20-30k
  triangles) is extracted from that grid with surface nets, so the collision
  body and the visible body are the same shape.
- **Garment** (`src/garment`): a T-shirt drafted from the body measurements as
  two 2D panels (front, back, cut-on sleeves). Panels are triangulated
  (resampled boundary + hex lattice + Delaunator), placed flat in front of and
  behind the body, and sewn by seam constraints.
- **Solver** (`src/sim/xpbd.ts`): small-steps XPBD (15 substeps, 1 iteration).
  Edge distance constraints for stretch/shear, cross-edge distance constraints
  for bending, seam constraints that ramp to zero length during a 0.6 s sewing
  phase (gravity off), and SDF body collision with friction. Fabric presets for
  cotton, denim, silk and knit.
- **Viewer** (`src/render`, `src/ui`): orbit camera, soft shadows, sheen fabric
  material, HUD with step time, seam gap and max speed.

## Not built yet

Self-collision, other garment types, layering and tuck-in, re-drape on body
change without starting over, photo upload and texture mapping, the wardrobe
(PostgreSQL, tags, outfits, comparison), worker threads.

## Numbers (4-core laptop-class CPU, Node 22, single thread)

| what | time |
| --- | --- |
| solver step, T-shirt ~4k verts | ~10 ms |
| solver step, T-shirt ~8k verts | ~19 ms |
| body rebuild (bake + mesh) | ~170 ms |

## Known issues

- The worst stretched edges (up to ~60 %) sit at seam corners: the side neck
  point and the underarm, where two seams meet. The 99th percentile is under 10 %.
- Seam vertices are not welded after sewing, so normals show a faint crease
  along the seams.
- Changing the body restarts the drape from flat panels.
- The T-shirt is a cut-on-sleeve block, which looks boxy under the arms.

## Layout

```
src/body/      params + presets, analytic SDF, SDF grid, surface nets, mannequin
src/garment/   pattern types + triangulation, assembly into one cloth mesh, T-shirt draft
src/sim/       fabrics, XPBD solver
src/render/    Three.js viewer
src/ui/        control panel
tests/         vitest: body shape, triangulation, full drape
bench/         timing script
```
