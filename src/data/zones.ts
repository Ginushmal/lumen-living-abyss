export type Rgb = [number, number, number];

export interface Palette {
  top: Rgb;
  mid: Rgb;
  deep: Rgb;
  ray: Rgb;
  glow: Rgb;
  accent: Rgb;
  rayStrength: number;
  caustic: number;
  ember: number;
}

export interface ZoneDef {
  id: string;
  label: string;
  anchor: number; // metres shown at the detent
  range: string;
  descriptor: string;
  temperature: number;
  accent: string;
  palette: Palette;
}

const srgb = (hex: string): Rgb => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const makePalette = (
  top: string,
  mid: string,
  deep: string,
  ray: string,
  glow: string,
  accent: string,
  rayStrength: number,
  caustic: number,
  ember = 0,
): Palette => ({
  top: srgb(top),
  mid: srgb(mid),
  deep: srgb(deep),
  ray: srgb(ray),
  glow: srgb(glow),
  accent: srgb(accent),
  rayStrength,
  caustic,
  ember,
});

export const ZONES: ZoneDef[] = [
  {
    id: 'sunlight',
    label: 'Sunlight',
    anchor: 40,
    range: '0 – 200 m',
    descriptor: 'The bright roof of the world.',
    temperature: 21.4,
    accent: '#ffd685',
    palette: makePalette('#0f6b7a', '#073f54', '#031a29', '#b8fff4', '#6ff5dc', '#ffd685', 1.18, 1.0),
  },
  {
    id: 'twilight',
    label: 'Twilight',
    anchor: 620,
    range: '200 – 1,000 m',
    descriptor: 'The last blue before the dark.',
    temperature: 9.8,
    accent: '#7fe9f4',
    palette: makePalette('#083f5b', '#042235', '#020b15', '#8ae2fb', '#5fe6f7', '#ff8fb8', 0.86, 0.36),
  },
  {
    id: 'midnight',
    label: 'Midnight',
    anchor: 1840,
    range: '1,000 – 4,000 m',
    descriptor: 'Where the sun becomes a rumour.',
    temperature: 3.6,
    accent: '#6ff5ea',
    palette: makePalette('#062b43', '#03192b', '#01050b', '#5fe2ec', '#66f7ee', '#ff66a8', 0.66, 0.0),
  },
  {
    id: 'abyssal',
    label: 'Abyssal',
    anchor: 4980,
    range: '4,000 – 6,000 m',
    descriptor: 'A pressure you could lean against.',
    temperature: 2.1,
    accent: '#a7a2ff',
    palette: makePalette('#0e1936', '#080e22', '#02030b', '#7189ff', '#9697ff', '#ffb870', 0.38, 0.0),
  },
  {
    id: 'hadal',
    label: 'Hadal',
    anchor: 10916,
    range: '6,000 – 11,000 m',
    descriptor: 'Eleven kilometres down, the dark has weight.',
    temperature: 1.4,
    accent: '#ff9a8a',
    palette: makePalette('#24102c', '#100718', '#030107', '#ff8a9c', '#ff9d6f', '#ffe0a8', 0.3, 0.0, 1.0),
  },
];

export const MAX_T = ZONES.length - 1;

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function paletteAt(t: number): Palette {
  const tt = clamp(t, 0, MAX_T);
  const i0 = Math.min(Math.floor(tt), MAX_T - 1);
  const i1 = i0 + 1;
  const f = tt - i0;
  const a = ZONES[i0].palette;
  const b = ZONES[i1].palette;
  return {
    top: mixRgb(a.top, b.top, f),
    mid: mixRgb(a.mid, b.mid, f),
    deep: mixRgb(a.deep, b.deep, f),
    ray: mixRgb(a.ray, b.ray, f),
    glow: mixRgb(a.glow, b.glow, f),
    accent: mixRgb(a.accent, b.accent, f),
    rayStrength: lerp(a.rayStrength, b.rayStrength, f),
    caustic: lerp(a.caustic, b.caustic, f),
    ember: lerp(a.ember, b.ember, f),
  };
}

/** Piecewise-linear conversion from detent position (0..4) to metres. */
export function depthAt(t: number): number {
  const tt = clamp(t, 0, MAX_T);
  const i0 = Math.min(Math.floor(tt), MAX_T - 1);
  const i1 = i0 + 1;
  const f = tt - i0;
  return Math.round(lerp(ZONES[i0].anchor, ZONES[i1].anchor, f));
}

export function zoneIndexAt(t: number): number {
  return Math.round(clamp(t, 0, MAX_T));
}

export function temperatureAt(t: number): number {
  const tt = clamp(t, 0, MAX_T);
  const i0 = Math.min(Math.floor(tt), MAX_T - 1);
  const i1 = i0 + 1;
  const f = tt - i0;
  return lerp(ZONES[i0].temperature, ZONES[i1].temperature, f);
}

export function formatDepth(metres: number): string {
  return metres.toLocaleString('en-US');
}

/** Smooth weights (0..1) of a zone at position t, used for creature presence. */
export function zoneWeight(t: number, index: number): number {
  const d = Math.abs(clamp(t, 0, MAX_T) - index);
  return clamp(1 - d, 0, 1);
}

export interface AudioZone {
  drone: number[];
  scale: number[];
}

export const AUDIO_ZONES: AudioZone[] = [
  {
    drone: [73.42, 110.0, 185.0, 220.0],
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99],
  },
  {
    drone: [82.41, 123.47, 164.81, 246.94],
    scale: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0],
  },
  {
    drone: [55.0, 82.41, 130.81, 164.81, 196.0],
    scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
  },
  {
    drone: [61.74, 92.5, 146.83, 185.0, 220.0],
    scale: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
  },
  {
    drone: [43.65, 65.41, 103.83, 155.56, 207.65],
    scale: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46],
  },
];
