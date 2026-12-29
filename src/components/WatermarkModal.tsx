"use client";

import { useEffect, useState } from "react";
import { X, Check, Loader2, Stamp, Info } from "lucide-react";
import type { PageStampOptions } from "@/lib/types";

interface WatermarkModalProps {
  open: boolean;
  onClose: () => void;
  hasDocument: boolean;
  onApply: (options: PageStampOptions) => void;
  isProcessing?: boolean;
}

type OpacityPreset = {
  id: "subtle" | "medium" | "strong";
  label: string;
  value: number;
};

const OPACITY_PRESETS: OpacityPreset[] = [
  { id: "subtle", label: "Sutil", value: 0.1 },
  { id: "medium", label: "Media", value: 0.22 },
  { id: "strong", label: "Marcada", value: 0.36 },
];

type PageNumberPositionOption = {
  id: PageStampOptions["pageNumberPosition"];
  label: string;
};

const PAGE_NUMBER_POSITIONS: PageNumberPositionOption[] = [
  { id: "bottom-center", label: "Abajo centro" },
  { id: "bottom-right", label: "Abajo derecha" },
  { id: "top-right", label: "Arriba derecha" },
];

export function WatermarkModal({
  open,
  onClose,
  hasDocument,
  onApply,
  isProcessing = false,
}: WatermarkModalProps) {
  const [watermarkText, setWatermarkText] = useState("");
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(0.22);
  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState("");
  const [addPageNumbers, setAddPageNumbers] = useState(true);
  const [pageNumberPosition, setPageNumberPosition] =
    useState<PageStampOptions["pageNumberPosition"]>("bottom-center");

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

  const hasAnyStamp =
    watermarkText.trim().length > 0 ||
    headerText.trim().length > 0 ||
    footerText.trim().length > 0 ||
    addPageNumbers;

  const canApply = hasDocument && hasAnyStamp && !isProcessing;

  const handleApply = () => {
    if (!canApply) return;
    onApply({
      watermarkText: watermarkText.trim(),
      watermarkOpacity,
      headerText: headerText.trim(),
      footerText: footerText.trim(),
      addPageNumbers,
      pageNumberPosition,
    });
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
      aria-labelledby="watermark-modal-title"
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="watermark-modal-title"
              className="font-display text-xl font-semibold text-on-surface leading-tight"
            >
              Marca de agua y numeración
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Agrega marca de agua, encabezados, pies de página o números de página en todo el documento.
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
              <span>Abre un archivo PDF para aplicar estos elementos en sus páginas.</span>
            </div>
          )}

          {/* Watermark section */}
          <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div>
              <label
                htmlFor="watermark-text-input"
                className="block font-display text-sm font-semibold text-on-surface"
              >
                Marca de agua
              </label>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Se dibujará en diagonal y centrada en cada página.
              </p>
              <input
                id="watermark-text-input"
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="Ej. CONFIDENCIAL o BORRADOR"
                maxLength={80}
                className="motion-state mt-2.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs font-medium text-on-surface-variant">
                Intensidad
              </span>
              <div
                className="inline-flex rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5"
                role="radiogroup"
                aria-label="Opacidad de la marca de agua"
              >
                {OPACITY_PRESETS.map((preset) => {
                  const isSelected = watermarkOpacity === preset.value;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setWatermarkOpacity(preset.value)}
                      className={`motion-state rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                        isSelected
                          ? "bg-secondary-container text-on-secondary-container"
                          : "text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Header & Footer section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="header-text-input"
                className="block font-display text-sm font-semibold text-on-surface"
              >
                Encabezado
              </label>
              <span className="block text-[11px] text-on-surface-variant">
                Opcional · Margen superior
              </span>
              <input
                id="header-text-input"
                type="text"
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                placeholder="Ej. Contrato de servicios"
                maxLength={100}
                className="motion-state mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="footer-text-input"
                className="block font-display text-sm font-semibold text-on-surface"
              >
                Pie de página
              </label>
              <span className="block text-[11px] text-on-surface-variant">
                Opcional · Margen inferior
              </span>
              <input
                id="footer-text-input"
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Ej. Uso interno"
                maxLength={100}
                className="motion-state mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
              />
            </div>
          </div>

          {/* Page numbers section */}
          <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
              <div>
                <span className="block font-display text-sm font-semibold text-on-surface">
                  Numeración de páginas
                </span>
                <span className="block text-xs text-on-surface-variant">
                  Inserta automáticamente &ldquo;Página X de Y&rdquo; en cada hoja.
                </span>
              </div>
              <input
                type="checkbox"
                checked={addPageNumbers}
                onChange={(e) => setAddPageNumbers(e.target.checked)}
                className="h-4 w-4 shrink-0 rounded border-outline-variant accent-primary cursor-pointer"
              />
            </label>

            {addPageNumbers && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Posición del número
                </span>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label="Posición de numeración de páginas"
                >
                  {PAGE_NUMBER_POSITIONS.map((pos) => {
                    const isSelected = pageNumberPosition === pos.id;
                    return (
                      <button
                        key={pos.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setPageNumberPosition(pos.id)}
                        className={`motion-state inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                          isSelected
                            ? "border-primary bg-secondary-container/45 text-on-surface ring-1 ring-primary"
                            : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                        <span className="truncate">{pos.label}</span>
                      </button>
                    );
                  })}
                </div>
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
            disabled={!canApply}
            onClick={handleApply}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Aplicando...</span>
              </>
            ) : (
              <>
                <Stamp className="h-4 w-4" />
                <span>Aplicar a todas las páginas</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
