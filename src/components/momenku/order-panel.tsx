"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImagePlus, Trash2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shortName, type MediaItem } from "@/lib/media";
import { cn } from "@/lib/utils";
import { SecondaryButton } from "./ui";

function SortableItem({
  item,
  index,
  canRemove,
  onRemove,
}: {
  item: MediaItem;
  index: number;
  canRemove: boolean;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const name = shortName(item.name);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "relative rounded-2xl border bg-popover p-1.5 select-none",
        isDragging && "z-10 border-primary shadow-[0_16px_40px_-12px_rgba(0,0,0,0.9)]",
      )}
    >
      <div
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Seret ${name}, urutan ${index + 1}`}
        className="cursor-grab touch-manipulation rounded-xl [-webkit-touch-callout:none] outline-none focus-visible:ring-3 focus-visible:ring-primary/50 active:cursor-grabbing"
      >
        <span className="relative block aspect-square overflow-hidden rounded-xl bg-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.thumb} alt="" draggable={false} className="size-full object-cover" />
          <span className="accent-fill absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full text-xs font-bold text-primary-foreground tabular-nums">
            {index + 1}
          </span>
          <span className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-black/55 text-white backdrop-blur">
            <GripVertical className="size-3.5" />
          </span>
          {item.kind === "video" && (
            <span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-black/55 text-white backdrop-blur">
              <Video className="size-3.5" aria-label="Video" />
            </span>
          )}
        </span>
        <span className="block truncate px-1 pt-1.5 pb-0.5 text-center text-xs font-medium">{name}</span>
      </div>
      <Button
        variant="secondary"
        size="icon"
        className="absolute top-2.5 right-2.5 size-8 rounded-full bg-black/60 text-white backdrop-blur after:absolute after:-inset-1.5 hover:bg-destructive hover:text-white"
        disabled={!canRemove}
        onClick={() => onRemove(item.id)}
        aria-label={`Keluarkan ${name}`}
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}

export function OrderPanel({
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
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((m) => m.id === active.id);
    const to = items.findIndex((m) => m.id === over.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  };

  const position = (id: string | number) => items.findIndex((m) => m.id === id) + 1;

  return (
    <div className="grid gap-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: {
            draggable: "Tekan spasi untuk mengambil, gunakan tombol panah untuk memindahkan, lalu spasi lagi untuk meletakkan.",
          },
          announcements: {
            onDragStart: ({ active }) => `Mengambil media urutan ${position(active.id)}.`,
            onDragOver: ({ over }) => (over ? `Dipindah ke urutan ${position(over.id)}.` : undefined),
            onDragEnd: ({ over }) => (over ? `Diletakkan di urutan ${position(over.id)}.` : "Dibatalkan."),
            onDragCancel: () => "Pemindahan dibatalkan.",
          },
        }}
      >
        <SortableContext items={items.map((m) => m.id)} strategy={rectSortingStrategy}>
          <ol className="grid grid-cols-3 gap-2">
            {items.map((m, i) => (
              <SortableItem key={m.id} item={m} index={i} canRemove={items.length > 1} onRemove={onRemove} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <SecondaryButton className="h-12" onClick={onAddMore}>
        <ImagePlus />
        Tambah foto atau video
      </SecondaryButton>
    </div>
  );
}
