# Cloth Try-On: milestone tasks

Repo: https://github.com/SuHaifeng/cloth-tryon (private)

Starting point: one parametric mannequin (male/female, 5 sliders, 6 presets per sex, 6 skin
tones, SDF baked to a grid, surface-nets mesh), one T-shirt drafted from the body measurements as
two sewn panels, a small-steps XPBD solver (edge stretch, cross-edge bending, seams, SDF body
collision with friction, 4 fabric presets) and a Three.js viewer with an orbit camera. A 4k-vertex
T-shirt steps in about 10 ms and an 8k one in about 19 ms on one thread. Everything below is
deliberately missing.

Each task is one milestone, sized at 3+ hours of real back-and-forth. Tasks 1 to 3 change the
solver and the garment model, so do them first and in order. Tasks 4 to 6 can be done in any
order after that. For each task there is a scope, what "done" means, and things to check yourself
during the session so you have concrete feedback to give.

Reminders:
- The guidelines ban AI-polished writing in anything you type on the platform. Treat these as your
  planning notes and write your actual messages to the model in your own words.
- Physics and simulation projects are only allowed if you have the domain knowledge to judge the
  output. Be ready to discuss XPBD compliance, substeps, and why a constraint behaves the way it does.
- The desktop has no internet. `three` and `delaunator` come from the npm mirror; anything new
  (for example `pg`) has to be on the mirror too.

---

## Task 1: Solver quality: self-collision, anisotropy, proper bending

**Scope**
- Self-collision with a spatial hash (cell size about the cloth thickness, rebuilt each substep or
  every few substeps). Vertex-vertex repulsion first, then vertex-triangle if needed. Skip pairs
  that are close in the rest mesh (1-ring and 2-ring neighbours).
- Replace the isotropic edge springs with warp/weft-aware constraints: per-triangle strain
  constraints (or separate warp, weft and shear distance sets) so denim can be stiff along the
  grain and give on the bias, and knit stretches more one way than the other. Grain direction comes
  from the panel's 2D space.
- Dihedral-angle bending instead of the opposite-vertex distance, with compliance per fabric.
- Weld seam vertices once sewing finishes, or add strain limiting, so the seam-corner hot spots
  (60 % stretch at the side neck point and underarm today) go away.
- Re-tune the four fabric presets with a test you can measure: a 1 m square of each fabric dropped
  over a 30 cm disc (a drape-coefficient style test), and sag of a strip held at two corners.

**Done means**
- A test folds a panel onto itself (or drops a long strip on a table) and checks no two
  non-neighbour vertices end closer than the thickness.
- Max edge strain on the T-shirt after drape is under 15 %, 99th percentile under 5 %.
- The four fabrics give clearly different drape-test numbers, in the right order (silk drapes most,
  denim least).
- Step time for the 8k-vertex T-shirt with self-collision still under 33 ms (`npm run bench`).

**Things to check and push back on**
- Grab the sleeve end (or force the arm into the torso) and see if the cloth passes through itself.
- Does the spatial hash cost scale with vertex count, or does it blow up when the cloth bunches up?
  Ask for the numbers.
- Ask why the bending stiffness of the dihedral constraint depends on mesh resolution, and whether
  the presets will look the same at 4k and 8k vertices.

---

## Task 2: Garment library: six pattern types

**Scope**
- Generalise `PatternSpec`: named seam edges instead of numbered ones, notches for matching,
  per-panel grain line, and a garment "draft" function per type that takes body measurements plus
  style parameters (length, ease, sleeve length, neckline).
- Panel placement around the body: wrap panels onto cylinders around the torso, arms and legs
  instead of the flat front/back planes, so sleeves and trouser legs start around the limb.
- Draft these: T-shirt with set-in sleeves (replace the cut-on sleeve), shirt (button placket as
  an overlapping seam, simple collar), pants (front/back legs, crotch seam, waistband), skirt
  (A-line and pencil), dress, jacket (lined or not, collar).
- A garment picker in the UI.

**Done means**
- Every type drapes on all 12 presets without seams staying open, without vertices inside the body,
  and with 4k to 8k vertices. That should be a parametrised test.
- Pants: the crotch seam sits on the body, legs do not cross through each other.
- A few style variants per type (short/long sleeve, mini/midi skirt) so the library can later be
  grown to 200+ garments by combining type, style, fabric and colour.

**Things to check and push back on**
- Put pants on the "Round" male preset and the "Pear" female preset. Does the waistband sit at the
  waist or slide down? Is there a wedgie at the crotch?
- Look at the shirt collar from above. Does it stand, or flop because bending is too weak?
- Ask how a new garment type would be added, and whether that is a data file or code.

---

## Task 3: Layering, tuck-in and full-outfit performance

**Scope**
- Outfits of up to 4 layers (for example tank top, shirt, jacket, pants). Simulate inner to outer:
  each settled inner layer becomes a collider for the next one with a thickness offset. Decide
  with the model whether inner layers keep simulating (two-way) or are frozen (one-way) and why.
- Collision against a deforming cloth layer: a triangle-mesh collider through the spatial hash
  from Task 1, or a per-frame SDF of the inner layer.
- Tuck-in: a constraint that keeps the shirt hem inside the waistband, with a toggle for
  tucked/untucked.
- Re-drape on change: when you swap a garment or move a body slider, start from the current state
  (morph the body SDF over a few frames and let the cloth follow) instead of from flat panels.
  Target: back at rest in under 3 seconds.
- Move the solver into Web Workers with SharedArrayBuffer and split the work across 4 cores
  (graph colouring of constraints, or one layer per worker where it is safe).

**Done means**
- A 4-layer outfit of about 25k cloth vertices steps in at most 66 ms, and a single 8k-vertex
  garment in at most 33 ms, on the 4-core desktop. Bench script prints both.
- Tests: no outer-layer vertex ends inside an inner layer; the tucked hem stays below the waistband.
- Changing waist by 10 cm reaches rest (max speed under a threshold) in under 3 s.

**Things to check and push back on**
- Put a jacket over a shirt and look at the cuffs and collar. Do layers poke through each other?
- Swap the inner shirt while the jacket is on. What happens to the jacket?
- Ask how the worker split avoids two threads writing the same vertex, and look at the speed-up.
  If 4 workers are less than 2.5x faster, ask why.

---

## Task 4: Rendering: fabric shading and contact shadows

**Scope**
- Fabric materials per preset: weave/knit normal maps generated procedurally in a shader or a
  canvas (no downloaded textures), sheen tuned per fabric, slight subsurface look for thin silk.
- Soft ambient occlusion where layers overlap and where cloth touches the body: per-vertex AO from
  the distance to the inner layer or the body SDF, blended in the shader. Compare with a
  screen-space AO pass and keep the one that looks better at 30 fps.
- Smooth normals across welded seams; visible seam lines (a stitch texture strip along seam
  edges).
- Use the panel UVs so a texture placed on a panel shows the right way up and at the right scale.

**Done means**
- The four fabrics are recognisable from a still screenshot with the colour set to grey.
- No visible normal crease along seams.
- Render time stays under 8 ms per frame on the desktop browser (Chrome, software GL if that is all
  there is), measured in the HUD.

**Things to check and push back on**
- Zoom into the armpit and the waistband. Is the AO dark where it should be and nowhere else?
- Rotate under the key light. Does the sheen look like fabric or like plastic?
- Ask how the AO term is computed and what it costs per frame.

---

## Task 5: From a flat photo to a garment texture

This is the hardest part of the project. Use classical image processing only: training or running
ML models is not allowed under the guidelines.

**Scope**
- Upload a photo of a garment laid flat (make your own test photos, or draw synthetic ones).
- Background removal: colour/edge based segmentation (for example GrabCut-style graph cut or flood
  fill from the borders in Lab space), cleaned up with morphology, giving a cutout and a mask.
- Garment landmarks from the contour: neck, shoulder points, sleeve ends, underarms, hem corners,
  found from contour curvature and the garment type.
- Warp the cutout onto each pattern panel: map photo landmarks to panel outline landmarks with a
  thin-plate spline or piecewise affine warp, front photo to front panel, mirrored or a second
  photo for the back.
- Remove baked-in lighting from the photo (divide by a low-frequency blur) so the renderer's
  lighting and shadows are not doubled.
- Automatic colour tag: k-means in Lab on the mask pixels, map the main cluster to a named colour.

**Done means**
- Tests on synthetic images: a drawn T-shirt shape on a noisy background is segmented with IoU
  over 0.95, and the landmarks land within a few pixels of the known points.
- A striped shirt photo keeps the stripes straight and continuous across the side seams after
  draping (look at it).
- The colour tag matches what you would call the colour on at least 9 of 10 test photos.

**Things to check and push back on**
- Use a photo with a white shirt on a white sheet. How does the segmentation fail, and what does
  the UI let you do about it (a brush to fix the mask)?
- Take a photo with a strong shadow across the garment. Is the shadow still on the 3D garment?
- Ask how the warp handles sleeves that are folded in the photo.

---

## Task 6: Wardrobe with PostgreSQL

**Scope**
- A Node + TypeScript API server (Express or Fastify) with PostgreSQL (installed on the desktop,
  start it yourself). Tables for garments (type, pattern parameters, fabric, texture image,
  tags), tags (colour, category, season), outfits (ordered layers) and bodies (saved measurements).
- Migrations and a seed script that generates a library of 200+ garments across the 6 pattern
  types and 8+ categories (t-shirts, shirts, trousers, jeans, skirts, dresses, jackets, coats) by
  combining style parameters, fabrics and colours.
- Wardrobe UI: grid of garment thumbnails (rendered offscreen), filters by tag, upload flow from
  Task 5, saved outfits as tabs, and a side-by-side comparison view with two viewports sharing the
  camera.

**Done means**
- Restart the server and the browser: wardrobe, outfits and the current body are all still there.
- API integration tests against a real test database (create, tag, filter, save outfit, delete
  a garment that is used in an outfit).
- Filtering 200+ garments by colour and season is instant in the UI.

**Things to check and push back on**
- What happens when you delete a garment that is in a saved outfit? Ask what you want to happen.
- Open the comparison view with two 4-layer outfits. Does the frame rate halve? Ask whether the
  second outfit needs to simulate live or can be a settled snapshot.
- Check that image uploads are size-limited and stored outside the database or in it, and ask why.
