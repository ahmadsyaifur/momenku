"use client";

import { useState } from "react";
import { CheckCircle2, Download, Heart } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Actions, SecondaryButton, StepHeading } from "./ui";

const AMOUNTS = [5000, 10000, 25000];
const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/qris.png"
            alt="QRIS ARFAMADA DIGITAL"
            width={1200}
            height={1243}
            className="h-auto w-full max-w-[17rem] rounded-3xl md:max-w-xs"
          />
          <p className="rounded-full bg-primary/12 px-3 py-1 text-sm font-semibold text-primary" aria-live="polite">
            {amount > 0 ? rupiah(amount) : "Masukkan nominal"}
          </p>
          <a
            href="/qris.png"
            download="QRIS-ARFAMADA-DIGITAL.png"
            className={cn(buttonVariants({ variant: "outline" }), "h-12 rounded-2xl px-5 text-base font-semibold")}
          >
            <Download />
            Unduh QRIS
          </a>
          <p className="max-w-xs text-center text-sm text-muted-foreground">
            Pindai dengan aplikasi bank atau dompet digital, lalu masukkan nominalnya.
          </p>
        </div>
      </div>

      <Actions className="md:mx-auto md:w-full md:max-w-md">
        <SecondaryButton onClick={onSkip}>Lewati</SecondaryButton>
      </Actions>
    </div>
  );
}
