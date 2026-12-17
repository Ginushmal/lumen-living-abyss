import { AudioEngine } from '../audio/AudioEngine';
import { SPECIES_BY_ID, TOTAL_SPECIES, type SpeciesId } from '../data/species';
import {
  AUDIO_ZONES,
  ZONES,
  depthAt,
  formatDepth,
  paletteAt,
  zoneWeight,
  type Palette,
  type Rgb,
} from '../data/zones';
import { BackgroundGL } from './BackgroundGL';
import * as D from './draw';
import type {
  BloomSpark,
  BurstParticle,
  CuttleEntity,
  EelEntity,
  FanCluster,
  FishEntity,
  HoverInfo,
  JellyEntity,
  KelpStrand,
  MantaEntity,
  MoteParticle,
  RippleSlot,
  ShoalEntity,
  SiphoEntity,
  SonarPulse,
  WhaleEntity,
  HueKey,
} from './types';
import { TAU, clamp, lerp, mixRgb, mulberry32, rgba, smoothstep, wrap } from './utils';

export type MilestoneName = 'move' | 'light' | 'sonar' | 'dive';
export type EngineMode = 'arrival' | 'exploring' | 'photo';

export interface ResonanceInfo {
  count: number;
  known: number;
  needed: number;
  outcome: 'progress' | 'too-few-known' | 'cooldown' | 'already';
}

export interface EngineCallbacks {
  onDiscover(id: SpeciesId): void;
  onMilestone(name: MilestoneName): void;
  onDepthRequest(t: number): void;
  onBloom(): void;
  onResonance(info: ResonanceInfo): void;
  onWhaleStart(): void;
  onWhaleEnd(): void;
  onRequestExplore(): void;
  onReady(): void;
}

export interface EngineOptions {
  glCanvas: HTMLCanvasElement;
  stageCanvas: HTMLCanvasElement;
  initialKnown: SpeciesId[];
  initialClicks: number;
  reducedMotion: boolean;
  callbacks: EngineCallbacks;
}

const BLOOM_EVERY = 5;
const WHALE_KNOWN_NEEDED = 5;
const WHALE_DURATION = 21;
const SONAR_COOLDOWN = 0.45;
const SONAR_RESONANCE_WINDOW = 8;
const MAX_BURST = 460;

const GOLD: Rgb = [1.0, 0.84, 0.58];
const ICE: Rgb = [0.86, 0.97, 1.0];

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export class Engine {
  readonly audio: AudioEngine;
  private glCanvas: HTMLCanvasElement;
  private stageCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bg: BackgroundGL;
  private bgLost = false;
  private callbacks: EngineCallbacks;

  private W = 0;
  private H = 0;
  private dpr = 1;
  private narrow = false;
  private coarse = false;
  private software = false;
  private reducedMotion: boolean;
  private mode: EngineMode = 'arrival';
  private uiBlocked = false;

  private rand = mulberry32(0x1abe11);
  private layoutRand = mulberry32(0x5eed42);

  private raf = 0;
  private lastTs = 0;
  private time = 0;
  private ambientTime = 0;
  private paused = false;
  private destroyed = false;
  private readyFired = false;
  private resizeRaf = 0;
  private wheelAccum = 0;

  // depth
  private depthTarget = 2;
  private depthCurrent = 2;
  private zoneIndex = 2;
  private depthInitialized = false;

  // discovery / progression
  private known = new Set<SpeciesId>();
  private clicks = 0;
  private lastClickX = 0;
  private lastClickY = 0;
  private bloomActive = false;
  private bloomTime = 0;
  private bloomEnv = 0;
  private sonarTimes: number[] = [];
  private leviathanCooldownUntil = 0;
  private milestones = new Set<MilestoneName>();

  // pointer
  private pointer = {
    rawX: 0,
    rawY: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    active: false,
    down: false,
    fine: true,
    overUI: false,
    movedDist: 0,
    lastMoveX: 0,
    lastMoveY: 0,
    hasMoved: false,
  };
  private lastActivity = 0;
  private cuttleHomeSet = false;
  private lastSceneX = 0;
  private lastSceneY = 0;

  // entities
  private jellies: JellyEntity[] = [];
  private mantas: MantaEntity[] = [];
  private shoal!: ShoalEntity;
  private sipho!: SiphoEntity;
  private leftColony!: SiphoEntity;
  private leftShoal!: ShoalEntity;
  private leftReveal = 0;
  private bokeh: Array<{ nx: number; ny: number; z: number; size: number; phase: number; tone: number; dir: number }> = [];
  private cuttle!: CuttleEntity;
  private eel!: EelEntity;
  private whale: WhaleEntity = {
    active: false, t: 0, duration: WHALE_DURATION, x: 0, y: 0, rot: 0, scale: 1, alpha: 0, discovered: false,
    tailX: 0, tailY: 0, passed: 0,
  };
  private whaleTrailAcc = 0;

  private motes: MoteParticle[] = [];
  private bursts: BurstParticle[] = [];
  private bloomSparks: BloomSpark[] = [];
  private pulses: SonarPulse[] = [];
  private fans: FanCluster[] = [];
  private kelp: KelpStrand[] = [];
  private ripples: RippleSlot[] = [
    { x: 0, y: 0, age: 0, strength: 0, active: false },
    { x: 0, y: 0, age: 0, strength: 0, active: false },
    { x: 0, y: 0, age: 0, strength: 0, active: false },
    { x: 0, y: 0, age: 0, strength: 0, active: false },
  ];
  private rippleCursor = 0;
  private rippleData = new Float32Array(16);

  private sonarFlash = 0;
  private hover: HoverInfo | null = null;
  private hoverSource = 0;

  private palette: Palette = paletteAt(2);

  constructor(opts: EngineOptions) {
    this.glCanvas = opts.glCanvas;
    this.stageCanvas = opts.stageCanvas;
    this.callbacks = opts.callbacks;
    this.reducedMotion = opts.reducedMotion;
    this.known = new Set(opts.initialKnown);
    this.clicks = Math.max(0, opts.initialClicks);
    const ctx = this.stageCanvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.bg = new BackgroundGL(this.glCanvas);
    this.audio = new AudioEngine();
    this.detectSoftwareRenderer();
    this.coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.pointer.fine = !this.coarse;
  }

  private detectSoftwareRenderer(): void {
    try {
      const gl = this.glCanvas.getContext('webgl2') as WebGL2RenderingContext | null;
      if (!gl) {
        this.software = true;
        return;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      this.software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
    } catch {
      this.software = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Lifecycle & listeners                                              */
  /* ------------------------------------------------------------------ */

  start(): void {
    this.resize(true);
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.stageCanvas.addEventListener('pointerdown', this.onStageDown);
    this.stageCanvas.addEventListener('contextmenu', this.onContextMenu);
    this.glCanvas.addEventListener('webglcontextlost', this.onContextLost as EventListener);
    this.glCanvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.lastTs = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.resizeRaf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.stageCanvas.removeEventListener('pointerdown', this.onStageDown);
    this.stageCanvas.removeEventListener('contextmenu', this.onContextMenu);
    this.glCanvas.removeEventListener('webglcontextlost', this.onContextLost as EventListener);
    this.glCanvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.audio.destroy();
    this.bg.destroy();
  }

  setMode(mode: EngineMode): void {
    if (mode === this.mode) return;
    const wasPhoto = this.mode === 'photo';
    this.mode = mode;
    if (wasPhoto || mode !== 'photo') this.lastActivity = this.time;
    if (wasPhoto && mode !== 'photo') this.cuttleHomeSet = false;
  }

  setUiBlocked(blocked: boolean): void {
    this.uiBlocked = blocked;
  }

  setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
  }

  setSoundEnabled(enabled: boolean): Promise<boolean> {
    if (enabled) {
      return this.audio.enable().then((ok) => {
        if (ok) this.audio.setZone(this.zoneIndex);
        return ok;
      });
    }
    this.audio.disable();
    return Promise.resolve(true);
  }

  setDepth(t: number, immediate = false): void {
    const next = clamp(t, 0, ZONES.length - 1);
    if (this.depthInitialized && Math.abs(next - this.depthTarget) > 0.01) this.milestone('dive');
    this.depthTarget = next;
    if (immediate || !this.depthInitialized) this.depthCurrent = next;
    this.depthInitialized = true;
    if (immediate) this.applyDepthInstant();
  }

  private applyDepthInstant(): void {
    const zi = clamp(Math.round(this.depthCurrent), 0, ZONES.length - 1);
    this.zoneIndex = zi;
    this.palette = paletteAt(this.depthCurrent);
    this.audio.setZone(zi);
  }

  celebrateArrival(): void {
    if (this.W < 10) return;
    const x = this.W * (this.narrow ? 0.55 : 0.65);
    const y = this.H * (this.narrow ? 0.34 : 0.43);
    this.spawnLightBurst(x, y, 34, true);
    this.addRipple(x, y);
    this.exciteNear(x, y, Math.max(this.W, this.H) * 0.55, 0.95);
    this.sonarFlash = Math.max(this.sonarFlash, 0.55);
    const pan = (x / this.W) * 2 - 1;
    this.audio.light(pan * 0.5, 0);
    this.audio.chime({ degree: 2, strength: 0.8, pan: 0.2, delay: 0.1, decay: 2.6 });
    this.audio.chime({ degree: 4, strength: 0.7, pan: -0.2, delay: 0.24, decay: 3.0 });
  }

  publicFireSonar(x?: number, y?: number): boolean {
    let px = x;
    let py = y;
    if (px === undefined || py === undefined) {
      if (this.pointer.active && this.pointer.fine && this.pointer.hasMoved && !this.pointer.overUI) {
        px = this.pointer.rawX;
        py = this.pointer.rawY;
      } else {
        px = this.lastSceneX;
        py = this.lastSceneY;
      }
    }
    return this.fireSonarAt(px, py);
  }

  publicReleaseLight(x?: number, y?: number): boolean {
    let px = x;
    let py = y;
    if (px === undefined || py === undefined) {
      if (this.pointer.active && this.pointer.fine && this.pointer.hasMoved && !this.pointer.overUI) {
        px = this.pointer.rawX;
        py = this.pointer.rawY;
      } else {
        px = this.lastSceneX;
        py = this.lastSceneY;
      }
    }
    this.lastSceneX = px;
    this.lastSceneY = py;
    this.handleClickAt(px, py, 1);
    return true;
  }

  resetJourney(): void {
    this.known.clear();
    this.clicks = 0;
    this.sonarTimes = [];
    this.bloomActive = false;
    this.bloomTime = 0;
    this.bloomEnv = 0;
    this.whale.active = false;
    this.whale.alpha = 0;
    this.pulses = [];
    this.bursts = [];
    this.milestones.clear();
  }

  /* ------------------------------------------------------------------ */
  /*  Layout & entities                                                  */
  /* ------------------------------------------------------------------ */

  private onResize = (): void => {
    if (this.destroyed) return;
    cancelAnimationFrame(this.resizeRaf);
    this.resizeRaf = requestAnimationFrame(() => {
      this.resize(false);
    });
  };

  private resize(first: boolean): void {
    const W = Math.max(1, document.documentElement.clientWidth || window.innerWidth || 1);
    const H = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
    const oldW = this.W;
    const oldH = this.H;
    const wasNarrow = this.narrow;
    this.W = W;
    this.H = H;
    // Short landscape viewports (phones on their side) use the compact scene layout too.
    this.narrow = W < 720 || H < 520;
    this.coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    // Keep the 2D stage inside a sane pixel budget on large / high-DPI displays.
    this.dpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4_800_000 / Math.max(1, W * H))));

    this.stageCanvas.width = Math.max(1, Math.round(W * this.dpr));
    this.stageCanvas.height = Math.max(1, Math.round(H * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const targetPixels = this.software ? 820000 : 2250000;
    const bgScale = Math.min(this.dpr, this.software ? 0.7 : 1.35, Math.sqrt(targetPixels / (W * H)));
    this.bg.resize(W * bgScale, H * bgScale);

    const rx = oldW > 0 ? W / oldW : 1;
    const ry = oldH > 0 ? H / oldH : 1;
    if (first || oldW === 0) {
      this.pointer.rawX = this.pointer.x = this.pointer.lastMoveX = W * (this.narrow ? 0.5 : 0.64);
      this.pointer.rawY = this.pointer.y = this.pointer.lastMoveY = H * (this.narrow ? 0.46 : 0.42);
      this.pointer.active = true;
      this.lastActivity = this.time;
      this.lastSceneX = W * (this.narrow ? 0.55 : 0.62);
      this.lastSceneY = H * (this.narrow ? 0.4 : 0.42);
    } else {
      this.pointer.rawX *= rx;
      this.pointer.rawY *= ry;
      this.pointer.x *= rx;
      this.pointer.y *= ry;
      this.pointer.lastMoveX *= rx;
      this.pointer.lastMoveY *= ry;
      this.lastSceneX *= rx;
      this.lastSceneY *= ry;
      for (const b of this.bursts) {
        b.x *= rx;
        b.y *= ry;
      }
      for (const p of this.pulses) {
        p.x *= rx;
        p.y *= ry;
      }
    }
    if (first || oldW === 0 || wasNarrow !== this.narrow) {
      this.initEntities();
    } else {
      this.reflow(rx, ry);
    }
  }

  /** Ordinary resizes (URL bar, window drag) reflow the living scene without respawning it. */
  private reflow(rx: number, ry: number): void {
    for (const j of this.jellies) {
      j.x *= rx;
      j.y *= ry;
      j.vx = 0;
      j.vy = 0;
      j.tilt = 0;
    }
    for (const m of this.mantas) {
      m.x *= rx;
      m.y *= ry;
    }
    for (const f of this.shoal.fish) {
      f.x *= rx;
      f.y *= ry;
      f.vx = 0;
      f.vy = 0;
    }
    this.shoal.homeX *= rx;
    this.shoal.homeY *= ry;
    this.shoal.feedX *= rx;
    this.shoal.feedY *= ry;
    this.shoal.hitX = this.shoal.homeX;
    this.shoal.hitY = this.shoal.homeY;
    for (const f of this.leftShoal.fish) {
      f.x *= rx;
      f.y *= ry;
      f.vx = 0;
      f.vy = 0;
    }
    this.leftShoal.homeX *= rx;
    this.leftShoal.homeY *= ry;
    this.leftShoal.hitX = this.leftShoal.homeX;
    this.leftShoal.hitY = this.leftShoal.homeY;
    this.sipho.x *= rx;
    this.sipho.y *= ry;
    this.leftColony.x *= rx;
    this.leftColony.y *= ry;
    this.cuttle.x *= rx;
    this.cuttle.y *= ry;
    this.cuttle.homeX *= rx;
    this.cuttle.homeY *= ry;
    this.cuttle.size = clamp(Math.min(this.W, this.H) * 0.118, 66, 106);
    this.cuttle.hitR = this.cuttle.size;
    this.cuttle.dartVX = 0;
    this.cuttle.dartVY = 0;
    this.eel.x *= rx;
    this.eel.y *= ry;
    for (const m of this.motes) {
      m.x *= rx;
      m.y *= ry;
    }
    for (const s of this.bloomSparks) {
      s.x *= rx;
      s.y *= ry;
    }
    const flora = D.createFlora(this.W, this.H);
    this.fans = flora.fans;
    this.kelp = flora.kelp;
  }

  private jellyPresence(): number {
    return 1;
  }

  private siphoPresence(): number {
    const t = this.depthCurrent;
    return clamp(
      0.04 * zoneWeight(t, 0) + 0.36 * zoneWeight(t, 1) + 1.0 * zoneWeight(t, 2) + 1.0 * zoneWeight(t, 3) + 0.92 * zoneWeight(t, 4),
      0.02,
      1,
    );
  }

  private eelPresence(): number {
    const t = this.depthCurrent;
    return clamp(0.03 * zoneWeight(t, 2) + 1.0 * zoneWeight(t, 3) + 1.0 * zoneWeight(t, 4), 0, 1);
  }

  private cuttlePresence(): number {
    const t = this.depthCurrent;
    return clamp(0.38 * zoneWeight(t, 1) + 1.0 * zoneWeight(t, 2) + 0.9 * zoneWeight(t, 3), 0, 1);
  }

  private initEntities(): void {
    const W = this.W;
    const H = this.H;
    const narrow = this.narrow;
    const minD = Math.min(W, H);
    const lr = this.layoutRand;

    // --- jellies -------------------------------------------------------------
    type JellySpec = { id: string; hx: number; hy: number; sizeK: number; min: number; max: number; hue: HueKey; phase: number; speed: number; left?: boolean };
    const specs: JellySpec[] = narrow
      ? [
          { id: 'jelly-hero', hx: 0.64, hy: 0.28, sizeK: 0.175, min: 58, max: 78, hue: 'cyan', phase: 0.3, speed: 1.12 },
          { id: 'jelly-pink', hx: 0.18, hy: 0.52, sizeK: 0.095, min: 34, max: 46, hue: 'pink', phase: 2.2, speed: 1.34 },
          { id: 'jelly-lime', hx: 0.86, hy: 0.57, sizeK: 0.06, min: 22, max: 30, hue: 'lime', phase: 4.1, speed: 1.52 },
          { id: 'jelly-violet', hx: 0.47, hy: 0.105, sizeK: 0.058, min: 22, max: 28, hue: 'violet', phase: 5.3, speed: 1.25 },
        ]
      : [
          { id: 'jelly-hero', hx: 0.69, hy: 0.375, sizeK: 0.158, min: 105, max: 165, hue: 'cyan', phase: 0.3, speed: 1.12 },
          { id: 'jelly-pink', hx: 0.565, hy: 0.61, sizeK: 0.088, min: 60, max: 92, hue: 'pink', phase: 2.2, speed: 1.34 },
          { id: 'jelly-lime', hx: 0.7, hy: 0.745, sizeK: 0.047, min: 34, max: 52, hue: 'lime', phase: 4.1, speed: 1.52 },
          { id: 'jelly-violet', hx: 0.79, hy: 0.135, sizeK: 0.048, min: 32, max: 48, hue: 'violet', phase: 5.3, speed: 1.25 },
          { id: 'jelly-gold', hx: 0.155, hy: 0.335, sizeK: 0.066, min: 48, max: 68, hue: 'gold', phase: 1.3, speed: 1.42, left: true },
          { id: 'jelly-cyan', hx: 0.066, hy: 0.64, sizeK: 0.047, min: 32, max: 48, hue: 'cyan', phase: 3.7, speed: 1.6, left: true },
        ];
    this.jellies = specs.map((s) => {
      const size = clamp(minD * s.sizeK, s.min, s.max);
      return {
        id: s.id, hx: s.hx, hy: s.hy,
        x: s.hx * W + (lr() - 0.5) * W * 0.025,
        y: s.hy * H + (lr() - 0.5) * H * 0.02,
        vx: 0, vy: 0, size, phase: s.phase, speed: s.speed, hue: s.hue,
        tilt: 0, seed: lr() * 100, excite: 0, hitX: 0, hitY: 0, hitR: size, hidden: false, leftOnly: s.left === true,
      };
    });

    // --- mantas: they keep to the open water, clear of the sounding line ------
    const m1Span = narrow ? clamp(W * 0.22, 70, 100) : clamp(W * 0.118, 118, 176);
    const m2Span = narrow ? 48 : clamp(W * 0.068, 72, 104);
    this.mantas = [
      {
        id: 'manta-a', cxN: narrow ? 0.6 : 0.615, cyN: narrow ? 0.2 : 0.255, rxN: narrow ? 0.42 : 0.195, ryN: narrow ? 0.12 : 0.135,
        a0: narrow ? -0.55 : -0.28, dir: -1, speed: 0.05, sizePx: m1Span, phase: 0.7, alpha: 1, excite: 0,
        x: 0, y: 0, rot: 0, hitR: m1Span * 0.82, seed: 3.2, hidden: false,
      },
      {
        id: 'manta-b', cxN: narrow ? 0.5 : 0.56, cyN: narrow ? 0.36 : 0.36, rxN: narrow ? 0.42 : 0.25, ryN: narrow ? 0.14 : 0.155,
        a0: narrow ? 5.4 : 5.55, dir: 1, speed: 0.07, sizePx: m2Span, phase: 3.1, alpha: 1, excite: 0,
        x: 0, y: 0, rot: 0, hitR: m2Span * 0.82, seed: 8.6, hidden: false,
      },
    ];

    // --- shoal ---------------------------------------------------------------
    const fishCount = narrow ? 34 : this.software || this.reducedMotion ? 46 : 60;
    const homeNx = narrow ? 0.64 : 0.755;
    const homeNy = narrow ? 0.405 : 0.505;
    const homeX = homeNx * W;
    const homeY = homeNy * H;
    const fish: FishEntity[] = [];
    for (let i = 0; i < fishCount; i++) {
      const hueRoll = lr();
      const hue = hueRoll < 0.6 ? 0 : hueRoll < 0.78 ? 1 : hueRoll < 0.9 ? 2 : 3;
      fish.push({
        x: homeX + (lr() - 0.5) * W * (narrow ? 0.24 : 0.17),
        y: homeY + (lr() - 0.5) * H * (narrow ? 0.15 : 0.11),
        vx: (lr() - 0.5) * 50,
        vy: (lr() - 0.5) * 30,
        size: narrow ? 3.5 + lr() * 1.9 : 4.7 + lr() * 2.7,
        phase: lr() * TAU,
        hue,
        orbit: (i / fishCount) * TAU + (lr() - 0.5) * 0.6,
        spread: 0.58 + lr() * 1.05,
        tail: lr() * TAU,
      });
    }
    this.shoal = {
      fish, homeNx, homeNy, homeX, homeY, baseHomeX: homeX, baseHomeY: homeY,
      feedUntil: -1, feedX: homeX, feedY: homeY, excite: 0.15, hitX: homeX, hitY: homeY, hitR: 140, hidden: false,
    };

    // --- left-side life: wakes when the hero dissolves into the deep ----------
    const reveal = this.mode === 'arrival' ? 0 : 1;
    const leftColonyLen = clamp(H * 0.31, 205, 325);
    this.leftColony = {
      hx: 0.235, hy: 0.986, x: 0.235 * W, y: 0.986 * H, length: leftColonyLen, phase: 4.3, alpha: 0,
      excite: 0, seed: 8.9, hitX: 0, hitY: 0, hitR: 80, hidden: true,
    };
    const leftCount = narrow ? 14 : this.software || this.reducedMotion ? 18 : 24;
    const leftHomeNx = narrow ? 0.2 : 0.225;
    const leftHomeNy = narrow ? 0.43 : 0.465;
    const leftFish: FishEntity[] = [];
    for (let i = 0; i < leftCount; i++) {
      const roll = lr();
      const hue = roll < 0.42 ? 1 : roll < 0.7 ? 0 : roll < 0.88 ? 3 : 2;
      leftFish.push({
        x: leftHomeNx * W + (lr() - 0.5) * W * (narrow ? 0.2 : 0.13),
        y: leftHomeNy * H + (lr() - 0.5) * H * (narrow ? 0.12 : 0.09),
        vx: 0, vy: 0,
        size: narrow ? 3.2 + lr() * 1.6 : 4.2 + lr() * 2.1,
        phase: lr() * TAU, hue,
        orbit: (i / leftCount) * TAU + (lr() - 0.5) * 0.7,
        spread: 0.55 + lr() * 0.9,
        tail: lr() * TAU,
      });
    }
    this.leftShoal = {
      fish: leftFish, homeNx: leftHomeNx, homeNy: leftHomeNy, homeX: leftHomeNx * W, homeY: leftHomeNy * H,
      baseHomeX: leftHomeNx * W, baseHomeY: leftHomeNy * H, feedUntil: -1, feedX: 0, feedY: 0, excite: 0.2,
      hitX: leftHomeNx * W, hitY: leftHomeNy * H, hitR: 100, hidden: false,
    };
    this.leftReveal = reveal;
    this.bokeh = Array.from({ length: narrow ? 7 : 14 }, () => ({
      nx: lr(), ny: lr(), z: 0.35 + lr() * 0.65, size: narrow ? 14 + lr() * 24 : 18 + lr() * 40, phase: lr() * TAU, tone: lr(), dir: lr() < 0.5 ? -1 : 1,
    }));

    // --- siphonophores -------------------------------------------------------
    const mainSiphoAlpha = narrow ? 0 : this.siphoPresence();
    this.sipho = {
      hx: narrow ? 0.8 : 0.872,
      hy: narrow ? 0.78 : 0.928,
      x: (narrow ? 0.8 : 0.872) * W,
      y: (narrow ? 0.78 : 0.928) * H,
      length: narrow ? clamp(H * 0.27, 190, 236) : clamp(H * 0.385, 240, 380),
      phase: 1.2, alpha: mainSiphoAlpha, excite: 0, seed: 5.7,
      hitX: 0, hitY: 0, hitR: 80, hidden: mainSiphoAlpha < 0.06,
    };

    // --- cuttlefish ----------------------------------------------------------
    const cuttleSize = clamp(minD * 0.118, 66, 106);
    const defaultHomeX = narrow ? W * 0.52 : W * 0.515;
    const defaultHomeY = narrow ? H * 0.58 : H * 0.63;
    this.cuttle = {
      x: defaultHomeX, y: defaultHomeY + 20, homeX: defaultHomeX, homeY: defaultHomeY, phase: 2.6, alpha: 0, targetAlpha: 0,
      excite: 0, size: cuttleSize, hueShift: lr(), dartVX: 0, dartVY: 0, hitX: 0, hitY: 0, hitR: cuttleSize, hidden: true,
    };
    this.cuttleHomeSet = false;

    // --- storm eel -----------------------------------------------------------
    this.eel = {
      x: 0, y: 0, alpha: this.eelPresence(), excite: 0, phase: 1.1, spine: [],
      hitX: 0, hitY: 0, hitR: 50, hidden: this.eelPresence() < 0.08,
    };

    // --- particles -----------------------------------------------------------
    const moteTarget = narrow ? 78 : this.software || this.reducedMotion ? 112 : 172;
    this.motes = Array.from({ length: moteTarget }, () => ({
      x: lr() * W, y: lr() * H, z: 0.2 + lr() * 1.22, vx: 0, vy: 0,
      size: 0.8 + lr() * 1.75, phase: lr() * TAU, tone: lr(), twinkle: 0.6 + lr() * 1.9,
    }));
    if (this.bloomSparks.length === 0) {
      const count = this.software ? 100 : 170;
      this.bloomSparks = Array.from({ length: count }, () => ({
        x: lr() * W, y: lr() * H, vx: (lr() - 0.5) * 10, vy: -2 - lr() * 6,
        phase: lr() * TAU, size: 1.1 + lr() * 2.6, tone: lr(),
      }));
    } else {
      for (const s of this.bloomSparks) {
        s.x = wrap(s.x, 0, W);
        s.y = wrap(s.y, 0, H);
      }
    }

    const flora = D.createFlora(W, H);
    this.fans = flora.fans;
    this.kelp = flora.kelp;

    // init whale position fields if first time
    if (this.whale.active) {
      this.whale.scale = narrow ? clamp((W * 1.02) / 1000, 0.3, 0.5) : clamp((W * 0.86) / 1000, 0.55, 1.42);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Input                                                              */
  /* ------------------------------------------------------------------ */

  private onStageDown = (e: PointerEvent): void => {
    if (this.destroyed) return;
    const rect = this.stageCanvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, this.W);
    const y = clamp(e.clientY - rect.top, 0, this.H);
    this.pointer.rawX = this.pointer.x = x;
    this.pointer.rawY = this.pointer.y = y;
    this.pointer.lastMoveX = x;
    this.pointer.lastMoveY = y;
    this.pointer.active = true;
    this.pointer.fine = e.pointerType === 'mouse' || e.pointerType === 'pen';
    this.pointer.hasMoved = this.pointer.hasMoved || this.pointer.fine;
    this.lastSceneX = x;
    this.lastSceneY = y;
    this.lastActivity = this.time;

    if (e.button === 2) {
      e.preventDefault();
      this.fireSonarAt(x, y);
      return;
    }
    if (e.button !== 0) return;
    this.pointer.down = true;
    const scale = e.pointerType === 'touch' ? 1.35 : 1.0;
    this.handleClickAt(x, y, scale);
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.destroyed) return;
    const target = e.target as Element | null;
    this.pointer.overUI = target !== this.stageCanvas;
    if (e.pointerType === 'touch') {
      // touch: no hover; just wake the cuttlefish timer gently
      if (e.target === this.stageCanvas) this.lastActivity = this.time;
      return;
    }
    this.pointer.fine = true;
    const x = e.clientX;
    const y = e.clientY;
    const dx = x - this.pointer.lastMoveX;
    const dy = y - this.pointer.lastMoveY;
    const moved = Math.hypot(dx, dy);
    if (moved > 0.1) {
      this.pointer.vx = dx * 28;
      this.pointer.vy = dy * 28;
      this.pointer.lastMoveX = x;
      this.pointer.lastMoveY = y;
      this.pointer.rawX = x;
      this.pointer.rawY = y;
      this.pointer.active = true;
      this.pointer.hasMoved = true;
      this.lastActivity = this.time;
      if (!this.pointer.overUI) {
        this.lastSceneX = x;
        this.lastSceneY = y;
        this.pointer.movedDist += moved;
        if (this.pointer.movedDist > 36) this.milestone('move');
      }
    }
    if (this.pointer.overUI) {
      this.pointer.down = false;
    }
  };

  private onPointerUp = (): void => {
    this.pointer.down = false;
  };

  private onBlur = (): void => {
    this.pointer.down = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.destroyed || this.uiBlocked || this.mode === 'photo') return;
    if (e.ctrlKey || e.metaKey) return; // leave pinch / ctrl-zoom to the browser
    const target = e.target as Element | null;
    if (target && target.closest('[data-scrollable="true"]')) return;
    e.preventDefault();
    if (this.mode === 'arrival') this.callbacks.onRequestExplore();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
    this.wheelAccum += e.deltaY * unit;
    while (this.wheelAccum >= 80) {
      this.wheelAccum -= 80;
      this.requestDepthStep(0.25);
    }
    while (this.wheelAccum <= -80) {
      this.wheelAccum += 80;
      this.requestDepthStep(-0.25);
    }
  };

  private requestDepthStep(delta: number): void {
    const next = clamp(this.depthTarget + delta, 0, ZONES.length - 1);
    if (Math.abs(next - this.depthTarget) > 0.001) {
      this.callbacks.onDepthRequest(next);
    }
  }

  private milestone(name: MilestoneName): void {
    if (this.milestones.has(name)) return;
    this.milestones.add(name);
    this.callbacks.onMilestone(name);
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      this.paused = true;
      cancelAnimationFrame(this.raf);
      this.audio.suspend();
    } else if (!this.destroyed) {
      this.paused = false;
      this.lastTs = 0;
      this.audio.resume();
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.bgLost = true;
  };

  private onContextRestored = (): void => {
    try {
      this.bg = new BackgroundGL(this.glCanvas);
      this.bgLost = false;
      const W = this.W;
      const H = this.H;
      const targetPixels = this.software ? 820000 : 2250000;
      const bgScale = Math.min(this.dpr, this.software ? 0.7 : 1.35, Math.sqrt(targetPixels / (W * H)));
      this.bg.resize(W * bgScale, H * bgScale);
    } catch {
      this.bgLost = true;
    }
  };

  /* ------------------------------------------------------------------ */
  /*  Interaction logic                                                  */
  /* ------------------------------------------------------------------ */

  private handleClickAt(x: number, y: number, scale = 1): void {
    this.lastClickX = x;
    this.lastClickY = y;
    this.pointer.x = x;
    this.pointer.y = y;
    this.milestone('light');

    const hit = this.pickScannable(x, y, scale);
    this.clicks += 1;
    this.spawnLightBurst(x, y, hit ? 15 : 25, false);
    this.addRipple(x, y);
    this.exciteNear(x, y, 350, 1);

    // feeding: the shoal turns toward the offered light
    this.shoal.feedUntil = this.time + 4.6;
    this.shoal.feedX = clamp(x, 46, this.W - 46);
    this.shoal.feedY = clamp(y, 64, this.H - 64);
    this.shoal.excite = Math.max(this.shoal.excite, 0.7);

    const pan = (x / this.W) * 2 - 1;
    if (hit) {
      const wasKnown = this.known.has(hit.species);
      this.exciteHit(hit, 1);
      this.spawnHitSparkles(hit);
      if (!wasKnown) {
        this.discover(hit.species);
      } else {
        this.audio.light(pan * 0.75);
        this.audio.chime({ degree: 3, strength: 0.7, pan: pan * 0.7, decay: 2.0 });
      }
    } else {
      this.audio.light(pan * 0.75);
    }

    if (this.clicks > 0 && this.clicks % BLOOM_EVERY === 0) {
      this.triggerBloom();
    }

    if (this.mode === 'arrival') {
      this.callbacks.onRequestExplore();
    }
  }

  private addRipple(x: number, y: number): void {
    const aspect = this.W / this.H;
    const px = (x / this.W - 0.5) * aspect;
    const py = 0.5 - y / this.H;
    const slot = this.ripples[this.rippleCursor % 4];
    slot.x = px;
    slot.y = py;
    slot.age = 0;
    slot.strength = 1;
    slot.active = true;
    this.rippleCursor += 1;
  }

  private spawnLightBurst(x: number, y: number, count: number, big: boolean): void {
    const accent = this.palette.accent;
    const glow = this.palette.glow;
    for (let i = 0; i < count; i++) {
      const ang = this.rand() * TAU;
      const speed = 24 + Math.pow(this.rand(), 1.35) * (big ? 300 : 200);
      const roll = this.rand();
      const rgb: Rgb =
        roll < 0.38 ? GOLD : roll < 0.68 ? accent : roll < 0.9 ? mixRgb(glow, ICE, 0.5) : ICE;
      this.bursts.push({
        x: x + (this.rand() - 0.5) * 8,
        y: y + (this.rand() - 0.5) * 8,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: 1.4 + this.rand() * (big ? 2.8 : 2.2),
        maxLife: 3.6,
        size: 1.35 + this.rand() * (big ? 4.0 : 3.1),
        rgb,
        drag: 1.45 + this.rand() * 1.2,
        rise: -4 - this.rand() * 11,
        kind: i % 4 === 0 ? 'spark' : 'crumb',
        twinkle: this.rand() * TAU,
      });
    }
    for (const p of this.bursts) p.maxLife = Math.max(p.maxLife, p.life);
    if (this.bursts.length > MAX_BURST) this.bursts.splice(0, this.bursts.length - MAX_BURST);
  }

  private spawnHitSparkles(hit: HoverInfo): void {
    const def = SPECIES_BY_ID[hit.species];
    const col: Rgb = [def.rgb[0] / 255, def.rgb[1] / 255, def.rgb[2] / 255];
    for (let i = 0; i < 14; i++) {
      const ang = this.rand() * TAU;
      const speed = 30 + this.rand() * 120;
      this.bursts.push({
        x: hit.x + (this.rand() - 0.5) * 24,
        y: hit.y + (this.rand() - 0.5) * 24,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 8,
        life: 1.3 + this.rand() * 1.8,
        maxLife: 3.1,
        size: 1.5 + this.rand() * 2.8,
        rgb: i % 3 === 0 ? GOLD : col,
        drag: 1.8,
        rise: -8,
        kind: 'spark',
        twinkle: this.rand() * TAU,
      });
    }
  }

  private exciteNear(x: number, y: number, radius: number, amount: number): void {
    const near = (cx: number, cy: number, extra = 0): number => clamp(1 - Math.max(0, Math.hypot(cx - x, cy - y) - extra) / radius, 0, 1);
    for (const j of this.jellies) j.excite = Math.max(j.excite, near(j.x, j.y, j.size) * amount);
    for (const m of this.mantas) m.excite = Math.max(m.excite, near(m.x, m.y, m.sizePx) * amount);
    this.shoal.excite = Math.max(this.shoal.excite, near(this.shoal.homeX, this.shoal.homeY, 100) * amount);
    this.leftShoal.excite = Math.max(this.leftShoal.excite, near(this.leftShoal.homeX, this.leftShoal.homeY, 90) * amount * this.leftReveal);
    this.sipho.excite = Math.max(this.sipho.excite, near(this.sipho.x - this.sipho.length * 0.14, this.sipho.y - this.sipho.length * 0.45, this.sipho.length * 0.35) * amount);
    this.leftColony.excite = Math.max(this.leftColony.excite, near(this.leftColony.x - this.leftColony.length * 0.14, this.leftColony.y - this.leftColony.length * 0.45, this.leftColony.length * 0.35) * amount);
    this.eel.excite = Math.max(this.eel.excite, near(this.eel.hitX || this.eel.x, this.eel.hitY || this.eel.y, 120) * amount);
    this.cuttle.excite = Math.max(this.cuttle.excite, near(this.cuttle.x, this.cuttle.y, 80) * amount);
  }

  private exciteHit(hit: HoverInfo, amount: number): void {
    const v = clamp(amount, 0, 1);
    switch (hit.species) {
      case 'aurelia': {
        const j = this.jellies.find((e) => e.id === hit.entityId);
        if (j) j.excite = Math.max(j.excite, v);
        break;
      }
      case 'manta': {
        const m = this.mantas.find((e) => e.id === hit.entityId);
        if (m) m.excite = Math.max(m.excite, v);
        break;
      }
      case 'vesper':
        this.shoal.excite = Math.max(this.shoal.excite, 1);
        this.leftShoal.excite = Math.max(this.leftShoal.excite, 1);
        break;
      case 'sipho':
        this.sipho.excite = Math.max(this.sipho.excite, v);
        this.leftColony.excite = Math.max(this.leftColony.excite, v);
        break;
      case 'sepia':
        this.cuttle.excite = Math.max(this.cuttle.excite, v);
        break;
      case 'anguilla':
        this.eel.excite = Math.max(this.eel.excite, v);
        break;
      case 'balaena':
        break;
      default:
        break;
    }
  }

  private discover(id: SpeciesId): boolean {
    if (this.known.has(id)) return false;
    this.known.add(id);
    this.audio.discover();
    this.callbacks.onDiscover(id);
    return true;
  }

  private triggerBloom(): void {
    this.bloomActive = true;
    this.bloomTime = 0;
    const W = this.W;
    const H = this.H;
    const count = this.software || this.narrow ? 110 : 175;
    this.bloomSparks = Array.from({ length: count }, () => ({
      x: this.rand() * W,
      y: this.rand() * H,
      vx: (this.rand() - 0.5) * 10,
      vy: -2 - this.rand() * 6,
      phase: this.rand() * TAU,
      size: 1.15 + this.rand() * 2.7,
      tone: this.rand(),
    }));
    for (const j of this.jellies) j.excite = Math.max(j.excite, 0.95);
    for (const m of this.mantas) m.excite = Math.max(m.excite, 0.9);
    this.shoal.excite = Math.max(this.shoal.excite, 0.9);
    this.leftShoal.excite = Math.max(this.leftShoal.excite, 0.9);
    this.sipho.excite = Math.max(this.sipho.excite, 0.95);
    this.leftColony.excite = Math.max(this.leftColony.excite, 0.95);
    this.eel.excite = Math.max(this.eel.excite, 0.8);
    this.cuttle.excite = Math.max(this.cuttle.excite, 0.8);
    this.audio.bloom();
    this.discover('noctiluca');
    this.callbacks.onBloom();
  }

  private fireSonarAt(x: number, y: number): boolean {
    const wallNow = performance.now() / 1000;
    if (wallNow - (this.lastSonarAt ?? -10) < SONAR_COOLDOWN) return false;
    this.lastSonarAt = wallNow;
    const diag = Math.hypot(this.W, this.H);
    const maxRadius = diag * 0.86;
    const speed = Math.max(this.W, this.H) * 0.64;
    this.pulses.push({
      x, y, radius: 12, prev: 0, speed, maxRadius, age: 0, duration: maxRadius / speed, hit: new Set<string>(),
    });
    if (this.pulses.length > 4) this.pulses.splice(0, this.pulses.length - 4);
    this.sonarFlash = 1;
    this.milestone('sonar');
    const pan = (x / this.W) * 2 - 1;
    this.audio.sonar(pan * 0.6);

    // the world listens and answers
    this.shoal.excite = 1;
    this.leftShoal.excite = 1;
    if (this.eel.alpha > 0.2) this.eel.excite = 1;
    if (this.cuttle.alpha > 0.3) this.cuttle.excite = 0.85;
    for (const j of this.jellies) j.excite = Math.max(j.excite, 0.72);
    for (const m of this.mantas) m.excite = Math.max(m.excite, 0.75);
    this.sipho.excite = Math.max(this.sipho.excite, 0.8);
    this.leftColony.excite = Math.max(this.leftColony.excite, 0.8);
    this.exciteNear(x, y, Math.max(this.W, this.H) * 0.7, 0.9);

    // small origin shimmer
    for (let i = 0; i < 10; i++) {
      const a = this.rand() * TAU;
      const sp = 30 + this.rand() * 90;
      this.bursts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9 + this.rand() * 1.0, maxLife: 2.0,
        size: 1.1 + this.rand() * 1.6, rgb: mixRgb(this.palette.glow, ICE, 0.5), drag: 2.4, rise: -3, kind: 'spark', twinkle: this.rand() * TAU,
      });
    }

    // resonance — three knocks in eight seconds
    this.sonarTimes = this.sonarTimes.filter((t) => wallNow - t < SONAR_RESONANCE_WINDOW);
    this.sonarTimes.push(wallNow);
    const count = this.sonarTimes.length;
    const knownCount = this.known.size;
    if (count >= 3) {
      this.sonarTimes = [];
      if (knownCount < WHALE_KNOWN_NEEDED) {
        this.callbacks.onResonance({ count: 0, known: knownCount, needed: WHALE_KNOWN_NEEDED, outcome: 'too-few-known' });
      } else if (this.whale.active) {
        this.callbacks.onResonance({ count: 0, known: knownCount, needed: WHALE_KNOWN_NEEDED, outcome: 'already' });
      } else if (wallNow < this.leviathanCooldownUntil) {
        this.callbacks.onResonance({ count: 0, known: knownCount, needed: WHALE_KNOWN_NEEDED, outcome: 'cooldown' });
      } else {
        this.startWhale();
      }
    } else {
      this.callbacks.onResonance({ count, known: knownCount, needed: WHALE_KNOWN_NEEDED, outcome: 'progress' });
    }
    return true;
  }

  private lastSonarAt = -10;

  private startWhale(): void {
    const w = this.whale;
    w.active = true;
    w.t = 0;
    w.discovered = false;
    w.alpha = 0;
    this.whaleTrailAcc = 0;
    this.leviathanCooldownUntil = performance.now() / 1000 + 74;
    for (const j of this.jellies) j.excite = 1;
    for (const m of this.mantas) m.excite = 1;
    this.shoal.excite = 1;
    this.leftShoal.excite = 1;
    this.sipho.excite = 1;
    this.leftColony.excite = 1;
    this.eel.excite = 1;
    this.cuttle.excite = 1;
    this.audio.whaleCall();
    this.callbacks.onWhaleStart();
  }

  private pickScannable(x: number, y: number, scale = 1): HoverInfo | null {
    const box: { best: HoverInfo | null; score: number } = { best: null, score: Infinity };
    const consider = (species: SpeciesId, entityId: string, cx: number, cy: number, radius: number, fat = 10): void => {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= radius * scale + fat) {
        const score = d - radius * 0.4;
        if (score < box.score) {
          box.score = score;
          box.best = { species, entityId, x: cx, y: cy, radius };
        }
      }
    };

    for (const j of this.jellies) {
      if (j.leftOnly && this.leftReveal < 0.3) continue;
      if (!j.hidden && j.size > 0) consider('aurelia', j.id, j.x, j.y - j.size * 0.1, j.size * 0.92);
    }
    for (const m of this.mantas) {
      if (!m.hidden) consider('manta', m.id, m.x, m.y, m.sizePx * 0.8);
    }
    const considerSipho = (s: SiphoEntity, entityId: string): void => {
      if (s.hidden || s.alpha <= 0.28) return;
      const cx = s.x - s.length * 0.14;
      const cy = s.y - s.length * 0.45;
      const rx = s.length * 0.25 + 16;
      const ry = s.length * 0.52 + 10;
      const nx = (x - cx) / (rx * scale + 6);
      const ny = (y - cy) / (ry * scale + 6);
      if (nx * nx + ny * ny <= 1) {
        const score = (nx * nx + ny * ny) * 70 - 26;
        if (score < box.score) {
          box.score = score;
          box.best = { species: 'sipho', entityId, x: cx, y: cy, radius: Math.min(rx, ry) };
        }
      }
    };
    considerSipho(this.sipho, 'sipho');
    considerSipho(this.leftColony, 'sipho-left');

    const considerFish = (fish: FishEntity[], entityId: string): void => {
      let bd = Infinity;
      let bx = 0;
      let by = 0;
      for (const f of fish) {
        const d = Math.hypot(x - f.x, y - f.y);
        if (d < bd) {
          bd = d;
          bx = f.x;
          by = f.y;
        }
      }
      if (bd <= 34 * scale + 6) {
        const score = bd - 34;
        if (score < box.score) {
          box.score = score;
          box.best = { species: 'vesper', entityId, x: bx, y: by, radius: 34 };
        }
      }
    };
    if (!this.shoal.hidden) considerFish(this.shoal.fish, 'vesper');
    if (this.leftReveal > 0.3) considerFish(this.leftShoal.fish, 'vesper-left');
    if (!this.eel.hidden && this.eel.alpha > 0.3 && this.eel.spine.length > 3) {
      let bd = Infinity;
      let bx = 0;
      let by = 0;
      for (let i = 0; i < this.eel.spine.length; i += 2) {
        const p = this.eel.spine[i];
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < bd) {
          bd = d;
          bx = p.x;
          by = p.y;
        }
      }
      if (bd <= 32 * scale + 6) {
        const score = bd - 32;
        if (score < box.score) {
          box.score = score;
          box.best = { species: 'anguilla', entityId: 'anguilla', x: bx, y: by, radius: 34 };
        }
      }
    }
    const c = this.cuttle;
    if (!c.hidden && c.alpha > 0.3) {
      const d = Math.hypot(x - c.x, y - (c.y + 6));
      const r = c.size * 0.95;
      if (d <= r * scale + 8) {
        const score = d - r * 0.4 - 4;
        if (score < box.score) {
          box.score = score;
          box.best = { species: 'sepia', entityId: 'sepia', x: c.x, y: c.y + 6, radius: r };
        }
      }
    }
    const w = this.whale;
    if (w.active && w.alpha > 0.15) {
      consider('balaena', 'balaena', w.x, w.y, w.scale * 330, 0);
    }
    return box.best;
  }

  private boostHovered(hit: HoverInfo, dt: number): void {
    const k = Math.min(1, dt * 4.5);
    const lift = (cur: number, target: number): number => lerp(cur, Math.max(cur, target), k);
    switch (hit.species) {
      case 'aurelia': {
        const j = this.jellies.find((e) => e.id === hit.entityId);
        if (j) j.excite = lift(j.excite, 0.62);
        break;
      }
      case 'manta': {
        const m = this.mantas.find((e) => e.id === hit.entityId);
        if (m) m.excite = lift(m.excite, 0.55);
        break;
      }
      case 'vesper':
        this.shoal.excite = lift(this.shoal.excite, 0.35);
        this.leftShoal.excite = lift(this.leftShoal.excite, 0.3);
        break;
      case 'sipho':
        if (hit.entityId === 'sipho-left') this.leftColony.excite = lift(this.leftColony.excite, 0.62);
        else this.sipho.excite = lift(this.sipho.excite, 0.62);
        break;
      case 'sepia':
        this.cuttle.excite = lift(this.cuttle.excite, 0.85);
        break;
      case 'anguilla':
        this.eel.excite = lift(this.eel.excite, 0.5);
        break;
      case 'balaena':
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Simulation                                                         */
  /* ------------------------------------------------------------------ */

  private frame = (ts: number): void => {
    if (this.destroyed || this.paused) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.lastTs) this.lastTs = ts;
    let elapsed = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    if (!isFinite(elapsed) || elapsed <= 0) elapsed = 1 / 60;
    const maxElapsed = this.software ? 0.6 : 0.17;
    if (elapsed > maxElapsed) elapsed = maxElapsed;
    // Sub-step slow frames so the simulation stays close to real time on software renderers.
    const steps = Math.max(1, Math.min(14, Math.ceil(elapsed / 0.05)));
    const stepDt = elapsed / steps;
    for (let i = 0; i < steps; i++) this.step(stepDt);
    this.render();
    if (!this.readyFired) {
      this.readyFired = true;
      this.callbacks.onReady();
    }
  };

  private step(dt: number): void {
    this.time += dt;
    // Calm motion slows the whole ambient biome while keeping clicks, sonar and the whale responsive.
    this.ambientTime += this.reducedMotion ? dt * 0.45 : dt;
    const t = this.time;
    const ta = this.ambientTime;
    const dtA = this.reducedMotion ? dt * 0.45 : dt;

    // depth slides smoothly between detents
    if (Math.abs(this.depthCurrent - this.depthTarget) > 0.0005) {
      this.depthCurrent += (this.depthTarget - this.depthCurrent) * (1 - Math.exp(-dt * 3.0));
      const zi = clamp(Math.round(this.depthCurrent), 0, ZONES.length - 1);
      if (zi !== this.zoneIndex) {
        this.zoneIndex = zi;
        this.audio.setZone(zi);
      }
    }
    this.palette = paletteAt(this.depthCurrent);

    // smoothed pointer light
    const p = this.pointer;
    const lk = 1 - Math.exp(-dt * 9);
    p.x += (p.rawX - p.x) * lk;
    p.y += (p.rawY - p.y) * lk;
    const pk = Math.exp(-dt * 5);
    p.vx *= pk;
    p.vy *= pk;

    // timers
    this.sonarFlash *= Math.exp(-dt * 2.4);
    if (this.bloomActive) {
      this.bloomTime += dt;
      const bt = this.bloomTime;
      if (bt < 0.9) this.bloomEnv = smoothstep(0, 0.9, bt);
      else if (bt < 7) this.bloomEnv = 1;
      else if (bt < 12.5) this.bloomEnv = 1 - smoothstep(7, 12.5, bt);
      else {
        this.bloomEnv = 0;
        this.bloomActive = false;
      }
    } else {
      this.bloomEnv = 0;
    }

    for (const r of this.ripples) {
      if (r.active) {
        r.age += dt;
        if (r.age > 3.4) r.active = false;
      }
    }

    const revealTarget = this.mode === 'arrival' ? 0 : 1;
    this.leftReveal += (revealTarget - this.leftReveal) * (1 - Math.exp(-dt * 1.2));
    if (Math.abs(this.leftReveal - revealTarget) < 0.002) this.leftReveal = revealTarget;

    this.updateWhale(dt);
    this.updatePulses(dt);
    this.updateJellies(dtA, ta);
    this.updateMantas(dtA, ta);
    this.updateShoal(dtA, ta);
    this.updateSipho(dtA, ta);
    this.updateLeftColony(dtA, ta);
    this.updateLeftLife(dtA, ta);
    this.updateEel(dtA, ta);
    this.updateCuttle(dt, t);
    this.updateBursts(dt, t);
    this.updateMotes(dtA, ta);
    this.updateBloomSparks(dtA);

    // hover detection (not on touch, not over UI, not in photo mode)
    this.hover = null;
    if (p.active && p.fine && p.hasMoved && !p.overUI && this.mode !== 'photo') {
      this.hover = this.pickScannable(p.rawX, p.rawY, 1);
      if (this.hover) this.boostHovered(this.hover, dt);
    }
    if (this.hover) this.saveHover(this.hover);

    this.audio.tick(dt);
  }

  private saveHover(hit: HoverInfo): void {
    this.hover = hit;
  }

  private updateWhale(dt: number): void {
    const w = this.whale;
    if (!w.active) return;
    const W = this.W;
    const H = this.H;
    w.t += dt;
    const p = clamp(w.t / w.duration, 0, 1);
    const xAt = (pp: number): number => lerp(-0.66 * W, 1.66 * W, pp);
    const yAt = (pp: number): number => H * 0.49 - Math.sin(pp * Math.PI) * H * 0.115 + Math.sin(pp * Math.PI * 4 + 0.6) * H * 0.008;
    w.x = xAt(p);
    w.y = yAt(p);
    const dx = xAt(p + 0.003) - xAt(p);
    const dy = yAt(p + 0.003) - yAt(p);
    w.rot = Math.atan2(dy, dx) - 0.025;
    w.scale = this.narrow ? clamp((W * 1.02) / 1000, 0.3, 0.5) : clamp((W * 0.86) / 1000, 0.55, 1.42);
    w.alpha = smoothstep(0, 0.085, p) * (1 - smoothstep(0.87, 1, p));
    w.tailX = w.x + Math.cos(w.rot) * (-450 * w.scale);
    w.tailY = w.y + Math.sin(w.rot) * (-450 * w.scale);

    if (w.t > 5.8 && !w.discovered && p > 0.25) {
      w.discovered = true;
      this.discover('balaena');
    }

    // shed light along its wake
    this.whaleTrailAcc += dt;
    const stepEvery = this.software ? 0.075 : 0.045;
    while (this.whaleTrailAcc > stepEvery) {
      this.whaleTrailAcc -= stepEvery;
      const off = -w.scale * (300 + this.rand() * 230);
      const lat = (this.rand() - 0.5) * 130 * w.scale;
      const tx = w.x + Math.cos(w.rot) * off - Math.sin(w.rot) * lat;
      const ty = w.y + Math.sin(w.rot) * off + Math.cos(w.rot) * lat;
      const col = this.rand() < 0.25 ? GOLD : mixRgb([0.46, 0.92, 0.96], [0.62, 0.6, 1.0], this.rand());
      this.bursts.push({
        x: tx, y: ty,
        vx: (this.rand() - 0.5) * 22 - 8, vy: (this.rand() - 0.5) * 16 - 4,
        life: 1.4 + this.rand() * 2.2, maxLife: 3.6, size: 1.0 + this.rand() * 2.2, rgb: col,
        drag: 0.7, rise: -2, kind: 'spark', twinkle: this.rand() * TAU,
      });
    }
    if (this.bursts.length > MAX_BURST) this.bursts.splice(0, this.bursts.length - MAX_BURST);

    if (w.t >= w.duration) {
      w.active = false;
      w.alpha = 0;
      w.passed += 1;
      this.callbacks.onWhaleEnd();
    }
  }

  private updatePulses(dt: number): void {
    if (this.pulses.length === 0) return;
    for (const pulse of this.pulses) {
      pulse.prev = pulse.radius;
      pulse.radius = Math.min(pulse.maxRadius, pulse.radius + pulse.speed * dt);
      pulse.age += dt;
      const test = (species: SpeciesId, key: string, cx: number, cy: number, r: number, apply?: () => void): void => {
        const k = `${species}:${key}`;
        if (pulse.hit.has(k)) return;
        const d = Math.max(0, Math.hypot(cx - pulse.x, cy - pulse.y) - r * 0.58);
        if (pulse.radius >= d) {
          pulse.hit.add(k);
          if (apply) apply();
          if (!this.known.has(species)) this.discover(species);
        }
      };
      for (const j of this.jellies) {
        if (j.leftOnly && this.leftReveal < 0.3) continue;
        test('aurelia', j.id, j.x, j.y - j.size * 0.1, j.size * 0.9, () => { j.excite = Math.max(j.excite, 0.9); });
      }
      for (const m of this.mantas) {
        test('manta', m.id, m.x, m.y, m.sizePx * 0.85, () => { m.excite = Math.max(m.excite, 0.9); });
      }
      const s = this.sipho;
      if (!s.hidden && s.alpha > 0.28) {
        test('sipho', 'sipho', s.x - s.length * 0.14, s.y - s.length * 0.45, s.length * 0.42, () => { s.excite = Math.max(s.excite, 1); });
      }
      const lc = this.leftColony;
      if (!lc.hidden && lc.alpha > 0.28) {
        test('sipho', 'sipho-left', lc.x - lc.length * 0.14, lc.y - lc.length * 0.45, lc.length * 0.42, () => { lc.excite = Math.max(lc.excite, 1); });
      }
      if (!this.shoal.hidden) {
        test('vesper', 'vesper', this.shoal.homeX, this.shoal.homeY, 120, () => {
          this.shoal.excite = 1;
          for (const f of this.shoal.fish) {
            const dx = f.x - pulse.x;
            const dy = f.y - pulse.y;
            const d = Math.hypot(dx, dy) || 1;
            f.vx += (dx / d) * 46;
            f.vy += (dy / d) * 46;
          }
        });
      }
      if (this.leftReveal > 0.3) {
        test('vesper', 'vesper-left', this.leftShoal.homeX, this.leftShoal.homeY, 100, () => {
          this.leftShoal.excite = 1;
        });
      }
      if (!this.cuttle.hidden && this.cuttle.alpha > 0.3) {
        const c = this.cuttle;
        test('sepia', 'sepia', c.x, c.y, c.size, () => { c.excite = Math.max(c.excite, 0.95); });
      }
      if (!this.eel.hidden && this.eel.alpha > 0.3 && this.eel.spine.length > 0) {
        for (let i = 0; i < this.eel.spine.length; i += 8) {
          const pt = this.eel.spine[i];
          test('anguilla', `eel-${i}`, pt.x, pt.y, 44, () => { this.eel.excite = 1; });
        }
      }
      if (this.whale.active && this.whale.alpha > 0.12) {
        test('balaena', 'whale', this.whale.x, this.whale.y, this.whale.scale * 300);
      }
    }
    this.pulses = this.pulses.filter((p) => p.age < p.duration + 0.15);
  }

  private updateJellies(dt: number, t: number): void {
    const W = this.W;
    const H = this.H;
    const px = this.pointer.x;
    const py = this.pointer.y;
    const pointerLit = this.pointer.active && !this.pointer.overUI && this.pointer.fine && this.mode !== 'photo';
    for (const j of this.jellies) {
      const tx =
        j.hx * W +
        Math.sin(t * 0.07 + j.phase) * W * 0.03 +
        Math.sin(t * 0.031 + j.seed) * W * 0.022;
      const ty =
        j.hy * H +
        Math.sin(t * 0.09 + j.phase * 1.6) * H * 0.028 +
        Math.cos(t * 0.041 + j.seed) * H * 0.018;
      let ax = (tx - j.x) * 0.72;
      let ay = (ty - j.y) * 0.78;
      if (pointerLit) {
        const dx = px - j.x;
        const dy = py - j.y;
        const d = Math.hypot(dx, dy);
        const reach = Math.max(280, j.size * 3.2);
        if (d < reach && d > 1) {
          const f = (1 - d / reach) * 55;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
      }
      j.vx += (ax - j.vx * 1.38) * dt;
      j.vy += (ay - j.vy * 1.38) * dt;
      j.x += j.vx * dt;
      j.y += j.vy * dt;
      j.excite *= Math.exp(-dt * 0.82);
      const tiltTarget = Math.sin(t * 0.13 + j.seed) * 0.08 + clamp(j.vx * 0.0016, -0.26, 0.26) + j.excite * 0.07 * Math.sin(t * 4.6 + j.phase);
      j.tilt += (tiltTarget - j.tilt) * Math.min(1, dt * 2.2);
      j.hitX = j.x;
      j.hitY = j.y - j.size * 0.1;
      j.hitR = j.size * 0.92;
    }
  }

  private updateMantas(dt: number, t: number): void {
    const W = this.W;
    const H = this.H;
    for (const m of this.mantas) {
      const a = m.a0 + m.dir * m.speed * t;
      m.x = m.cxN * W + Math.cos(a) * m.rxN * W;
      m.y = m.cyN * H + Math.sin(a) * m.ryN * H;
      const vx = -Math.sin(a) * m.rxN * W * m.dir * m.speed;
      const vy = Math.cos(a) * m.ryN * H * m.dir * m.speed;
      m.rot = Math.atan2(vy, vx) + Math.PI / 2;
      m.hitR = m.sizePx * 0.8;
      m.excite *= Math.exp(-dt * 0.72);
    }
  }

  private updateShoal(dt: number, t: number): void {
    const sh = this.shoal;
    const W = this.W;
    const H = this.H;
    const fish = sh.fish;
    const n = fish.length;
    if (n === 0) return;

    // drifting home; when fed, it becomes the offered light
    const baseX = sh.homeNx * W + Math.sin(t * 0.12) * W * 0.03 + Math.sin(t * 0.07 + 1.3) * W * 0.018;
    const baseY = sh.homeNy * H + Math.cos(t * 0.1) * H * 0.042 + Math.sin(t * 0.083 + 0.4) * H * 0.018;
    const feeding = t < sh.feedUntil;
    const targetHomeX = feeding ? sh.feedX : baseX;
    const targetHomeY = feeding ? sh.feedY : baseY;
    const hk = 1 - Math.exp(-dt * (feeding ? 3.0 : 0.9));
    sh.homeX += (targetHomeX - sh.homeX) * hk;
    sh.homeY += (targetHomeY - sh.homeY) * hk;
    sh.baseHomeX = baseX;
    sh.baseHomeY = baseY;
    sh.excite *= Math.exp(-dt * 0.7);
    sh.hitX = sh.homeX;
    sh.hitY = sh.homeY;
    sh.hitR = 130;
    sh.hidden = false;

    const pointerLit = this.pointer.active && !this.pointer.overUI && this.pointer.fine && this.mode !== 'photo';
    const px = this.pointer.x;
    const py = this.pointer.y;
    const minD = Math.min(W, H);
    const orbRx = minD * 0.105;
    const orbRy = minD * 0.068;
    const maxSpeed = feeding ? 195 : 122 + sh.excite * 34;

    for (let i = 0; i < n; i++) {
      const f = fish[i];
      // orbit around the home center
      const ang = f.orbit + t * (0.42 + 0.15 * Math.sin(f.phase + t * 0.3));
      const spreadX = orbRx * f.spread;
      const spreadY = orbRy * f.spread;
      const tx = sh.homeX + Math.cos(ang) * spreadX + Math.sin(ang * 1.7 + f.phase) * spreadX * 0.32;
      const ty = sh.homeY + Math.sin(ang * 1.15) * spreadY + Math.cos(ang * 0.7 + f.phase) * spreadY * 0.38;
      let ax = (tx - f.x) * 1.95;
      let ay = (ty - f.y) * 1.95;

      // neighbours
      let cx = 0;
      let cy = 0;
      let avx = 0;
      let avy = 0;
      let cnt = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const o = fish[j];
        const dx = o.x - f.x;
        const dy = o.y - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4900) {
          cnt++;
          cx += o.x;
          cy += o.y;
          avx += o.vx;
          avy += o.vy;
          if (d2 < 620 && d2 > 0.01) {
            const push = 760 / d2;
            ax -= dx * push;
            ay -= dy * push;
          }
        }
      }
      if (cnt > 0) {
        ax += (cx / cnt - f.x) * 0.95 + (avx / cnt - f.vx) * 0.82;
        ay += (cy / cnt - f.y) * 0.95 + (avy / cnt - f.vy) * 0.82;
      }

      if (feeding) {
        const dx = sh.feedX + Math.sin(t * 4.2 + f.phase) * 30 - f.x;
        const dy = sh.feedY + Math.cos(t * 3.4 + f.phase * 1.3) * 22 - f.y;
        const d = Math.hypot(dx, dy) || 1;
        ax += (dx / d) * 430;
        ay += (dy / d) * 430;
      }

      if (pointerLit) {
        const dx = px - f.x;
        const dy = py - f.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 78400 && d2 > 16) {
          const d = Math.sqrt(d2);
          const fct = (1 - d / 280) * (46 + sh.excite * 80);
          ax += (dx / d) * fct - (dy / d) * fct * 0.25;
          ay += (dy / d) * fct + (dx / d) * fct * 0.25;
        }
      }

      // keep the school in view
      const mx = 70;
      const my = 86;
      if (f.x < mx) ax += (mx - f.x) * 9;
      if (f.x > W - mx) ax -= (f.x - (W - mx)) * 9;
      if (f.y < my) ay += (my - f.y) * 9;
      if (f.y > H - my) ay -= (f.y - (H - my)) * 9;

      const acc = Math.hypot(ax, ay);
      const maxA = 780 + sh.excite * 700;
      if (acc > maxA) {
        ax = (ax / acc) * maxA;
        ay = (ay / acc) * maxA;
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      const damp = Math.exp(-dt * 1.72);
      f.vx *= damp;
      f.vy *= damp;
      const sp = Math.hypot(f.vx, f.vy);
      if (sp > maxSpeed) {
        f.vx = (f.vx / sp) * maxSpeed;
        f.vy = (f.vy / sp) * maxSpeed;
      } else if (sp < 24) {
        // keep a lazy cruising speed so tails always wag
        const k = 24 / Math.max(sp, 0.001);
        f.vx *= Math.min(1.06, k);
        f.vy *= Math.min(1.06, k);
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.x = clamp(f.x, 18, W - 18);
      f.y = clamp(f.y, 24, H - 24);
    }
  }

  private updateSipho(dt: number, t: number): void {
    const s = this.sipho;
    const holdForHero = this.narrow && this.mode === 'arrival';
    const target = holdForHero ? 0 : this.siphoPresence();
    s.alpha += (target - s.alpha) * (1 - Math.exp(-dt * 2.2));
    s.alpha = clamp(s.alpha, 0, 1);
    s.hidden = s.alpha < 0.06;
    s.x = s.hx * this.W + Math.sin(t * 0.16 + s.seed) * this.W * 0.012;
    s.y = s.hy * this.H + Math.sin(t * 0.22 + s.seed * 1.3) * this.H * 0.01;
    s.excite *= Math.exp(-dt * 0.8);
    s.length = this.narrow ? clamp(this.H * 0.27, 190, 236) : clamp(this.H * 0.385, 240, 380);
    s.hitX = s.x - s.length * 0.14;
    s.hitY = s.y - s.length * 0.45;
    s.hitR = s.length * 0.5;
  }

  private updateLeftColony(dt: number, t: number): void {
    const s = this.leftColony;
    const presence = this.leftReveal * (this.narrow ? 0 : this.siphoPresence());
    s.alpha += (presence - s.alpha) * (1 - Math.exp(-dt * 1.7));
    s.alpha = clamp(s.alpha, 0, 1);
    s.hidden = s.alpha < 0.05;
    s.x = s.hx * this.W + Math.sin(t * 0.14 + s.seed) * this.W * 0.012;
    s.y = s.hy * this.H + Math.sin(t * 0.2 + s.seed * 1.3) * this.H * 0.008;
    s.excite *= Math.exp(-dt * 0.8);
    s.length = clamp(this.H * 0.31, 205, 325);
    s.hitX = s.x - s.length * 0.14;
    s.hitY = s.y - s.length * 0.45;
    s.hitR = s.length * 0.5;
  }

  private updateLeftLife(dt: number, t: number): void {
    const sh = this.leftShoal;
    const W = this.W;
    const H = this.H;
    const minD = Math.min(W, H);
    const homeX = sh.homeNx * W + Math.sin(t * 0.12 + 2.1) * W * 0.026 + Math.sin(t * 0.07 + 0.4) * W * 0.016;
    const homeY = sh.homeNy * H + Math.cos(t * 0.1 + 1.2) * H * 0.036 + Math.sin(t * 0.08 + 2.4) * H * 0.016;
    sh.baseHomeX = homeX;
    sh.baseHomeY = homeY;
    const k = 1 - Math.exp(-dt * 0.9);
    sh.homeX += (homeX - sh.homeX) * k;
    sh.homeY += (homeY - sh.homeY) * k;
    sh.hitX = sh.homeX;
    sh.hitY = sh.homeY;
    sh.excite *= Math.exp(-dt * 0.7);
    const orbRx = minD * (this.narrow ? 0.075 : 0.085);
    const orbRy = minD * 0.058;
    for (const f of sh.fish) {
      const ang = f.orbit + t * (0.46 + 0.14 * Math.sin(f.phase + t * 0.3));
      const tx = sh.homeX + Math.cos(ang) * orbRx * f.spread + Math.sin(ang * 1.6 + f.phase) * orbRx * 0.32;
      const ty = sh.homeY + Math.sin(ang * 1.12) * orbRy * f.spread + Math.cos(ang * 0.75 + f.phase) * orbRy * 0.38;
      f.vx += ((tx - f.x) * 1.75 - f.vx * 1.95) * dt;
      f.vy += ((ty - f.y) * 1.75 - f.vy * 1.95) * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
  }

  private updateEel(dt: number, t: number): void {
    const e = this.eel;
    const W = this.W;
    const H = this.H;
    const target = this.eelPresence();
    e.alpha += (target - e.alpha) * (1 - Math.exp(-dt * 2.0));
    e.alpha = clamp(e.alpha, 0, 1);
    e.hidden = e.alpha < 0.07;
    e.excite *= Math.exp(-dt * 0.62);

    const N = this.narrow ? 28 : 36;
    const segLen = clamp(H * 0.0155, 9, 16);
    const halfLen = (N - 1) * segLen * 0.5;
    const minCx = 38 + halfLen;
    const maxCx = W - 38 - halfLen;
    let cx: number;
    if (maxCx > minCx + 20) {
      const amp = (maxCx - minCx) * 0.5;
      cx = (minCx + maxCx) * 0.5 + amp * Math.sin(t * 0.115 + e.phase);
    } else {
      cx = W * 0.5 + Math.sin(t * 0.13 + e.phase) * W * 0.055;
    }
    // The storm eel patrols the whole trench, always on screen, head toward the right.
    const headX = cx + halfLen;
    const headY = H * (0.57 + 0.052 * Math.sin(t * 0.11 + e.phase));
    const amp = H * (this.narrow ? 0.042 : 0.055);
    const pts = e.spine;
    if (pts.length !== N) {
      pts.length = 0;
      for (let i = 0; i < N; i++) pts.push({ x: 0, y: 0 });
    }
    for (let i = 0; i < N; i++) {
      const ti = i / (N - 1);
      const env = 0.22 + 0.78 * Math.pow(Math.sin(Math.PI * Math.pow(ti, 0.82)), 0.8);
      const wave = Math.sin(i * 0.35 - t * 2.15 + e.phase) * amp * env + Math.sin(i * 0.14 + t * 0.75) * amp * 0.22 * env;
      pts[i].x = headX - i * segLen + Math.sin(i * 0.3 - t * 1.8 + e.phase) * 7 * env;
      pts[i].y = headY + wave + (ti * ti) * H * 0.035;
    }
    e.x = pts[Math.floor(N * 0.35)].x;
    e.y = pts[Math.floor(N * 0.35)].y;
    e.hitX = e.x;
    e.hitY = e.y;
  }

  private updateCuttle(dt: number, t: number): void {
    const c = this.cuttle;
    const W = this.W;
    const H = this.H;
    const idle = t - this.lastActivity;
    const zoneOk = this.cuttlePresence();
    if (idle > 3.8 && zoneOk > 0.45 && this.mode !== 'photo') {
      if (!this.cuttleHomeSet) {
        this.cuttleHomeSet = true;
        const pointerInOpenWater =
          !this.coarse &&
          !this.pointer.overUI &&
          !this.narrow &&
          this.pointer.rawX > 250 &&
          this.pointer.rawX < W - 280 &&
          this.pointer.rawY > 150 &&
          this.pointer.rawY < H - 230;
        if (pointerInOpenWater) {
          c.homeX = clamp(this.pointer.rawX - 108, 160, W - 160);
          c.homeY = clamp(this.pointer.rawY + 56, 170, H - 170);
        } else {
          c.homeX = W * (this.narrow ? 0.52 : 0.47);
          c.homeY = H * (this.narrow ? 0.57 : 0.64);
        }
      }
      c.targetAlpha = 1;
    } else {
      c.targetAlpha = 0;
      if (idle <= 3.8 && this.mode !== 'photo') this.cuttleHomeSet = false;
    }

    const rate = c.targetAlpha > c.alpha ? 1.55 : 1.9;
    c.alpha += (c.targetAlpha - c.alpha) * (1 - Math.exp(-dt * rate));
    c.alpha = clamp(c.alpha, 0, 1);
    c.hidden = c.alpha < 0.05;
    c.excite *= Math.exp(-dt * 0.6);

    const tx = c.homeX + Math.sin(t * 0.33 + c.phase) * 38 + Math.sin(t * 0.19 + c.phase * 2) * 18;
    const ty = c.homeY + Math.cos(t * 0.27 + c.phase) * 24 + Math.sin(t * 0.57 + c.phase) * 8;
    c.dartVX += ((tx - c.x) * 0.85 - c.dartVX * 1.4) * dt;
    c.dartVY += ((ty - c.y) * 0.85 - c.dartVY * 1.4) * dt;

    // shy dart away if the pointer comes too close
    if (c.alpha > 0.3 && !this.coarse && !this.pointer.overUI) {
      const dx = c.x - this.pointer.rawX;
      const dy = c.y - this.pointer.rawY;
      const d = Math.hypot(dx, dy);
      if (d < 74 && d > 0.5) {
        const f = (1 - d / 74) * (this.time - this.lastActivity < 0.25 ? 340 : 120) * dt;
        c.dartVX += (dx / d) * f;
        c.dartVY += (dy / d) * f;
        c.excite = Math.max(c.excite, 0.45);
      }
    }
    c.x += c.dartVX * dt;
    c.y += c.dartVY * dt;
    c.hueShift += dt * (0.008 + c.excite * 0.09);
    c.hitX = c.x;
    c.hitY = c.y + 6;
    c.hitR = c.size * 0.95;
  }

  private updateBursts(dt: number, t: number): void {
    void t;
    if (this.bursts.length === 0) return;
    let write = 0;
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0.02) continue;
      const damp = Math.exp(-b.drag * dt);
      b.vx *= damp;
      b.vy = b.vy * damp + b.rise * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      this.bursts[write++] = b;
    }
    this.bursts.length = write;
  }

  private updateMotes(dt: number, t: number): void {
    const W = this.W;
    const H = this.H;
    const p = this.pointer;
    const active = p.active && !p.overUI && p.fine && this.mode !== 'photo';
    const px = p.rawX;
    const py = p.rawY;
    for (const m of this.motes) {
      const zf = 0.45 + 0.8 * m.z;
      const flowX = (-5.5 - m.z * 5.5 + Math.sin(m.y * 0.004 + t * 0.11 + m.phase) * 5) * zf;
      const flowY = (1.2 + m.z * 1.5 + Math.cos(m.x * 0.0035 + t * 0.08 + m.phase * 1.6) * 3.2) * zf;
      let ax = 0;
      let ay = 0;
      if (active) {
        const dx = m.x - px;
        const dy = m.y - py;
        const d2 = dx * dx + dy * dy;
        const reach = 165;
        if (d2 < reach * reach && d2 > 1) {
          const d = Math.sqrt(d2);
          const f = 1 - d / reach;
          const nx = dx / d;
          const ny = dy / d;
          ax += (nx * 85 - ny * 110) * f;
          ay += (ny * 85 + nx * 110) * f;
        }
      }
      const vd = Math.exp(-dt * 2.3);
      m.vx = (m.vx + ax * dt) * vd;
      m.vy = (m.vy + ay * dt) * vd;
      m.x = wrap(m.x + (flowX + m.vx) * dt, -26, W + 26);
      m.y = wrap(m.y + (flowY + m.vy) * dt, -26, H + 26);
    }
  }

  private updateBloomSparks(dt: number): void {
    if (!this.bloomActive) return;
    const W = this.W;
    const H = this.H;
    for (const s of this.bloomSparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y < -30) {
        s.y = H + 24;
        s.x = this.rand() * W;
      }
      if (s.x < -30) s.x = W + 20;
      if (s.x > W + 30) s.x = -20;
      if (s.y > H + 40) s.y = -20;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Rendering                                                          */
  /* ------------------------------------------------------------------ */

  private buildRippleData(): void {
    const arr = this.rippleData;
    for (let i = 0; i < 4; i++) {
      const r = this.ripples[i];
      arr[i * 4] = r.x;
      arr[i * 4 + 1] = r.y;
      arr[i * 4 + 2] = r.active ? r.age : 0;
      arr[i * 4 + 3] = r.active ? r.strength : 0;
    }
  }

  private drawFallbackBackground(t: number): void {
    const ctx = this.ctx;
    const pal = this.palette;
    const grad = ctx.createLinearGradient(0, 0, 0, this.H);
    grad.addColorStop(0, rgba(pal.top, 1));
    grad.addColorStop(0.55, rgba(pal.mid, 1));
    grad.addColorStop(1, rgba(pal.deep, 1));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.W, this.H);
    const glow = ctx.createRadialGradient(this.W * 0.66, -this.H * 0.1, 10, this.W * 0.66, -this.H * 0.1, this.H * 1.05);
    glow.addColorStop(0, rgba(pal.ray, 0.22 + 0.08 * Math.sin(t * 0.21)));
    glow.addColorStop(0.5, rgba(pal.ray, 0.05));
    glow.addColorStop(1, rgba(pal.ray, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.W, this.H);
  }

  private render(): void {
    const ctx = this.ctx;
    const W = this.W;
    const H = this.H;
    if (W < 10 || H < 10) return;
    const t = this.ambientTime * (this.reducedMotion ? 0.72 : 1);
    const palette = this.palette;

    // --- WebGL abyss ---------------------------------------------------------
    this.buildRippleData();
    const aspect = W / H;
    const mouseX = (this.pointer.x / W - 0.5) * aspect;
    const mouseY = 0.5 - this.pointer.y / H;
    if (this.bg.ok && !this.bgLost) {
      this.bg.render({
        time: t,
        mouseX,
        mouseY,
        palette,
        bloom: this.bloomEnv,
        sonar: this.sonarFlash,
        whale: this.whale.active ? this.whale.alpha : 0,
        ripples: this.rippleData,
      });
    }

    // --- Canvas stage --------------------------------------------------------
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    if (!this.bg.ok || this.bgLost) this.drawFallbackBackground(t);

    const tDepth = this.depthCurrent;
    const shoalFade = clamp(
      1.0 * zoneWeight(tDepth, 0) + 1.0 * zoneWeight(tDepth, 1) + 0.96 * zoneWeight(tDepth, 2) + 0.52 * zoneWeight(tDepth, 3) + 0.14 * zoneWeight(tDepth, 4),
      0,
      1,
    );
    const lightNear = { x: this.pointer.x, y: this.pointer.y, active: this.pointer.active && !this.pointer.overUI && this.mode !== 'photo' };

    // far dust
    D.drawMotes(ctx, this.motes, false, t, palette, 1, lightNear);

    // leviathan, then mantas
    if (this.whale.active) {
      D.drawWhale(ctx, this.whale, t);
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const m of this.mantas) {
      D.drawManta(ctx, m, t, 1, palette.ray);
    }

    // far flora
    D.drawFlora(ctx, this.fans, this.kelp, 'far', t, palette, 0.95, W, H);

    // storm eel
    if (!this.eel.hidden) {
      D.drawEel(ctx, this.eel, t, clamp(this.eel.alpha * 1.05, 0, 1));
      ctx.globalCompositeOperation = 'source-over';
    }

    // lantern shoals
    D.drawShoal(ctx, this.shoal, t, palette, shoalFade);
    ctx.globalCompositeOperation = 'source-over';
    if (this.leftReveal > 0.01) {
      D.drawShoal(ctx, this.leftShoal, t, palette, this.leftReveal * shoalFade);
      ctx.globalCompositeOperation = 'source-over';
    }

    // chandelier colonies
    if (!this.leftColony.hidden) {
      D.drawSiphonophore(ctx, this.leftColony, t, palette, this.leftColony.alpha);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!this.sipho.hidden) {
      D.drawSiphonophore(ctx, this.sipho, t, palette, this.sipho.alpha);
      ctx.globalCompositeOperation = 'source-over';
    }

    // jellies
    for (const j of this.jellies) {
      D.drawJellyfish(ctx, j, t, j.leftOnly ? this.leftReveal : 1);
      ctx.globalCompositeOperation = 'source-over';
    }

    // glass cuttle
    if (!this.cuttle.hidden) {
      D.drawCuttlefish(ctx, this.cuttle, t, this.cuttle.alpha);
      ctx.globalCompositeOperation = 'source-over';
    }

    // luminous crumbs and sparks
    D.drawBurst(ctx, this.bursts, t);

    // aurora bloom
    D.drawBloom(ctx, this.bloomSparks, this.bloomEnv, t, palette, W, H);

    // near flora frames the scene
    D.drawFlora(ctx, this.fans, this.kelp, 'near', t, palette, 1, W, H);

    // out-of-focus foreground bokeh for photographic depth
    D.drawBokeh(ctx, this.bokeh, t, palette, W, H);

    // near dust on top of everything for depth
    D.drawMotes(ctx, this.motes, true, t, palette, 1, lightNear);

    // sonar rings
    D.drawSonar(ctx, this.pulses, palette);

    // cursor + specimen label
    if (this.mode !== 'photo' && this.pointer.active && this.pointer.fine && this.pointer.hasMoved && !this.pointer.overUI) {
      D.drawCursor(ctx, this.pointer.rawX, this.pointer.rawY, t, this.hover, this.hover ? this.known.has(this.hover.species) : false, palette, true, this.pointer.down);
    }
    void aspect;
  }

  /* ------------------------------------------------------------------ */
  /*  Photo mode                                                         */
  /* ------------------------------------------------------------------ */

  async capturePhoto(): Promise<boolean> {
    try {
      // draw a fresh frame so both canvases are current
      this.render();
      const sw = this.stageCanvas.width;
      const sh = this.stageCanvas.height;
      if (sw < 10 || sh < 10) return false;
      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      const x = out.getContext('2d');
      if (!x) return false;
      x.fillStyle = '#020a12';
      x.fillRect(0, 0, sw, sh);
      if (this.bg.ok && !this.bgLost) {
        x.drawImage(this.glCanvas, 0, 0, sw, sh);
      } else {
        // simple fallback gradient
        const g = x.createLinearGradient(0, 0, 0, sh);
        g.addColorStop(0, rgba(this.palette.mid, 1));
        g.addColorStop(1, rgba(this.palette.deep, 1));
        x.fillStyle = g;
        x.fillRect(0, 0, sw, sh);
      }
      x.drawImage(this.stageCanvas, 0, 0, sw, sh);

      const s = sw / this.W;
      // subtle frame falloff for the saved print
      const vg = x.createRadialGradient(sw / 2, sh / 2, sh * 0.34, sw / 2, sh / 2, Math.max(sw, sh) * 0.74);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,4,10,0.42)');
      x.fillStyle = vg;
      x.fillRect(0, 0, sw, sh);

      x.textBaseline = 'alphabetic';
      x.textAlign = 'left';
      x.fillStyle = 'rgba(240, 250, 248, 0.94)';
      x.font = `${Math.round(30 * s)}px "Instrument Serif", Georgia, serif`;
      x.fillText('LUMEN', 46 * s, 66 * s);
      x.fillStyle = 'rgba(232, 247, 244, 0.62)';
      x.font = `${Math.round(9 * s)}px "JetBrains Mono", ui-monospace, monospace`;
      x.fillText('A  F I E L D  G U I D E  T O  T H E  D A R K', 47 * s, 86 * s);

      const zi = clamp(Math.round(this.depthTarget), 0, ZONES.length - 1);
      const metres = depthAt(this.depthTarget);
      const zone = ZONES[zi].label.toUpperCase();
      const caption = `${formatDepth(metres)} M  ·  ${zone} ZONE`;
      x.font = `${Math.round(10 * s)}px "JetBrains Mono", ui-monospace, monospace`;
      x.textAlign = 'right';
      const tw = x.measureText(caption).width;
      const bx = sw - 46 * s - tw - 28 * s;
      const by = sh - 68 * s;
      roundedRectPath(x, bx, by, tw + 28 * s, 30 * s, 7 * s);
      x.fillStyle = 'rgba(2, 9, 16, 0.58)';
      x.fill();
      x.strokeStyle = 'rgba(190, 240, 240, 0.16)';
      x.lineWidth = 1 * s;
      x.stroke();
      x.fillStyle = 'rgba(236, 248, 245, 0.92)';
      x.fillText(caption, sw - 60 * s, sh - 48 * s);

      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      x.textAlign = 'left';
      x.fillStyle = 'rgba(232, 247, 244, 0.55)';
      x.font = `${Math.round(9 * s)}px "JetBrains Mono", ui-monospace, monospace`;
      x.fillText(`FIELD FRAME  ${date}`, 46 * s, sh - 48 * s);

      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) return false;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lumen-${metres}m-${zone.toLowerCase()}-${now.getTime()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 6000);
      return true;
    } catch (err) {
      console.warn('[LUMEN] could not save frame', err);
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Introspection                                                      */
  /* ------------------------------------------------------------------ */

  getDebugState(): Record<string, unknown> {
    return {
      time: this.time,
      mode: this.mode,
      width: this.W,
      height: this.H,
      depthTarget: this.depthTarget,
      depthCurrent: this.depthCurrent,
      zone: this.zoneIndex,
      known: Array.from(this.known),
      totalKnown: this.known.size,
      totalSpecies: TOTAL_SPECIES,
      clicks: this.clicks,
      bloomActive: this.bloomActive,
      bloomEnv: this.bloomEnv,
      whaleActive: this.whale.active,
      whaleT: this.whale.t,
      whaleAlpha: this.whale.alpha,
      whalePassed: this.whale.passed,
      pulses: this.pulses.length,
      sonarTimes: this.sonarTimes.length,
      siphoAlpha: this.sipho.alpha,
      leftReveal: this.leftReveal,
      leftColonyAlpha: this.leftColony.alpha,
      eelAlpha: this.eel.alpha,
      cuttleAlpha: this.cuttle.alpha,
      cuttlePos: [this.cuttle.x, this.cuttle.y],
      soft: this.software,
      hover: this.hover?.species ?? null,
      bursts: this.bursts.length,
      whalePresence: this.whale.active,
    };
  }

  /** Used by tests to reach a creature's centre without guessing physics. */
  getEntityScreenPosition(species: SpeciesId): { x: number; y: number } | null {
    switch (species) {
      case 'aurelia':
        return { x: this.jellies[0]?.x ?? 0, y: this.jellies[0]?.y ?? 0 };
      case 'manta':
        return { x: this.mantas[0]?.x ?? 0, y: this.mantas[0]?.y ?? 0 };
      case 'vesper':
        return { x: this.shoal.fish[0]?.x ?? 0, y: this.shoal.fish[0]?.y ?? 0 };
      case 'sipho':
        return { x: this.sipho.x - this.sipho.length * 0.14, y: this.sipho.y - this.sipho.length * 0.45 };
      case 'sepia':
        return { x: this.cuttle.x, y: this.cuttle.y };
      case 'anguilla':
        return { x: this.eel.x, y: this.eel.y };
      case 'balaena':
        return { x: this.whale.x, y: this.whale.y };
      default:
        return null;
    }
  }
}

// keep Rgb imported for type-only consumers in build
export type { Rgb };
