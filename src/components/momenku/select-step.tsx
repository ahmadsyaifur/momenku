"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowRight, Check, ImagePlus, Loader2, Video } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatTime, shortName, type MediaItem } from "@/lib/media";
import { cn } from "@/lib/utils";
import { Actions, PrimaryButton, SecondaryButton, StepHeading } from "./ui";

export function SelectStep({
  library,
  selected,
  onToggle,
  onAdd,
  onClearSamples,
  importing,
  error,
  onNext,
}: {
  library: MediaItem[];
  selected: string[];
  onToggle: (id: string) => void;
  onAdd: (files: File[]) => void;
  onClearSamples: () => void;
  importing: number;
  error: string | null;
  onNext: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const hasSamples = library.some((m) => m.sample);
  const count = selected.length;

  return (
    <div
      className="flex flex-1 flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        onAdd(Array.from(e.dataTransfer.files));
      }}
    >
      <StepHeading title="Pilih foto dan video">Ketuk yang ingin dimasukkan.</StepHeading>

      {hasSamples && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border bg-card/60 px-4 py-2.5 text-sm text-muted-foreground">
          <span>Ini contoh media. Tambahkan foto dan video Anda sendiri.</span>
          <Button variant="ghost" className="h-10 shrink-0 text-primary" onClick={onClearSamples}>
            Hapus contoh
          </Button>
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="mb-4 rounded-2xl p-3">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {library.length === 0 && importing === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-primary/30 bg-card/40 px-6 py-14 text-center transition hover:border-primary/60",
            dragging && "border-primary bg-primary/10",
          )}
        >
          <span className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
            <ImagePlus className="size-8" />
          </span>
          <span className="text-lg font-semibold">Belum ada foto atau video</span>
          <span className="max-w-xs text-sm text-muted-foreground">
            Pilih kenangan dari galeri Anda. Semua diproses di perangkat ini dan tidak diunggah ke mana pun.
          </span>
        </button>
      ) : (
        <ul
          className={cn(
            "grid grid-cols-3 gap-2.5 rounded-3xl sm:grid-cols-4 md:gap-3.5 lg:grid-cols-5 xl:grid-cols-6",
            dragging && "ring-4 ring-primary/50 ring-offset-4 ring-offset-background",
          )}
        >
          {library.map((m) => {
            const order = selected.indexOf(m.id);
            const on = order >= 0;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${m.kind === "video" ? "Video" : "Foto"} ${shortName(m.name)}`}
                  onClick={() => onToggle(m.id)}
                  className={cn(
                    "relative block aspect-square w-full overflow-hidden rounded-2xl bg-card outline-none transition focus-visible:ring-4 focus-visible:ring-primary/60 active:scale-[0.97]",
                    on ? "ring-2 ring-primary" : "ring-1 ring-border",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.thumb}
                    alt=""
                    className={cn("size-full object-cover transition duration-300", on ? "scale-105" : "opacity-55 grayscale-[40%]")}
                    draggable={false}
                  />
                  <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
                  {m.kind === "video" && (
                    <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[0.7rem] font-medium text-white backdrop-blur">
                      <Video className="size-3" />
                      {formatTime(m.duration ?? 0)}
                    </span>
                  )}
                  <span
                    className={cn(
                      "absolute right-2 bottom-2 grid size-7 place-items-center rounded-full text-xs font-bold transition",
                      on ? "accent-fill text-primary-foreground" : "border-2 border-white/80 bg-black/25",
                    )}
                  >
                    {on && <Check className="size-4" strokeWidth={3} />}
                  </span>
                </button>
              </li>
            );
          })}
          {Array.from({ length: importing }, (_, i) => (
            <li key={`loading-${i}`} className="grid aspect-square place-items-center rounded-2xl bg-card ring-1 ring-border">
              <Loader2 className="size-6 animate-spin text-primary" aria-label="Memuat media" />
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-base font-semibold" aria-live="polite">
        {count === 0 ? (
          <span className="font-normal text-muted-foreground">Pilih minimal satu foto atau video untuk lanjut.</span>
        ) : (
          `${count} foto dan video dipilih`
        )}
      </p>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        hidden
        onChange={(e) => {
          onAdd(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <Actions className="md:grid md:grid-cols-2">
        <SecondaryButton onClick={() => inputRef.current?.click()} disabled={importing > 0}>
          {importing > 0 ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          <span className="md:hidden">Tambah dari HP</span>
          <span className="hidden md:inline lg:hidden">Tambah dari galeri</span>
          <span className="hidden lg:inline">Tambah dari komputer</span>
        </SecondaryButton>
        <PrimaryButton onClick={onNext} disabled={count === 0 || importing > 0}>
          Lanjut
          <ArrowRight />
        </PrimaryButton>
      </Actions>
    </div>
  );
}
