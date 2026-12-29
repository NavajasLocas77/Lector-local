"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, Info, RefreshCw, X } from "lucide-react";

interface UpdateInfo {
  version: string;
  body?: string;
  isPreview?: boolean;
  downloadAndInstall: (
    onEvent?: (event: {
      event: string;
      data?: { contentLength?: number; chunkLength?: number };
    }) => void
  ) => Promise<void>;
}

interface StatusNotice {
  text: string;
  tone: "info" | "success" | "error";
}

export const CHECK_UPDATE_EVENT = "lector-local-pdf:check-update";
export const PREVIEW_UPDATE_EVENT = "lector-local-pdf:preview-update";

export function UpdatePrompt() {
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewDone, setPreviewDone] = useState(false);
  const [statusNotice, setStatusNotice] = useState<StatusNotice | null>(null);
  const statusTimerRef = useRef<number | undefined>(undefined);
  const checkingRef = useRef(false);

  useEffect(() => {
    const clearStatusTimer = () => {
      if (statusTimerRef.current !== undefined) {
        window.clearTimeout(statusTimerRef.current);
        statusTimerRef.current = undefined;
      }
    };

    const showStatusNotice = (notice: StatusNotice, durationMs?: number) => {
      clearStatusTimer();
      setStatusNotice(notice);
      if (durationMs !== undefined) {
        statusTimerRef.current = window.setTimeout(() => {
          setStatusNotice(null);
          statusTimerRef.current = undefined;
        }, durationMs);
      }
    };

    // Listen for explicit visual preview requests (kept for backwards compatibility)
    const onPreview = () => {
      clearStatusTimer();
      setStatusNotice(null);
      setErrorMsg(null);
      setProgress(0);
      setDownloading(false);
      setPreviewDone(false);
      setAvailableUpdate({
        version: "0.4.0",
        isPreview: true,
        downloadAndInstall: async (onEvent) => {
          onEvent?.({ event: "Started", data: { contentLength: 100 } });
          for (const step of [25, 55, 80, 100]) {
            await new Promise((r) => setTimeout(r, 260));
            onEvent?.({
              event: "Progress",
              data: { chunkLength: step === 25 ? 25 : step === 55 ? 30 : step === 80 ? 25 : 20 },
            });
          }
          onEvent?.({ event: "Finished" });
        },
      });
    };

    // Listen for manual "Buscar actualizaciones" requests from the UI
    const onCheckUpdate = async () => {
      if (!("__TAURI_INTERNALS__" in window)) {
        showStatusNotice(
          {
            text: "Las actualizaciones automáticas funcionan en la app de Windows (.exe).",
            tone: "info",
          },
          5000
        );
        return;
      }

      if (checkingRef.current) return;
      checkingRef.current = true;
      showStatusNotice({ text: "Buscando actualizaciones…", tone: "info" });

      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const update = await check();
        if (update) {
          clearStatusTimer();
          setStatusNotice(null);
          setErrorMsg(null);
          setProgress(0);
          setDownloading(false);
          setPreviewDone(false);
          setAvailableUpdate(update as unknown as UpdateInfo);
        } else {
          showStatusNotice(
            {
              text: "Ya tienes la última versión instalada (v0.5.2).",
              tone: "success",
            },
            3000
          );
        }
      } catch {
        showStatusNotice(
          {
            text: "No se pudo comprobar si hay actualizaciones. Intenta más tarde.",
            tone: "error",
          },
          4000
        );
      } finally {
        checkingRef.current = false;
      }
    };

    window.addEventListener(PREVIEW_UPDATE_EVENT, onPreview);
    window.addEventListener(CHECK_UPDATE_EVENT, onCheckUpdate);

    // Real background update check runs only inside the Tauri v2 desktop app
    let cancelled = false;
    let timer: number | undefined;

    if ("__TAURI_INTERNALS__" in window) {
      timer = window.setTimeout(async () => {
        try {
          const { check } = await import("@tauri-apps/plugin-updater");
          const update = await check();
          if (!cancelled && update) {
            clearStatusTimer();
            setStatusNotice(null);
            setAvailableUpdate(update as unknown as UpdateInfo);
          }
        } catch {
          // Silently ignore when offline or before first GitHub Release is published
        }
      }, 2500);
    }

    return () => {
      cancelled = true;
      clearStatusTimer();
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(PREVIEW_UPDATE_EVENT, onPreview);
      window.removeEventListener(CHECK_UPDATE_EVENT, onCheckUpdate);
    };
  }, []);

  if (!availableUpdate && !statusNotice) return null;

  if (!availableUpdate && statusNotice) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="surface-enter fixed bottom-5 right-5 z-50 w-[356px] max-w-[92vw] rounded-2xl border border-outline-variant bg-surface-container-lowest px-4 py-3 modal-shadow flex items-start justify-between gap-3"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              statusNotice.tone === "success"
                ? "status-chip-success"
                : statusNotice.tone === "error"
                  ? "bg-error/10 text-error"
                  : "bg-secondary-container text-primary"
            }`}
          >
            {statusNotice.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <p
            className={`text-xs leading-relaxed pt-0.5 ${
              statusNotice.tone === "error" ? "text-error" : "text-on-surface"
            }`}
          >
            {statusNotice.text}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (statusTimerRef.current !== undefined) {
              window.clearTimeout(statusTimerRef.current);
              statusTimerRef.current = undefined;
            }
            setStatusNotice(null);
          }}
          aria-label="Cerrar aviso"
          className="text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0 mt-0.5"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (!availableUpdate) return null;

  const handleInstall = async () => {
    setDownloading(true);
    setErrorMsg(null);
    setPreviewDone(false);
    let total = 0;
    let downloaded = 0;

    try {
      await availableUpdate.downloadAndInstall((event) => {
        if (event.event === "Started" && event.data?.contentLength) {
          total = event.data.contentLength;
        } else if (event.event === "Progress" && event.data?.chunkLength) {
          downloaded += event.data.chunkLength;
          if (total > 0) {
            setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgress(100);
        }
      });

      if (availableUpdate.isPreview) {
        setDownloading(false);
        setPreviewDone(true);
        return;
      }

      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch {
      setErrorMsg("No se pudo descargar la actualización. Intenta más tarde.");
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-prompt-title"
      className="surface-enter fixed bottom-5 right-5 z-50 w-[356px] max-w-[92vw] rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 modal-shadow"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-container text-primary mt-0.5">
            <RefreshCw className={`h-4 w-4 ${downloading ? "animate-spin" : ""}`} />
          </span>
          <div>
            <h2
              id="update-prompt-title"
              className="font-display text-sm font-semibold text-on-surface leading-tight"
            >
              Nueva versión v{availableUpdate.version}
              {availableUpdate.isPreview && (
                <span className="ml-1.5 rounded bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                  Vista previa
                </span>
              )}
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Se han realizado actualizaciones, ¿quieres descargar estas?
            </p>
          </div>
        </div>
        {!downloading && (
          <button
            type="button"
            onClick={() => setAvailableUpdate(null)}
            aria-label="Cerrar aviso"
            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {downloading && (
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{ width: `${Math.max(8, progress)}%` }}
            />
          </div>
          <p className="font-mono text-[11px] tabular-nums text-on-surface-variant">
            {availableUpdate.isPreview ? "Simulando descarga… " : "Descargando e instalando… "}
            {progress}%
          </p>
        </div>
      )}

      {previewDone && (
        <p className="mt-3 text-xs status-chip-success rounded-lg px-2.5 py-1.5">
          Vista previa completada. En una versión real de GitHub Releases, la app se reinicia automáticamente aquí.
        </p>
      )}

      {errorMsg && <p className="mt-2 text-xs text-error">{errorMsg}</p>}

      <div className="mt-3.5 flex items-center justify-end gap-2">
        {!downloading && (
          <button
            type="button"
            onClick={() => setAvailableUpdate(null)}
            className="motion-state h-8 rounded-lg px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container cursor-pointer"
          >
            {previewDone ? "Cerrar" : "Más tarde"}
          </button>
        )}
        {!previewDone && (
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleInstall()}
            className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-on-primary hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? "Instalando…" : "Descargar e instalar"}
          </button>
        )}
      </div>
    </div>
  );
}
