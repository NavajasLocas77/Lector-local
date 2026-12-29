"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType2,
  FolderOpen,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  docxFileToHtml,
  htmlToDocxBytes,
  htmlToPdfBytes,
  pptxFileToSlides,
  slidesToPdfBytes,
} from "@/lib/officeConverters";
import { exportPageToPng } from "@/lib/pdfExtras";
import { extractPdfToBlocks } from "@/lib/pdfToWord";
import { formatBytes, type DocBlock } from "@/lib/types";

export interface ConverterModalProps {
  open: boolean;
  onClose: () => void;
  onOpenConvertedFile?: (file: File) => void;
}

type ConversionId =
  | "docx-to-pdf"
  | "pptx-to-pdf"
  | "pdf-to-docx"
  | "pdf-to-txt"
  | "pdf-to-png";

type ConversionState =
  | { status: "idle" }
  | { status: "converting"; conversionId: ConversionId; sourceName: string }
  | {
      status: "success";
      conversionId: ConversionId;
      outputFile: File;
      detail?: string;
    }
  | { status: "error"; conversionId: ConversionId; message: string };

function stripExtension(fileName: string, extRegex: RegExp, fallback: string): string {
  const clean = fileName.replace(extRegex, "").trim();
  return clean || fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBlockInlineHtml(block: DocBlock): string {
  let content = escapeHtml(block.text);
  if (block.italic) {
    content = `<em>${content}</em>`;
  }
  if (block.bold && block.kind !== "h1" && block.kind !== "h2") {
    content = `<strong>${content}</strong>`;
  }
  return content;
}

function blocksToHtml(blocks: DocBlock[]): string {
  const parts: string[] = [];
  let inBulletList = false;

  const closeListIfOpen = () => {
    if (inBulletList) {
      parts.push("</ul>");
      inBulletList = false;
    }
  };

  for (const block of blocks) {
    const trimmed = block.text.trim();
    if (!trimmed) continue;

    const inlineHtml = formatBlockInlineHtml(block);

    if (block.kind === "bullet") {
      if (!inBulletList) {
        parts.push("<ul>");
        inBulletList = true;
      }
      parts.push(`<li>${inlineHtml}</li>`);
      continue;
    }

    closeListIfOpen();

    if (block.kind === "h1") {
      parts.push(`<h1>${inlineHtml}</h1>`);
    } else if (block.kind === "h2") {
      parts.push(`<h2>${inlineHtml}</h2>`);
    } else {
      parts.push(`<p>${inlineHtml}</p>`);
    }
  }

  closeListIfOpen();
  return parts.join("") || "<p></p>";
}

function triggerFileDownload(file: File): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeFileFromBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string
): File {
  const normalized = new Uint8Array(bytes);
  return new File([normalized], fileName, { type: mimeType });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadLocalPdfDocument(file: File): Promise<any> {
  const [buffer, pdfjsLib] = await Promise.all([
    file.arrayBuffer(),
    import("pdfjs-dist"),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
  });

  return loadingTask.promise;
}

interface RawTextItem {
  str?: string;
  transform?: number[];
  hasEOL?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function extractPdfToPlainText(pdfDoc: any): Promise<string> {
  const totalPages = Number(pdfDoc?.numPages) || 0;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let page: any = null;
    try {
      page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const items = (content?.items ?? []) as RawTextItem[];

      const buckets: Array<{ y: number; parts: string[] }> = [];
      for (const item of items) {
        const text = item.str ?? "";
        if (!text.trim()) continue;
        const y = item.transform ? Math.round(item.transform[5]) : 0;
        let bucket = buckets.find((b) => Math.abs(b.y - y) <= 4);
        if (!bucket) {
          bucket = { y, parts: [] };
          buckets.push(bucket);
        }
        bucket.parts.push(text);
      }

      buckets.sort((a, b) => b.y - a.y);

      const lines = buckets
        .map((b) => b.parts.join(" ").replace(/\s+/g, " ").trim())
        .filter(Boolean);

      if (lines.length > 0) {
        const pageBody = lines.join("\n");
        pageTexts.push(
          totalPages > 1 ? `--- Página ${pageNum} ---\n${pageBody}` : pageBody
        );
      }
    } finally {
      if (page && typeof page.cleanup === "function") {
        page.cleanup();
      }
    }
  }

  return pageTexts.join("\n\n").trim();
}

function getFriendlyErrorMessage(
  conversionId: ConversionId,
  error: unknown
): string {
  const rawMessage =
    error instanceof Error && error.message ? error.message.trim() : "";

  if (rawMessage) {
    if (/password/i.test(rawMessage)) {
      return "Este PDF está protegido con contraseña. Desbloquéalo antes de convertirlo.";
    }
    if (/invalid pdf|corrupt/i.test(rawMessage)) {
      return "El archivo PDF parece estar dañado o no es válido.";
    }
    if (/central directory|corrupted zip|end of data/i.test(rawMessage)) {
      return conversionId === "docx-to-pdf"
        ? "El archivo no es un documento Word (.docx) válido o está dañado."
        : "El archivo no es una presentación PowerPoint (.pptx) válida o está dañada.";
    }
    return rawMessage;
  }

  return "No se pudo completar la conversión. Verifica que el archivo no esté dañado.";
}

export function ConverterModal({
  open,
  onClose,
  onOpenConvertedFile,
}: ConverterModalProps) {
  const titleId = useId();
  const activeRunRef = useRef(0);

  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const pptxInputRef = useRef<HTMLInputElement | null>(null);
  const pdfToDocxInputRef = useRef<HTMLInputElement | null>(null);
  const pdfToTxtInputRef = useRef<HTMLInputElement | null>(null);
  const pdfToPngInputRef = useRef<HTMLInputElement | null>(null);

  const [pngPageInput, setPngPageInput] = useState("1");
  const [state, setState] = useState<ConversionState>({ status: "idle" });

  useEffect(() => {
    if (!open) {
      activeRunRef.current += 1;
      setState({ status: "idle" });
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isConverting = state.status === "converting";

  const runConversion = async (
    conversionId: ConversionId,
    file: File,
    task: () => Promise<{ outputFile: File; detail?: string }>
  ) => {
    const runId = ++activeRunRef.current;
    setState({ status: "converting", conversionId, sourceName: file.name });

    try {
      const { outputFile, detail } = await task();
      if (activeRunRef.current !== runId) return;

      triggerFileDownload(outputFile);
      setState({
        status: "success",
        conversionId,
        outputFile,
        detail,
      });
    } catch (error) {
      if (activeRunRef.current !== runId) return;
      setState({
        status: "error",
        conversionId,
        message: getFriendlyErrorMessage(conversionId, error),
      });
    }
  };

  const handleDocxToPdf = (file: File) => {
    if (!/\.docx$/i.test(file.name)) {
      setState({
        status: "error",
        conversionId: "docx-to-pdf",
        message: "Selecciona un archivo con extensión .docx.",
      });
      return;
    }

    void runConversion("docx-to-pdf", file, async () => {
      const { title, html } = await docxFileToHtml(file);
      const pdfBytes = await htmlToPdfBytes(title, html);
      const outName = `${stripExtension(file.name, /\.docx?$/i, "Documento")}.pdf`;
      return {
        outputFile: makeFileFromBytes(pdfBytes, outName, "application/pdf"),
      };
    });
  };

  const handlePptxToPdf = (file: File) => {
    if (!/\.pptx$/i.test(file.name)) {
      setState({
        status: "error",
        conversionId: "pptx-to-pdf",
        message: "Selecciona un archivo con extensión .pptx.",
      });
      return;
    }

    void runConversion("pptx-to-pdf", file, async () => {
      const { title, slides } = await pptxFileToSlides(file);
      const pdfBytes = await slidesToPdfBytes(title, slides);
      const outName = `${stripExtension(file.name, /\.pptx?$/i, "Presentación")}.pdf`;
      return {
        outputFile: makeFileFromBytes(pdfBytes, outName, "application/pdf"),
        detail: `${slides.length} ${slides.length === 1 ? "diapositiva" : "diapositivas"} en formato 16:9`,
      };
    });
  };

  const handlePdfToDocx = (file: File) => {
    if (!/\.pdf$/i.test(file.name)) {
      setState({
        status: "error",
        conversionId: "pdf-to-docx",
        message: "Selecciona un archivo con extensión .pdf.",
      });
      return;
    }

    void runConversion("pdf-to-docx", file, async () => {
      const pdfDoc = await loadLocalPdfDocument(file);
      try {
        const blocks = await extractPdfToBlocks(pdfDoc);
        const title = stripExtension(file.name, /\.pdf$/i, "Documento");
        const html = blocksToHtml(blocks);
        const docxBytes = await htmlToDocxBytes(title, html);
        return {
          outputFile: makeFileFromBytes(
            docxBytes,
            `${title}.docx`,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          ),
        };
      } finally {
        if (pdfDoc && typeof pdfDoc.destroy === "function") {
          await pdfDoc.destroy().catch(() => undefined);
        }
      }
    });
  };

  const handlePdfToTxt = (file: File) => {
    if (!/\.pdf$/i.test(file.name)) {
      setState({
        status: "error",
        conversionId: "pdf-to-txt",
        message: "Selecciona un archivo con extensión .pdf.",
      });
      return;
    }

    void runConversion("pdf-to-txt", file, async () => {
      const pdfDoc = await loadLocalPdfDocument(file);
      try {
        const text = await extractPdfToPlainText(pdfDoc);
        if (!text) {
          throw new Error(
            "No se encontró texto seleccionable en este PDF (puede ser un documento escaneado)."
          );
        }
        const title = stripExtension(file.name, /\.pdf$/i, "Documento");
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const outputFile = new File([blob], `${title}.txt`, {
          type: "text/plain;charset=utf-8",
        });
        return {
          outputFile,
          detail: `${pdfDoc.numPages} ${pdfDoc.numPages === 1 ? "página extraída" : "páginas extraídas"}`,
        };
      } finally {
        if (pdfDoc && typeof pdfDoc.destroy === "function") {
          await pdfDoc.destroy().catch(() => undefined);
        }
      }
    });
  };

  const handlePdfToPng = (file: File) => {
    if (!/\.pdf$/i.test(file.name)) {
      setState({
        status: "error",
        conversionId: "pdf-to-png",
        message: "Selecciona un archivo con extensión .pdf.",
      });
      return;
    }

    const parsedPage = Number.parseInt(pngPageInput, 10);
    const requestedPage =
      Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

    void runConversion("pdf-to-png", file, async () => {
      const pdfDoc = await loadLocalPdfDocument(file);
      try {
        const totalPages = Number(pdfDoc.numPages) || 0;
        if (totalPages <= 0) {
          throw new Error("El archivo PDF no contiene páginas válidas.");
        }
        if (requestedPage > totalPages) {
          throw new Error(
            `La página ${requestedPage} no existe: el PDF tiene ${totalPages} ${
              totalPages === 1 ? "página" : "páginas"
            }.`
          );
        }

        const pngBlob = await exportPageToPng(pdfDoc, requestedPage, 2);
        const title = stripExtension(file.name, /\.pdf$/i, "Documento");
        const outputFile = new File(
          [pngBlob],
          `${title}_pagina_${requestedPage}.png`,
          { type: "image/png" }
        );
        return {
          outputFile,
          detail: `Página ${requestedPage} de ${totalPages}`,
        };
      } finally {
        if (pdfDoc && typeof pdfDoc.destroy === "function") {
          await pdfDoc.destroy().catch(() => undefined);
        }
      }
    });
  };

  const handleFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    handler: (file: File) => void
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    handler(file);
  };

  const canOpenInReader =
    state.status === "success" &&
    Boolean(onOpenConvertedFile) &&
    state.outputFile.name.toLowerCase().endsWith(".pdf");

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
      aria-labelledby={titleId}
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-xl font-semibold leading-tight text-on-surface"
              >
                Convertidor de formatos
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                Convierte archivos 100 % en tu equipo, al instante y sin subir nada a internet.
              </p>
            </div>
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
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* Live Status Banner */}
          {state.status === "converting" && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-primary/30 bg-secondary-container/45 px-4 py-3 space-y-2.5"
            >
              <div className="flex items-center gap-2.5 text-sm font-medium text-on-surface">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                <span>Convirtiendo…</span>
                <span className="truncate text-xs font-normal text-on-surface-variant">
                  {state.sourceName}
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high"
                aria-hidden="true"
              >
                <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
              </div>
            </div>
          )}

          {state.status === "success" && (
            <div
              role="status"
              aria-live="polite"
              className="status-chip-success rounded-xl border border-success/25 px-4 py-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>¡Listo! Archivo descargado en tu equipo.</span>
                </div>
                {canOpenInReader && onOpenConvertedFile && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenConvertedFile(state.outputFile);
                      onClose();
                    }}
                    className="motion-state inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-on-primary hover:opacity-90 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Abrir en el lector</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-90">
                <span className="font-mono font-medium break-all">
                  {state.outputFile.name}
                </span>
                <span className="tabular-nums">
                  {formatBytes(state.outputFile.size)}
                </span>
                {state.detail && <span>· {state.detail}</span>}
              </div>
            </div>
          )}

          {state.status === "error" && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{state.message}</span>
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={docxInputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => handleFileChange(event, handleDocxToPdf)}
          />
          <input
            ref={pptxInputRef}
            type="file"
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            className="hidden"
            onChange={(event) => handleFileChange(event, handlePptxToPdf)}
          />
          <input
            ref={pdfToDocxInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(event) => handleFileChange(event, handlePdfToDocx)}
          />
          <input
            ref={pdfToTxtInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(event) => handleFileChange(event, handlePdfToTxt)}
          />
          <input
            ref={pdfToPngInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(event) => handleFileChange(event, handlePdfToPng)}
          />

          {/* Conversion Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. Word (.docx) -> PDF */}
            <ConversionCard
              icon={<FileText className="h-4 w-4" aria-hidden="true" />}
              fromLabel=".DOCX"
              toLabel=".PDF"
              title="Word a PDF"
              description="Convierte un documento Word (.docx) a PDF A4 multipágina conservando títulos, listas y tablas."
              buttonLabel="Elegir .docx y convertir"
              disabled={isConverting}
              isActive={
                state.status === "converting" &&
                state.conversionId === "docx-to-pdf"
              }
              onSelect={() => docxInputRef.current?.click()}
            />

            {/* 2. PowerPoint (.pptx) -> PDF */}
            <ConversionCard
              icon={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />}
              fromLabel=".PPTX"
              toLabel=".PDF"
              title="PowerPoint a PDF"
              description="Transforma tus diapositivas (.pptx) en un PDF panorámico 16:9 listo para leer o presentar."
              buttonLabel="Elegir .pptx y convertir"
              disabled={isConverting}
              isActive={
                state.status === "converting" &&
                state.conversionId === "pptx-to-pdf"
              }
              onSelect={() => pptxInputRef.current?.click()}
            />

            {/* 3. PDF -> Word (.docx) */}
            <ConversionCard
              icon={<FileType2 className="h-4 w-4" aria-hidden="true" />}
              fromLabel=".PDF"
              toLabel=".DOCX"
              title="PDF a Word"
              description="Extrae el texto y la estructura del PDF para generar un archivo Word (.docx) editable."
              buttonLabel="Elegir .pdf y convertir"
              disabled={isConverting}
              isActive={
                state.status === "converting" &&
                state.conversionId === "pdf-to-docx"
              }
              onSelect={() => pdfToDocxInputRef.current?.click()}
            />

            {/* 4. PDF -> Texto plano (.txt) */}
            <ConversionCard
              icon={<FileCode2 className="h-4 w-4" aria-hidden="true" />}
              fromLabel=".PDF"
              toLabel=".TXT"
              title="PDF a Texto plano"
              description="Extrae todo el texto seleccionable del PDF y descárgalo en un archivo .txt UTF-8."
              buttonLabel="Elegir .pdf y convertir"
              disabled={isConverting}
              isActive={
                state.status === "converting" &&
                state.conversionId === "pdf-to-txt"
              }
              onSelect={() => pdfToTxtInputRef.current?.click()}
            />

            {/* 5. PDF -> Imagen (.png) */}
            <div className="sm:col-span-2">
              <ConversionCard
                icon={<FileImage className="h-4 w-4" aria-hidden="true" />}
                fromLabel=".PDF"
                toLabel=".PNG"
                title="PDF a Imagen PNG"
                description="Exporta la página que elijas de un PDF como imagen PNG de alta resolución."
                buttonLabel="Elegir .pdf y exportar PNG"
                disabled={isConverting}
                isActive={
                  state.status === "converting" &&
                  state.conversionId === "pdf-to-png"
                }
                onSelect={() => pdfToPngInputRef.current?.click()}
                extraControl={
                  <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant">
                    <span className="font-medium">Página:</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={pngPageInput}
                      disabled={isConverting}
                      onChange={(event) => setPngPageInput(event.target.value)}
                      onBlur={() => {
                        const parsed = Number.parseInt(pngPageInput, 10);
                        setPngPageInput(
                          Number.isFinite(parsed) && parsed >= 1
                            ? String(parsed)
                            : "1"
                        );
                      }}
                      aria-label="Número de página a exportar en PNG"
                      className="motion-state h-8 w-20 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-mono text-on-surface tabular-nums focus:border-primary focus:outline-none disabled:opacity-50"
                    />
                  </label>
                }
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs text-on-surface-variant">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Procesamiento 100 % local · Sin conexión ni servidores</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConversionCardProps {
  icon: React.ReactNode;
  fromLabel: string;
  toLabel: string;
  title: string;
  description: string;
  buttonLabel: string;
  disabled: boolean;
  isActive: boolean;
  onSelect: () => void;
  extraControl?: React.ReactNode;
}

function ConversionCard({
  icon,
  fromLabel,
  toLabel,
  title,
  description,
  buttonLabel,
  disabled,
  isActive,
  onSelect,
  extraControl,
}: ConversionCardProps) {
  return (
    <div
      className={`motion-state flex flex-col justify-between gap-3.5 rounded-xl border p-4 ${
        isActive
          ? "border-primary bg-secondary-container/40 ring-1 ring-primary"
          : "border-outline-variant bg-surface-container-low hover:bg-surface-container/70"
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-container text-on-secondary-container">
              {icon}
            </div>
            <h3 className="font-display text-sm font-semibold text-on-surface truncate">
              {title}
            </h3>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-2 py-0.5 font-mono text-[11px] font-medium text-on-surface-variant">
            <span>{fromLabel}</span>
            <ArrowRight className="h-3 w-3 text-primary" aria-hidden="true" />
            <span className="text-on-surface">{toLabel}</span>
          </span>
        </div>

        <p className="text-xs leading-relaxed text-on-surface-variant">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
        {extraControl ?? <span />}
        <button
          type="button"
          disabled={disabled}
          onClick={onSelect}
          className="motion-state inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
        >
          {isActive ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Convirtiendo…</span>
            </>
          ) : (
            <>
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{buttonLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
