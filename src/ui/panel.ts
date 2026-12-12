// Plain-DOM control panel. Kept framework-free on purpose; the wardrobe UI
// will probably want a framework when it arrives.

import { LIMITS, PRESETS, SKIN_TONES, type BodyParams, type Sex } from '../body/params';
import { FABRICS } from '../sim/fabrics';

export interface PanelCallbacks {
  onBody(params: BodyParams, shapeChanged: boolean): void;
  onFabric(key: string): void;
  onRedrape(): void;
  onPause(paused: boolean): void;
}

type Measure = keyof typeof LIMITS;
const LABELS: Record<Measure, string> = {
  height: 'Height',
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  shoulders: 'Shoulders',
};

export function buildPanel(root: HTMLElement, initial: BodyParams, fabric: string, cb: PanelCallbacks): void {
  let params = { ...initial };
  root.innerHTML = '';

  const h = (tag: string, attrs: Record<string, string> = {}, text = '') => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    return el;
  };

  root.append(h('h2', {}, 'Body'));
  const sexSel = h('select') as HTMLSelectElement;
  for (const s of ['female', 'male']) sexSel.append(h('option', { value: s }, s === 'female' ? 'Female' : 'Male'));
  sexSel.value = params.sex;
  const presetSel = h('select') as HTMLSelectElement;
  root.append(sexSel, presetSel);

  const sliders = new Map<Measure, { input: HTMLInputElement; value: HTMLElement }>();
  for (const key of Object.keys(LIMITS) as Measure[]) {
    const [lo, hi] = LIMITS[key];
    const label = h('label', { class: 'slider' });
    const input = h('input', { type: 'range', min: String(lo), max: String(hi), step: '1' }) as HTMLInputElement;
    const value = h('span');
    label.append(h('span', {}, LABELS[key]), input, value);
    root.append(label);
    sliders.set(key, { input, value });
    input.addEventListener('input', () => {
      params = { ...params, [key]: Number(input.value) };
      value.textContent = `${input.value}`;
      presetSel.value = '';
      scheduleBody();
    });
  }

  const fillPresets = () => {
    presetSel.innerHTML = '';
    presetSel.append(h('option', { value: '' }, 'Custom'));
    PRESETS[params.sex].forEach((p, i) => presetSel.append(h('option', { value: String(i) }, p.name)));
  };
  const syncSliders = () => {
    for (const [key, s] of sliders) {
      s.input.value = String(params[key]);
      s.value.textContent = String(params[key]);
    }
  };
  fillPresets();
  presetSel.value = '0';
  syncSliders();

  sexSel.addEventListener('change', () => {
    params = { ...PRESETS[sexSel.value as Sex][0].params, skinTone: params.skinTone };
    fillPresets();
    presetSel.value = '0';
    syncSliders();
    cb.onBody(params, true);
  });
  presetSel.addEventListener('change', () => {
    if (presetSel.value === '') return;
    params = { ...PRESETS[params.sex][Number(presetSel.value)].params, skinTone: params.skinTone };
    syncSliders();
    cb.onBody(params, true);
  });

  // Rebuilding the SDF takes a few hundred ms, so wait until the slider rests.
  let timer = 0;
  const scheduleBody = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => cb.onBody(params, true), 250);
  };

  root.append(h('h2', {}, 'Skin tone'));
  const sw = h('div', { class: 'swatches' });
  SKIN_TONES.forEach((c, i) => {
    const b = h('button', { class: 'swatch', title: c }) as HTMLButtonElement;
    b.style.background = c;
    if (i === params.skinTone) b.classList.add('on');
    b.addEventListener('click', () => {
      params = { ...params, skinTone: i };
      sw.querySelectorAll('.swatch').forEach((el) => el.classList.remove('on'));
      b.classList.add('on');
      cb.onBody(params, false);
    });
    sw.append(b);
  });
  root.append(sw);

  root.append(h('h2', {}, 'Garment'));
  const garmentSel = h('select', { disabled: '' }) as HTMLSelectElement;
  garmentSel.append(h('option', {}, 'T-shirt'));
  const fabricSel = h('select') as HTMLSelectElement;
  for (const [k, f] of Object.entries(FABRICS)) fabricSel.append(h('option', { value: k }, f.name));
  fabricSel.value = fabric;
  fabricSel.addEventListener('change', () => cb.onFabric(fabricSel.value));
  root.append(garmentSel, fabricSel);

  root.append(h('h2', {}, 'Simulation'));
  const row = h('div', { class: 'row' });
  const redrape = h('button', {}, 'Re-drape');
  const pause = h('button', {}, 'Pause');
  let paused = false;
  redrape.addEventListener('click', () => cb.onRedrape());
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Resume' : 'Pause';
    cb.onPause(paused);
  });
  row.append(redrape, pause);
  root.append(row);
}
