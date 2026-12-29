"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  FilePlus2,
  Heading1,
  Heading2,
  Italic,
  List,
  Loader2,
  Pilcrow,
  Trash2,
  X,
} from "lucide-react";
import type { DocBlock, DocBlockKind } from "@/lib/types";

interface NewDocumentModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePdf: (fileName: string, blocks: DocBlock[]) => void;
  isProcessing?: boolean;
}

const STYLE_LABELS: { value: DocBlockKind; label: string }[] = [
  { value: "h1", label: "Título" },
  { value: "h2", label: "Subtítulo" },
  { value: "p", label: "Párrafo" },
  { value: "bullet", label: "Lista" },
];

const PLACEHOLDERS: Record<DocBlockKind, string> = {
  h1: "Título principal del documento...",
  h2: "Subtítulo o sección...",
  p: "Escribe un párrafo...",
  bullet: "Elemento de lista...",
};

function makeBlockId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `blk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createInitialBlocks(): DocBlock[] {
  return [
    { id: makeBlockId(), kind: "h1", text: "", bold: true },
    { id: makeBlockId(), kind: "p", text: "" },
  ];
}

function normalizePdfFileName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "Apuntes_nuevo.pdf";
  return trimmed.toLowerCase().endsWith(".pdf") ? trimmed : `${trimmed}.pdf`;
}

export function NewDocumentModal({
  open,
  onClose,
  onCreatePdf,
  isProcessing = false,
}: NewDocumentModalProps) {
  const [fileName, setFileName] = useState("Apuntes_nuevo.pdf");
  const [blocks, setBlocks] = useState<DocBlock[]>(createInitialBlocks);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isProcessing) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, isProcessing]);

  useEffect(() => {
    if (!pendingFocusId) return;
    const target = textareaRefs.current[pendingFocusId];
    if (target) {
      target.focus();
      setPendingFocusId(null);
    }
  }, [blocks, pendingFocusId]);

  const wordCount = useMemo(() => {
    let total = 0;
    for (const block of blocks) {
      const words = block.text.trim().split(/\s+/).filter(Boolean);
      total += words.length;
    }
    return total;
  }, [blocks]);

  if (!open) return null;

  const updateBlock = (id: string, patch: Partial<DocBlock>) => {
    setBlocks((prev) =>
      prev.map((block) => (block.id === id ? { ...block, ...patch } : block))
    );
  };

  const addBlock = (kind: DocBlockKind) => {
    const newBlock: DocBlock = {
      id: makeBlockId(),
      kind,
      text: "",
      bold: kind === "h1" || kind === "h2" ? true : false,
      italic: false,
    };
    setBlocks((prev) => [...prev, newBlock]);
    setPendingFocusId(newBlock.id);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((block) => block.id !== id);
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isProcessing) return;
    onCreatePdf(normalizePdfFileName(fileName), blocks);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--theme-backdrop)]"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isProcessing) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-doc-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="new-doc-modal-title"
              className="font-display text-xl font-semibold leading-tight text-on-surface"
            >
              Crear documento nuevo
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Redacta tus apuntes en bloques y genera un PDF A4 listo para leer o editar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Cerrar ventana"
            className="motion-state inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* File name & quick insert bar */}
        <div className="border-b border-outline-variant bg-surface-container-low/70 px-6 py-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex flex-1 items-center gap-2.5 text-sm">
              <span className="shrink-0 font-medium text-on-surface-variant">
                Archivo:
              </span>
              <input
                type="text"
                value={fileName}
                onChange={(event) => setFileName(event.target.value)}
                placeholder="Apuntes_nuevo.pdf"
                disabled={isProcessing}
                className="motion-state h-9 w-full max-w-xs rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
              />
            </label>

            <span className="font-mono text-xs text-on-surface-variant tabular-nums">
              {wordCount} {wordCount === 1 ? "palabra" : "palabras"} · {blocks.length}{" "}
              {blocks.length === 1 ? "bloque" : "bloques"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-on-surface-variant">
              Agregar bloque:
            </span>
            <button
              type="button"
              onClick={() => addBlock("p")}
              disabled={isProcessing}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-45"
            >
              <Pilcrow className="h-3.5 w-3.5 text-primary" />
              <span>+ Párrafo</span>
            </button>
            <button
              type="button"
              onClick={() => addBlock("h1")}
              disabled={isProcessing}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-45"
            >
              <Heading1 className="h-3.5 w-3.5 text-primary" />
              <span>+ Título</span>
            </button>
            <button
              type="button"
              onClick={() => addBlock("h2")}
              disabled={isProcessing}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-45"
            >
              <Heading2 className="h-3.5 w-3.5 text-primary" />
              <span>+ Subtítulo</span>
            </button>
            <button
              type="button"
              onClick={() => addBlock("bullet")}
              disabled={isProcessing}
              className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-45"
            >
              <List className="h-3.5 w-3.5 text-primary" />
              <span>+ Viñeta</span>
            </button>
          </div>
        </div>

        {/* Editable Blocks List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {blocks.map((block, index) => {
            const isHeading = block.kind === "h1" || block.kind === "h2";
            const isBoldActive = isHeading || Boolean(block.bold);
            const isItalicActive = Boolean(block.italic);

            const textareaStyleClass =
              block.kind === "h1"
                ? "font-display text-lg font-bold leading-snug"
                : block.kind === "h2"
                  ? "font-display text-base font-semibold leading-snug"
                  : "text-sm leading-relaxed";

            return (
              <div
                key={block.id}
                className="rounded-xl border border-outline-variant bg-surface-container-low p-3 transition-colors focus-within:border-primary"
              >
                {/* Block Controls */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Estilo del bloque ${index + 1}`}
                      value={block.kind}
                      disabled={isProcessing}
                      onChange={(event) => {
                        const nextKind = event.target.value as DocBlockKind;
                        updateBlock(block.id, {
                          kind: nextKind,
                          bold:
                            nextKind === "h1" || nextKind === "h2"
                              ? true
                              : block.bold,
                        });
                      }}
                      className="motion-state h-7 rounded-md border border-outline-variant bg-surface-container-lowest px-2 text-xs font-medium text-on-surface focus:border-primary focus:outline-none cursor-pointer"
                    >
                      {STYLE_LABELS.map((style) => (
                        <option key={style.value} value={style.value}>
                          {style.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isProcessing || isHeading}
                      aria-label="Negrita"
                      aria-pressed={isBoldActive}
                      title={
                        isHeading
                          ? "Los títulos ya usan negrita"
                          : "Alternar negrita"
                      }
                      onClick={() =>
                        updateBlock(block.id, { bold: !block.bold })
                      }
                      className={`motion-state inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs cursor-pointer disabled:cursor-default ${
                        isBoldActive
                          ? "border-primary bg-secondary-container text-on-secondary-container"
                          : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                      } ${isHeading ? "opacity-75" : ""}`}
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      aria-label="Cursiva"
                      aria-pressed={isItalicActive}
                      title="Alternar cursiva"
                      onClick={() =>
                        updateBlock(block.id, { italic: !block.italic })
                      }
                      className={`motion-state inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs cursor-pointer ${
                        isItalicActive
                          ? "border-primary bg-secondary-container text-on-secondary-container"
                          : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isProcessing || index === 0}
                      onClick={() => moveBlock(index, -1)}
                      aria-label="Mover bloque arriba"
                      title="Subir bloque"
                      className="motion-state inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing || index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                      aria-label="Mover bloque abajo"
                      title="Bajar bloque"
                      className="motion-state inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing || blocks.length <= 1}
                      onClick={() => removeBlock(block.id)}
                      aria-label="Eliminar bloque"
                      title={
                        blocks.length <= 1
                          ? "Debe quedar al menos un bloque"
                          : "Eliminar bloque"
                      }
                      className="motion-state inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container hover:text-on-error-container disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Block Text Input */}
                <div className="flex items-start gap-2">
                  {block.kind === "bullet" && (
                    <span
                      aria-hidden="true"
                      className="mt-2 pl-1 text-base font-bold leading-none text-primary select-none"
                    >
                      •
                    </span>
                  )}
                  <textarea
                    ref={(el) => {
                      textareaRefs.current[block.id] = el;
                    }}
                    rows={block.kind === "p" ? 3 : 1}
                    spellCheck={true}
                    disabled={isProcessing}
                    value={block.text}
                    onChange={(event) =>
                      updateBlock(block.id, { text: event.target.value })
                    }
                    placeholder={PLACEHOLDERS[block.kind]}
                    className={`w-full resize-y rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 text-on-surface placeholder:text-on-surface-variant/55 focus:border-primary focus:outline-none ${textareaStyleClass} ${
                      isBoldActive ? "font-bold" : "font-normal"
                    } ${isItalicActive ? "italic" : ""}`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <span className="hidden text-xs text-on-surface-variant sm:inline">
            Formato A4 con paginación y numeración automática.
          </span>
          <div className="ml-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isProcessing}
              className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creando PDF...</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="h-4 w-4" />
                  <span>Crear y abrir PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
