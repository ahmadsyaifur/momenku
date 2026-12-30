import { createVideo, loadImage, seekVideo, waitForVideo, type MediaItem } from "./media";
import { hasCaption, type Caption, type CaptionPart, type Captions, type StyleId, type VideoFormat, type VideoStyle } from "./styles";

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
  override?: HTMLCanvasElement | OffscreenCanvas;
  graded?: { key: string; image: HTMLCanvasElement; backdrop: HTMLCanvasElement };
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

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function makeBackdrop(img: HTMLImageElement): HTMLCanvasElement {
  const c = makeCanvas(24, 30);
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
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const backOut = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type Grade = [GlobalCompositeOperation, string][];
const GRADES: Record<StyleId, Grade> = {
  nostalgia: [
    ["color", "rgba(170,120,60,0.55)"],
    ["soft-light", "rgba(255,190,110,0.45)"],
    ["source-over", "rgba(255,240,210,0.08)"],
  ],
  ceria: [
    ["saturation", "rgba(255,120,0,0.16)"],
    ["soft-light", "rgba(255,214,150,0.35)"],
    ["screen", "rgba(255,240,220,0.06)"],
  ],
  syahdu: [
    ["saturation", "rgba(128,128,128,0.25)"],
    ["soft-light", "rgba(150,200,180,0.35)"],
    ["screen", "rgba(230,245,238,0.1)"],
  ],
  konser: [
    ["saturation", "rgba(200,0,255,0.18)"],
    ["soft-light", "rgba(120,40,220,0.5)"],
    ["multiply", "rgba(170,150,220,0.35)"],
  ],
  ultah: [
    ["saturation", "rgba(255,80,160,0.14)"],
    ["soft-light", "rgba(255,170,210,0.35)"],
    ["screen", "rgba(255,230,245,0.08)"],
  ],
  nikah: [
    ["saturation", "rgba(128,128,128,0.2)"],
    ["soft-light", "rgba(255,190,165,0.6)"],
    ["screen", "rgba(255,236,224,0.18)"],
  ],
  sinema: [
    ["saturation", "rgba(128,128,128,0.25)"],
    ["soft-light", "rgba(10,100,125,0.75)"],
    ["overlay", "rgba(255,140,70,0.2)"],
    ["multiply", "rgba(190,200,210,0.25)"],
  ],
};

const SWIPES: [number, number][] = [
  [0, -1], // up
  [-1, 0], // left
  [1, 0], // right
];

const PILE: [number, number, number][] = [
  [-0.22, -0.16, -0.08],
  [0.2, 0.16, -0.04],
  [-0.1, -0.1, 0.06],
  [0.12, 0.12, 0.02],
];


export class Renderer {
  private sources: Source[] = [];
  private grain = makeGrain();
  private layer: HTMLCanvasElement;
  private layerCtx: CanvasRenderingContext2D;
  private under: HTMLCanvasElement;
  private underCtx: CanvasRenderingContext2D;
  private overlay: { key: string; canvas: HTMLCanvasElement } | null = null;
  private captionCache = new Map<string, HTMLCanvasElement>();
  private shade: { key: string; canvas: HTMLCanvasElement } | null = null;
  private stackBg: { key: string; canvas: HTMLCanvasElement } | null = null;
  private fontFamily: string;
  private bodyFamily: string;
  private scriptFamily: string;
  project: Project;

  constructor(project: Project) {
    this.project = project;
    this.layer = document.createElement("canvas");
    this.layerCtx = this.layer.getContext("2d")!;
    this.under = document.createElement("canvas");
    this.underCtx = this.under.getContext("2d")!;
    this.fontFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "serif";
    this.bodyFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() || "sans-serif";
    this.scriptFamily = getComputedStyle(document.documentElement).getPropertyValue("--font-script").trim() || "cursive";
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
    await document.fonts?.load(`400 96px ${this.scriptFamily}`).catch(() => undefined);
  }

  private get W() {
    return this.project.format.width;
  }
  private get H() {
    return this.project.format.height;
  }
  private get unit() {
    return Math.min(this.W, this.H) / 720;
  }

  private get trailer() {
    const id = this.project.style.id;
    return id === "sinema" || id === "nikah";
  }

  /** Length of the opening scene: the photo stack, or the trailer curtain. */
  get intro() {
    if (this.project.style.id === "ceria") return Math.min(3.2, this.project.duration * 0.25);
    return this.trailer ? Math.min(2.4, this.project.duration * 0.12) : 0;
  }

  /** Final brand sting, after the last shot or the title card. */
  get credit() {
    return Math.min(2.4, Math.max(1.8, this.project.duration * 0.12));
  }

  /** Length of the closing scene after the last shot. */
  get outro() {
    const title = this.trailer ? Math.min(6, this.project.duration * 0.2) : 0;
    return title + this.credit;
  }

  private get collapse() {
    return Math.min(1.15, this.outro * 0.28);
  }

  private get contentEnd() {
    return this.project.duration - this.outro;
  }

  get slot() {
    return (this.project.duration - this.intro - this.outro) / Math.max(1, this.sources.length);
  }

  private letterbox() {
    const { W, H } = this;
    if (!this.trailer) return 0;
    return H * (W > H ? 0.12 : W === H ? 0.1 : 0.08);
  }

  private get fade() {
    return Math.min(this.project.style.transition, this.slot * 0.4);
  }

  private startOf(i: number) {
    return this.intro + i * this.slot - (i > 0 ? this.fade : 0);
  }

  private indexAt(time: number) {
    return Math.max(0, Math.min(this.sources.length - 1, Math.floor((time - this.intro) / this.slot)));
  }

  /** 1 when the picture is fully open, 0 when it has closed to a line. */
  private openAmount(time: number) {
    if (!this.trailer) return 1;
    const hold = 0.2;
    if (time < this.intro) return easeInOut(clamp01((time - hold) / Math.max(0.2, this.intro - hold)));
    const closeStart = this.contentEnd;
    if (time > closeStart) return 1 - easeInOut(clamp01((time - closeStart) / this.collapse));
    return 1;
  }

  private curtain(ctx: CanvasRenderingContext2D, open: number) {
    if (!this.trailer) return;
    const { W, H } = this;
    const rest = this.letterbox();
    const closed = H / 2 - 1.5 * this.unit;
    const bar = rest + (closed - rest) * (1 - clamp01(open));
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
    if (open < 0.08) {
      const glow = ctx.createLinearGradient(0, H / 2 - 18 * this.unit, 0, H / 2 + 18 * this.unit);
      glow.addColorStop(0, "rgba(255,255,255,0)");
      glow.addColorStop(0.5, `rgba(255,255,255,${0.55 * (1 - open / 0.08)})`);
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, H / 2 - 18 * this.unit, W, 36 * this.unit);
    }
  }

  /** Keeps video clips playing in step with the timeline. */
  sync(time: number, playing: boolean) {
    const slot = this.slot;
    this.sources.forEach((s, i) => {
      const v = s.video;
      if (!v) return;
      const start = this.startOf(i);
      const end = i === this.sources.length - 1 ? this.contentEnd + this.collapse : this.intro + (i + 1) * slot;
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
    const i = this.indexAt(time);
    const s = this.sources[i];
    if (s?.video) {
      await seekVideo(s.video, Math.max(0, time - this.startOf(i)) % (s.video.duration || 1));
    }
  }

  private grade(ctx: CanvasRenderingContext2D, id: StyleId, x: number, y: number, w: number, h: number) {
    for (const [op, color] of GRADES[id]) {
      ctx.globalCompositeOperation = op;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  private grainOver(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const id = this.project.style.id;
    if (id !== "nostalgia" && id !== "sinema") return;
    ctx.globalAlpha = 0.06;
    ctx.globalCompositeOperation = "overlay";
    ctx.drawImage(this.grain, x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  private get lookKey() {
    return `${this.project.style.id}:${this.W}x${this.H}`;
  }

  /** Color-grades a still once and reuses it for every frame. */
  private gradedStill(s: Source) {
    const key = this.lookKey;
    if (s.graded?.key === key) return s.graded;
    const { W, H } = this;
    const [sw, sh] = sizeOf(s.still);
    const ratio = sw / sh / (W / H);
    const fit = ratio > 1.6 || ratio < 0.62 ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
    const scale = Math.min(1, fit * (1 + this.project.style.motion));
    const image = makeCanvas(sw * scale, sh * scale);
    const ctx = image.getContext("2d")!;
    ctx.drawImage(s.still, 0, 0, image.width, image.height);
    this.grade(ctx, this.project.style.id, 0, 0, image.width, image.height);
    this.grainOver(ctx, 0, 0, image.width, image.height);
    const backdrop = makeCanvas(s.backdrop.width, s.backdrop.height);
    const bctx = backdrop.getContext("2d")!;
    bctx.drawImage(s.backdrop, 0, 0);
    this.grade(bctx, this.project.style.id, 0, 0, backdrop.width, backdrop.height);
    if (s.graded) {
      s.graded.image.width = s.graded.image.height = 0;
    }
    s.graded = { key, image, backdrop };
    return s.graded;
  }

  /** Frees graded copies of photos that are no longer on screen. */
  private trimCache(current: number) {
    this.sources.forEach((s, i) => {
      if (s.graded && (i < current - 1 || i > current + 1) && !(this.intro > 0 && current === 0 && i < 5)) {
        s.graded.image.width = s.graded.image.height = 0;
        s.graded = undefined;
      }
    });
  }

  private frameOf(s: Source): { el: CanvasImageSource; w: number; h: number; backdrop: HTMLCanvasElement; live: boolean } {
    if (s.override) {
      return { el: s.override, w: s.override.width, h: s.override.height, backdrop: s.backdrop, live: true };
    }
    if (s.video && s.video.readyState >= 2) {
      return { el: s.video, w: s.video.videoWidth, h: s.video.videoHeight, backdrop: s.backdrop, live: true };
    }
    const g = this.gradedStill(s);
    return { el: g.image, w: g.image.width, h: g.image.height, backdrop: g.backdrop, live: false };
  }

  private drawSource(ctx: CanvasRenderingContext2D, index: number, time: number) {
    const s = this.sources[index];
    const { style } = this.project;
    const { W, H } = this;
    const slot = this.slot;
    const start = this.startOf(index);
    const p = clamp01((time - start) / (slot + this.fade));
    const { el, w: sw, h: sh, backdrop, live } = this.frameOf(s);
    const dir = index % 2 === 0 ? 1 : -1;
    const motion = s.video ? style.motion * 0.3 : style.motion;
    const zoom = 1 + motion * (dir > 0 ? p : 1 - p);
    const pan = (p - 0.5) * dir;

    ctx.save();
    if (style.id === "nostalgia") {
      ctx.fillStyle = "#2a1d12";
      ctx.fillRect(0, 0, W, H);
      const m = Math.round(Math.min(W, H) * 0.075);
      ctx.translate(W / 2, H / 2);
      ctx.rotate(dir * 0.018);
      ctx.scale(1 + motion * 0.4 * p, 1 + motion * 0.4 * p);
      const fw = W - m * 2;
      const fh = H - m * 2;
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(-fw / 2 + 8, -fh / 2 + 12, fw, fh);
      ctx.fillStyle = "#f1e4c8";
      ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
      const ix = -fw / 2 + 22;
      const iy = -fh / 2 + 22;
      const iw = fw - 44;
      const ih = fh - Math.min(110, fh * 0.14);
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      drawCover(ctx, el, sw, sh, ix, iy, iw, ih, zoom, pan, 0);
      if (live) {
        this.grade(ctx, style.id, ix, iy, iw, ih);
        this.grainOver(ctx, ix, iy, iw, ih);
      }
      ctx.restore();
      return;
    }

    const ratio = sw / sh / (W / H);
    if (ratio > 1.6 || ratio < 0.62) {
      ctx.drawImage(backdrop, -20, -20, W + 40, H + 40);
      const fit = Math.min(W / sw, H / sh) * zoom;
      const dw = sw * fit;
      const dh = sh * fit;
      ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      drawCover(ctx, el, sw, sh, 0, 0, W, H, zoom, pan, -pan * 0.4);
    }
    if (live) {
      this.grade(ctx, style.id, 0, 0, W, H);
      this.grainOver(ctx, 0, 0, W, H);
    }
    ctx.restore();
  }

  /** Photos drop one by one into a loose pile, then the top photo opens to full screen. */
  private drawStack(ctx: CanvasRenderingContext2D, time: number) {
    const { W, H, unit } = this;
    const intro = this.intro;
    const count = Math.min(5, this.sources.length);
    const open = 0.6;
    const settle = intro - open;
    const step = Math.min(0.38, (settle * 0.6) / count);

    if (this.stackBg?.key !== this.lookKey) {
      const c = makeCanvas(W, H);
      const b = c.getContext("2d")!;
      const bg = b.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#ffcf8a");
      bg.addColorStop(1, "#f59a6b");
      b.fillStyle = bg;
      b.fillRect(0, 0, W, H);
      b.fillStyle = "rgba(255,255,255,0.18)";
      for (let k = 0; k < 14; k++) {
        b.beginPath();
        b.arc(rand(k) * W, rand(k + 50) * H, (20 + rand(k + 9) * 70) * unit, 0, Math.PI * 2);
        b.fill();
      }
      this.stackBg = { key: this.lookKey, canvas: c };
    }
    ctx.drawImage(this.stackBg.canvas, 0, 0);

    const cardW = Math.min(W * 0.6, H * 0.38);
    const cardH = cardW * 1.18;
    const cx = W / 2;
    const cy = H > W ? H * 0.36 : H * 0.38;
    const border = 14 * unit;

    for (let k = 0; k < count; k++) {
      // The first photo lands last, on top of the pile.
      const index = count - 1 - k;
      const t = clamp01((time - k * step) / 0.45);
      if (t <= 0) continue;
      const e = easeOut(t);
      const isTop = index === 0;
      const [a, px, py] = isTop ? [-0.03, 0, 0.04] : PILE[k % PILE.length];
      const angle = a;
      const ox = px * cardW;
      const oy = py * cardH;
      const grow = isTop ? easeInOut(clamp01((time - settle) / open)) : 0;

      if (isTop && grow > 0) {
        const x0 = cx - cardW / 2;
        const y0 = cy - cardH / 2;
        const x = x0 * (1 - grow);
        const y = y0 * (1 - grow);
        const w = cardW + (W - cardW) * grow;
        const h = cardH + (H - cardH) * grow;
        this.prepare(this.layer);
        this.drawSource(this.layerCtx, 0, intro);
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate(angle * (1 - grow));
        const b = border * (1 - grow);
        ctx.fillStyle = "#fffdf8";
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.beginPath();
        ctx.rect(-w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2);
        ctx.clip();
        drawCover(ctx, this.layer, W, H, -w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2);
        ctx.restore();
        continue;
      }

      const img = this.gradedStill(this.sources[index]).image;
      ctx.save();
      ctx.globalAlpha = clamp01(t * 3);
      ctx.translate(cx + ox, cy + oy - (1 - e) * H * 0.5);
      ctx.rotate(angle + (1 - e) * 0.4 * (k % 2 ? 1 : -1));
      const sc = 1 + (1 - e) * 0.25;
      ctx.scale(sc, sc);
      ctx.fillStyle = "rgba(80,40,10,0.18)";
      ctx.fillRect(-cardW / 2 + 4 * unit, -cardH / 2 + 12 * unit, cardW, cardH);
      ctx.fillStyle = "#fffdf8";
      ctx.fillRect(-cardW / 2, -cardH / 2, cardW, cardH);
      const ix = -cardW / 2 + border;
      const iy = -cardH / 2 + border;
      const iw = cardW - border * 2;
      const ih = cardH - border * 2;
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      if (isTop) {
        this.prepare(this.layer);
        this.drawSource(this.layerCtx, 0, intro);
        drawCover(ctx, this.layer, W, H, ix, iy, iw, ih);
      } else {
        drawCover(ctx, img, img.width, img.height, ix, iy, iw, ih);
      }
      ctx.restore();
    }
  }

  private prepare(c: HTMLCanvasElement) {
    if (c.width !== this.W || c.height !== this.H) {
      c.width = this.W;
      c.height = this.H;
    }
  }

  private drawTransition(ctx: CanvasRenderingContext2D, i: number, time: number, raw: number) {
    const { W, H } = this;
    const id = this.project.style.id;
    this.prepare(this.layer);
    this.layerCtx.clearRect(0, 0, W, H);
    this.drawSource(this.layerCtx, i + 1, time);

    if (id === "ceria") {
      const t = easeInOut(raw);
      const [dx, dy] = SWIPES[i % SWIPES.length];
      this.prepare(this.under);
      this.underCtx.clearRect(0, 0, W, H);
      this.drawSource(this.underCtx, i, time);
      ctx.drawImage(this.under, dx * W * t, dy * H * t);
      ctx.drawImage(this.layer, dx * W * (t - 1), dy * H * (t - 1));
      return;
    }
    if (id === "konser") {
      const t = easeOut(raw);
      const sc = 1.25 - 0.25 * t;
      ctx.globalAlpha = clamp01(raw * 2);
      ctx.drawImage(this.layer, (W - W * sc) / 2, (H - H * sc) / 2, W * sc, H * sc);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * Math.sin(Math.PI * raw)})`;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    if (id === "ultah") {
      const t = ease(raw);
      const sc = 0.6 + 0.4 * backOut(raw);
      ctx.save();
      ctx.globalAlpha = clamp01(raw * 2.5);
      ctx.translate(W / 2, H / 2);
      ctx.rotate((1 - t) * (i % 2 ? 0.12 : -0.12));
      ctx.scale(sc, sc);
      ctx.drawImage(this.layer, -W / 2, -H / 2);
      ctx.restore();
      return;
    }
    if (id === "sinema") {
      // Dip through black between shots.
      if (raw >= 0.5) ctx.drawImage(this.layer, 0, 0);
      ctx.fillStyle = `rgba(0,0,0,${Math.sin(Math.PI * raw)})`;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const t = ease(raw);
    ctx.globalAlpha = t;
    ctx.drawImage(this.layer, 0, 0);
    ctx.globalAlpha = 1;
    if (id === "nikah") {
      ctx.fillStyle = `rgba(255,240,228,${0.35 * Math.sin(Math.PI * raw)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D) {
    const { W, H } = this;
    const id = this.project.style.id;
    if (id !== "ceria" && id !== "ultah") {
      if (this.overlay?.key !== this.lookKey) {
        const c = makeCanvas(W / 2, H / 2);
        const o = c.getContext("2d")!;
        o.scale(0.5, 0.5);
        const R = Math.max(W, H);
        const v = o.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, R * 0.75);
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(1, id === "konser" ? "rgba(10,0,25,0.7)" : id === "sinema" ? "rgba(0,8,14,0.45)" : id === "nikah" ? "rgba(60,30,20,0.3)" : "rgba(0,0,0,0.45)");
        o.fillStyle = v;
        o.fillRect(0, 0, W, H);
        this.overlay = { key: this.lookKey, canvas: c };
      }
      ctx.drawImage(this.overlay.canvas, 0, 0, W, H);
    }
  }

  private drawCaption(ctx: CanvasRenderingContext2D, caption: Caption, alpha: number, lift = 0) {
    if (!hasCaption(caption) || alpha <= 0) return;
    const key = `${this.lookKey}|${caption.top}|${caption.main}|${caption.bottom}`;
    let layer = this.captionCache.get(key);
    if (!layer) {
      if (this.captionCache.size > 4) this.captionCache.clear();
      layer = makeCanvas(this.W, this.H);
      this.paintCaption(layer.getContext("2d")!, caption);
      this.captionCache.set(key, layer);
    }
    const size = `${this.W}x${this.H}`;
    if (this.shade?.key !== size) {
      const c = makeCanvas(1, this.H);
      const g = c.getContext("2d")!;
      const grad = g.createLinearGradient(0, this.H * 0.35, 0, this.H);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.45, "rgba(0,0,0,0.35)");
      grad.addColorStop(1, "rgba(0,0,0,0.78)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 1, this.H);
      this.shade = { key: size, canvas: c };
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.shade.canvas, 0, 0, this.W, this.H);
    ctx.drawImage(layer, 0, lift * this.unit);
    ctx.globalAlpha = 1;
  }

  private paintCaption(ctx: CanvasRenderingContext2D, caption: Caption) {
    const alpha = 1;
    const lift = 0;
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

    const bold = style.id === "ceria" || style.id === "konser" || style.id === "ultah";
    const weight = bold ? 700 : 500;
    const italic = bold ? "" : "italic ";
    const family = style.id === "konser" ? this.bodyFamily : this.fontFamily;
    let size = 76 * unit;
    const mainFont = () => (ctx.font = `${italic}${style.id === "konser" ? 800 : weight} ${size}px ${family}`);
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
    let y = H - H * (style.id === "sinema" || style.id === "nikah" ? 0.16 : 0.1) - total + lift * unit;

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = style.accent;
    ctx.fillRect(W / 2 - 36 * unit, y - 28 * unit, 72 * unit, 5 * unit);
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 18 * unit;
    const ink = style.id === "nostalgia" ? "#fbeccd" : style.id === "nikah" ? "#fff6ee" : "#ffffff";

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


  /** Small Momenku mark, kept in the top-left so it stays clear of captions. */
  private drawWatermark(ctx: CanvasRenderingContext2D) {
    const { unit } = this;
    const r = 15 * unit;
    const x = 26 * unit + r;
    const y = this.trailer ? Math.max(r + 10 * unit, this.letterbox() * 0.5) : 26 * unit + r;
    ctx.save();
    ctx.font = `600 ${22 * unit}px ${this.bodyFamily}`;
    const word = ctx.measureText("Momenku").width;
    const left = x - r - 8 * unit;
    const top = y - r - 7 * unit;
    const width = r * 2 + 18 * unit + word + 8 * unit;
    const height = r * 2 + 14 * unit;
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = "#05070c";
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, height / 2);
    ctx.fill();
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = "#f4f7ff";
    ctx.fillStyle = "#f4f7ff";
    ctx.lineWidth = Math.max(1.5, 2.2 * unit);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 3.5 * unit, y - 6.5 * unit);
    ctx.lineTo(x + 7.5 * unit, y);
    ctx.lineTo(x - 3.5 * unit, y + 6.5 * unit);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("Momenku", x + r + 10 * unit, y + 0.5 * unit);
    ctx.restore();
  }

  private drawDust(ctx: CanvasRenderingContext2D, time: number, alpha: number) {
    if (alpha <= 0) return;
    const { W, H, unit } = this;
    ctx.save();
    ctx.fillStyle = "#fff";
    for (let k = 0; k < 48; k++) {
      const x = ((rand(k + 3) + time * 0.012 * (rand(k) - 0.4)) % 1 + 1) % 1;
      const y = ((rand(k + 40) - time * 0.008) % 1 + 1) % 1;
      ctx.globalAlpha = alpha * (0.25 + rand(k + 80) * 0.55);
      ctx.beginPath();
      ctx.arc(x * W, y * H, (0.8 + rand(k + 10) * 1.6) * unit, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCredit(ctx: CanvasRenderingContext2D, local: number) {
    const { W, H, unit } = this;
    const span = this.credit;
    const fade = 1 - clamp01((local - (span - 0.35)) / 0.35);
    const ring = ease(clamp01(local / 0.7));
    const words = clamp01((local - 0.4) / 0.45);
    const name = clamp01((local - 0.7) / 0.45);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W / 2, H * 0.46, 10 * unit, W / 2, H * 0.46, 220 * unit);
    glow.addColorStop(0, `rgba(91,155,255,${0.22 * ring * fade})`);
    glow.addColorStop(1, "rgba(91,155,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H * 0.42;
    const r = 34 * unit * (0.82 + 0.18 * ring);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = "#5b9bff";
    ctx.fillStyle = "#5b9bff";
    ctx.lineWidth = Math.max(2, 3 * unit);
    ctx.lineCap = "round";
    const circ = Math.PI * 2 * r;
    ctx.setLineDash([circ, circ]);
    ctx.lineDashOffset = circ * (1 - ring);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = fade * clamp01((ring - 0.55) / 0.45);
    ctx.beginPath();
    ctx.moveTo(cx - 8 * unit, cy - 14 * unit);
    ctx.lineTo(cx + 16 * unit, cy);
    ctx.lineTo(cx - 8 * unit, cy + 14 * unit);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#d6e2f5";
    ctx.font = `600 ${22 * unit}px ${this.bodyFamily}`;
    ctx.letterSpacing = `${3.5 * unit}px`;
    ctx.globalAlpha = fade * words;
    ctx.fillText("Edited with", cx, cy + r + 42 * unit + (1 - words) * 12 * unit);
    ctx.letterSpacing = "0px";

    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${54 * unit}px ${this.fontFamily}`;
    ctx.globalAlpha = fade * name;
    ctx.fillText("Momenku", cx, cy + r + 92 * unit + (1 - name) * 16 * unit);
    ctx.restore();
  }

  private drawEndCard(ctx: CanvasRenderingContext2D, local: number, still: boolean) {
    const { W, H, unit } = this;
    const caption = this.project.captions.end;
    const wedding = this.project.style.id === "nikah";
    const card = Math.max(1.2, this.outro - this.collapse - this.credit);
    const fadeAt = Math.max(0.7, card - 0.7);
    const fade = still ? 1 : 1 - clamp01((local - fadeAt) / 0.55);
    const dustIn = clamp01(local / Math.min(0.45, card * 0.2));
    const dustOut = 1 - clamp01((local - Math.max(0, card - 0.4)) / 0.35);
    const dust = still ? 0.8 : dustIn * dustOut;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    this.drawDust(ctx, local + 4, dust * (still ? 1 : Math.max(fade, 0.15)));
    if (!hasCaption(caption) || fade <= 0) return;

    const main = caption.main.trim();
    const top = caption.top.trim();
    const bottom = caption.bottom.trim();
    const writeFor = Math.min(1.7, card * 0.38);
    const write = still ? 1 : clamp01(local / writeFor);
    const line = still ? 1 : clamp01((local - writeFor) / Math.min(0.4, card * 0.16));
    const restAt = writeFor + Math.min(0.35, card * 0.12);
    const rest = still ? 1 : clamp01((local - restAt) / Math.min(0.4, card * 0.16));
    const maxW = W * (W > H ? 0.7 : 0.82);
    const ink = wedding ? "#fff6ee" : "#ffffff";

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;

    let size = 92 * unit;
    const script = () => (ctx.font = `400 ${size}px ${this.scriptFamily}`);
    script();
    while (main && ctx.measureText(main).width > maxW && size > 48 * unit) {
      size -= 4 * unit;
      script();
    }
    const mainY = H * 0.48;
    if (main) {
      const tw = Math.min(maxW, ctx.measureText(main).width);
      ctx.save();
      ctx.beginPath();
      ctx.rect(W / 2 - tw / 2 - 8 * unit, mainY - size, tw * write + 8 * unit, size * 2.2);
      ctx.clip();
      ctx.globalAlpha = fade;
      ctx.fillText(main, W / 2, mainY, maxW);
      ctx.restore();
    }

    const ruleY = mainY + size * 0.62;
    const rule = Math.min(W * 0.28, 180 * unit);
    ctx.globalAlpha = fade * line;
    ctx.fillRect(W / 2 - rule, ruleY, rule * 2 * line, Math.max(1, 1.5 * unit));

    const small = 26 * unit;
    ctx.font = `500 ${small}px ${this.bodyFamily}`;
    ctx.letterSpacing = `${4 * unit}px`;
    ctx.globalAlpha = fade * rest * 0.9;
    if (top) ctx.fillText(top, W / 2, mainY - size * 0.85, maxW);
    if (bottom) ctx.fillText(bottom, W / 2, ruleY + small * 1.5, maxW);
    ctx.letterSpacing = "0px";
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, at: number, poster: boolean | CaptionPart = false) {
    const { W, H } = this;
    const time = Math.min(this.project.duration, Math.max(0, at));
    const n = this.sources.length;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    if (!n) {
      ctx.restore();
      return;
    }
    const { duration, captions } = this.project;
    const intro = this.intro;
    const part = poster === true ? "start" : poster;
    const trailer = this.trailer;

    if (part === "end" && trailer) {
      this.drawEndCard(ctx, this.outro, true);
      this.drawWatermark(ctx);
      ctx.restore();
      return;
    }

    const creditAt = duration - this.credit;
    const inCredit = !part && time >= creditAt;
    const closing = trailer && !part && !inCredit && time >= this.contentEnd + this.collapse;
    if (inCredit) {
      this.drawCredit(ctx, time - creditAt);
    } else if (closing) {
      this.drawEndCard(ctx, time - this.contentEnd - this.collapse, false);
    } else if (intro > 0 && this.project.style.id === "ceria" && (poster ? part === "start" : time < intro)) {
      this.drawStack(ctx, poster ? intro - 0.65 : time);
    } else {
      const slot = this.slot;
      const shotTime = poster ? (part === "middle" ? duration / 2 : intro) : time;
      const i = this.indexAt(Math.min(shotTime, this.contentEnd - 0.001));
      this.trimCache(i);
      this.drawSource(ctx, i, Math.max(shotTime, intro));
      const next = intro + (i + 1) * slot;
      if (!poster && i < n - 1 && time > next - this.fade && time < this.contentEnd) {
        this.drawTransition(ctx, i, time, clamp01((time - (next - this.fade)) / this.fade));
      }
      this.drawEffects(ctx);
      const open = poster ? 1 : this.openAmount(time);
      this.curtain(ctx, open);
      if (trailer && !poster && time > this.contentEnd) {
        this.drawDust(ctx, time, clamp01((time - this.contentEnd) / this.collapse) * 0.7);
      }
    }

    if (part) {
      this.drawCaption(ctx, captions[part], 1);
      this.drawWatermark(ctx);
      ctx.restore();
      return;
    }

    if (!closing) {
      const span = Math.min(3.5, duration / 4);
      const windows: [CaptionPart, number][] = [
        ["start", trailer ? intro : 0],
        ["middle", (duration - span) / 2],
        ["end", duration - span],
      ];
      for (const [p, from] of windows) {
        if (trailer && p === "end") continue;
        const local = time - from;
        if (local < 0 || local > span) continue;
        if (time >= this.contentEnd) continue;
        const fadeIn = clamp01(local / 0.6);
        const fadeOut = p === "end" ? 1 : clamp01((span - local) / 0.7);
        this.drawCaption(ctx, captions[p], fadeIn * fadeOut, (1 - ease(clamp01(local / 0.8))) * 30);
      }
    }

    const startFade = trailer ? 0 : 1 - clamp01(time / 0.5);
    const endFade = closing || inCredit ? 0 : 1 - clamp01((creditAt - time) / 0.55);
    const edge = Math.max(startFade, endFade);
    if (edge > 0) {
      ctx.fillStyle = `rgba(0,0,0,${edge})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (!inCredit) this.drawWatermark(ctx);
    ctx.restore();
  }

  /** Video clips with the timeline window in which each one is visible. */
  clips() {
    return this.sources.flatMap((s, i) =>
      s.video
        ? [{
            index: i,
            src: s.item.src,
            start: this.startOf(i),
            end: i === this.sources.length - 1 ? this.contentEnd + this.collapse : this.intro + (i + 1) * this.slot,
            duration: s.video.duration || 1,
          }]
        : [],
    );
  }

  setClipFrame(index: number, frame: HTMLCanvasElement | OffscreenCanvas | undefined) {
    this.sources[index].override = frame;
  }

  async seekClip(index: number, time: number) {
    const v = this.sources[index].video;
    if (v) await seekVideo(v, (time - this.startOf(index)) % (v.duration || 1));
  }

  dispose() {
    for (const s of this.sources) {
      if (s.graded) s.graded.image.width = s.graded.image.height = 0;
      if (s.video) {
        s.video.pause();
        s.video.removeAttribute("src");
        s.video.load();
      }
    }
    this.sources = [];
    this.captionCache.clear();
    this.layer.width = this.layer.height = 0;
    this.under.width = this.under.height = 0;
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

let warm: Renderer | null = null;

/** Keeps a loaded renderer so the editor preview can reuse it. */
export function keepWarm(renderer: Renderer) {
  warm?.dispose();
  warm = renderer;
}

export function takeWarm(project: Project): Renderer | null {
  const r = warm;
  warm = null;
  if (!r) return null;
  if (r.project.items !== project.items) {
    r.dispose();
    return null;
  }
  r.project = project;
  return r;
}
