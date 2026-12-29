"use client";

import { useEffect, useRef, useState } from "react";
import { PageAnnotationOverlay } from "@/components/PageAnnotationOverlay";
import { RedactOverlay } from "@/components/RedactOverlay";
import type {
  AnnotationTool,
  HighlightColorId,
  PdfAnnotation,
  SavedSignature,
  ShapeKind,
} from "@/lib/types";

interface PdfPageViewProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfjsLib: any;
  pageNumber: number;
  zoom: number;
  defaultWidth: number;
  defaultHeight: number;
  highlightQuery?: string;
  activeTool: AnnotationTool;
  activeColor: HighlightColorId;
  activeShape?: ShapeKind;
  annotations: PdfAnnotation[];
  pendingSignature: SavedSignature | null;
  pendingImage?: string | null;
  onAddAnnotation: (ann: PdfAnnotation) => void;
  onUpdateAnnotation: (ann: PdfAnnotation) => void;
  onDeleteAnnotation: (id: string) => void;
  onPlaceSignature: (pageNumber: number, x: number, y: number) => void;
  onPlaceImage?: (pageNumber: number, x: number, y: number) => void;
  onVisible?: (pageNumber: number, ratio: number) => void;
}

export function PdfPageView({
  pdfDoc,
  pdfjsLib,
  pageNumber,
  zoom,
  defaultWidth,
  defaultHeight,
  highlightQuery,
  activeTool,
  activeColor,
  activeShape,
  annotations,
  pendingSignature,
  pendingImage,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onPlaceSignature,
  onPlaceImage,
  onVisible,
}: PdfPageViewProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [shouldRender, setShouldRender] = useState(pageNumber <= 3);
  const [size, setSize] = useState({
    width: Math.round(defaultWidth * (zoom / 100) * 1.15),
    height: Math.round(defaultHeight * (zoom / 100) * 1.15),
  });

  // Update placeholder dimensions immediately on zoom so scrolling stays accurate
  useEffect(() => {
    setSize({
      width: Math.round(defaultWidth * (zoom / 100) * 1.15),
      height: Math.round(defaultHeight * (zoom / 100) * 1.15),
    });
  }, [defaultWidth, defaultHeight, zoom]);

  // Virtualization observer: render when near viewport, free GPU memory when far
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const renderObserver = new IntersectionObserver(
      (entries) => {
        const near = entries.some((entry) => entry.isIntersecting);
        setShouldRender(near);
      },
      { rootMargin: "900px 0px" }
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && onVisible) {
            onVisible(pageNumber, entry.intersectionRatio);
          }
        }
      },
      { threshold: [0.1, 0.35, 0.6, 0.85] }
    );

    renderObserver.observe(el);
    activeObserver.observe(el);

    return () => {
      renderObserver.disconnect();
      activeObserver.disconnect();
    };
  }, [pageNumber, onVisible]);

  // Render Canvas + selectable TextLayer on demand
  useEffect(() => {
    if (!shouldRender || !pdfDoc || !pdfjsLib) {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (textLayerRef.current) {
        textLayerRef.current.innerHTML = "";
      }
      return;
    }

    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let textLayerInstance: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let pageRef: any = null;

    const draw = async () => {
      try {
        pageRef = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current || !textLayerRef.current) return;

        const logicalScale = (zoom / 100) * 1.15;
        const viewport = pageRef.getViewport({ scale: logicalScale });
        const outputScale = window.devicePixelRatio || 1;

        const w = Math.floor(viewport.width);
        const h = Math.floor(viewport.height);
        setSize({ width: w, height: h });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;

        renderTask = pageRef.render({
          canvasContext: ctx,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });

        await renderTask.promise;
        if (cancelled || !textLayerRef.current) return;

        // Render modern PDF.js TextLayer aligned with logical viewport (NOT multiplied by DPR)
        const textDiv = textLayerRef.current;
        textDiv.innerHTML = "";
        textDiv.style.setProperty("--total-scale-factor", String(logicalScale));
        textDiv.style.setProperty("--scale-factor", String(logicalScale));
        textDiv.style.width = `${w}px`;
        textDiv.style.height = `${h}px`;

        if (pdfjsLib.TextLayer) {
          const textContent = await pageRef.getTextContent();
          if (cancelled) return;
          textLayerInstance = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textDiv,
            viewport,
          });
          await textLayerInstance.render();
        }

        // Subtle highlight for active search term inside rendered text layer
        if (!cancelled && highlightQuery && highlightQuery.trim().length > 1) {
          const term = highlightQuery.trim().toLowerCase();
          const spans = textDiv.querySelectorAll("span");
          spans.forEach((span) => {
            if (span.textContent && span.textContent.toLowerCase().includes(term)) {
              span.classList.add("pdf-search-match");
            }
          });
        }
      } catch {
        // Ignore RenderingCancelledException on fast scrolling/zooming
      }
    };

    void draw();

    return () => {
      cancelled = true;
      if (renderTask && typeof renderTask.cancel === "function") {
        try {
          renderTask.cancel();
        } catch {
          // Ignore
        }
      }
      if (textLayerInstance && typeof textLayerInstance.cancel === "function") {
        try {
          textLayerInstance.cancel();
        } catch {
          // Ignore
        }
      }
      if (pageRef && typeof pageRef.cleanup === "function") {
        try {
          pageRef.cleanup();
        } catch {
          // Ignore
        }
      }
    };
  }, [shouldRender, pdfDoc, pdfjsLib, pageNumber, zoom, highlightQuery]);

  return (
    <div
      ref={wrapperRef}
      data-page-number={pageNumber}
      style={{ width: size.width, height: size.height }}
      className="pdf-page-surface relative shrink-0 rounded-[4px] overflow-hidden bg-white paper-sheet"
    >
      <canvas
        ref={canvasRef}
        className="block select-none"
        aria-label={`Página ${pageNumber}`}
      />
      <div
        ref={textLayerRef}
        className="textLayer absolute inset-0 overflow-hidden"
      />
      <PageAnnotationOverlay
        pageNumber={pageNumber}
        activeTool={activeTool}
        activeColor={activeColor}
        activeShape={activeShape}
        annotations={annotations}
        pendingSignature={pendingSignature}
        pendingImage={pendingImage}
        onAddAnnotation={onAddAnnotation}
        onUpdateAnnotation={onUpdateAnnotation}
        onDeleteAnnotation={onDeleteAnnotation}
        onPlaceSignature={onPlaceSignature}
        onPlaceImage={onPlaceImage}
      />
      <RedactOverlay
        pageNumber={pageNumber}
        active={activeTool === "redact"}
        redactions={annotations.filter(
          (a): a is Extract<PdfAnnotation, { kind: "redact" }> => a.kind === "redact"
        )}
        onAdd={(rect) =>
          onAddAnnotation({
            id: `redact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: "redact",
            ...rect,
          })
        }
        onRemove={onDeleteAnnotation}
      />
    </div>
  );
}
