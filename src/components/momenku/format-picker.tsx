"use client";

import { FORMATS, type FormatId } from "@/lib/styles";
import { cn } from "@/lib/utils";

export function FormatPicker({
  value,
  onChange,
  className,
}: {
  value: FormatId;
  onChange: (id: FormatId) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <p id="format-label" className="mb-2.5 text-sm font-semibold">
        Dimensi video
      </p>
      <div role="radiogroup" aria-labelledby="format-label" className="grid grid-cols-3 gap-2.5">
        {FORMATS.map((f) => {
          const on = f.id === value;
          const scale = 26 / Math.max(f.width, f.height);
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${f.name} ${f.ratio}, ${f.hint}`}
              onClick={() => onChange(f.id)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-2xl border bg-card/60 px-2 py-3 text-center outline-none transition hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-primary/50",
                on && "border-primary bg-primary/12 shadow-[0_0_0_1px_var(--primary)]",
              )}
            >
              <span className="grid h-7 place-items-center">
                <span
                  className={cn("rounded-[4px] border-2", on ? "border-primary bg-primary/25" : "border-muted-foreground/70")}
                  style={{ width: f.width * scale, height: f.height * scale }}
                />
              </span>
              <span className={cn("text-sm font-semibold", on && "text-primary")}>{f.name}</span>
              <span className="-mt-1 text-xs text-muted-foreground">{f.id === "landscape" ? "Layar lebar" : f.ratio}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
