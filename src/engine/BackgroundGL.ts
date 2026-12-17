import type { Palette } from '../data/zones';

const VERT = `#version 300 es
in vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uDeep;
uniform vec3 uRay;
uniform vec3 uGlow;
uniform vec3 uAccent;
uniform float uRayStrength;
uniform float uCaustic;
uniform float uEmber;
uniform float uBloom;
uniform float uSonar;
uniform float uWhale;
uniform vec4 uRipples[4];

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = rot * p * 2.03 + 11.7;
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float t = uTime;

  // --- abyssal water column ------------------------------------------------
  vec3 col = mix(uDeep, uMid, smoothstep(0.0, 0.68, uv.y));
  col = mix(col, uTop, smoothstep(0.48, 1.12, uv.y) * 0.95);

  vec2 sunUV = vec2(0.66, 1.06);
  vec2 sunD = (uv - sunUV) * vec2(aspect, 1.0);
  float pool = exp(-dot(sunD, sunD) * 3.3);
  col += uRay * pool * (0.03 + 0.08 * uRayStrength);

  vec2 q = vec2(p.x * 1.25, p.y * 1.45) + vec2(t * 0.011, -t * 0.007);
  float warp = fbm(q * 0.9 + vec2(1.7, 9.2) + t * 0.009);
  float mass = fbm(q * 1.65 + warp * 1.35 + vec2(4.1, 0.6));
  col += mix(uMid, uTop, 0.36) * (mass - 0.52) * 0.34;
  col *= 0.83 + 0.25 * mass;

  // faint luminous currents drifting through the haze
  float current = smoothstep(0.54, 0.88, fbm(q * 1.15 + vec2(-t * 0.02, t * 0.014) + 6.3));
  col += uGlow * current * 0.028;

  // --- volumetric light shafts (the same sun that feeds the pool above) -----
  vec2 sunP = (sunUV - vec2(0.5)) * vec2(aspect, 1.0);
  vec2 L = p - sunP;
  float ang = atan(L.x, -L.y);
  float nA = fbm(vec2(ang * 2.3 + 2.1, t * 0.032));
  float nB = fbm(vec2(ang * 5.4 - 4.2, t * 0.05 + nA * 0.8));
  float r1 = pow(max(0.0, 0.5 + 0.5 * sin(ang * 7.4 + nA * 4.2)), 3.2);
  float r2 = pow(max(0.0, 0.5 + 0.5 * sin(ang * 13.5 - nB * 5.0 + 1.4)), 6.0);
  float rays = r1 * (0.56 + 0.44 * nB) + r2 * 0.55;
  float len = length(L);
  rays *= 0.8 + 0.2 * sin(len * 16.0 - t * 0.5 + nA * 7.0);
  float down = 1.0 - smoothstep(-0.2, 0.04, L.y);
  float fall = exp(-len * 1.18) * down;
  float breathe = 0.8 + 0.2 * sin(t * 0.21 + nA * 5.0);
  col += uRay * rays * fall * uRayStrength * breathe * 1.3;

  // --- caustic lace in the upper water --------------------------------------
  if (uCaustic > 0.002) {
    vec2 cp = p * vec2(4.2, 5.2) + vec2(t * 0.032, -t * 0.018);
    cp += 0.32 * vec2(fbm(cp * 0.55 + 3.1), fbm(cp * 0.55 + 8.7));
    float c = 0.0;
    for (int i = 0; i < 3; i++) {
      cp += 0.34 * vec2(sin(cp.y * 1.9 + t * 0.3 + float(i)), cos(cp.x * 1.5 - t * 0.25));
      float k = 1.0 - abs(sin(cp.x + cp.y * 0.9));
      c += pow(k, 7.0);
    }
    c *= 0.333;
    float surf = smoothstep(0.26, 0.96, uv.y);
    float cone = exp(-dot(sunD, sunD) * 2.1);
    col += uRay * c * surf * (0.28 + 0.72 * cone) * uCaustic * 0.62;
  }

  // --- distant seamount silhouettes -----------------------------------------
  float ridge1 = fbm(vec2(p.x * 0.95 + 4.2, 0.7));
  float h1 = -0.36 + ridge1 * 0.21;
  float m1 = 1.0 - smoothstep(h1 - 0.008, h1 + 0.032, p.y);
  vec3 farRidge = mix(uDeep * 0.82, uMid * 0.52, 0.35);
  col = mix(col, farRidge, m1 * 0.55);
  col += uRay * exp(-abs(p.y - h1) * 150.0) * 0.05 * uRayStrength;

  float ridge2 = fbm(vec2(p.x * 1.85 + 9.4, 2.1) + vec2(t * 0.002, 0.0));
  float h2 = -0.455 + ridge2 * 0.15;
  float m2 = 1.0 - smoothstep(h2 - 0.006, h2 + 0.02, p.y);
  col = mix(col, uDeep * 0.58, m2 * 0.86);
  col += uGlow * exp(-abs(p.y - h2) * 170.0) * 0.028 * m2;

  // --- hadal vent glow ------------------------------------------------------
  if (uEmber > 0.002) {
    vec2 vq = vec2(p.x * 2.7 + 1.7, t * 0.055);
    float embers = fbm(vq);
    float vent = exp(-pow((uv.y - 0.02) * 4.4, 2.0)) * (0.32 + 0.68 * embers);
    col += uGlow * vent * uEmber * 0.31;
    // two warm vent plumes breathing near the trench floor
    float plumeA = exp(-pow((uv.x - 0.2 - 0.02 * sin(t * 0.2)) * 7.0, 2.0)) * exp(-pow((uv.y - 0.12) * 4.2, 2.0));
    float plumeB = exp(-pow((uv.x - 0.71 + 0.02 * sin(t * 0.17 + 1.4)) * 8.0, 2.0)) * exp(-pow((uv.y - 0.1) * 4.8, 2.0));
    float plume = (plumeA + plumeB) * (0.55 + 0.45 * sin(t * 0.35 + embers * 6.0));
    col += uGlow * max(plume, 0.0) * uEmber * 0.11;
  }

  // --- distant marine snow --------------------------------------------------
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float sc = 1.0 + fi * 0.72;
    vec2 sp = p * vec2(13.0, 15.0) * sc + vec2(t * (0.07 + fi * 0.045), t * (0.035 + fi * 0.02));
    vec2 cell = floor(sp);
    vec2 off = fract(sp) - 0.5;
    float h = hash21(cell + fi * 17.0);
    vec2 dpos = (vec2(hash21(cell + 1.3), hash21(cell + 5.7)) - 0.5) * 0.56;
    float d = length(off - dpos);
    float spec = smoothstep(0.07, 0.0, d) * step(0.64, h) * (0.35 + 0.65 * hash21(cell + 9.1));
    col += mix(uGlow, vec3(0.88), 0.45) * spec * (0.36 + 0.22 * fi);
  }

  // --- aurora bloom ---------------------------------------------------------
  if (uBloom > 0.002) {
    vec2 bp = p * vec2(1.5, 1.95) + 2.4;
    float sw = fbm(bp + vec2(t * 0.07, -t * 0.05) + fbm(bp * 1.3 + t * 0.036) * 0.85);
    float bands = smoothstep(0.43, 0.79, sw);
    vec3 bc = mix(uGlow, uAccent, smoothstep(0.34, 0.72, fbm(bp * 0.8 + 7.3 + t * 0.02)));
    col += bc * bands * uBloom * 0.24;

    // aurora curtains: three breathing veils of teal-to-rose light in the upper water
    vec2 ap = vec2(p.x * 1.15, p.y * 1.0 + 0.28);
    float warpA = fbm(vec2(ap.x * 1.5 + t * 0.034, ap.y * 1.1 - t * 0.02) + 4.0);
    float wave = sin(ap.x * 5.2 + ap.y * 2.4 + warpA * 4.4 + t * 0.075) * 0.5 + 0.5;
    float curtain = smoothstep(0.7, 0.97, wave);
    float fold = 0.55 + 0.45 * sin(ap.x * 11.0 - ap.y * 3.0 + warpA * 7.0 + t * 0.05);
    float upper = smoothstep(0.02, 0.5, uv.y + 0.16 * sin(ap.x * 3.0 + warpA * 2.2));
    vec3 auroraLow = mix(vec3(0.14, 0.95, 0.86), vec3(0.38, 0.74, 1.0), clamp(uv.y + 0.15, 0.0, 1.0));
    vec3 auroraHigh = mix(vec3(1.0, 0.38, 0.66), vec3(1.0, 0.82, 0.52), warpA);
    vec3 aurora = mix(auroraLow, auroraHigh, smoothstep(0.18, 0.82, uv.y + warpA * 0.28));
    col += aurora * curtain * (0.5 + 0.5 * fold) * upper * uBloom * 0.27;

    vec2 g = p * 24.0 + vec2(t * 0.11, sin(t * 0.22 + p.x * 4.2) * 0.45);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float hh = hash21(id + 3.7);
    vec2 od = (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.6;
    float dd = length(f - od);
    float tw = pow(max(0.0, sin(t * 2.1 + hh * 42.0)), 5.0);
    col += mix(uGlow, vec3(1.0), 0.45) * smoothstep(0.085, 0.0, dd) * step(0.5, hh) * tw * uBloom * 0.85;
  }

  // --- pointer light --------------------------------------------------------
  vec2 mLight = uMouse - p;
  col += uGlow * exp(-dot(mLight, mLight) * 13.0) * 0.04;

  // --- clicks: luminous ripples --------------------------------------------
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    if (r.w > 0.0) {
      vec2 dv = p - r.xy;
      float d = length(dv);
      float rad = r.z * 0.5;
      float ring = exp(-pow((d - rad) * 25.0, 2.0)) * 0.85 + exp(-pow((d - rad * 0.68) * 36.0, 2.0)) * 0.34;
      ring *= exp(-r.z * 1.15) * r.w;
      col += mix(uGlow, vec3(1.0), 0.28) * ring * 0.095;
    }
  }

  // --- sonar / leviathan global shadings ------------------------------------
  col += uGlow * uSonar * 0.028;
  col *= 1.0 - uWhale * 0.14;
  col += uGlow * uWhale * 0.012;

  // --- vignette, lower-depth falloff and film grain -------------------------
  vec2 vc = (uv - 0.5) * vec2(1.04, 1.12);
  float vig = 1.0 - smoothstep(0.27, 0.88, length(vc)) * 0.72;
  col *= vig;
  col *= 1.0 - smoothstep(0.46, 0.0, uv.y) * 0.27;

  float grain = hash21(gl_FragCoord.xy + fract(t) * 91.7) - 0.5;
  col += grain * 0.026;
  col = max(col, vec3(0.0));
  col += (hash21(gl_FragCoord.xy + 17.0) - 0.5) / 255.0;

  outColor = vec4(col, 1.0);
}
`;

export interface BgFrame {
  time: number;
  mouseX: number; // world coords: x in [-aspect/2, aspect/2], y in [-0.5, 0.5]
  mouseY: number;
  palette: Palette;
  bloom: number;
  sonar: number;
  whale: number;
  ripples: Float32Array; // 4 * vec4 (x, y, age, strength)
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('[LUMEN] shader compile failed:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export class BackgroundGL {
  readonly canvas: HTMLCanvasElement;
  readonly ok: boolean;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private uni: Record<string, WebGLUniformLocation | null> = {};
  private pixelW = 0;
  private pixelH = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      gl = null;
    }
    if (!gl) {
      this.ok = false;
      return;
    }
    this.gl = gl;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      this.ok = false;
      return;
    }
    const prog = gl.createProgram();
    if (!prog) {
      this.ok = false;
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[LUMEN] program link failed:', gl.getProgramInfoLog(prog));
      this.ok = false;
      return;
    }
    this.program = prog;

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    if (!vao || !vbo) {
      this.ok = false;
      return;
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.vao = vao;
    this.vbo = vbo;

    const names = [
      'uRes', 'uTime', 'uMouse', 'uTop', 'uMid', 'uDeep', 'uRay', 'uGlow', 'uAccent',
      'uRayStrength', 'uCaustic', 'uEmber', 'uBloom', 'uSonar', 'uWhale', 'uRipples',
    ];
    for (const n of names) this.uni[n] = gl.getUniformLocation(prog, n);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0.008, 0.03, 0.055, 1);
    this.ok = true;
  }

  resize(pixelW: number, pixelH: number): void {
    const w = Math.max(2, Math.floor(pixelW));
    const h = Math.max(2, Math.floor(pixelH));
    if (w === this.pixelW && h === this.pixelH) return;
    this.pixelW = w;
    this.pixelH = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl?.viewport(0, 0, w, h);
  }

  render(f: BgFrame): void {
    const gl = this.gl;
    const prog = this.program;
    if (!this.ok || !gl || !prog || this.pixelW < 2) return;

    gl.useProgram(prog);
    gl.bindVertexArray(this.vao);
    const u = this.uni;
    gl.uniform2f(u.uRes, this.pixelW, this.pixelH);
    gl.uniform1f(u.uTime, f.time);
    gl.uniform2f(u.uMouse, f.mouseX, f.mouseY);
    gl.uniform3fv(u.uTop, f.palette.top);
    gl.uniform3fv(u.uMid, f.palette.mid);
    gl.uniform3fv(u.uDeep, f.palette.deep);
    gl.uniform3fv(u.uRay, f.palette.ray);
    gl.uniform3fv(u.uGlow, f.palette.glow);
    gl.uniform3fv(u.uAccent, f.palette.accent);
    gl.uniform1f(u.uRayStrength, f.palette.rayStrength);
    gl.uniform1f(u.uCaustic, f.palette.caustic);
    gl.uniform1f(u.uEmber, f.palette.ember);
    gl.uniform1f(u.uBloom, f.bloom);
    gl.uniform1f(u.uSonar, f.sonar);
    gl.uniform1f(u.uWhale, f.whale);
    gl.uniform4fv(u.uRipples, f.ripples);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  destroy(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.program) gl.deleteProgram(this.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    this.program = null;
    this.vao = null;
    this.vbo = null;
  }
}
