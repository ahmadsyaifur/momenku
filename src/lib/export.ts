import { loadMusic, playMusic, type MusicChoice } from "./music";
import { Renderer, type Project } from "./renderer";

const AVC = ["avc1.42E01F", "avc1.4D401F", "avc1.640028", "avc1.42E01E"];
const WITH_AUDIO = [
  ...AVC.map((c) => `video/mp4;codecs=${c},mp4a.40.2`),
  ...AVC.map((c) => `video/mp4;codecs=${c},opus`),
  "video/webm;codecs=h264,opus",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
const VIDEO_ONLY = [...AVC.map((c) => `video/mp4;codecs=${c}`), "video/mp4;codecs=avc1", ...WITH_AUDIO];

export function pickMimeType(withAudio = true): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  const list = withAudio ? WITH_AUDIO : VIDEO_ONLY;
  const found = list.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  // WebKit records H.264 and AAC under the plain MP4 type.
  const webkit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);
  if (webkit && !found.includes("mp4a") && MediaRecorder.isTypeSupported("video/mp4")) return "video/mp4";
  return found;
}

const hasWebCodecs = () => typeof VideoEncoder !== "undefined" && typeof AudioEncoder !== "undefined";

export function canExport(): boolean {
  return hasWebCodecs() || pickMimeType() !== null;
}

function slugOf(project: Project): string {
  return (
    project.captions.start.main
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "momenku"
  );
}

export function createAudioContext(): AudioContext {
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctor();
}

export type ExportResult = { blob: Blob; filename: string };

/**
 * Records the project in real time. The audio context must be created inside
 * the click handler so mobile browsers allow it to run.
 */
export async function exportVideo(
  project: Project,
  music: MusicChoice,
  audio: AudioContext,
  canvas: HTMLCanvasElement,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<ExportResult> {
  const mime = pickMimeType(music.kind !== "none");
  if (!canExport()) throw new Error("unsupported");
  canvas.width = project.format.width;
  canvas.height = project.format.height;
  const ctx = canvas.getContext("2d")!;
  const renderer = new Renderer(project);
  let wake: WakeLockSentinel | null = null;
  let stream: MediaStream | null = null;

  try {
    await audio.resume().catch(() => undefined);
    const [, buffer] = await Promise.all([renderer.load(), loadMusic(music)]);
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    wake = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;

    if (hasWebCodecs()) {
      try {
        const { fastExport } = await import("./fast-export");
        const blob = await fastExport(project, renderer, buffer, canvas, onProgress, signal);
        if (blob) {
          onProgress(1);
          return { blob, filename: `${slugOf(project)}.mp4` };
        }
      } catch (e) {
        if (signal.aborted) throw e;
        console.warn("Fast export failed, falling back to real-time recording", e);
      }
    }
    if (mime === null) throw new Error("unsupported");

    renderer.draw(ctx, 0);
    stream = canvas.captureStream(30);
    let stopMusic: (() => void) | null = null;
    const dest = audio.createMediaStreamDestination();
    if (buffer) dest.stream.getAudioTracks().forEach((t) => stream!.addTrack(t));

    const options = { videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 };
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { ...options, ...(mime ? { mimeType: mime } : {}) });
    } catch {
      recorder = new MediaRecorder(stream, options);
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("recorder"));
    });

    recorder.start(500);
    if (buffer) stopMusic = playMusic(audio, buffer, dest, 0, project.duration);
    const t0 = performance.now();

    await new Promise<void>((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        if (signal.aborted || t >= project.duration) {
          resolve();
          return;
        }
        renderer.sync(t, true);
        renderer.draw(ctx, t);
        onProgress(t / project.duration);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      signal.addEventListener("abort", () => resolve(), { once: true });
    });

    renderer.draw(ctx, project.duration);
    stopMusic?.();
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    onProgress(1);

    const type = recorder.mimeType || mime || "video/webm";
    const blob = new Blob(chunks, { type });
    if (!blob.size) throw new Error("empty");
    const ext = type.includes("mp4") ? "mp4" : "webm";
    return { blob, filename: `${slugOf(project)}.${ext}` };
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
    renderer.dispose();
    wake?.release().catch(() => undefined);
    audio.close().catch(() => undefined);
  }
}

export function saveBlob(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
