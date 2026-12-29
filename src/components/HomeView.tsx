"use client";

import { useRef, useState, type DragEvent } from "react";
import {
  BookOpen,
  FileText,
  FileUp,
  FolderOpen,
  GitMerge,
  Minimize2,
  PenTool,
  Presentation,
  X,
} from "lucide-react";
import { formatBytes, type RecentDocument } from "@/lib/types";
import { CHECK_UPDATE_EVENT } from "@/components/UpdatePrompt";

interface HomeViewProps {
  recentDocs: RecentDocument[];
  onOpenFile: (file: File) => void;
  onTriggerOpen: () => void;
  onNewDocument?: () => void;
  onNewSlides?: () => void;
  onOpenConverter?: () => void;
  onQuickAction: (action: "merge" | "compress" | "sign") => void;
  onOpenRecent: (doc: RecentDocument) => void;
  onRemoveRecent?: (id: string) => void;
  isOffline?: boolean;
}

const SECONDARY_ACTIONS: {
  id: "merge" | "compress" | "sign";
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "merge",
    label: "Unir PDFs",
    icon: <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: "compress",
    label: "Comprimir",
    icon: <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: "sign",
    label: "Firmar",
    icon: <PenTool className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

function isSupportedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type === "application/pdf" ||
    lower.endsWith(".pdf") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".pptx")
  );
}

export function HomeView({
  recentDocs,
  onOpenFile,
  onTriggerOpen,
  onNewDocument,
  onNewSlides,
  onOpenConverter,
  onQuickAction,
  onOpenRecent,
  onRemoveRecent,
  isOffline = false,
}: HomeViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const dragDepthRef = useRef(0);

  const handleDragEnter = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragging(true);
    setDropError(null);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;

    const matched = files.find(isSupportedFile);
    if (!matched) {
      setDropError("Suelta un archivo .pdf, .docx o .pptx válido.");
      return;
    }

    setDropError(null);
    onOpenFile(matched);
  };

  const recentCountLabel =
    recentDocs.length === 1 ? "1 documento" : `${recentDocs.length} documentos`;

  return (
    <div
      className="min-h-screen flex flex-col bg-surface-container-low text-on-surface"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Barra superior limpia */}
      <header className="h-12 shrink-0 border-b border-outline-variant/80 bg-surface-container-lowest px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen
            className="h-4 w-4 text-primary shrink-0"
            aria-hidden="true"
          />
          <span className="truncate font-display text-[15px] font-semibold tracking-tight text-on-surface">
            Lector Local PDF
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(CHECK_UPDATE_EVENT))}
            title="Buscar nuevas versiones en GitHub Releases"
            className="motion-state hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] tabular-nums text-on-surface-variant hover:bg-surface-container hover:text-primary cursor-pointer"
          >
            v0.5.1 · Buscar actualizaciones
          </button>
          <div
            className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant whitespace-nowrap shrink-0"
            title={
              isOffline
                ? "Sin conexión a internet: todo sigue funcionando localmente"
                : "Procesamiento 100 % local dentro de tu equipo"
            }
          >
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: "var(--theme-success-text)" }}
              aria-hidden="true"
            />
            <span>100 % local · Offline</span>
          </div>
        </div>
      </header>

      {/* Espacio de trabajo editorial */}
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-8 py-9 sm:py-12 flex-1 flex flex-col gap-8">
        {/* Encabezado y acciones */}
        <section
          aria-label="Acciones principales"
          className="surface-enter flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-2xl sm:text-[30px] font-semibold leading-tight tracking-tight text-on-surface">
              Tus documentos
            </h1>
            <p className="text-sm text-on-surface-variant max-w-xl">
              Lee, edita como Word, crea diapositivas y convierte archivos PDF,
              DOCX y PPTX directamente en tu equipo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onTriggerOpen}
              className="motion-state inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-[13px] font-medium text-on-primary hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-low cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              <span>Abrir archivo</span>
            </button>

            {onNewDocument && (
              <button
                type="button"
                onClick={onNewDocument}
                className="motion-state inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3.5 text-[13px] font-medium text-on-surface hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Hoja Word</span>
              </button>
            )}

            {onNewSlides && (
              <button
                type="button"
                onClick={onNewSlides}
                className="motion-state inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-lowest px-3.5 text-[13px] font-medium text-on-surface hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
              >
                <Presentation className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Diapositivas</span>
              </button>
            )}

            {onOpenConverter && (
              <button
                type="button"
                onClick={onOpenConverter}
                className="motion-state inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-primary/35 bg-secondary-container/40 px-3.5 text-[13px] font-medium text-primary hover:bg-secondary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Convertidor</span>
              </button>
            )}

            <span
              className="hidden sm:block h-5 w-px bg-outline-variant/75 mx-1"
              aria-hidden="true"
            />

            <div className="flex flex-wrap items-center gap-1.5">
              {SECONDARY_ACTIONS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onQuickAction(action.id)}
                  className="motion-state group inline-flex h-9 items-center gap-1.5 rounded-md border border-outline-variant/85 bg-surface-container-lowest px-3 text-[13px] font-medium text-on-surface hover:border-outline hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
                >
                  <span className="text-on-surface-variant group-hover:text-primary motion-state">
                    {action.icon}
                  </span>
                  <span>{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Zona de arrastrar y soltar sutil, plana e integrada */}
        <section
          aria-label="Soltar archivo PDF"
          className={`motion-state rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
            isDragging
              ? "border-primary bg-secondary-container/25 ring-1 ring-primary/35"
              : "border-outline-variant/75 bg-surface-container-lowest/75 hover:border-outline"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FileUp
              className={`h-4 w-4 shrink-0 motion-state ${
                isDragging ? "text-primary" : "text-on-surface-variant"
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-[13px] truncate ${
                isDragging
                  ? "font-medium text-primary"
                  : "text-on-surface-variant"
              }`}
            >
              {isDragging
                ? "Suelta el archivo PDF para abrirlo ahora"
                : "Arrastra y suelta un PDF en cualquier parte para abrirlo"}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {dropError ? (
              <p role="alert" className="text-xs font-medium text-error">
                {dropError}
              </p>
            ) : (
              <span className="font-mono text-[11px] text-on-surface-variant/80">
                Formato .pdf · Procesado local
              </span>
            )}
          </div>
        </section>

        {/* Documentos recientes en tabla/lista limpia */}
        <section
          aria-label="Documentos recientes"
          className="flex flex-col gap-2.5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Documentos recientes
            </h2>
            <span className="font-mono text-xs text-on-surface-variant tabular-nums shrink-0">
              {recentCountLabel}
            </span>
          </div>

          {recentDocs.length === 0 ? (
            <div className="rounded-lg border border-outline-variant/75 bg-surface-container-lowest px-5 py-7 flex items-start gap-3">
              <FileText
                className="h-4 w-4 text-on-surface-variant/70 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium text-on-surface">
                  Sin documentos recientes
                </p>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Los archivos PDF que abras en este equipo aparecerán aquí
                  para retomarlos en la misma página.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-outline-variant/85 bg-surface-container-lowest overflow-hidden">
              {/* Encabezado de columnas */}
              <div
                aria-hidden="true"
                className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_120px_88px_36px] items-center gap-3 border-b border-outline-variant/70 bg-surface-container-low/60 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant"
              >
                <span>Documento</span>
                <span className="text-right">Progreso</span>
                <span className="text-right">Tamaño</span>
                <span />
              </div>

              <div className="divide-y divide-outline-variant/65">
                {recentDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="motion-state group flex items-center justify-between gap-2 hover:bg-surface-container-low/65"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenRecent(doc)}
                      className="flex-1 min-w-0 px-4 py-2.5 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_88px] items-center gap-3 text-left focus-visible:outline-none focus-visible:bg-surface-container-low cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText
                          className="h-4 w-4 text-on-surface-variant group-hover:text-primary motion-state shrink-0"
                          aria-hidden="true"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="truncate text-[13.5px] font-medium text-on-surface">
                            {doc.name}
                          </span>
                          <span className="text-xs text-on-surface-variant truncate">
                            {doc.lastOpenedLabel}
                          </span>
                        </div>
                      </div>

                      <span className="text-right font-mono text-xs tabular-nums text-on-surface-variant">
                        Pág.{" "}
                        <span className="font-medium text-on-surface">
                          {doc.currentPage}
                        </span>
                        /{doc.totalPages}
                      </span>

                      <span className="hidden sm:block text-right font-mono text-xs tabular-nums text-on-surface-variant">
                        {formatBytes(doc.sizeBytes)}
                      </span>
                    </button>

                    <div className="pr-2 sm:pr-2.5 w-9 flex items-center justify-center shrink-0">
                      {onRemoveRecent && (
                        <button
                          type="button"
                          onClick={() => onRemoveRecent(doc.id)}
                          aria-label={`Quitar ${doc.name} de recientes`}
                          title="Quitar de recientes"
                          className="motion-state inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-surface-container hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
