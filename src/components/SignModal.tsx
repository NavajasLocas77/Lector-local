"use client";

import { useEffect, useRef, useState } from "react";
import {
  X,
  PenTool,
  Upload,
  Type,
  Eraser,
  Info,
  Image as ImageIcon,
} from "lucide-react";
import type { SavedSignature, SignTab } from "@/lib/types";

interface SignModalProps {
  open: boolean;
  onClose: () => void;
  savedSignatures: SavedSignature[];
  onSaveSignature: (sig: SavedSignature) => void;
  onApplySignature: (sig: SavedSignature) => void;
}

const TABS: { id: SignTab; label: string; icon: React.ReactNode }[] = [
  { id: "draw", label: "Dibujar", icon: <PenTool className="h-3.5 w-3.5" /> },
  {
    id: "upload",
    label: "Subir imagen PNG",
    icon: <Upload className="h-3.5 w-3.5" />,
  },
  {
    id: "type",
    label: "Escribir texto",
    icon: <Type className="h-3.5 w-3.5" />,
  },
];

export function SignModal({
  open,
  onClose,
  savedSignatures,
  onSaveSignature,
  onApplySignature,
}: SignModalProps) {
  const [activeTab, setActiveTab] = useState<SignTab>("draw");

  // Draw tab state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasDrawing, setHasDrawing] = useState(false);

  // Upload tab state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string>("");

  // Type tab state
  const [typedText, setTypedText] = useState("");

  // Save preference
  const [saveOnDevice, setSaveOnDevice] = useState(true);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || activeTab !== "draw") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 520;
    const height = canvas.clientHeight || 160;

    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(ratio, ratio);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 2.25;
        ctx.strokeStyle = "#1a1b21";
      }
    }
  }, [open, activeTab]);

  if (!open) return null;

  const getCanvasPoint = (
    event: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const configureStrokeStyle = (ctx: CanvasRenderingContext2D) => {
    const computedColor = getComputedStyle(document.documentElement)
      .getPropertyValue("--theme-on-surface")
      .trim();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.25;
    ctx.strokeStyle = computedColor || "#1a1b21";
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(event.pointerId);
    const point = getCanvasPoint(event, canvas);
    configureStrokeStyle(ctx);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    isDrawingRef.current = true;
    setHasDrawing(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const point = getCanvasPoint(event, canvas);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasDrawing(false);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUploadedPreview(reader.result);
        setUploadedName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const canInsert =
    (activeTab === "draw" && hasDrawing) ||
    (activeTab === "upload" && Boolean(uploadedPreview)) ||
    (activeTab === "type" && typedText.trim().length > 0);

  const handleInsertNewSignature = () => {
    if (!canInsert) return;

    let preview = "";
    let label = "";

    if (activeTab === "draw") {
      const canvas = canvasRef.current;
      if (!canvas) return;
      preview = canvas.toDataURL("image/png");
      label = "Firma dibujada";
    } else if (activeTab === "upload") {
      if (!uploadedPreview) return;
      preview = uploadedPreview;
      label = uploadedName || "Imagen de firma";
    } else {
      const trimmed = typedText.trim();
      if (!trimmed) return;
      preview = trimmed;
      label = trimmed;
    }

    const newSignature: SavedSignature = {
      id: `sig-${Date.now()}`,
      label,
      type: activeTab,
      preview,
      createdAt: new Date().toISOString(),
    };

    if (saveOnDevice) {
      onSaveSignature(newSignature);
    }
    onApplySignature(newSignature);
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
      aria-labelledby="sign-modal-title"
    >
      <div className="surface-enter modal-shadow flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div>
            <h2
              id="sign-modal-title"
              className="font-display text-xl font-semibold text-on-surface leading-tight"
            >
              Firmar documento
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Crea una firma o elige una guardada en este equipo.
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
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {/* 3-Tab Horizontal Selector */}
          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-outline-variant bg-surface-container-low p-1"
            role="tablist"
            aria-label="Método para crear firma"
          >
            {TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`motion-state inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer ${
                    isSelected
                      ? "bg-surface-container-lowest text-primary shadow-xs"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panels */}
          {activeTab === "draw" && (
            <div className="space-y-2.5">
              <div className="relative rounded-xl border border-dashed border-outline-variant bg-surface-container-low overflow-hidden">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  className="block h-40 w-full touch-none cursor-crosshair"
                />
                {/* Subtle signature baseline */}
                <div
                  className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-outline-variant/70"
                  aria-hidden="true"
                />
                {!hasDrawing && (
                  <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-on-surface-variant/80">
                    Dibuja tu firma aquí con el mouse, dedo o lápiz
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveOnDevice}
                    onChange={(e) => setSaveOnDevice(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-outline-variant accent-primary"
                  />
                  <span>Guardar en este equipo para próximos documentos</span>
                </label>

                <button
                  type="button"
                  onClick={handleClearCanvas}
                  disabled={!hasDrawing}
                  className="motion-state inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "upload" && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                id="signature-image-upload"
              />

              <label
                htmlFor="signature-image-upload"
                className="motion-state flex min-h-40 flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-outline-variant bg-surface-container-low p-4 text-center hover:bg-surface-container cursor-pointer"
              >
                {uploadedPreview ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={uploadedPreview}
                      alt={uploadedName || "Vista previa de firma"}
                      className="max-h-24 max-w-full object-contain"
                    />
                    <span className="text-xs font-medium text-primary">
                      {uploadedName} · Clic para cambiar imagen
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-primary">
                      <ImageIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-on-surface">
                        Seleccionar imagen de firma
                      </p>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        Formatos compatibles: PNG (ideal con fondo transparente), JPG o WEBP
                      </p>
                    </div>
                  </>
                )}
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveOnDevice}
                  onChange={(e) => setSaveOnDevice(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-outline-variant accent-primary"
                />
                <span>Guardar en este equipo para próximos documentos</span>
              </label>
            </div>
          )}

          {activeTab === "type" && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="signature-text-input"
                  className="block text-xs font-medium text-on-surface-variant mb-1.5"
                >
                  Nombre o iniciales
                </label>
                <input
                  id="signature-text-input"
                  type="text"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder="Ej. María Fernanda López"
                  maxLength={60}
                  className="motion-state w-full rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
                />
              </div>

              <div className="relative flex h-28 items-center justify-center rounded-xl border border-dashed border-outline-variant bg-surface-container-low px-6">
                <div
                  className="pointer-events-none absolute inset-x-8 bottom-6 border-b border-outline-variant/70"
                  aria-hidden="true"
                />
                {typedText.trim() ? (
                  <p className="truncate font-serif text-3xl italic tracking-wide text-on-surface">
                    {typedText}
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant/75">
                    Vista previa manuscrita de tu firma
                  </p>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveOnDevice}
                  onChange={(e) => setSaveOnDevice(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-outline-variant accent-primary"
                />
                <span>Guardar en este equipo para próximos documentos</span>
              </label>
            </div>
          )}

          {/* Saved Signatures */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-on-surface">
                Mis firmas guardadas
              </h3>
              <span className="text-xs text-on-surface-variant">
                Un clic para insertar
              </span>
            </div>

            {savedSignatures.length === 0 ? (
              <p className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-xs text-on-surface-variant">
                Aún no guardaste firmas en este equipo.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {savedSignatures.map((sig) => (
                  <div
                    key={sig.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex h-10 items-center overflow-hidden">
                        {sig.type === "type" ? (
                          <span className="truncate font-serif text-lg italic text-on-surface">
                            {sig.preview}
                          </span>
                        ) : (
                          <img
                            src={sig.preview}
                            alt={sig.label}
                            className="max-h-9 max-w-full object-contain"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                        {sig.label}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onApplySignature(sig)}
                      className="motion-state shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-medium text-primary hover:bg-secondary-container/50 cursor-pointer"
                    >
                      Usar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Subtle Informative Notice */}
          <div className="flex items-center gap-2 rounded-xl bg-surface-container px-3.5 py-2.5 text-xs text-on-surface-variant">
            <Info className="h-4 w-4 shrink-0 text-primary" />
            <span>Firma visual (no incluye certificado criptográfico)</span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="motion-state h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canInsert}
            onClick={handleInsertNewSignature}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            <PenTool className="h-4 w-4" />
            <span>Insertar firma en página</span>
          </button>
        </div>
      </div>
    </div>
  );
}
