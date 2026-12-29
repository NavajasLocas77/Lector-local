"use client";

import { BookOpen, ChevronLeft, ChevronRight, Search } from "lucide-react";

interface MobileBottomBarProps {
  currentPage: number;
  totalPages: number;
  onOpenPages: () => void;
  onOpenSearch: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}

export function MobileBottomBar({
  currentPage,
  totalPages,
  onOpenPages,
  onOpenSearch,
  onPrevPage,
  onNextPage,
}: MobileBottomBarProps) {
  return (
    <nav
      aria-label="Navegación rápida del documento"
      className="xl:hidden h-14 shrink-0 border-t border-outline-variant bg-surface-container-lowest px-3 flex items-center justify-between gap-2 z-20"
    >
      <button
        type="button"
        onClick={onOpenPages}
        className="motion-state inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
      >
        <BookOpen className="h-4 w-4 text-primary" />
        <span>Páginas</span>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrevPage}
          disabled={currentPage <= 1}
          aria-label="Página anterior"
          className="motion-state inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-on-surface disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[68px] text-center font-mono text-xs font-medium tabular-nums text-on-surface">
          {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          onClick={onNextPage}
          disabled={currentPage >= totalPages}
          aria-label="Página siguiente"
          className="motion-state inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-on-surface disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenSearch}
        className="motion-state inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
      >
        <Search className="h-4 w-4 text-primary" />
        <span>Buscar</span>
      </button>
    </nav>
  );
}
