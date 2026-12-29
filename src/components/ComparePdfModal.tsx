"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import diff from "fast-diff";
import {
  X,
  FileDiff,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FileText,
} from "lucide-react";

interface ComparePdfModalProps {
  open: boolean;
  onClose: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentPdfDoc: any | null;
  currentFileName: string | null;
}

interface DiffChunk {
  op: -1 | 0 | 1;
  text: string;
}

interface CompareResult {
  chunks: DiffChunk[];
  addedWords: number;
  deletedWords: number;
  identical: boolean;
}

interface RawTextItem {
  str?: string;
  hasEOL?: boolean;
}

const MAX_BMP_TOKENS = 60000;

function encodeTokenCodeUnit(index: number): string {
  // Skip UTF-16 surrogate range 0xD800..0xDFFF so every token stays a single code unit
  const code = index < 0xd7e0 ? 0x0020 + index : 0xe000 + (index - 0xd7e0);
  return String.fromCharCode(code);
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function coalesceChunks(rawChunks: DiffChunk[]): DiffChunk[] {
  const merged: DiffChunk[] = [];
  for (const chunk of rawChunks) {
    if (!chunk.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.op === chunk.op) {
      prev.text += chunk.text;
    } else {
      merged.push({ op: chunk.op, text: chunk.text });
    }
  }
  return merged;
}

function computeReadableDiff(baseText: string, comparedText: string): CompareResult {
  if (baseText === comparedText) {
    return {
      chunks: baseText ? [{ op: 0, text: baseText }] : [],
      addedWords: 0,
      deletedWords: 0,
      identical: true,
    };
  }

  const tokens1 = baseText.match(/\S+|\s+/g) ?? [];
  const tokens2 = comparedText.match(/\S+|\s+/g) ?? [];

  const tokenToChar = new Map<string, string>();
  const charToToken = new Map<string, string>();
  let nextIdx = 0;
  let exceededBmpLimit = false;

  const encode = (tokens: string[]): string => {
    let out = "";
    for (const token of tokens) {
      let ch = tokenToChar.get(token);
      if (ch === undefined) {
        if (nextIdx >= MAX_BMP_TOKENS) {
          exceededBmpLimit = true;
          return "";
        }
        ch = encodeTokenCodeUnit(nextIdx++);
        tokenToChar.set(token, ch);
        charToToken.set(ch, token);
      }
      out += ch;
    }
    return out;
  };

  const encoded1 = encode(tokens1);
  const encoded2 = exceededBmpLimit ? "" : encode(tokens2);

  let rawChunks: DiffChunk[];

  if (!exceededBmpLimit) {
    const tokenDiffs = diff(encoded1, encoded2);
    rawChunks = tokenDiffs.map(([op, encodedSegment]) => {
      let decoded = "";
      for (let i = 0; i < encodedSegment.length; i++) {
        decoded += charToToken.get(encodedSegment[i]) ?? "";
      }
      return { op, text: decoded };
    });
  } else {
    rawChunks = diff(baseText, comparedText).map(([op, text]) => ({ op, text }));
  }

  const chunks = coalesceChunks(rawChunks);
  let addedWords = 0;
  let deletedWords = 0;

  for (const chunk of chunks) {
    if (chunk.op === 1) {
      addedWords += countWords(chunk.text);
    } else if (chunk.op === -1) {
      deletedWords += countWords(chunk.text);
    }
  }

  const hasChanges = chunks.some((c) => c.op !== 0);

  return {
    chunks,
    addedWords,
    deletedWords,
    identical: !hasChanges || (addedWords === 0 && deletedWords === 0 && baseText.replace(/\s+/g, " ").trim() === comparedText.replace(/\s+/g, " ").trim()),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function extractPdfTextSequentially(pdfDoc: any): Promise<string> {
  const totalPages: number = pdfDoc?.numPages ?? 0;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let page: any = null;
    try {
      page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const items = (content?.items ?? []) as RawTextItem[];
      const parts: string[] = [];

      for (const item of items) {
        const str = item.str ?? "";
        if (str.length > 0) {
          parts.push(str);
        }
        parts.push(item.hasEOL ? "\n" : " ");
      }

      const normalizedPage = parts
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (normalizedPage.length > 0) {
        pageTexts.push(normalizedPage);
      }
    } finally {
      if (page && typeof page.cleanup === "function") {
        page.cleanup();
      }
    }
  }

  return pageTexts.join("\n\n");
}

export function ComparePdfModal({
  open,
  onClose,
  currentPdfDoc,
  currentFileName,
}: ComparePdfModalProps) {
  const titleId = useId();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeRunRef = useRef(0);

  const [secondFileName, setSecondFileName] = useState<string | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(false);

  const resetState = useCallback(() => {
    activeRunRef.current += 1;
    setSecondFileName(null);
    setIsComparing(false);
    setErrorMessage(null);
    setResult(null);
    setOnlyChanges(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  useEffect(() => {
    if (!open) {
      resetState();
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, resetState]);

  const handleSelectSecondFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file || !currentPdfDoc) return;

    const runId = ++activeRunRef.current;
    setSecondFileName(file.name);
    setErrorMessage(null);
    setResult(null);
    setIsComparing(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let secondDoc: any = null;

    try {
      const [baseText, buffer, pdfjsLib] = await Promise.all([
        extractPdfTextSequentially(currentPdfDoc),
        file.arrayBuffer(),
        import("pdfjs-dist"),
      ]);

      if (activeRunRef.current !== runId) return;

      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: "/pdfjs/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "/pdfjs/standard_fonts/",
        wasmUrl: "/pdfjs/wasm/",
      });

      secondDoc = await loadingTask.promise;
      if (activeRunRef.current !== runId) return;

      const comparedText = await extractPdfTextSequentially(secondDoc);
      if (activeRunRef.current !== runId) return;

      const computed = computeReadableDiff(baseText, comparedText);
      setResult(computed);
    } catch (error) {
      if (activeRunRef.current !== runId) return;
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "No se pudo leer el segundo PDF. Verifica que no esté dañado o protegido.";
      setErrorMessage(msg);
    } finally {
      if (secondDoc && typeof secondDoc.destroy === "function") {
        try {
          await secondDoc.destroy();
        } catch {
          // Ignore cleanup errors on temporary PDF document
        }
      }
      if (activeRunRef.current === runId) {
        setIsComparing(false);
      }
    }
  };

  const visibleChunks = useMemo(() => {
    if (!result) return [];
    if (!onlyChanges) return result.chunks;

    // Keep only changed chunks and short surrounding context snippets
    const filtered: DiffChunk[] = [];
    for (let i = 0; i < result.chunks.length; i++) {
      const chunk = result.chunks[i];
      if (chunk.op !== 0) {
        filtered.push(chunk);
        continue;
      }

      const prevChanged = i > 0 && result.chunks[i - 1].op !== 0;
      const nextChanged =
        i < result.chunks.length - 1 && result.chunks[i + 1].op !== 0;

      if (!prevChanged && !nextChanged) continue;

      if (chunk.text.length <= 120) {
        filtered.push(chunk);
      } else {
        const startPart = prevChanged ? chunk.text.slice(0, 50) : "";
        const endPart = nextChanged ? chunk.text.slice(-50) : "";
        const combined = [startPart, "...", endPart].filter(Boolean).join(" ");
        filtered.push({ op: 0, text: combined });
      }
    }
    return filtered;
  }, [result, onlyChanges]);

  if (!open) return null;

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
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
              <FileDiff className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-xl font-semibold text-on-surface leading-tight"
              >
                Comparar PDF
              </h2>
              <p className="mt-1 truncate text-sm text-on-surface-variant">
                {currentFileName
                  ? `Base: ${currentFileName} · Comparación local sin subir archivos`
                  : "Abre un PDF primero para compararlo con otro documento."}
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
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!currentPdfDoc ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant">
              <AlertCircle className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Necesitas tener un documento PDF abierto para compararlo con una segunda versión.
              </span>
            </div>
          ) : (
            <>
              {/* File picker card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
                    <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Segundo archivo PDF a comparar</span>
                  </div>
                  <p className="truncate text-sm font-medium text-on-surface">
                    {secondFileName ?? "Ningún archivo seleccionado"}
                  </p>
                </div>

                <div className="shrink-0">
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept="application/pdf"
                    onChange={handleSelectSecondFile}
                    disabled={isComparing}
                    className="sr-only"
                  />
                  <label
                    htmlFor={fileInputId}
                    className={`motion-state inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                      isComparing
                        ? "pointer-events-none opacity-60 bg-surface-container text-on-surface-variant"
                        : "bg-primary text-on-primary hover:opacity-90 cursor-pointer"
                    }`}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {secondFileName ? "Elegir otro PDF" : "Seleccionar PDF"}
                    </span>
                  </label>
                </div>
              </div>

              {/* Loading */}
              {isComparing && (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-10 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-display text-sm font-semibold text-on-surface">
                      Extrayendo y comparando texto...
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Procesando página por página en tu equipo.
                    </p>
                  </div>
                </div>
              )}

              {/* Error */}
              {errorMessage && !isComparing && (
                <div className="flex items-start gap-2.5 rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Result */}
              {result && !isComparing && (
                <div className="space-y-4">
                  {result.identical ? (
                    <div className="status-chip-success flex items-center gap-3 rounded-xl border border-outline-variant/40 px-4 py-4">
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <p className="text-sm font-medium">
                        No se detectaron diferencias de texto entre ambos PDFs.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Counters & filter */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="status-chip-success tabular-nums inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold">
                            <span>+{result.addedWords}</span>
                            <span>
                              {result.addedWords === 1
                                ? "palabra agregada"
                                : "palabras agregadas"}
                            </span>
                          </span>

                          <span className="tabular-nums inline-flex items-center gap-1.5 rounded-lg bg-error-container px-3 py-1 text-xs font-semibold text-on-error-container">
                            <span>−{result.deletedWords}</span>
                            <span>
                              {result.deletedWords === 1
                                ? "palabra eliminada"
                                : "palabras eliminadas"}
                            </span>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setOnlyChanges((prev) => !prev)}
                          aria-pressed={onlyChanges}
                          className={`motion-state rounded-lg border px-3 py-1 text-xs font-medium cursor-pointer ${
                            onlyChanges
                              ? "border-primary bg-secondary-container/70 text-primary"
                              : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container"
                          }`}
                        >
                          {onlyChanges ? "Mostrar todo el texto" : "Solo cambios"}
                        </button>
                      </div>

                      {/* Readable diff body */}
                      <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-low p-4">
                        <div className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-on-surface">
                          {visibleChunks.map((chunk, idx) => {
                            if (chunk.op === 1) {
                              return (
                                <ins
                                  key={idx}
                                  className="no-underline rounded px-0.5 bg-[var(--theme-success-bg)] text-[var(--theme-success-text)]"
                                >
                                  {chunk.text}
                                </ins>
                              );
                            }
                            if (chunk.op === -1) {
                              return (
                                <del
                                  key={idx}
                                  className="line-through rounded px-0.5 bg-error-container/85 text-on-error-container"
                                >
                                  {chunk.text}
                                </del>
                              );
                            }
                            return <span key={idx}>{chunk.text}</span>;
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-outline-variant px-6 py-3.5 bg-surface-container-low/60">
          <button
            type="button"
            onClick={onClose}
            className="motion-state rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
