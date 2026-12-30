"use client";

import { useState } from "react";
import { CheckCircle2, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Actions, SecondaryButton, StepHeading } from "./ui";

const AMOUNTS = [5000, 10000, 25000];
const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

function SampleQr() {
  // A decorative pattern only; it encodes nothing.
  const cells: [number, number][] = [];
  let seed = 7;
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      seed = (seed * 16807) % 2147483647;
      if (!corner && seed % 2) cells.push([x, y]);
    }
  }
  return (
    <svg viewBox="0 0 21 21" className="absolute inset-4 size-[calc(100%-2rem)] opacity-[0.09]" aria-hidden>
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
      ))}
      {[
        [0, 0],
        [14, 0],
        [0, 14],
      ].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <rect x={x + 0.5} y={y + 0.5} width={6} height={6} fill="none" stroke="currentColor" />
          <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}

export function DonationStep({
  downloaded,
  onRedownload,
  onSkip,
}: {
  downloaded: boolean;
  onRedownload: () => void;
  onSkip: () => void;
}) {
  const [choice, setChoice] = useState<number | "custom">(10000);
  const [custom, setCustom] = useState("");
  const customValue = Number(custom.replace(/\D/g, ""));
  const amount = choice === "custom" ? customValue : choice;

  return (
    <div className="flex flex-1 flex-col">
      {downloaded && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm">
          <CheckCircle2 className="size-5 shrink-0 text-emerald-300" />
          <span className="flex-1">Video Anda sudah diunduh.</span>
          <Button variant="ghost" className="h-10 text-emerald-200" onClick={onRedownload}>
            Unduh lagi
          </Button>
        </div>
      )}
      <div className="grid gap-6 md:grid-cols-2 md:items-start md:gap-10">
        <div>
          <span className="mb-4 hidden size-12 place-items-center rounded-2xl bg-primary/10 text-primary md:grid">
            <Heart className="size-6" />
          </span>
          <StepHeading title="Dukung Momenku">
            Video Anda tetap gratis. Donasi seikhlasnya membantu aplikasi ini terus jalan.
          </StepHeading>
          <div role="radiogroup" aria-label="Nominal donasi" className="grid grid-cols-2 gap-3">
            {[...AMOUNTS, "custom" as const].map((a) => {
              const on = choice === a;
              return (
                <Button
                  key={a}
                  role="radio"
                  aria-checked={on}
                  variant="outline"
                  onClick={() => setChoice(a)}
                  className={cn(
                    "h-14 rounded-2xl text-base font-semibold",
                    on
                      ? "accent-fill border-transparent text-primary-foreground hover:text-primary-foreground dark:border-transparent dark:hover:bg-primary"
                      : "text-primary hover:text-primary dark:border-primary/35 dark:bg-primary/5 dark:hover:bg-primary/12",
                  )}
                >
                  {a === "custom" ? "Bebas" : rupiah(a)}
                </Button>
              );
            })}
          </div>
          {choice === "custom" && (
            <div className="mt-4 grid gap-2">
              <Label htmlFor="custom-amount">Nominal donasi (Rp)</Label>
              <Input
                id="custom-amount"
                inputMode="numeric"
                autoFocus
                placeholder="Contoh: 15.000"
                value={customValue ? customValue.toLocaleString("id-ID") : ""}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 9))}
                className="h-14 rounded-2xl px-4 text-lg md:text-lg"
              />
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-4 md:pt-4">
          <div className="relative grid aspect-square w-full max-w-[17rem] place-items-center rounded-3xl border-2 border-dashed border-primary/35 bg-card/70 p-4 text-center md:max-w-xs">
            <SampleQr />
            <div className="relative">
              <p className="text-3xl font-bold tracking-wide">QRIS</p>
              <p className="mt-1 text-sm text-muted-foreground">contoh, bukan kode asli</p>
              <p className="mt-4 inline-block rounded-full bg-primary/12 px-3 py-1 text-sm font-semibold text-primary" aria-live="polite">
                {amount > 0 ? rupiah(amount) : "Masukkan nominal"}
              </p>
            </div>
          </div>
          <p className="max-w-xs text-center text-sm text-muted-foreground">
            Pindai dengan aplikasi bank atau dompet digital.
          </p>
        </div>
      </div>

      <Actions className="md:mx-auto md:w-full md:max-w-md">
        <SecondaryButton onClick={onSkip}>Lewati</SecondaryButton>
      </Actions>
    </div>
  );
}
