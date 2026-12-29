"use client";

import { useEffect, useState } from "react";
import {
  X,
  Download,
  AlertTriangle,
  HardDrive,
  Check,
  Loader2,
} from "lucide-react";
import { formatBytes, type CompressLevel } from "@/lib/types";

interface CompressModalProps {
  open: boolean;
  onClose: () => void;
  fileName: string | null;
  originalSizeBytes: number;
  onCompress: (level: CompressLevel) => void;
  isProcessing?: boolean;
}

interface CompressionOption {
  id: CompressLevel;
  title: string;
  description: string;
  recommended?: boolean;
  warning?: string;
}

const COMPRESSION_OPTIONS: CompressionOption[] = [
  {
    id: "lossless",
    title: "Sin pérdida",
    description:
      "Optimización ligera de estructura. Mantiene imágenes y texto intactos.",
  },
  {
    id: "balanced",
    title: "Equilibrado",
    recommended: true,
    description:
      "Reduce resolución de fotos manteniendo todo el texto seleccionable.",
  },
  {
    id: "maximum",
    title: "Máxima compresión",
    description: "Ideal para apuntes escaneados pesados.",
    warning: "El texto dejará de ser seleccionable",
  },
];

export function CompressModal({
  open,
  onClose,
  fileName,
  originalSizeBytes,
  onCompress,
  isProcessing = false,
}: CompressModalProps) {
  const [selectedLevel, setSelectedLevel] = useState<CompressLevel>("balanced");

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

  const hasFile = Boolean(fileName) && originalSizeBytes > 0;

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
      aria-labelledby="compress-modal-title"
    >
      <div className="surface-enter modal-shadow w-full max-w-2xl rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="compress-modal-title"
              className="font-display text-xl font-semibold text-on-surface leading-tight"
            >
              Comprimir PDF
            </h2>
            <p className="mt-1 truncate text-sm text-on-surface-variant">
              {fileName
                ? `${fileName} · Procesado 100 % en tu equipo`
                : "Abre un archivo PDF para comprimirlo 100 % en tu equipo."}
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
        <div className="px-6 py-5 space-y-5">
          {/* Options Grid */}
          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            role="radiogroup"
            aria-label="Nivel de compresión"
          >
            {COMPRESSION_OPTIONS.map((option) => {
              const isSelected = selectedLevel === option.id;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedLevel(option.id)}
                  className={`motion-state flex flex-col justify-between rounded-xl border p-4 text-left cursor-pointer ${
                    isSelected
                      ? "border-primary bg-secondary-container/45 ring-1 ring-primary"
                      : "border-outline-variant bg-surface-container-low hover:bg-surface-container"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-on-surface">
                        {option.title}
                      </span>
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? "border-primary bg-primary text-on-primary"
                            : "border-outline-variant bg-surface-container-lowest text-transparent"
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    </div>

                    {option.recommended && (
                      <span className="status-chip-success mt-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium">
                        Recomendada
                      </span>
                    )}

                    <p className="mt-2.5 text-xs leading-relaxed text-on-surface-variant">
                      {option.description}
                    </p>
                  </div>

                  {option.warning && (
                    <div className="mt-3 flex items-start gap-1.5 rounded-lg bg-error-container px-2.5 py-1.5 text-xs text-on-error-container">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{option.warning}</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Honest File Size Block */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
            {originalSizeBytes > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
                    <HardDrive className="h-4 w-4 text-primary shrink-0" />
                    <span>Tamaño actual del archivo</span>
                  </div>
                  <span className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                    {formatBytes(originalSizeBytes)}
                  </span>
                </div>

                {/* Neutral visual bar */}
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high"
                  aria-hidden="true"
                >
                  <div className="h-full w-full rounded-full bg-outline-variant/80" />
                </div>

                <p className="text-xs text-on-surface-variant">
                  El ahorro exacto se calculará en tu equipo al comprimir (Fase 5).
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                <HardDrive className="h-4 w-4 shrink-0 text-on-surface-variant" />
                <span>Abre un PDF para ver su tamaño real y comprimirlo.</span>
              </div>
            )}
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
            disabled={!hasFile || isProcessing}
            onClick={() => onCompress(selectedLevel)}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Comprimiendo...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Descargar comprimido</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
