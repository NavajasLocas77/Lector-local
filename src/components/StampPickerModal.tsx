"use client";

import { useEffect, useMemo } from "react";
import { Info, Stamp, X } from "lucide-react";

export interface StampPickerModalProps {
  open: boolean;
  onClose: () => void;
  onPickStamp: (stampDataUrl: string, label: string) => void;
}

interface StampDefinition {
  id: string;
  label: string;
  strokeColor: string;
  tintColor: string;
}

const STAMP_DEFINITIONS: StampDefinition[] = [
  {
    id: "aprobado",
    label: "APROBADO",
    strokeColor: "#15803d",
    tintColor: "rgba(21, 128, 61, 0.08)",
  },
  {
    id: "revisado",
    label: "REVISADO",
    strokeColor: "#3730a3",
    tintColor: "rgba(55, 48, 163, 0.08)",
  },
  {
    id: "borrador",
    label: "BORRADOR",
    strokeColor: "#4b5563",
    tintColor: "rgba(75, 85, 99, 0.08)",
  },
  {
    id: "entregado",
    label: "ENTREGADO",
    strokeColor: "#0f766e",
    tintColor: "rgba(15, 118, 110, 0.08)",
  },
  {
    id: "pendiente",
    label: "PENDIENTE",
    strokeColor: "#b45309",
    tintColor: "rgba(180, 83, 9, 0.08)",
  },
  {
    id: "confidencial",
    label: "CONFIDENCIAL",
    strokeColor: "#b91c1c",
    tintColor: "rgba(185, 28, 28, 0.08)",
  },
];

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fill();
}

function generateStampPngDataUrl(stamp: StampDefinition): string {
  if (typeof document === "undefined") return "";

  const width = 440;
  const height = 152;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, width, height);

  // Subtle translucent fill inside outer border
  drawRoundedRectPath(ctx, 8, 8, width - 16, height - 16, 16);
  ctx.fillStyle = stamp.tintColor;
  ctx.fill();

  // Outer thick vector frame
  ctx.lineWidth = 6;
  ctx.strokeStyle = stamp.strokeColor;
  ctx.stroke();

  // Inner crisp vector frame
  drawRoundedRectPath(ctx, 18, 18, width - 36, height - 36, 10);
  ctx.lineWidth = 2;
  ctx.strokeStyle = stamp.strokeColor;
  ctx.stroke();

  // Side decorative stars
  ctx.fillStyle = stamp.strokeColor;
  drawStar(ctx, 44, height / 2, 7.5, 3.3);
  drawStar(ctx, width - 44, height / 2, 7.5, 3.3);

  // Main stamp label fitted comfortably between stars
  ctx.fillStyle = stamp.strokeColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let fontSize = 38;
  const maxTextWidth = width - 124;
  ctx.font = `800 ${fontSize}px "Red Hat Display", "Segoe UI", Arial, sans-serif`;
  while (ctx.measureText(stamp.label).width > maxTextWidth && fontSize > 22) {
    fontSize -= 2;
    ctx.font = `800 ${fontSize}px "Red Hat Display", "Segoe UI", Arial, sans-serif`;
  }

  ctx.fillText(stamp.label, width / 2, height / 2 + 2);

  return canvas.toDataURL("image/png");
}

export function StampPickerModal({
  open,
  onClose,
  onPickStamp,
}: StampPickerModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const generatedStamps = useMemo(() => {
    if (!open) return [];
    return STAMP_DEFINITIONS.map((def) => ({
      ...def,
      dataUrl: generateStampPngDataUrl(def),
    }));
  }, [open]);

  if (!open) return null;

  const handleSelectStamp = (stamp: StampDefinition & { dataUrl: string }) => {
    const pngDataUrl = stamp.dataUrl || generateStampPngDataUrl(stamp);
    if (!pngDataUrl) return;
    onPickStamp(pngDataUrl, stamp.label);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--theme-backdrop)]"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="stamp-picker-modal-title"
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="stamp-picker-modal-title"
              className="font-display text-xl font-semibold leading-tight text-on-surface"
            >
              Sellos rápidos
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Elige un sello para insertarlo con fondo transparente en la página actual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="motion-state inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {generatedStamps.map((stamp) => (
              <button
                key={stamp.id}
                type="button"
                onClick={() => handleSelectStamp(stamp)}
                aria-label={`Insertar sello ${stamp.label}`}
                className="motion-state group flex flex-col items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-3.5 hover:border-primary hover:bg-surface-container focus:border-primary focus:outline-none cursor-pointer"
              >
                <div className="flex h-16 w-full items-center justify-center rounded-lg bg-surface-container-lowest px-3 py-2 border border-outline-variant/60">
                  {stamp.dataUrl ? (
                    <img
                      src={stamp.dataUrl}
                      alt={`Sello ${stamp.label}`}
                      className="max-h-12 w-auto object-contain transition-transform duration-150 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <span
                      className="font-display text-sm font-bold tracking-wider"
                      style={{ color: stamp.strokeColor }}
                    >
                      {stamp.label}
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant group-hover:text-primary">
                  <Stamp className="h-3.5 w-3.5" />
                  <span>Colocar {stamp.label}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-surface-container px-3.5 py-2.5 text-xs text-on-surface-variant">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>
              Generados al instante como imagen PNG transparente sin descargas externas.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
