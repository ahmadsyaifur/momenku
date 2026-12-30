"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { createAudioContext } from "@/lib/export";
import { formatTime } from "@/lib/media";
import { loadMusic, playMusic, type MusicChoice } from "@/lib/music";
import { Renderer, takeWarm, type Project } from "@/lib/renderer";
import type { CaptionPart } from "@/lib/styles";
import { cn } from "@/lib/utils";

export function Player({
  project,
  music,
  autoPlay = false,
  paused: forcePause = false,
  className,
  frameClassName,
  poster = "start",
}: {
  project: Project;
  music: MusicChoice;
  autoPlay?: boolean;
  paused?: boolean;
  className?: string;
  frameClassName?: string;
  poster?: CaptionPart;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const timeRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [time, setTime] = useState(0);

  const { items, style, format, captions, duration } = project;
  const projectRef = useRef(project);
  const musicRef = useRef(music);

  const paint = (t: number, poster: boolean | CaptionPart = false) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && rendererRef.current) rendererRef.current.draw(ctx, t, poster);
  };

  const halt = () => {
    stopRef.current?.();
    stopRef.current = null;
    setPlaying(false);
  };

  const start = async () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    halt();
    if (timeRef.current >= projectRef.current.duration - 0.05) timeRef.current = 0;
    if (!audioRef.current) audioRef.current = createAudioContext();
    const audio = audioRef.current;
    audio.resume().catch(() => undefined);

    let cancelled = false;
    let raf = 0;
    let stopMusic: (() => void) | null = null;
    stopRef.current = () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopMusic?.();
      renderer.sync(timeRef.current, false);
    };
    setStarted(true);
    setPlaying(true);

    const buffer = await loadMusic(musicRef.current).catch(() => null);
    if (cancelled) return;
    const total = projectRef.current.duration;
    const from = timeRef.current;
    if (buffer) stopMusic = playMusic(audio, buffer, audio.destination, from, total);
    const t0 = performance.now();
    let lastUi = 0;
    const tick = (now: number) => {
      const t = Math.min(total, from + Math.max(0, now - t0) / 1000);
      timeRef.current = t;
      renderer.sync(t, true);
      paint(t);
      if (now - lastUi > 100) {
        lastUi = now;
        setTime(t);
      }
      if (t >= total) {
        halt();
        timeRef.current = 0;
        setTime(0);
        setStarted(false);
        renderer.seek(0).then(() => paint(0, true));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
    projectRef.current = project;
    musicRef.current = music;
  });

  useEffect(() => {
    let alive = true;
    const reused = takeWarm(projectRef.current);
    const renderer = reused ?? new Renderer(projectRef.current);
    (reused ? Promise.resolve() : renderer.load())
      .then(async () => {
        if (!alive) return renderer.dispose();
        renderer.project = projectRef.current;
        rendererRef.current = renderer;
        timeRef.current = 0;
        await renderer.seek(0);
        if (!alive) return;
        const ctx = canvasRef.current?.getContext("2d");
        if (ctx) renderer.draw(ctx, 0, true);
        setTime(0);
        setStarted(false);
        setFailed(false);
        setReady(true);
        if (autoPlay) startRef.current();
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      stopRef.current?.();
      stopRef.current = null;
      setPlaying(false);
      setReady(false);
      renderer.dispose();
      if (rendererRef.current === renderer) rendererRef.current = null;
    };
  }, [items, autoPlay]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.project = { items, style, format, captions, duration };
    stopRef.current?.();
    stopRef.current = null;
    timeRef.current = 0;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) renderer.draw(ctx, 0, poster);
    const id = requestAnimationFrame(() => {
      setPlaying(false);
      setStarted(false);
      setTime(0);
    });
    return () => cancelAnimationFrame(id);
  }, [items, style, format, captions, duration, music, poster]);

  useEffect(() => {
    if (!forcePause) return;
    stopRef.current?.();
    stopRef.current = null;
    const id = requestAnimationFrame(() => setPlaying(false));
    return () => cancelAnimationFrame(id);
  }, [forcePause]);

  useEffect(
    () => () => {
      audioRef.current?.close().catch(() => undefined);
      audioRef.current = null;
    },
    [],
  );

  const scrub = (value: number) => {
    halt();
    timeRef.current = value;
    setTime(value);
    setStarted(true);
    paint(value);
    rendererRef.current?.seek(value).then(() => paint(timeRef.current));
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div style={{ aspectRatio: `${format.width} / ${format.height}` }}
        className={cn("relative mx-auto w-full overflow-hidden rounded-3xl bg-card ring-1 ring-border shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]", frameClassName)}>
        <canvas
          ref={canvasRef}
          width={format.width}
          height={format.height}
          className="size-full"
          aria-label={`Pratinjau video ${captions.start.main}`.trim()}
          role="img"
        />
        {!ready && !failed && (
          <div className="absolute inset-0 grid place-items-center text-muted-foreground">
            <Loader2 className="size-8 animate-spin" aria-label="Memuat pratinjau" />
          </div>
        )}
        {failed && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-muted-foreground">
            Pratinjau tidak bisa dimuat. Coba atur ulang foto Anda.
          </div>
        )}
        {ready && (
          <button
            type="button"
            onClick={() => (playing ? halt() : start())}
            aria-label={playing ? "Jeda video" : "Putar video"}
            className="group absolute inset-0 flex items-start justify-center pt-[14%] outline-none focus-visible:ring-4 focus-visible:ring-primary/60 focus-visible:ring-inset"
          >
            {!playing && (
              <span className="grid size-14 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/30 backdrop-blur-md transition group-hover:scale-105 group-active:scale-95">
                <Play className="ml-0.5 size-6 fill-current" />
              </span>
            )}
          </button>
        )}
        {ready && !started && (
          <span className="pointer-events-none absolute top-4 right-4 rounded-full bg-black/50 px-3 py-1 text-sm font-medium text-white tabular-nums backdrop-blur-md">
            {formatTime(duration)}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        <Button
          variant="secondary"
          size="icon"
          className="size-11 rounded-full"
          disabled={!ready}
          onClick={() => (playing ? halt() : start())}
          aria-label={playing ? "Jeda" : "Putar"}
        >
          {playing ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
        </Button>
        <span className="w-9 shrink-0 text-center text-xs text-muted-foreground tabular-nums">{formatTime(time)}</span>
        <Slider
          aria-label="Posisi video"
          className="min-w-0 flex-1 py-4 [&_[data-slot=slider-thumb]]:size-5 [&_[data-slot=slider-track]]:data-horizontal:h-1.5"
          min={0}
          max={duration}
          step={0.1}
          value={[Math.min(time, duration)]}
          disabled={!ready}
          onValueChange={(v) => scrub(Array.isArray(v) ? v[0] : (v as number))}
        />
        <span className="w-9 shrink-0 text-center text-xs text-muted-foreground tabular-nums">{formatTime(duration)}</span>
        <Button
          variant="ghost"
          size="icon"
          className="hidden size-11 rounded-full sm:inline-flex"
          disabled={!ready}
          aria-label="Ulangi dari awal"
          onClick={() => {
            timeRef.current = 0;
            start();
          }}
        >
          <RotateCcw className="size-5" />
        </Button>

      </div>
    </div>
  );
}
