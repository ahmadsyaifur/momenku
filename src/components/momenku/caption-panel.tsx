"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CAPTION_PARTS, hasCaption, type Caption, type CaptionPart, type Captions } from "@/lib/styles";
import { cn } from "@/lib/utils";
import { PrimaryButton } from "./ui";

const LINES: { key: keyof Caption; label: string; max: number; placeholder: Record<CaptionPart, string> }[] = [
  {
    key: "top",
    label: "Baris 1 · teks kecil",
    max: 60,
    placeholder: { start: "Contoh: Kenangan kita", middle: "Contoh: Hari kedua", end: "Contoh: Terima kasih" },
  },
  {
    key: "main",
    label: "Baris 2 · teks besar (utama)",
    max: 48,
    placeholder: { start: "Contoh: Liburan Keluarga", middle: "Contoh: Pantai Kuta", end: "Contoh: Sampai jumpa lagi" },
  },
  {
    key: "bottom",
    label: "Baris 3 · teks kecil",
    max: 60,
    placeholder: { start: "Contoh: Bali, Desember 2026", middle: "Contoh: Menikmati senja", end: "Contoh: Keluarga Besar" },
  },
];

export function CaptionPanel({
  value,
  part,
  onPart,
  onSave,
}: {
  value: Captions;
  part: CaptionPart;
  onPart: (p: CaptionPart) => void;
  onSave: (c: Captions) => void;
}) {
  const [draft, setDraft] = useState<Captions>(value);

  const update = (p: CaptionPart, key: keyof Caption, text: string) =>
    setDraft((d) => ({ ...d, [p]: { ...d[p], [key]: text } }));

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const clean = (c: Caption): Caption => ({ top: c.top.trim(), main: c.main.trim(), bottom: c.bottom.trim() });
        onSave({ start: clean(draft.start), middle: clean(draft.middle), end: clean(draft.end) });
      }}
    >
      <Tabs value={part} onValueChange={(v) => onPart(v as CaptionPart)} className="gap-4">
        <TabsList className="w-full rounded-2xl p-1 group-data-horizontal/tabs:h-13" aria-label="Bagian video">
          {CAPTION_PARTS.map((p) => (
            <TabsTrigger
              key={p.id}
              value={p.id}
              className="rounded-xl text-[0.95rem] font-semibold dark:data-active:border-transparent dark:data-active:bg-[oklch(0.55_0.19_258)] dark:data-active:text-white"
            >
              {p.label}
              {hasCaption(draft[p.id]) && <span className="size-1.5 rounded-full bg-current" aria-label="terisi" />}
            </TabsTrigger>
          ))}
        </TabsList>
        {CAPTION_PARTS.map((p) => (
          <TabsContent key={p.id} value={p.id} className="grid gap-3">
            {LINES.map((line) => {
              const id = `caption-${p.id}-${line.key}`;
              const main = line.key === "main";
              return (
                <div key={line.key} className="grid gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={id} className={cn(main && "text-primary")}>
                      {line.label}
                    </Label>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {draft[p.id][line.key].length}/{line.max}
                    </span>
                  </div>
                  <Input
                    id={id}
                    value={draft[p.id][line.key]}
                    maxLength={line.max}
                    placeholder={line.placeholder[p.id]}
                    onChange={(e) => update(p.id, line.key, e.target.value)}
                    className={cn("rounded-2xl px-4", main ? "h-14 font-heading text-xl md:text-xl" : "h-12")}
                  />
                </div>
              );
            })}
          </TabsContent>
        ))}
      </Tabs>
      <p className="text-xs text-muted-foreground">Biarkan kosong jika bagian ini tidak perlu teks.</p>
      <PrimaryButton type="submit">Simpan teks</PrimaryButton>
    </form>
  );
}
