"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  X,
  Quote,
  Copy,
  Check,
  Loader2,
  AlertCircle,
  BookOpen,
} from "lucide-react";

export interface CitationSet {
  title: string;
  author: string;
  year: string;
  doi?: string | null;
  apa: string;
  ieee: string;
  bibtex: string;
}

interface CitationModalProps {
  open: boolean;
  onClose: () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any | null;
  fileName: string | null;
}

type CitationFormat = "apa" | "ieee" | "bibtex";

const TABS: { id: CitationFormat; label: string }[] = [
  { id: "apa", label: "APA 7" },
  { id: "ieee", label: "IEEE" },
  { id: "bibtex", label: "BibTeX" },
];

const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/;

function cleanFileTitle(fileName: string | null): string {
  if (!fileName) return "Documento sin título";
  const withoutExt = fileName.replace(/\.pdf$/i, "").trim();
  return withoutExt.replace(/[_-]+/g, " ").trim() || "Documento sin título";
}

function parsePdfYear(rawDate: unknown): string | null {
  if (typeof rawDate !== "string") return null;
  const match = rawDate.match(/(?:D:)?(\d{4})/);
  if (!match) return null;
  const yearNum = Number(match[1]);
  if (yearNum >= 1400 && yearNum <= 2100) {
    return match[1];
  }
  return null;
}

function formatApaAuthor(author: string): string {
  const cleaned = author.trim();
  if (!cleaned) return "";
  if (cleaned.includes(",")) return cleaned;
  const parts = cleaned.split(/\s+/);
  if (parts.length < 2) return cleaned;
  const lastName = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(" ");
  return `${lastName}, ${initials}`;
}

function formatIeeeAuthor(author: string): string {
  const cleaned = author.trim();
  if (!cleaned) return "";
  const parts = cleaned.split(/\s+/);
  if (parts.length < 2) return cleaned;
  const lastName = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(" ");
  return `${initials} ${lastName}`;
}

function buildBibtexKey(author: string, year: string, title: string): string {
  const authorWord =
    author
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "documento";
  const yearPart = year.replace(/[^0-9]/g, "") || "sf";
  const titleWord =
    title
      .trim()
      .split(/\s+/)
      .find((w) => w.length > 2)
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "pdf";
  return `${authorWord}${yearPart}${titleWord}`;
}

function buildCitationsFromMetadata(meta: {
  title: string;
  author: string;
  year: string;
  doi: string | null;
}): CitationSet {
  const { title, author, year, doi } = meta;
  const safeYear = year || "s. f.";
  const doiUrl = doi ? ` https://doi.org/${doi}` : "";

  const apaAuthor = formatApaAuthor(author);
  const apa = apaAuthor
    ? `${apaAuthor} (${safeYear}). ${title}.${doiUrl}`
    : `${title}. (${safeYear}).${doiUrl}`;

  const ieeeAuthor = formatIeeeAuthor(author);
  const ieeeDoi = doi ? `, doi: ${doi}.` : ".";
  const ieee = ieeeAuthor
    ? `${ieeeAuthor}, "${title}," ${safeYear}${ieeeDoi}`
    : `"${title}," ${safeYear}${ieeeDoi}`;

  const bibKey = buildBibtexKey(author, safeYear, title);
  const bibLines = [
    `@misc{${bibKey},`,
    ...(author ? [`  author = {${author}},`] : []),
    `  title = {{${title}}},`,
    `  year = {${safeYear}},`,
    ...(doi ? [`  doi = {${doi}},`] : []),
    "}",
  ];

  return {
    title,
    author,
    year,
    doi,
    apa,
    ieee,
    bibtex: bibLines.join("\n"),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function extractCitationsInlineFallback(pdfDoc: any, fileName: string | null): Promise<CitationSet> {
  let metaTitle = "";
  let metaAuthor = "";
  let metaYear = "";
  let detectedDoi: string | null = null;

  try {
    const meta = await pdfDoc.getMetadata();
    const info = (meta?.info ?? {}) as Record<string, unknown>;
    const xmp = meta?.metadata;

    const rawTitle =
      (typeof info.Title === "string" ? info.Title : "") ||
      (typeof xmp?.get === "function" ? String(xmp.get("dc:title") ?? "") : "");
    const rawAuthor =
      (typeof info.Author === "string" ? info.Author : "") ||
      (typeof xmp?.get === "function" ? String(xmp.get("dc:creator") ?? "") : "");

    if (rawTitle.trim() && !/^untitled$/i.test(rawTitle.trim())) {
      metaTitle = rawTitle.trim();
    }
    if (rawAuthor.trim()) {
      metaAuthor = rawAuthor.trim();
    }

    metaYear =
      parsePdfYear(info.CreationDate) ??
      parsePdfYear(info.ModDate) ??
      "";

    const xmpDoi =
      typeof xmp?.get === "function"
        ? String(xmp.get("prism:doi") ?? xmp.get("dc:identifier") ?? "")
        : "";
    const doiInMeta = xmpDoi.match(DOI_REGEX);
    if (doiInMeta) {
      detectedDoi = doiInMeta[1].replace(/[.,;)]+$/, "");
    }
  } catch {
    // Ignore metadata read errors and inspect first pages
  }

  const maxSamplePages = Math.min(pdfDoc?.numPages ?? 0, 2);
  let firstPageLines: string[] = [];

  for (let pageNum = 1; pageNum <= maxSamplePages; pageNum++) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let page: any = null;
    try {
      page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const items = (content?.items ?? []) as { str?: string; hasEOL?: boolean }[];
      const text = items
        .map((it) => `${it.str ?? ""}${it.hasEOL ? "\n" : " "}`)
        .join("");

      if (pageNum === 1) {
        firstPageLines = text
          .split(/\n+/)
          .map((line) => line.replace(/\s+/g, " ").trim())
          .filter((line) => line.length >= 6);
      }

      if (!detectedDoi) {
        const doiMatch = text.match(DOI_REGEX);
        if (doiMatch) {
          detectedDoi = doiMatch[1].replace(/[.,;)]+$/, "");
        }
      }

      if (!metaYear) {
        const yearMatch = text.match(/\b(19\d{2}|20\d{2})\b/);
        if (yearMatch) {
          metaYear = yearMatch[1];
        }
      }
    } catch {
      // Ignore per-page extraction error
    } finally {
      if (page && typeof page.cleanup === "function") {
        page.cleanup();
      }
    }
  }

  const resolvedTitle =
    metaTitle ||
    firstPageLines.find((line) => line.length >= 10 && line.length <= 180) ||
    cleanFileTitle(fileName);

  return buildCitationsFromMetadata({
    title: resolvedTitle,
    author: metaAuthor,
    year: metaYear,
    doi: detectedDoi,
  });
}

function normalizeCitationOutput(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw: any,
  fileName: string | null
): CitationSet {
  const title =
    String(raw?.title ?? raw?.metadata?.title ?? "").trim() ||
    cleanFileTitle(fileName);
  const author = String(raw?.author ?? raw?.metadata?.author ?? "").trim();
  const year = String(raw?.year ?? raw?.metadata?.year ?? "").trim();
  const rawDoi = raw?.doi ?? raw?.metadata?.doi ?? null;
  const doi = typeof rawDoi === "string" && rawDoi.trim() ? rawDoi.trim() : null;

  const fallback = buildCitationsFromMetadata({ title, author, year, doi });

  return {
    title,
    author,
    year,
    doi,
    apa: String(raw?.apa ?? raw?.apa7 ?? "").trim() || fallback.apa,
    ieee: String(raw?.ieee ?? "").trim() || fallback.ieee,
    bibtex: String(raw?.bibtex ?? "").trim() || fallback.bibtex,
  };
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== "undefined") {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      document.body.removeChild(textarea);
      return false;
    }
  }

  return false;
}

export function CitationModal({
  open,
  onClose,
  pdfDoc,
  fileName,
}: CitationModalProps) {
  const titleId = useId();
  const copyTimerRef = useRef<number | null>(null);

  const [activeTab, setActiveTab] = useState<CitationFormat>("apa");
  const [citations, setCitations] = useState<CitationSet | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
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

  useEffect(() => {
    if (!open || !pdfDoc) {
      setCitations(null);
      setIsLoading(false);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);

    const loadCitations = async () => {
      try {
        const mod = await import("@/lib/pdfExtras").catch(() => null);

        if (cancelled) return;

        if (mod && typeof mod.extractCitations === "function") {
          const externalResult = await mod.extractCitations(
            pdfDoc,
            fileName ?? "Documento PDF"
          );
          if (cancelled) return;
          setCitations(normalizeCitationOutput(externalResult, fileName));
        } else {
          const fallbackResult = await extractCitationsInlineFallback(
            pdfDoc,
            fileName
          );
          if (cancelled) return;
          setCitations(fallbackResult);
        }
      } catch {
        if (cancelled) return;
        try {
          const fallbackResult = await extractCitationsInlineFallback(
            pdfDoc,
            fileName
          );
          if (!cancelled) {
            setCitations(fallbackResult);
          }
        } catch {
          if (!cancelled) {
            setErrorMessage("No se pudieron extraer los metadatos de cita del PDF.");
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadCitations();

    return () => {
      cancelled = true;
    };
  }, [open, pdfDoc, fileName]);

  useEffect(() => {
    setCopied(false);
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const activeCitationText = citations ? citations[activeTab] : "";

  const handleCopy = async () => {
    if (!activeCitationText) return;
    const ok = await copyTextSafely(activeCitationText);
    if (!ok) return;

    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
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
      aria-labelledby={titleId}
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-xl flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
              <Quote className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-xl font-semibold text-on-surface leading-tight"
              >
                Generar cita bibliográfica
              </h2>
              <p className="mt-1 truncate text-sm text-on-surface-variant">
                {fileName
                  ? `Metadatos extraídos de ${fileName}`
                  : "Abre un PDF para obtener su cita en APA 7, IEEE o BibTeX."}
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
          {!pdfDoc ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant">
              <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>Abre un documento PDF para detectar sus datos y generar citas.</span>
            </div>
          ) : isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
              <p className="text-sm font-medium text-on-surface">
                Analizando metadatos del documento...
              </p>
            </div>
          ) : errorMessage ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : citations ? (
            <>
              {/* Detected metadata */}
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 space-y-2.5">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  Metadatos detectados
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div className="sm:col-span-2">
                    <dt className="text-on-surface-variant">Título</dt>
                    <dd className="mt-0.5 font-medium text-on-surface break-words">
                      {citations.title || "No detectado"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-on-surface-variant">Autor</dt>
                    <dd className="mt-0.5 font-medium text-on-surface break-words">
                      {citations.author || "No detectado"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-on-surface-variant">Año</dt>
                    <dd className="mt-0.5 font-medium text-on-surface tabular-nums">
                      {citations.year || "No detectado"}
                    </dd>
                  </div>
                  {citations.doi && (
                    <div className="sm:col-span-2">
                      <dt className="text-on-surface-variant">DOI</dt>
                      <dd className="mt-0.5 font-mono text-xs text-primary break-all">
                        {citations.doi}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* Format tabs */}
              <div className="space-y-3">
                <div
                  role="tablist"
                  aria-label="Formato de cita"
                  className="inline-flex w-full rounded-xl border border-outline-variant bg-surface-container-low p-1 gap-1"
                >
                  {TABS.map((tab) => {
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`motion-state flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? "bg-primary text-on-primary shadow-sm"
                            : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Citation output */}
                <div
                  role="tabpanel"
                  className="rounded-xl border border-outline-variant bg-surface-container-low p-4"
                >
                  <pre
                    className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface ${
                      activeTab === "bibtex" ? "font-mono text-xs" : "font-sans"
                    }`}
                  >
                    {activeCitationText}
                  </pre>
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant px-6 py-3.5 bg-surface-container-low/60">
          <button
            type="button"
            onClick={onClose}
            className="motion-state rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cerrar
          </button>

          {citations && (
            <button
              type="button"
              onClick={handleCopy}
              className={`motion-state inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium cursor-pointer ${
                copied
                  ? "status-chip-success"
                  : "bg-primary text-on-primary hover:opacity-90"
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>¡Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar cita</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
