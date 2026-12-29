"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Move,
  Square,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import {
  getHighlightBorderHex,
  getHighlightHex,
  type AnnotationTool,
  type HighlightColorId,
  type NormalizedPoint,
  type NormalizedRect,
  type PdfAnnotation,
  type SavedSignature,
  type ShapeKind,
  type TextAlign,
} from "@/lib/types";

export interface PageAnnotationOverlayProps {
  pageNumber: number;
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
}

type TextAnnotation = Extract<PdfAnnotation, { kind: "text" }>;

const QUICK_TEXT_COLORS = [
  { hex: "#1A1B21", label: "Negro" },
  { hex: "#4338CA", label: "Índigo" },
  { hex: "#DC2626", label: "Rojo" },
] as const;

const TEXT_ALIGN_OPTIONS: { value: TextAlign; label: string; Icon: typeof AlignLeft }[] = [
  { value: "left", label: "Alinear a la izquierda", Icon: AlignLeft },
  { value: "center", label: "Centrar texto", Icon: AlignCenter },
  { value: "right", label: "Alinear a la derecha", Icon: AlignRight },
];

function renderShapeGraphic(
  shapeKind: ShapeKind,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeColor: string,
  strokeWidth: number,
  opacity = 1,
  isHitTarget = false
) {
  const hitProps = isHitTarget
    ? {
        stroke: "transparent",
        strokeWidth: Math.max(16, strokeWidth + 12),
        className: "pointer-events-stroke cursor-pointer",
      }
    : {
        stroke: strokeColor,
        strokeWidth,
        opacity,
      };

  if (shapeKind === "rect") {
    const rx = Math.min(x, x + w) * 1000;
    const ry = Math.min(y, y + h) * 1000;
    const rw = Math.abs(w) * 1000;
    const rh = Math.abs(h) * 1000;
    return (
      <rect
        x={rx.toFixed(2)}
        y={ry.toFixed(2)}
        width={rw.toFixed(2)}
        height={rh.toFixed(2)}
        fill="none"
        vectorEffect="non-scaling-stroke"
        {...hitProps}
      />
    );
  }

  if (shapeKind === "circle") {
    const rx = Math.min(x, x + w) * 1000;
    const ry = Math.min(y, y + h) * 1000;
    const rw = Math.abs(w) * 1000;
    const rh = Math.abs(h) * 1000;
    return (
      <ellipse
        cx={(rx + rw / 2).toFixed(2)}
        cy={(ry + rh / 2).toFixed(2)}
        rx={(rw / 2).toFixed(2)}
        ry={(rh / 2).toFixed(2)}
        fill="none"
        vectorEffect="non-scaling-stroke"
        {...hitProps}
      />
    );
  }

  const x1 = x * 1000;
  const y1 = y * 1000;
  const x2 = (x + w) * 1000;
  const y2 = (y + h) * 1000;

  if (shapeKind === "line") {
    return (
      <line
        x1={x1.toFixed(2)}
        y1={y1.toFixed(2)}
        x2={x2.toFixed(2)}
        y2={y2.toFixed(2)}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        {...hitProps}
      />
    );
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const headLen = clamp(len * 0.25, 14, 34);
  const spread = Math.PI / 6;
  const ax1 = x2 - headLen * Math.cos(angle - spread);
  const ay1 = y2 - headLen * Math.sin(angle - spread);
  const ax2 = x2 - headLen * Math.cos(angle + spread);
  const ay2 = y2 - headLen * Math.sin(angle + spread);

  return (
    <>
      <line
        x1={x1.toFixed(2)}
        y1={y1.toFixed(2)}
        x2={x2.toFixed(2)}
        y2={y2.toFixed(2)}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        {...hitProps}
      />
      {len > 2 && (
        <polyline
          points={`${ax1.toFixed(2)},${ay1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)} ${ax2.toFixed(2)},${ay2.toFixed(2)}`}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          {...hitProps}
        />
      )}
    </>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function mergeLineRects(rects: NormalizedRect[]): NormalizedRect[] {
  if (rects.length <= 1) return rects;

  const sorted = [...rects].sort((a, b) =>
    Math.abs(a.y - b.y) < 0.008 ? a.x - b.x : a.y - b.y
  );

  const merged: NormalizedRect[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const prev = merged[merged.length - 1];

    const sameLine =
      Math.abs(current.y - prev.y) < Math.max(prev.h, current.h) * 0.6 &&
      Math.abs(current.h - prev.h) < Math.max(prev.h, current.h) * 0.6;
    const closeHorizontally = current.x <= prev.x + prev.w + 0.015;

    if (sameLine && closeHorizontally) {
      const minX = Math.min(prev.x, current.x);
      const minY = Math.min(prev.y, current.y);
      const maxX = Math.max(prev.x + prev.w, current.x + current.w);
      const maxY = Math.max(prev.y + prev.h, current.y + current.h);
      merged[merged.length - 1] = {
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
      };
    } else {
      merged.push(current);
    }
  }

  return merged;
}

function extractSelectionRects(
  overlayEl: HTMLElement
): { rects: NormalizedRect[]; text: string } | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }

  const pageEl = overlayEl.parentElement;
  const range = selection.getRangeAt(0);
  if (pageEl && !pageEl.contains(range.commonAncestorContainer)) {
    return null;
  }

  const overlayRect = overlayEl.getBoundingClientRect();
  if (overlayRect.width <= 0 || overlayRect.height <= 0) {
    return null;
  }

  const clientRects = Array.from(range.getClientRects());
  const normalized: NormalizedRect[] = [];

  for (const r of clientRects) {
    if (r.width < 2 || r.height < 2) continue;

    const left = Math.max(r.left, overlayRect.left);
    const right = Math.min(r.right, overlayRect.right);
    const top = Math.max(r.top, overlayRect.top);
    const bottom = Math.min(r.bottom, overlayRect.bottom);

    if (right - left < 2 || bottom - top < 2) continue;

    normalized.push({
      x: clamp((left - overlayRect.left) / overlayRect.width, 0, 1),
      y: clamp((top - overlayRect.top) / overlayRect.height, 0, 1),
      w: clamp((right - left) / overlayRect.width, 0, 1),
      h: clamp((bottom - top) / overlayRect.height, 0, 1),
    });
  }

  if (normalized.length === 0) return null;

  return {
    rects: mergeLineRects(normalized),
    text: selection.toString().trim(),
  };
}

export function PageAnnotationOverlay({
  pageNumber,
  activeTool,
  activeColor,
  activeShape = "rect",
  annotations,
  pendingSignature,
  pendingImage = null,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onPlaceSignature,
  onPlaceImage,
}: PageAnnotationOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  const [hoveredEraseId, setHoveredEraseId] = useState<string | null>(null);

  // Dragging state for highlight / underline rectangle creation
  const dragStartRef = useRef<NormalizedPoint | null>(null);
  const [dragRect, setDragRect] = useState<NormalizedRect | null>(null);

  // Dragging state for shape creation
  const shapeStartRef = useRef<NormalizedPoint | null>(null);
  const [dragShape, setDragShape] = useState<{
    shapeKind: ShapeKind;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Drawing state for freehand strokes
  const isDrawingRef = useRef(false);
  const strokePointsRef = useRef<NormalizedPoint[]>([]);
  const [drawingPoints, setDrawingPoints] = useState<NormalizedPoint[]>([]);

  // Dragging state for repositioning or resizing a text annotation
  const textDragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
  } | null>(null);

  const pageAnnotations = annotations.filter(
    (ann) => ann.pageNumber === pageNumber
  );

  // Close open note popover / active text toolbar when clicking outside the overlay
  useEffect(() => {
    if (!openNoteId && !activeTextId) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      const overlay = overlayRef.current;
      if (!overlay || !target) return;

      if (!overlay.contains(target)) {
        setOpenNoteId(null);
        setActiveTextId(null);
      }
    };

    window.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [openNoteId, activeTextId]);

  // Clear transient previews if tool or pending placement changes mid-gesture
  useEffect(() => {
    dragStartRef.current = null;
    setDragRect(null);
    shapeStartRef.current = null;
    setDragShape(null);
    isDrawingRef.current = false;
    strokePointsRef.current = [];
    setDrawingPoints([]);
    setHoveredEraseId(null);
  }, [activeTool, activeShape, pendingSignature, pendingImage]);

  const getNormalizedPoint = (
    clientX: number,
    clientY: number
  ): NormalizedPoint | null => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const isRectTool = activeTool === "highlight" || activeTool === "underline";
  const isShapeTool = activeTool === "shape";
  const hasPendingPlacement = Boolean(pendingSignature) || Boolean(pendingImage);
  const isBackgroundInteractive =
    hasPendingPlacement ||
    isRectTool ||
    isShapeTool ||
    activeTool === "note" ||
    activeTool === "text" ||
    activeTool === "draw" ||
    activeTool === "eraser";

  const cursorClass = hasPendingPlacement
    ? "cursor-crosshair"
    : activeTool === "draw" || isRectTool || isShapeTool
      ? "cursor-crosshair"
      : activeTool === "text"
        ? "cursor-text"
        : activeTool === "note"
          ? "cursor-copy"
          : activeTool === "eraser"
            ? "cursor-pointer"
            : "";

  const handleOverlayPointerDown = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    if (event.button !== 0) return;
    if (event.target !== overlayRef.current) return;

    // Clicking empty background closes active editors
    setOpenNoteId(null);
    setActiveTextId(null);

    if (hasPendingPlacement) return;

    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    if (isRectTool) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragStartRef.current = pt;
      setDragRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    } else if (isShapeTool) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      shapeStartRef.current = pt;
      setDragShape({
        shapeKind: activeShape,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      });
    } else if (activeTool === "draw") {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      isDrawingRef.current = true;
      strokePointsRef.current = [pt];
      setDrawingPoints([pt]);
    }
  };

  const handleOverlayPointerMove = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    if (dragStartRef.current && isRectTool) {
      const pt = getNormalizedPoint(event.clientX, event.clientY);
      if (!pt) return;
      const start = dragStartRef.current;
      setDragRect({
        x: Math.min(start.x, pt.x),
        y: Math.min(start.y, pt.y),
        w: Math.abs(pt.x - start.x),
        h: Math.abs(pt.y - start.y),
      });
      return;
    }

    if (shapeStartRef.current && isShapeTool) {
      const pt = getNormalizedPoint(event.clientX, event.clientY);
      if (!pt) return;
      const start = shapeStartRef.current;
      if (activeShape === "line" || activeShape === "arrow") {
        setDragShape({
          shapeKind: activeShape,
          x: start.x,
          y: start.y,
          w: pt.x - start.x,
          h: pt.y - start.y,
        });
      } else {
        setDragShape({
          shapeKind: activeShape,
          x: Math.min(start.x, pt.x),
          y: Math.min(start.y, pt.y),
          w: Math.abs(pt.x - start.x),
          h: Math.abs(pt.y - start.y),
        });
      }
      return;
    }

    if (isDrawingRef.current && activeTool === "draw") {
      const pt = getNormalizedPoint(event.clientX, event.clientY);
      if (!pt) return;
      const points = strokePointsRef.current;
      const last = points[points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.0015) {
        const next = [...points, pt];
        strokePointsRef.current = next;
        setDrawingPoints(next);
      }
    }
  };

  const handleOverlayPointerUp = (
    event: React.PointerEvent<HTMLDivElement>
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (dragStartRef.current && isRectTool) {
      const currentRect = dragRect;
      dragStartRef.current = null;
      setDragRect(null);

      if (currentRect && currentRect.w > 0.008 && currentRect.h > 0.005) {
        onAddAnnotation({
          id: createId(activeTool),
          kind: activeTool,
          pageNumber,
          color: activeColor,
          rects: [currentRect],
        });
        return;
      }

      // Fallback: if user has an active TextLayer selection on this page, turn it into highlight/underline
      const el = overlayRef.current;
      if (el) {
        const selected = extractSelectionRects(el);
        if (selected && selected.rects.length > 0) {
          onAddAnnotation({
            id: createId(activeTool),
            kind: activeTool,
            pageNumber,
            color: activeColor,
            rects: selected.rects,
            text: selected.text || undefined,
          });
          window.getSelection()?.removeAllRanges();
        }
      }
      return;
    }

    if (shapeStartRef.current && isShapeTool) {
      const currentShape = dragShape;
      shapeStartRef.current = null;
      setDragShape(null);

      if (currentShape) {
        const isLineOrArrow =
          currentShape.shapeKind === "line" || currentShape.shapeKind === "arrow";
        const isValidSize = isLineOrArrow
          ? Math.hypot(currentShape.w, currentShape.h) > 0.01
          : currentShape.w > 0.008 && currentShape.h > 0.008;

        if (isValidSize) {
          onAddAnnotation({
            id: createId("shape"),
            kind: "shape",
            pageNumber,
            shapeKind: currentShape.shapeKind,
            color: activeColor,
            x: currentShape.x,
            y: currentShape.y,
            w: currentShape.w,
            h: currentShape.h,
            strokeWidth: 2.5,
          });
        }
      }
      return;
    }

    if (isDrawingRef.current && activeTool === "draw") {
      isDrawingRef.current = false;
      const pts = strokePointsRef.current;
      strokePointsRef.current = [];
      setDrawingPoints([]);

      if (pts.length >= 1) {
        const finalPoints =
          pts.length === 1
            ? [
                pts[0],
                {
                  x: clamp(pts[0].x + 0.0015, 0, 1),
                  y: clamp(pts[0].y + 0.0015, 0, 1),
                },
              ]
            : pts;

        onAddAnnotation({
          id: createId("draw"),
          kind: "draw",
          pageNumber,
          color: activeColor,
          points: finalPoints,
          strokeWidth: 2.5,
        });
      }
    }
  };

  const handleOverlayClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target !== overlayRef.current) return;

    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    if (pendingSignature) {
      onPlaceSignature(pageNumber, pt.x, pt.y);
      return;
    }

    if (pendingImage && onPlaceImage) {
      onPlaceImage(pageNumber, pt.x, pt.y);
      return;
    }

    if (activeTool === "note") {
      const id = createId("note");
      onAddAnnotation({
        id,
        kind: "note",
        pageNumber,
        color: activeColor,
        x: clamp(pt.x, 0.03, 0.97),
        y: clamp(pt.y, 0.03, 0.97),
        content: "",
      });
      setOpenNoteId(id);
      return;
    }

    if (activeTool === "text") {
      const id = createId("text");
      const defaultW = 0.28;
      onAddAnnotation({
        id,
        kind: "text",
        pageNumber,
        x: clamp(pt.x, 0.02, 1 - defaultW - 0.02),
        y: clamp(pt.y, 0.02, 0.92),
        w: defaultW,
        content: "",
        fontSize: 14,
        whitePatch: false,
        textColor: "#1A1B21",
        bold: false,
        italic: false,
        align: "left",
      });
      setActiveTextId(id);
    }
  };

  const handleTextDragPointerDown = (
    event: React.PointerEvent<HTMLElement>,
    ann: TextAnnotation,
    mode: "move" | "resize"
  ) => {
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveTextId(ann.id);
    textDragRef.current = {
      id: ann.id,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origX: ann.x,
      origY: ann.y,
      origW: ann.w,
    };
  };

  const handleTextDragPointerMove = (
    event: React.PointerEvent<HTMLElement>,
    ann: TextAnnotation
  ) => {
    const drag = textDragRef.current;
    const overlay = overlayRef.current;
    if (!drag || drag.id !== ann.id || !overlay) return;

    const rect = overlay.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (event.clientX - drag.startClientX) / rect.width;
    const dy = (event.clientY - drag.startClientY) / rect.height;

    if (drag.mode === "move") {
      onUpdateAnnotation({
        ...ann,
        x: clamp(drag.origX + dx, 0, 1 - Math.min(ann.w, 0.9)),
        y: clamp(drag.origY + dy, 0, 0.94),
      });
    } else {
      onUpdateAnnotation({
        ...ann,
        w: clamp(drag.origW + dx, 0.12, 1 - ann.x - 0.01),
      });
    }
  };

  const handleTextDragPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    textDragRef.current = null;
  };

  const isEraser = activeTool === "eraser" && !hasPendingPlacement;

  return (
    <div
      ref={overlayRef}
      onPointerDown={handleOverlayPointerDown}
      onPointerMove={handleOverlayPointerMove}
      onPointerUp={handleOverlayPointerUp}
      onPointerCancel={handleOverlayPointerUp}
      onClick={handleOverlayClick}
      title={
        pendingSignature
          ? "Haz clic en la página para colocar la firma"
          : pendingImage
            ? "Haz clic en la página para insertar la imagen"
            : undefined
      }
      className={`absolute inset-0 z-10 select-none ${
        isBackgroundInteractive ? "pointer-events-auto" : "pointer-events-none"
      } ${isRectTool || isShapeTool || activeTool === "draw" ? "touch-none" : ""} ${cursorClass}`}
    >
      {/* 1. Highlights & Underlines */}
      {pageAnnotations.map((ann) => {
        if (ann.kind === "highlight") {
          const hex = getHighlightHex(ann.color);
          const isEraseHover = isEraser && hoveredEraseId === ann.id;
          return ann.rects.map((r, idx) => (
            <div
              key={`${ann.id}-${idx}`}
              onClick={
                isEraser
                  ? (e) => {
                      e.stopPropagation();
                      onDeleteAnnotation(ann.id);
                    }
                  : undefined
              }
              onMouseEnter={
                isEraser ? () => setHoveredEraseId(ann.id) : undefined
              }
              onMouseLeave={
                isEraser ? () => setHoveredEraseId(null) : undefined
              }
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                backgroundColor: hex,
              }}
              className={`absolute rounded-[2px] opacity-40 mix-blend-multiply ${
                isEraser
                  ? "pointer-events-auto cursor-pointer"
                  : "pointer-events-none"
              } ${isEraseHover ? "ring-2 ring-error opacity-70" : ""}`}
            />
          ));
        }

        if (ann.kind === "underline") {
          const borderHex = getHighlightBorderHex(ann.color);
          const isEraseHover = isEraser && hoveredEraseId === ann.id;
          return ann.rects.map((r, idx) => (
            <div
              key={`${ann.id}-${idx}`}
              onClick={
                isEraser
                  ? (e) => {
                      e.stopPropagation();
                      onDeleteAnnotation(ann.id);
                    }
                  : undefined
              }
              onMouseEnter={
                isEraser ? () => setHoveredEraseId(ann.id) : undefined
              }
              onMouseLeave={
                isEraser ? () => setHoveredEraseId(null) : undefined
              }
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                borderBottom: `2.5px solid ${borderHex}`,
              }}
              className={`absolute min-h-[8px] ${
                isEraser
                  ? "pointer-events-auto cursor-pointer"
                  : "pointer-events-none"
              } ${isEraseHover ? "bg-error/15 ring-1 ring-error" : ""}`}
            />
          ));
        }

        return null;
      })}

      {/* Live drag preview for highlight / underline */}
      {dragRect && isRectTool && (
        <div
          style={{
            left: `${dragRect.x * 100}%`,
            top: `${dragRect.y * 100}%`,
            width: `${dragRect.w * 100}%`,
            height: `${dragRect.h * 100}%`,
            backgroundColor:
              activeTool === "highlight"
                ? getHighlightHex(activeColor)
                : "transparent",
            borderBottom:
              activeTool === "underline"
                ? `2.5px solid ${getHighlightBorderHex(activeColor)}`
                : undefined,
          }}
          className={`pointer-events-none absolute rounded-[2px] ${
            activeTool === "highlight"
              ? "opacity-40 mix-blend-multiply"
              : "bg-primary/5"
          }`}
        />
      )}

      {/* 2. Freehand SVG Drawings */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        {pageAnnotations.map((ann) => {
          if (ann.kind !== "draw") return null;
          const pts = ann.points
            .map((p) => `${(p.x * 1000).toFixed(2)},${(p.y * 1000).toFixed(2)}`)
            .join(" ");
          const strokeHex = getHighlightBorderHex(ann.color);
          const isEraseHover = isEraser && hoveredEraseId === ann.id;

          return (
            <g key={ann.id}>
              <polyline
                points={pts}
                fill="none"
                stroke={isEraseHover ? "#ba1a1a" : strokeHex}
                strokeWidth={ann.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                opacity={isEraseHover ? 0.65 : 1}
              />
              {isEraser && (
                <polyline
                  points={pts}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={Math.max(16, ann.strokeWidth + 12)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-stroke cursor-pointer"
                  onMouseEnter={() => setHoveredEraseId(ann.id)}
                  onMouseLeave={() => setHoveredEraseId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }}
                />
              )}
            </g>
          );
        })}

        {drawingPoints.length > 0 && (
          <polyline
            points={drawingPoints
              .map((p) => `${(p.x * 1000).toFixed(2)},${(p.y * 1000).toFixed(2)}`)
              .join(" ")}
            fill="none"
            stroke={getHighlightBorderHex(activeColor)}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* 2b. Vector Shapes (rect, circle, line, arrow) */}
        {pageAnnotations.map((ann) => {
          if (ann.kind !== "shape") return null;
          const strokeHex = getHighlightBorderHex(ann.color);
          const isEraseHover = isEraser && hoveredEraseId === ann.id;
          return (
            <g key={ann.id}>
              {renderShapeGraphic(
                ann.shapeKind,
                ann.x,
                ann.y,
                ann.w,
                ann.h,
                isEraseHover ? "#ba1a1a" : strokeHex,
                ann.strokeWidth,
                isEraseHover ? 0.65 : 1
              )}
              {isEraser && (
                <g
                  onMouseEnter={() => setHoveredEraseId(ann.id)}
                  onMouseLeave={() => setHoveredEraseId(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }}
                >
                  {renderShapeGraphic(
                    ann.shapeKind,
                    ann.x,
                    ann.y,
                    ann.w,
                    ann.h,
                    "transparent",
                    ann.strokeWidth,
                    1,
                    true
                  )}
                </g>
              )}
            </g>
          );
        })}

        {dragShape &&
          renderShapeGraphic(
            dragShape.shapeKind,
            dragShape.x,
            dragShape.y,
            dragShape.w,
            dragShape.h,
            getHighlightBorderHex(activeColor),
            2.5,
            0.85
          )}
      </svg>

      {/* 2c. Inserted Images */}
      {pageAnnotations.map((ann) => {
        if (ann.kind !== "image") return null;
        const isEraseHover = isEraser && hoveredEraseId === ann.id;

        return (
          <div
            key={ann.id}
            style={{
              left: `${ann.x * 100}%`,
              top: `${ann.y * 100}%`,
              width: `${ann.w * 100}%`,
              height: `${ann.h * 100}%`,
            }}
            onClick={
              isEraser
                ? (e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }
                : (e) => e.stopPropagation()
            }
            onMouseEnter={
              isEraser ? () => setHoveredEraseId(ann.id) : undefined
            }
            onMouseLeave={
              isEraser ? () => setHoveredEraseId(null) : undefined
            }
            className={`group pointer-events-auto absolute rounded transition-shadow ${
              isEraser
                ? `cursor-pointer ${isEraseHover ? "ring-2 ring-error bg-error/10" : "hover:ring-2 hover:ring-error/60"}`
                : "hover:ring-1 hover:ring-primary/40"
            }`}
          >
            <img
              src={ann.dataUrl}
              alt="Imagen insertada"
              draggable={false}
              className="pointer-events-none h-full w-full object-contain select-none"
            />

            {!isEraser && !hasPendingPlacement && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnnotation(ann.id);
                }}
                aria-label="Eliminar imagen"
                title="Eliminar imagen"
                className="motion-state absolute -top-2.5 -right-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant opacity-0 shadow-sm hover:border-error hover:bg-error-container hover:text-error group-hover:opacity-100 focus:opacity-100 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}

      {/* 3. Signatures */}
      {pageAnnotations.map((ann) => {
        if (ann.kind !== "signature") return null;
        const isEraseHover = isEraser && hoveredEraseId === ann.id;

        return (
          <div
            key={ann.id}
            style={{
              left: `${ann.x * 100}%`,
              top: `${ann.y * 100}%`,
              width: `${ann.w * 100}%`,
              height: `${ann.h * 100}%`,
            }}
            onClick={
              isEraser
                ? (e) => {
                    e.stopPropagation();
                    onDeleteAnnotation(ann.id);
                  }
                : (e) => e.stopPropagation()
            }
            onMouseEnter={
              isEraser ? () => setHoveredEraseId(ann.id) : undefined
            }
            onMouseLeave={
              isEraser ? () => setHoveredEraseId(null) : undefined
            }
            className={`group pointer-events-auto absolute rounded transition-shadow ${
              isEraser
                ? `cursor-pointer ${isEraseHover ? "ring-2 ring-error bg-error/10" : "hover:ring-2 hover:ring-error/60"}`
                : "hover:ring-1 hover:ring-primary/40"
            }`}
          >
            {ann.sigType === "type" ? (
              <svg
                viewBox="0 0 260 72"
                preserveAspectRatio="xMidYMid meet"
                className="pointer-events-none h-full w-full overflow-visible select-none"
                aria-label="Firma manuscrita"
              >
                <text
                  x="50%"
                  y="54%"
                  dominantBaseline="middle"
                  textAnchor="middle"
                  fill="#1A1B21"
                  fontFamily="Georgia, 'Times New Roman', serif"
                  fontStyle="italic"
                  fontSize={
                    ann.data.length > 24
                      ? 18
                      : ann.data.length > 15
                        ? 23
                        : 28
                  }
                  letterSpacing="0.4"
                >
                  {ann.data}
                </text>
              </svg>
            ) : (
              <img
                src={ann.data}
                alt="Firma insertada"
                draggable={false}
                className="pointer-events-none h-full w-full object-contain select-none"
              />
            )}

            {!isEraser && !hasPendingPlacement && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAnnotation(ann.id);
                }}
                aria-label="Eliminar firma"
                title="Eliminar firma"
                className="motion-state absolute -top-2.5 -right-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface-variant opacity-0 shadow-sm hover:border-error hover:bg-error-container hover:text-error group-hover:opacity-100 focus:opacity-100 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}

      {/* 4. Floating Editable Text Boxes (with optional White Patch) */}
      {pageAnnotations.map((ann) => {
        if (ann.kind !== "text") return null;
        const isSelected = activeTextId === ann.id && !isEraser && !hasPendingPlacement;
        const showControlsAbove = ann.y > 0.08;
        const isEraseHover = isEraser && hoveredEraseId === ann.id;
        const currentAlign = ann.align ?? "left";
        const currentColor = ann.textColor || "#1A1B21";

        return (
          <div
            key={ann.id}
            style={{
              left: `${ann.x * 100}%`,
              top: `${ann.y * 100}%`,
              width: `${ann.w * 100}%`,
              minWidth: "110px",
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isEraser) {
                onDeleteAnnotation(ann.id);
              } else if (!hasPendingPlacement) {
                setOpenNoteId(null);
                setActiveTextId(ann.id);
              }
            }}
            onMouseEnter={
              isEraser ? () => setHoveredEraseId(ann.id) : undefined
            }
            onMouseLeave={
              isEraser ? () => setHoveredEraseId(null) : undefined
            }
            className={`group pointer-events-auto absolute rounded transition-shadow ${
              ann.whitePatch
                ? "bg-white text-[#1A1B21]"
                : "bg-transparent"
            } ${
              isSelected
                ? "z-20 ring-1 ring-primary shadow-sm"
                : isEraseHover
                  ? "ring-2 ring-error bg-error/10"
                  : "hover:ring-1 hover:ring-outline-variant"
            }`}
          >
            {/* Floating Mini-Toolbar for Text Editing */}
            {isSelected && (
              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className={`absolute left-0 z-30 flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 py-1 text-on-surface modal-shadow whitespace-nowrap ${
                  showControlsAbove ? "-top-9" : "top-full mt-1.5"
                }`}
              >
                <button
                  type="button"
                  onPointerDown={(e) => handleTextDragPointerDown(e, ann, "move")}
                  onPointerMove={(e) => handleTextDragPointerMove(e, ann)}
                  onPointerUp={handleTextDragPointerUp}
                  onPointerCancel={handleTextDragPointerUp}
                  aria-label="Mover cuadro de texto"
                  title="Arrastrar para mover"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container cursor-grab active:cursor-grabbing"
                >
                  <Move className="h-3.5 w-3.5" />
                </button>

                <span className="h-3.5 w-px bg-outline-variant/70" />

                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation({
                      ...ann,
                      bold: !ann.bold,
                    })
                  }
                  aria-pressed={Boolean(ann.bold)}
                  aria-label="Negrita"
                  title="Negrita"
                  className={`motion-state inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer ${
                    ann.bold
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation({
                      ...ann,
                      italic: !ann.italic,
                    })
                  }
                  aria-pressed={Boolean(ann.italic)}
                  aria-label="Cursiva"
                  title="Cursiva"
                  className={`motion-state inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer ${
                    ann.italic
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>

                <span className="h-3.5 w-px bg-outline-variant/70" />

                {TEXT_ALIGN_OPTIONS.map(({ value, label, Icon }) => {
                  const isActive = currentAlign === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        onUpdateAnnotation({
                          ...ann,
                          align: value,
                        })
                      }
                      aria-pressed={isActive}
                      aria-label={label}
                      title={label}
                      className={`motion-state inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer ${
                        isActive
                          ? "bg-primary text-on-primary"
                          : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}

                <span className="h-3.5 w-px bg-outline-variant/70" />

                <div className="flex items-center gap-1 px-0.5" role="group" aria-label="Color de texto">
                  {QUICK_TEXT_COLORS.map((swatch) => {
                    const isColorActive =
                      currentColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() =>
                          onUpdateAnnotation({
                            ...ann,
                            textColor: swatch.hex,
                          })
                        }
                        aria-pressed={isColorActive}
                        aria-label={`Color ${swatch.label}`}
                        title={swatch.label}
                        style={{ backgroundColor: swatch.hex }}
                        className={`h-3.5 w-3.5 rounded-full border border-black/15 cursor-pointer transition-transform ${
                          isColorActive
                            ? "ring-2 ring-primary ring-offset-1 scale-110"
                            : "hover:scale-110"
                        }`}
                      />
                    );
                  })}
                </div>

                <span className="h-3.5 w-px bg-outline-variant/70" />

                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation({
                      ...ann,
                      whitePatch: !ann.whitePatch,
                    })
                  }
                  aria-pressed={ann.whitePatch}
                  title="Activar fondo blanco para tapar/corregir texto"
                  className={`motion-state inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium cursor-pointer ${
                    ann.whitePatch
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  }`}
                >
                  <Square className="h-3 w-3 fill-white stroke-current" />
                  <span>Fondo blanco</span>
                </button>

                <span className="h-3.5 w-px bg-outline-variant/70" />

                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation({
                      ...ann,
                      fontSize: clamp(ann.fontSize - 2, 10, 48),
                    })
                  }
                  aria-label="Reducir tamaño de texto"
                  title="Texto más pequeño"
                  className="inline-flex h-6 items-center justify-center rounded px-1.5 text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  A-
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation({
                      ...ann,
                      fontSize: clamp(ann.fontSize + 2, 10, 48),
                    })
                  }
                  aria-label="Aumentar tamaño de texto"
                  title="Texto más grande"
                  className="inline-flex h-6 items-center justify-center rounded px-1.5 text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  A+
                </button>

                <span className="h-3.5 w-px bg-outline-variant/70" />

                <button
                  type="button"
                  onClick={() => {
                    setActiveTextId(null);
                    onDeleteAnnotation(ann.id);
                  }}
                  aria-label="Eliminar cuadro de texto"
                  title="Eliminar"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-on-surface-variant hover:bg-error-container hover:text-error cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <textarea
              value={ann.content}
              spellCheck={true}
              autoFocus={isSelected && ann.content === ""}
              readOnly={isEraser || hasPendingPlacement}
              rows={Math.max(1, ann.content.split("\n").length)}
              placeholder="Escribe aquí..."
              onFocus={() => {
                if (!isEraser && !hasPendingPlacement) {
                  setOpenNoteId(null);
                  setActiveTextId(ann.id);
                }
              }}
              onChange={(e) =>
                onUpdateAnnotation({
                  ...ann,
                  content: e.target.value,
                })
              }
              style={{
                fontSize: `${ann.fontSize}px`,
                lineHeight: 1.3,
                color: currentColor,
                fontWeight: ann.bold ? 700 : 400,
                fontStyle: ann.italic ? "italic" : "normal",
                textAlign: currentAlign,
              }}
              className={`block w-full resize-none bg-transparent px-1.5 py-0.5 font-sans outline-none placeholder:text-outline/70 ${
                isEraser ? "pointer-events-none cursor-pointer" : ""
              }`}
            />

            {/* Quick white-patch toggle pill when empty or focused */}
            {isSelected && !ann.whitePatch && ann.content === "" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateAnnotation({ ...ann, whitePatch: true });
                }}
                className="mt-0.5 inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container-lowest/95 px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant shadow-xs hover:border-primary hover:text-primary cursor-pointer"
              >
                <Square className="h-2.5 w-2.5 fill-white stroke-current" />
                <span>Tapar con fondo blanco</span>
              </button>
            )}

            {/* Right-edge resize handle when selected */}
            {isSelected && (
              <div
                onPointerDown={(e) =>
                  handleTextDragPointerDown(e, ann, "resize")
                }
                onPointerMove={(e) => handleTextDragPointerMove(e, ann)}
                onPointerUp={handleTextDragPointerUp}
                onPointerCancel={handleTextDragPointerUp}
                title="Ajustar ancho"
                className="absolute top-1/2 -right-1.5 h-4 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-primary bg-surface-container-lowest shadow-xs"
              />
            )}
          </div>
        );
      })}

      {/* 5. Sticky Notes & Popovers */}
      {pageAnnotations.map((ann) => {
        if (ann.kind !== "note") return null;
        const hex = getHighlightHex(ann.color);
        const borderHex = getHighlightBorderHex(ann.color);
        const isOpen = openNoteId === ann.id && !isEraser && !hasPendingPlacement;
        const isEraseHover = isEraser && hoveredEraseId === ann.id;
        const alignRight = ann.x > 0.62;
        const openAbove = ann.y > 0.68;

        return (
          <div
            key={ann.id}
            style={{
              left: `${ann.x * 100}%`,
              top: `${ann.y * 100}%`,
            }}
            className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 z-20"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isEraser) {
                  onDeleteAnnotation(ann.id);
                  return;
                }
                if (hasPendingPlacement) return;
                setActiveTextId(null);
                setOpenNoteId((prev) => (prev === ann.id ? null : ann.id));
              }}
              onMouseEnter={
                isEraser ? () => setHoveredEraseId(ann.id) : undefined
              }
              onMouseLeave={
                isEraser ? () => setHoveredEraseId(null) : undefined
              }
              style={{
                backgroundColor: hex,
                borderColor: isEraseHover ? "#ba1a1a" : borderHex,
              }}
              aria-label={
                ann.content ? `Nota: ${ann.content}` : "Abrir nota adhesiva"
              }
              title={
                isEraser
                  ? "Eliminar nota"
                  : ann.content
                    ? ann.content
                    : "Nota adhesiva"
              }
              className={`motion-state relative flex h-7 w-7 items-center justify-center rounded-full border-2 text-[#1A1B21] shadow-sm hover:scale-105 cursor-pointer ${
                isEraseHover ? "ring-2 ring-error opacity-80" : ""
              }`}
            >
              <StickyNote className="h-3.5 w-3.5" />
              {ann.content.trim().length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary ring-1 ring-white"
                />
              )}
            </button>

            {isOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className={`surface-enter absolute z-30 w-60 rounded-xl border border-outline-variant bg-surface-container-lowest p-2.5 text-on-surface modal-shadow ${
                  alignRight ? "right-0" : "left-0"
                } ${openAbove ? "bottom-full mb-2" : "top-full mt-2"}`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{
                        backgroundColor: hex,
                        borderColor: borderHex,
                      }}
                      className="inline-block h-2.5 w-2.5 rounded-full border"
                    />
                    <span className="font-display text-xs font-semibold text-on-surface">
                      Nota
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenNoteId(null);
                        onDeleteAnnotation(ann.id);
                      }}
                      aria-label="Eliminar nota"
                      title="Eliminar nota"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container hover:text-error cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenNoteId(null)}
                      aria-label="Cerrar nota"
                      title="Cerrar"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  autoFocus
                  rows={3}
                  value={ann.content}
                  placeholder="Escribe tu nota..."
                  onChange={(e) =>
                    onUpdateAnnotation({
                      ...ann,
                      content: e.target.value,
                    })
                  }
                  className="w-full resize-none rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:bg-surface-container-lowest focus:outline-none"
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
