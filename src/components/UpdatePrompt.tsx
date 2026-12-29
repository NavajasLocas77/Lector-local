"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";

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

export const PREVIEW_UPDATE_EVENT = "lector-local-pdf:preview-update";

export function UpdatePrompt() {
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewDone, setPreviewDone] = useState(false);

  useEffect(() => {
    // Listen for explicit visual preview requests from the UI
    const onPreview = () => {
      setErrorMsg(null);
      setProgress(0);
      setDownloading(false);
      setPreviewDone(false);
      setAvailableUpdate({
        version: "0.1.1",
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

    window.addEventListener(PREVIEW_UPDATE_EVENT, onPreview);

    // Real update check runs only inside the Tauri v2 desktop app
    let cancelled = false;
    let timer: number | undefined;

    if ("__TAURI_INTERNALS__" in window) {
      timer = window.setTimeout(async () => {
        try {
          const { check } = await import("@tauri-apps/plugin-updater");
          const update = await check();
          if (!cancelled && update) {
            setAvailableUpdate(update as unknown as UpdateInfo);
          }
        } catch {
          // Silently ignore when offline or before first GitHub Release is published
        }
      }, 2500);
    }

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener(PREVIEW_UPDATE_EVENT, onPreview);
    };
  }, []);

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
