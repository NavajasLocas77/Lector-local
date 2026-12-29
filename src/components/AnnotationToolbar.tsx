"use client";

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
  onToolChange: (tool: AnnotationTool) => void;
  onColorChange: (color: HighlightColorId) => void;
  onShapeChange: (shape: ShapeKind) => void;
  onInsertImage: () => void;
  onOpenWatermark: () => void;
  onToggleInvertPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSign: () => void;
  onExportMarkdown: () => void;
  viewMode?: "pdf" | "word";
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
  onToolChange,
  onColorChange,
  onShapeChange,
  onInsertImage,
  onOpenWatermark,
  onToggleInvertPdf,
  onUndo,
  onRedo,
  onOpenSign,
  onExportMarkdown,
  viewMode = "pdf",
  onToggleViewMode,
}: AnnotationToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Herramientas de anotación"
      className="h-11 shrink-0 border-b border-outline-variant/80 bg-surface-container-low px-2.5 sm:px-3.5 flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar z-10"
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

      <span className="hidden sm:block h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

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

      <span className="h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* Undo / Redo */}
      <div className="hidden sm:flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Deshacer"
          title="Deshacer (Ctrl+Z)"
          className="motion-state inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Rehacer"
          title="Rehacer (Ctrl+Y)"
          className="motion-state inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <span className="h-4 w-px bg-outline-variant/80 shrink-0 mx-0.5" aria-hidden="true" />

      {/* Sign, Invert Paper & Export Markdown */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenSign}
          className="motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
          className={`motion-state hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            invertPdf
              ? "bg-secondary-container text-primary"
              : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          }`}
        >
          <Contrast className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onExportMarkdown}
          aria-label="Exportar notas y subrayados a Markdown"
          title="Exportar notas (.md)"
          className="motion-state hidden md:inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>Notas .md</span>
        </button>

        {onToggleViewMode && (
          <button
            type="button"
            onClick={onToggleViewMode}
            aria-label={viewMode === "word" ? "Volver a vista PDF" : "Cambiar a modo Word editable"}
            aria-pressed={viewMode === "word"}
            title={viewMode === "word" ? "Volver a vista PDF" : "Convertir este PDF a vista editable tipo Word"}
            className={`motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              viewMode === "word"
                ? "border-primary bg-primary text-on-primary"
                : "border-primary/40 bg-secondary-container/50 text-primary hover:bg-secondary-container"
            }`}
          >
            <FilePenLine className="h-3.5 w-3.5" />
            <span>{viewMode === "word" ? "Volver a PDF" : "Modo Word"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
