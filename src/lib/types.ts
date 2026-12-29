export type ReadingTheme = "light" | "sepia" | "dark";

export type AnnotationTool =
  | "select"
  | "highlight"
  | "underline"
  | "note"
  | "text"
  | "draw"
  | "shape"
  | "image"
  | "redact"
  | "eraser";

export type ShapeKind = "rect" | "circle" | "line" | "arrow";

export type TextAlign = "left" | "center" | "right";

export type HighlightColorId = "yellow" | "green" | "blue" | "pink" | "orange";

export interface HighlightColorOption {
  id: HighlightColorId;
  label: string;
  hex: string;
  border: string;
}

export const HIGHLIGHT_COLORS: HighlightColorOption[] = [
  { id: "yellow", label: "Amarillo", hex: "#FEF08A", border: "#EAB308" },
  { id: "green", label: "Verde", hex: "#BBF7D0", border: "#22C55E" },
  { id: "blue", label: "Azul", hex: "#BFDBFE", border: "#3B82F6" },
  { id: "pink", label: "Rosa", hex: "#FBCFE8", border: "#EC4899" },
  { id: "orange", label: "Naranja", hex: "#FED7AA", border: "#F97316" },
];

export type SidebarTab = "pages" | "search" | "outline" | "comments";

export type CompressLevel = "lossless" | "balanced" | "maximum";

export type SignTab = "draw" | "upload" | "type";

export interface SavedSignature {
  id: string;
  label: string;
  type: SignTab;
  preview: string;
  createdAt: string;
}

export interface RecentDocument {
  id: string;
  name: string;
  sizeBytes: number;
  currentPage: number;
  totalPages: number;
  lastOpenedLabel: string;
}

export interface SearchResultItem {
  id: string;
  pageNumber: number;
  snippet: string;
  query: string;
}

export interface PdfOutlineItem {
  id: string;
  title: string;
  pageNumber: number | null;
  level: number;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export type PdfAnnotation =
  | {
      id: string;
      kind: "highlight";
      pageNumber: number;
      color: HighlightColorId;
      rects: NormalizedRect[];
      text?: string;
    }
  | {
      id: string;
      kind: "underline";
      pageNumber: number;
      color: HighlightColorId;
      rects: NormalizedRect[];
      text?: string;
    }
  | {
      id: string;
      kind: "note";
      pageNumber: number;
      color: HighlightColorId;
      x: number;
      y: number;
      content: string;
    }
  | {
      id: string;
      kind: "text";
      pageNumber: number;
      x: number;
      y: number;
      w: number;
      content: string;
      fontSize: number;
      whitePatch: boolean;
      textColor: string;
      bold?: boolean;
      italic?: boolean;
      align?: TextAlign;
    }
  | {
      id: string;
      kind: "draw";
      pageNumber: number;
      color: HighlightColorId;
      points: NormalizedPoint[];
      strokeWidth: number;
    }
  | {
      id: string;
      kind: "shape";
      pageNumber: number;
      shapeKind: ShapeKind;
      color: HighlightColorId;
      x: number;
      y: number;
      w: number;
      h: number;
      strokeWidth: number;
    }
  | {
      id: string;
      kind: "image";
      pageNumber: number;
      x: number;
      y: number;
      w: number;
      h: number;
      dataUrl: string;
    }
  | {
      id: string;
      kind: "signature";
      pageNumber: number;
      x: number;
      y: number;
      w: number;
      h: number;
      sigType: SignTab;
      data: string;
    }
  | {
      id: string;
      kind: "redact";
      pageNumber: number;
      x: number;
      y: number;
      w: number;
      h: number;
    };

export interface PageStampOptions {
  watermarkText: string;
  watermarkOpacity: number; // 0.08..0.4
  headerText: string;
  footerText: string;
  addPageNumbers: boolean;
  pageNumberPosition: "bottom-center" | "bottom-right" | "top-right";
}

export type DocBlockKind = "h1" | "h2" | "p" | "bullet";

export interface DocBlock {
  id: string;
  kind: DocBlockKind;
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export function getHighlightHex(id: HighlightColorId): string {
  return HIGHLIGHT_COLORS.find((c) => c.id === id)?.hex ?? "#FEF08A";
}

export function getHighlightBorderHex(id: HighlightColorId): string {
  return HIGHLIGHT_COLORS.find((c) => c.id === id)?.border ?? "#EAB308";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}
