export type Track = { id: string; name: string; description: string };

export const TRACKS: Track[] = [
  { id: "tropis", name: "Jalan Pagi", description: "Ukulele dan marimba yang ceria" },
  { id: "hening", name: "Hening", description: "Seruling lembut dan menenangkan" },
  { id: "senja", name: "Senja Bersama", description: "Piano elektrik bernuansa lo-fi" },
  { id: "panggung", name: "Lampu Panggung", description: "Beat elektronik yang energik" },
  { id: "pesta", name: "Hari Istimewa", description: "Pop pesta yang meriah" },
  { id: "janji", name: "Janji Suci", description: "Piano dan gesekan yang romantis" },
  { id: "layar", name: "Layar Lebar", description: "Orkestra dramatis ala film" },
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

const RATE = 44100;

const loops = new Map<string, Promise<AudioBuffer>>();

function loadTrack(id: string): Promise<AudioBuffer> {
  const track = TRACKS.some((t) => t.id === id) ? id : TRACKS[0].id;
  const cached = loops.get(track);
  if (cached) return cached;
  const promise = fetch(`/musik/${track}.mp3`)
    .then((r) => {
      if (!r.ok) throw new Error("music");
      return r.arrayBuffer();
    })
    .then((data) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(data));
  loops.set(track, promise);
  promise.catch(() => loops.delete(track));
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
  return loadTrack(choice.id);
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
