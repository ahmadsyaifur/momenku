"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  ImagePlus,
  Images,
  Loader2,
  Music,
  Pause,
  Play,
  Scissors,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { createAudioContext, exportVideo, pickMimeType, type ExportResult } from "@/lib/export";
import { formatTime, type MediaItem } from "@/lib/media";
import { decodeCustom, loadMusic, musicName, playMusic, TRACKS, type MusicChoice } from "@/lib/music";
import type { Project } from "@/lib/renderer";
import { cn } from "@/lib/utils";
import { Player } from "./player";
import { Actions, Panel, PrimaryButton, SecondaryButton, StepHeading } from "./ui";

type PanelId = "music" | "length" | "title" | "order" | null;

function Option({
  on,
  onClick,
  title,
  description,
  children,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("relative flex items-center gap-3 rounded-2xl border p-2 transition", on && "border-primary bg-primary/8")}>
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={onClick}
        className="flex min-h-12 flex-1 items-center gap-3 rounded-xl px-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-primary/50"
      >
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full border-2",
            on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50",
          )}
        >
          {on && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-base font-medium">{title}</span>
          {description && <span className="block text-sm text-muted-foreground">{description}</span>}
        </span>
      </button>
      {children}
    </div>
  );
}

function MusicPanel({ value, onChange }: { value: MusicChoice; onChange: (m: MusicChoice) => void }) {
  const audioRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [listening, setListening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(
    () => () => {
      stopRef.current?.();
      audioRef.current?.close().catch(() => undefined);
    },
    [],
  );

  const listen = async (key: string, choice: MusicChoice) => {
    stopRef.current?.();
    stopRef.current = null;
    if (listening === key) return setListening(null);
    audioRef.current ??= createAudioContext();
    const audio = audioRef.current;
    audio.resume().catch(() => undefined);
    setListening(key);
    let cancelled = false;
    stopRef.current = () => (cancelled = true);
    const buffer = await loadMusic(choice).catch(() => null);
    if (cancelled || !buffer) return;
    stopRef.current = playMusic(audio, buffer, audio.destination, 0, 30);
  };

  const listenButton = (key: string, choice: MusicChoice) => (
    <Button
      variant="secondary"
      size="icon"
      className="size-11 rounded-full"
      aria-label={listening === key ? "Hentikan musik" : `Dengarkan ${musicName(choice)}`}
      onClick={() => listen(key, choice)}
    >
      {listening === key ? <Pause className="size-4 fill-current" /> : <Play className="ml-0.5 size-4 fill-current" />}
    </Button>
  );

  const upload = async (file: File) => {
    setError(null);
    if (file.size > 40 * 1024 * 1024) return setError("Ukuran musik maksimal 40 MB.");
    setLoading(true);
    try {
      const data = await file.arrayBuffer();
      await decodeCustom(data);
      onChange({ kind: "custom", name: file.name.replace(/\.[^.]+$/, ""), data });
    } catch {
      setError("File musik ini tidak bisa dibuka. Coba file MP3, M4A, atau WAV.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-2.5">
      <div role="radiogroup" aria-label="Musik" className="grid gap-2.5">
        {value.kind === "custom" && (
          <Option on onClick={() => undefined} title={value.name} description="Musik dari perangkat Anda">
            {listenButton("custom", value)}
          </Option>
        )}
        {TRACKS.map((t) => {
          const choice: MusicChoice = { kind: "track", id: t.id };
          return (
            <Option
              key={t.id}
              on={value.kind === "track" && value.id === t.id}
              onClick={() => onChange(choice)}
              title={t.name}
              description={t.description}
            >
              {listenButton(t.id, choice)}
            </Option>
          );
        })}
        <Option on={value.kind === "none"} onClick={() => onChange({ kind: "none" })} title="Tanpa musik" />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
      <SecondaryButton className="mt-1 h-12" disabled={loading} onClick={() => fileRef.current?.click()}>
        {loading ? <Loader2 className="animate-spin" /> : <Upload />}
        Pakai musik sendiri
      </SecondaryButton>
    </div>
  );
}

function TitlePanel({ value, onSave }: { value: string; onSave: (t: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft.trim());
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="video-title">Judul video</Label>
        <Input
          id="video-title"
          value={draft}
          maxLength={48}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          className="h-14 rounded-2xl px-4 text-lg md:text-lg"
        />
        <p className="text-right text-xs text-muted-foreground">{draft.length}/48</p>
      </div>
      <PrimaryButton type="submit">Simpan judul</PrimaryButton>
    </form>
  );
}

function OrderPanel({
  items,
  onMove,
  onRemove,
  onAddMore,
}: {
  items: MediaItem[];
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
  onAddMore: () => void;
}) {
  return (
    <div className="grid gap-4">
      <ol className="grid gap-2">
        {items.map((m, i) => (
          <li key={m.id} className="flex items-center gap-2 rounded-2xl border p-2">
            <span className="w-6 text-center text-sm font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.thumb} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm">{m.name}</span>
            <Button variant="ghost" size="icon" className="size-11" disabled={i === 0} onClick={() => onMove(i, i - 1)} aria-label={`Naikkan ${m.name}`}>
              <ArrowUp className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              disabled={i === items.length - 1}
              onClick={() => onMove(i, i + 1)}
              aria-label={`Turunkan ${m.name}`}
            >
              <ArrowDown className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 text-destructive hover:text-destructive"
              disabled={items.length === 1}
              onClick={() => onRemove(m.id)}
              aria-label={`Keluarkan ${m.name}`}
            >
              <Trash2 className="size-5" />
            </Button>
          </li>
        ))}
      </ol>
      <SecondaryButton className="h-12" onClick={onAddMore}>
        <ImagePlus />
        Tambah foto atau video
      </SecondaryButton>
    </div>
  );
}

export function EditStep({
  project,
  music,
  baseDuration,
  onMusic,
  onDuration,
  onTitle,
  onMove,
  onRemove,
  onAddMore,
  onExported,
  onDonate,
}: {
  project: Project;
  music: MusicChoice;
  baseDuration: number;
  onMusic: (m: MusicChoice) => void;
  onDuration: (d: number) => void;
  onTitle: (t: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
  onAddMore: () => void;
  onExported: (r: ExportResult) => void;
  onDonate: () => void;
}) {
  const [panel, setPanel] = useState<PanelId>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const exportCanvas = useRef<HTMLCanvasElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const lengths = Array.from(
    new Set(
      [1, 0.75, 0.5, 0.33]
        .map((f) => Math.max(5, Math.round((baseDuration * f) / 5) * 5))
        .concat(baseDuration < 60 ? [Math.min(90, baseDuration + 15)] : []),
    ),
  ).sort((a, b) => b - a);

  const download = async () => {
    setError(null);
    if (pickMimeType() === null) {
      setError("Browser ini belum mendukung pembuatan video. Coba buka Momenku di Chrome atau Safari terbaru.");
      return;
    }
    const audio = createAudioContext();
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    // Wait for the dialog's canvas to mount.
    await new Promise((r) => setTimeout(r, 50));
    const canvas = exportCanvas.current ?? document.createElement("canvas");
    try {
      const result = await exportVideo(
        project,
        music,
        audio,
        canvas,
        (f) => setProgress(Math.round(f * 100) / 100),
        controller.signal,
      );
      setProgress(null);
      onExported(result);
    } catch (e) {
      setProgress(null);
      if (audio.state !== "closed") audio.close().catch(() => undefined);
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError("Video gagal dibuat. Coba lagi, atau kurangi jumlah foto dan video.");
      }
    }
  };

  const tools = [
    { id: "music" as const, label: "Ganti musik", icon: Music, hint: musicName(music) },
    { id: "length" as const, label: "Lebih pendek", icon: Scissors, hint: formatTime(project.duration) },
    { id: "title" as const, label: "Ganti judul", icon: Type, hint: project.title || "Tanpa judul" },
    { id: "order" as const, label: "Atur foto", icon: Images, hint: `${project.items.length} media` },
  ];

  const close = (o: boolean) => !o && setPanel(null);

  return (
    <div className="flex flex-1 flex-col">
      <StepHeading title="Edit video Anda" />
      <div className="flex flex-1 flex-col gap-4 md:gap-5 lg:grid lg:flex-none lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12">
        <Player
          project={project}
          music={music}
          paused={panel !== null || progress !== null}
          frameClassName="max-w-[min(100%,calc(40dvh*0.8))] md:max-w-none"
          className="mx-auto w-full md:max-w-[min(100%,calc(48dvh*0.8))] lg:sticky lg:top-8 lg:row-span-2 lg:max-w-none"
        />
        <div className="flex flex-col md:mx-auto md:w-full md:max-w-[min(100%,max(24rem,calc(48dvh*0.8)))] lg:mx-0 lg:max-w-none">
          <p className="mb-3 hidden text-sm text-muted-foreground md:block">
            Gaya <span className="font-semibold text-foreground">{project.style.name}</span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            {tools.map((t) => (
              <Button
                key={t.id}
                variant="outline"
                onClick={() => setPanel(t.id)}
                className="h-auto min-h-15 flex-col items-start justify-center gap-0.5 rounded-2xl px-3.5 py-2.5 md:px-4 md:py-3 text-left whitespace-normal dark:border-primary/30 dark:bg-primary/5 dark:hover:bg-primary/12"
              >
                <span className="flex items-center gap-2 text-[0.95rem] font-semibold text-primary">
                  <t.icon className="size-4" />
                  {t.label}
                </span>
                <span className="w-full truncate text-xs font-normal text-muted-foreground">{t.hint}</span>
              </Button>
            ))}
          </div>

          {error && (
            <Alert variant="destructive" className="mt-4 rounded-2xl p-3">
              <AlertCircle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

        </div>
          <Actions className="static mx-0 mt-auto bg-none px-0 pt-1 md:mx-auto md:mt-0 md:w-full md:max-w-[min(100%,max(24rem,calc(48dvh*0.8)))] lg:mx-0 lg:max-w-none">
            <PrimaryButton onClick={download}>
              <Download />
              Unduh video (gratis)
            </PrimaryButton>
            <p className="text-center text-sm text-muted-foreground">
              Gratis, tanpa tanda air. Suka hasilnya?{" "}
              <button type="button" onClick={onDonate} className="font-semibold text-primary underline underline-offset-4">
                Anda boleh berdonasi.
              </button>
            </p>
          </Actions>
      </div>

      <Panel open={panel === "music"} onOpenChange={close} title="Ganti musik" description="Pilih lagu latar untuk video Anda.">
        <MusicPanel value={music} onChange={onMusic} />
        <PrimaryButton onClick={() => setPanel(null)}>Selesai</PrimaryButton>
      </Panel>

      <Panel open={panel === "length"} onOpenChange={close} title="Lebih pendek" description="Atur durasi video Anda.">
        <div role="radiogroup" aria-label="Durasi video" className="grid gap-2.5">
          {lengths.map((d) => (
            <Option
              key={d}
              on={d === project.duration}
              onClick={() => {
                onDuration(d);
                setPanel(null);
              }}
              title={formatTime(d)}
              description={`${d === baseDuration ? "Durasi awal · " : d > baseDuration ? "Lebih panjang · " : ""}${(d / project.items.length).toFixed(1).replace(".", ",")} detik per media`}
            />
          ))}
        </div>
      </Panel>

      <Panel open={panel === "title"} onOpenChange={close} title="Ganti judul" description="Judul tampil di awal dan akhir video.">
        <TitlePanel
          value={project.title}
          onSave={(t) => {
            onTitle(t);
            setPanel(null);
          }}
        />
      </Panel>

      <Panel open={panel === "order"} onOpenChange={close} title="Atur foto" description="Ubah urutan atau keluarkan media dari video.">
        <OrderPanel items={project.items} onMove={onMove} onRemove={onRemove} onAddMore={onAddMore} />
        <PrimaryButton onClick={() => setPanel(null)}>Selesai</PrimaryButton>
      </Panel>

      <Panel
        open={progress !== null}
        onOpenChange={() => undefined}
        dismissible={false}
        title="Menyiapkan video Anda"
        description="Biarkan halaman ini tetap terbuka sampai selesai."
      >
        <canvas ref={exportCanvas} className="mx-auto aspect-[4/5] w-40 rounded-2xl bg-black ring-1 ring-border" />
        <div className="grid gap-2">
          <Progress value={Math.round((progress ?? 0) * 100)} aria-label="Kemajuan pembuatan video" />
          <p className="text-center text-sm text-muted-foreground tabular-nums">{Math.round((progress ?? 0) * 100)}%</p>
        </div>
        <SecondaryButton className="h-12" onClick={() => abortRef.current?.abort()}>
          Batalkan
        </SecondaryButton>
      </Panel>
    </div>
  );
}
