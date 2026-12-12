// Body measurements are in centimetres (what a person would type in),
// everything downstream works in metres.

export type Sex = 'male' | 'female';

export interface BodyParams {
  sex: Sex;
  height: number; // cm, crown to floor
  chest: number; // cm girth; bust girth for female bodies
  waist: number; // cm girth at natural waist
  hips: number; // cm girth at widest point of the seat
  shoulders: number; // cm, shoulder width point to point (biacromial + soft tissue)
  skinTone: number; // index into SKIN_TONES
}

export const SKIN_TONES = [
  '#f6d7c3',
  '#eac0a0',
  '#d29e7c',
  '#b07a55',
  '#8a5a3c',
  '#5e3b28',
] as const;

export interface BodyPreset {
  name: string;
  params: Omit<BodyParams, 'skinTone'>;
}

const m = (name: string, height: number, chest: number, waist: number, hips: number, shoulders: number): BodyPreset => ({
  name,
  params: { sex: 'male', height, chest, waist, hips, shoulders },
});
const f = (name: string, height: number, chest: number, waist: number, hips: number, shoulders: number): BodyPreset => ({
  name,
  params: { sex: 'female', height, chest, waist, hips, shoulders },
});

export const PRESETS: Record<Sex, BodyPreset[]> = {
  male: [
    m('Average', 176, 98, 84, 98, 45),
    m('Slim', 180, 88, 74, 90, 42),
    m('Athletic', 182, 106, 80, 98, 49),
    m('Broad', 178, 112, 98, 106, 50),
    m('Round', 172, 110, 106, 108, 46),
    m('Short stocky', 166, 102, 92, 100, 45),
  ],
  female: [
    f('Average', 164, 90, 72, 98, 39),
    f('Petite', 156, 82, 64, 88, 36),
    f('Pear', 165, 86, 68, 106, 37),
    f('Hourglass', 167, 98, 68, 100, 39),
    f('Apple', 162, 100, 90, 100, 40),
    f('Tall athletic', 178, 90, 70, 96, 42),
  ],
};

export const LIMITS = {
  height: [140, 210],
  chest: [70, 140],
  waist: [55, 130],
  hips: [75, 140],
  shoulders: [32, 56],
} as const satisfies Record<string, readonly [number, number]>;

export function defaultBody(sex: Sex = 'female'): BodyParams {
  return { ...PRESETS[sex][0].params, skinTone: 1 };
}
