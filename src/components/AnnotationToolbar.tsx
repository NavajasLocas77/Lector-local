"use client";

import { useEffect, useRef, useState } from "react";
import {
  MousePointer2,
  Highlighter,
  Underline,
  StickyNote,
  Type,
  PenLine,
  Eraser,
  Undo2,
  Redo2,
  PenTool,
  FileDown,
  Contrast,
  Square,
  Circle,
  Minus,
  MoveUpRight,
  ImagePlus,
  Stamp,
  FilePenLine,
  MoreHorizontal,
  ScanText,
  Crop,
  ShieldAlert,
  GitCompare,
  Quote,
  Replace,
  FileImage,
  Layers,
  Award,
} from "lucide-react";
import {
  HIGHLIGHT_COLORS,
  type AnnotationTool,
  type HighlightColorId,
  type ShapeKind,
} from "@/lib/types";

interface AnnotationToolbarProps {
  activeTool: AnnotationTool;
  activeColor: HighlightColorId;
  activeShape: ShapeKind;
  invertPdf: boolean;
  canUndo: boolean;
  canRedo: boolean;
  viewMode?: "pdf" | "word";
  onToolChange: (tool: AnnotationTool) => void;
  onColorChange: (color: HighlightColorId) => void;
  onShapeChange: (shape: ShapeKind) => void;
  onInsertImage: () => void;
  onOpenWatermark: () => void;
  onOpenStamps?: () => void;
  onOpenOcr?: () => void;
  onOpenCrop?: () => void;
  onOpenCompare?: () => void;
  onOpenCitations?: () => void;
  onOpenFindReplace?: () => void;
  onExportPng?: () => void;
  onExportAnki?: () => void;
  onToggleInvertPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSign: () => void;
  onExportMarkdown: () => void;
  onToggleViewMode?: () => void;
}

const TOOLS: { id: AnnotationTool; label: string; icon: React.ReactNode }[] = [
  { id: "select", label: "Seleccionar texto", icon: <MousePointer2 className="h-4 w-4" /> },
  { id: "highlight", label: "Resaltar", icon: <Highlighter className="h-4 w-4" /> },
  { id: "underline", label: "Subrayar", icon: <Underline className="h-4 w-4" /> },
  { id: "note", label: "Nota adhesiva", icon: <StickyNote className="h-4 w-4" /> },
  { id: "text", label: "Cuadro de texto / editar", icon: <Type className="h-4 w-4" /> },
  { id: "draw", label: "Dibujo libre", icon: <PenLine className="h-4 w-4" /> },
  { id: "eraser", label: "Borrador", icon: <Eraser className="h-4 w-4" /> },
];

const SHAPES: { id: ShapeKind; label: string; icon: React.ReactNode }[] = [
  { id: "rect", label: "Rectángulo", icon: <Square className="h-3.5 w-3.5" /> },
  { id: "circle", label: "Círculo", icon: <Circle className="h-3.5 w-3.5" /> },
  { id: "line", label: "Línea", icon: <Minus className="h-3.5 w-3.5" /> },
  { id: "arrow", label: "Flecha", icon: <MoveUpRight className="h-3.5 w-3.5" /> },
];

export function AnnotationToolbar({
  activeTool,
  activeColor,
  activeShape,
  invertPdf,
  canUndo,
  canRedo,
  viewMode = "pdf",
  onToolChange,
  onColorChange,
  onShapeChange,
  onInsertImage,
  onOpenWatermark,
  onOpenStamps,
  onOpenOcr,
  onOpenCrop,
  onOpenCompare,
  onOpenCitations,
  onOpenFindReplace,
  onExportPng,
  onExportAnki,
  onToggleInvertPdf,
  onUndo,
  onRedo,
  onOpenSign,
  onExportMarkdown,
  onToggleViewMode,
}: AnnotationToolbarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [moreOpen]);

  const menuAction = (fn?: () => void) => {
    setMoreOpen(false);
    fn?.();
  };

  return (
    <div
      role="toolbar"
      aria-label="Herramientas de anotación"
      className="h-11 shrink-0 border-b border-outline-variant/80 bg-surface-container-low px-2.5 sm:px-3.5 flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto sm:overflow-visible no-scrollbar z-20 relative"
    >
      {/* Core tools */}
      <div className="flex items-center gap-0.5 shrink-0">
        {TOOLS.map((tool) => {
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onToolChange(tool.id)}
              aria-label={tool.label}
              aria-pressed={active}
              title={tool.label}
              className={`motion-state inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? "bg-secondary-container text-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              {tool.icon}
            </button>
          );
        })}
      </div>

      <span className="h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* 5 pastel highlight colors */}
      <div
        className="flex items-center gap-1.5 shrink-0"
        role="group"
        aria-label="Color de anotación"
      >
        {HIGHLIGHT_COLORS.map((color) => {
          const selected = activeColor === color.id;
          return (
            <button
              key={color.id}
              type="button"
              onClick={() => onColorChange(color.id)}
              aria-label={`Color ${color.label}`}
              aria-pressed={selected}
              title={color.label}
              className={`motion-state h-[18px] w-[18px] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                selected
                  ? "ring-2 ring-primary ring-offset-1 ring-offset-surface-container-low"
                  : "hover:opacity-85"
              }`}
              style={{
                backgroundColor: color.hex,
                border: `1px solid ${color.border}`,
              }}
            />
          );
        })}
      </div>

      <span className="h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* Shapes & Image insertion */}
      <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Formas e imágenes">
        {SHAPES.map((s) => {
          const active = activeTool === "shape" && activeShape === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                onShapeChange(s.id);
                onToolChange("shape");
              }}
              aria-label={`Insertar ${s.label.toLowerCase()}`}
              aria-pressed={active}
              title={s.label}
              className={`motion-state inline-flex h-8 w-7 items-center justify-center rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                active
                  ? "bg-secondary-container text-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              {s.icon}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onInsertImage}
          aria-label="Insertar imagen"
          title="Insertar imagen PNG/JPG"
          className="motion-state inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ImagePlus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenWatermark}
          aria-label="Marca de agua y numeración"
          title="Marca de agua, encabezado y números de página"
          className="motion-state hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Stamp className="h-4 w-4" />
        </button>
      </div>

      <span className="hidden sm:block h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* Undo / Redo */}
      <div className="hidden sm:flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Deshacer"
          title="Deshacer (Ctrl+Z)"
          className="motion-state inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Rehacer"
          title="Rehacer (Ctrl+Y)"
          className="motion-state inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <span className="h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* Sign, Night Paper, Markdown, Word Mode & More Menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSign}
          className="motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap"
        >
          <PenTool className="h-3.5 w-3.5 text-primary" />
          <span>Firmar</span>
        </button>

        <button
          type="button"
          onClick={onToggleInvertPdf}
          aria-label="Invertir colores de la hoja para lectura nocturna"
          aria-pressed={invertPdf}
          title="Invertir hoja (lectura nocturna)"
          className={`motion-state hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
            invertPdf
              ? "bg-secondary-container text-primary"
              : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          }`}
        >
          <Contrast className="h-4 w-4" />
        </button>

        {onToggleViewMode && (
          <button
            type="button"
            onClick={onToggleViewMode}
            aria-label={viewMode === "word" ? "Volver a vista PDF" : "Cambiar a modo Word editable"}
            aria-pressed={viewMode === "word"}
            title="Convertir este PDF a vista editable tipo Word (.docx)"
            className={`motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
              viewMode === "word"
                ? "border-primary bg-primary text-on-primary"
                : "border-primary/40 bg-secondary-container/50 text-primary hover:bg-secondary-container"
            }`}
          >
            <FilePenLine className="h-3.5 w-3.5" />
            <span>{viewMode === "word" ? "Volver a PDF" : "Modo Word"}</span>
          </button>
        )}

        {/* Compact "Más" dropdown for all v0.2.0 power tools */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-label="Más herramientas"
            title="Más herramientas avanzadas"
            className={`motion-state inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium cursor-pointer whitespace-nowrap ${
              moreOpen
                ? "border-primary bg-secondary-container text-primary"
                : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:border-outline"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="hidden lg:inline">Más</span>
          </button>

          {moreOpen && (
            <div
              role="menu"
              className="surface-enter absolute right-0 top-9.5 z-50 w-60 rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 modal-shadow text-xs"
            >
              <MenuItem
                icon={<Award className="h-3.5 w-3.5 text-primary" />}
                label="Sellos rápidos"
                onClick={() => menuAction(onOpenStamps)}
              />
              <MenuItem
                icon={<ScanText className="h-3.5 w-3.5 text-primary" />}
                label="OCR local (escaneos)"
                onClick={() => menuAction(onOpenOcr)}
              />
              <MenuItem
                icon={<Crop className="h-3.5 w-3.5 text-primary" />}
                label="Recortar márgenes"
                onClick={() => menuAction(onOpenCrop)}
              />
              <MenuItem
                icon={<ShieldAlert className="h-3.5 w-3.5 text-error" />}
                label="Censura permanente"
                onClick={() => menuAction(() => onToolChange("redact"))}
              />
              <div className="my-1 border-t border-outline-variant/60" />
              <MenuItem
                icon={<GitCompare className="h-3.5 w-3.5 text-primary" />}
                label="Comparar dos PDFs"
                onClick={() => menuAction(onOpenCompare)}
              />
              <MenuItem
                icon={<Quote className="h-3.5 w-3.5 text-primary" />}
                label="Citas APA / IEEE / BibTeX"
                onClick={() => menuAction(onOpenCitations)}
              />
              <MenuItem
                icon={<Replace className="h-3.5 w-3.5 text-primary" />}
                label="Buscar y reemplazar (Ctrl+H)"
                onClick={() => menuAction(onOpenFindReplace)}
              />
              <div className="my-1 border-t border-outline-variant/60" />
              <MenuItem
                icon={<FileImage className="h-3.5 w-3.5 text-primary" />}
                label="Exportar página a PNG"
                onClick={() => menuAction(onExportPng)}
              />
              <MenuItem
                icon={<Layers className="h-3.5 w-3.5 text-primary" />}
                label="Flashcards para Anki (.tsv)"
                onClick={() => menuAction(onExportAnki)}
              />
              <MenuItem
                icon={<FileDown className="h-3.5 w-3.5 text-primary" />}
                label="Exportar notas (.md)"
                onClick={() => menuAction(onExportMarkdown)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      role="menuitem"
      type="button"
      onClick={onClick}
      className="motion-state w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-on-surface hover:bg-surface-container cursor-pointer"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
