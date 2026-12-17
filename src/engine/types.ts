import type { Rgb } from '../data/zones';
import type { SpeciesId } from '../data/species';

export type HueKey = 'cyan' | 'pink' | 'lime' | 'violet' | 'gold';

export interface JellyEntity {
  id: string;
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  speed: number;
  hue: HueKey;
  tilt: number;
  seed: number;
  excite: number;
  hitX: number;
  hitY: number;
  hitR: number;
  hidden: boolean;
  leftOnly?: boolean;
}

export interface MantaEntity {
  id: string;
  cxN: number;
  cyN: number;
  rxN: number;
  ryN: number;
  a0: number;
  dir: number;
  speed: number;
  sizePx: number;
  phase: number;
  alpha: number;
  excite: number;
  x: number;
  y: number;
  rot: number;
  hitR: number;
  seed: number;
  hidden: boolean;
}

export interface FishEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  hue: number;
  orbit: number;
  spread: number;
  tail: number;
}

export interface ShoalEntity {
  fish: FishEntity[];
  homeNx: number;
  homeNy: number;
  homeX: number;
  homeY: number;
  baseHomeX: number;
  baseHomeY: number;
  feedUntil: number;
  feedX: number;
  feedY: number;
  excite: number;
  hitX: number;
  hitY: number;
  hitR: number;
  hidden: boolean;
}

export interface SiphoEntity {
  hx: number;
  hy: number;
  x: number;
  y: number;
  length: number;
  phase: number;
  alpha: number;
  excite: number;
  seed: number;
  hitX: number;
  hitY: number;
  hitR: number;
  hidden: boolean;
}

export interface CuttleEntity {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  phase: number;
  alpha: number;
  targetAlpha: number;
  excite: number;
  size: number;
  hueShift: number;
  dartVX: number;
  dartVY: number;
  hitX: number;
  hitY: number;
  hitR: number;
  hidden: boolean;
}

export interface EelPoint {
  x: number;
  y: number;
}

export interface EelEntity {
  x: number;
  y: number;
  alpha: number;
  excite: number;
  phase: number;
  spine: EelPoint[];
  hitX: number;
  hitY: number;
  hitR: number;
  hidden: boolean;
}

export interface WhaleEntity {
  active: boolean;
  t: number;
  duration: number;
  x: number;
  y: number;
  rot: number;
  scale: number;
  alpha: number;
  discovered: boolean;
  tailX: number;
  tailY: number;
  passed: number; // number of completed passes
}

export interface MoteParticle {
  x: number;
  y: number;
  z: number; // 0.2 .. 1.4
  vx: number;
  vy: number;
  size: number;
  phase: number;
  tone: number;
  twinkle: number;
}

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rgb: Rgb;
  drag: number;
  rise: number;
  kind: 'crumb' | 'spark' | 'wake';
  twinkle: number;
}

export interface BloomSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  tone: number;
}

export interface SonarPulse {
  x: number;
  y: number;
  radius: number;
  prev: number;
  speed: number;
  maxRadius: number;
  age: number;
  duration: number;
  hit: Set<string>;
}

export interface RippleSlot {
  x: number;
  y: number;
  age: number;
  strength: number;
  active: boolean;
}

export interface FanSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  d: number; // 0..1, depth from base (sway amount)
  hue: number; // 0..1 color blend
}

export interface FanTip {
  x: number;
  y: number;
  phase: number;
  size: number;
  hue: number;
}

export interface FanCluster {
  nx: number;
  ny: number;
  height: number;
  spread: number;
  phase: number;
  depth: 'far' | 'near';
  sway: number;
  segments: FanSegment[];
  tips: FanTip[];
}

export interface KelpStrand {
  nx: number;
  ny: number;
  height: number;
  width: number;
  sway: number;
  phase: number;
  depth: 'far' | 'near';
}

export interface HoverInfo {
  species: SpeciesId;
  entityId: string;
  x: number;
  y: number;
  radius: number;
}

export interface BokehParticle {
  nx: number;
  ny: number;
  z: number;
  size: number;
  phase: number;
  tone: number;
  dir: number;
}
