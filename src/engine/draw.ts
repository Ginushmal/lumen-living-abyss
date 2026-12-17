import type { Palette, Rgb } from '../data/zones';
import { SPECIES_BY_ID, type SpeciesId } from '../data/species';
import type {
  BloomSpark,
  BurstParticle,
  CuttleEntity,
  EelEntity,
  FanCluster,
  FanSegment,
  FanTip,
  FishEntity,
  HoverInfo,
  JellyEntity,
  KelpStrand,
  MantaEntity,
  MoteParticle,
  ShoalEntity,
  SiphoEntity,
  SonarPulse,
  WhaleEntity,
  HueKey,
} from './types';
import { TAU, clamp, lerp, mixRgb, mulberry32, rgba, scaleRgb, smoothstep } from './utils';

/* ------------------------------------------------------------------ */
/*  Glow sprites                                                       */
/* ------------------------------------------------------------------ */

const glowCache = new Map<string, HTMLCanvasElement>();

function quant(v: number): number {
  return Math.min(255, Math.round((clamp(v, 0, 1) * 255) / 16) * 16);
}

function glowSprite(rgb: Rgb): HTMLCanvasElement {
  const r = quant(rgb[0]);
  const g = quant(rgb[1]);
  const b = quant(rgb[2]);
  const key = `${r},${g},${b}`;
  let sprite = glowCache.get(key);
  if (sprite) return sprite;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d')!;
  const grad = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(0.16, `rgba(${r},${g},${b},0.74)`);
  grad.addColorStop(0.4, `rgba(${r},${g},${b},0.26)`);
  grad.addColorStop(0.7, `rgba(${r},${g},${b},0.065)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = grad;
  x.fillRect(0, 0, 128, 128);
  sprite = c;
  // Keep the sprite cache bounded while the depth palette interpolates through thousands of tints.
  if (glowCache.size > 170) glowCache.clear();
  glowCache.set(key, sprite);
  return sprite;
}

/** Additive glow. Composes with the current globalAlpha (caller may be fading an entity). */
export function drawGlow(ctx: CanvasRenderingContext2D, rgb: Rgb, x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0.004 || radius <= 0.2) return;
  const sprite = glowSprite(rgb);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * clamp(alpha, 0, 1);
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = prev;
}

const WHITE: Rgb = [0.96, 1.0, 1.0];
const WARM: Rgb = [1.0, 0.82, 0.56];

/* ------------------------------------------------------------------ */
/*  Jellyfish                                                          */
/* ------------------------------------------------------------------ */

const JELLY_HUES: Record<HueKey, { bell: Rgb; core: Rgb; accent: Rgb; tentacle: Rgb }> = {
  cyan: { bell: [0.42, 0.93, 0.95], core: [0.84, 1.0, 1.0], accent: [0.4, 0.86, 1.0], tentacle: [0.4, 0.9, 0.97] },
  pink: { bell: [1.0, 0.55, 0.74], core: [1.0, 0.9, 0.95], accent: [0.78, 0.68, 1.0], tentacle: [1.0, 0.58, 0.8] },
  lime: { bell: [0.76, 1.0, 0.66], core: [0.95, 1.0, 0.86], accent: [0.46, 0.95, 0.86], tentacle: [0.68, 1.0, 0.74] },
  violet: { bell: [0.66, 0.6, 1.0], core: [0.92, 0.9, 1.0], accent: [0.48, 0.84, 1.0], tentacle: [0.64, 0.62, 1.0] },
  gold: { bell: [1.0, 0.76, 0.46], core: [1.0, 0.94, 0.76], accent: [1.0, 0.58, 0.42], tentacle: [1.0, 0.78, 0.52] },
};

export function drawJellyfish(ctx: CanvasRenderingContext2D, j: JellyEntity, time: number, fade = 1): void {
  if (fade <= 0.01 || j.hidden) return;
  const col = JELLY_HUES[j.hue];
  const excite = clamp(j.excite, 0, 1);
  const pulse = Math.sin(time * j.speed + j.phase);
  const k = j.size / 100;

  ctx.save();
  ctx.translate(j.x, j.y);
  ctx.rotate(j.tilt + Math.sin(time * 0.21 + j.seed) * 0.05);
  ctx.scale(k, k);

  // ambient aura around the bell
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, col.tentacle, 0, -38, 228, (0.2 + 0.13 * excite + 0.05 * pulse) * fade);
  drawGlow(ctx, col.core, 8, -62, 112, (0.16 + 0.08 * excite) * fade);

  // --- trailing tentacles (behind the bell) --------------------------------
  const tentacleCount = 13;
  for (let i = 0; i < tentacleCount; i++) {
    const f = i / (tentacleCount - 1);
    const ax = lerp(-90, 90, f);
    const ay = 10 + Math.sin(f * Math.PI) * 4;
    const len = 188 + ((i * 37) % 92) + (i % 3) * 14 + excite * 18;
    const wob = 0.8 + 0.35 * excite;
    const pts: Array<[number, number]> = [];
    const steps = 15;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const s1 = Math.sin(time * 0.82 + i * 0.86 + u * 4.4 + j.phase);
      const s2 = Math.sin(time * 0.43 + i * 0.41 + u * 2.2 + j.seed);
      const flare = excite * (ax * 0.22 + Math.sign(ax || 1) * 18) * u * u;
      const px = ax + (s1 * (7 + 17 * u) + s2 * 12 * u + flare) * wob + (f - 0.5) * 10 * u * u;
      const py = ay + u * len + Math.sin(time * 0.55 + i + u * 2.5) * 3 * u;
      pts.push([px, py]);
    }
    const grad = ctx.createLinearGradient(ax, ay, ax, ay + len);
    grad.addColorStop(0, rgba(col.tentacle, (0.62 + 0.2 * excite) * fade));
    grad.addColorStop(0.35, rgba(col.accent, 0.36 * fade));
    grad.addColorStop(0.8, rgba(col.tentacle, 0.12 * fade));
    grad.addColorStop(1, rgba(col.tentacle, 0));

    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba(col.tentacle, 0.1 * fade);
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.25 + (i % 3) * 0.15;
    ctx.stroke();

    const tip = pts[pts.length - 1];
    drawGlow(ctx, col.tentacle, tip[0], tip[1], 8 + (i % 3) * 2, (0.42 + 0.25 * excite) * fade);

    // a few drifting bioluminescent beads along longer strands
    if (i % 3 === 0) {
      const bead = pts[6 + (i % 4)];
      drawGlow(ctx, col.core, bead[0], bead[1], 6.5, (0.55 + 0.2 * Math.sin(time * 2 + i)) * fade);
    }
  }

  // --- frilly oral arms ------------------------------------------------------
  for (let a = 0; a < 4; a++) {
    const ox = -15 + a * 10;
    const len = 106 + a * 11 + (a % 2) * 16;
    const steps = 18;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const fan = (a - 1.5) * 17 * Math.pow(u, 0.92);
      const cx = ox + fan + Math.sin(time * 0.82 + a * 1.45 + u * 3.1 + j.phase) * (3 + 13 * u);
      const cy = 8 + u * len;
      const frill = 0.55 + 0.45 * Math.sin(u * 15 + time * 1.75 + a * 1.7 + j.phase);
      const half = (1.0 + 12.5 * Math.pow(u, 0.58) * (1 - u * 0.58) * frill) * smoothstep(0, 0.14, u);
      left.push([cx - half, cy]);
      right.push([cx + half, cy]);
    }
    const grad = ctx.createLinearGradient(0, 8, 0, 8 + len);
    grad.addColorStop(0, rgba(col.accent, 0.22 * fade));
    grad.addColorStop(0.45, rgba(col.bell, 0.13 * fade));
    grad.addColorStop(1, rgba(col.bell, 0));
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let s = 1; s <= steps; s++) ctx.lineTo(left[s][0], left[s][1]);
    for (let s = steps; s >= 0; s--) ctx.lineTo(right[s][0], right[s][1]);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = rgba(col.core, 0.1 * fade);
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // --- bell ------------------------------------------------------------------
  const sx = 1 + 0.055 * pulse + 0.025 * excite * Math.sin(time * 5.2 + j.phase);
  const sy = 1 - 0.062 * pulse;
  ctx.save();
  ctx.scale(sx, sy);

  const bellPath = () => {
    ctx.beginPath();
    ctx.moveTo(-100, 4);
    ctx.bezierCurveTo(-98, -52, -66, -108, 0, -112);
    ctx.bezierCurveTo(66, -108, 98, -52, 100, 4);
    ctx.bezierCurveTo(68, 15, 34, 8, 0, 12);
    ctx.bezierCurveTo(-34, 8, -68, 15, -100, 4);
    ctx.closePath();
  };

  const bellGrad = ctx.createLinearGradient(0, -112, 0, 16);
  bellGrad.addColorStop(0, rgba(col.core, 0.34 * fade));
  bellGrad.addColorStop(0.3, rgba(col.bell, 0.24 * fade));
  bellGrad.addColorStop(0.72, rgba(col.bell, 0.12 * fade));
  bellGrad.addColorStop(1, rgba(col.bell, 0.3 * fade));
  bellPath();
  ctx.fillStyle = bellGrad;
  ctx.fill();

  // inner bioluminescent bloom (clipped to the bell)
  ctx.save();
  bellPath();
  ctx.clip();
  const inner = ctx.createRadialGradient(-12, -58, 4, -12, -58, 118);
  inner.addColorStop(0, rgba(col.core, (0.38 + 0.07 * excite) * fade));
  inner.addColorStop(0.36, rgba(col.bell, 0.22 * fade));
  inner.addColorStop(0.76, rgba(col.bell, 0.05 * fade));
  inner.addColorStop(1, rgba(col.bell, 0));
  ctx.fillStyle = inner;
  ctx.fillRect(-120, -120, 240, 150);

  // horseshoe gonads — four soft crescents
  ctx.globalCompositeOperation = 'lighter';
  for (let gidx = 0; gidx < 4; gidx++) {
    const gx = -21 + (gidx % 2) * 42;
    const gy = -52 + Math.floor(gidx / 2) * 23;
    drawGlow(ctx, col.accent, gx, gy, 31, 0.15 * fade);
    ctx.beginPath();
    ctx.ellipse(gx, gy, 15.5, 10.5, gidx % 2 === 0 ? -0.45 : 0.45, 0, TAU);
    ctx.fillStyle = rgba(col.accent, 0.085 * fade);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(gx, gy, 11.5, 8, gidx % 2 === 0 ? -0.45 : 0.45, Math.PI * 0.18, Math.PI * 1.26);
    ctx.strokeStyle = rgba(mixRgb(col.accent, col.core, 0.25), 0.5 * fade);
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }
  ctx.restore();

  // radial canals
  ctx.globalCompositeOperation = 'lighter';
  const canalTargets: Array<[number, number]> = [
    [-82, 6], [-42, 10], [0, 12], [42, 10], [82, 6],
  ];
  for (const [cx2, cy2] of canalTargets) {
    ctx.beginPath();
    ctx.moveTo(0, -98);
    ctx.quadraticCurveTo(cx2 * 0.35, -46, cx2, cy2);
    ctx.strokeStyle = rgba(col.bell, 0.22 * fade);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // rim stroke + scalloped beads
  ctx.beginPath();
  ctx.moveTo(-100, 4);
  ctx.bezierCurveTo(-68, 15, -34, 8, 0, 12);
  ctx.bezierCurveTo(34, 8, 68, 15, 100, 4);
  ctx.strokeStyle = rgba(col.bell, (0.66 + 0.25 * excite) * fade);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  for (let b = 0; b < 11; b++) {
    const f = b / 10;
    const bx = lerp(-96, 96, f);
    const by = 8 + Math.sin(f * Math.PI) * (3 + 1.5 * Math.cos(f * Math.PI * 6)) + 2;
    const tw = 0.65 + 0.35 * Math.sin(time * 1.8 + b * 0.9 + j.phase);
    drawGlow(ctx, col.core, bx, by, 7.5 + 3 * excite, (0.62 * tw + 0.2 * excite) * fade);
  }

  // dome highlight arc
  ctx.beginPath();
  ctx.moveTo(-74, -56);
  ctx.quadraticCurveTo(-58, -92, -18, -103);
  ctx.strokeStyle = rgba(WHITE, 0.46 * fade);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-90, -30);
  ctx.quadraticCurveTo(-86, -48, -78, -62);
  ctx.strokeStyle = rgba(WHITE, 0.2 * fade);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // top rim glow when excited
  if (excite > 0.02) {
    ctx.beginPath();
    ctx.moveTo(-98, 4);
    ctx.bezierCurveTo(-98, -52, -66, -108, 0, -112);
    ctx.bezierCurveTo(66, -108, 98, -52, 100, 4);
    ctx.strokeStyle = rgba(col.core, 0.22 * excite * fade);
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore(); // scale
  ctx.restore(); // translate
}

/* ------------------------------------------------------------------ */
/*  Manta                                                              */
/* ------------------------------------------------------------------ */

const MANTA_CONSTELLATION: Array<[number, number, number]> = [
  // x, y, size (right wing; mirrored for left)
  [46, -34, 1.5], [78, -14, 1.1], [112, -26, 1.7], [138, -2, 1.2], [104, 10, 1.0],
  [74, 22, 1.6], [164, 8, 1.3], [196, 24, 1.7], [122, 26, 1.0], [84, 38, 1.2],
  [44, 46, 1.0], [154, 36, 1.3], [212, 30, 1.1], [66, -4, 0.9], [24, 18, 1.2],
  [178, -8, 1.0], [136, 48, 0.8], [100, 62, 1.1],
];

export function drawManta(ctx: CanvasRenderingContext2D, m: MantaEntity, time: number, fade = 1, tintRgb?: Rgb): void {
  if (fade <= 0.01 || m.hidden) return;
  const tint: Rgb = tintRgb ?? [0.62, 0.74, 1.0];
  const warm: Rgb = [1.0, 0.78, 0.64];
  const excite = clamp(m.excite, 0, 1);
  const flap = Math.sin(time * 1.02 + m.phase);
  const flap2 = Math.sin(time * 1.02 + m.phase - 0.55);
  const k = m.sizePx / 230;

  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.rot);
  ctx.scale(k, k);

  // halo
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, tint, 0, 22, 258, (0.22 + 0.2 * excite) * fade);
  drawGlow(ctx, tint, 0, 0, 128, (0.14 + 0.14 * excite) * fade);

  // --- tail -----------------------------------------------------------------
  ctx.beginPath();
  ctx.moveTo(0, 78);
  for (let s = 1; s <= 16; s++) {
    const u = s / 16;
    const tx = Math.sin(time * 1.25 + m.phase - u * 3.2) * 14 * Math.pow(u, 1.4) + Math.sin(u * 6 + time * 0.6) * 3 * u;
    const ty = 78 + u * 236;
    ctx.lineTo(tx, ty);
  }
  ctx.lineCap = 'round';
  const tailGrad = ctx.createLinearGradient(0, 78, 0, 314);
  tailGrad.addColorStop(0, rgba(tint, 0.6 * fade));
  tailGrad.addColorStop(0.45, rgba(tint, 0.3 * fade));
  tailGrad.addColorStop(1, rgba(tint, 0));
  ctx.strokeStyle = tailGrad;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  drawGlow(ctx, tint, 0, 312, 16, 0.35 * fade);

  // --- wing glow underlay ---------------------------------------------------
  const wingPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, -90);
    ctx.bezierCurveTo(44, -68, 116, -42, 186, -12 + flap * 10);
    ctx.quadraticCurveTo(226, 2 + flap * 24, 246, 34 + flap * 46);
    ctx.bezierCurveTo(194, 38 + flap * 26, 118, 34 + flap * 10, 56, 52);
    ctx.quadraticCurveTo(28, 62, 10, 86);
    ctx.lineTo(-10, 86);
    ctx.quadraticCurveTo(-28, 62, -56, 52);
    ctx.bezierCurveTo(-118, 34 + flap2 * 10, -194, 38 + flap2 * 26, -246, 34 + flap2 * 46);
    ctx.quadraticCurveTo(-226, 2 + flap2 * 24, -186, -12 + flap2 * 10);
    ctx.bezierCurveTo(-116, -42, -44, -68, 0, -90);
    ctx.closePath();
  };

  wingPath();
  ctx.strokeStyle = rgba(tint, 0.12 * fade);
  ctx.lineWidth = 16;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // --- body silhouette ------------------------------------------------------
  ctx.globalCompositeOperation = 'source-over';
  wingPath();
  const bodyGrad = ctx.createLinearGradient(0, -92, 0, 92);
  bodyGrad.addColorStop(0, `rgba(6,26,44,${0.86 * fade})`);
  bodyGrad.addColorStop(0.42, `rgba(4,20,38,${0.8 * fade})`);
  bodyGrad.addColorStop(0.76, `rgba(9,42,62,${0.72 * fade})`);
  bodyGrad.addColorStop(1, `rgba(16,64,86,${0.56 * fade})`);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // --- interior lighting, clipped to the wings ------------------------------
  ctx.save();
  wingPath();
  ctx.clip();

  ctx.globalCompositeOperation = 'lighter';
  // soft moonlit belly
  const belly = ctx.createRadialGradient(0, -4, 8, 0, 8, 226);
  belly.addColorStop(0, rgba(tint, (0.24 + 0.12 * excite) * fade));
  belly.addColorStop(0.38, rgba(tint, 0.09 * fade));
  belly.addColorStop(0.75, rgba(tint, 0.02 * fade));
  belly.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = belly;
  ctx.fillRect(-260, -120, 520, 240);

  // leading edge light wash
  const edge = ctx.createLinearGradient(0, -95, 0, 40);
  edge.addColorStop(0, rgba(tint, 0.24 * fade));
  edge.addColorStop(0.35, rgba(tint, 0.04 * fade));
  edge.addColorStop(1, rgba(tint, 0));
  ctx.fillStyle = edge;
  ctx.fillRect(-250, -120, 500, 180);

  // gentle wing ribs
  ctx.strokeStyle = rgba(tint, 0.14 * fade);
  ctx.lineWidth = 1.3;
  for (const side of [-1, 1]) {
    for (let r = 0; r < 4; r++) {
      const spread = 44 + r * 44;
      ctx.beginPath();
      ctx.moveTo(side * 14, -22 + r * 12);
      ctx.quadraticCurveTo(side * (spread * 0.55), -22 + r * 12 + flap * spread * 0.08, side * (spread * 1.15), -8 + r * 18 + flap * spread * 0.22);
      ctx.stroke();
    }
  }

  // Each wing carries its own star map: the left wing is a looser, hand-drawn sibling of the right.
  const starPoint = (side: number, i: number): [number, number] => {
    const s = MANTA_CONSTELLATION[i];
    const wa = side === 1 ? flap : flap2;
    let x = s[0];
    let y = s[1];
    if (side === -1) {
      x = -x * (0.9 + 0.13 * Math.sin(i * 2.13 + 0.7));
      y += Math.sin(i * 1.71 + 0.4) * 5.5;
    }
    y += wa * Math.abs(x) * 0.16;
    return [x, y];
  };

  // constellation lines — delicate, so the wings read as night sky rather than a grid
  ctx.strokeStyle = rgba(tint, 0.14 * fade);
  ctx.lineWidth = 1.0;
  const links: Array<[number, number]> = [[0, 1], [1, 2], [2, 3], [3, 5], [5, 8], [8, 10], [3, 6], [6, 7], [2, 9], [9, 11], [11, 16], [4, 13], [13, 14], [14, 12], [8, 15], [15, 5]];
  for (const side of [-1, 1]) {
    for (const [a, b] of links) {
      const pa = starPoint(side, a);
      const pb = starPoint(side, b);
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.stroke();
    }
  }

  // glowing stars on the wings — two warm anchors per wing, the rest cool white
  for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
    const side = sideIndex === 0 ? 1 : -1;
    for (let i = 0; i < MANTA_CONSTELLATION.length; i++) {
      const sz = MANTA_CONSTELLATION[i][2];
      const [sx, sy] = starPoint(side, i);
      const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + i * 1.7 + m.phase + sideIndex * 2.1);
      const starCol = i === 2 || i === 11 ? warm : mixRgb(tint, WHITE, 0.55);
      const scale = side === -1 ? 0.86 + 0.18 * Math.sin(i * 1.3 + 2.1) : 1;
      drawGlow(ctx, starCol, sx, sy, (8 + 4.5 * sz + 3.5 * tw) * scale, (0.44 + 0.36 * tw + 0.18 * excite) * fade);
      drawGlow(ctx, WHITE, sx, sy, (2 + sz * 0.6) * scale, 0.82 * fade);
    }
  }
  ctx.restore();

  // --- outline + edge shimmer ------------------------------------------------
  ctx.globalCompositeOperation = 'lighter';
  wingPath();
  ctx.strokeStyle = rgba(mixRgb(tint, WHITE, 0.18), (0.42 + 0.24 * excite + 0.1 * Math.abs(flap)) * fade);
  ctx.lineWidth = 1.55;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // --- center ridge + cephalic lobes + eyes ----------------------------------
  const ridge = ctx.createLinearGradient(0, -86, 0, 82);
  ridge.addColorStop(0, rgba(WHITE, 0.42 * fade));
  ridge.addColorStop(0.5, rgba(tint, 0.26 * fade));
  ridge.addColorStop(1, rgba(tint, 0));
  ctx.beginPath();
  ctx.moveTo(0, -84);
  ctx.lineTo(0, 78);
  ctx.strokeStyle = ridge;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  for (const side of [-1, 1]) {
    // curled cephalic fins
    ctx.beginPath();
    ctx.moveTo(side * 14, -82);
    ctx.quadraticCurveTo(side * 38, -92, side * 46, -118);
    ctx.quadraticCurveTo(side * 30, -108, side * 10, -94);
    ctx.closePath();
    ctx.fillStyle = rgba(tint, 0.52 * fade);
    ctx.fill();
    ctx.strokeStyle = rgba(WHITE, 0.4 * fade);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawGlow(ctx, tint, side * 44, -114, 13, (0.5 + 0.3 * excite) * fade);

    // eyes
    drawGlow(ctx, WHITE, side * 27, -60, 8, 0.7 * fade);
    ctx.beginPath();
    ctx.arc(side * 27, -60, 2.1, 0, TAU);
    ctx.fillStyle = rgba([0.02, 0.08, 0.14], 0.9 * fade);
    ctx.fill();
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Lantern shoal                                                      */
/* ------------------------------------------------------------------ */

const FISH_COLORS: Rgb[] = [
  [0.82, 1.0, 0.54],
  [0.44, 0.96, 0.92],
  [1.0, 0.82, 0.5],
  [1.0, 0.6, 0.78],
];

export function drawFish(ctx: CanvasRenderingContext2D, f: FishEntity, time: number, excite: number, fade: number, palette: Palette): void {
  const col = mixRgb(FISH_COLORS[f.hue % FISH_COLORS.length], palette.glow, 0.18);
  const ang = Math.atan2(f.vy, f.vx);
  const speed = Math.hypot(f.vx, f.vy);
  const wag = Math.sin(time * (7.5 + Math.min(9, speed * 0.05)) + f.phase) * (0.65 + excite * 0.35);
  const s = (f.size / 6) * (1.0 + excite * 0.08);

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(ang);
  ctx.scale(s, s);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // tail
  ctx.beginPath();
  ctx.moveTo(-5.2, 0);
  ctx.quadraticCurveTo(-9.5, -1.5 + wag * 1.5, -13.5, -4.4 + wag * 4.2);
  ctx.quadraticCurveTo(-11.2, 0 + wag * 1.2, -13.5, 4.4 + wag * 4.2);
  ctx.quadraticCurveTo(-9.5, 1.5 + wag * 1.5, -5.2, 0);
  ctx.closePath();
  ctx.fillStyle = rgba(col, 0.46 * fade);
  ctx.fill();

  // body
  ctx.beginPath();
  ctx.moveTo(8.6, 0);
  ctx.quadraticCurveTo(3.4, -4.2, -4.6, -1.9);
  ctx.lineTo(-6.4, 0);
  ctx.lineTo(-4.6, 1.9);
  ctx.quadraticCurveTo(3.4, 4.2, 8.6, 0);
  ctx.closePath();
  ctx.fillStyle = rgba(col, (0.78 + 0.12 * excite) * fade);
  ctx.fill();

  // dorsal light
  ctx.beginPath();
  ctx.moveTo(5.8, -0.35);
  ctx.quadraticCurveTo(1.4, -2.1, -4.2, -1.2);
  ctx.strokeStyle = rgba(WHITE, 0.55 * fade);
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // luminous nose
  drawGlow(ctx, col, 7.8, 0, 7.5, (0.55 + 0.25 * excite) * fade);
  ctx.beginPath();
  ctx.arc(7.8, 0, 1.25, 0, TAU);
  ctx.fillStyle = rgba(WHITE, 0.9 * fade);
  ctx.fill();

  ctx.restore();
}

export function drawShoal(ctx: CanvasRenderingContext2D, shoal: ShoalEntity, time: number, palette: Palette, fade = 1): void {
  if (fade <= 0.01 || shoal.hidden) return;
  ctx.globalCompositeOperation = 'lighter';
  // glows first so bodies sit on top
  for (const f of shoal.fish) {
    const off = f.size * 4.6;
    drawGlow(ctx, mixRgb(FISH_COLORS[f.hue % FISH_COLORS.length], palette.glow, 0.22), f.x + f.vx * 0.05, f.y + f.vy * 0.05, off, (0.2 + 0.12 * shoal.excite + 0.05 * Math.sin(time * 2 + f.phase)) * fade);
  }
  for (const f of shoal.fish) {
    drawFish(ctx, f, time, shoal.excite, fade, palette);
  }
}

/* ------------------------------------------------------------------ */
/*  Siphonophore — a chandelier colony                                 */
/* ------------------------------------------------------------------ */

export function drawSiphonophore(ctx: CanvasRenderingContext2D, s: SiphoEntity, time: number, palette: Palette, fade = 1): void {
  if (fade <= 0.01 || s.hidden) return;
  const excite = clamp(s.excite, 0, 1);
  const len = s.length;
  const unit = clamp(len / 340, 0.56, 1.12);
  const n = 10;
  const pts: Array<{ x: number; y: number; t: number }> = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const sway = Math.sin(time * 0.34 + s.phase + t * 2.3) * len * 0.033 * t + Math.sin(time * 0.2 + s.phase) * len * 0.026 * t * t;
    const x =
      -Math.pow(t, 1.14) * len * 0.3 +
      Math.sin(t * 2.8 + 0.3) * len * 0.046 +
      sway * 1.15 +
      excite * Math.sin(time * 2 + t * 3) * 5 * t;
    const y = -t * len * 0.9 + Math.sin(t * 3.0 + time * 0.45 + s.phase) * 7 * t;
    pts.push({ x, y, t });
  }

  const basePink: Rgb = [1.0, 0.55, 0.78];
  const midViolet: Rgb = mixRgb([0.67, 0.6, 1.0], palette.glow, 0.14);
  const topCyan: Rgb = mixRgb([0.42, 0.95, 0.96], palette.glow, 0.32);
  const nodeColor = (t: number): Rgb => {
    if (t < 0.5) return mixRgb(basePink, midViolet, clamp(t / 0.5, 0, 1));
    return mixRgb(midViolet, topCyan, clamp((t - 0.5) / 0.5, 0, 1));
  };
  const energyAt = (i: number): number => 0.62 + 0.38 * Math.sin(time * 1.12 - i * 0.56 + s.phase + 0.6) + excite * 0.24;

  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';

  // ambient halos
  drawGlow(ctx, basePink, pts[2].x, pts[2].y, len * 0.44, (0.11 + 0.07 * excite) * fade);
  drawGlow(ctx, topCyan, pts[n - 3].x, pts[n - 3].y, len * 0.4, (0.11 + 0.07 * excite) * fade);

  // feathery lace curtain hanging from every bell
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const t = p.t;
    const nc = nodeColor(t);
    const energy = energyAt(i);
    const strands = 3;
    for (let st = 0; st < strands; st++) {
      const side = st === 0 ? -1 : st === 1 ? 1 : 0;
      const tl = len * (0.165 + 0.07 * ((i + st) % 3)) * (1.08 - 0.3 * t);
      const seedX = i * 1.7 + st * 2.3;
      const startX = p.x + side * 5;
      const pointAt = (u: number): [number, number] => {
        const lateral =
          side * (u * (15 + 9 * Math.sin(seedX)) + Math.sin(time * 1.1 + seedX + u * 4.4) * 8 * u) +
          (st === 2 ? Math.sin(time * 0.82 + seedX + u * 3.4 + s.phase) * 12 * u : 0);
        return [startX + lateral, p.y + 5 + u * tl];
      };
      ctx.beginPath();
      ctx.moveTo(startX, p.y + 5);
      for (let k = 1; k <= 10; k++) {
        const q = pointAt(k / 10);
        ctx.lineTo(q[0], q[1]);
      }
      const tg = ctx.createLinearGradient(p.x, p.y, p.x, p.y + tl);
      tg.addColorStop(0, rgba(nc, 0.44 * energy * fade));
      tg.addColorStop(0.55, rgba(nc, 0.16 * fade));
      tg.addColorStop(1, rgba(nc, 0));
      ctx.strokeStyle = rgba(nc, 0.055 * energy * fade);
      ctx.lineWidth = 4.4 * unit;
      ctx.stroke();
      ctx.strokeStyle = tg;
      ctx.lineWidth = 0.95 * unit;
      ctx.stroke();
      const endPt = pointAt(0.97);
      drawGlow(ctx, nc, endPt[0], endPt[1], 6.5 * unit, 0.36 * energy * fade);

      // feathery barbs on the outer strand of alternate bells
      if (st === 0 && i % 2 === 1) {
        for (let b = 0; b < 4; b++) {
          const bu = 0.22 + b * 0.19;
          const bp = pointAt(bu);
          const bl = (11 + 3 * Math.sin(b * 1.7 + i)) * (len / 330);
          ctx.beginPath();
          ctx.moveTo(bp[0], bp[1]);
          ctx.lineTo(bp[0] + side * bl * 0.82, bp[1] + bl * 0.9);
          ctx.moveTo(bp[0], bp[1]);
          ctx.lineTo(bp[0] - side * bl * 0.12, bp[1] + bl);
          ctx.strokeStyle = rgba(nc, 0.24 * fade);
          ctx.lineWidth = 0.85 * unit;
          ctx.stroke();
        }
      }
    }
  }

  // stem: soft glow then a bright core
  const traceStem = (): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) {
      const prev = pts[i - 1];
      const p = pts[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + p.x) / 2, (prev.y + p.y) / 2);
    }
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
  };
  traceStem();
  ctx.strokeStyle = rgba(midViolet, 0.16 * fade);
  ctx.lineWidth = 9;
  ctx.stroke();
  const stemGrad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
  stemGrad.addColorStop(0, rgba(basePink, 0.55 * fade));
  stemGrad.addColorStop(0.5, rgba(midViolet, 0.6 * fade));
  stemGrad.addColorStop(1, rgba(topCyan, 0.78 * fade));
  traceStem();
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // glass bells down the stem, larger toward the crown
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const t = p.t;
    const nc = nodeColor(Math.min(1, t + 0.08));
    const energy = energyAt(i);
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const tangent = Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI / 2;
    const sc = unit * (1.0 + 0.42 * t) * (0.94 + 0.06 * Math.sin(time * 1.1 + i * 0.8 + s.phase));
    drawGlow(ctx, nc, p.x, p.y, (42 + 10 * energy) * sc + 4 * unit, (0.26 + 0.16 * energy) * fade);
    drawGlow(ctx, mixRgb(nc, WHITE, 0.6), p.x, p.y, 12.5 * sc, (0.42 + 0.18 * energy) * fade);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(tangent + Math.sin(time * 0.45 + i * 0.7 + s.phase) * 0.16);
    ctx.scale(sc, sc);
    const bell = (): void => {
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.bezierCurveTo(9, -8.5, 11.5, 4, 0, 12.5);
      ctx.bezierCurveTo(-11.5, 4, -9, -8.5, 0, -13);
      ctx.closePath();
    };
    bell();
    const bg = ctx.createLinearGradient(0, -13, 0, 12.5);
    bg.addColorStop(0, rgba(mixRgb(nc, WHITE, 0.5), 0.66 * fade));
    bg.addColorStop(0.45, rgba(nc, 0.36 * fade));
    bg.addColorStop(1, rgba(nc, 0.13 * fade));
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = rgba(mixRgb(nc, WHITE, 0.38), (0.62 + 0.18 * energy) * fade);
    ctx.lineWidth = 1.1 / Math.max(0.7, sc);
    ctx.stroke();
    // inner petal veins
    ctx.beginPath();
    ctx.moveTo(0, -9.2);
    ctx.quadraticCurveTo(2.4, 0, 0, 8.2);
    ctx.moveTo(-3.4, -3);
    ctx.quadraticCurveTo(-4.9, 2.4, -2.6, 6.8);
    ctx.moveTo(3.4, -3);
    ctx.quadraticCurveTo(4.9, 2.4, 2.6, 6.8);
    ctx.strokeStyle = rgba(WHITE, 0.3 * fade);
    ctx.lineWidth = 0.75 / Math.max(0.7, sc);
    ctx.stroke();
    ctx.restore();
  }

  // anchor glimmer & feathery crown
  drawGlow(ctx, basePink, pts[0].x, pts[0].y + 5, 20 * unit, 0.46 * fade);
  const top = pts[n - 1];
  const crownCol = nodeColor(1);
  for (let k = 0; k < 5; k++) {
    const ang = -Math.PI / 2 + (k - 2) * 0.36 + Math.sin(time * 0.5 + k + s.phase) * 0.07;
    const reach = (34 + 9 * Math.sin(time * 1.2 + k * 1.4)) * (len / 330);
    const tx = top.x + Math.cos(ang) * reach;
    const ty = top.y + Math.sin(ang) * reach;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - 3);
    ctx.quadraticCurveTo(top.x + Math.cos(ang) * reach * 0.45, top.y + Math.sin(ang) * reach * 0.82, tx, ty);
    ctx.strokeStyle = rgba(crownCol, 0.5 * fade);
    ctx.lineWidth = 1.2 * unit;
    ctx.stroke();
    drawGlow(ctx, crownCol, tx, ty, (8 + (k % 2) * 3) * unit + 2, (0.62 + 0.2 * Math.sin(time * 1.4 + k)) * fade);
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Glass cuttle                                                       */
/* ------------------------------------------------------------------ */

const IRID: Rgb[] = [
  [0.42, 0.94, 0.95],
  [0.66, 0.62, 1.0],
  [1.0, 0.56, 0.8],
  [0.8, 1.0, 0.62],
];

function cycleColor(shift: number, i: number): Rgb {
  const base = (((shift % 1) + 1) % 1) * 4 + i;
  const idx = Math.floor(base) % 4;
  const frac = base - Math.floor(base);
  return mixRgb(IRID[idx], IRID[(idx + 1) % 4], frac);
}

export function drawCuttlefish(ctx: CanvasRenderingContext2D, c: CuttleEntity, time: number, fade = 1): void {
  if (fade <= 0.01 || c.hidden) return;
  const excite = clamp(c.excite, 0, 1);
  const shift = time * 0.03 + c.hueShift + excite * 0.22;
  const c0 = cycleColor(shift, 0);
  const c1 = cycleColor(shift, 1);
  const c2 = cycleColor(shift, 2);
  const c3 = cycleColor(shift, 3);
  const k = c.size / 100;
  const tilt = Math.sin(time * 0.45 + c.phase) * 0.08 + clamp(c.dartVX * 0.0009, -0.22, 0.22);
  const breathe = 1 + 0.025 * Math.sin(time * 1.25 + c.phase);

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(tilt);
  ctx.scale(k * 0.94, k * 1.08);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // aura
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, c1, 0, -8, 132, (0.26 + 0.22 * excite) * fade);
  drawGlow(ctx, c2, 6, 36, 70, (0.16 + 0.1 * excite) * fade);

  // --- eight trailing arms ---------------------------------------------------
  for (let a = 0; a < 8; a++) {
    const ax = -22 + a * 6.3;
    const len = 48 + (a % 3) * 10 + (a === 1 || a === 6 ? 10 : 0) + excite * 6;
    const ac = a % 2 === 0 ? c1 : c3;
    ctx.beginPath();
    ctx.moveTo(ax, 20);
    for (let s = 1; s <= 12; s++) {
      const u = s / 12;
      const px = ax + Math.sin(u * 3.4 + time * 1.25 + a * 0.62 + c.phase) * (4 + 9 * u) * (1 + 0.4 * excite) + (a - 3.5) * 4.8 * u;
      const py = 20 + u * len;
      ctx.lineTo(px, py);
    }
    const grad = ctx.createLinearGradient(ax, 20, ax, 20 + len);
    grad.addColorStop(0, rgba(ac, 0.66 * fade));
    grad.addColorStop(0.55, rgba(ac, 0.3 * fade));
    grad.addColorStop(1, rgba(ac, 0.04 * fade));
    ctx.strokeStyle = rgba(ac, 0.12 * fade);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.3 + (a % 2) * 0.6;
    ctx.stroke();
    const tx = ax + Math.sin(3.4 + time * 1.25 + a * 0.62 + c.phase) * 13 + (a - 3.5) * 4.8;
    drawGlow(ctx, ac, tx, 20 + len, 8, (0.42 + 0.2 * excite) * fade);
    if (a === 2 || a === 5) {
      for (let d = 0; d < 3; d++) {
        const u = 0.35 + d * 0.2;
        const dx = ax + Math.sin(u * 3.4 + time * 1.25 + a * 0.62 + c.phase) * (4 + 9 * u) + (a - 3.5) * 4.8 * u;
        drawGlow(ctx, WHITE, dx, 20 + u * len, 3.2, 0.55 * fade);
      }
    }
  }

  // --- mantle ----------------------------------------------------------------
  ctx.globalCompositeOperation = 'source-over';
  const mantle = () => {
    ctx.beginPath();
    ctx.moveTo(0, -66);
    ctx.bezierCurveTo(18, -60, 35, -38, 34, -4);
    ctx.bezierCurveTo(33, 16, 19, 28, 0, 28);
    ctx.bezierCurveTo(-19, 28, -33, 16, -34, -4);
    ctx.bezierCurveTo(-35, -38, -18, -60, 0, -66);
    ctx.closePath();
  };
  ctx.save();
  ctx.scale(breathe, 1 / breathe);
  mantle();
  const mg = ctx.createLinearGradient(0, -66, 0, 28);
  mg.addColorStop(0, rgba(c0, 0.46 * fade));
  mg.addColorStop(0.42, rgba(c1, 0.26 * fade));
  mg.addColorStop(0.8, rgba(c2, 0.2 * fade));
  mg.addColorStop(1, rgba(c3, 0.26 * fade));
  ctx.fillStyle = mg;
  ctx.fill();

  // iridescent bands inside the glass mantle
  ctx.save();
  mantle();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 6; b++) {
    const y = -54 + b * 14 + Math.sin(time * 0.9 + b + c.phase) * 2;
    const bc = b % 2 === 0 ? c3 : c2;
    ctx.beginPath();
    ctx.moveTo(-40, y + 6);
    ctx.bezierCurveTo(-18, y - 8, 16, y + 9, 40, y - 5);
    ctx.strokeStyle = rgba(bc, (0.14 + 0.06 * excite) * fade);
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }
  const core = ctx.createRadialGradient(-2, -14, 2, -2, -14, 48);
  core.addColorStop(0, rgba(mixRgb(c1, WHITE, 0.4), 0.32 * fade));
  core.addColorStop(1, rgba(c1, 0));
  ctx.fillStyle = core;
  ctx.fillRect(-50, -70, 100, 110);
  ctx.restore();

  // mantle rim
  ctx.globalCompositeOperation = 'lighter';
  mantle();
  const rimGrad = ctx.createLinearGradient(0, -66, 0, 30);
  rimGrad.addColorStop(0, rgba(c0, 0.8 * fade));
  rimGrad.addColorStop(0.5, rgba(c1, 0.62 * fade));
  rimGrad.addColorStop(1, rgba(c2, 0.6 * fade));
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.9;
  ctx.stroke();
  ctx.restore();

  // side fins — a rippling skirt
  for (const side of [-1, 1]) {
    const w1 = Math.sin(time * 1.7 + side + c.phase) * 3.2;
    ctx.beginPath();
    ctx.moveTo(side * 26, -48);
    ctx.bezierCurveTo(side * (46 + w1), -44, side * (48 - w1 * 0.6), -14, side * 39, 10 + w1);
    ctx.bezierCurveTo(side * 34, -4, side * 33, -30, side * 26, -48);
    ctx.closePath();
    ctx.fillStyle = rgba(side === 1 ? c1 : c3, 0.24 * fade);
    ctx.fill();
    ctx.strokeStyle = rgba(c0, 0.55 * fade);
    ctx.lineWidth = 1.3;
    ctx.stroke();
    for (let f = 0; f < 3; f++) {
      const u = 0.25 + f * 0.25;
      drawGlow(ctx, side === 1 ? c1 : c3, side * (38 + 4 * Math.sin(u * 3 + time * 1.7)), -42 + u * 48, 6, 0.55 * fade);
    }
  }

  // bioluminescent freckles
  const freckles: Array<[number, number, number]> = [
    [-14, -46, 4.5], [8, -54, 3.5], [20, -32, 4], [-22, -26, 3.6], [10, -18, 4.6], [-8, 0, 4], [18, 2, 3.2], [-16, 14, 3.6],
  ];
  for (let i = 0; i < freckles.length; i++) {
    const [fx, fy, fs] = freckles[i];
    const tw = 0.6 + 0.4 * Math.sin(time * 1.8 + i * 1.3 + c.phase);
    drawGlow(ctx, i % 3 === 0 ? c3 : mixRgb(c1, WHITE, 0.4), fx, fy, fs * 3 + 3, (0.45 + 0.35 * tw + 0.2 * excite) * fade);
  }

  // eyes — a dark socket, a small amber iris and the cuttlefish's W-shaped pupil
  for (const side of [-1, 1]) {
    const ex = side * 15.5;
    const ey = 12;
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 6.4, 5.9, 0, 0, TAU);
    ctx.fillStyle = rgba([0.03, 0.07, 0.13], 0.92 * fade);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(ex, ey, 4.2, 4.0, 0, 0, TAU);
    ctx.fillStyle = rgba([0.96, 0.78, 0.46], 0.9 * fade);
    ctx.fill();
    // W-shaped pupil
    ctx.beginPath();
    ctx.moveTo(ex - 2.4, ey - 1.4);
    ctx.quadraticCurveTo(ex - 1.0, ey + 1.9, ex, ey + 0.2);
    ctx.quadraticCurveTo(ex + 1.0, ey + 1.9, ex + 2.4, ey - 1.4);
    ctx.strokeStyle = rgba([0.03, 0.05, 0.1], 0.96 * fade);
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, [1.0, 0.92, 0.74], ex - 1.3, ey - 1.5, 2.0, 0.65 * fade);
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Storm eel — a dark ribbon of muscle with a thundering rim          */
/* ------------------------------------------------------------------ */

export function drawEel(ctx: CanvasRenderingContext2D, eel: EelEntity, time: number, fade = 1): void {
  if (fade <= 0.01 || eel.hidden) return;
  const pts = eel.spine;
  const n = pts.length;
  if (n < 5) return;
  const exc = clamp(eel.excite, 0, 1);
  const violet: Rgb = [0.56, 0.47, 1.0];
  const cyan: Rgb = [0.3, 0.82, 1.0];
  const magenta: Rgb = [0.82, 0.45, 1.0];
  const colAt = (i: number): Rgb => {
    const f = i / (n - 1);
    return f < 0.55 ? mixRgb(violet, cyan, f / 0.55) : mixRgb(cyan, magenta, (f - 0.55) / 0.45);
  };
  const halfW = (i: number): number => 1.0 + 8.2 * Math.pow(1 - i / (n - 1), 0.78) * (1 + 0.08 * exc);

  // tangent / upward-normal frame for every vertebra
  const frames = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: p.x, y: p.y, tx: dx / l, ty: dy / l, nx: dy / l, ny: -dx / l };
  });

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --- soft aura --------------------------------------------------------------
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i += 4) {
    const p = frames[i];
    drawGlow(ctx, colAt(i), p.x, p.y, 24 * (1 - i / n) + 10, (0.042 + 0.04 * exc) * fade);
  }

  // --- dorsal fin — a translucent membrane with a bright seam ------------------
  {
    const finPts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const p = frames[i];
      const fadeTail = 1 - Math.pow(i / (n - 1), 3);
      const h = (halfW(i) + 3.2 + 6.5 * (0.5 + 0.5 * Math.sin(i * 0.55 + time * 2.2 + eel.phase))) * Math.max(0.15, fadeTail);
      finPts.push([p.x + p.nx * h, p.y + p.ny * h]);
    }
    ctx.beginPath();
    ctx.moveTo(pts[2].x, pts[2].y);
    for (let i = 2; i < n - 2; i++) ctx.lineTo(finPts[i][0], finPts[i][1]);
    for (let i = n - 3; i >= 2; i--) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    const finGrad = ctx.createLinearGradient(pts[2].x, pts[2].y, pts[n - 2].x, pts[n - 2].y);
    finGrad.addColorStop(0, rgba(cyan, 0.17 * fade));
    finGrad.addColorStop(0.55, rgba(violet, 0.1 * fade));
    finGrad.addColorStop(1, rgba(magenta, 0));
    ctx.fillStyle = finGrad;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(finPts[2][0], finPts[2][1]);
    for (let i = 3; i < n - 2; i++) ctx.lineTo(finPts[i][0], finPts[i][1]);
    const seam = ctx.createLinearGradient(pts[2].x, pts[2].y, pts[n - 2].x, pts[n - 2].y);
    seam.addColorStop(0, rgba(mixRgb(cyan, WHITE, 0.35), 0.5 * fade));
    seam.addColorStop(0.6, rgba(violet, 0.26 * fade));
    seam.addColorStop(1, rgba(magenta, 0));
    ctx.strokeStyle = seam;
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }

  // --- dark, grounded body silhouette ------------------------------------------
  ctx.globalCompositeOperation = 'source-over';
  for (let i = n - 1; i > 0; i--) {
    const a = pts[i];
    const b = pts[i - 1];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = `rgba(6, 10, 28, ${0.88 * fade})`;
    ctx.lineWidth = halfW(i) * 2;
    ctx.stroke();
  }

  // --- living light: a controlled coloured core + rim highlight ----------------
  ctx.globalCompositeOperation = 'lighter';
  for (let i = n - 1; i > 0; i--) {
    const a = pts[i];
    const b = pts[i - 1];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = rgba(colAt(i), (0.3 + 0.12 * exc) * fade);
    ctx.lineWidth = Math.max(0.7, halfW(i) * 1.15);
    ctx.stroke();
  }
  // bright dorsal edge — the rim that catches the Hadal glow
  for (let i = n - 2; i > 2; i--) {
    const p = frames[i];
    const q = frames[i - 1];
    const wp = halfW(i) * 0.66;
    const wq = halfW(i - 1) * 0.66;
    const a = i / (n - 1);
    const rimAlpha = (0.46 + 0.2 * exc) * fade * (1 - Math.pow(a, 2.2));
    ctx.beginPath();
    ctx.moveTo(p.x + p.nx * wp, p.y + p.ny * wp);
    ctx.lineTo(q.x + q.nx * wq, q.y + q.ny * wq);
    ctx.strokeStyle = rgba(mixRgb(colAt(i), WHITE, 0.5), rimAlpha);
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }
  // fine lateral photophores
  for (let i = 2; i < n - 2; i += 2) {
    const p = pts[i];
    const tw = 0.55 + 0.45 * Math.sin(time * 2.1 + i * 0.9 + eel.phase);
    drawGlow(ctx, mixRgb(colAt(i), WHITE, 0.45), p.x, p.y, (5.6 + 2.6 * tw + 2 * exc) * (1 - (i / n) * 0.3), (0.55 * tw + 0.18 * exc) * fade);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.0, 0, TAU);
    ctx.fillStyle = rgba(WHITE, 0.86 * fade);
    ctx.fill();
  }

  // --- head: clear jaw, eye and angler's lure -----------------------------------
  const h = pts[0];
  const h2 = pts[1];
  const hl = Math.hypot(h.x - h2.x, h.y - h2.y) || 1;
  const fx = (h.x - h2.x) / hl;
  const fy = (h.y - h2.y) / hl;
  const ux = fy;
  const uy = -fx;
  const hAng = Math.atan2(fy, fx);

  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(hAng);
  // head silhouette, a little longer and heavier than the body
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  ctx.ellipse(3.5, 0, 19, 10.8, 0, 0, TAU);
  ctx.fillStyle = `rgba(6, 10, 28, ${0.94 * fade})`;
  ctx.fill();
  // jaw crease
  ctx.beginPath();
  ctx.moveTo(21, 1.6);
  ctx.quadraticCurveTo(8, 8.6, -8, 5.6);
  ctx.strokeStyle = rgba(cyan, 0.5 * fade);
  ctx.lineWidth = 1.25;
  ctx.stroke();
  // dark eye socket
  ctx.beginPath();
  ctx.arc(11.5, -4, 3.5, 0, TAU);
  ctx.fillStyle = `rgba(3, 5, 14, ${0.96 * fade})`;
  ctx.fill();
  // luminous head rim
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.ellipse(3.5, 0, 19, 10.8, 0, Math.PI * 1.02, Math.PI * 1.96);
  ctx.strokeStyle = rgba(mixRgb(cyan, WHITE, 0.25), (0.62 + 0.2 * exc) * fade);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // amber eye
  drawGlow(ctx, WARM, 11.5, -4, 7.5 + 2 * Math.sin(time * 2.6 + eel.phase), (0.8 + 0.15 * exc) * fade);
  ctx.beginPath();
  ctx.arc(11.5, -4, 1.9, 0, TAU);
  ctx.fillStyle = rgba([1.0, 0.86, 0.6], 0.96 * fade);
  ctx.fill();
  // brow glint
  ctx.beginPath();
  ctx.moveTo(5.5, -8.4);
  ctx.quadraticCurveTo(10.5, -10.6, 15.5, -8.4);
  ctx.strokeStyle = rgba(mixRgb(cyan, WHITE, 0.3), 0.5 * fade);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  drawGlow(ctx, cyan, h.x + fx * 4, h.y + fy * 4, 30 + 8 * exc, (0.22 + 0.14 * exc) * fade);

  // the lure — one warm, deceptive light hanging ahead of the jaw
  const sway = Math.sin(time * 1.15 + eel.phase);
  const lx = h.x + fx * 44 + ux * (19 + sway * 7);
  const ly = h.y + fy * 44 + uy * (19 + sway * 7) + Math.sin(time * 1.7) * 3.5;
  const cx = h.x + fx * 35 + ux * 3;
  const cy = h.y + fy * 35 + uy * 3;
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.moveTo(h.x + fx * 12, h.y + fy * 12);
  ctx.quadraticCurveTo(cx, cy, lx, ly);
  const stalk = ctx.createLinearGradient(h.x, h.y, lx, ly);
  stalk.addColorStop(0, rgba(mixRgb(violet, WHITE, 0.4), 0.6 * fade));
  stalk.addColorStop(1, rgba(WARM, 0.5 * fade));
  ctx.strokeStyle = stalk;
  ctx.lineWidth = 1.45;
  ctx.stroke();
  drawGlow(ctx, WARM, lx, ly, 25 + 5 * Math.sin(time * 2.4), (0.66 + 0.2 * exc) * fade);
  drawGlow(ctx, [1.0, 0.92, 0.76], lx, ly, 8, 0.92 * fade);
  ctx.beginPath();
  ctx.arc(lx, ly, 2.7, 0, TAU);
  ctx.fillStyle = rgba([1.0, 0.95, 0.86], 0.9 * fade);
  ctx.fill();

  // --- electric arcs when stirred by sonar -----------------------------------
  if (exc > 0.06) {
    for (let k = 0; k < 2; k++) {
      const start = 5 + k * 11;
      const count = 9;
      ctx.beginPath();
      for (let j = 0; j < count; j++) {
        const idx = Math.min(n - 2, start + j * 1.35);
        const i0 = Math.floor(idx);
        const i1 = Math.min(n - 1, i0 + 1);
        const fr = idx - i0;
        const px = lerp(pts[i0].x, pts[i1].x, fr);
        const py = lerp(pts[i0].y, pts[i1].y, fr);
        const off = Math.sin(time * 46 + k * 19 + j * 8.7) * (20 + 10 * Math.sin(j * 1.3 + time * 3)) * exc;
        const ang = Math.sin(j * 2.1 + k) * 1.4;
        const x = px + Math.cos(ang) * off;
        const y = py + Math.sin(ang) * off;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if (j === 4) drawGlow(ctx, mixRgb(violet, WHITE, 0.6), x, y, 15, 0.55 * exc * fade);
      }
      ctx.strokeStyle = rgba(mixRgb(violet, WHITE, 0.5), 0.55 * exc * fade);
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  The Light Whale                                                    */
/* ------------------------------------------------------------------ */

const SPINE_STARS: Array<[number, number]> = [
  [352, -94], [302, -112], [250, -124], [196, -132], [140, -135], [82, -133], [24, -130],
  [-34, -123], [-92, -113], [-150, -100], [-208, -84], [-266, -64], [-322, -44], [-378, -25], [-426, -10],
];

const FLANK_STARS: Array<[number, number, number]> = [
  [326, -54, 1.4], [268, -30, 1.1], [224, -66, 1.6], [168, -14, 1.2], [118, -58, 1.0], [70, -20, 1.5],
  [22, -62, 1.1], [-28, -28, 1.3], [-78, -74, 1.4], [-128, -38, 1.1], [-176, -16, 1.5], [-226, -50, 1.2],
  [-278, -16, 1.0], [-326, 2, 1.4], [282, 24, 1.2], [214, 34, 1.5], [144, 24, 1.1], [66, 48, 1.3],
  [-8, 28, 1.0], [-84, 12, 1.4], [-160, 32, 1.2], [-236, 16, 1.0], [376, -30, 1.3], [112, 80, 1.1],
  [16, 92, 1.2], [-100, 74, 1.0], [-210, 58, 1.2],
];

const STAR_LINKS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 4], [3, 4], [4, 6], [5, 6], [6, 8], [7, 8], [8, 10], [9, 10], [10, 12], [11, 12], [12, 13],
  [14, 15], [15, 16], [14, 16], [17, 18], [18, 19], [19, 20], [20, 21], [22, 0], [15, 23], [23, 24], [24, 25], [25, 26],
];

export function drawWhale(ctx: CanvasRenderingContext2D, w: WhaleEntity, time: number): void {
  if (!w.active || w.alpha <= 0.005) return;
  const glow: Rgb = [0.48, 0.95, 0.94];
  const cobalt: Rgb = [0.32, 0.56, 1.0];
  const gold: Rgb = [1.0, 0.82, 0.56];
  const darkBlue: Rgb = [0.03, 0.1, 0.2];

  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.rot);
  ctx.scale(w.scale, w.scale);
  ctx.globalAlpha = w.alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // immense ambient halo
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, glow, 0, -20, 620, 0.17);
  drawGlow(ctx, cobalt, -200, 40, 480, 0.11);
  drawGlow(ctx, gold, 420, 20, 250, 0.05);

  // --- tail flukes -----------------------------------------------------------
  ctx.save();
  ctx.translate(-418, 0);
  ctx.rotate(Math.sin(time * 0.72) * 0.075);
  ctx.translate(418, 0);
  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(-418, -30);
    ctx.bezierCurveTo(-462, -78, -540, -118, -642, -128);
    ctx.bezierCurveTo(-608, -84, -580, -42, -544, -6);
    ctx.quadraticCurveTo(-528, -2, -506, 0);
    ctx.quadraticCurveTo(-528, 2, -544, 6);
    ctx.bezierCurveTo(-580, 42, -608, 86, -642, 132);
    ctx.bezierCurveTo(-540, 120, -462, 80, -418, 32);
    ctx.closePath();
  };
  ctx.globalCompositeOperation = 'lighter';
  tail();
  ctx.strokeStyle = rgba(glow, 0.12);
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  tail();
  const tg = ctx.createLinearGradient(-640, 0, -410, 0);
  tg.addColorStop(0, 'rgba(4,20,38,0.86)');
  tg.addColorStop(0.6, 'rgba(9,42,64,0.82)');
  tg.addColorStop(1, 'rgba(10,50,72,0.8)');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  tail();
  const trim = ctx.createLinearGradient(-650, 0, -430, 0);
  trim.addColorStop(0, rgba(glow, 0.7));
  trim.addColorStop(0.6, rgba(glow, 0.3));
  trim.addColorStop(1, rgba(glow, 0.1));
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const u = i / 6;
    const sx = -500 - u * 108;
    const sy = (i % 2 === 0 ? -1 : 1) * (18 + u * 86);
    const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + i * 1.7);
    drawGlow(ctx, mixRgb(glow, WHITE, 0.4), sx, sy, 12 + 5 * tw, 0.45 + 0.35 * tw);
  }
  ctx.restore();

  // --- dorsal fin -------------------------------------------------------------
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  ctx.moveTo(-130, -138);
  ctx.quadraticCurveTo(-160, -190, -238, -186);
  ctx.quadraticCurveTo(-200, -164, -212, -118);
  ctx.closePath();
  ctx.fillStyle = 'rgba(6,30,52,0.8)';
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(glow, 0.4);
  ctx.lineWidth = 2;
  ctx.stroke();

  // --- body -------------------------------------------------------------------
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(508, 12);
    ctx.bezierCurveTo(494, -56, 434, -114, 334, -140);
    ctx.bezierCurveTo(210, -172, 50, -164, -100, -134);
    ctx.bezierCurveTo(-238, -107, -354, -66, -448, -28);
    ctx.lineTo(-448, 28);
    ctx.bezierCurveTo(-350, 58, -236, 92, -84, 126);
    ctx.bezierCurveTo(82, 162, 256, 164, 372, 128);
    ctx.bezierCurveTo(452, 104, 502, 68, 508, 12);
    ctx.closePath();
  };
  ctx.globalCompositeOperation = 'lighter';
  body();
  ctx.strokeStyle = rgba(glow, 0.1);
  ctx.lineWidth = 22;
  ctx.stroke();

  ctx.globalCompositeOperation = 'source-over';
  body();
  const bg = ctx.createLinearGradient(0, -160, 0, 160);
  bg.addColorStop(0, 'rgba(8,40,62,0.9)');
  bg.addColorStop(0.42, 'rgba(4,20,38,0.88)');
  bg.addColorStop(0.8, 'rgba(3,14,28,0.9)');
  bg.addColorStop(1, 'rgba(2,9,19,0.92)');
  ctx.fillStyle = bg;
  ctx.fill();

  // interior, clipped to body
  ctx.save();
  body();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';

  // moonlit dorsal wash
  const wash = ctx.createRadialGradient(170, -150, 20, 170, -130, 480);
  wash.addColorStop(0, rgba(glow, 0.26));
  wash.addColorStop(0.42, rgba(cobalt, 0.12));
  wash.addColorStop(1, rgba(cobalt, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(-500, -220, 1050, 450);

  const under = ctx.createLinearGradient(0, -150, 0, 40);
  under.addColorStop(0, rgba(glow, 0.22));
  under.addColorStop(0.3, rgba(glow, 0.04));
  under.addColorStop(1, rgba(glow, 0));
  ctx.fillStyle = under;
  ctx.fillRect(-480, -180, 1000, 240);

  // ventral pleats, like strings of a drowned instrument
  ctx.lineWidth = 1.6;
  for (let p = 0; p < 7; p++) {
    const sx = 486 - p * 13;
    const sy = 46 + p * 9;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(sx - 96, sy + 88, sx - 290, sy + 84, sx - 430 + p * 8, sy + 32 - p * 4);
    ctx.strokeStyle = rgba(glow, 0.11 + 0.035 * Math.sin(time * 0.8 + p));
    ctx.stroke();
  }

  // constellation lines
  ctx.strokeStyle = rgba(glow, 0.2);
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i < SPINE_STARS.length - 1; i++) {
    ctx.moveTo(SPINE_STARS[i][0], SPINE_STARS[i][1]);
    ctx.lineTo(SPINE_STARS[i + 1][0], SPINE_STARS[i + 1][1]);
  }
  for (const [a, b] of STAR_LINKS) {
    const pa = FLANK_STARS[a];
    const pb = FLANK_STARS[b];
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
  }
  ctx.stroke();

  // stars — the night sky it carries on its back
  for (let i = 0; i < SPINE_STARS.length; i++) {
    const [sx, sy] = SPINE_STARS[i];
    const tw = 0.55 + 0.45 * Math.sin(time * 1.25 + i * 1.5);
    drawGlow(ctx, i % 4 === 0 ? gold : mixRgb(glow, WHITE, 0.4), sx, sy, 16 + 8 * tw, 0.52 + 0.34 * tw);
    drawGlow(ctx, WHITE, sx, sy, 3.6 + 1.4 * tw, 0.92);
  }
  for (let i = 0; i < FLANK_STARS.length; i++) {
    const [sx, sy, sz] = FLANK_STARS[i];
    const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + i * 1.9 + 1.2);
    const col = i % 6 === 0 ? gold : i % 3 === 0 ? cobalt : mixRgb(glow, WHITE, 0.5);
    drawGlow(ctx, col, sx, sy, 9 + 6 * sz + 4 * tw, 0.46 + 0.38 * tw);
    drawGlow(ctx, WHITE, sx, sy, 2.2 + sz * 0.8, 0.86);
  }

  // a single, unmistakable large star near the shoulder
  drawGlow(ctx, gold, 292, -22, 34 + 6 * Math.sin(time * 1.1), 0.45);
  drawGlow(ctx, WHITE, 292, -22, 6, 0.95);
  ctx.beginPath();
  ctx.moveTo(272, -22);
  ctx.lineTo(312, -22);
  ctx.moveTo(292, -42);
  ctx.lineTo(292, -2);
  ctx.strokeStyle = rgba(gold, 0.4);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.restore(); // clip

  // rim along the back
  ctx.globalCompositeOperation = 'lighter';
  const rim = ctx.createLinearGradient(510, 0, -450, 0);
  rim.addColorStop(0, rgba(glow, 0));
  rim.addColorStop(0.25, rgba(glow, 0.36));
  rim.addColorStop(0.55, rgba(glow, 0.8));
  rim.addColorStop(0.85, rgba(cobalt, 0.45));
  rim.addColorStop(1, rgba(cobalt, 0));
  ctx.beginPath();
  ctx.moveTo(506, 10);
  ctx.bezierCurveTo(493, -56, 434, -114, 334, -140);
  ctx.bezierCurveTo(210, -172, 50, -164, -100, -134);
  ctx.bezierCurveTo(-238, -107, -354, -66, -448, -28);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(506, 10);
  ctx.bezierCurveTo(494, -56, 434, -114, 334, -140);
  ctx.bezierCurveTo(210, -172, 50, -164, -100, -134);
  ctx.bezierCurveTo(-238, -107, -354, -66, -448, -28);
  ctx.strokeStyle = rgba(glow, 0.13);
  ctx.lineWidth = 15;
  ctx.stroke();

  // mouth and jaw
  ctx.beginPath();
  ctx.moveTo(500, 34);
  ctx.quadraticCurveTo(438, 62, 346, 44);
  ctx.strokeStyle = rgba(glow, 0.42);
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(506, 12);
  ctx.bezierCurveTo(502, 68, 452, 104, 372, 128);
  ctx.strokeStyle = rgba(glow, 0.22);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // eye — old, calm, unbothered
  drawGlow(ctx, glow, 422, 16, 34, 0.35);
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  ctx.arc(422, 16, 8.5, 0, TAU);
  ctx.fillStyle = 'rgba(3,12,22,0.95)';
  ctx.fill();
  ctx.strokeStyle = rgba(glow, 0.72);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, WHITE, 423, 15, 6, 0.95);

  // a wreath of drifting light around the brow
  for (let i = 0; i < 6; i++) {
    const a = time * 0.35 + (i / 6) * TAU;
    drawGlow(ctx, mixRgb(glow, WHITE, 0.5), 420 + Math.cos(a) * 30, 16 + Math.sin(a) * 16, 8, 0.55);
  }

  // --- pectoral fin -----------------------------------------------------------
  ctx.save();
  ctx.translate(208, 104);
  ctx.rotate(0.12 + Math.sin(time * 0.82 + 0.8) * 0.11);
  ctx.translate(-208, -104);
  const finPath = () => {
    ctx.beginPath();
    ctx.moveTo(238, 100);
    ctx.bezierCurveTo(228, 170, 142, 238, 44, 260);
    ctx.bezierCurveTo(94, 214, 130, 160, 164, 112);
    ctx.closePath();
  };
  ctx.globalCompositeOperation = 'lighter';
  finPath();
  ctx.strokeStyle = rgba(glow, 0.12);
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  finPath();
  const fg = ctx.createLinearGradient(230, 100, 60, 255);
  fg.addColorStop(0, 'rgba(9,46,68,0.9)');
  fg.addColorStop(0.55, 'rgba(5,24,42,0.86)');
  fg.addColorStop(1, 'rgba(4,16,30,0.7)');
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  finPath();
  const fRim = ctx.createLinearGradient(238, 100, 50, 258);
  fRim.addColorStop(0, rgba(glow, 0.25));
  fRim.addColorStop(0.6, rgba(glow, 0.62));
  fRim.addColorStop(1, rgba(mixRgb(glow, WHITE, 0.4), 0.82));
  ctx.strokeStyle = fRim;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const u = 0.2 + i * 0.16;
    const px = lerp(220, 84, u) + Math.sin(i * 2.1) * 10;
    const py = lerp(118, 248, u) + Math.cos(i * 1.7) * 8;
    drawGlow(ctx, mixRgb(glow, WHITE, 0.4), px, py, 10 + (i % 2) * 4, 0.55 + 0.25 * Math.sin(time * 1.6 + i));
  }
  ctx.restore();

  // soft trailing motes along the back
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) {
    const ph = time * 0.6 + i * 1.7;
    const sx = 330 - ((i * 71 + time * 18) % 760);
    const sy = -100 - (i % 3) * 18 + Math.sin(ph) * 18 - (330 - sx) * 0.08;
    drawGlow(ctx, mixRgb(glow, WHITE, 0.4), sx, sy, 8 + (i % 3) * 3, 0.35 + 0.25 * Math.sin(ph * 1.3));
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Flora — bioluminescent sea fans and kelp                           */
/* ------------------------------------------------------------------ */

export function createFlora(W: number, H: number): { fans: FanCluster[]; kelp: KelpStrand[] } {
  const narrow = W < 720;
  const fans: FanCluster[] = [];
  const kelp: KelpStrand[] = [];

  interface FanSpec {
    nx: number;
    ny: number;
    h: number;
    spread: number;
    phase: number;
    depth: 'far' | 'near';
    sway: number;
    seed: number;
  }

  const specs: FanSpec[] = narrow
    ? [
        { nx: 0.9, ny: 1.035, h: H * 0.18, spread: 0.6, phase: 0.4, depth: 'near', sway: 4.5, seed: 21 },
        { nx: 0.08, ny: 1.04, h: H * 0.14, spread: 0.62, phase: 2.1, depth: 'near', sway: 4, seed: 37 },
        { nx: 0.62, ny: 1.05, h: H * 0.1, spread: 0.55, phase: 4.2, depth: 'far', sway: 3, seed: 53 },
      ]
    : [
        { nx: 0.838, ny: 1.035, h: Math.min(H * 0.255, 270), spread: 0.62, phase: 0.4, depth: 'near', sway: 8, seed: 21 },
        { nx: 0.602, ny: 1.045, h: Math.min(H * 0.165, 180), spread: 0.58, phase: 3.4, depth: 'near', sway: 6, seed: 11 },
        { nx: 0.03, ny: 1.025, h: Math.min(H * 0.155, 170), spread: 0.62, phase: 2.1, depth: 'near', sway: 6, seed: 37 },
        { nx: 0.475, ny: 1.05, h: Math.min(H * 0.125, 140), spread: 0.55, phase: 4.2, depth: 'far', sway: 4.5, seed: 53 },
        { nx: 0.955, ny: 1.035, h: Math.min(H * 0.16, 175), spread: 0.56, phase: 5.1, depth: 'far', sway: 5, seed: 71 },
      ];

  for (const spec of specs) {
    const segs: FanSegment[] = [];
    const tips: FanTip[] = [];
    const rng = mulberry32(spec.seed * 7919 + 13);
    const grow = (x: number, y: number, angle: number, len: number, width: number, depth: number, hue: number) => {
      const bend = (rng() - 0.5) * 0.18;
      const aim = angle + bend * 0.55;
      const endX = x + Math.cos(aim) * len;
      const endY = y + Math.sin(aim) * len;
      segs.push({
        x1: x, y1: y, x2: endX, y2: endY, w: Math.max(0.65, width), d: clamp(-endY / spec.h, 0, 1), hue,
      });
      if (depth <= 0) {
        tips.push({ x: endX, y: endY, phase: rng() * TAU, size: (4.2 + rng() * 4.8) * spec.spread, hue });
        return;
      }
      const children = depth >= 4 ? [-1, 0.06, 1] : depth === 2 && rng() < 0.24 ? [-1, 0.04, 1] : [-1, 1];
      for (const c of children) {
        const central = Math.abs(c) < 0.2;
        const spreadAng = (0.25 + rng() * 0.2) * c + (central ? (rng() - 0.5) * 0.3 : 0);
        const nextAngle = angle + bend + spreadAng;
        const nextLen = len * (0.66 + rng() * 0.15) * (central ? 1.08 : 1);
        grow(endX, endY, nextAngle, nextLen, width * 0.68, depth - 1, clamp(hue + 0.19 + rng() * 0.15, 0, 1));
      }
    };
    grow(0, 6, -Math.PI / 2 + (rng() - 0.5) * 0.26, spec.h * 0.275, 3.4, 4, 0);
    fans.push({
      nx: spec.nx, ny: spec.ny, height: spec.h, spread: spec.spread, phase: spec.phase, depth: spec.depth,
      sway: spec.sway, segments: segs, tips,
    });
  }

  if (narrow) {
    kelp.push({ nx: 0.95, ny: 1.03, height: H * 0.32, width: 13, sway: 16, phase: 0.7, depth: 'near' });
    kelp.push({ nx: 0.04, ny: 1.03, height: H * 0.25, width: 11, sway: 13, phase: 3.1, depth: 'far' });
  } else {
    kelp.push({ nx: 0.915, ny: 1.03, height: H * 0.44, width: 16, sway: 26, phase: 0.7, depth: 'near' });
    kelp.push({ nx: 0.948, ny: 1.035, height: H * 0.33, width: 12, sway: 20, phase: 2.3, depth: 'far' });
    kelp.push({ nx: 0.008, ny: 1.03, height: H * 0.36, width: 14, sway: 22, phase: 4.1, depth: 'near' });
    kelp.push({ nx: 0.545, ny: 1.04, height: H * 0.2, width: 8, sway: 14, phase: 5.7, depth: 'far' });
  }
  return { fans, kelp };
}

export function drawFlora(
  ctx: CanvasRenderingContext2D,
  fans: FanCluster[],
  kelp: KelpStrand[],
  depthFilter: 'far' | 'near',
  time: number,
  palette: Palette,
  fade = 1,
  W = 0,
  H = 0,
): void {
  if (fade <= 0.01) return;
  const baseCol = mixRgb(palette.glow, palette.ray, 0.34);
  const tipCol = mixRgb(palette.accent, palette.ray, 0.24);
  const farFactor = depthFilter === 'far' ? 0.5 : 1;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // kelp ribbons first
  for (const k of kelp) {
    if (k.depth !== depthFilter) continue;
    const bx = k.nx * W;
    const by = k.ny * H;
    const n = 16;
    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    const mid: Array<[number, number]> = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const cx = bx + Math.sin(time * 0.42 + k.phase + u * 2.6) * k.sway * Math.pow(u, 1.25) + Math.sin(time * 0.23 + k.phase * 2 + u * 5) * 7 * u;
      const cy = by - u * k.height;
      const half = k.width * 0.5 * Math.sin(Math.PI * clamp(u * 0.94 + 0.03, 0, 1)) * (0.7 + 0.3 * Math.sin(u * 11 + time * 0.6 + k.phase));
      left.push([cx - half, cy]);
      right.push([cx + half, cy]);
      mid.push([cx, cy]);
    }
    ctx.globalCompositeOperation = 'source-over';
    const kg = ctx.createLinearGradient(0, by, 0, by - k.height);
    kg.addColorStop(0, rgba(palette.glow, 0.02 * fade * farFactor));
    kg.addColorStop(0.4, rgba(palette.glow, 0.085 * fade * farFactor));
    kg.addColorStop(0.85, rgba(palette.glow, 0.045 * fade * farFactor));
    kg.addColorStop(1, rgba(palette.glow, 0));
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = n; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = kg;
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(mid[0][0], mid[0][1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(mid[i][0], mid[i][1]);
    ctx.strokeStyle = rgba(palette.glow, 0.16 * fade * farFactor);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // glowing buds along the stem
    for (let i = 3; i <= 13; i += 2) {
      const p = mid[i];
      drawGlow(ctx, baseCol, p[0], p[1], 9, 0.3 * fade * farFactor * (0.6 + 0.4 * Math.sin(time * 0.9 + i + k.phase)));
    }
  }

  // fans
  for (const fan of fans) {
    if (fan.depth !== depthFilter) continue;
    const bx = fan.nx * W;
    const by = fan.ny * H;
    const swayAt = (y: number) => {
      const d = clamp((by - y) / fan.height, 0, 1);
      return Math.sin(time * 0.55 + fan.phase + d * 2.2) * fan.sway * d + Math.sin(time * 0.3 + fan.phase * 1.7 + d * 4.5) * fan.sway * 0.3 * d;
    };

    ctx.globalCompositeOperation = 'lighter';
    // glow body pass
    for (const s of fan.segments) {
      const sw1 = swayAt(by + s.y1);
      const sw2 = swayAt(by + s.y2);
      ctx.beginPath();
      ctx.moveTo(bx + s.x1 + sw1, by + s.y1);
      ctx.lineTo(bx + s.x2 + sw2, by + s.y2);
      ctx.strokeStyle = rgba(baseCol, 0.055 * fade * farFactor);
      ctx.lineWidth = s.w * 3.0 * (depthFilter === 'far' ? 0.8 : 1);
      ctx.stroke();
    }
    // crisp branches
    for (const s of fan.segments) {
      const sw1 = swayAt(by + s.y1);
      const sw2 = swayAt(by + s.y2);
      const col = mixRgb(baseCol, tipCol, clamp(s.hue * 0.85, 0, 1));
      ctx.beginPath();
      ctx.moveTo(bx + s.x1 + sw1, by + s.y1);
      ctx.lineTo(bx + s.x2 + sw2, by + s.y2);
      ctx.strokeStyle = rgba(col, (0.34 + 0.24 * s.hue) * fade * farFactor);
      ctx.lineWidth = s.w * (depthFilter === 'far' ? 0.72 : 1);
      ctx.stroke();
    }
    // glowing polyps at the tips
    for (const tip of fan.tips) {
      const sw = swayAt(by + tip.y);
      const tw = 0.6 + 0.4 * Math.sin(time * 1.25 + tip.phase);
      const col = mixRgb(baseCol, tipCol, clamp(tip.hue + 0.06, 0, 1));
      drawGlow(ctx, col, bx + tip.x + sw, by + tip.y, tip.size * 1.85 * (depthFilter === 'far' ? 0.75 : 1), (0.34 + 0.26 * tw) * fade * farFactor);
      drawGlow(ctx, WHITE, bx + tip.x + sw, by + tip.y, 1.8, 0.45 * tw * fade * farFactor);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Particles, bloom, sonar                                            */
/* ------------------------------------------------------------------ */

export function drawMotes(
  ctx: CanvasRenderingContext2D,
  motes: MoteParticle[],
  front: boolean,
  time: number,
  palette: Palette,
  fade = 1,
  highlightNear?: { x: number; y: number; active: boolean },
): void {
  const col = mixRgb(palette.glow, [0.95, 0.99, 1.0], 0.5);
  const gold = [1.0, 0.86, 0.62] as Rgb;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of motes) {
    const isFront = m.z >= 0.72;
    if (isFront !== front) continue;
    let boost = 0;
    if (highlightNear?.active) {
      const dx = m.x - highlightNear.x;
      const dy = m.y - highlightNear.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 18000) boost = 1 - Math.sqrt(d2) / 134;
    }
    const tw = 0.72 + 0.28 * Math.sin(time * m.twinkle + m.phase);
    const alpha = (0.14 + 0.42 * m.z) * tw * (1 + boost * 0.8) * fade;
    const r = m.size * (0.55 + m.z * 0.62) * (1 + boost * 0.4);
    ctx.beginPath();
    ctx.arc(m.x, m.y, r, 0, TAU);
    ctx.fillStyle = rgba(m.tone > 0.85 ? gold : col, alpha);
    ctx.fill();
    if (m.z > 0.95 || boost > 0.45) {
      drawGlow(ctx, m.tone > 0.85 ? gold : col, m.x, m.y, r * (4.5 + boost * 4), (0.16 + boost * 0.3) * fade);
    }
  }
  ctx.restore();
}

export function drawBokeh(
  ctx: CanvasRenderingContext2D,
  bokeh: Array<{ nx: number; ny: number; z: number; size: number; phase: number; tone: number; dir: number }>,
  time: number,
  palette: Palette,
  W: number,
  H: number,
): void {
  if (bokeh.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cool = mixRgb(palette.glow, palette.ray, 0.45);
  for (const b of bokeh) {
    const speed = 2.4 + b.z * 6.5;
    const x = w0(b.nx * W + time * speed * b.dir, -50, W + 50);
    const y = w0(b.ny * H + Math.sin(time * 0.1 + b.phase) * 28, -50, H + 50);
    const r = b.size * (0.82 + 0.18 * Math.sin(time * 0.22 + b.phase));
    const alpha = (0.045 + 0.08 * b.z) * (0.72 + 0.28 * Math.sin(time * 0.28 + b.phase * 1.7));
    drawGlow(ctx, b.tone > 0.84 ? mixRgb(cool, WHITE, 0.4) : cool, x, y, r, alpha);
  }
  ctx.restore();
}

function w0(v: number, lo: number, hi: number): number {
  const span = hi - lo;
  return ((((v - lo) % span) + span) % span) + lo;
}

export function drawBurst(ctx: CanvasRenderingContext2D, particles: BurstParticle[], time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const u = clamp(p.life / p.maxLife, 0, 1);
    const alpha = Math.pow(u, 0.85) * (0.72 + 0.28 * Math.sin(time * 5 + p.twinkle));
    drawGlow(ctx, p.rgb, p.x, p.y, p.size * (2.6 + (1 - u) * 1.6), 0.68 * alpha);
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.5, p.size * 0.36), 0, TAU);
    ctx.fillStyle = rgba(mixRgb(p.rgb, WHITE, 0.65), Math.min(1, alpha * 1.15));
    ctx.fill();
  }
  ctx.restore();
}

export function drawBloom(
  ctx: CanvasRenderingContext2D,
  sparks: BloomSpark[],
  bloom: number,
  time: number,
  palette: Palette,
  W: number,
  H: number,
): void {
  if (bloom <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, palette.glow, W * 0.22, H * 0.3, Math.max(W, H) * 0.42, 0.075 * bloom);
  drawGlow(ctx, palette.accent, W * 0.78, H * 0.42, Math.max(W, H) * 0.4, 0.07 * bloom);
  drawGlow(ctx, mixRgb(palette.glow, palette.ray, 0.5), W * 0.5, H * 0.74, Math.max(W, H) * 0.36, 0.055 * bloom);
  for (const s of sparks) {
    const px = s.x + Math.sin(time * 0.24 + s.phase) * 46 + Math.sin(time * 0.11 + s.phase * 2) * 22;
    const py = s.y + Math.cos(time * 0.2 + s.phase * 1.3) * 34 - ((time * 6 * (0.4 + (s.tone % 0.4))) % 120);
    const wave = Math.pow(0.5 + 0.5 * Math.sin(px * 0.011 + py * 0.009 + time * 1.05 + s.phase * 2), 3);
    const col = s.tone > 0.86 ? [1.0, 0.86, 0.6] as Rgb : s.tone > 0.62 ? palette.accent : mixRgb(palette.glow, WHITE, 0.35);
    const vis = 0.25 + 0.75 * wave;
    drawGlow(ctx, col, px, py, s.size * (3.2 + 2.8 * wave), bloom * vis * 0.62);
    ctx.beginPath();
    ctx.arc(px, py, s.size * 0.42, 0, TAU);
    ctx.fillStyle = rgba(WHITE, bloom * vis * 0.72);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSonar(ctx: CanvasRenderingContext2D, pulses: SonarPulse[], palette: Palette): void {
  if (pulses.length === 0) return;
  const glow = mixRgb(palette.glow, [0.85, 0.95, 1.0], 0.4);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of pulses) {
    const prog = clamp(p.age / p.duration, 0, 1);
    const fade = Math.pow(1 - prog, 1.5);
    if (fade <= 0.01) continue;
    // outer soft ring
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, TAU);
    ctx.strokeStyle = rgba(glow, 0.08 * fade);
    ctx.lineWidth = 16;
    ctx.stroke();
    // main hairline
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, TAU);
    ctx.strokeStyle = rgba(glow, 0.7 * fade);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // trailing inner ring
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0, p.radius - 13), 0, TAU);
    ctx.strokeStyle = rgba(glow, 0.24 * fade);
    ctx.lineWidth = 1;
    ctx.stroke();
    // bright leading arc segments
    const rot = p.age * 0.6;
    for (let s = 0; s < 4; s++) {
      const a0 = rot + s * (TAU / 4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, a0, a0 + 0.34);
      ctx.strokeStyle = rgba(WHITE, 0.85 * fade);
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    // fine tick ring
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0, p.radius - 26), 0, TAU);
    ctx.setLineDash([3, 13]);
    ctx.strokeStyle = rgba(glow, 0.28 * fade);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    // origin flash
    if (p.age < 0.35) {
      drawGlow(ctx, glow, p.x, p.y, 80 * (1 - p.age / 0.35) + 20, (1 - p.age / 0.35) * 0.6);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/*  Cursor & specimen label                                            */
/* ------------------------------------------------------------------ */

export function drawCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  hover: HoverInfo | null,
  isKnown: boolean,
  palette: Palette,
  visible: boolean,
  pressed = false,
): void {
  if (!visible) return;
  const amber = WARM;
  const glow = mixRgb(palette.glow, WHITE, 0.35);
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
  const baseR = 12.5 + (hover ? 8.5 : 0) + (pressed ? -2.5 : 0) + pulse * 1.0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // soft warm aura
  drawGlow(ctx, amber, x, y, hover ? 40 : 24, 0.16 + (hover ? 0.1 : 0) + pulse * 0.03);

  // hairline ring
  ctx.beginPath();
  ctx.arc(x, y, baseR, 0, TAU);
  ctx.strokeStyle = rgba(amber, 0.82);
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // rotating tick arcs
  for (let i = 0; i < 3; i++) {
    const a0 = time * 0.55 + i * (TAU / 3);
    ctx.beginPath();
    ctx.arc(x, y, baseR + 4.5, a0, a0 + 0.4);
    ctx.strokeStyle = rgba(glow, hover ? 0.68 : 0.36);
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }

  // center point
  ctx.beginPath();
  ctx.arc(x, y, 2.2 + (pressed ? 1 : 0), 0, TAU);
  ctx.fillStyle = rgba([1.0, 0.94, 0.84], 0.96);
  ctx.fill();

  if (hover) {
    const sp = SPECIES_BY_ID[hover.species];
    const col: Rgb = [sp.rgb[0] / 255, sp.rgb[1] / 255, sp.rgb[2] / 255];
    const latin = sp.latin;
    const common = sp.common.toUpperCase();
    const status = isKnown ? 'LOGGED  ·  CLICK TO GREET' : 'CLICK TO LOG';
    ctx.font = 'italic 23px "Instrument Serif", Georgia, serif';
    const wLatin = ctx.measureText(latin).width;
    ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
    const wCommon = ctx.measureText(common).width;
    const wStatus = ctx.measureText(status).width;
    const boxW = Math.max(wLatin, wCommon, wStatus) + 54;
    const boxH = 90;
    let bx = x + 50;
    let by = y - boxH - 30;
    if (bx + boxW > window.innerWidth - 14) bx = x - boxW - 50;
    if (by < 82) by = y + 42;
    if (by + boxH > window.innerHeight - 16) by = window.innerHeight - boxH - 16;

    // corner brackets around the ring
    ctx.strokeStyle = rgba(col, 0.72);
    ctx.lineWidth = 1.4;
    for (let q = 0; q < 4; q++) {
      const a = time * 0.3 + q * (Math.PI / 2) + 0.25;
      ctx.beginPath();
      ctx.arc(x, y, baseR + 10, a, a + 0.46);
      ctx.stroke();
    }

    // leader line
    ctx.beginPath();
    ctx.moveTo(x + baseR + 11, y - baseR - 3);
    ctx.lineTo(bx, by + boxH);
    ctx.strokeStyle = rgba(col, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();

    // label card
    ctx.globalCompositeOperation = 'source-over';
    const r = 12;
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.lineTo(bx + boxW - r, by);
    ctx.quadraticCurveTo(bx + boxW, by, bx + boxW, by + r);
    ctx.lineTo(bx + boxW, by + boxH - r);
    ctx.quadraticCurveTo(bx + boxW, by + boxH, bx + boxW - r, by + boxH);
    ctx.lineTo(bx + r, by + boxH);
    ctx.quadraticCurveTo(bx, by + boxH, bx, by + boxH - r);
    ctx.lineTo(bx, by + r);
    ctx.quadraticCurveTo(bx, by, bx + r, by);
    ctx.closePath();
    ctx.fillStyle = 'rgba(3, 12, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = rgba(col, 0.4);
    ctx.lineWidth = 1;
    ctx.stroke();
    // inner hairline for a quiet glass edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(bx + r + 4, by + 1.5);
    ctx.lineTo(bx + boxW - r - 4, by + 1.5);
    ctx.stroke();

    // color pip
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, col, bx + 21, by + 26, 14, 0.55);
    ctx.beginPath();
    ctx.arc(bx + 21, by + 26, 2.5, 0, TAU);
    ctx.fillStyle = rgba(col, 0.95);
    ctx.fill();

    // latin name
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'italic 23px "Instrument Serif", Georgia, serif';
    ctx.fillStyle = 'rgba(242, 251, 249, 0.97)';
    ctx.fillText(latin, bx + 36, by + 34);

    // common name
    ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = rgba(col, 0.94);
    ctx.fillText(common, bx + 36, by + 53);

    // divider
    ctx.strokeStyle = 'rgba(190, 240, 240, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + 20, by + 63);
    ctx.lineTo(bx + boxW - 20, by + 63);
    ctx.stroke();

    // status
    ctx.fillStyle = isKnown ? 'rgba(205, 230, 230, 0.82)' : rgba(amber, 0.96);
    ctx.fillText(status, bx + 36, by + 78);
    drawGlow(ctx, isKnown ? glow : amber, bx + 24, by + 74, 6.5, 0.65);
  }
  ctx.restore();
}

export { FISH_COLORS, WHITE, WARM };
