// Per-fabric material presets. Compliance is the inverse of stiffness in XPBD
// (m/N here), so smaller numbers mean stiffer cloth.

export interface Fabric {
  name: string;
  density: number; // kg/m^2
  stretchCompliance: number;
  bendCompliance: number;
  friction: number; // 0..1, fraction of tangential motion removed on contact
  damping: number; // 1/s, velocity damping
  color: string;
}

export const FABRICS: Record<string, Fabric> = {
  cotton: { name: 'Cotton jersey', density: 0.16, stretchCompliance: 2e-8, bendCompliance: 2e-5, friction: 0.4, damping: 1.0, color: '#c9d6e8' },
  denim: { name: 'Denim', density: 0.38, stretchCompliance: 5e-9, bendCompliance: 2e-6, friction: 0.5, damping: 1.2, color: '#3b5a85' },
  silk: { name: 'Silk', density: 0.07, stretchCompliance: 2e-8, bendCompliance: 2e-4, friction: 0.15, damping: 0.6, color: '#e8c9d8' },
  knit: { name: 'Knit', density: 0.22, stretchCompliance: 4e-6, bendCompliance: 4e-5, friction: 0.5, damping: 1.0, color: '#8a9a6b' },
};
