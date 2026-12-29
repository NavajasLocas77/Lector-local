"use client";

import { useEffect, useRef, useState } from "react";

interface PdfThumbnailProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any | null;
  pageNumber: number;
  active: boolean;
  onSelect: (page: number) => void;
}

export function PdfThumbnail({
  pdfDoc,
  pageNumber,
  active,
  onSelect,
}: PdfThumbnailProps) {
  const containerRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(false);
  const [rendered, setRendered] = useState(false);

  // Lazy mount rendering only when thumbnail is near the scroll viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setInView(visible);
      },
      { rootMargin: "220px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdfDoc || !inView) {
      // Release GPU bitmap memory when scrolled out of sight
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      setRendered(false);
      return;
    }

    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let pageRef: any = null;

    const draw = async () => {
      try {
        pageRef = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const targetWidth = 148;
        const baseViewport = pageRef.getViewport({ scale: 1 });
        const scale = targetWidth / baseViewport.width;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = pageRef.getViewport({ scale });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = pageRef.render({
          canvasContext: ctx,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });

        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch {
        // Ignore RenderingCancelledException on fast scrolling
      }
    };

    void draw();

    return () => {
      cancelled = true;
      if (renderTask && typeof renderTask.cancel === "function") {
        try {
          renderTask.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
      if (pageRef && typeof pageRef.cleanup === "function") {
        try {
          pageRef.cleanup();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [pdfDoc, pageNumber, inView]);

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      aria-label={`Ir a la página ${pageNumber}`}
      aria-current={active ? "page" : undefined}
      className={`motion-state group w-full flex flex-col items-center gap-1.5 rounded-lg p-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        active
          ? "bg-secondary-container/50"
          : "hover:bg-surface-container"
      }`}
    >
      <div
        className={`relative w-[148px] min-h-[192px] rounded-md overflow-hidden bg-white flex items-center justify-center transition-all ${
          active
            ? "ring-2 ring-primary shadow-sm"
            : "ring-1 ring-outline-variant/70 group-hover:ring-outline"
        }`}
      >
        <canvas
          ref={canvasRef}
          className={`block max-w-full h-auto transition-opacity duration-150 ${
            rendered ? "opacity-100" : "opacity-0"
          }`}
        />
        {!rendered && (
          <div className="absolute inset-0 bg-surface-container-highest/30 animate-pulse" />
        )}
      </div>
      <span
        className={`font-mono text-[11px] tabular-nums ${
          active ? "font-semibold text-primary" : "text-on-surface-variant"
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
}
