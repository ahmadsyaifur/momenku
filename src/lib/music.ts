export type Track = { id: string; name: string; description: string };

export const TRACKS: Track[] = [
  { id: "mentari", name: "Mentari Pagi", description: "Riang dan bersemangat" },
  { id: "ombak", name: "Ombak Pantai", description: "Santai ala tropis" },
  { id: "teduh", name: "Teduh", description: "Lembut dan menenangkan" },
  { id: "embun", name: "Embun Subuh", description: "Piano pelan dan syahdu" },
  { id: "kenangan", name: "Kenangan Lama", description: "Hangat dan bernostalgia" },
];

export type MusicChoice =
  | { kind: "track"; id: string }
  | { kind: "custom"; name: string; data: ArrayBuffer }
  | { kind: "none" };

export function musicName(choice: MusicChoice): string {
  if (choice.kind === "none") return "Tanpa musik";
  if (choice.kind === "custom") return choice.name;
  return TRACKS.find((t) => t.id === choice.id)?.name ?? "Musik";
}

type Song = {
  bpm: number;
  chords: number[][];
  melody: (number | null)[];
  lead: OscillatorType;
  pad: number;
  drums: "pop" | "soft" | "none";
  arp: boolean;
  tone: number;
};

const SONGS: Record<string, Song> = {
  mentari: {
    bpm: 112,
    chords: [[60, 64, 67], [67, 71, 74], [57, 60, 64], [65, 69, 72]],
    melody: [76, null, 79, 76, 74, null, 72, null, 74, null, 79, 74, 71, null, 74, null, 72, null, 76, 72, 69, null, 72, 76, 77, null, 76, 74, 72, null, null, null],
    lead: "triangle",
    pad: 0.05,
    drums: "pop",
    arp: true,
    tone: 6000,
  },
  ombak: {
    bpm: 96,
    chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]],
    melody: [78, null, null, 76, null, 74, null, null, 74, null, 78, null, null, 76, null, null, 71, null, null, 74, null, 79, null, null, 76, null, null, 73, null, null, 76, null],
    lead: "sine",
    pad: 0.06,
    drums: "soft",
    arp: true,
    tone: 4500,
  },
  teduh: {
    bpm: 64,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    melody: [76, null, null, null, 72, null, null, null, 69, null, null, null, 72, null, null, null, 67, null, null, null, 72, null, null, null, 71, null, null, null, 74, null, null, null],
    lead: "sine",
    pad: 0.09,
    drums: "none",
    arp: true,
    tone: 2200,
  },
  embun: {
    bpm: 58,
    chords: [[60, 63, 67], [56, 60, 63], [51, 55, 58], [58, 62, 65]],
    melody: [75, null, 74, null, 72, null, null, null, 72, null, 70, null, 68, null, null, null, 67, null, 70, null, 75, null, null, null, 74, null, null, null, 70, null, null, null],
    lead: "triangle",
    pad: 0.07,
    drums: "none",
    arp: false,
    tone: 1800,
  },
  kenangan: {
    bpm: 80,
    chords: [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]],
    melody: [72, null, 74, 76, null, 74, 72, null, 69, null, 72, null, 74, null, null, null, 70, null, 74, 77, null, 76, 74, null, 72, null, null, 76, 79, null, null, null],
    lead: "triangle",
    pad: 0.07,
    drums: "soft",
    arp: true,
    tone: 2600,
  },
};

const RATE = 44100;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

function note(
  ctx: BaseAudioContext,
  out: AudioNode,
  midi: number,
  at: number,
  length: number,
  type: OscillatorType,
  gain: number,
  attack = 0.01,
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.value = hz(midi);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

function kick(ctx: BaseAudioContext, out: AudioNode, at: number, gain: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.setValueAtTime(130, at);
  osc.frequency.exponentialRampToValueAtTime(45, at + 0.15);
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + 0.3);
}

function hat(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, at: number, gain: number) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  src.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = 7000;
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  src.connect(filter).connect(env).connect(out);
  src.start(at);
  src.stop(at + 0.08);
}

const loops = new Map<string, Promise<AudioBuffer>>();

function renderLoop(id: string): Promise<AudioBuffer> {
  const cached = loops.get(id);
  if (cached) return cached;
  const song = SONGS[id] ?? SONGS.mentari;
  const beat = 60 / song.bpm;
  const bar = beat * 4;
  const length = bar * song.chords.length;
  const ctx = new OfflineAudioContext(2, Math.ceil(length * RATE), RATE);

  const master = ctx.createGain();
  master.gain.value = 0.8;
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = song.tone;
  tone.connect(master).connect(ctx.destination);

  const noise = ctx.createBuffer(1, RATE / 10, RATE);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  song.chords.forEach((chord, b) => {
    const t0 = b * bar;
    chord.forEach((m) => note(ctx, tone, m, t0, bar, "sine", song.pad, bar * 0.25));
    note(ctx, tone, chord[0] - 12, t0, beat * 1.8, "triangle", 0.16);
    note(ctx, tone, chord[0] - 12, t0 + beat * 2, beat * 1.8, "triangle", 0.12);
    for (let s = 0; s < 8; s++) {
      const t = t0 + (s * beat) / 2;
      if (song.arp) note(ctx, tone, chord[s % 3] + 12, t, beat * 0.9, "triangle", 0.045);
      const m = song.melody[(b * 8 + s) % song.melody.length];
      if (m) note(ctx, tone, m, t, beat * (song.drums === "none" ? 2.4 : 1.2), song.lead, 0.13);
      if (song.drums !== "none") {
        if (s % 4 === 0 || (song.drums === "pop" && s % 2 === 0)) kick(ctx, master, t, song.drums === "pop" ? 0.4 : 0.25);
        if (s % 2 === 1) hat(ctx, master, noise, t, song.drums === "pop" ? 0.08 : 0.04);
      }
    }
  });

  const promise = ctx.startRendering();
  loops.set(id, promise);
  promise.catch(() => loops.delete(id));
  return promise;
}

const customCache = new WeakMap<ArrayBuffer, Promise<AudioBuffer>>();

export function decodeCustom(data: ArrayBuffer): Promise<AudioBuffer> {
  const cached = customCache.get(data);
  if (cached) return cached;
  const ctx = new OfflineAudioContext(2, 1, RATE);
  const promise = ctx.decodeAudioData(data.slice(0));
  customCache.set(data, promise);
  return promise;
}

export function loadMusic(choice: MusicChoice): Promise<AudioBuffer | null> {
  if (choice.kind === "none") return Promise.resolve(null);
  if (choice.kind === "custom") return decodeCustom(choice.data);
  return renderLoop(choice.id);
}

/** Plays a looped buffer with a fade at both ends of the video. */
export function playMusic(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  destination: AudioNode,
  offset: number,
  total: number,
): () => void {
  const src = ctx.createBufferSource();
  const env = ctx.createGain();
  src.buffer = buffer;
  src.loop = true;
  const now = ctx.currentTime;
  const remaining = Math.max(0.1, total - offset);
  const fadeOut = Math.min(2, remaining / 2);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.9, now + Math.min(0.4, remaining / 4));
  env.gain.setValueAtTime(0.9, now + remaining - fadeOut);
  env.gain.linearRampToValueAtTime(0.0001, now + remaining);
  src.connect(env).connect(destination);
  src.start(now, offset % buffer.duration);
  src.stop(now + remaining + 0.05);
  return () => {
    try {
      src.stop();
    } catch {
      // already stopped
    }
    env.disconnect();
  };
}
