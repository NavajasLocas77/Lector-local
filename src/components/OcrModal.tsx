"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileScan,
  Info,
  Loader2,
  X,
} from "lucide-react";

export type OcrLanguage = "spa" | "eng" | "spa+eng";

export interface OcrProgress {
  page: number;
  total: number;
  status: string;
  progress: number;
}

export interface OcrModalProps {
  open: boolean;
  onClose: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any | null;
  currentPage: number;
  totalPages: number;
  onRunOcr: (startPage: number, endPage: number, lang: OcrLanguage) => void;
  isProcessing?: boolean;
  progress?: OcrProgress | null;
  resultText?: string | null;
}

const LANGUAGE_OPTIONS: { id: OcrLanguage; label: string; hint: string }[] = [
  { id: "spa", label: "Español", hint: "Documentos en español" },
  { id: "eng", label: "Inglés", hint: "Documentos en inglés" },
  { id: "spa+eng", label: "Español + Inglés", hint: "Contenido bilingüe" },
];

function clampPage(value: number, maxPages: number): number {
  const safeMax = Math.max(1, maxPages);
  if (!Number.isFinite(value)) return 1;
  return Math.min(Math.max(1, Math.trunc(value)), safeMax);
}

function normalizeProgressPercent(rawProgress: number): number {
  if (!Number.isFinite(rawProgress)) return 0;
  const scaled = rawProgress <= 1 ? rawProgress * 100 : rawProgress;
  return Math.min(100, Math.max(0, Math.round(scaled)));
}

export function OcrModal({
  open,
  onClose,
  pdfDoc,
  currentPage,
  totalPages,
  onRunOcr,
  isProcessing = false,
  progress = null,
  resultText = null,
}: OcrModalProps) {
  const safeTotal = Math.max(1, totalPages);
  const safeCurrent = clampPage(currentPage, safeTotal);

  const [startPage, setStartPage] = useState<number>(safeCurrent);
  const [endPage, setEndPage] = useState<number>(safeCurrent);
  const [lang, setLang] = useState<OcrLanguage>("spa");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const clamped = clampPage(currentPage, Math.max(1, totalPages));
    setStartPage(clamped);
    setEndPage(clamped);
    setCopied(false);
  }, [open, currentPage, totalPages]);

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

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!open) return null;

  const hasDocument = Boolean(pdfDoc) && totalPages > 0;
  const validRange =
    startPage >= 1 && endPage <= safeTotal && startPage <= endPage;
  const canRun = hasDocument && validRange && !isProcessing;

  const progressPercent = progress
    ? normalizeProgressPercent(progress.progress)
    : 0;

  const handleStartChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setStartPage(1);
      return;
    }
    const clamped = clampPage(parsed, safeTotal);
    setStartPage(clamped);
    if (clamped > endPage) {
      setEndPage(clamped);
    }
  };

  const handleEndChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setEndPage(safeTotal);
      return;
    }
    const clamped = clampPage(parsed, safeTotal);
    setEndPage(clamped);
    if (clamped < startPage) {
      setStartPage(clamped);
    }
  };

  const handleCopy = async () => {
    if (resultText == null) return;
    try {
      await navigator.clipboard.writeText(resultText);
      setCopied(true);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const handleDownloadTxt = () => {
    if (resultText == null) return;
    const blob = new Blob([resultText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      startPage === endPage
        ? `ocr-pagina-${startPage}.txt`
        : `ocr-paginas-${startPage}-${endPage}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleRun = () => {
    if (!canRun) return;
    onRunOcr(startPage, endPage, lang);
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
      aria-labelledby="ocr-modal-title"
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="ocr-modal-title"
              className="font-display text-xl font-semibold leading-tight text-on-surface"
            >
              Reconocimiento de texto (OCR)
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Extrae texto de páginas escaneadas o imágenes dentro del PDF, 100 % en tu navegador.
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
        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {!hasDocument && (
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant">
              <Info className="h-4 w-4 shrink-0 text-primary" />
              <span>Abre un archivo PDF para ejecutar OCR sobre sus páginas.</span>
            </div>
          )}

          {/* Page range */}
          <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block font-display text-sm font-semibold text-on-surface">
                  Rango de páginas
                </span>
                <span className="block text-xs text-on-surface-variant">
                  Documento de {safeTotal} {safeTotal === 1 ? "página" : "páginas"}
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!hasDocument || isProcessing}
                  onClick={() => {
                    setStartPage(safeCurrent);
                    setEndPage(safeCurrent);
                  }}
                  className={`motion-state rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    startPage === safeCurrent && endPage === safeCurrent
                      ? "border-primary bg-secondary-container/50 text-on-secondary-container"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  Página actual ({safeCurrent})
                </button>
                <button
                  type="button"
                  disabled={!hasDocument || isProcessing}
                  onClick={() => {
                    setStartPage(1);
                    setEndPage(safeTotal);
                  }}
                  className={`motion-state rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    startPage === 1 && endPage === safeTotal && safeTotal > 1
                      ? "border-primary bg-secondary-container/50 text-on-secondary-container"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  Todas (1–{safeTotal})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ocr-start-page"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Desde la página
                </label>
                <input
                  id="ocr-start-page"
                  type="number"
                  min={1}
                  max={safeTotal}
                  value={startPage}
                  disabled={!hasDocument || isProcessing}
                  onChange={(e) => handleStartChange(e.target.value)}
                  className="motion-state mt-1 h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
                />
              </div>
              <div>
                <label
                  htmlFor="ocr-end-page"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Hasta la página
                </label>
                <input
                  id="ocr-end-page"
                  type="number"
                  min={1}
                  max={safeTotal}
                  value={endPage}
                  disabled={!hasDocument || isProcessing}
                  onChange={(e) => handleEndChange(e.target.value)}
                  className="motion-state mt-1 h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* Language selector */}
          <div className="space-y-2">
            <span className="block font-display text-sm font-semibold text-on-surface">
              Idioma del documento
            </span>
            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="Idioma para OCR"
            >
              {LANGUAGE_OPTIONS.map((option) => {
                const isSelected = lang === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isProcessing}
                    onClick={() => setLang(option.id)}
                    className={`motion-state flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isSelected
                        ? "border-primary bg-secondary-container/45 text-on-surface ring-1 ring-primary"
                        : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                    }`}
                  >
                    <span className="text-xs font-semibold text-on-surface">
                      {option.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-on-surface-variant">
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live progress bar */}
          {(isProcessing || progress) && (
            <div className="space-y-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-on-surface">
                  {isProcessing && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                  )}
                  <span className="truncate">
                    {progress?.status || "Preparando reconocimiento OCR..."}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-primary">
                  {progress
                    ? `Pág. ${progress.page}/${progress.total} · ${progressPercent}%`
                    : "0%"}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progreso del reconocimiento OCR"
                className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-150 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Extracted text result */}
          {resultText !== null && resultText !== undefined && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="ocr-result-textarea"
                  className="font-display text-sm font-semibold text-on-surface"
                >
                  Texto extraído
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-success" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-primary" />
                        <span>Copiar texto</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-primary" />
                    <span>Descargar .txt</span>
                  </button>
                </div>
              </div>
              <textarea
                id="ocr-result-textarea"
                readOnly
                value={resultText}
                rows={7}
                placeholder="No se detectó texto legible en el rango seleccionado."
                className="motion-state w-full resize-y rounded-xl border border-outline-variant bg-surface-container-low p-3 font-mono text-xs leading-relaxed text-on-surface focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={!canRun}
            onClick={handleRun}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Reconociendo...</span>
              </>
            ) : (
              <>
                <FileScan className="h-4 w-4" />
                <span>Extraer texto</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
