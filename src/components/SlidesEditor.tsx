"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileDown,
  FileSpreadsheet,
  ImagePlus,
  Layers,
  List,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Presentation,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import type { PDFDocument, PDFFont, PDFImage } from "@cantoo/pdf-lib";

export interface SlideItem {
  id: string;
  title: string;
  body: string;
  notes?: string;
  layout?: "title" | "content" | "two-column" | "title-only";
  bodyRight?: string;
  imageDataUrl?: string;
}

export interface SlidesEditorProps {
  initialTitle?: string;
  initialSlides?: SlideItem[];
  onClose?: () => void;
}

type SlideLayout = NonNullable<SlideItem["layout"]>;
type RibbonTabId = "home" | "insert" | "design" | "present";
type PresentationTransition = "none" | "fade" | "slide";
type SlideThemeId = "indigo" | "dark" | "sepia" | "clean";

interface SlideTheme {
  id: SlideThemeId;
  shortLabel: string;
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
    shortLabel: "Índigo",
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
    shortLabel: "Oscuro",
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
    shortLabel: "Sepia",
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
    shortLabel: "Minimalista",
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

const LAYOUT_OPTIONS: Array<{ id: SlideLayout; label: string }> = [
  { id: "title", label: "Título" },
  { id: "content", label: "Título y contenido" },
  { id: "two-column", label: "Dos columnas" },
  { id: "title-only", label: "Solo título" },
];

const RIBBON_TABS: Array<{ id: RibbonTabId; label: string }> = [
  { id: "home", label: "Inicio" },
  { id: "insert", label: "Insertar" },
  { id: "design", label: "Diseño" },
  { id: "present", label: "Presentar" },
];

const TRANSITION_OPTIONS: Array<{
  id: PresentationTransition;
  label: string;
}> = [
  { id: "none", label: "Ninguna" },
  { id: "fade", label: "Fundido" },
  { id: "slide", label: "Deslizar" },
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
      layout: "title",
      bodyRight: "",
    },
    {
      id: makeSlideId(),
      title: "Puntos clave",
      body: "- Primer hallazgo o argumento\n- Segundo punto de desarrollo\n- Conclusión o siguiente paso",
      notes: "",
      layout: "content",
      bodyRight: "",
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
    layout: slide.layout ?? "content",
    bodyRight: slide.bodyRight ?? "",
    imageDataUrl: slide.imageDataUrl,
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

async function dataUrlToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width || 800;
        canvas.height = img.naturalHeight || img.height || 600;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(async (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          const buffer = await blob.arrayBuffer();
          resolve(new Uint8Array(buffer));
        }, "image/png");
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function embedSlideImageForPdf(
  pdfDoc: PDFDocument,
  dataUrl: string
): Promise<PDFImage | null> {
  try {
    if (dataUrl.startsWith("data:image/png")) {
      return await pdfDoc.embedPng(dataUrl);
    }
    if (
      dataUrl.startsWith("data:image/jpeg") ||
      dataUrl.startsWith("data:image/jpg")
    ) {
      return await pdfDoc.embedJpg(dataUrl);
    }
    const pngBytes = await dataUrlToPngBytes(dataUrl);
    if (!pngBytes) return null;
    return await pdfDoc.embedPng(pngBytes);
  } catch {
    return null;
  }
}

function LayoutWireframeIcon({ layout }: { layout: SlideLayout }) {
  return (
    <svg
      viewBox="0 0 28 18"
      className="h-3.5 w-5 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="0.75"
        y="0.75"
        width="26.5"
        height="16.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.3"
        opacity="0.75"
      />
      {layout === "title" && (
        <>
          <rect x="6" y="5.5" width="16" height="2.4" rx="1" fill="currentColor" />
          <rect
            x="9"
            y="10"
            width="10"
            height="1.6"
            rx="0.8"
            fill="currentColor"
            opacity="0.5"
          />
        </>
      )}
      {layout === "content" && (
        <>
          <rect x="3.5" y="3.5" width="13" height="2.2" rx="1" fill="currentColor" />
          <rect
            x="3.5"
            y="7.8"
            width="21"
            height="6.2"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.1"
            opacity="0.6"
          />
        </>
      )}
      {layout === "two-column" && (
        <>
          <rect x="3.5" y="3.5" width="13" height="2.2" rx="1" fill="currentColor" />
          <rect
            x="3.5"
            y="7.8"
            width="9.5"
            height="6.2"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.1"
            opacity="0.6"
          />
          <rect
            x="15"
            y="7.8"
            width="9.5"
            height="6.2"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.1"
            opacity="0.6"
          />
        </>
      )}
      {layout === "title-only" && (
        <rect x="3.5" y="4" width="16" height="2.6" rx="1" fill="currentColor" />
      )}
    </svg>
  );
}

function SlideFormattedBody({
  body,
  accentHex,
  className,
  bulletClassName,
  spacerClassName,
}: {
  body: string;
  accentHex: string;
  className: string;
  bulletClassName: string;
  spacerClassName: string;
}) {
  const lines = useMemo(() => parseBodyLines(body), [body]);
  return (
    <div className={className}>
      {lines.map((line, idx) => {
        if (!line.text.trim()) {
          return <div key={idx} className={spacerClassName} />;
        }
        if (line.isBullet) {
          return (
            <div key={idx} className="flex items-start gap-3">
              <span
                className={bulletClassName}
                style={{ backgroundColor: accentHex }}
              />
              <span>{line.text}</span>
            </div>
          );
        }
        return <p key={idx}>{line.text}</p>;
      })}
    </div>
  );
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
  const [activeTab, setActiveTab] = useState<RibbonTabId>("home");
  const [themeId, setThemeId] = useState<SlideThemeId>("indigo");
  const [transitionType, setTransitionType] =
    useState<PresentationTransition>("fade");
  const [slideDirection, setSlideDirection] = useState<"next" | "prev">("next");
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [isPresenting, setIsPresenting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [isExportingPptx, setIsExportingPptx] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const presentContainerRef = useRef<HTMLDivElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bodyRightTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeFieldRef = useRef<"body" | "bodyRight">("body");
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const theme = SLIDE_THEMES[themeId];

  const activeIndex = useMemo(() => {
    const idx = slides.findIndex((s) => s.id === activeSlideId);
    return idx >= 0 ? idx : 0;
  }, [slides, activeSlideId]);

  const activeSlide = slides[activeIndex] ?? slides[0];
  const activeLayout: SlideLayout = activeSlide?.layout ?? "content";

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
      layout: "content",
      bodyRight: "",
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
      layout: activeSlide.layout ?? "content",
      bodyRight: activeSlide.bodyRight ?? "",
      imageDataUrl: activeSlide.imageDataUrl,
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
    const isRightColumn =
      activeLayout === "two-column" && activeFieldRef.current === "bodyRight";
    const fieldKey: "body" | "bodyRight" = isRightColumn ? "bodyRight" : "body";
    const textarea = isRightColumn
      ? bodyRightTextareaRef.current
      : bodyTextareaRef.current;
    const currentValue = isRightColumn
      ? activeSlide.bodyRight ?? ""
      : activeSlide.body;

    if (activeLayout === "title-only") {
      const prefix = currentValue && !currentValue.endsWith("\n") ? "\n" : "";
      updateActiveSlide({
        layout: "content",
        body: `${currentValue}${prefix}- `,
      });
      requestAnimationFrame(() => {
        bodyTextareaRef.current?.focus();
      });
      return;
    }

    if (!textarea) {
      const prefix = currentValue && !currentValue.endsWith("\n") ? "\n" : "";
      updateActiveSlide({ [fieldKey]: `${currentValue}${prefix}- ` });
      return;
    }

    const start = textarea.selectionStart ?? currentValue.length;
    const end = textarea.selectionEnd ?? currentValue.length;
    const before = currentValue.slice(0, start);
    const after = currentValue.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith("\n");
    const insertion = `${needsNewline ? "\n" : ""}- `;
    const nextValue = `${before}${insertion}${after}`;
    updateActiveSlide({ [fieldKey]: nextValue });

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = before.length + insertion.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }, [activeLayout, activeSlide, updateActiveSlide]);

  const handleTriggerInsertImage = useCallback(() => {
    imageInputRef.current?.click();
  }, []);

  const handleImageFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (!file.type.startsWith("image/")) {
        showToast("Selecciona un archivo de imagen válido");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          updateActiveSlide({ imageDataUrl: reader.result });
          showToast("Imagen insertada en la diapositiva");
        }
      };
      reader.onerror = () => {
        showToast("No se pudo leer la imagen seleccionada");
      };
      reader.readAsDataURL(file);
    },
    [showToast, updateActiveSlide]
  );

  const handleRemoveImage = useCallback(() => {
    if (!activeSlide?.imageDataUrl) return;
    updateActiveSlide({ imageDataUrl: undefined });
    showToast("Imagen eliminada de la diapositiva");
  }, [activeSlide?.imageDataUrl, showToast, updateActiveSlide]);

  const goToSlideOffset = useCallback(
    (delta: number) => {
      if (slides.length === 0) return;
      const nextIdx = Math.max(
        0,
        Math.min(slides.length - 1, activeIndex + delta)
      );
      if (nextIdx === activeIndex) return;
      setSlideDirection(delta >= 0 ? "next" : "prev");
      const target = slides[nextIdx];
      if (target) {
        setActiveSlideId(target.id);
      }
    },
    [activeIndex, slides]
  );

  const enterPresentation = useCallback((fromStart = false) => {
    if (fromStart && slides[0]) {
      setSlideDirection("next");
      setActiveSlideId(slides[0].id);
    }
    setIsPresenting(true);
    requestAnimationFrame(() => {
      const el = presentContainerRef.current;
      if (el && typeof el.requestFullscreen === "function") {
        el.requestFullscreen().catch(() => {
          // Si WebView bloquea Fullscreen API, mantenemos el modo pantalla completa por overlay.
        });
      }
    });
  }, [slides]);

  const exitPresentation = useCallback(() => {
    if (
      document.fullscreenElement &&
      typeof document.exitFullscreen === "function"
    ) {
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

      const toTextItems = (content: string) =>
        parseBodyLines(content)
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

      slides.forEach((slideData, idx) => {
        const slide = pptx.addSlide();
        slide.background = { color: bgColor };
        const layout: SlideLayout = slideData.layout ?? "content";
        const hasImage = Boolean(slideData.imageDataUrl);
        const titleText = slideData.title.trim() || `Diapositiva ${idx + 1}`;

        // Franja superior de acento (10" x 0.08" para 16:9 estándar)
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10,
          h: 0.08,
          fill: { color: accentColor },
          line: { color: accentColor, width: 0 },
        });

        if (layout === "title") {
          const textX = hasImage ? 0.7 : 1.0;
          const textW = hasImage ? 5.1 : 8.0;
          const alignMode = hasImage ? "left" : "center";

          slide.addText(titleText, {
            x: textX,
            y: 1.5,
            w: textW,
            h: 1.05,
            fontFace: "Calibri",
            fontSize: 34,
            bold: true,
            color: textColor,
            align: alignMode,
            valign: "middle",
            margin: 0,
          });

          slide.addShape(pptx.ShapeType.rect, {
            x: hasImage ? 0.7 : 4.3,
            y: 2.65,
            w: 1.4,
            h: 0.05,
            fill: { color: accentColor },
            line: { color: accentColor, width: 0 },
          });

          const subItems = toTextItems(slideData.body).map((item) => ({
            ...item,
            options: { ...item.options, align: alignMode as "left" | "center" },
          }));
          if (subItems.length > 0) {
            slide.addText(subItems, {
              x: textX,
              y: 2.9,
              w: textW,
              h: 1.9,
              valign: "top",
              margin: 0,
            });
          }

          if (hasImage && slideData.imageDataUrl) {
            try {
              slide.addImage({
                data: slideData.imageDataUrl,
                x: 6.1,
                y: 1.15,
                w: 3.2,
                h: 3.55,
                sizing: { type: "contain", w: 3.2, h: 3.55 },
              });
            } catch {
              // Ignorar si el formato de imagen no es compatible con pptxgenjs
            }
          }
        } else {
          // Título de la diapositiva
          slide.addText(titleText, {
            x: 0.7,
            y: layout === "title-only" && !hasImage ? 1.9 : 0.45,
            w: 8.6,
            h: 0.85,
            fontFace: "Calibri",
            fontSize: layout === "title-only" ? 32 : 28,
            bold: true,
            color: textColor,
            valign: "top",
            margin: 0,
          });

          slide.addShape(pptx.ShapeType.rect, {
            x: 0.7,
            y: layout === "title-only" && !hasImage ? 2.85 : 1.32,
            w: 1.4,
            h: 0.04,
            fill: { color: accentColor },
            line: { color: accentColor, width: 0 },
          });

          if (layout === "title-only") {
            if (hasImage && slideData.imageDataUrl) {
              try {
                slide.addImage({
                  data: slideData.imageDataUrl,
                  x: 0.7,
                  y: 1.6,
                  w: 8.6,
                  h: 3.3,
                  sizing: { type: "contain", w: 8.6, h: 3.3 },
                });
              } catch {
                // Ignorar si el formato de imagen no es compatible
              }
            }
          } else if (layout === "two-column") {
            const colW = hasImage ? 2.7 : 4.1;
            const leftItems = toTextItems(slideData.body);
            const rightItems = toTextItems(slideData.bodyRight ?? "");

            if (leftItems.length > 0) {
              slide.addText(leftItems, {
                x: 0.7,
                y: 1.65,
                w: colW,
                h: 3.25,
                valign: "top",
                margin: 0,
              });
            }
            if (rightItems.length > 0) {
              slide.addText(rightItems, {
                x: hasImage ? 3.65 : 5.2,
                y: 1.65,
                w: colW,
                h: 3.25,
                valign: "top",
                margin: 0,
              });
            }
            if (hasImage && slideData.imageDataUrl) {
              try {
                slide.addImage({
                  data: slideData.imageDataUrl,
                  x: 6.6,
                  y: 1.65,
                  w: 2.7,
                  h: 3.25,
                  sizing: { type: "contain", w: 2.7, h: 3.25 },
                });
              } catch {
                // Ignorar si el formato de imagen no es compatible
              }
            }
          } else {
            const textItems = toTextItems(slideData.body);
            if (textItems.length > 0) {
              slide.addText(textItems, {
                x: 0.7,
                y: 1.65,
                w: hasImage ? 4.8 : 8.6,
                h: 3.25,
                valign: "top",
                margin: 0,
              });
            }
            if (hasImage && slideData.imageDataUrl) {
              try {
                slide.addImage({
                  data: slideData.imageDataUrl,
                  x: 5.75,
                  y: 1.65,
                  w: 3.55,
                  h: 3.25,
                  sizing: { type: "contain", w: 3.55, h: 3.25 },
                });
              } catch {
                // Ignorar si el formato de imagen no es compatible
              }
            }
          }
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

      const drawBodyBlock = (
        page: ReturnType<PDFDocument["addPage"]>,
        rawBody: string,
        startX: number,
        startY: number,
        maxW: number,
        centered = false
      ) => {
        const bodyFontSize = 18;
        const bodyLineHeight = 26;
        const bulletIndent = 20;
        const parsedLines = parseBodyLines(rawBody);
        let cursorY = startY;

        for (const item of parsedLines) {
          if (cursorY < BOTTOM_LIMIT) break;

          if (!item.text.trim()) {
            cursorY -= 12;
            continue;
          }

          const lineMaxW =
            item.isBullet && !centered ? maxW - bulletIndent : maxW;
          const wrapped = wrapPdfText(
            item.text,
            regularFont,
            bodyFontSize,
            lineMaxW
          );

          wrapped.forEach((line, lineIdx) => {
            if (cursorY < BOTTOM_LIMIT) return;
            if (centered) {
              const textW = regularFont.widthOfTextAtSize(line, bodyFontSize);
              page.drawText(line, {
                x: startX + Math.max(0, (maxW - textW) / 2),
                y: cursorY,
                size: bodyFontSize,
                font: regularFont,
                color: textColor,
              });
            } else {
              if (item.isBullet && lineIdx === 0) {
                page.drawCircle({
                  x: startX + 6,
                  y: cursorY + 5.5,
                  size: 3.2,
                  color: accentColor,
                });
              }
              page.drawText(line, {
                x: startX + (item.isBullet ? bulletIndent : 0),
                y: cursorY,
                size: bodyFontSize,
                font: regularFont,
                color: textColor,
              });
            }
            cursorY -= bodyLineHeight;
          });

          cursorY -= 6;
        }
      };

      const drawContainedImage = (
        page: ReturnType<PDFDocument["addPage"]>,
        image: PDFImage,
        boxX: number,
        boxY: number,
        boxW: number,
        boxH: number
      ) => {
        const dims = image.scale(1);
        if (dims.width <= 0 || dims.height <= 0) return;
        const scale = Math.min(boxW / dims.width, boxH / dims.height);
        const drawW = dims.width * scale;
        const drawH = dims.height * scale;
        page.drawImage(image, {
          x: boxX + (boxW - drawW) / 2,
          y: boxY + (boxH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      };

      for (let idx = 0; idx < slides.length; idx++) {
        const slideData = slides[idx];
        const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
        const layout: SlideLayout = slideData.layout ?? "content";
        const embeddedImage = slideData.imageDataUrl
          ? await embedSlideImageForPdf(pdfDoc, slideData.imageDataUrl)
          : null;
        const hasImage = Boolean(embeddedImage);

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

        const titleText = slideData.title.trim() || `Diapositiva ${idx + 1}`;

        if (layout === "title") {
          const blockW = hasImage ? 460 : CONTENT_W;
          const titleFontSize = 34;
          const titleLines = wrapPdfText(
            titleText,
            boldFont,
            titleFontSize,
            blockW
          ).slice(0, 2);
          let cursorY = 340;
          for (const line of titleLines) {
            const lineW = boldFont.widthOfTextAtSize(line, titleFontSize);
            page.drawText(line, {
              x: hasImage ? MARGIN_X : MARGIN_X + (blockW - lineW) / 2,
              y: cursorY,
              size: titleFontSize,
              font: boldFont,
              color: textColor,
            });
            cursorY -= 42;
          }

          page.drawRectangle({
            x: hasImage ? MARGIN_X : PAGE_W / 2 - 56,
            y: cursorY + 12,
            width: 112,
            height: 4,
            color: accentColor,
          });

          drawBodyBlock(
            page,
            slideData.body,
            MARGIN_X,
            cursorY - 24,
            blockW,
            !hasImage
          );

          if (embeddedImage) {
            drawContainedImage(page, embeddedImage, 556, 95, 340, 340);
          }
        } else {
          const titleFontSize = layout === "title-only" ? 34 : 30;
          const titleLineHeight = 36;
          const titleLines = wrapPdfText(
            titleText,
            boldFont,
            titleFontSize,
            CONTENT_W
          ).slice(0, 2);

          let cursorY =
            layout === "title-only" && !hasImage ? 310 : PAGE_H - 68;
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

          page.drawRectangle({
            x: MARGIN_X,
            y: cursorY + 14,
            width: 112,
            height: 3.5,
            color: accentColor,
          });

          cursorY -= 22;

          if (layout === "title-only") {
            if (embeddedImage) {
              drawContainedImage(
                page,
                embeddedImage,
                MARGIN_X,
                BOTTOM_LIMIT + 8,
                CONTENT_W,
                cursorY - BOTTOM_LIMIT
              );
            }
          } else if (layout === "two-column") {
            const gap = 28;
            const colW = hasImage
              ? (CONTENT_W - gap * 2) / 3
              : (CONTENT_W - gap) / 2;
            drawBodyBlock(page, slideData.body, MARGIN_X, cursorY, colW);
            drawBodyBlock(
              page,
              slideData.bodyRight ?? "",
              MARGIN_X + colW + gap,
              cursorY,
              colW
            );
            if (embeddedImage) {
              drawContainedImage(
                page,
                embeddedImage,
                MARGIN_X + (colW + gap) * 2,
                BOTTOM_LIMIT + 8,
                colW,
                cursorY - BOTTOM_LIMIT
              );
            }
          } else {
            const bodyW = hasImage ? CONTENT_W * 0.54 : CONTENT_W;
            drawBodyBlock(page, slideData.body, MARGIN_X, cursorY, bodyW);
            if (embeddedImage) {
              const imgX = MARGIN_X + bodyW + 24;
              const imgW = CONTENT_W - bodyW - 24;
              drawContainedImage(
                page,
                embeddedImage,
                imgX,
                BOTTOM_LIMIT + 8,
                imgW,
                cursorY - BOTTOM_LIMIT
              );
            }
          }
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
      }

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

  const presentationAnimationStyle = useMemo(() => {
    if (transitionType === "fade") {
      return { animation: "slides-fade-in 260ms ease-out both" };
    }
    if (transitionType === "slide") {
      return {
        animation: `${
          slideDirection === "next" ? "slides-slide-next" : "slides-slide-prev"
        } 280ms cubic-bezier(0.22, 1, 0.36, 1) both`,
      };
    }
    return undefined;
  }, [slideDirection, transitionType]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-surface text-on-surface">
      <style>{`
        @keyframes slides-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slides-slide-next {
          from { opacity: 0; transform: translateX(36px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes slides-slide-prev {
          from { opacity: 0; transform: translateX(-36px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>

      {/* Input oculto para carga local de imagen */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />

      {/* Barra de título superior + acceso rápido */}
      <header className="shrink-0 border-b border-outline-variant/60 bg-surface-container-lowest px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => enterPresentation(false)}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Presentar</span>
          </button>

          <button
            type="button"
            onClick={handleExportPptx}
            disabled={isExportingPptx}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{isExportingPptx ? "Exportando..." : "Exportar .pptx"}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{isExportingPdf ? "Exportando..." : "Exportar PDF"}</span>
          </button>
        </div>
      </header>

      {/* Cinta Ribbon con pestañas estilo Microsoft PowerPoint */}
      <nav
        aria-label="Cinta de herramientas"
        className="shrink-0 border-b border-outline-variant/80 bg-surface-container-lowest"
      >
        {/* Pestañas de la cinta */}
        <div
          role="tablist"
          aria-label="Secciones de la cinta"
          className="flex items-center gap-1 border-b border-outline-variant/50 px-3 pt-1 overflow-x-auto"
        >
          {RIBBON_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`motion-state shrink-0 px-3 py-1.5 text-xs rounded-t-md border-b-2 cursor-pointer ${
                  isSelected
                    ? "border-primary bg-surface-container-low/70 font-semibold text-primary"
                    : "border-transparent font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/40"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Panel activo de la cinta */}
        <div
          role="tabpanel"
          className="bg-surface-container-low/40 px-3 py-2 overflow-x-auto"
        >
          {activeTab === "home" && (
            <div className="flex flex-wrap items-center gap-3">
              {/* Grupo: Diapositivas */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-primary" />
                    <span>+ Nueva</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSlide}
                    title="Duplicar diapositiva actual"
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSlide}
                    disabled={slides.length <= 1}
                    title="Eliminar diapositiva actual"
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-error hover:text-error disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Diapositivas
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Diseño de diapositiva */}
              <div className="flex flex-col gap-1">
                <div
                  role="group"
                  aria-label="Diseño de diapositiva"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {LAYOUT_OPTIONS.map((option) => {
                    const selected = activeLayout === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateActiveSlide({ layout: option.id })}
                        className={`motion-state inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/60 hover:text-primary"
                        }`}
                      >
                        <LayoutWireframeIcon layout={option.id} />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Diseño de diapositiva
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Orden */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleMoveSlide(activeIndex, -1)}
                    disabled={activeIndex === 0}
                    title="Subir diapositiva"
                    className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    <span>Subir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveSlide(activeIndex, 1)}
                    disabled={activeIndex >= slides.length - 1}
                    title="Bajar diapositiva"
                    className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span>Bajar</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Orden
                </span>
              </div>
            </div>
          )}

          {activeTab === "insert" && (
            <div className="flex flex-wrap items-center gap-3">
              {/* Grupo: Multimedia */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleTriggerInsertImage}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {activeSlide?.imageDataUrl
                        ? "Cambiar imagen"
                        : "Insertar imagen"}
                    </span>
                  </button>
                  {activeSlide?.imageDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface-variant hover:border-error hover:text-error cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Quitar imagen</span>
                    </button>
                  )}
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Imágenes
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Texto */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleInsertBullet}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <List className="h-3.5 w-3.5 text-primary" />
                    <span>Viñeta rápida</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Texto
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Diapositiva */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDuplicateSlide}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Duplicar diapositiva</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Diapositiva
                </span>
              </div>
            </div>
          )}

          {activeTab === "design" && (
            <div className="flex flex-wrap items-center gap-3">
              {/* Grupo: Temas visuales */}
              <div className="flex flex-col gap-1">
                <div
                  role="group"
                  aria-label="Tema de la presentación"
                  className="flex flex-wrap items-center gap-2"
                >
                  {THEME_LIST.map((item) => {
                    const selected = item.id === themeId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setThemeId(item.id)}
                        title={item.label}
                        aria-pressed={selected}
                        className={`motion-state group flex items-center gap-2 rounded-lg border px-2 py-1 text-left cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                            : "border-outline-variant bg-surface-container-lowest hover:border-primary/60"
                        }`}
                      >
                        <div
                          className="relative h-7 w-12 shrink-0 overflow-hidden rounded border p-1 flex flex-col justify-center gap-0.5"
                          style={{
                            backgroundColor: item.bgHex,
                            borderColor: item.borderHex,
                          }}
                        >
                          <span
                            className="absolute top-0 left-0 right-0 h-0.5"
                            style={{ backgroundColor: item.accentHex }}
                          />
                          <span
                            className="block h-1 w-7 rounded-full"
                            style={{ backgroundColor: item.textHex }}
                          />
                          <span
                            className="block h-0.5 w-9 rounded-full opacity-65"
                            style={{ backgroundColor: item.mutedHex }}
                          />
                        </div>
                        <div className="flex items-center gap-1 pr-0.5">
                          <span
                            className={`text-xs font-medium ${
                              selected ? "text-primary" : "text-on-surface"
                            }`}
                          >
                            {item.shortLabel}
                          </span>
                          {selected && (
                            <Check className="h-3 w-3 text-primary shrink-0" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Temas
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Aplicar a todas */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setThemeId(themeId);
                      showToast(
                        `Tema «${theme.shortLabel}» aplicado a todas las diapositivas`
                      );
                    }}
                    className="motion-state inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5 text-primary" />
                    <span>Aplicar a todas</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Alcance
                </span>
              </div>
            </div>
          )}

          {activeTab === "present" && (
            <div className="flex flex-wrap items-center gap-3">
              {/* Grupo: Iniciar presentación */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => enterPresentation(true)}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Desde el inicio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => enterPresentation(false)}
                    className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
                  >
                    <Maximize2 className="h-3.5 w-3.5 text-primary" />
                    <span>Desde la actual</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Iniciar presentación
                </span>
              </div>

              <div className="hidden sm:block h-10 w-px bg-outline-variant/60" />

              {/* Grupo: Transición */}
              <div className="flex flex-col gap-1">
                <div
                  role="group"
                  aria-label="Transición entre diapositivas"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {TRANSITION_OPTIONS.map((option) => {
                    const selected = transitionType === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setTransitionType(option.id)}
                        className={`motion-state inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/60 hover:text-primary"
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10px] font-medium text-on-surface-variant/80 px-0.5">
                  Transición
                </span>
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* Notificación discreta de estado */}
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
        <aside className="w-40 sm:w-52 lg:w-56 shrink-0 border-r border-outline-variant/80 bg-surface-container-lowest flex flex-col min-h-0">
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
              const layout: SlideLayout = slide.layout ?? "content";
              const previewLines = parseBodyLines(slide.body)
                .filter((l) => l.text.trim().length > 0)
                .slice(0, 3);
              const previewRightLines = parseBodyLines(slide.bodyRight ?? "")
                .filter((l) => l.text.trim().length > 0)
                .slice(0, 2);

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
                      <div
                        className={`flex-1 min-h-0 flex gap-1.5 overflow-hidden ${
                          layout === "title"
                            ? "flex-col items-center justify-center text-center"
                            : "flex-col"
                        }`}
                      >
                        <p className="text-[10px] font-bold leading-tight truncate w-full">
                          {slide.title.trim() || `Diapositiva ${idx + 1}`}
                        </p>

                        {layout !== "title-only" && (
                          <div
                            className={`flex gap-1.5 min-h-0 flex-1 w-full ${
                              layout === "two-column"
                                ? "grid grid-cols-2"
                                : "flex-row"
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              {previewLines.length > 0 ? (
                                previewLines.map((line, lineIdx) => (
                                  <p
                                    key={lineIdx}
                                    className="text-[8px] leading-tight truncate opacity-80"
                                  >
                                    {line.isBullet
                                      ? `• ${line.text}`
                                      : line.text}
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

                            {layout === "two-column" && (
                              <div className="space-y-0.5 min-w-0 border-l pl-1 border-current/15">
                                {previewRightLines.length > 0 ? (
                                  previewRightLines.map((line, lineIdx) => (
                                    <p
                                      key={lineIdx}
                                      className="text-[8px] leading-tight truncate opacity-80"
                                    >
                                      {line.isBullet
                                        ? `• ${line.text}`
                                        : line.text}
                                    </p>
                                  ))
                                ) : (
                                  <p
                                    className="text-[8px] italic"
                                    style={{ color: theme.mutedHex }}
                                  >
                                    Col. 2
                                  </p>
                                )}
                              </div>
                            )}

                            {slide.imageDataUrl && layout === "content" && (
                              <img
                                src={slide.imageDataUrl}
                                alt=""
                                className="h-9 w-11 shrink-0 rounded-xs object-cover border border-black/10"
                              />
                            )}
                          </div>
                        )}

                        {slide.imageDataUrl && layout === "title-only" && (
                          <img
                            src={slide.imageDataUrl}
                            alt=""
                            className="h-10 w-full rounded-xs object-contain"
                          />
                        )}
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
                {/* Mini barra auxiliar de información sobre el lienzo */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                  <span className="tabular-nums font-medium">
                    Diapositiva {activeIndex + 1} de {slides.length} · 16:9 ·{" "}
                    {LAYOUT_OPTIONS.find((l) => l.id === activeLayout)?.label}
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

                  {/* Contenido según diseño */}
                  {activeLayout === "title" ? (
                    <div
                      className={`flex-1 min-h-0 pt-2 flex gap-6 ${
                        activeSlide.imageDataUrl
                          ? "flex-row items-center"
                          : "flex-col items-center justify-center text-center"
                      }`}
                    >
                      <div
                        className={`flex flex-col min-w-0 ${
                          activeSlide.imageDataUrl
                            ? "flex-1 items-start text-left"
                            : "w-full max-w-2xl items-center text-center"
                        }`}
                      >
                        <input
                          type="text"
                          value={activeSlide.title}
                          onChange={(e) =>
                            updateActiveSlide({ title: e.target.value })
                          }
                          spellCheck={true}
                          placeholder="Título principal de la diapositiva..."
                          className={`w-full bg-transparent text-2xl sm:text-4xl font-bold tracking-tight focus:outline-none placeholder:opacity-45 ${
                            activeSlide.imageDataUrl ? "text-left" : "text-center"
                          }`}
                          style={{ color: theme.textHex }}
                        />

                        <div
                          className="my-4 h-1 w-24 rounded-full shrink-0"
                          style={{ backgroundColor: theme.accentHex }}
                        />

                        <textarea
                          ref={bodyTextareaRef}
                          value={activeSlide.body}
                          onFocus={() => {
                            activeFieldRef.current = "body";
                          }}
                          onChange={(e) =>
                            updateActiveSlide({ body: e.target.value })
                          }
                          spellCheck={true}
                          rows={4}
                          placeholder="Subtítulo, autor o contexto..."
                          className={`w-full resize-none bg-transparent text-sm sm:text-lg leading-relaxed focus:outline-none placeholder:opacity-45 ${
                            activeSlide.imageDataUrl ? "text-left" : "text-center"
                          }`}
                          style={{ color: theme.mutedHex }}
                        />
                      </div>

                      {activeSlide.imageDataUrl && (
                        <div
                          className="relative h-4/5 w-2/5 shrink-0 rounded-lg border overflow-hidden flex items-center justify-center p-2"
                          style={{
                            borderColor: theme.borderHex,
                            backgroundColor: theme.surfaceHex,
                          }}
                        >
                          <img
                            src={activeSlide.imageDataUrl}
                            alt="Imagen de la diapositiva"
                            className="max-h-full max-w-full object-contain rounded"
                          />
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            title="Quitar imagen"
                            className="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/60 text-white inline-flex items-center justify-center hover:bg-black/80 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col min-h-0 pt-1">
                      <input
                        type="text"
                        value={activeSlide.title}
                        onChange={(e) =>
                          updateActiveSlide({ title: e.target.value })
                        }
                        spellCheck={true}
                        placeholder="Escribe el título de la diapositiva..."
                        className={`w-full bg-transparent font-bold tracking-tight focus:outline-none placeholder:opacity-45 ${
                          activeLayout === "title-only"
                            ? "text-2xl sm:text-4xl mt-auto"
                            : "text-xl sm:text-3xl"
                        }`}
                        style={{ color: theme.textHex }}
                      />

                      <div
                        className={`mt-3 mb-4 h-1 w-20 rounded-full shrink-0 ${
                          activeLayout === "title-only" &&
                          !activeSlide.imageDataUrl
                            ? "mb-auto"
                            : ""
                        }`}
                        style={{ backgroundColor: theme.accentHex }}
                      />

                      {activeLayout === "title-only" &&
                        activeSlide.imageDataUrl && (
                          <div
                            className="relative flex-1 min-h-0 rounded-lg border overflow-hidden flex items-center justify-center p-3"
                            style={{
                              borderColor: theme.borderHex,
                              backgroundColor: theme.surfaceHex,
                            }}
                          >
                            <img
                              src={activeSlide.imageDataUrl}
                              alt="Imagen de la diapositiva"
                              className="max-h-full max-w-full object-contain rounded"
                            />
                            <button
                              type="button"
                              onClick={handleRemoveImage}
                              title="Quitar imagen"
                              className="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/60 text-white inline-flex items-center justify-center hover:bg-black/80 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                      {activeLayout === "two-column" && (
                        <div
                          className={`flex-1 min-h-0 grid gap-4 sm:gap-6 ${
                            activeSlide.imageDataUrl
                              ? "grid-cols-3"
                              : "grid-cols-2"
                          }`}
                        >
                          <textarea
                            ref={bodyTextareaRef}
                            value={activeSlide.body}
                            onFocus={() => {
                              activeFieldRef.current = "body";
                            }}
                            onChange={(e) =>
                              updateActiveSlide({ body: e.target.value })
                            }
                            spellCheck={true}
                            placeholder="Columna izquierda (usa '- ' para viñetas)..."
                            className="w-full h-full min-h-0 resize-none bg-transparent text-sm sm:text-base leading-relaxed focus:outline-none placeholder:opacity-45 pr-2 border-r"
                            style={{
                              color: theme.textHex,
                              borderColor: theme.borderHex,
                            }}
                          />
                          <textarea
                            ref={bodyRightTextareaRef}
                            value={activeSlide.bodyRight ?? ""}
                            onFocus={() => {
                              activeFieldRef.current = "bodyRight";
                            }}
                            onChange={(e) =>
                              updateActiveSlide({ bodyRight: e.target.value })
                            }
                            spellCheck={true}
                            placeholder="Columna derecha (usa '- ' para viñetas)..."
                            className="w-full h-full min-h-0 resize-none bg-transparent text-sm sm:text-base leading-relaxed focus:outline-none placeholder:opacity-45"
                            style={{ color: theme.textHex }}
                          />
                          {activeSlide.imageDataUrl && (
                            <div
                              className="relative h-full min-h-0 rounded-lg border overflow-hidden flex items-center justify-center p-2"
                              style={{
                                borderColor: theme.borderHex,
                                backgroundColor: theme.surfaceHex,
                              }}
                            >
                              <img
                                src={activeSlide.imageDataUrl}
                                alt="Imagen de la diapositiva"
                                className="max-h-full max-w-full object-contain rounded"
                              />
                              <button
                                type="button"
                                onClick={handleRemoveImage}
                                title="Quitar imagen"
                                className="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/60 text-white inline-flex items-center justify-center hover:bg-black/80 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {activeLayout === "content" && (
                        <div className="flex-1 min-h-0 flex gap-5">
                          <textarea
                            ref={bodyTextareaRef}
                            value={activeSlide.body}
                            onFocus={() => {
                              activeFieldRef.current = "body";
                            }}
                            onChange={(e) =>
                              updateActiveSlide({ body: e.target.value })
                            }
                            spellCheck={true}
                            placeholder="Escribe el contenido o usa guiones (- ) para crear viñetas..."
                            className="flex-1 min-w-0 h-full min-h-0 resize-none bg-transparent text-sm sm:text-lg leading-relaxed focus:outline-none placeholder:opacity-45"
                            style={{ color: theme.textHex }}
                          />

                          {activeSlide.imageDataUrl && (
                            <div
                              className="relative w-2/5 shrink-0 h-full min-h-0 rounded-lg border overflow-hidden flex items-center justify-center p-2"
                              style={{
                                borderColor: theme.borderHex,
                                backgroundColor: theme.surfaceHex,
                              }}
                            >
                              <img
                                src={activeSlide.imageDataUrl}
                                alt="Imagen de la diapositiva"
                                className="max-h-full max-w-full object-contain rounded"
                              />
                              <button
                                type="button"
                                onClick={handleRemoveImage}
                                title="Quitar imagen"
                                className="absolute top-2 right-2 h-6 w-6 rounded-full bg-black/60 text-white inline-flex items-center justify-center hover:bg-black/80 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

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
          <div
            key={`${activeSlide.id}-${transitionType}`}
            className="w-full max-w-6xl aspect-video rounded-xl overflow-hidden shadow-2xl relative flex flex-col justify-between p-8 sm:p-14"
            style={{
              backgroundColor: theme.bgHex,
              color: theme.textHex,
              ...presentationAnimationStyle,
            }}
          >
            <div
              className="absolute top-0 left-0 right-0 h-2"
              style={{ backgroundColor: theme.accentHex }}
            />

            {activeLayout === "title" ? (
              <div
                className={`flex-1 min-h-0 pt-2 flex gap-8 ${
                  activeSlide.imageDataUrl
                    ? "flex-row items-center"
                    : "flex-col items-center justify-center text-center"
                }`}
              >
                <div
                  className={`flex flex-col min-w-0 ${
                    activeSlide.imageDataUrl
                      ? "flex-1 items-start text-left"
                      : "w-full max-w-4xl items-center text-center"
                  }`}
                >
                  <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight">
                    {activeSlide.title.trim() || `Diapositiva ${activeIndex + 1}`}
                  </h1>
                  <div
                    className="my-6 h-1.5 w-28 rounded-full shrink-0"
                    style={{ backgroundColor: theme.accentHex }}
                  />
                  <div style={{ color: theme.mutedHex }}>
                    <SlideFormattedBody
                      body={activeSlide.body}
                      accentHex={theme.accentHex}
                      className={`space-y-3 text-xl sm:text-2xl leading-relaxed ${
                        activeSlide.imageDataUrl ? "text-left" : "text-center"
                      }`}
                      bulletClassName="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0"
                      spacerClassName="h-3"
                    />
                  </div>
                </div>

                {activeSlide.imageDataUrl && (
                  <div className="h-4/5 w-2/5 shrink-0 flex items-center justify-center">
                    <img
                      src={activeSlide.imageDataUrl}
                      alt="Imagen de la diapositiva"
                      className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 pt-2">
                <h1
                  className={`font-bold tracking-tight leading-tight ${
                    activeLayout === "title-only"
                      ? "text-4xl sm:text-6xl"
                      : "text-3xl sm:text-5xl"
                  } ${
                    activeLayout === "title-only" && !activeSlide.imageDataUrl
                      ? "mt-auto"
                      : ""
                  }`}
                >
                  {activeSlide.title.trim() || `Diapositiva ${activeIndex + 1}`}
                </h1>

                <div
                  className={`mt-4 mb-6 h-1.5 w-28 rounded-full shrink-0 ${
                    activeLayout === "title-only" && !activeSlide.imageDataUrl
                      ? "mb-auto"
                      : ""
                  }`}
                  style={{ backgroundColor: theme.accentHex }}
                />

                {activeLayout === "title-only" && activeSlide.imageDataUrl && (
                  <div className="flex-1 min-h-0 flex items-center justify-center">
                    <img
                      src={activeSlide.imageDataUrl}
                      alt="Imagen de la diapositiva"
                      className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                    />
                  </div>
                )}

                {activeLayout === "two-column" && (
                  <div
                    className={`flex-1 min-h-0 grid gap-8 ${
                      activeSlide.imageDataUrl ? "grid-cols-3" : "grid-cols-2"
                    }`}
                  >
                    <div
                      className="overflow-y-auto pr-4 border-r"
                      style={{ borderColor: theme.borderHex }}
                    >
                      <SlideFormattedBody
                        body={activeSlide.body}
                        accentHex={theme.accentHex}
                        className="space-y-3 text-lg sm:text-2xl leading-relaxed"
                        bulletClassName="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0"
                        spacerClassName="h-3"
                      />
                    </div>
                    <div className="overflow-y-auto">
                      <SlideFormattedBody
                        body={activeSlide.bodyRight ?? ""}
                        accentHex={theme.accentHex}
                        className="space-y-3 text-lg sm:text-2xl leading-relaxed"
                        bulletClassName="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0"
                        spacerClassName="h-3"
                      />
                    </div>
                    {activeSlide.imageDataUrl && (
                      <div className="flex items-center justify-center min-h-0">
                        <img
                          src={activeSlide.imageDataUrl}
                          alt="Imagen de la diapositiva"
                          className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                        />
                      </div>
                    )}
                  </div>
                )}

                {activeLayout === "content" && (
                  <div className="flex-1 min-h-0 flex gap-8">
                    <div className="flex-1 overflow-y-auto">
                      <SlideFormattedBody
                        body={activeSlide.body}
                        accentHex={theme.accentHex}
                        className="space-y-3 text-lg sm:text-2xl leading-relaxed"
                        bulletClassName="mt-2.5 h-2.5 w-2.5 rounded-full shrink-0"
                        spacerClassName="h-3"
                      />
                    </div>
                    {activeSlide.imageDataUrl && (
                      <div className="w-2/5 shrink-0 flex items-center justify-center min-h-0">
                        <img
                          src={activeSlide.imageDataUrl}
                          alt="Imagen de la diapositiva"
                          className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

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
