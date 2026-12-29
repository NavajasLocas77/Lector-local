"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  FileDown,
  FileSpreadsheet,
  List,
  Maximize2,
  Minimize2,
  Plus,
  Presentation,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import type { PDFFont } from "@cantoo/pdf-lib";

export interface SlideItem {
  id: string;
  title: string;
  body: string;
  notes?: string;
}

export interface SlidesEditorProps {
  initialTitle?: string;
  initialSlides?: SlideItem[];
  onClose?: () => void;
}

type SlideThemeId = "indigo" | "dark" | "sepia" | "clean";

interface SlideTheme {
  id: SlideThemeId;
  label: string;
  bgHex: string;
  surfaceHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
  borderHex: string;
  isDark: boolean;
}

const SLIDE_THEMES: Record<SlideThemeId, SlideTheme> = {
  indigo: {
    id: "indigo",
    label: "Índigo académico",
    bgHex: "#FFFFFF",
    surfaceHex: "#F4F6FC",
    textHex: "#1A1B21",
    mutedHex: "#555D80",
    accentHex: "#20398F",
    borderHex: "#D6DCEE",
    isDark: false,
  },
  dark: {
    id: "dark",
    label: "Oscuro elegante",
    bgHex: "#181A24",
    surfaceHex: "#222534",
    textHex: "#ECEEF8",
    mutedHex: "#A6AEC9",
    accentHex: "#B7C4FF",
    borderHex: "#31364A",
    isDark: true,
  },
  sepia: {
    id: "sepia",
    label: "Cálido editorial",
    bgHex: "#F4ECD8",
    surfaceHex: "#EBE1C8",
    textHex: "#3B3126",
    mutedHex: "#6C5D4A",
    accentHex: "#7A4B2A",
    borderHex: "#D4C6A8",
    isDark: false,
  },
  clean: {
    id: "clean",
    label: "Minimalista",
    bgHex: "#FFFFFF",
    surfaceHex: "#F5F5F7",
    textHex: "#1A1B21",
    mutedHex: "#686A75",
    accentHex: "#1A1B21",
    borderHex: "#E0E1E8",
    isDark: false,
  },
};

const THEME_LIST: SlideTheme[] = [
  SLIDE_THEMES.indigo,
  SLIDE_THEMES.dark,
  SLIDE_THEMES.sepia,
  SLIDE_THEMES.clean,
];

interface ParsedBodyLine {
  isBullet: boolean;
  text: string;
}

function makeSlideId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createDefaultSlides(): SlideItem[] {
  return [
    {
      id: makeSlideId(),
      title: "Título de la presentación",
      body: "- Idea principal o subtítulo\n- Objetivo clave de la exposición\n- Autor o contexto",
      notes: "Presenta el tema principal en 30 segundos antes de avanzar.",
    },
    {
      id: makeSlideId(),
      title: "Puntos clave",
      body: "- Primer hallazgo o argumento\n- Segundo punto de desarrollo\n- Conclusión o siguiente paso",
      notes: "",
    },
  ];
}

function normalizeInitialSlides(initialSlides?: SlideItem[]): SlideItem[] {
  if (!initialSlides || initialSlides.length === 0) {
    return createDefaultSlides();
  }
  return initialSlides.map((slide) => ({
    id: slide.id || makeSlideId(),
    title: slide.title ?? "",
    body: slide.body ?? "",
    notes: slide.notes ?? "",
  }));
}

function parseBodyLines(body: string): ParsedBodyLine[] {
  return body.split(/\r?\n/).map((raw) => {
    const bulletMatch = raw.match(/^\s*(?:[-*•–])\s+(.*)$/);
    if (bulletMatch) {
      return { isBullet: true, text: bulletMatch[1] };
    }
    return { isBullet: false, text: raw };
  });
}

function sanitizeFileBase(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, "_");
  return cleaned || "Presentacion";
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stripHexHash(hex: string): string {
  return hex.replace(/^#/, "");
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = stripHexHash(hex);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function sanitizeForStandardFont(text: string, font: PDFFont): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    let safe = "";
    for (const char of text) {
      if (char === "\t") {
        safe += "  ";
        continue;
      }
      try {
        font.encodeText(char);
        safe += char;
      } catch {
        safe += "?";
      }
    }
    return safe;
  }
}

function wrapPdfText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safeText = sanitizeForStandardFont(text, font);
  if (!safeText.trim()) return [""];
  const words = safeText.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  const effectiveWidth = Math.max(fontSize, maxWidth);

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= effectiveWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    if (font.widthOfTextAtSize(word, fontSize) <= effectiveWidth) {
      current = word;
    } else {
      let chunk = "";
      for (const ch of word) {
        const next = chunk + ch;
        if (chunk && font.widthOfTextAtSize(next, fontSize) > effectiveWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk = next;
        }
      }
      current = chunk;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export function SlidesEditor({
  initialTitle = "Presentación sin título",
  initialSlides,
  onClose,
}: SlidesEditorProps) {
  const [deckTitle, setDeckTitle] = useState(initialTitle);
  const [slides, setSlides] = useState<SlideItem[]>(() =>
    normalizeInitialSlides(initialSlides)
  );
  const [activeSlideId, setActiveSlideId] = useState<string>(
    () => normalizeInitialSlides(initialSlides)[0]?.id ?? ""
  );
  const [themeId, setThemeId] = useState<SlideThemeId>("indigo");
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [isPresenting, setIsPresenting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExportingPptx, setIsExportingPptx] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const presentContainerRef = useRef<HTMLDivElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const theme = SLIDE_THEMES[themeId];

  const activeIndex = useMemo(() => {
    const idx = slides.findIndex((s) => s.id === activeSlideId);
    return idx >= 0 ? idx : 0;
  }, [slides, activeSlideId]);

  const activeSlide = slides[activeIndex] ?? slides[0];

  useEffect(() => {
    if (!slides.some((s) => s.id === activeSlideId) && slides[0]) {
      setActiveSlideId(slides[0].id);
    }
  }, [slides, activeSlideId]);

  const showToast = useCallback((message: string) => {
    setExportStatus(message);
  }, []);

  useEffect(() => {
    if (!exportStatus) return;
    const timer = window.setTimeout(() => setExportStatus(null), 3200);
    return () => window.clearTimeout(timer);
  }, [exportStatus]);

  const updateActiveSlide = useCallback(
    (patch: Partial<SlideItem>) => {
      if (!activeSlide) return;
      setSlides((prev) =>
        prev.map((s) => (s.id === activeSlide.id ? { ...s, ...patch } : s))
      );
    },
    [activeSlide]
  );

  const handleAddSlide = useCallback(() => {
    const newSlide: SlideItem = {
      id: makeSlideId(),
      title: `Diapositiva ${slides.length + 1}`,
      body: "- Punto principal\n- Detalle de apoyo",
      notes: "",
    };
    setSlides((prev) => {
      const next = [...prev];
      next.splice(activeIndex + 1, 0, newSlide);
      return next;
    });
    setActiveSlideId(newSlide.id);
  }, [activeIndex, slides.length]);

  const handleDuplicateSlide = useCallback(() => {
    if (!activeSlide) return;
    const duplicate: SlideItem = {
      id: makeSlideId(),
      title: activeSlide.title ? `${activeSlide.title} (copia)` : "Copia",
      body: activeSlide.body,
      notes: activeSlide.notes ?? "",
    };
    setSlides((prev) => {
      const next = [...prev];
      next.splice(activeIndex + 1, 0, duplicate);
      return next;
    });
    setActiveSlideId(duplicate.id);
  }, [activeIndex, activeSlide]);

  const handleDeleteSlide = useCallback(() => {
    if (slides.length <= 1 || !activeSlide) return;
    const nextSlides = slides.filter((s) => s.id !== activeSlide.id);
    const fallback = nextSlides[Math.min(activeIndex, nextSlides.length - 1)];
    setSlides(nextSlides);
    if (fallback) {
      setActiveSlideId(fallback.id);
    }
  }, [activeIndex, activeSlide, slides]);

  const handleMoveSlide = useCallback(
    (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= slides.length) return;
      setSlides((prev) => {
        const next = [...prev];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      });
    },
    [slides.length]
  );

  const handleInsertBullet = useCallback(() => {
    if (!activeSlide) return;
    const textarea = bodyTextareaRef.current;
    const currentBody = activeSlide.body;
    if (!textarea) {
      const prefix = currentBody && !currentBody.endsWith("\n") ? "\n" : "";
      updateActiveSlide({ body: `${currentBody}${prefix}- ` });
      return;
    }

    const start = textarea.selectionStart ?? currentBody.length;
    const end = textarea.selectionEnd ?? currentBody.length;
    const before = currentBody.slice(0, start);
    const after = currentBody.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith("\n");
    const insertion = `${needsNewline ? "\n" : ""}- `;
    const nextBody = `${before}${insertion}${after}`;
    updateActiveSlide({ body: nextBody });

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = before.length + insertion.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }, [activeSlide, updateActiveSlide]);

  const goToSlideOffset = useCallback(
    (delta: number) => {
      setSlides((currentSlides) => {
        const idx = currentSlides.findIndex((s) => s.id === activeSlideId);
        const safeIdx = idx >= 0 ? idx : 0;
        const nextIdx = Math.max(
          0,
          Math.min(currentSlides.length - 1, safeIdx + delta)
        );
        const target = currentSlides[nextIdx];
        if (target) setActiveSlideId(target.id);
        return currentSlides;
      });
    },
    [activeSlideId]
  );

  const enterPresentation = useCallback(() => {
    setIsPresenting(true);
    requestAnimationFrame(() => {
      const el = presentContainerRef.current;
      if (el && typeof el.requestFullscreen === "function") {
        el.requestFullscreen().catch(() => {
          // Si WebView bloquea Fullscreen API, mantenemos el modo pantalla completa por overlay.
        });
      }
    });
  }, []);

  const exitPresentation = useCallback(() => {
    if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
      document.exitFullscreen().catch(() => {});
    }
    setIsPresenting(false);
  }, []);

  useEffect(() => {
    if (!isPresenting) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        exitPresentation();
        return;
      }
      if (
        event.key === "ArrowRight" ||
        event.key === "PageDown" ||
        event.key === " "
      ) {
        event.preventDefault();
        goToSlideOffset(1);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        goToSlideOffset(-1);
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsPresenting(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [exitPresentation, goToSlideOffset, isPresenting]);

  const handleExportPptx = useCallback(async () => {
    if (isExportingPptx || slides.length === 0) return;
    setIsExportingPptx(true);
    try {
      const pptxModule = await import("pptxgenjs");
      const PptxGenJS = pptxModule.default;
      const pptx = new PptxGenJS();

      pptx.layout = "LAYOUT_16x9";
      pptx.title = deckTitle.trim() || "Presentación";
      pptx.subject = "Presentación generada localmente";

      const bgColor = stripHexHash(theme.bgHex);
      const textColor = stripHexHash(theme.textHex);
      const mutedColor = stripHexHash(theme.mutedHex);
      const accentColor = stripHexHash(theme.accentHex);
      const total = slides.length;

      slides.forEach((slideData, idx) => {
        const slide = pptx.addSlide();
        slide.background = { color: bgColor };

        // Franja superior de acento (10" x 0.08" para 16:9 estándar)
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10,
          h: 0.08,
          fill: { color: accentColor },
          line: { color: accentColor, width: 0 },
        });

        // Título de la diapositiva
        slide.addText(slideData.title.trim() || `Diapositiva ${idx + 1}`, {
          x: 0.7,
          y: 0.45,
          w: 8.6,
          h: 0.85,
          fontFace: "Calibri",
          fontSize: 28,
          bold: true,
          color: textColor,
          valign: "top",
          margin: 0,
        });

        // Línea divisoria sutil bajo el título
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.7,
          y: 1.32,
          w: 1.4,
          h: 0.04,
          fill: { color: accentColor },
          line: { color: accentColor, width: 0 },
        });

        // Contenido y viñetas
        const parsedLines = parseBodyLines(slideData.body);
        const textItems = parsedLines
          .filter((line, lineIdx) => line.text.trim().length > 0 || lineIdx === 0)
          .map((line) => ({
            text: line.text || " ",
            options: {
              bullet: line.isBullet ? { type: "bullet" as const } : false,
              breakLine: true,
              paraSpaceAfter: 8,
              color: textColor,
              fontFace: "Calibri",
              fontSize: 18,
            },
          }));

        if (textItems.length > 0) {
          slide.addText(textItems, {
            x: 0.7,
            y: 1.65,
            w: 8.6,
            h: 3.25,
            valign: "top",
            margin: 0,
          });
        }

        // Pie de página: título + numeración
        slide.addText(deckTitle.trim() || "Presentación", {
          x: 0.7,
          y: 5.15,
          w: 6.5,
          h: 0.3,
          fontFace: "Calibri",
          fontSize: 10,
          color: mutedColor,
          margin: 0,
        });

        slide.addText(`${idx + 1} / ${total}`, {
          x: 7.5,
          y: 5.15,
          w: 1.8,
          h: 0.3,
          fontFace: "Calibri",
          fontSize: 10,
          color: mutedColor,
          align: "right",
          margin: 0,
        });

        if (slideData.notes && slideData.notes.trim().length > 0) {
          slide.addNotes(slideData.notes.trim());
        }
      });

      const rawOutput = await pptx.write({ outputType: "blob" });
      const blob =
        rawOutput instanceof Blob
          ? rawOutput
          : new Blob([rawOutput as BlobPart], {
              type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            });

      triggerBlobDownload(blob, `${sanitizeFileBase(deckTitle)}.pptx`);
      showToast("PowerPoint (.pptx) exportado");
    } catch (error) {
      console.error("Error exportando PPTX:", error);
      showToast("No se pudo exportar el .pptx");
    } finally {
      setIsExportingPptx(false);
    }
  }, [deckTitle, isExportingPptx, showToast, slides, theme]);

  const handleExportPdf = useCallback(async () => {
    if (isExportingPdf || slides.length === 0) return;
    setIsExportingPdf(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("@cantoo/pdf-lib");
      const pdfDoc = await PDFDocument.create();
      pdfDoc.setTitle(deckTitle.trim() || "Presentación");

      const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      // Formato horizontal exacto 16:9 (960 x 540 pt)
      const PAGE_W = 960;
      const PAGE_H = 540;
      const MARGIN_X = 64;
      const CONTENT_W = PAGE_W - MARGIN_X * 2;
      const BOTTOM_LIMIT = 64;

      const [bgR, bgG, bgB] = hexToRgbTuple(theme.bgHex);
      const [textR, textG, textB] = hexToRgbTuple(theme.textHex);
      const [mutedR, mutedG, mutedB] = hexToRgbTuple(theme.mutedHex);
      const [accentR, accentG, accentB] = hexToRgbTuple(theme.accentHex);

      const bgColor = rgb(bgR, bgG, bgB);
      const textColor = rgb(textR, textG, textB);
      const mutedColor = rgb(mutedR, mutedG, mutedB);
      const accentColor = rgb(accentR, accentG, accentB);

      const total = slides.length;
      const footerTitle = sanitizeForStandardFont(
        deckTitle.trim() || "Presentación",
        regularFont
      );

      slides.forEach((slideData, idx) => {
        const page = pdfDoc.addPage([PAGE_W, PAGE_H]);

        // Fondo de la diapositiva
        page.drawRectangle({
          x: 0,
          y: 0,
          width: PAGE_W,
          height: PAGE_H,
          color: bgColor,
        });

        // Franja superior de acento
        page.drawRectangle({
          x: 0,
          y: PAGE_H - 8,
          width: PAGE_W,
          height: 8,
          color: accentColor,
        });

        // Título con ajuste de líneas
        const titleText = slideData.title.trim() || `Diapositiva ${idx + 1}`;
        const titleFontSize = 30;
        const titleLineHeight = 36;
        const titleLines = wrapPdfText(
          titleText,
          boldFont,
          titleFontSize,
          CONTENT_W
        ).slice(0, 2);

        let cursorY = PAGE_H - 68;
        for (const line of titleLines) {
          page.drawText(line, {
            x: MARGIN_X,
            y: cursorY,
            size: titleFontSize,
            font: boldFont,
            color: textColor,
          });
          cursorY -= titleLineHeight;
        }

        // Barra decorativa bajo el título
        page.drawRectangle({
          x: MARGIN_X,
          y: cursorY + 14,
          width: 112,
          height: 3.5,
          color: accentColor,
        });

        cursorY -= 22;

        // Cuerpo y viñetas
        const bodyFontSize = 18;
        const bodyLineHeight = 26;
        const bulletIndent = 20;
        const parsedLines = parseBodyLines(slideData.body);

        for (const item of parsedLines) {
          if (cursorY < BOTTOM_LIMIT) break;

          if (!item.text.trim()) {
            cursorY -= 12;
            continue;
          }

          const lineMaxW = item.isBullet ? CONTENT_W - bulletIndent : CONTENT_W;
          const wrapped = wrapPdfText(item.text, regularFont, bodyFontSize, lineMaxW);

          wrapped.forEach((line, lineIdx) => {
            if (cursorY < BOTTOM_LIMIT) return;
            if (item.isBullet && lineIdx === 0) {
              page.drawCircle({
                x: MARGIN_X + 6,
                y: cursorY + 5.5,
                size: 3.2,
                color: accentColor,
              });
            }
            page.drawText(line, {
              x: MARGIN_X + (item.isBullet ? bulletIndent : 0),
              y: cursorY,
              size: bodyFontSize,
              font: regularFont,
              color: textColor,
            });
            cursorY -= bodyLineHeight;
          });

          cursorY -= 6;
        }

        // Pie de página con título y numeración
        page.drawText(footerTitle, {
          x: MARGIN_X,
          y: 26,
          size: 11,
          font: regularFont,
          color: mutedColor,
        });

        const pageCounter = `${idx + 1} / ${total}`;
        const counterWidth = regularFont.widthOfTextAtSize(pageCounter, 11);
        page.drawText(pageCounter, {
          x: PAGE_W - MARGIN_X - counterWidth,
          y: 26,
          size: 11,
          font: regularFont,
          color: mutedColor,
        });
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes as BlobPart], { type: "application/pdf" });
      triggerBlobDownload(blob, `${sanitizeFileBase(deckTitle)}.pdf`);
      showToast("PDF 16:9 exportado");
    } catch (error) {
      console.error("Error exportando PDF:", error);
      showToast("No se pudo exportar el PDF");
    } finally {
      setIsExportingPdf(false);
    }
  }, [deckTitle, isExportingPdf, showToast, slides, theme]);

  const activeBodyLines = useMemo(
    () => parseBodyLines(activeSlide?.body ?? ""),
    [activeSlide?.body]
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-surface text-on-surface">
      {/* Barra superior */}
      <header className="shrink-0 border-b border-outline-variant/80 bg-surface-container-lowest px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Cerrar editor de diapositivas"
              className="motion-state inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Presentation className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={deckTitle}
            onChange={(e) => setDeckTitle(e.target.value)}
            aria-label="Título de la presentación"
            spellCheck={true}
            placeholder="Presentación sin título"
            className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-on-surface hover:border-outline-variant focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>

        {/* Selector de tema + acciones */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-low px-2 h-8"
            role="group"
            aria-label="Tema de la presentación"
          >
            <span className="text-[11px] font-medium text-on-surface-variant mr-1 hidden sm:inline">
              Tema:
            </span>
            {THEME_LIST.map((item) => {
              const selected = item.id === themeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setThemeId(item.id)}
                  title={item.label}
                  aria-pressed={selected}
                  className={`motion-state inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                    selected
                      ? "bg-primary text-on-primary shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/15 shrink-0"
                    style={{
                      backgroundColor: item.bgHex,
                      boxShadow: `inset 0 0 0 2px ${item.accentHex}`,
                    }}
                  />
                  <span className="hidden md:inline">{item.label.split(" ")[0]}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleAddSlide}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva diapositiva
          </button>

          <button
            type="button"
            onClick={handleDuplicateSlide}
            title="Duplicar diapositiva actual"
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Duplicar</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteSlide}
            disabled={slides.length <= 1}
            title="Eliminar diapositiva actual"
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-error hover:text-error disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Eliminar</span>
          </button>

          <div className="h-5 w-px bg-outline-variant/70 mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={enterPresentation}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Presentar
          </button>

          <button
            type="button"
            onClick={handleExportPptx}
            disabled={isExportingPptx}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {isExportingPptx ? "Exportando..." : "Exportar .pptx"}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            {isExportingPdf ? "Exportando..." : "Exportar PDF"}
          </button>
        </div>
      </header>

      {/* Notificación discreta de exportación */}
      {exportStatus && (
        <div className="shrink-0 bg-surface-container-low border-b border-outline-variant/60 px-4 py-1.5 text-xs font-medium text-primary flex items-center justify-between">
          <span>{exportStatus}</span>
          <button
            type="button"
            onClick={() => setExportStatus(null)}
            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Cuerpo principal: panel izquierdo de miniaturas + lienzo central */}
      <div className="flex flex-1 min-h-0 overflow-hidden bg-surface-container-low">
        {/* Panel izquierdo con miniaturas numeradas */}
        <aside className="w-56 shrink-0 border-r border-outline-variant/80 bg-surface-container-lowest flex flex-col min-h-0">
          <div className="shrink-0 px-3 py-2 border-b border-outline-variant/60 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Diapositivas
            </span>
            <span className="tabular-nums text-[11px] text-on-surface-variant">
              {slides.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            {slides.map((slide, idx) => {
              const isActive = slide.id === activeSlide?.id;
              const previewLines = parseBodyLines(slide.body)
                .filter((l) => l.text.trim().length > 0)
                .slice(0, 3);

              return (
                <div
                  key={slide.id}
                  className={`group rounded-lg border p-1.5 motion-state ${
                    isActive
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "border-outline-variant/80 bg-surface-container-low/50 hover:border-outline"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 px-0.5">
                    <span
                      className={`tabular-nums text-[11px] font-semibold ${
                        isActive ? "text-primary" : "text-on-surface-variant"
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleMoveSlide(idx, -1)}
                        disabled={idx === 0}
                        title="Subir diapositiva"
                        className="p-0.5 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveSlide(idx, 1)}
                        disabled={idx === slides.length - 1}
                        title="Bajar diapositiva"
                        className="p-0.5 rounded text-on-surface-variant hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveSlideId(slide.id)}
                    className="w-full text-left cursor-pointer focus:outline-none"
                  >
                    <div
                      className="aspect-video w-full rounded overflow-hidden border p-2 flex flex-col justify-between relative"
                      style={{
                        backgroundColor: theme.bgHex,
                        color: theme.textHex,
                        borderColor: theme.borderHex,
                      }}
                    >
                      <div
                        className="absolute top-0 left-0 right-0 h-0.5"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                      <div className="space-y-1 overflow-hidden">
                        <p className="text-[10px] font-bold leading-tight truncate">
                          {slide.title.trim() || `Diapositiva ${idx + 1}`}
                        </p>
                        <div className="space-y-0.5">
                          {previewLines.length > 0 ? (
                            previewLines.map((line, lineIdx) => (
                              <p
                                key={lineIdx}
                                className="text-[8px] leading-tight truncate opacity-80"
                              >
                                {line.isBullet ? `• ${line.text}` : line.text}
                              </p>
                            ))
                          ) : (
                            <p
                              className="text-[8px] italic"
                              style={{ color: theme.mutedHex }}
                            >
                              Sin contenido
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className="text-[7px] tabular-nums self-end"
                        style={{ color: theme.mutedHex }}
                      >
                        {idx + 1} / {slides.length}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Área central: lienzo 16:9 + notas del presentador */}
        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-8 flex flex-col items-center justify-center">
            {activeSlide && (
              <div className="w-full max-w-4xl">
                {/* Mini barra auxiliar de edición sobre el lienzo */}
                <div className="mb-2 flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="tabular-nums font-medium">
                    Diapositiva {activeIndex + 1} de {slides.length} · 16:9
                  </span>
                  <button
                    type="button"
                    onClick={handleInsertBullet}
                    className="motion-state inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-lowest px-2 py-0.5 text-[11px] font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <List className="h-3 w-3" />
                    Agregar viñeta
                  </button>
                </div>

                {/* Lienzo 16:9 editable */}
                <div
                  className="aspect-video w-full rounded-xl overflow-hidden shadow-lg border relative flex flex-col justify-between p-6 sm:p-10 transition-colors"
                  style={{
                    backgroundColor: theme.bgHex,
                    color: theme.textHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  {/* Acento superior */}
                  <div
                    className="absolute top-0 left-0 right-0 h-1.5"
                    style={{ backgroundColor: theme.accentHex }}
                  />

                  <div className="flex-1 flex flex-col min-h-0 pt-1">
                    <input
                      type="text"
                      value={activeSlide.title}
                      onChange={(e) => updateActiveSlide({ title: e.target.value })}
                      spellCheck={true}
                      placeholder="Escribe el título de la diapositiva..."
                      className="w-full bg-transparent text-xl sm:text-3xl font-bold tracking-tight focus:outline-none placeholder:opacity-45"
                      style={{ color: theme.textHex }}
                    />

                    <div
                      className="mt-3 mb-4 h-1 w-20 rounded-full shrink-0"
                      style={{ backgroundColor: theme.accentHex }}
                    />

                    <textarea
                      ref={bodyTextareaRef}
                      value={activeSlide.body}
                      onChange={(e) => updateActiveSlide({ body: e.target.value })}
                      spellCheck={true}
                      placeholder="Escribe el contenido o usa guiones (- ) para crear viñetas..."
                      className="w-full flex-1 min-h-0 resize-none bg-transparent text-sm sm:text-lg leading-relaxed focus:outline-none placeholder:opacity-45"
                      style={{ color: theme.textHex }}
                    />
                  </div>

                  {/* Pie de la diapositiva */}
                  <div
                    className="shrink-0 pt-3 flex items-center justify-between text-xs border-t"
                    style={{
                      color: theme.mutedHex,
                      borderColor: theme.borderHex,
                    }}
                  >
                    <span className="truncate max-w-[75%]">
                      {deckTitle.trim() || "Presentación"}
                    </span>
                    <span className="tabular-nums font-medium">
                      {activeIndex + 1} / {slides.length}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sección colapsable de Notas del presentador */}
          <section className="shrink-0 border-t border-outline-variant/80 bg-surface-container-lowest">
            <button
              type="button"
              onClick={() => setNotesExpanded((prev) => !prev)}
              className="w-full px-4 py-2 flex items-center justify-between text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/60 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                {notesExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <StickyNote className="h-3.5 w-3.5" />
                Notas del presentador
                {activeSlide?.notes?.trim() ? (
                  <span className="ml-1 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    Con notas
                  </span>
                ) : null}
              </span>
              <span className="text-[11px] text-on-surface-variant">
                {notesExpanded ? "Ocultar" : "Mostrar"}
              </span>
            </button>

            {notesExpanded && activeSlide && (
              <div className="px-4 pb-3">
                <textarea
                  value={activeSlide.notes ?? ""}
                  onChange={(e) => updateActiveSlide({ notes: e.target.value })}
                  spellCheck={true}
                  rows={3}
                  placeholder="Anota ideas clave, tiempos o recordatorios para exponer esta diapositiva..."
                  className="w-full resize-y rounded-md border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                />
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Modo Presentación en pantalla completa */}
      {isPresenting && activeSlide && (
        <div
          ref={presentContainerRef}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black p-4 sm:p-8 select-none"
        >
          <div className="w-full max-w-6xl aspect-video rounded-xl overflow-hidden shadow-2xl relative flex flex-col justify-between p-8 sm:p-14"
            style={{
              backgroundColor: theme.bgHex,
              color: theme.textHex,
            }}
          >
            <div
              className="absolute top-0 left-0 right-0 h-2"
              style={{ backgroundColor: theme.accentHex }}
            />

            <div className="flex-1 flex flex-col min-h-0 pt-2">
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
                {activeSlide.title.trim() || `Diapositiva ${activeIndex + 1}`}
              </h1>

              <div
                className="mt-4 mb-6 h-1.5 w-28 rounded-full shrink-0"
                style={{ backgroundColor: theme.accentHex }}
              />

              <div className="flex-1 overflow-y-auto space-y-3 text-lg sm:text-2xl leading-relaxed">
                {activeBodyLines.map((line, idx) => {
                  if (!line.text.trim()) {
                    return <div key={idx} className="h-3" />;
                  }
                  if (line.isBullet) {
                    return (
                      <div key={idx} className="flex items-start gap-3">
                        <span
                          className="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: theme.accentHex }}
                        />
                        <span>{line.text}</span>
                      </div>
                    );
                  }
                  return <p key={idx}>{line.text}</p>;
                })}
              </div>
            </div>

            <div
              className="shrink-0 pt-4 flex items-center justify-between text-sm border-t"
              style={{
                color: theme.mutedHex,
                borderColor: theme.borderHex,
              }}
            >
              <span>{deckTitle.trim() || "Presentación"}</span>
              <span className="tabular-nums font-medium">
                {activeIndex + 1} / {slides.length}
              </span>
            </div>
          </div>

          {/* Controles flotantes discretos */}
          <div className="mt-4 flex items-center gap-3 rounded-full bg-white/10 px-4 py-1.5 text-white backdrop-blur-md">
            <button
              type="button"
              onClick={() => goToSlideOffset(-1)}
              disabled={activeIndex === 0}
              title="Diapositiva anterior (←)"
              className="p-1.5 rounded-full hover:bg-white/15 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="tabular-nums text-xs font-medium px-1">
              {activeIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() => goToSlideOffset(1)}
              disabled={activeIndex === slides.length - 1}
              title="Siguiente diapositiva (→)"
              className="p-1.5 rounded-full hover:bg-white/15 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <div className="h-4 w-px bg-white/25 mx-1" />
            <button
              type="button"
              onClick={exitPresentation}
              title="Salir de la presentación (Esc)"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium hover:bg-white/15 cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Salir (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SlidesEditor;
