import { createVideo, loadImage, seekVideo, waitForVideo, type MediaItem } from "./media";
import { hasCaption, type Caption, type CaptionPart, type Captions, type VideoFormat, type VideoStyle } from "./styles";

export type Project = {
  items: MediaItem[];
  style: VideoStyle;
  format: VideoFormat;
  captions: Captions;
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
  private bodyFamily: string;
  project: Project;

  constructor(project: Project) {
    this.project = project;
    this.layer = document.createElement("canvas");
    this.layerCtx = this.layer.getContext("2d")!;
    this.fontFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "serif";
    this.bodyFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() || "sans-serif";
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
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
      const m = Math.round(Math.min(this.project.format.width, this.project.format.height) * 0.075);
      ctx.translate(this.project.format.width / 2, this.project.format.height / 2);
      ctx.rotate(dir * 0.018);
      ctx.scale(1 + motion * 0.4 * p, 1 + motion * 0.4 * p);
      const fw = this.project.format.width - m * 2;
      const fh = this.project.format.height - m * 2;
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 30;
      ctx.fillStyle = "#f1e4c8";
      ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      const ix = -fw / 2 + 22;
      const iy = -fh / 2 + 22;
      const iw = fw - 44;
      const ih = fh - Math.min(110, fh * 0.14);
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

    const ratio = sw / sh / (this.project.format.width / this.project.format.height);
    if (ratio > 1.6 || ratio < 0.62) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(s.backdrop, -20, -20, this.project.format.width + 40, this.project.format.height + 40);
      const fit = Math.min(this.project.format.width / sw, this.project.format.height / sh) * zoom;
      const dw = sw * fit;
      const dh = sh * fit;
      ctx.drawImage(el, (this.project.format.width - dw) / 2, (this.project.format.height - dh) / 2, dw, dh);
    } else {
      drawCover(ctx, el, sw, sh, 0, 0, this.project.format.width, this.project.format.height, zoom, pan, -pan * 0.4);
    }

    if (style.id === "ceria") {
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "rgba(255,120,0,0.16)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(255,214,150,0.35)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(255,240,220,0.06)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
    } else {
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "rgba(128,128,128,0.25)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(150,200,180,0.35)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(230,245,238,0.1)";
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
    }
    ctx.restore();
  }

  private drawCaption(ctx: CanvasRenderingContext2D, caption: Caption, alpha: number, lift = 0) {
    if (!hasCaption(caption) || alpha <= 0) return;
    const { style, format } = this.project;
    const W = format.width;
    const H = format.height;
    const unit = Math.min(W, H) / 720;
    const maxW = W * (W > H ? 0.72 : 0.84);
    const top = caption.top.trim();
    const main = caption.main.trim();
    const bottom = caption.bottom.trim();

    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(0, H * 0.35, 0, H);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(0.45, "rgba(0,0,0,0.35)");
    grad.addColorStop(1, "rgba(0,0,0,0.78)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const weight = style.id === "ceria" ? 700 : 500;
    const italic = style.id === "ceria" ? "" : "italic ";
    let size = 76 * unit;
    const mainFont = () => (ctx.font = `${italic}${weight} ${size}px ${this.fontFamily}`);
    mainFont();
    let lines = main ? wrap(ctx, main, maxW) : [];
    while (lines.length > 2 && size > 44 * unit) {
      size -= 4 * unit;
      mainFont();
      lines = wrap(ctx, main, maxW);
    }
    lines = lines.slice(0, 3);

    const small = 34 * unit;
    const smallFont = `500 ${small}px ${this.bodyFamily}`;
    ctx.font = smallFont;
    const topLines = top ? wrap(ctx, top, maxW).slice(0, 2) : [];
    const bottomLines = bottom ? wrap(ctx, bottom, maxW).slice(0, 2) : [];

    const lh = size * 1.12;
    const slh = small * 1.35;
    const gap = 18 * unit;
    const total =
      topLines.length * slh + (topLines.length && lines.length ? gap : 0) +
      lines.length * lh + (bottomLines.length && (lines.length || topLines.length) ? gap : 0) +
      bottomLines.length * slh;
    let y = H - H * 0.1 - total + lift * unit;

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = style.accent;
    ctx.fillRect(W / 2 - 36 * unit, y - 28 * unit, 72 * unit, 5 * unit);
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 18 * unit;
    const ink = style.id === "nostalgia" ? "#fbeccd" : "#ffffff";

    const drawSmall = (rows: string[]) => {
      ctx.font = smallFont;
      ctx.fillStyle = ink;
      ctx.globalAlpha = alpha * 0.9;
      for (const row of rows) {
        ctx.fillText(row, W / 2, y, maxW);
        y += slh;
      }
      ctx.globalAlpha = alpha;
    };
    drawSmall(topLines);
    if (topLines.length && lines.length) y += gap;
    mainFont();
    ctx.fillStyle = ink;
    for (const row of lines) {
      ctx.fillText(row, W / 2, y, maxW);
      y += lh;
    }
    if (bottomLines.length && (lines.length || topLines.length)) y += gap;
    drawSmall(bottomLines);
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, at: number, poster: boolean | CaptionPart = false) {
    const time = Math.min(this.project.duration, Math.max(0, at));
    const n = this.sources.length;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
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
      const { width, height } = this.project.format;
      if (this.layer.width !== width || this.layer.height !== height) {
        this.layer.width = width;
        this.layer.height = height;
      }
      this.layerCtx.clearRect(0, 0, width, height);
      this.drawSource(this.layerCtx, i + 1, time);
      if (style.id === "ceria") {
        ctx.drawImage(this.layer, this.project.format.width * (1 - t), 0);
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
      ctx.drawImage(this.grain, -ox, -ox, this.project.format.width + 40, this.project.format.height + 40);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    if (style.id !== "ceria") {
      const v = ctx.createRadialGradient(this.project.format.width / 2, this.project.format.height / 2, this.project.format.height * 0.3, this.project.format.width / 2, this.project.format.height / 2, this.project.format.height * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
    }

    const { captions } = this.project;
    if (poster) {
      this.drawCaption(ctx, captions[poster === true ? "start" : poster], 1);
      ctx.restore();
      return;
    }

    const span = Math.min(3.5, duration / 4);
    const windows: [CaptionPart, number][] = [
      ["start", 0],
      ["middle", (duration - span) / 2],
      ["end", duration - span],
    ];
    for (const [part, from] of windows) {
      const local = time - from;
      if (local < 0 || local > span) continue;
      const fadeIn = clamp01(local / 0.6);
      const fadeOut = part === "end" ? 1 : clamp01((span - local) / 0.7);
      this.drawCaption(ctx, captions[part], fadeIn * fadeOut, (1 - ease(clamp01(local / 0.8))) * 30);
    }

    const edge = Math.max(1 - clamp01(time / 0.5), 1 - clamp01((duration - time) / 0.8));
    if (edge > 0) {
      ctx.fillStyle = `rgba(0,0,0,${edge})`;
      ctx.fillRect(0, 0, this.project.format.width, this.project.format.height);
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
