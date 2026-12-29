"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Replace, Search, X } from "lucide-react";
import type { PdfAnnotation } from "@/lib/types";

export interface FindReplaceModalProps {
  open: boolean;
  onClose: () => void;
  annotations: PdfAnnotation[];
  onReplaceAll: (find: string, replaceWith: string, matchCase: boolean) => number;
}

function countOccurrences(
  text: string,
  query: string,
  matchCase: boolean
): number {
  if (!query) return 0;
  const source = matchCase ? text : text.toLocaleLowerCase();
  const target = matchCase ? query : query.toLocaleLowerCase();

  let count = 0;
  let index = 0;
  while (true) {
    const foundAt = source.indexOf(target, index);
    if (foundAt === -1) break;
    count += 1;
    index = foundAt + target.length;
  }
  return count;
}

export function FindReplaceModal({
  open,
  onClose,
  annotations,
  onReplaceAll,
}: FindReplaceModalProps) {
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [lastReplacedCount, setLastReplacedCount] = useState<number | null>(
    null
  );
  const findInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setLastReplacedCount(null);
      return;
    }

    const focusTimer = window.setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const editableAnnotations = useMemo(
    () =>
      annotations.filter(
        (ann): ann is Extract<PdfAnnotation, { kind: "text" | "note" }> =>
          ann.kind === "text" || ann.kind === "note"
      ),
    [annotations]
  );

  const matchStats = useMemo(() => {
    if (!findText) {
      return { totalMatches: 0, affectedAnnotations: 0 };
    }
    let totalMatches = 0;
    let affectedAnnotations = 0;
    for (const ann of editableAnnotations) {
      const count = countOccurrences(ann.content, findText, matchCase);
      if (count > 0) {
        totalMatches += count;
        affectedAnnotations += 1;
      }
    }
    return { totalMatches, affectedAnnotations };
  }, [editableAnnotations, findText, matchCase]);

  if (!open) return null;

  const canReplace = findText.length > 0 && matchStats.totalMatches > 0;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canReplace) return;
    const replaced = onReplaceAll(findText, replaceText, matchCase);
    setLastReplacedCount(replaced);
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
      aria-labelledby="find-replace-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="surface-enter modal-shadow w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="find-replace-modal-title"
                className="font-display text-xl font-semibold leading-tight text-on-surface"
              >
                Buscar y reemplazar
              </h2>
              <kbd className="rounded-md border border-outline-variant bg-surface-container-low px-1.5 py-0.5 font-mono text-[11px] font-medium text-on-surface-variant">
                Ctrl+H
              </kbd>
            </div>
            <p className="mt-1 text-sm text-on-surface-variant">
              Busca y reemplaza en todos tus cuadros de texto y notas adhesivas.
            </p>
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
        <div className="space-y-4 px-6 py-5">
          <div className="space-y-1.5">
            <label
              htmlFor="find-replace-search"
              className="block text-xs font-medium text-on-surface-variant"
            >
              Buscar texto
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute inset-y-0 left-3 my-auto h-4 w-4 text-on-surface-variant" />
              <input
                ref={findInputRef}
                id="find-replace-search"
                type="text"
                value={findText}
                onChange={(e) => {
                  setFindText(e.target.value);
                  setLastReplacedCount(null);
                }}
                placeholder="Texto a buscar..."
                className="motion-state h-10 w-full rounded-lg border border-outline-variant bg-surface-container-low pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="find-replace-replacement"
              className="block text-xs font-medium text-on-surface-variant"
            >
              Reemplazar por
            </label>
            <input
              id="find-replace-replacement"
              type="text"
              value={replaceText}
              onChange={(e) => {
                setReplaceText(e.target.value);
                setLastReplacedCount(null);
              }}
              placeholder="Nuevo texto (déjalo vacío para borrar)"
              className="motion-state h-10 w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer select-none">
              <input
                type="checkbox"
                checked={matchCase}
                onChange={(e) => {
                  setMatchCase(e.target.checked);
                  setLastReplacedCount(null);
                }}
                className="h-4 w-4 rounded border-outline-variant accent-primary cursor-pointer"
              />
              <span>Distinguir mayúsculas</span>
            </label>

            <span className="text-xs tabular-nums text-on-surface-variant">
              {findText.length === 0 ? (
                <>
                  {editableAnnotations.length}{" "}
                  {editableAnnotations.length === 1
                    ? "anotación editable"
                    : "anotaciones editables"}
                </>
              ) : (
                <>
                  <strong className="font-semibold text-on-surface">
                    {matchStats.totalMatches}
                  </strong>{" "}
                  {matchStats.totalMatches === 1
                    ? "coincidencia"
                    : "coincidencias"}{" "}
                  en {matchStats.affectedAnnotations}{" "}
                  {matchStats.affectedAnnotations === 1
                    ? "anotación"
                    : "anotaciones"}
                </>
              )}
            </span>
          </div>

          {lastReplacedCount !== null && (
            <div
              role="status"
              aria-live="polite"
              className="status-chip-success flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Se reemplazaron {lastReplacedCount} ocurrencias.</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="submit"
            disabled={!canReplace}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            <Replace className="h-4 w-4" />
            <span>Reemplazar todo</span>
          </button>
        </div>
      </form>
    </div>
  );
}
