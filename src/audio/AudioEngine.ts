import { AUDIO_ZONES } from '../data/zones';

type Ctx = AudioContext;

interface DroneVoice {
  sine: OscillatorNode;
  tri: OscillatorNode;
  gain: GainNode;
}

const DRONE_GAINS = [0.085, 0.062, 0.045, 0.034, 0.026];
const ZONE_FILTER = [620, 480, 340, 270, 215];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A small generative score, synthesized live with WebAudio.
 * No samples: a low drone chord, a filtered current, glass chimes, sonar and a whale.
 */
export class AudioEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private dry: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private droneVoices: DroneVoice[] = [];
  private droneLfo: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseLfo: OscillatorNode | null = null;
  private enabled = false;
  private zone = 2;
  private activeVoices = 0;
  private bubbleIn = 2.2;
  private rand = mulberry(0x51f15e);
  private targetLevel = 0.7;
  private volume = 1.0;
  private requestId = 0;
  readonly supported: boolean;

  constructor() {
    this.supported = typeof window !== 'undefined' && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  get isRunning(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  private makeImpulse(ctx: Ctx, seconds = 3.1, decay = 2.7): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      const pre = Math.floor(ctx.sampleRate * 0.018);
      for (let i = 0; i < len; i++) {
        if (i < pre) {
          data[i] = 0;
          continue;
        }
        const x = (i - pre) / (len - pre);
        const white = this.rand() * 2 - 1;
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * Math.pow(1 - x, decay) * (1 - Math.exp(-x * 60));
      }
    }
    return buf;
  }

  private makeNoiseBuffer(ctx: Ctx): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = this.rand() * 2 - 1;
        // Paul Kellet's economy pink noise filter
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        b3 = 0.3 * b3 + white * 0.1848;
        b4 = 0.15 * b4 + white * 0.08;
        b5 = 0.08 * b5 + white * 0.04;
        b6 = 0.04 * b6 + white * 0.02;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6) * 0.11;
      }
    }
    return buf;
  }

  private buildGraph(ctx: Ctx): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 22;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.35;
    compressor.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(compressor);
    this.master = master;

    const dry = ctx.createGain();
    dry.gain.value = 0.82;
    dry.connect(master);
    this.dry = dry;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.6;
    convolver.connect(wet);
    wet.connect(master);
    this.convolver = convolver;

    // Low drone chord
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = ZONE_FILTER[this.zone] ?? 330;
    droneFilter.Q.value = 0.7;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.62;
    droneFilter.connect(droneGain);
    const droneSend = ctx.createGain();
    droneSend.gain.value = 0.55;
    droneGain.connect(dry);
    droneGain.connect(droneSend);
    droneSend.connect(convolver);
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;

    const chord = AUDIO_ZONES[this.zone].drone;
    const padded = [...chord];
    while (padded.length < 5) padded.push(chord[chord.length - 1] * 2);

    for (let i = 0; i < 5; i++) {
      const freq = padded[i];
      const g = ctx.createGain();
      g.gain.value = DRONE_GAINS[i];
      g.connect(droneFilter);
      const sine = ctx.createOscillator();
      sine.type = 'sine';
      sine.frequency.value = freq;
      sine.connect(g);
      const tri = ctx.createOscillator();
      tri.type = 'triangle';
      tri.frequency.value = freq;
      tri.detune.value = 4.5;
      const tg = ctx.createGain();
      tg.gain.value = 0.36;
      tri.connect(tg);
      tg.connect(g);
      sine.start();
      tri.start();
      this.droneVoices.push({ sine, tri, gain: g });
    }

    // Slow filter breathing
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.065;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 58;
    lfo.connect(lfoGain);
    lfoGain.connect(droneFilter.frequency);
    lfo.start();
    this.droneLfo = lfo;

    // Water current bed
    const noise = ctx.createBufferSource();
    noise.buffer = this.makeNoiseBuffer(ctx);
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 260;
    bp.Q.value = 0.55;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.055;
    noise.connect(bp);
    bp.connect(nGain);
    const nSend = ctx.createGain();
    nSend.gain.value = 0.45;
    nGain.connect(dry);
    nGain.connect(nSend);
    nSend.connect(convolver);
    noise.start();
    this.noiseSource = noise;
    this.noiseGain = nGain;

    const nLfo = ctx.createOscillator();
    nLfo.type = 'sine';
    nLfo.frequency.value = 0.085;
    const nLfoGain = ctx.createGain();
    nLfoGain.gain.value = 0.02;
    nLfo.connect(nLfoGain);
    nLfoGain.connect(nGain.gain);
    nLfo.start();
    this.noiseLfo = nLfo;
  }

  async enable(): Promise<boolean> {
    if (!this.supported) return false;
    const req = ++this.requestId;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC({ latencyHint: 'playback' });
        this.buildGraph(this.ctx);
      }
      const ctx = this.ctx;
      // Safari can also report a non-standard "interrupted" state; resume whenever it is not running.
      if ((ctx.state as string) !== 'running') await ctx.resume();
      if (req !== this.requestId) return false; // the visitor muted while the context was waking
      if ((ctx.state as string) !== 'running') return false;
      this.enabled = true;
      const now = ctx.currentTime;
      const mg = this.master!.gain;
      mg.cancelScheduledValues(now);
      mg.setValueAtTime(0.0001, now);
      mg.linearRampToValueAtTime(this.targetLevel * this.volume, now + 1.6);
      return true;
    } catch (err) {
      console.warn('[LUMEN] audio could not start', err);
      if (req === this.requestId) this.enabled = false;
      return false;
    }
  }

  disable(): void {
    this.requestId += 1;
    this.enabled = false;
    this.suspend();
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const mg = this.master.gain;
    mg.cancelScheduledValues(now);
    mg.setValueAtTime(Math.max(0.0001, mg.value), now);
    mg.linearRampToValueAtTime(0.0001, now + 0.45);
  }

  async toggle(): Promise<boolean> {
    if (this.enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.master && this.enabled) {
      this.master.gain.setTargetAtTime(this.targetLevel * this.volume, this.ctx.currentTime, 0.15);
    }
  }

  setZone(zone: number): void {
    const z = Math.max(0, Math.min(AUDIO_ZONES.length - 1, zone));
    if (z === this.zone) return;
    this.zone = z;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const chord = AUDIO_ZONES[z].drone;
    const padded = [...chord];
    while (padded.length < 5) padded.push(chord[chord.length - 1] * 2);
    this.droneVoices.forEach((v, i) => {
      v.sine.frequency.setTargetAtTime(padded[i], now, 1.6);
      v.tri.frequency.setTargetAtTime(padded[i], now, 1.6);
    });
    this.droneFilter?.frequency.setTargetAtTime(ZONE_FILTER[z], now, 1.8);
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
  }

  resume(): void {
    if (this.ctx && this.enabled && (this.ctx.state as string) !== 'running') void this.ctx.resume().catch(() => {});
  }

  private scale(): number[] {
    return AUDIO_ZONES[this.zone].scale;
  }

  private connectVoice(out: AudioNode, pan: number, send: number): void {
    if (!this.ctx || !this.dry || !this.convolver) return;
    let tail: AudioNode = out;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      out.connect(p);
      tail = p;
    }
    tail.connect(this.dry);
    const sg = this.ctx.createGain();
    sg.gain.value = send;
    tail.connect(sg);
    sg.connect(this.convolver);
  }

  /** A glassy bell tone. `degree` picks a scale note; omit for a random one. */
  chime(opts: { degree?: number; strength?: number; pan?: number; delay?: number; decay?: number } = {}): void {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    if (this.activeVoices > 26) return;
    const scale = this.scale();
    const degree = opts.degree ?? Math.floor(this.rand() * scale.length);
    const idx = ((degree % scale.length) + scale.length) % scale.length;
    const freq = scale[idx] * (opts.degree !== undefined && opts.degree >= scale.length ? 2 : 1);
    const now = this.ctx.currentTime + (opts.delay ?? 0);
    const strength = opts.strength ?? 1;
    const decay = opts.decay ?? 1.8;
    const out = this.ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(0.058 * strength, now + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    const o1 = this.ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = freq;
    const g1 = this.ctx.createGain();
    g1.gain.value = 1;
    o1.connect(g1);
    g1.connect(out);

    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.004;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.24;
    o2.connect(g2);
    g2.connect(out);

    const o3 = this.ctx.createOscillator();
    o3.type = 'triangle';
    o3.frequency.value = freq * 0.5;
    const g3 = this.ctx.createGain();
    g3.gain.value = 0.18;
    o3.connect(g3);
    g3.connect(out);

    this.connectVoice(out, opts.pan ?? 0, 0.62);
    this.activeVoices += 1;
    o1.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    for (const o of [o1, o2, o3]) {
      o.start(now);
      o.stop(now + decay + 0.15);
    }
  }

  /** Soft two-note shimmer for releasing light. */
  light(pan = 0, degree?: number): void {
    if (!this.ctx || !this.enabled) return;
    const d = degree ?? Math.floor(this.rand() * this.scale().length);
    this.chime({ degree: d, strength: 0.9, pan, decay: 1.5 });
    this.chime({ degree: d + 2, strength: 0.5, pan: pan * 0.6 + 0.15, delay: 0.085, decay: 1.9 });
  }

  discover(): void {
    if (!this.ctx || !this.enabled) return;
    const base = 2 + Math.floor(this.rand() * 2);
    this.chime({ degree: base, strength: 1.15, pan: -0.2, decay: 2.4 });
    this.chime({ degree: base + 2, strength: 0.9, pan: 0.25, delay: 0.11, decay: 2.6 });
    this.chime({ degree: base + 4, strength: 0.7, pan: 0.0, delay: 0.24, decay: 3.0 });
  }

  sonar(pan = 0): void {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const fire = (at: number, gainVal: number, startFreq: number, endFreq: number) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(startFreq, now + at);
      o.frequency.exponentialRampToValueAtTime(endFreq, now + at + 0.7);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(gainVal, now + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.95);
      o.connect(g);
      this.connectVoice(g, pan, 0.75);
      o.start(now + at);
      o.stop(now + at + 1.05);
    };
    fire(0, 0.075, 1180, 760);
    fire(0.24, 0.026, 1180, 800);
    fire(0.52, 0.011, 1180, 840);
    this.chime({ degree: 0, strength: 0.45, pan: -pan, decay: 2.2 });
  }

  bloom(): void {
    if (!this.ctx || !this.enabled) return;
    const scale = this.scale();
    for (let i = 0; i < 6; i++) {
      this.chime({ degree: 1 + i, strength: 0.55 + i * 0.07, pan: ((i % 2) * 2 - 1) * 0.5, delay: 0.06 + i * 0.075, decay: 2.8 });
    }
    if (scale.length === 0) return;
  }

  /** A slow, low call when the leviathan passes. */
  whaleCall(): void {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.15;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.linearRampToValueAtTime(420, now + 2.2);
    filter.frequency.linearRampToValueAtTime(160, now + 7.5);
    filter.Q.value = 2.2;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(0.2, now + 1.9);
    out.gain.setValueAtTime(0.2, now + 4.4);
    out.gain.linearRampToValueAtTime(0.0001, now + 8.2);
    filter.connect(out);

    const makeSaw = (start: number, peak: number, end: number, gainVal: number, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = detune;
      o.frequency.setValueAtTime(start, now);
      o.frequency.exponentialRampToValueAtTime(peak, now + 2.6);
      o.frequency.exponentialRampToValueAtTime(end, now + 6.8);
      const g = ctx.createGain();
      g.gain.value = gainVal;
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + 8.4);
      return o;
    };
    makeSaw(46, 71, 41, 0.55, -5);
    makeSaw(46, 71, 41, 0.4, 7);
    makeSaw(92, 142, 82, 0.18, 3);

    // vibrato on the filter cutoff for a living, singing motion
    const vib = ctx.createOscillator();
    vib.frequency.value = 4.1;
    const vibGain = ctx.createGain();
    vibGain.gain.value = 46;
    vib.connect(vibGain);
    vibGain.connect(filter.frequency);
    vib.start(now);
    vib.stop(now + 8.4);

    // a distant, high answer
    const hi = ctx.createOscillator();
    hi.type = 'sine';
    hi.frequency.setValueAtTime(392, now + 0.8);
    hi.frequency.exponentialRampToValueAtTime(587.33, now + 3.0);
    hi.frequency.exponentialRampToValueAtTime(440, now + 6.2);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, now + 0.8);
    hg.gain.linearRampToValueAtTime(0.022, now + 2.6);
    hg.gain.linearRampToValueAtTime(0.0001, now + 7.4);
    hi.connect(hg);
    this.connectVoice(hg, 0.25, 0.9);
    hi.start(now + 0.8);
    hi.stop(now + 7.6);

    const sendG = ctx.createGain();
    sendG.gain.value = 0.85;
    out.connect(this.dry!);
    out.connect(sendG);
    sendG.connect(this.convolver!);
  }

  private bubble(): void {
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.02;
    const f0 = 380 + this.rand() * 420;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f0 * (1.7 + this.rand() * 0.6), now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.018, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    o.connect(g);
    this.connectVoice(g, this.rand() * 1.6 - 0.8, 0.35);
    o.start(now);
    o.stop(now + 0.16);
  }

  tick(dt: number): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    this.bubbleIn -= dt;
    if (this.bubbleIn <= 0) {
      const burst = this.rand() < 0.3 ? 2 + Math.floor(this.rand() * 2) : 1;
      for (let i = 0; i < burst; i++) {
        window.setTimeout(() => this.bubble(), i * 110);
      }
      this.bubbleIn = 1.3 + this.rand() * 2.6;
    }
  }

  destroy(): void {
    try {
      this.droneLfo?.stop();
      this.noiseLfo?.stop();
      this.noiseSource?.stop();
      this.droneVoices.forEach((v) => {
        v.sine.stop();
        v.tri.stop();
      });
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
    this.enabled = false;
  }
}
