"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";

interface ProtectPdfModalProps {
  open: boolean;
  onClose: () => void;
  fileName: string | null;
  onProtect: (password: string) => void;
  isProcessing?: boolean;
}

const MIN_PASSWORD_LENGTH = 4;

export function ProtectPdfModal({
  open,
  onClose,
  fileName,
  onProtect,
  isProcessing = false,
}: ProtectPdfModalProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isProcessing) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, isProcessing]);

  if (!open) return null;

  const hasFile = Boolean(fileName);
  const isTooShort =
    password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const hasMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;
  const isValid =
    hasFile &&
    password.length >= MIN_PASSWORD_LENGTH &&
    password === confirmPassword;

  let validationMessage: string | null = null;
  if (isTooShort) {
    validationMessage = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  } else if (hasMismatch) {
    validationMessage = "Las contraseñas no coinciden.";
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValid || isProcessing) return;
    onProtect(password);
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
      aria-labelledby="protect-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="surface-enter modal-shadow w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest text-on-surface"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline-variant px-6 py-4">
          <div className="min-w-0">
            <h2
              id="protect-modal-title"
              className="font-display text-xl font-semibold leading-tight text-on-surface"
            >
              Proteger PDF con contraseña
            </h2>
            <p className="mt-1 truncate text-sm text-on-surface-variant">
              {fileName
                ? fileName
                : "Abre un PDF para cifrarlo con contraseña."}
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

        {/* Body */}
        <div className="space-y-4 px-6 py-5">
          {/* Password field */}
          <div className="space-y-1.5">
            <label
              htmlFor="protect-pdf-password"
              className="block text-xs font-medium text-on-surface-variant"
            >
              Contraseña de apertura
            </label>
            <div className="relative">
              <input
                id="protect-pdf-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo 4 caracteres"
                autoComplete="new-password"
                disabled={!hasFile || isProcessing}
                className="motion-state h-10 w-full rounded-lg border border-outline-variant bg-surface-container-low pl-3 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={!hasFile || isProcessing}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                className="motion-state absolute inset-y-0 right-1.5 my-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container cursor-pointer disabled:opacity-45"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password field */}
          <div className="space-y-1.5">
            <label
              htmlFor="protect-pdf-confirm-password"
              className="block text-xs font-medium text-on-surface-variant"
            >
              Confirmar contraseña
            </label>
            <div className="relative">
              <input
                id="protect-pdf-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Repite la contraseña"
                autoComplete="new-password"
                disabled={!hasFile || isProcessing}
                className="motion-state h-10 w-full rounded-lg border border-outline-variant bg-surface-container-low pl-3 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                disabled={!hasFile || isProcessing}
                aria-label={
                  showConfirmPassword
                    ? "Ocultar confirmación de contraseña"
                    : "Mostrar confirmación de contraseña"
                }
                className="motion-state absolute inset-y-0 right-1.5 my-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container cursor-pointer disabled:opacity-45"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Validation error */}
          {validationMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-xs text-on-error-container"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationMessage}</span>
            </div>
          )}

          {/* Local privacy notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-0.5 leading-relaxed">
              <p className="font-medium text-on-surface">
                Cifrado 100 % local y privado
              </p>
              <p>
                Tu contraseña nunca sale de tu equipo ni se envía a ningún servidor. Guárdala bien, no es posible recuperarla.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-outline-variant bg-surface-container-low/60 px-6 py-3.5">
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
            disabled={!isValid || isProcessing}
            className="motion-state inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Cifrando...</span>
              </>
            ) : (
              <>
                {hasFile ? (
                  <Download className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>Descargar PDF protegido</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
