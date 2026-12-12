import { buildMannequin, type Mannequin } from './body/mannequin';
import { SKIN_TONES, defaultBody, type BodyParams } from './body/params';
import { assemble } from './garment/assemble';
import { draftTShirt } from './garment/tshirt';
import { Viewer } from './render/viewer';
import { FABRICS } from './sim/fabrics';
import { ClothSolver } from './sim/xpbd';
import { buildPanel } from './ui/panel';

const CLOTH_SPACING = 0.015; // metres between cloth vertices

const viewer = new Viewer(document.getElementById('view')!);
const hud = document.getElementById('hud')!;

let params: BodyParams = defaultBody('female');
let fabricKey = 'cotton';
let body: Mannequin;
let solver: ClothSolver;
let paused = false;
let bodyMs = 0;

function rebuildBody(): void {
  const t0 = performance.now();
  body = buildMannequin(params);
  bodyMs = performance.now() - t0;
  viewer.setBody(body.mesh, SKIN_TONES[params.skinTone]);
}

function redrape(): void {
  const mesh = assemble(draftTShirt(body), CLOTH_SPACING);
  solver = new ClothSolver(mesh, FABRICS[fabricKey], body.sdf);
  viewer.setCloth(mesh, solver.x, FABRICS[fabricKey].color);
}

rebuildBody();
redrape();

buildPanel(document.getElementById('panel')!, params, fabricKey, {
  onBody(p, shapeChanged) {
    params = p;
    if (shapeChanged) {
      rebuildBody();
      redrape();
    } else {
      viewer.setSkin(SKIN_TONES[p.skinTone]);
    }
  },
  onFabric(key) {
    fabricKey = key;
    solver.setFabric(FABRICS[key]);
    viewer.setFabricColor(FABRICS[key].color);
  },
  onRedrape: redrape,
  onPause(p) {
    paused = p;
  },
});

let avgMs = 0;
function frame(): void {
  if (!paused) {
    solver.step(1 / 60);
    viewer.updateCloth();
    avgMs = avgMs * 0.9 + solver.stats.lastStepMs * 0.1;
  }
  const s = solver.stats;
  const tris = body.mesh.indices.length / 3;
  hud.textContent =
    `body   ${tris.toLocaleString()} tris, built in ${bodyMs.toFixed(0)} ms\n` +
    `cloth  ${solver.n.toLocaleString()} verts\n` +
    `step   ${avgMs.toFixed(1)} ms (${solver.opts.substeps} substeps)\n` +
    `t      ${s.time.toFixed(1)} s  ${s.sewn ? 'sewn' : 'sewing'}\n` +
    `seam   ${(s.maxSeamGap * 1000).toFixed(1)} mm max gap\n` +
    `vmax   ${s.maxSpeed.toFixed(2)} m/s${s.sewn && s.maxSpeed < 0.05 ? '  (at rest)' : ''}`;
  viewer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
