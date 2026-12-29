"use client";

import { useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  FileDown,
  FileText,
  Italic,
  List,
  Plus,
  Trash2,
} from "lucide-react";
import type { DocBlock, DocBlockKind } from "@/lib/types";

interface WordModeViewProps {
  fileName: string;
  blocks: DocBlock[];
  onChangeBlocks: (blocks: DocBlock[]) => void;
  onExportDocx: () => void;
  onApplyToPdf: () => void;
  isLoading?: boolean;
  isExporting?: boolean;
}

const KIND_OPTIONS: { id: DocBlockKind; label: string }[] = [
  { id: "h1", label: "Título" },
  { id: "h2", label: "Subtítulo" },
  { id: "p", label: "Párrafo" },
  { id: "bullet", label: "Lista" },
];

export function WordModeView({
  fileName,
  blocks,
  onChangeBlocks,
  onExportDocx,
  onApplyToPdf,
  isLoading = false,
  isExporting = false,
}: WordModeViewProps) {
  const wordCount = useMemo(() => {
    const joined = blocks.map((b) => b.text).join(" ").trim();
    return joined ? joined.split(/\s+/).length : 0;
  }, [blocks]);

  const updateBlock = (id: string, patch: Partial<DocBlock>) => {
    onChangeBlocks(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const addBlock = (kind: DocBlockKind) => {
    onChangeBlocks([
      ...blocks,
      {
        id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        text: "",
        bold: kind === "h1" || kind === "h2",
      },
    ]);
  };

  const removeBlock = (id: string) => {
    if (blocks.length <= 1) return;
    onChangeBlocks(blocks.filter((b) => b.id !== id));
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    onChangeBlocks(next);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface-container-low">
      {/* Sub-toolbar for Word editable view */}
      <div className="shrink-0 border-b border-outline-variant/80 bg-surface-container-lowest px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => addBlock("h1")}
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Título
          </button>
          <button
            type="button"
            onClick={() => addBlock("h2")}
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Subtítulo
          </button>
          <button
            type="button"
            onClick={() => addBlock("p")}
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Párrafo
          </button>
          <button
            type="button"
            onClick={() => addBlock("bullet")}
            className="motion-state inline-flex h-8 items-center gap-1 rounded-md border border-outline-variant px-2.5 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer"
          >
            <List className="h-3.5 w-3.5" />
            Lista
          </button>
          <span className="ml-2 font-mono text-xs tabular-nums text-on-surface-variant">
            {wordCount.toLocaleString("es")} palabras
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isExporting || isLoading}
            onClick={onExportDocx}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-low px-3 text-xs font-medium text-on-surface hover:border-primary hover:text-primary cursor-pointer disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5 text-primary" />
            Descargar .docx (Word)
          </button>
          <button
            type="button"
            disabled={isExporting || isLoading}
            onClick={onApplyToPdf}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-on-primary hover:opacity-95 cursor-pointer disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Guardar como PDF
          </button>
        </div>
      </div>

      {/* Editable Word-style paper sheet */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-4">
          <p className="text-xs text-on-surface-variant text-center">
            Editando <span className="font-medium text-on-surface">{fileName}</span> en vista editable local (las imágenes o tablas complejas del PDF original pueden simplificarse).
          </p>

          {isLoading ? (
            <div className="paper-sheet rounded-xl p-12 text-center">
              <p className="font-display text-base font-semibold text-on-surface">
                Extrayendo texto del PDF en tu equipo…
              </p>
              <p className="text-xs text-on-surface-variant mt-1">
                No se sube ningún archivo a internet.
              </p>
            </div>
          ) : (
            <div className="paper-sheet rounded-lg px-6 sm:px-12 py-8 sm:py-10 space-y-3">
              {blocks.map((block, index) => (
                <div
                  key={block.id}
                  className="group relative rounded-md border border-transparent hover:border-outline-variant/60 focus-within:border-primary/50 p-1.5 -mx-1.5 transition-colors"
                >
                  {/* Floating mini block controls */}
                  <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-wrap items-center gap-1 mb-1">
                    <select
                      value={block.kind}
                      onChange={(e) =>
                        updateBlock(block.id, {
                          kind: e.target.value as DocBlockKind,
                        })
                      }
                      aria-label="Estilo del bloque"
                      className="h-6 rounded border border-outline-variant bg-surface-container-lowest px-1.5 text-[11px] text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {KIND_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => updateBlock(block.id, { bold: !block.bold })}
                      aria-label="Negrita"
                      className={`h-6 w-6 inline-flex items-center justify-center rounded border cursor-pointer ${
                        block.bold
                          ? "border-primary bg-secondary-container text-primary"
                          : "border-outline-variant/70 text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <Bold className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateBlock(block.id, { italic: !block.italic })}
                      aria-label="Cursiva"
                      className={`h-6 w-6 inline-flex items-center justify-center rounded border cursor-pointer ${
                        block.italic
                          ? "border-primary bg-secondary-container text-primary"
                          : "border-outline-variant/70 text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      <Italic className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveBlock(index, -1)}
                      aria-label="Subir bloque"
                      className="h-6 w-6 inline-flex items-center justify-center rounded border border-outline-variant/70 text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                      aria-label="Bajar bloque"
                      className="h-6 w-6 inline-flex items-center justify-center rounded border border-outline-variant/70 text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={blocks.length <= 1}
                      onClick={() => removeBlock(block.id)}
                      aria-label="Eliminar bloque"
                      className="h-6 w-6 inline-flex items-center justify-center rounded border border-outline-variant/70 text-on-surface-variant hover:text-error disabled:opacity-30 cursor-pointer ml-auto"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-start gap-2">
                    {block.kind === "bullet" && (
                      <span className="mt-1.5 text-on-surface select-none">•</span>
                    )}
                    <textarea
                      value={block.text}
                      spellCheck={true}
                      rows={Math.max(1, Math.ceil(block.text.length / 82))}
                      onChange={(e) =>
                        updateBlock(block.id, { text: e.target.value })
                      }
                      placeholder="Escribe aquí…"
                      className={`w-full resize-y bg-transparent focus:outline-none leading-relaxed text-[var(--theme-paper-text)] ${
                        block.kind === "h1"
                          ? "font-display text-2xl font-semibold"
                          : block.kind === "h2"
                          ? "font-display text-lg font-semibold"
                          : "text-[15px]"
                      } ${block.bold ? "font-bold" : ""} ${
                        block.italic ? "italic" : ""
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
