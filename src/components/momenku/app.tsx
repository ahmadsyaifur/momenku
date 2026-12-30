"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Play, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveBlob, type ExportResult } from "@/lib/export";
import { importFile, MAX_FILE_MB, MAX_MEDIA, SAMPLE_MEDIA, type MediaItem } from "@/lib/media";
import { loadMusic, type MusicChoice } from "@/lib/music";
import { Renderer, type Project } from "@/lib/renderer";
import { defaultCaptions, defaultDuration, getFormat, getStyle, type Captions, type FormatId, type StyleId } from "@/lib/styles";
import { cn } from "@/lib/utils";
import { DonationStep } from "./donation-step";
import { EditStep } from "./edit-step";
import { SelectStep } from "./select-step";
import { StyleStep } from "./style-step";

type Step = "select" | "style" | "building" | "edit" | "donate";

const STEPS: { id: Step; label: string; hint: string }[] = [
  { id: "select", label: "Pilih media", hint: "Foto dan video" },
  { id: "style", label: "Pilih gaya", hint: "Suasana dan musik" },
  { id: "edit", label: "Edit video", hint: "Sesuaikan dan unduh" },
];

const stepIndex = (s: Step) => (s === "select" ? 0 : s === "style" || s === "building" ? 1 : 2);

function Building({ project, music, onDone }: { project: Project; music: MusicChoice; onDone: () => void }) {
  const [done, setDone] = useState(0);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    let alive = true;
    const r = new Renderer(project);
    const minimum = new Promise((res) => setTimeout(res, 1400));
    Promise.all([r.load((d) => alive && setDone(d)).catch(() => undefined), loadMusic(music).catch(() => null), minimum]).then(
      () => {
        r.dispose();
        if (alive) doneRef.current();
      },
    );
    return () => {
      alive = false;
    };
  }, [project, music]);

  const pct = Math.round((done / project.items.length) * 100);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-16 text-center" role="status">
      <div className="relative grid size-28 place-items-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-primary/15 border-t-primary" />
        <Play className="ml-1 size-9 fill-primary text-primary" />
      </div>
      <div>
        <h1 className="font-heading text-2xl font-semibold">Menyusun video Anda…</h1>
        <p className="mt-2 text-muted-foreground">
          Gaya {project.style.name} · {pct}%
        </p>
      </div>
    </div>
  );
}

export function MomenkuApp() {
  const [step, setStep] = useState<Step>("select");
  const [library, setLibrary] = useState<MediaItem[]>(SAMPLE_MEDIA);
  const [selected, setSelected] = useState<string[]>(SAMPLE_MEDIA.map((m) => m.id));
  const [styleId, setStyleId] = useState<StyleId>("ceria");
  const [captions, setCaptions] = useState<Captions>(() => defaultCaptions(getStyle("ceria")));
  const [captionsEdited, setCaptionsEdited] = useState(false);
  const [formatId, setFormatId] = useState<FormatId>("vertical");
  const [music, setMusic] = useState<MusicChoice>({ kind: "track", id: getStyle("ceria").music });
  const [duration, setDuration] = useState(45);
  const [baseDuration, setBaseDuration] = useState(45);
  const [importing, setImporting] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; filename: string } | null>(null);
  const [justDownloaded, setJustDownloaded] = useState(false);
  const [returnToEdit, setReturnToEdit] = useState(false);

  const style = getStyle(styleId);
  const items = useMemo(
    () => selected.map((id) => library.find((m) => m.id === id)).filter((m): m is MediaItem => !!m),
    [selected, library],
  );
  const format = getFormat(formatId);
  const project = useMemo<Project>(
    () => ({ items, style, format, captions, duration }),
    [items, style, format, captions, duration],
  );

  const trail = useRef<Step[]>(["select"]);

  const go = useCallback((next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
    if (next === "building") return;
    const stack = trail.current;
    const at = stack.lastIndexOf(next);
    if (at >= 0 && at < stack.length - 1) {
      const back = stack.length - 1 - at;
      trail.current = stack.slice(0, at + 1);
      window.history.go(-back);
      return;
    }
    if (at === stack.length - 1) return;
    trail.current = [...stack, next];
    window.history.pushState({ step: next, depth: stack.length }, "");
  }, []);

  const hasItems = items.length > 0;
  useEffect(() => {
    window.history.replaceState({ step: "select", depth: 0 }, "");
  }, []);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const s = (e.state?.step as Step | undefined) ?? "select";
      const depth = (e.state?.depth as number | undefined) ?? 0;
      const stack = trail.current.slice(0, depth);
      stack[depth] = s;
      trail.current = stack;
      if (s !== "select") setReturnToEdit(false);
      setStep(hasItems ? s : "select");
      setJustDownloaded(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [hasItems]);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    setImportError(null);
    const own = library.filter((m) => !m.sample).length;
    const room = MAX_MEDIA - own;
    const accepted = files.slice(0, Math.max(0, room));
    const problems: string[] = [];
    if (files.length > accepted.length) problems.push(`Maksimal ${MAX_MEDIA} media. Sebagian file dilewati.`);
    if (!accepted.length) return setImportError(problems[0]);

    setImporting(accepted.length);
    const added: MediaItem[] = [];
    let failed = 0;
    let tooLarge = 0;
    for (const file of accepted) {
      try {
        added.push(await importFile(file));
      } catch (e) {
        if (e instanceof Error && e.message === "too-large") tooLarge++;
        else failed++;
      }
      setImporting((n) => n - 1);
    }
    setImporting(0);
    if (failed) problems.push(`${failed} file tidak bisa dibuka. Gunakan JPG, PNG, MP4, atau MOV.`);
    if (tooLarge) problems.push(`${tooLarge} file melebihi ${MAX_FILE_MB} MB.`);
    if (problems.length) setImportError(problems.join(" "));
    if (!added.length) return;

    const ids = added.map((m) => m.id);
    const firstOwn = own === 0;
    setLibrary((lib) => [...added, ...(firstOwn ? lib.filter((m) => !m.sample) : lib)]);
    setSelected((sel) => {
      const kept = firstOwn ? [] : sel;
      return [...kept, ...ids].slice(0, MAX_MEDIA);
    });
  };

  const toggle = (id: string) => {
    setImportError(null);
    if (selected.includes(id)) setSelected(selected.filter((s) => s !== id));
    else if (selected.length >= MAX_MEDIA) setImportError(`Maksimal ${MAX_MEDIA} media dalam satu video.`);
    else setSelected([...selected, id]);
  };

  const chooseStyle = (id: StyleId) => {
    if (id === styleId) return;
    const next = getStyle(id);
    setStyleId(id);
    setMusic({ kind: "track", id: next.music });
    if (!captionsEdited) setCaptions(defaultCaptions(next));
  };

  const create = () => {
    const d = defaultDuration(items.length, style);
    setBaseDuration(d);
    setDuration(d);
    go("building");
  };

  const onExported = (r: ExportResult) => {
    const url = URL.createObjectURL(r.blob);
    setResult({ url, filename: r.filename });
    saveBlob(url, r.filename);
    setJustDownloaded(true);
    go("donate");
  };

  const back = () => {
    if (step === "style") go("select");
    else if (step === "edit") go("style");
    else if (step === "donate") {
      setJustDownloaded(false);
      go("edit");
    }
  };

  const index = stepIndex(step);
  const canBack = step === "style" || step === "edit" || step === "donate";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 lg:gap-10 lg:px-10 lg:py-10">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="glass sticky top-10 flex flex-col gap-8 rounded-3xl border p-6">
          <div className="flex items-center gap-3">
            <span className="accent-fill grid size-10 place-items-center rounded-xl text-primary-foreground">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
            <span className="font-heading text-2xl font-semibold">Momenku</span>
          </div>
          <ol className="grid gap-2">
            {STEPS.map((s, i) => {
              const reachable = i < index && step !== "building";
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!reachable}
                    onClick={() => go(s.id)}
                    aria-current={i === index ? "step" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition",
                      i === index && "bg-primary/10",
                      reachable && "hover:bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold",
                        i <= index ? "accent-fill text-primary-foreground" : "border text-muted-foreground",
                      )}
                    >
                      {i < index ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                    </span>
                    <span>
                      <span className={cn("block text-sm font-semibold", i > index && "text-muted-foreground")}>{s.label}</span>
                      <span className="block text-xs text-muted-foreground">{s.hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-primary" />
            Foto dan video Anda diproses langsung di browser ini dan tidak pernah diunggah.
          </p>
        </div>
      </aside>

      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-1 flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] md:max-w-4xl md:px-8 md:pt-10 lg:mx-0 lg:min-h-0 lg:max-w-none lg:px-0 lg:pt-2">
        <header className="mb-5 flex items-center gap-3 md:mb-7">
          {canBack && (
            <Button variant="secondary" size="icon" className="size-11 rounded-full" onClick={back} aria-label="Kembali">
              <ArrowLeft className="size-5" />
            </Button>
          )}
          <div className="flex-1">
            <p className="text-sm font-semibold tracking-wide text-primary">
              {step === "donate" ? "Momenku · Terima kasih" : `Momenku · Langkah ${index + 1} dari 3`}
            </p>
            {step !== "donate" && (
              <div className="mt-2 flex gap-1.5 lg:hidden" aria-hidden>
                {STEPS.map((s, i) => (
                  <span key={s.id} className={cn("h-1 flex-1 rounded-full transition-colors", i <= index ? "bg-primary" : "bg-muted")} />
                ))}
              </div>
            )}
          </div>
        </header>

        <div key={step} className="flex flex-1 animate-in flex-col duration-300 fade-in slide-in-from-bottom-2">
          {step === "select" && (
            <SelectStep
              library={library}
              selected={selected}
              onToggle={toggle}
              onAdd={addFiles}
              onClearSamples={() => {
                setLibrary((lib) => lib.filter((m) => !m.sample));
                setSelected((sel) => sel.filter((id) => !id.startsWith("s-")));
              }}
              importing={importing}
              error={importError}
              onNext={() => {
                if (returnToEdit) {
                  setReturnToEdit(false);
                  go("edit");
                } else go("style");
              }}
            />
          )}
          {step === "style" && <StyleStep items={items} value={styleId} onChange={chooseStyle} onCreate={create} format={formatId} onFormat={setFormatId} />}
          {step === "building" && <Building project={project} music={music} onDone={() => go("edit")} />}
          {step === "edit" && (
            <EditStep
              project={project}
              music={music}
              baseDuration={baseDuration}
              onMusic={setMusic}
              onDuration={setDuration}
              onCaptions={(c) => {
                setCaptions(c);
                setCaptionsEdited(true);
              }}
              onFormat={setFormatId}
              onMove={(from, to) =>
                setSelected((sel) => {
                  const next = [...sel];
                  const [m] = next.splice(from, 1);
                  next.splice(to, 0, m);
                  return next;
                })
              }
              onRemove={(id) => setSelected((sel) => sel.filter((s) => s !== id))}
              onAddMore={() => {
                setReturnToEdit(true);
                go("select");
              }}
              onExported={onExported}
              onDonate={() => {
                setJustDownloaded(false);
                go("donate");
              }}
            />
          )}
          {step === "donate" && (
            <DonationStep
              downloaded={justDownloaded && !!result}
              onRedownload={() => result && saveBlob(result.url, result.filename)}
              onSkip={() => {
                setJustDownloaded(false);
                go("edit");
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}
