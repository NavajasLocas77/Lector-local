"use client";

import { useEffect } from "react";
import {
  BookOpen,
  GitMerge,
  ListTree,
  Loader2,
  MessageSquareText,
  Plus,
  RotateCw,
  Scissors,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  PdfAnnotation,
  PdfOutlineItem,
  SearchResultItem,
  SidebarTab,
} from "@/lib/types";
import { getHighlightHex } from "@/lib/types";
import { PdfThumbnail } from "@/components/PdfThumbnail";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any | null;
  totalPages: number;
  currentPage: number;
  wordCount: number;
  outline: PdfOutlineItem[];
  annotations: PdfAnnotation[];
  onSelectPage: (page: number) => void;
  onReorderPages?: (fromPageOneBased: number, toPageOneBased: number) => void;
  onRotatePage: () => void;
  onSplitPages: () => void;
  onDeletePage: () => void;
  onMergePdf: () => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  searchResults: SearchResultItem[];
  onSelectSearchResult: (page: number) => void;
  onDeleteAnnotation: (id: string) => void;
  indexingProgress: { indexed: number; total: number } | null;
  hasDocument: boolean;
}

function renderHighlightedSnippet(snippet: string, query: string) {
  const cleanQuery = query.trim().split(/\s+/)[0] || "";
  if (!cleanQuery) return snippet;

  const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = snippet.split(regex);

  return parts.map((part, idx) =>
    part.toLowerCase() === cleanQuery.toLowerCase() ? (
      <mark
        key={`${idx}-${part}`}
        className="bg-highlight-yellow text-[#1A1B21] px-0.5 rounded-[2px]"
      >
        {part}
      </mark>
    ) : (
      <span key={`${idx}-${part}`}>{part}</span>
    )
  );
}

const TAB_ITEMS: { id: SidebarTab; label: string; icon: React.ReactNode }[] = [
  { id: "pages", label: "Páginas", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: "search", label: "Buscar", icon: <Search className="h-3.5 w-3.5" /> },
  { id: "outline", label: "Índice", icon: <ListTree className="h-3.5 w-3.5" /> },
  { id: "comments", label: "Notas", icon: <MessageSquareText className="h-3.5 w-3.5" /> },
];

export function Sidebar({
  open,
  onClose,
  activeTab,
  onTabChange,
  pdfDoc,
  totalPages,
  currentPage,
  wordCount,
  outline,
  annotations,
  onSelectPage,
  onReorderPages,
  onRotatePage,
  onSplitPages,
  onDeletePage,
  onMergePdf,
  searchQuery,
  onSearchQueryChange,
  searchResults,
  onSelectSearchResult,
  onDeleteAnnotation,
  indexingProgress,
  hasDocument,
}: SidebarProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pageNumbers =
    hasDocument && totalPages > 0
      ? Array.from({ length: totalPages }, (_, idx) => idx + 1)
      : [];

  const trimmedQuery = searchQuery.trim();
  const isIndexing =
    indexingProgress !== null && indexingProgress.indexed < indexingProgress.total;

  const commentAnnotations = annotations.filter(
    (a) =>
      a.kind === "note" ||
      a.kind === "text" ||
      a.kind === "highlight" ||
      a.kind === "underline"
  );

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="lg:hidden fixed inset-0 z-30 bg-[var(--theme-backdrop)]"
      />

      <aside
        aria-label="Panel lateral del documento"
        className="fixed lg:static inset-y-0 left-0 z-40 w-[268px] shrink-0 border-r border-outline-variant bg-surface-container-low flex flex-col min-h-0"
      >
        {/* 4-tab navigation strip */}
        <div className="p-2 border-b border-outline-variant/80 flex items-center gap-1">
          <div
            role="tablist"
            aria-label="Secciones del panel"
            className="flex-1 grid grid-cols-4 rounded-lg bg-surface-container p-0.5 border border-outline-variant/50"
          >
            {TAB_ITEMS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  title={tab.label}
                  aria-label={tab.label}
                  onClick={() => onTabChange(tab.id)}
                  className={`motion-state h-8 rounded-[6px] inline-flex items-center justify-center text-[11px] font-medium cursor-pointer ${
                    active
                      ? "bg-surface-container-lowest text-primary shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {tab.icon}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel lateral"
            className="lg:hidden motion-state h-8 w-8 inline-flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {activeTab === "pages" && (
          <>
            <div className="px-2.5 py-2 border-b border-outline-variant/60 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={onRotatePage}
                title="Rotar página"
                aria-label="Rotar página"
                className="motion-state flex-1 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onSplitPages}
                title="Dividir o extraer páginas"
                aria-label="Dividir o extraer páginas"
                className="motion-state flex-1 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
              >
                <Scissors className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onDeletePage}
                title="Eliminar página"
                aria-label="Eliminar página"
                className="motion-state flex-1 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-error cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onMergePdf}
                title="Unir otro PDF"
                aria-label="Unir otro PDF"
                className="motion-state flex-1 h-8 inline-flex items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
              >
                <GitMerge className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 flex flex-col gap-2">
              {!hasDocument ? (
                <p className="text-xs text-on-surface-variant text-center py-8 px-3">
                  Abre un PDF para ver sus páginas.
                </p>
              ) : (
                pageNumbers.map((pageNum) => (
                  <div
                    key={pageNum}
                    draggable={Boolean(onReorderPages) && totalPages > 1}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(pageNum));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      if (!onReorderPages || totalPages <= 1) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    }}
                    onDrop={(e) => {
                      if (!onReorderPages) return;
                      e.preventDefault();
                      const from = Number.parseInt(
                        e.dataTransfer.getData("text/plain"),
                        10
                      );
                      if (!Number.isNaN(from) && from !== pageNum) {
                        onReorderPages(from, pageNum);
                      }
                    }}
                    className={onReorderPages && totalPages > 1 ? "cursor-grab active:cursor-grabbing" : ""}
                    title={onReorderPages && totalPages > 1 ? "Arrastra para reordenar" : undefined}
                  >
                    <PdfThumbnail
                      pdfDoc={pdfDoc}
                      pageNumber={pageNum}
                      active={pageNum === currentPage}
                      onSelect={onSelectPage}
                    />
                  </div>
                ))
              )}
            </div>

            <div className="p-2.5 border-t border-outline-variant/80">
              <button
                type="button"
                onClick={onMergePdf}
                className="motion-state w-full h-9 rounded-lg border border-dashed border-outline-variant hover:border-primary hover:text-primary inline-flex items-center justify-center gap-1.5 text-xs font-medium text-on-surface-variant cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Añadir otro PDF</span>
              </button>
            </div>
          </>
        )}

        {activeTab === "search" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="p-2.5 border-b border-outline-variant/60 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none h-3.5 w-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Buscar en el documento…"
                  aria-label="Buscar texto en el documento"
                  className="w-full h-9 rounded-lg border border-outline-variant bg-surface-container-lowest pl-8 pr-8 text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange("")}
                    aria-label="Limpiar búsqueda"
                    className="motion-state absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {isIndexing && indexingProgress && (
                <p className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-on-surface-variant">
                  <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  Indexando {indexingProgress.indexed} / {indexingProgress.total} págs.
                </p>
              )}
              {!isIndexing && trimmedQuery && (
                <p className="text-[11px] font-mono tabular-nums text-on-surface-variant">
                  {searchResults.length === 0
                    ? "Sin coincidencias"
                    : `${searchResults.length} ${searchResults.length === 1 ? "coincidencia" : "coincidencias"}`}
                </p>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {!trimmedQuery ? (
                <p className="text-xs text-on-surface-variant px-2 py-6 text-center leading-relaxed">
                  Escribe una palabra o frase para saltar directo a la página donde aparece.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-on-surface-variant px-2 py-6 text-center">
                  No se encontró “{trimmedQuery}” en el texto indexado.
                </p>
              ) : (
                searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectSearchResult(item.pageNumber)}
                    className="motion-state w-full text-left rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-2.5 hover:border-primary cursor-pointer"
                  >
                    <p className="font-mono text-[11px] font-semibold text-primary tabular-nums mb-1">
                      Pág. {item.pageNumber}
                    </p>
                    <p className="text-xs text-on-surface leading-relaxed line-clamp-3">
                      {renderHighlightedSnippet(item.snippet, item.query)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === "outline" && (
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1">
            <p className="px-2 pt-1 pb-2 text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
              Índice del documento
            </p>
            {outline.length === 0 ? (
              <p className="text-xs text-on-surface-variant px-2 py-6 text-center leading-relaxed">
                Este PDF no incluye tabla de contenidos o marcadores internos.
              </p>
            ) : (
              outline.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.pageNumber}
                  onClick={() => item.pageNumber && onSelectPage(item.pageNumber)}
                  style={{ paddingLeft: `${8 + Math.min(item.level, 4) * 12}px` }}
                  className="motion-state w-full text-left rounded-md py-1.5 pr-2 text-xs text-on-surface hover:bg-surface-container flex items-center justify-between gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span className="truncate">{item.title}</span>
                  {item.pageNumber && (
                    <span className="font-mono text-[11px] tabular-nums text-on-surface-variant shrink-0">
                      {item.pageNumber}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === "comments" && (
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            <p className="px-1 pt-1 text-[11px] font-semibold text-on-surface-variant uppercase tracking-wide">
              Notas y marcas ({commentAnnotations.length})
            </p>
            {commentAnnotations.length === 0 ? (
              <p className="text-xs text-on-surface-variant px-2 py-6 text-center leading-relaxed">
                Tus notas adhesivas, cuadros de texto, resaltados y subrayados aparecerán aquí.
              </p>
            ) : (
              commentAnnotations.map((ann) => {
                const label =
                  ann.kind === "note"
                    ? "Nota"
                    : ann.kind === "text"
                    ? "Texto"
                    : ann.kind === "highlight"
                    ? "Resaltado"
                    : "Subrayado";
                const text =
                  ann.kind === "note" || ann.kind === "text"
                    ? ann.content || "(sin texto)"
                    : ann.text || "Marca en la página";
                const swatch =
                  ann.kind === "text"
                    ? "#E1E1F0"
                    : getHighlightHex(ann.color);

                return (
                  <div
                    key={ann.id}
                    className="group rounded-lg border border-outline-variant/60 bg-surface-container-lowest p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <button
                        type="button"
                        onClick={() => onSelectPage(ann.pageNumber)}
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-primary tabular-nums cursor-pointer hover:underline"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch }}
                        />
                        {label} · Pág. {ann.pageNumber}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(ann.id)}
                        aria-label="Eliminar anotación"
                        className="opacity-60 hover:opacity-100 text-on-surface-variant hover:text-error cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-on-surface leading-relaxed line-clamp-3">
                      {text}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Word count status footer */}
        {hasDocument && (
          <div className="px-3 py-2 border-t border-outline-variant/60 flex items-center justify-between text-[11px] font-mono tabular-nums text-on-surface-variant">
            <span>{totalPages} págs.</span>
            <span>{wordCount.toLocaleString("es")} palabras</span>
          </div>
        )}
      </aside>
    </>
  );
}
