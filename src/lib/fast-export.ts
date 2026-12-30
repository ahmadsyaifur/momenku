import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  type WrappedCanvas,
} from "mediabunny";
import { playMusic } from "./music";
import type { Project, Renderer } from "./renderer";

const FPS = 30;
const AUDIO_RATE = 48000;

type Clip = ReturnType<Renderer["clips"]>[number];

class ClipDecoder {
  private input: Input | null = null;
  private frames: AsyncGenerator<WrappedCanvas | null, void, unknown> | null = null;
  private started = false;

  constructor(
    private clip: Clip,
    private renderer: Renderer,
    private maxSide: number,
  ) {}

  private async open() {
    this.started = true;
    try {
      const blob = await (await fetch(this.clip.src)).blob();
      const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
      this.input = input;
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) return this.close();
      const first = await track.getFirstTimestamp();
      const { displayWidth: w, displayHeight: h } = track;
      const scale = Math.min(1, this.maxSide / Math.max(w, h));
      const sink = new CanvasSink(track, {
        width: Math.round(w * scale),
        height: Math.round(h * scale),
        fit: "fill",
        poolSize: 2,
      });
      const { start, end, duration } = this.clip;
      const times: number[] = [];
      for (let f = Math.ceil(start * FPS - 1e-6); f / FPS < end; f++) {
        times.push(first + ((f / FPS - start) % duration));
      }
      this.frames = sink.canvasesAtTimestamps(times);
    } catch {
      this.close();
    }
  }

  async advance(time: number) {
    if (!this.started) await this.open();
    if (this.frames) {
      try {
        const next = await this.frames.next();
        if (next.value) this.renderer.setClipFrame(this.clip.index, next.value.canvas);
        return;
      } catch {
        this.close();
        this.renderer.setClipFrame(this.clip.index, undefined);
      }
    }
    await this.renderer.seekClip(this.clip.index, time);
  }

  close() {
    this.frames?.return().catch(() => undefined);
    this.frames = null;
    this.input?.dispose();
    this.input = null;
  }
}

async function mixMusic(buffer: AudioBuffer, duration: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * AUDIO_RATE), AUDIO_RATE);
  playMusic(ctx, buffer, ctx.destination, 0, duration);
  return ctx.startRendering();
}

/** Encodes faster than real time with WebCodecs. Returns null when the browser can't. */
export async function fastExport(
  project: Project,
  renderer: Renderer,
  music: AudioBuffer | null,
  canvas: HTMLCanvasElement,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<Blob | null> {
  const { width, height } = project.format;
  const videoQuality = new Quality({ bitrate: 5_000_000 });
  const audioQuality = new Quality({ bitrate: 128_000 });
  const videoCodec = await getFirstEncodableVideoCodec(["avc"], { width, height, quality: videoQuality, frameRate: FPS });
  if (!videoCodec) return null;
  const audioCodec = music
    ? await getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: AUDIO_RATE, quality: audioQuality })
    : null;
  if (music && !audioCodec) return null;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec: videoCodec, quality: videoQuality });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = audioCodec ? new AudioBufferSource({ codec: audioCodec, quality: audioQuality }) : null;
  if (audio) output.addAudioTrack(audio);

  const clips = renderer.clips().map((clip) => ({ clip, decoder: new ClipDecoder(clip, renderer, Math.max(width, height)) }));
  const ctx = canvas.getContext("2d")!;

  try {
    await output.start();
    const audioDone = audio && music ? mixMusic(music, project.duration).then((b) => audio.add(b)).then(() => audio.close()) : null;
    audioDone?.catch(() => undefined);

    const total = Math.round(project.duration * FPS);
    for (let f = 0; f < total; f++) {
      if (signal.aborted) throw new DOMException("aborted", "AbortError");
      const t = f / FPS;
      for (const c of clips) {
        if (t >= c.clip.start && t < c.clip.end) await c.decoder.advance(t);
        else if (t >= c.clip.end) {
          c.decoder.close();
          renderer.setClipFrame(c.clip.index, undefined);
        }
      }
      renderer.draw(ctx, t);
      await video.add(t, 1 / FPS);
      if (f % 10 === 0) onProgress(f / total);
    }
    video.close();
    await audioDone;
    await output.finalize();
    if (!target.buffer) throw new Error("empty");
    return new Blob([target.buffer], { type: "video/mp4" });
  } catch (e) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    for (const c of clips) {
      c.decoder.close();
      renderer.setClipFrame(c.clip.index, undefined);
    }
  }
}
