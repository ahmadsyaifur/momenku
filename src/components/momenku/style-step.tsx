"use client";

import { useMemo, useState } from "react";
import { Check, Play, Sparkles } from "lucide-react";
import type { MediaItem } from "@/lib/media";
import type { MusicChoice } from "@/lib/music";
import type { Project } from "@/lib/renderer";
import { defaultCaptions, getFormat, STYLES, type FormatId, type StyleId, type VideoStyle } from "@/lib/styles";
import { FormatPicker } from "./format-picker";
import { cn } from "@/lib/utils";
import { Player } from "./player";
import { Actions, Panel, PrimaryButton, StepHeading } from "./ui";

const PREVIEW_FILTER: Record<StyleId, string> = {
  ceria: "saturate(1.35) brightness(1.08)",
  syahdu: "saturate(0.7) brightness(1.08) contrast(0.9)",
  nostalgia: "sepia(0.65) saturate(1.1) contrast(0.95)",
  konser: "saturate(1.5) contrast(1.2) brightness(0.8) hue-rotate(40deg)",
  ultah: "saturate(1.4) brightness(1.1) hue-rotate(-15deg)",
  nikah: "saturate(0.8) brightness(1.12) contrast(0.9) sepia(0.15)",
  sinema: "contrast(1.25) saturate(0.85) brightness(0.85) hue-rotate(-10deg)",
};

function StylePreview({ style, items, format }: { style: VideoStyle; items: MediaItem[]; format: FormatId }) {
  const preview = useMemo<Project>(() => {
    const list = items.slice(0, 4);
    return { items: list, style, format: getFormat(format), captions: defaultCaptions(style), duration: list.length * 4 + (style.id === "ceria" ? 3 : style.id === "sinema" || style.id === "nikah" ? 6 : 0) };
  }, [items, style, format]);
  const music = useMemo<MusicChoice>(() => ({ kind: "track", id: style.music }), [style]);
  const f = preview.format;
  return (
    <div style={{ "--ratio": f.width / f.height } as React.CSSProperties}>
      <Player project={preview} music={music} autoPlay frameClassName="max-w-[min(100%,calc(50dvh*var(--ratio)))]" />
    </div>
  );
}

export function StyleStep({
  items,
  value,
  onChange,
  onCreate,
  format,
  onFormat,
}: {
  format: FormatId;
  onFormat: (id: FormatId) => void;
  items: MediaItem[];
  value: StyleId;
  onChange: (id: StyleId) => void;
  onCreate: () => void;
}) {
  const [previewing, setPreviewing] = useState<VideoStyle | null>(null);

  return (
    <div className="flex flex-1 flex-col">
      <StepHeading title="Pilih gaya video">Ketuk tombol putar untuk melihat contohnya.</StepHeading>
      <div className="grid gap-5 md:grid-cols-3 md:gap-4 lg:gap-5">
      <div role="radiogroup" aria-label="Gaya video" className="grid grid-cols-2 gap-3 md:contents">
        {STYLES.map((style, i) => {
          const on = style.id === value;
          const cover = items[(i + Math.floor(i / items.length)) % items.length] ?? items[0];
          const wide = i === STYLES.length - 1 && STYLES.length % 2 === 1;
          return (
            <div
              key={style.id}
              className={cn(
                "glass relative flex gap-2 rounded-3xl border p-2 transition md:gap-3 md:p-3",
                wide ? "col-span-2 items-center md:col-span-1 md:flex-col md:items-stretch" : "flex-col",
                on ? "border-primary bg-primary/8 shadow-[0_0_0_1px_var(--primary),0_20px_50px_-25px_var(--primary)]" : "hover:border-primary/30",
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={`${style.name}. ${style.description}`}
                onClick={() => onChange(style.id)}
                className="absolute inset-0 rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-primary/50"
              />
              <button
                type="button"
                onClick={() => {
                  onChange(style.id);
                  setPreviewing(style);
                }}
                aria-label={`Putar contoh ${style.name}`}
                className={cn("group relative z-10 shrink-0", wide ? "aspect-video w-[calc(50%-0.6rem)] md:aspect-[16/10] md:w-full lg:aspect-[16/9]" : "aspect-[16/10] w-full lg:aspect-[16/9]", "overflow-hidden rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-primary/60")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cover.thumb}
                  alt=""
                  style={{ filter: PREVIEW_FILTER[style.id] }}
                  className="size-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute inset-0 opacity-30 mix-blend-soft-light" style={{ background: style.accent }} />
                {(style.id === "sinema" || style.id === "nikah") && (
                  <>
                    <span className="absolute inset-x-0 top-0 h-[12%] bg-black" />
                    <span className="absolute inset-x-0 bottom-0 h-[12%] bg-black" />
                  </>
                )}
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-10 place-items-center rounded-full bg-black/45 md:size-11 text-white ring-1 ring-white/30 backdrop-blur-md">
                    <Play className="ml-0.5 size-5 fill-current" />
                  </span>
                </span>
              </button>
              <div className="pointer-events-none min-w-0 flex-1 px-1 pb-1">
                <div className="flex items-center gap-2">
                  <span className="text-base leading-tight font-semibold md:text-xl">{style.name}</span>
                  {on && (
                    <span className="accent-fill grid size-5 shrink-0 place-items-center rounded-full text-primary-foreground">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground md:text-[0.95rem]">{style.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      <FormatPicker value={format} onChange={onFormat} compact className="md:col-span-2 md:self-center md:rounded-3xl md:border md:bg-card/40 md:p-5" />
      </div>

      <Actions className="md:mx-auto md:mt-6 md:w-full md:max-w-md">
        <PrimaryButton onClick={onCreate}>
          <Sparkles />
          Buat video saya
        </PrimaryButton>
      </Actions>

      <Panel
        open={previewing !== null}
        onOpenChange={(o) => !o && setPreviewing(null)}
        title={previewing?.name ?? "Contoh gaya"}
        description={previewing?.description}
      >
        {previewing && (
          <>
            <StylePreview style={previewing} items={items} format={format} />
            <PrimaryButton onClick={() => setPreviewing(null)}>Pakai gaya ini</PrimaryButton>
          </>
        )}
      </Panel>
    </div>
  );
}
