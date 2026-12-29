"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  BookMarked,
  Check,
  FileDown,
  FileOutput,
  FileText,
  Highlighter,
  ImagePlus,
  Italic,
  LayoutTemplate,
  List,
  ListOrdered,
  ListTree,
  Loader2,
  PanelLeft,
  Printer,
  Redo2,
  Scissors,
  SlidersHorizontal,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  X,
  Subscript,
  Superscript,
  Minus,
  Link2,
  CalendarDays,
} from "lucide-react";
import {
  MARGIN_PRESETS,
  PAGE_BREAK_HTML,
  PAPER_SIZES,
  WORD_TEMPLATES,
  buildCoverPageHtml,
  resolvePageDimensions,
  type MarginPresetId,
  type PageOrientation,
  type PaperSizeId,
  type WordTemplateId,
} from "@/lib/wordTemplates";

export interface WordSheetEditorProps {
  initialTitle?: string;
  initialHtml?: string;
  onClose?: () => void;
  onSaveAsPdf: (title: string, html: string) => void;
  onExportDocx: (title: string, html: string) => void;
  isExporting?: boolean;
}

interface OutlineHeading {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  pageNumber: number;
  el: HTMLElement;
}

const PAGE_GAP_PX = 28;
const DRAFT_KEY = "lector-local-pdf:word-draft-v4";

const FONT_FAMILIES = [
  "Times New Roman",
  "Georgia",
  "Arial",
  "Calibri",
  "Verdana",
  "Courier New",
] as const;

const LINE_SPACINGS = [
  { value: "1.0", label: "1.0 (Sencillo)" },
  { value: "1.15", label: "1.15 (Estándar)" },
  { value: "1.5", label: "1.5 (Medio)" },
  { value: "2.0", label: "2.0 (Doble APA)" },
] as const;

const WRAPPER_TAGS = new Set(["b", "span", "strong", "em", "div", "section", "article", "main", "font"]);
const BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, pre, hr, [data-page-break]";

function flattenWrapperNode(node: HTMLElement): string {
  const out: string[] = [];
  const visit = (cur: Node) => {
    if (cur.nodeType === Node.TEXT_NODE) {
      const txt = cur.textContent ?? "";
      if (txt.trim().length > 0) {
        const escaped = txt
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        out.push(`<p>${escaped}</p>`);
      }
      return;
    }
    if (cur.nodeType !== Node.ELEMENT_NODE) return;
    const elem = cur as HTMLElement;
    const tag = elem.tagName.toLowerCase();
    const isProtected =
      elem.hasAttribute("data-toc-generated") ||
      elem.hasAttribute("data-page-break") ||
      elem.hasAttribute("data-cover-page");
    if (!isProtected && WRAPPER_TAGS.has(tag) && elem.querySelector(BLOCK_SELECTOR)) {
      Array.from(elem.childNodes).forEach(visit);
      return;
    }
    out.push(elem.outerHTML);
  };
  Array.from(node.childNodes).forEach(visit);
  return out.join("");
}

function normalizePastedHtml(rawHtml: string): string | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, "text/html");
    const hasGoogleDocsOrWrapper =
      Boolean(doc.body.querySelector('[id^="docs-internal-guid"]')) ||
      Array.from(doc.body.children).some((child) => {
        const tag = child.tagName.toLowerCase();
        return WRAPPER_TAGS.has(tag) && Boolean(child.querySelector(BLOCK_SELECTOR));
      });
    if (!hasGoogleDocsOrWrapper) return null;
    const flattened = flattenWrapperNode(doc.body);
    return flattened.trim().length > 0 ? flattened : null;
  } catch {
    return null;
  }
}

function sanitizeHtmlForExport(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  // Remove layout-only page push spacers before exporting
  clone.querySelectorAll<HTMLElement>("[data-page-pushed]").forEach((node) => {
    node.style.marginTop = node.getAttribute("data-orig-margin-top") ?? "";
    node.style.paddingTop = "";
    node.removeAttribute("data-orig-margin-top");
    node.removeAttribute("data-page-pushed");
  });
  clone.querySelectorAll<HTMLElement>('[data-page-break="true"]').forEach((node) => {
    node.style.marginBottom = "";
    node.style.height = "";
  });
  return clone.innerHTML;
}

export function WordSheetEditor({
  initialTitle = "Documento nuevo",
  initialHtml = "",
  onClose,
  onSaveAsPdf,
  onExportDocx,
  isExporting = false,
}: WordSheetEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const layoutMenuRef = useRef<HTMLDivElement | null>(null);
  const tplMenuRef = useRef<HTMLDivElement | null>(null);
  const paginateTimerRef = useRef<number | null>(null);
  const lastInitHtmlRef = useRef<string | null>(null);

  const [title, setTitle] = useState(initialTitle);
  const [paperSize, setPaperSize] = useState<PaperSizeId>("letter");
  const [orientation, setOrientation] = useState<PageOrientation>("portrait");
  const [customWidthCm, setCustomWidthCm] = useState(21.59);
  const [customHeightCm, setCustomHeightCm] = useState(27.94);
  const [marginPreset, setMarginPreset] = useState<MarginPresetId>("normal");
  const [lineSpacing, setLineSpacing] = useState("1.5");
  const [fontName, setFontName] = useState("Times New Roman");

  const [headerText, setHeaderText] = useState("");
  const [footerText, setFooterText] = useState("");
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [differentFirstPage, setDifferentFirstPage] = useState(false);

  const [layoutOpen, setLayoutOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [ribbonTab, setRibbonTab] = useState<"inicio" | "insertar" | "referencias" | "revisar">("inicio");

  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [isEmpty, setIsEmpty] = useState(!initialHtml);
  const [outline, setOutline] = useState<OutlineHeading[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Cover page form state
  const [coverForm, setCoverForm] = useState({
    title: "",
    subtitle: "",
    author: "",
    institution: "",
    course: "",
    professor: "",
    date: new Date().toLocaleDateString("es", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  });

  const showToast = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const dims = useMemo(
    () => resolvePageDimensions(paperSize, orientation, customWidthCm, customHeightCm),
    [paperSize, orientation, customWidthCm, customHeightCm]
  );

  const margins = MARGIN_PRESETS[marginPreset].marginsPx;
  const pageHeight = dims.heightPx;
  const pageStride = pageHeight + PAGE_GAP_PX;
  const printableHeight = Math.max(120, pageHeight - margins.top - margins.bottom);

  // Real Enfoque A hybrid pagination using non-collapsing spacers (paddingTop / break height)
  const recalculatePagination = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;

    const blocks = Array.from(el.children) as HTMLElement[];

    // 1. Reset previous auto-push spacing so measurement is deterministic
    for (const block of blocks) {
      if (block.hasAttribute("data-page-pushed")) {
        block.style.marginTop = block.getAttribute("data-orig-margin-top") ?? "";
        block.style.paddingTop = "";
        block.removeAttribute("data-orig-margin-top");
        block.removeAttribute("data-page-pushed");
      }
      if (block.getAttribute("data-page-break") === "true") {
        block.style.marginBottom = "14px";
        block.style.height = "1px";
      }
    }

    // 2. Walk blocks top-to-bottom and push any block crossing the printable bottom
    //    or following an explicit [data-page-break="true"] onto the exact top of the next sheet.
    const editorTop = el.getBoundingClientRect().top;
    let maxPageIndex = 0;
    let maxBlockBottom = 0;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const isBreak = block.getAttribute("data-page-break") === "true";

      const rect = block.getBoundingClientRect();
      const topInEditor = rect.top - editorTop;

      let pageIdx = Math.max(0, Math.floor(topInEditor / pageStride));
      const yOnPage = topInEditor - pageIdx * pageStride;
      const usableBottom = margins.top + printableHeight;

      if (isBreak) {
        const targetPage = pageIdx + 1;
        const nextBlock = blocks[i + 1];
        if (nextBlock) {
          const nextPageTop = targetPage * pageStride + margins.top;
          const spacerNeeded = Math.max(14, Math.ceil(nextPageTop - topInEditor));
          block.style.marginBottom = "0px";
          block.style.height = `${spacerNeeded}px`;
        }
        maxPageIndex = Math.max(maxPageIndex, targetPage);
        continue;
      }

      const blockHeight = rect.height;
      const crossesBottom =
        yOnPage < usableBottom &&
        yOnPage + blockHeight > usableBottom &&
        blockHeight < printableHeight * 0.92;
      const insideGapOrMargin = yOnPage >= usableBottom || yOnPage < margins.top - 2;
      const tag = block.tagName.toLowerCase();
      const isHeading = tag === "h1" || tag === "h2" || tag === "h3";
      const remainingOnPage = usableBottom - yOnPage;
      const orphanHeading =
        isHeading &&
        yOnPage >= margins.top - 2 &&
        remainingOnPage < 96 &&
        blockHeight < printableHeight * 0.92;

      if (crossesBottom || insideGapOrMargin || orphanHeading) {
        const targetPage = yOnPage < margins.top - 2 ? pageIdx : pageIdx + 1;
        const targetTop = targetPage * pageStride + margins.top;
        const shift = Math.ceil(targetTop - topInEditor);
        if (shift > 0) {
          if (!block.hasAttribute("data-orig-margin-top")) {
            block.setAttribute("data-orig-margin-top", block.style.marginTop || "");
          }
          const curMt = parseFloat(window.getComputedStyle(block).marginTop) || 0;
          let nextMt = curMt + shift;
          block.style.marginTop = `${nextMt}px`;
          const afterTop = block.getBoundingClientRect().top - editorTop;
          const delta = Math.ceil(targetTop - afterTop);
          if (delta > 0) {
            nextMt += delta;
            block.style.marginTop = `${nextMt}px`;
          }
          block.setAttribute("data-page-pushed", "true");
          pageIdx = targetPage;
        }
      }

      const finalRect = block.getBoundingClientRect();
      const finalBottom = finalRect.bottom - editorTop;
      if (finalBottom > maxBlockBottom) maxBlockBottom = finalBottom;
      const finalPageIdx = Math.max(
        pageIdx,
        Math.floor(Math.max(0, finalBottom - 4) / pageStride)
      );
      if (finalPageIdx > maxPageIndex) maxPageIndex = finalPageIdx;
    }

    // 2b. Also measure actual text/inline content bottom via Range so unwrapped text
    //     or tall nested blocks always expand pageCount seamlessly (no page cap).
    let rangeMaxBottom = 0;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = range.getClientRects();
      for (let r = 0; r < rects.length; r++) {
        const rect = rects[r];
        if (rect.height > 0 || rect.width > 0) {
          const relBottom = rect.bottom - editorTop;
          if (relBottom > rangeMaxBottom) rangeMaxBottom = relBottom;
        }
      }
    } catch {
      // Ignore range measurement issues
    }

    const trueContentBottom = Math.max(maxBlockBottom, rangeMaxBottom);
    const contentPageIdx = Math.max(
      0,
      Math.floor(Math.max(0, trueContentBottom - 4) / pageStride)
    );
    const nextPageCount = Math.max(1, maxPageIndex + 1, contentPageIdx + 1);
    setPageCount(nextPageCount);

    // 3. Extract live headings outline with accurate physical page numbers
    const headings = Array.from(el.querySelectorAll("h1, h2, h3")).filter(
      (h) =>
        (h.textContent ?? "").trim().length > 0 &&
        !h.closest('[data-toc-generated="true"]')
    ) as HTMLElement[];

    setOutline(
      headings.map((h, idx) => {
        const hRect = h.getBoundingClientRect();
        const relTop = Math.max(0, hRect.top - editorTop);
        const pg = Math.max(1, Math.floor(relTop / pageStride) + 1);
        const tag = h.tagName.toLowerCase();
        return {
          id: `heading-${idx}`,
          level: tag === "h1" ? 1 : tag === "h2" ? 2 : 3,
          text: (h.textContent ?? "").trim(),
          pageNumber: Math.min(pg, nextPageCount),
          el: h,
        };
      })
    );
  }, [margins.top, pageStride, printableHeight]);

  const schedulePaginate = useCallback(() => {
    if (paginateTimerRef.current) window.clearTimeout(paginateTimerRef.current);
    paginateTimerRef.current = window.setTimeout(() => {
      recalculatePagination();
    }, 60);
  }, [recalculatePagination]);

  const updateCounts = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const text = (el.innerText ?? "").replace(/\u00a0/g, " ").trim();
    setIsEmpty(text.length === 0 && !el.querySelector("img, table, [data-page-break]"));
    setWordCount(text ? text.split(/\s+/).length : 0);
    setCharCount(text.length);
  }, []);

  // Initialize content only when initialHtml actually changes
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastInitHtmlRef.current === initialHtml) return;
    lastInitHtmlRef.current = initialHtml;
    el.innerHTML = initialHtml && initialHtml.trim() ? initialHtml : "<p><br></p>";
    updateCounts();
    schedulePaginate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHtml]);

  // Re-paginate whenever page size, orientation, margins, font or line spacing change
  useEffect(() => {
    schedulePaginate();
  }, [dims, margins, lineSpacing, fontName, schedulePaginate]);

  // Re-paginate when pasted/inserted images finish loading or window resizes
  useEffect(() => {
    const el = editorRef.current;
    const onLoadCapture = () => schedulePaginate();
    const onResize = () => schedulePaginate();
    if (el) el.addEventListener("load", onLoadCapture, true);
    window.addEventListener("resize", onResize);
    return () => {
      if (el) el.removeEventListener("load", onLoadCapture, true);
      window.removeEventListener("resize", onResize);
    };
  }, [schedulePaginate]);

  // Close popovers on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (layoutMenuRef.current && !layoutMenuRef.current.contains(e.target as Node)) {
        setLayoutOpen(false);
      }
      if (tplMenuRef.current && !tplMenuRef.current.contains(e.target as Node)) {
        setTplOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, []);

  const saveDraftNow = useCallback(() => {
    try {
      const el = editorRef.current;
      if (!el) return;
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          title,
          html: sanitizeHtmlForExport(el),
          paperSize,
          orientation,
          marginPreset,
          lineSpacing,
          fontName,
          headerText,
          footerText,
          savedAt: Date.now(),
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [title, paperSize, orientation, marginPreset, lineSpacing, fontName, headerText, footerText]);

  // Quiet local autosave draft (never blocks UI)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveDraftNow();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [saveDraftNow, wordCount, charCount]);

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    updateCounts();
    schedulePaginate();
  };

  const handleInsertPageBreak = () => {
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, `${PAGE_BREAK_HTML}<p><br></p>`);
    updateCounts();
    schedulePaginate();
    showToast("Salto de página insertado (Ctrl+Enter).");
  };

  const handleInsertTable = () => {
    const html = `<table><tbody>
      <tr><td><strong>Encabezado 1</strong></td><td><strong>Encabezado 2</strong></td><td><strong>Encabezado 3</strong></td></tr>
      <tr><td>Dato</td><td>Dato</td><td>Dato</td></tr>
      <tr><td>Dato</td><td>Dato</td><td>Dato</td></tr>
    </tbody></table><p><br></p>`;
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, html);
    updateCounts();
    schedulePaginate();
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        editorRef.current?.focus();
        document.execCommand(
          "insertHTML",
          false,
          `<img src="${reader.result}" alt="Imagen insertada" /><p><br></p>`
        );
        updateCounts();
        schedulePaginate();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInsertToc = () => {
    const el = editorRef.current;
    if (!el) return;

    // Remove previous TOC and its page break so updating is idempotent
    const existingToc = el.querySelector('[data-toc-generated="true"]');
    if (existingToc) {
      const next = existingToc.nextElementSibling;
      if (next && next.getAttribute("data-toc-break") === "true") next.remove();
      existingToc.remove();
    }

    const initialHeadings = Array.from(el.querySelectorAll("h1, h2, h3")).filter(
      (h) => (h.textContent ?? "").trim().length > 0
    );
    if (initialHeadings.length === 0) {
      showToast("Usa Título 1, Título 2 o Título 3 primero para generar la tabla.");
      return;
    }

    const renderTocRows = (headings: Element[], editorTop: number) =>
      headings
        .map((h) => {
          const tag = h.tagName.toLowerCase();
          const indent = tag === "h1" ? 0 : tag === "h2" ? 18 : 34;
          const txt = (h.textContent ?? "")
            .trim()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
          const relTop = Math.max(0, h.getBoundingClientRect().top - editorTop);
          const pg = Math.max(1, Math.floor(relTop / pageStride) + 1);
          const fw = tag === "h1" ? "font-weight:600;" : "font-weight:400;";
          return `<p style="margin:3px 0;padding-left:${indent}px;${fw}display:flex;justify-content:space-between;gap:8px;"><span>${txt}</span><span>${pg}</span></p>`;
        })
        .join("");

    // Pass 1: insert TOC with preliminary rows + explicit page break so its real height is accounted for
    const prelimTop = el.getBoundingClientRect().top;
    const toc = document.createElement("div");
    toc.setAttribute("data-toc-generated", "true");
    toc.setAttribute(
      "style",
      "margin:0 0 12px 0;padding:16px 20px;border:1px solid #d6d6e3;border-radius:8px;background:#f7f6fb;"
    );
    toc.innerHTML = `<h2 style="margin:0 0 10px 0;color:#20398f;">Tabla de contenido</h2>${renderTocRows(initialHeadings, prelimTop)}`;

    const tocBreak = document.createElement("div");
    tocBreak.setAttribute("data-page-break", "true");
    tocBreak.setAttribute("data-toc-break", "true");
    tocBreak.setAttribute("contenteditable", "false");

    const first = el.firstChild;
    el.insertBefore(toc, first);
    el.insertBefore(tocBreak, toc.nextSibling);

    // Pass 2: paginate WITH the full-height TOC inserted, then update rows with real final page numbers
    recalculatePagination();

    const editorTop = el.getBoundingClientRect().top;
    const realHeadings = Array.from(el.querySelectorAll("h1, h2, h3")).filter(
      (h) =>
        (h.textContent ?? "").trim().length > 0 &&
        !h.closest('[data-toc-generated="true"]')
    );

    toc.innerHTML = `<h2 style="margin:0 0 10px 0;color:#20398f;">Tabla de contenido</h2>${renderTocRows(realHeadings, editorTop)}`;
    recalculatePagination();
    updateCounts();
    showToast(`Tabla de contenido generada con páginas reales (${realHeadings.length} títulos).`);
  };

  const handleApplyApa7 = () => {
    setPaperSize("letter");
    setOrientation("portrait");
    setMarginPreset("normal");
    setLineSpacing("2.0");
    setFontName("Times New Roman");
    setDifferentFirstPage(true);
    setShowPageNumbers(true);
    setLayoutOpen(false);
    showToast("Formato APA 7 aplicado (Carta, márgenes 2.54 cm, interlineado 2.0).");
  };

  const handleLoadTemplate = (tplId: WordTemplateId) => {
    const tpl = WORD_TEMPLATES[tplId];
    if (!tpl || !editorRef.current) return;
    editorRef.current.innerHTML = tpl.html || "<p><br></p>";
    if (tplId === "apa7") {
      handleApplyApa7();
    }
    setTplOpen(false);
    updateCounts();
    schedulePaginate();
    showToast(`Plantilla "${tpl.name}" cargada.`);
  };

  const handleInsertCover = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = buildCoverPageHtml(coverForm);
    el.insertAdjacentHTML("afterbegin", html);
    setDifferentFirstPage(true);
    setCoverOpen(false);
    updateCounts();
    schedulePaginate();
    showToast("Portada académica insertada al inicio del documento.");
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleInsertPageBreak();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      saveDraftNow();
      showToast("Borrador guardado localmente en tu equipo.");
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    const idx = Math.min(pageCount, Math.max(1, Math.floor((scrollTop + 120) / pageStride) + 1));
    setCurrentPage(idx);
  };

  const exportWithCleanHtml = (fn: (t: string, h: string) => void) => {
    const el = editorRef.current;
    const clean = el ? sanitizeHtmlForExport(el) : "";
    fn(title.trim() || "Documento sin título", clean);
  };

  const totalCanvasHeight = pageCount * pageHeight + (pageCount - 1) * PAGE_GAP_PX;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-container-low text-on-surface">
      {/* Top document header bar */}
      <header className="word-editor-chrome shrink-0 h-12 border-b border-outline-variant bg-surface-container-lowest px-3 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2 min-w-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="motion-state inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Volver</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOutlineOpen((v) => !v)}
            title="Esquema del documento"
            aria-label="Esquema del documento"
            className={`motion-state inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
              outlineOpen
                ? "bg-secondary-container text-primary"
                : "text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <FileText className="h-4 w-4 text-primary shrink-0 hidden sm:block" />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Nombre del documento"
            className="min-w-0 w-36 sm:w-56 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-on-surface hover:border-outline-variant focus:border-primary focus:outline-none"
          />
          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-on-surface-variant whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1B7A4B]" />
            Guardado localmente
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            title="Imprimir"
            className="motion-state hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
          >
            <Printer className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => exportWithCleanHtml(onExportDocx)}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-low px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer disabled:opacity-50"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5 text-primary" />}
            <span className="hidden sm:inline">Descargar .docx</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => exportWithCleanHtml(onSaveAsPdf)}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-on-primary hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            <FileOutput className="h-3.5 w-3.5" />
            <span>Guardar PDF</span>
          </button>
        </div>
      </header>

      {/* Microsoft Word-style compact tabbed Ribbon */}
      <div className="word-editor-chrome shrink-0 border-b border-outline-variant/80 bg-surface-container-low z-20">
        {/* Ribbon tabs row */}
        <div className="flex items-center justify-center gap-1 px-3 pt-1 border-b border-outline-variant/50">
          {(
            [
              ["inicio", "Inicio"],
              ["insertar", "Insertar"],
              ["referencias", "Referencias"],
              ["revisar", "Revisar"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRibbonTab(id)}
              className={`motion-state px-3 py-1 text-xs font-medium rounded-t-md border-b-2 cursor-pointer ${
                ribbonTab === id
                  ? "border-primary text-primary bg-surface-container-lowest/70"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Active Ribbon commands row */}
        <div className="px-3 py-1.5 flex flex-wrap items-center justify-center gap-1">
          {ribbonTab === "inicio" && (
            <>
              <IconBtn title="Deshacer" onClick={() => exec("undo")}><Undo2 className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Rehacer" onClick={() => exec("redo")}><Redo2 className="h-3.5 w-3.5" /></IconBtn>
              <Sep />
              <select
                defaultValue="p"
                onChange={(e) => exec("formatBlock", e.target.value)}
                aria-label="Estilo de párrafo"
                className="h-7 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="p">Normal</option>
                <option value="h1">Título 1</option>
                <option value="h2">Título 2</option>
                <option value="h3">Título 3</option>
              </select>
              <select
                value={fontName}
                onChange={(e) => {
                  setFontName(e.target.value);
                  exec("fontName", e.target.value);
                }}
                aria-label="Fuente"
                className="h-7 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary max-w-[132px]"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <Sep />
              <IconBtn title="Negrita (Ctrl+B)" onClick={() => exec("bold")}><Bold className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Cursiva (Ctrl+I)" onClick={() => exec("italic")}><Italic className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Subrayado (Ctrl+U)" onClick={() => exec("underline")}><Underline className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Tachado" onClick={() => exec("strikeThrough")}><Strikethrough className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Subíndice" onClick={() => exec("subscript")}><Subscript className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Superíndice" onClick={() => exec("superscript")}><Superscript className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Resaltar amarillo" onClick={() => exec("hiliteColor", "#FEF08A")}><Highlighter className="h-3.5 w-3.5" /></IconBtn>
              <Sep />
              <IconBtn title="Izquierda" onClick={() => exec("justifyLeft")}><AlignLeft className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Centrar" onClick={() => exec("justifyCenter")}><AlignCenter className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Derecha" onClick={() => exec("justifyRight")}><AlignRight className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Justificar" onClick={() => exec("justifyFull")}><AlignJustify className="h-3.5 w-3.5" /></IconBtn>
              <Sep />
              <IconBtn title="Lista con viñetas" onClick={() => exec("insertUnorderedList")}><List className="h-3.5 w-3.5" /></IconBtn>
              <IconBtn title="Lista numerada" onClick={() => exec("insertOrderedList")}><ListOrdered className="h-3.5 w-3.5" /></IconBtn>
            </>
          )}

          {ribbonTab === "insertar" && (
            <>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertTable} className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer">
                <Table className="h-3.5 w-3.5 text-primary" />Tabla 3×3
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => fileInputRef.current?.click()} className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5 text-primary" />Imagen
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={handleInsertPageBreak} className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer">
                <Scissors className="h-3.5 w-3.5 text-primary" />Salto de página
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setCoverOpen(true)} className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer">
                <BookMarked className="h-3.5 w-3.5 text-primary" />Portada académica
              </button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("insertHorizontalRule")} className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer">
                <Minus className="h-3.5 w-3.5 text-primary" />Línea divisoria
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const url = window.prompt("Pega el enlace (https://…):");
                  if (url) exec("createLink", url);
                }}
                className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5 text-primary" />Enlace
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  exec(
                    "insertText",
                    new Date().toLocaleDateString("es", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  )
                }
                className="motion-state inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <CalendarDays className="h-3.5 w-3.5 text-primary" />Fecha
              </button>
            </>
          )}

          {ribbonTab === "referencias" && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleInsertToc}
                className="motion-state inline-flex h-7 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary cursor-pointer"
              >
                <ListTree className="h-3.5 w-3.5 text-primary" />Generar Tabla de contenido
              </button>
              <button
                type="button"
                onClick={() => setOutlineOpen((v) => !v)}
                className="motion-state inline-flex h-7 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary cursor-pointer"
              >
                <PanelLeft className="h-3.5 w-3.5 text-primary" />{outlineOpen ? "Ocultar esquema" : "Mostrar esquema"}
              </button>
              <button
                type="button"
                onClick={handleApplyApa7}
                className="motion-state inline-flex h-7 items-center gap-1 rounded-md bg-secondary-container px-2.5 text-xs font-medium text-primary hover:opacity-90 cursor-pointer"
              >
                Formato APA 7
              </button>
            </>
          )}

          {ribbonTab === "revisar" && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#1B7A4B]" />
                Corrector ortográfico activo
              </span>
              <Sep />
              <span className="font-mono tabular-nums">{pageCount} {pageCount === 1 ? "página" : "páginas"}</span>
              <span className="font-mono tabular-nums">{wordCount.toLocaleString("es")} palabras</span>
              <span className="font-mono tabular-nums">{charCount.toLocaleString("es")} caracteres</span>
            </div>
          )}

          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleInsertImage} className="hidden" />
          <Sep />
          {/* Always-accessible Templates & Page Setup */}
          <div ref={tplMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setTplOpen((v) => !v)}
            className="motion-state inline-flex h-7 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs font-medium text-on-surface hover:border-primary cursor-pointer"
          >
            <LayoutTemplate className="h-3.5 w-3.5 text-primary" />
            <span className="hidden sm:inline">Plantillas</span>
          </button>
          {tplOpen && (
            <div className="surface-enter modal-shadow absolute right-0 top-8.5 z-40 w-60 rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 text-xs">
              {Object.values(WORD_TEMPLATES).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleLoadTemplate(tpl.id)}
                  className="motion-state w-full rounded-lg px-2.5 py-2 text-left hover:bg-surface-container cursor-pointer"
                >
                  <p className="font-medium text-on-surface">{tpl.name}</p>
                  <p className="text-[11px] text-on-surface-variant">{tpl.description}</p>
                </button>
              ))}
              <div className="my-1 border-t border-outline-variant/60" />
              <button
                type="button"
                onClick={() => {
                  setTplOpen(false);
                  setCoverOpen(true);
                }}
                className="motion-state w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left font-medium text-primary hover:bg-surface-container cursor-pointer"
              >
                <BookMarked className="h-3.5 w-3.5" />
                Insertar portada académica…
              </button>
            </div>
          )}
        </div>

        {/* Page Layout / Size / Margins / Line Spacing popover */}
        <div ref={layoutMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setLayoutOpen((v) => !v)}
            className="motion-state inline-flex h-7 items-center gap-1 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs font-medium text-on-surface hover:border-primary cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
            <span>Diseño</span>
          </button>

          {layoutOpen && (
            <div className="surface-enter modal-shadow absolute right-0 top-8.5 z-40 w-72 rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-display font-semibold text-sm text-on-surface">Diseño de página</p>
                <button
                  type="button"
                  onClick={handleApplyApa7}
                  className="rounded-md bg-secondary-container px-2 py-1 text-[11px] font-medium text-primary hover:opacity-90 cursor-pointer"
                >
                  Formato APA 7
                </button>
              </div>

              {/* Paper size */}
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-on-surface-variant">Tamaño de papel</label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as PaperSizeId)}
                  className="w-full h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs text-on-surface"
                >
                  {Object.values(PAPER_SIZES).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.widthCm} × {s.heightCm} cm)
                    </option>
                  ))}
                </select>
                {paperSize === "custom" && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-on-surface-variant">Ancho (cm)</span>
                      <input
                        type="number"
                        min={10}
                        max={60}
                        step={0.1}
                        value={customWidthCm}
                        onChange={(e) => setCustomWidthCm(Number(e.target.value) || 21)}
                        className="w-full h-7 rounded border border-outline-variant px-2 font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-on-surface-variant">Alto (cm)</span>
                      <input
                        type="number"
                        min={10}
                        max={60}
                        step={0.1}
                        value={customHeightCm}
                        onChange={(e) => setCustomHeightCm(Number(e.target.value) || 29.7)}
                        className="w-full h-7 rounded border border-outline-variant px-2 font-mono text-xs"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Orientation & Margins */}
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-on-surface-variant">Orientación</span>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as PageOrientation)}
                    className="w-full h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs"
                  >
                    <option value="portrait">Vertical</option>
                    <option value="landscape">Horizontal</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-on-surface-variant">Márgenes</span>
                  <select
                    value={marginPreset}
                    onChange={(e) => setMarginPreset(e.target.value as MarginPresetId)}
                    className="w-full h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs"
                  >
                    {Object.values(MARGIN_PRESETS).map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Line spacing */}
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-on-surface-variant">Interlineado</span>
                <select
                  value={lineSpacing}
                  onChange={(e) => setLineSpacing(e.target.value)}
                  className="w-full h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs"
                >
                  {LINE_SPACINGS.map((ls) => (
                    <option key={ls.value} value={ls.value}>{ls.label}</option>
                  ))}
                </select>
              </label>

              {/* Header / Footer */}
              <div className="space-y-1.5 pt-1 border-t border-outline-variant/60">
                <input
                  type="text"
                  value={headerText}
                  onChange={(e) => setHeaderText(e.target.value)}
                  placeholder="Encabezado (opcional)…"
                  className="w-full h-7 rounded-md border border-outline-variant px-2 text-xs"
                />
                <input
                  type="text"
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder="Pie de página (opcional)…"
                  className="w-full h-7 rounded-md border border-outline-variant px-2 text-xs"
                />
                <label className="flex items-center gap-2 pt-0.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPageNumbers}
                    onChange={(e) => setShowPageNumbers(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Numerar páginas (Página X de Y)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={differentFirstPage}
                    onChange={(e) => setDifferentFirstPage(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Primera página diferente (portada)</span>
                </label>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Main body: optional live Outline + Paginated Physical Sheets */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {outlineOpen && (
          <aside className="word-editor-chrome w-56 shrink-0 border-r border-outline-variant bg-surface-container-lowest p-3 overflow-y-auto space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant px-1 pb-1">
              Esquema
            </p>
            {outline.length === 0 ? (
              <p className="text-xs text-on-surface-variant px-1 leading-relaxed">
                Tus títulos (H1, H2, H3) aparecerán aquí en tiempo real.
              </p>
            ) : (
              outline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => item.el.scrollIntoView({ behavior: "smooth", block: "center" })}
                  style={{ paddingLeft: `${(item.level - 1) * 12 + 6}px` }}
                  className="motion-state w-full flex items-center justify-between gap-2 rounded-md py-1 pr-1.5 text-left text-xs text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  <span className="truncate">{item.text}</span>
                  <span className="font-mono text-[10px] tabular-nums text-on-surface-variant shrink-0">
                    {item.pageNumber}
                  </span>
                </button>
              ))
            )}
          </aside>
        )}

        <main
          onScroll={handleScroll}
          className="word-editor-scroll flex-1 overflow-auto bg-[#e9edf3] py-8 px-4 flex justify-center"
        >
          <div
            className="relative shrink-0"
            style={{ width: dims.widthPx, height: totalCanvasHeight }}
          >
            {/* Layer 1 (behind text): crisp white paper sheets */}
            {Array.from({ length: pageCount }, (_, i) => {
              const pNum = i + 1;
              return (
                <div
                  key={`sheet-${pNum}`}
                  aria-hidden="true"
                  style={{
                    top: i * pageStride,
                    width: dims.widthPx,
                    height: pageHeight,
                  }}
                  className="pointer-events-none absolute left-0 bg-white rounded-[3px] shadow-[0_2px_10px_rgba(26,27,33,0.10),0_0_0_1px_rgba(26,27,33,0.08)]"
                />
              );
            })}

            {/* Layer 2 (editable text): continuous contentEditable aligned inside margins */}
            {isEmpty && (
              <div
                aria-hidden="true"
                style={{ top: margins.top, left: margins.left, right: margins.right }}
                className="pointer-events-none absolute z-10 text-[#94a3b8] text-sm leading-relaxed"
              >
                Empieza a escribir tu documento… (usa <strong className="font-medium">Ctrl+Enter</strong> para salto de página o <strong className="font-medium">Plantillas</strong> para formato APA 7).
              </div>
            )}

            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              spellCheck={true}
              onInput={() => {
                updateCounts();
                schedulePaginate();
              }}
              onPaste={(e) => {
                const htmlData = e.clipboardData?.getData("text/html") ?? "";
                const normalized = htmlData ? normalizePastedHtml(htmlData) : null;
                if (normalized) {
                  e.preventDefault();
                  document.execCommand("insertHTML", false, normalized);
                }
                window.setTimeout(() => {
                  updateCounts();
                  recalculatePagination();
                }, 40);
              }}
              onKeyDown={handleEditorKeyDown}
              style={{
                paddingTop: margins.top,
                paddingBottom: margins.bottom,
                paddingLeft: margins.left,
                paddingRight: margins.right,
                fontFamily: fontName,
                lineHeight: lineSpacing,
                minHeight: totalCanvasHeight,
              }}
              className="word-sheet-content relative z-10 w-full text-[#1a1b21] text-[15px] focus:outline-none"
            />

            {/* Layer 3 (opaque above margins/gaps): guarantees text NEVER overlaps gap or footer */}
            {Array.from({ length: pageCount }, (_, i) => {
              const pNum = i + 1;
              const hideChrome = differentFirstPage && pNum === 1;
              return (
                <React.Fragment key={`mask-${pNum}`}>
                  {/* Top margin / header opaque band */}
                  <div
                    aria-hidden="true"
                    style={{
                      top: i * pageStride,
                      width: dims.widthPx,
                      height: Math.max(24, margins.top - 6),
                    }}
                    className="pointer-events-none absolute left-0 z-20 bg-white rounded-t-[3px] flex items-center justify-center px-12"
                  >
                    {!hideChrome && headerText && (
                      <span className="text-[11px] text-[#64748b] truncate">
                        {headerText}
                      </span>
                    )}
                  </div>

                  {/* Bottom margin / footer opaque band */}
                  <div
                    aria-hidden="true"
                    style={{
                      top: i * pageStride + pageHeight - Math.max(28, margins.bottom - 6),
                      width: dims.widthPx,
                      height: Math.max(28, margins.bottom - 6),
                    }}
                    className="pointer-events-none absolute left-0 z-20 bg-white rounded-b-[3px] flex items-center justify-between"
                  >
                    {!hideChrome && (footerText || showPageNumbers) && (
                      <div
                        style={{ paddingLeft: margins.left, paddingRight: margins.right }}
                        className="w-full flex items-center justify-between text-[11px] text-[#64748b] font-mono tabular-nums"
                      >
                        <span className="font-sans truncate pr-4">{footerText}</span>
                        {showPageNumbers && (
                          <span className="shrink-0 ml-auto">
                            Página {pNum} de {pageCount}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Solid gray separation gap between physical sheets */}
                  {i < pageCount - 1 && (
                    <div
                      aria-hidden="true"
                      style={{
                        top: i * pageStride + pageHeight,
                        width: dims.widthPx + 4,
                        height: PAGE_GAP_PX,
                        left: -2,
                      }}
                      className="pointer-events-none absolute z-20 bg-[#e9edf3] border-t border-b border-[#cbd5e1]/60"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </main>
      </div>

      {/* Clean bottom status bar */}
      <footer className="word-editor-chrome shrink-0 h-8 border-t border-outline-variant bg-surface-container-lowest px-4 flex items-center justify-between text-[11px] font-mono tabular-nums text-on-surface-variant">
        <div className="flex items-center gap-3">
          <span>Página {currentPage} de {pageCount}</span>
          <span>{dims.widthCm} × {dims.heightCm} cm</span>
        </div>
        <div className="flex items-center gap-3">
          <span>{wordCount.toLocaleString("es")} palabras</span>
          <span>{charCount.toLocaleString("es")} caracteres</span>
        </div>
      </footer>

      {/* Academic Cover Page quick modal */}
      {coverOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setCoverOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--theme-backdrop)] p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-enter modal-shadow w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-on-surface">
                Insertar portada académica
              </h2>
              <button type="button" onClick={() => setCoverOpen(false)} className="text-on-surface-variant hover:text-on-surface cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            {(
              [
                ["title", "Título del trabajo"],
                ["subtitle", "Subtítulo (opcional)"],
                ["author", "Autor / Estudiante"],
                ["institution", "Universidad / Facultad"],
                ["course", "Curso / Materia"],
                ["professor", "Profesor / Docente"],
                ["date", "Fecha"],
              ] as const
            ).map(([key, label]) => (
              <input
                key={key}
                type="text"
                placeholder={label}
                value={coverForm[key]}
                onChange={(e) => setCoverForm((p) => ({ ...p, [key]: e.target.value }))}
                className="w-full h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCoverOpen(false)} className="h-8 rounded-lg px-3 text-xs text-on-surface-variant hover:bg-surface-container cursor-pointer">
                Cancelar
              </button>
              <button type="button" onClick={handleInsertCover} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-on-primary cursor-pointer">
                <Check className="h-3.5 w-3.5" />
                Insertar portada
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="word-editor-chrome surface-enter fixed bottom-12 left-1/2 -translate-x-1/2 z-50 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs text-on-surface modal-shadow"
        >
          {notice}
        </div>
      )}

      <style jsx global>{`
        .word-sheet-content h1 {
          font-size: 1.65rem;
          font-weight: 700;
          line-height: 1.25;
          margin: 0.4em 0 0.5em 0;
          border-bottom: 1px solid #e2e4ec;
          padding-bottom: 0.2em;
        }
        .word-sheet-content h2 {
          font-size: 1.25rem;
          font-weight: 600;
          line-height: 1.3;
          margin: 0.9em 0 0.4em 0;
        }
        .word-sheet-content h3 {
          font-size: 1.05rem;
          font-weight: 600;
          line-height: 1.35;
          margin: 0.7em 0 0.3em 0;
        }
        .word-sheet-content p {
          margin: 0 0 0.55em 0;
        }
        .word-sheet-content ul {
          list-style-type: disc;
          padding-left: 1.5rem;
          margin: 0.4em 0 0.65em 0;
        }
        .word-sheet-content ol {
          list-style-type: decimal;
          padding-left: 1.5rem;
          margin: 0.4em 0 0.65em 0;
        }
        .word-sheet-content table {
          width: 100%;
          border-collapse: collapse;
          margin: 0.75em 0;
          table-layout: fixed;
        }
        .word-sheet-content td,
        .word-sheet-content th {
          border: 1px solid #cbd5e1;
          padding: 0.45rem 0.6rem;
          vertical-align: top;
        }
        .word-sheet-content img {
          max-width: 100%;
          height: auto;
          border-radius: 4px;
          margin: 0.6rem 0;
        }
        .word-sheet-content [data-page-break="true"] {
          height: 1px;
          margin: 14px 0;
          border-top: 1px dashed #94a3b8;
          position: relative;
        }
        .word-sheet-content [data-page-break="true"]::after {
          content: "Salto de página";
          position: absolute;
          right: 0;
          top: -9px;
          background: #fffdfa;
          padding: 0 6px;
          font-size: 10px;
          color: #64748b;
          font-family: system-ui, sans-serif;
        }
        @media print {
          .word-editor-chrome {
            display: none !important;
          }
          .word-editor-scroll {
            overflow: visible !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
        }
      `}</style>
    </div>
  );
}

function IconBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={title}
      aria-label={title}
      className="motion-state inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-4 w-px bg-outline-variant/80" aria-hidden="true" />;
}

export default WordSheetEditor;
