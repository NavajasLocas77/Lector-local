"use client";

import {
  PanelLeft,
  FileText,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Sun,
  BookOpen,
  Moon,
  Download,
  Columns2,
  Maximize2,
  Printer,
  Lock,
} from "lucide-react";
import type { ReadingTheme } from "@/lib/types";

interface TopBarProps {
  fileName: string;
  currentPage: number;
  totalPages: number;
  zoom: number;
  theme: ReadingTheme;
  sidebarOpen: boolean;
  twoPageView?: boolean;
  onToggleSidebar: () => void;
  onToggleTwoPage?: () => void;
  onEnterFocusMode?: () => void;
  onPrint?: () => void;
  onOpenProtect?: () => void;
  onGoHome: () => void;
  onOpenOrMerge: () => void;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onThemeChange: (theme: ReadingTheme) => void;
  onExport: () => void;
}

export function TopBar({
  fileName,
  currentPage,
  totalPages,
  zoom,
  theme,
  sidebarOpen,
  twoPageView = false,
  onToggleSidebar,
  onToggleTwoPage,
  onEnterFocusMode,
  onPrint,
  onOpenProtect,
  onGoHome,
  onOpenOrMerge,
  onPageChange,
  onZoomChange,
  onThemeChange,
  onExport,
}: TopBarProps) {
  const canGoPrev = currentPage > 1;
  const canGoNext = currentPage < totalPages;

  const themeOptions: {
    id: ReadingTheme;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: "light", label: "Modo claro", icon: <Sun className="h-3.5 w-3.5" /> },
    {
      id: "sepia",
      label: "Modo sepia",
      icon: <BookOpen className="h-3.5 w-3.5" />,
    },
    {
      id: "dark",
      label: "Modo oscuro",
      icon: <Moon className="h-3.5 w-3.5" />,
    },
  ];

  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50";

  return (
    <header className="h-12 shrink-0 border-b border-outline-variant/85 bg-surface-container-lowest px-2 sm:px-3 flex items-center justify-between gap-2 z-20">
      {/* Izquierda: panel lateral + documento + abrir/unir */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={
            sidebarOpen ? "Ocultar panel lateral" : "Mostrar panel lateral"
          }
          aria-pressed={sidebarOpen}
          title={sidebarOpen ? "Ocultar panel lateral" : "Mostrar panel lateral"}
          className={`motion-state ${focusRing} inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md cursor-pointer ${
            sidebarOpen
              ? "bg-secondary-container/75 text-primary"
              : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          }`}
        >
          <PanelLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <span
          className="h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onGoHome}
          title="Volver a tus documentos"
          className={`motion-state ${focusRing} flex items-center gap-2 min-w-0 rounded-md px-2 py-1 hover:bg-surface-container cursor-pointer text-left`}
        >
          <FileText
            className="hidden sm:block h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-on-surface leading-tight max-w-[140px] sm:max-w-[200px] lg:max-w-[240px]">
              {fileName}
            </p>
            <p className="sm:hidden flex items-center gap-1 text-[10px] text-on-surface-variant leading-tight">
              <span
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: "var(--theme-success-text)" }}
                aria-hidden="true"
              />
              <span>Local</span>
            </p>
          </div>
        </button>

        <span
          className="hidden md:block h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onOpenOrMerge}
          className={`hidden md:inline-flex motion-state ${focusRing} h-8 shrink-0 items-center gap-1.5 rounded-md border border-outline-variant/80 bg-surface-container-low/60 px-2.5 text-xs font-medium text-on-surface hover:border-outline hover:bg-surface-container cursor-pointer`}
        >
          <FolderOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>Abrir / Unir</span>
        </button>
      </div>

      {/* Centro (escritorio): paginación + zoom */}
      <div className="hidden xl:flex items-center gap-2">
        <div className="inline-flex h-8 items-center rounded-md border border-outline-variant/80 bg-surface-container-low/60 px-0.5">
          <button
            type="button"
            disabled={!canGoPrev}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Página anterior"
            className={`motion-state ${focusRing} inline-flex h-6.5 w-6.5 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed`}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1 px-1.5 font-mono text-xs tabular-nums text-on-surface">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed)) {
                  onPageChange(Math.min(Math.max(parsed, 1), totalPages));
                }
              }}
              aria-label="Número de página actual"
              className="w-8 bg-transparent text-center font-medium text-on-surface focus:outline-none focus:ring-1 focus:ring-primary rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="text-on-surface-variant">/</span>
            <span className="text-on-surface-variant">{totalPages}</span>
          </div>

          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Página siguiente"
            className={`motion-state ${focusRing} inline-flex h-6.5 w-6.5 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed`}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <span
          className="h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        <div className="inline-flex h-8 items-center rounded-md border border-outline-variant/80 bg-surface-container-low/60 px-0.5">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(50, zoom - 10))}
            aria-label="Alejar"
            className={`motion-state ${focusRing} inline-flex h-6.5 w-6.5 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[44px] text-center font-mono text-xs font-medium tabular-nums text-on-surface">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(250, zoom + 10))}
            aria-label="Acercar"
            className={`motion-state ${focusRing} inline-flex h-6.5 w-6.5 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Derecha: tema de lectura + estado local + exportar */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Selector segmentado de tema (sm+) */}
        <div
          role="group"
          aria-label="Modo de lectura"
          className="hidden sm:inline-flex h-8 items-center rounded-md border border-outline-variant/80 bg-surface-container-low/70 p-0.5 gap-0.5"
        >
          {themeOptions.map((opt) => {
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onThemeChange(opt.id)}
                aria-label={opt.label}
                aria-pressed={active}
                title={opt.label}
                className={`motion-state ${focusRing} inline-flex h-6.5 w-7 items-center justify-center rounded-[5px] cursor-pointer ${
                  active
                    ? "bg-surface-container-lowest text-primary shadow-xs"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {opt.icon}
              </button>
            );
          })}
        </div>

        {/* Botón compacto de tema en móvil */}
        <button
          type="button"
          onClick={() => {
            const next: ReadingTheme =
              theme === "light" ? "sepia" : theme === "sepia" ? "dark" : "light";
            onThemeChange(next);
          }}
          aria-label="Cambiar modo de lectura"
          title="Cambiar modo de lectura"
          className={`sm:hidden motion-state ${focusRing} inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
        >
          {theme === "light" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : theme === "sepia" ? (
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <span
          className="hidden lg:block h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        {/* Indicador discreto local */}
        <span
          className="hidden lg:inline-flex items-center gap-1.5 px-1 text-xs text-on-surface-variant whitespace-nowrap"
          title="Procesamiento 100 % local · Sin conexión"
        >
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--theme-success-text)" }}
            aria-hidden="true"
          />
          <span>Local</span>
        </span>

        <span
          className="hidden lg:block h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        {/* Controles tipo Word: 2 páginas, Modo enfoque, Imprimir, Proteger */}
        <div className="hidden lg:flex items-center gap-0.5 shrink-0">
          {onToggleTwoPage && (
            <button
              type="button"
              onClick={onToggleTwoPage}
              aria-label="Vista de dos páginas"
              aria-pressed={twoPageView}
              title="Vista de dos páginas lado a lado"
              className={`motion-state ${focusRing} inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
                twoPageView
                  ? "bg-secondary-container text-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onEnterFocusMode && (
            <button
              type="button"
              onClick={onEnterFocusMode}
              aria-label="Modo enfoque"
              title="Modo enfoque (ocultar barras)"
              className={`motion-state ${focusRing} inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              aria-label="Imprimir"
              title="Imprimir (Ctrl+P)"
              className={`motion-state ${focusRing} inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onOpenProtect && (
            <button
              type="button"
              onClick={onOpenProtect}
              aria-label="Proteger PDF con contraseña"
              title="Proteger con contraseña"
              className={`motion-state ${focusRing} inline-flex h-8 w-8 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <span
          className="hidden lg:block h-4 w-px bg-outline-variant/70 shrink-0"
          aria-hidden="true"
        />

        {/* Acción principal exportar */}
        <button
          type="button"
          onClick={onExport}
          className={`motion-state ${focusRing} inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 sm:px-3 text-xs font-medium text-on-primary hover:opacity-95 cursor-pointer whitespace-nowrap`}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Exportar PDF</span>
          <span className="sm:hidden">Exportar</span>
        </button>
      </div>
    </header>
  );
}
