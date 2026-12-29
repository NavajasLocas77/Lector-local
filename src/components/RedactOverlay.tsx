"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import type { PdfAnnotation } from "@/lib/types";

interface RedactOverlayProps {
  pageNumber: number;
  active: boolean;
  redactions: Extract<PdfAnnotation, { kind: "redact" }>[];
  onAdd: (rect: { pageNumber: number; x: number; y: number; w: number; h: number }) => void;
  onRemove: (id: string) => void;
}

export function RedactOverlay({
  pageNumber,
  active,
  redactions,
  onAdd,
  onRemove,
}: RedactOverlayProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const pageItems = redactions.filter((r) => r.pageNumber === pageNumber);
  if (!active && pageItems.length === 0) return null;

  const getNorm = (e: React.PointerEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  return (
    <div
      ref={ref}
      onPointerDown={(e) => {
        if (!active) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = getNorm(e);
        startRef.current = pt;
        setDraft({ x: pt.x, y: pt.y, w: 0, h: 0 });
      }}
      onPointerMove={(e) => {
        if (!active || !startRef.current) return;
        const pt = getNorm(e);
        setDraft({
          x: Math.min(startRef.current.x, pt.x),
          y: Math.min(startRef.current.y, pt.y),
          w: Math.abs(pt.x - startRef.current.x),
          h: Math.abs(pt.y - startRef.current.y),
        });
      }}
      onPointerUp={() => {
        if (!active || !startRef.current || !draft) return;
        startRef.current = null;
        if (draft.w > 0.01 && draft.h > 0.01) {
          onAdd({ pageNumber, ...draft });
        }
        setDraft(null);
      }}
      className={`absolute inset-0 z-20 ${
        active ? "cursor-crosshair touch-none pointer-events-auto" : "pointer-events-none"
      }`}
    >
      {pageItems.map((item) => (
        <div
          key={item.id}
          style={{
            left: `${item.x * 100}%`,
            top: `${item.y * 100}%`,
            width: `${item.w * 100}%`,
            height: `${item.h * 100}%`,
          }}
          title="Censura permanente (se aplicará al exportar el PDF)"
          className="group absolute bg-black pointer-events-auto ring-1 ring-red-500/70"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(item.id);
            }}
            aria-label="Quitar censura"
            className="opacity-0 group-hover:opacity-100 absolute -top-2.5 -right-2.5 h-5 w-5 rounded-full bg-red-600 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}

      {draft && draft.w > 0.003 && (
        <div
          style={{
            left: `${draft.x * 100}%`,
            top: `${draft.y * 100}%`,
            width: `${draft.w * 100}%`,
            height: `${draft.h * 100}%`,
          }}
          className="absolute bg-black/85 ring-1 ring-red-500"
        />
      )}
    </div>
  );
}
