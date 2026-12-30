// Composes the built-in music loops. Run `node scripts/render-music.mjs` to rebuild public/musik.
const RATE = 44100;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

type Voice = "piano" | "epiano" | "marimba" | "pluck" | "flute" | "strings" | "synth" | "bass" | "sub" | "bell";

class Studio {
  ctx: OfflineAudioContext;
  dry: GainNode;
  wet: GainNode;
  noise: AudioBuffer;
  beat: number;
  length: number;

  constructor(bpm: number, bars: number, reverb: number) {
    this.beat = 60 / bpm;
    this.length = this.beat * 4 * bars;
    // Render one extra bar so reverb tails can be folded back into the loop.
    this.ctx = new OfflineAudioContext(2, Math.ceil((this.length + 3) * RATE), RATE);
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.connect(this.ctx.destination);
    this.dry = this.ctx.createGain();
    this.dry.connect(comp);
    const verb = this.ctx.createConvolver();
    const ir = this.ctx.createBuffer(2, RATE * 2.6, RATE);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    verb.buffer = ir;
    this.wet = this.ctx.createGain();
    this.wet.gain.value = reverb;
    this.wet.connect(verb).connect(comp);
    this.noise = this.ctx.createBuffer(1, RATE, RATE);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }

  t(beats: number) {
    return beats * this.beat;
  }

  private out(node: AudioNode, send = 1, pan = 0) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(this.dry);
    if (send > 0) {
      const g = this.ctx.createGain();
      g.gain.value = send;
      p.connect(g).connect(this.wet);
    }
  }

  private osc(type: OscillatorType, freq: number, at: number, end: number, dest: AudioNode, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(dest);
    o.start(at);
    o.stop(end + 0.05);
    return o;
  }

  note(voice: Voice, midi: number, beatAt: number, beats: number, gain: number, pan = 0) {
    const at = this.t(beatAt);
    const len = this.t(beats);
    const f = hz(midi);
    const env = this.ctx.createGain();
    const g = env.gain;
    g.setValueAtTime(0.0001, at);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 8000;
    filter.connect(env);
    let end = at + len;
    let send = 0.8;

    const perc = (attack: number, decay: number) => {
      end = at + decay;
      g.exponentialRampToValueAtTime(gain, at + attack);
      g.exponentialRampToValueAtTime(0.0001, end);
    };
    const sustain = (attack: number, release: number) => {
      end = at + len + release;
      g.linearRampToValueAtTime(gain, at + attack);
      g.setValueAtTime(gain, Math.max(at + attack, at + len));
      g.linearRampToValueAtTime(0.0001, end);
    };

    switch (voice) {
      case "piano":
        perc(0.005, Math.max(1.2, len * 1.6));
        filter.frequency.setValueAtTime(5000, at);
        filter.frequency.exponentialRampToValueAtTime(900, end);
        this.osc("triangle", f, at, end, filter);
        this.osc("sine", f * 2, at, end, filter, 3);
        break;
      case "epiano": {
        perc(0.008, Math.max(0.9, len * 1.3));
        filter.frequency.value = 2200;
        const car = this.osc("sine", f, at, end, filter);
        const modGain = this.ctx.createGain();
        modGain.gain.setValueAtTime(f * 1.2, at);
        modGain.gain.exponentialRampToValueAtTime(f * 0.05, at + 0.6);
        modGain.connect(car.frequency);
        this.osc("sine", f, at, end, modGain);
        break;
      }
      case "marimba":
        perc(0.003, 0.45);
        this.osc("sine", f, at, end, filter);
        this.osc("sine", f * 4, at, at + 0.08, filter);
        send = 0.5;
        break;
      case "pluck":
        perc(0.004, 0.55);
        filter.frequency.setValueAtTime(4500, at);
        filter.frequency.exponentialRampToValueAtTime(600, end);
        this.osc("sawtooth", f, at, end, filter);
        send = 0.5;
        break;
      case "flute": {
        sustain(0.12, 0.35);
        filter.frequency.value = 2400;
        const o = this.osc("sine", f, at, end, filter);
        this.osc("triangle", f, at, end, filter, -4);
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = f * 0.006;
        lfoGain.connect(o.frequency);
        this.osc("sine", 5, at, end, lfoGain);
        send = 1.4;
        break;
      }
      case "strings":
        sustain(Math.min(0.8, len / 2), 0.9);
        filter.frequency.value = 1400;
        this.osc("sawtooth", f, at, end, filter, -9);
        this.osc("sawtooth", f, at, end, filter, 9);
        send = 1.3;
        break;
      case "synth":
        sustain(0.01, 0.12);
        filter.frequency.setValueAtTime(6000, at);
        filter.frequency.exponentialRampToValueAtTime(1500, at + Math.max(0.1, len));
        this.osc("sawtooth", f, at, end, filter, -12);
        this.osc("sawtooth", f, at, end, filter, 12);
        this.osc("square", f / 2, at, end, filter);
        send = 0.6;
        break;
      case "bass":
        sustain(0.01, 0.08);
        filter.frequency.value = 500;
        this.osc("sawtooth", f, at, end, filter);
        this.osc("sine", f, at, end, filter);
        send = 0;
        break;
      case "sub":
        sustain(0.03, 0.2);
        this.osc("sine", f, at, end, filter);
        send = 0;
        break;
      case "bell":
        perc(0.002, 1.6);
        this.osc("sine", f, at, end, filter);
        this.osc("sine", f * 2.76, at, at + 0.5, filter);
        send = 1.2;
        break;
    }
    this.out(env, send, pan);
  }

  chord(voice: Voice, notes: number[], beatAt: number, beats: number, gain: number, strum = 0) {
    notes.forEach((m, i) => this.note(voice, m, beatAt + i * strum, beats, gain, (i / Math.max(1, notes.length - 1) - 0.5) * 0.6));
  }

  /** Melody as [midi, beats] pairs; midi 0 is a rest. */
  melody(voice: Voice, from: number, seq: [number, number][], gain: number) {
    let b = from;
    for (const [m, d] of seq) {
      if (m) this.note(voice, m, b, d * 0.95, gain, 0.1);
      b += d;
    }
  }

  kick(beatAt: number, gain: number) {
    const at = this.t(beatAt);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    const o = this.osc("sine", 150, at, at + 0.35, env);
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    this.out(env, 0);
  }

  hit(beatAt: number, kind: "snare" | "clap" | "hat" | "shaker", gain: number) {
    const at = this.t(beatAt);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    const dur = { snare: 0.18, clap: 0.14, hat: 0.05, shaker: 0.08 }[kind];
    f.type = kind === "hat" || kind === "shaker" ? "highpass" : "bandpass";
    f.frequency.value = { snare: 1800, clap: 1200, hat: 8000, shaker: 5000 }[kind];
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(env);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
    this.out(env, kind === "hat" || kind === "shaker" ? 0.1 : 0.5, kind === "hat" ? 0.25 : 0);
    if (kind === "snare") {
      const body = this.ctx.createGain();
      body.gain.setValueAtTime(gain * 0.6, at);
      body.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
      this.osc("triangle", 190, at, at + 0.1, body);
      this.out(body, 0.2);
    }
  }

  async render(): Promise<AudioBuffer> {
    const full = await this.ctx.startRendering();
    const n = Math.round(this.length * RATE);
    const loop = this.ctx.createBuffer(2, n, RATE);
    let peak = 0;
    for (let c = 0; c < 2; c++) {
      const src = full.getChannelData(c);
      const dst = loop.getChannelData(c);
      for (let i = 0; i < n; i++) {
        dst[i] = src[i] + (i + n < src.length ? src[i + n] : 0);
        peak = Math.max(peak, Math.abs(dst[i]));
      }
    }
    const scale = peak > 0 ? 0.85 / peak : 1;
    for (let c = 0; c < 2; c++) {
      const d = loop.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] *= scale;
    }
    return loop;
  }
}

type Composer = () => Studio;

const SONGS: Record<string, Composer> = {
  tropis: () => {
    const s = new Studio(108, 8, 0.25);
    const prog = [[67, 71, 74], [62, 66, 69], [64, 67, 71], [60, 64, 67]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      [0, 1, 1.5, 2.5, 3, 3.5].forEach((o) => s.chord("pluck", c, b + o, 0.5, 0.035, 0.03));
      s.note("bass", c[0] - 24, b, 1.2, 0.16);
      s.note("bass", c[0] - 24, b + 1.5, 0.5, 0.12);
      s.note("bass", c[2] - 24, b + 2.5, 1, 0.13);
      s.kick(b, 0.45);
      s.kick(b + 2, 0.4);
      s.hit(b + 1, "clap", 0.22);
      s.hit(b + 3, "clap", 0.22);
      for (let k = 0; k < 8; k++) s.hit(b + k / 2, "shaker", k % 2 ? 0.08 : 0.04);
    }
    s.melody("marimba", 0, [
      [79, 0.5], [83, 0.5], [86, 1], [83, 0.5], [81, 0.5], [79, 1],
      [78, 0.5], [81, 0.5], [86, 1], [0, 0.5], [85, 0.5], [81, 1],
      [79, 0.5], [83, 0.5], [88, 1], [86, 0.5], [83, 0.5], [79, 1],
      [76, 0.5], [79, 0.5], [84, 1.5], [0, 1.5],
      [83, 0.75], [81, 0.75], [79, 0.5], [81, 1], [83, 1],
      [81, 0.75], [78, 0.75], [74, 0.5], [78, 1], [81, 1],
      [79, 0.75], [76, 0.75], [71, 0.5], [76, 1], [79, 1],
      [84, 0.5], [83, 0.5], [81, 0.5], [79, 0.5], [76, 1], [0, 1],
    ], 0.16);
    return s;
  },
  hening: () => {
    const s = new Studio(60, 8, 0.55);
    const prog = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      s.chord("strings", c.slice(1), b, 4, 0.018);
      s.note("sub", c[0] - 12, b, 4, 0.12);
      [0, 1, 2, 3].forEach((k) => s.note("piano", c[(k % 3) + 1] + 12, b + k, 1, 0.05, k % 2 ? 0.3 : -0.3));
    }
    s.melody("flute", 0, [
      [74, 2], [76, 1], [77, 1], [77, 3], [0, 1],
      [76, 2], [74, 1], [72, 1], [73, 3], [0, 1],
      [81, 2], [79, 1], [77, 1], [74, 2], [77, 2],
      [76, 2], [79, 2], [76, 3], [0, 1],
    ], 0.07);
    return s;
  },
  senja: () => {
    const s = new Studio(78, 8, 0.3);
    const prog = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      s.chord("epiano", c, b, 2.5, 0.06, 0.04);
      s.chord("epiano", c, b + 2.5, 1.5, 0.04, 0.03);
      s.note("sub", c[0] - 12, b, 1.5, 0.18);
      s.note("sub", c[0] - 12, b + 2.5, 1, 0.14);
      s.kick(b, 0.35);
      s.kick(b + 2.5, 0.25);
      s.hit(b + 1, "snare", 0.12);
      s.hit(b + 3, "snare", 0.12);
      for (let k = 0; k < 4; k++) {
        s.hit(b + k, "hat", 0.04);
        s.hit(b + k + 0.62, "hat", 0.025);
      }
    }
    s.melody("bell", 0, [
      [0, 1], [76, 1], [79, 1], [81, 1], [79, 2], [76, 1], [0, 1],
      [77, 1.5], [76, 0.5], [74, 2], [72, 2], [0, 2],
      [0, 1], [81, 1], [84, 1], [81, 1], [79, 2], [83, 1], [79, 1],
      [77, 1], [81, 1], [77, 1], [74, 1], [76, 3], [0, 1],
    ], 0.06);
    return s;
  },
  panggung: () => {
    const s = new Studio(126, 8, 0.22);
    const prog = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      for (let k = 0; k < 4; k++) {
        s.kick(b + k, 0.6);
        s.hit(b + k + 0.5, "hat", 0.1);
        s.note("bass", c[0] - 24, b + k + 0.5, 0.4, 0.16);
      }
      s.hit(b + 1, "clap", 0.3);
      s.hit(b + 3, "clap", 0.3);
      [0, 0.75, 1.5, 2.5, 3].forEach((o) => s.chord("synth", c.map((m) => m + 12), b + o, 0.3, 0.022));
    }
    s.melody("synth", 0, [
      [81, 0.5], [0, 0.25], [81, 0.25], [84, 0.5], [83, 0.5], [81, 1], [76, 1],
      [77, 0.5], [0, 0.25], [77, 0.25], [81, 0.5], [79, 0.5], [77, 1], [72, 1],
      [79, 0.5], [0, 0.25], [79, 0.25], [84, 0.5], [83, 0.5], [79, 1], [76, 1],
      [79, 0.5], [83, 0.5], [86, 1], [83, 1], [79, 1],
      [88, 0.75], [86, 0.75], [84, 0.5], [83, 1], [81, 1],
      [84, 0.75], [83, 0.75], [81, 0.5], [79, 1], [77, 1],
      [79, 0.75], [84, 0.75], [88, 0.5], [86, 1], [84, 1],
      [83, 0.5], [86, 0.5], [91, 1], [0, 2],
    ], 0.035);
    return s;
  },
  pesta: () => {
    const s = new Studio(118, 8, 0.25);
    const prog = [[65, 69, 72], [60, 64, 67], [62, 65, 69], [58, 62, 65]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      for (let k = 0; k < 4; k++) {
        s.chord("piano", c, b + k + 0.5, 0.4, 0.04);
        s.note("bass", c[0] - 24, b + k, 0.45, 0.14);
        s.note("bass", c[0] - 12, b + k + 0.5, 0.4, 0.1);
      }
      s.kick(b, 0.5);
      s.kick(b + 1.5, 0.35);
      s.kick(b + 2, 0.5);
      s.hit(b + 1, "snare", 0.25);
      s.hit(b + 3, "snare", 0.25);
      for (let k = 0; k < 8; k++) s.hit(b + k / 2, "hat", 0.06);
    }
    s.melody("bell", 0, [
      [77, 0.5], [81, 0.5], [84, 1], [81, 0.5], [84, 0.5], [89, 1],
      [88, 1], [84, 0.5], [79, 0.5], [84, 1], [0, 1],
      [86, 0.5], [84, 0.5], [81, 1], [77, 0.5], [81, 0.5], [86, 1],
      [82, 1], [86, 1], [89, 1], [0, 1],
      [89, 0.5], [88, 0.5], [86, 0.5], [84, 0.5], [81, 1], [84, 1],
      [88, 0.5], [86, 0.5], [84, 0.5], [79, 0.5], [76, 1], [79, 1],
      [77, 0.5], [81, 0.5], [86, 1], [84, 0.5], [81, 0.5], [77, 1],
      [82, 0.5], [84, 0.5], [86, 0.5], [89, 1.5], [0, 1],
    ], 0.08);
    return s;
  },
  layar: () => {
    const s = new Studio(72, 8, 0.6);
    const prog = [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      const lift = bar >= 4 ? 1.4 : 1;
      s.chord("strings", c.slice(1), b, 4, 0.02 * lift);
      s.note("sub", c[0] - 12, b, 4, 0.16);
      for (let k = 0; k < 8; k++) s.note("piano", c[2 + (k % 3)] + 12, b + k / 2, 0.5, 0.035 * lift, k % 2 ? 0.3 : -0.3);
      s.kick(b, 0.5 * lift);
      if (bar >= 4) {
        s.kick(b + 2.5, 0.35);
        s.hit(b + 3, "snare", 0.1);
      }
    }
    s.melody("strings", 0, [
      [69, 2], [72, 2], [72, 3], [69, 1], [67, 2], [72, 2], [71, 4],
      [76, 2], [79, 2], [77, 3], [76, 1], [76, 2], [72, 2], [74, 4],
    ], 0.03);
    return s;
  },
  janji: () => {
    const s = new Studio(70, 8, 0.5);
    const prog = [[48, 55, 60, 64, 67], [47, 55, 59, 62, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60]];
    for (let bar = 0; bar < 8; bar++) {
      const c = prog[bar % 4];
      const b = bar * 4;
      s.note("piano", c[0], b, 4, 0.12);
      [1, 2, 3, 4, 3, 2, 3, 4].forEach((k, j) => s.note("piano", c[k], b + j / 2, 0.5, 0.055, j % 2 ? 0.2 : -0.2));
      s.chord("strings", c.slice(2), b, 4, 0.016);
      s.note("sub", c[0] - 12, b, 4, 0.08);
    }
    s.melody("piano", 0, [
      [76, 1.5], [79, 0.5], [84, 2], [83, 1.5], [79, 0.5], [74, 2],
      [76, 1], [72, 1], [81, 2], [81, 1], [79, 1], [77, 2],
      [79, 1.5], [84, 0.5], [88, 2], [86, 1.5], [83, 0.5], [79, 2],
      [81, 1], [84, 1], [83, 1], [81, 1], [77, 2], [79, 2],
    ], 0.13);
    return s;
  },
};


export async function compose(id: string) {
  return SONGS[id]().render();
}
export const SONG_IDS = Object.keys(SONGS);
