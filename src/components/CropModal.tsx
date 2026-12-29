"use client";

import { useEffect, useState } from "react";
import { Check, Crop, Info, Loader2, X } from "lucide-react";

interface CropModalProps {
  open: boolean;
  onClose: () => void;
  currentPage: number;
  totalPages: number;
  onApply: (marginPercent: number, scope: "current" | "all") => void;
  isProcessing?: boolean;
}

interface MarginPreset {
  id: "soft" | "medium" | "strong";
  label: string;
  value: number;
}

const MARGIN_PRESETS: MarginPreset[] = [
  { id: "soft", label: "Suave (5 %)", value: 5 },
  { id: "medium", label: "Medio (10 %)", value: 10 },
  { id: "strong", label: "Fuerte (15 %)", value: 15 },
];

export function CropModal({
  open,
  onClose,
  currentPage,
  totalPages,
  onApply,
  isProcessing = false,
}: CropModalProps) {
  const [marginPercent, setMarginPercent] = useState<number>(10);
  const [scope, setScope] = useState<"current" | "all">("all");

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

  if (!open) return null;

  const hasDocument = totalPages > 0;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), Math.max(1, totalPages));
  const canApply = hasDocument && !isProcessing;
  const remainingPercent = Math.max(0, 100 - marginPercent * 2);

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
      aria-labelledby="crop-modal-title"
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="crop-modal-title"
              className="font-display text-xl font-semibold text-on-surface leading-tight"
            >
              Recortar márgenes
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Ajusta el área visible de cada página sin perder calidad ni texto seleccionable.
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
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {!hasDocument && (
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant">
              <Info className="h-4 w-4 shrink-0 text-primary" />
              <span>Abre un archivo PDF para recortar los márgenes de sus páginas.</span>
            </div>
          )}

          {/* Presets + Slider */}
          <div className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-on-surface">
                Nivel de recorte
              </span>
              <span className="rounded-md bg-secondary-container px-2 py-0.5 font-mono text-xs font-semibold text-on-secondary-container tabular-nums">
                {marginPercent} %
              </span>
            </div>

            <div
              className="grid grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="Ajustes rápidos de recorte"
            >
              {MARGIN_PRESETS.map((preset) => {
                const isSelected = marginPercent === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setMarginPercent(preset.value)}
                    className={`motion-state inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                      isSelected
                        ? "border-primary bg-secondary-container/45 text-on-surface ring-1 ring-primary"
                        : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-1">
              <label htmlFor="crop-margin-slider" className="sr-only">
                Porcentaje de recorte personalizado
              </label>
              <input
                id="crop-margin-slider"
                type="range"
                min={1}
                max={20}
                step={1}
                value={marginPercent}
                onChange={(event) => setMarginPercent(Number(event.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] text-on-surface-variant tabular-nums">
                <span>1 %</span>
                <span>10 %</span>
                <span>20 %</span>
              </div>
            </div>
          </div>

          {/* Scope selector */}
          <div className="space-y-2">
            <span className="block font-display text-sm font-semibold text-on-surface">
              Aplicar recorte a
            </span>
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              role="radiogroup"
              aria-label="Alcance del recorte"
            >
              <button
                type="button"
                role="radio"
                aria-checked={scope === "current"}
                onClick={() => setScope("current")}
                className={`motion-state flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left cursor-pointer ${
                  scope === "current"
                    ? "border-primary bg-secondary-container/45 ring-1 ring-primary"
                    : "border-outline-variant bg-surface-container-low hover:bg-surface-container"
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface">
                    Solo página actual
                  </span>
                  <span className="block text-xs text-on-surface-variant">
                    {hasDocument ? `Página ${safeCurrentPage}` : "Página activa"}
                  </span>
                </div>
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    scope === "current"
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline-variant bg-surface-container-lowest text-transparent"
                  }`}
                >
                  <Check className="h-3 w-3" />
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={scope === "all"}
                onClick={() => setScope("all")}
                className={`motion-state flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left cursor-pointer ${
                  scope === "all"
                    ? "border-primary bg-secondary-container/45 ring-1 ring-primary"
                    : "border-outline-variant bg-surface-container-low hover:bg-surface-container"
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface">
                    Todas las páginas
                  </span>
                  <span className="block text-xs text-on-surface-variant">
                    {hasDocument
                      ? `${totalPages} ${totalPages === 1 ? "página" : "páginas"}`
                      : "Todo el documento"}
                  </span>
                </div>
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    scope === "all"
                      ? "border-primary bg-primary text-on-primary"
                      : "border-outline-variant bg-surface-container-lowest text-transparent"
                  }`}
                >
                  <Check className="h-3 w-3" />
                </span>
              </button>
            </div>
          </div>

          {/* Schematic preview */}
          <div className="flex items-center gap-5 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div
              className="relative h-32 w-24 shrink-0 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-high shadow-xs"
              aria-hidden="true"
            >
              {/* Inner retained page area */}
              <div
                className="absolute rounded-[3px] border-2 border-dashed border-primary bg-surface-container-lowest p-1.5 transition-all duration-150"
                style={{
                  inset: `${marginPercent}%`,
                }}
              >
                <div className="space-y-1">
                  <div className="h-1 w-3/4 rounded-full bg-on-surface/25" />
                  <div className="h-1 w-full rounded-full bg-on-surface/15" />
                  <div className="h-1 w-5/6 rounded-full bg-on-surface/15" />
                  <div className="h-1 w-2/3 rounded-full bg-on-surface/15" />
                </div>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <p className="font-display text-sm font-semibold text-on-surface">
                Vista previa esquemática
              </p>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Se recortará un <span className="font-semibold text-on-surface">{marginPercent} %</span> de cada borde, conservando el{" "}
                <span className="font-semibold text-on-surface">{remainingPercent} %</span> central de ancho y alto.
              </p>
              <p className="text-[11px] text-on-surface-variant">
                {scope === "all"
                  ? "Se aplicará a todas las páginas del documento."
                  : `Se aplicará únicamente a la página ${safeCurrentPage}.`}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => onApply(marginPercent, scope)}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Recortando...</span>
              </>
            ) : (
              <>
                <Crop className="h-4 w-4" />
                <span>Aplicar recorte</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
