"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  ChevronDown,
  FileDown,
  FileOutput,
  FileText,
  Hash,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListTree,
  Loader2,
  Palette,
  Printer,
  Redo2,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from "lucide-react";

export interface WordSheetEditorProps {
  initialTitle?: string;
  initialHtml?: string;
  onClose?: () => void;
  onSaveAsPdf: (title: string, html: string) => void;
  onExportDocx: (title: string, html: string) => void;
  isExporting?: boolean;
}

type BlockStyleValue = "p" | "h1" | "h2" | "h3";

interface ToolbarState {
  blockStyle: BlockStyleValue;
  fontName: string;
  fontSize: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  align: "left" | "center" | "right" | "justify";
  unorderedList: boolean;
  orderedList: boolean;
  foreColor: string;
  hiliteColor: string;
}

const BLOCK_STYLE_OPTIONS: { value: BlockStyleValue; label: string }[] = [
  { value: "p", label: "Normal" },
  { value: "h1", label: "Título 1" },
  { value: "h2", label: "Título 2" },
  { value: "h3", label: "Título 3" },
];

const FONT_FAMILIES = [
  "Arial",
  "Georgia",
  "Times New Roman",
  "Calibri",
  "Verdana",
  "Courier New",
] as const;

const FONT_SIZES: { value: string; label: string }[] = [
  { value: "1", label: "10px" },
  { value: "2", label: "12px" },
  { value: "3", label: "16px" },
  { value: "4", label: "18px" },
  { value: "5", label: "24px" },
  { value: "6", label: "28px" },
  { value: "7", label: "32px" },
];

const TEXT_COLOR_PRESETS = [
  { label: "Negro", value: "#1a1b21" },
  { label: "Índigo", value: "#20398f" },
  { label: "Azul", value: "#2563eb" },
  { label: "Rojo", value: "#dc2626" },
  { label: "Verde", value: "#16a34a" },
  { label: "Gris", value: "#64748b" },
] as const;

const HIGHLIGHT_PRESETS = [
  { label: "Amarillo", value: "#fef08a" },
  { label: "Verde", value: "#bbf7d0" },
  { label: "Azul", value: "#bfdbfe" },
  { label: "Rosa", value: "#fbcfe8" },
  { label: "Sin color", value: "transparent" },
] as const;

const INITIAL_TOOLBAR_STATE: ToolbarState = {
  blockStyle: "p",
  fontName: "Arial",
  fontSize: "3",
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  align: "left",
  unorderedList: false,
  orderedList: false,
  foreColor: "#1a1b21",
  hiliteColor: "transparent",
};

function normalizeBlockTag(raw: string): BlockStyleValue {
  const clean = raw.replace(/[<>]/g, "").trim().toLowerCase();
  if (clean === "h1" || clean === "h2" || clean === "h3") {
    return clean;
  }
  return "p";
}

function normalizeFontFamily(raw: string): string {
  const cleaned = raw.replace(/['"]/g, "").split(",")[0]?.trim() ?? "";
  const match = FONT_FAMILIES.find(
    (font) => font.toLowerCase() === cleaned.toLowerCase()
  );
  return match ?? "Arial";
}

export function WordSheetEditor({
  initialTitle = "Documento sin título",
  initialHtml = "",
  onClose,
  onSaveAsPdf,
  onExportDocx,
  isExporting = false,
}: WordSheetEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [toolbar, setToolbar] = useState<ToolbarState>(INITIAL_TOOLBAR_STATE);
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [isEmpty, setIsEmpty] = useState(true);
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [tocNotice, setTocNotice] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<"color" | "highlight" | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const highlightMenuRef = useRef<HTMLDivElement>(null);

  const updateCounts = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;

    const rawText = (el.innerText ?? el.textContent ?? "").replace(/\u200B/g, "");
    const trimmed = rawText.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const chars = rawText.replace(/\r?\n/g, "").length;
    const hasRichElements = Boolean(el.querySelector("img, table, hr"));

    setWordCount(words);
    setCharCount(chars);
    setIsEmpty(trimmed.length === 0 && !hasRichElements);
  }, []);

  const saveSelection = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });

    const sel = window.getSelection();
    if (!sel) return;

    if (
      savedRangeRef.current &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
      return;
    }

    if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const syncToolbarState = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    if (!el.contains(sel.anchorNode)) return;

    try {
      const align: ToolbarState["align"] = document.queryCommandState("justifyCenter")
        ? "center"
        : document.queryCommandState("justifyRight")
        ? "right"
        : document.queryCommandState("justifyFull")
        ? "justify"
        : "left";

      const rawBlock = String(document.queryCommandValue("formatBlock") || "p");
      const rawFont = String(document.queryCommandValue("fontName") || "Arial");
      const rawSize = String(document.queryCommandValue("fontSize") || "3");
      const validSize = FONT_SIZES.some((s) => s.value === rawSize) ? rawSize : "3";

      setToolbar((prev) => ({
        ...prev,
        blockStyle: normalizeBlockTag(rawBlock),
        fontName: normalizeFontFamily(rawFont),
        fontSize: validSize,
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strikeThrough: document.queryCommandState("strikeThrough"),
        align,
        unorderedList: document.queryCommandState("insertUnorderedList"),
        orderedList: document.queryCommandState("insertOrderedList"),
      }));
    } catch {
      // Ignore queryCommand errors in unsupported browser edge cases
    }
  }, []);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    el.innerHTML = initialHtml.trim() ? initialHtml : "<p><br></p>";
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {
      // Ignore if unsupported
    }
    updateCounts();
  }, [initialHtml, updateCounts]);

  useEffect(() => {
    const handleSelectionChange = () => {
      saveSelection();
      syncToolbarState();
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [saveSelection, syncToolbarState]);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        openMenu === "color" &&
        colorMenuRef.current &&
        !colorMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
      if (
        openMenu === "highlight" &&
        highlightMenuRef.current &&
        !highlightMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const execFormatCommand = useCallback(
    (command: string, value?: string) => {
      restoreSelection();
      try {
        document.execCommand(command, false, value);
      } catch {
        // Ignore command failures
      }
      saveSelection();
      syncToolbarState();
      updateCounts();
    },
    [restoreSelection, saveSelection, syncToolbarState, updateCounts]
  );

  const handleBlockStyleChange = (nextStyle: BlockStyleValue) => {
    execFormatCommand("formatBlock", `<${nextStyle}>`);
    setToolbar((prev) => ({ ...prev, blockStyle: nextStyle }));
  };

  const handleFontNameChange = (font: string) => {
    execFormatCommand("fontName", font);
    setToolbar((prev) => ({ ...prev, fontName: font }));
  };

  const handleFontSizeChange = (size: string) => {
    execFormatCommand("fontSize", size);
    setToolbar((prev) => ({ ...prev, fontSize: size }));
  };

  const handleTextColor = (color: string) => {
    execFormatCommand("foreColor", color);
    setToolbar((prev) => ({ ...prev, foreColor: color }));
    setOpenMenu(null);
  };

  const handleHighlightColor = (color: string) => {
    restoreSelection();
    try {
      const ok = document.execCommand("hiliteColor", false, color);
      if (!ok) {
        document.execCommand("backColor", false, color);
      }
    } catch {
      try {
        document.execCommand("backColor", false, color);
      } catch {
        // Ignore
      }
    }
    saveSelection();
    syncToolbarState();
    setToolbar((prev) => ({ ...prev, hiliteColor: color }));
    setOpenMenu(null);
  };

  const insertHtmlAtCursor = useCallback(
    (html: string) => {
      restoreSelection();
      let inserted = false;
      try {
        inserted = document.execCommand("insertHTML", false, html);
      } catch {
        inserted = false;
      }

      if (!inserted && editorRef.current) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const fragment = range.createContextualFragment(html);
          const lastChild = fragment.lastChild;
          range.insertNode(fragment);
          if (lastChild) {
            const nextRange = document.createRange();
            nextRange.setStartAfter(lastChild);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
        } else {
          editorRef.current.insertAdjacentHTML("beforeend", html);
        }
      }

      saveSelection();
      updateCounts();
    },
    [restoreSelection, saveSelection, updateCounts]
  );

  const handleInsertTable = () => {
    const tableHtml =
      `<table><tbody>` +
      `<tr><td><br></td><td><br></td><td><br></td></tr>` +
      `<tr><td><br></td><td><br></td><td><br></td></tr>` +
      `<tr><td><br></td><td><br></td><td><br></td></tr>` +
      `</tbody></table><p><br></p>`;
    insertHtmlAtCursor(tableHtml);
  };

  const handleImageFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const safeAlt = file.name.replace(/"/g, "&quot;");
      insertHtmlAtCursor(
        `<p><img src="${dataUrl}" alt="${safeAlt}" /></p><p><br></p>`
      );
    };
    reader.readAsDataURL(file);
  };

  const handleEditorKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;

    const sel = window.getSelection();
    const anchorNode = sel?.anchorNode ?? null;
    const anchorEl =
      anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement;
    const currentCell = anchorEl?.closest("td, th") as HTMLTableCellElement | null;

    if (currentCell) {
      event.preventDefault();
      const table = currentCell.closest("table");
      if (!table) return;
      const cells = Array.from(table.querySelectorAll("td, th"));
      const idx = cells.indexOf(currentCell);
      const nextIdx = event.shiftKey ? idx - 1 : idx + 1;
      const targetCell = cells[nextIdx];
      if (targetCell && sel) {
        const range = document.createRange();
        range.selectNodeContents(targetCell);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      return;
    }

    if (anchorEl?.closest("ul, ol")) {
      event.preventDefault();
      execFormatCommand(event.shiftKey ? "outdent" : "indent");
      return;
    }

    event.preventDefault();
    execFormatCommand("insertText", "\u00a0\u00a0\u00a0\u00a0");
  };

  const handleEditorInput = () => {
    const el = editorRef.current;
    if (el && el.innerHTML === "") {
      el.innerHTML = "<p><br></p>";
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(el.firstChild ?? el);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    saveSelection();
    updateCounts();
  };

  const handleInsertToc = () => {
    const el = editorRef.current;
    if (!el) return;

    const existingToc = el.querySelector('[data-toc-generated="true"]');
    if (existingToc) {
      existingToc.remove();
    }

    const headings = Array.from(el.querySelectorAll("h1, h2, h3")).filter(
      (h) => (h.textContent ?? "").trim().length > 0
    );

    if (headings.length === 0) {
      setTocNotice(
        "Primero usa los estilos Título 1, Título 2 o Título 3 en algún párrafo."
      );
      window.setTimeout(() => setTocNotice(null), 3500);
      return;
    }

    const pageHeightPx = 1056;
    const editorTop = el.getBoundingClientRect().top;

    const linesHtml = headings
      .map((h) => {
        const tag = h.tagName.toLowerCase();
        const indent = tag === "h1" ? 0 : tag === "h2" ? 18 : 34;
        const text = (h.textContent ?? "")
          .trim()
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const relTop = Math.max(0, h.getBoundingClientRect().top - editorTop);
        const estPage = Math.max(1, Math.floor(relTop / pageHeightPx) + 1);
        const weight = tag === "h1" ? "font-weight:600;" : "font-weight:400;";
        return `<p style="margin:2px 0;padding-left:${indent}px;${weight}">${text} ......................... ${estPage}</p>`;
      })
      .join("");

    const tocContainer = document.createElement("div");
    tocContainer.setAttribute("data-toc-generated", "true");
    tocContainer.setAttribute(
      "style",
      "margin:0 0 20px 0;padding:14px 18px;border:1px solid #d6d6e3;border-radius:8px;background:#f7f6fb;"
    );
    tocContainer.innerHTML = `<h2 style="margin:0 0 8px 0;color:#20398f;">Tabla de contenido</h2>${linesHtml}`;

    el.insertBefore(tocContainer, el.firstChild);
    updateCounts();
    setTocNotice(`Tabla de contenido actualizada (${headings.length} títulos).`);
    window.setTimeout(() => setTocNotice(null), 3000);
  };

  const getDocumentSnapshot = () => {
    const resolvedTitle = title.trim() || "Documento sin título";
    const resolvedHtml = editorRef.current?.innerHTML ?? "";
    return { resolvedTitle, resolvedHtml };
  };

  const toolbarBtnClass = (active = false) =>
    `motion-state inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs cursor-pointer ${
      active
        ? "border-primary bg-primary/10 text-primary"
        : "border-transparent text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60"
    }`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-container-low text-on-surface">
      {/* Document top bar */}
      <header className="word-editor-chrome shrink-0 border-b border-outline-variant bg-surface-container-lowest px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Volver</span>
              </button>
            )}

            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-transparent px-1.5 py-0.5 focus-within:border-outline-variant focus-within:bg-surface-container-low/50">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Nombre del documento"
                placeholder="Documento sin título"
                className="w-full max-w-xs bg-transparent font-display text-sm font-semibold text-on-surface outline-none placeholder:text-on-surface-variant/60 sm:text-base"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              title="Imprimir"
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Imprimir</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                const { resolvedTitle, resolvedHtml } = getDocumentSnapshot();
                onExportDocx(resolvedTitle, resolvedHtml);
              }}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>Descargar .docx</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                const { resolvedTitle, resolvedHtml } = getDocumentSnapshot();
                onSaveAsPdf(resolvedTitle, resolvedHtml);
              }}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-on-primary hover:opacity-92 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileOutput className="h-3.5 w-3.5" />
              )}
              <span>Guardar como PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Word-style formatting ribbon */}
      <div
        role="toolbar"
        aria-label="Herramientas de formato"
        className="word-editor-chrome shrink-0 border-b border-outline-variant bg-surface-container-lowest px-3 py-1.5 sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Undo / Redo */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("undo")}
              title="Deshacer (Ctrl+Z)"
              aria-label="Deshacer"
              className={toolbarBtnClass(false)}
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("redo")}
              title="Rehacer (Ctrl+Y)"
              aria-label="Rehacer"
              className={toolbarBtnClass(false)}
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Style, Font Family, Font Size */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Estilo de párrafo"
              value={toolbar.blockStyle}
              onMouseDown={saveSelection}
              onChange={(e) =>
                handleBlockStyleChange(e.target.value as BlockStyleValue)
              }
              className="motion-state h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs font-medium text-on-surface outline-none focus:border-primary cursor-pointer"
            >
              {BLOCK_STYLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Tipo de fuente"
              value={toolbar.fontName}
              onMouseDown={saveSelection}
              onChange={(e) => handleFontNameChange(e.target.value)}
              className="motion-state h-8 max-w-[140px] rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs text-on-surface outline-none focus:border-primary cursor-pointer"
            >
              {FONT_FAMILIES.map((font) => (
                <option key={font} value={font} style={{ fontFamily: font }}>
                  {font}
                </option>
              ))}
            </select>

            <select
              aria-label="Tamaño de fuente"
              value={toolbar.fontSize}
              onMouseDown={saveSelection}
              onChange={(e) => handleFontSizeChange(e.target.value)}
              className="motion-state h-8 rounded-md border border-outline-variant bg-surface-container-lowest px-2 font-mono text-xs tabular-nums text-on-surface outline-none focus:border-primary cursor-pointer"
            >
              {FONT_SIZES.map((size) => (
                <option key={size.value} value={size.value}>
                  {size.label}
                </option>
              ))}
            </select>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Bold, Italic, Underline, Strikethrough */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("bold")}
              title="Negrita (Ctrl+B)"
              aria-label="Negrita"
              aria-pressed={toolbar.bold}
              className={toolbarBtnClass(toolbar.bold)}
            >
              <Bold className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("italic")}
              title="Cursiva (Ctrl+I)"
              aria-label="Cursiva"
              aria-pressed={toolbar.italic}
              className={toolbarBtnClass(toolbar.italic)}
            >
              <Italic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("underline")}
              title="Subrayado (Ctrl+U)"
              aria-label="Subrayado"
              aria-pressed={toolbar.underline}
              className={toolbarBtnClass(toolbar.underline)}
            >
              <Underline className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("strikeThrough")}
              title="Tachado"
              aria-label="Tachado"
              aria-pressed={toolbar.strikeThrough}
              className={toolbarBtnClass(toolbar.strikeThrough)}
            >
              <Strikethrough className="h-4 w-4" />
            </button>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Text Color & Highlighter */}
          <div className="flex items-center gap-0.5">
            <div ref={colorMenuRef} className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() =>
                  setOpenMenu((prev) => (prev === "color" ? null : "color"))
                }
                title="Color de texto"
                aria-label="Color de texto"
                aria-expanded={openMenu === "color"}
                className="motion-state inline-flex h-8 items-center gap-0.5 rounded-md border border-transparent px-1.5 text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60 cursor-pointer"
              >
                <span className="flex flex-col items-center">
                  <Palette className="h-3.5 w-3.5" />
                  <span
                    className="mt-0.5 h-1 w-4 rounded-full"
                    style={{ backgroundColor: toolbar.foreColor }}
                  />
                </span>
                <ChevronDown className="h-3 w-3 text-on-surface-variant" />
              </button>

              {openMenu === "color" && (
                <div className="modal-shadow absolute left-0 top-full z-30 mt-1.5 w-48 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5">
                  <p className="mb-2 text-[11px] font-medium text-on-surface-variant">
                    Color de texto
                  </p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {TEXT_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleTextColor(preset.value)}
                        title={preset.label}
                        aria-label={preset.label}
                        className="motion-state h-6 w-6 rounded-full border border-outline-variant/80 hover:scale-110 cursor-pointer"
                        style={{ backgroundColor: preset.value }}
                      />
                    ))}
                  </div>
                  <label className="mt-2.5 flex items-center justify-between gap-2 border-t border-outline-variant/60 pt-2 text-xs text-on-surface-variant cursor-pointer">
                    <span>Personalizado</span>
                    <input
                      type="color"
                      value={toolbar.foreColor}
                      onMouseDown={saveSelection}
                      onChange={(e) => handleTextColor(e.target.value)}
                      className="h-6 w-8 cursor-pointer rounded border border-outline-variant bg-transparent p-0"
                    />
                  </label>
                </div>
              )}
            </div>

            <div ref={highlightMenuRef} className="relative">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  saveSelection();
                }}
                onClick={() =>
                  setOpenMenu((prev) =>
                    prev === "highlight" ? null : "highlight"
                  )
                }
                title="Resaltador"
                aria-label="Resaltador"
                aria-expanded={openMenu === "highlight"}
                className="motion-state inline-flex h-8 items-center gap-0.5 rounded-md border border-transparent px-1.5 text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60 cursor-pointer"
              >
                <span className="flex flex-col items-center">
                  <Highlighter className="h-3.5 w-3.5" />
                  <span
                    className="mt-0.5 h-1 w-4 rounded-full border border-outline-variant/60"
                    style={{
                      backgroundColor:
                        toolbar.hiliteColor === "transparent"
                          ? "transparent"
                          : toolbar.hiliteColor,
                    }}
                  />
                </span>
                <ChevronDown className="h-3 w-3 text-on-surface-variant" />
              </button>

              {openMenu === "highlight" && (
                <div className="modal-shadow absolute left-0 top-full z-30 mt-1.5 w-44 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5">
                  <p className="mb-2 text-[11px] font-medium text-on-surface-variant">
                    Color de resaltado
                  </p>
                  <div className="flex flex-col gap-1">
                    {HIGHLIGHT_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleHighlightColor(preset.value)}
                        className="motion-state flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-on-surface hover:bg-surface-container-low cursor-pointer"
                      >
                        <span
                          className="h-4 w-4 shrink-0 rounded border border-outline-variant"
                          style={{
                            backgroundColor:
                              preset.value === "transparent"
                                ? "transparent"
                                : preset.value,
                          }}
                        />
                        <span>{preset.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Alignment */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("justifyLeft")}
              title="Alinear a la izquierda"
              aria-label="Alinear a la izquierda"
              aria-pressed={toolbar.align === "left"}
              className={toolbarBtnClass(toolbar.align === "left")}
            >
              <AlignLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("justifyCenter")}
              title="Centrar"
              aria-label="Centrar"
              aria-pressed={toolbar.align === "center"}
              className={toolbarBtnClass(toolbar.align === "center")}
            >
              <AlignCenter className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("justifyRight")}
              title="Alinear a la derecha"
              aria-label="Alinear a la derecha"
              aria-pressed={toolbar.align === "right"}
              className={toolbarBtnClass(toolbar.align === "right")}
            >
              <AlignRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("justifyFull")}
              title="Justificar"
              aria-label="Justificar"
              aria-pressed={toolbar.align === "justify"}
              className={toolbarBtnClass(toolbar.align === "justify")}
            >
              <AlignJustify className="h-4 w-4" />
            </button>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Lists */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("insertUnorderedList")}
              title="Lista con viñetas"
              aria-label="Lista con viñetas"
              aria-pressed={toolbar.unorderedList}
              className={toolbarBtnClass(toolbar.unorderedList)}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execFormatCommand("insertOrderedList")}
              title="Lista numerada"
              aria-label="Lista numerada"
              aria-pressed={toolbar.orderedList}
              className={toolbarBtnClass(toolbar.orderedList)}
            >
              <ListOrdered className="h-4 w-4" />
            </button>
          </div>

          <span className="mx-1 h-5 w-px bg-outline-variant/80" />

          {/* Insert Table & Image */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertTable}
              title="Insertar tabla 3×3"
              aria-label="Insertar tabla 3×3"
              className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-transparent px-2 text-xs font-medium text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60 cursor-pointer"
            >
              <Table className="h-4 w-4" />
              <span className="hidden sm:inline">Tabla</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={() => fileInputRef.current?.click()}
              title="Insertar imagen"
              aria-label="Insertar imagen"
              className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-transparent px-2 text-xs font-medium text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <span className="hidden sm:inline">Imagen</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertToc}
              title="Generar o actualizar Tabla de contenido desde tus títulos"
              aria-label="Tabla de contenido"
              className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-transparent px-2 text-xs font-medium text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60 cursor-pointer"
            >
              <ListTree className="h-4 w-4 text-primary" />
              <span className="hidden md:inline">Tabla de contenido</span>
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPageNumbers((v) => !v)}
              aria-pressed={showPageNumbers}
              title="Mostrar/ocultar numeración de páginas"
              aria-label="Numerar páginas"
              className={`motion-state inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium cursor-pointer ${
                showPageNumbers
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-transparent text-on-surface hover:bg-surface-container-low hover:border-outline-variant/60"
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Numerar páginas</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageFileChange}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Central A4 continuous sheet canvas */}
      <main className="word-editor-scroll flex-1 overflow-y-auto px-3 py-6 sm:px-8 sm:py-10">
        <div className="relative mx-auto w-full max-w-[816px] min-h-[1056px] paper-sheet rounded-sm">
          {isEmpty && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 px-8 py-12 sm:px-14"
            >
              <p className="font-sans text-[15px] leading-[1.65] text-on-surface-variant/50">
                Empieza a escribir tu documento…
              </p>
              <p className="mt-1 font-sans text-xs text-on-surface-variant/40">
                Pulsa Enter para crear párrafos y usa la barra superior para dar
                formato, insertar tablas o añadir imágenes.
              </p>
            </div>
          )}

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            spellCheck={true}
            role="textbox"
            aria-multiline="true"
            aria-label="Hoja de documento editable"
            onInput={handleEditorInput}
            onKeyDown={handleEditorKeyDown}
            onKeyUp={() => {
              saveSelection();
              syncToolbarState();
            }}
            onMouseUp={() => {
              saveSelection();
              syncToolbarState();
            }}
            onFocus={syncToolbarState}
            className="word-sheet-content w-full min-h-[1056px] px-8 py-12 font-sans text-[15px] leading-[1.65] outline-none sm:px-14"
          />
        </div>
      </main>

      {/* Bottom status bar */}
      <footer className="word-editor-chrome shrink-0 border-t border-outline-variant bg-surface-container-lowest px-4 py-1.5 text-xs text-on-surface-variant">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans">Hoja A4 continua</span>
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span>{wordCount.toLocaleString("es")} palabras</span>
            <span aria-hidden="true" className="text-outline-variant">
              |
            </span>
            <span>{charCount.toLocaleString("es")} caracteres</span>
          </div>
        </div>
      </footer>

      {tocNotice && (
        <div
          role="status"
          className="word-editor-chrome surface-enter fixed bottom-12 left-1/2 -translate-x-1/2 z-40 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs text-on-surface modal-shadow"
        >
          {tocNotice}
        </div>
      )}

      {showPageNumbers && (
        <div className="word-editor-chrome shrink-0 border-t border-outline-variant/60 bg-surface-container-lowest px-4 py-1 text-right font-mono text-[11px] tabular-nums text-on-surface-variant">
          Numeración de páginas activa (se incluye automáticamente al guardar como PDF)
        </div>
      )}

      <style jsx global>{`
        .word-sheet-content h1 {
          font-family: var(--font-display);
          font-size: 2rem;
          font-weight: 700;
          line-height: 1.25;
          margin: 0 0 0.6em 0;
        }
        .word-sheet-content h2 {
          font-family: var(--font-display);
          font-size: 1.45rem;
          font-weight: 600;
          line-height: 1.3;
          margin: 1em 0 0.45em 0;
        }
        .word-sheet-content h3 {
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 600;
          line-height: 1.35;
          margin: 0.85em 0 0.35em 0;
        }
        .word-sheet-content p {
          margin: 0 0 0.65em 0;
        }
        .word-sheet-content ul {
          list-style-type: disc;
          padding-left: 1.5rem;
          margin: 0.45em 0 0.75em 0;
        }
        .word-sheet-content ol {
          list-style-type: decimal;
          padding-left: 1.5rem;
          margin: 0.45em 0 0.75em 0;
        }
        .word-sheet-content li {
          margin: 0.2em 0;
        }
        .word-sheet-content table {
          width: 100%;
          border-collapse: collapse;
          margin: 0.9em 0;
          table-layout: fixed;
        }
        .word-sheet-content td,
        .word-sheet-content th {
          border: 1px solid var(--theme-outline-variant);
          padding: 0.5rem 0.65rem;
          vertical-align: top;
          min-width: 60px;
          word-break: break-word;
        }
        .word-sheet-content img {
          max-width: 100%;
          height: auto;
          border-radius: 0.25rem;
          margin: 0.75rem 0;
        }
        .word-sheet-content font[size="1"] {
          font-size: 10px;
        }
        .word-sheet-content font[size="2"] {
          font-size: 12px;
        }
        .word-sheet-content font[size="3"] {
          font-size: 16px;
        }
        .word-sheet-content font[size="4"] {
          font-size: 18px;
        }
        .word-sheet-content font[size="5"] {
          font-size: 24px;
        }
        .word-sheet-content font[size="6"] {
          font-size: 28px;
        }
        .word-sheet-content font[size="7"] {
          font-size: 32px;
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
          .paper-sheet {
            box-shadow: none !important;
            max-width: 100% !important;
            min-height: auto !important;
          }
        }
      `}</style>
    </div>
  );
}

export default WordSheetEditor;
