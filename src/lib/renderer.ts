import { createVideo, loadImage, seekVideo, waitForVideo, type MediaItem } from "./media";
import type { VideoStyle } from "./styles";

export const VIDEO_W = 720;
export const VIDEO_H = 900;

export type Project = {
  items: MediaItem[];
  style: VideoStyle;
  title: string;
  duration: number;
};

type Source = {
  item: MediaItem;
  still: HTMLImageElement;
  video?: HTMLVideoElement;
  backdrop: HTMLCanvasElement;
};

function sizeOf(el: HTMLImageElement | HTMLVideoElement): [number, number] {
  return el instanceof HTMLVideoElement ? [el.videoWidth, el.videoHeight] : [el.naturalWidth, el.naturalHeight];
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  el: CanvasImageSource,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1,
  panX = 0,
  panY = 0,
) {
  const scale = Math.max(w / sw, h / sh) * zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = x + (w - dw) / 2 + (panX * (dw - w)) / 2;
  const dy = y + (h - dh) / 2 + (panY * (dh - h)) / 2;
  ctx.drawImage(el, dx, dy, dw, dh);
}

function makeBackdrop(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 24;
  c.height = 30;
  const ctx = c.getContext("2d")!;
  drawCover(ctx, img, img.naturalWidth, img.naturalHeight, 0, 0, c.width, c.height);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

function makeGrain(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 225;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export class Renderer {
  private sources: Source[] = [];
  private grain = makeGrain();
  private layer: HTMLCanvasElement;
  private layerCtx: CanvasRenderingContext2D;
  private fontFamily: string;
  project: Project;

  constructor(project: Project) {
    this.project = project;
    this.layer = document.createElement("canvas");
    this.layer.width = VIDEO_W;
    this.layer.height = VIDEO_H;
    this.layerCtx = this.layer.getContext("2d")!;
    this.fontFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "serif";
  }

  async load(onProgress?: (done: number, total: number) => void) {
    const { items } = this.project;
    let done = 0;
    const loaded = await Promise.all(
      items.map(async (item) => {
        const still = await loadImage(item.kind === "image" ? item.src : item.thumb);
        let video: HTMLVideoElement | undefined;
        if (item.kind === "video") {
          video = createVideo(item.src);
          try {
            await waitForVideo(video);
            video.loop = true;
          } catch {
            video = undefined;
          }
        }
        onProgress?.(++done, items.length);
        return { item, still, video, backdrop: makeBackdrop(still) };
      }),
    );
    this.sources = loaded;
    await document.fonts?.ready;
  }

  get slot() {
    return this.project.duration / Math.max(1, this.sources.length);
  }

  private get fade() {
    return Math.min(this.project.style.transition, this.slot * 0.4);
  }

  /** Keeps video clips playing in step with the timeline. */
  sync(time: number, playing: boolean) {
    const slot = this.slot;
    this.sources.forEach((s, i) => {
      const v = s.video;
      if (!v) return;
      const start = i * slot - (i > 0 ? this.fade : 0);
      const end = (i + 1) * slot;
      const active = playing && time >= start && time < end;
      if (active) {
        const local = (time - start) % (v.duration || 1);
        if (v.paused) {
          v.currentTime = local;
          v.play().catch(() => undefined);
        } else if (Math.abs(v.currentTime - local) > 0.6) {
          v.currentTime = local;
        }
      } else if (!v.paused) {
        v.pause();
      }
    });
  }

  async seek(time: number) {
    const slot = this.slot;
    const i = Math.max(0, Math.min(this.sources.length - 1, Math.floor(time / slot)));
    const s = this.sources[i];
    if (s?.video) {
      const start = i * slot - (i > 0 ? this.fade : 0);
      await seekVideo(s.video, (time - start) % (s.video.duration || 1));
    }
  }

  private drawSource(ctx: CanvasRenderingContext2D, index: number, time: number) {
    const s = this.sources[index];
    const { style } = this.project;
    const slot = this.slot;
    const start = index * slot - (index > 0 ? this.fade : 0);
    const p = clamp01((time - start) / (slot + this.fade));
    const el = s.video && s.video.readyState >= 2 ? s.video : s.still;
    const [sw, sh] = sizeOf(el);
    const dir = index % 2 === 0 ? 1 : -1;
    const motion = s.video ? style.motion * 0.3 : style.motion;
    const zoom = 1 + motion * (dir > 0 ? p : 1 - p);
    const pan = (p - 0.5) * dir;

    ctx.save();
    if (style.id === "nostalgia") {
      ctx.fillStyle = "#2a1d12";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
      const m = 54;
      ctx.translate(VIDEO_W / 2, VIDEO_H / 2);
      ctx.rotate(dir * 0.018);
      ctx.scale(1 + motion * 0.4 * p, 1 + motion * 0.4 * p);
      const fw = VIDEO_W - m * 2;
      const fh = VIDEO_H - m * 2;
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 30;
      ctx.fillStyle = "#f1e4c8";
      ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      const ix = -fw / 2 + 22;
      const iy = -fh / 2 + 22;
      const iw = fw - 44;
      const ih = fh - 110;
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      drawCover(ctx, el, sw, sh, ix, iy, iw, ih, zoom, pan, 0);
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = "rgba(170,120,60,0.55)";
      ctx.fillRect(ix, iy, iw, ih);
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(255,190,110,0.45)";
      ctx.fillRect(ix, iy, iw, ih);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(255,240,210,0.08)";
      ctx.fillRect(ix, iy, iw, ih);
      ctx.restore();
      return;
    }

    const ratio = sw / sh / (VIDEO_W / VIDEO_H);
    if (ratio > 1.6 || ratio < 0.62) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(s.backdrop, -20, -20, VIDEO_W + 40, VIDEO_H + 40);
      const fit = Math.min(VIDEO_W / sw, VIDEO_H / sh) * zoom;
      const dw = sw * fit;
      const dh = sh * fit;
      ctx.drawImage(el, (VIDEO_W - dw) / 2, (VIDEO_H - dh) / 2, dw, dh);
    } else {
      drawCover(ctx, el, sw, sh, 0, 0, VIDEO_W, VIDEO_H, zoom, pan, -pan * 0.4);
    }

    if (style.id === "ceria") {
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "rgba(255,120,0,0.16)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(255,214,150,0.35)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(255,240,220,0.06)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    } else {
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "rgba(128,128,128,0.25)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(150,200,180,0.35)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(230,245,238,0.1)";
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    }
    ctx.restore();
  }

  private drawTitle(ctx: CanvasRenderingContext2D, alpha: number, lift = 0) {
    const title = this.project.title.trim();
    if (!title || alpha <= 0) return;
    const { style } = this.project;
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(0, VIDEO_H * 0.45, 0, VIDEO_H);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.72)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

    let size = 72;
    const weight = style.id === "ceria" ? 700 : 500;
    const italic = style.id === "ceria" ? "" : "italic ";
    const setFont = () => (ctx.font = `${italic}${weight} ${size}px ${this.fontFamily}`);
    setFont();
    let lines = wrap(ctx, title, VIDEO_W - 120);
    while (lines.length > 2 && size > 40) {
      size -= 4;
      setFont();
      lines = wrap(ctx, title, VIDEO_W - 120);
    }
    lines = lines.slice(0, 3);
    const lh = size * 1.15;
    const base = VIDEO_H - 120 - (lines.length - 1) * lh + lift;
    ctx.textAlign = "center";
    ctx.fillStyle = style.accent;
    ctx.fillRect(VIDEO_W / 2 - 36, base - size - 18, 72, 5);
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = style.id === "nostalgia" ? "#fbeccd" : "#ffffff";
    lines.forEach((line, i) => ctx.fillText(line, VIDEO_W / 2, base + i * lh, VIDEO_W - 100));
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, at: number, poster = false) {
    const time = Math.min(this.project.duration, Math.max(0, at));
    const n = this.sources.length;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    if (!n) {
      ctx.restore();
      return;
    }
    const { duration, style } = this.project;
    const slot = this.slot;
    const i = Math.min(n - 1, Math.floor(time / slot));
    this.drawSource(ctx, i, time);

    const next = (i + 1) * slot;
    if (i < n - 1 && time > next - this.fade) {
      const t = ease(clamp01((time - (next - this.fade)) / this.fade));
      this.layerCtx.clearRect(0, 0, VIDEO_W, VIDEO_H);
      this.drawSource(this.layerCtx, i + 1, time);
      if (style.id === "ceria") {
        ctx.drawImage(this.layer, VIDEO_W * (1 - t), 0);
      } else {
        ctx.globalAlpha = t;
        ctx.drawImage(this.layer, 0, 0);
        ctx.globalAlpha = 1;
      }
    }

    if (style.id === "nostalgia") {
      ctx.globalAlpha = 0.07;
      ctx.globalCompositeOperation = "overlay";
      const ox = (Math.floor(time * 12) * 37) % 40;
      ctx.drawImage(this.grain, -ox, -ox, VIDEO_W + 40, VIDEO_H + 40);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    if (style.id !== "ceria") {
      const v = ctx.createRadialGradient(VIDEO_W / 2, VIDEO_H / 2, VIDEO_H * 0.3, VIDEO_W / 2, VIDEO_H / 2, VIDEO_H * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    }

    if (poster) {
      this.drawTitle(ctx, 1);
      ctx.restore();
      return;
    }

    const intro = Math.min(3.5, duration / 3);
    const outro = Math.min(3, duration / 4);
    if (time < intro) {
      const a = clamp01(time / 0.6) * clamp01((intro - time) / 0.7);
      this.drawTitle(ctx, a, (1 - ease(clamp01(time / 0.8))) * 30);
    } else if (time > duration - outro) {
      this.drawTitle(ctx, clamp01((time - (duration - outro)) / 0.8));
    }

    const edge = Math.max(1 - clamp01(time / 0.5), 1 - clamp01((duration - time) / 0.8));
    if (edge > 0) {
      ctx.fillStyle = `rgba(0,0,0,${edge})`;
      ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    }
    ctx.restore();
  }

  dispose() {
    for (const s of this.sources) {
      if (s.video) {
        s.video.pause();
        s.video.removeAttribute("src");
        s.video.load();
      }
    }
    this.sources = [];
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > max && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}
