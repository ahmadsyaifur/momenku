export type MediaItem = {
  id: string;
  kind: "image" | "video";
  name: string;
  src: string;
  thumb: string;
  duration?: number;
  sample?: boolean;
};

export const MAX_MEDIA = 30;
export const MAX_FILE_MB = 300;

export const SAMPLE_MEDIA: MediaItem[] = [
  { id: "s-tebing", kind: "image", name: "Tebing senja", src: "/contoh/tebing.jpg", thumb: "/contoh/tebing.jpg", sample: true },
  { id: "s-hutan", kind: "image", name: "Hutan pinus", src: "/contoh/hutan.jpg", thumb: "/contoh/hutan.jpg", sample: true },
  { id: "s-danau", kind: "image", name: "Danau biru", src: "/contoh/danau.jpg", thumb: "/contoh/danau.jpg", sample: true },
  { id: "s-salju", kind: "image", name: "Kemah salju", src: "/contoh/salju.jpg", thumb: "/contoh/salju.jpg", sample: true },
  { id: "s-pantai", kind: "image", name: "Tebing pantai", src: "/contoh/pantai.jpg", thumb: "/contoh/pantai.jpg", sample: true },
  { id: "s-laut", kind: "video", name: "Bawah laut", src: "/contoh/laut.mp4", thumb: "/contoh/laut.jpg", duration: 5, sample: true },
];

let counter = 0;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return withTimeout(
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("image"));
      img.src = src;
    }),
    20000,
  );
}

export function createVideo(src: string): HTMLVideoElement {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  video.src = src;
  return video;
}

export function waitForVideo(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2) return Promise.resolve();
  return withTimeout(
    new Promise<void>((resolve, reject) => {
      const done = () => {
        cleanup();
        resolve();
      };
      const fail = () => {
        cleanup();
        reject(new Error("video"));
      };
      // iOS Safari may hold back frame data until playback is requested.
      const nudge = () => {
        video
          .play()
          .then(() => {
            video.pause();
            done();
          })
          .catch(() => undefined);
      };
      const cleanup = () => {
        video.removeEventListener("loadeddata", done);
        video.removeEventListener("loadedmetadata", nudge);
        video.removeEventListener("error", fail);
      };
      video.addEventListener("loadeddata", done);
      video.addEventListener("loadedmetadata", nudge);
      video.addEventListener("error", fail);
      video.load();
    }),
    15000,
  );
}

export function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return withTimeout(
    new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener("seeked", done);
        resolve();
      };
      video.addEventListener("seeked", done);
      video.currentTime = time;
    }),
    3000,
  ).catch(() => undefined);
}

function snapshot(source: CanvasImageSource, w: number, h: number, max: number): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error("blob"))),
      "image/jpeg",
      0.88,
    );
  });
}

function kindOf(file: File): MediaItem["kind"] | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "avif"].includes(ext)) return "image";
  if (["mp4", "mov", "m4v", "webm", "3gp"].includes(ext)) return "video";
  return null;
}

export async function importFile(file: File): Promise<MediaItem> {
  const kind = kindOf(file);
  if (!kind) throw new Error("unsupported");
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error("too-large");
  const id = `u-${Date.now()}-${counter++}`;
  const original = URL.createObjectURL(file);

  if (kind === "image") {
    try {
      const img = await loadImage(original);
      // Downscale large phone photos so many of them fit in memory.
      const src = await toBlobUrl(snapshot(img, img.naturalWidth, img.naturalHeight, 1600));
      const thumb = await toBlobUrl(snapshot(img, img.naturalWidth, img.naturalHeight, 360));
      return { id, kind, name: file.name, src, thumb };
    } finally {
      URL.revokeObjectURL(original);
    }
  }

  const video = createVideo(original);
  try {
    await waitForVideo(video);
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!video.videoWidth || duration <= 0) throw new Error("video");
    await seekVideo(video, Math.min(0.5, duration / 2));
    const thumb = await toBlobUrl(snapshot(video, video.videoWidth, video.videoHeight, 360));
    return { id, kind, name: file.name, src: original, thumb, duration };
  } catch (e) {
    URL.revokeObjectURL(original);
    throw e;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

export function releaseMedia(item: MediaItem) {
  if (item.sample) return;
  URL.revokeObjectURL(item.src);
  URL.revokeObjectURL(item.thumb);
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function shortName(name: string): string {
  const chars = Array.from(name.trim());
  return chars.length > 5 ? `${chars.slice(0, 5).join("")}....` : chars.join("");
}
